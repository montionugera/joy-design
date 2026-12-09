import ImageIO
import SwiftUI

/// F-108: SwiftUI mirror of the web `<YojiRig />`. Geometry and timing come from YojiRigGeometry.g.swift,
/// which is generated from the same JS the Svelte and React rigs render. Colors come from JoyColorRamps.
public struct YojiRigView: View {
    public enum BodyShape: String, CaseIterable, Sendable {
        case honey, capsule, cloud, drop, squircle, circle, pebble, triangle, hexagon, square, diamond, pentagon, ghost, jelly, octopus, star
    }
    public enum Finish: String, CaseIterable, Sendable { case flat, plush }
    /// F-110 plush picture set. Velvet covers the 5 canonical shapes; the others use fluffy.
    public enum PlushSet: String, CaseIterable, Sendable { case fluffy, velvet }
    /// F-110 plush tint palette for the named colors.
    public enum PlushPalette: String, CaseIterable, Sendable { case soft, vivid, cozy }
    public enum Palette: String, CaseIterable, Sendable { case honey, cobalt, violet, lime, coral }
    public enum Mood: String, CaseIterable, Sendable { case idle, thinking, cheer, tryAgain = "try-again", sleepy, focused }
    public enum Eyes: String, CaseIterable, Sendable {
        case neutral, curious, chill, wink, happy, focused, thinking, shy, sleepy, surprised, sparkle, oops
    }
    public enum Accessory: String, Sendable { case dots, zz, sparkles }

    public let shape: BodyShape
    public let finish: Finish
    public let plushSet: PlushSet
    public let plushPalette: PlushPalette
    public let color: Palette
    public let mood: Mood
    public let eyes: Eyes?
    public let size: CGFloat
    public let interactive: Bool
    public let showBubble: Bool
    public let label: String

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var colorScheme
    @State private var blink = false
    @State private var gaze = CGSize.zero
    @State private var hopScale: CGFloat = 1
    @State private var breath = false
    @State private var morph: CGFloat = 1

    public init(
        shape: BodyShape = .honey,
        finish: Finish = .flat,
        set: PlushSet = .fluffy,
        palette: PlushPalette = .soft,
        color: Palette = .honey,
        mood: Mood = .idle,
        eyes: Eyes? = nil,
        size: CGFloat = 64,
        interactive: Bool = false,
        showBubble: Bool = false,
        label: String = ""
    ) {
        self.shape = shape
        self.finish = finish
        self.plushSet = set
        self.plushPalette = palette
        self.color = color
        self.mood = mood
        self.eyes = eyes
        self.size = size
        self.interactive = interactive
        self.showBubble = showBubble
        self.label = label
    }

    public var resolvedEyes: Eyes { eyes ?? Eyes(rawValue: YojiRigGeometry.moodEyes[mood.rawValue] ?? "") ?? .neutral }
    /// Plush when asked for and its picture loads from Bundle.module; otherwise flat.
    public var resolvedFinish: Finish { plushImage == nil ? .flat : .plush }
    /// F-112 eye polarity ("ink" or "cream") for the finish actually drawn, so a plush fallback uses the flat tone.
    public var eyeTone: String { Self.eyeTone(color: color, palette: plushPalette, plush: resolvedFinish == .plush) }
    /// Flat top highlight opacity (web: .joy-yoji__shine), low enough not to wash out the upper eye strokes.
    static let flatShineOpacity = 0.28
    /// zZ stroke color; text-secondary stays legible on dark backgrounds (web: .joy-yoji__zz path).
    static func zzColor(_ theme: JoyThemeTokens) -> SwiftUI.Color { theme.textSecondary }
    static func eyeTone(color: Palette, palette: PlushPalette, plush: Bool) -> String {
        YojiRigGeometry.eyeTones["\(plush ? palette.rawValue : "flat")/\(color.rawValue)"] ?? "cream"
    }
    /// Bundle resource name of the plush picture: velvet only for the shapes it covers.
    public var plushResourceName: String {
        let set: PlushSet = plushSet == .velvet && YojiRigGeometry.velvetShapes.contains(shape.rawValue) ? .velvet : .fluffy
        return "yoji-\(set.rawValue)-\(shape.rawValue)"
    }
    var plushImage: CGImage? {
        finish == .plush ? YojiPlush.tinted(plushResourceName, tint: "\(plushPalette.rawValue)/\(color.rawValue)") : nil
    }
    public var resolvedSize: CGFloat { Self.resolvedSize(size) }
    static func resolvedSize(_ size: CGFloat) -> CGFloat { size.isFinite ? min(256, max(24, size.rounded())) : 64 }
    public var accessibilityText: String { label.trimmingCharacters(in: .whitespacesAndNewlines) }
    public var isDecorative: Bool { accessibilityText.isEmpty }
    /// Cheer sparkles always show (design §3.3); the thinking dots and zZ need showBubble (§3.4).
    public var accessory: Accessory? {
        mood == .cheer || showBubble ? YojiRigGeometry.moodAccessory[mood.rawValue].flatMap(Accessory.init(rawValue:)) : nil
    }
    public var tiltDegrees: Double { mood == .thinking ? 3 : mood == .tryAgain ? -4 : 0 }

