// Flow: eddy viscosity, lumped patches, momentum on the staggered faces, SIMPLEC pressure
// correction.
#include <algorithm>
#include <cmath>
#include <omp.h>
#include <cstdio>
#include <cstdlib>

#include "solver.hpp"

static const int E[3][3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}};
static const double CHEN_XU = 0.03874;
static const double KAPPA = 0.41, ELOG = 9.8;

void Solver::cellVelocity(size_t c, double v[3]) const {
  int i, j, k;
  M.ijk(c, i, j, k);
  for (int a = 0; a < 3; a++) {
    const size_t lo = faceIndex(a, i, j, k);
    const size_t hi = faceIndex(a, i + E[a][0], j + E[a][1], k + E[a][2]);
    v[a] = 0.5 * (vel[a][lo] + vel[a][hi]);
  }
}

void Solver::updateTurbulence() {
  const double nu = F.mu / F.rho;
  const double y = 0.5 * h;
#pragma omp parallel for schedule(static)
  for (size_t c = 0; c < n; c++) {
    if (M.kind[c] != FLUID) { speed[c] = 0; nut[c] = 0; continue; }
    double v[3];
    cellVelocity(c, v);
    const double s = std::sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    speed[c] = s;
    nut[c] = C.turbulence ? CHEN_XU * s * wallDist[c] : 0.0;
    double mw = F.mu;
    if (C.wallFunction && s > 1e-6) {
      // Log law u / u_tau = ln(E y+) / kappa, solved by fixed point; laminar below y+ 11.
      double ut = std::sqrt(nu * s / y);
      for (int it = 0; it < 8; it++) {
        const double yp = std::max(y * ut / nu, 1.0001);
        ut = KAPPA * s / std::log(ELOG * yp);
      }
      if (y * ut / nu > 11.06) mw = F.rho * ut * ut * y / s;
    }
    muWall[c] = mw;
  }
}

// Mean of a field over a list of cells.
static double meanOver(const std::vector<double>& f, const std::vector<size_t>& cells) {
  if (cells.empty()) return 0;
  double s = 0;
  for (size_t c : cells) s += f[c];
  return s / cells.size();
}

static double transferFlow(const Case& C, double dp) {
  const double a = std::fabs(dp);
  const double q = (-C.R1 + std::sqrt(C.R1 * C.R1 + 4 * C.R2 * a)) / (2 * C.R2);
  return dp >= 0 ? q : -q;
}

// Stack pressure of the outside air between the leak and the outlet: the leak sees the
// inside pressure minus it.
static double stack(const Fluid& F, const Case& C, double dy) {
  return F.rho * F.beta * (C.Tamb - F.T0) * F.g * dy;
}

// Mean pressure of the 360 deg channel: the take cells sit where the riser enters it, the
// lumped way round to the holes loses Rch Q |Q|; the joint all round sees about half of it.
double Solver::channelPressure() const {
  return meanOver(p, takeCells) - 0.5 * C.Rch * Qn * std::fabs(Qn);
}

void Solver::predictLumped() {
  predictLinks();
  const double aL = C.alphaLump;
  Qout = 0;
  for (size_t f : outletFaces) Qout += outletSign * vel[outletAxis][f] * h * h;
  if (!outletFaces.empty()) pOut = (1 - aL) * pOut + aL * C.outlet.inverse(std::max(Qout, 1e-9));
  if (!outlets.empty()) {
    const double dp = meanOver(p, takeCells) - outletMean(p);
    Qn = std::clamp((1 - aL) * Qn + aL * transferFlow(C, dp), -2 * C.Qin, 2 * C.Qin);
    setOutletVelocities();
  }
  // The joint leak leaves the channel where the channel feeds the transfer holes: it sees the
  // channel pressure there (the resolved riser and channel cells are too coarse for their own
  // pressure drop; the booster pressure is reported from the channel pressure).
  if (!leakCells.empty() && !takeCells.empty()) {
    const double dp = channelPressure() - stack(F, C, yLeak - yOut);
    const double q = dp >= 0 ? C.leak.at(dp) : -C.leak.at(-dp);
    Ql = std::clamp((1 - aL) * Ql + aL * q, -2 * C.Qin, 2 * C.Qin);
  }
}

