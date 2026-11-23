// Solver setup: face status, patches, wall distance, heat sources, first fields.
#include <algorithm>
#include <cmath>
#include <limits>
#include <stdexcept>

#include "solver.hpp"

static const int E[3][3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}};

Solver::Solver(const Model& model, const Case& c, const Fluid& f) : M(model), C(c), F(f) {
  nx = M.nx;
  ny = M.ny;
  nz = M.nz;
  n = M.n;
  h = M.h;
  for (int a = 0; a < 3; a++) {
    fdim[a][0] = nx + E[a][0];
    fdim[a][1] = ny + E[a][1];
    fdim[a][2] = nz + E[a][2];
    fn[a] = size_t(fdim[a][0]) * fdim[a][1] * fdim[a][2];
    vel[a].assign(fn[a], 0.0);
    fstat[a].assign(fn[a], F_WALL);
    dcoef[a].assign(fn[a], 0.0);
    momB_[a].assign(fn[a], 0.0);
  }
  p.assign(n, 0.0);
  pc.assign(n, 0.0);
  T.assign(n, C.Tsupply);
  speed.assign(n, 0.0);
  nut.assign(n, 0.0);
  muWall.assign(n, F.mu);
  qVol.assign(n, 0.0);
  isTake.assign(n, 0);
  zoneMrt.assign(M.zoneIds.size(), C.Tsupply);
  buildFaces();
  buildPatches();
  computeWallDistance();
  buildSources();
  initFields();
}

void Solver::buildFaces() {
  for (int a = 0; a < 3; a++) {
    auto& st = fstat[a];
#pragma omp parallel for schedule(static)
    for (int k = 0; k < fdim[a][2]; k++)
      for (int j = 0; j < fdim[a][1]; j++)
        for (int i = 0; i < fdim[a][0]; i++) {
          const int li = i - E[a][0], lj = j - E[a][1], lk = k - E[a][2];
          const size_t f = faceIndex(a, i, j, k);
          if (li < 0 || lj < 0 || lk < 0 || i >= nx || j >= ny || k >= nz) { st[f] = F_WALL; continue; }
          st[f] = (M.kind[M.idx(li, lj, lk)] == FLUID && M.kind[M.idx(i, j, k)] == FLUID) ? F_ACTIVE : F_WALL;
        }
  }
}

// Face index (axis a) of a face code cell * 6 + dir, and the cell on the other side.
static void faceOf(const Model& M, int64_t code, int& a, int& i, int& j, int& k, int& sign) {
  const size_t c = size_t(code / 6);
  const int dir = int(code % 6);
  a = dir / 2;
  sign = (dir % 2) ? 1 : -1;
  M.ijk(c, i, j, k);
  if (sign > 0) {
    i += E[a][0];
    j += E[a][1];
    k += E[a][2];
  }
}

void Solver::buildPatches() {
  // Tower alone: the fixed supply and the return port; coupled: links (buildLinks); a closed
  // box (validation): none.
  if (!C.supplyPort.empty()) {
  const Model::Port* in = M.port(C.supplyPort);
  const Model::Port* out = M.port(C.outletPort);
  if (!in || !out) throw std::runtime_error("ports " + C.supplyPort + " / " + C.outletPort + " not in the grid");
  double area = in->faces.size() * h * h;
  for (int64_t code : in->faces) {
    int a, i, j, k, s;
    faceOf(M, code, a, i, j, k, s);
    inletAxis = a;
    const size_t f = faceIndex(a, i, j, k);
    fstat[a][f] = F_FIXED;
    inletFaces.push_back(f);
    // The port cell lies on the side of the face code's direction: flow into the air is -s.
    inletVel = -s * C.Qin / area;
  }
  for (int64_t code : out->faces) {
    int a, i, j, k, s;
    faceOf(M, code, a, i, j, k, s);
    outletAxis = a;
    outletSign = s;
    const size_t f = faceIndex(a, i, j, k);
    fstat[a][f] = F_OUTLET;
    outletFaces.push_back(f);
    double q[3];
    M.centre(size_t(code / 6), q);
    yOut += q[1] / out->faces.size();
  }
  }
  if (M.n > 0 && M.desc.has("patches")) buildLinks();
  for (int64_t c : M.leakCells) {
    leakCells.push_back(size_t(c));
    double q[3];
    M.centre(size_t(c), q);
    yLeak += q[1] / M.leakCells.size();
  }
  for (int64_t c : M.takeCells) {
    takeCells.push_back(size_t(c));
    isTake[size_t(c)] = 1;
  }
  auto addOutlet = [&](const std::vector<int64_t>& codes, double share) {
    if (codes.empty()) return;
    Outlet o;
    o.share = share;
    for (int64_t code : codes) {
      int a, i, j, k, s;
      faceOf(M, code, a, i, j, k, s);
      o.axis = a;
      o.sign = s;
      const size_t f = faceIndex(a, i, j, k);
      fstat[a][f] = F_FIXED;
      o.faces.push_back(f);
      const int64_t cell = M.nb(size_t(code / 6), int(code % 6));
      if (cell < 0 || M.kind[size_t(cell)] != FLUID) throw std::runtime_error("transfer outlet face without air");
      o.cells.push_back(size_t(cell));
    }
    o.gridArea = o.faces.size() * h * h;
    outlets.push_back(o);
  };
  const double slotShare = M.bypassFaces.empty() ? 1.0 : C.slotShare;
  addOutlet(M.slotFaces, slotShare);
  addOutlet(M.bypassFaces, 1.0 - slotShare);
}

