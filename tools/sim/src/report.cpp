// Results: monitors, energy balance, the summary JSON (zones, parts, pane, dew point margins,
// curtain, lumped flows), slices for the page, and the state file for warm starts.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <stdexcept>

#include "solver.hpp"

static const int E[3][3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}};
static const double SIGMA = 5.670e-8;

double Solver::partMean(int part) const {
  double s = 0;
  size_t c0 = 0;
  for (size_t c = 0; c < n; c++)
    if (M.part[c] == part && M.kind[c] == SOLID) { s += T[c]; c0++; }
  return c0 ? s / c0 : NAN;
}

double Solver::partMax(int part) const {
  double m = -1e30;
  for (size_t c = 0; c < n; c++)
    if (M.part[c] == part && M.kind[c] == SOLID) m = std::max(m, T[c]);
  return m > -1e29 ? m : NAN;
}

double Solver::zoneMean(int zone) const {
  double s = 0;
  size_t c0 = 0;
  for (size_t c = 0; c < n; c++)
    if (M.kind[c] == FLUID && M.zone[c] == zone) { s += T[c]; c0++; }
  return c0 ? s / c0 : NAN;
}

double Solver::meanSpeed() const {
  double s = 0;
  size_t c0 = 0;
  for (size_t c = 0; c < n; c++)
    if (M.kind[c] == FLUID) { s += speed[c]; c0++; }
  return c0 ? s / c0 : 0;
}

double Solver::fixedWallHeat(int material) const {
  double q = 0;
  for (size_t c = 0; c < n; c++) {
    if (M.mat[c] != material || M.kind[c] != SOLID) continue;
    for (int dir = 0; dir < 6; dir++) {
      const int64_t nb = M.nb(c, dir);
      if (nb < 0 || M.kind[size_t(nb)] != FLUID) continue;
      const double g = filmCoefficient(c, size_t(nb), dir) * h * h;
      q += g * (T[c] - T[size_t(nb)]);
    }
  }
  return q;
}

static int reportPart(const Model& M, const char* key) {
  if (!M.desc.has("report")) return -1;
  const json::Value& r = M.desc["report"]["parts"];
  return r.has(key) ? int(r[key].number()) : -1;
}

Monitor Solver::monitor(int iter) const {
  Monitor m;
  m.iter = iter;
  m.mass = massResidual(nullptr) / std::max(F.rho * std::max(C.Qin, 1e-6), 1e-12);
  m.Qout = Qout;
  m.Qn = Qn;
  m.Ql = Ql;
  double pin = 0;
  for (size_t f : inletFaces) {
    (void)f;
  }
  m.pOut = pOut;
  const int pane = reportPart(M, "pane"), cam = reportPart(M, "camera"), mot = reportPart(M, "motor");
  m.tPane = pane >= 0 ? partMean(pane) : NAN;
  m.tCamera = cam >= 0 ? partMean(cam) : NAN;
  m.tMotor = mot >= 0 ? partMean(mot) : NAN;
  const int zh = M.zoneIndex("head");
  m.tHead = zh >= 0 ? zoneMean(zh) : NAN;
  const Balance b = energyBalance();
  m.balance = b.scale > 0 ? b.residual / b.scale : 0;
  m.pIn = pin;
  double tm = 0;
  for (size_t c = 0; c < n; c++)
    if (M.kind[c] != OUTSIDE) tm = std::max(tm, std::fabs(T[c]));
  m.tMax = tm;
  return m;
}

