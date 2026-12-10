export type CategoryType = 'Sources' | 'Utility' | 'Effects' | 'Audio';

export const CATEGORIES: CategoryType[] = ['Sources', 'Utility', 'Effects', 'Audio'];

export const CATEGORY_COLORS: Record<CategoryType, string> = {
  Sources: '#f5c518',
  Utility: '#f58c18',
  Effects: '#d918f5',
  Audio: '#18e4f5'
};

export type PurposeTagId =
  | 'analog'
  | 'audio_reactive'
  | 'generative'
  | 'geometric'
  | 'organic_physics'
  | '3d_depth'
  | 'text_poetry'
  | 'glitch_fx'
  | 'dual_gen_fx'
  | 'cv_routing';

export interface PurposeTagDef {
  id: PurposeTagId;
  label: string;
  shortLabel: string;
  icon: string;
  color: string;
  description: string;
}

export const PURPOSE_TAGS: PurposeTagDef[] = [
  { id: 'analog',          label: 'Analog Emulation',    shortLabel: 'Analog',     icon: '📺', color: '#f97316', description: 'CRT, VHS, composite sync, tube yoke, circuit bending & analog colorizers' },
  { id: 'audio_reactive',  label: 'Audio Reactive',      shortLabel: 'Audio',      icon: '🔊', color: '#22d3ee', description: 'Audio sources, analyzers, vocal trackers & audio-reactive visualizers/generators' },
  { id: 'generative',      label: 'Generative & Patterns', shortLabel: 'Generative', icon: '✨', color: '#facc15', description: 'Procedural pattern, noise, particle & shader synthesizers' },
  { id: 'geometric',       label: 'Geometric & Op-Art',  shortLabel: 'Geometric',  icon: '💠', color: '#a78bfa', description: 'Looms, tessellations, fractals, moire & symmetry geometry' },
  { id: 'organic_physics', label: 'Organic & Physics',   shortLabel: 'Organic',    icon: '🌊', color: '#34d399', description: 'Wave physics, reaction-diffusion, cellular ecology, flow fields & flora' },
  { id: '3d_depth',        label: '3D & Depth',          shortLabel: '3D',         icon: '🧊', color: '#60a5fa', description: '3D projection, raymarching, Rutt-Etra scan depth & waterfall terrains' },
  { id: 'text_poetry',     label: 'Text & Poetry',       shortLabel: 'Text',       icon: '📝', color: '#f472b6', description: 'Typography, ASCII glyphs, blackout poetry, text banks & vocal cadences' },
  { id: 'glitch_fx',       label: 'Glitch & Feedback',   shortLabel: 'Glitch',     icon: '⚡', color: '#ef4444', description: 'Datamoshing, recursive feedback, chromatic split, bend & distortion' },
  { id: 'dual_gen_fx',     label: 'Dual Source / FX',    shortLabel: 'Dual FX',    icon: '🔀', color: '#2dd4bf', description: 'Standalone sources that also process or refract upstream video_in' },
  { id: 'cv_routing',      label: 'CV, Routing & Mix',   shortLabel: 'CV / Mix',   icon: '🎛️', color: '#fb923c', description: 'Modulators, logic gates, mixers, keyers, sensors & inter-layer buses' },
];

export interface ModuleEntry {
  id: string;
  glyph: string;
  label: string;
  tooltip: string;
  category: CategoryType;
  moduleType: string; // e.g. 'source:VideoFile', 'effect:Transform2D', 'modulator:LFO'
  tags: string[];
  purposes: PurposeTagId[];
}

