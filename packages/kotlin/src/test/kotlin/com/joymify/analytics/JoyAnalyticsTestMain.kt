package com.joymify.analytics

import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

private fun checkEq(actual: Any?, expected: Any?, msg: String) {
    if (actual != expected) {
        throw AssertionError("$msg\n  expected: $expected\n  actual:   $actual")
    }
}

private fun checkTrue(cond: Boolean, msg: String) {
    if (!cond) throw AssertionError(msg)
}

fun main() {
    testBC1PiiFixtures()
    testBC2ByteCapUnicode()
    testBC3ConsentAndScrubbing()
    testBC4RetryQueueCapAndOffCallerThread()
    testServerOnlyEventsAndUiWrappers()
    testThrowingTransportIsFailSilent()
    testExecutorOwnership()
    testRevokeMidDeliveryScrubsLaterAttemptsAndTransports()
    testOnScreenNeverLeaksUrlSecrets()
    testMultiThreadExecutorSerializesAndStopsAfterShutdown()
    testTruncationCountsUnicodeScalars()
    testLimitsAreClampedAtConstruction()
    testRevokeThenRegrantKeepsInFlightBatchDenied()
    testTrackAfterShutdownIsDropped()
    testG1C3NulBoundaryAndSpanningTokenRedaction()
    testTruncationThatExposesPiiIsRedactedAgain()
    testG1C5SubjectIdPostTruncationRejection()
    testSpansOfEveryRegexAndNulViewMergeBeforeRedaction()
    testTabCrLfNeverHideSchemeAndCredentials()
    testThrowingSleepIsIsolatedFromSiblingTransport()
    testBC2EncodedPathsAndIdempotency()
    testBC3OversizedHeadAtConsentBoundaryKeepsDraining()
    testBC4PiiBehindManyNulRuns()
    testBC5InterruptIsRestoredAndErrorsPropagate()
    testG1C1SanitizePathIdempotencyAndEncodedWhitespace()
    testG1C2LateMultiSplitPhoneAfter20NulRuns()
    testPublicConstructorKeepsItsPositionalParameters()
    println("ALL KOTLIN JOY-ANALYTICS TESTS PASSED")
}

private fun testBC1PiiFixtures() {
    val fixtureFile = File("packages/contracts/schemas/analytics-pii-fixtures.json")
    checkTrue(fixtureFile.exists(), "Missing shared fixture file: ${fixtureFile.absolutePath}")
    val text = fixtureFile.readText(Charsets.UTF_8)

    // Verify fixture-driven forbidden exact + compound keys
    val forbiddenKeys = listOf(
        "email", "e_mail", "phone", "tel", "Tel", "name", "first_name", "last_name",
        "address", "password", "passwd", "token", "secret", "ssn", "card", "credit_card",
        "iban", "ip", "ua", "user_agent", "useragent", "authorization", "cookie",
        "client_ip", "user_email", "contact_e_mail", "mobile_phone", "admin_password",
        "passwd_reset", "api_token", "client_secret", "ip_address", "email_hash",
        "secret_key", "token_id"
    )
    for (k in forbiddenKeys) {
        checkTrue(text.contains("\"$k\"") || k == "Tel", "Key $k should be represented in fixtures")
        val out = JoyAnalyticsSanitizer.sanitizeProps(mapOf(k to "safe", "plan" to "pro"))
        checkEq(out, mapOf("plan" to AnalyticsPropValue.StringVal("pro")), "Expected forbidden key '$k' dropped")
    }

    // Full BC1 matrix matching analytics-pii-fixtures.json
    val input = linkedMapOf<String, Any?>(
        "first_name" to "Jane",
        "last_name" to "Doe",
        "client_ip" to "192.168.1.42",
        "Tel" to "+66812345678",
        "Email" to "jane@example.com",
        "user_agent" to "Mozilla/5.0",
        "api_token" to "tok_12345",
        "client_secret" to "sec_abc",
        "contact_note" to "Call 081-234-5678",
        "host_v6" to "2001:0db8:85a3:0000:0000:8a2e:0370:7334",
        "host_v6_short" to "2001:db8::1",
        "host_v4" to "10.0.0.42",
        "auth_blob" to "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U",
        "header_val" to "Bearer abc123.def456-xyz",
        "mail_text" to "Reach jane.doe+1@example.co.th today",
        "dial_text" to "+14155552671",
        "null_byte_val" to "clean\u0000value",
        "jane@example.com" to "should_drop_key_with_pii",
        "equipment_type" to "racket",
        "plan" to "pro",
        "count" to 3,
        "enabled" to true
    )
    val expected = linkedMapOf<String, AnalyticsPropValue>(
        "contact_note" to AnalyticsPropValue.StringVal("Call [redacted]"),
        "host_v6" to AnalyticsPropValue.StringVal("[redacted]"),
        "host_v6_short" to AnalyticsPropValue.StringVal("[redacted]"),
        "host_v4" to AnalyticsPropValue.StringVal("[redacted]"),
        "auth_blob" to AnalyticsPropValue.StringVal("[redacted]"),
        "header_val" to AnalyticsPropValue.StringVal("[redacted]"),
        "mail_text" to AnalyticsPropValue.StringVal("Reach [redacted] today"),
        "dial_text" to AnalyticsPropValue.StringVal("[redacted]"),
        "null_byte_val" to AnalyticsPropValue.StringVal("cleanvalue"),
        "equipment_type" to AnalyticsPropValue.StringVal("racket"),
        "plan" to AnalyticsPropValue.StringVal("pro"),
        "count" to AnalyticsPropValue.NumberVal(3.0),
        "enabled" to AnalyticsPropValue.BoolVal(true)
    )
    checkEq(JoyAnalyticsSanitizer.sanitizeProps(input), expected, "BC1 prop sanitization mismatch")

    for ((raw, exp) in fixtureCases(text, "path_cases")) {
        checkEq(JoyAnalyticsSanitizer.sanitizePath(raw), exp, "BC1 path sanitization mismatch for $raw")
    }
    for ((raw, exp) in fixtureCases(text, "subject_cases")) {
        checkEq(JoyAnalyticsSanitizer.sanitizeSubjectId(raw), exp, "Subject ID sanitization mismatch for $raw")
    }
    for ((raw, exp) in fixtureCases(text, "pii_value_cases")) {
        checkEq(JoyAnalyticsSanitizer.containsPiiValue(raw).toString(), exp, "PII detection mismatch for $raw")
    }
}