void Solver::assembleMomentum(int a, Stencil& S, std::vector<double>& b) {
  if (S.n != fn[a]) S.resize(fdim[a][0], fdim[a][1], fdim[a][2]);
  const double rho = F.rho, h2 = h * h, alpha = C.alphaU;
  const int* D = fdim[a];
  const std::vector<double>& u = vel[a];
  const std::vector<uint8_t>& st = fstat[a];
  const size_t sa = (a == 0) ? 1 : (a == 1) ? size_t(D[0]) : size_t(D[0]) * D[1];
#pragma omp parallel for schedule(static)
  for (int k = 0; k < D[2]; k++) {
    for (int j = 0; j < D[1]; j++) {
      for (int i = 0; i < D[0]; i++) {
        const size_t f = faceIndex(a, i, j, k);
        double nbA[6] = {0, 0, 0, 0, 0, 0};  // W E S N B T on the face grid
        S.aW[f] = S.aE[f] = S.aS[f] = S.aN[f] = S.aB[f] = S.aT[f] = 0;
        const uint8_t s0 = st[f];
        if (s0 != F_ACTIVE && s0 != F_OUTLET) {
          S.active[f] = 0;
          S.aP[f] = 1;
          b[f] = u[f];
          dcoef[a][f] = 0;
          continue;
        }
        S.active[f] = 1;
        const int fi[3] = {i, j, k};
        const int li = i - E[a][0], lj = j - E[a][1], lk = k - E[a][2];
        const size_t clo = M.idx(li, lj, lk), chi = M.idx(i, j, k);
        const bool loF = M.kind[clo] == FLUID, hiF = M.kind[chi] == FLUID;
        auto mu = [&](size_t c) { return F.mu + rho * nut[c]; };
        double bsrc = 0, aP = 0, aUnknown = 0;
        // Normal direction.
        {
          const size_t fHi = f + sa, fLo = f - sa;
          const double uHi = hiF ? u[fHi] : u[f];
          const double uLo = loF ? u[fLo] : u[f];
          const double Fhi = rho * h2 * 0.5 * (u[f] + uHi);
          const double Flo = rho * h2 * 0.5 * (uLo + u[f]);
          const double Dhi = hiF ? mu(chi) * h : 0;
          const double Dlo = loF ? mu(clo) * h : 0;
          const double aHi = hiF ? Dhi + std::max(-Fhi, 0.0) : 0;
          const double aLo = loF ? Dlo + std::max(Flo, 0.0) : 0;
          aP += aHi + aLo;
          const int dirHi = 2 * a + 1, dirLo = 2 * a;
          if (hiF) {
            const uint8_t sn = st[fHi];
            if (sn == F_ACTIVE || sn == F_OUTLET) { nbA[dirHi] = aHi; aUnknown += aHi; }
            else if (sn == F_FIXED) bsrc += aHi * u[fHi];
          }
          if (loF) {
            const uint8_t sn = st[fLo];
            if (sn == F_ACTIVE || sn == F_OUTLET) { nbA[dirLo] = aLo; aUnknown += aLo; }
            else if (sn == F_FIXED) bsrc += aLo * u[fLo];
          }
        }
        // Tangential directions.
        for (int bdir = 0; bdir < 3; bdir++) {
          if (bdir == a) continue;
          for (int side = 0; side < 2; side++) {
            const int sgn = side ? 1 : -1;
            // b-faces of the two cells on this side (the b grid index of a cell's lo face is
            // the cell's own index; its hi face is one up along b).
            int ql[3] = {li, lj, lk}, qh[3] = {i, j, k};
            if (side) { ql[bdir] += 1; qh[bdir] += 1; }
            double Fb = 0;
            if (loF) Fb += vel[bdir][faceIndex(bdir, ql[0], ql[1], ql[2])];
            if (hiF) Fb += vel[bdir][faceIndex(bdir, qh[0], qh[1], qh[2])];
            Fb *= 0.5 * rho * h2;
            int nf[3] = {fi[0], fi[1], fi[2]};
            nf[bdir] += sgn;
            const bool inRange = nf[bdir] >= 0 && nf[bdir] < D[bdir];
            double coef = 0;
            uint8_t sn = F_WALL;
            size_t fN = 0;
            if (inRange) {
              fN = faceIndex(a, nf[0], nf[1], nf[2]);
              sn = st[fN];
            }
            if (!inRange && bdir == 2 && M.slipZ) {
              coef = 0;
            } else if (sn == F_WALL) {
              double mw = 0;
              int cnt = 0;
              if (loF) { mw += muWall[clo]; cnt++; }
              if (hiF) { mw += muWall[chi]; cnt++; }
              mw = cnt ? mw / cnt : F.mu;
              coef = 2 * mw * h + std::max(sgn > 0 ? -Fb : Fb, 0.0);
            } else {
              // Edge viscosity: mean over the air cells around the edge.
              double ms = 0;
              int cnt = 0;
              const size_t cells[4] = {clo, chi,
                                       M.idx(li + (bdir == 0 ? sgn : 0), lj + (bdir == 1 ? sgn : 0), lk + (bdir == 2 ? sgn : 0)),
                                       M.idx(i + (bdir == 0 ? sgn : 0), j + (bdir == 1 ? sgn : 0), k + (bdir == 2 ? sgn : 0))};
              for (size_t cc : cells)
                if (M.kind[cc] == FLUID) { ms += mu(cc); cnt++; }
              coef = (cnt ? ms / cnt : F.mu) * h + std::max(sgn > 0 ? -Fb : Fb, 0.0);
            }
            aP += coef;
            const int dir = 2 * bdir + side;
            if (sn == F_ACTIVE || sn == F_OUTLET) { nbA[dir] = coef; aUnknown += coef; }
            else if (sn == F_FIXED) bsrc += coef * u[fN];
          }
        }
        // Pressure, with the outlet's ghost pressure pOut.
        const double pLo = loF ? p[clo] : pOut;
        const double pHi = hiF ? p[chi] : pOut;
        bsrc += (pLo - pHi) * h2;
        if (a == 1 && loF && hiF) bsrc += rho * F.g * F.beta * (0.5 * (T[clo] + T[chi]) - F.T0) * h2 * h;
        // Under-relaxation; SIMPLEC d.
        const double aPr = aP / alpha;
        S.aP[f] = aPr;
        b[f] = bsrc + (aPr - aP) * u[f];
        dcoef[a][f] = h2 / std::max(aPr - aUnknown, 1e-30);
        S.aW[f] = nbA[0]; S.aE[f] = nbA[1]; S.aS[f] = nbA[2]; S.aN[f] = nbA[3]; S.aB[f] = nbA[4]; S.aT[f] = nbA[5];
        // Coefficients towards the other axes' grid layout: the stencil's W/E are x, S/N y,
        // B/T z, the same on every face grid.
      }
    }
  }
}

