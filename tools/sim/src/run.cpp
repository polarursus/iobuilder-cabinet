// Outer iterations of the steady solution and the convergence test.
#include <chrono>
#include <cmath>
#include <cstdio>
#include <stdexcept>
#include <cstdlib>

#include "solver.hpp"

void Solver::run(const std::string& logPath) {
  FILE* log = logPath.empty() ? nullptr : std::fopen(logPath.c_str(), "w");
  auto say = [&](const char* text) {
    std::fputs(text, stdout);
    std::fflush(stdout);
    if (log) { std::fputs(text, log); std::fflush(log); }
  };
  char line[512];
  if (!C.initFrom.empty()) {
    if (readState(C.initFrom)) {
      std::snprintf(line, sizeof line, "initial fields from %s\n", C.initFrom.c_str());
      say(line);
    }
  }
  const auto t0 = std::chrono::steady_clock::now();
  converged = false;
  double tm[4] = {0, 0, 0, 0};
  auto now = [] { return std::chrono::steady_clock::now(); };
  auto dt = [](auto a, auto b) { return std::chrono::duration<double>(b - a).count(); };
  for (int it = 1; it <= C.maxIter; it++) {
    auto a0 = now();
    updateTurbulence();
    predictLumped();
    auto a1 = now();
    solveMomentum();
    auto a2 = now();
    solvePressure();
    auto a3 = now();
    if (it > warmup && it % C.energyEvery == 0) solveEnergy();
    auto a4 = now();
    tm[0] += dt(a0, a1); tm[1] += dt(a1, a2); tm[2] += dt(a2, a3); tm[3] += dt(a3, a4);
    if (std::getenv("IOBSIM_PROF") && it % C.report == 0)
      std::printf("  time: turb %.2f mom %.2f p %.2f T %.2f s\n", tm[0], tm[1], tm[2], tm[3]);
    iterations = it;
    if (it % C.report != 0 && it != 1) continue;
    Monitor m = monitor(it);
    history.push_back(m);
    const double sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
    std::snprintf(line, sizeof line,
                  "%6d  mass %.2e  out %.1f leak %.2f slot %.1f m3/h  pOut %.1f Pa  pane %.2f cam %.2f motor %.2f head %.2f C  balance %+.3f  %.0f s\n",
                  it, m.mass, m.Qout * 3600, m.Ql * 3600, m.Qn * 3600, m.pOut, m.tPane, m.tCamera, m.tMotor, m.tHead, m.balance, sec);
    say(line);
    if (!links.empty()) {
      std::string ls = "        links:";
      for (size_t k = 0; k < links.size(); k++) {
        char b[96];
        std::snprintf(b, sizeof b, " %s %.2f m3/h %.2f C;", links[k].name.c_str(), m.qLinks[k] * 3600, m.tLinks[k]);
        ls += b;
      }
      say((ls + "\n").c_str());
    }
    if (!std::isfinite(m.mass) || !std::isfinite(m.tMax) || m.tMax > 1e4) {
      if (log) std::fclose(log);
      throw std::runtime_error("the solution diverged");
    }
    if (it < C.minIter + warmup || history.size() < 4) continue;
    const Monitor& a = history[history.size() - 4];
    auto close = [&](double x, double y) { return !(std::isfinite(x) && std::isfinite(y)) || std::fabs(x - y) <= C.tempTol; };
    auto flowClose = [&](double x, double y) { return std::fabs(x - y) <= 2e-3 * std::max(C.Qin, 1e-9); };
    // Links with a law and the climate unit (not the fixed-flow fans or a heater, whose intakes
    // sit in the moving box air): the end temperature within 3 times the temperature
    // tolerance, a law link's flow (it answers a fraction of a pascal at its ends) within 1 %.
    bool linksOk = m.tLinks.size() == a.tLinks.size();
    for (size_t k = 0; linksOk && k < m.tLinks.size(); k++)
      if (links[k].mode == 0 || (links[k].mode == 2 && links[k].coolP35 > 0))
        linksOk = std::fabs(m.tLinks[k] - a.tLinks[k]) <= 3 * C.tempTol && std::fabs(m.qLinks[k] - a.qLinks[k]) <= 0.01 * std::fabs(m.qLinks[k]) + 1e-9;
    const bool ok = m.mass <= C.massTol && close(m.tPane, a.tPane) && close(m.tCamera, a.tCamera) && close(m.tMotor, a.tMotor) &&
                    close(m.tHead, a.tHead) && flowClose(m.Qn, a.Qn) && flowClose(m.Ql, a.Ql) && linksOk && std::fabs(m.balance) <= C.balanceTol;
    if (ok) {
      converged = true;
      break;
    }
  }
  std::snprintf(line, sizeof line, "%s after %d iterations\n", converged ? "converged" : "NOT converged", iterations);
  say(line);
  if (log) std::fclose(log);
}
