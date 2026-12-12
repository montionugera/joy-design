import ImageIO
import os
import SwiftUI
#if canImport(RealityKit)
import RealityKit
#endif
#if canImport(MetalKit)
@preconcurrency import MetalKit
@preconcurrency import QuartzCore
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

    /// The crowned 384 px Fluffy Yoji picture shown for `mood` when the live 3D view is not.
    public static func staticImageURL(for mood: YojiRigView.Mood) -> URL? {
        let name = switch mood {
        case .idle, .sleepy, .focused: "idle"
        case .thinking: "thinking"
        case .cheer: "cheer"
        case .tryAgain: "try-again"
        }
        return url(named: "yoji-fluffy-static-\(name)", withExtension: "png")
    }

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
    /// False on screens that would rather show nothing than a still picture until the live Yoji's first played frame.
    public let showsLoadingPlaceholder: Bool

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
        self.init(mood: mood, size: size, interactive: interactive, label: label, showsLoadingPlaceholder: true)
    }

    public init(
        mood: YojiRigView.Mood = .idle, size: CGFloat = 112, interactive: Bool = false, label: String = "",
        showsLoadingPlaceholder: Bool
    ) {
        self.mood = mood
        self.size = size
        self.interactive = interactive
        self.label = label
        self.showsLoadingPlaceholder = showsLoadingPlaceholder
    }

    /// Warms the shared RealityKit model so a later view reaches its first played frame sooner. Callers skip it under
    /// Reduce Motion; where only SceneKit draws Yoji it does nothing.
    @MainActor public static func preload() async throws {
        #if canImport(RealityKit) && canImport(MetalKit)
        if #available(iOS 18.0, macOS 15.0, *) {
            guard let url = Yoji3DResources.fluffyModelURL else { throw CocoaError(.fileNoSuchFile) }
            _ = try await Yoji3DModelCache.shared.prototype(for: url)
        }
        #endif
    }

    public var body: some View {
        content.transaction(value: loadFailed) {
            $0.animation = nil
            $0.disablesAnimations = true
        }
    }

    @ViewBuilder private var content: some View {
        if !loadFailed, !Yoji3DFallbackPolicy.shouldUseStaticFallback(size: size, reduceMotion: reduceMotion),
           let url = Yoji3DResources.fluffyModelURL, let manifest = Self.manifest,
           let live = liveView(url: url, manifest: manifest) {
            let side = min(256, size.rounded())
            live
                .frame(width: side, height: side)
                .modifier(YojiAccessibility(text: label.trimmingCharacters(in: .whitespacesAndNewlines)))
                .contentShape(Rectangle())
                .modifier(YojiTapGuard(interactive: interactive) { cheerTaps += 1 })
                .allowsHitTesting(interactive)
                .transition(.identity)
        } else {
            // A parent's animated remount or fallback swaps Yoji at once: a fade would show two Yojis, or a faint one.
            Yoji3DStaticView(mood: mood, size: size, interactive: interactive, label: label).transition(.identity)
        }
    }

    private func fail(_ error: Error) {
        guard !loadFailed else { return }
        Self.log.error("Yoji3DView fell back to the static rig: \(String(describing: error), privacy: .public)")
        loadFailed = true
    }

    private func liveView(url: URL, manifest: Yoji3DClipManifest) -> AnyView? {
        let clips = Yoji3DClipContext(
            driver: Yoji3DClipDriver(manifest: manifest, mood: mood),
            cheerTaps: cheerTaps,
            placeholder: Yoji3DStaticView(mood: mood, size: size, interactive: false, label: ""),
            showsPlaceholder: showsLoadingPlaceholder,
            onFailure: fail
        )
        #if canImport(RealityKit) && canImport(MetalKit)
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
    let placeholder: Yoji3DStaticView
    let showsPlaceholder: Bool
    let onFailure: (Error) -> Void

    /// The picture the live container shows until the reveal: none when the screen opted out of a loading picture.
    @MainActor var containerPicture: CGImage? {
        showsPlaceholder ? Yoji3DStaticView.picture(for: placeholder.mood, size: placeholder.size) : nil
    }
    var pictureSide: CGFloat { YojiRigView.resolvedSize(placeholder.size) }
}

/// Crowned Fluffy Yoji picture for the static fallback and the live view's loading placeholder, so both show one mascot.
struct Yoji3DStaticView: View {
    let mood: YojiRigView.Mood
    let size: CGFloat
    let interactive: Bool
    let label: String

    static let cheerSeconds: TimeInterval = 1.4

    private static let log = Logger(subsystem: "JoyDesign", category: "Yoji3DStaticView")
    /// A missing picture is cached as nil too, so it is decoded and logged once.
    @MainActor static var images: [YojiRigView.Mood: CGImage?] = [:]
    @MainActor private static var rigPictures: [String: CGImage] = [:]

    @State private var cheerTaps = 0
    @State private var cheering = false

