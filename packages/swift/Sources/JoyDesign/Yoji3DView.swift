import os
import SwiftUI
#if canImport(RealityKit)
import RealityKit
#endif
#if canImport(SceneKit)
import SceneKit
#endif

public struct Yoji3DClipManifest: Codable, Sendable, Equatable {
    public struct Clip: Codable, Sendable, Equatable {
        public let name: String
        public let loop: Bool
        public let startFrame: Int
        public let endFrame: Int
        public let startSec: Double
        public let endSec: Double

        public var duration: TimeInterval { endSec - startSec }

        enum CodingKeys: String, CodingKey {
            case name, loop
            case startFrame = "start_frame"
            case endFrame = "end_frame"
            case startSec = "start_sec"
            case endSec = "end_sec"
        }
    }

    public let fps: Int
    public let totalFrames: Int
    public let clips: [Clip]
    public let crossfadeSec: [Double]

    enum CodingKeys: String, CodingKey {
        case fps, clips
        case totalFrames = "total_frames"
        case crossfadeSec = "crossfade_sec"
    }

    public func clip(named name: String) -> Clip? { clips.first { $0.name == name } }
    public var crossfadeDuration: TimeInterval { min(0.25, max(0.2, crossfadeSec.first ?? 0.2)) }

    public static func load() throws -> Yoji3DClipManifest { try load(from: .module) }

    public static func load(from bundle: Bundle) throws -> Yoji3DClipManifest {
        guard let url = Yoji3DResources.url(named: "yoji-fluffy-clips", withExtension: "json", in: bundle) else {
            throw CocoaError(.fileNoSuchFile)
        }
        return try JSONDecoder().decode(Yoji3DClipManifest.self, from: Data(contentsOf: url))
    }
}

public enum Yoji3DResources {
    public static var fluffyModelURL: URL? { url(named: "YojiFluffy", withExtension: "usdz") }
    public static var clipsManifestURL: URL? { url(named: "yoji-fluffy-clips", withExtension: "json") }

    static func url(named name: String, withExtension ext: String, in bundle: Bundle = .module) -> URL? {
        bundle.url(forResource: name, withExtension: ext, subdirectory: "Models")
            ?? bundle.url(forResource: name, withExtension: ext)
    }
}

public enum Yoji3DFallbackPolicy {
    public static let compactThresholdPt: CGFloat = 44

    public static func shouldUseStaticFallback(size: CGFloat, reduceMotion: Bool) -> Bool {
        reduceMotion || !size.isFinite || size <= compactThresholdPt
    }

    public static func clipName(for mood: YojiRigView.Mood) -> String {
        switch mood {
        case .idle, .sleepy, .focused: "idle_loop"
        case .thinking: "thinking_loop"
        case .cheer: "cheer_oneshot"
        case .tryAgain: "try_again_oneshot"
        }
    }
}

public struct Yoji3DView: View {
    public let mood: YojiRigView.Mood
    public let size: CGFloat
    public let interactive: Bool
    public let label: String

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var loadFailed = false
    @State private var cheerTaps = 0

    private static let log = Logger(subsystem: "JoyDesign", category: "Yoji3DView")
    private static let manifest: Yoji3DClipManifest? = {
        do { return try Yoji3DClipManifest.load() } catch {
            log.error("yoji-fluffy-clips.json did not load: \(String(describing: error), privacy: .public)")
            return nil
        }
    }()

    public init(mood: YojiRigView.Mood = .idle, size: CGFloat = 112, interactive: Bool = false, label: String = "") {
        self.mood = mood
        self.size = size
        self.interactive = interactive
        self.label = label
    }

    public var body: some View {
        if !loadFailed, !Yoji3DFallbackPolicy.shouldUseStaticFallback(size: size, reduceMotion: reduceMotion),
           let url = Yoji3DResources.fluffyModelURL, let manifest = Self.manifest,
           let live = liveView(url: url, manifest: manifest) {
            let side = min(256, size.rounded())
            live
                .frame(width: side, height: side)
                .modifier(YojiAccessibility(text: label.trimmingCharacters(in: .whitespacesAndNewlines)))
                .modifier(YojiTapGuard(interactive: interactive) { cheerTaps += 1 })
                .allowsHitTesting(interactive)
        } else {
            staticRig(interactive: interactive, label: label)
        }
    }

    private func staticRig(interactive: Bool, label: String) -> YojiRigView {
        YojiRigView(
            shape: .honey, finish: .plush, set: .fluffy, color: .honey,
            mood: mood, size: size, interactive: interactive, label: label
        )
    }

    private func fail(_ error: Error) {
        Self.log.error("Yoji3DView fell back to the static rig: \(String(describing: error), privacy: .public)")
        loadFailed = true
    }

