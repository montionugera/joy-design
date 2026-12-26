import Foundation
import XCTest
#if canImport(AppKit)
import AppKit
import SwiftUI
#endif
@testable import JoyAnalytics

private final class RecordingTransport: AnalyticsTransport, @unchecked Sendable {
    private let lock = NSLock()
    private var _envelopes: [AnalyticsEnvelope] = []
    private var _statuses: [Int]
    /// Runs inside every send, before its result is returned.
    var onSend: (@Sendable () async -> Void)?

    init(statuses: [Int] = []) {
        self._statuses = statuses
    }

    var envelopes: [AnalyticsEnvelope] {
        lock.withLock { _envelopes }
    }

    func send(_ envelope: AnalyticsEnvelope) async -> TransportResult {
        let status = lock.withLock {
            _envelopes.append(envelope)
            return _statuses.isEmpty ? 202 : _statuses.removeFirst()
        }
        await onSend?()
        if (200...299).contains(status) {
            return TransportResult(ok: true, status: status, retryable: false)
        }
        if status == 429 || status >= 500 {
            return TransportResult(ok: false, status: status, retryable: true)
        }
        return TransportResult(ok: false, status: status, retryable: false)
    }
}

/// `hasActiveFlushTask` at the end of each drain.
private actor DrainLog {
    private(set) var active: [Bool] = []

    /// Returns how many drains have finished.
    func next(active isActive: Bool) -> Int {
        active.append(isActive)
        return active.count
    }
}

private final class StubURLProtocol: URLProtocol, @unchecked Sendable {
    nonisolated(unsafe) static var handler: ((URLRequest) throws -> (HTTPURLResponse, Data))?

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let handler = StubURLProtocol.handler else {
            client?.urlProtocol(self, didFailWithError: URLError(.badURL))
            return
        }
        do {
            let (response, data) = try handler(request)
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: data)
            client?.urlProtocolDidFinishLoading(self)
        } catch {
            client?.urlProtocol(self, didFailWithError: error)
        }
    }

    override func stopLoading() {}
}

private struct PiiFixtures: Decodable {
    struct PropCase: Decodable {
        let id: String
        let input: [String: AnalyticsPropValue]
        let expected: [String: AnalyticsPropValue]
    }
    struct PathCase: Decodable {
        let id: String
        let input: String
        let expected: String?
    }
    struct SubjectCase: Decodable {
        let id: String
        let input: String
        let expected: String?
    }
    struct PiiValueCase: Decodable {
        let id: String
        let input: String
        let expected: Bool
    }
    let forbidden_exact_keys: [String]
    let forbidden_compound_keys: [String]
    let allowed_keys: [String]
    let prop_cases: [PropCase]
    let path_cases: [PathCase]
    let subject_cases: [SubjectCase]
    let pii_value_cases: [PiiValueCase]
}

private struct EventCatalog: Decodable {
    let server_only_events: [String]
}

final class JoyAnalyticsTests: XCTestCase {
    private func loadSchema<T: Decodable>(_ type: T.Type, _ name: String) throws -> T {
        // #filePath -> packages/swift/Tests/JoyAnalyticsTests/JoyAnalyticsTests.swift
        let fileURL = URL(fileURLWithPath: #filePath)
        let repoRoot = fileURL
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
        let fixtureURL = repoRoot.appendingPathComponent("packages/contracts/schemas/\(name)")
        let data = try Data(contentsOf: fixtureURL)
        return try JSONDecoder().decode(type, from: data)
    }

    func testBC1SharedPiiFixtures() throws {
        let fixtures = try loadSchema(PiiFixtures.self, "analytics-pii-fixtures.json")

        for c in fixtures.prop_cases {
            let sanitized = JoyAnalyticsSanitizer.sanitizeProps(c.input)
            XCTAssertEqual(sanitized, c.expected, "prop case \(c.id)")
        }

        for k in fixtures.forbidden_exact_keys + fixtures.forbidden_compound_keys {
            let out = JoyAnalyticsSanitizer.sanitizeProps([k: .string("safe"), "plan": .string("pro")])
            XCTAssertEqual(out, ["plan": .string("pro")], "expected forbidden key \(k) dropped")
        }

        for k in fixtures.allowed_keys {
            let out = JoyAnalyticsSanitizer.sanitizeProps([k: .string("ok")])
            XCTAssertEqual(out, [k: .string("ok")], "expected allowed key \(k) preserved")
        }

        for pc in fixtures.path_cases {
            assertPath(pc.input, pc.expected)
        }

        for sc in fixtures.subject_cases {
            XCTAssertEqual(JoyAnalyticsSanitizer.sanitizeSubjectId(sc.input), sc.expected, "subject case \(sc.id)")
        }

        for vc in fixtures.pii_value_cases {
            XCTAssertEqual(JoyAnalyticsSanitizer.containsPiiValue(vc.input), vc.expected, "pii value case \(vc.id)")
        }
    }

    func testServerOnlyEventsAreDropped() async throws {
        let catalog = try loadSchema(EventCatalog.self, "analytics-event-catalog.json")
        XCTAssertFalse(catalog.server_only_events.isEmpty)

        let transport = RecordingTransport()
        let client = JoyAnalyticsClient(app: "joy-ios", transports: [transport], consent: .granted)
        for name in catalog.server_only_events {
            let ev = await client.track(name)
            XCTAssertNil(ev, "server-only \(name) must be dropped")
        }
        let exposure = await client.track("$exposure")
        XCTAssertNotNil(exposure)
        await client.flush()
        XCTAssertEqual(transport.envelopes.flatMap { $0.events.map(\.name) }, ["$exposure"])
    }

    #if canImport(AppKit)
    @MainActor
    func testSwiftUITrackScreenAndTrackTap() async throws {
        let transport = RecordingTransport()
        let client = JoyAnalyticsClient(app: "joy-ios", transports: [transport], consent: .granted)
        let window = showWindow(
            Color.clear
                .frame(width: 200, height: 200)
                .contentShape(Rectangle())
                .trackTap("cta_click", props: ["cta": .string("hero")], path: "/home?x=1", client: client)
                .trackScreen("pricing", props: ["plan": .string("pro")], client: client)
        )
        defer { window.close() }
        try await waitForQueue(client, count: 1)

        for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
            let event = try XCTUnwrap(NSEvent.mouseEvent(
                with: type,
                location: NSPoint(x: 100, y: 100),
                modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime,
                windowNumber: window.windowNumber,
                context: nil,
                eventNumber: 0,
                clickCount: 1,
                pressure: type == .leftMouseDown ? 1 : 0
            ))
            window.sendEvent(event)
        }
        try await waitForQueue(client, count: 2)

        await client.flush()
        let events = transport.envelopes.flatMap(\.events)
        XCTAssertEqual(events.map(\.name), ["screen_view", "cta_click"])
        XCTAssertEqual(events.first?.path, "pricing")
        XCTAssertEqual(events.first?.props, ["plan": .string("pro"), "screen": .string("pricing")])
        XCTAssertEqual(events.last?.path, "/home")
        XCTAssertEqual(events.last?.props, ["cta": .string("hero")])
    }

