import XCTest
import ImageIO
import SwiftUI
#if canImport(RealityKit)
import RealityKit
#endif
#if canImport(MetalKit)
import MetalKit
#endif
#if canImport(SceneKit)
import SceneKit
#endif
@testable import JoyDesign

final class Yoji3DViewTests: XCTestCase {
    func testModelAndManifestResolveFromTheBundleUnderTwoMegabytes() throws {
        for url in [Yoji3DResources.fluffyModelURL, Yoji3DResources.clipsManifestURL] {
            let url = try XCTUnwrap(url)
            let bytes = try XCTUnwrap(try FileManager.default.attributesOfItem(atPath: url.path)[.size] as? Int)
            XCTAssertGreaterThan(bytes, 0, url.lastPathComponent)
            XCTAssertLessThan(bytes, 2_000_000, url.lastPathComponent)
        }
        XCTAssertEqual(Yoji3DResources.fluffyModelURL?.lastPathComponent, "YojiFluffy.usdz")
        XCTAssertEqual(Yoji3DResources.clipsManifestURL?.lastPathComponent, "yoji-fluffy-clips.json")
    }

    func testManifestParsesTheSingleTimeline() throws {
        let manifest = try Yoji3DClipManifest.load()
        XCTAssertEqual(manifest.fps, 30)
        XCTAssertEqual(manifest.totalFrames, 247)
        XCTAssertEqual(manifest.clips.map(\.name), ["idle_loop", "thinking_loop", "cheer_oneshot", "try_again_oneshot"])
        XCTAssertEqual(manifest.clips.map(\.loop), [true, true, false, false])
        let cheer = try XCTUnwrap(manifest.clip(named: "cheer_oneshot"))
        XCTAssertEqual(cheer.startFrame, 160)
        XCTAssertEqual(cheer.endFrame, 202)
        XCTAssertEqual(cheer.duration, 1.4, accuracy: 0.001)
        XCTAssertEqual(manifest.crossfadeSec, [0.2, 0.25])
        XCTAssertEqual(manifest.crossfadeDuration, 0.2, accuracy: 0.0001)
        XCTAssertEqual(try Yoji3DClipManifest.load(from: .module), manifest)
    }

    @MainActor func testBundledRigIsMouthless() throws {
        let data = try Data(contentsOf: XCTUnwrap(Yoji3DResources.clipsManifestURL))
        let json = try XCTUnwrap(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        let blendshapes = try XCTUnwrap(json["blendshapes"] as? [String])
        let materials = try XCTUnwrap(json["materials"] as? [String])
        XCTAssertTrue(blendshapes.filter { $0.hasPrefix("mouth_") }.isEmpty)
        XCTAssertFalse(materials.contains("mat_yoji_mouth_inner"))
        XCTAssertEqual(blendshapes, ["blink_L", "blink_R", "eye_happy", "eye_think", "eye_uh_oh", "cheek_blush"])
        #if canImport(RealityKit)
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityKit loading needs iOS 18 / macOS 15") }
        let model = try Entity.load(contentsOf: XCTUnwrap(Yoji3DResources.fluffyModelURL))
        XCTAssertFalse(model.availableAnimations.isEmpty)
        #endif
    }

    #if canImport(MetalKit)
    @available(iOS 18.0, macOS 15.0, *)
    @MainActor private func handoffHost(failures: @escaping @MainActor (Error) -> Void) throws -> Yoji3DRealityHost {
        guard let device = MTLCreateSystemDefaultDevice() else { throw XCTSkip("no Metal device") }
        let stage = Yoji3DRealityStage(prototype: ModelEntity(mesh: .generateBox(size: 1)))
        return Yoji3DRealityHost(device: device, renderer: try realityRenderer(), stage: stage, onFailure: failures)
    }

    private func opacity(_ view: Yoji3DPlatformView) -> Float? {
        #if os(macOS)
        view.layer?.opacity
        #else
        view.layer.opacity
        #endif
    }

    @MainActor func testLiveLayerShowsOnlyOncePlayedFramesOfItsOwnMountCompleted() throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityRenderer needs iOS 18 / macOS 15") }
        var failures: [Error] = []
        let host = try handoffHost { failures.append($0) }
        let first = host.makeView()
        let firstMount = host.mountGeneration
        host.advancePose()
        XCTAssertEqual(opacity(first), 0, "the placeholder alone shows Yoji before a played frame is on screen")
        XCTAssertFalse(first.isPaused, "the invisible live view keeps drawing")

        host.frameCompleted(generation: firstMount, pose: 0)
        host.frameCompleted(generation: firstMount, pose: 0)
        XCTAssertFalse(host.hasRenderedFirstFrame, "frames drawn before the first clip plays never show")
        host.frameCompleted(generation: firstMount - 1, pose: host.poseGeneration)
        host.frameCompleted(generation: firstMount - 1, pose: host.poseGeneration)
        host.revealLiveLayer(generation: firstMount - 1)
        XCTAssertFalse(host.hasRenderedFirstFrame, "callbacks from an older mount are ignored")
        host.frameCompleted(generation: firstMount, pose: host.poseGeneration)
        XCTAssertFalse(host.hasRenderedFirstFrame, "one played frame may not be on screen yet")
        XCTAssertEqual(opacity(first), 0)
        host.frameCompleted(generation: firstMount, pose: host.poseGeneration)
        XCTAssertTrue(host.hasRenderedFirstFrame)
        XCTAssertEqual(opacity(first), 1, "the live layer appears once two played frames completed")

        let second = host.makeView()
        XCTAssertEqual(host.mountGeneration, firstMount + 1)
        XCTAssertFalse(host.hasRenderedFirstFrame, "a remount shows the placeholder until its own frame is presented")
        XCTAssertEqual(opacity(second), 0)
        host.frameCompleted(generation: firstMount, pose: host.poseGeneration)
        host.frameCompleted(generation: firstMount, pose: host.poseGeneration)
        XCTAssertFalse(host.hasRenderedFirstFrame, "the replaced mount's late frames cannot reveal the new view")
        XCTAssertEqual(opacity(second), 0)
        host.frameCompleted(generation: host.mountGeneration, pose: host.poseGeneration)
        XCTAssertFalse(host.hasRenderedFirstFrame, "the played-frame count restarts per mount")
        host.frameCompleted(generation: host.mountGeneration, pose: host.poseGeneration)
        XCTAssertTrue(host.hasRenderedFirstFrame)
        XCTAssertEqual(opacity(second), 1)

        host.firstFrameDeadlineExpired()
        XCTAssertFalse(host.isStopped, "a presented mount never trips the deadline")
        XCTAssertTrue(failures.isEmpty)
    }

