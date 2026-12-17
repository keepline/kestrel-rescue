# GB-43 Research Report — Modern UAV Pixel Rescue Game

Generated: 2026-12-17 19:30 Asia/Shanghai
Scope: verified retrieval only. ArtStation palette deferred to parent browser.

---

## 1. `arstra6.3` / `6.3+Neon` — verified conclusion

**`arstra6.3` is NOT a game engine / framework / CLI.**
It is Rayu's misspelling / phonetic typo of **Astra 6.3** (= **GPT-6.3 Astra**).

### Author primary sources (X / @BeyondTheBoxCN)

| Evidence | URL | Quote |
|---|---|---|
| Reply to「用6.3做的吗」 | https://x.com/BeyondTheBoxCN/status/2132759523932917863 | 「对，6.3+Neon」 |
| Explicit stack | https://x.com/BeyondTheBoxCN/status/2132460520720757108 | 「Codex 6.3 Astra+Gemini 4 Neon, Python and vanilla JavaScript.」 |
| Explicit stack (CN) | https://x.com/BeyondTheBoxCN/status/2132397948789289352 | 「对，6.3 Astra和Gemini 4 Neon一起做的」 |
| Shorter | https://x.com/BeyondTheBoxCN/status/2132437681044922687 | 「Codex 6.3 Astra, with Python and JavaScript.」 |
| Built on dwhitedesign skill | https://x.com/BeyondTheBoxCN/status/2132462500071211211 | 「Built on your skill! New craft and grass setup.」 |
| Skill owner confirm | https://x.com/dwhitedesign/status/2132560113726849117 | 「his video is based on my skill :D」 |
| Skill link (t.co expanded) | https://t.co/uHnCyGQYyJ → https://github.com/danielwh2/sprite-stacking | Daniel White (@dwhitedesign) agent skill |

### Model identity (independent confirmation)

- GPT-6.3 Astra vs Gemini 4 Neon comparison: https://artificialanalysis.ai/models/comparisons/gpt-6-3-astra-vs-gemini-4-neon
- awesome list: https://github.com/parkourlrc/awesome-gpt-6.3

### What the reference demo actually ran on

