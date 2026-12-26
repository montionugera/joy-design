import Foundation

public enum JoyAnalyticsSanitizer {
    public static let redacted = "[redacted]"
    public static let maxEventsPerBatch = 100
    public static let safeEnvelopeBytes = 60_000
    public static let maxQueueSize = 200
    public static let maxProps = 20
    public static let maxPropKeyLength = 64
    public static let maxPropValueLength = 256
    public static let maxPathLength = 512
    public static let maxSubjectIdLength = 128

    public static let serverOnlyEvents: Set<String> = [
        "user_created",
        "signup_completed",
        "first_backtest_submitted",
        "checkout_completed"
    ]

    public static let forbiddenExactKeys: Set<String> = [
        "email", "e_mail", "phone", "tel", "name", "first_name", "last_name",
        "address", "password", "passwd", "token", "secret", "ssn", "card",
        "credit_card", "iban", "ip", "ua", "user_agent", "useragent",
        "authorization", "cookie"
    ]

    private static let appNameRegex = try! NSRegularExpression(pattern: "^[a-z][a-z0-9-]{1,63}$")
    private static let eventNameRegex = try! NSRegularExpression(pattern: "^([a-z][a-z0-9_]{1,63}|\\$exposure)$")
    private static let compoundKeyRegex = try! NSRegularExpression(
        pattern: "(?:^|_)(?:ip|email|e_mail|phone|passw[a-z]*|token|secret)(?:_|$)",
        options: [.caseInsensitive]
    )
    private static let schemeRegex = try! NSRegularExpression(pattern: "^(?:[a-zA-Z][a-zA-Z0-9+.-]*:)?//")

    private static let piiValueRegexes: [NSRegularExpression] = [
        try! NSRegularExpression(pattern: "\\beyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\b"),
        try! NSRegularExpression(pattern: "\\bBearer\\s+[A-Za-z0-9._~+/-]+=*", options: [.caseInsensitive]),
        try! NSRegularExpression(pattern: "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}"),
        // Alphanumeric bounds (like joy-signal's \b) keep `std::collections` and `Foo::bar` non-PII; the Thai phone one keeps UUIDs.
        try! NSRegularExpression(
            pattern: "(?<![0-9A-Za-z])(?:(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,5}(?::[0-9a-fA-F]{1,4}){1,2}|(?:[0-9a-fA-F]{1,4}:){1,4}(?::[0-9a-fA-F]{1,4}){1,3}|(?:[0-9a-fA-F]{1,4}:){1,3}(?::[0-9a-fA-F]{1,4}){1,4}|(?:[0-9a-fA-F]{1,4}:){1,2}(?::[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:(?::[0-9a-fA-F]{1,4}){1,6}|:(?::[0-9a-fA-F]{1,4}){1,7})(?![0-9A-Za-z:])"
        ),
        // joy-signal pii.rs also flags 6+ bare hex groups and any `hex::` prefix; runs after the full IPv6 match above.
        try! NSRegularExpression(
            pattern: "(?<![0-9A-Za-z])(?:(?:[0-9a-fA-F]{1,4}:){5,7}[0-9a-fA-F]{1,4}(?![0-9A-Za-z])|(?:[0-9a-fA-F]{1,4}:){1,6}:)"
        ),
        try! NSRegularExpression(
            pattern: "(?<![0-9A-Za-z])(?:(?:25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])\\.){3}(?:25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])(?![0-9A-Za-z])"
        ),
        try! NSRegularExpression(pattern: "\\+[1-9][0-9]{7,14}"),
        try! NSRegularExpression(pattern: "(?<![0-9A-Za-z])0[689][0-9]?[- ]?[0-9]{3}[- ]?[0-9]{4}(?![0-9A-Za-z])")
    ]

    public static func isValidAppName(_ app: String) -> Bool {
        let range = NSRange(app.startIndex..<app.endIndex, in: app)
        return appNameRegex.firstMatch(in: app, range: range) != nil
    }

    public static func isValidEventName(_ name: String) -> Bool {
        if serverOnlyEvents.contains(name) { return false }
        let range = NSRange(name.startIndex..<name.endIndex, in: name)
        return eventNameRegex.firstMatch(in: name, range: range) != nil
    }

    public static func stripNullBytes(_ input: String) -> String {
        input.replacingOccurrences(of: "\0", with: "")
    }

    /// Caps by Unicode scalar count (the wire limit), not by grapheme cluster.
    private static func truncateScalars(_ input: String, _ max: Int) -> String {
        String(String.UnicodeScalarView(input.unicodeScalars.prefix(max)))
    }

    public static func containsPiiValue(_ input: String) -> Bool {
        let clean = stripNullBytes(input)
        let range = NSRange(clean.startIndex..<clean.endIndex, in: clean)
        for regex in piiValueRegexes {
            if regex.firstMatch(in: clean, range: range) != nil {
                return true
            }
        }
        return false
    }

    public static func redactPiiString(_ input: String, maxLength: Int? = nil) -> String {
        var out = stripNullBytes(input)
        for regex in piiValueRegexes {
            let range = NSRange(out.startIndex..<out.endIndex, in: out)
            out = regex.stringByReplacingMatches(in: out, range: range, withTemplate: redacted)
        }
        return maxLength.map { truncateScalars(out, $0) } ?? out
    }

