// Energy in the air and the solids. An air-solid face is a surface node between the solid's
// half cell (gs), the film to the air (gf) and the long-wave exchange with the mean radiant
// temperature of the air's zone (gr); eliminating the node gives conductances solid-air,
// solid-radiant and air-radiant. An outer face is the same node with the outside film (wind),
// the sky and the ground (linearised, stage 1) and the absorbed sun.
#include <algorithm>
#include <cmath>
#include <omp.h>
#include <chrono>
#include <cstdio>
#include <cstdlib>

#include "solver.hpp"

static const int E[3][3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}};
static const double SIGMA = 5.670e-8;

// engine/cfd-props.js hNatural / hForced / hMixed.
static double hNatural(int orient, double dT, double L) {
  const double x = std::max(std::fabs(dT), 0.5) / std::max(L, 0.01);
  if (orient == 0) return 1.42 * std::pow(x, 0.25);
  const bool warmUp = orient == 1 ? dT > 0 : dT < 0;
  return (warmUp ? 1.32 : 0.59) * std::pow(x, 0.25);
}

// Film of a duct block against its air: forced convection, to the power 0.8 of the flow.
double Solver::streamScale(const Material& m) const {
  if (m.qRef <= 0) return 1.0;
  return std::pow(std::fabs(Qn) / m.qRef, 0.8);
}

double Solver::filmCoefficient(size_t s, size_t f, int dirFromSolid) const {
  if (!C.filmCorrelation) return 2.0 * (F.k + F.rho * F.cp * nut[f] / F.prT) / h;
  // Orientation of the surface: facing up (air above the solid), down, or a side.
  const int orient = dirFromSolid == 3 ? 1 : dirFromSolid == 2 ? 2 : 0;
  const double dT = T[s] - T[f];
  const double hn = hNatural(orient, dT, C.filmL);
  const double v = speed[f];
  const double hf = v > 0 ? 3.9 * std::sqrt(v / std::max(C.filmL, 0.01)) : 0.0;
  return std::cbrt(hn * hn * hn + hf * hf * hf);
}

static inline double outerNormalDot(int dir, const double* s) {
  const double nrm[6][3] = {{-1, 0, 0}, {1, 0, 0}, {0, -1, 0}, {0, 1, 0}, {0, 0, -1}, {0, 0, 1}};
  return nrm[dir][0] * s[0] + nrm[dir][1] * s[1] + nrm[dir][2] * s[2];
}

// Outer face of a solid cell towards an outside cell: conductance G (W/K, the solid half cell
// in series with the outer surface node) and the equivalent outside temperature. Open faces see
// wind, sky, ground and sun; pocket faces the same with a lower film; shaded faces (under a sun
// shield or a unit) the film and long-wave exchange with surfaces at the air temperature, no
// sun; the plinth is a fixed temperature.
bool Solver::outerFace(const Material& mc, const Material& mo, int dir, double& G, double& Teq) const {
  const double h2 = h * h;
  const double gsc = 2 * mc.k * h;
  if (gsc <= 0) return false;
  if (mo.exposure == EXP_PLINTH) {
    G = h2 / (0.5 * h / mc.k + 1e-3);
    Teq = C.Tplinth;
    return true;
  }
  if (mo.exposure != EXP_OPEN && mo.exposure != EXP_POCKET && mo.exposure != EXP_SHADED) return false;
  const double hc = C.ho * (mo.exposure == EXP_POCKET ? C.pocketH : 1.0);
  const double fSky = dir == 3 ? 1.0 : dir == 2 ? 0.0 : 0.5;
  double gc = hc * h2, gsky = C.hr * fSky * h2, ggr = C.hr * (1 - fSky) * h2;
  double Tsky = C.Tsky, Tgr = C.Tground, Sabs = 0;
  if (mo.exposure == EXP_SHADED) {
    Tsky = Tgr = C.Tamb;
  } else if (C.sun) {
    if (mc.base == "glass") {
      Sabs = C.paneAbs * C.window * h2;
    } else {
      const double direct = C.dni * std::max(0.0, outerNormalDot(dir, C.sunDir));
      const double diff = dir == 3 ? C.diffuse : dir == 2 ? C.sunGround : C.diffVert;
      Sabs = (mc.alpha >= 0 ? mc.alpha : C.alpha) * (direct + diff) * h2;
    }
  }
  const double go = gc + gsky + ggr;
  Teq = (gc * C.Tamb + gsky * Tsky + ggr * Tgr + Sabs) / go;
  G = gsc * go / (gsc + go);
  return true;
}

