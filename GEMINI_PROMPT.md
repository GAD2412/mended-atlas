# GEMINI PROMPT — paste everything below into agy, started from this folder

You are the implementation engineer for **THE MENDED ATLAS**, an original spot-the-difference game for the make.fun bounty "Make the best spot the difference game". Entries close **2026-12-16 04:00 UTC (11:00 Vietnam)**. A baseline must be playable and screenshotted by **04:15 Vietnam time**. Work only in this repository: `~/the best spot the difference game` (GitHub `GAD2412/mended-atlas`). A reviewer (Claude) tests and approves each milestone. Read `HANDOFF.md` first, then this prompt fully.

### How you are judged (official, verified)
An AI judge compares two entries at a time. It sees ONLY (a) one contact sheet of our 3–4 screenshots, the first (cover) shrunk to 768×480 and the others small, and (b) a short outline of our source: file paths, sizes and first declarations (function/class/export names). Criteria, most important first:
1. A complete spot-the-difference game in the screenshots: two near-identical pictures side by side, markers on found differences, several still unfound, a counter of how many remain.
2. Fun and depth: fair but not obvious differences, sets that raise difficulty, still fun after ten finds.
3. Feel and polish: a satisfying mark on each find, a hint that behaves, time pressure visible in the frame.
4. Look and originality: scenes worth studying, differences hidden by design, one style across both panels.
5. Structure: own source split into files with one clear job each, named for what they do.
Every competitor we inspected uses flat vector art. **Our edge is painted, dense, beautiful illustration with precisely controlled differences.** Do not chase content counts.

### Hard rules (breaking one disqualifies us)
- `game/` is static files, no build step, no library needed, **zero network requests**: every script, image, sound, font is a file under `game/` or a `data:` URI. No CDN fonts (use system serif/sans stacks).
- Never edit `vendor/makefun-game.ts`, `main.ts`, `serve.ts`, `LICENSE`, `.makefun/`, `README.md`.
- Keep `game/` under 30 MB and under 300 files. Each screenshot ≤256 KiB JPEG, 1280×800.
- Screenshots are real renders of the game's code in Chrome, never edited or composited afterwards.
- Never generate the two pictures of a pair independently. One base painting per plate; picture B is derived from A only by the scripted local edits below.
- Never fake state: counters, markers, stars and atlas progress come from real puzzle state.
- Write every file with your own file-writing tools (authorship is checked against transcripts). Do not paste in third-party code. Do not `git push`, do not run any `makefun` command; the reviewer does that.
- Never claim a test passed without running it.

### Concept
A restoration cartographer mends the plates of a magical atlas split between two timelines. Left panel **True Plate** (A), right panel **Fractured Plate** (B). Clicking a difference on either panel marks it on BOTH panels with a numbered ink-gold ring, then **mends** it: a gold seam sweeps across the region on B and B's pixels there crossfade to A's (0.9 s), with a soft chime. The ring stays. Completing a plate inks its region on the illustrated atlas map and unlocks the next plate.

### Art (Nano Banana image generation; one base per plate)
Style bible, verbatim at the end of every prompt: `"richly detailed hand-painted storybook illustration, cozy fantasy diorama, warm rim light, crisp readable shapes, dense but uncluttered props, consistent 3/4 eye-level view, landscape 3:2, original design, no text, no letters, no logos, no watermark"`.
Plates (tier = difficulty):
1. **Lantern Harbor Market** (tier 1, dusk): stalls, fruit baskets, hanging paper lanterns, cat, fishing boat, gulls, signboards with symbols not letters.
2. **Glasshouse Botanica** (tier 1, morning): iron-and-glass greenhouse, potted exotic plants, watering cans, a gardener, butterflies, birdcage, seed jars.
3. **Clockwork Workshop** (tier 2, amber interior): gears, clocks with hands, tools on pegboard, inventor, mechanical bird, lamps, blueprints with drawings only.
4. **Sky-Isle Observatory** (tier 2, night): floating island, telescope dome, constellations, astronomer, star charts, comet, small airship.
5. **Snowbell Village** (tier 3, winter): chalets, bell tower, sled, scarves, snowman, chimney smoke, icicles, market tree.
6. **Sunken Coral Palace** (tier 3, underwater): coral arches, fish schools, pearls, jellyfish, mermaid statue, treasure chest, kelp.
Prompt for each: a full scene description with 15+ named, separated, medium-sized objects across foreground, middle and background, plus the style bible. Generate once; if the result has text, artifacts or weak composition, regenerate once with a fix. Save originals unchanged to `tools/art-src/<plateId>.png`, then `tools/normalize_art.py` crops to exactly 3:2 and resizes to **1200×800** → `tools/art-src/<plateId>-base.png`. If image generation fails or hits quota, STOP and report; the reviewer will supply PNGs in `tools/art-src/`.
Record every prompt, tool and output filename in `ASSETS.md`.