// Energy balance relative to the supply temperature (W): what the air carries out against what
// the sources, the outside and the plinth bring in.
Solver::Balance Solver::energyBalance() const {
  Balance B{};
  const double rcp = F.rho * F.cp, h2 = h * h;
  for (size_t f : outletFaces) {
    int i, j, k;
    // The air cell of an outlet face is the lo cell when the outlet points +axis.
    const int a = outletAxis;
    const size_t D0 = fdim[a][0], D1 = fdim[a][1];
    i = int(f % D0);
    j = int((f / D0) % D1);
    k = int(f / (D0 * D1));
    const size_t cell = outletSign > 0 ? M.idx(i - E[a][0], j - E[a][1], k - E[a][2]) : M.idx(i, j, k);
    B.outlet += rcp * outletSign * vel[a][f] * h2 * (T[cell] - C.Tsupply);
  }
  if (!leakCells.empty() && !takeCells.empty()) {
    double t = 0;
    for (size_t c : takeCells) t += T[c];
    t /= takeCells.size();
    B.leak = Ql > 0 ? rcp * Ql * (t - C.Tsupply) : rcp * Ql * (C.Tamb - C.Tsupply);
  }
  for (size_t c = 0; c < n; c++) B.sources += qVol[c];
  const double nE = std::max<size_t>(takeCells.size(), 1);
  (void)nE;
  for (size_t c = 0; c < n; c++) {
    if (M.kind[c] != SOLID) continue;
    const Material& mc = M.m(c);
    if (mc.fixed) continue;
    const double gsc = 2 * mc.k * h;
    for (int dir = 0; dir < 6; dir++) {
      const int64_t nb = M.nb(c, dir);
      if (nb < 0) continue;
      const Material& mo = M.m(size_t(nb));
      if (mo.kind != OUTSIDE) continue;
      if (mo.exposure == EXP_PLINTH) {
        if (mc.k <= 0) continue;
        const double G = h2 / (0.5 * h / mc.k + 1e-3);
        B.plinth += G * (C.Tplinth - T[c]);
      } else if (mo.exposure == EXP_OPEN || mo.exposure == EXP_POCKET) {
        const double hc = C.ho * (mo.exposure == EXP_POCKET ? C.pocketH : 1.0);
        const double fSky = dir == 3 ? 1.0 : dir == 2 ? 0.0 : 0.5;
        const double gc = hc * h2, gsky = C.hr * fSky * h2, ggr = C.hr * (1 - fSky) * h2;
        double Sabs = 0;
        if (C.sun) {
          if (mc.base == "glass") Sabs = C.paneAbs * C.window * h2;
          else {
            const double nrm[6][3] = {{-1, 0, 0}, {1, 0, 0}, {0, -1, 0}, {0, 1, 0}, {0, 0, -1}, {0, 0, 1}};
            const double dd = nrm[dir][0] * C.sunDir[0] + nrm[dir][1] * C.sunDir[1] + nrm[dir][2] * C.sunDir[2];
            const double diff = dir == 3 ? C.diffuse : dir == 2 ? C.sunGround : C.diffVert;
            Sabs = C.alpha * (C.dni * std::max(0.0, dd) + diff) * h2;
          }
        }
        const double go = gc + gsky + ggr;
        const double Teq = (gc * C.Tamb + gsky * C.Tsky + ggr * C.Tground + Sabs) / go;
        const double G = gsc > 0 ? gsc * go / (gsc + go) : 0.0;
        B.outside += G * (Teq - T[c]);
      }
    }
  }
  // Fixed-temperature walls (validation) count as sources.
  for (size_t m = 0; m < M.materials.size(); m++)
    if (M.materials[m].fixed) B.sources += fixedWallHeat(int(m));
  B.residual = B.sources + B.outside + B.plinth - B.outlet - B.leak;
  B.scale = std::fabs(B.sources) + std::fabs(B.outside) + std::fabs(B.plinth);
  B.scale = std::max(B.scale, std::fabs(B.outlet) + std::fabs(B.leak));
  return B;
}

static inline double paneOuterFaceT(const Case& C, double Ts, double k, double h, int dir, bool pocket, double& hcOut) {
  const double hc = C.ho * (pocket ? C.pocketH : 1.0);
  const double fSky = dir == 3 ? 1.0 : dir == 2 ? 0.0 : 0.5;
  const double gc = hc, gsky = C.hr * fSky, ggr = C.hr * (1 - fSky);
  const double S = C.sun ? C.paneAbs * C.window : 0;
  const double go = gc + gsky + ggr;
  const double Teq = (gc * C.Tamb + gsky * C.Tsky + ggr * C.Tground + S) / go;
  const double gs = 2 * k / h;
  hcOut = go;
  return (gs * Ts + go * Teq) / (gs + go);
}

