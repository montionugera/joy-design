package com.joymify.analytics

import java.security.SecureRandom
import java.time.Instant

object JoyAnalyticsSanitizer {
    const val REDACTED = "[redacted]"
    const val MAX_EVENTS_PER_BATCH = 100
    const val SAFE_ENVELOPE_BYTES = 60_000
    const val MAX_QUEUE_SIZE = 200
    const val MAX_PROPS = 20
    const val MAX_PROP_KEY_LENGTH = 64
    const val MAX_PROP_VALUE_LENGTH = 256
    const val MAX_PATH_LENGTH = 512
    const val MAX_SUBJECT_ID_LENGTH = 128

    val SERVER_ONLY_EVENTS: Set<String> = setOf(
        "user_created",
        "signup_completed",
        "first_backtest_submitted",
        "checkout_completed"
    )

    val FORBIDDEN_EXACT_KEYS: Set<String> = setOf(
        "email", "e_mail", "phone", "tel", "name", "first_name", "last_name",
        "address", "password", "passwd", "token", "secret", "ssn", "card",
        "credit_card", "iban", "ip", "ua", "user_agent", "useragent",
        "authorization", "cookie"
    )

    private val APP_NAME_RE = Regex("^[a-z][a-z0-9-]{1,63}$")
    private val EVENT_NAME_RE = Regex("^([a-z][a-z0-9_]{1,63}|\\\$exposure)$")
    private val COMPOUND_KEY_RE = Regex(
        "(?:^|_)(?:ip|email|e_mail|phone|passw[a-z]*|token|secret)(?:_|$)",
        RegexOption.IGNORE_CASE
    )
    // NULs and the tab, CR and LF that URL parsers skip must not hide the scheme
    private val SCHEME_RE = Regex("^(?:[a-zA-Z][a-zA-Z0-9+.\\u0000\\t\\r\\n-]*:[\\u0000\\t\\r\\n]*)?/[\\u0000\\t\\r\\n]*/")

    private val PII_VALUE_REGEXES: List<Regex> = listOf(
        Regex("\\beyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\b"),
        Regex("\\bBearer\\s+[A-Za-z0-9._~+/-]+=*", RegexOption.IGNORE_CASE),
        Regex("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}"),
        // Alphanumeric bounds (like joy-signal's \b) keep `std::collections` and `Foo::bar` non-PII; the Thai phone one keeps UUIDs.
        Regex(
            "(?<![0-9A-Za-z])(?:(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,5}(?::[0-9a-fA-F]{1,4}){1,2}|(?:[0-9a-fA-F]{1,4}:){1,4}(?::[0-9a-fA-F]{1,4}){1,3}|(?:[0-9a-fA-F]{1,4}:){1,3}(?::[0-9a-fA-F]{1,4}){1,4}|(?:[0-9a-fA-F]{1,4}:){1,2}(?::[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:(?::[0-9a-fA-F]{1,4}){1,6}|:(?::[0-9a-fA-F]{1,4}){1,7})(?![0-9A-Za-z:])"
        ),
        // joy-signal pii.rs also flags 6+ bare hex groups and any `hex::` prefix; runs after the full IPv6 match above.
        Regex(
            "(?<![0-9A-Za-z])(?:(?:[0-9a-fA-F]{1,4}:){5,7}[0-9a-fA-F]{1,4}(?![0-9A-Za-z])|(?:[0-9a-fA-F]{1,4}:){1,6}:)"
        ),
        Regex("(?<![0-9A-Za-z])(?:(?:25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])\\.){3}(?:25[0-5]|2[0-4][0-9]|1?[0-9]?[0-9])(?![0-9A-Za-z])"),
        Regex("\\+[1-9][0-9]{7,14}"),
        Regex("(?<![0-9A-Za-z])0[689][0-9]?[- ]?[0-9]{3}[- ]?[0-9]{4}(?![0-9A-Za-z])")
    )
    // Only these can match between two NULs without a match in the whole stripped text; the email one is too slow to repeat
    private val BOUNDARY_REGEXES = PII_VALUE_REGEXES.filter { "\\b" in it.pattern || "(?<" in it.pattern }

    private val secureRandom = SecureRandom()
    private val hexChars = "0123456789abcdef".toCharArray()

    fun isValidAppName(app: String): Boolean = APP_NAME_RE.matches(app)