export const ALL_MODULES: ModuleEntry[] = [
  // ─── SOURCES ─────────────────────────────────────────────────────────
  {
    id: 'VideoFile',
    glyph: '🎬',
    label: 'Vid File',
    tooltip: 'Local Video File (MP4/WebM)',
    category: 'Sources',
    moduleType: 'source:VideoFile',
    tags: ['video', 'playback', 'clip', 'file', 'movie', 'loop'],
    purposes: ['cv_routing']
  },
  {
    id: 'VideoURL',
    glyph: '🌐',
    label: 'Vid URL',
    tooltip: 'Streaming Video from Web URL',
    category: 'Sources',
    moduleType: 'source:VideoURL',
    tags: ['video', 'stream', 'hls', 'url', 'web', 'online'],
    purposes: ['cv_routing']
  },
  {
    id: 'Webcam',
    glyph: '📷',
    label: 'Webcam',
    tooltip: 'Live Camera Video Input',
    category: 'Sources',
    moduleType: 'source:WebcamCapture',
    tags: ['camera', 'webcam', 'capture', 'live', 'video', 'feed'],
    purposes: ['cv_routing']
  },
  {
    id: 'ImageFile',
    glyph: '🖼️',
    label: 'Img File',
    tooltip: 'Local Still Image File (PNG/JPG)',
    category: 'Sources',
    moduleType: 'source:ImageFile',
    tags: ['image', 'texture', 'picture', 'file', 'photo', 'static'],
    purposes: ['cv_routing']
  },
  {
    id: 'ImageCue',
    glyph: '🎞️',
    label: 'Image Cue',
    tooltip: 'Directory Image Queue & Bank Sampler',
    category: 'Sources',
    moduleType: 'source:ImageCue',
    tags: ['image', 'cue', 'queue', 'directory', 'bank', 'sampler', 'folder', 'png', 'slideshow', 'trigger', 'shuffle'],
    purposes: ['generative', 'cv_routing']
  },
  {
    id: 'TextCue',
    glyph: '📝',
    label: 'Text Bank',
    tooltip: 'Text Bank & Card Sequencer (Dual Video & Text Bus Output)',
    category: 'Sources',
    moduleType: 'source:TextCue',
    tags: ['text', 'bank', 'card', 'cue', 'queue', 'string', 'txt', 'lyrics', 'script', 'trigger', 'shuffle'],
    purposes: ['text_poetry', 'cv_routing']
  },
  {
    id: 'ImageURL',
    glyph: '🔗',
    label: 'Img URL',
    tooltip: 'Still Image from URL',
    category: 'Sources',
    moduleType: 'source:ImageLoader',
    tags: ['image', 'web', 'url', 'texture', 'online'],
    purposes: ['cv_routing']
  },
  {
    id: 'ShapeGen',
    glyph: '⬡',
    label: 'Shape Gen',
    tooltip: 'Geometric Shape Generator',
    category: 'Sources',
    moduleType: 'source:ShapeGenerator',
    tags: ['vector', 'shape', 'geometry', 'circle', 'square', 'polygon', 'star', 'generator'],
    purposes: ['generative', 'geometric']
  },
  {
    id: 'NoiseSource',
    glyph: '≋',
    label: 'Noise Gen',
    tooltip: '2D Procedural Noise Generator',
    category: 'Sources',
    moduleType: 'source:NoiseSource',
    tags: ['noise', 'perlin', 'simplex', 'texture', 'procedural', 'generator', 'organic'],
    purposes: ['generative', 'organic_physics']
  },
  {
    id: 'ColorNoise',
    glyph: '🌈',
    label: 'Color Noise',
    tooltip: 'Multichromatic Procedural Noise',
    category: 'Sources',
    moduleType: 'source:ColorNoise',
    tags: ['color', 'noise', 'chromatic', 'plasma', 'generator', 'gradient'],
    purposes: ['generative', 'organic_physics']
  },
  {
    id: 'CanvasBackground',
    glyph: '🎨',
    label: 'Backdrop',
    tooltip: 'Canvas Background & Gradient (Solid, Linear, Radial)',
    category: 'Sources',
    moduleType: 'effect:CanvasBackground',
    tags: ['background', 'backdrop', 'canvas', 'solid', 'color', 'gradient', 'linear', 'radial'],
    purposes: ['generative']
  },
  {
    id: 'GeoLoom',
    glyph: '🕸️',
    label: 'Geo Loom',
    tooltip: 'Persistent Geometric Line-Growth Source with Shared Negative-Space Cell Shading',
    category: 'Sources',
    moduleType: 'effect:GeoLoom',
    tags: ['geometry', 'lines', 'pcb', 'maze', 'lattice', 'growth', 'pattern', 'generator', 'loom', 'audio'],
    purposes: ['generative', 'geometric', 'audio_reactive', 'dual_gen_fx']
  },
  {
    id: 'LatticeLoom',
    glyph: '💠',
    label: 'Lattice Loom',
    tooltip: 'Structured Geometric Matrix Generator (Diamonds, Triangles, Cubes, Honeycombs) with Shared Geometry Sync',
    category: 'Sources',
    moduleType: 'effect:LatticeLoom',
    tags: ['geometry', 'lattice', 'matrix', 'diamond', 'rhombus', 'triangle', 'hex', 'isometric', 'tessellation', 'pattern', 'generator', 'loom'],
    purposes: ['generative', 'geometric', 'audio_reactive', 'dual_gen_fx']
  },
  {
    id: 'HyperFold',
    glyph: '🌀',
    label: 'Hyper Fold',
    tooltip: 'Infinite-Zoom Fractals, Hyperbolic Tessellations, Kaleidoscopic IFS & 3D Folding Cathedrals',
    category: 'Sources',
    moduleType: 'effect:HyperFold',
    tags: ['fractal', 'zoom', 'hyperbolic', 'tessellation', 'ifs', '3d', 'raymarch', 'voronoi', 'julia', 'kaleidoscope', 'pattern', 'generator'],
    purposes: ['generative', 'geometric', '3d_depth', 'audio_reactive', 'dual_gen_fx']
  },
  {
    id: 'PixelEcology',
    glyph: '🧬',
    label: 'Pixel Ecology',
    tooltip: '6-Species Cellular Ecosystem & Interactive 6x6 Rule-Matrix Automaton',
    category: 'Sources',
    moduleType: 'effect:PixelEcology',
    tags: ['cellular', 'automaton', 'pixel', 'ecosystem', 'species', 'rules', 'matrix', 'life', 'particles', 'pattern', 'generator'],
    purposes: ['generative', 'organic_physics', 'audio_reactive', 'dual_gen_fx']
  },
  {
    id: 'WaveTank',
    glyph: '🌊',
    label: 'Wave Tank',
    tooltip: '2D Wave-Equation Interference, Chladni Plate & Cymatics Heightfield Synthesizer',
    category: 'Sources',
    moduleType: 'effect:WaveTank',
    tags: ['wave', 'ripple', 'interference', 'chladni', 'cymatics', 'fluid', 'caustics', 'physics', 'audio', 'pattern', 'generator'],
    purposes: ['generative', 'organic_physics', 'audio_reactive', 'dual_gen_fx']
  },
  {
    id: 'TuringLab',
    glyph: '🪸',
    label: 'Turing Lab',
    tooltip: 'Multi-Scale Anisotropic Gray-Scott Reaction-Diffusion & Morphogenesis Synthesizer',
    category: 'Sources',
    moduleType: 'effect:TuringLab',
    tags: ['reaction', 'diffusion', 'gray-scott', 'turing', 'organic', 'coral', 'mitosis', 'labyrinth', 'morphogenesis', 'bio', 'pattern', 'generator'],
    purposes: ['generative', 'organic_physics', 'audio_reactive', 'dual_gen_fx']
  },
  {
    id: 'OpArtEngine',
    glyph: '🌀',
    label: 'Op-Art Engine',
    tooltip: 'Kinetic Moire Interference, Riley Ribbons & Vasarely Perceptual Optical Illusions',
    category: 'Sources',
    moduleType: 'effect:OpArtEngine',
    tags: ['op-art', 'moire', 'optical', 'illusion', 'riley', 'vasarely', 'grating', 'kinetic', 'spiral', 'hex', 'pattern', 'generator'],
    purposes: ['generative', 'geometric', 'audio_reactive', 'dual_gen_fx']
  },
  {
    id: 'TopoStream',
    glyph: '🗺️',
    label: 'Topo Stream',
    tooltip: 'Curl-Noise Vector Flow Fields, Streamlines & Topographic Contour Isolines',
    category: 'Sources',
    moduleType: 'effect:TopoStream',
    tags: ['topo', 'topographic', 'contour', 'isoline', 'flow', 'streamline', 'vector', 'curl', 'noise', 'field', 'map', 'pattern', 'generator'],
    purposes: ['generative', 'organic_physics', 'audio_reactive', 'dual_gen_fx']
  },
  {
    id: 'ParticleCloud',
    glyph: '✨',
    label: 'Particle Cloud',
    tooltip: 'WebGPU Compute High-Density Particle Engine (10k-100k glowing particles)',
    category: 'Sources',
    moduleType: 'effect:ParticleCloud',
    tags: ['particle', 'compute', 'gpu', 'cloud', 'curl', 'noise', 'sparks', 'glow', 'generator'],
    purposes: ['generative', 'organic_physics', '3d_depth']
  },

  // ─── UTILITY ─────────────────────────────────────────────────────────
  {
    id: 'ColorPalette',
    glyph: '🎨',
    label: 'Color Palette',
    tooltip: 'Multi-Color Palette & Gradient Builder (Weighted Stops & Shuffle)',
    category: 'Utility',
    moduleType: 'effect:ColorPalette',
    tags: ['color', 'palette', 'gradient', 'ramp', 'swatch', 'utility', 'shuffle'],
    purposes: ['cv_routing']
  },
  {
    id: 'LFO',
    glyph: '∿',
    label: 'LFO',
    tooltip: 'Low Frequency Oscillator Modulator',
    category: 'Utility',
    moduleType: 'modulator:LFO',
    tags: ['cv', 'oscillator', 'sine', 'saw', 'square', 'triangle', 'modulator', 'tempo', 'clock'],
    purposes: ['cv_routing']
  },
  {
    id: 'TriggerPad',
    glyph: '⦿',
    label: 'Trig Pad',
    tooltip: 'Click or MIDI Trigger Pulse Generator',
    category: 'Utility',
    moduleType: 'modulator:TriggerPad',
    tags: ['trigger', 'pad', 'pulse', 'button', 'cv', 'gate', 'manual'],
    purposes: ['cv_routing']
  },
  {
    id: 'AudioToCV',
    glyph: '⚡🔊',
    label: 'Audio CV',
    tooltip: 'Audio to Control Signal (RMS/Peak/Env/dB)',
    category: 'Utility',
    moduleType: 'effect:AudioToCV',
    tags: ['audio', 'envelope', 'rms', 'peak', 'modulation', 'gate', 'amplitude', 'cv', 'reactive'],
    purposes: ['audio_reactive', 'cv_routing']
  },
  {
    id: 'OpticalSensor',
    glyph: '🎯',
    label: 'Optical Sensor',
    tooltip: 'Webcam Motion & Chrominance Optical Sensor Channel',
    category: 'Utility',
    moduleType: 'effect:OpticalSensor',
    tags: ['sensor', 'optical', 'camera', 'webcam', 'motion', 'tripwire', 'color', 'tracking', 'cv', 'trigger', 'gate'],
    purposes: ['cv_routing']
  },
  {
    id: 'VideoMixer',
    glyph: '⧉',
    label: 'Mixer',
    tooltip: '4-Channel Video Compositor & Mixer',
    category: 'Utility',
    moduleType: 'effect:VideoMixer',
    tags: ['composite', 'mixer', 'blend', 'transition', 'crossfade', 'layer', 'multi'],
    purposes: ['cv_routing']
  },
  {
    id: 'KeyMixer',
    glyph: '✂️',
    label: 'Key Mixer',
    tooltip: 'Luma & Chroma Multi-Source Keyer',
    category: 'Utility',
    moduleType: 'effect:KeyMixer',
    tags: ['composite', 'chroma', 'luma', 'greenscreen', 'keyer', 'matte', 'mask', 'blend'],
    purposes: ['cv_routing']
  },
  {
    id: 'VideoMath',
    glyph: '⨁',
    label: 'Vid Math',
    tooltip: 'Algebraic Texture Operations (Add/Sub/Mult/Diff)',
    category: 'Utility',
    moduleType: 'effect:VideoMath',
    tags: ['math', 'blend', 'add', 'subtract', 'multiply', 'difference', 'texture', 'algebraic'],
    purposes: ['cv_routing']
  },
  {
    id: 'Spawn',
    glyph: '✨',
    label: 'Spawn',
    tooltip: 'Triggered Object Particle Emitter',
    category: 'Utility',
    moduleType: 'effect:Spawn',
    tags: ['particles', 'emitter', 'spawn', 'burst', 'physics', 'sprites', 'instances'],
    purposes: ['generative', 'organic_physics', 'cv_routing']
  },
  {
    id: 'Path',
    glyph: '🛤️',
    label: 'Path',
    tooltip: 'Trajectory & Motion Vector Generator',
    category: 'Utility',
    moduleType: 'effect:Path',
    tags: ['motion', 'trajectory', 'physics', 'orbit', 'wiggle', 'path', 'vector', 'animation'],
    purposes: ['cv_routing', 'geometric']
  },
  {
    id: 'Noise',
    glyph: '🎲',
    label: 'Noise CV',
    tooltip: 'Stochastic 1D Random Signal Generator',
    category: 'Utility',
    moduleType: 'modulator:Noise',
    tags: ['noise', 'random', 'stochastic', 'cv', 'brownian', 'pink', 'white', 'perlin'],
    purposes: ['cv_routing']
  },
  {
    id: 'MidiInput',
    glyph: '🎹',
    label: 'MIDI In',
    tooltip: 'MIDI Keyboard, Note & CC Inputs',
    category: 'Utility',
    moduleType: 'modulator:MidiInput',
    tags: ['midi', 'hardware', 'keyboard', 'controller', 'cc', 'note', 'velocity', 'pitchwheel'],
    purposes: ['cv_routing']
  },
  {
    id: 'StepSequencer',
    glyph: '🪜',
    label: 'Sequencer',
    tooltip: '16-Step Modular Control Sequencer',
    category: 'Utility',
    moduleType: 'effect:StepSequencer',
    tags: ['sequencer', 'step', 'pattern', 'cv', 'clock', 'trigger', 'melody', 'rhythm'],
    purposes: ['cv_routing']
  },
  {
    id: 'SampleAndHold',
    glyph: '◲',
    label: 'S&H',
    tooltip: 'Capture & Hold Signal/Frame on Trigger',
    category: 'Utility',
    moduleType: 'effect:SampleAndHold',
    tags: ['sample', 'hold', 'freeze', 'quantize', 'trigger', 'cv', 'stepped'],
    purposes: ['cv_routing', 'glitch_fx']
  },
  {
    id: 'LogicGate',
    glyph: '⊦',
    label: 'Logic Gate',
    tooltip: 'Boolean Signal Logic (AND/OR/XOR/NOT)',
    category: 'Utility',
    moduleType: 'effect:LogicGate',
    tags: ['logic', 'boolean', 'and', 'or', 'xor', 'compare', 'gate', 'math'],
    purposes: ['cv_routing']
  },
  {
    id: 'TriggeredGate',
    glyph: '⎍',
    label: 'Trig Gate',
    tooltip: 'Signal Gating, Windowing & Routing',
    category: 'Utility',
    moduleType: 'effect:TriggeredGate',
    tags: ['gate', 'switch', 'routing', 'pass', 'mute', 'cv', 'window'],
    purposes: ['cv_routing']
  },
  {
    id: 'SignalMath',
    glyph: '∑',
    label: 'Signal Math',
    tooltip: 'Algebraic Signal Math (A + B, A * B)',
    category: 'Utility',
    moduleType: 'effect:SignalMath',
    tags: ['math', 'add', 'multiply', 'scale', 'offset', 'cv', 'algebra'],
    purposes: ['cv_routing']
  },
  {
    id: 'Inverter',
    glyph: '⇅',
    label: 'Inverter',
    tooltip: 'Polarity Inversion & Signal Negation',
    category: 'Utility',
    moduleType: 'effect:Inverter',
    tags: ['invert', 'negative', 'flip', 'reverse', 'cv', 'polarity'],
    purposes: ['cv_routing']
  },
  {
    id: 'LumaSplit',
    glyph: '▤',
    label: 'Luma Split',
    tooltip: 'Split Texture by Luminance Bands',
    category: 'Utility',
    moduleType: 'effect:LumaSplitter',
    tags: ['luma', 'split', 'bands', 'zones', 'mask', 'isolator', 'threshold'],
    purposes: ['cv_routing']
  },
  {
    id: 'LayerOut',
    glyph: '⇥',
    label: 'Layer Out',
    tooltip: 'Send Signal / Texture to Other Layer',
    category: 'Utility',
    moduleType: 'effect:InterLayerOutput',
    tags: ['routing', 'interlayer', 'send', 'bus', 'patch', 'broadcast'],
    purposes: ['cv_routing']
  },
  {
    id: 'LayerIn',
    glyph: '⇤',
    label: 'Layer In',
    tooltip: 'Receive Signal / Texture from Other Layer',
    category: 'Utility',
    moduleType: 'effect:InterLayerInput',
    tags: ['routing', 'interlayer', 'receive', 'bus', 'patch', 'listen'],
    purposes: ['cv_routing']
  },

  // ─── EFFECTS ─────────────────────────────────────────────────────────
  {
    id: 'TextMaker',
    glyph: '📺',
    label: 'TextMaker',
    tooltip: 'Videonics-Style Analog Video Character Generator & Title Superimposer',
    category: 'Effects',
    moduleType: 'effect:TextMaker',
    tags: ['effect', 'text', 'title', 'titlemaker', 'videonics', 'character', 'generator', 'cg', 'scroll', 'crawl', 'crt', 'ntsc', 'superimpose', 'overlay', 'typography'],
    purposes: ['text_poetry', 'analog', 'dual_gen_fx']
  },
  {
    id: 'BlackoutPoetry',
    glyph: '⬛',
    label: 'Blackout',
    tooltip: 'Blackout & Entropic Erasure Poetry Synthesizer with 9 Visual Styles & Text Bank Controls',
    category: 'Effects',
    moduleType: 'effect:BlackoutPoetry',
    tags: ['effect', 'blackout', 'erasure', 'entropic', 'poetry', 'text', 'redact', 'typography', 'spoken word', 'zine'],
    purposes: ['text_poetry', 'dual_gen_fx']
  },
  {
    id: 'LumaBands',
    glyph: '🥞',
    label: 'Luma Bands',
    tooltip: 'Multi-Band Luminance Quantization & Ink Cel-Shading',
    category: 'Effects',
    moduleType: 'effect:LumaBands',
    tags: ['effect', 'luma', 'posterize', 'bands', 'color', 'cel', 'shading', 'threshold', 'contour', 'outline'],
    purposes: ['geometric']
  },    {
      id: 'GlyphMap',
      glyph: '🔤',
      label: 'Glyph Map',
      tooltip: 'ASCII Synthesis, Concrete Poetry & Typographic Cel-Shading',
      category: 'Effects',
      moduleType: 'effect:GlyphMap',
      tags: ['effect', 'glyph', 'ascii', 'text', 'matrix', 'typography', 'bands', 'cel', 'shading', 'terminal', 'poetry'],
    purposes: ['text_poetry', 'geometric']
    },

  {
    id: 'ChromaBands',
    glyph: '🎨',
    label: 'Chroma Bands',
    tooltip: 'Multi-Band Chromatic Quantization & Hue Cel-Shading',
    category: 'Effects',
    moduleType: 'effect:ChromaBands',
    tags: ['effect', 'chroma', 'hue', 'posterize', 'bands', 'color', 'cel', 'shading', 'threshold', 'contour', 'outline'],
    purposes: ['geometric']
  },
  {
    id: 'Outline',
    glyph: '✒️',
    label: 'Outline',
    tooltip: 'Contour & Edge Synthesizer (Luma/Chroma Bands, Focus Peaking, Manga DoG & Analog Derivative)',
    category: 'Effects',
    moduleType: 'effect:Outline',
    tags: ['outline', 'edge', 'contour', 'focus', 'peaking', 'manga', 'ink', 'neon', 'analog', 'differentiator', 'sobel', 'effect'],
    purposes: ['analog', 'geometric']
  },
  {
    id: 'RasterSynth',
    glyph: '📡',
    label: 'Raster Synth',
    tooltip: 'Analog Composite Video Synthesizer, Sync Manipulator, Dual VCOs & NTSC/PAL Colorizer',
    category: 'Effects',
    moduleType: 'effect:RasterSynth',
    tags: ['raster', 'composite', 'ntsc', 'pal', 'sync', 'vco', 'oscillator', 'wavefolder', 'colorburst', 'analog', 'synth', 'pattern', 'generator', 'effect'],
    purposes: ['analog', 'generative', 'audio_reactive', 'dual_gen_fx']
  },
  {
    id: 'TubeYoke',
    glyph: '🧲',
    label: 'Tube Yoke',
    tooltip: 'CRT Deflection Yoke, 3D Rutt-Etra Scan Processor, Audio Wobbulator & Magnetic Purity',
    category: 'Effects',
    moduleType: 'effect:TubeYoke',
    tags: ['crt', 'yoke', 'magnet', 'rutt', 'etra', 'scan', 'deflection', 'wobbulator', 'degauss', 'purity', 'vector', 'lissajous', 'analog', 'effect'],
    purposes: ['analog', '3d_depth', 'audio_reactive', 'dual_gen_fx']
  },
  {
    id: 'CircuitBend',
    glyph: '⚡',
    label: 'Circuit Bend',
    tooltip: 'Dirty Video Mixer, Voltage Starve, Analog Enhancer Overdrive & Glitch Bend Switches',
    category: 'Effects',
    moduleType: 'effect:CircuitBend',
    tags: ['circuit', 'bend', 'dirty', 'mixer', 'glitch', 'starve', 'voltage', 'enhancer', 'overdrive', 'smear', 'analog', 'effect'],
    purposes: ['analog', 'glitch_fx']
  },
  {
    id: 'BadAnalog',
    glyph: '📺',
    label: 'Bad Analog',
    tooltip: 'Analog Video Synthesizer, CRT & Vector Display Emulator & Glitch Engine',
    category: 'Effects',
    moduleType: 'effect:BadAnalog',
    tags: ['crt', 'vector', 'analog', 'glitch', 'vhs', 'scanlines', 'phosphor', 'tracking', 'headswitching', 'humbar', 'jitter', 'bleed', 'effect'],
    purposes: ['analog', 'glitch_fx']
  },
  {
    id: 'DataMosh',
    glyph: '📼',
    label: 'Data Mosh',
    tooltip: 'Compression Artifacts, Motion Vector Smear, Macroblock Bitrot & P-Frame Loss',
    category: 'Effects',
    moduleType: 'effect:DataMosh',
    tags: ['mosh', 'glitch', 'pframe', 'iframe', 'vector', 'compression', 'macroblock', 'smear', 'bleed', 'bitrot', 'effect'],
    purposes: ['glitch_fx', 'analog']
  },
  {
    id: 'FeedbackPro',
    glyph: '🌀',
    label: 'Feedback Pro',
    tooltip: 'Advanced Recursive Video Feedback, Luma Warps, Vortex Swirl & Analog Limiting',
    category: 'Effects',
    moduleType: 'effect:FeedbackPro',
    tags: ['feedback', 'vortex', 'swirl', 'luma', 'warp', 'dispersion', 'prism', 'softknee', 'limiter', 'recursion', 'loop', 'effect'],
    purposes: ['glitch_fx', 'analog']
  },
  {
    id: 'GrassField',
    glyph: '🌱',
    label: 'Grass Field',
    tooltip: '3D Procedural Animated Meadow & Flora Generator with Audio Normalling',
    category: 'Effects',
    moduleType: 'effect:GrassField',
    tags: ['growth', 'grass', 'flora', 'meadow', 'procedural', '3d', 'tufts', 'field', 'generator', 'effect'],
    purposes: ['generative', 'organic_physics', '3d_depth', 'audio_reactive']
  },
  {
    id: 'Arabesque',
    glyph: '❦',
    label: 'Arabesque',
    tooltip: 'Contiguous Audio-Reactive Filigree & Scrollwork Generator with Seed-Chase Unraveling',
    category: 'Effects',
    moduleType: 'effect:Arabesque',
    tags: ['arabesque', 'filigree', 'scrollwork', 'paisley', 'pinstripe', 'vines', 'growth', 'procedural', 'generator', 'effect'],
    purposes: ['generative', 'organic_physics', 'geometric', 'audio_reactive']
  },
  {
    id: 'Transform2D',
    glyph: '✥',
    label: 'Transform',
    tooltip: '2D Position, Rotation, Scale & Anchor',
    category: 'Effects',
    moduleType: 'effect:Transform2D',
    tags: ['transform', 'move', 'rotate', 'scale', 'position', 'zoom', 'spatial'],
    purposes: ['geometric', 'cv_routing']
  },
  {
    id: 'ColorAdjust',
    glyph: '🎨',
    label: 'Color',
    tooltip: 'Hue, Saturation, Brightness & Contrast',
    category: 'Effects',
    moduleType: 'effect:ColorAdjust',
    tags: ['color', 'hue', 'saturation', 'brightness', 'contrast', 'grade', 'tint'],
    purposes: ['cv_routing']
  },
  {
    id: 'LumaKey',
    glyph: '◐',
    label: 'Luma Key',
    tooltip: 'Luminance Threshold Keyer & Alpha Cutout',
    category: 'Effects',
    moduleType: 'effect:LumaKey',
    tags: ['luma', 'key', 'mask', 'threshold', 'alpha', 'cutout', 'matte'],
    purposes: ['cv_routing']
  },
  {
    id: 'ColorRGB',
    glyph: 'RGB_STRIPES',
    label: 'RGB Split',
    tooltip: 'RGB Channel Split, Shift & Generation',
    category: 'Effects',
    moduleType: 'effect:ColorRGB',
    tags: ['rgb', 'chromatic', 'aberration', 'split', 'channels', 'glitch', 'prism'],
    purposes: ['glitch_fx', 'analog']
  },
  {
    id: 'SimpleFeedback',
    glyph: '🔄',
    label: 'Feedback',
    tooltip: 'Recursive Texture Frame Feedback Loop',
    category: 'Effects',
    moduleType: 'effect:SimpleFeedback',
    tags: ['feedback', 'trails', 'echo', 'delay', 'recursive', 'ghosting', 'hall-of-mirrors'],
    purposes: ['glitch_fx', 'analog']
  },
  {
    id: 'UVDisplace',
    glyph: '🌊',
    label: 'Displace',
    tooltip: 'Coordinate Domain Displacement Warp',
    category: 'Effects',
    moduleType: 'effect:UVDisplace',
    tags: ['warp', 'displacement', 'distortion', 'refraction', 'liquid', 'map', 'texture'],
    purposes: ['glitch_fx', 'organic_physics']
  },
  {
    id: 'Pattern',
    glyph: '▦',
    label: 'Pattern',
    tooltip: 'Tiling, Radial Repeats & Jitter Layout',
    category: 'Effects',
    moduleType: 'effect:Pattern',
    tags: ['pattern', 'tiling', 'repeat', 'grid', 'radial', 'kaleidoscope', 'mirror', 'jitter'],
    purposes: ['geometric']
  },
  {
    id: 'Kaleidoscope',
    glyph: '✺',
    label: 'Kaleido',
    tooltip: 'Radial Reflections & Symmetry',
    category: 'Effects',
    moduleType: 'effect:Kaleidoscope',
    tags: ['kaleidoscope', 'radial', 'symmetry', 'mirror', 'mandala', 'reflections', 'geometry'],
    purposes: ['geometric']
  },
  {
    id: 'AlphaAdjust',
    glyph: 'α',
    label: 'Alpha',
    tooltip: 'Opacity, Bypass & Matte Gain Control',
    category: 'Effects',
    moduleType: 'effect:AlphaAdjust',
    tags: ['alpha', 'opacity', 'transparency', 'fade', 'gain', 'mask'],
    purposes: ['cv_routing']
  },
  {
    id: 'PixelProcessor',
    glyph: '👾',
    label: 'Pixel Proc',
    tooltip: 'Stylized Visual Processing (Posterize/Edge/Dither)',
    category: 'Effects',
    moduleType: 'effect:PixelProcessor',
    tags: ['pixel', 'posterize', 'edge', 'sobel', 'dither', 'retro', 'glitch', 'quantize'],
    purposes: ['glitch_fx', 'geometric']
  },

  // ─── AUDIO ───────────────────────────────────────────────────────────
  {
    id: 'AudioInput',
    glyph: '🎤',
    label: 'Audio In',
    tooltip: 'Live Microphone / Interface Audio Input',
    category: 'Audio',
    moduleType: 'source:AudioInput',
    tags: ['microphone', 'audio', 'live', 'input', 'sound', 'hardware'],
    purposes: ['audio_reactive', 'cv_routing']
  },
  {
    id: 'AudioFile',
    glyph: '🎵',
    label: 'Audio File',
    tooltip: 'Local Audio File Player (MP3/WAV)',
    category: 'Audio',
    moduleType: 'source:AudioFile',
    tags: ['audio', 'file', 'music', 'playback', 'sound', 'track', 'stem'],
    purposes: ['audio_reactive', 'cv_routing']
  },
  {
    id: 'SystemAudio',
    glyph: '🔊',
    label: 'Sys Audio',
    tooltip: 'Desktop System Audio Loopback Capture',
    category: 'Audio',
    moduleType: 'source:SystemAudio',
    tags: ['system', 'loopback', 'audio', 'capture', 'sound', 'desktop'],
    purposes: ['audio_reactive', 'cv_routing']
  },
  {
    id: 'AudioSource',
    glyph: '📻',
    label: 'Audio Bus',
    tooltip: 'Global Audio Bus Receiver',
    category: 'Audio',
    moduleType: 'effect:AudioSource',
    tags: ['bus', 'audio', 'receiver', 'patch', 'signal', 'routing'],
    purposes: ['audio_reactive', 'cv_routing']
  },
  {
    id: 'Oscilloscope',
    glyph: '〰️',
    label: 'Scope',
    tooltip: 'Real-time Audio Signal Waveform Scope',
    category: 'Audio',
    moduleType: 'effect:Oscilloscope',
    tags: ['scope', 'waveform', 'visualizer', 'oscilloscope', 'metering', 'reactive'],
    purposes: ['audio_reactive', 'analog']
  },
  {
    id: 'SpectralSplit',
    glyph: '📊',
    label: 'Spectral',
    tooltip: '5-Band Frequency Analysis (Sub, Bass, Mid, Hi)',
    category: 'Audio',
    moduleType: 'effect:SpectralSplitter',
    tags: ['fft', 'spectral', 'bands', 'equalizer', 'frequency', 'metering', 'bass', 'reactive'],
    purposes: ['audio_reactive', 'cv_routing']
  },
  {
    id: 'WaterfallSpectrogram',
    glyph: '🏔️',
    label: 'Waterfall 3D',
    tooltip: '3D Waterfall Spectrogram with Tilt & Palette Topography',
    category: 'Audio',
    moduleType: 'effect:WaterfallSpectrogram',
    tags: ['fft', 'waterfall', 'spectrogram', '3d', 'terrain', 'topography', 'visualizer', 'audio'],
    purposes: ['audio_reactive', '3d_depth']
  },
  {
    id: 'AudioUtility',
    glyph: '🎛️',
    label: 'Audio Util',
    tooltip: 'Audio Side-chain Processor (Filter/Comp/Env)',
    category: 'Audio',
    moduleType: 'effect:AudioTransformer',
    tags: ['filter', 'compressor', 'envelope', 'sidechain', 'utility', 'dsp', 'dynamics'],
    purposes: ['audio_reactive', 'cv_routing']
  },
  {
    id: 'AudioModulator',
    glyph: '🧬',
    label: 'Modulator',
    tooltip: 'Harmonic Sculptor (Ring Mod / Octave Bank)',
    category: 'Audio',
    moduleType: 'effect:AudioModulator',
    tags: ['ringmod', 'harmonics', 'octave', 'modulator', 'dsp', 'timbre'],
    purposes: ['audio_reactive', 'cv_routing']
  },
  {
    id: 'AudioGate',
    glyph: '🎚️',
    label: 'Audio Gate',
    tooltip: 'Adjustable Threshold Dynamics Noise Gate',
    category: 'Audio',
    moduleType: 'effect:AudioGate',
    tags: ['gate', 'threshold', 'dynamics', 'noise', 'audio', 'mute'],
    purposes: ['audio_reactive', 'cv_routing']
  },
  {
    id: 'SpeechEnvelopeTracker',
    glyph: '🗣️📈',
    label: 'Vocal Env',
    tooltip: 'Speech Envelope Tracker (Loudness & Syllables)',
    category: 'Audio',
    moduleType: 'effect:SpeechEnvelopeTracker',
    tags: ['vocal', 'speech', 'envelope', 'loudness', 'transients', 'syllables', 'voice'],
    purposes: ['audio_reactive', 'text_poetry', 'cv_routing']
  },
  {
    id: 'VocalPitchTracker',
    glyph: '🗣️🎼',
    label: 'Vocal Pitch',
    tooltip: 'YIN Fundamental Pitch Tracker & MIDI Note F0',
    category: 'Audio',
    moduleType: 'effect:VocalPitchTracker',
    tags: ['pitch', 'vocal', 'yin', 'f0', 'note', 'frequency', 'tuner', 'voice'],
    purposes: ['audio_reactive', 'text_poetry', 'cv_routing']
  },
  {
    id: 'VowelFormantTracker',
    glyph: '🗣️🎨',
    label: 'Vocal Vowel',
    tooltip: '2D Formant Tracker (F1/F2 Vowel Plane)',
    category: 'Audio',
    moduleType: 'effect:VowelFormantTracker',
    tags: ['vowel', 'formant', 'f1', 'f2', 'vocal', 'phoneme', 'voice', 'coordinates'],
    purposes: ['audio_reactive', 'text_poetry', 'cv_routing']
  },
  {
    id: 'SpokenWordVisualizer',
    glyph: '🗣️💎',
    label: 'Vocal Console',
    tooltip: 'Master Speech Bay with 17 Analytical Outputs',
    category: 'Audio',
    moduleType: 'effect:SpokenWordVisualizer',
    tags: ['vocal', 'console', 'bay', 'routing', 'speech', 'multitrack', 'voice'],
    purposes: ['audio_reactive', 'text_poetry', 'cv_routing']
  },
  {
    id: 'PoetrySequencer',
    glyph: '📜',
    label: 'Poetry Seq',
    tooltip: 'Cadence-Stepped Poetry Sequencer (Syllables & Caesura Pauses synced with Text Bank)',
    category: 'Audio',
    moduleType: 'effect:PoetrySequencer',
    tags: ['poetry', 'cadence', 'speech', 'syllable', 'caesura', 'sequencer', 'text', 'spoken word', 'voice'],
    purposes: ['audio_reactive', 'text_poetry', 'cv_routing']
  }
];

