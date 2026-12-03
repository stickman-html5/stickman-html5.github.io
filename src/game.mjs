import { playTone } from './audio.mjs';
import { buildAmazonUrl } from './affiliate.mjs';
import { AMAZON_AFFILIATE_TAG } from './runtime-config.js';

const PROGRESS_KEY = 'stickman_html5_progress_v3';
const LOGICAL_W = 960;
const LOGICAL_H = 540;

const WORLDS = [
  {
    name: 'Sky City',
    skyTop: '#0284C7',
    skyMid: '#38BDF8',
    skyBot: '#E0F2FE',
    hillFar: '#7DD3FC',
    hillNear: '#0EA5E9',
    grid: 'rgba(255,255,255,0.16)',
  },
  {
    name: 'Neon Factory',
    skyTop: '#0F172A',
    skyMid: '#1E1B4B',
    skyBot: '#312E81',
    hillFar: '#4338CA',
    hillNear: '#1E293B',
    grid: 'rgba(56,189,248,0.14)',
  },
  {
    name: 'Sunset Canyon',
    skyTop: '#7C2D12',
    skyMid: '#EA580C',
    skyBot: '#FDE68A',
    hillFar: '#C2410C',
    hillNear: '#9A3412',
    grid: 'rgba(255,255,255,0.14)',
  },
];

const SKINS = [
  { id: 'classic', name: 'Classic Runner', req: 0, body: '#0F172A', scarf: '#F43F5E', rope: '#38BDF8' },
  { id: 'crimson', name: 'Crimson Ninja', req: 3, body: '#18181B', scarf: '#EF4444', rope: '#FB7185' },
  { id: 'cyber', name: 'Cyber Cyan', req: 6, body: '#0C4A6E', scarf: '#22D3EE', rope: '#0EA5E9' },
  { id: 'gold', name: 'Golden Star', req: 9, body: '#451A03', scarf: '#FACC15', rope: '#F59E0B' },
  { id: 'emerald', name: 'Emerald Hopper', req: 12, body: '#064E3B', scarf: '#4ADE80', rope: '#10B981' },
  { id: 'royal', name: 'Royal Violet', req: 15, body: '#2E1065', scarf: '#C084FC', rope: '#A855F7' },
  { id: 'sunset', name: 'Sunset Fox', req: 18, body: '#7C2D12', scarf: '#FB923C', rope: '#F97316' },
  { id: 'polar', name: 'Arctic Polar', req: 21, body: '#F8FAFC', scarf: '#0284C7', rope: '#7DD3FC' },
  { id: 'neon', name: 'Neon Pulse', req: 24, body: '#111827', scarf: '#EC4899', rope: '#22D3EE' },
  { id: 'ink', name: 'Ink Master', req: 27, body: '#000000', scarf: '#FFFFFF', rope: '#FACC15' },
];

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const canvasWrap = document.getElementById('canvas-wrap');

const els = {
  hudLevel: document.getElementById('hud-level'),
  hudStars: document.getElementById('hud-stars'),
  hudFlips: document.getElementById('hud-flips'),
  hudTime: document.getElementById('hud-time'),
  levelTitle: document.getElementById('level-title'),
  levelBestPill: document.getElementById('level-best-pill'),
  skinCount: document.getElementById('skin-count'),
  openLevelsBtn: document.getElementById('open-levels-btn'),
  openSkinsBtn: document.getElementById('open-skins-btn'),
  theaterBtn: document.getElementById('theater-btn'),
  fullscreenBtn: document.getElementById('fullscreen-btn'),
  muteBtn: document.getElementById('mute-btn'),
  pauseBtn: document.getElementById('pause-btn'),
  restartBtn: document.getElementById('restart-btn'),
  swingBtn: document.getElementById('swing-btn'),
  relaxedToggle: document.getElementById('relaxed-toggle'),
  contrastToggle: document.getElementById('contrast-toggle'),
  titleOverlay: document.getElementById('title-overlay'),
  titleWorldBadge: document.getElementById('title-world-badge'),
  titleHeading: document.getElementById('title-heading'),
  titleSub: document.getElementById('title-sub'),
  startPlayBtn: document.getElementById('start-play-btn'),
  titleLevelsBtn: document.getElementById('title-levels-btn'),
  titleSkinsBtn: document.getElementById('title-skins-btn'),
  levelsOverlay: document.getElementById('levels-overlay'),
  closeLevelsBtn: document.getElementById('close-levels-btn'),
  worldMapGrid: document.getElementById('world-map-grid'),
  skinsOverlay: document.getElementById('skins-overlay'),
  closeSkinsBtn: document.getElementById('close-skins-btn'),
  skinsClearedInfo: document.getElementById('skins-cleared-info'),
  skinsGrid: document.getElementById('skins-grid'),
  resultOverlay: document.getElementById('result-overlay'),
  resultStars: document.getElementById('result-stars'),
  overlayTitle: document.getElementById('overlay-title'),
  overlayDesc: document.getElementById('overlay-desc'),
  unlockNote: document.getElementById('unlock-note'),
  overlayRetry: document.getElementById('overlay-retry'),
  overlayNext: document.getElementById('overlay-next'),
  gearList: document.getElementById('gear-list'),
};

