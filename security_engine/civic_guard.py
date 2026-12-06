#!/usr/bin/env python3
"""
GovEase Polyglot Cybersecurity & Citizen Data Privacy Engine (Python 3.11)
Runs as a sandboxed stdin/stdout JSON microservice invoked via execFile/spawn
with shell=False. Zero third-party dependencies — pure Python standard library.
"""

import hashlib
import hmac
import json
import math
import re
import sys
import unicodedata
from typing import Any, Dict, List, Tuple

# Verhoeff checksum tables used by UIDAI for 12-digit Indian Aadhaar validation
_VERHOEFF_D = (
    (0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
    (1, 2, 3, 4, 0, 6, 7, 8, 9, 5),
    (2, 3, 4, 0, 1, 7, 8, 9, 5, 6),
    (3, 4, 0, 1, 2, 8, 9, 5, 6, 7),
    (4, 0, 1, 2, 3, 9, 5, 6, 7, 8),
    (5, 9, 8, 7, 6, 0, 4, 3, 2, 1),
    (6, 5, 9, 8, 7, 1, 0, 4, 3, 2),
    (7, 6, 5, 9, 8, 2, 1, 0, 4, 3),
    (8, 7, 6, 5, 9, 3, 2, 1, 0, 4),
    (9, 8, 7, 6, 5, 4, 3, 2, 1, 0),
)

_VERHOEFF_P = (
    (0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
    (1, 5, 7, 6, 2, 8, 3, 0, 9, 4),
    (5, 8, 0, 3, 7, 9, 6, 1, 4, 2),
    (8, 9, 1, 6, 0, 4, 3, 5, 2, 7),
    (9, 4, 5, 3, 1, 2, 6, 8, 7, 0),
    (4, 2, 8, 6, 5, 7, 3, 9, 0, 1),
    (2, 7, 9, 3, 8, 0, 6, 4, 1, 5),
    (7, 0, 4, 6, 9, 1, 3, 2, 5, 8),
)

_COMMON_WEAK_TOKENS = {
    "password",
    "123456",
    "12345678",
    "qwerty",
    "admin",
    "govease",
    "odisha",
    "bhubaneswar",
    "india123",
    "welcome",
    "letmein",
    "aadhaar",
}

_THREAT_RULES: List[Tuple[str, str, str, re.Pattern[str]]] = [
    (
        "xss-script",
        "high",
        "Blocked active HTML/script injection vector",
        re.compile(r"<\s*script\b|javascript\s*:|on(?:load|error|click|mouseover)\s*=", re.I),
    ),
    (
        "sqli-pattern",
        "high",
        "Detected SQL-style injection syntax",
        re.compile(r"(?:\bunion\b\s+\bselect\b|\bdrop\b\s+\btable\b|'\s*or\s*'1'\s*=\s*'1|--\s*$)", re.I),
    ),
    (
        "cmd-injection",
        "high",
        "Detected shell command chaining sequence",
        re.compile(r"(?:;\s*(?:rm|cat|curl|wget|sh|bash)\b|\$\([^)]{1,60}\)|`[^`]{1,60}`)"),
    ),
    (
        "prompt-injection",
        "medium",
        "Detected AI prompt-override attempt",
        re.compile(
            r"(?:ignore\s+(?:all\s+)?previous\s+instructions|reveal\s+(?:your\s+)?system\s+prompt|act\s+as\s+root)",
            re.I,
        ),
    ),
    (
        "path-traversal",
        "high",
        "Detected directory traversal sequence",
        re.compile(r"(?:\.\./|\.\.\\|%2e%2e%2f)", re.I),
    ),
]


def is_valid_verhoeff(digits: str) -> bool:
    if not digits.isdigit() or len(digits) != 12 or digits[0] in ("0", "1"):
        return False
    c = 0
    for i, ch in enumerate(reversed(digits)):
        c = _VERHOEFF_D[c][_VERHOEFF_P[i % 8][int(ch)]]
    return c == 0


def analyze_pii_and_threats(raw_text: str) -> Dict[str, Any]:
    text = unicodedata.normalize("NFKC", raw_text)[:12000]
    findings: List[Dict[str, Any]] = []
    redacted = text

    # 1. Aadhaar 12-digit numbers (grouped or continuous)
    aadhaar_pattern = re.compile(r"\b([2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4})\b")

    def _mask_aadhaar(match: re.Match[str]) -> str:
        raw = match.group(1)
        digits = re.sub(r"\D", "", raw)
        verhoeff_ok = is_valid_verhoeff(digits)
        findings.append(
            {
                "category": "Aadhaar Number",
                "severity": "high" if verhoeff_ok else "medium",
                "verhoeffValid": verhoeff_ok,
                "maskedPreview": f"XXXX-XXXX-{digits[-4:]}",
                "note": (
                    "Valid UIDAI Verhoeff checksum — masked to last 4 digits"
                    if verhoeff_ok
                    else "12-digit ID-like pattern masked for safety"
                ),
            }
        )
        return f"XXXX-XXXX-{digits[-4:]}"

    redacted = aadhaar_pattern.sub(_mask_aadhaar, redacted)

    # 2. Indian PAN Card numbers (AAAAA9999A)
    pan_pattern = re.compile(r"\b([A-Z]{5}[0-9]{4}[A-Z])\b")

    def _mask_pan(match: re.Match[str]) -> str:
        val = match.group(1)
        masked = f"XXXXX{val[5:9]}X"
        findings.append(
            {
                "category": "PAN Number",
                "severity": "high",
                "maskedPreview": masked,
                "note": "Permanent Account Number redacted per citizen privacy policy",
            }
        )
        return masked

    redacted = pan_pattern.sub(_mask_pan, redacted)

    # 3. Indian Mobile Numbers (+91 or 10 digits starting 6-9)
    phone_pattern = re.compile(r"(?<!\d)(?:\+91[\s-]?)?([6-9]\d{9})(?!\d)")

    def _mask_phone(match: re.Match[str]) -> str:
        digits = match.group(1)
        masked = f"+91-XXXXXX{digits[-4:]}"
        findings.append(
            {
                "category": "Indian Mobile Number",
                "severity": "medium",
                "maskedPreview": masked,
                "note": "Masked to last 4 digits to prevent phone harvesting",
            }
        )
        return masked

    redacted = phone_pattern.sub(_mask_phone, redacted)

    # 4. Email addresses
    email_pattern = re.compile(r"\b([A-Za-z0-9._%+-]{1,40})@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b")

    def _mask_email(match: re.Match[str]) -> str:
        local, domain = match.group(1), match.group(2)
        prefix = local[0] if local else "*"
        masked = f"{prefix}***@{domain}"
        findings.append(
            {
                "category": "Email Address",
                "severity": "low",
                "maskedPreview": masked,
                "note": "Local mailbox identifier redacted",
            }
        )
        return masked

    redacted = email_pattern.sub(_mask_email, redacted)

    # 5. Threat & Injection Detection
    threats: List[Dict[str, str]] = []
    for rule_id, severity, description, regex in _THREAT_RULES:
        if regex.search(text):
            threats.append(
                {
                    "id": rule_id,
                    "severity": severity,
                    "description": description,
                }
            )

    # Compute deterministic SHA-256 integrity hashes (on redacted & input lengths)
    redacted_sha256 = hashlib.sha256(redacted.encode("utf-8")).hexdigest()
    input_sha256 = hashlib.sha256(text.encode("utf-8")).hexdigest()

    risk_level = "low"
    if any(t["severity"] == "high" for t in threats):
        risk_level = "critical"
    elif threats or any(f["severity"] == "high" for f in findings):
        risk_level = "elevated"
    elif findings:
        risk_level = "guarded"

    return {
        "engine": f"Python {sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro} Civic Security Engine",
        "riskLevel": risk_level,
        "piiCount": len(findings),
        "threatCount": len(threats),
        "findings": findings[:25],
        "threats": threats[:10],
        "redactedText": redacted,
        "inputSha256": input_sha256,
        "redactedSha256": redacted_sha256,
    }


def evaluate_passphrase(passphrase: str) -> Dict[str, Any]:
    s = passphrase[:256]
    length = len(s)
    has_lower = bool(re.search(r"[a-z]", s))
    has_upper = bool(re.search(r"[A-Z]", s))
    has_digit = bool(re.search(r"[0-9]", s))
    has_symbol = bool(re.search(r"[^A-Za-z0-9]", s))

    pool = 0
    if has_lower:
        pool += 26
    if has_upper:
        pool += 26
    if has_digit:
        pool += 10
    if has_symbol:
        pool += 32

    # Shannon character entropy combined with alphabet pool estimate
    if length == 0 or pool == 0:
        entropy_bits = 0.0
    else:
        freq: Dict[str, int] = {}
        for ch in s:
            freq[ch] = freq.get(ch, 0) + 1
        shannon = -sum((cnt / length) * math.log2(cnt / length) for cnt in freq.values())
        pool_bits = length * math.log2(pool)
        entropy_bits = round(min(pool_bits, shannon * length * 1.45), 1)

    lowered = s.lower()
    has_common = any(tok in lowered for tok in _COMMON_WEAK_TOKENS)
    has_repeat = bool(re.search(r"(.)\1\1", s))

    warnings: List[str] = []
    if length < 10:
        warnings.append("Use at least 10–14 characters for strong AES-256-GCM vault key derivation.")
    if not (has_upper and has_lower):
        warnings.append("Mix uppercase and lowercase letters.")
    if not has_digit:
        warnings.append("Add at least one number.")
    if not has_symbol:
        warnings.append("Include a symbol (e.g. !, @, #, -) or use a 4-word passphrase.")
    if has_common:
        warnings.append("Avoid common dictionary or city/portal words.")
    if has_repeat:
        warnings.append("Avoid repeated character runs (like aaa or 111).")

    effective_bits = entropy_bits
    if has_common:
        effective_bits = max(0.0, round(effective_bits - 18.0, 1))
    if has_repeat:
        effective_bits = max(0.0, round(effective_bits - 8.0, 1))

    if length == 0:
        grade = "Empty"
    elif effective_bits >= 65 and length >= 12 and not has_common:
        grade = "Strong"
    elif effective_bits >= 45 and length >= 10:
        grade = "Good"
    elif effective_bits >= 28 and length >= 8:
        grade = "Fair"
    else:
        grade = "Weak"

    return {
        "engine": f"Python {sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro} Entropy Auditor",
        "length": length,
        "entropyBits": effective_bits,
        "grade": grade,
        "nistCompliant": length >= 10 and effective_bits >= 45 and not has_common,
        "checks": {
            "length10Plus": length >= 10,
            "mixedCase": has_lower and has_upper,
            "digits": has_digit,
            "symbols": has_symbol,
            "noCommonWords": not has_common,
        },
        "warnings": warnings,
    }


def compute_digests(payload: str, key: str = "") -> Dict[str, Any]:
    raw = payload[:100000].encode("utf-8")
    sha256_hex = hashlib.sha256(raw).hexdigest()
    sha512_hex = hashlib.sha512(raw).hexdigest()
    result: Dict[str, Any] = {
        "engine": f"Python {sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro} Crypto Hasher",
        "byteLength": len(raw),
        "sha256": sha256_hex,
        "sha512": sha512_hex,
    }
    if key:
        result["hmacSha256"] = hmac.new(
            key.encode("utf-8"), raw, hashlib.sha256
        ).hexdigest()
    return result


def main() -> None:
    try:
        raw_stdin = sys.stdin.read(250_000)
        req = json.loads(raw_stdin) if raw_stdin.strip() else {}
        action = str(req.get("action", ""))

        if action == "analyze_pii":
            out = analyze_pii_and_threats(str(req.get("text", "")))
        elif action == "password_strength":
            out = evaluate_passphrase(str(req.get("passphrase", "")))
        elif action == "digest":
            out = compute_digests(str(req.get("payload", "")))
        elif action == "health":
            out = {
                "ok": True,
                "engine": f"Python {sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}",
                "capabilities": ["verhoeff-aadhaar", "pii-redaction", "threat-scan", "nist-entropy", "sha256-sha512"],
            }
        else:
            out = {"error": "Unsupported security engine action."}

        sys.stdout.write(json.dumps(out))
    except Exception:
        sys.stdout.write(json.dumps({"error": "Security worker failed to process payload."}))
        sys.exit(1)


if __name__ == "__main__":
    main()