/** Reads the flat {id, input, expected} cases of one fixture section (no JSON parser in this container). */
private fun fixtureCases(text: String, section: String): List<Pair<String, String?>> {
    val body = text.substringAfter("\"$section\": [").substringBefore("\n  ]")
    val cases = Regex("\"input\":\\s*\"([^\"]*)\",\\s*\"expected\":\\s*(?:\"([^\"]*)\"|(\\w+))").findAll(body).map { m ->
        val literal = m.groupValues[3]
        val expected = if (literal.isEmpty()) m.groupValues[2] else literal.takeIf { it != "null" }
        m.groupValues[1].replace("\\u0000", "\u0000") to expected
    }.toList()
    checkTrue(cases.isNotEmpty(), "No cases parsed for $section")
    checkEq(cases.size, Regex("\"id\":").findAll(body).count(), "Every $section case must parse")
    return cases
}

private fun testBC2ByteCapUnicode() {
    val sent = mutableListOf<AnalyticsEnvelope>()
    val exec = Executors.newSingleThreadExecutor()
    try {
        val client = JoyAnalyticsClient(
            app = "joy-coach",
            transports = listOf(object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult {
                    sent.add(envelope)
                    return TransportResult(ok = true, status = 202)
                }
            }),
            initialConsent = ConsentState.GRANTED,
            initialAnonId = "anon-kt",
            executor = exec
        )

        val thaiVal = "ก".repeat(250)
        val bigProps = linkedMapOf<String, Any?>()
        for (i in 0 until 20) {
            bigProps["prop_$i"] = thaiVal
        }

        var rawBytes = 0
        for (i in 0 until 15) {
            val props = LinkedHashMap(bigProps)
            props["prop_0"] = "${i}_${"ก".repeat(240)}"
            val ev = client.track("feature_used", props, "/th/coach")
            checkTrue(ev != null, "Expected valid Unicode event")
            rawBytes += JoyAnalyticsSanitizer.utf8ByteLength(
                JoyAnalyticsJson.encodeEnvelope(AnalyticsEnvelope("joy-coach", ConsentState.GRANTED, events = listOf(ev!!)))
            )
        }
        checkTrue(rawBytes > 65_536, "Expected > 65536 total bytes, got $rawBytes")

        client.flush().get(5, TimeUnit.SECONDS)
        checkTrue(sent.size > 1, "Expected batch split into multiple envelopes")
        var delivered = 0
        for (env in sent) {
            val bytes = JoyAnalyticsSanitizer.utf8ByteLength(JoyAnalyticsJson.encodeEnvelope(env))
            checkTrue(bytes <= JoyAnalyticsSanitizer.SAFE_ENVELOPE_BYTES, "Envelope bytes $bytes > 60000")
            delivered += env.events.size
        }
        checkEq(delivered, 15, "Expected all 15 events delivered")

        // Single event exceeding cap dropped fail-silent
        val smallSent = mutableListOf<AnalyticsEnvelope>()
        val smallClient = JoyAnalyticsClient(
            app = "joy-coach",
            transports = listOf(object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult {
                    smallSent.add(envelope)
                    return TransportResult(ok = true, status = 202)
                }
            }),
            initialConsent = ConsentState.GRANTED,
            maxBatchBytes = 500,
            executor = exec
        )
        checkEq(smallClient.track("feature_used", bigProps), null, "Oversized single event must be dropped")
        smallClient.flush().get(5, TimeUnit.SECONDS)
        checkEq(smallSent.size, 0, "No envelope should be sent for dropped event")
    } finally {
        exec.shutdownNow()
    }
}

private fun testBC3ConsentAndScrubbing() {
    val sent = mutableListOf<AnalyticsEnvelope>()
    val exec = Executors.newSingleThreadExecutor()
    try {
        val client = JoyAnalyticsClient(
            app = "joy-android",
            transports = listOf(object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult {
                    sent.add(envelope)
                    return TransportResult(ok = true, status = 202)
                }
            }),
            initialConsent = ConsentState.UNKNOWN,
            initialAnonId = "anon-secret",
            initialUserId = "usr-1",
            initialUtm = UtmParams(source = "android", medium = "app"),
            executor = exec
        )

        // unknown == denied
        client.track("page_view", mapOf("step" to 1), "/")
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(sent.size, 1, "Expected 1 envelope")
        checkEq(sent[0].consent, ConsentState.UNKNOWN, "Expected unknown consent")
        checkEq(sent[0].events[0].utm, null, "utm must be omitted when unknown")
        checkEq(sent[0].events[0].subject.anonId, null, "anon_id must be omitted when unknown")
        checkEq(sent[0].events[0].subject.userId, "usr-1", "user_id should be kept")

        // granted -> queue -> denied scrubs anon_id/utm
        client.setConsent(ConsentState.GRANTED)
        client.track("cta_click", mapOf("cta" to "hero"), "/home")
        client.setConsent(ConsentState.DENIED)
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(sent.size, 2, "Expected 2nd envelope")
        checkEq(sent[1].consent, ConsentState.DENIED, "Queued consent must downgrade to denied")
        checkEq(sent[1].events[0].utm, null, "utm must be omitted when denied")
        checkEq(sent[1].events[0].subject.anonId, null, "anon_id must be scrubbed on revoke")

        // Never mix denied & granted; identify(null) clears user_id
        client.identify(null)
        client.track("page_view", mapOf("p" to "a"), "/a")
        client.setConsent(ConsentState.GRANTED)
        client.track("page_view", mapOf("p" to "b"), "/b")
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(sent.size, 4, "Must split denied and granted into separate envelopes")
        checkEq(sent[2].consent, ConsentState.DENIED, "3rd envelope must be denied")
        checkEq(sent[2].events[0].subject.userId, null, "identify(null) must clear user_id")
        checkEq(sent[3].consent, ConsentState.GRANTED, "4th envelope must be granted")
        checkEq(sent[3].events[0].utm, UtmParams(source = "android", medium = "app"), "utm should be present when granted")
        checkEq(sent[3].events[0].subject.anonId, "anon-secret", "anon_id should be present when granted")

        // joy-signal rejects any other root key (e.g. utm) with HTTP 422
        for (env in sent) {
            val json = JoyAnalyticsJson.encodeEnvelope(env)
            val root = json.substringBefore("\"events\":[")
            checkEq(
                Regex("\"(\\w+)\":").findAll(root).map { it.groupValues[1] }.toList(),
                listOf("app", "consent", "sent_at"),
                "Unexpected envelope root keys"
            )
            checkTrue(json.endsWith("}]}"), "events must be the last root key")
        }
        checkTrue(
            JoyAnalyticsJson.encodeEnvelope(sent[3]).substringAfter("\"events\":[")
                .contains("\"utm\":{\"source\":\"android\",\"medium\":\"app\"}"),
            "utm must be encoded inside events[]"
        )
    } finally {
        exec.shutdownNow()
    }
}