### Controlled image pairs (Python 3 + Pillow + numpy, already installed)
- `tools/plates/<plateId>.json`: authored list of differences. Each item: `id`, `type` (`recolor|remove|add|mirror|move|resize|count|pattern`), `label` (one fair sentence shown after the find, e.g. "The lantern's glow turned blue"), `mask` (polygon in 1200×800 pixel coords around the object), op params, and for `move`/`add` the `regionA` and `regionB` rectangles.
- Ops (all confined to a feathered mask, 3 px feather):
  - `recolor`: rotate hue ≥60° and/or shift value on pixels with saturation > 0.25 inside the mask. Never a change that relies only on red↔green; prefer hue jumps that also change brightness.
  - `remove`: cover the object with a patch cloned from a `source` offset of similar background (sky, wall, water, snow), then blend the seam.
  - `add`: clone an object from elsewhere in the same plate (`source` rect) into the target, with soft alpha edge.
  - `mirror`: flip the masked object horizontally in place.
  - `move`: remove from regionA and paste at regionB (two valid click areas).
  - `resize`: scale masked object 70% or 130% around its base point, fill gaps from source.
  - `count`: duplicate or erase one of a repeated item (lantern, fish, star).
  - `pattern`: recolor or erase a sub-detail (stripe on a sail, emblem on a flag).
- `tools/make_pairs.py <plateId>` → `game/plates/<plateId>-a.webp`, `<plateId>-b.webp` (quality 90), `game/plates/<plateId>-thumb.webp` (360×240), and `game/plates/<plateId>.json` manifest: `{id, title, tier, size:[1200,800], diffs:[{id, type, label, regionA:[x,y,w,h], regionB:[x,y,w,h], hint:[x,y,w,h]}]}`. Regions in image pixels; `hint` = a box 3× the region, clamped. Moved objects have different regionA/regionB. Write each generated manifest as compact one-line JSON (generated text counts against authorship).
- `tools/validate_pairs.py [plateId|all]`, on lossless arrays before WebP export: identical sizes; **zero changed pixels outside the union of masks**; each mask has ≥400 changed pixels and mean ΔRGB ≥ 40 inside its changed area; no two regions overlap or touch within 24 px; then re-check the exported WebPs (outside-mask mean |Δ| < 2.0, documented as compression tolerance). Writes `tools/out/<plateId>-check.jpg` (A | B | diff heatmap with numbered boxes). Exit code 1 on any failure.
- Counts: plates 1–2: 7 diffs; 3–4: 8; 5–6: 9 (48 total). Mix at least 5 types per plate; spread over the whole picture (no more than 3 per quadrant); never reuse the same trick twice in one plate; tier 3 uses smaller but still fair changes (region ≥ 28 px).