    @MainActor static func image(for mood: YojiRigView.Mood) -> CGImage? {
        if let cached = images[mood] { return cached }
        let url = Yoji3DResources.staticImageURL(for: mood)
        let image = url.flatMap { CGImageSourceCreateWithURL($0 as CFURL, nil) }.flatMap { CGImageSourceCreateImageAtIndex($0, 0, nil) }
        if image == nil {
            log.error("Static Yoji picture for \(mood.rawValue, privacy: .public) did not load; drawing the 2D rig")
        }
        images[mood] = image
        return image
    }

    /// The bundled picture, or the 2D rig drawn to an image when it is missing, so the live container always swaps
    /// layers in one transaction instead of waiting on a SwiftUI placeholder.
    @MainActor static func picture(for mood: YojiRigView.Mood, size: CGFloat) -> CGImage? {
        if let image = image(for: mood) { return image }
        let side = YojiRigView.resolvedSize(size)
        let key = "\(mood.rawValue)|\(side)"
        if let drawn = rigPictures[key] { return drawn }
        let renderer = ImageRenderer(content: YojiRigView(
            shape: .honey, finish: .plush, set: .fluffy, palette: .cozy, color: .honey, mood: mood, size: side
        ))
        renderer.scale = 3
        let drawn = renderer.cgImage
        rigPictures[key] = drawn
        return drawn
    }

    var body: some View {
        if let image = Self.image(for: cheering ? .cheer : mood) {
            let side = YojiRigView.resolvedSize(size)
            Image(decorative: image, scale: 1)
                .resizable()
                .interpolation(.high)
                .frame(width: side, height: side)
                .modifier(YojiAccessibility(text: label.trimmingCharacters(in: .whitespacesAndNewlines)))
                .modifier(YojiTapGuard(interactive: interactive) { cheerTaps += 1 })
                .allowsHitTesting(interactive)
                .task(id: cheerTaps) {
                    guard cheerTaps > 0 else { return }
                    cheering = true
                    do { try await Task.sleep(for: .seconds(Self.cheerSeconds)) } catch { return }
                    cheering = false
                }
        } else {
            YojiRigView(
                shape: .honey, finish: .plush, set: .fluffy, palette: .cozy, color: .honey,
                mood: mood, size: size, interactive: interactive, label: label
            )
        }
    }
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
    /// False once the mount fell back, so a clip error after the deadline never fails a second time.
    let isCurrent: @MainActor () -> Bool
    let play: @MainActor (Yoji3DClipManifest.Clip, TimeInterval) throws -> Void

    @State private var handledTaps = 0

    func body(content: Content) -> some View {
        content.task(id: "\(clips.driver.mood.rawValue)|\(ready)|\(clips.cheerTaps)") {
            guard ready, isCurrent() else { return }
            let tapped = clips.cheerTaps > handledTaps
            handledTaps = clips.cheerTaps
            do {
                try await clips.driver.run(tapped ? "cheer_oneshot" : clips.driver.moodClip, play: play)
            } catch is CancellationError {
            } catch {
                guard !Task.isCancelled, isCurrent() else { return }
                clips.onFailure(error)
            }
        }
    }
}

#if canImport(RealityKit)
/// Loads each model URL once, sharing the in-flight load between views; views clone the prototype.
@available(iOS 18.0, macOS 15.0, *)
@MainActor final class Yoji3DModelCache {
    /// Replaced only by tests and the isolated simulator harness.
    static var shared = Yoji3DModelCache()

    private let load: @MainActor (URL) async throws -> Entity
    private var loads: [URL: (id: UUID, task: Task<Entity, Error>)] = [:]

    init(load: @escaping @MainActor (URL) async throws -> Entity = { try await Entity(contentsOf: $0) }) {
        self.load = load
    }

    var inFlightCount: Int { loads.count }

    /// One load per URL serves every caller. A failed load clears only its own entry, so the next call retries; a
    /// cancelled caller stops waiting at once without cancelling the load the others still wait on.
    func prototype(for url: URL) async throws -> Entity {
        let loading: Task<Entity, Error>
        if let entry = loads[url] {
            loading = entry.task
        } else {
            let id = UUID()
            let load = load
            loading = Task { @MainActor [weak self] in
                do {
                    return try await load(url)
                } catch {
                    if self?.loads[url]?.id == id { self?.loads[url] = nil }
                    throw error
                }
            }
            loads[url] = (id, loading)
        }
        let waiter = Yoji3DLoadWaiter()
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                waiter.attach(continuation)
                Task { @MainActor in waiter.finish(await loading.result) }
            }
        } onCancel: {
            waiter.finish(.failure(CancellationError()))
        }
    }
}

/// Resumes its continuation once, with the load's result or the caller's cancellation, whichever comes first.
private final class Yoji3DLoadWaiter: @unchecked Sendable {
    private let lock = NSLock()
    private var continuation: CheckedContinuation<Entity, Error>?
    private var result: Result<Entity, Error>?

    func attach(_ continuation: CheckedContinuation<Entity, Error>) {
        lock.lock()
        if let result {
            lock.unlock()
            continuation.resume(with: result)
            return
        }
        self.continuation = continuation
        lock.unlock()
    }

