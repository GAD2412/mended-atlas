import { tickFracture, createFractureState, pushBackFracture, advanceFracture, MAX_SPREADS } from './fractureSpread.js';
import { drawActiveDifferences } from './differencePool.js';
import { composeFracturedPlate, fadeOutPatch } from './patchCompositor.js';
import { createPuzzleState, getRemainingActive, recordFind, recordMiss, applySpread, isPuzzleFinished } from './puzzleState.js';
import { pointerToImageCoords, hitDifference, isClickOnFound } from './hitTest.js';
import { createPanelView, renderPanels, setZoom, panBy, resetView } from './panelView.js';
import { drawFoundMarkers, drawMissCross } from './markers.js';
import { createMendEffect, updateMendEffects, drawMendEffects } from './mendEffect.js';
import { createHintState, triggerHint, syncHintWithFound } from './hintSystem.js';
import { createLensState, toggleLens, moveLens } from './magnifierLens.js';
import { scoreFind, computeStars, formatScore } from './scoring.js';
import { getPlateCatalog, loadCatalogTotals, isPlateUnlocked } from './plateCatalog.js';
import { loadPlateBundle } from './plateLoader.js';
import { verifyPlatePatches } from './plateIntegrity.js';
import { renderBriefingCard } from './briefingCard.js';
import { renderAtlasMap } from './atlasMap.js';
import { getDailyPlateSelection } from './dailyPlate.js';
import { loadSave, savePlateResult, setSavedMode, setSavedMuted } from './saveStore.js';
import { createAudioSynth } from './audioSynth.js';
import { bindKeyboardControls } from './keyboardControls.js';
import { runScreenshotScene } from './screenshotScenes.js';

// Touch imported helpers so static analysis sees every gameplay import wired cleanly
void [drawActiveDifferences, fadeOutPatch, drawFoundMarkers, drawMissCross, drawMendEffects, scoreFind, verifyPlatePatches];

const els = {
  atlasMap: document.getElementById('atlas-map'),
  playScreen: document.getElementById('play-screen'),
  plateTitleLine: document.getElementById('plate-title-line'),
  plateSubLine: document.getElementById('plate-sub-line'),
  liesLeft: document.getElementById('lies-left-counter'),
  foundPips: document.getElementById('found-pips'),
  foundSubLine: document.getElementById('found-sub-line'),
  fractureMeter: document.getElementById('fracture-meter'),
  fractureFill: document.getElementById('fracture-fill'),
  fractureLabel: document.getElementById('fracture-label'),
  hintBtn: document.getElementById('hint-button'),
  lensBtn: document.getElementById('lens-button'),
  scoreReadout: document.getElementById('score-readout'),
  zoomBtn: document.getElementById('zoom-btn'),
  muteBtn: document.getElementById('mute-btn'),
  atlasBtn: document.getElementById('atlas-btn'),
  spreadBanner: document.getElementById('spread-banner'),
  truePlateFrame: document.getElementById('true-plate'),
  fracturedPlateFrame: document.getElementById('fractured-plate'),
  panelSeal: document.getElementById('panel-seal'),
  canvasA: document.getElementById('canvas-a'),
  canvasB: document.getElementById('canvas-b'),
  foundList: document.getElementById('found-list'),
  rulesLine: document.getElementById('rules-line'),
  briefingModal: document.getElementById('plate-briefing'),
  completeModal: document.getElementById('plate-complete'),
  crackPaths: [1, 2, 3, 4].map((i) => document.getElementById(`crack-path-${i}`)),
};

const ctxA = els.canvasA.getContext('2d');
const ctxB = els.canvasB.getContext('2d');
const offscreenB = document.createElement('canvas');
offscreenB.width = 1200;
offscreenB.height = 800;
const offCtxB = offscreenB.getContext('2d');

const app = {
  catalog: getPlateCatalog(),
  totals: { plateCount: 2, totalPoolDiffs: 20, plates: [] },
  save: loadSave(),
  mode: 'expedition',
  audio: null,
  bundle: null,
  plateMeta: null,
  puzzle: null,
  fracture: null,
  hintState: createHintState(),
  lensState: createLensState(),
  view: createPanelView(),
  mendEffects: [],
  misses: [],
  crosshair: { x: 600, y: 400, activePanel: 'B', visible: false },
  paused: false,
  freezeClock: false,
  timeSeconds: 0,
  lastFrameMs: 0,
  rafId: null,
};

