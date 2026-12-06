// GovEase Native C++17 Civic Audit & Dual-Hash Integrity Engine
// Sandboxed stdin -> stdout JSON processor compiled with g++ -O3 -std=c++17.
// Computes deterministic civic readiness scores, queue wait estimates,
// anti-bribery savings ratios, and 64-bit FNV-1a + DJB2 dual checksums.

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>

namespace {

uint64_t fnv1a64(const std::string& data) {
  uint64_t hash = 14695981039346656037ULL;
  for (unsigned char c : data) {
    hash ^= static_cast<uint64_t>(c);
    hash *= 1099511628211ULL;
  }
  return hash;
}

uint64_t djb2_64(const std::string& data) {
  uint64_t hash = 5381ULL;
  for (unsigned char c : data) {
    hash = ((hash << 5) + hash) + static_cast<uint64_t>(c);
  }
  return hash;
}

std::string to_hex64(uint64_t value) {
  std::ostringstream oss;
  oss << std::hex << std::setfill('0') << std::setw(16) << value;
  return oss.str();
}

std::string json_escape(const std::string& input) {
  std::string out;
  out.reserve(input.size() + 8);
  for (char c : input) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (static_cast<unsigned char>(c) >= 0x20) {
          out += c;
        }
        break;
    }
  }
  return out;
}

// Minimal safe JSON extractors for flat request objects
std::string extract_string_field(const std::string& json, const std::string& key, const std::string& fallback = "") {
  const std::string needle = "\"" + key + "\"";
  size_t pos = json.find(needle);
  if (pos == std::string::npos) return fallback;
  pos = json.find(':', pos + needle.size());
  if (pos == std::string::npos) return fallback;
  pos = json.find('"', pos + 1);
  if (pos == std::string::npos) return fallback;
  size_t end = pos + 1;
  std::string result;
  while (end < json.size()) {
    if (json[end] == '\\' && end + 1 < json.size()) {
      char nxt = json[end + 1];
      if (nxt == '"' || nxt == '\\' || nxt == '/') result += nxt;
      else if (nxt == 'n') result += '\n';
      else if (nxt == 't') result += '\t';
      end += 2;
      continue;
    }
    if (json[end] == '"') break;
    result += json[end++];
  }
  return result;
}

double extract_number_field(const std::string& json, const std::string& key, double fallback = 0.0) {
  const std::string needle = "\"" + key + "\"";
  size_t pos = json.find(needle);
  if (pos == std::string::npos) return fallback;
  pos = json.find(':', pos + needle.size());
  if (pos == std::string::npos) return fallback;
  size_t start = pos + 1;
  while (start < json.size() && (json[start] == ' ' || json[start] == '\t' || json[start] == '\n')) {
    ++start;
  }
  size_t end = start;
  while (end < json.size() &&
         (std::isdigit(static_cast<unsigned char>(json[end])) ||
          json[end] == '.' || json[end] == '-')) {
    ++end;
  }
  if (end == start) return fallback;
  try {
    return std::stod(json.substr(start, end - start));
  } catch (...) {
    return fallback;
  }
}

}  // namespace