// Solid half cell, film and radiation of one air-solid face.
struct FaceG { double gs, gf, gr; };


void Solver::assembleEnergy(Stencil& S, std::vector<double>& b) {
  if (S.n != n) S.resize(nx, ny, nz);
  if (b.size() != n) b.assign(n, 0.0);
  const double rho = F.rho, cp = F.cp, h2 = h * h, rcp = rho * cp;
  const double alpha = C.alphaT;
  const double nE = std::max<size_t>(takeCells.size(), 1);
  const double ql = leakCells.empty() ? 0.0 : Ql;
  std::vector<double> lumpA(n, 0.0), lumpB(n, 0.0);
  // Convection in the form with the continuity equation taken out: an inflow brings its
  // temperature against the cell's (aP and b), an outflow takes the cell's own and drops out.
  // Bounded while the mass is not yet conserved, the same once it is.
  for (size_t c : takeCells) {
    if (Qn < 0) {
      lumpA[c] += rcp * (-Qn) / nE;
      lumpB[c] += rcp * (-Qn) / nE * (tSlot + dTduct);
    }
    if (ql < 0) {
      lumpA[c] += rcp * (-ql) / nE;
      lumpB[c] += rcp * (-ql) / nE * C.Tamb;
    }
  }
  for (const auto& v : vents) {
    if (v.Q >= 0) continue;
    for (size_t c : v.cells) {
      lumpA[c] += rcp * (-v.Q) / v.cells.size();
      lumpB[c] += rcp * (-v.Q) / v.cells.size() * C.Tamb;
    }
  }
  std::vector<double> hrZone(zoneMrt.size());
  for (size_t z = 0; z < zoneMrt.size(); z++) hrZone[z] = 4 * SIGMA * std::pow(zoneMrt[z] + 273.15, 3);
#pragma omp parallel for schedule(dynamic, 1)
  for (int k = 0; k < nz; k++)
    for (int j = 0; j < ny; j++)
      for (int i = 0; i < nx; i++) {
        const size_t c = M.idx(i, j, k);
        double nbA[6] = {0, 0, 0, 0, 0, 0};
        S.aW[c] = S.aE[c] = S.aS[c] = S.aN[c] = S.aB[c] = S.aT[c] = 0;
        const CellKind kc = CellKind(M.kind[c]);
        const Material& mc = M.m(c);
        if (kc == OUTSIDE || mc.fixed) {
          S.active[c] = 0;
          S.aP[c] = 1;
          b[c] = kc == OUTSIDE ? 0 : mc.fixedT;
          continue;
        }
        S.active[c] = 1;
        double aP = 0, bb = qVol[c];
        for (int dir = 0; dir < 6; dir++) {
          const int a = dir / 2, side = dir % 2;
          const size_t f = side ? faceIndex(a, i + E[a][0], j + E[a][1], k + E[a][2]) : faceIndex(a, i, j, k);
          const double Fout = rcp * vel[a][f] * h2 * (side ? 1.0 : -1.0);
          const int64_t nb = M.nb(c, dir);
          const CellKind kn = nb < 0 ? OUTSIDE : CellKind(M.kind[size_t(nb)]);
          const uint8_t fs = fstat[a][f];
          if (kc == FLUID) {
            if (kn == FLUID) {
              const double kt = rcp / F.prT * 0.5 * (nut[c] + nut[size_t(nb)]);
              const double G = (F.k + kt) * h;
              aP += G + std::max(-Fout, 0.0);
              nbA[dir] = G + std::max(-Fout, 0.0);
            } else if (kn == SOLID) {
              if (fs == F_FIXED) {  // prescribed face: the air comes in at its inflow temperature
                aP += std::max(-Fout, 0.0);
                bb += std::max(-Fout, 0.0) * tFixed[a][f];
                continue;
              }
              const size_t s = size_t(nb);
              const Material& ms = M.m(s);
              const double gf = filmCoefficient(s, c, dir ^ 1) * h2;
              const double gr = C.radiation ? ms.eps * hrZone[M.zone[c]] * h2 : 0.0;
              if (ms.fixed) {
                aP += gf;
                bb += gf * ms.fixedT;
              } else {
                const double gs = 2 * ms.k * h;
                const double sum = gs + gf + gr;
                if (sum <= 0) continue;
                const double Gsa = gs * gf / sum, Gar = gf * gr / sum;
                aP += Gsa + Gar;
                nbA[dir] = Gsa;
                bb += Gar * zoneMrt[M.zone[c]];
              }
            } else {
              // Port faces: inflow at the supply temperature, outflow at the cell's.
              if (fs == F_FIXED) {
                aP += std::max(-Fout, 0.0);
                bb += std::max(-Fout, 0.0) * tFixed[a][f];
              }
            }
          } else {  // solid
            const double gsc = 2 * mc.k * h;
            if (kn == FLUID) {
              if (fs == F_FIXED) continue;
              const size_t fl = size_t(nb);
              const double gf = filmCoefficient(c, fl, dir) * h2;
              const double gr = C.radiation ? mc.eps * hrZone[M.zone[fl]] * h2 : 0.0;
              const double sum = gsc + gf + gr;
              if (sum <= 0) continue;
              const double Gsa = gsc * gf / sum, Gsr = gsc * gr / sum;
              aP += Gsa + Gsr;
              nbA[dir] = Gsa;
              bb += Gsr * zoneMrt[M.zone[fl]];
            } else if (kn == SOLID) {
              const size_t s = size_t(nb);
              const Material& ms = M.m(s);
              double R = 0;
              for (const auto& ct : M.contacts)
                if ((ct.a == M.part[c] && ct.b == M.part[s]) || (ct.b == M.part[c] && ct.a == M.part[s])) R = ct.R;
              if (mc.k <= 0 || (ms.k <= 0 && !ms.fixed)) continue;
              const double res = 0.5 * h / mc.k + (ms.fixed ? 0.0 : 0.5 * h / ms.k) + R;
              const double G = h2 / res;
              aP += G;
              if (ms.fixed) bb += G * ms.fixedT;
              else nbA[dir] = G;
            } else if (nb >= 0) {
              double G = 0, Teq = 0;
              if (outerFace(mc, M.m(size_t(nb)), dir, G, Teq)) {
                aP += G;
                bb += G * Teq;
              }
            }
          }
        }
        if (kc == FLUID) {
          aP += lumpA[c];
          bb += lumpB[c];
        } else if (mc.stream && mc.streamG > 0 && std::fabs(Qn) > 0) {
          const double g = mc.streamG * streamScale(mc);
          aP += g;
          bb += g * (Qn >= 0 ? tTake : tSlot);
        }
        // A cell coupled to nothing (an adiabatic solid) keeps its temperature.
        if (aP <= 0) {
          S.active[c] = 0;
          S.aP[c] = 1;
          b[c] = T[c];
          continue;
        }
        // Only the air is under-relaxed (buoyancy coupling); the solids are solved as they are.
        const double aPr = kc == FLUID ? aP / alpha : aP;
        S.aP[c] = aPr;
        b[c] = bb + (aPr - aP) * T[c];
        S.aW[c] = nbA[0]; S.aE[c] = nbA[1]; S.aS[c] = nbA[2]; S.aN[c] = nbA[3]; S.aB[c] = nbA[4]; S.aT[c] = nbA[5];
      }
  // Couplings into fixed or outside cells are not unknowns: they were moved to b above.
#pragma omp parallel for schedule(static)
  for (size_t c = 0; c < n; c++) {
    if (!S.active[c]) continue;
    for (int dir = 0; dir < 6; dir++) {
      const int64_t nb = M.nb(c, dir);
      if (nb < 0) continue;
      if (S.active[size_t(nb)]) continue;
      double* a = dir == 0 ? &S.aW[c] : dir == 1 ? &S.aE[c] : dir == 2 ? &S.aS[c] : dir == 3 ? &S.aN[c] : dir == 4 ? &S.aB[c] : &S.aT[c];
      if (*a != 0) { b[c] += *a * T[size_t(nb)]; *a = 0; }
    }
  }
}