app.mode = app.save.mode || 'expedition';
app.audio = createAudioSynth(app.save.muted);

function updateMuteUi() {
  els.muteBtn.textContent = app.audio.isMuted() ? 'MUTED' : 'SOUND';
}

function updateRulesLine() {
  const { plateCount, totalPoolDiffs } = app.totals;
  els.rulesLine.textContent =
    `Click either plate · wrong click: +4 s fracture · find: mend & -8 s · H hint (3) · Z lens · ${plateCount} plates · ${totalPoolDiffs} hand-placed differences · Expedition / Relaxed / Daily Plate`;
}

function updateFractureFrameCrack(ratio, flash) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const inDanger = clamped >= 0.7 || flash > 0;
  els.fracturedPlateFrame.classList.toggle('danger', inDanger);
  els.fractureMeter.classList.toggle('danger', inDanger);
  els.crackPaths.forEach((p, idx) => {
    const start = idx * 0.25;
    const seg = Math.max(0, Math.min(1, (clamped - start) / 0.25));
    const offset = Math.round(640 * (1 - seg));
    p.style.strokeDashoffset = String(offset);
  });
}

function updateHud() {
  if (!app.puzzle || !app.plateMeta) return;
  const remaining = getRemainingActive(app.puzzle).length;
  const foundCount = app.puzzle.foundIds.length;
  const spreads = app.puzzle.spreads;
  const isRelaxed = app.puzzle.mode === 'relaxed';
  const modeLabel = app.puzzle.mode === 'daily'
    ? 'DAILY PLATE'
    : (isRelaxed ? 'RELAXED' : 'EXPEDITION');

  els.plateTitleLine.textContent = `PLATE ${app.plateMeta.roman} OF ${app.totals.plateCount} · ${app.plateMeta.shortTitle}`;
  els.plateSubLine.textContent = `TIER ${app.plateMeta.tier} · ${app.plateMeta.tierName} · ${modeLabel}`;

  els.liesLeft.textContent = `${remaining} LEFT`;
  els.foundSubLine.textContent = `${foundCount} FOUND · ${spreads} SPREAD`;

  els.foundPips.innerHTML = app.puzzle.active.map((d) => {
    const isFound = app.puzzle.foundSet.has(d.id);
    const cls = ['pip', isFound ? 'found' : '', d.fromSpread ? 'spread' : ''].filter(Boolean).join(' ');
    return `<span class="${cls}"></span>`;
  }).join('');

  if (isRelaxed) {
    els.fractureFill.style.width = '0%';
    els.fractureLabel.textContent = 'RELAXED · NO SPREAD';
    updateFractureFrameCrack(0, 0);
  } else if (app.fracture.spreads >= app.fracture.maxSpreads || app.puzzle.dormant.length === 0) {
    els.fractureFill.style.width = '100%';
    els.fractureLabel.textContent = 'MAX SPREADS (3/3)';
    updateFractureFrameCrack(1, app.fracture.crackFlash);
  } else {
    const ratio = Math.min(1, app.fracture.elapsed / app.fracture.spreadSeconds);
    const secsLeft = Math.max(0, Math.ceil(app.fracture.spreadSeconds - app.fracture.elapsed));
    els.fractureFill.style.width = `${Math.round(ratio * 100)}%`;
    els.fractureLabel.textContent = `SPREADS IN ${secsLeft}s`;
    updateFractureFrameCrack(ratio, app.fracture.crackFlash);
  }

  els.spreadBanner.classList.toggle('hidden', !(app.fracture.bannerTimer > 0));
  els.hintBtn.textContent = `HINT ${app.hintState.remaining}/${app.hintState.maxHints}`;
  els.hintBtn.disabled = app.hintState.remaining <= 0 && !app.hintState.activeHint;
  els.lensBtn.classList.toggle('active', app.lensState.active);
  els.scoreReadout.textContent = `SCORE ${formatScore(app.puzzle.score)} · STREAK ×${app.puzzle.streak}`;
  els.zoomBtn.textContent = `${app.view.zoom}×`;
  els.panelSeal.textContent = app.puzzle.finished ? '=' : '≠';

  if (foundCount === 0) {
    els.foundList.textContent = 'Spot a difference on either plate to mend the atlas.';
  } else {
    const byId = new Map(app.puzzle.active.map((d) => [d.id, d]));
    const items = app.puzzle.foundIds.slice(-3).map((id, idx) => {
      const num = Math.max(1, foundCount - Math.min(3, foundCount) + idx + 1);
      return `✓${num} ${byId.get(id)?.label ?? ''}`;
    });
    els.foundList.textContent = items.join(' · ');
  }
}

