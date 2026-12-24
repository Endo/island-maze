# Island Steps (`RoboMaze`) — Project & 3D Scene Quality Rules

These rules are **mandatory** whenever adding, modifying, or wiring 3D models, biomes, or scene decorations in `WorldAssets.ts`, `DioramaRenderer.ts`, or `public/models/`. Never skip these checks — they prevent asset whack-a-mole.

---

## 1. Pre-Import Asset Inspection Gate (Before Wiring Any `.glb` / `.gltf` / `.obj`)

1. **Audit Bounding Box & Scale First:**
   - Before referencing any new model in `WorldAssets.ts`, run a quick script to inspect its raw vertex/accessor `maxSpan`.
   - Any model whose raw span is outside `[0.5, 2.5]` **MUST** have an explicit entry in `NORMALIZED_TARGET_SPAN` in `WorldAssets.ts` so it auto-normalizes at load time (prevents giant centimeter-scale models like 779-unit OBJ files and microscopic 0.02-unit models).
2. **Audit External Texture Dependencies:**
   - Inspect `gltf.images` in the `.glb` JSON header before importing.
   - If the model references an external texture URI (e.g., `Textures/colormap.png`), extract that texture into the matching folder AND preload/bind it with a cache-bust query param (`?v=...`) so models **never** render untextured pure white.
3. **Top-Down Isometric Silhouette & Quality Check:**
   - Every asset must look good specifically from our **52°–58° isometric camera** (not just from a flat side view).
   - **Reject** crude primitive-box/cylinder/stick assets, 4-leaf `+`-shaped palms (use detailed 8-frond versions), and elongated horizontal hedge-bushes that read as flat blobs from above.
4. **Mobile File-Size Budget:**
   - Keep individual world props under `~200 KB`. Never drop multi-megabyte monolithic scenes (`> 1 MB`) into `public/models/` without optimization.

---

## 2. Surface Texture & Material Cohesion Gate

1. **Zero Untextured Flat White/Grey Solids:**
   - Every stone, cliff, hill, statue, or lamp must either carry a verified diffuse/colormap texture OR be registered in `WEATHERED_TERRAIN_KEYS` (`applyTerrainWeathering` in `WorldAssets.ts`) so it gets world-space grain, hairline cracks, tonal variance, and base AO.
2. **Harmonize With Sunlit Tiles:**
   - Never place harsh pitch-black / high-metalness collars or borders directly on sunlit sandstone pavers. Match warm carved sandstone or the biome's natural palette.
3. **Bump Cache-Bust Params on Replaced Assets:**
   - Because `nginx.conf` caches `/assets/` and static models aggressively, always bump `?v=N` when replacing an existing image or `.glb` at the same path.

---

## 3. Placement, Footprint & Grounding Gate (Zero Clipping, Zero Floating, Zero Overhang)

1. **Strict 1-Hero-Prop-Per-Shelf Rule:**
   - Place **at most ONE hero prop** (landmark, tree/palm, cactus, or structure) on any 1-tile hex shelf (`hillSingleA/B`, `rockLarge/Wide/Small`, `rocksSandA/B`), centered cleanly at `(0, topY, 0)`.
   - Never cram a second large prop (like a palm trunk next to a building/tent) onto the same 1-tile hex.
