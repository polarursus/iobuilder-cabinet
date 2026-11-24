#include "case.hpp"

#include <algorithm>
#include <cmath>
#include <stdexcept>

static double interp(const std::vector<double>& xs, const std::vector<double>& ys, double v) {
  const size_t n = xs.size();
  if (n < 2) throw std::runtime_error("curve: fewer than two points");
  const double lv = std::log(std::max(v, 1e-30));
  size_t i = 0;
  if (v <= xs[0]) i = 0;
  else if (v >= xs[n - 1]) i = n - 2;
  else i = size_t(std::upper_bound(xs.begin(), xs.end(), v) - xs.begin()) - 1;
  const double x0 = std::log(xs[i]), x1 = std::log(xs[i + 1]);
  const double y0 = std::log(std::max(ys[i], 1e-30)), y1 = std::log(std::max(ys[i + 1], 1e-30));
  const double s = (y1 - y0) / (x1 - x0);
  return std::exp(y0 + s * (lv - x0));
}

double Curve::at(double v) const {
  if (v <= 0) return 0;
  return interp(x, y, v);
}

double Curve::inverse(double v) const {
  if (v <= 0) return 0;
  return interp(y, x, v);
}

double Curve::slope(double v) const {
  const double a = std::max(v, x.front() * 1.0001);
  const double d = a * 1e-3;
  return (at(a + d) - at(a - d)) / (2 * d);
}

Fluid Fluid::air(double t) {
  Fluid f;
  f.rho = 353.0 / (t + 273.15);
  f.mu = 1.72e-5 + 4.8e-8 * t;
  f.k = 0.0241 + 7.6e-5 * t;
  f.cp = 1006;
  f.beta = 1.0 / (t + 273.15);
  f.T0 = t;
  return f;
}

static Curve curveOf(const json::Value& v) {
  Curve c;
  for (size_t i = 0; i < v.size(); i++) {
    c.x.push_back(v[i][0].number());
    c.y.push_back(v[i][1].number());
  }
  return c;
}

