import Foundation

private struct QueuedItem: Codable, Sendable {
    var consent: ConsentState
    var event: AnalyticsEvent

    mutating func downgrade(to next: ConsentState) {
        consent = next
        event = event.scrubbed()
    }
}

private extension AnalyticsEvent {
    /// Copy without the fields that need granted consent.
    func scrubbed() -> AnalyticsEvent {
        var copy = self
        copy.subject.anon_id = nil
        copy.utm = nil
        return copy
    }
}

public actor JoyAnalyticsClient {
    public let app: String
    private let transports: [any AnalyticsTransport]
    private let maxQueueSize: Int
    private let maxBatchEvents: Int
    private let maxBatchBytes: Int
    private let maxRetries: Int
    private let baseRetryDelayNs: UInt64
    private let queueFileURL: URL?

    private var consent: ConsentState
    private var anonId: String?
    private var userId: String?
    private var utm: UtmParams?
    private var queue: [QueuedItem] = []
    private var activeFlushTask: Task<Void, Never>?

    public init(
        app: String,
        transports: [any AnalyticsTransport],
        consent: ConsentState = .unknown,
        anonId: String? = nil,
        userId: String? = nil,
        utm: UtmParams? = nil,
        maxQueueSize: Int = JoyAnalyticsSanitizer.maxQueueSize,
        maxBatchEvents: Int = JoyAnalyticsSanitizer.maxEventsPerBatch,
        maxBatchBytes: Int = JoyAnalyticsSanitizer.safeEnvelopeBytes,
        maxRetries: Int = 3,
        baseRetryDelayMs: UInt64 = 250,
        queueFileURL: URL? = nil
    ) {
        precondition(JoyAnalyticsSanitizer.isValidAppName(app), "Invalid analytics app name: \(app)")
        self.app = app
        self.transports = transports
        self.consent = consent
        self.anonId = JoyAnalyticsSanitizer.sanitizeSubjectId(anonId)
        self.userId = JoyAnalyticsSanitizer.sanitizeSubjectId(userId)
        self.utm = JoyAnalyticsSanitizer.sanitizeUtm(utm)
        self.maxQueueSize = min(max(maxQueueSize, 1), JoyAnalyticsSanitizer.maxQueueSize)
        self.maxBatchEvents = min(max(maxBatchEvents, 1), JoyAnalyticsSanitizer.maxEventsPerBatch)
        self.maxBatchBytes = min(max(maxBatchBytes, 1), JoyAnalyticsSanitizer.safeEnvelopeBytes)
        self.maxRetries = maxRetries
        self.baseRetryDelayNs = baseRetryDelayMs * 1_000_000
        self.queueFileURL = queueFileURL

        if let url = queueFileURL,
           let data = try? Data(contentsOf: url),
           let loaded = try? JSONDecoder().decode([QueuedItem].self, from: data) {
            var restored = Array(loaded.suffix(self.maxQueueSize))
            if consent != .granted {
                // The previous run may have queued these under granted consent
                for i in restored.indices {
                    restored[i].downgrade(to: consent)
                }
                Self.persist(restored, to: url)
            }
            self.queue = restored
        }
    }

    public func getConsent() -> ConsentState {
        consent
    }

    public func getQueueLength() -> Int {
        queue.count
    }

    public func identify(_ userId: String?) {
        self.userId = JoyAnalyticsSanitizer.sanitizeSubjectId(userId)
    }

    public func setAnonId(_ anonId: String?) {
        self.anonId = JoyAnalyticsSanitizer.sanitizeSubjectId(anonId)
    }

    public func setUtm(_ utm: UtmParams?) {
        self.utm = JoyAnalyticsSanitizer.sanitizeUtm(utm)
    }

    public func setConsent(_ next: ConsentState) {
        consent = next
        if next != .granted {
            for i in queue.indices {
                queue[i].downgrade(to: next)
            }
            persistQueue()
        }
    }

    @discardableResult
    public func track(
        _ name: String,
        props: [String: AnalyticsPropValue]? = nil,
        path: String? = nil,
        now: Date = Date()
    ) -> AnalyticsEvent? {
        guard JoyAnalyticsSanitizer.isValidEventName(name) else {
            return nil
        }

        let tsMs = Int64(now.timeIntervalSince1970 * 1000.0)
        let subject = EventSubject(
            anon_id: consent == .granted ? anonId : nil,
            user_id: userId
        )
        let event = AnalyticsEvent(
            event_id: JoyAnalyticsSanitizer.generateUuidV7(nowMs: tsMs),
            name: name,
            occurred_at: JoyAnalyticsSanitizer.formatRFC3339(now),
            subject: subject,
            path: JoyAnalyticsSanitizer.sanitizePath(path),
            utm: consent == .granted ? utm : nil,
            props: JoyAnalyticsSanitizer.sanitizeProps(props)
        )

        let probe = buildEnvelope(consent: consent, events: [event], sentAt: event.occurred_at)
        guard let encoded = try? JSONEncoder().encode(probe), encoded.count <= maxBatchBytes else {
            return nil
        }

        if queue.count >= maxQueueSize {
            queue.removeFirst(queue.count - maxQueueSize + 1)
        }
        queue.append(QueuedItem(consent: consent, event: event))
        persistQueue()
        return event
    }

    public func flush() async {
        if let existing = activeFlushTask {
            await existing.value
            if !queue.isEmpty {
                await flush()
            }
            return
        }
        let task = Task {
            await self.drainQueue()
        }
        activeFlushTask = task
        await task.value
        activeFlushTask = nil
    }

    private func buildEnvelope(
        consent: ConsentState,
        events: [AnalyticsEvent],
        sentAt: String
    ) -> AnalyticsEnvelope {
        AnalyticsEnvelope(
            app: app,
            consent: consent,
            sent_at: sentAt,
            events: events
        )
    }

    private func drainQueue() async {
        while !queue.isEmpty {
            guard let batch = takeNextBatch() else { break }
            persistQueue()
            for transport in transports {
                await sendWithRetry(transport: transport, envelope: batch)
            }
        }
    }

    private func takeNextBatch() -> AnalyticsEnvelope? {
        guard !queue.isEmpty else { return nil }
        let sentAt = JoyAnalyticsSanitizer.formatRFC3339(Date())
        let batchConsent = queue[0].consent
        var selected: [AnalyticsEvent] = []
        let encoder = JSONEncoder()

        while !queue.isEmpty && selected.count < maxBatchEvents {
            let next = queue[0]
            if next.consent != batchConsent { break }

            let candidate = buildEnvelope(
                consent: batchConsent,
                events: selected + [next.event],
                sentAt: sentAt
            )
            let byteCount = (try? encoder.encode(candidate).count) ?? (maxBatchBytes + 1)
            if byteCount > maxBatchBytes {
                if selected.isEmpty {
                    queue.removeFirst()
                    continue
                }
                break
            }
            selected.append(next.event)
            queue.removeFirst()
        }

        guard !selected.isEmpty else { return nil }
        return buildEnvelope(consent: batchConsent, events: selected, sentAt: sentAt)
    }

    /// Downgrades and scrubs a granted envelope when consent was revoked after it was built.
    private func applyCurrentConsent(_ envelope: AnalyticsEnvelope) -> AnalyticsEnvelope {
        guard envelope.consent == .granted, consent != .granted else { return envelope }
        return AnalyticsEnvelope(
            app: envelope.app,
            consent: consent,
            sent_at: envelope.sent_at,
            events: envelope.events.map { $0.scrubbed() }
        )
    }

    private func sendWithRetry(
        transport: any AnalyticsTransport,
        envelope: AnalyticsEnvelope
    ) async {
        var envelope = envelope
        var attempt = 0
        while true {
            envelope = applyCurrentConsent(envelope)
            let result = await transport.send(envelope)
            if result.ok || !result.retryable {
                return
            }
            if attempt >= maxRetries {
                return
            }
            let factor = UInt64(1 << attempt)
            let base = baseRetryDelayNs * factor
            let jitterFraction = Double.random(in: 0.8...1.2)
            let delay = UInt64(Double(base) * jitterFraction)
            attempt += 1
            if delay > 0 {
                try? await Task.sleep(nanoseconds: delay)
            }
        }
    }

    private func persistQueue() {
        guard let url = queueFileURL else { return }
        Self.persist(queue, to: url)
    }

    private static func persist(_ queue: [QueuedItem], to url: URL) {
        if let data = try? JSONEncoder().encode(queue) {
            try? data.write(to: url, options: .atomic)
        }
    }
}