    @MainActor func testFirstFrameDeadlineFailsClosedToTheStaticYojiOnce() throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityRenderer needs iOS 18 / macOS 15") }
        var failures: [Error] = []
        let host = try handoffHost { failures.append($0) }
        let view = host.makeView()
        host.advancePose()
        host.firstFrameDeadlineExpired()
        XCTAssertEqual(failures.count, 1, "the view falls back instead of freezing on the placeholder")
        XCTAssertTrue(host.isStopped)
        XCTAssertTrue(view.isPaused)
        host.firstFrameDeadlineExpired()
        host.frameCompleted(generation: host.mountGeneration, pose: host.poseGeneration)
        host.frameCompleted(generation: host.mountGeneration, pose: host.poseGeneration)
        XCTAssertEqual(failures.count, 1, "the fallback fires once")
        XCTAssertFalse(host.hasRenderedFirstFrame, "a stopped host never reveals the live layer")
        XCTAssertEqual(opacity(view), 0)
    }

    @MainActor func testContainerSwapsThePictureForTheLiveLayerInOneTransaction() throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityRenderer needs iOS 18 / macOS 15") }
        let host = try handoffHost { _ in }
        let container = Yoji3DLiveContainer(live: host.makeView())
        host.advancePose()
        let picture = try XCTUnwrap(Yoji3DStaticView.image(for: .idle))
        container.show(picture, side: 112)
        container.frame = CGRect(x: 0, y: 0, width: 112, height: 112)
        XCTAssertFalse(container.picture.isHidden, "the picture alone shows Yoji before the reveal")
        XCTAssertEqual(opacity(container.live), 0)
        XCTAssertEqual(container.picture.frame.size, CGSize(width: 112, height: 112))

        host.frameCompleted(generation: host.mountGeneration - 1, pose: host.poseGeneration)
        host.frameCompleted(generation: host.mountGeneration - 1, pose: host.poseGeneration)
        XCTAssertFalse(container.isRevealed, "an older mount cannot flip the container")
        host.frameCompleted(generation: host.mountGeneration, pose: host.poseGeneration)
        host.frameCompleted(generation: host.mountGeneration, pose: host.poseGeneration)
        XCTAssertTrue(container.isRevealed, "the host flips picture and live layer together")
        XCTAssertEqual(opacity(container.live), 1)
        XCTAssertNil(container.picture.animation(forKey: "hidden"), "the swap never fades")
        let metalLayer: CALayer? = container.live.layer
        XCTAssertNil(metalLayer?.animation(forKey: "opacity"))
        container.show(try XCTUnwrap(Yoji3DStaticView.image(for: .cheer)), side: 112)
        XCTAssertTrue(container.picture.isHidden, "a mood change after the reveal keeps the picture hidden")
    }
    #endif

    func testHomeOptsOutOfTheLoadingPictureWhileTheDefaultKeepsIt() {
        XCTAssertTrue(Yoji3DView().showsLoadingPlaceholder)
        XCTAssertTrue(Yoji3DView(mood: .cheer, size: 96, interactive: true, label: "Yoji").showsLoadingPlaceholder)
        let home = Yoji3DView(mood: .cheer, size: 96, interactive: true, label: "Yoji", showsLoadingPlaceholder: false)
        XCTAssertFalse(home.showsLoadingPlaceholder)
        XCTAssertEqual(home.mood, .cheer)
        XCTAssertEqual(home.size, 96)
        XCTAssertTrue(home.interactive)
        XCTAssertFalse(Yoji3DView(showsLoadingPlaceholder: false).showsLoadingPlaceholder)
    }

    @MainActor func testMissingPictureStillGivesTheContainerOneAndHomeGetsNone() throws {
        let saved = Yoji3DStaticView.images
        defer { Yoji3DStaticView.images = saved }
        Yoji3DStaticView.images[.idle] = .some(nil)
        XCTAssertNil(Yoji3DStaticView.image(for: .idle))
        XCTAssertNotNil(Yoji3DStaticView.picture(for: .idle, size: 112), "the 2D rig is drawn so the swap stays one layer flip")
        let manifest = try Yoji3DClipManifest.load()
        func context(_ shows: Bool) -> Yoji3DClipContext {
            Yoji3DClipContext(
                driver: Yoji3DClipDriver(manifest: manifest, mood: .idle), cheerTaps: 0,
                placeholder: Yoji3DStaticView(mood: .idle, size: 112, interactive: false, label: ""),
                showsPlaceholder: shows, onFailure: { _ in }
            )
        }
        XCTAssertNotNil(context(true).containerPicture)
        XCTAssertNil(context(false).containerPicture, "Home shows nothing until the first played frame")
        XCTAssertEqual(context(false).pictureSide, 112)
    }

    @MainActor func testMountDeadlineRunsOnceFromLoadAndNeverRestarts() async throws {
        let deadline = Yoji3DMountDeadline(duration: .milliseconds(400))
        let started = ContinuousClock.now
        var fired: [Duration] = []
        deadline.start { fired.append(ContinuousClock.now - started) }
        try await Task.sleep(for: .milliseconds(300))
        deadline.start { fired.append(.seconds(99)) }
        XCTAssertFalse(deadline.hasExpired, "a host arriving just before the deadline does not restart it")
        try await Task.sleep(for: .milliseconds(400))
        XCTAssertEqual(fired.count, 1)
        XCTAssertLessThan(try XCTUnwrap(fired.first), .milliseconds(650), "fired 400 ms after the load started, not after the host")
        XCTAssertTrue(deadline.hasExpired, "a late load sees the expiry and never mounts")
        XCTAssertEqual(Yoji3DMountDeadline.firstFrame, .seconds(5))

        let cancelled = Yoji3DMountDeadline(duration: .milliseconds(100))
        cancelled.start { XCTFail("a dismantled mount never falls back") }
        cancelled.cancel()
        try await Task.sleep(for: .milliseconds(250))
        XCTAssertFalse(cancelled.hasExpired)
        let stale = cancelled.generation
        var refired = 0
        cancelled.start { refired += 1 }
        XCTAssertGreaterThan(cancelled.generation, stale, "a returning unrevealed view arms a fresh deadline")
        XCTAssertFalse(cancelled.accepts(stale), "a load from the earlier appearance is rejected")
        XCTAssertTrue(cancelled.accepts(cancelled.generation))
        try await Task.sleep(for: .milliseconds(250))
        XCTAssertEqual(refired, 1)
        XCTAssertFalse(cancelled.accepts(cancelled.generation), "nothing is accepted after the deadline")
    }

    #if canImport(MetalKit)
    @MainActor func testEarlyCheerBeforeTheFirstFrameRestartsTheRevealInTheNewPose() throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityRenderer needs iOS 18 / macOS 15") }
        let host = try handoffHost { _ in }
        let view = host.makeView()
        host.advancePose()
        let idle = host.poseGeneration
        host.frameCompleted(generation: host.mountGeneration, pose: idle)
        host.advancePose()
        XCTAssertNotEqual(host.poseGeneration, idle)
        host.frameCompleted(generation: host.mountGeneration, pose: idle)
        XCTAssertFalse(host.hasRenderedFirstFrame, "an idle frame still in flight cannot reveal the cheer")
        host.frameCompleted(generation: host.mountGeneration, pose: host.poseGeneration)
        XCTAssertFalse(host.hasRenderedFirstFrame, "the count restarted at the cheer")
        host.frameCompleted(generation: host.mountGeneration, pose: host.poseGeneration)
        XCTAssertTrue(host.hasRenderedFirstFrame)
        XCTAssertEqual(opacity(view), 1)
    }

    @available(iOS 18.0, macOS 15.0, *)
    @MainActor private final class GatedLoad {
        var calls = 0
        private var waiting: [CheckedContinuation<Entity, Error>] = []
        func load(_ url: URL) async throws -> Entity {
            calls += 1
            return try await withCheckedThrowingContinuation { waiting.append($0) }
        }
        func finish(_ result: Result<Entity, Error>) {
            waiting.forEach { $0.resume(with: result) }
            waiting = []
        }
    }

    @MainActor func testPreloadSharesOneLoadCancelsWaitersPromptlyAndRetriesAfterAFailure() async throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityKit loading needs iOS 18 / macOS 15") }
        let gate = GatedLoad()
        let cache = Yoji3DModelCache { try await gate.load($0) }
        let url = URL(fileURLWithPath: "/yoji.usdz")
        let kept = Task { try await cache.prototype(for: url) }
        let dropped = Task { try await cache.prototype(for: url) }
        while gate.calls == 0 { await Task.yield() }
        dropped.cancel()
        do {
            _ = try await dropped.value
            XCTFail("a cancelled waiter stops waiting")
        } catch is CancellationError {}
        XCTAssertEqual(cache.inFlightCount, 1, "cancelling one waiter leaves the shared load running")
        let entity = Entity()
        gate.finish(.success(entity))
        let keptEntity = try await kept.value
        XCTAssertTrue(keptEntity === entity)
        XCTAssertEqual(gate.calls, 1)

        let other = URL(fileURLWithPath: "/broken.usdz")
        let failing = [Task { try await cache.prototype(for: other) }, Task { try await cache.prototype(for: other) }]
        while gate.calls == 1 { await Task.yield() }
        gate.finish(.failure(CocoaError(.fileReadCorruptFile)))
        for task in failing {
            do { _ = try await task.value; XCTFail("both callers see the failure") } catch is CocoaError {}
        }
        while cache.inFlightCount > 1 { await Task.yield() }
        let retry = Task { try await cache.prototype(for: other) }
        while gate.calls == 2 { await Task.yield() }
        XCTAssertEqual(gate.calls, 3, "a failed load is cleared by its own identity, so the next call retries")
        gate.finish(.success(entity))
        let retried = try await retry.value
        XCTAssertTrue(retried === entity)
    }
    #endif

    #if canImport(SceneKit)
    @MainActor private func syntheticSceneStage() throws -> Yoji3DSceneStage {
        let scene = SCNScene()
        let node = SCNNode(geometry: SCNSphere(radius: 1))
        let bob = CABasicAnimation(keyPath: "position.y")
        bob.fromValue = 0
        bob.toValue = 1
        bob.duration = 8
        node.addAnimation(SCNAnimation(caAnimation: bob), forKey: "bob")
        scene.rootNode.addChildNode(node)
        return try Yoji3DSceneStage(scene: scene)
    }

    @MainActor func testSceneKitRevealsAtomicallyAfterTwoPosedFramesAndFailsOnceOnTheDeadline() async throws {
        let wasUnrenderable = Yoji3DSceneStage.knownUnrenderable
        defer { Yoji3DSceneStage.knownUnrenderable = wasUnrenderable }
        Yoji3DSceneStage.knownUnrenderable = false
        let clip = try XCTUnwrap(try Yoji3DClipManifest.load().clip(named: "cheer_oneshot"))
        var failures: [Error] = []
        let host = Yoji3DSceneHost(stage: try syntheticSceneStage()) { failures.append($0) }
        let container = Yoji3DLiveContainer(live: host.makeView())
        let view = try XCTUnwrap(container.live as? SCNView)
        container.show(Yoji3DStaticView.picture(for: .idle, size: 112), side: 112)
        XCTAssertEqual(opacity(view), 0, "the SCNView draws invisibly until its first posed frame")
        XCTAssertTrue(view.delegate === host)

        host.renderer(view, didRenderScene: view.scene!, atTime: 0)
        for _ in 0..<5 { await Task.yield() }
        XCTAssertFalse(container.isRevealed, "frames before any clip plays never count")
        try host.play(clip, crossfade: 0.2)
        host.frameRendered(generation: host.mountGeneration - 1, pose: host.poseGeneration)
        host.frameRendered(generation: host.mountGeneration, pose: host.poseGeneration - 1)
        XCTAssertFalse(container.isRevealed, "stale mounts and poses are ignored")
        host.renderer(view, didRenderScene: view.scene!, atTime: 0)
        host.renderer(view, didRenderScene: view.scene!, atTime: 0)
        for _ in 0..<20 where !container.isRevealed { await Task.yield() }
        XCTAssertTrue(container.isRevealed, "two render-thread frames hop to the main actor and reveal")
        XCTAssertTrue(container.picture.isHidden)
        XCTAssertEqual(opacity(view), 1)
        host.firstFrameDeadlineExpired()
        XCTAssertTrue(failures.isEmpty)

        let stalled = Yoji3DSceneHost(stage: try syntheticSceneStage()) { failures.append($0) }
        let stalledView = stalled.makeView()
        try stalled.play(clip, crossfade: 0.2)
        stalled.firstFrameDeadlineExpired()
        stalled.firstFrameDeadlineExpired()
        XCTAssertEqual(failures.count, 1, "the deadline falls back once")
        XCTAssertFalse(stalledView.isPlaying)
        stalled.frameRendered(generation: stalled.mountGeneration, pose: stalled.poseGeneration)
        stalled.frameRendered(generation: stalled.mountGeneration, pose: stalled.poseGeneration)
        XCTAssertFalse(stalled.hasRenderedFirstFrame, "a stopped host never reveals")

        let replaced = host.makeView()
        host.teardown(view)
        XCTAssertFalse(host.isStopped, "dismantling a replaced view leaves the new one drawing")
        XCTAssertNil(view.delegate)
        host.teardown(replaced)
        XCTAssertTrue(host.isStopped)
    }
    #endif

    func testStaticFallbackForReducedMotionCompactAndInvalidSizes() {
        XCTAssertEqual(Yoji3DFallbackPolicy.compactThresholdPt, 44)
        XCTAssertTrue(Yoji3DFallbackPolicy.shouldUseStaticFallback(size: 112, reduceMotion: true))
        for size: CGFloat in [40, 44, .nan, .infinity] {
            XCTAssertTrue(Yoji3DFallbackPolicy.shouldUseStaticFallback(size: size, reduceMotion: false), "\(size)")
        }
        for size: CGFloat in [45, 112] {
            XCTAssertFalse(Yoji3DFallbackPolicy.shouldUseStaticFallback(size: size, reduceMotion: false), "\(size)")
        }
    }

    func testEveryMoodMapsToAManifestClip() throws {
        let expected: [YojiRigView.Mood: String] = [
            .idle: "idle_loop", .thinking: "thinking_loop", .cheer: "cheer_oneshot",
            .tryAgain: "try_again_oneshot", .sleepy: "idle_loop", .focused: "idle_loop",
        ]
        let manifest = try Yoji3DClipManifest.load()
        for mood in YojiRigView.Mood.allCases {
            let name = Yoji3DFallbackPolicy.clipName(for: mood)
            XCTAssertEqual(name, expected[mood], mood.rawValue)
            XCTAssertNotNil(manifest.clip(named: name), mood.rawValue)
        }
    }

    func testTapGestureAttachesOnlyWhenInteractive() {
        XCTAssertFalse(YojiTapGuard(interactive: false) {}.attachesTapGesture)
        XCTAssertTrue(YojiTapGuard(interactive: true) {}.attachesTapGesture)
    }

    func testDefaults() {
        let view = Yoji3DView()
        XCTAssertEqual(view.mood, .idle)
        XCTAssertEqual(view.size, 112)
        XCTAssertFalse(view.interactive)
        XCTAssertEqual(view.label, "")
    }

    @MainActor func testEveryMoodHasACrownedStaticPictureInTheBundle() throws {
        let expected: [YojiRigView.Mood: String] = [
            .idle: "idle", .sleepy: "idle", .focused: "idle",
            .thinking: "thinking", .cheer: "cheer", .tryAgain: "try-again",
        ]
        for mood in YojiRigView.Mood.allCases {
            let url = try XCTUnwrap(Yoji3DResources.staticImageURL(for: mood), mood.rawValue)
            XCTAssertEqual(url.lastPathComponent, "yoji-fluffy-static-\(try XCTUnwrap(expected[mood])).png")
            let source = try XCTUnwrap(CGImageSourceCreateWithURL(url as CFURL, nil))
            let image = try XCTUnwrap(CGImageSourceCreateImageAtIndex(source, 0, nil))
            XCTAssertEqual([image.width, image.height], [384, 384], mood.rawValue)
            XCTAssertNotNil(Yoji3DStaticView.image(for: mood), mood.rawValue)
        }
    }

    #if canImport(RealityKit)
    @MainActor func testRealityStageLightsTheModelWithAWarmThreePointAndBounceRig() throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityRenderer needs iOS 18 / macOS 15") }
        let prototype = ModelEntity(mesh: .generateBox(size: 1))
        let stage = Yoji3DRealityStage(prototype: prototype)
        let lights = stage.root.children.compactMap { $0 as? DirectionalLight }
        XCTAssertEqual(lights.map(\.light.intensity), [3864, 1702, 2208, 966])
        XCTAssertEqual(lights.map(\.position), Yoji3DRealityStage.studioLights.map(\.position))
        XCTAssertEqual(
            Yoji3DRealityStage.studioLights.map(\.position),
            [[1.9, 2.5, 2.7], [-2.3, 0.35, 1.9], [-0.4, 2.3, -2.5], [0.0, -2.1, 1.6]]
        )
        XCTAssertEqual(Yoji3DRealityStage.studioLights.map(\.target), [[0, -0.05, 0], .zero, [0, 0.18, 0], [0, 0.05, 0]])
        let expected: [[CGFloat]] = [[1, 0.97, 0.89], [1, 0.85, 0.56], [1, 0.96, 0.80], [1, 0.76, 0.38]]
        for (light, rgb) in zip(lights, expected) {
            let srgb = try XCTUnwrap(light.light.color.cgColor.converted(
                to: XCTUnwrap(CGColorSpace(name: CGColorSpace.sRGB)), intent: .defaultIntent, options: nil
            )?.components)
            for (got, want) in zip(srgb.prefix(3), rgb) { XCTAssertEqual(got, want, accuracy: 0.002) }
            XCTAssertGreaterThan(srgb[0], srgb[2], "every light is warm")
        }
        XCTAssertTrue(stage.model is ModelEntity)
        XCTAssertFalse(stage.model === prototype, "each view plays its own clone")
        XCTAssertTrue(stage.model.parent === stage.root)
        let cameras = stage.root.children.compactMap { $0 as? PerspectiveCamera }
        XCTAssertEqual(cameras.count, 1)
        XCTAssertTrue(cameras.first === stage.camera)
    }

    @MainActor func testRealityStageUpgradesTheBundledMaterialsOnItsCloneOnly() throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityKit materials need iOS 18 / macOS 15") }
        func materials(_ entity: Entity) -> [PhysicallyBasedMaterial] {
            (entity.components[ModelComponent.self]?.materials.compactMap { $0 as? PhysicallyBasedMaterial } ?? [])
                + entity.children.flatMap(materials)
        }
        func srgb(_ color: PhysicallyBasedMaterial.Color) throws -> [CGFloat] {
            try Array(XCTUnwrap(color.cgColor.converted(
                to: XCTUnwrap(CGColorSpace(name: CGColorSpace.sRGB)), intent: .defaultIntent, options: nil
            )?.components).prefix(3))
        }
        let prototype = try Entity.load(contentsOf: XCTUnwrap(Yoji3DResources.fluffyModelURL))
        let original = materials(prototype)
        XCTAssertEqual(original.map(\.name), ["mat_yoji_plush_body", "mat_yoji_eye_gloss"])
        let stage = Yoji3DRealityStage(prototype: prototype)
        let upgraded = materials(stage.model)
        XCTAssertEqual(upgraded.count, 2)
        let body = upgraded[0], eye = upgraded[1]

        for (got, want) in zip(try srgb(body.baseColor.tint), [1.0, 0.97, 0.86]) { XCTAssertEqual(got, want, accuracy: 0.002) }
        XCTAssertNotNil(body.baseColor.texture, "the albedo texture survives the honey tint")
        XCTAssertNotNil(body.roughness.texture, "the fur's roughness map survives")
        XCTAssertEqual(body.roughness.scale, 0.88, accuracy: 0.0001)
        XCTAssertEqual(body.metallic.scale, 0)
        let sheen = try XCTUnwrap(body.sheen, "velvet sheen")
        for (got, want) in zip(try srgb(sheen.tint), [0.50, 0.45, 0.31]) { XCTAssertEqual(got, want, accuracy: 0.002) }

        XCTAssertNotNil(eye.baseColor.texture, "the eye keeps its face texture")
        XCTAssertEqual(eye.roughness.scale, 0.08, accuracy: 0.0001)
        XCTAssertEqual(eye.clearcoat.scale, 1.0, accuracy: 0.0001)
        XCTAssertEqual(eye.clearcoatRoughness.scale, 0.04, accuracy: 0.0001)
        XCTAssertEqual(eye.specular.scale, 0.85, accuracy: 0.0001)

        let after = materials(prototype)
        XCTAssertEqual(after.map(\.name), ["mat_yoji_plush_body", "mat_yoji_eye_gloss"], "the cached prototype is untouched")
        XCTAssertEqual(after.map(\.roughness.scale), original.map(\.roughness.scale))
        XCTAssertEqual(after.map(\.clearcoat.scale), [0, 0])
        XCTAssertNil(after[0].sheen)
        XCTAssertEqual(try srgb(after[0].baseColor.tint), [1, 1, 1])
    }

    @MainActor func testModelCacheLoadsAURLOnceForConcurrentViewsAndRetriesAfterAFailure() async throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityView needs iOS 18 / macOS 15") }
        var loads = 0
        var failNext = false
        let cache = Yoji3DModelCache { _ in
            loads += 1
            await Task.yield()
            if failNext { failNext = false; throw CocoaError(.fileReadCorruptFile) }
            return Entity()
        }
        let url = URL(fileURLWithPath: "/yoji.usdz")
        async let first = cache.prototype(for: url)
        async let second = cache.prototype(for: url)
        let (a, b) = try await (first, second)
        XCTAssertEqual(loads, 1)
        XCTAssertTrue(a === b)

        let other = URL(fileURLWithPath: "/other.usdz")
        failNext = true
        do {
            _ = try await cache.prototype(for: other)
            XCTFail("expected the injected load failure")
        } catch {}
        _ = try await cache.prototype(for: other)
        XCTAssertEqual(loads, 3, "a failed load is not cached")
    }

    @MainActor func testClipsPlayOnlyOnceTheStageJoinsAScene() throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityView needs iOS 18 / macOS 15") }
        let prototype = try Entity.load(contentsOf: XCTUnwrap(Yoji3DResources.fluffyModelURL))
        let stage = Yoji3DRealityStage(prototype: prototype)
        XCTAssertFalse(stage.model.availableAnimations.isEmpty)
        let manifest = try Yoji3DClipManifest.load()
        let thinking = try XCTUnwrap(manifest.clip(named: "thinking_loop"))
        XCTAssertThrowsError(try stage.play(thinking, crossfade: 0), "a detached stage never starts playing")

        let renderer = try RealityRenderer()
        renderer.entities.append(stage.root)
        XCTAssertNotNil(stage.root.scene)
        let looping = try stage.play(thinking, crossfade: 0)
        XCTAssertTrue(looping.isPlaying)
        let cheer = try XCTUnwrap(manifest.clip(named: "cheer_oneshot"))
        XCTAssertTrue(try stage.play(cheer, crossfade: manifest.crossfadeDuration).isPlaying)
    }

    #if canImport(Metal)
    @available(iOS 18.0, macOS 15.0, *)
    @MainActor private func realityRenderer() throws -> RealityRenderer {
        do { return try RealityRenderer() } catch { throw XCTSkip("RealityRenderer unavailable on this GPU: \(error)") }
    }
    #endif

    #if canImport(Metal)
    struct FurBands {
        let count: Int
        let saturation: (p10: Double, p50: Double, p90: Double)
        let hue: (p10: Double, p50: Double, p90: Double)
        let value: (p10: Double, p50: Double, p90: Double)
        /// Plain percentiles over every fur pixel, as Umi's Gate C guardrail reads them.
        let overallValue: (p10: Double, p50: Double, p90: Double)
        let overallSaturationP50: Double
        /// Share of fur pixels whose red and green both clip (>= 254), where honey flattens to cream-white.
        let redGreenClip: Double
    }

    /// Renders the bundled rig at `side`x`side` through `RealityRenderer`, as the live view does, `ticks` frames into `clip`.
    @available(iOS 18.0, macOS 15.0, *)
    @MainActor private func renderYoji(clip name: String, ticks: Int, side: Int = 512) async throws -> CGImage {
        guard let device = MTLCreateSystemDefaultDevice() else { throw XCTSkip("no Metal device") }
        guard device.hasUnifiedMemory else { throw XCTSkip("a .shared render target needs unified memory") }
        let stage = Yoji3DRealityStage(prototype: try Entity.load(contentsOf: XCTUnwrap(Yoji3DResources.fluffyModelURL)))
        let renderer = try realityRenderer()
        renderer.entities.append(stage.root)
        renderer.activeCamera = stage.camera
        try stage.play(XCTUnwrap(try Yoji3DClipManifest.load().clip(named: name)), crossfade: 0)
        let descriptor = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: .bgra8Unorm_srgb, width: side, height: side, mipmapped: false
        )
        descriptor.usage = [.renderTarget, .shaderRead]
        descriptor.storageMode = .shared
        let texture = try XCTUnwrap(device.makeTexture(descriptor: descriptor))
        let output = try RealityRenderer.CameraOutput(.singleProjection(colorTexture: texture))
        let rendered = expectation(description: "every frame completes")
        rendered.expectedFulfillmentCount = ticks
        for _ in 0..<ticks {
            try renderer.updateAndRender(deltaTime: 1.0 / 30, cameraOutput: output, onComplete: { _ in rendered.fulfill() })
        }
        await fulfillment(of: [rendered], timeout: 20)
        var bytes = [UInt8](repeating: 0, count: side * side * 4)
        texture.getBytes(&bytes, bytesPerRow: side * 4, from: MTLRegionMake2D(0, 0, side, side), mipmapLevel: 0)
        let info = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
        let provider = try XCTUnwrap(CGDataProvider(data: Data(bytes) as CFData))
        return try XCTUnwrap(CGImage(
            width: side, height: side, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: side * 4,
            space: XCTUnwrap(CGColorSpace(name: CGColorSpace.sRGB)), bitmapInfo: CGBitmapInfo(rawValue: info),
            provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent
        ))
    }

    /// Opaque fur read in shadow, midtone and highlight windows of brightness (p5–15, p45–55, p85–95), each by its
    /// median saturation and hue; anti-aliased edges and near-black pixels are dropped, while blown-out white stays in
    /// (hue 0, saturation 0) so chalky highlights fail. The few eye-iris pixels are read along with the fur.
    private func furBands(_ image: CGImage) throws -> FurBands {
        let data = try XCTUnwrap(image.dataProvider?.data) as Data
        var pixels: [(value: Double, saturation: Double, hue: Double)] = []
        var clipped = 0
        for offset in stride(from: 0, to: data.count, by: 4) where data[offset + 3] >= 250 {
            let b = Double(data[offset]) / 255, g = Double(data[offset + 1]) / 255, r = Double(data[offset + 2]) / 255
            let high = max(r, g, b), delta = high - min(r, g, b)
            guard high >= 0.2 else { continue }
            let sector = delta == 0 ? 0 : high == r ? (g - b) / delta : high == g ? (b - r) / delta + 2 : (r - g) / delta + 4
            let hue = (sector * 60 + 360).truncatingRemainder(dividingBy: 360)
            pixels.append((high, delta / high, hue))
            if data[offset + 2] >= 254, data[offset + 1] >= 254 { clipped += 1 }
        }
        pixels.sort { $0.value < $1.value }
        func median(_ values: [Double]) -> Double { values.isEmpty ? .nan : values.sorted()[values.count / 2] }
        func window(_ q: Double) -> ArraySlice<(value: Double, saturation: Double, hue: Double)> {
            let n = Double(pixels.count)
            return pixels[Int((q - 0.05) * n)..<Int((q + 0.05) * n)]
        }
        let shadow = window(0.1), mid = window(0.5), high = window(0.9)
        func band(_ key: KeyPath<(value: Double, saturation: Double, hue: Double), Double>) -> (p10: Double, p50: Double, p90: Double) {
            (median(shadow.map { $0[keyPath: key] }), median(mid.map { $0[keyPath: key] }), median(high.map { $0[keyPath: key] }))
        }
        func at(_ q: Double) -> Double { pixels[Int(q * Double(pixels.count - 1))].value }
        return FurBands(
            count: pixels.count, saturation: band(\.saturation), hue: band(\.hue), value: band(\.value),
            overallValue: (at(0.1), at(0.5), at(0.9)), overallSaturationP50: median(pixels.map(\.saturation)),
            redGreenClip: Double(clipped) / Double(max(pixels.count, 1))
        )
    }

    private func dump(_ image: CGImage, as name: String) throws {
        guard let dir = ProcessInfo.processInfo.environment["YOJI_RENDER_DUMP_DIR"], !dir.isEmpty else { return }
        let folder = URL(fileURLWithPath: dir, isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appendingPathComponent(name)
        let destination = try XCTUnwrap(CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil))
        CGImageDestinationAddImage(destination, image, nil)
        XCTAssertTrue(CGImageDestinationFinalize(destination), url.path)
    }

    @MainActor func testRenderedFurHitsTheWarmHoneySaturationBands() async throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityRenderer needs iOS 18 / macOS 15") }
        for (clip, ticks, file) in [("idle_loop", 8, "yoji-045-idle.png"), ("cheer_oneshot", 21, "yoji-045-cheer.png")] {
            let image = try await renderYoji(clip: clip, ticks: ticks)
            try dump(image, as: file)
            let fur = try furBands(image)
            print("YOJI-BANDS \(clip) n=\(fur.count) sat=\(fur.saturation) hue=\(fur.hue) value=\(fur.value)")
            print("YOJI-GATEC \(clip) V=\(fur.overallValue) S50=\(fur.overallSaturationP50) RGclip=\(fur.redGreenClip)")
            XCTAssertGreaterThan(fur.count, 512 * 512 / 20, "\(clip): Yoji fills the frame")
            XCTAssertGreaterThanOrEqual(fur.saturation.p10, 0.72, "\(clip): shadows stay honey-amber, not gray")
            XCTAssertGreaterThanOrEqual(fur.saturation.p90, 0.40, "\(clip): highlights stay golden cream, not chalk")
            XCTAssertTrue((0.88...0.96).contains(fur.overallValue.p50), "\(clip): V(p50) \(fur.overallValue.p50) is icon-bright honey")
            XCTAssertTrue((0.75...0.86).contains(fur.overallSaturationP50), "\(clip): S(p50) \(fur.overallSaturationP50) is golden, not ochre or cream")
            XCTAssertTrue((0.68...0.82).contains(fur.overallValue.p10), "\(clip): V(p10) \(fur.overallValue.p10) keeps soft shadows")
            XCTAssertTrue((0.94...1.0).contains(fur.overallValue.p90), "\(clip): V(p90) \(fur.overallValue.p90) reaches sunlit cream")
            XCTAssertLessThan(fur.redGreenClip, 0.02, "\(clip): red and green rarely clip to white")
            XCTAssertTrue((20...58).contains(fur.hue.p10) && (20...58).contains(fur.hue.p90), "\(clip): hue \(fur.hue) stays warm, never olive")
        }
    }
    #endif

    #if canImport(MetalKit)
    @MainActor func testHostAttachesTheStageBeforeItsViewMountsAndRemountsAfterTeardown() throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityRenderer needs iOS 18 / macOS 15") }
        guard let device = MTLCreateSystemDefaultDevice() else { throw XCTSkip("no Metal device") }
        let stage = Yoji3DRealityStage(prototype: ModelEntity(mesh: .generateBox(size: 1)))
        var failures: [Error] = []
        let host = Yoji3DRealityHost(device: device, renderer: try realityRenderer(), stage: stage) { failures.append($0) }
        XCTAssertNotNil(stage.root.scene, "clip tasks may start as soon as the host exists")
        XCTAssertTrue(host.renderer.activeCamera === stage.camera)
        XCTAssertFalse(host.hasRenderedFirstFrame)

        let view = host.makeView()
        XCTAssertEqual(view.colorPixelFormat, .bgra8Unorm_srgb)
        XCTAssertEqual(view.preferredFramesPerSecond, 30)
        XCTAssertFalse(view.framebufferOnly)
        XCTAssertEqual(view.clearColor.alpha, 0)
        XCTAssertTrue(view.delegate === host)
        let remounted = host.makeView()
        host.teardown(view)
        XCTAssertFalse(host.isStopped, "dismantling a replaced view leaves the new one drawing")
        host.teardown(remounted)
        XCTAssertTrue(host.isStopped)
        _ = host.makeView()
        XCTAssertFalse(host.isStopped, "a remounted view draws again")
        XCTAssertTrue(failures.isEmpty)
    }
    #endif

    #if canImport(Metal)
    @MainActor func testTwoClonedStagesAnimateIndependentlyInSeparateRealityRenderers() async throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityRenderer needs iOS 18 / macOS 15") }
        guard let device = MTLCreateSystemDefaultDevice() else { throw XCTSkip("no Metal device") }
        let url = try XCTUnwrap(Yoji3DResources.fluffyModelURL)
        let cache = Yoji3DModelCache()
        let manifest = try Yoji3DClipManifest.load()

        struct Instance {
            let stage: Yoji3DRealityStage
            let renderer: RealityRenderer
            let output: RealityRenderer.CameraOutput
            let skin: ModelEntity
        }
        func skinned(_ entity: Entity) -> ModelEntity? {
            if let model = entity as? ModelEntity, !model.jointNames.isEmpty { return model }
            return entity.children.lazy.compactMap(skinned).first
        }
        let descriptor = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: .bgra8Unorm_srgb, width: 64, height: 64, mipmapped: false
        )
        descriptor.usage = [.renderTarget, .shaderRead]
        descriptor.storageMode = .private
        var instances: [Instance] = []
        for _ in 0..<2 {
            let stage = Yoji3DRealityStage(prototype: try await cache.prototype(for: url))
            let renderer = try realityRenderer()
            renderer.entities.append(stage.root)
            renderer.activeCamera = stage.camera
            let texture = try XCTUnwrap(device.makeTexture(descriptor: descriptor))
            let output = try RealityRenderer.CameraOutput(.singleProjection(colorTexture: texture))
            instances.append(Instance(stage: stage, renderer: renderer, output: output, skin: try XCTUnwrap(skinned(stage.model))))
        }
        XCTAssertFalse(instances[0].stage.model === instances[1].stage.model)

        let controllers = try zip(instances, ["thinking_loop", "cheer_oneshot"]).map { instance, name in
            try instance.stage.play(XCTUnwrap(manifest.clip(named: name)), crossfade: 0)
        }
        let ticks = 10
        let rendered = expectation(description: "every frame completes")
        rendered.expectedFulfillmentCount = ticks * instances.count
        var before: [[Transform]] = []
        for tick in 0..<ticks {
            for instance in instances {
                try instance.renderer.updateAndRender(
                    deltaTime: 1.0 / 30, cameraOutput: instance.output, onComplete: { _ in rendered.fulfill() }
                )
            }
            if tick == 0 { before = instances.map(\.skin.jointTransforms) }
        }
        await fulfillment(of: [rendered], timeout: 10)

        for (index, instance) in instances.enumerated() {
            XCTAssertTrue(controllers[index].isPlaying, "instance \(index)")
            XCTAssertGreaterThan(controllers[index].time, 0, "instance \(index)")
            let after = instance.skin.jointTransforms
            XCTAssertEqual(after.count, before[index].count)
            let jointDiff = zip(before[index], after).map { simd_length($0.translation - $1.translation)
                + simd_length($0.rotation.vector - $1.rotation.vector) }.reduce(0, +)
            XCTAssertGreaterThan(jointDiff, 0, "instance \(index) skeleton deformed")
        }
    }
    #endif
    #endif

    #if canImport(SceneKit)
    @MainActor func testSceneKitFallsBackWhenADeformedMeshHasMismatchedVertexStreams() throws {
        func scene(uvCount: Int) -> SCNScene {
            let positions = [SCNVector3](repeating: SCNVector3(0, 0, 0), count: 3)
            let uvs = [CGPoint](repeating: .zero, count: uvCount)
            let geometry = SCNGeometry(
                sources: [SCNGeometrySource(vertices: positions), SCNGeometrySource(textureCoordinates: uvs)],
                elements: [SCNGeometryElement(indices: [Int32(0), 1, 2], primitiveType: .triangles)]
            )
            let node = SCNNode(geometry: geometry)
            node.morpher = SCNMorpher()
            let scene = SCNScene()
            scene.rootNode.addChildNode(node)
            return scene
        }
        XCTAssertFalse(Yoji3DSceneStage.hasUnrenderableDeformer(scene(uvCount: 3)))
        XCTAssertTrue(Yoji3DSceneStage.hasUnrenderableDeformer(scene(uvCount: 4)))
        XCTAssertThrowsError(try Yoji3DSceneStage(scene: scene(uvCount: 4)))
        let bundled = try SCNScene(url: XCTUnwrap(Yoji3DResources.fluffyModelURL))
        XCTAssertTrue(Yoji3DSceneStage.hasUnrenderableDeformer(bundled), "re-check the SceneKit path once the USDZ ships per-vertex UVs")
    }

    @MainActor func testSceneKitFallbackLightsYojiWithWarmKelvins() throws {
        let scene = SCNScene()
        scene.rootNode.addChildNode(SCNNode(geometry: SCNBox(width: 1, height: 1, length: 1, chamferRadius: 0)))
        let stage = try Yoji3DSceneStage(scene: scene)
        let lights = stage.scene.rootNode.childNodes.compactMap(\.light)
        XCTAssertEqual(lights.map(\.type), [.directional, .directional, .directional, .ambient])
        XCTAssertEqual(lights.map(\.temperature), [4800, 3800, 5000, 4200])
        XCTAssertEqual(lights.map(\.intensity), [1504, 659, 1116, 407])
        XCTAssertTrue(lights.allSatisfy { $0.temperature <= 5000 }, "no cool daylight left in the fallback rig")
    }
    #endif

    private func shortManifest() -> Yoji3DClipManifest {
        typealias Clip = Yoji3DClipManifest.Clip
        return Yoji3DClipManifest(fps: 30, totalFrames: 4, clips: [
            Clip(name: "idle_loop", loop: true, startFrame: 0, endFrame: 0, startSec: 0, endSec: 0.01),
            Clip(name: "thinking_loop", loop: true, startFrame: 1, endFrame: 1, startSec: 0.02, endSec: 0.03),
            Clip(name: "cheer_oneshot", loop: false, startFrame: 2, endFrame: 2, startSec: 0.04, endSec: 0.05),
            Clip(name: "try_again_oneshot", loop: false, startFrame: 3, endFrame: 3, startSec: 0.06, endSec: 0.07),
        ], crossfadeSec: [0.2, 0.25])
    }

    @MainActor func testTappedOneShotReturnsToTheMoodClip() async throws {
        var played: [String] = []
        let driver = Yoji3DClipDriver(manifest: shortManifest(), mood: .thinking)
        try await driver.run("cheer_oneshot") { clip, _ in played.append(clip.name) }
        XCTAssertEqual(played, ["cheer_oneshot", "thinking_loop"])
    }

    @MainActor func testOneShotMoodReturnsToIdle() async throws {
        var played: [String] = []
        let driver = Yoji3DClipDriver(manifest: shortManifest(), mood: .tryAgain)
        try await driver.run(driver.moodClip) { clip, _ in played.append(clip.name) }
        XCTAssertEqual(played, ["try_again_oneshot", "idle_loop"])
    }

    @MainActor func testMissingClipThrowsSoTheViewFallsBack() async {
        let driver = Yoji3DClipDriver(manifest: shortManifest(), mood: .idle)
        do {
            try await driver.run("wave_oneshot") { _, _ in }
            XCTFail("expected a missing clip to throw")
        } catch {}
    }
}

