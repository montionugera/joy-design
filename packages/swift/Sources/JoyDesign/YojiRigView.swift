import SwiftUI

/// F-108: SwiftUI mirror of the web `<YojiRig />`. Geometry and timing come from YojiRigGeometry.g.swift,
/// which is generated from the same JS the Svelte and React rigs render. Colors come from JoyColorRamps.
public struct YojiRigView: View {
    public enum BodyShape: String, CaseIterable, Sendable { case honey, capsule, cloud, drop, squircle }
    public enum Finish: String, CaseIterable, Sendable { case flat, plush }
    public enum Palette: String, CaseIterable, Sendable { case honey, cobalt, violet, lime, coral }
    public enum Mood: String, CaseIterable, Sendable { case idle, thinking, cheer, tryAgain = "try-again", sleepy, focused }
    public enum Eyes: String, CaseIterable, Sendable {
        case neutral, curious, chill, wink, happy, focused, thinking, shy, sleepy, surprised, sparkle, oops
    }
    public enum Accessory: String, Sendable { case dots, zz, sparkles }

    public let shape: BodyShape
    public let finish: Finish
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
    @State private var hop = false

    public init(
        shape: BodyShape = .honey,
        finish: Finish = .flat,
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
        self.color = color
        self.mood = mood
        self.eyes = eyes
        self.size = size
        self.interactive = interactive
        self.showBubble = showBubble
        self.label = label
    }

    public var resolvedEyes: Eyes { eyes ?? Eyes(rawValue: YojiRigGeometry.moodEyes[mood.rawValue] ?? "") ?? .neutral }
    /// shortcut: plush renders flat until the @3x plush bases ship (Track 2); switch here when they land.
    public var resolvedFinish: Finish { .flat }
    public var resolvedSize: CGFloat { size.isFinite ? min(256, max(24, size.rounded())) : 64 }
    public var accessibilityText: String { label.trimmingCharacters(in: .whitespacesAndNewlines) }
    public var isDecorative: Bool { accessibilityText.isEmpty }
    public var accessory: Accessory? {
        showBubble ? YojiRigGeometry.moodAccessory[mood.rawValue].flatMap(Accessory.init(rawValue:)) : nil
    }
    public var tiltDegrees: Double { mood == .thinking ? 3 : mood == .tryAgain ? -4 : 0 }

    public var body: some View {
        let side = resolvedSize
        let theme = colorScheme == .dark ? JoyThemeTokens.dark : JoyThemeTokens.light
        Canvas { ctx, canvas in draw(in: &ctx, side: canvas.width, theme: theme) }
            .frame(width: side, height: side)
            .modifier(YojiAccessibility(text: accessibilityText))
            .rotationEffect(.degrees(tiltDegrees), anchor: .bottom)
            .scaleEffect(x: 1, y: hop ? 1.06 : 1, anchor: .bottom)
            .overlay(alignment: .topTrailing) {
                if accessory == .dots {
                    YojiThinkingBubble(reduceMotion: reduceMotion, theme: theme).offset(x: side * 0.14, y: -side * 0.08)
                }
            }
            .onContinuousHover { phase in
                guard interactive, YojiMotion.plan(mood: mood, reduceMotion: reduceMotion).followsPointer else { return }
                if case .active(let p) = phase { gaze = YojiMotion.gazeToward(dx: p.x - side / 2, dy: p.y - side / 2) }
            }
            .onTapGesture { if interactive { Task { await hopOnce() } } }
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

    private func draw(in ctx: inout GraphicsContext, side: CGFloat, theme: JoyThemeTokens) {
        guard let body = YojiRigGeometry.bodies[shape.rawValue] else { return }
        ctx.scaleBy(x: side / 100, y: side / 100)
        let bodyPath = YojiPath.parse(body.path)
        let r = ramp
        ctx.fill(bodyPath, with: .radialGradient(Gradient(stops: [.init(color: r.hi, location: 0), .init(color: r.mid, location: 0.55), .init(color: r.lo, location: 1)]), center: CGPoint(x: 38, y: 30), startRadius: 0, endRadius: 78))
        ctx.stroke(bodyPath, with: .color(r.hi.opacity(0.7)), lineWidth: 1.5)
        ctx.fill(YojiPath.parse(body.shine), with: .color(JoyColorRamps.cream50.opacity(0.45)))

        var face = ctx
        face.translateBy(x: gaze.width, y: gaze.height)
        face.translateBy(x: body.faceX, y: body.faceY)
        face.scaleBy(x: body.faceSize / 100, y: body.faceSize / 100)
        face.translateBy(x: 0, y: 50)
        face.scaleBy(x: 1, y: blink ? 0.08 : 1)
        face.translateBy(x: 0, y: -50)
        let eyes = YojiRigGeometry.eyes[resolvedEyes.rawValue] ?? []
        let line = StrokeStyle(lineWidth: 7, lineCap: .round, lineJoin: .round)
        for (offset, tint) in [(3.0, JoyColorRamps.ink500.opacity(0.22)), (0.0, JoyColorRamps.cream50)] {
            for eye in eyes {
                let p = YojiPath.parse(eye.path).offsetBy(dx: 0, dy: offset)
                if eye.isLine { face.stroke(p, with: .color(tint), style: line) } else { face.fill(p, with: .color(tint)) }
            }
        }
        switch accessory {
        case .zz:
            for d in YojiRigGeometry.zz { ctx.stroke(YojiPath.parse(d), with: .color(theme.textMuted), style: StrokeStyle(lineWidth: 1.6, lineCap: .round, lineJoin: .round)) }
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

    private func hopOnce() async {
        guard YojiMotion.plan(mood: mood, reduceMotion: reduceMotion).hops, !hop else { return }
        withAnimation(.easeOut(duration: YojiTiming.hopMs / 2000)) { hop = true }
        _ = await sleep(ms: YojiTiming.hopMs / 2)
        withAnimation(.easeOut(duration: YojiTiming.hopMs / 2000)) { hop = false }
    }

    private func runMotion() async {
        blink = false
        let plan = YojiMotion.plan(mood: mood, reduceMotion: reduceMotion)
        gaze = plan.staticGlance ? YojiMotion.glance(.upRight, r: 0) : .zero
        await withTaskGroup(of: Void.self) { group in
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
    }

    /// Reduced motion turns off blink, gaze, glance and hop; thinking keeps one still up-right glance.
    public static func plan(mood: YojiRigView.Mood, reduceMotion: Bool) -> Plan {
        let thinking = mood == .thinking
        if reduceMotion {
            return Plan(blinks: false, saccades: false, glances: false, followsPointer: false, hops: false, staticGlance: thinking)
        }
        return Plan(blinks: true, saccades: !thinking, glances: thinking, followsPointer: !thinking, hops: true, staticGlance: false)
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

private struct YojiAccessibility: ViewModifier {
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
