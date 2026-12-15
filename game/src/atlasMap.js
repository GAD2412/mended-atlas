import { isPlateUnlocked } from './plateCatalog.js';

function formatBestTime(sec) {
  if (typeof sec !== 'number') return '—';
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function renderStars(count) {
  return [1, 2, 3].map((i) => (i <= count ? '★' : '☆')).join('');
}

/** Render the parchment Atlas Map screen with medallions, mode buttons, and computed totals. */
export function renderAtlasMap(container, {
  catalogTotals,
  save,
  mode,
  dailyInfo,
  onSelectMode,
  onStartPlate,
}) {
  const { plateCount, totalPoolDiffs, plates } = catalogTotals;
  const mendedCount = plates.filter((p) => (save.starsByPlate?.[p.id] ?? 0) > 0).length;
  const earnedStars = plates.reduce((sum, p) => sum + (save.starsByPlate?.[p.id] ?? 0), 0);
  const maxStars = plateCount * 3;
  const dailyDone = Boolean(dailyInfo?.dateLabel && save.dailyCompleted?.[dailyInfo.dateLabel]);

  const cardsHtml = plates.map((p) => {
    const unlocked = isPlateUnlocked(p.id, save, mode);
    const stars = save.starsByPlate?.[p.id] ?? 0;
    const best = formatBestTime(save.bestTimeByPlate?.[p.id]);
    const isDailyTarget = mode === 'daily' && dailyInfo?.plateId === p.id;
    return `
      <button class="atlas-medallion ${unlocked ? 'unlocked' : 'locked'} ${isDailyTarget ? 'daily-target' : ''}" data-plate-id="${p.id}" type="button" ${unlocked ? '' : 'disabled'}>
        <div class="medallion-frame">
          <img src="plates/${p.id}/base.webp" alt="${p.title}" class="medallion-img">
          ${unlocked ? '' : '<span class="medallion-lock">LOCKED</span>'}
        </div>
        <div class="medallion-meta">
          <div class="medallion-title">PLATE ${p.roman} · ${p.shortTitle}</div>
          <div class="medallion-sub">Tier ${p.tier} · ${p.poolSize} diffs (${p.activeStart} active) · ${stars ? `<span class="gold-stars">${renderStars(stars)}</span>` : 'Unmended'} · Best ${best}</div>
        </div>
      </button>
    `;
  }).join('');

  container.innerHTML = `
    <div class="atlas-shell">
      <header class="atlas-header">
        <div>
          <p class="atlas-kicker">CARTOGRAPHER'S RESTORATION DESK</p>
          <h1 class="atlas-heading">THE MENDED ATLAS</h1>
        </div>
        <div class="atlas-totals">${plateCount} plates · ${totalPoolDiffs} hand-placed differences · ${mendedCount}/${plateCount} mended · ${earnedStars}/${maxStars} ★</div>
      </header>

      <div class="atlas-modes" role="group" aria-label="Game modes">
        <button id="mode-expedition" class="mode-btn ${mode === 'expedition' ? 'active' : ''}" type="button">
          <strong>Expedition</strong>
          <span>Spreading Fracture · Unlock plates · Stars</span>
        </button>
        <button id="mode-relaxed" class="mode-btn ${mode === 'relaxed' ? 'active' : ''}" type="button">
          <strong>Relaxed</strong>
          <span>No clock · No fracture spreads · All plates open</span>
        </button>
        <button id="mode-daily" class="mode-btn ${mode === 'daily' ? 'active' : ''}" type="button">
          <strong>Daily Plate</strong>
          <span>Seed ${dailyInfo?.dateLabel ?? 'Today'} · ${dailyDone ? 'Completed today' : 'Ready to mend'}</span>
        </button>
      </div>

      <div class="atlas-grid">${cardsHtml}</div>

      <footer class="atlas-footer">
        <span>Click either plate to mend a lie · Wrong click advances fracture +4 s · Correct find holds fracture back 8 s</span>
        <span>Keys: Arrows + Tab + Enter · H Hint · Z Lens · 1–3 Zoom · M Mute</span>
      </footer>
    </div>
  `;

  container.querySelector('#mode-expedition').addEventListener('click', () => onSelectMode('expedition'));
  container.querySelector('#mode-relaxed').addEventListener('click', () => onSelectMode('relaxed'));
  container.querySelector('#mode-daily').addEventListener('click', () => onSelectMode('daily'));

  container.querySelectorAll('.atlas-medallion.unlocked').forEach((btn) => {
    btn.addEventListener('click', () => onStartPlate(btn.dataset.plateId));
  });
}