private fun testBC4RetryQueueCapAndOffCallerThread() {
    val callerThreadId = Thread.currentThread().threadId()
    val exec = Executors.newSingleThreadExecutor { r -> Thread(r, "test-io-thread") }
    try {
        val statuses = ArrayDeque(listOf(503, 429, 202))
        val seenEventIds = mutableListOf<String>()
        var transportThreadId: Long = -1L
        var seenHeaders: Map<String, String> = emptyMap()

        val httpTransport = JoySignalHttpTransport(
            endpoint = "https://signal.joymify.com/v1/events",
            signalKey = "sk_kt_test",
            sender = { _, headers, body ->
                transportThreadId = Thread.currentThread().threadId()
                seenHeaders = headers
                val json = String(body, Charsets.UTF_8)
                val match = Regex("\"event_id\":\"([^\"]+)\"").find(json)
                if (match != null) seenEventIds.add(match.groupValues[1])
                if (statuses.isEmpty()) 202 else statuses.removeFirst()
            }
        )

        val client = JoyAnalyticsClient(
            app = "joy-android",
            transports = listOf(httpTransport),
            initialConsent = ConsentState.GRANTED,
            baseRetryDelayMs = 1L,
            executor = exec,
            sleepFn = {}
        )

        val ev = client.track("button_click", mapOf("id" to "buy"))
        checkTrue(ev != null, "Expected tracked event")
        client.flush().get(5, TimeUnit.SECONDS)

        checkTrue(transportThreadId != -1L && transportThreadId != callerThreadId, "Kotlin transport must never run on caller thread")
        checkEq(seenHeaders["X-Signal-Key"], "sk_kt_test", "Missing X-Signal-Key header")
        checkEq(seenHeaders["Origin"], null, "Native Kotlin transport must never send a spoofed Origin header")
        checkEq(seenEventIds.size, 3, "Expected 3 attempts (503, 429, 202)")
        checkEq(seenEventIds[0], ev!!.eventId, "event_id must be preserved on attempt 1")
        checkEq(seenEventIds[1], ev.eventId, "event_id must be preserved on attempt 2")
        checkEq(seenEventIds[2], ev.eventId, "event_id must be preserved on attempt 3")

        // Non-retryable 400/403/413/422 drop without retry
        for (code in listOf(400, 403, 413, 422)) {
            var calls = 0
            val dropTransport = JoySignalHttpTransport(
                endpoint = "https://signal.joymify.com/v1/events",
                signalKey = "sk_drop",
                sender = { _, _, _ ->
                    calls++
                    code
                }
            )
            val c = JoyAnalyticsClient(
                app = "joy-android",
                transports = listOf(dropTransport),
                initialConsent = ConsentState.GRANTED,
                baseRetryDelayMs = 1L,
                executor = exec,
                sleepFn = {}
            )
            c.track("button_click")
            c.flush().get(5, TimeUnit.SECONDS)
            checkEq(calls, 1, "HTTP $code must not be retried")
        }

        // Queue overflow: 350 -> capped <= 200
        val capSent = mutableListOf<AnalyticsEnvelope>()
        val capClient = JoyAnalyticsClient(
            app = "joy-android",
            transports = listOf(object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult {
                    capSent.add(envelope)
                    return TransportResult(ok = true, status = 202)
                }
            }),
            initialConsent = ConsentState.GRANTED,
            executor = exec
        )
        for (i in 0 until 350) {
            capClient.track("button_click", mapOf("idx" to i))
        }
        checkEq(capClient.getQueueLength(), 200, "Queue must cap at 200")
        capClient.flush().get(5, TimeUnit.SECONDS)
        checkEq(capSent.sumOf { it.events.size }, 200, "Expected 200 events delivered")
    } finally {
        exec.shutdownNow()
    }
}

private class RecordingTransport : AnalyticsTransport {
    val events = mutableListOf<AnalyticsEvent>()
    override fun send(envelope: AnalyticsEnvelope): TransportResult {
        events.addAll(envelope.events)
        return TransportResult(ok = true, status = 202)
    }
}

