import XCTest
import SwiftUI
@testable import JoyDesign

final class YojiRigViewTests: XCTestCase {
    func testDefaultsMatchTheWebRig() {
        let rig = YojiRigView()
        XCTAssertEqual(rig.shape, .honey)
        XCTAssertEqual(rig.color, .honey)
        XCTAssertEqual(rig.mood, .idle)
        XCTAssertEqual(rig.resolvedEyes, .neutral)
        XCTAssertEqual(rig.resolvedFinish, .flat)
        XCTAssertEqual(rig.resolvedSize, 64)
        XCTAssertFalse(rig.interactive)
        XCTAssertNil(rig.accessory)
        XCTAssertTrue(rig.isDecorative)
    }

    func testLaunchSetCounts() {
        XCTAssertEqual(YojiRigView.BodyShape.allCases.count, 16)
        XCTAssertEqual(YojiRigView.PlushSet.allCases.count, 2)
        XCTAssertEqual(YojiRigView.PlushPalette.allCases.count, 3)
        XCTAssertEqual(YojiRigView.Palette.allCases.count, 5)
        XCTAssertEqual(YojiRigView.Eyes.allCases.count, 12)
        XCTAssertEqual(YojiRigView.Mood.allCases.count, 6)
        XCTAssertEqual(YojiRigView.Mood.tryAgain.rawValue, "try-again")
    }

    func testMoodPicksEyesAndEyesOverride() {
        let expected: [YojiRigView.Mood: YojiRigView.Eyes] = [
            .idle: .neutral, .thinking: .thinking, .cheer: .happy, .tryAgain: .shy, .sleepy: .sleepy, .focused: .focused,
        ]
        for (mood, eyes) in expected { XCTAssertEqual(YojiRigView(mood: mood).resolvedEyes, eyes, mood.rawValue) }
        XCTAssertEqual(YojiRigView(mood: .cheer, eyes: .wink).resolvedEyes, .wink)
    }

    func testPlushLoadsFromTheBundleAndSizeClamps() {
        XCTAssertEqual(YojiRigView(finish: .plush).resolvedFinish, .plush)
        XCTAssertEqual(YojiRigView(finish: .flat).resolvedFinish, .flat)
        XCTAssertEqual(YojiRigView(size: 3).resolvedSize, 24)
        XCTAssertEqual(YojiRigView(size: 999).resolvedSize, 256)
        XCTAssertEqual(YojiRigView(size: .nan).resolvedSize, 64)
        XCTAssertEqual(YojiRigView(size: 100.4).resolvedSize, 100)
    }

    func testLabelMakesItAnImageEmptyIsDecorative() {
        XCTAssertTrue(YojiRigView(label: "").isDecorative)
        XCTAssertTrue(YojiRigView(label: "   ").isDecorative)
        let named = YojiRigView(label: " Yoji ")
        XCTAssertFalse(named.isDecorative)
        XCTAssertEqual(named.accessibilityText, "Yoji")
    }

    func testAccessoryNeedsShowBubbleAndAMatchingMood() {
        XCTAssertEqual(YojiRigView(mood: .thinking, showBubble: true).accessory, .dots)
        XCTAssertEqual(YojiRigView(mood: .sleepy, showBubble: true).accessory, .zz)
        XCTAssertEqual(YojiRigView(mood: .cheer, showBubble: true).accessory, .sparkles)
        XCTAssertEqual(YojiRigView(mood: .cheer).accessory, .sparkles, "cheer sparkles need no showBubble (design 3.3)")
        XCTAssertNil(YojiRigView(mood: .focused, showBubble: true).accessory)
        XCTAssertNil(YojiRigView(mood: .thinking).accessory)
    }

    func testTilt() {
        XCTAssertEqual(YojiRigView(mood: .thinking).tiltDegrees, 3)
        XCTAssertEqual(YojiRigView(mood: .tryAgain).tiltDegrees, -4)
        XCTAssertEqual(YojiRigView().tiltDegrees, 0)
    }