    @MainActor
    func testBCR34TrackScreenNeverLeaksUrlSecrets() async throws {
        let transport = RecordingTransport()
        let client = JoyAnalyticsClient(app: "joy-ios", transports: [transport], consent: .granted)
        let window = showWindow(
            Color.clear.trackScreen("//alice:pw@localhost/profile?token=secret123#frag", client: client)
        )
        defer { window.close() }
        try await waitForQueue(client, count: 1)
        await client.flush()

        XCTAssertEqual(transport.envelopes.first?.events.first?.props, ["screen": .string("/profile")])
        let json = String(decoding: try JSONEncoder().encode(transport.envelopes), as: UTF8.self)
        for secret in ["alice", "pw", "localhost", "token", "secret123", "frag"] {
            XCTAssertFalse(json.contains(secret), "\(secret) leaked in \(json)")
        }
    }

    @MainActor
    private func showWindow(_ view: some View) -> NSWindow {
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 200, height: 200),
            styleMask: [.borderless],
            backing: .buffered,
            defer: false
        )
        window.isReleasedWhenClosed = false
        window.contentView = NSHostingView(rootView: view)
        window.orderFrontRegardless()
        return window
    }

    @MainActor
    private func waitForQueue(_ client: JoyAnalyticsClient, count: Int) async throws {
        for _ in 0..<200 {
            if await client.getQueueLength() >= count { return }
            try await Task.sleep(nanoseconds: 10_000_000)
        }
        XCTFail("timed out waiting for \(count) queued event(s)")
    }
    #endif

    func testBC2ByteCapSplitsUnicodeBatchAndDropsOversizedSingleEvent() async throws {
        let transport = RecordingTransport()
        let client = JoyAnalyticsClient(
            app: "joy-coach",
            transports: [transport],
            consent: .granted,
            anonId: "anon-swift"
        )

        let thaiVal = String(repeating: "ก", count: 250)
        var bigProps: [String: AnalyticsPropValue] = [:]
        for i in 0..<20 {
            bigProps["prop_\(i)"] = .string(thaiVal)
        }

        var rawTotalBytes = 0
        for i in 0..<15 {
            var props = bigProps
            props["prop_0"] = .string("\(i)_" + String(repeating: "ก", count: 240))
            let ev = await client.track("feature_used", props: props, path: "/th/coach")
            XCTAssertNotNil(ev)
            if let ev, let data = try? JSONEncoder().encode(ev) {
                rawTotalBytes += data.count
            }
        }
        XCTAssertGreaterThan(rawTotalBytes, 65_536)

        await client.flush()
        let envelopes = transport.envelopes
        XCTAssertGreaterThan(envelopes.count, 1)

        var delivered = 0
        for env in envelopes {
            let bytes = try JSONEncoder().encode(env).count
            XCTAssertLessThanOrEqual(bytes, JoyAnalyticsSanitizer.safeEnvelopeBytes)
            delivered += env.events.count
        }
        XCTAssertEqual(delivered, 15)

        // Single event exceeding cap dropped fail-silent
        let smallTransport = RecordingTransport()
        let smallClient = JoyAnalyticsClient(
            app: "joy-coach",
            transports: [smallTransport],
            consent: .granted,
            maxBatchBytes: 500
        )
        let dropped = await smallClient.track("feature_used", props: bigProps)
        XCTAssertNil(dropped)
        await smallClient.flush()
        XCTAssertTrue(smallTransport.envelopes.isEmpty)
    }

    func testBC3ConsentScrubsQueuedAnonIdAndNeverMixesStates() async throws {
        let transport = RecordingTransport()
        let client = JoyAnalyticsClient(
            app: "joy-portal",
            transports: [transport],
            consent: .unknown,
            anonId: "anon-secret",
            userId: "usr-1",
            utm: UtmParams(source: "ios", medium: "app")
        )

        // unknown == denied
        _ = await client.track("page_view", props: ["step": .number(1)], path: "/")
        await client.flush()
        XCTAssertEqual(transport.envelopes.count, 1)
        XCTAssertEqual(transport.envelopes[0].consent, .unknown)
        XCTAssertNil(transport.envelopes[0].events[0].utm)
        XCTAssertNil(transport.envelopes[0].events[0].subject.anon_id)
        XCTAssertEqual(transport.envelopes[0].events[0].subject.user_id, "usr-1")

        // granted -> queue -> denied scrubs anon_id/utm
        await client.setConsent(.granted)
        _ = await client.track("cta_click", props: ["cta": .string("hero")], path: "/home")
        await client.setConsent(.denied)
        await client.flush()
        XCTAssertEqual(transport.envelopes.count, 2)
        XCTAssertEqual(transport.envelopes[1].consent, .denied)
        XCTAssertNil(transport.envelopes[1].events[0].utm)
        XCTAssertNil(transport.envelopes[1].events[0].subject.anon_id)

        // Never mix denied & granted; identify(nil) clears user_id
        await client.identify(nil)
        _ = await client.track("page_view", props: ["p": .string("a")], path: "/a")
        await client.setConsent(.granted)
        _ = await client.track("page_view", props: ["p": .string("b")], path: "/b")
        await client.flush()

        XCTAssertEqual(transport.envelopes.count, 4)
        XCTAssertEqual(transport.envelopes[2].consent, .denied)
        XCTAssertNil(transport.envelopes[2].events[0].subject.user_id)
        XCTAssertEqual(transport.envelopes[3].consent, .granted)
        XCTAssertEqual(transport.envelopes[3].events[0].utm, UtmParams(source: "ios", medium: "app"))
        XCTAssertEqual(transport.envelopes[3].events[0].subject.anon_id, "anon-secret")

        // joy-signal rejects any other root key with HTTP 422
        for env in transport.envelopes {
            let json = try JSONSerialization.jsonObject(with: JSONEncoder().encode(env)) as? [String: Any]
            XCTAssertEqual(json?.keys.sorted(), ["app", "consent", "events", "sent_at"])
        }
    }

    func testBC4RetryQueueCapAndHTTPTransportNoSpoofedOrigin() async throws {
        // Retry 503 -> 429 -> 202 preserves event_id
        let retryTransport = RecordingTransport(statuses: [503, 429, 202])
        let retryClient = JoyAnalyticsClient(
            app: "joy-portal",
            transports: [retryTransport],
            consent: .granted,
            baseRetryDelayMs: 1
        )
        let ev = await retryClient.track("button_click", props: ["id": .string("go")])
        await retryClient.flush()
        XCTAssertEqual(retryTransport.envelopes.count, 3)
        XCTAssertEqual(retryTransport.envelopes[0].events[0].event_id, ev?.event_id)
        XCTAssertEqual(retryTransport.envelopes[1].events[0].event_id, ev?.event_id)
        XCTAssertEqual(retryTransport.envelopes[2].events[0].event_id, ev?.event_id)

        // Drop non-retryable 400/403/413/422
        for code in [400, 403, 413, 422] {
            let t = RecordingTransport(statuses: [code])
            let c = JoyAnalyticsClient(app: "joy-portal", transports: [t], consent: .granted, baseRetryDelayMs: 1)
            _ = await c.track("button_click")
            await c.flush()
            XCTAssertEqual(t.envelopes.count, 1, "HTTP \(code) must not retry")
        }

        // Queue overflow 350 -> capped <= 200
        let capTransport = RecordingTransport()
        let tempFile = FileManager.default.temporaryDirectory
            .appendingPathComponent("joy-analytics-test-\(UUID().uuidString).json")
        defer { try? FileManager.default.removeItem(at: tempFile) }

        let capClient = JoyAnalyticsClient(
            app: "joy-portal",
            transports: [capTransport],
            consent: .granted,
            queueFileURL: tempFile
        )
        for i in 0..<350 {
            _ = await capClient.track("button_click", props: ["idx": .number(Double(i))])
        }
        let qLen = await capClient.getQueueLength()
        XCTAssertEqual(qLen, 200)
        await capClient.flush()
        let total = capTransport.envelopes.reduce(0) { $0 + $1.events.count }
        XCTAssertEqual(total, 200)

        // URLProtocol HTTP transport test: checks X-Signal-Key and NO spoofed Origin header
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubURLProtocol.self]
        let endpoint = URL(string: "https://signal.joymify.com/v1/events")!
        var seenKey: String?
        var seenOrigin: String?
        StubURLProtocol.handler = { req in
            seenKey = req.value(forHTTPHeaderField: "X-Signal-Key")
            seenOrigin = req.value(forHTTPHeaderField: "Origin")
            let resp = HTTPURLResponse(url: endpoint, statusCode: 202, httpVersion: nil, headerFields: nil)!
            return (resp, Data())
        }
        let httpTransport = JoySignalHTTPTransport(
            endpoint: endpoint,
            signalKey: "sk_swift_test",
            configuration: config
        )
        let httpClient = JoyAnalyticsClient(app: "joy-ios", transports: [httpTransport], consent: .granted)
        _ = await httpClient.track("screen_view", path: "/home")
        await httpClient.flush()
        XCTAssertEqual(seenKey, "sk_swift_test")
        XCTAssertNil(seenOrigin, "Native Swift transport must never send a spoofed Origin header")
    }

    func testBCR31TimestampsCarryUtcOffset() async throws {
        XCTAssertEqual(
            JoyAnalyticsSanitizer.formatRFC3339(Date(timeIntervalSince1970: 0)),
            "1970-01-01T00:00:00.000Z"
        )

        let transport = RecordingTransport()
        let client = JoyAnalyticsClient(app: "joy-ios", transports: [transport])
        await client.track("page_view")
        await client.flush()
        let envelope = try XCTUnwrap(transport.envelopes.first)
        // joy-signal parses with chrono parse_from_rfc3339, which requires the offset
        let rfc3339 = #"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$"#
        for stamp in [envelope.events[0].occurred_at, try XCTUnwrap(envelope.sent_at)] {
            XCTAssertNotNil(stamp.range(of: rfc3339, options: .regularExpression), "\(stamp) is not RFC 3339")
        }
    }

    func testBCR33PersistedQueueFollowsInitConsent() async throws {
        for consent in [ConsentState.denied, .unknown, .granted] {
            let file = FileManager.default.temporaryDirectory
                .appendingPathComponent("joy-analytics-test-\(UUID().uuidString).json")
            defer { try? FileManager.default.removeItem(at: file) }
            let previousRun = JoyAnalyticsClient(
                app: "joy-ios",
                transports: [],
                consent: .granted,
                anonId: "old_123",
                userId: "usr-1",
                utm: UtmParams(source: "news"),
                queueFileURL: file
            )
            await previousRun.track("page_view")

            let transport = RecordingTransport()
            let client = JoyAnalyticsClient(
                app: "joy-ios",
                transports: [transport],
                consent: consent,
                queueFileURL: file
            )
            let onDisk = String(decoding: try Data(contentsOf: file), as: UTF8.self)
            for value in ["old_123", "news", "granted"] {
                XCTAssertEqual(onDisk.contains(value), consent == .granted, "\(consent): \(value) in \(onDisk)")
            }

            await client.flush()
            let envelope = try XCTUnwrap(transport.envelopes.first)
            XCTAssertEqual(envelope.consent, consent)
            XCTAssertEqual(envelope.events[0].subject.anon_id, consent == .granted ? "old_123" : nil)
            XCTAssertEqual(envelope.events[0].subject.user_id, "usr-1")
            XCTAssertEqual(envelope.events[0].utm, consent == .granted ? UtmParams(source: "news") : nil)
        }
    }

    func testBCR33RevokeMidDeliveryScrubsLaterAttemptsAndTransports() async throws {
        let first = RecordingTransport(statuses: [503, 202])
        let second = RecordingTransport()
        let client = JoyAnalyticsClient(
            app: "joy-ios",
            transports: [first, second],
            consent: .granted,
            anonId: "anon_abc",
            userId: "usr-1",
            utm: UtmParams(source: "ads"),
            baseRetryDelayMs: 1
        )
        first.onSend = { await client.setConsent(.denied) }
        let event = await client.track("page_view")
        await client.flush()

        XCTAssertEqual(first.envelopes.map(\.consent), [.granted, .denied])
        XCTAssertEqual(second.envelopes.map(\.consent), [.denied])
        XCTAssertEqual(first.envelopes.first?.events.first?.subject.anon_id, "anon_abc")
        for envelope in first.envelopes.dropFirst() + second.envelopes {
            XCTAssertEqual(envelope.events.map(\.event_id), [event?.event_id])
            XCTAssertEqual(envelope.events[0].subject, EventSubject(user_id: "usr-1"))
            XCTAssertNil(envelope.events[0].utm)
        }
    }

    func testTruncationCountsUnicodeScalars() {
        // One grapheme cluster, two scalars
        let accented = "e\u{301}"
        func scalars(_ s: String?) -> Int? { s?.unicodeScalars.count }
        let props = JoyAnalyticsSanitizer.sanitizeProps(["note": .string(String(repeating: accented, count: 300))])
        XCTAssertEqual(props, ["note": .string(String(repeating: accented, count: 128))])
        XCTAssertEqual(scalars(JoyAnalyticsSanitizer.sanitizePath("/" + String(repeating: accented, count: 600))), 512)
        XCTAssertEqual(scalars(JoyAnalyticsSanitizer.sanitizeSubjectId(String(repeating: accented, count: 128))), 128)
        XCTAssertTrue(JoyAnalyticsSanitizer.isForbiddenKey(String(repeating: accented, count: 33)))
        XCTAssertFalse(JoyAnalyticsSanitizer.isForbiddenKey(String(repeating: accented, count: 32)))
    }

    func testLimitsAreClampedAtConstruction() async {
        for (limit, queued, batches) in [(500, 200, [100, 100]), (0, 1, [1]), (-5, 1, [1])] {
            let transport = RecordingTransport()
            let client = JoyAnalyticsClient(
                app: "joy-ios",
                transports: [transport],
                maxQueueSize: limit,
                maxBatchEvents: limit
            )
            for _ in 0..<350 { await client.track("page_view") }
            let length = await client.getQueueLength()
            XCTAssertEqual(length, queued, "maxQueueSize \(limit)")
            await client.flush()
            XCTAssertEqual(transport.envelopes.map(\.events.count), batches, "maxBatchEvents \(limit)")
        }
        let tiny = JoyAnalyticsClient(app: "joy-ios", transports: [], maxBatchBytes: -5)
        let dropped = await tiny.track("page_view")
        XCTAssertNil(dropped)
    }

    func testBCR3M1RevokeThenRegrantKeepsInFlightBatchDenied() async throws {
        for revoked in [ConsentState.denied, .unknown] {
            let first = RecordingTransport(statuses: [503, 202])
            let second = RecordingTransport()
            let client = JoyAnalyticsClient(
                app: "joy-ios",
                transports: [first, second],
                consent: .granted,
                anonId: "anon_abc",
                userId: "usr-1",
                utm: UtmParams(source: "ads"),
                baseRetryDelayMs: 1
            )
            first.onSend = {
                await client.setConsent(revoked)
                await client.setConsent(.granted)
            }
            await client.track("page_view")
            await client.flush()

            XCTAssertEqual(first.envelopes.map(\.consent), [.granted, .denied])
            XCTAssertEqual(second.envelopes.map(\.consent), [.denied])
            for envelope in first.envelopes.dropFirst() + second.envelopes {
                XCTAssertEqual(envelope.events[0].subject, EventSubject(user_id: "usr-1"))
                XCTAssertNil(envelope.events[0].utm)
            }

            // A batch tracked after the re-grant is delivered as granted again
            first.onSend = nil
            await client.track("cta_click")
            await client.flush()
            XCTAssertEqual(second.envelopes.last?.consent, .granted)
            XCTAssertEqual(second.envelopes.last?.events[0].subject.anon_id, "anon_abc")
            XCTAssertEqual(second.envelopes.last?.events[0].utm, UtmParams(source: "ads"))
        }
    }

    /// One persisted queue element; `overrides` replaces event fields.
    private func diskItem(_ n: Int, consent: String = "granted", _ overrides: [String: Any] = [:]) -> [String: Any] {
        let event: [String: Any] = [
            "event_id": String(format: "019b5a00-0000-7000-8000-%012d", n),
            "name": "page_view",
            "occurred_at": "2026-12-26T10:00:00.000Z",
            "subject": ["user_id": "usr-\(n)"]
        ]
        return ["consent": consent, "event": event.merging(overrides) { $1 }]
    }

    /// Starts a client on `items`; returns what it sends and what it left on disk before sending.
    private func restore(
        _ items: [Any],
        consent: ConsentState = .granted,
        maxQueueSize: Int = 200,
        maxBatchBytes: Int = 60_000
    ) async throws -> (sent: [AnalyticsEnvelope], disk: String) {
        let file = FileManager.default.temporaryDirectory
            .appendingPathComponent("joy-analytics-test-\(UUID().uuidString).json")
        defer { try? FileManager.default.removeItem(at: file) }
        try JSONSerialization.data(withJSONObject: items).write(to: file)
        let transport = RecordingTransport()
        let client = JoyAnalyticsClient(
            app: "joy-ios",
            transports: [transport],
            consent: consent,
            maxQueueSize: maxQueueSize,
            maxBatchBytes: maxBatchBytes,
            queueFileURL: file
        )
        let disk = String(decoding: try Data(contentsOf: file), as: UTF8.self)
        await client.flush()
        return (transport.envelopes, disk)
    }

    func testBCR3M2PersistedQueueIsValidatedOnGrantedInit() async throws {
        let consented: [String: Any] = [
            "subject": ["anon_id": "anon_leak", "user_id": "usr-1"], "utm": ["source": "utm_leak"]
        ]
        let (sent, disk) = try await restore([
            diskItem(1, consent: "denied", consented),
            diskItem(2, ["occurred_at": "2026-12-26T10:00:00Z"]),
            diskItem(3, ["occurred_at": "2026-12-26T17:00:00.5+07:00"]),
            diskItem(4, ["name": "Bad-Name"]),
            diskItem(5, ["name": "user_created"]),
            diskItem(6, ["name": "page_view\n"]),
            diskItem(7, ["occurred_at": "yesterday"]),
            diskItem(8, ["occurred_at": "2026-12-26T10:00:00"]),
            diskItem(9, ["occurred_at": "2026-02-30T10:00:00Z"]),
            diskItem(10, ["occurred_at": "2026-12-26T10:00:00Zjunk"]),
            diskItem(11, ["props": ["big": String(repeating: "ก", count: 250)]]),
            diskItem(12, [
                "subject": ["anon_id": "jane@example.com", "user_id": "usr-12"],
                "utm": ["source": "jane@example.com"],
                "path": "https://alice:pw@evil.com/p?token=secret",
                "props": ["email": "jane@example.com", "plan": "pro"]
            ])
        ], maxBatchBytes: 700)

        XCTAssertEqual(sent.first?.consent, .denied)
        XCTAssertEqual(sent.first?.events.map(\.subject), [EventSubject(user_id: "usr-1")])
        XCTAssertNil(sent.first?.events.first?.utm)
        let granted = sent.dropFirst().flatMap(\.events)
        XCTAssertEqual(granted.map(\.subject.user_id), ["usr-2", "usr-3", "usr-12"])
        XCTAssertEqual(granted.map(\.occurred_at).first, "2026-12-26T10:00:00Z")
        XCTAssertEqual(granted.last?.subject, EventSubject(user_id: "usr-12"))
        XCTAssertEqual(granted.last?.utm, UtmParams(source: "[redacted]"))
        XCTAssertEqual(granted.last?.path, "/p")
        XCTAssertEqual(granted.last?.props, ["plan": .string("pro")])

        for gone in ["anon_leak", "utm_leak", "Bad-Name", "user_created", "yesterday", "junk", "ก", "jane", "alice"] {
            XCTAssertFalse(disk.contains(gone), "\(gone) left on disk: \(disk)")
        }
        XCTAssertTrue(disk.contains("usr-2"))
    }

    func testBCR3M2PersistedQueueRewritesDroppedAndTruncatedItems() async throws {
        let allBad = try await restore([diskItem(1, ["name": "Bad-Name"]), diskItem(2, ["occurred_at": ""])])
        XCTAssertEqual(allBad.disk, "[]")
        XCTAssertTrue(allBad.sent.isEmpty)

        let truncated = try await restore([diskItem(1), diskItem(2), diskItem(3)], maxQueueSize: 2)
        XCTAssertEqual(truncated.sent.flatMap(\.events).map(\.subject.user_id), ["usr-2", "usr-3"])
        XCTAssertFalse(truncated.disk.contains("usr-1"))
    }

    func testG1C2PersistedQueueLossyDecodeAndUuidV7Validation() async throws {
        let good = "019b5a00-0000-7000-8000-000000000001"
        let (sent, disk) = try await restore([
            diskItem(1),
            NSNull(),
            "malformed",
            ["consent": "granted"],
            ["consent": "maybe", "event": diskItem(2)["event"]!],
            diskItem(3, ["props": ["nested": ["a": 1]]]),
            diskItem(4, ["event_id": good.uppercased().replacingOccurrences(of: "019B", with: "019C")]),
            diskItem(5, ["event_id": "3f2504e0-4f89-41d3-9a0c-0305e82c3301"]),
            diskItem(6, ["event_id": "019b5a00-0000-7000-c000-000000000001"]),
            diskItem(7, ["event_id": good + "\n"]),
            diskItem(8)
        ])
        XCTAssertEqual(sent.flatMap(\.events).map(\.subject.user_id), ["usr-1", "usr-8"])
        for n in 2...7 {
            XCTAssertFalse(disk.contains("usr-\(n)"), "usr-\(n) left on disk: \(disk)")
        }
        XCTAssertFalse(disk.contains("malformed"))
        XCTAssertTrue(disk.contains("usr-1") && disk.contains("usr-8"))
    }

    func testG1C3NulBoundaryAndSpanningTokenRedaction() {
        typealias Sanitizer = JoyAnalyticsSanitizer
        for (input, expected) in [
            ("acct\u{0}0812345678", "acct[redacted]"),
            ("081\u{0}2345678", "[redacted]"),
            ("Bearer tok\u{0}ensecret", "[redacted]"),
            ("081\u{0}2345678 or acct\u{0}0812345678", "[redacted] or acct[redacted]")
        ] {
            XCTAssertTrue(Sanitizer.containsPiiValue(input), expected)
            XCTAssertEqual(Sanitizer.redactPiiString(input), expected)
            XCTAssertEqual(Sanitizer.sanitizeProps(["note": .string(input)]), ["note": .string(expected)])
            XCTAssertNil(Sanitizer.sanitizeSubjectId(input))
        }
        XCTAssertFalse(Sanitizer.containsPiiValue("clean\u{0}value"))
        XCTAssertEqual(Sanitizer.redactPiiString("clean\u{0}value"), "cleanvalue")
        XCTAssertEqual(Sanitizer.sanitizeSubjectId("usr\u{0}_1"), "usr_1")
        XCTAssertEqual(Sanitizer.sanitizeSubjectId("\u{FEFF} usr_1\u{85}"), "usr_1")
        // A combining mark after the NUL must not keep it in the output
        XCTAssertEqual(
            Array(Sanitizer.redactPiiString("081\u{0}2345678 a\u{0}\u{301}").unicodeScalars),
            Array("[redacted] a\u{301}".unicodeScalars)
        )

        // A raw key is checked before its NULs go; no surviving prop means nil, not [:]
        XCTAssertTrue(Sanitizer.isForbiddenKey("acct\u{0}0812345678"))
        XCTAssertNil(Sanitizer.sanitizeProps(["acct\u{0}0812345678": .string("ok")]))
        XCTAssertEqual(
            Sanitizer.sanitizeProps(["acct\u{0}0812345678": .string("ok"), "plan": .string("pro")]),
            ["plan": .string("pro")]
        )

        for (input, expected) in [
            ("/u/acct\u{0}0812345678", "/u/acct[redacted]"),
            ("http\u{0}s://alice:pw@evil.com/x", "/x"),
            ("\u{0} https:\u{0}/\u{0}/alice:pw@evil.com/x \u{0}", "/x"),
            ("/a\u{0}b?token=secret", "/ab"),
            ("\u{0} \u{0}", nil)
        ] as [(String, String?)] {
            XCTAssertEqual(Sanitizer.sanitizePath(input), expected)
        }
    }

    func testBCR3M5CombiningMarkNeverHidesUrlDelimiters() {
        for (input, expected) in [
            ("/profile?\u{301}token=secret123", "/profile"),
            ("/profile#\u{301}frag", "/profile"),
            ("https://alice:pw@evil.com?\u{301}next=/leaked/token=secret", "/"),
            ("https://alice:pw@evil.com#\u{301}next=/leaked", "/"),
            ("https://alice:pw@evil.com/\u{301}profile", "/\u{301}profile"),
            ("https://\u{301}alice:pw@evil.com/x", "/x"),
            ("/\u{301}profile", "/\u{301}profile")
        ] {
            XCTAssertEqual(JoyAnalyticsSanitizer.sanitizePath(input), expected)
        }
    }

    func testBCR3M6TruncationThatExposesPiiIsRedactedAgain() {
        func x(_ count: Int) -> String { String(repeating: "x", count: count) }
        let value = JoyAnalyticsSanitizer.redactPiiString(x(117) + " 0812345678ext", maxLength: 128)
        XCTAssertEqual(value, x(117) + " [redacted]")
        XCTAssertFalse(JoyAnalyticsSanitizer.containsPiiValue(value))
        // The replacement is longer than the value here, so it must be capped again
        XCTAssertEqual(
            JoyAnalyticsSanitizer.redactPiiString(x(120) + " 1.2.3.4567", maxLength: 128),
            x(120) + " [redact"
        )

        let path = JoyAnalyticsSanitizer.sanitizePath("/" + x(500) + "/0812345678ext")
        XCTAssertEqual(path, "/" + x(500) + "/[redacted]")
    }

    func testG1C5SubjectIdPostTruncationRejection() {
        XCTAssertNil(JoyAnalyticsSanitizer.sanitizeSubjectId(String(repeating: "x", count: 117) + " 0812345678ext"))
        XCTAssertEqual(
            JoyAnalyticsSanitizer.sanitizeSubjectId(String(repeating: "x", count: 200)),
            String(repeating: "x", count: 128)
        )
    }

    func testR2H1M1SpansOfEveryRegexAndNulViewMergeBeforeRedaction() {
        typealias Sanitizer = JoyAnalyticsSanitizer
        for (input, expected) in [
            // The JWT match inside the token must not stop the Bearer match
            ("Bearer tok\u{0}eyJa.b.c+tailvalue", "[redacted]"),
            // One NUL bounds the number and another splits it
            ("acct\u{0}081\u{0}2345678", "acct[redacted]"),
            ("081\u{0}2345678\u{0}abc", "[redacted]abc"),
            ("acct\u{0}081\u{0}2345678\u{0}abc", "acct[redacted]abc"),
            (String(repeating: "\u{0}", count: 40) + "acct\u{0}\u{0}081\u{0}2345678", "acct[redacted]"),
            // The Thai number only matches once the +digits before it are redacted
            ("+1234567890123450812345678", "[redacted][redacted]")
        ] {
            XCTAssertTrue(Sanitizer.containsPiiValue(input), input)
            XCTAssertEqual(Sanitizer.redactPiiString(input), expected)
            XCTAssertEqual(Sanitizer.sanitizeProps(["note": .string(input)]), ["note": .string(expected)])
            XCTAssertNil(Sanitizer.sanitizeSubjectId(input), input)
            XCTAssertTrue(Sanitizer.isForbiddenKey(input), input)
        }
    }

    func testR2H2TabCrLfNeverHideSchemeAndCredentials() {
        for input in [
            "https:/\u{0}\t/alice:pw@localhost/x",
            "https:/\t/alice:pw@localhost/x",
            "ht\ttps://alice:pw@localhost/x",
            "https\r://alice:pw@localhost/x",
            "https:\n//alice:pw@localhost/x",
            "/\r\n/alice:pw@localhost/x"
        ] {
            XCTAssertEqual(JoyAnalyticsSanitizer.sanitizePath(input), "/x", input)
        }
    }

    /// Encoded size of `event` alone in an envelope whose `sent_at` has the format used for sending.
    private func envelopeBytes(_ event: AnalyticsEvent, consent: ConsentState) throws -> Int {
        try JSONEncoder().encode(AnalyticsEnvelope(
            app: "joy-ios",
            consent: consent,
            sent_at: JoyAnalyticsSanitizer.formatRFC3339(Date()),
            events: [event]
        )).count
    }

    func testR2M2RestoreSizesWithTheSendTimestampFormat() async throws {
        // `occurred_at` is shorter, then longer, than the `sent_at` used for sending
        for (stamp, slack, sent) in [
            ("2026-12-26T10:00:00Z", -1, ["usr-2"]),
            ("2026-12-26T17:00:00.000+07:00", 0, ["usr-1", "usr-2"])
        ] {
            let item = diskItem(1, ["occurred_at": stamp])
            let event = try JSONDecoder().decode(
                AnalyticsEvent.self, from: JSONSerialization.data(withJSONObject: item["event"]!)
            )
            let result = try await restore(
                [item, diskItem(2, consent: "denied", ["occurred_at": stamp])],
                maxBatchBytes: envelopeBytes(event, consent: .granted) + slack
            )
            XCTAssertEqual(result.sent.flatMap(\.events).map(\.subject.user_id), sent, stamp)
            XCTAssertEqual(result.disk.contains("usr-1"), sent.contains("usr-1"), stamp)
        }
    }

    func testR2M2OversizedDropAtConsentBoundaryKeepsDraining() async throws {
        let file = FileManager.default.temporaryDirectory
            .appendingPathComponent("joy-analytics-test-\(UUID().uuidString).json")
        defer { try? FileManager.default.removeItem(at: file) }
        let props: [String: AnalyticsPropValue] = ["plan": .string("pro")]
        let sizer = JoyAnalyticsClient(app: "joy-ios", transports: [], userId: "usr-1")
        let tracked = await sizer.track("page_view", props: props)
        let probe = try XCTUnwrap(tracked)

        let transport = RecordingTransport()
        let client = JoyAnalyticsClient(
            app: "joy-ios",
            transports: [transport],
            consent: .denied,
            userId: "usr-1",
            maxBatchBytes: try envelopeBytes(probe, consent: .denied),
            queueFileURL: file
        )
        await client.track("page_view", props: props)
        // "unknown" is one byte longer than "denied", so the queued event no longer fits
        await client.setConsent(.unknown)
        await client.setConsent(.granted)
        await client.track("cta_click")
        let queued = await client.getQueueLength()
        XCTAssertEqual(queued, 2)

        await client.flush()
        XCTAssertEqual(transport.envelopes.flatMap(\.events).map(\.name), ["cta_click"])
        let left = await client.getQueueLength()
        XCTAssertEqual(left, 0)
        XCTAssertEqual(String(decoding: try Data(contentsOf: file), as: UTF8.self), "[]")

        // With nothing after it, the dropped event must still leave the disk
        await client.setConsent(.denied)
        await client.track("page_view", props: props)
        await client.setConsent(.unknown)
        await client.flush()
        XCTAssertEqual(transport.envelopes.count, 1)
        XCTAssertEqual(String(decoding: try Data(contentsOf: file), as: UTF8.self), "[]")
    }

    func testR2L1AppNameRejectsTrailingNewline() {
        XCTAssertTrue(JoyAnalyticsSanitizer.isValidAppName("joy-portal"))
        XCTAssertFalse(JoyAnalyticsSanitizer.isValidAppName("joy-portal\n"))
    }

    func testG1C3ConcurrentFlushSingleFlightKillsM1() async {
        let transport = RecordingTransport()
        transport.onSend = { await Task.yield() }
        let client = JoyAnalyticsClient(app: "joy-ios", transports: [transport], maxBatchEvents: 1)
        var expected: [String] = []
        for name in ["page_view", "cta_click", "nav_click"] {
            await client.track(name)
            expected.append(name)
        }

        let log = DrainLog()
        // Runs while every flush still waits for the finished drain, so no resume order can hide a stale task
        await client.setOnDrainFinished {
            switch await log.next(active: await client.hasActiveFlushTask) {
            case 1:
                await client.track("late_one")
                await client.flush()
            case 2:
                // No flush here: the one that waits has to start another drain
                await client.track("late_two")
            default:
                break
            }
        }

        let done = expectation(description: "8 concurrent flushes finish")
        Task {
            await withTaskGroup(of: Void.self) { group in
                for _ in 0..<8 { group.addTask { await client.flush() } }
            }
            done.fulfill()
        }
        guard await XCTWaiter().fulfillment(of: [done], timeout: 5) == .completed else {
            // The client can be stuck, so nothing here may wait for it
            return XCTFail("concurrent flush() never finished")
        }

        XCTAssertEqual(transport.envelopes.flatMap(\.events).map(\.name), expected + ["late_one", "late_two"])
        let active = await log.active
        XCTAssertEqual(active, [false, false, false])
        let hasActiveFlushTask = await client.hasActiveFlushTask
        XCTAssertFalse(hasActiveFlushTask)
        let left = await client.getQueueLength()
        XCTAssertEqual(left, 0)
    }

    func testL1EventNameRejectsTrailingNewline() {
        // `payment_succeeded` is not server-only, so only the end anchor can reject it
        XCTAssertTrue(JoyAnalyticsSanitizer.isValidEventName("payment_succeeded"))
        for name in ["payment_succeeded\n", "checkout_completed\n"] {
            XCTAssertFalse(JoyAnalyticsSanitizer.isValidEventName(name), name)
        }
    }

    /// Sanitizes twice, because `restore()` sanitizes a stored path again. Compares scalars, not canonical equivalents.
    private func assertPath(_ input: String, _ expected: String?, file: StaticString = #filePath, line: UInt = #line) {
        func scalars(_ s: String?) -> [Unicode.Scalar]? { s.map { Array($0.unicodeScalars) } }
        let once = JoyAnalyticsSanitizer.sanitizePath(input)
        XCTAssertEqual(scalars(once), scalars(expected), input, file: file, line: line)
        XCTAssertEqual(
            scalars(JoyAnalyticsSanitizer.sanitizePath(once)), scalars(expected), "second pass of \(input)",
            file: file, line: line
        )
    }

    func testBC2PercentEncodedPiiNeverSurvivesSanitizePath() throws {
        // Every UTF-8 length decodes
        assertPath("/%41%C3%A9%E0%B8%81%F0%9F%98%80", "/A\u{E9}\u{E01}\u{1F600}")
        assertPath("/%F5%80%80%80%F4%90%80%80", "/%F5%80%80%80%F4%90%80%80")
        // A combining mark or a CR LF pair is one Character with its neighbour
        assertPath("/a%25\u{301}40b%3F\u{301}token=sample", "/a%\u{301}40b")
        assertPath("https:/%0D%0A/alice:pw@localhost/x%0D%0A", "/x")
        for input in [
            "/%FF%2B66812345678/" + String(repeating: "x", count: 600),
            "/" + String(repeating: "%20", count: 600) + "x",
            "/" + String(repeating: "x ", count: 400)
        ] {
            let once = try XCTUnwrap(JoyAnalyticsSanitizer.sanitizePath(input))
            XCTAssertLessThanOrEqual(once.unicodeScalars.count, 512)
            XCTAssertEqual(JoyAnalyticsSanitizer.sanitizePath(once), once)
        }
    }

    func testG1C1SanitizePathIdempotencyAndEncodedWhitespace() {
        let tail = String(repeating: "x", count: 520)
        assertPath("%20https://alice:pw@localhost/x", "/x")
        assertPath("%20%09%00", nil)
        assertPath("/u/jane%252540example.com", "/u/[redacted]")
        assertPath("/docs%25253Ftoken=sample", "/docs")
        assertPath("/docs%25253Ftoken=sample" + tail, "/docs")
        assertPath("/u/jane%252540example.com/" + tail, "/u/[redacted]/" + tail.prefix(498))
        assertPath("/u/jane%\u{0}40example.com", "/u/[redacted]")
        // 8 passes decode this; one more level is not decoded, so nothing of it is kept
        func escaped(_ levels: Int) -> String { "%" + String(repeating: "25", count: levels) }
        assertPath("/u/jane" + escaped(7) + "40example.com", "/u/[redacted]")
        assertPath("/u/jane" + escaped(8) + "40example.com", "/[redacted]")
        assertPath("https:" + escaped(8) + "2F/alice:pw@localhost/x", "/[redacted]")
    }

    func testBC2RestoredPathIsDecodedAndStable() async throws {
        let path = "https:%252F%252Falice:pw@localhost/u/jane%252540example.com%253Ftoken=sample"
        let first = try await restore([diskItem(1, ["path": path])])
        XCTAssertEqual(first.sent.flatMap(\.events).map(\.path), ["/u/[redacted]"])
        for secret in ["alice", "jane", "token"] {
            XCTAssertFalse(first.disk.contains(secret), first.disk)
        }
        let stored = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(first.disk.utf8)) as? [Any])
        let second = try await restore(stored)
        XCTAssertEqual(second.sent.flatMap(\.events).map(\.path), ["/u/[redacted]"])
    }

    /// 20 NUL runs, which used to use up every cut.
    private let manyNuls = String(repeating: "a\u{0}", count: 20)
    private let twentyAs = String(repeating: "a", count: 20)

    func testBC4PiiBehindMoreThan16NulRunsIsRedacted() {
        func x(_ count: Int) -> String { String(repeating: "x", count: count) }
        let emoji = String(repeating: "\u{1F600}", count: 300)
        for (input, expected) in [
            (manyNuls + "acct\u{0}081\u{0}2345678", twentyAs + "acct[redacted]"),
            (
                ["acct", "08", "12", "34", "56", "78", "z"].joined(separator: "\u{0}")
                    + String(repeating: "x\u{0}", count: 20) + "x",
                "acct[redacted]z" + x(21)
            ),
            ("acct\u{0}0\u{0}8\u{0}1\u{0}2\u{0}3\u{0}4\u{0}5\u{0}6\u{0}7\u{0}8\u{0}xyz", "acct[redacted]xyz"),
            (manyNuls + "acct\u{0}081\u{0}2345678 " + x(600), twentyAs + "acct[redacted] " + x(600)),
            // The 512 cap of a tail view falls inside a surrogate pair
            (manyNuls + "acct\u{0}081\u{0}2345678 " + emoji, twentyAs + "acct[redacted] " + emoji),
            // A token longer than the 512 cap that starts at one of the first cuts
            (
                "acct\u{0}Bearer " + String(repeating: "t", count: 600) + String(repeating: " x\u{0}", count: 20),
                "acct[redacted]" + String(repeating: " x", count: 20)
            )
        ] {
            XCTAssertTrue(JoyAnalyticsSanitizer.containsPiiValue(input), expected)
            XCTAssertEqual(JoyAnalyticsSanitizer.redactPiiString(input), expected)
            XCTAssertNil(JoyAnalyticsSanitizer.sanitizeSubjectId(input), expected)
        }
    }

    func testG1C2LateMultiSplitPhoneAfter20NulRuns() {
        for phone in ["0812345678", "081-234-5678"] {
            let input = manyNuls + (["acct"] + phone.map(String.init) + ["xyz"]).joined(separator: "\u{0}")
            XCTAssertTrue(JoyAnalyticsSanitizer.containsPiiValue(input), phone)
            XCTAssertEqual(JoyAnalyticsSanitizer.redactPiiString(input), twentyAs + "acct[redacted]xyz")
            XCTAssertNil(JoyAnalyticsSanitizer.sanitizeSubjectId(input), phone)
        }
        let block = String(repeating: "x", count: 63)
        let big = String(repeating: block + "\u{0}", count: 64)
        let elapsed = ContinuousClock().measure {
            XCTAssertEqual(JoyAnalyticsSanitizer.redactPiiString(big), String(repeating: block, count: 64))
        }
        XCTAssertLessThan(elapsed, .milliseconds(500), "4 KB with 64 NULs")
    }
}
