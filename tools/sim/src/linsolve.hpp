// Linear systems on a structured grid: a 7-point stencil A x = aP x - sum(a_nb x_nb) = b (rows
// of inactive cells are the identity), plus symmetric rank-one terms c w w^T over a few cells
// (the lumped links between distant cell groups). Solved by flexible CG (symmetric) or
// BiCGSTAB (convection), both preconditioned by one V-cycle of additive correction multigrid
// (Hutchinson and Raithby 1986): the coarse equations are the sums of the fine equations of
// 2 x 2 x 2 blocks (2 x 2 on a grid one cell thick), the correction is constant over a block, so blocked faces and large jumps
// of the coefficients (solids against air) carry over to the coarse levels as they are.
#pragma once

#include <cstddef>
#include <cstdint>
#include <vector>

struct LowRank {
  std::vector<size_t> idx;
  std::vector<double> w;
  double c = 0;
};

struct Stencil {
  int nx = 0, ny = 0, nz = 0;
  size_t n = 0;
  std::vector<double> aP, aW, aE, aS, aN, aB, aT;
  std::vector<uint8_t> active;
  std::vector<LowRank> lr;

  void resize(int x, int y, int z);
  void clear();
  size_t idx(int i, int j, int k) const { return size_t(i) + size_t(nx) * (size_t(j) + size_t(ny) * size_t(k)); }
  void apply(const std::vector<double>& x, std::vector<double>& y) const;
};

struct SolveStats {
  int iterations = 0;
  double r0 = 0, r = 0;  // residual norms, start and end
};

// The coarsest level is solved exactly (dense LU with partial pivoting, rank-one terms
// included). With deflate, the V-cycle is followed by an exact correction on the connected
// groups of active cells (one constant per group), which takes care of a group that is held
// only weakly (a branch joined to the rest by a rank-one term or a small leak).
class Multigrid {
 public:
  // Builds the coarse levels of A (A must stay alive while the multigrid is used).
  void build(const Stencil& A, bool deflate = false, int coarseCells = 600);
  // z = M^-1 r: one V-cycle from z = 0.
  void apply(const std::vector<double>& r, std::vector<double>& z);
  int pre = 2, post = 2;
  // Scale each coarse correction by its energy-minimising step (makes the preconditioner
  // depend on r: only for the flexible CG); else the correction times fixedScale.
  bool optimalScaling = true;
  double fixedScale = 1.0;

 private:
  struct Level {
    Stencil A;
    std::vector<double> x, b, r, diag, x2, r2;
    std::vector<size_t> parent;  // fine cell -> cell of the next level
  };
  const Stencil* fine_ = nullptr;
  std::vector<Level> levels_;  // levels_[0] mirrors the fine operator (pointer), others own
  std::vector<double> fx_, fr_, ft_, fd_;
  // Dense LU of the coarsest level.
  std::vector<size_t> cIdx_;
  std::vector<int> cPos_, piv_;
  std::vector<double> lu_;
  // Groups for the deflation: group id per fine cell (-1 inactive), dense LU of V^T A V.
  std::vector<int> group_;
  int groups_ = 0;
  std::vector<double> gLu_;
  std::vector<int> gPiv_;
  void vcycle(size_t l, const Stencil& A, std::vector<double>& x, const std::vector<double>& b);
  void factorCoarse(const Stencil& A);
  void buildGroups(const Stencil& A);
};

void smooth(const Stencil& A, std::vector<double>& x, const std::vector<double>& b, int sweeps, bool reverse);
double dot(const std::vector<double>& a, const std::vector<double>& b);
SolveStats solveCG(const Stencil& A, std::vector<double>& x, const std::vector<double>& b, double rtol, int maxit, Multigrid& mg);
SolveStats solveBiCGStab(const Stencil& A, std::vector<double>& x, const std::vector<double>& b, double rtol, int maxit, Multigrid& mg);