    func finish(_ result: Result<Entity, Error>) {
        lock.lock()
        guard self.result == nil else { lock.unlock(); return }
        self.result = result
        let continuation = self.continuation
        self.continuation = nil
        lock.unlock()
        continuation?.resume(with: result)
    }
}

/// The model sits next to the camera and 4 studio lights, so it is held by name rather than found among root's children.
@available(iOS 18.0, macOS 15.0, *)
@MainActor struct Yoji3DRealityStage {
    struct StudioLight {
        let intensity: Float
        let color: DirectionalLightComponent.Color
        let position: SIMD3<Float>
        let target: SIMD3<Float>
    }

    /// Warm key, fill, rim and bounce at ~8,740 lux: tinted lights keep the bright honey fur out of ACES's white shoulder.
    /// `RealityRenderer` has no default image-based light, so the amber bottom bounce stands in for the missing fill.
    static let studioLights = [
        StudioLight(intensity: 3864, color: .init(red: 1.00, green: 0.97, blue: 0.89, alpha: 1), position: [1.9, 2.5, 2.7], target: [0, -0.05, 0]),
        StudioLight(intensity: 1702, color: .init(red: 1.00, green: 0.85, blue: 0.56, alpha: 1), position: [-2.3, 0.35, 1.9], target: .zero),
        StudioLight(intensity: 2208, color: .init(red: 1.00, green: 0.96, blue: 0.80, alpha: 1), position: [-0.4, 2.3, -2.5], target: [0, 0.18, 0]),
        StudioLight(intensity: 966, color: .init(red: 1.00, green: 0.76, blue: 0.38, alpha: 1), position: [0.0, -2.1, 1.6], target: [0, 0.05, 0]),
    ]

    static let plushTint = PhysicallyBasedMaterial.Color(red: 1.0, green: 0.97, blue: 0.86, alpha: 1.0)
    /// The brief's (1.0, 0.90, 0.62) sheen halved in sRGB (about a quarter in linear light): at full strength
    /// RealityKit's sheen lobe smothers the base layer into olive-brown fur (midtone saturation 0.69, value 0.47).
    static let plushSheenTint = PhysicallyBasedMaterial.Color(red: 0.50, green: 0.45, blue: 0.31, alpha: 1.0)

    /// The USDZ ships a sheen-less body and a matte eye. The body's tint and roughness scale change so its albedo and
    /// roughness maps survive; the eye's untextured scalars are replaced outright.
    static func upgraded(_ material: any RealityKit.Material) -> any RealityKit.Material {
        guard var pbr = material as? PhysicallyBasedMaterial else { return material }
        switch pbr.name {
        case "mat_yoji_plush_body":
            pbr.baseColor.tint = plushTint
            pbr.roughness.scale = 0.88
            pbr.metallic = 0.0
            pbr.sheen = .init(tint: plushSheenTint)
        case "mat_yoji_eye_gloss":
            pbr.roughness = 0.08
            pbr.clearcoat = 1.0
            pbr.clearcoatRoughness = 0.04
            pbr.specular = 0.85
        default:
            return material
        }
        return pbr
    }

    static func upgradeMaterials(in entity: Entity) {
        if var component = entity.components[ModelComponent.self] {
            component.materials = component.materials.map(upgraded)
            entity.components.set(component)
        }
        entity.children.forEach(upgradeMaterials)
    }

    let root: Entity
    let model: Entity
    let camera: PerspectiveCamera

    init(prototype: Entity) {
        model = prototype.clone(recursive: true)
        Self.upgradeMaterials(in: model)
        let bounds = model.visualBounds(relativeTo: nil)
        let scale = 1 / max(bounds.extents.y, 0.001)
        model.scale = SIMD3(repeating: scale)
        model.position = -bounds.center * scale
        camera = PerspectiveCamera()
        camera.camera.fieldOfViewInDegrees = 30
        camera.look(at: .zero, from: [0, 0.05, 2.2], relativeTo: nil)
        root = Entity()
        root.addChild(model)
        root.addChild(camera)
        for spec in Self.studioLights {
            let light = DirectionalLight()
            light.light.color = spec.color
            light.light.intensity = spec.intensity
            light.look(at: spec.target, from: spec.position, relativeTo: nil)
            root.addChild(light)
        }
    }

    /// `availableAnimations[0]` and `[1]` alias the same root timeline, so only the first is sliced; playing before
    /// the root joins a scene never starts, so that throws.
    @discardableResult
    func play(_ clip: Yoji3DClipManifest.Clip, crossfade: TimeInterval) throws -> AnimationPlaybackController {
        guard root.scene != nil, let source = model.availableAnimations.first else { throw CocoaError(.featureUnsupported) }
        let slice = AnimationView(
            source: source.definition,
            repeatMode: clip.loop ? .repeat : .none,
            fillMode: clip.loop ? [] : .forwards,
            trimStart: clip.startSec,
            trimEnd: clip.endSec
        )
        return model.playAnimation(try AnimationResource.generate(with: slice), transitionDuration: crossfade)
    }
}

#endif

#if os(macOS)
private typealias PlatformViewRepresentable = NSViewRepresentable
#else
private typealias PlatformViewRepresentable = UIViewRepresentable
#endif