    public var body: some View {
        let side = resolvedSize
        let theme = colorScheme == .dark ? JoyThemeTokens.dark : JoyThemeTokens.light
        let plan = YojiMotion.plan(mood: mood, reduceMotion: reduceMotion)
        let face = YojiRigGeometry.bodies[shape.rawValue].map { UnitPoint(x: ($0.faceX + $0.faceSize / 2) / 100, y: ($0.faceY + $0.faceSize / 2) / 100) } ?? .center
        let plush = plushImage
        ZStack {
            if let plush {
                Image(decorative: plush, scale: 1).resizable().interpolation(.high)
            } else {
                Canvas { ctx, canvas in drawBody(in: &ctx, side: canvas.width) }
            }
            Canvas { ctx, canvas in drawEyes(in: &ctx, side: canvas.width, plush: plush != nil) }
                .scaleEffect(x: 1, y: (blink ? 0.08 : 1) * morph, anchor: face)
                .opacity(Double(0.4 + 0.6 * (morph - 0.6) / 0.4))
                .offset(gaze)
            if accessory == .zz || (accessory == .sparkles && !reduceMotion) {
                Canvas { ctx, canvas in drawAccessory(in: &ctx, side: canvas.width, theme: theme) }
            }
        }
        .frame(width: side, height: side)
        .modifier(YojiAccessibility(text: accessibilityText))
        .scaleEffect(plan.breathes ? (breath ? 1.03 : 0.97) : 1)
        .scaleEffect(x: 1, y: hopScale, anchor: .bottom)
        .rotationEffect(.degrees(tiltDegrees), anchor: .bottom)
        .overlay(alignment: .topTrailing) {
            if accessory == .dots {
                YojiThinkingBubble(reduceMotion: reduceMotion, theme: theme).offset(x: side * 0.14, y: -side * 0.08)
            }
        }
        .onContinuousHover { phase in
            guard interactive, plan.followsPointer else { return }
            if case .active(let p) = phase {
                withAnimation(.easeOut(duration: 0.24)) { gaze = YojiMotion.gazeToward(dx: p.x - side / 2, dy: p.y - side / 2) }
            }
        }
        .modifier(YojiTapGuard(interactive: interactive) { Task { await hopOnce() } })
        .onChange(of: resolvedEyes) {
            guard !reduceMotion else { return }
            morph = 0.6
            withAnimation(.easeOut(duration: YojiTiming.morphMs / 1000)) { morph = 1 }
        }
        .task(id: "\(mood.rawValue)|\(reduceMotion)") { await runMotion() }
    }

    private var ramp: (hi: Color, mid: Color, lo: Color) {
        switch color {
        case .honey: (JoyColorRamps.honey300, JoyColorRamps.honey500, JoyColorRamps.honey700)
        case .cobalt: (JoyColorRamps.cobalt300, JoyColorRamps.cobalt500, JoyColorRamps.cobalt700)
        case .violet: (JoyColorRamps.violet300, JoyColorRamps.violet500, JoyColorRamps.violet700)
        case .lime: (JoyColorRamps.lime300, JoyColorRamps.lime500, JoyColorRamps.lime700)
        case .coral: (JoyColorRamps.coral300, JoyColorRamps.coral500, JoyColorRamps.coral700)
        }
    }

    public var palette: [Color] { [ramp.hi, ramp.mid, ramp.lo] }

    /// Matches the web radialGradient (objectBoundingBox): centre at 38% / 30% of the body box, radius 78% of it.
    static func gradientFrame(for body: CGRect) -> (center: CGPoint, radius: CGFloat) {
        (CGPoint(x: body.minX + 0.38 * body.width, y: body.minY + 0.3 * body.height), 0.78 * max(body.width, body.height))
    }

