#include "model.hpp"

#include <cstring>
#include <fstream>
#include <stdexcept>

static const int DIRS[6][3] = {{-1, 0, 0}, {1, 0, 0}, {0, -1, 0}, {0, 1, 0}, {0, 0, -1}, {0, 0, 1}};

int64_t Model::nb(size_t c, int dir) const {
  int i, j, k;
  ijk(c, i, j, k);
  i += DIRS[dir][0];
  j += DIRS[dir][1];
  k += DIRS[dir][2];
  if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
  return int64_t(idx(i, j, k));
}

void Model::centre(size_t c, double p[3]) const {
  int i, j, k;
  ijk(c, i, j, k);
  p[0] = origin[0] + (i + 0.5) * h;
  p[1] = origin[1] + (j + 0.5) * h;
  p[2] = origin[2] + (k + 0.5) * h;
}

int Model::partIndex(const std::string& id) const {
  for (size_t i = 0; i < partIds.size(); i++)
    if (partIds[i] == id) return int(i);
  return -1;
}

int Model::zoneIndex(const std::string& id) const {
  for (size_t i = 0; i < zoneIds.size(); i++)
    if (zoneIds[i] == id) return int(i);
  return -1;
}

const Model::Port* Model::port(const std::string& key) const {
  for (const auto& p : ports)
    if (p.key == key) return &p;
  return nullptr;
}

void Model::finish() {
  kind.assign(n, OUTSIDE);
  for (size_t c = 0; c < n; c++) kind[c] = materials[mat[c]].kind;
}

static std::vector<int64_t> int64s(const json::Value& v) {
  std::vector<int64_t> out;
  out.reserve(v.size());
  for (size_t i = 0; i < v.size(); i++) out.push_back(int64_t(v[i].number()));
  return out;
}

Model loadModel(const std::string& jsonPath) {
  Model M;
  M.desc = json::parseFile(jsonPath);
  const json::Value& d = M.desc;
  const json::Value& g = d["grid"];
  M.nx = int(g["nx"].number());
  M.ny = int(g["ny"].number());
  M.nz = int(g["nz"].number());
  M.n = size_t(M.nx) * M.ny * M.nz;
  M.h = g["h"].number() * 1e-3;
  for (int k = 0; k < 3; k++) M.origin[k] = g["origin"][k].number() * 1e-3;
  const json::Value& mats = d["materials"];
  for (size_t i = 0; i < mats.size(); i++) {
    const json::Value& mv = mats[i];
    Material m;
    m.name = mv["name"].string();
    m.base = mv.string("base", m.name);
    std::string kind = mv.string("kind", "solid");
    m.kind = kind == "fluid" ? FLUID : kind == "outside" ? OUTSIDE : SOLID;
    std::string ex = mv.string("exposure", "");
    m.exposure = ex == "open" ? EXP_OPEN : ex == "pocket" ? EXP_POCKET : ex == "plinth" ? EXP_PLINTH : ex == "adiabatic" ? EXP_ADIABATIC : ex == "shaded" ? EXP_SHADED : EXP_NONE;
    m.k = mv.number("k", 0);
    m.eps = mv.number("eps", 0.9);
    m.alpha = mv.number("alpha", -1);
    m.stream = mv.string("stream", "") == "transfer";
    m.hIn = mv.number("hIn", 0);
    m.areaIn = mv.number("areaIn", 0);
    m.qRef = mv.number("qRefM3h", 0) / 3600.0;
    M.materials.push_back(m);
  }
  for (size_t i = 0; i < d["parts"].size(); i++) M.partIds.push_back(d["parts"][i]["id"].string());
  for (size_t i = 0; i < d["zones"].size(); i++) M.zoneIds.push_back(d["zones"][i]["id"].string());
  for (size_t i = 0; i < d["contacts"].size(); i++) {
    const json::Value& c = d["contacts"][i];
    M.contacts.push_back({int(c[0].number()), int(c[1].number()), c[2].number()});
  }
  const json::Value& pt = d["patches"];
  for (const auto& kv : *pt["ports"].obj) {
    Model::Port p;
    p.key = kv.first;
    p.title = kv.second.string("title", kv.first);
    p.faces = int64s(kv.second["faces"]);
    M.ports.push_back(p);
  }
  M.leakCells = int64s(pt["leak"]["cells"]);
  M.takeCells = int64s(pt["transfer"]["take"]);
  M.slotFaces = int64s(pt["transfer"]["slot"]);
  if (pt["transfer"].has("bypass")) M.bypassFaces = int64s(pt["transfer"]["bypass"]);

  std::string bin = jsonPath.substr(0, jsonPath.find_last_of('/') + 1) + d["bin"].string();
  std::ifstream f(bin, std::ios::binary);
  if (!f) throw std::runtime_error("cannot read " + bin);
  char head[20];
  f.read(head, 20);
  if (std::memcmp(head, "IOBSIMG1", 8) != 0) throw std::runtime_error(bin + ": not a grid file");
  uint32_t dims[3];
  std::memcpy(dims, head + 8, 12);
  if (int(dims[0]) != M.nx || int(dims[1]) != M.ny || int(dims[2]) != M.nz) throw std::runtime_error(bin + ": size differs from the description");
  M.mat.resize(M.n);
  M.part.resize(M.n);
  M.zone.resize(M.n);
  f.read(reinterpret_cast<char*>(M.mat.data()), M.n);
  f.read(reinterpret_cast<char*>(M.part.data()), M.n);
  f.read(reinterpret_cast<char*>(M.zone.data()), M.n);
  if (!f) throw std::runtime_error(bin + ": truncated");
  M.finish();
  // Conductance per cell of the duct blocks: the inner wall area shared by the cells of the
  // same base material.
  for (auto& m : M.materials) {
    if (!m.stream) continue;
    size_t count = 0;
    for (size_t c = 0; c < M.n; c++) count += M.materials[M.mat[c]].base == m.base;
    m.streamG = count ? m.hIn * m.areaIn / count : 0;
  }
  return M;
}
