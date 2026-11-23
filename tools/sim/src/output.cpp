// After the solution: a passive tracer of the climate unit's outlet air, and the 3D field for
// the page (temperature and velocity of the air cells, quantised).
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <stdexcept>

#include "solver.hpp"

static const int E[3][3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}};

// Share of the air that left the climate unit's outlet (1 at the outlet) and has not yet
// passed a heat source: the air cells touching a heated part take it to 0. Carried by the solved
// flow with its eddy diffusion; the air through the other links, the transfer and the tower
// keeps its share, outside air brings none. At the unit intake it is the cold air that goes
// round without taking up any load. Links tie distant places, so the solve repeats with the
// shares at the link ends from the previous pass.
void Solver::solveTracer() {
  tracer.assign(n, 0.0);
  if (links.empty()) return;
  const double rho = F.rho, cp = F.cp, h2 = h * h, rcp = rho * cp;
  std::vector<uint8_t> wash(n, 0);
  for (size_t c = 0; c < n; c++) {
    if (M.kind[c] != FLUID) continue;
    for (int dir = 0; dir < 6; dir++) {
      const int64_t nb = M.nb(c, dir);
      if (nb >= 0 && M.kind[size_t(nb)] == SOLID && qVol[size_t(nb)] > 0) { wash[c] = 1; break; }
    }
  }
  Stencil S;
  S.resize(nx, ny, nz);
  std::vector<double> b(n, 0.0);
  std::array<std::vector<double>, 3> cFixed;
  for (int a = 0; a < 3; a++) cFixed[a].assign(fn[a], 0.0);
  auto meanOf = [&](const std::vector<size_t>& cells) {
    double s = 0;
    for (size_t c : cells) s += tracer[c];
    return cells.empty() ? 0.0 : s / cells.size();
  };
  Multigrid mg;
  mg.optimalScaling = false;
  mg.fixedScale = 1.5;
  for (int pass = 0; pass < 10; pass++) {
    for (const auto& L : links) {
      // The climate unit (a unit link that can cool) is the source; a heater-only unit passes
      // the share it takes in.
      const double from = L.mode == 2 && L.coolP35 > 0 ? 1.0 : meanOf(L.Q >= 0 ? L.a.cells : L.b.cells);
      const LinkEnd& recv = L.Q >= 0 ? L.b : L.a;
      for (size_t k = 0; k < recv.faces.size(); k++) cFixed[recv.axis[k]][recv.faces[k]] = from;
    }
    const double cTake = meanOf(takeCells);
    for (const auto& o : outlets)
      for (size_t f : o.faces) cFixed[o.axis][f] = cTake;
    const double cOut = outlets.empty() ? 0.0 : [&] { double s = 0; for (const auto& o : outlets) s += o.share * meanOf(o.cells); return s; }();
    std::vector<double> lumpA(n, 0.0), lumpB(n, 0.0);
    const double nE = std::max<size_t>(takeCells.size(), 1);
    for (size_t c : takeCells) {
      if (Qn < 0) { lumpA[c] += rcp * (-Qn) / nE; lumpB[c] += rcp * (-Qn) / nE * cOut; }
      if (!leakCells.empty() && Ql < 0) lumpA[c] += rcp * (-Ql) / nE;
    }
    for (const auto& v : vents)
      if (v.Q < 0)
        for (size_t c : v.cells) lumpA[c] += rcp * (-v.Q) / v.cells.size();
#pragma omp parallel for schedule(static)
    for (int k = 0; k < nz; k++)
      for (int j = 0; j < ny; j++)
        for (int i = 0; i < nx; i++) {
          const size_t c = M.idx(i, j, k);
          double nbA[6] = {0, 0, 0, 0, 0, 0};
          if (M.kind[c] != FLUID || wash[c]) {
            S.active[c] = 0;
            S.aP[c] = 1;
            b[c] = 0;
            tracer[c] = 0;
            S.aW[c] = S.aE[c] = S.aS[c] = S.aN[c] = S.aB[c] = S.aT[c] = 0;
            continue;
          }
          double aP = lumpA[c], bb = lumpB[c];
          for (int dir = 0; dir < 6; dir++) {
            const int a = dir / 2, side = dir % 2;
            const size_t f = side ? faceIndex(a, i + E[a][0], j + E[a][1], k + E[a][2]) : faceIndex(a, i, j, k);
            const double Fout = rcp * vel[a][f] * h2 * (side ? 1.0 : -1.0);
            const int64_t nb = M.nb(c, dir);
            if (nb >= 0 && M.kind[size_t(nb)] == FLUID) {
              const double kt = rcp / F.prT * 0.5 * (nut[c] + nut[size_t(nb)]);
              const double G = (F.k + kt) * h;
              aP += G + std::max(-Fout, 0.0);
              nbA[dir] = G + std::max(-Fout, 0.0);
            } else if (fstat[a][f] == F_FIXED) {
              aP += std::max(-Fout, 0.0);
              bb += std::max(-Fout, 0.0) * cFixed[a][f];
            }
          }
          if (aP <= 0) {
            S.active[c] = 0;
            S.aP[c] = 1;
            b[c] = tracer[c];
            S.aW[c] = S.aE[c] = S.aS[c] = S.aN[c] = S.aB[c] = S.aT[c] = 0;
            continue;
          }
          S.active[c] = 1;
          S.aP[c] = aP;
          b[c] = bb;
          S.aW[c] = nbA[0]; S.aE[c] = nbA[1]; S.aS[c] = nbA[2]; S.aN[c] = nbA[3]; S.aB[c] = nbA[4]; S.aT[c] = nbA[5];
        }
    // Couplings into inactive cells drop out: no flux into solids, and a fixed 0 at the cells
    // along heated parts (their coefficient stays in aP).
#pragma omp parallel for schedule(static)
    for (size_t c = 0; c < n; c++) {
      if (!S.active[c]) continue;
      for (int dir = 0; dir < 6; dir++) {
        const int64_t nb = M.nb(c, dir);
        if (nb >= 0 && !S.active[size_t(nb)]) {
          double* a = dir == 0 ? &S.aW[c] : dir == 1 ? &S.aE[c] : dir == 2 ? &S.aS[c] : dir == 3 ? &S.aN[c] : dir == 4 ? &S.aB[c] : &S.aT[c];
          *a = 0;
        }
      }
    }
    mg.build(S, false, 250);
    solveBiCGStab(S, tracer, b, 1e-6, 60, mg);
  }
}