    private func drawBody(in ctx: inout GraphicsContext, side: CGFloat) {
        guard let body = YojiRigGeometry.bodies[shape.rawValue] else { return }
        ctx.scaleBy(x: side / 100, y: side / 100)
        let bodyPath = YojiPath.parse(body.path)
        let r = ramp
        let g = Self.gradientFrame(for: bodyPath.boundingRect)
        let stops = Gradient(stops: [.init(color: r.hi, location: 0), .init(color: r.mid, location: 0.55), .init(color: r.lo, location: 1)])
        ctx.fill(bodyPath, with: .radialGradient(stops, center: g.center, startRadius: 0, endRadius: g.radius))
        ctx.stroke(bodyPath, with: .color(r.hi.opacity(0.7)), lineWidth: 1.5)
        ctx.fill(YojiPath.parse(body.shine), with: .color(JoyColorRamps.cream50.opacity(Self.flatShineOpacity)))
    }

    private func drawEyes(in ctx: inout GraphicsContext, side: CGFloat, plush: Bool) {
        guard let body = YojiRigGeometry.bodies[shape.rawValue] else { return }
        ctx.scaleBy(x: side / 100, y: side / 100)
        ctx.translateBy(x: body.faceX, y: body.faceY)
        ctx.scaleBy(x: body.faceSize / 100, y: body.faceSize / 100)
        let line = StrokeStyle(lineWidth: 7, lineCap: .round, lineJoin: .round)
        let eyes = YojiRigGeometry.eyes[resolvedEyes.rawValue] ?? []
        // The shadow takes the opposite polarity of the eyes and is stronger on plush fur (web: .joy-yoji--eyes-*).
        let ink = Self.eyeTone(color: color, palette: plushPalette, plush: plush) == "ink"
        let (eyeColor, shadowColor) = ink ? (JoyColorRamps.ink500, JoyColorRamps.cream50) : (JoyColorRamps.cream50, JoyColorRamps.ink500)
        for (offset, tint) in [(3.0, shadowColor.opacity(plush ? 0.34 : 0.28)), (0.0, eyeColor)] {
            for eye in eyes {
                let p = YojiPath.parse(eye.path).offsetBy(dx: 0, dy: offset)
                if eye.isLine { ctx.stroke(p, with: .color(tint), style: line) } else { ctx.fill(p, with: .color(tint)) }
            }
        }
    }

    private func drawAccessory(in ctx: inout GraphicsContext, side: CGFloat, theme: JoyThemeTokens) {
        ctx.scaleBy(x: side / 100, y: side / 100)
        switch accessory {
        case .zz:
            for d in YojiRigGeometry.zz { ctx.stroke(YojiPath.parse(d), with: .color(Self.zzColor(theme)), style: StrokeStyle(lineWidth: 1.6, lineCap: .round, lineJoin: .round)) }
        case .sparkles:
            for d in YojiRigGeometry.sparkles { ctx.fill(YojiPath.parse(d), with: .color(theme.accentBase)) }
        default:
            break
        }
    }

    private func sleep(ms: Double) async -> Bool {
        try? await Task.sleep(nanoseconds: UInt64(ms * 1_000_000))
        return !Task.isCancelled
    }

    /// The web hop: scaleY 1 -> 0.94 -> 1.06 -> 1 over 320ms, from the bottom edge.
    private func hopOnce() async {
        guard YojiMotion.plan(mood: mood, reduceMotion: reduceMotion).hops, hopScale == 1 else { return }
        let step = YojiTiming.hopMs * 0.3
        withAnimation(.easeOut(duration: step / 1000)) { hopScale = 0.94 }
        guard await sleep(ms: step) else { hopScale = 1; return }
        withAnimation(.easeOut(duration: step / 1000)) { hopScale = 1.06 }
        guard await sleep(ms: step) else { hopScale = 1; return }
        withAnimation(.easeOut(duration: (YojiTiming.hopMs - 2 * step) / 1000)) { hopScale = 1 }
    }

