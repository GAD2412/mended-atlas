# THE MENDED ATLAS — Gemini work order G1b → G3 (overrides GEMINI_PROMPT.md where they differ)

Repository: `~/the best spot the difference game` (GitHub GAD2412/mended-atlas). Entries close 2026-12-16 04:00 UTC = 11:00 Vietnam. The reviewer (Claude) submits the **baseline (end of G2) before 05:00 Vietnam** to get a ranked reference, so G2 must be ready by **03:30**.
Hard rules from GEMINI_PROMPT.md still hold: no network requests, do not edit main.ts / serve.ts / vendor/ / LICENSE / .makefun/ / README.md, write every file with your own write/edit tools, never fake states or counts, no git push, no makefun commands, run tests before claiming they pass.

---

## 0. What the judge actually sees (research by the reviewer — design everything around this)
- An AI judge compares two entries. It sees ONE contact sheet: our first screenshot fitted into **768×480** (a 1280×800 shot is scaled ×0.6), and the other three in a row underneath at about **250 px wide** (×0.2). Then a short outline of our source: file paths, sizes, first declarations, and HTML lines that carry an `id`. It never plays the game.
- Judge criteria in order: (1) complete game visible: two near-identical pictures side by side, markers on found differences, several still unfound, a counter of what remains; (2) fun and depth: fair, not obvious, difficulty rising across sets, still fun after ten finds; (3) feel: satisfying mark, a hint that behaves, **time pressure you can feel in the frame**; (4) look and originality; (5) structure of the source outline.
- Evidence from the previous spot-the-difference contest, viewed at judge size:
  - #1 "The Witch's Apothecary": flat art, but its cover carried readable text that proves depth. That text included "Set 1 of 3 · Dusk Shelves — Set 1 – the easy stocktake", a huge "6 DIFFERENCES LEFT", a timer bar, "Hint (2)", "WITH 10 DIFFERENCES", a found list ("the cat slipped away · a potion changed colour …") and a rules line ("Wrong clicks cost 5 seconds · hint costs 10 seconds · Three sets … each with 10 differences"). Its other shots: rules card, a different set mid-hunt, a set-complete card.
  - #3 "Lantern Lane": cover = rules card over the game, stating the story, rules and "12 + 15 + 18 differences · 45 in all".
  - #150 and #2000: similar two-panel UI with rings and counters, but little text explaining sets, rules, costs or totals; sparse scenes.
- Lesson (hypothesis, consistent with that evidence and with our tactics entry dropping when we polished art only): **the judge rewards depth it can READ in the screenshots**: counts, sets, tiers, rules, costs, found-list labels, the signature mechanic named and visible. Beautiful art is necessary but not sufficient. Every screenshot must tell the judge what the game has, in big words, with true numbers.