    public static func isForbiddenKey(_ rawKey: String) -> Bool {
        let key = stripNullBytes(rawKey)
        if key.isEmpty || key.unicodeScalars.count > maxPropKeyLength { return true }
        let lower = key.lowercased()
        if forbiddenExactKeys.contains(lower) { return true }
        let range = NSRange(lower.startIndex..<lower.endIndex, in: lower)
        if compoundKeyRegex.firstMatch(in: lower, range: range) != nil { return true }
        if containsPiiValue(key) { return true }
        return false
    }

    public static func sanitizeProps(_ raw: [String: AnalyticsPropValue]?) -> [String: AnalyticsPropValue]? {
        guard let raw else { return nil }
        var out: [String: AnalyticsPropValue] = [:]
        // Sort keys for deterministic truncation when > maxProps
        for rawKey in raw.keys.sorted() {
            if out.count >= maxProps { break }
            let key = stripNullBytes(rawKey)
            if isForbiddenKey(key) { continue }
            guard let val = raw[rawKey] else { continue }
            switch val {
            case .string(let s):
                out[key] = .string(redactPiiString(s, maxLength: maxPropValueLength))
            case .number(let n):
                if n.isFinite {
                    out[key] = .number(n)
                }
            case .bool(let b):
                out[key] = .bool(b)
            }
        }
        return out.isEmpty ? nil : out
    }

    public static func sanitizePath(_ raw: String?) -> String? {
        guard let raw else { return nil }
        var value = stripNullBytes(raw).trimmingCharacters(in: .whitespacesAndNewlines)
        if value.isEmpty { return nil }

        let fullRange = NSRange(value.startIndex..<value.endIndex, in: value)
        if let match = schemeRegex.firstMatch(in: value, range: fullRange),
           let swiftRange = Range(match.range, in: value) {
            let afterScheme = String(value[swiftRange.upperBound...])
            if let slashIdx = afterScheme.firstIndex(where: { $0 == "/" || $0 == "?" || $0 == "#" }) {
                if afterScheme[slashIdx] == "/" {
                    value = String(afterScheme[slashIdx...])
                } else {
                    value = "/"
                }
            } else {
                value = "/"
            }
        }

        if let qIdx = value.firstIndex(of: "?") {
            value = String(value[..<qIdx])
        }
        if let hIdx = value.firstIndex(of: "#") {
            value = String(value[..<hIdx])
        }
        if value.isEmpty {
            value = "/"
        }

        let segments = value.split(separator: "/", omittingEmptySubsequences: false).map { seg in
            redactPiiString(String(seg))
        }
        return truncateScalars(segments.joined(separator: "/"), maxPathLength)
    }

    public static func sanitizeUtm(_ raw: UtmParams?) -> UtmParams? {
        guard let raw else { return nil }
        func clean(_ s: String?) -> String? {
            guard let s else { return nil }
            let v = redactPiiString(s, maxLength: maxPropValueLength)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            return v.isEmpty ? nil : v
        }
        let utm = UtmParams(
            source: clean(raw.source),
            medium: clean(raw.medium),
            campaign: clean(raw.campaign),
            term: clean(raw.term),
            content: clean(raw.content)
        )
        if utm.source == nil && utm.medium == nil && utm.campaign == nil && utm.term == nil && utm.content == nil {
            return nil
        }
        return utm
    }

    public static func sanitizeSubjectId(_ raw: String?) -> String? {
        guard let raw else { return nil }
        let cleaned = stripNullBytes(raw).trimmingCharacters(in: .whitespacesAndNewlines)
        if cleaned.isEmpty || containsPiiValue(cleaned) { return nil }
        return truncateScalars(cleaned, maxSubjectIdLength)
    }

    public static func generateUuidV7(nowMs: Int64 = Int64(Date().timeIntervalSince1970 * 1000.0)) -> String {
        var bytes = [UInt8](repeating: 0, count: 16)
        for i in 0..<16 {
            bytes[i] = UInt8.random(in: 0...255)
        }
        let ts = UInt64(max(0, nowMs))
        bytes[0] = UInt8((ts >> 40) & 0xFF)
        bytes[1] = UInt8((ts >> 32) & 0xFF)
        bytes[2] = UInt8((ts >> 24) & 0xFF)
        bytes[3] = UInt8((ts >> 16) & 0xFF)
        bytes[4] = UInt8((ts >> 8) & 0xFF)
        bytes[5] = UInt8(ts & 0xFF)

        bytes[6] = (bytes[6] & 0x0F) | 0x70
        bytes[8] = (bytes[8] & 0x3F) | 0x80

        let hexChars = Array("0123456789abcdef")
        var out = ""
        out.reserveCapacity(36)
        for i in 0..<16 {
            let b = Int(bytes[i])
            out.append(hexChars[(b >> 4) & 0x0F])
            out.append(hexChars[b & 0x0F])
            if i == 3 || i == 5 || i == 7 || i == 9 {
                out.append("-")
            }
        }
        return out
    }

    public static func formatRFC3339(_ date: Date) -> String {
        date.ISO8601Format(
            .iso8601.year().month().day().time(includingFractionalSeconds: true).timeZone(separator: .colon)
        )
    }
}