void Solver::updateMrt() {
  if (!C.radiation) return;
  const size_t nz_ = zoneMrt.size();
  std::vector<double> num(nz_, 0.0), den(nz_, 0.0);
  std::vector<double> hrZone(nz_);
  for (size_t z = 0; z < nz_; z++) hrZone[z] = 4 * SIGMA * std::pow(zoneMrt[z] + 273.15, 3);
  const double h2 = h * h;
  for (size_t c = 0; c < n; c++) {
    if (M.kind[c] != SOLID) continue;
    const Material& mc = M.m(c);
    for (int dir = 0; dir < 6; dir++) {
      const int64_t nb = M.nb(c, dir);
      if (nb < 0 || M.kind[size_t(nb)] != FLUID) continue;
      const int a = dir / 2, side = dir % 2;
      int i, j, k;
      M.ijk(c, i, j, k);
      const size_t f = side ? faceIndex(a, i + E[a][0], j + E[a][1], k + E[a][2]) : faceIndex(a, i, j, k);
      if (fstat[a][f] == F_FIXED) continue;
      const size_t fl = size_t(nb);
      const int z = M.zone[fl];
      const double gr = mc.eps * hrZone[z] * h2;
      if (gr <= 0) continue;
      const double gf = filmCoefficient(c, fl, dir) * h2;
      const double gs = mc.fixed ? 1e12 : 2 * mc.k * h;
      const double Tf = (gs * T[c] + gf * T[fl] + gr * zoneMrt[z]) / (gs + gf + gr);
      num[z] += gr * Tf;
      den[z] += gr;
    }
  }
  for (size_t z = 0; z < nz_; z++)
    if (den[z] > 0) zoneMrt[z] = num[z] / den[z];
}

