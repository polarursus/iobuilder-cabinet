#include "linsolve.hpp"

#include <algorithm>
#include <cmath>
#include <omp.h>
#include <cstdio>
#include <cstdlib>

void Stencil::resize(int x, int y, int z) {
  nx = x;
  ny = y;
  nz = z;
  n = size_t(x) * y * z;
  for (auto* v : {&aP, &aW, &aE, &aS, &aN, &aB, &aT}) v->assign(n, 0.0);
  active.assign(n, 0);
  lr.clear();
}

void Stencil::clear() {
  for (auto* v : {&aP, &aW, &aE, &aS, &aN, &aB, &aT}) std::fill(v->begin(), v->end(), 0.0);
  std::fill(active.begin(), active.end(), 0);
  lr.clear();
}

void Stencil::apply(const std::vector<double>& x, std::vector<double>& y) const {
  const size_t sx = 1, sy = size_t(nx), sz = size_t(nx) * ny;
#pragma omp parallel for schedule(static)
  for (int k = 0; k < nz; k++) {
    for (int j = 0; j < ny; j++) {
      size_t c = idx(0, j, k);
      for (int i = 0; i < nx; i++, c++) {
        if (!active[c]) { y[c] = x[c]; continue; }
        double s = aP[c] * x[c];
        if (i > 0) s -= aW[c] * x[c - sx];
        if (i < nx - 1) s -= aE[c] * x[c + sx];
        if (j > 0) s -= aS[c] * x[c - sy];
        if (j < ny - 1) s -= aN[c] * x[c + sy];
        if (k > 0) s -= aB[c] * x[c - sz];
        if (k < nz - 1) s -= aT[c] * x[c + sz];
        y[c] = s;
      }
    }
  }
  for (const auto& L : lr) {
    double s = 0;
    for (size_t q = 0; q < L.idx.size(); q++) s += L.w[q] * x[L.idx[q]];
    for (size_t q = 0; q < L.idx.size(); q++) y[L.idx[q]] += L.c * L.w[q] * s;
  }
}