    private func liveView(url: URL, manifest: Yoji3DClipManifest) -> AnyView? {
        let clips = Yoji3DClipContext(
            driver: Yoji3DClipDriver(manifest: manifest, mood: mood),
            cheerTaps: cheerTaps,
            placeholder: staticRig(interactive: false, label: ""),
            onFailure: fail
        )
        #if canImport(RealityKit)
        if #available(iOS 18.0, macOS 15.0, *) {
            return AnyView(Yoji3DRealityView(url: url, clips: clips))
        }
        #endif
        #if canImport(SceneKit)
        if Yoji3DSceneStage.knownUnrenderable { return nil }
        return AnyView(Yoji3DSceneKitView(url: url, clips: clips))
        #else
        return nil
        #endif
    }
}

struct Yoji3DClipContext {
    let driver: Yoji3DClipDriver
    let cheerTaps: Int
    let placeholder: YojiRigView
    let onFailure: (Error) -> Void
}

struct Yoji3DClipDriver {
    let manifest: Yoji3DClipManifest
    let mood: YojiRigView.Mood

    var moodClip: String { Yoji3DFallbackPolicy.clipName(for: mood) }

    /// Plays `name`; a one-shot then returns to the mood's clip, or to idle_loop when it was the mood's clip.
    @MainActor func run(_ name: String, play: @MainActor (Yoji3DClipManifest.Clip, TimeInterval) throws -> Void) async throws {
        guard let clip = manifest.clip(named: name) else { throw CocoaError(.coderValueNotFound) }
        try play(clip, manifest.crossfadeDuration)
        guard !clip.loop else { return }
        try await Task.sleep(for: .seconds(clip.duration))
        try await run(name == moodClip ? "idle_loop" : moodClip, play: play)
    }
}

private struct Yoji3DClipTasks: ViewModifier {
    let clips: Yoji3DClipContext
    let ready: Bool
    let play: @MainActor (Yoji3DClipManifest.Clip, TimeInterval) throws -> Void

    @State private var handledTaps = 0

    func body(content: Content) -> some View {
        content.task(id: "\(clips.driver.mood.rawValue)|\(ready)|\(clips.cheerTaps)") {
            let tapped = clips.cheerTaps > handledTaps
            handledTaps = clips.cheerTaps
            guard ready else { return }
            do {
                try await clips.driver.run(tapped ? "cheer_oneshot" : clips.driver.moodClip, play: play)
            } catch is CancellationError {
            } catch {
                clips.onFailure(error)
            }
        }
    }
}

#if canImport(RealityKit)
@available(iOS 18.0, macOS 15.0, *)
private struct Yoji3DRealityView: View {
    let url: URL
    let clips: Yoji3DClipContext

    @State private var stage: Entity?

    var body: some View {
        ZStack {
            RealityView { content in
                content.camera = .virtual
            } update: { content in
                if let stage, stage.parent == nil { content.add(stage) }
            }
            if stage == nil { clips.placeholder.accessibilityHidden(true) }
        }
        .task {
            do {
                stage = try await Self.makeStage(url: url)
            } catch is CancellationError {
            } catch {
                clips.onFailure(error)
            }
        }
        .modifier(Yoji3DClipTasks(clips: clips, ready: stage != nil) { clip, crossfade in
            guard let model = stage?.children.first(where: { !($0 is PerspectiveCamera) }),
                  let source = model.availableAnimations.first else { throw CocoaError(.featureUnsupported) }
            let slice = AnimationView(
                source: source.definition,
                repeatMode: clip.loop ? .repeat : .none,
                fillMode: clip.loop ? [] : .forwards,
                trimStart: clip.startSec,
                trimEnd: clip.endSec
            )
            model.playAnimation(try AnimationResource.generate(with: slice), transitionDuration: crossfade)
        })
    }

    @MainActor private static func makeStage(url: URL) async throws -> Entity {
        let model = try await Entity(contentsOf: url)
        let bounds = model.visualBounds(relativeTo: nil)
        let scale = 1 / max(bounds.extents.y, 0.001)
        model.scale = SIMD3(repeating: scale)
        model.position = -bounds.center * scale
        let camera = PerspectiveCamera()
        camera.camera.fieldOfViewInDegrees = 30
        camera.look(at: .zero, from: [0, 0.05, 2.2], relativeTo: nil)
        let stage = Entity()
        stage.addChild(model)
        stage.addChild(camera)
        return stage
    }
}
#endif

#if canImport(SceneKit)
@MainActor
final class Yoji3DSceneStage {
    struct Track {
        let node: SCNNode
        let key: String
        let source: SCNAnimation
    }

    let scene: SCNScene
    let camera: SCNNode
    let tracks: [Track]
    private var playingSuffix: String?

    /// Set once a load finds the bundled asset unrenderable, so later views skip re-parsing it.
    static var knownUnrenderable = false