void Solver::solveEnergy() {
  const auto t0 = std::chrono::steady_clock::now();
  updateInflowTemps();
  assembleEnergy(tS_, tB_);
  const auto t1 = std::chrono::steady_clock::now();
  tMg_.optimalScaling = false;
  tMg_.fixedScale = 1.5;
  tMg_.build(tS_, false, 250);
  const auto t2 = std::chrono::steady_clock::now();
  const SolveStats ts = solveBiCGStab(tS_, T, tB_, C.tTol, C.tMaxIt, tMg_);
  const auto t3 = std::chrono::steady_clock::now();
  updateMrt();
  const auto t4 = std::chrono::steady_clock::now();
  if (std::getenv("IOBSIM_DEBUG")) {
    auto d = [](auto a, auto b) { return std::chrono::duration<double>(b - a).count(); };
    std::printf("  T: %d its, %.3e -> %.3e; assemble %.3f build %.3f solve %.3f mrt %.3f s\n", ts.iterations, ts.r0, ts.r, d(t0, t1), d(t1, t2), d(t2, t3), d(t3, t4));
  }
  double a = 0;
  for (size_t c : takeCells) a += T[c];
  if (!takeCells.empty()) tTake = a / takeCells.size();
  if (!outlets.empty()) tSlot = outletMean(T);
  // Heat the transfer air takes up in the duct block, as a rise of its temperature.
  double q = 0;
  const double tin = Qn >= 0 ? tTake : tSlot;
  for (size_t c = 0; c < n; c++) {
    const Material& m = M.m(c);
    if (m.stream && M.kind[c] == SOLID) q += m.streamG * streamScale(m) * (T[c] - tin);
  }
  ductHeat = q;
  dTduct = std::fabs(Qn) > 1e-9 ? q / (F.rho * F.cp * std::fabs(Qn)) : 0.0;
}

// Sun through the pane: rays from the clear aperture on the inner face, along the beam, into
// the first solid they meet (report.pane of the grid description).
void Solver::solarBeam() {
  if (!M.desc.has("report")) return;
  const json::Value& pane = M.desc["report"]["pane"];
  const double zIn = pane["inner"].number() * 1e-3;
  const double half = pane["clear"][0].number() * 1e-3;
  const double yc = pane["clear"][1].number() * 1e-3;
  const double d[3] = {-C.sunDir[0], -C.sunDir[1], -C.sunDir[2]};
  // The aperture faces -z: only a beam going into the tower (+z) enters.
  if (d[2] <= 0) return;
  const double total = C.paneTrans * C.window * (2 * half) * (2 * half);
  const double step = 0.5 * h;
  const int ns = std::max(4, int(std::ceil(2 * half / step)));
  const double each = total / (double(ns) * ns);
  for (int a = 0; a < ns; a++)
    for (int bq = 0; bq < ns; bq++) {
      double q[3] = {-half + (a + 0.5) * 2 * half / ns, yc - half + (bq + 0.5) * 2 * half / ns, zIn + 0.01 * h};
      for (int s = 0; s < 4000; s++) {
        q[0] += d[0] * 0.25 * h;
        q[1] += d[1] * 0.25 * h;
        q[2] += d[2] * 0.25 * h;
        const int i = int(std::floor((q[0] - M.origin[0]) / h));
        const int j = int(std::floor((q[1] - M.origin[1]) / h));
        const int k = int(std::floor((q[2] - M.origin[2]) / h));
        if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) break;
        const size_t c = M.idx(i, j, k);
        if (M.kind[c] == FLUID) continue;
        if (M.kind[c] == SOLID) {
          qVol[c] += each;
          sunToHead += each;
        }
        break;
      }
    }
}
