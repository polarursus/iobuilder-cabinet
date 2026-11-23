// iobsim: steady 3D flow and heat solver of a site assembly (see solver.hpp).
//   iobsim run <grid.json> <runs.json> <run id> <out stem> [settings.json]
//       writes <stem>.json (summary), <stem>.field.json/.bin, <stem>.state, <stem>.log
//   iobsim cavity <Ra> <cells> [settings.json]
//       de Vahl Davis differentially heated square cavity through the same code path; prints
//       the mean Nusselt number of the hot wall as JSON
#include <omp.h>

#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <stdexcept>
#include <string>

#include "solver.hpp"

static int runCase(int argc, char** argv) {
  if (argc < 6) throw std::runtime_error("usage: iobsim run <grid.json> <runs.json> <run id> <out stem> [settings.json]");
  const std::string gridPath = argv[2], runsPath = argv[3], runId = argv[4], stem = argv[5];
  json::Value settings;
  if (argc > 6) settings = json::parseFile(argv[6]);
  const json::Value runs = json::parseFile(runsPath)["runs"];
  const json::Value* run = nullptr;
  for (size_t i = 0; i < runs.size(); i++)
    if (runs[i]["id"].string() == runId) run = &runs[i];
  if (!run) throw std::runtime_error("no run " + runId + " in " + runsPath);
  Case C = readCase(*run, 0);
  readSettings(C, settings);
  omp_set_num_threads(std::min(C.threads, 16));
  const auto t0 = std::chrono::steady_clock::now();
  Model M = loadModel(gridPath);
  const Fluid F = Fluid::air(C.Tsupply);
  Solver S(M, C, F);
  std::printf("%s: %d x %d x %d cells of %.1f mm, %d threads\n", C.id.c_str(), M.nx, M.ny, M.nz, M.h * 1e3, std::min(C.threads, 16));
  S.run(stem + ".log");
  S.solveTracer();
  const double sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
  S.writeSummary(stem + ".json", sec);
  S.writeField(stem);
  if (C.writeState) S.writeState(stem + ".state");
  std::printf("%s written, %.0f s\n", stem.c_str(), sec);
  return S.converged ? 0 : 2;
}

// Square cavity of side L, hot wall at x = 0, cold at x = L, adiabatic top and bottom, one
// cell deep with symmetry planes in z; air-like fluid (Pr 0.71) scaled to the Rayleigh number.
static int cavity(int argc, char** argv) {
  if (argc < 4) throw std::runtime_error("usage: iobsim cavity <Ra> <cells> [settings.json]");
  const double Ra = std::atof(argv[2]);
  const int N = std::atoi(argv[3]);
  json::Value settings;
  if (argc > 4) settings = json::parseFile(argv[4]);
  const double L = 0.1, dT = 10, Pr = 0.71, Tm = 20;
  Fluid F;
  F.rho = 1.2;
  F.cp = 1006;
  F.g = 9.81;
  F.beta = 1.0 / 293.15;
  F.T0 = Tm;
  const double nu = std::sqrt(F.g * F.beta * dT * L * L * L * Pr / Ra);
  F.mu = nu * F.rho;
  F.k = F.rho * F.cp * nu / Pr;
  Model M;
  M.nx = N + 2;
  M.ny = N + 2;
  M.nz = 1;
  M.n = size_t(M.nx) * M.ny;
  M.h = L / N;
  M.slipZ = true;
  Material out, air, hot, cold, wall;
  out.name = out.base = "outside"; out.kind = OUTSIDE; out.exposure = EXP_ADIABATIC;
  air.name = air.base = "air"; air.kind = FLUID;
  hot.name = hot.base = "hot"; hot.kind = SOLID; hot.fixed = true; hot.fixedT = Tm + dT / 2; hot.k = 1;
  cold.name = cold.base = "cold"; cold.kind = SOLID; cold.fixed = true; cold.fixedT = Tm - dT / 2; cold.k = 1;
  wall.name = wall.base = "adiabatic"; wall.kind = SOLID; wall.k = 0; wall.eps = 0;
  M.materials = {out, air, hot, cold, wall};
  M.mat.assign(M.n, 1);
  M.part.assign(M.n, 0);
  M.zone.assign(M.n, 1);
  M.partIds = {""};
  M.zoneIds = {"", "cavity"};
  for (int j = 0; j < M.ny; j++)
    for (int i = 0; i < M.nx; i++) {
      const size_t c = M.idx(i, j, 0);
      if (j == 0 || j == M.ny - 1) M.mat[c] = 4;
      if (i == 0) M.mat[c] = 2;
      if (i == M.nx - 1) M.mat[c] = 3;
    }
  M.finish();
  Case C;
  C.id = "cavity";
  C.Tsupply = Tm;
  C.Qin = 0;
  C.turbulence = false;
  C.wallFunction = false;
  C.filmCorrelation = false;
  C.radiation = false;
  C.alphaU = 0.7;
  C.alphaP = 1.0;
  C.alphaT = 1.0;
  C.maxIter = 20000;
  C.minIter = 200;
  C.report = 100;
  C.massTol = 1e-12;
  readSettings(C, settings);
  omp_set_num_threads(std::min(C.threads, 16));
  Solver S(M, C, F);
  // Velocity scale of the cavity for the mass residual: alpha / L per unit depth.
  S.C.Qin = (F.k / (F.rho * F.cp)) / L * L * M.h;
  const auto t0 = std::chrono::steady_clock::now();
  double nuPrev = 0;
  int it = 0;
  bool done = false;
  for (it = 1; it <= C.maxIter && !done; it += 100) {
    S.C.maxIter = 100;
    S.C.minIter = 1000000;
    S.run("");
    const double q = S.fixedWallHeat(2);
    const double nuNow = q / (F.k * dT * M.h);
    if (it > C.minIter && std::fabs(nuNow - nuPrev) < 1e-5 * std::fabs(nuNow)) done = true;
    nuPrev = nuNow;
  }
  const double qh = S.fixedWallHeat(2), qc = S.fixedWallHeat(3);
  const double sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
  std::printf("{\"Ra\": %g, \"cells\": %d, \"NuHot\": %.4f, \"NuCold\": %.4f, \"iterations\": %d, \"converged\": %s, \"seconds\": %.1f}\n",
              Ra, N, qh / (F.k * dT * M.h), -qc / (F.k * dT * M.h), it, done ? "true" : "false", sec);
  return 0;
}

int main(int argc, char** argv) {
  try {
    if (argc < 2) throw std::runtime_error("usage: iobsim run|cavity ...");
    const std::string cmd = argv[1];
    if (cmd == "run") return runCase(argc, argv);
    if (cmd == "cavity") return cavity(argc, argv);
    throw std::runtime_error("unknown command " + cmd);
  } catch (const std::exception& e) {
    std::fprintf(stderr, "iobsim: %s\n", e.what());
    return 1;
  }
}
