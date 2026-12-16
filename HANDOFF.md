# HANDOFF — THE MENDED ATLAS (live status)

## Roles
- **Gemini (agy)**: writes all game code, tools and art. Follows `GEMINI_PROMPT.md`, one milestone at a time, then stops.
- **Claude**: manager and tester. Reviews each milestone, runs tests and Chrome play-throughs, pushes, bundles, checks, submits.

## Fixed facts
- Bounty `best-spot-the-difference-game-20261215-0400`. Entries close **2026-12-16 04:00Z = 11:00 ICT**. Blind round R3 cutoff **22:00Z = 05:00 ICT**.
- Repo `GAD2412/mended-atlas` (public, MIT, `.makefun/owner.json` wallet 9opRAijyaD3QMEHTzYaivrcdVFw1PxpZsUTkduoMDjv2).
- Kit: `~/makefun-kits/spot-diff-kit/best-spot-the-difference-game-20261215-0400-kit` (CLI `cli/makefun.mjs`).
- Do not touch: `main.ts`, `serve.ts`, `vendor/makefun-game.ts`, `LICENSE`, `.makefun/`, `README.md`.
- Screenshots: 3–4 JPEG in `screenshots/`, 1280×800, ≤256 KiB each, first by name = cover.
- Submission policy: one baseline before 05:00 ICT if check passes (user re-confirmed 2026-12-16 ~00:00: wants an R3 rank as reference). Baseline = G2 (plates 1–2). Any later submit or final pick only on the user's explicit go.

## Commands
```sh
node serve.ts                                  # play at http://localhost:8080
python3 tools/validate_pairs.py all            # pixel-level pair validation
node --test tests/                             # unit tests
MAKEFUN_OUTPUT_DIR=out node main.ts            # build dossier (run twice, compare)
```

## Milestones
| # | Target ICT | Scope | Status |
|---|---|---|---|
| M0 | 00:30 | Repo, kit files, docs, bundle/check dry-run (Claude) | in progress |
| G1 | 01:30 | Art plates 1–2 + pair tools + validator (Gemini) | pending |
| G2 | 02:45 | Vertical slice plate 1 (Gemini) | pending |
| G3 | 04:00 | Plates 3–6, atlas, modes, screenshots (Gemini) | pending |
| B1 | 04:45 | Claude: test, push, bundle, check, submit baseline | pending |
| G4+ | 10:15 | Review fix lists, screenshot package choice, final | pending |

## Transcript notes (from M0 dry-run, kit check 13 pass / 3 expected fails)
- Expected fails at M0: no screenshots yet; main.ts needed agent-written lines (fixed: header comment edited by Claude); no file revised twice yet.
- Bundle flag needed: `--mcp "bc2d5c4f-4e8b-4637-b56c-92767e418abe=https://mcp.higgsfield.ai/mcp"` (Higgsfield connector, balance read only).
- Antigravity: bundle skips agy conversations that record no workspace. Start `agy` from this folder; after G1 run `bundle --dry-run` and confirm the Gemini session is listed, else pass it with `--session`.
- Gemini must write every file with its own write/edit tools. Files produced by scripts (WebP plates, JSON manifests) count as absent lines; keep generated JSON small.

## Reviews
- 00:05 G1b APPROVED with fixes (reviewer composited every patch at 2x): p2#3 move has no butterfly at regionB (only removal) — unfair; p2#4 orchid recolor too weak for its label; p1#3 and p1#5 leave a faint lantern-glow halo / tassel speck. Validator gap: must require visible change inside BOTH regionA and regionB of a move.

- 00:25 G2 APPROVED as baseline. Reviewer checks: validator 2/2 PASS, 7/7 tests, dossier deterministic over 2 runs, real Chrome play (plate 1 finished by real clicks: spread fired, mend, complete card, plate 2 unlocked; hint, lens, save/reload; 0 console errors; only localhost requests), G1b fixes verified at 2x. Defects for G3: (1) clicking an already-found difference counts as a miss (red cross, streak reset, +4 s, misses+1) — must be ignored; (2) ATLAS button does nothing while the briefing card is open.
- 00:21 BASELINE SUBMITTED: entry 01a27ab8-f2c9-7578-a0e5-4ec723baf0b7, commit c31d689, kit check 17 pass / 0 fail, site checks all pass (authorship 98.8%). Counts from round 3 (cutoff 05:00 ICT). Quota: 6 entries per UTC day.

- 09:25 ROUND 3 RESULT: baseline 313 / 12,553 (score 672124). Final heat seats = top 200 of round 3, so the baseline is CUT. Any NEW entry has no round verdict and goes into the final heat unrated (RULES: "every entry the dev board does not rate … goes on too"). Neighbours 308–318 all advertise far more content in title and shots (50–144 differences, 8–18 scenes). Gap = depth: we ship 2 plates / 20 diffs. Plan: G3b (plates 3–6 from Codex edits) by 10:20 ICT, resubmit before 11:00 with a title stating true totals.

## Log
| Time ICT | Milestone | Commit | Notes | Tests | Known defects |
|---|---|---|---|---|---|
| 23:47 | G1 | f4af0d2 | Base art for plate1 & plate2, normalize_art.py, make_pairs.py, validate_pairs.py, plate1/2 specs + WebP pairs/manifests, ASSETS.md | `validate_pairs.py all`: 2/2 PASS (0 lossless outside px; WebP outside mean 1.047, 1.177) | None in G1 scope; game UI/logic (G2) and plates 3-6 (G3) pending |
| 00:00 | G1b | b2e45c7 | Model-edited patches via align_edit.py, pools of 10 per plate (8/8 diff types), runtime patch format (base.webp + d1..d10.webp + plate.json), rewritten validate_pairs.py, removed old -a/-b pairs | `validate_pairs.py all`: 2/2 PASS (pool=10, types=8, webp_outside_mean=0.000) | None in G1b scope; game runtime (G2) and plates 3-6 (G3) pending |
| 00:15 | G2 | 45d3806 | G1b fixes (plate1 #3/#5 masks, plate2 #3 move regionB, #4 orchid amber recolor, validator regionA/B check) + full G2 baseline (22 ES modules in game/src/, Spreading Fracture, mend, markers, hint, lens, keyboard, briefing/complete/atlas, Relaxed/Daily, 7 tests, 4 Chrome screenshots) | `validate_pairs.py all`: 2/2 PASS; `node --test tests/*.test.js`: 7/7 PASS; `main.ts` dossier PASS | Plates 3-6 (G3) pending; `node --test tests/` fails in Node 22 without glob (use `node --test` or `node --test tests/*.test.js`) |
| 00:29 | G3 | 1cd2f6f | Fixed G2 repeat-find click & ATLAS-over-briefing; atlas real progress + Daily status; plate4/5/6 base paintings generated & normalized; screenshots refreshed. Blocked on plate3 base & plate4-6 edits by image-gen 429 quota (resets ~01:57 ICT) | `validate_pairs.py all`: 2/2 PASS; `node --test tests/*.test.js`: 7/7 PASS; `main.ts` dossier PASS | `plate3.png` base and `plate4-6` model edits blocked by Nano Banana `RESOURCE_EXHAUSTED` (429); `plate4.png` weathervane has `S W N E` letters needing edit |