#if os(macOS) && canImport(RealityKit) && canImport(MetalKit) && canImport(SceneKit)
/// Hosts the live views in a real window where leaving and returning keeps `@State` while firing disappear and
/// appear, as a NavigationStack push and pop does on Joy Quest's Home.
@available(macOS 15.0, *)
@MainActor final class Yoji3DReappearTests: XCTestCase {
    enum Renderer { case reality, sceneKit }

    final class Model: ObservableObject {
        @Published var path: [Int] = []
        @Published var mood: YojiRigView.Mood = .idle
        var appeared = 0
        var disappeared = 0
    }

    final class Failures { var errors: [Error] = [] }

    final class RealityGate {
        var calls = 0
        private var waiting: [CheckedContinuation<Entity, Error>] = []
        func load(_ url: URL) async throws -> Entity {
            calls += 1
            return try await withCheckedThrowingContinuation { waiting.append($0) }
        }
        func finish(_ result: Result<Entity, Error>) {
            waiting.forEach { $0.resume(with: result) }
            waiting = []
        }
    }

    final class SceneGate: @unchecked Sendable {
        private let lock = NSLock()
        private let ready = DispatchSemaphore(value: 0)
        private var result: Result<SCNScene, Error>?
        private var released = false
        func load(_ url: URL) throws -> SCNScene {
            ready.wait()
            ready.signal()
            lock.lock(); defer { lock.unlock() }
            return try result!.get()
        }
        func finish(_ result: Result<SCNScene, Error>) {
            lock.lock()
            guard !released else { lock.unlock(); return }
            released = true
            self.result = result
            lock.unlock()
            ready.signal()
        }
    }

