package com.joymify.analytics

import java.util.concurrent.Callable
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.RejectedExecutionException
import kotlin.math.max
import kotlin.math.roundToLong
import kotlin.random.Random

private data class QueuedItem(
    var consent: ConsentState,
    var event: AnalyticsEvent
)

/** A batch with the revocation count at the time it was taken. */
private class TakenBatch(val envelope: AnalyticsEnvelope, val revocationEpoch: Long)

/** Copy without the fields that need granted consent. */
private fun AnalyticsEvent.scrubbed(): AnalyticsEvent =
    copy(subject = subject.copy(anonId = null), utm = null)

class JoyAnalyticsClient(
    val app: String,
    private val transports: List<AnalyticsTransport>,
    initialConsent: ConsentState = ConsentState.UNKNOWN,
    initialAnonId: String? = null,
    initialUserId: String? = null,
    initialUtm: UtmParams? = null,
    maxQueueSize: Int = JoyAnalyticsSanitizer.MAX_QUEUE_SIZE,
    maxBatchEvents: Int = JoyAnalyticsSanitizer.MAX_EVENTS_PER_BATCH,
    maxBatchBytes: Int = JoyAnalyticsSanitizer.SAFE_ENVELOPE_BYTES,
    private val maxRetries: Int = 3,
    private val baseRetryDelayMs: Long = 250L,
    executor: ExecutorService? = null,
    private val sleepFn: (Long) -> Unit = { ms -> Thread.sleep(ms) }
) {
    private var nowFn: () -> Long = { System.currentTimeMillis() }

    /** For tests: a fixed clock, without a change to the public constructor. */
    internal constructor(
        nowFn: () -> Long,
        app: String,
        transports: List<AnalyticsTransport>,
        initialConsent: ConsentState,
        initialUserId: String?,
        maxBatchBytes: Int = JoyAnalyticsSanitizer.SAFE_ENVELOPE_BYTES
    ) : this(app, transports, initialConsent, initialUserId = initialUserId, maxBatchBytes = maxBatchBytes) {
        this.nowFn = nowFn
    }

    private val maxQueueSize: Int = maxQueueSize.coerceIn(1, JoyAnalyticsSanitizer.MAX_QUEUE_SIZE)
    private val maxBatchEvents: Int = maxBatchEvents.coerceIn(1, JoyAnalyticsSanitizer.MAX_EVENTS_PER_BATCH)
    private val maxBatchBytes: Int = maxBatchBytes.coerceIn(1, JoyAnalyticsSanitizer.SAFE_ENVELOPE_BYTES)

    private val ownsExecutor: Boolean = executor == null
    internal val executor: ExecutorService = executor ?: Executors.newSingleThreadExecutor { r ->
        Thread(r, "joy-analytics-io").apply { isDaemon = true }
    }

    private val lock = Any()

    /** Held for a whole drain, so flushes never overlap on a multi-thread executor. */
    private val drainLock = Any()

    @Volatile
    private var isShutdown = false
    private var consent: ConsentState = initialConsent
    private var anonId: String? = JoyAnalyticsSanitizer.sanitizeSubjectId(initialAnonId)
    private var userId: String? = JoyAnalyticsSanitizer.sanitizeSubjectId(initialUserId)
    private var utm: UtmParams? = JoyAnalyticsSanitizer.sanitizeUtm(initialUtm)
    private val queue: ArrayDeque<QueuedItem> = ArrayDeque()

    /** Counts revocations, so a batch taken before one stays downgraded after a re-grant. */
    private var revocationEpoch = 0L

    init {
        require(JoyAnalyticsSanitizer.isValidAppName(app)) { "Invalid analytics app name: $app" }
    }

    fun getConsent(): ConsentState = synchronized(lock) { consent }

    fun getQueueLength(): Int = synchronized(lock) { queue.size }

    fun identify(newUserId: String?) {
        synchronized(lock) {
            userId = JoyAnalyticsSanitizer.sanitizeSubjectId(newUserId)
        }
    }

    fun setAnonId(newAnonId: String?) {
        synchronized(lock) {
            anonId = JoyAnalyticsSanitizer.sanitizeSubjectId(newAnonId)
        }
    }

    fun setUtm(newUtm: UtmParams?) {
        synchronized(lock) {
            utm = JoyAnalyticsSanitizer.sanitizeUtm(newUtm)
        }
    }

    fun setConsent(next: ConsentState) {
        synchronized(lock) {
            consent = next
            if (next != ConsentState.GRANTED) {
                revocationEpoch++
                for (item in queue) {
                    item.consent = next
                    item.event = item.event.scrubbed()
                }
            }
        }
    }

    fun track(
        name: String,
        props: Map<String, Any?>? = null,
        path: String? = null,
        nowMs: Long = nowFn()
    ): AnalyticsEvent? {
        if (!JoyAnalyticsSanitizer.isValidEventName(name)) {
            return null
        }

        val cleanPath = JoyAnalyticsSanitizer.sanitizePath(path)
        val cleanProps = JoyAnalyticsSanitizer.sanitizeProps(props)

        return synchronized(lock) {
            // Under the lock, so an in-flight drain never picks up an event tracked after shutdown()
            if (isShutdown) return null
            val subject = EventSubject(
                anonId = if (consent == ConsentState.GRANTED) anonId else null,
                userId = userId
            )
            val event = AnalyticsEvent(
                eventId = JoyAnalyticsSanitizer.generateUuidV7(nowMs),
                name = name,
                occurredAt = JoyAnalyticsSanitizer.formatRfc3339(nowMs),
                subject = subject,
                path = cleanPath,
                utm = if (consent == ConsentState.GRANTED) utm else null,
                props = cleanProps
            )

            val probe = buildEnvelopeLocked(consent, listOf(event), event.occurredAt)
            if (JoyAnalyticsSanitizer.utf8ByteLength(JoyAnalyticsJson.encodeEnvelope(probe)) > maxBatchBytes) {
                return null
            }

            while (queue.size >= maxQueueSize) {
                queue.removeFirst()
            }
            queue.addLast(QueuedItem(consent, event))
            event
        }
    }

    /** Callback wrapper for UI tap handlers (pure Kotlin, zero Compose/AndroidX dependency). */
    fun onTap(
        name: String,
        props: Map<String, Any?>? = null,
        path: String? = null,
        delegate: () -> Unit = {}
    ): () -> Unit = {
        track(name, props, path)
        delegate()
    }

    /** Callback wrapper for screen views (pure Kotlin). */
    fun onScreen(
        screen: String,
        props: Map<String, Any?>? = null
    ) {
        val merged = LinkedHashMap<String, Any?>()
        if (props != null) merged.putAll(props)
        // Same cleaning as path: a screen can be a URL carrying credentials
        merged["screen"] = JoyAnalyticsSanitizer.sanitizePath(screen)
        track("screen_view", merged, screen)
    }

    /**
     * Dispatches flush work onto the background ExecutorService so the caller thread never performs I/O.
     * Multiple calls serialize on [drainLock], whatever executor the caller supplies.
     * After shutdown this is a no-op, so a late flush never throws into app code.
     */
    fun flush(): Future<Unit> {
        if (isShutdown) return CompletableFuture.completedFuture(Unit)
        return try {
            executor.submit(Callable { drainQueue() })
        } catch (_: RejectedExecutionException) {
            CompletableFuture.completedFuture(Unit)
        }
    }

    /**
     * Makes later track() and flush() calls no-ops; flushes accepted before it still finish.
     * Stops the default executor; a caller-supplied one is left running.
     */
    fun shutdown() {
        synchronized(lock) { isShutdown = true }
        if (ownsExecutor) {
            executor.shutdown()
        }
    }

    private fun buildEnvelopeLocked(
        batchConsent: ConsentState,
        events: List<AnalyticsEvent>,
        sentAt: String
    ): AnalyticsEnvelope = AnalyticsEnvelope(
        app = app,
        consent = batchConsent,
        sentAt = sentAt,
        events = events
    )

    private fun drainQueue() {
        synchronized(drainLock) {
            while (synchronized(lock) { queue.isNotEmpty() }) {
                // null means only oversized items were dropped, up to a consent boundary or the end
                val batch = takeNextBatch() ?: continue
                for (transport in transports) {
                    try {
                        sendWithRetry(transport, batch)
                    } catch (_: InterruptedException) {
                        // Whoever interrupted the worker must still see it
                        Thread.currentThread().interrupt()
                    } catch (_: Exception) {
                        // Fail-silent: a throwing sleep drops this transport's batch, never its siblings
                    }
                }
            }
        }
    }

    private fun takeNextBatch(): TakenBatch? = synchronized(lock) {
        if (queue.isEmpty()) return null
        val sentAt = JoyAnalyticsSanitizer.formatRfc3339(nowFn())
        val batchConsent = queue.first().consent
        val selected = ArrayList<AnalyticsEvent>()

        while (queue.isNotEmpty() && selected.size < maxBatchEvents) {
            val next = queue.first()
            if (next.consent != batchConsent) break

            val candidate = buildEnvelopeLocked(batchConsent, selected + next.event, sentAt)
            val byteSize = JoyAnalyticsSanitizer.utf8ByteLength(JoyAnalyticsJson.encodeEnvelope(candidate))
            if (byteSize > maxBatchBytes) {
                if (selected.isEmpty()) {
                    queue.removeFirst()
                    continue
                }
                break
            }
            selected.add(next.event)
            queue.removeFirst()
        }

        if (selected.isEmpty()) null
        else TakenBatch(buildEnvelopeLocked(batchConsent, selected, sentAt), revocationEpoch)
    }

    /** Downgrades and scrubs a granted envelope when consent was revoked after it was built, even if re-granted since. */
    private fun applyCurrentConsent(envelope: AnalyticsEnvelope, batchRevocationEpoch: Long): AnalyticsEnvelope {
        if (envelope.consent != ConsentState.GRANTED) return envelope
        val downgraded = synchronized(lock) {
            when {
                consent != ConsentState.GRANTED -> consent
                revocationEpoch != batchRevocationEpoch -> ConsentState.DENIED
                else -> return envelope
            }
        }
        return envelope.copy(consent = downgraded, events = envelope.events.map { it.scrubbed() })
    }

    private fun sendWithRetry(transport: AnalyticsTransport, batch: TakenBatch) {
        var envelope = batch.envelope
        var attempt = 0
        while (true) {
            envelope = applyCurrentConsent(envelope, batch.revocationEpoch)
            val result = try {
                transport.send(envelope)
            } catch (e: InterruptedException) {
                throw e
            } catch (_: Exception) {
                // Fail-silent: a throwing transport drops this batch, never its siblings or later batches
                return
            }
            if (result.ok || !result.retryable) return
            if (attempt >= maxRetries) return
            val base = baseRetryDelayMs * (1L shl attempt)
            val jitterFactor = 0.8 + Random.nextDouble() * 0.4
            val delay = max(0L, (base * jitterFactor).roundToLong())
            attempt++
            if (delay > 0L) {
                sleepFn(delay)
            }
        }
    }
}
