# Terpsichore User Manual (Draft)

> **Living Document Notice:** This draft is populated incrementally as new modules and authoring conventions are built. Pre-existing modules and older visualizers have placeholder sections marked below for upcoming documentation review passes.

---

## Table of Contents
1. [Audio Input & Vocal Processing](#1-audio-input--vocal-processing)
2. [Spoken Word & Performative Typography](#2-spoken-word--performative-typography)
   - [Text Bank (`TextCue`) *(Placeholder)*](#text-bank-textcue-placeholder)
   - [TextMaker — Analog Video Character Generator (`TextMaker`)](#textmaker--analog-video-character-generator-textmaker)
   - [Poetry Sequencer (`Poetry Seq`)](#poetry-sequencer-poetry-seq)
   - [Blackout / Erasure Poetry Synthesizer (`Blackout`)](#blackout--erasure-poetry-synthesizer-blackout)
   - [Text Authoring Markup: Performance Markdown (`.md`) & Bracket Pinning](#text-authoring-markup-performance-markdown-md--bracket-pinning)
3. [Pre-Existing Core Modules *(Pending Documentation Pass)*](#3-pre-existing-core-modules-pending-documentation-pass)

---

## 1. Audio Input & Vocal Processing

### Audio Input (`Audio In`) — Built-In Noise Gate
Both the Layer Source and Effect versions of `Audio In` include an input-stage noise gate ahead of downstream audio buses and vocal trackers:
- **Noise Gate (Default: Off):** Enable to choke room hum, fan noise, or ambient bleed before audio reaches `Vocal Env`, `Pitch Track`, `Vowel Track`, or `Poetry Seq`.
- **Mode (`Voice` / `Music`):**
  - **Voice:** Crisp attack (`8 ms`), tight hold (`90 ms`), and fast release (`250 ms`) tuned to clamp noise cleanly between spoken phrases.
  - **Music:** Slightly faster transient catch (`5 ms`) with longer hold (`160 ms`) and gentler release (`550 ms`) for musical tails.
- **Gate Thresh (`-80 dB` to `0 dB`, default `-40 dB`):** RMS threshold in decibels (includes `3 dB` close hysteresis to prevent threshold chatter). MIDI-mappable via `gateThresholdDb`.

---

## 2. Spoken Word & Performative Typography

### Text Bank (`TextCue`) *(Placeholder)*
*Multi-bank text storage (`24` banks × up to `64` cards per bank) with per-card triggers (`card_trig`), whole-bank switching (`bank_trig`), MIDI pads, and downstream sync. Full UI and workflow walkthrough to be added in a documentation review pass.*

---

### TextMaker — Analog Video Character Generator (`TextMaker`)
Located under **Effects → `TextMaker`**. Modeled after classic 1990s broadcast character generators (such as the Videonics TitleMaker), `TextMaker` renders crisp or CRT-degraded title cards, lower thirds, vertical credit rolls, and horizontal crawls from either its built-in text buffer or a live upstream `Text Bank` / `Poetry Seq` feed. Click **Studio ⤢** (or the mini monitor on the node) to open the full **Character Generator Studio** modal.

#### Patch Ports
- **Inputs:**
  - `text_in` — Live text stream from `Text Bank` (`TextCue`), `Poetry Seq`, or another `TextMaker`. Automatically overrides the local text buffer while connected.
  - `video_in` — Optional background video for hardware-style genlock superimposing (replaces the internal background while connected).
  - `palette_in` — Optional external `ColorPalette` (full multi-stop ramp or individual `col_N_out` channel) or `OpticalSensor` color feed. Stop weights and order are honored across all fill modes.
  - `wipe_trig` — Trigger pulse (`> 0.5` rising edge) to fire the active page transition and advance a connected upstream `Text Bank` card.
  - `glow_cv`, `shadow_cv`, `extrude_cv` — Live modulation inputs for Neon Glow, Drop Shadow, and 3D Extrude / Bevel intensity.
  - `pos_x_cv`, `pos_y_cv` — Modulate horizontal and vertical placement offsets around the active 9-Zone Snap anchor.
  - `color_cv` — Modulates hue shift (internal swatches) or scrubs the palette phase (when `palette_in` is connected).
- **Outputs:**
  - `video_out` — Final composited output (styled text + backdrop + genlock/internal background + analog CRT FX).
  - `matte_out` — Pure alpha/luminance mask of the title foreground and backdrop box (ideal for `Key Mixer`, `UV Displace`, or downstream compositing).
  - `text_out` — Stationary Stage-1 stylized character plate (post-transition and edge FX, pre-scroll/backdrop) for chaining into downstream text or distortion modules.

#### 1:1 Studio Monitor, 9-Zone Snap & Layout Modes
- **1:1 Canvas Preview:** Renders through the exact same typography engine and output resolution as the live WebGPU canvas so line wrapping, font scale, alignment, and palette effects match what appears on screen. Toggle **Safe Guides** to view the dashed **90% Action Safe** (outer) and **80% Title Safe** (inner amber) broadcast boundaries. Drag directly on the preview monitor to reposition text, or click **Center** to reset.
- **9-Zone Snap (`TL`–`BR`):** Quickly anchors the text block to any of 9 broadcast grid zones (`Pos X` / `Pos Y` add fine offset `-1.00` to `+1.00` around the chosen anchor; double-click any slider to reset).
- **Layout Modes:**
  - **`Page`:** Standard static title card positioned at `Snap Zone + Pos X/Y`.
  - **`Lower 3rd`:** Shifts the title block into the broadcast lower-third safe band with fine `Pos X/Y` trim.
  - **`Vertical Roll`:** Continuous vertical credit scroll at **`Scroll Speed`** (`-2.0` to `+2.0`, negative reverses direction).
  - **`Horiz Crawl`:** Collapses multi-line text into a single bullet-separated (`•`) ticker scrolling horizontally across `Pos Y`.

#### Typography, Bitmap Stretch & Header Line 1
- **Font Families:** `Broadcast Sans` (heavy impact sans), `Slab Serif`, `VCR OSD` (monospace on-screen display), `Brush Script`, and `LCD Digital`.
- **Glyph Stretch (`1x Normal` | `2x Wide` | `2x Tall`):** Authentic hardware character-ROM horizontal or vertical aspect stretching (`1.65×`), factored directly into line wrapping.
- **Alignment & Case:** `Left` (`12%` margin), `Center`, or `Right` (`88%` margin), plus **`ALL CAPS`** toggle, **`Font Size`** (`16–120 px`), **`Tracking`** (`-2` to `20 px`), and **`Line Height`** (`0.90×–2.20×`).
- **Header L1 Scale:** Independently scales the first line (`1.00×–2.50×`) and tints it with the dedicated **`Header L1`** color channel (when not overridden by an external `palette_in`).
- **Character ROM Symbols:** Click any retro glyph (`★ ♪ ♥ ► ◄ ▲ ▼ █ ◆ • © ™`) under the title buffer to insert it directly into local text.

#### Videonics 32-Color Matrix, Palette Modes & Color Cycle Controls
Select any target channel tab (`Text Fill`, `Text Grad B`, `Header L1`, `Outline`, `Shadow`, `3D Extrude`, `Glow`, `Box Fill`, `Box Border`, `BG Color A`, `BG Color B`), then pick from the 32 NTSC hardware swatches or fine-tune with the custom color picker and **`Alpha`** slider.

- **Color / Palette Modes (`Color / Pal Mode`):**
  - **`Solid`:** Uniform face color (`Text Fill`, or primary/scrubbed stop when `palette_in` is connected).
  - **`Gradient`:** Smooth blend across **`Text Fill` → `Text Grad B`** (or the full weighted `palette_in` ramp) along **`Per-Line V`**, **`Full Block V`**, or **`Horizontal`**.
  - **`Color Cycle`:** Animated transition through the connected `palette_in` (or a full hue rotation of `Text Fill` without `palette_in`) at **`Cycle Speed`** (`0.00–5.00 Hz`):
    - **Cycle Pattern:** Choose **`Uniform`** (entire text transitions together as one solid color), **`Sweep ↑`** (bottom-to-top wave), **`Sweep ↓`** (top-to-bottom wave), **`Sweep →`** (left-to-right), **`Sweep ←`** (right-to-left), **`Per-Line`** (cascading line-by-line phase stagger), or **`Diagonal`**.
    - **Cycle Curve:** Choose **`Smooth Fade`** (seamless cyclic interpolation with zero wrap pop), **`Hard Step`** (crisp discrete color snaps), or **`Ping-Pong`** (triangle bounce forward and back through the palette).
    - **Wave Spread (`0%–200%`):** Available for all non-uniform spatial patterns to control how wide or compressed the traveling color wave spans across the text.
  - **`Line Step`:** Assigns each wrapped line a distinct stop along the palette (or alternates `Text Fill` / `Text Grad B` internally).
- **Palette Tuning Controls:**
  - **Live Palette Strip:** Displays the active incoming `palette_in` ramp in real time inside the Studio panel.
  - **`Phase Offset` (`0%–100%`) & `⇄ Rev`:** Shift the starting point along the palette/gradient or flip its direction.
  - **`Pal Interp` (`Auto` | `Linear` | `Smooth` | `Stepped`):** Override the connected `ColorPalette`'s interpolation curve directly inside `TextMaker`.

#### Character Edge FX, Backdrop Boxes & Internal Background
- **Edge Effects:** Independently toggle and dial **`Hard Outline`**, **`Drop Shadow (CV)`** (depth + `0–360°` angle), **`3D Extrude / Bevel (CV)`** (shaded depth + `0–360°` angle), and **`Neon Glow (CV)`** (with **`Text Color`** match toggle or manual glow swatch).
- **Backdrop Box (`None` | `Tight Box` | `Full Banner` | `Line Strips`):** Adds broadcast title plates behind the text with adjustable **`Box Border`** thickness (`0–100%`).
- **Internal BG (`Transparent` | `Solid` | `2-Tone Grad` | `Color Bars`):** Active when `video_in` is disconnected. Defaults to **Transparent** so titles overlay cleanly onto lower layers.

#### Page Transitions & Duration Control
- **Transition Modes:** `Cut`, `Crossfade` (premultiplied alpha, zero black dip), `Fade Out/In` (fades through transparent), `Typewriter` (with `Block █`, `Underscore _`, or `None` cursor), `Wipe L→R`, `Venetian` (12 horizontal slats), and `Slide Up`.
- **Trans Duration (`0.05s` – `30.0s`):** Uses a **logarithmic slider** for fine control on short broadcast transitions (`0.05s–1.5s`) while reaching slow theatrical fades up to `30` seconds. Click directly on the numeric duration box to type any exact value in seconds (`Enter` to apply, double-click the slider to reset to `0.60s`).
- **Triggering:** Click **⚡ TRIG** on the node, press the assigned **`Trig Key`**, click **⚡ Trigger Transition** in the Studio header, or send a rising pulse to **`wipe_trig`**.

#### Analog Video / NTSC Degradation Rack
Cycle the master mode button (**`On (Full)`** → **`Text Only`** → **`Off`**):
- **`On (Full)`:** Applies active analog shaders across both the title and incoming `video_in` footage.
- **`Text Only`:** Degrades the typography and backdrop while leaving underlying `video_in` footage crisp and untouched.
- **`Off`:** Clean digital bypass.

Individual rack effects: **`Pixel Grid / 240p`** (retro downsample), **`NTSC Chroma Bleed`** (horizontal R/B composite smear), **`CRT Scanlines`**, **`H-Sync Tape Jitter`** (line tear & sync wobble), and **`Analog Luma Snow / RF Grain`**.

> **Live Patching Tips:**
> 1. Wire **`Text Bank.text_out` → `TextMaker.text_in`** and pulse **`TextMaker.wipe_trig`** from a `Step Sequencer`, `Audio Gate`, or `OpticalSensor` to auto-advance cards with synchronized page transitions.
> 2. Set **Analog CRT FX** to **`Text Only`** when genlocking over crisp camera footage (`video_in`) so only the broadcast title gets scanlines and chroma bleed.
> 3. Pair **`Color Cycle` (`Uniform` + `Ping-Pong`)** with a slow **`0.05–0.2 Hz`** speed and **`10–30s` Crossfade** duration for hypnotic, slow-breathing gallery titles.

---

### Poetry Sequencer (`Poetry Seq`)
Located under **Audio → `Poetry Seq`**. Breaks pasted prose/poetry or an incoming `Text Bank` (`text_in`) stream into sequential tokens and clocks steps directly from your voice cadence, speech pauses, or external CV triggers.

#### Patch Ports
- **Inputs:** `audio_in` (speech feed), `text_in` (from `Text Bank` or upstream text node), `step_trig`, `prev_trig`, `reset_trig`.
- **Outputs:** `text_out` (wire to `TextMaker`, `Glyph Map`, or `Blackout`), `step_out` (pulse per advance), `phrase_out`, `caesura_out`, `bank_step_out` (wire to `Text Bank` `card_trig`/`bank_trig`), `cadence_cv`, `progress_cv`, `tension_cv`.

#### Cadence Modes
- **`RESUME (C)` (Default):** Advances one step when your voice **resumes** after a silence longer than **`BRTH` ms** (bridges short intra-word stops below **`GAP` ms**).
- **`PAUSE (C)`:** Advances one step *mid-silence* as soon as a pause crosses **`BRTH` ms** (teleprompter look-ahead behavior).
- **`SYLL (A)`:** Advances on vocalic syllable peaks (`300–3000 Hz`) above **`PROM` dB**, rate-limited by **`LOCK` ms**.
- **`EXT TRIG`:** Responds solely to `step_trig` / `prev_trig` / `reset_trig` ports or manual buttons.

#### Tokenization & Reveal Options
- **Unit (`Word` | `Line` | `Stanza`):** Blank lines delimit stanzas; single line breaks delimit lines.
- **Output Format (`Single` | `Accum Line` | `Accum Stanza`):** Emit only the active unit, accumulate words across the current line, or accumulate line-by-line across the current stanza.
- **End & Caesura Actions:** Configure behavior at the end of a passage (`Next Bank`, `Loop`, `Hold`) and when a long dramatic silence crosses **`CAES` ms** (`Out Only`, `Step`, `Reset`, `Next Bank`).

---

### Blackout / Erasure Poetry Synthesizer (`Blackout`)
Located under **Effects → `Blackout`**. Converts prose or poems from `Text Bank` (`text_in`), `Poetry Seq`, or local prose into live, audio/CV-reactive blackout and erasure poetry using per-word GPU rendering (`512`-word cap per card).

#### Patch Ports
- **Inputs:** `video_in` (optional backdrop footage), `text_in` (connect to `Text Bank` / `Poetry Seq`), `palette_in` (`ColorPalette`), `card_trig`, `bank_trig`, `density_cv`, `entropy_trig`, `flash_trig`, `cursor_x_cv`, `cursor_y_cv`, `radius_cv`, `jitter_cv`, `word_dur_cv` (modulates per-word animation duration), `ramp_rate_cv` (modulates progressive sweep rate), `ramp_reset_trig`.
- **Outputs:** `video_out`, `matte_out` (selectable **Surviving Words** or **Redaction Bars** mask for `Key Mixer` / `UV Displace`), `survivor_cv` (`0..1` surviving fraction), `reroll_out` (trigger on seed reroll or card change), `ramp_cv` (current sweep progress density `0..1`), `ramp_done_out` (pulse when Sweep hits `Ceil`, wireable to `card_trig`).

#### Progressive Card Sweep & Per-Word Animation Duration
- **Sweep Mode (`Off` | `Floor → Ceil (Once)` | `Loop` | `Ping-Pong`):** Automatically progresses blackout density from **`FLR %`** (`0%` default) up to **`CEIL %`** (`85%` default) over **`TIME s`**, modulated live by **`ramp_rate_cv`**. With **`Rst/Card`** checked (default), every new `Text Bank` card resets cleanly to **`FLR %`** before erasing toward **`CEIL %`**. Wire **`ramp_done_out` -> `card_trig`** to auto-advance cards after each erasure pass!
- **Per-Word Anim (`WORD ms` + `word_dur_cv`):** Sets the exact transition duration (`20–3000 ms`, default `400 ms`) for *each individual word* to complete its blackout animation (fade, dissolve, marker stroke swipe, whiteout bloom, or bleach smudge).

#### Independent `Text Bank` Stepping
When wired from `Text Bank.text_out -> Blackout.text_in`, two separate stepping paths appear directly on the node (alongside the `card_trig` / `bank_trig` ports):
- **Card (`◀` / `Card X/Y` / `▶` & `card_trig`):** Cycles strictly within the currently active bank without jumping banks.
- **Bank (`◀` / dropdown / `▶` & `bank_trig`):** Switches between populated banks independently while preserving card positions.

#### Selection Modes
- **`ENTROPY`:** Assigns each word a deterministic rank from `Seed` + `Len Bias` (`-1` favors short words; `+1` favors longer anchor words). Sweeping `Blackout %` (`density_cv`) smoothly drops or restores words without random flickering. Click `🎲 #N` or pulse `entropy_trig` to reroll.
- **`SPOT XY`:** Carves a circular spotlight at `(Spot X, Spot Y)` (`cursor_x_cv` / `cursor_y_cv`) with adjustable radius & feather—ideal with `Vowel Track` (`vowel_x`, `vowel_y`) or LFOs.
- **`WALK`:** Sweeps a sequential frontier forward/backward across words via `Blackout %` / `density_cv`.
- **`FLASH`:** Holds heavy blackout ink until `flash_trig` (or audio transients) punches concealed words visible across `Flash Rel ms`.

#### Visual Styles (`Style` Selector)
1. **Sharpie Zine** — Uneven organic black marker strokes with ink bleed and bridged spaces across consecutive redacted words.
2. **Classified Redact** — Clean typewriter blocks and hard rectangular censor bars.
3. **Cut-Up Collage** — Slightly angled opaque paper/tape strips with cast shadows.
4. **Fade Out** — Smooth opacity fade of erased words (optional faint ghost via `Style %`).
5. **Ash Dissolve** — Stippled grain erosion dissolving concealed words pixel-by-pixel.
6. **Whiteout Glow** — Concealed words bloom outward into luminous haze until washed out and obscured.
7. **Spotlight Negative** — Inverse mode: dims concealed text to ash while surviving words emit luminous halos.
8. **Acid Erasure** — Bleach/ink-wash smudge dissolving concealed tokens into paper fiber haze.
9. **CRT Signal Censor** — Dark phosphor text where erased words break into animated scanline static blocks.

> **Tip:** Enable **`Transp BG`** (or drop **`Paper`** to `0%`) to knock out the paper surface across *all 9 styles*—leaving crisp typography, redaction bars, drop shadows, glows, and static floating cleanly over live `video_in` feeds or underlying layers, or send **`matte_out`** to `Key Mixer`.

---

### Text Authoring Markup: Performance Markdown (`.md`) & Bracket Pinning
*(Supported across `Text Bank`, `TextMaker`, `Poetry Seq`, `Blackout`, and `Glyph Map`)*

**Text Bank (`TextCue`)** accepts both **`.txt`** and **`.md`** files via file picker or drag-and-drop, and all downstream text modules share a lightweight **Performance Markdown** parser (toggleable per bank/node via **`MD: ON / OFF`**):

| Syntax | Behavior | Example Input | Downstream Rendering |
| :--- | :--- | :--- | :--- |
| `# Title` / `## Sub` / `### Minor` | **Heading Levels 1–3** *(requires space after `#`)* | `# Interregnum` | Automatically scales font size (`H1`–`H3`) and activates **`Header L1`** color in `TextMaker` without forcing header styling onto body stanza cards. |
| `**bold**` / `*italic*` / `***both***` | **Inline Emphasis** *(non-whitespace inner edges; `* * *` stays literal)* | `into **three hundred** *kings*` | Renders styled per-run fonts in `TextMaker`, `Text Bank`, and `Blackout`; preserved across word splits in `Poetry Seq`; cleanly stripped in `Glyph Map`. |
| `---` *(alone on a line)* | **Explicit Card Divider** *(file import)* | `Stanza 1\n\nStanza 2\n---\nNext Card` | Splits cards on `---` while preserving blank lines between stanzas inside a single card. (Leading YAML frontmatter is stripped automatically.) |
| `<!-- stage note -->` | **Unspoken Cue Comment** | `<!-- slow fade 10s -->` | Silently stripped before rendering, Typewriter counting, and `Poetry Seq` stepping. |
| `[word]` / `[phrase]` | **`Blackout` Anchor / Pin Visible** | `The [river] remembers` | Pinned visible in `Blackout`; brackets cleanly stripped in `TextMaker`, `Text Bank`, `Poetry Seq`, and `Glyph Map` so one shared bank drives all modules cleanly. |
| `[[word]]` / `[[phrase]]` | **`Blackout` Pre-Redacted** | `Under [[classified]] glass` | Starts censored from `0%` density in `Blackout`; brackets stripped cleanly elsewhere. |
| `\#`, `\*`, `\[`, `\]` | **Literal Escapes** | `\#3 \[Exhibit A\]` | Renders `#3 [Exhibit A]` verbatim. |

#### `.md` Import Workflows in `Text Bank`
- **Single Bank (`📂 Import .txt / .md` or drag onto a Bank):** Imports cards into the selected bank. If the file contains `---` dividers, cards split at each `---` (keeping multi-stanza poems intact); otherwise splits on blank lines (or single lines).
- **Multi-Bank Anthology (`📚 # → Banks`):** Splits a single `.md` anthology across sequential banks wherever a top-level `# Heading` begins, naming each bank from its heading and populating its cards automatically.

#### Authoring Tips for Live Shows
1. Use `# Title` on your opening card and plain lines for body stanzas—`TextMaker` automatically applies your **Header L1 Scale & Color** only to title cards while keeping stanzas in body style.
2. Wrap `[anchor]` words sparingly (`2–5` per card) in a shared `Text Bank`—`Blackout` honors the pins while `TextMaker` and `Glyph Map` read the clean text with zero stray brackets.
3. Keep `<!-- lighting / timing cue -->` notes directly inside your `.md` script; they remain visible in the `Text Bank` editor without ever projecting onto the canvas.

---

## 3. Pre-Existing Core Modules *(Pending Documentation Pass)*
*Sections below will be filled out during scheduled manual review passes:*
- `Audio Gate`, `Audio to CV`, `Spectral Splitter`, `Oscilloscope`, `Waterfall Spectrogram`
- `Vocal Env` (`SpeechEnvelopeTracker`), `Pitch Track` (`VocalPitchTracker`), `Vowel Track` (`VowelFormantTracker`), `Vocal Console` (`SpokenWordVisualizer`)
- `Glyph Map`, `Outline`, `Luma Bands`, `Chroma Bands`
- `Grass Field`, `Arabesque`, `Particle Cloud`, `Feedback Pro`, `Bad Analog`, `Data Mosh`, `Key Mixer`, `UV Displace`