let wasm = null;
let currentLevelIndex = 0;
let holding = false;
let muted = false;
let relaxed = false;
let highContrast = false;
let paused = false;
let screenMode = 'title'; // 'title' | 'playing' | 'result'
let overlayShownForStatus = 0;
let lastFrameTime = performance.now();

let progress = readProgress();

function readProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    return {
      bestTimes: raw.bestTimes || {},
      stars: raw.stars || {},
      skin: raw.skin || 'classic',
      lastLevel: Number.isInteger(raw.lastLevel) ? raw.lastLevel : 0,
    };
  } catch {
    return { bestTimes: {}, stars: {}, skin: 'classic', lastLevel: 0 };
  }
}

function saveProgress() {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota
  }
}

function clearedCount() {
  return Object.keys(progress.stars).filter((k) => Number(progress.stars[k]) > 0).length;
}

function totalStars() {
  return Object.values(progress.stars).reduce((acc, s) => acc + (Number(s) || 0), 0);
}

function unlockedSkinCount() {
  const c = clearedCount();
  return SKINS.filter((s) => c >= s.req).length;
}

function getActiveSkin() {
  const c = clearedCount();
  const found = SKINS.find((s) => s.id === progress.skin && c >= s.req);
  return found || SKINS[0];
}

async function loadWasmEngine() {
  const url = './stickman_engine.wasm';
  if (WebAssembly.instantiateStreaming) {
    try {
      const res = await WebAssembly.instantiateStreaming(fetch(url), {});
      return res.instance.exports;
    } catch {
      // Fallback
    }
  }
  const bytes = await (await fetch(url)).arrayBuffer();
  const res = await WebAssembly.instantiate(bytes, {});
  return res.instance.exports;
}

function f32Slice(ptrFn, len) {
  const ptr = ptrFn();
  if (!ptr || len <= 0) return new Float32Array(0);
  return new Float32Array(wasm.memory.buffer, ptr, len);
}

function syncHiDpiCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(LOGICAL_W * dpr);
  const targetH = Math.round(LOGICAL_H * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function updateGlobalHud() {
  const total = wasm ? wasm.level_count() : 30;
  const worldIdx = Math.floor(currentLevelIndex / 10);
  const world = WORLDS[worldIdx] || WORLDS[0];
  const lvNum = currentLevelIndex + 1;
  els.hudLevel.textContent = `W${worldIdx + 1} · ${lvNum} / ${total}`;
  els.hudStars.textContent = `★ ${totalStars()} / ${total * 3}`;
  els.skinCount.textContent = String(unlockedSkinCount());
  els.levelTitle.textContent = `World ${worldIdx + 1}: ${world.name} — Level ${lvNum}`;
  const best = progress.bestTimes[lvNum];
  const earned = progress.stars[lvNum] || 0;
  els.levelBestPill.textContent = best
    ? `Best: ${best.toFixed(2)}s (${'★'.repeat(earned)}${'☆'.repeat(3 - earned)})`
    : 'Best: —';
}

function loadLevel(index, startImmediately = true) {
  const total = wasm.level_count();
  currentLevelIndex = Math.max(0, Math.min(index, total - 1));
  progress.lastLevel = currentLevelIndex;
  saveProgress();

  wasm.init_level(currentLevelIndex);
  holding = false;
  paused = false;
  overlayShownForStatus = 0;
  els.pauseBtn.textContent = 'Pause (P)';
  els.swingBtn.classList.remove('holding');
  els.resultOverlay.classList.add('hidden');
  els.levelsOverlay.classList.add('hidden');
  els.skinsOverlay.classList.add('hidden');

  const worldIdx = Math.floor(currentLevelIndex / 10);
  const world = WORLDS[worldIdx] || WORLDS[0];
  const lvNum = currentLevelIndex + 1;

  if (startImmediately) {
    screenMode = 'playing';
    els.titleOverlay.classList.add('hidden');
  } else {
    screenMode = 'title';
    els.titleWorldBadge.textContent = `WORLD ${worldIdx + 1} · ${world.name.toUpperCase()}`;
    els.titleHeading.textContent = `Stickman Hook — Level ${lvNum}`;
    els.startPlayBtn.textContent = `▶ PLAY LEVEL ${lvNum}`;
    els.titleOverlay.classList.remove('hidden');
  }

  els.hudFlips.textContent = '0';
  els.hudTime.textContent = '0.00 s';
  updateGlobalHud();
}

function showResult(won, elapsed, flips, parTime) {
  screenMode = 'result';
  const lvNum = currentLevelIndex + 1;
  const total = wasm.level_count();
  els.resultOverlay.classList.remove('hidden');
  els.unlockNote.classList.add('hidden');

  if (won) {
    const prevUnlocked = unlockedSkinCount();
    const earned = elapsed <= parTime && flips >= 2 ? 3 : elapsed <= parTime || flips >= 1 ? 2 : 1;
    const prevBest = progress.bestTimes[lvNum];
    const isNewBest = !prevBest || elapsed < prevBest;
    if (isNewBest) progress.bestTimes[lvNum] = Math.round(elapsed * 100) / 100;
    progress.stars[lvNum] = Math.max(Number(progress.stars[lvNum] || 0), earned);
    saveProgress();

    const nowUnlocked = unlockedSkinCount();
    if (nowUnlocked > prevUnlocked) {
      const newlyUnlocked = SKINS[nowUnlocked - 1];
      els.unlockNote.textContent = `NEW SKIN UNLOCKED: ${newlyUnlocked.name}! Open Skins to equip.`;
      els.unlockNote.classList.remove('hidden');
    }

    updateGlobalHud();
    els.resultStars.textContent = `${'★'.repeat(earned)}${'☆'.repeat(3 - earned)}`;
    els.resultStars.classList.remove('failed');
    els.overlayTitle.textContent = `Level ${lvNum} Clear!`;
    els.overlayDesc.textContent = `Time: ${elapsed.toFixed(2)} s (Par ${parTime.toFixed(1)} s) · ${flips} Flips${isNewBest ? ' · NEW BEST!' : ''}`;
    els.overlayNext.style.display = currentLevelIndex < total - 1 ? 'inline-block' : 'none';
  } else {
    els.resultStars.textContent = '✕';
    els.resultStars.classList.add('failed');
    els.overlayTitle.textContent = 'Missed the Arc';
    els.overlayDesc.textContent = 'Hold Space or click slightly earlier to grapple the next ring.';
    els.overlayNext.style.display = 'none';
  }
}

function renderWorldMap() {
  els.worldMapGrid.innerHTML = '';
  for (let w = 0; w < 3; w++) {
    const group = document.createElement('div');
    group.className = 'world-group';
    const title = document.createElement('h3');
    title.textContent = `World ${w + 1}: ${WORLDS[w].name} (Levels ${w * 10 + 1}–${(w + 1) * 10})`;
    group.appendChild(title);

    const row = document.createElement('div');
    row.className = 'level-cells';
    for (let s = 0; s < 10; s++) {
      const idx = w * 10 + s;
      const lvNum = idx + 1;
      const st = Number(progress.stars[lvNum] || 0);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `lv-cell${idx === currentLevelIndex ? ' current' : ''}${st > 0 ? ' cleared' : ''}`;
      cell.innerHTML = `<strong>${lvNum}</strong><span>${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span>`;
      cell.addEventListener('click', () => loadLevel(idx, true));
      row.appendChild(cell);
    }
    group.appendChild(row);
    els.worldMapGrid.appendChild(group);
  }
}

function renderSkinsModal() {
  const c = clearedCount();
  els.skinsClearedInfo.textContent = String(c);
  els.skinsGrid.innerHTML = '';
  for (const skin of SKINS) {
    const unlocked = c >= skin.req;
    const equipped = getActiveSkin().id === skin.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `skin-card${equipped ? ' equipped' : ''}${unlocked ? '' : ' locked'}`;
    btn.disabled = !unlocked;
    btn.innerHTML = `
      <span class="skin-swatch" style="background:${skin.body}; border-color:${skin.scarf}; box-shadow: inset 0 -6px 0 ${skin.rope};"></span>
      <strong>${skin.name}</strong>
      <small>${unlocked ? (equipped ? 'EQUIPPED' : 'Click to Equip') : `Clear ${skin.req} levels`}</small>
    `;
    btn.addEventListener('click', () => {
      progress.skin = skin.id;
      saveProgress();
      renderSkinsModal();
    });
    els.skinsGrid.appendChild(btn);
  }
}

function drawWorldBackdrop(worldId, camX) {
  const world = WORLDS[worldId] || WORLDS[0];
  if (highContrast) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    return;
  }

  const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
  grad.addColorStop(0, world.skyTop);
  grad.addColorStop(0.55, world.skyMid);
  grad.addColorStop(1, world.skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // Subtle parallax silhouettes
  const farOffset = -((camX * 0.16) % 320);
  ctx.fillStyle = world.hillFar;
  ctx.globalAlpha = 0.28;
  for (let x = farOffset - 320; x < LOGICAL_W + 320; x += 320) {
    if (worldId === 0) {
      // Soft clouds + skyline blocks
      ctx.beginPath();
      ctx.arc(x + 90, 120, 36, 0, Math.PI * 2);
      ctx.arc(x + 125, 112, 44, 0, Math.PI * 2);
      ctx.arc(x + 165, 122, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x + 20, 370, 56, 170);
      ctx.fillRect(x + 95, 330, 74, 210);
      ctx.fillRect(x + 190, 390, 90, 150);
    } else if (worldId === 1) {
      // Neon factory towers
      ctx.fillRect(x + 10, 290, 68, 250);
      ctx.fillRect(x + 100, 240, 88, 300);
      ctx.fillRect(x + 210, 320, 78, 220);
    } else {
      // Sunset canyon mesas
      ctx.beginPath();
      ctx.moveTo(x, 540);
      ctx.lineTo(x + 45, 355);
      ctx.lineTo(x + 185, 355);
      ctx.lineTo(x + 240, 540);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Crisp subtle parallax grid
  const step = 48;
  const gx = -((camX * 0.5) % step);
  ctx.strokeStyle = world.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = gx; x < LOGICAL_W; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, LOGICAL_H);
  }
  for (let y = 0; y < LOGICAL_H; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(LOGICAL_W, y);
  }
  ctx.stroke();
}

function drawStickman(x, y, vx, spinAngle, spinVel, hooked) {
  const skin = getActiveSkin();
  const isTucked = !hooked && Math.abs(spinVel) > 1.2;

  ctx.save();
  ctx.translate(x, y);
  if (isTucked) {
    ctx.rotate(spinAngle);
    ctx.fillStyle = highContrast ? '#000000' : skin.body;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = highContrast ? '#000000' : skin.scarf;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0.15, Math.PI * 1.4);
    ctx.stroke();
  } else {
    const tilt = Math.max(-0.58, Math.min(0.58, vx / 560));
    ctx.rotate(tilt);

    ctx.strokeStyle = highContrast ? '#000000' : skin.scarf;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -3);
    ctx.quadraticCurveTo(-18, -7 + Math.sin(performance.now() * 0.024) * 5, -30, 4);
    ctx.stroke();

    ctx.strokeStyle = highContrast ? '#000000' : skin.body;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(0, 12);
    ctx.moveTo(0, 12);
    ctx.lineTo(-8, 22);
    ctx.moveTo(0, 12);
    ctx.lineTo(8, 22);
    ctx.moveTo(0, 0);
    ctx.lineTo(hooked ? 9 : -10, hooked ? -13 : 6);
    ctx.stroke();

    ctx.fillStyle = highContrast ? '#000000' : skin.body;
    ctx.beginPath();
    ctx.arc(0, -13, 8.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderFrame() {
  syncHiDpiCanvas();
  const state = f32Slice(wasm.state_ptr, 23);
  const [
    px,
    py,
    vx,
    _vy,
    hookedFlag,
    hookX,
    hookY,
    spinAngle,
    spinVel,
    flips,
    combo,
    elapsed,
    status,
    cameraX,
    finishX,
    floorY,
    _cx,
    _cy,
    _hasCand,
    _parTime,
    worldIdFloat,
    screenShake,
    cameraZoom,
  ] = state;

  const worldId = Math.round(worldIdFloat);
  const skin = getActiveSkin();
  drawWorldBackdrop(worldId, cameraX);

  ctx.save();
  if (screenShake > 0.01) {
    const mag = screenShake * 7;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }
  const zoom = cameraZoom || 1;
  ctx.translate(LOGICAL_W * 0.25, LOGICAL_H * 0.5);
  ctx.scale(zoom, zoom);
  ctx.translate(-LOGICAL_W * 0.25 - cameraX, -LOGICAL_H * 0.5);

  // Danger floor line
  ctx.strokeStyle = '#EF4444';
  ctx.setLineDash([10, 7]);
  ctx.lineWidth = highContrast ? 4 : 2.5;
  ctx.beginPath();
  ctx.moveTo(cameraX - 200, floorY);
  ctx.lineTo(cameraX + LOGICAL_W + 400, floorY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Checkered Finish Gate
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(finishX, 24, 10, floorY - 24);
  ctx.fillRect(finishX + 10, 34, 96, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 15px monospace';
  ctx.fillText('FINISH ★', finishX + 20, 56);

  // Golden Speed Boost Rings
  const rings = f32Slice(wasm.rings_ptr, wasm.rings_len());
  for (let i = 0; i < rings.length; i += 4) {
    const [rx, ry, rr, collected] = [rings[i], rings[i + 1], rings[i + 2], rings[i + 3] > 0.5];
    if (collected) continue;
    ctx.strokeStyle = highContrast ? '#000000' : '#FACC15';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(rx, ry, rr * 0.52, rr, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(rx, ry, rr * 0.34, rr * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Green bounce pads
  const pads = f32Slice(wasm.pads_ptr, wasm.pads_len());
  for (let i = 0; i < pads.length; i += 4) {
    const [x, y, w, h] = [pads[i], pads[i + 1], pads[i + 2], pads[i + 3]];
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#DCFCE7';
    ctx.fillRect(x + 6, y + 3, w - 12, 4);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);
  }

  // Circular spring bumpers
  const bumpers = f32Slice(wasm.bumpers_ptr, wasm.bumpers_len());
  for (let i = 0; i < bumpers.length; i += 4) {
    const [bx, by, br, pulse] = [bumpers[i], bumpers[i + 1], bumpers[i + 2], bumpers[i + 3]];
    const radius = br + pulse * 7;
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(bx, by, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(bx, by, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  // Grapple anchor rings
  const anchors = f32Slice(wasm.anchors_ptr, wasm.anchors_len());
  for (let i = 0; i < anchors.length; i += 5) {
    const [ax, ay, isHooked, isCand, isMoving] = [
      anchors[i],
      anchors[i + 1],
      anchors[i + 2] > 0.5,
      anchors[i + 3] > 0.5,
      anchors[i + 4] > 0.5,
    ];
    if (isCand) {
      const pulseR = 23 + Math.sin(performance.now() * 0.012) * 3;
      ctx.strokeStyle = highContrast ? '#000000' : 'rgba(255, 255, 255, 0.85)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ax, ay, pulseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = isHooked ? skin.rope : isMoving ? '#F59E0B' : '#F43F5E';
    ctx.beginPath();
    ctx.arc(ax, ay, highContrast ? 14 : 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(ax, ay, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Trail
  const trail = f32Slice(wasm.trail_ptr, wasm.trail_len());
  if (trail.length >= 4) {
    ctx.strokeStyle = highContrast ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let i = 0; i < trail.length; i += 2) {
      if (i === 0) ctx.moveTo(trail[i], trail[i + 1]);
      else ctx.lineTo(trail[i], trail[i + 1]);
    }
    ctx.stroke();
  }

  // Elastic rope + trajectory preview
  if (hookedFlag > 0.5) {
    ctx.strokeStyle = highContrast ? '#000000' : skin.rope;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(hookX, hookY);
    ctx.stroke();

    const traj = f32Slice(wasm.trajectory_ptr, wasm.trajectory_len());
    ctx.fillStyle = highContrast ? '#000000' : 'rgba(255,255,255,0.82)';
    for (let i = 0; i < traj.length; i += 2) {
      ctx.beginPath();
      ctx.arc(traj[i], traj[i + 1], 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Particles
  const parts = f32Slice(wasm.particles_ptr, wasm.particles_len());
  for (let i = 0; i < parts.length; i += 4) {
    const [x, y, life, kind] = [parts[i], parts[i + 1], parts[i + 2], parts[i + 3]];
    ctx.globalAlpha = life;
    ctx.fillStyle =
      kind > 4.5
        ? '#4ADE80'
        : kind > 3.5
          ? '#FB923C'
          : kind > 1.5
            ? '#FACC15'
            : '#38BDF8';
    ctx.beginPath();
    ctx.arc(x, y, 3.6 * life + 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawStickman(px, py, vx, spinAngle, spinVel, hookedFlag > 0.5);
  ctx.restore();

  // In-canvas progress bar at top of frame
  const pct = Math.max(0, Math.min(1, px / Math.max(1, finishX)));
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fillRect(LOGICAL_W * 0.25, 14, LOGICAL_W * 0.5, 8);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(LOGICAL_W * 0.25, 14, LOGICAL_W * 0.5 * pct, 8);

  els.hudTime.textContent = `${elapsed.toFixed(2)} s`;
  els.hudFlips.textContent = combo > 1 ? `${Math.round(flips)} (${Math.round(combo)}x)` : `${Math.round(flips)}`;

  if (paused && screenMode === 'playing' && Math.round(status) === 0) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — Press P to Resume', LOGICAL_W / 2, LOGICAL_H / 2);
    ctx.textAlign = 'start';
  }
}

function loop(now) {
  const rawDt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;

  if (screenMode === 'playing' && !paused) {
    const events = wasm.step(rawDt, holding ? 1 : 0, relaxed ? 1 : 0);
    if (events & 1) playTone('hook', muted);
    if (events & 2) playTone('bounce', muted);
    if (events & 4) playTone('bumper', muted);
    if (events & 8) playTone('flip', muted);
    if (events & 16) playTone('win', muted);
    if (events & 64) playTone('ring', muted);

    const state = f32Slice(wasm.state_ptr, 23);
    const flips = Math.round(state[9]);
    const elapsed = state[11];
    const status = Math.round(state[12]);
    const parTime = state[19];

    if (status !== 0 && overlayShownForStatus !== status) {
      overlayShownForStatus = status;
      showResult(status === 1, elapsed, flips, parTime);
    }
  }

  renderFrame();
  requestAnimationFrame(loop);
}

function setHolding(next) {
  if (screenMode !== 'playing') return;
  holding = next;
  els.swingBtn.classList.toggle('holding', next);
}

function renderGear(gearItems) {
  els.gearList.innerHTML = '';
  for (const item of gearItems) {
    const url = buildAmazonUrl(item, AMAZON_AFFILIATE_TAG);
    const card = document.createElement('div');
    card.className = 'gear-item';
    card.innerHTML = `
      <strong>${item.name}</strong>
      <p>${item.benefit}</p>
      <div class="gear-foot">
        <span class="mono small muted">${item.spec}</span>
        <a class="amz-btn" href="${url}" target="_blank" rel="sponsored noopener noreferrer">
          Check price on Amazon
        </a>
      </div>
    `;
    els.gearList.appendChild(card);
  }
}

async function init() {
  const [exports, gearRes] = await Promise.all([
    loadWasmEngine(),
    fetch('./data/gear.json'),
  ]);
  wasm = exports;
  const gear = await gearRes.json();

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'Enter') {
      if (screenMode === 'title') {
        e.preventDefault();
        loadLevel(currentLevelIndex, true);
        return;
      }
      if (screenMode === 'result' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        if (overlayShownForStatus === 1 && currentLevelIndex < wasm.level_count() - 1) {
          loadLevel(currentLevelIndex + 1, true);
        } else {
          loadLevel(currentLevelIndex, true);
        }
        return;
      }
      if (e.code !== 'Enter') {
        e.preventDefault();
        setHolding(true);
      }
    } else if (e.code === 'KeyR') {
      loadLevel(currentLevelIndex, true);
    } else if (e.code === 'KeyP' && screenMode === 'playing') {
      paused = !paused;
      els.pauseBtn.textContent = paused ? 'Resume (P)' : 'Pause (P)';
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp') setHolding(false);
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (screenMode === 'title') loadLevel(currentLevelIndex, true);
    else setHolding(true);
  });
  window.addEventListener('pointerup', () => setHolding(false));

  els.swingBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (screenMode === 'title') loadLevel(currentLevelIndex, true);
    else setHolding(true);
  });

  els.startPlayBtn.addEventListener('click', () => loadLevel(currentLevelIndex, true));
  els.openLevelsBtn.addEventListener('click', () => {
    renderWorldMap();
    els.skinsOverlay.classList.add('hidden');
    els.levelsOverlay.classList.remove('hidden');
  });
  els.titleLevelsBtn.addEventListener('click', () => {
    renderWorldMap();
    els.levelsOverlay.classList.remove('hidden');
  });
  els.closeLevelsBtn.addEventListener('click', () => els.levelsOverlay.classList.add('hidden'));

  els.openSkinsBtn.addEventListener('click', () => {
    renderSkinsModal();
    els.levelsOverlay.classList.add('hidden');
    els.skinsOverlay.classList.remove('hidden');
  });
  els.titleSkinsBtn.addEventListener('click', () => {
    renderSkinsModal();
    els.skinsOverlay.classList.remove('hidden');
  });
  els.closeSkinsBtn.addEventListener('click', () => els.skinsOverlay.classList.add('hidden'));

  els.relaxedToggle.addEventListener('change', () => {
    relaxed = els.relaxedToggle.checked;
  });
  els.contrastToggle.addEventListener('change', () => {
    highContrast = els.contrastToggle.checked;
  });
  els.pauseBtn.addEventListener('click', () => {
    if (screenMode !== 'playing') return;
    paused = !paused;
    els.pauseBtn.textContent = paused ? 'Resume (P)' : 'Pause (P)';
  });
  els.theaterBtn.addEventListener('click', () => {
    document.body.classList.toggle('theater-mode');
    els.theaterBtn.textContent = document.body.classList.contains('theater-mode') ? 'Exit Theater' : 'Theater';
  });
  els.fullscreenBtn.addEventListener('click', () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (canvasWrap.requestFullscreen) {
      canvasWrap.requestFullscreen().catch(() => {});
    }
  });
  els.muteBtn.addEventListener('click', () => {
    muted = !muted;
    els.muteBtn.textContent = muted ? 'Sound: OFF' : 'Sound: ON';
  });

  els.restartBtn.addEventListener('click', () => loadLevel(currentLevelIndex, true));
  els.overlayRetry.addEventListener('click', () => loadLevel(currentLevelIndex, true));
  els.overlayNext.addEventListener('click', () => loadLevel(currentLevelIndex + 1, true));

  renderGear(gear);
  loadLevel(progress.lastLevel || 0, false);
  requestAnimationFrame(loop);
}

init();