    func testReducedMotionDisablesBlinkGazeAndHop() {
        for mood in YojiRigView.Mood.allCases {
            let plan = YojiMotion.plan(mood: mood, reduceMotion: true)
            XCTAssertFalse(plan.blinks, mood.rawValue)
            XCTAssertFalse(plan.saccades, mood.rawValue)
            XCTAssertFalse(plan.glances, mood.rawValue)
            XCTAssertFalse(plan.followsPointer, mood.rawValue)
            XCTAssertFalse(plan.hops, mood.rawValue)
            XCTAssertEqual(plan.staticGlance, mood == .thinking, mood.rawValue)
            XCTAssertFalse(plan.hopsOnEntry || plan.breathes, mood.rawValue)
        }
        XCTAssertTrue(YojiMotion.plan(mood: .cheer, reduceMotion: false).hopsOnEntry)
        XCTAssertTrue(YojiMotion.plan(mood: .sleepy, reduceMotion: false).breathes)
        XCTAssertFalse(YojiMotion.plan(mood: .idle, reduceMotion: false).hopsOnEntry || YojiMotion.plan(mood: .idle, reduceMotion: false).breathes)
        XCTAssertEqual(YojiTiming.breatheMs, 3400)
        XCTAssertEqual(YojiTiming.morphMs, 180)
        let idle = YojiMotion.plan(mood: .idle, reduceMotion: false)
        XCTAssertTrue(idle.blinks && idle.saccades && idle.followsPointer && idle.hops)
        XCTAssertFalse(idle.glances)
        let thinking = YojiMotion.plan(mood: .thinking, reduceMotion: false)
        XCTAssertTrue(thinking.glances && thinking.blinks)
        XCTAssertFalse(thinking.saccades || thinking.followsPointer)
    }

    func testTimingMatchesTheWebHelper() {
        XCTAssertEqual(YojiMotion.nextBlinkDelay(r: 0), 3200)
        XCTAssertEqual(YojiMotion.nextBlinkDelay(r: 1), 5800)
        for r in stride(from: 0.0, to: 1.0, by: 0.05) {
            let d = YojiMotion.nextBlinkDelay(r: r)
            XCTAssertTrue(d >= 3200 && d <= 5800)
        }
        XCTAssertTrue(YojiMotion.isDoubleBlink(r: 0.19))
        XCTAssertFalse(YojiMotion.isDoubleBlink(r: 0.2))
        XCTAssertEqual(YojiTiming.blinkMs, 140)
        XCTAssertEqual(YojiTiming.doubleBlinkGapMs, 180)
        XCTAssertEqual(YojiMotion.nextSaccadeDelay(r: 0), 4000)
        XCTAssertEqual(YojiMotion.nextSaccadeDelay(r: 1), 6000)
        XCTAssertEqual(YojiTiming.glanceHoldMs, 1200)
        XCTAssertEqual(YojiTiming.hopMs, 320)
    }

    func testGazeIsClamped() {
        XCTAssertEqual(YojiMotion.clampGaze(CGSize(width: 10, height: -10)), CGSize(width: 3.5, height: -3.5))
        XCTAssertEqual(YojiMotion.clampGaze(CGSize(width: CGFloat.nan, height: CGFloat.infinity)), .zero)
        XCTAssertEqual(YojiMotion.gazeToward(dx: 9000, dy: -9000), CGSize(width: 3.5, height: -3.5))
        for r in stride(from: 0.0, through: 1.0, by: 0.1) {
            let t = YojiMotion.saccadeTarget(rx: r, ry: 1 - r)
            XCTAssertTrue(abs(t.width) <= 3.5 && abs(t.height) <= 3.5)
        }
    }

    func testThinkingGlanceIsUpRightOrUpLeftAt15To20Degrees() {
        for r in [0.0, 0.5, 0.999] {
            for side in [YojiMotion.GlanceSide.upRight, .upLeft] {
                let g = YojiMotion.glance(side, r: r)
                XCTAssertLessThan(g.height, 0, "always up")
                XCTAssertTrue(side == .upRight ? g.width > 0 : g.width < 0)
                let deg = atan2(-g.height, abs(g.width)) * 180 / .pi
                XCTAssertTrue(deg >= 15 - 1e-9 && deg <= 20 + 1e-9, "\(deg)")
            }
        }
    }