    struct Root: View {
        @ObservedObject var model: Model
        let renderer: Renderer
        let clips: (YojiRigView.Mood) -> Yoji3DClipContext
        let url = URL(fileURLWithPath: "/reappear.usdz")

        /// A tab switch keeps the Yoji tab's `@State` while firing disappear and appear, like a NavigationStack push
        /// and pop; a push in a headless macOS test window fires neither, so the simulator harness covers that one.
        var body: some View {
            TabView(selection: Binding(get: { model.path.isEmpty ? 0 : 1 }, set: { model.path = $0 == 0 ? [] : [1] })) {
                Group {
                    switch renderer {
                    case .reality: Yoji3DRealityView(url: url, clips: clips(model.mood))
                    case .sceneKit: Yoji3DSceneKitView(url: url, clips: clips(model.mood))
                    }
                }
                .frame(width: 160, height: 160)
                .onAppear { model.appeared += 1 }
                .onDisappear { model.disappeared += 1 }
                .tabItem { Text("Yoji") }
                .tag(0)
                Text("pushed").tabItem { Text("Other") }.tag(1)
            }
        }
    }

    private var windows: [NSWindow] = []
    private var restore: [() -> Void] = []
    private var realityGate = RealityGate()
    private var sceneGate = SceneGate()

    override func setUp() async throws {
        let cache = Yoji3DModelCache.shared, duration = Yoji3DMountDeadline.defaultDuration
        let played = Yoji3DRealityHost.playedFramesBeforeReveal, posed = Yoji3DSceneHost.posedFramesBeforeReveal
        let loadScene = Yoji3DSceneKitView.loadScene, unrenderable = Yoji3DSceneStage.knownUnrenderable
        restore = [{
            Yoji3DModelCache.shared = cache
            Yoji3DMountDeadline.defaultDuration = duration
            Yoji3DRealityHost.playedFramesBeforeReveal = played
            Yoji3DSceneHost.posedFramesBeforeReveal = posed
            Yoji3DSceneKitView.loadScene = loadScene
            Yoji3DSceneStage.knownUnrenderable = unrenderable
        }]
        let realityGate = RealityGate(), sceneGate = SceneGate()
        self.realityGate = realityGate
        self.sceneGate = sceneGate
        Yoji3DModelCache.shared = Yoji3DModelCache { try await realityGate.load($0) }
        Yoji3DSceneKitView.loadScene = { try sceneGate.load($0) }
        Yoji3DSceneStage.knownUnrenderable = false
        Yoji3DRealityHost.created = 0
        Yoji3DSceneHost.created = 0
    }