void Solver::writeSummary(const std::string& path, double seconds) const {
  json::Writer w;
  w.begin();
  w.str("id", C.id).str("title", C.title).str("case", C.caseId).str("arrangement", C.arrangement).str("joint", C.joint);
  w.num("cellMm", h * 1e3, 4).num("iterations", iterations).boolean("converged", converged).num("seconds", seconds, 4);
  w.begin("grid").num("nx", nx).num("ny", ny).num("nz", nz).num("airCells", double(std::count(M.kind.begin(), M.kind.end(), uint8_t(FLUID))), 12).end();
  w.begin("models").boolean("turbulence", C.turbulence).str("turbulenceModel", "Chen-Xu zero-equation, nu_t = 0.03874 |V| l, Pr_t 0.9")
      .boolean("wallFunction", C.wallFunction).boolean("filmCorrelation", C.filmCorrelation).num("filmL", C.filmL)
      .boolean("radiation", C.radiation).str("radiationModel", "inside faces exchange with the mean radiant temperature of their zone").end();
  // Flows.
  const double rho = F.rho;
  double pin = 0, yin = 0;
  {
    int cnt = 0;
    for (size_t f : inletFaces) {
      const int a = inletAxis;
      const size_t D0 = fdim[a][0], D1 = fdim[a][1];
      const int i = int(f % D0), j = int((f / D0) % D1), k = int(f / (D0 * D1));
      size_t cell = M.idx(i, j, k);
      if (M.kind[cell] != FLUID) cell = M.idx(i - E[a][0], j - E[a][1], k - E[a][2]);
      pin += p[cell];
      double q[3];
      M.centre(cell, q);
      yin += q[1];
      cnt++;
    }
    if (cnt) { pin /= cnt; yin /= cnt; }
  }
  const double stackIn = F.rho * F.beta * (C.Tamb - F.T0) * F.g * (yin - yOut);
  double pTake = 0, pSlot = 0;
  for (size_t c : takeCells) pTake += p[c] / takeCells.size();
  if (!outlets.empty()) pSlot = outletMean(p);
  w.begin("flow")
      .num("supplyM3h", C.Qin * 3600, 5).num("outletM3h", Qout * 3600, 5).num("leakM3h", Ql * 3600, 5).num("transferM3h", Qn * 3600, 5)
      .num("leakShare", C.Qin > 0 ? Ql / C.Qin : 0, 4).num("outletShare", C.Qin > 0 ? Qout / C.Qin : 0, 4)
      .num("supplyPa", pin - stackIn, 5).num("outletPa", pOut, 5).num("channelPa", channelPressure(), 5).num("channelInletPa", pTake, 5).num("slotPa", pSlot, 5)
      .num("slotVelocity", C.slotArea > 0 && !outlets.empty() ? outlets[0].share * Qn / C.slotArea : 0, 4)
      .num("curtainM3h", outlets.empty() ? 0 : outlets[0].share * Qn * 3600, 5).num("bypassM3h", outlets.size() > 1 ? outlets[1].share * Qn * 3600 : 0, 5)
      .num("gapH", C.gapH, 3)
      .num("massResidual", massResidual(nullptr) / std::max(rho * std::max(C.Qin, 1e-6), 1e-12), 3)
      .str("supplyPort", C.supplyPort).str("outletPort", C.outletPort).end();
  // Energy balance.
  const Balance B = energyBalance();
  w.begin("energy").num("sourcesW", B.sources, 5).num("outsideW", B.outside, 5).num("plinthW", B.plinth, 5)
      .num("outletW", B.outlet, 5).num("leakW", B.leak, 5).num("residualW", B.residual, 4)
      .num("relative", B.scale > 0 ? B.residual / B.scale : 0, 3).num("sunThroughPaneW", sunToHead, 4)
      .num("ductHeatW", ductHeat, 4).num("ductRiseK", dTduct, 4).end();
  // Zones.
  w.begin("zones");
  for (size_t z = 1; z < M.zoneIds.size(); z++) {
    double s = 0, lo = 1e30, hi = -1e30, sp = 0;
    size_t cnt = 0;
    for (size_t c = 0; c < n; c++)
      if (M.kind[c] == FLUID && M.zone[c] == z) {
        s += T[c];
        lo = std::min(lo, T[c]);
        hi = std::max(hi, T[c]);
        sp += speed[c];
        cnt++;
      }
    w.begin(M.zoneIds[z].c_str()).num("mean", cnt ? s / cnt : NAN, 5).num("min", lo, 5).num("max", hi, 5)
        .num("speed", cnt ? sp / cnt : 0, 4).num("mrt", zoneMrt[z], 5).num("cells", double(cnt), 12).end();
  }
  w.end();
  // Parts.
  w.begin("parts");
  if (M.desc.has("report")) {
    for (const auto& kv : *M.desc["report"]["parts"].obj) {
      const int pi = int(kv.second.number());
      if (pi < 0) continue;
      w.begin(kv.first.c_str()).str("id", M.partIds[size_t(pi)]).num("mean", partMean(pi), 5).num("max", partMax(pi), 5).end();
    }
  }
  w.end();
  // Air next to a part (a probe): mean over the air cells that touch it.
  if (M.desc.has("report") && M.desc["report"].has("airAround")) {
    w.begin("airAround");
    for (const auto& kv : *M.desc["report"]["airAround"].obj) {
      const int pi = int(kv.second.number());
      double s = 0;
      int cnt = 0;
      if (pi >= 0) {
        std::vector<uint8_t> seen(n, 0);
        for (size_t c = 0; c < n; c++) {
          if (M.part[c] != pi || M.kind[c] != SOLID) continue;
          for (int dir = 0; dir < 6; dir++) {
            const int64_t nb = M.nb(c, dir);
            if (nb < 0 || M.kind[size_t(nb)] != FLUID || seen[size_t(nb)]) continue;
            seen[size_t(nb)] = 1;
            s += T[size_t(nb)];
            cnt++;
          }
        }
      }
      w.num(kv.first.c_str(), cnt ? s / cnt : NAN, 5);
    }
    w.end();
  }
  // Pane: inner and outer face temperatures over the clear aperture and the whole pane.
  if (M.desc.has("report")) {
    const json::Value& pr = M.desc["report"]["pane"];
    const int pp = int(pr["part"].number());
    const double half = pr["clear"][0].number() * 1e-3, yc = pr["clear"][1].number() * 1e-3;
    double inS = 0, inMin = 1e30, outS = 0, outMin = 1e30, filmS = 0, airS = 0, inAll = 1e30, outAll = 1e30;
    int inN = 0, outN = 0;
    const double hr0 = 4 * SIGMA;
    for (size_t c = 0; c < n; c++) {
      if (M.part[c] != pp || M.kind[c] != SOLID) continue;
      double q[3];
      M.centre(c, q);
      const bool clear = std::fabs(q[0]) <= half && std::fabs(q[1] - yc) <= half;
      const Material& mc = M.m(c);
      for (int dir = 0; dir < 6; dir++) {
        const int64_t nb = M.nb(c, dir);
        if (nb < 0) continue;
        const size_t o = size_t(nb);
        if (M.kind[o] == FLUID && (dir == 4 || dir == 5)) {
          const double gf = filmCoefficient(c, o, dir);
          const double z = zoneMrt[M.zone[o]];
          const double gr = C.radiation ? mc.eps * hr0 * std::pow(z + 273.15, 3) : 0;
          const double gs = 2 * mc.k / h;
          const double Tf = (gs * T[c] + gf * T[o] + gr * z) / (gs + gf + gr);
          inAll = std::min(inAll, Tf);
          if (clear) { inS += Tf; inMin = std::min(inMin, Tf); filmS += gf; airS += T[o]; inN++; }
        } else if (M.kind[o] == OUTSIDE && (dir == 4 || dir == 5)) {
          const Material& mo = M.m(o);
          if (mo.exposure != EXP_OPEN && mo.exposure != EXP_POCKET) continue;
          double go;
          const double Tf = paneOuterFaceT(C, T[c], mc.k, h, dir, mo.exposure == EXP_POCKET, go);
          outAll = std::min(outAll, Tf);
          if (clear) { outS += Tf; outMin = std::min(outMin, Tf); outN++; }
        }
      }
    }
    w.begin("pane")
        .num("innerMean", inN ? inS / inN : NAN, 5).num("innerMin", inN ? inMin : NAN, 5).num("innerMinAll", inAll < 1e29 ? inAll : NAN, 5)
        .num("outerMean", outN ? outS / outN : NAN, 5).num("outerMin", outN ? outMin : NAN, 5).num("outerMinAll", outAll < 1e29 ? outAll : NAN, 5)
        .num("innerFilm", inN ? filmS / inN : NAN, 4).num("airNextToPane", inN ? airS / inN : NAN, 5)
        .num("dewIn", C.dewIn, 4).num("dewOut", C.dewOut, 4)
        .num("innerMargin", inN ? inMin - C.dewIn : NAN, 4).num("outerMargin", outN ? outMin - C.dewOut : NAN, 4).end();
  }
  // Curtain: upward air flow within depth of the inner pane face across the clear width.
  if (M.desc.has("report") && M.desc["report"].has("curtain")) {
    const json::Value& cu = M.desc["report"]["curtain"];
    const double half = cu["x"].number() * 1e-3, z0 = cu["z0"].number() * 1e-3, depth = cu["depth"].number() * 1e-3;
    w.beginArray("curtain");
    for (size_t yi = 0; yi < cu["ys"].size(); yi++) {
      const double y = cu["ys"][yi].number() * 1e-3;
      const int j = int(std::floor((y - M.origin[1]) / h));
      double qUp = 0, qNet = 0, vFirst = 0, tNear = 0;
      int nFirst = 0, nNear = 0;
      for (int k = 0; k < nz; k++) {
        const double zc = M.origin[2] + (k + 0.5) * h;
        if (zc < z0 || zc > z0 + depth) continue;
        const bool first = zc < z0 + h;
        for (int i = 0; i < nx; i++) {
          const double xc = M.origin[0] + (i + 0.5) * h;
          if (std::fabs(xc) > half) continue;
          const size_t c = M.idx(i, j, k);
          if (M.kind[c] != FLUID) continue;
          double v[3];
          cellVelocity(c, v);
          qNet += v[1] * h * h;
          qUp += std::max(v[1], 0.0) * h * h;
          tNear += T[c];
          nNear++;
          if (first) { vFirst += v[1]; nFirst++; }
        }
      }
      w.begin().num("y", y * 1e3, 5).num("upM3h", qUp * 3600, 4).num("netM3h", qNet * 3600, 4)
          .num("share", std::fabs(Qn) > 0 && !outlets.empty() ? qNet / (std::fabs(Qn) * outlets[0].share) : 0, 3)
          .num("vFirst", nFirst ? vFirst / nFirst : 0, 4).num("airT", nNear ? tNear / nNear : NAN, 5).end();
    }
    w.endArray();
  }
  // Convergence history (monitor records).
  w.beginArray("history");
  for (const auto& m : history) {
    w.begin().num("it", m.iter).num("mass", m.mass, 3).num("Qn", m.Qn * 3600, 4).num("Ql", m.Ql * 3600, 4)
        .num("pane", m.tPane, 5).num("camera", m.tCamera, 5).num("motor", m.tMotor, 5).num("head", m.tHead, 5).num("balance", m.balance, 3).end();
  }
  w.endArray();
  w.end();
  std::ofstream f(path);
  if (!f) throw std::runtime_error("cannot write " + path);
  f << w.text() << "\n";
}