private fun testServerOnlyEventsAndUiWrappers() {
    val catalog = File("packages/contracts/schemas/analytics-event-catalog.json").readText(Charsets.UTF_8)
    val serverOnly = Regex("\"(\\w+)\"")
        .findAll(catalog.substringAfter("\"server_only_events\": [").substringBefore("]"))
        .map { it.groupValues[1] }.toList()
    checkTrue(serverOnly.isNotEmpty(), "No server-only events parsed from the catalog")

    val transport = RecordingTransport()
    val client = JoyAnalyticsClient(
        app = "joy-android",
        transports = listOf(transport),
        initialConsent = ConsentState.GRANTED
    )
    try {
        for (name in serverOnly) {
            checkEq(client.track(name), null, "Server-only event $name must be dropped")
        }
        checkEq(client.getQueueLength(), 0, "Server-only events must not be queued")

        var delegated = 0
        val tap = client.onTap("cta_click", mapOf("cta" to "hero"), "/home?x=1") { delegated++ }
        checkEq(client.getQueueLength(), 0, "onTap must not track until invoked")
        tap()
        checkEq(delegated, 1, "onTap must call its delegate once")
        client.onScreen("pricing", mapOf("plan" to "pro"))
        client.flush().get(5, TimeUnit.SECONDS)

        checkEq(transport.events.map { it.name }, listOf("cta_click", "screen_view"), "Wrapper event names")
        checkEq(transport.events[0].path, "/home", "onTap path must be sanitized")
        checkEq(transport.events[0].props, mapOf("cta" to AnalyticsPropValue.StringVal("hero")), "onTap props")
        checkEq(transport.events[1].path, "pricing", "onScreen path")
        checkEq(
            transport.events[1].props,
            mapOf("plan" to AnalyticsPropValue.StringVal("pro"), "screen" to AnalyticsPropValue.StringVal("pricing")),
            "onScreen props"
        )
    } finally {
        client.shutdown()
    }
}

private fun testThrowingTransportIsFailSilent() {
    var throwingCalls = 0
    val sibling = RecordingTransport()
    val client = JoyAnalyticsClient(
        app = "joy-android",
        transports = listOf(
            object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult {
                    throwingCalls++
                    throw IllegalStateException("transport_corrupted")
                }
            },
            sibling
        ),
        initialConsent = ConsentState.GRANTED
    )
    try {
        client.track("page_view")
        client.flush().get(5, TimeUnit.SECONDS)
        client.track("cta_click")
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(throwingCalls, 2, "A throwing transport drops each batch without retrying")
        checkEq(sibling.events.map { it.name }, listOf("page_view", "cta_click"), "Sibling must receive every event")
        checkEq(client.getQueueLength(), 0, "Queue must drain")
    } finally {
        client.shutdown()
    }
}

private fun testExecutorOwnership() {
    val owned = JoyAnalyticsClient(app = "joy-android", transports = emptyList())
    owned.shutdown()
    checkTrue(owned.executor.isShutdown, "shutdown() must stop the default executor")
    owned.flush().get(5, TimeUnit.SECONDS) // must not throw RejectedExecutionException

    val exec = Executors.newSingleThreadExecutor()
    try {
        JoyAnalyticsClient(app = "joy-android", transports = emptyList(), executor = exec).shutdown()
        checkTrue(!exec.isShutdown, "shutdown() must not stop a caller-supplied executor")
    } finally {
        exec.shutdownNow()
    }
}

private fun testRevokeMidDeliveryScrubsLaterAttemptsAndTransports() {
    val statuses = ArrayDeque(listOf(503, 202))
    val first = mutableListOf<AnalyticsEnvelope>()
    val second = mutableListOf<AnalyticsEnvelope>()
    lateinit var client: JoyAnalyticsClient
    client = JoyAnalyticsClient(
        app = "joy-android",
        transports = listOf(
            object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult {
                    first.add(envelope)
                    val status = statuses.removeFirst()
                    return TransportResult(ok = status < 300, status = status, retryable = status >= 500)
                }
            },
            object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult {
                    second.add(envelope)
                    return TransportResult(ok = true, status = 202)
                }
            }
        ),
        initialConsent = ConsentState.GRANTED,
        initialAnonId = "anon_abc",
        initialUserId = "usr-1",
        initialUtm = UtmParams(source = "ads"),
        sleepFn = { client.setConsent(ConsentState.DENIED) }
    )
    try {
        val event = client.track("page_view")!!
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(first.map { it.consent }, listOf(ConsentState.GRANTED, ConsentState.DENIED), "Consent per attempt")
        checkEq(second.map { it.consent }, listOf(ConsentState.DENIED), "Consent at the next transport")
        checkEq(first[0].events, listOf(event), "Attempt 1 is sent as tracked")
        val scrubbed = event.copy(subject = EventSubject(userId = "usr-1"), utm = null)
        for (envelope in listOf(first[1], second[0])) {
            checkEq(envelope.events, listOf(scrubbed), "anon_id/utm must be scrubbed after a revoke")
        }
    } finally {
        client.shutdown()
    }
}

private fun testOnScreenNeverLeaksUrlSecrets() {
    val transport = RecordingTransport()
    val client = JoyAnalyticsClient(
        app = "joy-android",
        transports = listOf(transport),
        initialConsent = ConsentState.GRANTED
    )
    try {
        client.onScreen("//alice:pw@localhost/profile?token=secret123#frag")
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(
            transport.events.single().props,
            mapOf("screen" to AnalyticsPropValue.StringVal("/profile")),
            "onScreen must sanitize the screen prop"
        )
        val json = JoyAnalyticsJson.encodeEnvelope(
            AnalyticsEnvelope("joy-android", ConsentState.GRANTED, events = transport.events)
        )
        for (secret in listOf("alice", "pw", "localhost", "token", "secret123", "frag")) {
            checkTrue(!json.contains(secret), "$secret leaked in $json")
        }
    } finally {
        client.shutdown()
    }
}

private fun testMultiThreadExecutorSerializesAndStopsAfterShutdown() {
    val pool = Executors.newFixedThreadPool(2)
    try {
        val active = AtomicInteger()
        val maxActive = AtomicInteger()
        val calls = AtomicInteger()
        val firstStarted = CountDownLatch(1)
        val client = JoyAnalyticsClient(
            app = "joy-android",
            transports = listOf(object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult {
                    val now = active.incrementAndGet()
                    maxActive.accumulateAndGet(now, ::maxOf)
                    calls.incrementAndGet()
                    firstStarted.countDown()
                    Thread.sleep(200)
                    active.decrementAndGet()
                    return TransportResult(ok = true, status = 202)
                }
            }),
            executor = pool
        )
        client.track("page_view")
        val first = client.flush()
        checkTrue(firstStarted.await(5, TimeUnit.SECONDS), "First flush must start")
        client.track("cta_click")
        val second = client.flush()
        // Flushes accepted before shutdown() still finish
        client.shutdown()
        first.get(5, TimeUnit.SECONDS)
        second.get(5, TimeUnit.SECONDS)
        checkEq(maxActive.get(), 1, "Concurrent flushes must never overlap")
        checkEq(calls.get(), 2, "Both flushes must deliver")

        client.track("nav_click")
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(calls.get(), 2, "flush() after shutdown() must not deliver")
    } finally {
        pool.shutdownNow()
    }
}

