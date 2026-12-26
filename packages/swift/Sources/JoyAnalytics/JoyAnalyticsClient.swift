import Foundation

private struct QueuedItem: Codable, Sendable {
    var consent: ConsentState
    var event: AnalyticsEvent

    mutating func downgrade(to next: ConsentState) {
        consent = next
        event = event.scrubbed()
    }
}

/// Decodes to nil instead of throwing, so one malformed element never drops its siblings.
private struct LossyItem: Decodable {
    let item: QueuedItem?

    init(from decoder: Decoder) {
        item = try? QueuedItem(from: decoder)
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
    /// Counts revocations, so a batch taken before one stays downgraded after a re-grant.
    private var revocationEpoch = 0
    private var activeFlushTask: Task<Void, Never>?
    /// Test seam: runs after each drain, before the flushes that wait for it resume.
    private var onDrainFinished: (@Sendable () async -> Void)?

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
           let loaded = try? JSONDecoder().decode([LossyItem].self, from: data) {
            let byteCap = self.maxBatchBytes
            let valid = loaded.compactMap { entry in
                entry.item.flatMap { Self.restore($0, app: app, consent: consent, maxBytes: byteCap) }
            }
            self.queue = Array(valid.suffix(self.maxQueueSize))
            // Always rewritten, so nothing dropped or scrubbed above stays on disk
            Self.persist(self.queue, to: url)
        }
    }

    /// Applies the `track()` rules to an item read from disk; nil when it must not be sent.
    private static func restore(
        _ item: QueuedItem,
        app: String,
        consent: ConsentState,
        maxBytes: Int
    ) -> QueuedItem? {
        let event = item.event
        guard JoyAnalyticsSanitizer.isValidEventName(event.name),
              JoyAnalyticsSanitizer.isValidUuidV7(event.event_id),
              JoyAnalyticsSanitizer.isValidRFC3339(event.occurred_at) else { return nil }

        var restored = QueuedItem(
            consent: item.consent,
            event: AnalyticsEvent(
                event_id: event.event_id,
                name: event.name,
                occurred_at: event.occurred_at,
                subject: EventSubject(
                    anon_id: JoyAnalyticsSanitizer.sanitizeSubjectId(event.subject.anon_id),
                    user_id: JoyAnalyticsSanitizer.sanitizeSubjectId(event.subject.user_id)
                ),
                path: JoyAnalyticsSanitizer.sanitizePath(event.path),
                utm: JoyAnalyticsSanitizer.sanitizeUtm(event.utm),
                props: JoyAnalyticsSanitizer.sanitizeProps(event.props)
            )
        )
        if consent != .granted {
            // The previous run may have queued this under granted consent
            restored.downgrade(to: consent)
        } else if item.consent != .granted {
            restored.downgrade(to: item.consent)
        }

        let probe = AnalyticsEnvelope(
            app: app,
            consent: restored.consent,
            // Same format as takeNextBatch(): the length of a stored `occurred_at` varies
            sent_at: JoyAnalyticsSanitizer.formatRFC3339(Date()),
            events: [restored.event]
        )
        guard let encoded = try? JSONEncoder().encode(probe), encoded.count <= maxBytes else { return nil }
        return restored
    }

    public func getConsent() -> ConsentState {
        consent
    }

    public func getQueueLength() -> Int {
        queue.count
    }

    var hasActiveFlushTask: Bool { activeFlushTask != nil }

    func setOnDrainFinished(_ hook: (@Sendable () async -> Void)?) {
        onDrainFinished = hook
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
            revocationEpoch += 1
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
        while true {
            if let existing = activeFlushTask {
                await existing.value
            } else if !queue.isEmpty {
                let task = Task {
                    await self.drainQueue()
                    await self.onDrainFinished?()
                }
                activeFlushTask = task
                await task.value
            }
            // An event tracked after the drain needs another one
            if queue.isEmpty { return }
        }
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
        // Cleared here, not by a waiting flush: another one could resume first and wait for the finished task forever
        defer { activeFlushTask = nil }
        while !queue.isEmpty {
            let batch = takeNextBatch()
            let batchRevocationEpoch = revocationEpoch
            persistQueue()
            // nil means only oversized items were dropped, up to a consent boundary or the end
            guard let batch else { continue }
            for transport in transports {
                await sendWithRetry(
                    transport: transport,
                    envelope: batch,
                    batchRevocationEpoch: batchRevocationEpoch
                )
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

    /// Downgrades and scrubs a granted envelope when consent was revoked after it was built, even if re-granted since.
    private func applyCurrentConsent(
        _ envelope: AnalyticsEnvelope,
        batchRevocationEpoch: Int
    ) -> AnalyticsEnvelope {
        guard envelope.consent == .granted,
              consent != .granted || revocationEpoch != batchRevocationEpoch else { return envelope }
        return AnalyticsEnvelope(
            app: envelope.app,
            consent: consent == .granted ? .denied : consent,
            sent_at: envelope.sent_at,
            events: envelope.events.map { $0.scrubbed() }
        )
    }

    private func sendWithRetry(
        transport: any AnalyticsTransport,
        envelope: AnalyticsEnvelope,
        batchRevocationEpoch: Int
    ) async {
        var envelope = envelope
        var attempt = 0
        while true {
            envelope = applyCurrentConsent(envelope, batchRevocationEpoch: batchRevocationEpoch)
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