#if os(macOS)
typealias Yoji3DPlatformView = NSView
#else
typealias Yoji3DPlatformView = UIView
#endif

/// One 5 s budget per mounted view, from the start of the load to the first played frame on screen. Starting it again
/// (a host or stage arriving) never restarts the clock.
@MainActor final class Yoji3DMountDeadline {
    nonisolated static let firstFrame: Duration = .seconds(5)

    let duration: Duration
    private var task: Task<Void, Never>?
    private(set) var hasExpired = false

    /// Shortened only by tests.
    static var defaultDuration: Duration = firstFrame

    init(duration: Duration? = nil) {
        self.duration = duration ?? Self.defaultDuration
    }

    /// Advances on every start and cancel, so a timer or a load from an earlier appearance changes nothing.
    private(set) var generation = 0

    /// Does nothing while a deadline is already running or after it expired.
    func start(onExpire: @escaping @MainActor () -> Void) {
        guard task == nil, !hasExpired else { return }
        generation += 1
        let generation = generation, duration = duration
        task = Task { @MainActor [weak self] in
            do { try await Task.sleep(for: duration) } catch { return }
            guard let self, generation == self.generation, !Task.isCancelled, !self.hasExpired else { return }
            self.hasExpired = true
            self.task = nil
            onExpire()
        }
    }

    /// On disappear or reveal: a later appearance that is still unrevealed starts a fresh deadline.
    func cancel() {
        task?.cancel()
        task = nil
        generation += 1
    }

    /// A load or clip result counts only for the appearance that started it, before the deadline.
    func accepts(_ generation: Int) -> Bool {
        !hasExpired && !Task.isCancelled && generation == self.generation
    }
}

/// Holds the static picture as a layer next to the live view, so the handoff flips both in one transaction.
final class Yoji3DLiveContainer: Yoji3DPlatformView {
    let live: Yoji3DPlatformView
    let picture = CALayer()
    var pictureSide: CGFloat = 0

    init(live: Yoji3DPlatformView) {
        self.live = live
        super.init(frame: .zero)
        #if os(macOS)
        wantsLayer = true
        layer?.isOpaque = false
        #else
        isOpaque = false
        backgroundColor = .clear
        #endif
        addSubview(live)
        Self.setRevealed(false, on: live)
        picture.contentsGravity = .resizeAspect
        picture.minificationFilter = .trilinear
        #if os(macOS)
        layer?.addSublayer(picture)
        #else
        layer.addSublayer(picture)
        #endif
    }

    @available(*, unavailable) required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }

    /// Sets the live layer's opacity with implicit layer actions disabled: invisible, not hidden or paused, so the
    /// renderer keeps drawing until its first played frame.
    static func setRevealed(_ revealed: Bool, on view: Yoji3DPlatformView) {
        #if os(macOS)
        let layer = view.layer
        #else
        let layer: CALayer? = view.layer
        #endif
        let opacity: Float = revealed ? 1 : 0
        guard let layer, layer.opacity != opacity else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        layer.opacity = opacity
        CATransaction.commit()
    }

    func show(_ image: CGImage?, side: CGFloat) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        picture.contents = image
        pictureSide = side
        place()
        CATransaction.commit()
    }

    private(set) var isRevealed = false

    func reveal() {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        picture.isHidden = true
        Self.setRevealed(true, on: live)
        CATransaction.commit()
        isRevealed = true
    }

    private func place() {
        live.frame = bounds
        let side = pictureSide > 0 ? pictureSide : min(bounds.width, bounds.height)
        picture.frame = CGRect(x: bounds.midX - side / 2, y: bounds.midY - side / 2, width: side, height: side)
    }

    #if os(macOS)
    override func layout() {
        super.layout()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        place()
        CATransaction.commit()
    }
    #else
    override func layoutSubviews() {
        super.layoutSubviews()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        place()
        CATransaction.commit()
    }
    #endif
}

#if canImport(RealityKit) && canImport(MetalKit)
/// Each view draws its own `RealityRenderer` into an `MTKView`: co-mounted `RealityView`s starve every view but the first.
@available(iOS 18.0, macOS 15.0, *)
/// The view reads `hasRenderedFirstFrame` from here rather than handing in a closure over its `@State`, which held the host
/// and leaked a renderer per mount.
@Observable @MainActor final class Yoji3DRealityHost: NSObject, MTKViewDelegate {
    let device: MTLDevice
    let renderer: RealityRenderer
    let stage: Yoji3DRealityStage
    /// The mount whose played frames are on screen; observed, so the reveal reaches SwiftUI as one state change.
    private(set) var revealedGeneration = 0
    /// True only for the current mount, so a remount shows the placeholder without writing state inside `makeView()`.
    var hasRenderedFirstFrame: Bool { revealedGeneration != 0 && revealedGeneration == mountGeneration }
    @ObservationIgnored var hasPlayed = false
    /// Bumped on every clip play, so only frames drawn in the current pose count toward the reveal.
    @ObservationIgnored private(set) var poseGeneration = 0
    @ObservationIgnored private(set) var framesScheduled = 0
    /// Bumped per mounted `MTKView`, so Metal callbacks from an older mount change nothing.
    @ObservationIgnored private(set) var mountGeneration = 0

