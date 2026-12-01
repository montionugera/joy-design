// GENERATED CODE - DO NOT MODIFY BY HAND
// Source: packages/mascots/src/yoji-rig.js, packages/mascots/src/yoji-motion.js
// Generator: packages/mascots/scripts/gen-yoji-swift.mjs

enum YojiRigGeometry {
    struct Body {
        let path: String
        let shine: String
        let faceX: Double
        let faceY: Double
        let faceSize: Double
    }

    struct Eye {
        let isLine: Bool
        let path: String
    }

    static let bodies: [String: Body] = [
        "honey": Body(path: "M50 12C77 12 90 30 90 54C90 77 73 90 50 90C27 90 10 77 10 54C10 30 23 12 50 12Z", shine: "M25 27C25 24.24 29.03 22 34 22C38.97 22 43 24.24 43 27C43 29.76 38.97 32 34 32C29.03 32 25 29.76 25 27Z", faceX: 24.0, faceY: 32.0, faceSize: 52.0),
        "capsule": Body(path: "M36 24L64 24C80 24 92 37 92 52C92 67 80 80 64 80L36 80C20 80 8 67 8 52C8 37 20 24 36 24Z", shine: "M22 34C22 31.79 25.58 30 30 30C34.42 30 38 31.79 38 34C38 36.21 34.42 38 30 38C25.58 38 22 36.21 22 34Z", faceX: 22.0, faceY: 26.0, faceSize: 56.0),
        "cloud": Body(path: "M26 86C14 86 6 77 9 66C2 60 4 46 15 44C14 31 28 22 40 27C46 14 66 14 72 27C85 24 96 36 92 48C99 56 97 71 86 75C85 83 77 88 68 86Z", shine: "M33 32C33 29.79 36.13 28 40 28C43.87 28 47 29.79 47 32C47 34.21 43.87 36 40 36C36.13 36 33 34.21 33 32Z", faceX: 24.0, faceY: 34.0, faceSize: 52.0),
        "drop": Body(path: "M50 10C58 10 90 62 90 74C90 86 76 92 50 92C24 92 10 86 10 74C10 62 42 10 50 10Z", shine: "M41.5 34C41.5 30.69 43.07 28 45 28C46.93 28 48.5 30.69 48.5 34C48.5 37.31 46.93 40 45 40C43.07 40 41.5 37.31 41.5 34Z", faceX: 26.0, faceY: 44.0, faceSize: 48.0),
        "squircle": Body(path: "M50 12C82 12 88 18 88 50C88 82 82 88 50 88C18 88 12 82 12 50C12 18 18 12 50 12Z", shine: "M20 24C20 21.51 23.58 19.5 28 19.5C32.42 19.5 36 21.51 36 24C36 26.49 32.42 28.5 28 28.5C23.58 28.5 20 26.49 20 24Z", faceX: 22.0, faceY: 26.0, faceSize: 56.0),
    ]

