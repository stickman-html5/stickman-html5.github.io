# Stickman Hook HTML5 (Rust + WebAssembly)

Zero-dependency **Rust → WebAssembly (`wasm32-unknown-unknown`)** 2D pendulum grappling-hook game with an accessible HTML5 Canvas host.

## Features
- **Full Rust Engine (`rust/src/*.rs`):** 12 progressive levels (`levels.rs`), radial rope constraint, oscillating moving anchors, circular spring bumpers, mid-air 360° flip combos (`physics.rs`), and pooled bursts (`particles.rs`).
- **Accessibility:** Relaxed Pace (75% speed), High Contrast canvas mode, selectable skins, and large one-tap mobile swing controls.
- **Clean Open-Source Build:** No hardcoded Amazon affiliate tags in source; `AMAZON_AFFILIATE_TAG` is injected strictly at build time via `scripts/build.mjs`.

## Local Build & Test
```bash
rustup target add wasm32-unknown-unknown
npm test
npm run build
```