    private let onFailure: @MainActor (Error) -> Void
    @ObservationIgnored private var inFlight = false
    @ObservationIgnored private var drawsWhileInFlight = 0
    @ObservationIgnored private(set) var isStopped = false
    @ObservationIgnored private var playedFramesCompleted = 0
    @ObservationIgnored private weak var currentView: MTKView?
    @ObservationIgnored private var lastDraw: CFTimeInterval?
    @ObservationIgnored private var lifecycleObservers: [NSObjectProtocol] = []

    static let deltaTimeRange: ClosedRange<TimeInterval> = (1.0 / 120)...0.1
    /// About 2 s at 30 fps with one frame never completing: the GPU is stuck, so fall back rather than freeze.
    static let stalledDrawLimit = 60
    private static let log = Logger(subsystem: "JoyDesign", category: "Yoji3DRealityHost")

    init(device: MTLDevice, renderer: RealityRenderer, stage: Yoji3DRealityStage, onFailure: @escaping @MainActor (Error) -> Void) {
        self.device = device
        self.renderer = renderer
        self.stage = stage
        self.onFailure = onFailure
        Self.created += 1
        renderer.entities.append(stage.root)
        renderer.activeCamera = stage.camera
    }

    func makeView() -> MTKView {
        removeLifecycleObservers()
        mountGeneration += 1
        isStopped = false
        lastDraw = nil
        inFlight = false
        drawsWhileInFlight = 0
        playedFramesCompleted = 0
        let view = MTKView(frame: .zero, device: device)
        currentView = view
        view.colorPixelFormat = .bgra8Unorm_srgb
        view.clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
        view.framebufferOnly = false
        view.preferredFramesPerSecond = 30
        #if os(macOS)
        view.wantsLayer = true
        view.layer?.isOpaque = false
        #else
        view.isOpaque = false
        view.backgroundColor = .clear
        view.layer.isOpaque = false
        pauseInBackground(view)
        #endif
        Yoji3DLiveContainer.setRevealed(false, on: view)
        view.delegate = self
        return view
    }

    /// Plays without a crossfade until the reveal, and restarts the count of played frames, so the first frame on
    /// screen is already in the current pose (an early cheer included).
    func play(_ clip: Yoji3DClipManifest.Clip, crossfade: TimeInterval) throws {
        try stage.play(clip, crossfade: hasRenderedFirstFrame ? crossfade : 0)
        advancePose()
    }

    func advancePose() {
        hasPlayed = true
        poseGeneration += 1
        if !hasRenderedFirstFrame { playedFramesCompleted = 0 }
    }

    /// Frames rendered after the first clip play that the GPU finished on this mount. The second one completing means
    /// the first was already presented, so the layer can only hold played frames: the iOS Simulator SDK has no
    /// `addPresentedHandler` to say so directly.
    static var playedFramesBeforeReveal = 2
    /// Hosts allocated, read by tests to prove a reappearing view keeps its attached host.
    @ObservationIgnored static var created = 0

    /// `pose` is the pose generation the frame was drawn in, 0 before any clip played.
    func frameCompleted(generation: Int, pose: Int) {
        guard generation == mountGeneration else { return }
        inFlight = false
        guard pose != 0, pose == poseGeneration else { return }
        playedFramesCompleted += 1
        if playedFramesCompleted >= Self.playedFramesBeforeReveal { revealLiveLayer(generation: generation) }
    }

    /// Swaps the static picture for the live layer in one Core Animation transaction: a SwiftUI state change commits
    /// a frame apart from the layer, which showed both Yojis for a frame.
    func revealLiveLayer(generation: Int) {
        guard generation == mountGeneration, !isStopped, !hasRenderedFirstFrame, let view = currentView else { return }
        if let container = view.superview as? Yoji3DLiveContainer {
            container.reveal()
        } else {
            Yoji3DLiveContainer.setRevealed(true, on: view)
        }
        revealedGeneration = generation
        Self.log.info("Yoji3DView revealed its live layer (mount \(generation), frames \(self.framesScheduled))")
    }

    /// No played frame on screen by the deadline: stop and fall back to one static Yoji rather than freeze.
    func firstFrameDeadlineExpired() {
        guard !hasRenderedFirstFrame, !isStopped else { return }
        Self.log.error("Yoji3DView presented no played frame in time (played: \(self.hasPlayed), frames: \(self.framesScheduled)); falling back")
        fail(currentView, CocoaError(.featureUnsupported))
    }

    #if !os(macOS)
    /// iOS kills GPU work from the background. `scenePhase` reads `.background` in UIKit- and AppKit-hosted
    /// SwiftUI, which would freeze those views, so the app's own lifecycle drives the pause.
    private func pauseInBackground(_ view: MTKView) {
        let center = NotificationCenter.default
        for (name, paused) in [(UIApplication.didEnterBackgroundNotification, true), (UIApplication.willEnterForegroundNotification, false)] {
            lifecycleObservers.append(center.addObserver(forName: name, object: nil, queue: .main) { [weak self, weak view] _ in
                MainActor.assumeIsolated {
                    guard let self, !self.isStopped else { return }
                    self.lastDraw = nil
                    view?.isPaused = paused
                }
            })
        }
    }
    #endif