    static let eyes: [String: [Eye]] = [
        "neutral": [Eye(isLine: false, path: "M23.5 37.5C23.5 33.91 26.41 31 30 31C33.59 31 36.5 33.91 36.5 37.5L36.5 62.5C36.5 66.09 33.59 69 30 69C26.41 69 23.5 66.09 23.5 62.5Z"), Eye(isLine: false, path: "M63.5 37.5C63.5 33.91 66.41 31 70 31C73.59 31 76.5 33.91 76.5 37.5L76.5 62.5C76.5 66.09 73.59 69 70 69C66.41 69 63.5 66.09 63.5 62.5Z")],
        "curious": [Eye(isLine: false, path: "M17 50C17 42.82 22.82 37 30 37C37.18 37 43 42.82 43 50C43 57.18 37.18 63 30 63C22.82 63 17 57.18 17 50Z"), Eye(isLine: false, path: "M57 50C57 42.82 62.82 37 70 37C77.18 37 83 42.82 83 50C83 57.18 77.18 63 70 63C62.82 63 57 57.18 57 50Z")],
        "chill": [Eye(isLine: true, path: "M20 50L40 50"), Eye(isLine: true, path: "M60 50L80 50")],
        "wink": [Eye(isLine: false, path: "M19 50C19 43.37 23.92 38 30 38C36.08 38 41 43.37 41 50C41 56.63 36.08 62 30 62C23.92 62 19 56.63 19 50Z"), Eye(isLine: true, path: "M60 52L80 48")],
        "happy": [Eye(isLine: true, path: "M19 55C24.5 40 35.5 40 41 55"), Eye(isLine: true, path: "M59 55C64.5 40 75.5 40 81 55")],
        "focused": [Eye(isLine: false, path: "M20.86 46.22C19.51 43.19 20.87 39.64 23.9 38.3C26.93 36.95 30.47 38.31 31.82 41.34L39.14 57.78C40.49 60.81 39.13 64.36 36.1 65.7C33.07 67.05 29.53 65.69 28.18 62.66Z"), Eye(isLine: false, path: "M68.18 41.34C69.53 38.31 73.07 36.95 76.1 38.3C79.13 39.64 80.49 43.19 79.14 46.22L71.82 62.66C70.47 65.69 66.93 67.05 63.9 65.7C60.87 64.36 59.51 60.81 60.86 57.78Z")],
        "thinking": [Eye(isLine: false, path: "M27.5 36.35C27.5 32.76 30.41 29.85 34 29.85C37.59 29.85 40.5 32.76 40.5 36.35L40.5 55.65C40.5 59.24 37.59 62.15 34 62.15C30.41 62.15 27.5 59.24 27.5 55.65Z"), Eye(isLine: false, path: "M67.5 36.35C67.5 32.76 70.41 29.85 74 29.85C77.59 29.85 80.5 32.76 80.5 36.35L80.5 55.65C80.5 59.24 77.59 62.15 74 62.15C70.41 62.15 67.5 59.24 67.5 55.65Z")],
        "shy": [Eye(isLine: false, path: "M28.18 41.34C29.53 38.31 33.07 36.95 36.1 38.3C39.13 39.64 40.49 43.19 39.14 46.22L31.82 62.66C30.47 65.69 26.93 67.05 23.9 65.7C20.87 64.36 19.51 60.81 20.86 57.78Z"), Eye(isLine: false, path: "M60.86 46.22C59.51 43.19 60.87 39.64 63.9 38.3C66.93 36.95 70.47 38.31 71.82 41.34L79.14 57.78C80.49 60.81 79.13 64.36 76.1 65.7C73.07 67.05 69.53 65.69 68.18 62.66Z")],
        "sleepy": [Eye(isLine: false, path: "M18 50L42 50C42 54.97 36.63 59 30 59C23.37 59 18 54.97 18 50Z"), Eye(isLine: false, path: "M58 50L82 50C82 54.97 76.63 59 70 59C63.37 59 58 54.97 58 50Z")],
        "surprised": [Eye(isLine: false, path: "M15 48C15 38.06 21.72 30 30 30C38.28 30 45 38.06 45 48C45 57.94 38.28 66 30 66C21.72 66 15 57.94 15 48Z"), Eye(isLine: false, path: "M55 48C55 38.06 61.72 30 70 30C78.28 30 85 38.06 85 48C85 57.94 78.28 66 70 66C61.72 66 55 57.94 55 48Z")],
        "sparkle": [Eye(isLine: false, path: "M30 35C31.68 45.8 34.2 48.32 45 50C34.2 51.68 31.68 54.2 30 65C28.32 54.2 25.8 51.68 15 50C25.8 48.32 28.32 45.8 30 35Z"), Eye(isLine: false, path: "M70 35C71.68 45.8 74.2 48.32 85 50C74.2 51.68 71.68 54.2 70 65C68.32 54.2 65.8 51.68 55 50C65.8 48.32 68.32 45.8 70 35Z")],
        "oops": [Eye(isLine: false, path: "M21 54C21 49.03 25.03 45 30 45C34.97 45 39 49.03 39 54C39 58.97 34.97 63 30 63C25.03 63 21 58.97 21 54Z"), Eye(isLine: false, path: "M65.63 35.6C66.56 31.85 70.36 29.57 74.11 30.5C77.86 31.44 80.15 35.24 79.21 38.99L74.37 58.4C73.44 62.15 69.64 64.43 65.89 63.5C62.14 62.56 59.85 58.76 60.79 55.01Z")],
    ]

    static let moodEyes: [String: String] = [
        "idle": "neutral",
        "thinking": "thinking",
        "cheer": "happy",
        "try-again": "shy",
        "sleepy": "sleepy",
        "focused": "focused",
    ]

    static let moodAccessory: [String: String] = [
        "thinking": "dots",
        "sleepy": "zz",
        "cheer": "sparkles",
    ]

    static let zz: [String] = ["M74 14L82 14M82 14L74 22M74 22L82 22", "M86 4L92 4M92 4L86 10M86 10L92 10"]
    static let sparkles: [String] = ["M12 12C12.67 16.32 13.68 17.33 18 18C13.68 18.67 12.67 19.68 12 24C11.33 19.68 10.32 18.67 6 18C10.32 17.33 11.33 16.32 12 12Z", "M90 17C90.56 20.6 91.4 21.44 95 22C91.4 22.56 90.56 23.4 90 27C89.44 23.4 88.6 22.56 85 22C88.6 21.44 89.44 20.6 90 17Z", "M88 80C88.45 82.88 89.12 83.55 92 84C89.12 84.45 88.45 85.12 88 88C87.55 85.12 86.88 84.45 84 84C86.88 83.55 87.55 82.88 88 80Z"]
}

enum YojiTiming {
    static let blinkMinMs: Double = 3200.0
    static let blinkMaxMs: Double = 5800.0
    static let blinkMs: Double = 140.0
    static let doubleBlinkChance: Double = 0.2
    static let doubleBlinkGapMs: Double = 180.0
    static let saccadeMinMs: Double = 4000.0
    static let saccadeMaxMs: Double = 6000.0
    static let gazeMax: Double = 3.5
    static let glanceMinDeg: Double = 15.0
    static let glanceMaxDeg: Double = 20.0
    static let glanceHoldMs: Double = 1200.0
    static let hopMs: Double = 320.0
    static let morphMs: Double = 180.0
    static let breatheMs: Double = 3400.0
}
