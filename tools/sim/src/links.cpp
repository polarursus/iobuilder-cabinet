// Lumped links between two face patches of the grid and vents to the outside air.
//   law:   a duct with a pressure law dp(A to B) + fan(Q) = R2 Q |Q| + R1 Q, fan(Q) = p0 (1 - Q /
//          qFree) for a fan in the duct (the hose with its booster; the cable conduit);
//   fixed: a fixed flow from A to B (an internal fan);
//   unit:  a fixed flow through a climate unit with a set-point controller: it cools the air
//          from A when it is above the cooling set point, heats it when below the heating set
//          point, within its capacity.
// The air leaving at A arrives at B at its mean temperature, changed by the duct's exchange
// with the outside air (ua), the heat of a fan in it and the unit. A vent passes C (p - p_out).
#include <algorithm>
#include <cmath>
#include <stdexcept>

#include "solver.hpp"

static const int E[3][3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}};

static double meanOf(const std::vector<double>& f, const std::vector<size_t>& cells) {
  if (cells.empty()) return 0;
  double s = 0;
  for (size_t c : cells) s += f[c];
  return s / cells.size();
}

void Solver::buildLinks() {
  const json::Value& faces = M.desc.has("patches") && M.desc["patches"].has("faces") ? M.desc["patches"]["faces"] : json::Value();
  const json::Value& cells = M.desc.has("patches") && M.desc["patches"].has("cells") ? M.desc["patches"]["cells"] : json::Value();
  auto endOf = [&](const std::string& name) {
    LinkEnd e;
    if (faces.kind != json::Value::ObjectK || !faces.has(name)) throw std::runtime_error("link patch " + name + " not in the grid");
    const json::Value& list = faces[name];
    for (size_t q = 0; q < list.size(); q++) {
      const int64_t code = int64_t(list[q].number());
      const size_t c = size_t(code / 6);
      const int dir = int(code % 6);
      int i, j, k;
      M.ijk(c, i, j, k);
      const int a = dir / 2;
      const int s = (dir % 2) ? 1 : -1;
      if (s > 0) { i += E[a][0]; j += E[a][1]; k += E[a][2]; }
      const size_t f = faceIndex(a, i, j, k);
      if (M.kind[c] != FLUID) throw std::runtime_error("link patch " + name + ": face without air");
      fstat[a][f] = F_FIXED;
      e.axis.push_back(a);
      e.faces.push_back(f);
      e.sign.push_back(s);
      e.cells.push_back(c);
    }
    e.area = e.faces.size() * h * h;
    if (e.faces.empty()) throw std::runtime_error("link patch " + name + " is empty");
    return e;
  };
  for (const auto& L : C.links) {
    Link k;
    k.name = L.name;
    k.mode = L.mode;
    k.a = endOf(L.a);
    k.b = endOf(L.b);
    k.R2 = L.R2;
    k.R1 = L.R1;
    k.p0 = L.p0;
    k.qFree = L.qFree;
    k.ua = L.ua;
    k.heatW = L.heatW;
    k.Q = L.qFixed;
    k.setCool = L.setCool;
    k.setHeat = L.setHeat;
    k.gain = L.gain;
    k.coolP35 = L.coolP35;
    k.coolP50 = L.coolP50;
    k.tiSlope = L.tiSlope;
    k.heatMax = L.heatMax;
    if (k.mode == 0 && k.Q == 0) k.Q = C.Qin > 0 ? C.Qin : 0.01;
    k.tA = k.tB = k.tIn = C.Tsupply;
    links.push_back(k);
  }
  for (const auto& V : C.vents) {
    Vent v;
    v.name = V.name;
    v.C = V.C;
    if (cells.kind != json::Value::ObjectK || !cells.has(V.cells)) throw std::runtime_error("vent patch " + V.cells + " not in the grid");
    const json::Value& list = cells[V.cells];
    double y = 0;
    for (size_t q = 0; q < list.size(); q++) {
      const size_t c = size_t(list[q].number());
      if (M.kind[c] != FLUID) continue;
      v.cells.push_back(c);
      double p[3];
      M.centre(c, p);
      y += p[1];
    }
    if (v.cells.empty()) throw std::runtime_error("vent patch " + V.cells + " has no air");
    v.y = y / v.cells.size();
    vents.push_back(v);
  }
}

void Solver::setLinkVelocities() {
  for (const auto& L : links) {
    for (size_t q = 0; q < L.a.faces.size(); q++) vel[L.a.axis[q]][L.a.faces[q]] = L.a.sign[q] * L.Q / L.a.area;
    for (size_t q = 0; q < L.b.faces.size(); q++) vel[L.b.axis[q]][L.b.faces[q]] = -L.b.sign[q] * L.Q / L.b.area;
  }
}