    private func runMotion() async {
        let plan = YojiMotion.plan(mood: mood, reduceMotion: reduceMotion)
        var still = Transaction(animation: nil)
        still.disablesAnimations = true
        withTransaction(still) {
            blink = false
            breath = false
            hopScale = 1
            gaze = plan.staticGlance ? YojiMotion.glance(.upRight, r: 0) : .zero
        }
        if plan.breathes {
            withAnimation(.easeInOut(duration: YojiTiming.breatheMs / 2000).repeatForever(autoreverses: true)) { breath = true }
        }
        await withTaskGroup(of: Void.self) { group in
            if plan.hopsOnEntry { group.addTask { @MainActor in await hopOnce() } }
            if plan.blinks {
                group.addTask { @MainActor in
                    while await sleep(ms: YojiMotion.nextBlinkDelay(r: .random(in: 0..<1))) {
                        let twice = YojiMotion.isDoubleBlink(r: .random(in: 0..<1))
                        for n in 0..<(twice ? 2 : 1) {
                            if n == 1, !(await sleep(ms: YojiTiming.doubleBlinkGapMs)) { return }
                            withAnimation(.easeInOut(duration: YojiTiming.blinkMs / 2000)) { blink = true }
                            guard await sleep(ms: YojiTiming.blinkMs / 2) else { return }
                            withAnimation(.easeInOut(duration: YojiTiming.blinkMs / 2000)) { blink = false }
                        }
                    }
                }
            }
            if plan.glances {
                group.addTask { @MainActor in
                    var side = YojiMotion.GlanceSide.upRight
                    repeat {
                        withAnimation(.easeOut(duration: 0.24)) { gaze = YojiMotion.glance(side, r: .random(in: 0..<1)) }
                        side = side == .upRight ? .upLeft : .upRight
                    } while await sleep(ms: YojiTiming.glanceHoldMs)
                }
            } else if plan.saccades {
                group.addTask { @MainActor in
                    while await sleep(ms: YojiMotion.nextSaccadeDelay(r: .random(in: 0..<1))) {
                        let target = gaze == .zero ? YojiMotion.saccadeTarget(rx: .random(in: 0..<1), ry: .random(in: 0..<1)) : .zero
                        withAnimation(.easeOut(duration: 0.24)) { gaze = target }
                    }
                }
            }
        }
    }
}

/// Pure timing rules, the Swift twin of packages/mascots/src/yoji-motion.js. `r` is a draw in 0..<1.
public enum YojiMotion {
    public enum GlanceSide: Sendable { case upRight, upLeft }

    public struct Plan: Equatable, Sendable {
        public let blinks: Bool
        public let saccades: Bool
        public let glances: Bool
        public let followsPointer: Bool
        public let hops: Bool
        public let staticGlance: Bool
        public let hopsOnEntry: Bool
        public let breathes: Bool
    }

    /// Reduced motion turns off blink, gaze, glance, hop and breathing; thinking keeps one still up-right glance.
    public static func plan(mood: YojiRigView.Mood, reduceMotion: Bool) -> Plan {
        let thinking = mood == .thinking
        if reduceMotion {
            return Plan(blinks: false, saccades: false, glances: false, followsPointer: false, hops: false, staticGlance: thinking, hopsOnEntry: false, breathes: false)
        }
        return Plan(blinks: true, saccades: !thinking, glances: thinking, followsPointer: !thinking, hops: true, staticGlance: false, hopsOnEntry: mood == .cheer, breathes: mood == .sleepy)
    }

    public static func nextBlinkDelay(r: Double) -> Double { YojiTiming.blinkMinMs + r * (YojiTiming.blinkMaxMs - YojiTiming.blinkMinMs) }
    public static func isDoubleBlink(r: Double) -> Bool { r < YojiTiming.doubleBlinkChance }
    public static func nextSaccadeDelay(r: Double) -> Double { YojiTiming.saccadeMinMs + r * (YojiTiming.saccadeMaxMs - YojiTiming.saccadeMinMs) }

    public static func clampGaze(_ v: CGSize) -> CGSize {
        let m = YojiTiming.gazeMax
        let c = { (x: Double) in x.isFinite ? min(m, max(-m, x)) : 0 }
        return CGSize(width: c(v.width), height: c(v.height))
    }

    public static func saccadeTarget(rx: Double, ry: Double) -> CGSize {
        let m = YojiTiming.gazeMax
        return clampGaze(CGSize(width: -m + rx * 2 * m, height: (-m + ry * 2 * m) * 0.6))
    }

    public static func gazeToward(dx: Double, dy: Double, reach: Double = 240) -> CGSize {
        clampGaze(CGSize(width: dx / reach * YojiTiming.gazeMax, height: dy / reach * YojiTiming.gazeMax))
    }

    public static func glance(_ side: GlanceSide, r: Double) -> CGSize {
        let deg = YojiTiming.glanceMinDeg + r * (YojiTiming.glanceMaxDeg - YojiTiming.glanceMinDeg)
        let a = deg * .pi / 180
        let dir: Double = side == .upLeft ? -1 : 1
        return clampGaze(CGSize(width: dir * YojiTiming.gazeMax * cos(a), height: -YojiTiming.gazeMax * sin(a)))
    }
}

/// F-110 plush pictures: one golden 384px master per shape in Bundle.module, tinted on the CPU with the same luminance
/// (0.36 R + 0.54 G + 0.10 B, on unpremultiplied sRGB) and 33-entry tables as the web SVG filter. Results are cached.
enum YojiPlush {
    private static let cache = NSCache<NSString, CGImage>()