Case readCase(const json::Value& r, double Tref) {
  (void)Tref;
  Case c;
  c.id = r["id"].string();
  c.title = r.string("title", c.id);
  c.caseId = r.string("case", "");
  c.model = r.string("model", "");
  c.arrangement = r.string("arrangement", "");
  c.joint = r.string("joint", "");
  const json::Value& a = r["ambient"];
  c.Tamb = a["T"].number();
  c.rh = a.number("rh", 50);
  c.ho = a["ho"].number();
  c.hr = a["hr"].number();
  c.Tsky = a["sky"].number();
  c.Tground = a["ground"].number();
  c.Tplinth = a["plinth"].number();
  c.alpha = a.number("alpha", 0.35);
  if (r.has("sun")) {
    const json::Value& s = r["sun"];
    c.sun = true;
    for (int k = 0; k < 3; k++) c.sunDir[k] = s["dir"][k].number();
    c.dni = s["dni"].number();
    c.diffuse = s["diffuse"].number();
    c.horiz = s["horiz"].number();
    c.diffVert = s["diffVert"].number();
    c.sunGround = s["ground"].number();
    c.window = s["window"].number();
    c.paneAbs = s["paneAbs"].number();
    c.paneTrans = s["paneTrans"].number();
  }
  if (r.has("pocket")) c.pocketH = r["pocket"].number("hFactor", 0.7);
  // Tower alone: a fixed supply at a port and the return curve at another; coupled with the
  // cabinet: links instead (supply only gives the start temperature and the flow scale).
  c.Tsupply = r["supply"]["T"].number();
  c.Qin = r["supply"]["m3h"].number() / 3600.0;
  if (r["supply"].has("port")) {
    c.supplyPort = r["supply"]["port"].string();
    c.outletPort = r["outlet"]["port"].string();
    // The tables are Q(p): x = pressure, y = flow.
    c.outlet = curveOf(r["outlet"]["curve"]);
  }
  c.leak = curveOf(r["leak"]["curve"]);
  c.gapH = r["leak"].number("gapH", 0);
  const json::Value& t = r["transfer"];
  c.transferDir = int(t["dir"].number());
  if (t.has("R2")) {
    // Lumped law given by the project (dp = R2 Q |Q|), the slot area and the slot share.
    c.R2 = t["R2"].number();
    c.Rch = t.number("Rch", 0);
    c.slotArea = t["slotArea"].number();
    c.slotShare = t.number("slotShare", 1);
  } else {
    const double aHoles = t["holes"].number() * M_PI * std::pow(t["holeD"].number() * 1e-3, 2) / 4;
    const double kHole = 1.0 / std::pow(t["cd"].number(), 2);
    c.slotArea = t["slotArea"].number();
    const double rho = Fluid::air(c.Tsupply).rho;
    c.R2 = 0.5 * rho * (kHole / (aHoles * aHoles) + t["kSlot"].number() / (c.slotArea * c.slotArea));
    if (t.has("channel")) {
      // Each of the ways round carries the flow divided by their number.
      const json::Value& ch = t["channel"];
      const double a = ch["area"].number() * ch.number("ways", 1);
      const double k = ch["f"].number() * ch["length"].number() / ch["dh"].number() + ch["k"].number();
      c.Rch = 0.5 * rho * k / (a * a);
      c.R2 += c.Rch;
    }
  }
  c.R1 = c.R2 * 0.02 * std::max(c.Qin, 1e-4);
  for (const auto& kv : *r["loads"].obj) c.loads[kv.first] = kv.second.number();
  if (r.has("links")) {
    const json::Value& ls = r["links"];
    for (size_t i = 0; i < ls.size(); i++) {
      const json::Value& l = ls[i];
      Case::LinkSpec k;
      k.name = l["name"].string();
      k.a = l["a"].string();
      k.b = l["b"].string();
      const std::string mode = l.string("mode", "law");
      k.mode = mode == "fixed" ? 1 : mode == "unit" ? 2 : 0;
      k.R2 = l.number("R2", 0);
      k.R1 = l.number("R1", k.R2 * 0.02 * 0.01);
      if (l.has("fan")) {
        k.p0 = l["fan"]["p0"].number();
        k.qFree = l["fan"]["qFreeM3h"].number() / 3600.0;
      }
      k.ua = l.number("ua", 0);
      k.heatW = l.number("heatW", 0);
      k.qFixed = l.number("m3h", 0) / 3600.0;
      if (l.has("unit")) {
        const json::Value& u = l["unit"];
        k.setCool = u["setCool"].number();
        k.setHeat = u["setHeat"].number();
        k.gain = u.number("gain", 500);
        k.coolP35 = u["coolL35L35"].number();
        k.coolP50 = u["coolL35L50"].number();
        k.tiSlope = u.number("tiSlope", 0.015);
        k.heatMax = u.number("heatW", 0);
      }
      c.links.push_back(k);
    }
  }
  if (r.has("vents")) {
    const json::Value& vs = r["vents"];
    for (size_t i = 0; i < vs.size(); i++) c.vents.push_back({vs[i]["name"].string(), vs[i]["cells"].string(), vs[i]["C"].number()});
  }
  c.dewIn = r["dew"]["in"].number();
  c.dewOut = r["dew"]["out"].number();
  return c;
}

void readSettings(Case& c, const json::Value& s) {
  if (s.kind != json::Value::ObjectK) return;
  c.maxIter = int(s.number("maxIter", c.maxIter));
  c.minIter = int(s.number("minIter", c.minIter));
  c.report = int(s.number("report", c.report));
  c.alphaU = s.number("alphaU", c.alphaU);
  c.alphaP = s.number("alphaP", c.alphaP);
  c.alphaT = s.number("alphaT", c.alphaT);
  c.alphaLump = s.number("alphaLump", c.alphaLump);
  c.momSweeps = int(s.number("momSweeps", c.momSweeps));
  c.pTol = s.number("pTol", c.pTol);
  c.pMaxIt = int(s.number("pMaxIt", c.pMaxIt));
  c.tTol = s.number("tTol", c.tTol);
  c.tMaxIt = int(s.number("tMaxIt", c.tMaxIt));
  c.energyEvery = int(s.number("energyEvery", c.energyEvery));
  c.massTol = s.number("massTol", c.massTol);
  c.tempTol = s.number("tempTol", c.tempTol);
  c.threads = int(s.number("threads", c.threads));
  if (s.has("turbulence")) c.turbulence = s["turbulence"].boolean();
  if (s.has("wallFunction")) c.wallFunction = s["wallFunction"].boolean();
  if (s.has("filmCorrelation")) c.filmCorrelation = s["filmCorrelation"].boolean();
  if (s.has("radiation")) c.radiation = s["radiation"].boolean();
  c.filmL = s.number("filmL", c.filmL);
  c.initFrom = s.string("initFrom", c.initFrom);
  if (s.has("writeState")) c.writeState = s["writeState"].boolean();
  c.balanceTol = s.number("balanceTol", c.balanceTol);
}