int main() {
  const auto t0 = std::chrono::steady_clock::now();
  std::ostringstream buffer;
  buffer << std::cin.rdbuf();
  const std::string input = buffer.str();

  const std::string action = extract_string_field(input, "action", "health");

  if (action == "health") {
    const auto t1 = std::chrono::steady_clock::now();
    const double micros = std::chrono::duration<double, std::micro>(t1 - t0).count();
    std::cout << "{\"ok\":true,\"engine\":\"C++17 (GCC " << __GNUC__ << "." << __GNUC_MINOR__
              << " Native Binary)\",\"standard\":\"ISO C++17\",\"latencyMicros\":"
              << std::fixed << std::setprecision(1) << micros
              << ",\"capabilities\":[\"civic-readiness-score\",\"queue-wait-model\",\"anti-bribery-audit\",\"fnv1a64-djb2-hash\"]}\n";
    return 0;
  }

  if (action == "civic_audit") {
    const std::string cert_name = extract_string_field(input, "certName", "EWS Certificate");
    const std::string office_name = extract_string_field(input, "officeName", "Bhubaneswar Tehsil Office");
    const std::string officer_status = extract_string_field(input, "officerStatus", "PRESENT");
    const double docs_ready = std::clamp(extract_number_field(input, "docsReady", 3), 0.0, 20.0);
    const double docs_total = std::clamp(extract_number_field(input, "docsTotal", 5), 1.0, 20.0);
    const double statutory_fee = std::clamp(extract_number_field(input, "statutoryFee", 30), 0.0, 50000.0);
    const double tout_fee = std::clamp(extract_number_field(input, "typicalToutFee", 480), statutory_fee, 100000.0);
    const double queue_count = std::clamp(extract_number_field(input, "queueCount", 6), 0.0, 500.0);

    const double doc_ratio = std::clamp(docs_ready / docs_total, 0.0, 1.0);
    double status_bonus = 24.0;
    double service_rate_mins = 2.4;
    if (officer_status == "IN HEARING") {
      status_bonus = 15.0;
      service_rate_mins = 3.8;
    } else if (officer_status != "PRESENT") {
      status_bonus = 6.0;
      service_rate_mins = 5.5;
    }

    const int readiness_score = static_cast<int>(
        std::round(std::clamp(12.0 + doc_ratio * 64.0 + status_bonus, 5.0, 99.0)));
    const int predicted_wait_mins = static_cast<int>(
        std::round(std::clamp(queue_count * service_rate_mins + (1.0 - doc_ratio) * 9.0, 4.0, 180.0)));
    const double citizen_savings = std::max(0.0, tout_fee - statutory_fee);
    const int savings_percent = tout_fee > 0.0
        ? static_cast<int>(std::round((citizen_savings / tout_fee) * 100.0))
        : 0;

    std::string clearance_tier = "Priority Single-Trip Ready";
    if (readiness_score < 65) {
      clearance_tier = "Complete Missing Papers Before Visit";
    } else if (readiness_score < 88) {
      clearance_tier = "Nearly Ready — Verify Final Stamp";
    }

    std::ostringstream canonical;
    canonical << cert_name << "|" << office_name << "|" << officer_status << "|"
              << static_cast<int>(docs_ready) << "/" << static_cast<int>(docs_total) << "|"
              << static_cast<int>(statutory_fee) << "|" << static_cast<int>(queue_count);
    const std::string canonical_str = canonical.str();
    const std::string fnv_hex = to_hex64(fnv1a64(canonical_str));
    const std::string djb_hex = to_hex64(djb2_64(canonical_str));

    const auto t1 = std::chrono::steady_clock::now();
    const double micros = std::chrono::duration<double, std::micro>(t1 - t0).count();

    std::cout << "{\"ok\":true,"
              << "\"engine\":\"C++17 (GCC " << __GNUC__ << "." << __GNUC_MINOR__ << " Native Binary)\","
              << "\"readinessScore\":" << readiness_score << ","
              << "\"clearanceTier\":\"" << json_escape(clearance_tier) << "\","
              << "\"predictedWaitMins\":" << predicted_wait_mins << ","
              << "\"citizenSavingsInr\":" << static_cast<int>(std::round(citizen_savings)) << ","
              << "\"savingsPercent\":" << savings_percent << ","
              << "\"fnv1a64\":\"" << fnv_hex << "\","
              << "\"djb2_64\":\"" << djb_hex << "\","
              << "\"canonicalDigestInput\":\"" << json_escape(canonical_str) << "\","
              << "\"latencyMicros\":" << std::fixed << std::setprecision(1) << micros
              << "}\n";
    return 0;
  }

  std::cout << "{\"ok\":false,\"error\":\"Unsupported action\"}\n";
  return 1;
}