double dot(const std::vector<double>& a, const std::vector<double>& b) {
  double s = 0;
  const size_t n = a.size();
#pragma omp parallel for reduction(+ : s) schedule(static)
  for (size_t i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}

// Red-black Gauss-Seidel with the diagonal diag (aP plus the diagonal of the rank-one terms).
static void rbgs(const Stencil& A, const std::vector<double>& diag, std::vector<double>& x, const std::vector<double>& b, int sweeps, bool reverse) {
  const int nx = A.nx, ny = A.ny, nz = A.nz;
  const size_t sy = size_t(nx), sz = size_t(nx) * ny;
  for (int s = 0; s < sweeps; s++) {
    for (int h = 0; h < 2; h++) {
      const int colour = reverse ? 1 - h : h;
#pragma omp parallel for schedule(static)
      for (int k = 0; k < nz; k++) {
        for (int j = 0; j < ny; j++) {
          int i0 = (j + k + colour) & 1;
          size_t c = A.idx(i0, j, k);
          for (int i = i0; i < nx; i += 2, c += 2) {
            if (!A.active[c]) continue;
            double r = b[c];
            if (i > 0) r += A.aW[c] * x[c - 1];
            if (i < nx - 1) r += A.aE[c] * x[c + 1];
            if (j > 0) r += A.aS[c] * x[c - sy];
            if (j < ny - 1) r += A.aN[c] * x[c + sy];
            if (k > 0) r += A.aB[c] * x[c - sz];
            if (k < nz - 1) r += A.aT[c] * x[c + sz];
            const double d = diag[c];
            x[c] = d > 0 ? r / d : 0.0;
          }
        }
      }
    }
  }
}

static std::vector<double> diagonal(const Stencil& A) {
  std::vector<double> d = A.aP;
  for (const auto& L : A.lr)
    for (size_t q = 0; q < L.idx.size(); q++) d[L.idx[q]] += L.c * L.w[q] * L.w[q];
  return d;
}

void smooth(const Stencil& A, std::vector<double>& x, const std::vector<double>& b, int sweeps, bool reverse) {
  rbgs(A, diagonal(A), x, b, sweeps, reverse);
}

// Block size of the coarsening per axis: 2, or 1 along an axis one cell thick.
static inline int factor(int n) { return n > 1 ? 2 : 1; }

// Coarse operator of fine (sum of the block equations) and the parent map.
static void coarsen(const Stencil& F, Stencil& C, std::vector<size_t>& parent) {
  const int fx = factor(F.nx), fy = factor(F.ny), fz = factor(F.nz);
  const int cx = (F.nx + fx - 1) / fx, cy = (F.ny + fy - 1) / fy, cz = (F.nz + fz - 1) / fz;
  C.resize(cx, cy, cz);
  parent.resize(F.n);
#pragma omp parallel for schedule(static)
  for (int k = 0; k < F.nz; k++)
    for (int j = 0; j < F.ny; j++)
      for (int i = 0; i < F.nx; i++) parent[F.idx(i, j, k)] = C.idx(i / fx, j / fy, k / fz);
#pragma omp parallel for schedule(static)
  for (int K = 0; K < cz; K++) {
    for (int J = 0; J < cy; J++) {
      for (int I = 0; I < cx; I++) {
        const size_t P = C.idx(I, J, K);
        double ap = 0, aw = 0, ae = 0, as = 0, an = 0, ab = 0, at = 0;
        bool act = false;
        for (int dk = 0; dk < fz; dk++) {
          const int k = fz * K + dk;
          if (k >= F.nz) continue;
          for (int dj = 0; dj < fy; dj++) {
            const int j = fy * J + dj;
            if (j >= F.ny) continue;
            for (int di = 0; di < fx; di++) {
              const int i = fx * I + di;
              if (i >= F.nx) continue;
              const size_t c = F.idx(i, j, k);
              if (!F.active[c]) continue;
              act = true;
              ap += F.aP[c];
              // Coupling inside the block moves to the diagonal, across it to the neighbour.
              if (di == 0) aw += F.aW[c]; else ap -= F.aW[c];
              if (di == fx - 1 || i + 1 >= F.nx) ae += F.aE[c]; else ap -= F.aE[c];
              if (dj == 0) as += F.aS[c]; else ap -= F.aS[c];
              if (dj == fy - 1 || j + 1 >= F.ny) an += F.aN[c]; else ap -= F.aN[c];
              if (dk == 0) ab += F.aB[c]; else ap -= F.aB[c];
              if (dk == fz - 1 || k + 1 >= F.nz) at += F.aT[c]; else ap -= F.aT[c];
            }
          }
        }
        C.active[P] = act ? 1 : 0;
        C.aP[P] = act ? ap : 1.0;
        C.aW[P] = I > 0 ? aw : 0;
        C.aE[P] = I < cx - 1 ? ae : 0;
        C.aS[P] = J > 0 ? as : 0;
        C.aN[P] = J < cy - 1 ? an : 0;
        C.aB[P] = K > 0 ? ab : 0;
        C.aT[P] = K < cz - 1 ? at : 0;
      }
    }
  }
  for (const auto& L : F.lr) {
    LowRank R;
    R.c = L.c;
    for (size_t q = 0; q < L.idx.size(); q++) {
      const size_t p = parent[L.idx[q]];
      auto it = std::find(R.idx.begin(), R.idx.end(), p);
      if (it == R.idx.end()) {
        R.idx.push_back(p);
        R.w.push_back(L.w[q]);
      } else {
        R.w[it - R.idx.begin()] += L.w[q];
      }
    }
    C.lr.push_back(R);
  }
}

// Dense LU with partial pivoting of an m x m row-major matrix, in place.
static bool luFactor(std::vector<double>& a, std::vector<int>& piv, int m) {
  piv.resize(m);
  for (int c = 0; c < m; c++) {
    int p = c;
    for (int r = c + 1; r < m; r++)
      if (std::fabs(a[size_t(r) * m + c]) > std::fabs(a[size_t(p) * m + c])) p = r;
    piv[c] = p;
    if (a[size_t(p) * m + c] == 0) return false;
    if (p != c)
      for (int k = 0; k < m; k++) std::swap(a[size_t(c) * m + k], a[size_t(p) * m + k]);
    const double d = a[size_t(c) * m + c];
    for (int r = c + 1; r < m; r++) {
      const double f = a[size_t(r) * m + c] / d;
      a[size_t(r) * m + c] = f;
      if (f == 0) continue;
      for (int k = c + 1; k < m; k++) a[size_t(r) * m + k] -= f * a[size_t(c) * m + k];
    }
  }
  return true;
}

static void luSolve(const std::vector<double>& a, const std::vector<int>& piv, int m, std::vector<double>& x) {
  for (int c = 0; c < m; c++) {
    std::swap(x[c], x[piv[c]]);
    for (int r = c + 1; r < m; r++) x[r] -= a[size_t(r) * m + c] * x[c];
  }
  for (int c = m - 1; c >= 0; c--) {
    double s = x[c];
    for (int k = c + 1; k < m; k++) s -= a[size_t(c) * m + k] * x[k];
    x[c] = s / a[size_t(c) * m + c];
  }
}

void Multigrid::factorCoarse(const Stencil& A) {
  cIdx_.clear();
  cPos_.assign(A.n, -1);
  for (size_t c = 0; c < A.n; c++)
    if (A.active[c]) { cPos_[c] = int(cIdx_.size()); cIdx_.push_back(c); }
  const int m = int(cIdx_.size());
  lu_.assign(size_t(m) * m, 0.0);
  const size_t sy = size_t(A.nx), sz = size_t(A.nx) * A.ny;
  for (int r = 0; r < m; r++) {
    const size_t c = cIdx_[r];
    const int i = int(c % A.nx), j = int((c / A.nx) % A.ny), k = int(c / sz);
    lu_[size_t(r) * m + r] += A.aP[c];
    const struct { bool ok; size_t nb; double a; } nbs[6] = {
        {i > 0, c - 1, A.aW[c]}, {i < A.nx - 1, c + 1, A.aE[c]}, {j > 0, c - sy, A.aS[c]},
        {j < A.ny - 1, c + sy, A.aN[c]}, {k > 0, c - sz, A.aB[c]}, {k < A.nz - 1, c + sz, A.aT[c]}};
    for (const auto& q : nbs)
      if (q.ok && q.a != 0 && cPos_[q.nb] >= 0) lu_[size_t(r) * m + cPos_[q.nb]] -= q.a;
  }
  for (const auto& L : A.lr)
    for (size_t p = 0; p < L.idx.size(); p++)
      for (size_t q = 0; q < L.idx.size(); q++) {
        const int a = cPos_[L.idx[p]], b = cPos_[L.idx[q]];
        if (a >= 0 && b >= 0) lu_[size_t(a) * m + b] += L.c * L.w[p] * L.w[q];
      }
  // A row without any coupling stands alone; a singular coarsest matrix (a closed box
  // without a pinned cell) gets a tiny diagonal.
  for (int r = 0; r < m; r++)
    if (lu_[size_t(r) * m + r] == 0) lu_[size_t(r) * m + r] = 1;
  std::vector<double> keep = lu_;
  if (!luFactor(lu_, piv_, m)) {
    lu_ = keep;
    for (int r = 0; r < m; r++) lu_[size_t(r) * m + r] *= 1 + 1e-9;
    luFactor(lu_, piv_, m);
  }
}

// Connected groups of active cells (through non-zero couplings) and V^T A V.
void Multigrid::buildGroups(const Stencil& A) {
  group_.assign(A.n, -1);
  groups_ = 0;
  const size_t sy = size_t(A.nx), sz = size_t(A.nx) * A.ny;
  std::vector<size_t> stack;
  for (size_t s0 = 0; s0 < A.n; s0++) {
    if (!A.active[s0] || group_[s0] >= 0) continue;
    if (groups_ >= 16) { groups_ = 0; group_.assign(A.n, -1); return; }
    group_[s0] = groups_;
    stack.push_back(s0);
    while (!stack.empty()) {
      const size_t c = stack.back();
      stack.pop_back();
      const int i = int(c % A.nx), j = int((c / A.nx) % A.ny), k = int(c / sz);
      const struct { bool ok; size_t nb; double a; } nbs[6] = {
          {i > 0, c - 1, A.aW[c]}, {i < A.nx - 1, c + 1, A.aE[c]}, {j > 0, c - sy, A.aS[c]},
          {j < A.ny - 1, c + sy, A.aN[c]}, {k > 0, c - sz, A.aB[c]}, {k < A.nz - 1, c + sz, A.aT[c]}};
      for (const auto& q : nbs)
        if (q.ok && q.a != 0 && A.active[q.nb] && group_[q.nb] < 0) { group_[q.nb] = groups_; stack.push_back(q.nb); }
    }
    groups_++;
  }
  const int g = groups_;
  gLu_.assign(size_t(g) * g, 0.0);
  std::vector<double> v(A.n), av(A.n);
  for (int b = 0; b < g; b++) {
    for (size_t c = 0; c < A.n; c++) v[c] = group_[c] == b ? 1.0 : 0.0;
    A.apply(v, av);
    for (size_t c = 0; c < A.n; c++)
      if (group_[c] >= 0) gLu_[size_t(group_[c]) * g + b] += av[c];
  }
  if (!luFactor(gLu_, gPiv_, g)) groups_ = 0;
}

void Multigrid::build(const Stencil& A, bool deflate, int coarseCells) {
  fine_ = &A;
  levels_.clear();
  levels_.emplace_back();
  levels_[0].diag = diagonal(A);  // level 0 uses fine_ itself
  const Stencil* cur = &A;
  while (true) {
    size_t act = 0;
    for (size_t c = 0; c < cur->n; c++) act += cur->active[c];
    if (act <= size_t(coarseCells) || std::max({cur->nx, cur->ny, cur->nz}) <= 2) break;
    Level next;
    coarsen(*cur, next.A, levels_.back().parent);
    next.x.assign(next.A.n, 0.0);
    next.b.assign(next.A.n, 0.0);
    next.r.assign(next.A.n, 0.0);
    next.x2.assign(next.A.n, 0.0);
    next.r2.assign(next.A.n, 0.0);
    next.diag = diagonal(next.A);
    levels_.push_back(std::move(next));
    cur = &levels_.back().A;
  }
  factorCoarse(*cur);
  fx_.assign(A.n, 0.0);
  fr_.assign(A.n, 0.0);
  ft_.assign(A.n, 0.0);
  fd_.assign(A.n, 0.0);
  groups_ = 0;
  if (deflate) buildGroups(A);
}

void Multigrid::vcycle(size_t l, const Stencil& A, std::vector<double>& x, const std::vector<double>& b) {
  const std::vector<double>& diag = levels_[l].diag;
  std::fill(x.begin(), x.end(), 0.0);
  if (l + 1 >= levels_.size()) {
    const int m = int(cIdx_.size());
    std::vector<double> y(m);
    for (int r = 0; r < m; r++) y[r] = b[cIdx_[r]];
    luSolve(lu_, piv_, m, y);
    for (int r = 0; r < m; r++) x[cIdx_[r]] = y[r];
    (void)diag;
    return;
  }
  rbgs(A, diag, x, b, pre, false);
  std::vector<double>& r = (l == 0) ? fr_ : levels_[l].r;
  const size_t n = A.n;
  // Two coarse corrections below the finest level (a W-cycle).
  const int gamma = (l == 0) ? 1 : 2;
  for (int g = 0; g < gamma; g++) {
  A.apply(x, r);
#pragma omp parallel for schedule(static)
  for (size_t c = 0; c < n; c++) r[c] = A.active[c] ? b[c] - r[c] : 0.0;
  Level& next = levels_[l + 1];
  const std::vector<size_t>& par = levels_[l].parent;
  std::fill(next.b.begin(), next.b.end(), 0.0);
  // Restriction: the sum over the block (serial over the parents to avoid races).
  const Stencil& C = next.A;
#pragma omp parallel for schedule(static)
  for (int K = 0; K < C.nz; K++) {
    for (int J = 0; J < C.ny; J++) {
      for (int I = 0; I < C.nx; I++) {
        double s = 0;
        const int fx = factor(A.nx), fy = factor(A.ny), fz = factor(A.nz);
        for (int dk = 0; dk < fz; dk++) {
          const int k = fz * K + dk;
          if (k >= A.nz) continue;
          for (int dj = 0; dj < fy; dj++) {
            const int j = fy * J + dj;
            if (j >= A.ny) continue;
            for (int di = 0; di < fx; di++) {
              const int i = fx * I + di;
              if (i >= A.nx) continue;
              s += r[A.idx(i, j, k)];
            }
          }
        }
        next.b[C.idx(I, J, K)] = s;
      }
    }
  }
  vcycle(l + 1, C, next.x, next.b);
  // Piecewise constant correction, scaled by the step that minimises the energy norm of the
  // error along it (a plain aggregation correction is too small by about half per level).
  std::vector<double>& dlt = (l == 0) ? fx_ : levels_[l].x2;
  std::vector<double>& adl = (l == 0) ? ft_ : levels_[l].r2;
#pragma omp parallel for schedule(static)
  for (size_t c = 0; c < n; c++) dlt[c] = A.active[c] ? next.x[par[c]] : 0.0;
  double omega = fixedScale;
  if (optimalScaling) {
    A.apply(dlt, adl);
    double num = 0, den = 0;
#pragma omp parallel for reduction(+ : num, den) schedule(static)
    for (size_t c = 0; c < n; c++)
      if (A.active[c]) { num += dlt[c] * r[c]; den += dlt[c] * adl[c]; }
    omega = den > 0 ? num / den : 1.0;
    omega = std::min(3.0, std::max(0.5, omega));
  }
#pragma omp parallel for schedule(static)
  for (size_t c = 0; c < n; c++)
    if (A.active[c]) x[c] += omega * dlt[c];
  }
  rbgs(A, diag, x, b, post, true);
}

void Multigrid::apply(const std::vector<double>& r, std::vector<double>& z) {
  vcycle(0, *fine_, z, r);
  if (groups_ <= 0) return;
  // z += V (V^T A V)^-1 V^T (r - A z)
  fine_->apply(z, fd_);
  std::vector<double> s(groups_, 0.0);
  for (size_t c = 0; c < fine_->n; c++)
    if (group_[c] >= 0) s[group_[c]] += r[c] - fd_[c];
  luSolve(gLu_, gPiv_, groups_, s);
  const size_t n = fine_->n;
#pragma omp parallel for schedule(static)
  for (size_t c = 0; c < n; c++)
    if (group_[c] >= 0) z[c] += s[group_[c]];
}

static double norm(const Stencil& A, const std::vector<double>& r) {
  double s = 0;
  const size_t n = A.n;
#pragma omp parallel for reduction(+ : s) schedule(static)
  for (size_t c = 0; c < n; c++)
    if (A.active[c]) s += r[c] * r[c];
  return std::sqrt(s);
}

SolveStats solveCG(const Stencil& A, std::vector<double>& x, const std::vector<double>& b, double rtol, int maxit, Multigrid& mg) {
  const size_t n = A.n;
  std::vector<double> r(n), z(n), zOld(n), p(n), q(n);
  A.apply(x, q);
#pragma omp parallel for schedule(static)
  for (size_t c = 0; c < n; c++) r[c] = A.active[c] ? b[c] - q[c] : 0.0;
  SolveStats st;
  st.r0 = norm(A, r);
  st.r = st.r0;
  if (st.r0 == 0) return st;
  mg.apply(r, z);
  p = z;
  double rz = dot(r, z);
  for (int it = 1; it <= maxit; it++) {
    A.apply(p, q);
#pragma omp parallel for schedule(static)
    for (size_t c = 0; c < n; c++)
      if (!A.active[c]) q[c] = 0;
    const double pq = dot(p, q);
    if (pq == 0) break;
    const double alpha = rz / pq;
#pragma omp parallel for schedule(static)
    for (size_t c = 0; c < n; c++) {
      x[c] += alpha * p[c];
      r[c] -= alpha * q[c];
    }
    st.iterations = it;
    st.r = norm(A, r);
    if (std::getenv("IOBSIM_CG")) std::fprintf(stderr, "cg %d %.3e\n", it, st.r / st.r0);
    if (st.r <= rtol * st.r0) break;
    zOld.swap(z);
    mg.apply(r, z);
    const double rzNew = dot(r, z);
    const double beta = (rzNew - dot(r, zOld)) / rz;
    rz = rzNew;
#pragma omp parallel for schedule(static)
    for (size_t c = 0; c < n; c++) p[c] = z[c] + beta * p[c];
  }
  return st;
}

SolveStats solveBiCGStab(const Stencil& A, std::vector<double>& x, const std::vector<double>& b, double rtol, int maxit, Multigrid& mg) {
  const size_t n = A.n;
  std::vector<double> r(n), rh(n), p(n, 0.0), v(n, 0.0), ph(n), s(n), sh(n), t(n);
  A.apply(x, t);
#pragma omp parallel for schedule(static)
  for (size_t c = 0; c < n; c++) r[c] = A.active[c] ? b[c] - t[c] : 0.0;
  rh = r;
  SolveStats st;
  st.r0 = norm(A, r);
  st.r = st.r0;
  if (st.r0 == 0) return st;
  double rho = 1, alpha = 1, omega = 1;
  for (int it = 1; it <= maxit; it++) {
    const double rhoNew = dot(rh, r);
    if (rhoNew == 0) break;
    const double beta = (rhoNew / rho) * (alpha / omega);
    rho = rhoNew;
#pragma omp parallel for schedule(static)
    for (size_t c = 0; c < n; c++) p[c] = r[c] + beta * (p[c] - omega * v[c]);
    mg.apply(p, ph);
    A.apply(ph, v);
#pragma omp parallel for schedule(static)
    for (size_t c = 0; c < n; c++)
      if (!A.active[c]) v[c] = 0;
    const double rv = dot(rh, v);
    if (rv == 0) break;
    alpha = rho / rv;
#pragma omp parallel for schedule(static)
    for (size_t c = 0; c < n; c++) s[c] = r[c] - alpha * v[c];
    st.iterations = it;
    if (norm(A, s) <= rtol * st.r0) {
#pragma omp parallel for schedule(static)
      for (size_t c = 0; c < n; c++) x[c] += alpha * ph[c];
      st.r = norm(A, s);
      break;
    }
    mg.apply(s, sh);
    A.apply(sh, t);
#pragma omp parallel for schedule(static)
    for (size_t c = 0; c < n; c++)
      if (!A.active[c]) t[c] = 0;
    const double tt = dot(t, t);
    omega = tt > 0 ? dot(t, s) / tt : 0;
#pragma omp parallel for schedule(static)
    for (size_t c = 0; c < n; c++) {
      x[c] += alpha * ph[c] + omega * sh[c];
      r[c] = s[c] - omega * t[c];
    }
    st.r = norm(A, r);
    if (std::getenv("IOBSIM_CG")) std::fprintf(stderr, "bicg %d %.3e\n", it, st.r / st.r0);
    if (st.r <= rtol * st.r0 || omega == 0) break;
  }
  return st;
}