private fun testTruncationCountsUnicodeScalars() {
    val emoji = "\uD83D\uDE00"
    checkEq(
        JoyAnalyticsSanitizer.redactPiiString("a" + emoji.repeat(300), 256),
        "a" + emoji.repeat(255),
        "Prop values must cap at 256 scalars"
    )
    checkEq(JoyAnalyticsSanitizer.sanitizePath("/" + emoji.repeat(600)), "/" + emoji.repeat(511), "Path cap")
    checkEq(JoyAnalyticsSanitizer.sanitizeSubjectId("a" + emoji.repeat(200)), "a" + emoji.repeat(127), "Subject cap")
    checkTrue(!JoyAnalyticsSanitizer.isForbiddenKey(emoji.repeat(64)), "A 64-scalar key is allowed")
    checkTrue(JoyAnalyticsSanitizer.isForbiddenKey(emoji.repeat(65)), "A 65-scalar key is dropped")
}

private fun testLimitsAreClampedAtConstruction() {
    for ((limit, batches) in listOf(500 to listOf(100, 100), 0 to listOf(1), -5 to listOf(1))) {
        val sent = mutableListOf<Int>()
        val client = JoyAnalyticsClient(
            app = "joy-android",
            transports = listOf(object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult {
                    sent.add(envelope.events.size)
                    return TransportResult(ok = true, status = 202)
                }
            }),
            maxQueueSize = limit,
            maxBatchEvents = limit
        )
        try {
            repeat(350) { client.track("page_view") }
            checkEq(client.getQueueLength(), batches.sum(), "maxQueueSize $limit")
            client.flush().get(5, TimeUnit.SECONDS)
            checkEq(sent, batches, "maxBatchEvents $limit")
        } finally {
            client.shutdown()
        }
    }
    val tiny = JoyAnalyticsClient(app = "joy-android", transports = emptyList(), maxBatchBytes = -5)
    checkEq(tiny.track("page_view"), null, "maxBatchBytes clamps to 1, which drops every event")
    tiny.shutdown()
}

private fun testRevokeThenRegrantKeepsInFlightBatchDenied() {
    for (revoked in listOf(ConsentState.DENIED, ConsentState.UNKNOWN)) {
        val statuses = ArrayDeque(listOf(503, 202, 202))
        val first = mutableListOf<AnalyticsEnvelope>()
        val second = mutableListOf<AnalyticsEnvelope>()
        lateinit var client: JoyAnalyticsClient
        client = JoyAnalyticsClient(
            app = "joy-android",
            transports = listOf(
                object : AnalyticsTransport {
                    override fun send(envelope: AnalyticsEnvelope): TransportResult {
                        first.add(envelope)
                        val status = statuses.removeFirst()
                        return TransportResult(ok = status < 300, status = status, retryable = status >= 500)
                    }
                },
                object : AnalyticsTransport {
                    override fun send(envelope: AnalyticsEnvelope): TransportResult {
                        second.add(envelope)
                        return TransportResult(ok = true, status = 202)
                    }
                }
            ),
            initialConsent = ConsentState.GRANTED,
            initialAnonId = "anon_abc",
            initialUserId = "usr-1",
            initialUtm = UtmParams(source = "ads"),
            sleepFn = {
                client.setConsent(revoked)
                client.setConsent(ConsentState.GRANTED)
            }
        )
        try {
            client.track("page_view")
            client.flush().get(5, TimeUnit.SECONDS)
            checkEq(first.map { it.consent }, listOf(ConsentState.GRANTED, ConsentState.DENIED), "Consent per attempt")
            checkEq(second.map { it.consent }, listOf(ConsentState.DENIED), "Consent at the sibling transport")
            for (envelope in listOf(first[1], second[0])) {
                checkEq(envelope.events[0].subject, EventSubject(userId = "usr-1"), "anon_id must stay scrubbed")
                checkEq(envelope.events[0].utm, null, "utm must stay scrubbed")
            }

            // A batch tracked after the re-grant is delivered as granted again
            val event = client.track("cta_click")
            client.flush().get(5, TimeUnit.SECONDS)
            checkEq(second[1].consent, ConsentState.GRANTED, "Consent after the re-grant")
            checkEq(second[1].events, listOf(event), "Events after the re-grant are sent as tracked")
            checkEq(second[1].events[0].subject.anonId, "anon_abc", "anon_id after the re-grant")
        } finally {
            client.shutdown()
        }
    }
}

private fun testTrackAfterShutdownIsDropped() {
    val sending = CountDownLatch(1)
    val release = CountDownLatch(1)
    val sent = mutableListOf<String>()
    val client = JoyAnalyticsClient(
        app = "joy-android",
        transports = listOf(object : AnalyticsTransport {
            override fun send(envelope: AnalyticsEnvelope): TransportResult {
                sent.addAll(envelope.events.map { it.name })
                sending.countDown()
                release.await(5, TimeUnit.SECONDS)
                return TransportResult(ok = true, status = 202)
            }
        })
    )
    client.track("page_view")
    val flush = client.flush()
    checkTrue(sending.await(5, TimeUnit.SECONDS), "The flush must be in flight")
    client.shutdown()
    val late = client.track("nav_click")
    release.countDown()
    flush.get(5, TimeUnit.SECONDS)
    checkEq(late, null, "track() after shutdown() must return null")
    checkEq(client.getQueueLength(), 0, "track() after shutdown() must not queue")
    checkEq(sent, listOf("page_view"), "The in-flight drain must not send a post-shutdown event")
}