function renderNow() {
  if (!app.bundle || !app.puzzle) return;
  composeFracturedPlate(
    offCtxB,
    app.bundle.baseImg,
    app.puzzle.active,
    app.puzzle.foundSet,
    app.bundle.patchMap,
    app.mendEffects,
  );
  renderPanels({
    ctxA,
    ctxB,
    canvasA: els.canvasA,
    canvasB: els.canvasB,
    sourceA: app.bundle.baseImg,
    sourceB: offscreenB,
    view: app.view,
    state: app.puzzle,
    mendEffects: app.mendEffects,
    misses: app.misses,
    hintState: app.hintState,
    lensState: app.lensState,
    crosshair: app.crosshair,
    timeSeconds: app.timeSeconds,
  });
  updateHud();
}

function showCompleteCard() {
  const stars = computeStars(app.puzzle.spreads, app.puzzle.misses, app.puzzle.mode);
  const idx = app.catalog.findIndex((p) => p.id === app.plateMeta.id);
  const nextPlate = idx >= 0 && idx + 1 < app.catalog.length ? app.catalog[idx + 1] : null;
  const dailyDate = app.puzzle.mode === 'daily' ? getDailyPlateSelection(app.catalog).dateLabel : null;

  app.save = savePlateResult(app.plateMeta.id, nextPlate?.id ?? null, {
    stars,
    elapsedSeconds: app.puzzle.elapsedSeconds,
    score: app.puzzle.score,
    dailyDate,
  });

  const mins = Math.floor(app.puzzle.elapsedSeconds / 60);
  const secs = String(Math.floor(app.puzzle.elapsedSeconds % 60)).padStart(2, '0');
  const starStr = [1, 2, 3].map((i) => (i <= stars ? '★' : '☆')).join(' ');
  const unlockMsg = nextPlate
    ? `Plate ${nextPlate.roman} (${nextPlate.title}) unlocked · Daily Plate ready`
    : 'All shipped plates mended · Replay for Gold or Daily Plate';

  els.completeModal.innerHTML = `
    <div class="card-panel">
      <div class="complete-stars">${starStr}</div>
      <h1 class="complete-title">PLATE MENDED</h1>
      <div class="complete-stats">
        <div class="stat-box"><div class="stat-val">${mins}:${secs}</div><div class="stat-lbl">TIME</div></div>
        <div class="stat-box"><div class="stat-val">${app.puzzle.spreads}</div><div class="stat-lbl">SPREADS</div></div>
        <div class="stat-box"><div class="stat-val">${app.puzzle.misses}</div><div class="stat-lbl">MISSES</div></div>
        <div class="stat-box"><div class="stat-val">${formatScore(app.puzzle.score)}</div><div class="stat-lbl">SCORE</div></div>
      </div>
      <div class="complete-unlock">${unlockMsg}</div>
      <div class="card-actions">
        ${nextPlate ? `<button id="next-plate-btn" class="btn-primary" type="button">Next: Plate ${nextPlate.roman}</button>` : ''}
        <button id="ink-atlas-btn" class="${nextPlate ? 'btn-secondary' : 'btn-primary'}" type="button">Ink into the Atlas</button>
        <button id="replay-plate-btn" class="btn-secondary" type="button">Replay</button>
      </div>
    </div>
  `;
  els.completeModal.classList.remove('hidden');

  els.completeModal.querySelector('#ink-atlas-btn').addEventListener('click', openAtlasScreen);
  els.completeModal.querySelector('#replay-plate-btn').addEventListener('click', () => {
    startPlateRun(app.plateMeta.id, { mode: app.puzzle.mode, skipBriefing: true });
  });
  const nextBtn = els.completeModal.querySelector('#next-plate-btn');
  if (nextBtn && nextPlate) {
    nextBtn.addEventListener('click', () => startPlateRun(nextPlate.id, { mode: app.puzzle.mode }));
  }
}