    static func master(_ name: String) -> CGImage? {
        guard let url = Bundle.module.url(forResource: name, withExtension: "png"),
              let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        return CGImageSourceCreateImageAtIndex(source, 0, nil)
    }

    /// feComponentTransfer type="table": linear interpolation between the n entries.
    static func lookup(_ table: [Double], _ x: Double) -> Double {
        let p = min(1, max(0, x)) * Double(table.count - 1)
        let k = min(Int(p), table.count - 2)
        return table[k] + (p - Double(k)) * (table[k + 1] - table[k])
    }

    /// `tint` is a YojiRigGeometry.tintTables key such as "soft/honey". Nil when the picture or table is missing.
    static func tinted(_ name: String, tint: String) -> CGImage? {
        let key = "\(name)|\(tint)" as NSString
        if let hit = cache.object(forKey: key) { return hit }
        guard let table = YojiRigGeometry.tintTables[tint], let image = master(name),
              let srgb = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
        let w = image.width, h = image.height
        guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: srgb,
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
              let data = ctx.data else { return nil }
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        let px = data.bindMemory(to: UInt8.self, capacity: w * h * 4)
        for i in stride(from: 0, to: w * h * 4, by: 4) {
            let a = Double(px[i + 3])
            guard a > 0 else { continue }
            let l = (0.36 * Double(px[i]) + 0.54 * Double(px[i + 1]) + 0.10 * Double(px[i + 2])) / a
            for c in 0..<3 { px[i + c] = UInt8(min(a, (lookup(table[c], l) * a).rounded())) }
        }
        guard let out = ctx.makeImage() else { return nil }
        cache.setObject(out, forKey: key)
        return out
    }
}

/// Reads the absolute M/L/C/Z subset of SVG path data the rig geometry is written in.
enum YojiPath {
    static func parse(_ d: String) -> Path {
        var path = Path()
        var command: Character = "M"
        var nums: [Double] = []
        func flush() {
            let p = { (i: Int) in CGPoint(x: nums[i], y: nums[i + 1]) }
            switch command {
            case "M" where nums.count >= 2: path.move(to: p(0))
            case "L" where nums.count >= 2: path.addLine(to: p(0))
            case "C" where nums.count >= 6: path.addCurve(to: p(4), control1: p(0), control2: p(2))
            default: break
            }
            nums.removeAll()
        }
        var token = ""
        func endNumber() {
            if let v = Double(token) { nums.append(v) }
            token = ""
        }
        for ch in d {
            if "MLCZ".contains(ch) {
                endNumber()
                flush()
                if ch == "Z" { path.closeSubpath() } else { command = ch }
            } else if ch == " " || ch == "," {
                endNumber()
            } else if ch == "-" && !token.isEmpty {
                endNumber()
                token = "-"
            } else {
                token.append(ch)
            }
        }
        endNumber()
        flush()
        return path
    }
}

struct YojiTapGuard: ViewModifier {
    let interactive: Bool
    let action: () -> Void

    var attachesTapGesture: Bool { interactive }

    @ViewBuilder func body(content: Content) -> some View {
        if attachesTapGesture {
            content.onTapGesture(perform: action)
        } else {
            content
        }
    }
}

struct YojiAccessibility: ViewModifier {
    let text: String

    @ViewBuilder func body(content: Content) -> some View {
        if text.isEmpty {
            content.accessibilityHidden(true)
        } else {
            content.accessibilityElement(children: .ignore).accessibilityLabel(Text(text)).accessibilityAddTraits(.isImage)
        }
    }
}

private struct YojiThinkingBubble: View {
    let reduceMotion: Bool
    let theme: JoyThemeTokens
    @State private var phase = false

    var body: some View {
        HStack(spacing: 3) {
            ForEach(0..<3, id: \.self) { i in
                Circle()
                    .frame(width: 5, height: 5)
                    .offset(y: !reduceMotion && phase ? -3 : 0)
                    .opacity(reduceMotion ? (phase ? 1 : 0.35) : 1)
                    .animation(
                        (reduceMotion ? Animation.easeInOut(duration: 0.8) : .easeInOut(duration: 0.55))
                            .repeatForever(autoreverses: true)
                            .delay(Double(i) * 0.14),
                        value: phase
                    )
            }
        }
        .foregroundStyle(theme.textMuted)
        .padding(.horizontal, 6)
        .padding(.vertical, 4)
        .background(Capsule().fill(theme.surfaceElevated))
        .overlay(Capsule().strokeBorder(theme.borderDefault, lineWidth: 1))
        .onAppear { phase = true }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("Thinking..."))
        .accessibilityAddTraits(.updatesFrequently)
    }
}