void Solver::solveMomentum() {
  for (int a = 0; a < 3; a++) assembleMomentum(a, mom_[a], momB_[a]);
  // The slot jet keeps its momentum on a coarse grid: the faces above the slot get the
  // difference between the drawn slot and the grid slot.
  if (!outlets.empty() && C.slotArea > 0 && outlets[0].gridArea > C.slotArea) {
    const Outlet& o = outlets[0];
    const double q = std::fabs(Qn) * o.share;
    const double extra = F.rho * q * (q / C.slotArea - q / o.gridArea) / o.faces.size();
    const int a = o.axis;
    const size_t sa = (a == 0) ? 1 : (a == 1) ? size_t(fdim[a][0]) : size_t(fdim[a][0]) * fdim[a][1];
    const double sign = Qn >= 0 ? o.sign : -o.sign;
    for (size_t fs : o.faces) {
      const size_t fa = o.sign > 0 ? fs + sa : fs - sa;
      if (fstat[a][fa] == F_ACTIVE) momB_[a][fa] += sign * extra;
    }
  }
  for (int a = 0; a < 3; a++) smooth(mom_[a], vel[a], momB_[a], C.momSweeps, false);
}

// Mass imbalance per air cell (kg/s, out minus in), and its sum of magnitudes.
double Solver::massResidual(std::vector<double>* res) const {
  const double rho = F.rho, h2 = h * h;
  const double nE = takeCells.size();
  double sum = 0;
  std::vector<double> sink(n, 0.0);
  for (size_t c : takeCells) sink[c] += (Qn + (leakCells.empty() ? 0.0 : Ql)) / nE;
  for (const auto& v : vents)
    for (size_t c : v.cells) sink[c] += v.Q / v.cells.size();
#pragma omp parallel for reduction(+ : sum) schedule(static)
  for (size_t c = 0; c < n; c++) {
    if (M.kind[c] != FLUID) { if (res) (*res)[c] = 0; continue; }
    int i, j, k;
    M.ijk(c, i, j, k);
    double m = 0;
    for (int a = 0; a < 3; a++) {
      m += vel[a][faceIndex(a, i + E[a][0], j + E[a][1], k + E[a][2])] - vel[a][faceIndex(a, i, j, k)];
    }
    m = rho * (m * h2 + sink[c]);
    if (res) (*res)[c] = m;
    sum += std::fabs(m);
  }
  return sum;
}