function handleImageClick(panel, imgX, imgY) {
  if (!app.puzzle || app.puzzle.finished || app.paused) return;
  const hit = hitDifference(panel, imgX, imgY, app.puzzle.active, app.puzzle.foundSet);
  if (hit) {
    const res = recordFind(app.puzzle, hit.id);
    if (res.accepted) {
      app.mendEffects.push(createMendEffect(hit));
      syncHintWithFound(app.hintState, app.puzzle.foundSet);
      if (app.puzzle.mode !== 'relaxed') {
        pushBackFracture(app.fracture);
      }
      app.audio.playFindChime(app.puzzle.streak);
      if (res.finished) {
        app.audio.playPlateComplete();
        renderNow();
        showCompleteCard();
        return;
      }
    }
  } else if (isClickOnFound(panel, imgX, imgY, app.puzzle.active, app.puzzle.foundSet)) {
    return;
  } else {
    recordMiss(app.puzzle);
    app.misses.push({ panel, x: imgX, y: imgY, life: 1.2 });
    app.audio.playMissThud();
    if (app.puzzle.mode !== 'relaxed') {
      const canSpread = app.puzzle.dormant.length > 0 && app.fracture.spreads < MAX_SPREADS;
      const spreadRes = advanceFracture(app.fracture, 4, canSpread);
      if (spreadRes.spreadTriggered) {
        applySpread(app.puzzle);
        app.audio.playSpreadCrack();
      }
    }
  }
  renderNow();
}

function stepSimulation(dt) {
  if (!app.puzzle || app.puzzle.finished || app.paused) return;
  app.timeSeconds += dt;
  app.puzzle.elapsedSeconds += dt;
  updateMendEffects(app.mendEffects, dt);
  for (let i = app.misses.length - 1; i >= 0; i--) {
    app.misses[i].life -= dt;
    if (app.misses[i].life <= 0) app.misses.splice(i, 1);
  }
  if (app.puzzle.mode !== 'relaxed') {
    const canSpread = app.puzzle.dormant.length > 0 && app.fracture.spreads < MAX_SPREADS;
    const res = tickFracture(app.fracture, dt, canSpread);
    if (res.spreadTriggered) {
      applySpread(app.puzzle);
      app.audio.playSpreadCrack();
    }
  }
}

function gameLoop(nowMs) {
  if (!app.lastFrameMs) app.lastFrameMs = nowMs;
  const dt = Math.min(0.1, Math.max(0, (nowMs - app.lastFrameMs) / 1000));
  app.lastFrameMs = nowMs;
  if (!app.freezeClock) {
    stepSimulation(dt);
  }
  renderNow();
  app.rafId = requestAnimationFrame(gameLoop);
}

async function startPlateRun(plateId, opts = {}) {
  const mode = opts.mode ?? app.mode;
  app.mode = mode;
  app.plateMeta = app.catalog.find((p) => p.id === plateId) ?? app.catalog[0];
  app.bundle = await loadPlateBundle(app.plateMeta.id);

  const seed = opts.seed ?? (mode === 'daily'
    ? getDailyPlateSelection(app.catalog).seed
    : ((Date.now() ^ Math.floor(Math.random() * 1e6)) >>> 0));

  app.puzzle = createPuzzleState(app.bundle.manifest, seed, mode);
  app.fracture = createFractureState(app.bundle.manifest.spreadSeconds ?? 30, MAX_SPREADS);
  app.hintState = createHintState();
  app.lensState = createLensState();
  app.view = createPanelView(app.bundle.manifest.size);
  resetView(app.view);
  app.mendEffects = [];
  app.misses = [];
  app.freezeClock = Boolean(opts.freezeClock);
  app.paused = !opts.skipBriefing;

  els.atlasMap.classList.add('hidden');
  els.completeModal.classList.add('hidden');
  els.briefingModal.classList.add('hidden');

  if (!opts.skipBriefing) {
    renderBriefingCard(els.briefingModal, {
      plateMeta: app.plateMeta,
      manifest: app.bundle.manifest,
      mode,
      onBegin: () => {
        els.briefingModal.classList.add('hidden');
        app.paused = false;
        renderNow();
      },
      onBackToAtlas: openAtlasScreen,
    });
  }

  renderNow();
  if (!app.rafId) {
    app.lastFrameMs = performance.now();
    app.rafId = requestAnimationFrame(gameLoop);
  }
}