export interface CategoryBankConfig {
  order: string[]; // list of module IDs
  sort: 'custom' | 'az';
  collapsed?: boolean;
}

export type BankConfig = Record<CategoryType, CategoryBankConfig>;

export const DEFAULT_BANK_CONFIG: BankConfig = {
  Sources: {
    order: ['VideoFile', 'Webcam', 'ShapeGen', 'NoiseSource', 'CanvasBackground', 'ParticleCloud'],
    sort: 'custom',
    collapsed: false
  },
  Utility: {
    order: ['ColorPalette', 'LFO', 'TriggerPad', 'VideoMixer', 'AudioToCV', 'Path'],
    sort: 'custom',
    collapsed: false
  },
  Effects: {
    order: ['GrassField', 'Arabesque', 'Transform2D', 'ColorAdjust', 'SimpleFeedback', 'UVDisplace', 'Pattern', 'LumaKey'],
    sort: 'custom',
    collapsed: false
  },
  Audio: {
    order: ['AudioInput', 'SpectralSplit', 'WaterfallSpectrogram', 'VocalPitchTracker'],
    sort: 'custom',
    collapsed: false
  }
};

export const BANK_CONFIG_STORAGE_KEY = 'terp_bank_config';

export function loadBankConfig(): BankConfig {
  try {
    const raw = localStorage.getItem(BANK_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Ensure all 4 categories exist
      const config: BankConfig = { ...DEFAULT_BANK_CONFIG };
      for (const cat of CATEGORIES) {
        if (parsed[cat] && Array.isArray(parsed[cat].order)) {
          config[cat] = {
            order: parsed[cat].order.filter((id: string) => ALL_MODULES.some(m => m.id === id)),
            sort: parsed[cat].sort === 'az' ? 'az' : 'custom',
            collapsed: !!parsed[cat].collapsed
          };
        }
      }
      return config;
    }
  } catch (err) {
    console.warn('[moduleRegistry] Failed to parse bank config from localStorage:', err);
  }
  return JSON.parse(JSON.stringify(DEFAULT_BANK_CONFIG));
}

