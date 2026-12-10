# Generative Pattern Sources & Module Bank Revamp Roadmap

All 7 new pattern generators live in the **Sources** tab of the Module Bank and are built as **dual-mode generator/processors**: each runs standalone as a primary visual source, and also accepts an optional `video_in` (plus `palette_in`, `audio_in`, and CV/trigger jacks) so it can react to, mask, refract, or re-synthesize upstream video.

---

## Phase 1 — `GeoLoom`: Persistent Geometric Line-Growth Source
- **Concept:** Starts from seed points and grows crisp geometric line segments outward (screensaver / circuit-board / architectural loom aesthetic) with optional continuous screen-filling growth.
- **Presets (6):** `pcb_traces`, `hex_lattice`, `subdivision`, `radial_star`, `truchet_maze`, `chord_loom`.
- **Core Features:**
  - Collision rules (`stop`, `bounce`, `cross`, `wrap`) against canvas bounds and existing geometry.
  - Fill modes (`continuous`, `cycle`, `cue_step`) with clear/reseed controls and `grow_trig` / `clear_trig` jacks.
  - Negative-space cell shading (`none`, `solid_palette`, `gradient`, `luma_matte`, `video_stained`) computed from enclosed connected regions.
  - **Multi-module geometry sync (`geom_in` / `geom_out`, `signalType: 'geometry'`):** Multiple `GeoLoom` instances can be chained so downstream instances inherit upstream occupancy/segments for collision avoidance and unified negative-space cell shading.
  - Pre-baked audio reactivity (`off`, `kick_burst`, `bass_speed`, `spectrum_hue`, `transient_branch`).
  - Optional `video_in` stained-glass mosaic / luma-barrier mode.

## Phase 1B — `LatticeLoom`: Tessellation-Graph Growing Matrix Source
- **Concept:** Companion to `GeoLoom` driven by exact mathematical tessellation graphs rather than stochastic walkers — growing crisp diamonds, rhombuses, triangles, tumbling isometric cubes, trusses, honeycombs, semi-regular tilings, and polar webs outward across the viewport.
- **Topologies (7):** `diamond`, `tri_grid`, `rhombille`, `truss`, `hex_grid`, `semi_regular` (octagon-square), `polar_web`.
- **Core Features:**
  - Growth patterns (`ripple`, `sweep`, `dfs_weave`, `spark`) with smooth animated edge heads (`0% → 100%`) and optional mirror/radial symmetry (`none`, `mirror_2`, `quad_4`, `radial_6`).
  - Lifecycle modes (`fill_hold`, `cycle_clear`, `cycle_retract`, `ping_pong`, `cue_step`) with `step_trig` / `clear_trig`.
  - **Shared Geometry Sync Bus (`geom_in` / `geom_out`, `signalType: 'geometry'`):** Cross-compatible with `GeoLoom` and other `LatticeLoom` instances in any order, with `clip` (grow only inside open space) or `intersect` (overlay & unify enclosed cell shading) modes.
  - Transparent background by default, enclosed-only negative-space cell shading, optional `video_in`, `palette_in`, and pre-baked audio reactivity.

## Phase 2 — `HyperFold`: Dimensionality, Fractals & Morphing Tessellations
- **Concept:** Infinite-zoom fractals, hyperbolic/Euclidean morphing tessellations, and pseudo-3D raymarched/projected folding lattices.
- **Presets:** Julia/Mandelbrot hybrid orbits, Escher-style hyperbolic Poincare tiling, Koch/Sierpinski recursive folds, Kaleidoscopic IFS, Voronoi-Delaunay morphing duals.
- **Core Features:** Continuous infinite zoom with seamless octave wrapping, symmetry order, fold angle, camera orbit/tilt, `video_in` orbit-trap / texture mapping, `palette_in` coloring, and audio-driven zoom pulse / fold modulation.

## Phase 3 — `PixelEcology`: 6-Species Cellular Ecosystem & Rule-Matrix Automaton
- **Concept:** Interactive 2D cellular grid populated by **6 distinct pixel species** (Species 0–5), each with its own color, mobility, lifespan, and a **6×6 interaction matrix** (e.g., Green touching Red multiplies into 4 Green; Green touching Yellow is obliterated).
- **Presets:** Predator-Prey Cycle, Crystal Growth vs. Acid, Symbiotic Bloom, Rock-Paper-Scissors-Lizard-Spock Waves, Coral Reef, Viral Contagion.
- **Core Features:** Editable 6×6 rule matrix in Studio modal (spawn, multiply, convert, annihilate, repel), brush/emitter seeding, wrap/walled boundaries, optional `video_in` luma/hue seeding & barrier obstacles, and audio-driven mutation / spawn bursts.

## Phase 4 — `WaveTank`: 2D Wave Interference, Chladni & Cymatics
- **Concept:** Real-time 2D wave-equation heightfield solver with multiple wave emitters, standing-wave Chladni plate modes, and reflective/absorptive obstacles.
- **Core Features:** Emitter count/arrangement (ring, grid, dipole, free), frequency/damping/phase controls, interference visualization (crests, phase rainbow, caustics, height-normal shading), `video_in` obstacle mask or refractive displacement, and `audio_in` FFT-bin-to-emitter harmonic driving.

## Phase 5 — `TuringLab`: Multi-Scale Reaction-Diffusion & Morphogenesis
- **Concept:** GPU ping-pong Gray-Scott / FitzHugh-Nagumo reaction-diffusion synthesizer producing organic spots, stripes, labyrinths, mitosis, and coral morphogenesis.
- **Core Features:** Feed/kill (`f`/`k`) parameter plane presets, anisotropic diffusion tensor (directional flow), multi-scale dual-layer coupling, `video_in` nutrient seeding or edge-guided growth, and `palette_in` gradient mapping.

## Phase 6 — `OpArtEngine`: Moire, Kinetic Illusions & Optical Geometry
- **Concept:** High-contrast perceptual & kinetic optical art generator (Bridget Riley / Victor Vasarely inspired) producing moire interference, undulating ribbons, concentric phase shifts, and illusory motion.
- **Core Features:** Dual-grating interference (linear, radial, spiral, checkerboard), phase-drift waves, perspective warp, `video_in` depth-modulated grating curvature, and audio-locked phase stepping.

## Phase 7 — `TopoStream`: Vector Flow Fields, Streamlines & Contour Isolines
- **Concept:** Curl-noise & gradient-based vector field visualizer rendering flowing streamlines, topographic elevation contours, and vector ribbons.
- **Core Features:** Field topology presets (curl turbulence, dipole vortex, saddle-node, harmonic terrain), streamline density/length/decay, topographic contour quantization, `video_in` optical-flow / luminance-gradient vector steering, and audio-modulated curl intensity.

## Phase 8 — Module Bank Revamp (Discovery, Purpose Tags & Search)
- **Goal:** Upgrade the Module Bank UX to comfortably scale past 40+ modules.
- **Features:**
  - Instant search bar (name, alias, description, tags) with keyboard navigation.
  - Multi-select **Purpose / Aesthetic Tags** (e.g., `Analog Emulation`, `3D & Depth`, `Geometric`, `Organic / Bio`, `Audio-Reactive`, `Text & Typography`, `Utility / Routing`, `Dual Generator/FX`).
  - Category tabs preserved alongside tag chips, compact/expanded card density toggle, and quick-favorite pinning.