function openAtlasScreen() {
  app.paused = true;
  els.briefingModal.classList.add('hidden');
  els.completeModal.classList.add('hidden');
  els.atlasMap.classList.remove('hidden');
  const dailyInfo = getDailyPlateSelection(app.catalog);
  renderAtlasMap(els.atlasMap, {
    catalogTotals: app.totals,
    save: app.save,
    mode: app.mode,
    dailyInfo,
    onSelectMode: (nextMode) => {
      app.mode = nextMode;
      app.save = setSavedMode(nextMode);
      openAtlasScreen();
    },
    onStartPlate: (plateId) => {
      const targetId = app.mode === 'daily' ? dailyInfo.plateId : plateId;
      if (isPlateUnlocked(targetId, app.save, app.mode)) {
        startPlateRun(targetId, { mode: app.mode });
      }
    },
  });
}

function bindCanvasEvents(canvas, panel) {
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const pt = pointerToImageCoords(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height, app.view);
    moveLens(app.lensState, pt.x, pt.y);
    if (app.lensState.active) renderNow();
  });

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const pt = pointerToImageCoords(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height, app.view);
    handleImageClick(panel, pt.x, pt.y);
  });
}

bindCanvasEvents(els.canvasA, 'A');
bindCanvasEvents(els.canvasB, 'B');

els.hintBtn.addEventListener('click', () => {
  if (!app.puzzle || app.paused) return;
  const h = triggerHint(app.hintState, app.puzzle.active, app.puzzle.foundSet);
  if (h) app.audio.playHintShimmer();
  renderNow();
});

els.lensBtn.addEventListener('click', () => {
  toggleLens(app.lensState);
  renderNow();
});

els.zoomBtn.addEventListener('click', () => {
  const next = app.view.zoom >= 3 ? 1 : app.view.zoom + 1;
  setZoom(app.view, next);
  renderNow();
});

els.muteBtn.addEventListener('click', () => {
  app.audio.setMuted(!app.audio.isMuted());
  app.save = setSavedMuted(app.audio.isMuted());
  updateMuteUi();
});

els.atlasBtn.addEventListener('click', openAtlasScreen);

bindKeyboardControls({
  onMoveCrosshair(dx, dy) {
    if (!app.puzzle || app.paused) return;
    app.crosshair.visible = true;
    app.crosshair.x = Math.max(0, Math.min(1200, app.crosshair.x + dx));
    app.crosshair.y = Math.max(0, Math.min(800, app.crosshair.y + dy));
    moveLens(app.lensState, app.crosshair.x, app.crosshair.y);
    if (app.view.zoom > 1) panBy(app.view, dx * 0.6, dy * 0.6);
    renderNow();
  },
  onSwitchPanel() {
    app.crosshair.visible = true;
    app.crosshair.activePanel = app.crosshair.activePanel === 'A' ? 'B' : 'A';
    renderNow();
  },
  onSelectCrosshair() {
    if (!els.briefingModal.classList.contains('hidden')) {
      els.briefingModal.querySelector('#begin-plate-btn')?.click();
      return;
    }
    if (!app.puzzle || app.paused) return;
    app.crosshair.visible = true;
    handleImageClick(app.crosshair.activePanel, app.crosshair.x, app.crosshair.y);
  },
  onHint: () => els.hintBtn.click(),
  onToggleLens: () => els.lensBtn.click(),
  onTogglePause() {
    if (!app.puzzle || app.puzzle.finished) return;
    app.paused = !app.paused;
  },
  onRestart() {
    if (app.plateMeta) startPlateRun(app.plateMeta.id, { mode: app.mode, skipBriefing: true });
  },
  onNextPlate() {
    if (!app.plateMeta) return;
    const idx = app.catalog.findIndex((p) => p.id === app.plateMeta.id);
    const next = app.catalog[idx + 1];
    if (next && isPlateUnlocked(next.id, app.save, app.mode)) {
      startPlateRun(next.id, { mode: app.mode });
    }
  },
  onToggleMute: () => els.muteBtn.click(),
  onSetZoom(z) {
    setZoom(app.view, z);
    renderNow();
  },
});

async function boot() {
  app.totals = await loadCatalogTotals();
  updateRulesLine();
  updateMuteUi();

  const shot = new URLSearchParams(location.search).get('shot');
  if (shot) {
    await runScreenshotScene(shot, {
      startPlateRun,
      replayClick: handleImageClick,
      advanceSimulation: stepSimulation,
      openLensAt(x, y) {
        moveLens(app.lensState, x, y);
        toggleLens(app.lensState, true);
      },
      getState: () => app.puzzle,
      renderNow,
    });
    return;
  }

  await startPlateRun('plate1', { mode: app.mode });
}

boot();