private fun testG1C3NulBoundaryAndSpanningTokenRedaction() {
    for ((input, expected) in listOf(
        "acct\u00000812345678" to "acct[redacted]",
        "081\u00002345678" to "[redacted]",
        "Bearer tok\u0000ensecret" to "[redacted]",
        "081\u00002345678 or acct\u00000812345678" to "[redacted] or acct[redacted]"
    )) {
        checkTrue(JoyAnalyticsSanitizer.containsPiiValue(input), "PII across a NUL must be detected: $expected")
        checkEq(JoyAnalyticsSanitizer.redactPiiString(input), expected, "Redaction across a NUL")
        checkEq(
            JoyAnalyticsSanitizer.sanitizeProps(mapOf("note" to input)),
            mapOf("note" to AnalyticsPropValue.StringVal(expected)),
            "Prop value across a NUL"
        )
        checkEq(JoyAnalyticsSanitizer.sanitizeSubjectId(input), null, "Subject ID across a NUL")
    }
    checkTrue(!JoyAnalyticsSanitizer.containsPiiValue("clean\u0000value"), "A NUL alone is not PII")
    checkEq(JoyAnalyticsSanitizer.redactPiiString("clean\u0000value"), "cleanvalue", "NULs are stripped")
    checkEq(JoyAnalyticsSanitizer.sanitizeSubjectId("usr\u0000_1"), "usr_1", "NULs are stripped from a clean ID")
    checkEq(JoyAnalyticsSanitizer.sanitizeSubjectId("\uFEFF usr_1\u0085"), "usr_1", "Subject ID trim")

    // A raw key is checked before its NULs go; no surviving prop means null, not an empty map
    checkTrue(JoyAnalyticsSanitizer.isForbiddenKey("acct\u00000812345678"), "Raw key with PII is forbidden")
    checkEq(JoyAnalyticsSanitizer.sanitizeProps(mapOf("acct\u00000812345678" to "ok")), null, "Only prop dropped")
    checkEq(
        JoyAnalyticsSanitizer.sanitizeProps(mapOf("acct\u00000812345678" to "ok", "plan" to "pro")),
        mapOf("plan" to AnalyticsPropValue.StringVal("pro")),
        "Sibling prop survives"
    )

    for ((input, expected) in listOf(
        "/u/acct\u00000812345678" to "/u/acct[redacted]",
        "http\u0000s://alice:pw@evil.com/x" to "/x",
        "\u0000 https:\u0000/\u0000/alice:pw@evil.com/x \u0000" to "/x",
        "/a\u0000b?token=secret" to "/ab",
        "\u0000 \u0000" to null
    )) {
        checkEq(JoyAnalyticsSanitizer.sanitizePath(input), expected, "Path with NULs")
    }
}

private fun testTruncationThatExposesPiiIsRedactedAgain() {
    val value = JoyAnalyticsSanitizer.redactPiiString("x".repeat(117) + " 0812345678ext", 128)
    checkEq(value, "x".repeat(117) + " [redacted]", "Value redacted again after the cut")
    checkTrue(!JoyAnalyticsSanitizer.containsPiiValue(value), "No PII after the cut")
    // The replacement is longer than the value here, so it must be capped again
    checkEq(
        JoyAnalyticsSanitizer.redactPiiString("x".repeat(120) + " 1.2.3.4567", 128),
        "x".repeat(120) + " [redact",
        "Capped again after the second redaction"
    )
    checkEq(
        JoyAnalyticsSanitizer.sanitizePath("/" + "x".repeat(500) + "/0812345678ext"),
        "/" + "x".repeat(500) + "/[redacted]",
        "Path segment redacted again after the cut"
    )
}

private fun testG1C5SubjectIdPostTruncationRejection() {
    checkEq(
        JoyAnalyticsSanitizer.sanitizeSubjectId("x".repeat(117) + " 0812345678ext"),
        null,
        "A subject ID that becomes PII once cut must be rejected"
    )
    checkEq(JoyAnalyticsSanitizer.sanitizeSubjectId("x".repeat(200)), "x".repeat(128), "Clean IDs are only cut")
}

private fun testSpansOfEveryRegexAndNulViewMergeBeforeRedaction() {
    for ((input, expected) in listOf(
        // The JWT match inside the token must not stop the Bearer match
        "Bearer tok\u0000eyJa.b.c+tailvalue" to "[redacted]",
        // One NUL bounds the number and another splits it
        "acct\u0000081\u00002345678" to "acct[redacted]",
        "081\u00002345678\u0000abc" to "[redacted]abc",
        "acct\u0000081\u00002345678\u0000abc" to "acct[redacted]abc",
        "\u0000".repeat(40) + "acct\u0000\u0000081\u00002345678" to "acct[redacted]",
        // The Thai number only matches once the +digits before it are redacted
        "+1234567890123450812345678" to "[redacted][redacted]"
    )) {
        checkTrue(JoyAnalyticsSanitizer.containsPiiValue(input), "PII must be detected: $input")
        checkEq(JoyAnalyticsSanitizer.redactPiiString(input), expected, "Merged redaction")
        checkEq(
            JoyAnalyticsSanitizer.sanitizeProps(mapOf("note" to input)),
            mapOf("note" to AnalyticsPropValue.StringVal(expected)),
            "Merged redaction of a prop"
        )
        checkEq(JoyAnalyticsSanitizer.sanitizeSubjectId(input), null, "Subject ID with PII: $input")
        checkTrue(JoyAnalyticsSanitizer.isForbiddenKey(input), "Key with PII: $input")
    }
}

private fun testTabCrLfNeverHideSchemeAndCredentials() {
    for (input in listOf(
        "https:/\u0000\t/alice:pw@localhost/x",
        "https:/\t/alice:pw@localhost/x",
        "ht\ttps://alice:pw@localhost/x",
        "https\r://alice:pw@localhost/x",
        "https:\n//alice:pw@localhost/x",
        "/\r\n/alice:pw@localhost/x"
    )) {
        checkEq(JoyAnalyticsSanitizer.sanitizePath(input), "/x", "Obfuscated scheme: $input")
    }
}