// Slices: per plane uint16 temperature ((T + 50) * 100, 65535 = outside) and the two in-plane
// velocity components as int16 mm/s, each nb * nc values, b fastest; the index goes to
// <stem>.slices.json.
void Solver::writeSlices(const std::string& stem) const {
  if (!M.desc.has("slices")) return;
  const json::Value& sl = M.desc["slices"];
  std::ofstream bin(stem + ".slices.bin", std::ios::binary);
  if (!bin) throw std::runtime_error("cannot write " + stem + ".slices.bin");
  json::Writer w;
  w.begin();
  w.str("bin", stem.substr(stem.find_last_of('/') + 1) + ".slices.bin");
  w.num("cellMm", h * 1e3, 4);
  w.beginArray("origin").num(M.origin[0] * 1e3, 6).num(M.origin[1] * 1e3, 6).num(M.origin[2] * 1e3, 6).endArray();
  w.beginArray("dims").num(nx).num(ny).num(nz).endArray();
  w.str("encoding", "uint16 T: (T + 50) * 100, 65535 outside; int16 velocity mm/s; b fastest");
  w.beginArray("slices");
  size_t offset = 0;
  const char* names[3] = {"x", "y", "z"};
  const int dims[3] = {nx, ny, nz};
  for (int a = 0; a < 3; a++) {
    if (!sl.has(names[a])) continue;
    const int b = a == 0 ? 1 : 0, c = a == 2 ? 1 : 2;
    for (size_t q = 0; q < sl[names[a]].size(); q++) {
      const double at = sl[names[a]][q].number() * 1e-3;
      const int ia = int(std::floor((at - M.origin[a]) / h));
      if (ia < 0 || ia >= dims[a]) continue;
      const int nb = dims[b], nc = dims[c];
      std::vector<uint16_t> tq(size_t(nb) * nc);
      std::vector<int16_t> vb(size_t(nb) * nc), vc(size_t(nb) * nc);
      for (int ic = 0; ic < nc; ic++)
        for (int ib = 0; ib < nb; ib++) {
          int ijk[3];
          ijk[a] = ia;
          ijk[b] = ib;
          ijk[c] = ic;
          const size_t cell = M.idx(ijk[0], ijk[1], ijk[2]);
          const size_t o = size_t(ib) + size_t(nb) * ic;
          if (M.kind[cell] == OUTSIDE) { tq[o] = 65535; vb[o] = vc[o] = 0; continue; }
          tq[o] = uint16_t(std::clamp((T[cell] + 50.0) * 100.0, 0.0, 65534.0));
          if (M.kind[cell] == FLUID) {
            double v[3];
            cellVelocity(cell, v);
            vb[o] = int16_t(std::clamp(v[b] * 1000.0, -32767.0, 32767.0));
            vc[o] = int16_t(std::clamp(v[c] * 1000.0, -32767.0, 32767.0));
          } else {
            vb[o] = vc[o] = 0;
          }
        }
      bin.write(reinterpret_cast<const char*>(tq.data()), tq.size() * 2);
      bin.write(reinterpret_cast<const char*>(vb.data()), vb.size() * 2);
      bin.write(reinterpret_cast<const char*>(vc.data()), vc.size() * 2);
      w.begin().str("axis", names[a]).num("at", (M.origin[a] + (ia + 0.5) * h) * 1e3, 6).num("index", ia)
          .str("u", names[b]).str("v", names[c]).num("nu", nb).num("nv", nc).num("offset", double(offset), 15).end();
      offset += size_t(nb) * nc * 6;
    }
  }
  w.endArray();
  w.end();
  std::ofstream js(stem + ".slices.json");
  js << w.text() << "\n";
}