// Squared distance transform along one line (Felzenszwalb and Huttenlocher), in cell units;
// f holds 0 at the sites and BIG elsewhere.
static const double BIG = 1e10;
static void edt1(const std::vector<double>& f, std::vector<double>& d, std::vector<int>& v, std::vector<double>& z, int len) {
  int k = 0;
  v[0] = 0;
  z[0] = -1e30;
  z[1] = 1e30;
  for (int q = 1; q < len; q++) {
    double s;
    while (true) {
      const int r = v[k];
      s = ((f[q] + double(q) * q) - (f[r] + double(r) * r)) / (2.0 * (q - r));
      if (s <= z[k] && k > 0) { k--; continue; }
      break;
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e30;
  }
  k = 0;
  for (int q = 0; q < len; q++) {
    while (z[k + 1] < q) k++;
    const int r = v[k];
    d[q] = double(q - r) * (q - r) + f[r];
  }
}

void Solver::computeWallDistance() {
  const double INF = BIG;
  std::vector<double> g(n);
  for (size_t c = 0; c < n; c++) g[c] = M.kind[c] == FLUID ? INF : 0.0;
  const int dims[3] = {nx, ny, nz};
  const size_t strides[3] = {1, size_t(nx), size_t(nx) * ny};
  for (int a = 0; a < 3; a++) {
    if (a == 2 && M.slipZ) continue;
    const int len = dims[a];
    const int b = (a + 1) % 3, cdim = (a + 2) % 3;
#pragma omp parallel
    {
      std::vector<double> f(len), d(len), z(len + 1);
      std::vector<int> v(len);
#pragma omp for schedule(static)
      for (int q2 = 0; q2 < dims[cdim]; q2++)
        for (int q1 = 0; q1 < dims[b]; q1++) {
          const size_t base = q1 * strides[b] + q2 * strides[cdim];
          for (int q = 0; q < len; q++) f[q] = g[base + q * strides[a]];
          // A line with no site keeps INF (distance set by the other axes).
          bool any = false;
          for (int q = 0; q < len; q++) if (f[q] < INF) { any = true; break; }
          if (!any) continue;
          edt1(f, d, v, z, len);
          for (int q = 0; q < len; q++) g[base + q * strides[a]] = d[q];
        }
    }
  }
  wallDist.assign(n, 0.0);
  for (size_t c = 0; c < n; c++) {
    if (M.kind[c] != FLUID) continue;
    const double dist = std::sqrt(std::min(g[c], 1e12)) * h;
    wallDist[c] = std::max(dist - 0.5 * h, 0.5 * h);
  }
}

void Solver::buildSources() {
  for (const auto& kv : C.loads) {
    const int pi = M.partIndex(kv.first);
    if (pi < 0 || kv.second == 0) continue;
    size_t count = 0;
    for (size_t c = 0; c < n; c++) count += (M.part[c] == pi && M.kind[c] == SOLID);
    if (!count) throw std::runtime_error("heat source part has no solid cell: " + kv.first);
    const double w = kv.second / count;
    for (size_t c = 0; c < n; c++)
      if (M.part[c] == pi && M.kind[c] == SOLID) qVol[c] += w;
  }
  if (C.sun && C.solarBeam) solarBeam();
}

void Solver::initFields() {
  for (size_t c = 0; c < n; c++) {
    const Material& m = M.m(c);
    if (m.fixed) T[c] = m.fixedT;
  }
  for (size_t f : inletFaces) vel[inletAxis][f] = inletVel;
  Qn = C.transferDir * 0.8 * C.Qin;
  Ql = 0.0;
  pOut = C.Qin > 0 && !C.outletPort.empty() ? C.outlet.inverse(C.Qin) : 0;
  const double vOut = outletFaces.empty() ? 0 : C.Qin / (outletFaces.size() * h * h);
  for (size_t f : outletFaces) vel[outletAxis][f] = outletSign * vOut;
  setOutletVelocities();
  setLinkVelocities();
  tTake = tSlot = C.Tsupply;
}

void Solver::setOutletVelocities() {
  for (const auto& o : outlets)
    for (size_t f : o.faces) vel[o.axis][f] = o.sign * o.share * Qn / std::max(o.gridArea, 1e-12);
}

// Flow-weighted mean of a cell field over the outlets' air cells.
double Solver::outletMean(const std::vector<double>& fld) const {
  double s = 0;
  for (const auto& o : outlets) {
    if (o.cells.empty()) continue;
    double m = 0;
    for (size_t c : o.cells) m += fld[c];
    s += o.share * m / o.cells.size();
  }
  return s;
}
