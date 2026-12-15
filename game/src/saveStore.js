const STORAGE_KEY = 'mended_atlas_save_v1';

function defaultSave() {
  return {
    mode: 'expedition',
    unlockedIds: ['plate1'],
    starsByPlate: {},
    bestTimeByPlate: {},
    bestScoreByPlate: {},
    dailyCompleted: {},
    muted: false,
  };
}

/** Load persistent progress safely from localStorage. */
export function loadSave() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    return {
      ...defaultSave(),
      ...parsed,
      unlockedIds: Array.isArray(parsed.unlockedIds) && parsed.unlockedIds.length > 0
        ? Array.from(new Set(['plate1', ...parsed.unlockedIds]))
        : ['plate1'],
    };
  } catch {
    return defaultSave();
  }
}

function writeSave(save) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
  return save;
}

/** Persist plate completion stars, best time/score, and unlock the next catalog plate. */
export function savePlateResult(plateId, nextPlateId, { stars, elapsedSeconds, score, dailyDate }) {
  const save = loadSave();
  if (nextPlateId && !save.unlockedIds.includes(nextPlateId)) {
    save.unlockedIds.push(nextPlateId);
  }
  save.starsByPlate[plateId] = Math.max(save.starsByPlate[plateId] ?? 0, stars);
  const prevTime = save.bestTimeByPlate[plateId];
  if (typeof prevTime !== 'number' || elapsedSeconds < prevTime) {
    save.bestTimeByPlate[plateId] = Math.round(elapsedSeconds);
  }
  save.bestScoreByPlate[plateId] = Math.max(save.bestScoreByPlate[plateId] ?? 0, score);
  if (dailyDate) {
    save.dailyCompleted[dailyDate] = { plateId, stars, score };
  }
  return writeSave(save);
}

/** Save active play mode ('expedition' | 'relaxed' | 'daily'). */
export function setSavedMode(mode) {
  const save = loadSave();
  save.mode = mode;
  return writeSave(save);
}

/** Save mute state. */
export function setSavedMuted(muted) {
  const save = loadSave();
  save.muted = Boolean(muted);
  return writeSave(save);
}

/** Clear all saved progress back to defaults. */
export function resetSave() {
  return writeSave(defaultSave());
}
