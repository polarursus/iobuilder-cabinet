// Voxel model of the solver: uniform cubic cells (h m) with a material, a part and a fluid zone
// each, as written by tools/sim-export.js (grid-<h>mm.json + .bin), or built in memory (the
// validation cavity). Cell (i, j, k) has index i + nx * (j + ny * k). A face code is
// cell * 6 + dir with dir 0..5 = -x, +x, -y, +y, -z, +z.
#pragma once

#include <array>
#include <cstdint>
#include <string>
#include <vector>

#include "json.hpp"

enum CellKind : uint8_t { OUTSIDE = 0, FLUID = 1, SOLID = 2 };
enum Exposure : uint8_t { EXP_NONE = 0, EXP_OPEN, EXP_POCKET, EXP_PLINTH, EXP_ADIABATIC, EXP_SHADED };

struct Material {
  std::string name, base;
  CellKind kind = SOLID;
  Exposure exposure = EXP_NONE;
  double k = 0;          // W/mK
  double eps = 0.9;      // long-wave emissivity of an inside face
  double alpha = -1;     // solar absorptance of an outer face (-1: the case's)
  bool fixed = false;    // solid held at fixedT (validation walls)
  double fixedT = 0;
  // A solid block that stands for a duct carrying the transfer air (the air-curtain feed):
  // its cells exchange heat with that air, hIn (W/m2K) over areaIn (m2) of inner duct wall,
  // shared by the cells of the material (streamG W/K each).
  // The film scales with the flow to the power 0.8 from hIn at qRef (m3/s).
  bool stream = false;
  double hIn = 0, areaIn = 0, streamG = 0, qRef = 0;
};

struct Model {
  int nx = 0, ny = 0, nz = 0;
  size_t n = 0;
  double h = 0;                 // m
  double origin[3] = {0, 0, 0}; // m
  bool slipZ = false;           // nz == 1 runs: the z sides are symmetry planes
  std::vector<Material> materials;
  std::vector<uint8_t> mat, part, zone;
  std::vector<std::string> partIds, zoneIds;
  struct Contact { int a, b; double R; };
  std::vector<Contact> contacts;
  struct Port { std::string key, title; std::vector<int64_t> faces; };
  std::vector<Port> ports;
  std::vector<int64_t> leakCells, takeCells, slotFaces, bypassFaces;
  json::Value desc;             // the grid description (report items, patches)

  std::vector<uint8_t> kind;    // CellKind per cell, from the material

  size_t idx(int i, int j, int k) const { return size_t(i) + size_t(nx) * (size_t(j) + size_t(ny) * size_t(k)); }
  void ijk(size_t c, int& i, int& j, int& k) const {
    i = int(c % nx);
    j = int((c / nx) % ny);
    k = int(c / (size_t(nx) * ny));
  }
  // Neighbour across face dir, or -1 outside the grid.
  int64_t nb(size_t c, int dir) const;
  void centre(size_t c, double p[3]) const;
  const Material& m(size_t c) const { return materials[mat[c]]; }
  int partIndex(const std::string& id) const;
  int zoneIndex(const std::string& id) const;
  const Port* port(const std::string& key) const;
  void finish();  // kind per cell from the materials
};

Model loadModel(const std::string& jsonPath);