double Solver::solvePressure(bool projectOnly) {
  if (pS_.n != n) {
    pS_.resize(nx, ny, nz);
    pB_.assign(n, 0.0);
  }
  const double rho = F.rho, h2 = h * h;
  if (projectOnly) {
    for (int a = 0; a < 3; a++)
      for (size_t f = 0; f < fn[a]; f++)
        dcoef[a][f] = (fstat[a][f] == F_ACTIVE || fstat[a][f] == F_OUTLET) ? 1.0 / (rho * h2) : 0.0;
  }
  std::vector<double> res(n);
  const double total = massResidual(&res);
#pragma omp parallel for schedule(static)
  for (int k = 0; k < nz; k++)
    for (int j = 0; j < ny; j++)
      for (int i = 0; i < nx; i++) {
        const size_t c = M.idx(i, j, k);
        double nbA[6] = {0, 0, 0, 0, 0, 0};
        if (M.kind[c] != FLUID) {
          pS_.active[c] = 0;
          pS_.aP[c] = 1;
          pB_[c] = 0;
          pS_.aW[c] = pS_.aE[c] = pS_.aS[c] = pS_.aN[c] = pS_.aB[c] = pS_.aT[c] = 0;
          continue;
        }
        double ap = 0;
        for (int a = 0; a < 3; a++) {
          for (int side = 0; side < 2; side++) {
            const size_t f = side ? faceIndex(a, i + E[a][0], j + E[a][1], k + E[a][2]) : faceIndex(a, i, j, k);
            const uint8_t s = fstat[a][f];
            if (s == F_ACTIVE) {
              const double co = std::getenv("IOBSIM_LAPLACE") ? 1.0 : rho * h2 * dcoef[a][f];
              nbA[2 * a + side] = co;
              ap += co;
            } else if (s == F_OUTLET) {
              ap += rho * h2 * dcoef[a][f];
            }
          }
        }
        pS_.active[c] = 1;
        pS_.aP[c] = ap;
        pS_.aW[c] = nbA[0]; pS_.aE[c] = nbA[1]; pS_.aS[c] = nbA[2]; pS_.aN[c] = nbA[3]; pS_.aB[c] = nbA[4]; pS_.aT[c] = nbA[5];
        pB_[c] = -res[c];
      }
  pS_.lr.clear();
  double dQl = 0, dQn = 0;
  if (projectOnly) {
    // Groups without an outlet are held by a small diagonal.
    for (size_t c = 0; c < n; c++)
      if (pS_.active[c]) pS_.aP[c] += 1e-6;
  }
  if (!projectOnly && !leakCells.empty() && !takeCells.empty()) {
    const double dp = std::fabs(channelPressure() - stack(F, C, yLeak - yOut));
    dQl = C.leak.slope(std::max(dp, 1e-3));
    LowRank L;
    L.c = rho * dQl;
    for (size_t c : takeCells) { L.idx.push_back(c); L.w.push_back(1.0 / takeCells.size()); }
    pS_.lr.push_back(L);
  }
  if (!projectOnly && !outlets.empty() && !takeCells.empty()) {
    dQn = 1.0 / (C.R1 + 2 * C.R2 * std::fabs(Qn));
    LowRank L;
    L.c = rho * dQn;
    for (size_t c : takeCells) { L.idx.push_back(c); L.w.push_back(1.0 / takeCells.size()); }
    for (const auto& o : outlets)
      for (size_t c : o.cells) { L.idx.push_back(c); L.w.push_back(-o.share / o.cells.size()); }
    pS_.lr.push_back(L);
  }
  // Links with a pressure law couple their two ends; a vent holds its cells to the outside.
  std::vector<double> dQlink(links.size(), 0.0);
  if (!projectOnly) {
    for (size_t li = 0; li < links.size(); li++) {
      const Link& K = links[li];
      if (K.mode != 0) continue;
      dQlink[li] = linkSlope(K);
      LowRank L;
      L.c = rho * dQlink[li];
      for (size_t c : K.a.cells) { L.idx.push_back(c); L.w.push_back(1.0 / K.a.cells.size()); }
      for (size_t c : K.b.cells) { L.idx.push_back(c); L.w.push_back(-1.0 / K.b.cells.size()); }
      pS_.lr.push_back(L);
    }
    for (const auto& v : vents)
      for (size_t c : v.cells) pS_.aP[c] += rho * v.C / v.cells.size();
  }
  // A closed box (the cavity) has no outlet: one cell holds the pressure level.
  if (!projectOnly && outletFaces.empty() && leakCells.empty() && vents.empty()) {
    for (size_t c = 0; c < n; c++)
      if (M.kind[c] == FLUID) { pS_.aP[c] = 2 * pS_.aP[c] + 1e-12; break; }
  }
  pMg_.build(pS_, true, 250);
  std::fill(pc.begin(), pc.end(), 0.0);
  const SolveStats ps = projectOnly ? solveCG(pS_, pc, pB_, 1e-6, 300, pMg_) : solveCG(pS_, pc, pB_, C.pTol, C.pMaxIt, pMg_);
  if (std::getenv("IOBSIM_DEBUG")) std::printf("  p': %d its, %.3e -> %.3e, mass %.3e\n", ps.iterations, ps.r0, ps.r, total);
  // Corrections.
  for (int a = 0; a < 3; a++) {
    const int* D = fdim[a];
#pragma omp parallel for schedule(static)
    for (int k = 0; k < D[2]; k++)
      for (int j = 0; j < D[1]; j++)
        for (int i = 0; i < D[0]; i++) {
          const size_t f = faceIndex(a, i, j, k);
          const uint8_t s = fstat[a][f];
          if (s != F_ACTIVE && s != F_OUTLET) continue;
          const int li = i - E[a][0], lj = j - E[a][1], lk = k - E[a][2];
          const size_t clo = M.idx(li, lj, lk), chi = M.idx(i, j, k);
          const double plo = M.kind[clo] == FLUID ? pc[clo] : 0;
          const double phi = M.kind[chi] == FLUID ? pc[chi] : 0;
          vel[a][f] += dcoef[a][f] * (plo - phi);
        }
  }
  if (projectOnly) {
    if (std::getenv("IOBSIM_DEBUG")) std::printf("  projection: %d its, %.3e -> %.3e, mass after %.3e\n", ps.iterations, ps.r0, ps.r, massResidual(nullptr));
    return total / std::max(F.rho * std::max(C.Qin, 1e-6), 1e-12);
  }
#pragma omp parallel for schedule(static)
  for (size_t c = 0; c < n; c++)
    if (M.kind[c] == FLUID) p[c] += C.alphaP * pc[c];
  // The lumped flows follow the correction, by at most a fifth of the supply per iteration
  // and within twice the supply (a start far from the solution).
  const double lim = 0.2 * std::max(C.Qin, 1e-6);
  auto clampFlow = [&](double v) { return std::clamp(v, -2 * C.Qin, 2 * C.Qin); };
  if (dQn > 0) {
    Qn = clampFlow(Qn + std::clamp(dQn * (meanOver(pc, takeCells) - outletMean(pc)), -lim, lim));
    setOutletVelocities();
  }
  if (dQl > 0) Ql = clampFlow(Ql + std::clamp(dQl * meanOver(pc, takeCells), -lim, lim));
  for (size_t li = 0; li < links.size(); li++) {
    Link& K = links[li];
    if (K.mode != 0 || dQlink[li] <= 0) continue;
    const double lk = 0.2 * std::max(std::fabs(K.Q), std::max(C.Qin, 1e-3));
    K.Q += std::clamp(dQlink[li] * (meanOver(pc, K.a.cells) - meanOver(pc, K.b.cells)), -lk, lk);
  }
  for (auto& v : vents) v.Q += v.C * meanOver(pc, v.cells);
  setLinkVelocities();
  return total / std::max(F.rho * std::max(C.Qin, 1e-6), 1e-12);
}