    init(scene: SCNScene) throws {
        guard !Self.hasUnrenderableDeformer(scene) else {
            Self.knownUnrenderable = true
            throw CocoaError(.featureUnsupported)
        }
        self.scene = scene
        var tracks: [Track] = []
        scene.rootNode.enumerateHierarchy { node, _ in
            for key in node.animationKeys {
                if let player = node.animationPlayer(forKey: key) { tracks.append(Track(node: node, key: key, source: player.animation)) }
            }
            node.removeAllAnimations()
        }
        self.tracks = tracks

        let (lo, hi) = scene.rootNode.boundingBox
        let low = SIMD3<Float>(lo), high = SIMD3<Float>(hi)
        let center = (low + high) / 2
        let height = max(high.y - low.y, 0.001)
        let lens = SCNCamera()
        lens.fieldOfView = 30
        lens.automaticallyAdjustsZRange = true
        camera = SCNNode()
        camera.camera = lens
        camera.simdPosition = center + SIMD3(0, height * 0.05, height * 2.2)
        camera.simdLook(at: center)
        scene.rootNode.addChildNode(camera)

        let rig: [(SCNLight.LightType, CGFloat, CGFloat, SIMD3<Float>)] = [
            (.directional, 5200, 800, [1, 1.5, 2]),
            (.directional, 6500, 300, [-1.5, 0.5, 1.5]),
            (.directional, 4500, 500, [0, 1.5, -2]),
            (.ambient, 6000, 250, .zero),
        ]
        for (type, kelvin, intensity, direction) in rig {
            let light = SCNLight()
            light.type = type
            light.temperature = kelvin
            light.intensity = intensity
            let node = SCNNode()
            node.light = light
            node.simdPosition = center + direction * height
            node.simdLook(at: center)
            scene.rootNode.addChildNode(node)
        }
    }

    /// SceneKit's GPU skinner/morpher draws nothing when vertex streams disagree in length (face-varying UVs in the USDZ).
    static func hasUnrenderableDeformer(_ scene: SCNScene) -> Bool {
        var broken = false
        scene.rootNode.enumerateHierarchy { node, stop in
            guard node.skinner != nil || node.morpher != nil, let sources = node.geometry?.sources else { return }
            broken = Set(sources.map(\.vectorCount)).count > 1
            stop.pointee = ObjCBool(broken)
        }
        return broken
    }

    func play(_ clip: Yoji3DClipManifest.Clip, crossfade: TimeInterval) throws {
        guard !tracks.isEmpty else { throw CocoaError(.featureUnsupported) }
        let suffix = "|\(clip.name)|\(UUID().uuidString)"
        for track in tracks {
            let timeline = CAAnimation(scnAnimation: track.source)
            timeline.timeOffset = clip.startSec
            timeline.repeatCount = 1
            let slice = CAAnimationGroup()
            slice.animations = [timeline]
            slice.duration = clip.duration
            slice.repeatCount = clip.loop ? .infinity : 1
            slice.fillMode = .forwards
            slice.isRemovedOnCompletion = false
            let animation = SCNAnimation(caAnimation: slice)
            animation.usesSceneTimeBase = false
            animation.blendInDuration = crossfade
            if let playingSuffix { track.node.removeAnimation(forKey: track.key + playingSuffix, blendOutDuration: crossfade) }
            track.node.addAnimation(animation, forKey: track.key + suffix)
        }
        playingSuffix = suffix
    }
}

private struct Yoji3DSceneKitView: View {
    let url: URL
    let clips: Yoji3DClipContext

    @State private var stage: Yoji3DSceneStage?

    var body: some View {
        Group {
            if let stage { Yoji3DSCNView(stage: stage) } else { clips.placeholder.accessibilityHidden(true) }
        }
        .task {
            do {
                let scene = try await Task.detached { try SCNScene(url: url) }.value
                stage = try Yoji3DSceneStage(scene: scene)
            } catch is CancellationError {
            } catch {
                clips.onFailure(error)
            }
        }
        .modifier(Yoji3DClipTasks(clips: clips, ready: stage != nil) { clip, crossfade in
            try stage?.play(clip, crossfade: crossfade)
        })
    }
}

#if os(macOS)
private typealias PlatformViewRepresentable = NSViewRepresentable
#else
private typealias PlatformViewRepresentable = UIViewRepresentable
#endif

private struct Yoji3DSCNView: PlatformViewRepresentable {
    let stage: Yoji3DSceneStage

    @MainActor private func makeSCNView() -> SCNView {
        let view = SCNView()
        view.scene = stage.scene
        view.pointOfView = stage.camera
        view.backgroundColor = .clear
        view.allowsCameraControl = false
        view.autoenablesDefaultLighting = false
        view.antialiasingMode = .multisampling4X
        view.isPlaying = true
        view.loops = true
        return view
    }

    #if os(macOS)
    func makeNSView(context: Context) -> SCNView { makeSCNView() }
    func updateNSView(_ view: SCNView, context: Context) {}
    #else
    func makeUIView(context: Context) -> SCNView { makeSCNView() }
    func updateUIView(_ view: SCNView, context: Context) {}
    #endif
}
#endif
