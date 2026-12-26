#if canImport(SwiftUI)
import SwiftUI

public extension View {
    func trackTap(
        _ name: String,
        props: [String: AnalyticsPropValue]? = nil,
        path: String? = nil,
        client: JoyAnalyticsClient
    ) -> some View {
        self.simultaneousGesture(
            TapGesture().onEnded {
                Task {
                    await client.track(name, props: props, path: path)
                }
            }
        )
    }

    func trackScreen(
        _ screen: String,
        props: [String: AnalyticsPropValue]? = nil,
        client: JoyAnalyticsClient
    ) -> some View {
        self.onAppear {
            Task {
                var merged = props ?? [:]
                // Same cleaning as path: a screen can be a URL carrying credentials
                merged["screen"] = JoyAnalyticsSanitizer.sanitizePath(screen).map { .string($0) }
                await client.track("screen_view", props: merged, path: screen)
            }
        }
    }
}
#endif
