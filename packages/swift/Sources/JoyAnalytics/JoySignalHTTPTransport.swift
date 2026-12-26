import Foundation

public final class JoySignalHTTPTransport: AnalyticsTransport, Sendable {
    public let endpoint: URL
    private let signalKey: String
    private let session: URLSession

    public init(
        endpoint: URL,
        signalKey: String,
        configuration: URLSessionConfiguration = .ephemeral
    ) {
        self.endpoint = endpoint
        self.signalKey = signalKey
        self.session = URLSession(configuration: configuration)
    }

    public func send(_ envelope: AnalyticsEnvelope) async -> TransportResult {
        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(signalKey, forHTTPHeaderField: "X-Signal-Key")
        // Intentionally never sets a spoofed Origin header.

        let encoder = JSONEncoder()
        guard let body = try? encoder.encode(envelope) else {
            return TransportResult(ok: false, status: nil, retryable: false)
        }
        request.httpBody = body

        do {
            let (_, response) = try await session.data(for: request)
            guard let http = response as? HTTPURLResponse else {
                return TransportResult(ok: false, status: nil, retryable: true)
            }
            let status = http.statusCode
            if (200...299).contains(status) {
                return TransportResult(ok: true, status: status, retryable: false)
            }
            if status == 429 || status >= 500 {
                return TransportResult(ok: false, status: status, retryable: true)
            }
            return TransportResult(ok: false, status: status, retryable: false)
        } catch {
            return TransportResult(ok: false, status: nil, retryable: true)
        }
    }
}
