# Terpsichore — Console Mixer, Layer Compositor & Automation Timeline Spec

This document captures the agreed architecture and phased implementation plan for rebuilding Terpsichore's layer/track system and adding a dedicated DAW-style Automation Timeline workspace.

---

## 1. Design Goals & Mental Model

1. **Immediate Use Case (Time-Locked Show Authoring):** Author deterministic, multi-track visual pieces synced to a reference audio track, with optional **Wait / Hold Markers** that pause timeline progression while live shaders, LFOs, and audio reactivity continue running until cued to resume.
2. **Audio-Console / NLE Multi-Track Model:** Support **N simultaneous tracks/layers** feeding a **Main Bus** (rather than a strict 2-bus A/B switcher), while keeping GPU overhead low through transparent under-the-hood culling.
3. **Dual Workspace Views:** A top-bar switcher between **`Patchbay`** (Node Graph + Layer sidebar) and **`Timeline`** (same live `<canvas>` preview, Console Channel Strip sidebar, and bottom DAW Timeline + Automation Lanes).
4. **DAW-Style Parameter Automation (Read / Write):**
   - **Write / Entry Mode:** Live parameter changes (UI or MIDI) record keyframes into the parameter's automation lane at the playhead.
   - **Read / Playback Mode:** Manual adjustments apply a **temporary live override** (captured if recording video output) without overwriting saved automation data; rewinding/restarting restores authored curves.

---

## 2. Core Architectural Components

### A. Console Layer System & Smart GPU Culling (Phase 1)
Each `LayerState` acts as a **Console Channel** with:
- `opacity` (`0.0 .. 1.0`) — front-and-center **Alpha** control with a built-in automation lane in Timeline mode.
- `blendMode`: `'normal' | 'add' | 'screen' | 'multiply' | 'overlay' | 'difference'`
- `muted?: boolean` & `solo?: boolean` — standard console Mute/Solo behavior.
- `opaque?: boolean` — opt-in occlusion hint indicating the layer covers 100% of pixels when `blendMode === 'normal'` and `opacity >= 0.999`.
- `keepAlive?: boolean` — forces stateful GPU simulations (`Arabesque`, `GrassField`, `VideoFeedback`, `ParticleCloud`) to keep advancing even when visually culled.

**Smart Culling Rules (`evaluateLayerVisibility`):**
- **Zero-Alpha / Mute / Solo Culling:** Skip GPU rendering and compositing when `muted`, `soloed_out`, `effectiveOpacity <= 0.001`, or outside active clip bounds.
- **Occlusion Culling:** Walking top-to-bottom in `layerOrder`, once a composited layer has `opaque === true`, `blendMode === 'normal'`, and `effectiveOpacity >= 0.999`, all layers strictly below it are marked `occluded` and skipped.
- **Sidechain Protection:** Any culled layer with an active outgoing `interLayerEdges` connection to a rendered layer (or `keepAlive === true`) still evaluates its graph/signals without compositing to `masterFBO`.

**Main Bus Compositor:**
- Uses a ping-pong composite buffer (`masterFBO` / `masterCompositeFBO`) and `LayerCompositeWGSL` to apply per-layer `opacity` and full shader `blendMode` math.
- Retains per-track output textures so the Main Bus can default to **Auto-Stack Console Mixing** and later switch to an optional **Custom Master Graph** where tracks appear as addressable video input nodes.

### B. Workspace Switcher & Console Sidebar (Phase 2)
- Top-bar toggle: **`Patchbay`** ↔ **`Timeline`**.
- Both modes preserve the live WebGPU `<canvas>` preview and Recorder.
- `Timeline` mode swaps the left sidebar to **Channel Strips** (Alpha fader, Blend Mode, Mute/Solo, Opaque/Keep Alive, Automation Read/Write arm, and Clip Transition controls) and swaps the bottom dock to the Timeline editor.

### C. Timeline Engine, Audio Reference & Automation Lanes (Phase 3)
- **Ruler & Transport:** `MM:SS.ms` default, toggleable to `Bars/Beats (BPM)`; Play/Pause/Seek; **Wait/Hold Markers** on the ruler.
- **Audio Reference Track:** Single reference track linked to an `AudioFile` module in the project, rendering cached Web Audio waveform peaks for visual alignment and scrubbing. *(Future extension: collapsible audio waveform lanes for `VideoFile` tracks.)*
- **Track Clips & Automation Lanes:**
  - Tracks can run full-length or hold cropped **Clips** with **Transition In / Out** handles (Crossfade, Luma Melt, Directional Wipe, Additive Flash).
  - Every track includes a built-in **Alpha** automation lane, plus `+ Automate` on any module parameter.
  - Keyframes support **Step (Flag)** jumps and **Sloped / Eased** ramps between points.
  - Culled segments (`alpha === 0`, muted, occluded) render visually dimmed/hatched on the timeline.
- **Parameter Resolution Order:**
  `EffectiveValue = LiveOverride ?? AutomationCurve(t) ?? BaseParamValue` (with CV/MIDI modulation applied downstream).
- **Scrubbing Semantics:** Automation curves, `AudioFile`, and `VideoFile` seek deterministically to time `t`. Stateful GPU simulations continue running live (with optional reset on seek to `0:00`).

---

## 3. Phased Delivery Roadmap

| Phase | Scope | Key Files |
| :--- | :--- | :--- |
| **Phase 1** | Layer Console Rebuild: `solo`/`opaque`/`keepAlive`, `LayerCompositeWGSL`, Smart Culling engine, Ping-pong Main Bus compositor, upgraded Layer controls in Sidebar | `src/state/types.ts`, `src/state/store.ts`, `src/utils/layerCulling.ts`, `src/renderer/shaders/LayerComposite.ts`, `src/renderer/Renderer.ts`, `src/components/Sidebar.tsx` |
| **Phase 2** | `Patchbay` ↔ `Timeline` top-bar switcher & Console Channel Strip sidebar | `src/App.tsx`, `src/components/Timeline/ConsoleSidebar.tsx` |
| **Phase 3** | Timeline UI, Audio Reference Waveform, Clips + Transitions, Alpha & Parameter Automation Lanes, Wait/Hold Markers, Read/Write Live Override | `src/state/timelineStore.ts` (or slice), `src/components/Timeline/*`, `src/renderer/Renderer.ts` |
