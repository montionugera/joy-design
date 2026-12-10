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
    @MainActor func testRealityStageLightsTheModelWithFourWhiteStudioLights() throws {
        guard #available(iOS 18.0, macOS 15.0, *) else { throw XCTSkip("RealityRenderer needs iOS 18 / macOS 15") }
        let prototype = ModelEntity(mesh: .generateBox(size: 1))
        let stage = Yoji3DRealityStage(prototype: prototype)
        let lights = stage.root.children.compactMap { $0 as? DirectionalLight }
        XCTAssertEqual(lights.map(\.light.intensity), [4200, 2600, 2000, 1600])
        XCTAssertEqual(lights.map(\.position), Yoji3DRealityStage.studioLights.map(\.position))
        XCTAssertEqual(
            Yoji3DRealityStage.studioLights.map(\.position),
            [[2.0, 2.6, 3.0], [-2.4, 1.2, 2.2], [0.0, 2.4, -2.4], [0.0, -2.0, 2.4]]
        )
        XCTAssertEqual(Yoji3DRealityStage.studioLights.map(\.target), [.zero, .zero, [0, 0.15, 0], [0, 0.1, 0]])
        for light in lights {
            XCTAssertEqual(light.light.color.cgColor.components.map { Array($0.prefix(3)) }, [1, 1, 1])
        }
        XCTAssertTrue(stage.model is ModelEntity)
        XCTAssertFalse(stage.model === prototype, "each view plays its own clone")
        XCTAssertTrue(stage.model.parent === stage.root)
        let cameras = stage.root.children.compactMap { $0 as? PerspectiveCamera }
        XCTAssertEqual(cameras.count, 1)
        XCTAssertTrue(cameras.first === stage.camera)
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
