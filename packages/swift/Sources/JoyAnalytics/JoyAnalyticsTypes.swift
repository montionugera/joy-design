import Foundation

public enum ConsentState: String, Codable, Sendable, Equatable {
    case granted
    case denied
    case unknown
}

public enum AnalyticsPropValue: Codable, Sendable, Equatable {
    case string(String)
    case number(Double)
    case bool(Bool)

    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if let b = try? container.decode(Bool.self) {
            self = .bool(b)
        } else if let n = try? container.decode(Double.self) {
            self = .number(n)
        } else if let s = try? container.decode(String.self) {
            self = .string(s)
        } else {
            throw DecodingError.typeMismatch(
                AnalyticsPropValue.self,
                DecodingError.Context(
                    codingPath: decoder.codingPath,
                    debugDescription: "Expected scalar string, number, or boolean"
                )
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .string(let s):
            try container.encode(s)
        case .number(let n):
            try container.encode(n)
        case .bool(let b):
            try container.encode(b)
        }
    }
}

public struct UtmParams: Codable, Sendable, Equatable {
    public var source: String?
    public var medium: String?
    public var campaign: String?
    public var term: String?
    public var content: String?

    public init(
        source: String? = nil,
        medium: String? = nil,
        campaign: String? = nil,
        term: String? = nil,
        content: String? = nil
    ) {
        self.source = source
        self.medium = medium
        self.campaign = campaign
        self.term = term
        self.content = content
    }
}

public struct EventSubject: Codable, Sendable, Equatable {
    public var anon_id: String?
    public var user_id: String?

    public init(anon_id: String? = nil, user_id: String? = nil) {
        self.anon_id = anon_id
        self.user_id = user_id
    }
}

public struct AnalyticsEvent: Codable, Sendable, Equatable {
    public let event_id: String
    public let name: String
    public let occurred_at: String
    public var subject: EventSubject
    public let path: String?
    public var utm: UtmParams?
    public let props: [String: AnalyticsPropValue]?

    public init(
        event_id: String,
        name: String,
        occurred_at: String,
        subject: EventSubject,
        path: String? = nil,
        utm: UtmParams? = nil,
        props: [String: AnalyticsPropValue]? = nil
    ) {
        self.event_id = event_id
        self.name = name
        self.occurred_at = occurred_at
        self.subject = subject
        self.path = path
        self.utm = utm
        self.props = props
    }
}

public struct AnalyticsEnvelope: Codable, Sendable, Equatable {
    public let app: String
    public let consent: ConsentState
    public let sent_at: String?
    public let events: [AnalyticsEvent]

    public init(
        app: String,
        consent: ConsentState,
        sent_at: String? = nil,
        events: [AnalyticsEvent]
    ) {
        self.app = app
        self.consent = consent
        self.sent_at = sent_at
        self.events = events
    }
}

public struct TransportResult: Sendable, Equatable {
    public let ok: Bool
    public let status: Int?
    public let retryable: Bool

    public init(ok: Bool, status: Int? = nil, retryable: Bool = false) {
        self.ok = ok
        self.status = status
        self.retryable = retryable
    }
}

public protocol AnalyticsTransport: Sendable {
    func send(_ envelope: AnalyticsEnvelope) async -> TransportResult
}
