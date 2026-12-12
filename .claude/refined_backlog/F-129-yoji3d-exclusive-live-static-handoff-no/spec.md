---
title: "Yoji3D exclusive live/static handoff: no double silhouette"
id: F-129
status: refined
from_idea: I-140
---

# Yoji3D exclusive live/static handoff: no double silhouette

## Problem

`Yoji3DRealityView` (packages/swift/Sources/JoyDesign/Yoji3DView.swift:568) stacks the static placeholder over a live,
transparent `MTKView` and cross-fades for 150 ms. The MTKView presents drawables before the first played frame and during
the fade, so two Yojis show at once (Lucy #419, `yoji-overlap-proof.png`). Remount leaves per-mount flags and stale
callbacks; the 5 s first-frame deadline only logs, leaving a frozen placeholder.

## Why now

Joy Quest home (Lucy #419) shows the double silhouette; Audy preflight PASS e27b6bac with guardrails M1–M5.

## Sketch

Live layer stays invisible (still drawing, so drawables keep flowing) until a frame rendered after the first clip play is
presented; then the live layer appears and the placeholder leaves in the same main-actor turn, with no animation. A mount
generation guards every Metal callback; remount resets per-mount flags. The 5 s deadline fails over to one static Yoji.
Scope: native-sdks `packages/swift/**` only; model, public API and authored clips unchanged.

## Acceptance criteria

- [ ] Before the first played frame is presented, the live layer is invisible and only the static Yoji shows.
- [ ] The swap removes the placeholder without fade or inherited parent animation (`.transition(.identity)`, animation nil).
- [ ] Remount resets in-flight, stall, first-frame flags; callbacks from an older mount generation change nothing.
- [ ] No first frame within 5 s calls onFailure once and stops the host, leaving one static Yoji (XCTest).
- [ ] XCTest regression near Yoji3DViewTests.swift:42; existing rig and fallback tests still pass.
- [ ] `swift test`, `xcodebuild test` on an iOS Simulator and `bash scripts/precheck.sh` pass.
- [ ] Isolated simulator harness (outside repo) shows exactly one Yoji per frame: mount, idle→cheer→idle, cheer during delayed load, rapid taps, remount, foreground, animated parent, forced failure, Reduce Motion.