    /// Ignores a view SwiftUI already replaced, so dismantling the old one cannot stop the new one.
    func teardown(_ view: MTKView) {
        guard view === currentView else { return }
        isStopped = true
        removeLifecycleObservers()
    }

    private func removeLifecycleObservers() {
        lifecycleObservers.forEach(NotificationCenter.default.removeObserver)
        lifecycleObservers = []
    }

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}

    func draw(in view: MTKView) {
        guard !isStopped else { return }
        #if !os(macOS)
        // Covers a view mounted while the app is already in the background, before any lifecycle notification.
        if view.window?.windowScene?.activationState == .background { return }
        #endif
        guard !inFlight else {
            drawsWhileInFlight += 1
            if drawsWhileInFlight == Self.stalledDrawLimit {
                Self.log.error("Yoji3DView frame never completed after \(Self.stalledDrawLimit) draws; falling back")
                fail(view, CocoaError(.featureUnsupported))
            }
            return
        }
        let now = CACurrentMediaTime()
        let elapsed = lastDraw.map { now - $0 } ?? Self.deltaTimeRange.lowerBound
        guard view.drawableSize.width > 0, view.drawableSize.height > 0, let drawable = view.currentDrawable else { return }
        lastDraw = now
        let pose = hasPlayed ? poseGeneration : 0
        let generation = mountGeneration
        inFlight = true
        drawsWhileInFlight = 0
        do {
            let output = try RealityRenderer.CameraOutput(.singleProjection(colorTexture: drawable.texture))
            try renderer.updateAndRender(
                deltaTime: min(max(elapsed, Self.deltaTimeRange.lowerBound), Self.deltaTimeRange.upperBound),
                cameraOutput: output,
                whenScheduled: { _ in drawable.present() },
                onComplete: { [weak self] _ in
                    Task { @MainActor in self?.frameCompleted(generation: generation, pose: pose) }
                }
            )
            framesScheduled += 1
        } catch {
            fail(view, error)
        }
    }

    private func fail(_ view: MTKView?, _ error: Error) {
        inFlight = false
        isStopped = true
        view?.isPaused = true
        onFailure(error)
    }
}

@available(iOS 18.0, macOS 15.0, *)
private struct Yoji3DMetalView: PlatformViewRepresentable {
    let host: Yoji3DRealityHost
    let picture: CGImage?
    let pictureSide: CGFloat

    func makeCoordinator() -> Yoji3DRealityHost { host }

    private func make(_ coordinator: Yoji3DRealityHost) -> Yoji3DLiveContainer {
        let container = Yoji3DLiveContainer(live: coordinator.makeView())
        container.show(picture, side: pictureSide)
        return container
    }

    private func update(_ container: Yoji3DLiveContainer) {
        if !container.isRevealed { container.show(picture, side: pictureSide) }
    }

    private static func dismantle(_ container: Yoji3DLiveContainer, _ coordinator: Yoji3DRealityHost) {
        guard let metal = container.live as? MTKView else { return }
        metal.isPaused = true
        metal.delegate = nil
        coordinator.teardown(metal)
    }

    #if os(macOS)
    func makeNSView(context: Context) -> Yoji3DLiveContainer { make(context.coordinator) }
    func updateNSView(_ view: Yoji3DLiveContainer, context: Context) { update(view) }
    static func dismantleNSView(_ view: Yoji3DLiveContainer, coordinator: Yoji3DRealityHost) { dismantle(view, coordinator) }
    #else
    func makeUIView(context: Context) -> Yoji3DLiveContainer { make(context.coordinator) }
    func updateUIView(_ view: Yoji3DLiveContainer, context: Context) { update(view) }
    static func dismantleUIView(_ view: Yoji3DLiveContainer, coordinator: Yoji3DRealityHost) { dismantle(view, coordinator) }
    #endif
}

@available(iOS 18.0, macOS 15.0, *)
struct Yoji3DRealityView: View {
    let url: URL
    let clips: Yoji3DClipContext

    @State private var host: Yoji3DRealityHost?
    @State private var deadline = Yoji3DMountDeadline()

    private static let log = Logger(subsystem: "JoyDesign", category: "Yoji3DRealityView")