// 3D field of a run: a bit per cell (air or not), then per air cell in cell order the
// temperature as uint8 over [tLo, tHi] and the three velocity components as int8, 127 *
// sqrt(|v| / vMax) with the sign; the description goes to <stem>.field.json.
void Solver::writeField(const std::string& stem) const {
  double tLo = 1e30, tHi = -1e30, vMax = 0;
  size_t count = 0;
  for (size_t c = 0; c < n; c++) {
    if (M.kind[c] != FLUID) continue;
    tLo = std::min(tLo, T[c]);
    tHi = std::max(tHi, T[c]);
    double v[3];
    cellVelocity(c, v);
    vMax = std::max(vMax, std::sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]));
    count++;
  }
  if (!count) return;
  if (tHi <= tLo) tHi = tLo + 1;
  if (vMax <= 0) vMax = 1;
  std::vector<uint8_t> bits((n + 7) / 8, 0);
  std::vector<uint8_t> vals(count * 4);
  size_t o = 0;
  auto q8 = [&](double x) { const double s = std::sqrt(std::min(1.0, std::fabs(x) / vMax)) * 127; return uint8_t(int8_t(x >= 0 ? std::lround(s) : -std::lround(s))); };
  for (size_t c = 0; c < n; c++) {
    if (M.kind[c] != FLUID) continue;
    bits[c >> 3] |= uint8_t(1u << (c & 7));
    double v[3];
    cellVelocity(c, v);
    vals[o++] = uint8_t(std::clamp(std::lround((T[c] - tLo) / (tHi - tLo) * 255.0), 0L, 255L));
    vals[o++] = q8(v[0]);
    vals[o++] = q8(v[1]);
    vals[o++] = q8(v[2]);
  }
  std::ofstream bin(stem + ".field.bin", std::ios::binary);
  if (!bin) throw std::runtime_error("cannot write " + stem + ".field.bin");
  bin.write(reinterpret_cast<const char*>(bits.data()), bits.size());
  bin.write(reinterpret_cast<const char*>(vals.data()), vals.size());
  json::Writer w;
  w.begin();
  w.str("bin", stem.substr(stem.find_last_of('/') + 1) + ".field.bin");
  w.num("cellMm", h * 1e3, 6);
  w.beginArray("origin").num(M.origin[0] * 1e3, 8).num(M.origin[1] * 1e3, 8).num(M.origin[2] * 1e3, 8).endArray();
  w.beginArray("dims").num(nx).num(ny).num(nz).endArray();
  w.num("count", double(count), 12).num("tLo", tLo, 6).num("tHi", tHi, 6).num("vMax", vMax, 6);
  w.num("bitBytes", double(bits.size()), 12);
  // Where air enters the solved volume: the receiving ends of the links, the supply port and the
  // transfer outlets (the curtain slot, the bypass); their air cells, for particles to start.
  w.beginArray("inlets");
  auto inlet = [&](const std::string& name, double m3h, const std::vector<size_t>& cells) {
    if (cells.empty() || m3h <= 0) return;
    w.begin().str("name", name).num("m3h", m3h, 5).beginArray("cells");
    for (size_t c : cells) w.num(double(c), 12);
    w.endArray().end();
  };
  for (const auto& L : links) inlet(L.name, std::fabs(L.Q) * 3600, L.Q >= 0 ? L.b.cells : L.a.cells);
  if (!inletFaces.empty()) {
    std::vector<size_t> cells;
    const int a = inletAxis;
    for (size_t f : inletFaces) {
      const size_t D0 = fdim[a][0], D1 = fdim[a][1];
      const int i = int(f % D0), j = int((f / D0) % D1), k = int(f / (D0 * D1));
      size_t c = M.idx(i, j, k);
      if (i >= nx || j >= ny || k >= nz || M.kind[c] != FLUID) c = M.idx(i - E[a][0], j - E[a][1], k - E[a][2]);
      cells.push_back(c);
    }
    inlet("supply", C.Qin * 3600, cells);
  }
  if (Qn > 0)
    for (size_t k = 0; k < outlets.size(); k++) inlet(k == 0 ? "curtain slot" : "bypass", outlets[k].share * Qn * 3600, outlets[k].cells);
  w.endArray();
  w.str("encoding", "bit per cell (i + nx (j + ny k), LSB first): air; then per air cell in order T uint8 over tLo..tHi, u v w int8 = sign * 127 sqrt(|v| / vMax)");
  w.end();
  std::ofstream js(stem + ".field.json");
  js << w.text() << "\n";
}
