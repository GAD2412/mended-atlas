# ASSETS — THE MENDED ATLAS

## Art Generation Pipeline
- **Generator**: `image-generator` subagent (Nano Banana / `generate_image`)
- **Normalization**: `tools/normalize_art.py` (center-crop 3:2, Lanczos resize to `1200x800` RGB PNG)
- **Pair Synthesis**: `tools/make_pairs.py` (inward 3 px feathered masks, WebP quality 90 A/B, `360x240` quality 85 thumbnails, compact one-line JSON manifests)
- **Validation**: `tools/validate_pairs.py` (lossless zero outside-mask pixel delta, >=400 changed px and Euclidean mean ΔRGB >=40 per mask, >=24 px pairwise region gap, <=3 diffs per quadrant, >=5 diff types, WebP outside-mask mean |Δ| < 2.0, diagnostic `tools/out/*-check.jpg`)

## Plate 1 — Lantern Harbor Market (`plate1`, Tier 1)
- **Prompt**:
  > "A lively coastal harbor market at dusk seen from a slightly elevated 3/4 eye-level angle with clearly separated medium-sized objects across all areas of the frame: in the foreground left, a wooden produce stall with a striped burgundy-and-cream canvas awning, woven baskets filled with bright oranges and purple plums, stacked terracotta amphorae, and coiled hemp rope on warm cobblestones; in the foreground center, a plump ginger cat sitting beside a brass balance scale and a cobalt blue ceramic platter on a low wooden crate; in the foreground right, an oak barrel with a folded fishing net, a bronze harbor bell on a post, and a painted red wooden rowboat with oars moored beside stone steps and crab traps; in the middle left, a spice booth hung with glowing amber paper lanterns, a teal geometric-patterned pennant with a gold sun emblem, and a copper kettle; in the middle center, a stone harbor pier with a merchant in a straw hat pushing a wooden handcart of potted flowers; in the middle right, a carved wooden post bearing a painted fish symbol, three crimson and saffron paper lanterns strung overhead, and a wooden fishing boat with a striped cream-and-rust mainsail; in the background, terracotta-roofed harbor cottages with warm lit windows, a stone lighthouse on a distant jetty, calm twilight water, two white seagulls gliding in the upper right dusk sky, and a pale crescent moon above misty indigo hills; richly detailed hand-painted storybook illustration, cozy fantasy diorama, warm rim light, crisp readable shapes, dense but uncluttered props, consistent 3/4 eye-level view, landscape 3:2, original design, no text, no letters, no logos, no watermark"
- **Outputs**:
  - `tools/art-src/plate1.png` (1248x832 PNG converted unchanged from generated JPG)
  - `tools/art-src/plate1-base.png` (1200x800 normalized base)
  - `tools/plates/plate1.json` (7 diffs: `recolor`, `remove`, `count`, `pattern`, `resize`, `add`, `mirror`)
  - `game/plates/plate1-a.webp`, `game/plates/plate1-b.webp`, `game/plates/plate1-thumb.webp`, `game/plates/plate1.json`
  - `tools/out/plate1-check.jpg`

## Plate 2 — Glasshouse Botanica (`plate2`, Tier 1)
- **Prompt**:
  > "A sunlit Victorian glasshouse botanical conservatory in warm morning light seen from a slightly elevated 3/4 eye-level angle with clearly separated medium-sized objects across all areas of the frame: in the foreground left, a wrought-iron potting bench holding terracotta pots of bright sunflowers and violet orchids, a polished copper watering can with a long curved spout, and small garden shears; in the foreground center, a mossy flagstone path where a curled tortoiseshell cat sleeps beside a wooden crate of glass seed jars decorated with tiny flower icons and corked apothecary bottles; in the foreground right, an ornate brass birdcage on an iron stand with a perched blue songbird, a large cobalt-glazed ceramic urn with cascading ferns, and a red-and-cream striped cushion on a curved garden bench; in the middle left, tall arched iron-and-glass conservatory windows with subtle amber stained-glass transom panes and a tiered wooden shelf holding potted monstera, pitcher plants, and round cacti; in the middle center, a botanist gardener in a sage-green apron and straw sunhat tending a round stone fountain basin with pink waterlilies; in the middle right, a hanging macrame planter with trailing ivy, a wooden stepladder leaning beside a potted citrus tree bearing ripe oranges and lemons, and three colorful monarch and blue morpho butterflies fluttering near pink hibiscus blooms; in the background, a soaring arched iron-and-glass dome filled with golden morning sunbeams, lush palm fronds, hanging moss baskets, and soft morning clouds visible through the glass roof; richly detailed hand-painted storybook illustration, cozy fantasy diorama, warm rim light, crisp readable shapes, dense but uncluttered props, consistent 3/4 eye-level view, landscape 3:2, original design, no text, no letters, no logos, no watermark"
- **Outputs**:
  - `tools/art-src/plate2.png` (1248x832 PNG converted unchanged from generated JPG)
  - `tools/art-src/plate2-base.png` (1200x800 normalized base)
  - `tools/plates/plate2.json` (7 diffs: `pattern`, `resize`, `move`, `recolor`, `remove`, `mirror`, `count`)
  - `game/plates/plate2-a.webp`, `game/plates/plate2-b.webp`, `game/plates/plate2-thumb.webp`, `game/plates/plate2.json`
  - `tools/out/plate2-check.jpg`