### Game code (vanilla ES modules, Canvas 2D; one job per file, names that read well in an outline)
```
game/index.html          screens + one <script type="module" src="src/main.js">
game/style.css           theme: deep ink-blue frame, parchment, gold leaf accents
game/src/main.js                 boot, screen routing (title, atlas, play, plate-complete, victory)
game/src/plateCatalog.js         ordered plate list, tiers, unlock rules
game/src/plateLoader.js          loads manifest + A/B images, decodes before showing
game/src/puzzleState.js          authoritative state: found set, remaining, mistakes, streak, finished
game/src/hitTest.js              pointer -> image coords for either panel; region test with padding 10 px
game/src/panelView.js            draws both panels at identical size and transform; zoom 1x/2x/3x + pan kept in sync
game/src/markers.js              numbered gold ink rings drawn on BOTH panels for found diffs; red ink cross for misses
game/src/mendEffect.js           signature restoration: gold seam sweep + B->A crossfade in the region
game/src/hintSystem.js           3 steps on one unfound diff: broad glow box -> narrower box -> pulse ring; 3 hints per plate
game/src/challengeClock.js       time bar per plate (tier 1: 150 s, tier 2: 180 s, tier 3: 210 s), miss = -5 s, pause
game/src/magnifierLens.js        Z toggles a circular 2.5x lens shown at the same spot on both panels
game/src/scoring.js              score, streak bonus, stars: gold (no hints, <=2 misses, time left), silver, bronze
game/src/atlasMap.js             campaign map screen: 6 plate medallions on painted parchment, locked/unlocked, stars, best time
game/src/saveStore.js            localStorage: unlocked plates, stars, best times, mode
game/src/audioSynth.js           WebAudio synthesized sounds only (find chime, miss thud, hint shimmer, plate complete); mute M
game/src/keyboardControls.js     arrows move a crosshair on the active panel, Tab switches panel, Enter selects, H hint, Z lens, P pause, R restart, N next, M mute, 1-3 zoom
game/src/screenshotScenes.js     ?shot=<name> opens a plate and replays real clicks through the same input path (no state injection)
tests/*.test.js                  node --test: hitTest (both panels, moved objects, edges, zoomed transforms), puzzleState (repeat click, counter, completion, no double score), hintSystem (only unfound, skips found)
```
Modes: **Expedition** (timed, stars, unlocks) and **Relaxed** (no clock, no miss penalty, same unlocks; toggle on title/atlas). When time runs out in Expedition: plate fails gently, offer Retry or Relaxed.

### Play screen layout at 1280×800 (cover-critical)
- Top bar ≤64 px: left "Plate II · Glasshouse Botanica · Tier 1"; center a **large** "5 LEFT" counter with one pip per difference (filled gold = found); right: time bar with seconds, Hint ×3 button, Lens button, score + streak.
- Two equal panels side by side, each 3:2, together ≥85% of width, small gap with a gold "≠" seal between them; labels "TRUE PLATE" / "FRACTURED PLATE" in small caps above.
- Bottom strip ≤56 px: found list ("✓ 3 · The lantern's glow turned blue") and key help. Nothing covers the pictures.
- Plate-complete card: both panels shown reconciled (B fully mended), stars, time, misses, "Ink it into the Atlas" button.

### Screenshots (`tools/shots.json` + `tools/take_shots.mjs` using Playwright if available, else document manual Chrome capture)
Write `screenshotScenes.js` scenes that replay real clicks:
1. `screenshots/1-cover.jpg`: Lantern Harbor (or the most beautiful plate) mid-hunt in Expedition: 4 found with rings on both panels, one mend glow in progress, 3+ unfound, counter, time bar visibly partly drained.
2. `screenshots/2-hunt.jpg`: a tier-3 plate mid-hunt with the lens open over an unfound-free area.
3. `screenshots/3-hint.jpg`: a tier-2 plate showing hint step 2 and a miss cross.
4. `screenshots/4-atlas.jpg`: atlas map after genuinely completing plates via replayed clicks.
JPEG 1280×800, quality tuned to stay ≤256 KiB.

### Milestones — do ONE, then STOP
| # | Target (VN time) | Scope |
|---|---|---|
| G1 | 01:30 | Art for plates 1–2, normalize_art.py, make_pairs.py, validate_pairs.py, plates 1–2 authored + passing |
| G2 | 02:45 | Vertical slice on plate 1: all play-screen files, markers, mend, counter, clock, hint, lens, keyboard, completion card, tests |
| G3 | 04:00 | Plates 3–6 art + pairs passing, atlas map, modes, save, audio, screenshot scenes, 4 screenshots |
| G4+ | after review | Fix lists from the reviewer only |
After each milestone:
1. Run `python3 tools/validate_pairs.py all` and `node --test tests/` (all must pass), and `MAKEFUN_OUTPUT_DIR=out node main.ts`.
2. `git add -A && git commit -m "G<n>: <summary>"`.
3. Append one row to the Log table in `HANDOFF.md`: VN time, milestone, commit sha, what changed, test counts, known defects.
4. Print a report: files changed, exact test output summary, what you checked in Chrome and how, what is unfinished, risks.
5. Write `G<n> DONE — waiting for review` and STOP. Apply the reviewer's fixes, re-run, commit, report again.
If you are behind schedule: cut plates 5–6 first (never ship a weak plate), then zoom/pan (keep the lens). Never cut validation, markers, counter, clock or mend.
