const KIND_ICONS = [
  { key: 'recolor', label: 'recolor', svg: '<circle cx="12" cy="12" r="8" fill="#f3c652" stroke="#182032" stroke-width="2"/><path d="M12 4 A8 8 0 0 1 12 20 Z" fill="#3a9db3"/>' },
  { key: 'vanish', label: 'vanish', svg: '<circle cx="12" cy="12" r="8" fill="none" stroke="#f3c652" stroke-width="2" stroke-dasharray="3 3"/><path d="M8 8 L16 16 M16 8 L8 16" stroke="#ef6958" stroke-width="2"/>' },
  { key: 'appear', label: 'appear', svg: '<path d="M12 4 L14 10 L20 12 L14 14 L12 20 L10 14 L4 12 L10 10 Z" fill="#f3c652"/>' },
  { key: 'move', label: 'move', svg: '<circle cx="7" cy="12" r="3" fill="none" stroke="#f3c652" stroke-width="2"/><path d="M11 12 H18 M15 9 L19 12 L15 15" fill="none" stroke="#f3c652" stroke-width="2"/>' },
  { key: 'resize', label: 'resize', svg: '<rect x="5" y="10" width="6" height="6" fill="none" stroke="#9fb2d4" stroke-width="2"/><rect x="11" y="5" width="9" height="9" fill="none" stroke="#f3c652" stroke-width="2"/>' },
  { key: 'pattern', label: 'pattern', svg: '<rect x="5" y="5" width="14" height="14" rx="2" fill="none" stroke="#f3c652" stroke-width="2"/><path d="M9 5 V19 M15 5 V19" stroke="#58b3d1" stroke-width="2.5"/>' },
];

/** Populate and show the plate briefing card before play begins. */
export function renderBriefingCard(container, { plateMeta, manifest, mode, onBegin, onBackToAtlas }) {
  const poolSize = manifest.diffs.length;
  const activeStart = manifest.activeStart ?? 6;
  const maxSpreads = Math.min(3, Math.max(0, poolSize - activeStart));
  const modeText = mode === 'relaxed'
    ? 'RELAXED MODE · NO FRACTURE PRESSURE'
    : (mode === 'daily' ? 'DAILY PLATE · SHARED SEED' : 'EXPEDITION CAMPAIGN');

  const iconsHtml = KIND_ICONS.map(
    (k) => `<span class="brief-kind"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${k.svg}</svg><span>${k.label}</span></span>`,
  ).join('');

  container.innerHTML = `
    <div class="card-panel briefing-panel">
      <div class="brief-top">
        <span class="tier-badge">TIER ${plateMeta.roman === 'I' || plateMeta.tier === 1 ? 'I · EASY' : plateMeta.tier}</span>
        <span class="mode-pill">${modeText}</span>
      </div>
      <h1 class="brief-title">PLATE ${plateMeta.roman} · ${plateMeta.shortTitle}</h1>
      <div class="brief-facts">
        <p class="brief-fact">${poolSize} HAND-PLACED DIFFERENCES IN THE POOL</p>
        <p class="brief-fact">${activeStart} START HIDDEN · ${mode === 'relaxed' ? 'NO FRACTURE SPREADS IN RELAXED' : `UP TO ${maxSpreads} MORE SPREAD IN`}</p>
        <p class="brief-fact">MEND FAST: EACH FIND HOLDS THE FRACTURE BACK 8 s</p>
      </div>
      <div class="brief-kinds">${iconsHtml}</div>
      <p class="brief-stars">STARS: <strong>GOLD</strong> 0 spreads · <strong>SILVER</strong> ≤ 1 spread &amp; ≤ 3 misses · <strong>BRONZE</strong> plate mended</p>
      <div class="card-actions">
        <button id="begin-plate-btn" class="btn-primary" type="button">Begin Restoration</button>
        <button id="brief-atlas-btn" class="btn-secondary" type="button">Atlas Map</button>
      </div>
    </div>
  `;

  container.classList.remove('hidden');
  container.querySelector('#begin-plate-btn').addEventListener('click', onBegin);
  container.querySelector('#brief-atlas-btn').addEventListener('click', onBackToAtlas);
}
