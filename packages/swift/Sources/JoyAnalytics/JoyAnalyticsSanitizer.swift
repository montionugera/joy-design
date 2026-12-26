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

    private static let appNameRegex = try! NSRegularExpression(pattern: "^[a-z][a-z0-9-]{1,63}\\z")
    private static let eventNameRegex = try! NSRegularExpression(pattern: "^([a-z][a-z0-9_]{1,63}|\\$exposure)\\z")
    private static let compoundKeyRegex = try! NSRegularExpression(
        pattern: "(?:^|_)(?:ip|email|e_mail|phone|passw[a-z]*|token|secret)(?:_|$)",
        options: [.caseInsensitive]
    )
    // NULs and the tab, CR and LF that URL parsers skip must not hide the scheme
    private static let schemeRegex = try! NSRegularExpression(
        pattern: "^(?:[a-zA-Z][a-zA-Z0-9+.\\u0000\\t\\r\\n-]*:[\\u0000\\t\\r\\n]*)?/[\\u0000\\t\\r\\n]*/"
    )
    private static let uuidV7Regex = try! NSRegularExpression(
        pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\z"
    )
    private static let rfc3339Regex = try! NSRegularExpression(
        pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\\.[0-9]+)?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])\\z"
    )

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
    // Only these can match between two NULs without a match in the whole stripped text; the email one is too slow to repeat
    private static let boundaryRegexes = piiValueRegexes.filter {
        $0.pattern.contains("\\b") || $0.pattern.contains("(?<")
    }

    public static func isValidAppName(_ app: String) -> Bool {
        let range = NSRange(app.startIndex..<app.endIndex, in: app)
        return appNameRegex.firstMatch(in: app, range: range) != nil
    }

    public static func isValidEventName(_ name: String) -> Bool {
        if serverOnlyEvents.contains(name) { return false }
        let range = NSRange(name.startIndex..<name.endIndex, in: name)
        return eventNameRegex.firstMatch(in: name, range: range) != nil
    }

    static func isValidUuidV7(_ id: String) -> Bool {
        uuidV7Regex.firstMatch(in: id, range: NSRange(location: 0, length: id.utf16.count)) != nil
    }

    /// Accepts `Z` or an offset, with or without fractional seconds.
    static func isValidRFC3339(_ stamp: String) -> Bool {
        guard rfc3339Regex.firstMatch(in: stamp, range: NSRange(location: 0, length: stamp.utf16.count)) != nil else {
            return false
        }
        // ISO8601DateFormatter rolls 02-30 over to March, so check the calendar day directly
        let day = stamp.prefix(10).split(separator: "-").compactMap { Int($0) }
        return DateComponents(
            calendar: Calendar(identifier: .gregorian), year: day[0], month: day[1], day: day[2]
        ).isValidDate
    }

    /// Works on scalars: `replacingOccurrences` skips a NUL that a combining mark follows.
    public static func stripNullBytes(_ input: String) -> String {
        String(String.UnicodeScalarView(input.unicodeScalars.filter { $0 != "\0" }))
    }

    /// Caps by Unicode scalar count (the wire limit), not by grapheme cluster.
    private static func truncateScalars(_ input: String, _ max: Int) -> String {
        String(String.UnicodeScalarView(input.unicodeScalars.prefix(max)))
    }

    // shortcut: only the first 16 NUL runs are paired, so 153 views at most; raise it if PII hides behind more
    private static let maxNulCuts = 16

    private struct PiiView {
        let text: String
        let regexes: [NSRegularExpression]
        /// Index in the raw input of the UTF-16 unit at an index of `text`.
        let toRaw: (Int) -> Int

        /// Matches of every regex, as ranges of the raw input.
        var spans: [Range<Int>] {
            regexes.flatMap { $0.matches(in: text, range: NSRange(location: 0, length: text.utf16.count)) }
                .map { toRaw($0.range.lowerBound)..<(toRaw($0.range.upperBound - 1) + 1) }
        }
    }

    /// The texts to scan for PII. A NUL can bound a match or split one, so besides the raw text
    /// this has the NUL-stripped text between every two cuts (start, NULs, end).
    private static func piiViews(_ input: String) -> [PiiView] {
        var views = [PiiView(text: input, regexes: piiValueRegexes, toRaw: { $0 })]
        guard input.utf16.contains(0) else { return views }

        let raw = Array(input.utf16)
        // Raw index of each UTF-16 unit of the stripped text
        var kept: [Int] = []
        // Offsets in the stripped text, so a run of NULs is one cut
        var cuts = [0]
        for (i, unit) in raw.enumerated() {
            if unit != 0 {
                kept.append(i)
            } else if cuts.count <= maxNulCuts && cuts.last != kept.count {
                cuts.append(kept.count)
            }
        }
        if cuts.last != kept.count { cuts.append(kept.count) }

        let clean = kept.map { raw[$0] }
        for (n, start) in cuts.enumerated() {
            for end in cuts[(n + 1)...] {
                views.append(PiiView(
                    text: String(decoding: clean[start..<end], as: UTF16.self),
                    regexes: end - start == clean.count ? piiValueRegexes : boundaryRegexes,
                    toRaw: { kept[start + $0] }
                ))
            }
        }
        return views
    }

    public static func containsPiiValue(_ input: String) -> Bool {
        piiViews(input).contains { view in
            let range = NSRange(location: 0, length: view.text.utf16.count)
            return view.regexes.contains { $0.firstMatch(in: view.text, range: range) != nil }
        }
    }

    /// Merges the matches of every regex on every view before it replaces any, so one never hides another.
    public static func redactPiiString(_ input: String, maxLength: Int? = nil) -> String {
        let spans = piiViews(input).flatMap(\.spans)
        var out = ""
        if spans.isEmpty {
            out = stripNullBytes(input)
        } else {
            let raw = Array(input.utf16)
            var pos = 0
            for span in spans.sorted(by: { $0.lowerBound < $1.lowerBound }) {
                if span.lowerBound >= pos {
                    out += String(decoding: raw[pos..<span.lowerBound], as: UTF16.self) + redacted
                }
                pos = max(pos, span.upperBound)
            }
            // A replacement can give the text next to it the boundary it needs to match
            out = redactPiiString(out + String(decoding: raw[pos...], as: UTF16.self))
        }
        guard let maxLength, out.unicodeScalars.count > maxLength else { return out }
        // The cut can drop the trailing text that kept a value from matching
        return truncateScalars(redactPiiString(truncateScalars(out, maxLength)), maxLength)
    }

    public static func isForbiddenKey(_ rawKey: String) -> Bool {
        let key = stripNullBytes(rawKey)
        if key.isEmpty || key.unicodeScalars.count > maxPropKeyLength { return true }
        let lower = key.lowercased()
        if forbiddenExactKeys.contains(lower) { return true }
        let range = NSRange(lower.startIndex..<lower.endIndex, in: lower)
        if compoundKeyRegex.firstMatch(in: lower, range: range) != nil { return true }
        if containsPiiValue(rawKey) { return true }
        return false
    }

    public static func sanitizeProps(_ raw: [String: AnalyticsPropValue]?) -> [String: AnalyticsPropValue]? {
        guard let raw else { return nil }
        var out: [String: AnalyticsPropValue] = [:]
        // Sort keys for deterministic truncation when > maxProps
        for rawKey in raw.keys.sorted() {
            if out.count >= maxProps { break }
            let key = stripNullBytes(rawKey)
            if isForbiddenKey(rawKey) { continue }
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
        // Inner NULs stay until redaction, because they can bound PII
        var value = raw.trimmingCharacters(in: .whitespacesAndNewlines.union(CharacterSet(charactersIn: "\0")))
        if value.isEmpty { return nil }

        // Delimiters are found as scalars: a combining mark after one hides it from a Character search
        let fullRange = NSRange(value.startIndex..<value.endIndex, in: value)
        if let match = schemeRegex.firstMatch(in: value, range: fullRange),
           let swiftRange = Range(match.range, in: value) {
            let afterScheme = value.unicodeScalars[swiftRange.upperBound...]
            if let idx = afterScheme.firstIndex(where: { $0 == "/" || $0 == "?" || $0 == "#" }),
               afterScheme[idx] == "/" {
                value = String(afterScheme[idx...])
            } else {
                value = "/"
            }
        }

        let view = value.unicodeScalars
        if let cutIdx = view.firstIndex(where: { $0 == "?" || $0 == "#" }) {
            value = String(view[..<cutIdx])
        }
        if value.isEmpty {
            value = "/"
        }

        let clean = redactSegments(value)
        guard clean.unicodeScalars.count > maxPathLength else { return clean }
        // The cut can drop the trailing text that kept a segment from matching
        return truncateScalars(redactSegments(truncateScalars(clean, maxPathLength)), maxPathLength)
    }

    private static func redactSegments(_ path: String) -> String {
        path.unicodeScalars
            .split(separator: "/", omittingEmptySubsequences: false)
            .map { redactPiiString(String($0)) }
            .joined(separator: "/")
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
        if cleaned.isEmpty || containsPiiValue(raw) { return nil }
        let cut = truncateScalars(cleaned, maxSubjectIdLength)
        // The cut can drop the trailing text that kept a value from matching
        return containsPiiValue(cut) ? nil : cut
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
