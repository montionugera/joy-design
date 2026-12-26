package com.joymify.analytics

enum class ConsentState(val wireValue: String) {
    GRANTED("granted"),
    DENIED("denied"),
    UNKNOWN("unknown")
}

sealed class AnalyticsPropValue {
    data class StringVal(val value: String) : AnalyticsPropValue()
    data class NumberVal(val value: Double) : AnalyticsPropValue()
    data class BoolVal(val value: Boolean) : AnalyticsPropValue()
}

data class UtmParams(
    val source: String? = null,
    val medium: String? = null,
    val campaign: String? = null,
    val term: String? = null,
    val content: String? = null
)

data class EventSubject(
    val anonId: String? = null,
    val userId: String? = null
)

data class AnalyticsEvent(
    val eventId: String,
    val name: String,
    val occurredAt: String,
    val subject: EventSubject,
    val path: String? = null,
    val utm: UtmParams? = null,
    val props: Map<String, AnalyticsPropValue>? = null
)

data class AnalyticsEnvelope(
    val app: String,
    val consent: ConsentState,
    val sentAt: String? = null,
    val events: List<AnalyticsEvent>
)

data class TransportResult(
    val ok: Boolean,
    val status: Int? = null,
    val retryable: Boolean = false
)

interface AnalyticsTransport {
    fun send(envelope: AnalyticsEnvelope): TransportResult
}

object JoyAnalyticsJson {
    fun encodeEnvelope(env: AnalyticsEnvelope): String {
        val sb = StringBuilder(256)
        sb.append('{')
        sb.append("\"app\":")
        appendString(sb, env.app)
        sb.append(",\"consent\":")
        appendString(sb, env.consent.wireValue)
        if (env.sentAt != null) {
            sb.append(",\"sent_at\":")
            appendString(sb, env.sentAt)
        }
        sb.append(",\"events\":[")
        env.events.forEachIndexed { idx, ev ->
            if (idx > 0) sb.append(',')
            appendEvent(sb, ev)
        }
        sb.append("]}")
        return sb.toString()
    }

    private fun appendUtm(sb: StringBuilder, utm: UtmParams) {
        sb.append('{')
        var first = true
        fun field(k: String, v: String?) {
            if (v == null) return
            if (!first) sb.append(',')
            first = false
            appendString(sb, k)
            sb.append(':')
            appendString(sb, v)
        }
        field("source", utm.source)
        field("medium", utm.medium)
        field("campaign", utm.campaign)
        field("term", utm.term)
        field("content", utm.content)
        sb.append('}')
    }

    private fun appendEvent(sb: StringBuilder, ev: AnalyticsEvent) {
        sb.append('{')
        sb.append("\"event_id\":")
        appendString(sb, ev.eventId)
        sb.append(",\"name\":")
        appendString(sb, ev.name)
        sb.append(",\"occurred_at\":")
        appendString(sb, ev.occurredAt)
        sb.append(",\"subject\":{")
        var subFirst = true
        if (ev.subject.anonId != null) {
            sb.append("\"anon_id\":")
            appendString(sb, ev.subject.anonId)
            subFirst = false
        }
        if (ev.subject.userId != null) {
            if (!subFirst) sb.append(',')
            sb.append("\"user_id\":")
            appendString(sb, ev.subject.userId)
        }
        sb.append('}')
        if (ev.path != null) {
            sb.append(",\"path\":")
            appendString(sb, ev.path)
        }
        if (ev.utm != null) {
            sb.append(",\"utm\":")
            appendUtm(sb, ev.utm)
        }
        if (ev.props != null && ev.props.isNotEmpty()) {
            sb.append(",\"props\":{")
            var pFirst = true
            for ((k, v) in ev.props) {
                if (!pFirst) sb.append(',')
                pFirst = false
                appendString(sb, k)
                sb.append(':')
                when (v) {
                    is AnalyticsPropValue.StringVal -> appendString(sb, v.value)
                    is AnalyticsPropValue.NumberVal -> {
                        val d = v.value
                        if (d % 1.0 == 0.0 && d >= Long.MIN_VALUE.toDouble() && d <= Long.MAX_VALUE.toDouble()) {
                            sb.append(d.toLong())
                        } else {
                            sb.append(d)
                        }
                    }
                    is AnalyticsPropValue.BoolVal -> sb.append(if (v.value) "true" else "false")
                }
            }
            sb.append('}')
        }
        sb.append('}')
    }

    private fun appendString(sb: StringBuilder, value: String) {
        sb.append('"')
        for (ch in value) {
            when (ch) {
                '"' -> sb.append("\\\"")
                '\\' -> sb.append("\\\\")
                '\b' -> sb.append("\\b")
                '\u000C' -> sb.append("\\f")
                '\n' -> sb.append("\\n")
                '\r' -> sb.append("\\r")
                '\t' -> sb.append("\\t")
                else -> {
                    val code = ch.code
                    if (code < 32) {
                        sb.append("\\u")
                        val hex = code.toString(16).padStart(4, '0')
                        sb.append(hex)
                    } else {
                        sb.append(ch)
                    }
                }
            }
        }
        sb.append('"')
    }
}