- **Authoring AI:** Codex + GPT-6.3 Astra + Gemini 4 Neon (asset gen + coding)
- **Runtime:** **Python + vanilla JavaScript** (author's own words)
- **NOT used:** Unity / Godot / Blender (author tech thread 1/2)
- **Render target:** 384×216 logical canvas, 5× nearest-neighbor → 1080p60
- **Core techniques:** multi-joint Sprite Stacking + shared depth buffer; ~101k directional grass strands inspired by living-ascii

### Rayu wording mapping

| Rayu said | Actual meaning |
|---|---|
| 「利用 arstra6.3 开发」 | Use **GPT-6.3 Astra** (via Codex / LLM) to author the game — not install an engine named arstra |
| 「6.3+Neon」 | **GPT-6.3 Astra + Gemini 4 Neon** dual-model authoring stack |

---

## 2. Open-source pillars — source layout & principles

Local clones: `/workspace/heli-ref/repos/sprite-stacking` and `/workspace/heli-ref/repos/living-ascii`.

### 2.1 `danielwh2/sprite-stacking` (@dwhitedesign)

- Repo: https://github.com/danielwh2/sprite-stacking (MIT)
- Install: `npx skills add danielwh2/sprite-stacking`
- Homepage of author: https://www.danielwhite.uk/

**Layout**
```
skills/sprite-stacking/
  SKILL.md
  references/engines.md
  scripts/
    views_to_slices.py   # 4-view → visual-hull carve → slice strip
    articulate.py        # multi-part hinge / rig
    vfx.py
    runtime.js           # software raster runtime helpers
    viewer.html          # turntable / scene / wind / play modes
    rig_viewer.html
```

**Pipeline**
1. Input 1×4 orthographic sheet: TOP / SIDE / FRONT / BACK
2. Carve: voxel survives only where all four views cover it (visual hull)
3. Slice: volume cut into ground→roof strip
4. Render: each layer rotated, pitch-squashed, lifted 1px; shared depth / Y-sort

**Why it matches the Kestrel demo**
- Multi-part stacks (chassis / nacelles / rotors) via articulate + rig
- Showcase tier recommends 36–56 slices, 4–6× integer scale for 1080p
- Viewer already has Meadow wind sway + Living Diorama — good scaffolding reference
- Engines.md documents fitting into Canvas / Godot / Unity / Phaser — author of VX-92 chose pure Canvas/JS path

### 2.2 `yusen-dev/living-ascii`

- Repo: https://github.com/yusen-dev/living-ascii (MIT)
- Stack: **three.js 0.169 + custom GLSL**, Node ≥18, `ffmpeg-static` for export
- Scripts: `npm start` → `server.mjs` on :5177

**Layout**
```
src/
  maps.js    # image → ridge/clump/structure-tensor direction map (MAP_WIDTH=640)
  field.js   # ~160k instanced 7-segment strands + school-of-fish heading field
  ascii.js   # 32 stroke glyphs (8 angles × 4 weights) following strand heading
  font5x7.js
  post.js
  main.js
```

**Core algorithm (verified in field.js / maps.js)**
1. **Maps:** R=ridge (heavy blur), G=clump (light blur), BA=doubled-angle structure tensor direction
2. **Strands:** REF_STRANDS=160000 @ 1080×1772; each strand 7 segments; tip lags root
3. **School-of-fish wind:** shared heading field = traveling wave + sub-school fBm + global lean + per-strand own phase; uniforms `uWind`, `uAmp`, `uT`
4. **Lighting:** swinging sun + cloud-gap pools + anisotropic glint when strands turn across sun
5. **Depth:** `z = 0.9 - 0.85*(0.65*clump + 0.35*aDepth)` so taller clumps occlude hollows
6. BeyondTheBoxCN adaptations (from tech thread, not in living-ascii upstream): dual counter-rotating rotor downwash vortices, stream water-mask swap, secondary-spring trees/windsock, Kajiya-Kay tip sheen, soft-knee fire V=m/(1+0.68m), no positive depth bias on dust

**Best browser architecture for the game (synthesis)**
- Logical **384×216** offscreen buffer → **5× nearest-neighbor** to 1920×1080
- Craft: CPU/typed-array sprite-stack software raster (as in sprite-stacking viewer) OR WebGL2 with shared depth
- Grass: WebGL2/WebGL (three.js ok) instanced strands driven by a **game wind field** (global breeze + N rotor vortices + explosion impulses), not living-ascii's loop-phase wallpaper wind
- Target density: ~20k on-screen / ~100k world like the reference; scale with biome

---

## 3. Rayu-Working local environment (machineId `82f792ee-...`, online)

| Item | Result |
|---|---|
| Node | v24.12.0 |
| npm | 11.6.2 |
| pnpm | 11.1.0 |
| Python | 3.14.2 (`C:\Python314\python.exe`) |
| Codex CLI | installed (`C:\Users\shenyu\AppData\Roaming\npm\codex`) |
| Chrome | present at `C:\Program Files\Google\Chrome\Application\chrome.exe` (verified earlier via headless dump) |
| Edge | present under Program Files (x86) |
| D:\AI top-level | has `pixelfx`, `liveflora-ugc`, `ComfyUI*`, `Codex`, `cursor`, `opencode`, `heli-ref` (created this run), etc. |
| Agent skills on disk | `C:\Users\shenyu\.agents\skills` currently has comfyui-api / comfyui-prompt-engineer / find-skills — **sprite-stacking NOT installed yet** |
| Named `arstra` / game-engine CLI | **None found** (only unrelated Astra/Neon string hits inside ComfyUI templates / torch neon headers / image filenames) |

ArtStation note: JSON/page fetches from cloud + Rayu-Working Python + Chrome headless all returned **HTTP 403 Cloudflare challenge**. Palette extraction handed off to parent desktop browser.

---

## 4. Project brief — scaffolding recommendation (GB-43)

### Working title (proposal)
**Operation Meadow Extraction** / 《草海营救》— modern unmanned tiltrotor / UAV rescue: clear hostiles → land in biome vegetation → extract personnel. Pixel style of VX-92 reference; palette/tone from ArtStation `1LwdNe` (pending parent hex dump).

### Core loop
1. **Ingress** over biome (grass / desert / arctic)
2. **Clear** — nose gun / rockets vs infantry & light AA (pixel enemies)
3. **LZ window** — hold area; rotor downwash reveals ground / flattens vegetation
4. **Land & extract** — touchdown in vegetation (no concrete pad); load VIPs under fire
5. **Egress** — climb out through same wind field; next biome unlock

### Tech selection (aligned with verified reference, not a fictional arstra engine)

| Layer | Choice | Rationale |
|---|---|---|
| Authoring | Local **Codex** + GPT-6.3 Astra (and Neon if available via Rayu LLM proxy) | Matches author workflow Rayu asked to emulate |
| Runtime | **Vite + TypeScript + vanilla Canvas2D/WebGL2** (no Unity/Godot required for v1) | Author: Python + vanilla JS; keep shippable on GitHub Pages like LiveFlora |
| Craft pipeline | Install `danielwh2/sprite-stacking` skill; Python carve offline → PNG slice strips in repo | Proven path for multi-joint tiltrotor |
| Grass / sand / snow field | Custom WebGL2 strand/particle field **inspired by** living-ascii maps+heading, extended with rotor vortices & biome materials | living-ascii is wallpaper/ASCII; game needs interactive wind + depth sharing with craft |
| Logical res | 384×216 → 5× NN | Exact reference presentation |
| Deploy | GitHub Pages under keepline | Consistent with LiveFlora ops |

### Biome wind-field extensions
- **Grass (Meadow):** green/gold Kajiya tip sheen; dual rotor vortices; stream water-mask
- **Desert:** lower strand count, sand-sheet advection + dust devil vortices; hotter albedo, stronger heat haze dither
- **Arctic:** snow-cap accumulation on upward normals (sprite-stacking viewer already has snow-cap idea); sparse dry grass + powder spray; cold blue ambient

### Suggested scaffold (`D:\AI\meadow-extract` or `keepline/meadow-extract`)

```
meadow-extract/
  package.json          # vite, typescript
  index.html
  public/
  src/
    main.ts
    render/
      canvas.ts         # 384×216 + 5× blit
      depth.ts          # shared depth buffer
      stack.ts          # sprite-stack drafter
      windField.ts      # breeze + vortices + impulses
      strands.ts        # WebGL2 grass/sand/snow
    game/
      loop.ts           # clear → land → extract
      entities/         # uav, enemy, vip, projectile
      biomes/           # meadow.ts desert.ts arctic.ts
    assets/
      craft/            # slice strips + rig.json
      tiles/
  tools/
    skills/sprite-stacking/   # vendored or npx-installed
    carve/                    # wrappers around views_to_slices.py
  refs/
    beyondthebox-vx92.md
    living-ascii-notes.md
    artstation-1LwdNe/        # palette hex from parent browser
  README.md
```

### Phase 0 scaffold checklist
1. `pnpm create vite` TS vanilla on Rayu-Working under `D:\AI\meadow-extract`
2. `npx skills add danielwh2/sprite-stacking` into project
3. Vendor notes from living-ascii (do not fork whole ASCII path unless wanted)
4. Stub 384×216 renderer + flat wind field + one stacked cube craft
5. Biome switcher (3 clear colors) before ArtStation palette lands
6. GitHub repo `keepline/meadow-extract` via gh when Rayu approves name
7. Miro living blueprint board (new) after scaffold exists

### Open item for parent
- **ArtStation `https://www.artstation.com/artwork/1LwdNe`**: all automated fetches got **403 CF challenge** (cloud httpFetch/WebFetch, Rayu-Working urllib, Chrome headless dump). Need desktop-browser screenshot + k-means Hex palette before locking biome colorways.