2. **Footprint Fit Check:**
   - A prop's rendered width/depth (`targetSpan * scale`) **MUST stay inside the supporting shelf's flat top** (`<= 0.80` of the shelf's diameter). Never place wide awning tents, stakes, or square footprints whose corners hang off the hex into thin air.
3. **Solid Grounding Only (Never on Water):**
   - Land props (crabs, cacti, barrels, crates, cannons, flowers, statues) may **only** sit on solid raised terrain at verified top surface `Y` — never on thin sunken beach decals and never offset off the edge of a boulder over the sea.
4. **Camera-Ray Occlusion Guard:**
   - Every tall prop (`trees`, `palms`, `mountains`, `towers`, `landmarks`) must pass `wouldOccludePlayableTile(gx, gy)` so playable tiles are never hidden behind scenery.

---

## 4. Biome & Narrative Cohesion Gate

1. **Strict Biome Context Matching:**
   - **Medieval village props** (`wellBlue`, `windmillBlue`, `towerBlue`) → `meadow` / `autumn` ONLY (never desert `oasis` or `pirate`).
   - **Freshwater pond flora** (`waterlilyA/B`, `waterplantA/B`) → `meadow` / `lagoon` ONLY (never open-ocean biomes: `autumn`, `crystal`, `oasis`, `starlight`, `pirate`).
   - **Paper-thin modular wall facades** (`wallArch`, `wallDoorwayRound`) → NEVER placed standalone in the middle of an open island without connecting structure.
   - **Subtle wildlife accents** (`crab`) → capped at **at most 1 per level**, perched cleanly on a dry rock shore.
2. **Anti-Monotony Guard (Code-Enforced):**
   - Never repeat the exact same rock or cliff model on more than `~35%` of shelves in a biome.
   - Every biome must blend at least **3 distinct base silhouettes** (e.g., grassy hills, smooth sculpted boulders, canyon crags) with per-clump tonal variance (`varyCliffTint()`) and distinct focal landmarks.
   - **Mandatory `canPlaceHeroProp(key, maxPerLevel, minSpacing)` Guard:** Every non-foliage hero prop (shrines, towers, pillars, obelisks, lanterns, flags, cannons, barrels, crates) MUST be gated by `canPlaceHeroProp` + `recordHeroProp` in `DioramaRenderer.ts` so identical props can NEVER spawn adjacent to each other or exceed their per-level cap.
   - **Never place props on jagged boulder piles (`rockWide`, `rockSmall`, `rockLarge`)** — those stay clean bare sculpted rock outcrops (zero cannons/crates clipping through rock peaks). Keep props on flat terraces (`hillSingleA/B`) at verified top surface `Y` (`~0.33`).

---

## 5. Zero-Flash UI Interaction Rule (Hard Rule)

- **Never trigger a visual flash or replay entrance animations on UI interactions.**
- Any in-place UI interaction (toggling sound/music/camera/language/unlock-all, picking character swatches, switching tabs/views inside a modal, deleting a save, etc.) MUST mutate existing DOM state in place (classes, attributes, text, icons) or update only the inner content container while reusing the persistent outer `.modal-backdrop`, `.modal-sheet`, and `.start-screen-overlay` elements.
- Never replace `innerHTML` of a container whose root element carries a CSS entrance animation (`fadeIn`, `popIn`, etc.) while that view/modal is already open.

---

## 6. Pre-Push Verification Gate

- Always run `npm run build` (`tsc --noEmit && vite build`) before committing.
- Always commit and push verified changes to `origin/main` immediately once verification passes so the live deployment stays up to date.
- Always run `npx vitest run` whenever levels, core simulation, solver, or star scoring change (all curated levels must pass solvability, mechanic relevance, and 3★ optimal path checks).
- Never delete curated levels when inserting new ramp-up levels; shift later levels forward instead.
- **No Repeated Solution Templates:** Never repeat the same canonical program structure (e.g., `PATH: [1], r1: [F, R@amber, L@coral, 1]` or `PATH: [2, 2, 2], r1: [F, F], r2: [1, R]`) across consecutive or multiple levels in a chapter — vary program architecture (setup-then-loop, conditional Totem 2 subroutines, mutual ping-pong `r1 <-> r2`, non-recursive `PATH: [1, R, 1]`, post-recursion unwind, etc.).
- **One Mechanic Per Tile (Never Stack Runes on Switches/Bridges/Portals):** Never combine a floor rune (`signal`) on the same tile as a pressure switch, drawbridge, portal, bounce pad, or stone pit — the 3D prop obscures the rune symbol and makes the tile unreadable. Always place runes on clean standalone floor tiles.
- **Asymmetric Spirit Levels:** Spirit (`twinStart`) levels must NEVER be exact parallel mirrors where solving only the Hero automatically solves the Spirit — give them genuinely different layouts, orientations, bump-rails, split runes, or cross-character interactions (like filling a pit or opening a bridge for each other). Never spawn either character on a `goal` tile or route a character through one chest on the way to another.
- Keep all player-facing EN/ES UI and tutorials warm, playful, and **100% free of coding/STEM jargon**.

---

## 7. Art, Tutorial, Audio & Campaign Conventions

- **Spirit Terminology:** The translucent blue companion (`twinStart` in code) is a **spirit of the hero** — in player-facing EN/ES copy, refer to *"your hero"* / *"spirit"*, not *"your twin"*.
- **Weathered, Grounded Props (No Bling):** The treasure chest sits directly on the sandstone tile (no carpet) in sun-bleached weathered oak, antique bronze/iron straps, and a dark keyhole — detailed and handcrafted, never garish or blinged out.
- **3D Spirit Aura (No Ground Blobs):** Spirit auras wrap the 3D body (`NormalBlending` Fresnel shell + soft halo sprite + wisps in `CharacterModels.ts`) — never flat `AdditiveBlending` ground discs that clip to white on sunlit sandstone.
- **Tutorial Copy & Calm Playback:** Guided tutorials (`guidedStages`) must introduce the *concept first* in a warm, curious voice before inviting a single tap (never bark orders), include the dismiss `×` button, and keep the actions bar calm during playback (no rapid real-time badge churn on slots).
- **Mobile Background Audio:** `SoundManager` must always pause BGM and suspend Web Audio on `visibilitychange`, `pagehide`, and `freeze`, and resume cleanly when visible.
- **Current Campaign (11 Chapters):** Ch 1–8 core mechanics, Ch 9 Pirate Cove (Spirit coop, spirit-triggered runes, boulder-into-pit filling), Ch 10 Grand Gauntlet (diversified multi-mechanic mastery), Ch 11 Echo Recall (`return` / Recall action + post-Recall unwinding, phase shifts, and boomerang backtracking).
