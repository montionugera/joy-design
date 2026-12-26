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
    // scheme:// or protocol-relative //; NULs and the tab, CR and LF that URL parsers skip must not hide the scheme
    private val AUTHORITY_START_RE = Regex(
        "(?:[a-zA-Z][a-zA-Z0-9+.\\u0000\\t\\r\\n-]*:[\\u0000\\t\\r\\n]*)?/[\\u0000\\t\\r\\n]*/"
    )

    /** JavaScript `\s` and U+0085, because `\s` and `isWhitespace()` differ between the SDKs. */
    private const val SPACE =
        "\\t-\\r \\u0085\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF"
    private val TRIM_RE = Regex("[$SPACE\\u0000]")

    // Not `\b`: next to non-ASCII text it differs between the SDKs
    private val PII_VALUE_REGEXES: List<Regex> = listOf(
        Regex("(?<![A-Za-z0-9_])eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]*[A-Za-z0-9_]"),
        Regex("(?<![A-Za-z0-9_])Bearer[$SPACE]+[A-Za-z0-9._~+/-]+=*", RegexOption.IGNORE_CASE),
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
    private val BOUNDARY_REGEXES = PII_VALUE_REGEXES.filter { "(?<" in it.pattern }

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

    // Start, 16 NUL runs and end: every pair of these cuts gives a view
    private const val MAX_PAIRED_CUTS = 18
    // shortcut: past those, a value NULs split needs <= 5 cuts between its bounds, or <= 16 within 64 chars; raise if PII hides behind more
    private const val NEAR_CUTS = 5
    private const val SPLIT_CUTS = 16
    private const val MAX_SPLIT_LENGTH = 64
    private const val MAX_TAIL_LENGTH = 512

    /** [toRaw] gives the index in the raw input of the char at an index of [text]. */
    private class PiiView(val text: String, val regexes: List<Regex>, val toRaw: (Int) -> Int)

    /**
     * The texts to scan for PII. A NUL can bound a match or split one, so besides the raw text
     * this has the NUL-stripped text between cuts (start, NULs, end): every two of the first ones,
     * then only near ones, so the work stays linear in the number of NULs.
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
            else if (cuts.last() != kept.size) cuts.add(kept.size)
        }
        if (cuts.last() != kept.size) cuts.add(kept.size)

        val clean = stripNullBytes(input)
        fun addView(start: Int, end: Int) {
            val regexes = if (end - start == clean.length) PII_VALUE_REGEXES else BOUNDARY_REGEXES
            views.add(PiiView(clean.substring(start, end), regexes) { kept[start + it] })
        }
        for ((n, start) in cuts.withIndex()) {
            if (start == clean.length) break
            // To the end of the text, for a value that only its start needs a cut to bound
            var tailEnd = clean.length
            if (n >= MAX_PAIRED_CUTS && start + MAX_TAIL_LENGTH < tailEnd) {
                tailEnd = start + MAX_TAIL_LENGTH
                // Never split a surrogate pair
                if (clean[tailEnd - 1].isHighSurrogate()) tailEnd--
            }
            addView(start, tailEnd)

            var m = n + 1
            while (m < cuts.size && (m < MAX_PAIRED_CUTS || m - n <= SPLIT_CUTS)) {
                val isNear = m < MAX_PAIRED_CUTS || m - n <= NEAR_CUTS || cuts[m] - start <= MAX_SPLIT_LENGTH
                if (isNear && cuts[m] != tailEnd) addView(start, cuts[m])
                m++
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

    /** A decoded byte or scalar, with the index after its last escape. */
    private class Escape(val value: Int, val end: Int)

    /** Reads the `%HH` byte at [at], or null. NULs inside it are skipped, because they are stripped later. */
    private fun readEscape(input: String, at: Int): Escape? {
        var value = 0
        var length = 0
        for (i in at until input.length) {
            val c = input[i]
            if (c == '\u0000') continue
            if (length == 0) {
                if (c != '%') return null
            } else {
                // Not digitToInt(16), which also takes non-ASCII digits
                val digit = "0123456789abcdef".indexOf(c.lowercaseChar())
                if (digit == -1) return null
                value = value * 16 + digit
            }
            if (++length == 3) return Escape(value, i + 1)
        }
        return null
    }

    /** Reads the percent-encoded UTF-8 scalar at [at], or null when the bytes there are not strict UTF-8. */
    private fun readEncodedScalar(input: String, at: Int): Escape? {
        val first = readEscape(input, at) ?: return null
        val lead = first.value
        if (lead < 0x80) return first
        val size = when (lead) {
            in 0xC2..0xDF -> 2
            in 0xE0..0xEF -> 3
            in 0xF0..0xF4 -> 4
            else -> return null
        }
        var scalar = lead and (0x7F shr size)
        var end = first.end
        repeat(size - 1) {
            val next = readEscape(input, end) ?: return null
            if (next.value and 0xC0 != 0x80) return null
            scalar = (scalar shl 6) or (next.value and 0x3F)
            end = next.end
        }
        val isOverlong = (size == 3 && scalar < 0x800) || (size == 4 && scalar < 0x10000)
        if (isOverlong || scalar in 0xD800..0xDFFF || scalar > 0x10FFFF) return null
        return Escape(scalar, end)
    }

    /** Decodes one level of percent-encoding, without `URLDecoder`: an invalid byte stays as `%HH` and never stops the rest. */
    private fun decodePercent(input: String): String {
        val out = StringBuilder()
        var pos = 0
        var i = input.indexOf('%')
        while (i != -1) {
            val scalar = readEncodedScalar(input, i)
            if (scalar != null) {
                out.append(input, pos, i)
                // A NUL inside the escape can still bound PII
                if ((i until scalar.end).any { input[it] == '\u0000' }) out.append('\u0000')
                out.appendCodePoint(scalar.value)
                pos = scalar.end
            }
            i = input.indexOf('%', maxOf(pos, i + 1))
        }
        return out.append(input, pos, input.length).toString()
    }

    private fun isSpace(c: Char): Boolean = TRIM_RE.matches(c.toString())

    private fun trimSpace(input: String): String = input.trim(::isSpace)

    private const val MAX_DECODE_PASSES = 8

    /** Decodes every level of percent-encoding, or null when some is left after the last pass. */
    private fun decodeFully(input: String): String? {
        var value = input
        repeat(MAX_DECODE_PASSES + 1) {
            val decoded = decodePercent(value)
            if (decoded == value) return value
            value = decoded
        }
        return null
    }

    private val DELIMITERS = charArrayOf('/', '?', '#')
    private val QUERY_STARTS = charArrayOf('?', '#')

    /** Index of the first of [chars] at or after [from], or the end of the text. */
    private fun findFrom(text: String, chars: CharArray, from: Int): Int =
        text.indexOfAny(chars, from).let { if (it == -1) text.length else it }

    /** Idempotent: a path that comes out of here goes through again unchanged. */
    fun sanitizePath(raw: String?): String? {
        if (raw == null) return null
        val head = raw.substring(0, findFrom(raw, QUERY_STARTS, 0))

        // Only an unencoded / ends the authority or a segment: a decoded one can be part of a password or a token
        val decodedText = StringBuilder()
        val slashes = ArrayList<Int>()
        for ((n, segment) in head.split('/').withIndex()) {
            // It can hide anything, so keep nothing
            val decoded = decodeFully(segment) ?: return "/$REDACTED"
            if (n > 0) {
                slashes.add(decodedText.length)
                decodedText.append('/')
            }
            decodedText.append(decoded)
        }
        val text = decodedText.toString()
        var start = text.indexOfFirst { !isSpace(it) }
        if (start == -1) return if (head == raw) null else "/"

        // Drop userinfo@host[:port]. The rest can start with // again.
        val lastAt = text.lastIndexOf('@')
        var next = 0
        while (true) {
            val from = (AUTHORITY_START_RE.matchAt(text, start) ?: break).range.last + 1
            while (next < slashes.size && slashes[next] < from) next++
            start = when {
                next < slashes.size -> slashes[next]
                lastAt < from -> findFrom(text, DELIMITERS, from)
                // Every / is encoded, so the password ends at the last @, unless that can be in a ?query: then keep nothing
                findFrom(text, QUERY_STARTS, from) < lastAt -> text.length
                else -> findFrom(text, DELIMITERS, lastAt)
            }
        }
        val end = findFrom(text, QUERY_STARTS, start)

        // Redact per unencoded segment. Inner NULs stay until here, because they can bound PII.
        val segments = ArrayList<String>()
        for (slash in slashes) {
            if (slash < start || slash >= end) continue
            segments.add(redactPiiString(text.substring(start, slash)))
            start = slash + 1
        }
        segments.add(redactPiiString(text.substring(start, end)))
        val clean = trimSpace(segments.joinToString("/")).ifEmpty { "/" }
        val cut = truncateScalars(clean, MAX_PATH_LENGTH)
        if (cut == clean) return clean
        // The cut can drop the trailing text that kept a segment from matching, and can end in whitespace
        return trimSpace(truncateScalars(redactSegments(cut), MAX_PATH_LENGTH))
    }

    private fun redactSegments(path: String): String =
        path.split('/').joinToString("/") { seg -> redactPiiString(seg) }

    fun sanitizeUtm(raw: UtmParams?): UtmParams? {
        if (raw == null) return null
        fun clean(s: String?): String? {
            if (s == null) return null
            val v = trimSpace(redactPiiString(s, MAX_PROP_VALUE_LENGTH))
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
        val cleaned = trimSpace(stripNullBytes(raw))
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