    var body: some View {
        ZStack {
            Color.clear
            if let host {
                Yoji3DMetalView(host: host, picture: clips.containerPicture, pictureSide: clips.pictureSide)
            }
            // Until the container mounts with the same picture; never on a screen that opted out.
            if host == nil, clips.showsPlaceholder { clips.placeholder.accessibilityHidden(true).transition(.identity) }
        }
        // The swap is instant: a fade or a parent's spring would show two Yojis, or a faint one.
        .transaction(value: host == nil) {
            $0.animation = nil
            $0.disablesAnimations = true
        }
        .task {
            // Back from a NavigationStack push with @State kept: keep the attached host, and bound it by a fresh
            // deadline only while it has not revealed.
            if let host {
                if !host.hasRenderedFirstFrame { armDeadline() }
                return
            }
            armDeadline()
            let generation = deadline.generation
            do {
                guard let device = MTLCreateSystemDefaultDevice() else {
                    Self.log.error("Yoji3DView found no Metal device")
                    throw CocoaError(.featureUnsupported)
                }
                let prototype = try await Yoji3DModelCache.shared.prototype(for: url)
                // A load that lands after the deadline or after this appearance ended never mounts.
                guard deadline.accepts(generation) else { return }
                // Attached here, before the MTKView mounts, so the stage is in a scene when the clip tasks start.
                host = Yoji3DRealityHost(
                    device: device, renderer: try RealityRenderer(), stage: Yoji3DRealityStage(prototype: prototype),
                    onFailure: clips.onFailure
                )
            } catch is CancellationError {
            } catch {
                guard deadline.accepts(generation) else { return }
                clips.onFailure(error)
            }
        }
        .onDisappear { deadline.cancel() }
        .onChange(of: host?.hasRenderedFirstFrame == true) { _, revealed in
            if revealed { deadline.cancel() }
        }
        .modifier(Yoji3DClipTasks(clips: clips, ready: host != nil, isCurrent: { !deadline.hasExpired }) { clip, crossfade in
            guard let host else { throw CocoaError(.featureUnsupported) }
            try host.play(clip, crossfade: crossfade)
        })
    }