    fun isValidEventName(name: String): Boolean =
        !SERVER_ONLY_EVENTS.contains(name) && EVENT_NAME_RE.matches(name)

    fun stripNullBytes(input: String): String = input.replace("\u0000", "")

    /** Caps by Unicode scalar count, so a surrogate pair is never split. */
    private fun truncateScalars(input: String, max: Int): String =
        if (input.codePointCount(0, input.length) <= max) input
        else input.substring(0, input.offsetByCodePoints(0, max))

    // shortcut: only the first 16 NUL runs are paired, so 153 views at most; raise it if PII hides behind more
    private const val MAX_NUL_CUTS = 16

    /** [toRaw] gives the index in the raw input of the char at an index of [text]. */
    private class PiiView(val text: String, val regexes: List<Regex>, val toRaw: (Int) -> Int)

    /**
     * The texts to scan for PII. A NUL can bound a match or split one, so besides the raw text
     * this has the NUL-stripped text between every two cuts (start, NULs, end).
     */
    private fun piiViews(input: String): List<PiiView> {
        val views = mutableListOf(PiiView(input, PII_VALUE_REGEXES) { it })
        if (!input.contains('\u0000')) return views

        // Raw index of each char of the stripped text
        val kept = ArrayList<Int>()
        // Offsets in the stripped text, so a run of NULs is one cut
        val cuts = mutableListOf(0)
        for (i in input.indices) {
            if (input[i] != '\u0000') kept.add(i)
            else if (cuts.size <= MAX_NUL_CUTS && cuts.last() != kept.size) cuts.add(kept.size)
        }
        if (cuts.last() != kept.size) cuts.add(kept.size)

        val clean = stripNullBytes(input)
        for ((n, start) in cuts.withIndex()) {
            for (end in cuts.drop(n + 1)) {
                val regexes = if (end - start == clean.length) PII_VALUE_REGEXES else BOUNDARY_REGEXES
                views.add(PiiView(clean.substring(start, end), regexes) { kept[start + it] })
            }
        }
        return views
    }

    fun containsPiiValue(input: String): Boolean =
        piiViews(input).any { view -> view.regexes.any { it.containsMatchIn(view.text) } }

    /** Merges the matches of every regex on every view before it replaces any, so one never hides another. */
    fun redactPiiString(input: String, maxLength: Int? = null): String {
        val spans = piiViews(input).flatMap { view ->
            view.regexes.flatMap { re ->
                re.findAll(view.text).map { view.toRaw(it.range.first)..view.toRaw(it.range.last) }
            }
        }
        val merged = StringBuilder()
        var pos = 0
        for (span in spans.sortedBy { it.first }) {
            if (span.first >= pos) merged.append(input, pos, span.first).append(REDACTED)
            pos = maxOf(pos, span.last + 1)
        }
        merged.append(input, pos, input.length)
        // A replacement can give the text next to it the boundary it needs to match
        val out = if (spans.isEmpty()) stripNullBytes(input) else redactPiiString(merged.toString())

        if (maxLength == null) return out
        val cut = truncateScalars(out, maxLength)
        // The cut can drop the trailing text that kept a value from matching
        return if (cut == out) out else truncateScalars(redactPiiString(cut), maxLength)
    }

    fun isForbiddenKey(rawKey: String): Boolean {
        val key = stripNullBytes(rawKey)
        if (key.isEmpty() || key.codePointCount(0, key.length) > MAX_PROP_KEY_LENGTH) return true
        val lower = key.lowercase()
        if (FORBIDDEN_EXACT_KEYS.contains(lower)) return true
        if (COMPOUND_KEY_RE.containsMatchIn(lower)) return true
        if (containsPiiValue(rawKey)) return true
        return false
    }

    fun sanitizeProps(raw: Map<String, Any?>?): Map<String, AnalyticsPropValue>? {
        if (raw == null) return null
        val out = LinkedHashMap<String, AnalyticsPropValue>()
        for ((rawKey, rawVal) in raw) {
            if (out.size >= MAX_PROPS) break
            val key = stripNullBytes(rawKey)
            if (isForbiddenKey(rawKey)) continue
            when (rawVal) {
                is AnalyticsPropValue.StringVal ->
                    out[key] = AnalyticsPropValue.StringVal(redactPiiString(rawVal.value, MAX_PROP_VALUE_LENGTH))
                is AnalyticsPropValue.NumberVal ->
                    if (rawVal.value.isFinite()) out[key] = rawVal
                is AnalyticsPropValue.BoolVal ->
                    out[key] = rawVal
                is String ->
                    out[key] = AnalyticsPropValue.StringVal(redactPiiString(rawVal, MAX_PROP_VALUE_LENGTH))
                is Number -> {
                    val d = rawVal.toDouble()
                    if (d.isFinite()) out[key] = AnalyticsPropValue.NumberVal(d)
                }
                is Boolean ->
                    out[key] = AnalyticsPropValue.BoolVal(rawVal)
            }
        }
        return if (out.isEmpty()) null else out
    }

