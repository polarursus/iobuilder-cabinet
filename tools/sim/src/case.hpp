// One run of the study (an entry of runs.json written by tools/sim-export.js) and the solver
// settings. SI units inside: m, s, W, K; temperatures in degC.
#pragma once

#include <map>
#include <string>
#include <vector>

#include "json.hpp"

// Monotone table y(x) (x > 0), interpolated linearly in log-log, extrapolated with the end
// slopes; inverse() reads x(y).
struct Curve {
  std::vector<double> x, y;
  double at(double v) const;
  double inverse(double v) const;
  double slope(double v) const;  // dy/dx at v
};

struct Fluid {
  double rho = 1.16, mu = 1.85e-5, k = 0.026, cp = 1006, beta = 1.0 / 300, T0 = 25, g = 9.81, prT = 0.9;
  static Fluid air(double t);  // engine/cfd-props.js air(): dry air, linear fits 0..80 degC
};

struct Case {
  std::string id, title, caseId, arrangement, joint;
  // Fingerprint of the model the run belongs to (tools/lib/sim-geometry.js), echoed in the summary.
  std::string model;
  // Outside: air, film (wind), long-wave to sky and ground (linearised as in stage 1), plinth.
  double Tamb = 20, rh = 50, ho = 9.5, hr = 5, Tsky = 0, Tground = 20, Tplinth = 20, alpha = 0.35;
  bool sun = false;
  double sunDir[3] = {0, 1, 0};
  double dni = 0, diffuse = 0, horiz = 0, diffVert = 0, sunGround = 0, window = 0, paneAbs = 0.06, paneTrans = 0.85;
  double pocketH = 0.7;
  // Air loop.
  std::string supplyPort, outletPort;
  double Tsupply = 20, Qin = 0;          // m3/s
  Curve outlet;                          // Q (m3/s) of the return path at a pressure (Pa)
  Curve leak;                            // Q (m3/s) of the rotating joint at a pressure (Pa)
  double gapH = 0;
  double R1 = 0, R2 = 0;                 // transfer: dp = R1 Q + R2 Q |Q|
  double Rch = 0;                        // the channel part of R2 (its mean pressure drives the leak)
  double slotArea = 0;                   // m2, the drawn slot
  double slotShare = 1;                  // share of the transfer flow through the slot (rest: bypass)
  int transferDir = 1;
  std::map<std::string, double> loads;   // part id -> W
  // Lumped links between face patches of the grid and vents (coupled cabinet and tower).
  struct LinkSpec {
    std::string name, a, b;
    int mode = 0;
    double R2 = 0, R1 = 0, p0 = 0, qFree = 1, ua = 0, heatW = 0, qFixed = 0;
    double setCool = 25, setHeat = 15, gain = 500, coolP35 = 0, coolP50 = 0, tiSlope = 0, heatMax = 0;
  };
  std::vector<LinkSpec> links;
  struct VentSpec { std::string name, cells; double C = 0; };
  std::vector<VentSpec> vents;
  bool shadedSun = false;
  double dewIn = 0, dewOut = 0;

  // Models.
  bool turbulence = true;      // Chen-Xu zero-equation eddy viscosity
  bool wallFunction = true;    // log-law wall shear
  bool filmCorrelation = true; // wall heat transfer from the natural/forced correlations
  double filmL = 0.2;          // m, length of the correlations
  bool radiation = true;       // inside long-wave exchange with the mean radiant temperature of each zone
  bool solarBeam = true;

  // Solver.
  int maxIter = 4000, minIter = 300, report = 50;
  double alphaU = 0.6, alphaP = 0.8, alphaT = 1.0, alphaLump = 0.5;  // alphaT: air only
  int momSweeps = 2;
  double pTol = 0.05; int pMaxIt = 40;
  double tTol = 1e-3; int tMaxIt = 6;
  int energyEvery = 1;
  double massTol = 1e-2, tempTol = 0.02, balanceTol = 0.02;
  int threads = 16;
  std::string initFrom;        // state file of a coarser run of the same case
  bool writeState = true;
};

Case readCase(const json::Value& run, double Tref);
void readSettings(Case& c, const json::Value& s);