    private func armDeadline() {
        deadline.start {
            if let host {
                host.firstFrameDeadlineExpired()
            } else {
                Self.log.error("Yoji3DView model did not load within 5 s; falling back")
                clips.onFailure(CocoaError(.featureUnsupported))
            }
        }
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

        // Each light scaled by its RealityKit counterpart's 0.4.5 Gate C raise (key ×2.09, fill ×2.75, rim ×2.32, bounce ×2.54).
        let rig: [(SCNLight.LightType, CGFloat, CGFloat, SIMD3<Float>)] = [
            (.directional, 4800, 1504, [1, 1.5, 2]),
            (.directional, 3800, 659, [-1.5, 0.5, 1.5]),
            (.directional, 5000, 1116, [0, 1.5, -2]),
            (.ambient, 4200, 407, .zero),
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

/// Mount and pose the SceneKit render thread reads, set on the main actor.
final class Yoji3DSceneRenderState: @unchecked Sendable {
    private let lock = NSLock()
    private var mount = 0
    private var pose = 0

    func set(mount: Int, pose: Int) {
        lock.lock(); defer { lock.unlock() }
        self.mount = mount
        self.pose = pose
    }

    var current: (mount: Int, pose: Int) {
        lock.lock(); defer { lock.unlock() }
        return (mount, pose)
    }
}

/// SceneKit counterpart of `Yoji3DRealityHost`: the `SCNView` draws invisibly until two frames in the current pose
/// rendered on this mount, then the container swaps picture for live view in one transaction.
@Observable @MainActor final class Yoji3DSceneHost: NSObject, SCNSceneRendererDelegate {
    let stage: Yoji3DSceneStage
    private(set) var mountGeneration = 0
    private(set) var poseGeneration = 0
    private(set) var revealedGeneration = 0
    private(set) var isStopped = false
    @ObservationIgnored private var posedFramesRendered = 0
    @ObservationIgnored private weak var currentView: SCNView?
    private let onFailure: @MainActor (Error) -> Void
    nonisolated let renderState = Yoji3DSceneRenderState()

    @ObservationIgnored static var posedFramesBeforeReveal = 2
    @ObservationIgnored static var created = 0
    private static let log = Logger(subsystem: "JoyDesign", category: "Yoji3DSceneHost")

    var hasRenderedFirstFrame: Bool { revealedGeneration != 0 && revealedGeneration == mountGeneration }

    init(stage: Yoji3DSceneStage, onFailure: @escaping @MainActor (Error) -> Void) {
        self.stage = stage
        self.onFailure = onFailure
        Self.created += 1
    }

    func makeView() -> SCNView {
        mountGeneration += 1
        isStopped = false
        posedFramesRendered = 0
        renderState.set(mount: mountGeneration, pose: poseGeneration)
        let view = SCNView()
        currentView = view
        view.scene = stage.scene
        view.pointOfView = stage.camera
        view.backgroundColor = .clear
        view.allowsCameraControl = false
        view.autoenablesDefaultLighting = false
        view.antialiasingMode = .multisampling4X
        view.isPlaying = true
        view.loops = true
        view.delegate = self
        return view
    }

    func play(_ clip: Yoji3DClipManifest.Clip, crossfade: TimeInterval) throws {
        try stage.play(clip, crossfade: hasRenderedFirstFrame ? crossfade : 0)
        poseGeneration += 1
        if !hasRenderedFirstFrame { posedFramesRendered = 0 }
        renderState.set(mount: mountGeneration, pose: poseGeneration)
    }

    nonisolated func renderer(_ renderer: SCNSceneRenderer, didRenderScene scene: SCNScene, atTime time: TimeInterval) {
        let (mount, pose) = renderState.current
        guard pose != 0 else { return }
        Task { @MainActor [weak self] in self?.frameRendered(generation: mount, pose: pose) }
    }

    func frameRendered(generation: Int, pose: Int) {
        guard generation == mountGeneration, pose == poseGeneration, !isStopped, !hasRenderedFirstFrame else { return }
        posedFramesRendered += 1
        guard posedFramesRendered >= Self.posedFramesBeforeReveal, let view = currentView else { return }
        if let container = view.superview as? Yoji3DLiveContainer {
            container.reveal()
        } else {
            Yoji3DLiveContainer.setRevealed(true, on: view)
        }
        revealedGeneration = generation
        Self.log.info("Yoji3DView revealed its SceneKit view (mount \(generation), pose \(pose))")
    }

    func firstFrameDeadlineExpired() {
        guard !hasRenderedFirstFrame, !isStopped else { return }
        Self.log.error("Yoji3DView SceneKit view showed no played frame in time; falling back")
        isStopped = true
        currentView?.isPlaying = false
        onFailure(CocoaError(.featureUnsupported))
    }

    /// Ignores a view SwiftUI already replaced, so dismantling the old one cannot stop the new one.
    func teardown(_ view: SCNView) {
        view.delegate = nil
        view.isPlaying = false
        guard view === currentView else { return }
        isStopped = true
        renderState.set(mount: 0, pose: 0)
    }
}

struct Yoji3DSceneKitView: View {
    /// Replaced only by tests.
    static var loadScene: @Sendable (URL) throws -> SCNScene = { try SCNScene(url: $0) }

    let url: URL
    let clips: Yoji3DClipContext

    @State private var host: Yoji3DSceneHost?
    @State private var deadline = Yoji3DMountDeadline()

    var body: some View {
        ZStack {
            Color.clear
            if let host {
                Yoji3DSCNView(host: host, picture: clips.containerPicture, pictureSide: clips.pictureSide)
            }
            if host == nil, clips.showsPlaceholder { clips.placeholder.accessibilityHidden(true).transition(.identity) }
        }
        .transaction(value: host == nil) {
            $0.animation = nil
            $0.disablesAnimations = true
        }
        .task {
            if let host {
                if !host.hasRenderedFirstFrame { armDeadline() }
                return
            }
            armDeadline()
            let generation = deadline.generation
            do {
                let load = Self.loadScene
                let scene = try await Task.detached { try load(url) }.value
                guard deadline.accepts(generation) else { return }
                host = Yoji3DSceneHost(stage: try Yoji3DSceneStage(scene: scene), onFailure: clips.onFailure)
            } catch is CancellationError {
            } catch {
                guard deadline.accepts(generation) else { return }
                clips.onFailure(error)
            }
        }
        .onDisappear { deadline.cancel() }
        .onChange(of: host?.hasRenderedFirstFrame == true) { _, revealed in
            if revealed { deadline.cancel() }
        }
        .modifier(Yoji3DClipTasks(clips: clips, ready: host != nil, isCurrent: { !deadline.hasExpired }) { clip, crossfade in
            guard let host else { throw CocoaError(.featureUnsupported) }
            try host.play(clip, crossfade: crossfade)
        })
    }

    private func armDeadline() {
        deadline.start {
            if let host { host.firstFrameDeadlineExpired() } else { clips.onFailure(CocoaError(.featureUnsupported)) }
        }
    }
}

private struct Yoji3DSCNView: PlatformViewRepresentable {
    let host: Yoji3DSceneHost
    let picture: CGImage?
    let pictureSide: CGFloat

    func makeCoordinator() -> Yoji3DSceneHost { host }

    private func make(_ coordinator: Yoji3DSceneHost) -> Yoji3DLiveContainer {
        let container = Yoji3DLiveContainer(live: coordinator.makeView())
        container.show(picture, side: pictureSide)
        return container
    }

    private func update(_ container: Yoji3DLiveContainer) {
        if !container.isRevealed { container.show(picture, side: pictureSide) }
    }

    private static func dismantle(_ container: Yoji3DLiveContainer, _ coordinator: Yoji3DSceneHost) {
        guard let view = container.live as? SCNView else { return }
        coordinator.teardown(view)
    }

    #if os(macOS)
    func makeNSView(context: Context) -> Yoji3DLiveContainer { make(context.coordinator) }
    func updateNSView(_ view: Yoji3DLiveContainer, context: Context) { update(view) }
    static func dismantleNSView(_ view: Yoji3DLiveContainer, coordinator: Yoji3DSceneHost) { dismantle(view, coordinator) }
    #else
    func makeUIView(context: Context) -> Yoji3DLiveContainer { make(context.coordinator) }
    func updateUIView(_ view: Yoji3DLiveContainer, context: Context) { update(view) }
    static func dismantleUIView(_ view: Yoji3DLiveContainer, coordinator: Yoji3DSceneHost) { dismantle(view, coordinator) }
    #endif
}
#endif