private fun testThrowingSleepIsIsolatedFromSiblingTransport() {
    var firstOk = false
    val second = mutableListOf<String>()
    val client = JoyAnalyticsClient(
        app = "joy-android",
        transports = listOf(
            object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult =
                    TransportResult(ok = firstOk, status = if (firstOk) 202 else 503, retryable = !firstOk)
            },
            object : AnalyticsTransport {
                override fun send(envelope: AnalyticsEnvelope): TransportResult {
                    second.addAll(envelope.events.map { it.name })
                    return TransportResult(ok = true, status = 202)
                }
            }
        ),
        initialConsent = ConsentState.GRANTED,
        sleepFn = { throw IllegalStateException("sleep_failed") }
    )
    try {
        client.track("page_view")
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(second, listOf("page_view"), "T2 must receive the batch although T1 sleep threw")

        firstOk = true
        client.track("cta_click")
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(second, listOf("page_view", "cta_click"), "Later batches still reach T2")
        checkEq(client.getQueueLength(), 0, "The queue is drained")
    } finally {
        client.shutdown()
    }
}

/** Sanitizes twice, because Swift sanitizes a stored path again when it restores its queue. */
private fun checkPath(input: String, expected: String?) {
    checkEq(JoyAnalyticsSanitizer.sanitizePath(input), expected, "Path: $input")
    checkEq(JoyAnalyticsSanitizer.sanitizePath(expected), expected, "Second pass of path: $input")
}

private fun testBC2EncodedPathsAndIdempotency() {
    val fixtures = File("packages/contracts/schemas/analytics-pii-fixtures.json").readText(Charsets.UTF_8)
    for ((input, expected) in fixtureCases(fixtures, "path_cases")) checkPath(input, expected)
    // Every UTF-8 length decodes
    checkPath("/%41%C3%A9%E0%B8%81%F0%9F%98%80", "/A\u00E9\u0E01\uD83D\uDE00")
    checkPath("/%F5%80%80%80%F4%90%80%80", "/%F5%80%80%80%F4%90%80%80")
    for (input in listOf(
        "/%FF%2B66812345678/" + "x".repeat(600),
        "/" + "%20".repeat(600) + "x",
        "/" + "x ".repeat(400)
    )) {
        val once = JoyAnalyticsSanitizer.sanitizePath(input)!!
        checkTrue(once.length <= 512, "Path cap")
        checkEq(JoyAnalyticsSanitizer.sanitizePath(once), once, "Second pass of a cut path")
    }
}

private fun testBC3OversizedHeadAtConsentBoundaryKeepsDraining() {
    val now = 1_798_279_200_123L // Fixed, because whole seconds have a shorter timestamp
    val props = mapOf("plan" to "pro")
    val sizer = JoyAnalyticsClient(
        app = "joy-android", transports = emptyList(), initialConsent = ConsentState.DENIED,
        initialUserId = "usr-1", nowFn = { now }
    )
    val probe = sizer.track("page_view", props)!!
    sizer.shutdown()
    val bytes = JoyAnalyticsSanitizer.utf8ByteLength(
        JoyAnalyticsJson.encodeEnvelope(
            AnalyticsEnvelope("joy-android", ConsentState.DENIED, probe.occurredAt, listOf(probe))
        )
    )
    val transport = RecordingTransport()
    val client = JoyAnalyticsClient(
        app = "joy-android", transports = listOf(transport), initialConsent = ConsentState.DENIED,
        initialUserId = "usr-1", maxBatchBytes = bytes, nowFn = { now }
    )
    try {
        client.track("page_view", props)
        // "unknown" is one byte longer than "denied", so the queued event no longer fits
        client.setConsent(ConsentState.UNKNOWN)
        client.setConsent(ConsentState.GRANTED)
        client.track("cta_click")
        checkEq(client.getQueueLength(), 2, "BC3 queue before the flush")
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(transport.events.map { it.name }, listOf("cta_click"), "BC3 one flush must send the tail")
        checkEq(client.getQueueLength(), 0, "BC3 queue after the flush")
    } finally {
        client.shutdown()
    }
}

private val LATE = "a\u0000".repeat(20)

private fun testBC4PiiBehindManyNulRuns() {
    val a20 = "a".repeat(20)
    val emoji = "\uD83D\uDE00".repeat(300)
    for ((input, expected) in listOf(
        LATE + "acct\u0000081\u00002345678" to a20 + "acct[redacted]",
        listOf("acct", "08", "12", "34", "56", "78", "z").joinToString("\u0000") + "x\u0000".repeat(20) + "x" to
            "acct[redacted]z" + "x".repeat(21),
        "acct\u0000" + "0812345678".toList().joinToString("\u0000") + "\u0000xyz" to "acct[redacted]xyz",
        LATE + "acct\u0000081\u00002345678 " + "x".repeat(600) to a20 + "acct[redacted] " + "x".repeat(600),
        // The 512 cap of a tail view falls inside a surrogate pair
        LATE + "acct\u0000081\u00002345678 " + emoji to a20 + "acct[redacted] " + emoji,
        // A token longer than the 512 cap that starts at one of the first cuts
        "acct\u0000Bearer " + "t".repeat(600) + " x\u0000".repeat(20) to "acct[redacted]" + " x".repeat(20)
    )) {
        checkTrue(JoyAnalyticsSanitizer.containsPiiValue(input), "BC4 PII must be detected: $input")
        checkEq(JoyAnalyticsSanitizer.redactPiiString(input), expected, "BC4 redaction")
        checkEq(JoyAnalyticsSanitizer.sanitizeSubjectId(input), null, "BC4 subject ID")
    }
}