export function saveBankConfig(config: BankConfig): void {
  try {
    localStorage.setItem(BANK_CONFIG_STORAGE_KEY, JSON.stringify(config));
    window.dispatchEvent(new CustomEvent('terp_bank_config_updated'));
  } catch (err) {
    console.warn('[moduleRegistry] Failed to save bank config:', err);
  }
}

export interface ModuleFilterOptions {
  query?: string;
  category?: CategoryType | 'All';
  purposeTags?: PurposeTagId[];
  matchMode?: 'any' | 'all';
}

const PURPOSE_LABEL_MAP = new Map<PurposeTagId, string>(
  PURPOSE_TAGS.map(p => [p.id, `${p.label.toLowerCase()} ${p.shortLabel.toLowerCase()}`])
);

export function filterModules(modules: ModuleEntry[], opts: ModuleFilterOptions = {}): ModuleEntry[] {
  const { query = '', category = 'All', purposeTags = [], matchMode = 'any' } = opts;
  const q = query.trim().toLowerCase();

  return modules.filter(mod => {
    if (category && category !== 'All' && mod.category !== category) {
      return false;
    }

    const modPurposes = mod.purposes ?? [];
    if (purposeTags.length > 0) {
      const matched = matchMode === 'all'
        ? purposeTags.every(tag => modPurposes.includes(tag))
        : purposeTags.some(tag => modPurposes.includes(tag));
      if (!matched) return false;
    }

    if (!q) return true;
    if (mod.label.toLowerCase().includes(q) || mod.id.toLowerCase().includes(q)) return true;
    if (mod.tooltip.toLowerCase().includes(q)) return true;
    if (mod.tags.some(t => t.toLowerCase().includes(q))) return true;
    if (modPurposes.some(pid => (PURPOSE_LABEL_MAP.get(pid) || '').includes(q))) return true;
    return false;
  });
}

export function getPurposeTagCounts(modules: ModuleEntry[]): Record<PurposeTagId, number> {
  const counts: Record<PurposeTagId, number> = {
    analog: 0,
    audio_reactive: 0,
    generative: 0,
    geometric: 0,
    organic_physics: 0,
    '3d_depth': 0,
    text_poetry: 0,
    glitch_fx: 0,
    dual_gen_fx: 0,
    cv_routing: 0,
  };
  for (const mod of modules) {
    for (const pid of mod.purposes ?? []) {
      if (pid in counts) counts[pid] += 1;
    }
  }
  return counts;
}