    fun sanitizePath(raw: String?): String? {
        if (raw == null) return null
        // Inner NULs stay until redaction, because they can bound PII
        var value = raw.trim { it.isWhitespace() || it == '\u0000' }
        if (value.isEmpty()) return null

        val schemeMatch = SCHEME_RE.find(value)
        if (schemeMatch != null) {
            val afterScheme = value.substring(schemeMatch.range.last + 1)
            val idx = afterScheme.indexOfFirst { it == '/' || it == '?' || it == '#' }
            value = when {
                idx == -1 -> "/"
                afterScheme[idx] == '/' -> afterScheme.substring(idx)
                else -> "/"
            }
        }

        val qIdx = value.indexOf('?')
        if (qIdx != -1) value = value.substring(0, qIdx)
        val hIdx = value.indexOf('#')
        if (hIdx != -1) value = value.substring(0, hIdx)
        if (value.isEmpty()) value = "/"

        val clean = redactSegments(value)
        val cut = truncateScalars(clean, MAX_PATH_LENGTH)
        // The cut can drop the trailing text that kept a segment from matching
        return if (cut == clean) clean else truncateScalars(redactSegments(cut), MAX_PATH_LENGTH)
    }

    private fun redactSegments(path: String): String =
        path.split('/').joinToString("/") { seg -> redactPiiString(seg) }

    fun sanitizeUtm(raw: UtmParams?): UtmParams? {
        if (raw == null) return null
        fun clean(s: String?): String? {
            if (s == null) return null
            val v = redactPiiString(s, MAX_PROP_VALUE_LENGTH).trim()
            return v.ifEmpty { null }
        }
        val utm = UtmParams(
            source = clean(raw.source),
            medium = clean(raw.medium),
            campaign = clean(raw.campaign),
            term = clean(raw.term),
            content = clean(raw.content)
        )
        return if (utm.source == null && utm.medium == null && utm.campaign == null && utm.term == null && utm.content == null) {
            null
        } else {
            utm
        }
    }

    fun sanitizeSubjectId(raw: String?): String? {
        if (raw == null) return null
        val cleaned = stripNullBytes(raw).trim()
        if (cleaned.isEmpty() || containsPiiValue(raw)) return null
        val cut = truncateScalars(cleaned, MAX_SUBJECT_ID_LENGTH)
        // The cut can drop the trailing text that kept a value from matching
        return if (containsPiiValue(cut)) null else cut
    }

    fun generateUuidV7(nowMs: Long = System.currentTimeMillis()): String {
        val bytes = ByteArray(16)
        secureRandom.nextBytes(bytes)
        val ts = if (nowMs < 0L) 0L else nowMs
        bytes[0] = ((ts ushr 40) and 255L).toByte()
        bytes[1] = ((ts ushr 32) and 255L).toByte()
        bytes[2] = ((ts ushr 24) and 255L).toByte()
        bytes[3] = ((ts ushr 16) and 255L).toByte()
        bytes[4] = ((ts ushr 8) and 255L).toByte()
        bytes[5] = (ts and 255L).toByte()

        bytes[6] = ((bytes[6].toInt() and 15) or 112).toByte()
        bytes[8] = ((bytes[8].toInt() and 63) or 128).toByte()

        val sb = StringBuilder(36)
        for (i in 0 until 16) {
            val b = bytes[i].toInt() and 255
            sb.append(hexChars[(b ushr 4) and 15])
            sb.append(hexChars[b and 15])
            if (i == 3 || i == 5 || i == 7 || i == 9) {
                sb.append('-')
            }
        }
        return sb.toString()
    }

    fun formatRfc3339(nowMs: Long = System.currentTimeMillis()): String =
        Instant.ofEpochMilli(nowMs).toString()

    fun utf8ByteLength(text: String): Int = text.toByteArray(Charsets.UTF_8).size
}