    func testGeometryParsesForEveryShapeAndEyePreset() {
        for shape in YojiRigView.BodyShape.allCases {
            let body = try! XCTUnwrap(YojiRigGeometry.bodies[shape.rawValue])
            let bounds = YojiPath.parse(body.path).boundingRect
            XCTAssertGreaterThan(bounds.width, 50, shape.rawValue)
            XCTAssertTrue(CGRect(x: 0, y: 0, width: 100, height: 100).contains(bounds), shape.rawValue)
            XCTAssertFalse(YojiPath.parse(body.shine).isEmpty)
        }
        for eyes in YojiRigView.Eyes.allCases {
            let pair = try! XCTUnwrap(YojiRigGeometry.eyes[eyes.rawValue])
            XCTAssertEqual(pair.count, 2, eyes.rawValue)
            for eye in pair {
                let b = YojiPath.parse(eye.path).boundingRect
                XCTAssertTrue(b.width > 0 || b.height > 0, eyes.rawValue)
                XCTAssertTrue(CGRect(x: 0, y: 0, width: 100, height: 100).contains(b), eyes.rawValue)
            }
        }
        XCTAssertEqual(YojiPath.parse("M10 10L20 -5").boundingRect, CGRect(x: 10, y: -5, width: 10, height: 15))
    }

    func testGradientFollowsTheBodyBoxLikeTheWebObjectBoundingBox() {
        let g = YojiRigView.gradientFrame(for: CGRect(x: 8, y: 24, width: 84, height: 56))
        XCTAssertEqual(g.center.x, 8 + 0.38 * 84, accuracy: 1e-9)
        XCTAssertEqual(g.center.y, 24 + 0.3 * 56, accuracy: 1e-9)
        XCTAssertEqual(g.radius, 0.78 * 84, accuracy: 1e-9)
    }

    func testPaletteUsesTheTokenRamps() {
        XCTAssertEqual(YojiRigView(color: .honey).palette, [JoyColorRamps.honey300, JoyColorRamps.honey500, JoyColorRamps.honey700])
        XCTAssertEqual(YojiRigView(color: .coral).palette[1], JoyColorRamps.coral500)
        XCTAssertEqual(YojiRigView(color: .cobalt).palette[1], JoyColorRamps.cobalt500)
        XCTAssertEqual(YojiRigView(color: .violet).palette[1], JoyColorRamps.violet500)
        XCTAssertEqual(YojiRigView(color: .lime).palette[1], JoyColorRamps.lime500)
    }

    @MainActor
    func testEveryShapeAndEyePresetRenders() {
        for shape in YojiRigView.BodyShape.allCases {
            for eyes in YojiRigView.Eyes.allCases {
                let renderer = ImageRenderer(content: YojiRigView(shape: shape, eyes: eyes, size: 48))
                let image = renderer.cgImage
                XCTAssertNotNil(image, "\(shape.rawValue)/\(eyes.rawValue)")
                XCTAssertEqual(image?.width, Int(48 * renderer.scale))
            }
        }
    }

    func testPlushPictureNamesAndFlatFallback() {
        XCTAssertEqual(YojiRigView(finish: .plush).plushResourceName, "yoji-fluffy-honey")
        XCTAssertEqual(YojiRigView(shape: .cloud, finish: .plush, set: .velvet).plushResourceName, "yoji-velvet-cloud")
        XCTAssertEqual(YojiRigView(shape: .star, finish: .plush, set: .velvet).plushResourceName, "yoji-fluffy-star", "velvet borrows fluffy")
        for shape in YojiRigView.BodyShape.allCases {
            for set in YojiRigView.PlushSet.allCases {
                let rig = YojiRigView(shape: shape, finish: .plush, set: set, palette: .cozy, color: .violet)
                XCTAssertEqual(rig.resolvedFinish, .plush, rig.plushResourceName)
                XCTAssertEqual(YojiPlush.master(rig.plushResourceName)?.width, 384, rig.plushResourceName)
            }
        }
        XCTAssertNil(YojiPlush.tinted("yoji-fluffy-missing", tint: "soft/honey"), "a missing picture means flat")
        XCTAssertNil(YojiPlush.tinted("yoji-fluffy-honey", tint: "neon/honey"))
    }

