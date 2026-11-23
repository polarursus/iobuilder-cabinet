#include "json.hpp"

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <sstream>

namespace json {

static const Value kNull;

const Value& Value::operator[](const std::string& key) const {
  if (kind != ObjectK) throw std::runtime_error("json: not an object, key " + key);
  auto it = obj->find(key);
  if (it == obj->end()) throw std::runtime_error("json: missing key " + key);
  return it->second;
}

const Value& Value::operator[](size_t i) const {
  if (kind != ArrayK || i >= arr->size()) throw std::runtime_error("json: index out of range");
  return (*arr)[i];
}

double Value::number() const {
  if (kind == Number) return num;
  if (kind == Bool) return b ? 1 : 0;
  throw std::runtime_error("json: not a number");
}

const std::string& Value::string() const {
  if (kind != String) throw std::runtime_error("json: not a string");
  return str;
}

std::vector<double> Value::numbers() const {
  std::vector<double> v;
  if (kind != ArrayK) throw std::runtime_error("json: not an array");
  v.reserve(arr->size());
  for (const auto& e : *arr) v.push_back(e.number());
  return v;
}

namespace {

struct Parser {
  const char* p;
  const char* end;

  [[noreturn]] void fail(const char* what) {
    throw std::runtime_error(std::string("json parse: ") + what);
  }
  void ws() {
    while (p < end && (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t')) p++;
  }
  Value value() {
    ws();
    if (p >= end) fail("unexpected end");
    char c = *p;
    if (c == '{') return object();
    if (c == '[') return array();
    if (c == '"') {
      Value v;
      v.kind = Value::String;
      v.str = stringLit();
      return v;
    }
    if (c == 't' || c == 'f') {
      Value v;
      v.kind = Value::Bool;
      if (end - p >= 4 && std::string(p, 4) == "true") { v.b = true; p += 4; return v; }
      if (end - p >= 5 && std::string(p, 5) == "false") { v.b = false; p += 5; return v; }
      fail("bad literal");
    }
    if (c == 'n') {
      if (end - p >= 4 && std::string(p, 4) == "null") { p += 4; return Value(); }
      fail("bad literal");
    }
    Value v;
    v.kind = Value::Number;
    char* e = nullptr;
    v.num = std::strtod(p, &e);
    if (e == p) fail("bad number");
    p = e;
    return v;
  }
  std::string stringLit() {
    std::string s;
    p++;
    while (p < end && *p != '"') {
      if (*p == '\\') {
        p++;
        if (p >= end) fail("bad escape");
        char e = *p++;
        switch (e) {
          case '"': s += '"'; break;
          case '\\': s += '\\'; break;
          case '/': s += '/'; break;
          case 'b': s += '\b'; break;
          case 'f': s += '\f'; break;
          case 'n': s += '\n'; break;
          case 'r': s += '\r'; break;
          case 't': s += '\t'; break;
          case 'u': {
            if (end - p < 4) fail("bad unicode escape");
            unsigned cp = std::strtoul(std::string(p, 4).c_str(), nullptr, 16);
            p += 4;
            if (cp < 0x80) s += char(cp);
            else if (cp < 0x800) { s += char(0xC0 | (cp >> 6)); s += char(0x80 | (cp & 0x3F)); }
            else { s += char(0xE0 | (cp >> 12)); s += char(0x80 | ((cp >> 6) & 0x3F)); s += char(0x80 | (cp & 0x3F)); }
            break;
          }
          default: fail("bad escape");
        }
      } else {
        s += *p++;
      }
    }
    if (p >= end) fail("unterminated string");
    p++;
    return s;
  }
  Value array() {
    Value v;
    v.kind = Value::ArrayK;
    v.arr = std::make_shared<Array>();
    p++;
    ws();
    if (p < end && *p == ']') { p++; return v; }
    while (true) {
      v.arr->push_back(value());
      ws();
      if (p < end && *p == ',') { p++; continue; }
      if (p < end && *p == ']') { p++; return v; }
      fail("expected , or ]");
    }
  }
  Value object() {
    Value v;
    v.kind = Value::ObjectK;
    v.obj = std::make_shared<Object>();
    p++;
    ws();
    if (p < end && *p == '}') { p++; return v; }
    while (true) {
      ws();
      if (p >= end || *p != '"') fail("expected key");
      std::string key = stringLit();
      ws();
      if (p >= end || *p != ':') fail("expected :");
      p++;
      (*v.obj)[key] = value();
      ws();
      if (p < end && *p == ',') { p++; continue; }
      if (p < end && *p == '}') { p++; return v; }
      fail("expected , or }");
    }
  }
};

}  // namespace

Value parse(const std::string& text) {
  Parser ps{text.data(), text.data() + text.size()};
  Value v = ps.value();
  return v;
}

Value parseFile(const std::string& path) {
  std::ifstream f(path, std::ios::binary);
  if (!f) throw std::runtime_error("cannot read " + path);
  std::stringstream ss;
  ss << f.rdbuf();
  return parse(ss.str());
}

std::string quote(const std::string& s) {
  std::string o = "\"";
  for (char c : s) {
    switch (c) {
      case '"': o += "\\\""; break;
      case '\\': o += "\\\\"; break;
      case '\n': o += "\\n"; break;
      case '\r': o += "\\r"; break;
      case '\t': o += "\\t"; break;
      default:
        if (static_cast<unsigned char>(c) < 0x20) {
          char buf[8];
          std::snprintf(buf, sizeof buf, "\\u%04x", c);
          o += buf;
        } else {
          o += c;
        }
    }
  }
  return o + "\"";
}

void Writer::sep(const char* key) {
  if (!first_.empty()) {
    if (!first_.back()) out_ += ',';
    first_.back() = false;
  }
  if (key) out_ += quote(key) + ":";
}

Writer& Writer::begin(const char* key) { sep(key); out_ += '{'; first_.push_back(true); return *this; }
Writer& Writer::end() { out_ += '}'; first_.pop_back(); return *this; }
Writer& Writer::beginArray(const char* key) { sep(key); out_ += '['; first_.push_back(true); return *this; }
Writer& Writer::endArray() { out_ += ']'; first_.pop_back(); return *this; }

static std::string fmt(double v, int digits) {
  if (!std::isfinite(v)) return "null";
  char buf[48];
  std::snprintf(buf, sizeof buf, "%.*g", digits, v);
  return buf;
}

Writer& Writer::num(const char* key, double v, int digits) { sep(key); out_ += fmt(v, digits); return *this; }
Writer& Writer::num(double v, int digits) { sep(nullptr); out_ += fmt(v, digits); return *this; }
Writer& Writer::str(const char* key, const std::string& v) { sep(key); out_ += quote(v); return *this; }
Writer& Writer::str(const std::string& v) { sep(nullptr); out_ += quote(v); return *this; }
Writer& Writer::boolean(const char* key, bool v) { sep(key); out_ += v ? "true" : "false"; return *this; }
Writer& Writer::null(const char* key) { sep(key); out_ += "null"; return *this; }
Writer& Writer::raw(const char* key, const std::string& text) { sep(key); out_ += text; return *this; }

}  // namespace json
