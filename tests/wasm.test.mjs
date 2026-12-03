import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const wasmPath = path.resolve(__dirname, '../target/wasm32-unknown-unknown/release/stickman_engine.wasm');

test('stickman_engine.wasm compiles, exposes 30 levels across 3 worlds, and steps cleanly', async () => {
  const bytes = await fs.readFile(wasmPath);
  assert.equal(bytes[0], 0x00);
  assert.equal(bytes[1], 0x61);
  assert.equal(bytes[2], 0x73);
  assert.equal(bytes[3], 0x6d);

  const { instance } = await WebAssembly.instantiate(bytes, {});
  const wasm = instance.exports;
  assert.equal(wasm.level_count(), 30);

  // Verify World 3 finale loads cleanly
  wasm.init_level(29);
  const s29 = new Float32Array(wasm.memory.buffer, wasm.state_ptr(), 23);
  assert.equal(Math.round(s29[20]), 2, 'level 30 should be World 2 (Sunset Canyon)');
  assert.ok(wasm.rings_len() >= 4, 'later levels should include golden speed rings');

  // Step 120 frames on Level 1
  wasm.init_level(0);
  let hookedOnce = false;
  for (let i = 0; i < 120; i++) {
    const ev = wasm.step(1 / 60, 1, 0);
    if (ev & 1) hookedOnce = true;
  }

  const state = new Float32Array(wasm.memory.buffer, wasm.state_ptr(), 23);
  assert.ok(hookedOnce, 'stickman should latch onto an anchor within 2 seconds');
  assert.ok(state[0] > 110, 'stickman x should advance forward');
  assert.ok(wasm.anchors_len() >= 16);
});