private fun testBC5InterruptIsRestoredAndErrorsPropagate() {
    /** Fails once, from send() or from the backoff sleep, then delivers a second event. */
    fun run(failure: Throwable, inSleep: Boolean, check: (JoyAnalyticsClient, List<String>, List<Boolean>) -> Unit) {
        var failing = true
        val delivered = mutableListOf<String>()
        val interrupted = mutableListOf<Boolean>()
        val exec = Executors.newSingleThreadExecutor()
        try {
            val client = JoyAnalyticsClient(
                app = "joy-android",
                transports = listOf(
                    object : AnalyticsTransport {
                        override fun send(envelope: AnalyticsEnvelope): TransportResult {
                            if (failing && !inSleep) throw failure
                            return TransportResult(ok = !failing, status = if (failing) 503 else 202, retryable = failing)
                        }
                    },
                    object : AnalyticsTransport {
                        override fun send(envelope: AnalyticsEnvelope): TransportResult {
                            // Reads the flag of the worker, and clears it
                            interrupted.add(Thread.interrupted())
                            delivered.addAll(envelope.events.map { it.name })
                            return TransportResult(ok = true, status = 202)
                        }
                    }
                ),
                executor = exec
            ) { throw failure } // A trailing lambda is sleepFn
            client.track("page_view")
            check(client, delivered, interrupted)
            failing = false
            client.track("cta_click")
            client.flush().get(5, TimeUnit.SECONDS)
            checkEq(delivered.last(), "cta_click", "BC5 a later flush must still deliver")
            checkEq(interrupted.last(), false, "BC5 the flag must not stick")
        } finally {
            exec.shutdownNow()
        }
    }

    for (inSleep in listOf(false, true)) {
        val where = if (inSleep) "sleepFn" else "send()"
        for (failure in listOf(InterruptedException("stop"), IllegalStateException("broken"))) {
            run(failure, inSleep) { client, delivered, interrupted ->
                client.flush().get(5, TimeUnit.SECONDS)
                checkEq(delivered, listOf("page_view"), "BC5 the sibling must receive the batch: $failure in $where")
                checkEq(
                    interrupted, listOf(failure is InterruptedException), "BC5 interrupt flag after $failure in $where"
                )
            }
        }
        run(AssertionError("fatal"), inSleep) { client, _, _ ->
            val cause = try {
                client.flush().get(5, TimeUnit.SECONDS)
                null
            } catch (e: ExecutionException) {
                e.cause
            }
            checkTrue(cause is AssertionError && cause.message == "fatal", "BC5 an Error in $where must reach get()")
        }
    }
}

private fun testG1C1SanitizePathIdempotencyAndEncodedWhitespace() {
    val tail = "x".repeat(520)
    checkPath("%20https://alice:pw@localhost/x", "/x")
    checkPath("%20%09%00", null)
    checkPath("/u/jane%252540example.com", "/u/[redacted]")
    checkPath("/docs%25253Ftoken=sample", "/docs")
    checkPath("/docs%25253Ftoken=sample$tail", "/docs")
    checkPath("/u/jane%252540example.com/$tail", "/u/[redacted]/" + tail.take(498))
    checkPath("/u/jane%\u000040example.com", "/u/[redacted]")
    // 8 passes decode this; one more level is not decoded, so nothing of it is kept
    checkPath("/u/jane%" + "25".repeat(7) + "40example.com", "/u/[redacted]")
    checkPath("/u/jane%" + "25".repeat(8) + "40example.com", "/[redacted]")
    checkPath("https:%" + "25".repeat(8) + "2F/alice:pw@localhost/x", "/[redacted]")
    // A long run of authorities must not overflow the stack
    checkPath("/".repeat(100_000), "/")
}

private fun testG1C2LateMultiSplitPhoneAfter20NulRuns() {
    for (phone in listOf("0812345678", "081-234-5678")) {
        val input = LATE + "acct\u0000" + phone.toList().joinToString("\u0000") + "\u0000xyz"
        checkTrue(JoyAnalyticsSanitizer.containsPiiValue(input), "G1C-2 late split phone must be detected: $phone")
        checkEq(JoyAnalyticsSanitizer.redactPiiString(input), "a".repeat(20) + "acct[redacted]xyz", "G1C-2 redaction")
        checkEq(JoyAnalyticsSanitizer.sanitizeSubjectId(input), null, "G1C-2 subject ID")
    }
    val big = ("x".repeat(63) + "\u0000").repeat(64)
    val started = System.nanoTime()
    checkEq(JoyAnalyticsSanitizer.redactPiiString(big), "x".repeat(63 * 64), "4 KB with 64 NULs")
    val ms = (System.nanoTime() - started) / 1_000_000
    checkTrue(ms < 500, "4 KB with 64 NULs took $ms ms")
}

private fun testPublicConstructorKeepsItsPositionalParameters() {
    val exec = Executors.newSingleThreadExecutor()
    try {
        val slept = AtomicInteger()
        val statuses = ArrayDeque(listOf(503, 202))
        val sent = mutableListOf<AnalyticsEnvelope>()
        val transport = object : AnalyticsTransport {
            override fun send(envelope: AnalyticsEnvelope): TransportResult {
                sent.add(envelope)
                val status = statuses.removeFirst()
                return TransportResult(ok = status < 300, status = status, retryable = status >= 500)
            }
        }
        // Positional on purpose: app, transports, consent, anonId, userId, utm, limits, retries, executor, sleepFn
        val client = JoyAnalyticsClient(
            "joy-android", listOf(transport), ConsentState.GRANTED, "anon_abc", "usr-1", UtmParams(source = "ads"),
            10, 5, 5_000, 1, 1L, exec, { _: Long -> slept.incrementAndGet(); Unit }
        )
        client.track("page_view")
        client.flush().get(5, TimeUnit.SECONDS)
        checkEq(sent.size, 2, "One retry")
        checkEq(slept.get(), 1, "The last positional argument is sleepFn")
        checkEq(sent[0].events[0].subject, EventSubject("anon_abc", "usr-1"), "Positional IDs")
        checkEq(sent[0].events[0].utm, UtmParams(source = "ads"), "Positional utm")
    } finally {
        exec.shutdownNow()
    }
}