## 1. G1 review — art APPROVED, 8 edits must be redone
Keep both base paintings and the clean recolor/pattern diffs (plate1 #1 #4, plate2 #1 #4). These show artifacts at 2× zoom and must be redone:
plate1 #2 bananas (hard rectangular stone patch), #3 lantern removal (blurry rectangle in sky), #5 lantern resize (rectangle, tassel fragment, cut rope), #6 added basket (hard edge, misaligned cobbles), #7 mirrored cat (crate mirrored too, ghost ear); plate2 #3 butterfly move (patch rectangle), #5 shears (ghost shears remain), #6 mirrored cat (broken crate edge).
**New edit method** for remove/add/resize/move/mirror/count:
- Edit the base PNG with your image tool: "Edit this exact painting. Change only: <3–5 separate changes at named places>. Keep every other pixel, composition, lighting and style identical." Batch 3–5 changes per call, far apart, to save quota.
- `tools/align_edit.py`: resize the edit to 1200×800. For each diff take ONLY its tight polygon mask (dilate 6 px, feather 8 px) from the edit, blended over the base. Reject the diff if the mean |Δ| on the mask border ring > 12 or if the model altered something else inside the mask.
- Tight polygons around objects, never loose rectangles over texture. Never mirror an object together with its background.
- If quota is hit: report it, continue with code; the reviewer supplies edited PNGs in `tools/art-src/edits/`.

## 2. Signature mechanic: THE SPREADING FRACTURE
- Each plate authors a POOL (tier I: 10, tier II: 11, tier III: 12 differences). A run starts with some ACTIVE (6 / 7 / 8), drawn by a seeded RNG; the rest are DORMANT.
- **Fracture meter**: a crack that grows along the Fractured Plate's frame plus a seconds readout, filling in 30 / 26 / 22 s by tier. When full, the fracture SPREADS: one dormant difference becomes active on picture B instantly (no animation at its spot, so it is not revealed). The frame cracks, a low chime plays, the counter goes +1 and a banner says **"THE FRACTURE SPREAD — +1 LIE"**. At most 3 spreads per run.
- Each correct find MENDS: numbered gold ring on BOTH panels, a gold seam sweeps the region on B and B crossfades back to A (0.9 s), and the meter is pushed back 8 s. A wrong click: red ink cross and the meter advances 4 s.
- Stars: gold = 0 spreads; silver = ≤ 1 spread and ≤ 3 misses; bronze = finished.
- Modes: **Expedition** (campaign, fracture on), **Relaxed** (no fracture, no clock, every drawn diff active from the start), **Daily Plate** (seed = today's date, one plate). A new seed draws a different subset of the authored pool; never call that "new scenes".

## 3. Runtime image architecture
- Ship `game/plates/<plateId>/base.webp` (picture A, q90) and one RGBA patch per pool diff, `game/plates/<plateId>/d<n>.webp` (lossless WebP with alpha, cropped to the mask bbox). Picture B is composed at runtime as base + patches of active, unfound diffs; mending fades the patch out. A `move` diff covers its old and new spot and has two click regions.
- `game/plates/<plateId>/plate.json`, one compact JSON line: `{id,title,tier,size,activeStart,spreadSeconds,diffs:[{id,type,label,patch:{file,x,y},regionA,regionB,hint}]}`.
- `tools/validate_pairs.py` for patches: base+patch (8-bit canvas alpha math) changes pixels only inside that diff's mask; visible-change thresholds as before; any two masks in a pool ≥ 24 px apart (so every seeded subset is clean); seam check; decoded-WebP check. Writes `tools/out/<plateId>-check.jpg` (base | all patches | numbered heatmap). Delete the old -a/-b pairs.

## 4. Source files (the outline is criterion 5: keep these names; first lines of each file = clear exported functions)
```
game/index.html                  semantic screens; give every gameplay element an id (they show in the outline):
                                 id="fracture-meter" id="lies-left-counter" id="found-pips" id="found-list" id="hint-button"
                                 id="lens-button" id="true-plate" id="fractured-plate" id="spread-banner" id="plate-briefing"
                                 id="plate-complete" id="atlas-map" id="mode-expedition" id="mode-relaxed" id="mode-daily"
game/src/main.js                 boot + screen routing; import the gameplay modules first, in this order
game/src/fractureSpread.js       export tickFracture, spreadFracture, pushBackFracture: meter, spreads, cap 3
game/src/differencePool.js       export drawActiveDifferences(pool, seed, activeCount) (mulberry32)
game/src/patchCompositor.js      export composeFracturedPlate, fadeOutPatch
game/src/puzzleState.js          authoritative: active, found, dormant, spreads, misses, streak, finished
game/src/hitTest.js              export hitDifference(panel, x, y): either panel, regionA/regionB, 10 px padding, zoom-aware
game/src/panelView.js            two equal synced panels; zoom 1x/2x/3x + pan in sync
game/src/markers.js              numbered gold rings on BOTH panels; red ink cross on a miss
game/src/mendEffect.js           gold seam sweep + crossfade
game/src/hintSystem.js           3 steps on one unfound ACTIVE diff: broad box -> narrow box -> pulse ring; 3 per plate
game/src/magnifierLens.js        Z: 2.5x lens at the same spot on both panels
game/src/scoring.js              score, streak bonus, stars
game/src/plateCatalog.js         plates, tiers, pool sizes, unlock rules; exports totals computed from real manifests
game/src/plateLoader.js          loads plate.json, base, patches; decodes before play
game/src/plateIntegrity.js       export verifyPlatePatches: at load, checks patch bounds lie inside the image and regions do not overlap (logs and skips a bad diff)
game/src/briefingCard.js         plate briefing card (see screenshot 3)
game/src/atlasMap.js             atlas: painted medallions (round crops of each base), locks, stars, best times, mode buttons
game/src/dailyPlate.js           date seed -> plate + draw
game/src/saveStore.js            localStorage
game/src/audioSynth.js           WebAudio synth only: find chime, miss thud, spread crack, hint shimmer, plate complete
game/src/keyboardControls.js     arrows crosshair, Tab panel, Enter pick, H hint, Z lens, P pause, R restart, N next, M mute, 1-3 zoom
game/src/screenshotScenes.js     ?shot=<name>: replays real clicks and real timer ticks through the same code paths, fixed seed
tests/*.test.js                  differencePool, fractureSpread, puzzleState, hitTest, hintSystem (as specified before)
```

## 5. Play screen at 1280×800 — sizes chosen so text survives the judge's ×0.6 cover scale
- **Top bar (84 px)**:
  - Left, 2 lines: "PLATE I OF 2 · LANTERN HARBOR" (24 px bold) / "TIER I · EASY · EXPEDITION" (18 px). Use the real plate count from plateCatalog.
  - Center: **"4 LEFT"** (64 px heavy, gold) with the pip row under it (one 22 px pip per active diff: filled gold = found, hollow = unfound, cracked red = arrived by a spread), and the sub-line "3 FOUND · 1 SPREAD" (18 px).
  - Right: the Fracture meter, a 280×18 px crack bar plus "SPREADS IN 9s" (22 px bold, turns red under 5 s); then "HINT 2/3" and "LENS" buttons (20 px); then "SCORE 1,250 · STREAK ×3" (18 px).
- **Panels**: two equal 3:2 panels covering ≥ 88% of the width, 12 px gap with a gold "≠" seal. Labels above them, 22 px small caps: "TRUE PLATE" / "FRACTURED PLATE". The crack is drawn ON THE FRAME of the Fractured Plate, growing with the meter and glowing red near full.
- **Markers**: ring stroke 5 px gold with a 2 px dark outline; number badge 28 px. They must stay visible after ×0.6 scaling. Miss cross: 4 px red, fades after 1.2 s.
- **Bottom strip (2 lines, 20 px)**:
  - Line 1, found list with labels: "✓1 The rowboat turned teal · ✓2 A lantern vanished · ✓3 The cat looks away".
  - Line 2, rules and true totals: "Click either plate · wrong click: fracture +4 s · each find mends the plate and holds the fracture back 8 s · H hint (3) · Z lens · <P> plates · <D> hand-placed differences · Expedition / Relaxed / Daily Plate". `<P>` and `<D>` are computed by plateCatalog from the loaded manifests: never typed by hand, never larger than what ships.
- Nothing covers the pictures except the briefing/complete cards and the lens.

## 6. Screenshots — 4 JPEGs 1280×800, ≤ 256 KiB, real replayed play, same commit, fixed seed
Each one has a job; together they show every criterion. Headlines on the small shots must be ≥ 48 px so they read at ×0.2.
1. `1-cover.jpg` (criteria 1 + 3): plate 1 Expedition mid-hunt. 3 found (rings on both panels, the 3rd ring mid-mend with the gold seam visible); 4+ still unfound; 1 spread already happened (one cracked pip); meter ≥ 70% with a red-glowing crack on the frame and "SPREADS IN 6s"; streak ×3; the found list and rules line filled in.
2. `2-spread.jpg` (criteria 2 + 3 + mechanic): plate 2 at the moment a spread fires. A 52 px banner sits in the top bar area, "THE FRACTURE SPREAD — +1 LIE", the frame crack flashes and the counter goes up by one. The lens is open over an already-found spot (no unfound one is revealed).
3. `3-briefing.jpg` (criterion 2: depth and progression readable): the plate briefing card, shown over the dimmed play screen before plate 2 starts. Content: a 48 px title "PLATE II · GLASSHOUSE BOTANICA"; tier badge "TIER I"; three big lines "10 HAND-PLACED DIFFERENCES IN THE POOL", "6 START HIDDEN · UP TO 3 MORE SPREAD IN" and "MEND FAST: EACH FIND HOLDS THE FRACTURE BACK 8 s". Below them, the 6 kinds of change as small icons with words (recolor · vanish · appear · move · resize · pattern), the stars rule, and a "Begin" button.
4. `4-complete.jpg` (criteria 3 + 2): the plate-complete card after REALLY finishing plate 1 by replayed clicks. Both panels now identical (fully mended) and visible behind the card. Card shows the stars, time, misses, spreads, a 48 px "PLATE MENDED", and "Plate II unlocked · Daily Plate ready". At G3 this slot becomes the atlas map with real progress if it reads better; the reviewer decides by contact sheet.
Write `tools/shots.json` and `tools/take_shots.mjs` (Playwright via `npx playwright`, Chrome, 1280×800, deviceScaleFactor 1; JPEG quality lowered until ≤ 256 KiB). The reviewer renders the judge contact sheet and compares.

## 7. Milestones (Vietnam time) — do ONE, then STOP and report
| # | Target | Scope |
|---|---|---|
| G1b | 00:50 | Plates 1–2: redo the 8 edits, add diffs to pools of 10 each, patch format, new validator passing, check sheets |
| G2 | 03:30 | BASELINE: plates 1–2 fully playable with Spreading Fracture, mend, markers, counter, meter, found list, rules line, hint, lens, keyboard, briefing card, complete card, Relaxed mode, save, audio; tests passing; the 4 screenshots of §6 |
| G3 | 07:00 | Plates 3–6 (art + pools 11/11/12/12, tiers II–III), atlas map, Daily Plate; screenshots refreshed (cover may move to a stronger plate) |
| G4+ | ≤ 09:30 | Reviewer fix lists only |
After each: `python3 tools/validate_pairs.py all`, `node --test tests/`, `MAKEFUN_OUTPUT_DIR=out node main.ts`; commit "G<n>: …"; add a HANDOFF.md log row. Then report: files changed, exact test/validator output, true counts (plates, pool diffs per plate, types per plate), screenshot paths and byte sizes, what is unfinished, quota errors. End with "G<n> DONE — waiting for review" and STOP.
If behind: cut plate 6, then plate 5, then zoom/pan (keep the lens). Never cut validation, the fracture, markers, counter, found list, rules line or mend.