    override func tearDown() async throws {
        sceneGate.finish(.failure(CancellationError()))
        realityGate.finish(.failure(CancellationError()))
        windows.forEach { $0.orderOut(nil) }
        windows = []
        restore.forEach { $0() }
    }

    private static func syntheticScene() -> SCNScene {
        let scene = SCNScene()
        let node = SCNNode(geometry: SCNSphere(radius: 1))
        let bob = CABasicAnimation(keyPath: "position.y")
        bob.fromValue = 0
        bob.toValue = 1
        bob.duration = 8
        node.addAnimation(SCNAnimation(caAnimation: bob), forKey: "bob")
        scene.rootNode.addChildNode(node)
        return scene
    }

    private func mount(_ renderer: Renderer, _ model: Model, _ failures: Failures) throws {
        let manifest = try Yoji3DClipManifest.load()
        let root = Root(model: model, renderer: renderer) { mood in
            Yoji3DClipContext(
                driver: Yoji3DClipDriver(manifest: manifest, mood: mood), cheerTaps: 0,
                placeholder: Yoji3DStaticView(mood: mood, size: 160, interactive: false, label: ""),
                showsPlaceholder: false, onFailure: { failures.errors.append($0) }
            )
        }
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 320, height: 320), styleMask: [.titled], backing: .buffered, defer: false)
        window.contentViewController = NSHostingController(rootView: root)
        window.orderFrontRegardless()
        windows.append(window)
    }

    private func release(_ renderer: Renderer, success: Bool) throws {
        switch renderer {
        case .reality:
            realityGate.finish(success ? .success(try Entity.load(contentsOf: XCTUnwrap(Yoji3DResources.fluffyModelURL))) : .failure(CocoaError(.fileReadCorruptFile)))
        case .sceneKit:
            sceneGate.finish(success ? .success(Self.syntheticScene()) : .failure(CocoaError(.fileReadCorruptFile)))
        }
    }

    private func created(_ renderer: Renderer) -> Int { renderer == .reality ? Yoji3DRealityHost.created : Yoji3DSceneHost.created }

    private func container() -> Yoji3DLiveContainer? {
        func find(_ view: NSView) -> Yoji3DLiveContainer? {
            if let found = view as? Yoji3DLiveContainer { return found }
            for child in view.subviews { if let found = find(child) { return found } }
            return nil
        }
        return windows.last?.contentView.flatMap(find)
    }

    private func attachedPose(_ renderer: Renderer) -> Int? {
        guard let live = container()?.live else { return nil }
        switch renderer {
        case .reality: return ((live as? MTKView)?.delegate as? Yoji3DRealityHost)?.poseGeneration
        case .sceneKit: return ((live as? SCNView)?.delegate as? Yoji3DSceneHost)?.poseGeneration
        }
    }

    @discardableResult
    private func until(_ seconds: Double, _ condition: () -> Bool) async -> Bool {
        let end = Date().addingTimeInterval(seconds)
        while !condition() {
            if Date() > end { return false }
            try? await Task.sleep(for: .milliseconds(20))
        }
        return true
    }

    private func pushAndPop(_ model: Model) async {
        let appeared = model.appeared, disappeared = model.disappeared
        model.path = [1]
        await until(2) { model.disappeared > disappeared }
        model.path = []
        await until(2) { model.appeared > appeared }
        XCTAssertGreaterThan(model.disappeared, disappeared, "the push hid the root")
        XCTAssertGreaterThan(model.appeared, appeared, "the pop showed the root again")
    }

    private func popBeforeLoadRearmsTheDeadline(_ renderer: Renderer) async throws {
        Yoji3DMountDeadline.defaultDuration = .milliseconds(1500)
        let model = Model(), failures = Failures()
        try mount(renderer, model, failures)
        try await Task.sleep(for: .milliseconds(200))
        await pushAndPop(model)
        await until(4) { !failures.errors.isEmpty }
        try await Task.sleep(for: .milliseconds(500))
        XCTAssertEqual(failures.errors.count, 1, "returning before the load still falls back once at the deadline")
        XCTAssertEqual(created(renderer), 0)
    }

    private func popAfterHostBeforeFirstDrawKeepsTheHost(_ renderer: Renderer) async throws {
        Yoji3DMountDeadline.defaultDuration = .milliseconds(2500)
        Yoji3DRealityHost.playedFramesBeforeReveal = 100_000
        Yoji3DSceneHost.posedFramesBeforeReveal = 100_000
        let model = Model(), failures = Failures()
        try mount(renderer, model, failures)
        try await Task.sleep(for: .milliseconds(100))
        try release(renderer, success: true)
        let met1 = await until(4) { created(renderer) == 1 }
        XCTAssertTrue(met1)
        await pushAndPop(model)
        XCTAssertEqual(created(renderer), 1, "a reappearing view keeps its host instead of loading a second one")
        await until(5) { !failures.errors.isEmpty }
        try await Task.sleep(for: .milliseconds(500))
        XCTAssertEqual(failures.errors.count, 1, "an unrevealed host returning from a push is still bounded by one deadline")
    }

    private func popAfterRevealKeepsMoodsOnTheAttachedHost(_ renderer: Renderer) async throws {
        let model = Model(), failures = Failures()
        try mount(renderer, model, failures)
        try release(renderer, success: true)
        guard await until(8, { container()?.isRevealed == true }) else {
            throw XCTSkip("this test window never drew a frame, so the reveal case is left to the simulator harness")
        }
        await pushAndPop(model)
        XCTAssertEqual(created(renderer), 1)
        let before = try XCTUnwrap(attachedPose(renderer))
        model.mood = .cheer
        let met2 = await until(3) { (attachedPose(renderer) ?? 0) > before }
        XCTAssertTrue(met2, "a mood after the pop drives the host on screen")
        XCTAssertTrue(failures.errors.isEmpty)
    }

    private func lateResultsAfterTheDeadlineAreDropped(_ renderer: Renderer, success: Bool) async throws {
        Yoji3DMountDeadline.defaultDuration = .milliseconds(500)
        let model = Model(), failures = Failures()
        try mount(renderer, model, failures)
        let met3 = await until(3) { failures.errors.count == 1 }
        XCTAssertTrue(met3)
        try release(renderer, success: success)
        try await Task.sleep(for: .milliseconds(800))
        XCTAssertEqual(failures.errors.count, 1, "a late \(success ? "success" : "error") never fails twice")
        XCTAssertEqual(created(renderer), 0, "a late load never mounts")
    }

    func testRealityPopBeforeLoadRearmsTheDeadline() async throws { try await popBeforeLoadRearmsTheDeadline(.reality) }
    func testSceneKitPopBeforeLoadRearmsTheDeadline() async throws { try await popBeforeLoadRearmsTheDeadline(.sceneKit) }
    func testRealityPopAfterHostBeforeFirstDrawKeepsTheHost() async throws { try await popAfterHostBeforeFirstDrawKeepsTheHost(.reality) }
    func testSceneKitPopAfterHostBeforeFirstDrawKeepsTheHost() async throws { try await popAfterHostBeforeFirstDrawKeepsTheHost(.sceneKit) }
    func testRealityPopAfterRevealKeepsMoodsOnTheAttachedHost() async throws { try await popAfterRevealKeepsMoodsOnTheAttachedHost(.reality) }
    func testSceneKitPopAfterRevealKeepsMoodsOnTheAttachedHost() async throws { try await popAfterRevealKeepsMoodsOnTheAttachedHost(.sceneKit) }
    func testRealityLateSuccessAndErrorAreDropped() async throws {
        try await lateResultsAfterTheDeadlineAreDropped(.reality, success: true)
        try await tearDown(); try await setUp()
        try await lateResultsAfterTheDeadlineAreDropped(.reality, success: false)
    }
    func testSceneKitLateSuccessAndErrorAreDropped() async throws {
        try await lateResultsAfterTheDeadlineAreDropped(.sceneKit, success: true)
        try await tearDown(); try await setUp()
        try await lateResultsAfterTheDeadlineAreDropped(.sceneKit, success: false)
    }
}
#endif
