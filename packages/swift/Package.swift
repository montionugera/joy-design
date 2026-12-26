// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "JoyDesign",
    platforms: [
        .macOS(.v14),
        .iOS(.v17)
    ],
    products: [
        .library(
            name: "JoyDesign",
            targets: ["JoyDesign"]
        ),
        .library(
            name: "JoyAnalytics",
            targets: ["JoyAnalytics"]
        )
    ],
    targets: [
        .target(
            name: "JoyDesign",
            path: "Sources/JoyDesign",
            resources: [.process("Resources/Plush"), .copy("Resources/Models")]
        ),
        .target(
            name: "JoyAnalytics",
            dependencies: [],
            path: "Sources/JoyAnalytics",
            resources: []
        ),
        .testTarget(
            name: "JoyDesignTests",
            dependencies: ["JoyDesign"],
            path: "Tests/JoyDesignTests"
        ),
        .testTarget(
            name: "JoyAnalyticsTests",
            dependencies: ["JoyAnalytics"],
            path: "Tests/JoyAnalyticsTests"
        )
    ]
)