    func testTintTablesMatchTheWebFilter() {
        XCTAssertEqual(YojiRigGeometry.tintTables.count, 15)
        let t = try! XCTUnwrap(YojiRigGeometry.tintTables["soft/honey"])
        XCTAssertEqual(t.map(\.count), [33, 33, 33])
        XCTAssertEqual([t[0][0], t[1][0], t[2][0]], [0.25, 0.155, 0.009])
        XCTAssertEqual([t[0][16], t[1][16], t[2][16]], [0.806, 0.563, 0.08])
        XCTAssertEqual([t[0][32], t[1][32], t[2][32]], [1.0, 0.968, 0.849])
        XCTAssertEqual(YojiPlush.lookup([0, 1], 0.25), 0.25, accuracy: 1e-12)
        XCTAssertEqual(YojiPlush.lookup(t[0], 0.5), 0.806, accuracy: 1e-12)
        XCTAssertEqual(YojiPlush.lookup(t[0], 2), 1.0, accuracy: 1e-12)
    }

    func testTintedPixelsFollowTheLuminanceRamp() throws {
        let master = try XCTUnwrap(YojiPlush.master("yoji-fluffy-square"))
        let tinted = try XCTUnwrap(YojiPlush.tinted("yoji-fluffy-square", tint: "vivid/cobalt"))
        XCTAssertEqual([tinted.width, tinted.height], [master.width, master.height])
        let srgb = try XCTUnwrap(CGColorSpace(name: CGColorSpace.sRGB))
        func pixel(_ image: CGImage) -> [Double] {
            var px = [UInt8](repeating: 0, count: 4)
            let ctx = CGContext(data: &px, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: srgb,
                                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            ctx.draw(image, in: CGRect(x: -192, y: -192, width: image.width, height: image.height))
            return px.map(Double.init)
        }
        let src = pixel(master)
        let out = pixel(tinted)
        let a = src[3]
        XCTAssertGreaterThan(a, 200, "the centre of the square is (nearly) opaque fur")
        XCTAssertEqual(out[3], a, "alpha is kept")
        let l = (0.36 * src[0] + 0.54 * src[1] + 0.10 * src[2]) / a
        let table = YojiRigGeometry.tintTables["vivid/cobalt"]!
        for c in 0..<3 { XCTAssertEqual(out[c], (YojiPlush.lookup(table[c], l) * a).rounded(), accuracy: 1.5) }
        XCTAssertGreaterThan(out[2], out[0], "cobalt is blue")
    }

    @MainActor
    func testEveryShapeRendersPlush() {
        for shape in YojiRigView.BodyShape.allCases {
            let renderer = ImageRenderer(content: YojiRigView(shape: shape, finish: .plush, palette: .vivid, color: .coral, eyes: .happy, size: 64))
            XCTAssertEqual(renderer.cgImage?.width, Int(64 * renderer.scale), shape.rawValue)
        }
    }

    func testEyeTonesMatchTheWebPolarity() {
        let cream: Set<String> = ["flat/cobalt", "flat/violet", "vivid/cobalt", "vivid/violet"]
        let keys = YojiRigView.Palette.allCases.flatMap { c in
            ["flat/\(c.rawValue)"] + YojiRigView.PlushPalette.allCases.map { "\($0.rawValue)/\(c.rawValue)" }
        }
        XCTAssertEqual(Set(YojiRigGeometry.eyeTones.keys), Set(keys))
        XCTAssertEqual(YojiRigGeometry.eyeTones.count, 20)
        for key in keys {
            XCTAssertEqual(YojiRigGeometry.eyeTones[key], cream.contains(key) ? "cream" : "ink", key)
        }
    }

    func testEyeToneFollowsTheResolvedFinish() {
        let plush = YojiRigView(finish: .plush, palette: .cozy, color: .cobalt)
        XCTAssertEqual(plush.resolvedFinish, .plush)
        XCTAssertEqual(plush.eyeTone, "ink")
        let flat = YojiRigView(finish: .flat, palette: .cozy, color: .cobalt)
        XCTAssertEqual(flat.resolvedFinish, .flat)
        XCTAssertEqual(flat.eyeTone, "cream", "flat ignores the plush palette")
        XCTAssertEqual(YojiRigView.eyeTone(color: .cobalt, palette: .cozy, plush: false), "cream", "a failed plush picture draws flat cobalt")
    }

    func testFlatShineAndZzMatchTheWebRig() {
        XCTAssertEqual(YojiRigView.flatShineOpacity, 0.28)
        for theme in [JoyThemeTokens.light, JoyThemeTokens.dark] {
            XCTAssertEqual(YojiRigView.zzColor(theme), theme.textSecondary)
            XCTAssertNotEqual(YojiRigView.zzColor(theme), theme.textMuted)
        }
    }
}
