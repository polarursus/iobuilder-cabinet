// Steady incompressible flow with Boussinesq buoyancy and conjugate heat transfer on the voxel
// model: staggered (MAC) velocities on the faces between air cells, SIMPLEC pressure
// correction, first-order upwind convection, Chen-Xu zero-equation eddy viscosity with a
// log-law wall shear; energy in the air and every solid in one system (conduction through
// solids and contacts, film coefficients at air-solid faces, long-wave exchange with the mean
// radiant temperature of each zone, outer faces with wind, sky, ground and sun). Lumped
// patches: fixed-flow inlet, pressure outlet through the return curve, the rotating-joint leak
// and the transfer from the channel to the curtain slot.
#pragma once

#include <array>
#include <string>
#include <vector>

#include "case.hpp"
#include "linsolve.hpp"
#include "model.hpp"

enum FaceStatus : uint8_t { F_WALL = 0, F_ACTIVE = 1, F_FIXED = 2, F_OUTLET = 3 };

struct Monitor {
  int iter = 0;
  double mass = 0, Qout = 0, Qn = 0, Ql = 0, pIn = 0, pOut = 0;
  double tPane = 0, tCamera = 0, tMotor = 0, tHead = 0, balance = 0, tMax = 0;
  // Per link: the temperature at its A end and its flow (coupled cabinet and tower).
  std::vector<double> tLinks, qLinks;
};

class Solver {
 public:
  Solver(const Model& M, const Case& C, const Fluid& F);
  void run(const std::string& logPath);
  void writeState(const std::string& path) const;
  bool readState(const std::string& path);
  void writeSummary(const std::string& path, double seconds) const;

  // Validation: heat flow (W) from the fixed-temperature cells of a material into the air.
  double fixedWallHeat(int material) const;
  double meanSpeed() const;
  bool converged = false;
  int iterations = 0;
  int warmup = 0;  // first iterations without the energy solve (flow develops in the read T field)

  // Geometry.
  const Model& M;
  Case C;
  Fluid F;
  int nx, ny, nz;
  size_t n;
  double h;
  int fdim[3][3];  // face grid dims per axis
  size_t fn[3];

  // Fields.
  std::array<std::vector<double>, 3> vel;     // face velocities (m/s), per axis
  std::array<std::vector<uint8_t>, 3> fstat;  // FaceStatus
  std::array<std::vector<double>, 3> dcoef;   // SIMPLEC d (m2 s / kg * m2)
  std::vector<double> p, pc, T;
  std::vector<double> speed, nut, muWall, wallDist, qVol;
  std::vector<uint8_t> isTake;

  // Lumped patches.
  std::vector<size_t> inletFaces, outletFaces;  // face indices on their axis grid
  int inletAxis = 2, outletAxis = 2, outletSign = 1;
  double inletVel = 0;                          // signed velocity of the inlet faces
  std::vector<size_t> leakCells, takeCells;
  // Where the transfer air enters the air of the grid (the curtain slot first, then a bypass):
  // prescribed faces on one axis, the air cells behind them, the share of the transfer flow.
  struct Outlet {
    std::vector<size_t> faces, cells;
    int axis = 1, sign = 1;
    double gridArea = 0, share = 1;
  };
  std::vector<Outlet> outlets;
  void setOutletVelocities();
  double outletMean(const std::vector<double>& f) const;

  // Lumped links between two face patches (links.cpp) and vents to the outside.
  struct LinkEnd {
    std::vector<int> axis, sign;
    std::vector<size_t> faces, cells;
    double area = 0;
  };
  struct Link {
    std::string name;
    int mode = 0;  // 0 pressure law, 1 fixed flow, 2 climate unit
    LinkEnd a, b;
    double Q = 0, R2 = 0, R1 = 0, p0 = 0, qFree = 1, ua = 0, heatW = 0, dp = 0;
    double setCool = 25, setHeat = 15, gain = 500, coolP35 = 0, coolP50 = 0, tiSlope = 0, heatMax = 0;
    double tA = 0, tB = 0, tIn = 0, coolW = 0, heatUnitW = 0;
  };
  std::vector<Link> links;
  struct Vent {
    std::string name;
    std::vector<size_t> cells;
    double C = 0, Q = 0, y = 0;
  };
  std::vector<Vent> vents;
  std::array<std::vector<double>, 3> tFixed;  // inflow temperature of the prescribed faces
  void buildLinks();
  void setLinkVelocities();
  void predictLinks();
  void updateInflowTemps();
  double linkLawQ(const Link& L, double dp) const;
  double linkSlope(const Link& L) const;
  double ventDp(const Vent& v) const;
  // Pressure of an air cell over the outside air at the same height (Pa).
  double pOverOutside(size_t c) const;
  // Passive tracer of the climate unit's outlet air (after the solution): share of it per cell.
  std::vector<double> tracer;
  void solveTracer();
  void writeField(const std::string& stem) const;
  double Qn = 0, Ql = 0, pOut = 0, Qout = 0;
  double yLeak = 0, yOut = 0;
  double tTake = 0, tSlot = 0, dTduct = 0, ductHeat = 0;

  // Energy bookkeeping (filled by assembleEnergy).
  std::vector<double> zoneMrt;
  struct RadFace { size_t s, f; double gs, gf, gr; int zone; };
  std::vector<RadFace> radFaces;
  struct OutFace { size_t s; double G, Teq, S; };
  std::vector<OutFace> outFaces;
  double sunToHead = 0, sunOutside = 0;

  std::vector<Monitor> history;

 private:
  // Setup.
  void buildFaces();
  void buildPatches();
  void computeWallDistance();
  void buildSources();
  void initFields();

  // Flow (flow.cpp).
  void updateTurbulence();
  void predictLumped();
  void assembleMomentum(int a, Stencil& S, std::vector<double>& b);
  void solveMomentum();
  // projectOnly: make the face velocities mass conserving (unit coefficients, no pressure or
  // lumped flow update), for velocities carried over from another grid.
  double solvePressure(bool projectOnly = false);
  double massResidual(std::vector<double>* res) const;
  // Flow that scales the mass residual: the supply, or the largest link flow (m3/s).
  double flowScale() const;
 public:
  double channelPressure() const;
 private:

  // Energy (energy.cpp).
  void assembleEnergy(Stencil& S, std::vector<double>& b);
  void solveEnergy();
  void updateMrt();
  double filmCoefficient(size_t solid, size_t fluid, int dirFromSolid) const;
  double streamScale(const Material& m) const;
 public:
  bool outerFace(const Material& solid, const Material& out, int dir, double& G, double& Teq) const;
 private:
  void solarBeam();

 public:
  // Report helpers (report.cpp).
  Monitor monitor(int iter) const;
  struct Balance { double inlet, outlet, leak, sources, outside, plinth, links, vent, residual, scale; };
  Balance energyBalance() const;
  double partMean(int part) const;
  double partMax(int part) const;
  double zoneMean(int zone) const;
  void cellVelocity(size_t c, double v[3]) const;

  size_t faceIndex(int a, int i, int j, int k) const {
    return size_t(i) + size_t(fdim[a][0]) * (size_t(j) + size_t(fdim[a][1]) * size_t(k));
  }
  Stencil mom_[3];
  std::vector<double> momB_[3];
  Stencil pS_, tS_;
  std::vector<double> pB_, tB_;
  Multigrid pMg_, tMg_;
};
