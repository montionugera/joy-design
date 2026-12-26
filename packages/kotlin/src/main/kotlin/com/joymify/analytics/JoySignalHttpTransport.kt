package com.joymify.analytics

import java.net.HttpURLConnection
import java.net.URI

fun interface HttpPostSender {
    fun post(url: String, headers: Map<String, String>, body: ByteArray): Int
}

class JoySignalHttpTransport(
    private val endpoint: String,
    private val signalKey: String,
    private val connectTimeoutMs: Int = 5_000,
    private val readTimeoutMs: Int = 5_000,
    private val sender: HttpPostSender? = null
) : AnalyticsTransport {

    override fun send(envelope: AnalyticsEnvelope): TransportResult {
        val bodyBytes = JoyAnalyticsJson.encodeEnvelope(envelope).toByteArray(Charsets.UTF_8)
        // Intentionally never sets a spoofed Origin header.
        val headers = mapOf(
            "Content-Type" to "application/json",
            "X-Signal-Key" to signalKey
        )

        return try {
            val status = sender?.post(endpoint, headers, bodyBytes) ?: defaultPost(headers, bodyBytes)
            when {
                status in 200..299 -> TransportResult(ok = true, status = status, retryable = false)
                status == 429 || status >= 500 -> TransportResult(ok = false, status = status, retryable = true)
                else -> TransportResult(ok = false, status = status, retryable = false)
            }
        } catch (_: Exception) {
            TransportResult(ok = false, status = null, retryable = true)
        }
    }

    private fun defaultPost(headers: Map<String, String>, bodyBytes: ByteArray): Int {
        val conn = (URI.create(endpoint).toURL().openConnection() as HttpURLConnection)
        try {
            conn.requestMethod = "POST"
            conn.doOutput = true
            conn.connectTimeout = connectTimeoutMs
            conn.readTimeout = readTimeoutMs
            for ((k, v) in headers) {
                conn.setRequestProperty(k, v)
            }
            conn.outputStream.use { os ->
                os.write(bodyBytes)
                os.flush()
            }
            return conn.responseCode
        } finally {
            conn.disconnect()
        }
    }
}
