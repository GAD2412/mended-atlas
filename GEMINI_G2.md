# G1 review + revised plan (G1b, G2, G3) — read fully, it overrides GEMINI_PROMPT.md where they differ

## G1 review: art APPROVED, edits NOT approved
The two base paintings are excellent: keep them. The recolor/pattern diffs (plate1 #1 #4, plate2 #1 #4) are clean. But the clone-based edits leave visible artifacts at 2x zoom (reviewer crops in `tools/out/`):
1. plate1 #2 bananas: rectangular stone patch with hard edges.
2. plate1 #3 lantern removed: blurry rectangle ghost in the sky.
3. plate1 #5 lantern resize: rectangle patch, tassel fragment left below, rope cut.
4. plate1 #6 added basket: hard square edge, cobblestones do not line up.
5. plate1 #7 mirrored cat: the crate behind is mirrored too, leaving a ghost ear/edge.
6. plate2 #3 butterfly move: rectangle patch visible at the old spot.
7. plate2 #5 shears removed: half-faded ghost shears remain.
8. plate2 #6 mirrored cat: crate edge broken.
A player would see these smudges as accidental differences. Fix them with the method below.

## New edit method (all remove/add/resize/move/mirror/count)
- Use your image tool to EDIT the plate's base image (give the base PNG as input): "Edit this exact painting. Change only: <list 3–5 separate changes at named places>. Keep every other pixel, the composition, lighting and style identical." Batch 3–5 changes per call, in separate parts of the picture, to save quota.
- `tools/align_edit.py`: resize the edited result to 1200×800, then for each diff take ONLY its own mask from the edited image (polygon dilated 6 px, feather 8 px) and blend it over the base. Reject a diff (print why) if the mean |Δ| along its mask border ring > 12 (seam) or if the model changed the object it was told to keep.
- Masks are tight polygons around the object, never loose rectangles over busy texture.
- Recolor/pattern can stay as PIL hue ops. Never mirror a whole region with its background: get mirrored poses from the model edit.
- If the image tool hits quota: stop that plate, report, keep working on code; the reviewer supplies edited PNGs in `tools/art-src/edits/`.

## Signature mechanic: THE SPREADING FRACTURE (this is our gameplay identity)
Conventional entries show a fixed set of N differences and a timer. Ours:
- Each plate authors a POOL of differences (plate tier 1: 10, tier 2: 11, tier 3: 12). A run starts with only some ACTIVE (tier 1: 6, tier 2: 7, tier 3: 8), drawn by a seeded RNG; the rest are DORMANT.
- A visible **Fracture meter** (a crack running along the Fractured Plate's frame, plus seconds) fills over time (tier 1: 30 s, tier 2: 26 s, tier 3: 22 s). When full, the fracture SPREADS: one dormant difference becomes active on picture B, instantly (no animation at its location, so it is not revealed), the frame cracks, a low chime, the counter goes up by one and the banner says "The fracture spread: a new lie crept in". At most 3 spreads per run.
- Each correct find MENDS its region (gold seam + B→A crossfade, ring stays on both panels) and pushes the meter back 8 s. A wrong click advances it 4 s.
- Stars: gold = finished with 0 spreads; silver = ≤1 spread and ≤3 misses; bronze = finished.
- Modes: **Expedition** (campaign, fracture on), **Relaxed** (no fracture, no clock, all drawn diffs active from start), **Daily Plate** (seed = today's date, one plate, one draw, same for everyone offline).
- Replay is real: a different seed draws a different subset and order of the authored pool. Never describe it as new scenes.

## Runtime image architecture (makes the mechanic possible and keeps pairs exact)
- Ship `game/plates/<plateId>/base.webp` (picture A, q90) and one RGBA patch per pool diff `game/plates/<plateId>/d<n>.webp` (lossless WebP with alpha, cropped to the mask's bounding box). Picture B is composed at runtime: base + patches of currently active, unfound diffs. Mending = fading that patch out. A `move` diff has a patch covering both its old and new spot (or two patches) and two click regions.
- Manifest `game/plates/<plateId>/plate.json`, compact one-line JSON: `{id,title,tier,size,activeStart,spreadSeconds,diffs:[{id,type,label,patch:{file,x,y},regionA,regionB,hint}]}`.
- `tools/validate_pairs.py` rewritten for patches: for every diff, compositing base+patch (same alpha math as canvas, 8-bit) changes pixels only inside that diff's mask; visible change thresholds as before; masks of ANY two diffs in a pool are ≥24 px apart (so every seeded subset composes cleanly); seam ring check; export check of the decoded WebP patch. Writes `tools/out/<plateId>-check.jpg` (base | all patches applied | heatmap, numbered).
- Delete the old `-a.webp/-b.webp` pairs once the patch format works.

## Code files (one job each; these names show in the judge's outline, keep them)
```
game/src/main.js                 boot + screen routing; import the gameplay modules first
game/src/fractureSpread.js       fracture meter, spread events, dormant->active activation
game/src/differencePool.js       seeded draw of active/dormant diffs from a plate's pool (mulberry32 seed)
game/src/patchCompositor.js      composes picture B = base + active patches; mend fade-out
game/src/puzzleState.js          authoritative: active, found, dormant, spreads, misses, streak, finished
game/src/hitTest.js              pointer -> image coords on either panel; regionA/regionB with 10 px padding
game/src/panelView.js            two equal synced panels; zoom 1x/2x/3x + pan in sync
game/src/markers.js              numbered gold rings on BOTH panels; red ink cross on a miss
game/src/mendEffect.js           gold seam sweep + crossfade
game/src/hintSystem.js           3 steps on one unfound ACTIVE diff: broad box -> narrow box -> pulse ring; 3 per plate
game/src/magnifierLens.js        Z: 2.5x lens at the same spot on both panels
game/src/scoring.js              score, streak bonus, stars as above
game/src/plateCatalog.js         6 plates, tiers, pool sizes, unlock rules
game/src/plateLoader.js          loads plate.json, base and patches; decodes before play
game/src/atlasMap.js             atlas screen: 6 painted medallions (use each base as a round vignette), locks, stars, best
game/src/dailyPlate.js           date seed -> plate + draw
game/src/saveStore.js            localStorage
game/src/audioSynth.js           WebAudio synth sounds only
game/src/keyboardControls.js     arrows crosshair, Tab panel, Enter pick, H hint, Z lens, P pause, R restart, N next, M mute, 1-3 zoom
game/src/screenshotScenes.js     ?shot=<name>: replays real clicks through the input path; deterministic seed and clock
tests/*.test.js                  differencePool (seed determinism, counts), fractureSpread (timing, cap 3, push-back), puzzleState (repeat click, counters incl. spread, completion, no double score), hitTest (both panels, moves, zoom), hintSystem (only active unfound)
```

## Play screen at 1280×800 (judge sees it at 768×480: everything must read there)
- Top bar ≤ 70 px, BIG type: left "PLATE I · LANTERN HARBOR · TIER 1"; center huge **"4 LEFT"** with pips (gold = found, empty = active unfound, cracked = spread-in); right the **Fracture meter** (crack bar + "SPREADS IN 12s"), "HINT ×3", "LENS", score/streak.
- Two equal panels ≥ 85% of width, labels "TRUE PLATE" / "FRACTURED PLATE". The Fractured Plate frame shows the crack growing (drawn on the frame, never over the picture).
- Bottom strip ≤ 56 px: last found label + key help. Nothing covers the pictures.
- Plate complete card: mended plate, stars, spreads, misses, time, "Ink into the Atlas".

## Screenshots (real replayed play, same commit)
1. `1-cover.jpg`: plate 1 Expedition mid-hunt: 3 found rings on both panels, one mend glow in progress, the fracture meter visibly ≥ 70% with the crack on the frame, counter "4 LEFT", one spread already happened (a cracked pip).
2. `2-spread.jpg`: a tier 3 plate the moment a spread fires (banner visible) with the lens open.
3. `3-hint.jpg`: tier 2 plate, hint step 2 + one miss cross.
4. `4-atlas.jpg`: atlas after really completing plates via replay, showing stars, mode buttons (Expedition / Relaxed / Daily Plate) and true totals ("6 plates · 66 differences").

## Milestones (Vietnam time) — one at a time, then STOP and report as before
| # | Target | Scope |
|---|---|---|
| G1b | 00:50 | Plates 1–2: model-edit diffs, patch format, pools of 10, new validator passing, check sheets |
| G2 | 03:30 | Playable on plates 1 AND 2 with Spreading Fracture, mend, markers, counter, meter, hint, lens, keyboard, completion card, Relaxed mode, tests passing, plus 3 real screenshots (cover, plate 2 hunt, completion card). This is the BASELINE the reviewer submits before 05:00 for a ranked reference. |
| G3 | 05:15 | Plates 3–6 (art + pools 11/11/12/12), atlas, Daily Plate, save, audio, 4 screenshots |
| G4+ | ≤ 09:30 | Reviewer fix lists only |
If behind: cut plate 6, then plate 5 (pool sizes stay), then zoom/pan (keep lens). Never cut validation, the fracture, markers, counter or mend.

Report counts truthfully (plates, pool differences, types). The reviewer will put them in the submission title.
