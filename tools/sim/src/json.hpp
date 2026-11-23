// Minimal JSON reader and writer for the solver's input and output files: objects, arrays,
// numbers, strings (escapes \" \\ \/ \b \f \n \r \t \uXXXX as UTF-8), true, false, null.
#pragma once

#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace json {

struct Value;
using Object = std::map<std::string, Value>;
using Array = std::vector<Value>;

struct Value {
  enum Kind { Null, Bool, Number, String, ArrayK, ObjectK } kind = Null;
  bool b = false;
  double num = 0;
  std::string str;
  std::shared_ptr<Array> arr;
  std::shared_ptr<Object> obj;

  bool isNull() const { return kind == Null; }
  bool has(const std::string& key) const { return kind == ObjectK && obj->count(key) && !obj->at(key).isNull(); }
  const Value& operator[](const std::string& key) const;
  const Value& operator[](size_t i) const;
  size_t size() const { return kind == ArrayK ? arr->size() : kind == ObjectK ? obj->size() : 0; }
  double number() const;
  double number(const std::string& key, double def) const { return has(key) ? (*this)[key].number() : def; }
  const std::string& string() const;
  std::string string(const std::string& key, const std::string& def) const { return has(key) ? (*this)[key].string() : def; }
  bool boolean() const { return kind == Bool ? b : num != 0; }
  std::vector<double> numbers() const;
};

Value parse(const std::string& text);
Value parseFile(const std::string& path);

// Writer: builds compact JSON text.
class Writer {
 public:
  Writer& begin(const char* key = nullptr);   // object
  Writer& end();
  Writer& beginArray(const char* key = nullptr);
  Writer& endArray();
  Writer& num(const char* key, double v, int digits = 6);
  Writer& num(double v, int digits = 6);
  Writer& str(const char* key, const std::string& v);
  Writer& str(const std::string& v);
  Writer& boolean(const char* key, bool v);
  Writer& null(const char* key);
  Writer& raw(const char* key, const std::string& text);
  const std::string& text() const { return out_; }

 private:
  void sep(const char* key);
  std::string out_;
  std::vector<bool> first_;
};

std::string quote(const std::string& s);

}  // namespace json
