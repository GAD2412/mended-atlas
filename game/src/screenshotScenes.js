const FIXED_SHOT_SEED = 20261216;

function centerOf(rect) {
  return {
    x: rect[0] + rect[2] / 2,
    y: rect[1] + rect[3] / 2,
  };
}

function waitFrames(count = 2) {
  return new Promise((resolve) => {
    let left = count;
    const timer = setTimeout(resolve, 150);
    const step = () => {
      left -= 1;
      if (left <= 0) {
        clearTimeout(timer);
        resolve();
      } else {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  });
}

/** Replay real clicks and real timer ticks for deterministic ?shot=<name> captures. */
export async function runScreenshotScene(shotName, controller) {
  window.__SHOT_READY = false;

  if (shotName === 'cover') {
    // Plate 1 Expedition mid-hunt: 1 spread occurred, 3 found (3rd mid-mend), 4 left, meter >= 75%
    await controller.startPlateRun('plate1', { mode: 'expedition', seed: FIXED_SHOT_SEED, skipBriefing: true, freezeClock: true });
    // Advance real fracture clock to trigger 1 spread (+1 dormant -> active: 6 -> 7)
    controller.advanceSimulation(30.2);
    // Advance clock 3s to clear spread banner, then find 2 diffs cleanly
    controller.advanceSimulation(3.0);
    const picks = controller.getState().active.slice(0, 3);
    const p0 = centerOf(picks[0].regionB ?? picks[0].regionA);
    controller.replayClick('B', p0.x, p0.y);
    controller.advanceSimulation(1.0);

    const p1 = centerOf(picks[1].regionA);
    controller.replayClick('A', p1.x, p1.y);
    controller.advanceSimulation(1.0);

    // Advance clock near spread threshold (29.6s), then find 3rd diff (-8s -> 21.6s) + 0.45s mid-mend -> 73.5% meter
    controller.advanceSimulation(28.6);
    const p2 = centerOf(picks[2].regionB ?? picks[2].regionA);
    controller.replayClick('B', p2.x, p2.y);
    controller.advanceSimulation(0.45);
    controller.renderNow();
  } else if (shotName === 'spread') {
    // Plate 2 moment a spread fires + lens open over an already-found spot (never reveals unfound)
    await controller.startPlateRun('plate2', { mode: 'expedition', seed: FIXED_SHOT_SEED, skipBriefing: true, freezeClock: true });
    const first = controller.getState().active[0];
    const pt = centerOf(first.regionA);
    controller.replayClick('A', pt.x, pt.y);
    controller.advanceSimulation(1.1);
    // Tick until spread fires (30s) -> spread banner active + crack flash!
    controller.advanceSimulation(38.1);
    controller.openLensAt(pt.x - 24, pt.y + 8);
    controller.renderNow();
  } else if (shotName === 'briefing') {
    // Briefing card over dimmed Plate 2 play screen
    await controller.startPlateRun('plate2', { mode: 'expedition', seed: FIXED_SHOT_SEED, skipBriefing: false, freezeClock: true });
    controller.renderNow();
  } else if (shotName === 'complete') {
    // Really finish Plate 1 via replayed clicks on every active diff
    await controller.startPlateRun('plate1', { mode: 'expedition', seed: FIXED_SHOT_SEED, skipBriefing: true, freezeClock: true });
    const active = [...controller.getState().active];
    for (const diff of active) {
      const pt = centerOf(diff.regionB ?? diff.regionA);
      controller.replayClick('B', pt.x, pt.y);
      controller.advanceSimulation(1.0);
    }
    controller.renderNow();
  }

  await waitFrames(4);
  window.__SHOT_READY = true;
}