// State: "IOBSIMS1", nx ny nz (int32), h and origin (double), Qn Ql pOut, T and p per cell,
// the face velocities per axis.
void Solver::writeState(const std::string& path) const {
  std::ofstream f(path, std::ios::binary);
  if (!f) throw std::runtime_error("cannot write " + path);
  f.write("IOBSIMS1", 8);
  const int32_t d[3] = {nx, ny, nz};
  f.write(reinterpret_cast<const char*>(d), sizeof d);
  const double hd[7] = {h, M.origin[0], M.origin[1], M.origin[2], Qn, Ql, pOut};
  f.write(reinterpret_cast<const char*>(hd), sizeof hd);
  f.write(reinterpret_cast<const char*>(T.data()), n * sizeof(double));
  f.write(reinterpret_cast<const char*>(p.data()), n * sizeof(double));
  for (int a = 0; a < 3; a++) f.write(reinterpret_cast<const char*>(vel[a].data()), fn[a] * sizeof(double));
}

// Reads a state of this grid, or of another grid of the same site (a coarser run): values at
// the cell and face centres of this grid from the cell of the other grid that holds them.
bool Solver::readState(const std::string& path) {
  std::ifstream f(path, std::ios::binary);
  if (!f) return false;
  char head[8];
  f.read(head, 8);
  if (std::memcmp(head, "IOBSIMS1", 8) != 0) throw std::runtime_error(path + ": not a state file");
  int32_t d[3];
  f.read(reinterpret_cast<char*>(d), sizeof d);
  double hd[7];
  f.read(reinterpret_cast<char*>(hd), sizeof hd);
  const size_t m = size_t(d[0]) * d[1] * d[2];
  std::vector<double> T2(m), p2(m);
  f.read(reinterpret_cast<char*>(T2.data()), m * sizeof(double));
  f.read(reinterpret_cast<char*>(p2.data()), m * sizeof(double));
  std::array<std::vector<double>, 3> v2;
  size_t fm[3];
  for (int a = 0; a < 3; a++) {
    fm[a] = size_t(d[0] + E[a][0]) * (d[1] + E[a][1]) * (d[2] + E[a][2]);
    v2[a].resize(fm[a]);
    f.read(reinterpret_cast<char*>(v2[a].data()), fm[a] * sizeof(double));
  }
  if (!f) throw std::runtime_error(path + ": truncated");
  Qn = hd[4];
  Ql = hd[5];
  pOut = hd[6];
  const double h2 = hd[0], o2[3] = {hd[1], hd[2], hd[3]};
  const bool sameGridLater = d[0] == nx && d[1] == ny && d[2] == nz && std::fabs(hd[0] - h) < 1e-9;
  auto cellOf = [&](const double q[3], int& i, int& j, int& k) {
    i = int(std::floor((q[0] - o2[0]) / h2));
    j = int(std::floor((q[1] - o2[1]) / h2));
    k = int(std::floor((q[2] - o2[2]) / h2));
    i = std::clamp(i, 0, d[0] - 1);
    j = std::clamp(j, 0, d[1] - 1);
    k = std::clamp(k, 0, d[2] - 1);
  };
#pragma omp parallel for schedule(static)
  for (size_t c = 0; c < n; c++) {
    if (M.kind[c] == OUTSIDE || M.m(c).fixed) continue;
    double q[3];
    M.centre(c, q);
    int i, j, k;
    cellOf(q, i, j, k);
    const size_t c2 = size_t(i) + size_t(d[0]) * (size_t(j) + size_t(d[1]) * k);
    T[c] = T2[c2];
    if (M.kind[c] == FLUID && sameGridLater) p[c] = p2[c2];
  }
  // Face velocities from the face of the other grid nearest to each face; on another grid they
  // are made mass conserving afterwards (projection) and the flow settles for a few
  // iterations before the energy is solved again.
  const bool sameGrid = d[0] == nx && d[1] == ny && d[2] == nz && std::fabs(h2 - h) < 1e-9;
  if (!sameGrid) warmup = 20;
  for (int a = 0; a < 3; a++) {
#pragma omp parallel for schedule(static)
    for (int k = 0; k < fdim[a][2]; k++)
      for (int j = 0; j < fdim[a][1]; j++)
        for (int i = 0; i < fdim[a][0]; i++) {
          const size_t fi = faceIndex(a, i, j, k);
          if (fstat[a][fi] != F_ACTIVE) continue;
          double q[3] = {M.origin[0] + (i + 0.5) * h, M.origin[1] + (j + 0.5) * h, M.origin[2] + (k + 0.5) * h};
          q[a] -= 0.5 * h;
          // The face of the other grid nearest along the axis, in the cell that holds q.
          double qq[3] = {q[0], q[1], q[2]};
          int ci, cj, ck;
          cellOf(qq, ci, cj, ck);
          int g[3] = {ci, cj, ck};
          const double rel = (q[a] - o2[a]) / h2 - g[a];
          if (rel > 0.5) g[a] += 1;
          const size_t f2 = size_t(g[0]) + size_t(d[0] + E[a][0]) * (size_t(g[1]) + size_t(d[1] + E[a][1]) * g[2]);
          vel[a][fi] = f2 < fm[a] ? v2[a][f2] : 0.0;
        }
  }
  setOutletVelocities();
  if (!sameGrid) solvePressure(true);
  return true;
}