static double fanRise(const Solver::Link& L, double q) {
  if (L.p0 <= 0) return 0;
  return q >= 0 ? L.p0 * std::max(0.0, 1.0 - q / L.qFree) : L.p0;
}

// Flow of a law link at the pressure difference dp (A minus B): R2 Q|Q| + R1 Q - fan(Q) = dp,
// increasing in Q, by bisection.
double Solver::linkLawQ(const Link& L, double dp) const {
  double lo = -1.0, hi = 1.0;
  auto g = [&](double q) { return L.R2 * q * std::fabs(q) + L.R1 * q - fanRise(L, q) - dp; };
  for (int i = 0; i < 80; i++) {
    const double m = 0.5 * (lo + hi);
    if (g(m) > 0) hi = m; else lo = m;
  }
  return 0.5 * (lo + hi);
}

double Solver::linkSlope(const Link& L) const {
  const double fan = (L.p0 > 0 && L.Q >= 0 && L.Q < L.qFree) ? L.p0 / L.qFree : 0;
  return 1.0 / (2 * L.R2 * std::fabs(L.Q) + L.R1 + fan + 1e-12);
}

double Solver::ventDp(const Vent& v) const {
  return meanOf(p, v.cells) - F.rho * F.beta * (C.Tamb - F.T0) * F.g * (v.y - yOut);
}

double Solver::flowScale() const {
  double q = std::max(C.Qin, 1e-6);
  for (const auto& L : links) q = std::max(q, std::fabs(L.Q));
  return q;
}

double Solver::pOverOutside(size_t c) const {
  double q[3];
  M.centre(c, q);
  return p[c] - F.rho * F.beta * (C.Tamb - F.T0) * F.g * (q[1] - yOut);
}

void Solver::predictLinks() {
  const double aL = C.alphaLump;
  for (auto& L : links) {
    if (L.mode != 0) continue;
    const double dp = meanOf(p, L.a.cells) - meanOf(p, L.b.cells);
    L.dp = dp;
    L.Q = (1 - aL) * L.Q + aL * linkLawQ(L, dp);
  }
  for (auto& v : vents) v.Q = (1 - aL) * v.Q + aL * v.C * ventDp(v);
  setLinkVelocities();
}

// Inflow temperatures of the prescribed faces: the tower supply stub, the transfer outlets and
// the receiving ends of the links.
void Solver::updateInflowTemps() {
  for (int a = 0; a < 3; a++)
    if (tFixed[a].size() != fn[a]) tFixed[a].assign(fn[a], C.Tsupply);
  for (size_t f : inletFaces) tFixed[inletAxis][f] = C.Tsupply;
  for (const auto& o : outlets)
    for (size_t f : o.faces) tFixed[o.axis][f] = tTake + dTduct;
  const double rcp = F.rho * F.cp;
  for (auto& L : links) {
    L.tA = meanOf(T, L.a.cells);
    L.tB = meanOf(T, L.b.cells);
    const double q = std::fabs(L.Q);
    const double from = L.Q >= 0 ? L.tA : L.tB;
    double t = from;
    if (L.mode == 2) {
      // Climate unit: capacity from the data sheet points at 35 C inside (L35L35, L35L50),
      // linear in the outside temperature and scaled by the inside temperature.
      // The controller output is relaxed: the box answers its own outlet within one outer
      // iteration, so a full step with a gain above rho cp Q would overshoot.
      const double pc = std::max(0.0, (L.coolP35 + (L.coolP50 - L.coolP35) * (C.Tamb - 35) / 15) * (1 + L.tiSlope * (from - 35)));
      const double aU = q > 0 && L.gain > 0 ? std::min(1.0, 0.5 * rcp * q / L.gain) : 1.0;
      L.coolW = (1 - aU) * L.coolW + aU * std::clamp(L.gain * (from - L.setCool), 0.0, pc);
      L.heatUnitW = (1 - aU) * L.heatUnitW + aU * std::clamp(L.gain * (L.setHeat - from), 0.0, L.heatMax);
      if (q > 0) t = from + (L.heatUnitW - L.coolW) / (rcp * q);
    } else if (q > 0) {
      if (L.ua > 0) t = C.Tamb + (from - C.Tamb) * std::exp(-L.ua / (rcp * q));
      t += L.heatW / (rcp * q);
    }
    L.tIn = t;
    const LinkEnd& recv = L.Q >= 0 ? L.b : L.a;
    for (size_t k = 0; k < recv.faces.size(); k++) tFixed[recv.axis[k]][recv.faces[k]] = t;
  }
}
