import type { TuringLabPreset } from '../../state/types';

export const TURING_SIM_W = 320;
export const TURING_SIM_H = 180;

export const TURING_LAB_PRESETS: Record<
  TuringLabPreset,
  { feedRate: number; killRate: number; diffA: number; diffB: number }
> = {
  coral_growth:  { feedRate: 0.0545, killRate: 0.0620, diffA: 1.0, diffB: 0.42 },
  mitosis:       { feedRate: 0.0367, killRate: 0.0649, diffA: 1.0, diffB: 0.40 },
  labyrinth:     { feedRate: 0.0290, killRate: 0.0570, diffA: 1.0, diffB: 0.45 },
  leopard_spots: { feedRate: 0.0350, killRate: 0.0650, diffA: 1.0, diffB: 0.38 },
  soliton_worms: { feedRate: 0.0580, killRate: 0.0650, diffA: 1.0, diffB: 0.42 },
  chaos_waves:   { feedRate: 0.0260, killRate: 0.0510, diffA: 1.0, diffB: 0.44 },
};

// WGSL Shaders for TuringLab:
// 1. TuringLabSimWGSL: Multi-scale anisotropic Gray-Scott PDE solver (rgba16float, 320x180)
// 2. TuringLabRenderWGSL: Smooth contour, bio-relief, neon-vein & video-morph visualizer

export const TuringLabSimWGSL = /* wgsl */ `
struct TuringUniforms {
  chem: vec4<f32>,         // feedRate, killRate, diffA, diffB
  tensor: vec4<f32>,       // anisotropy, flowAngleRad, dualScale, dtStep
  ctrl: vec4<f32>,         // initFlag(0/1), seedPattern(0..3), seedPulse(0..1), renderMode(0..4)
  look: vec4<f32>,         // relief, paletteShift, contrast, bgOpacity
  bg: vec4<f32>,           // bgColor.rgb, timeSec
  vid: vec4<f32>,          // videoMode(0..3), hasVideo(0/1), videoMix, simW
  res: vec4<f32>,          // simH, hasPalette(0/1), paletteCount, pad0
  paletteColors: array<vec4<f32>, 8>,
  extra: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: TuringUniforms;
@group(0) @binding(1) var prevTex: texture_2d<f32>;
@group(0) @binding(2) var videoTex: texture_2d<f32>;
@group(0) @binding(3) var videoSampler: sampler;

struct VertexOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VertexOut {
  var pos = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  var out: VertexOut;
  out.pos = vec4<f32>(pos[vid], 0.0, 1.0);
  out.uv = pos[vid] * vec2<f32>(0.5, -0.5) + 0.5;
  return out;
}

fn hash21(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn wrapCoord(c: vec2<i32>, sz: vec2<i32>) -> vec2<i32> {
  return vec2<i32>((c.x + sz.x) % sz.x, (c.y + sz.y) % sz.y);
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
  let uv = clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0));
  let sz = vec2<i32>(i32(u.vid.w), i32(u.res.x));
  let coord = clamp(vec2<i32>(uv * vec2<f32>(sz)), vec2<i32>(0), sz - vec2<i32>(1));
  let aspect = f32(sz.x) / max(1.0, f32(sz.y));
  let vidSample = textureSampleLevel(videoTex, videoSampler, uv, 0.0);
  let vidLuma = dot(vidSample.rgb, vec3<f32>(0.299, 0.587, 0.114));

  // GPU-side initialization / reseed pass
  if (u.ctrl.x > 0.5) {
    let pat = i32(round(u.ctrl.y));
    let p = (uv - 0.5) * vec2<f32>(aspect, 1.0);
    var seedB = 0.0;
    if (pat == 0) {
      // center_ring + 4 satellite dots
      let r = length(p);
      if (abs(r - 0.14) < 0.035 || length(p - vec2<f32>(0.38, 0.2)) < 0.03 || length(p + vec2<f32>(0.38, 0.2)) < 0.03) {
        seedB = 0.85;
      }
    } else if (pat == 1) {
      // scatter
      let cell = floor(uv * vec2<f32>(24.0, 14.0));
      let rnd = hash21(cell + vec2<f32>(u.bg.w * 0.1));
      if (rnd > 0.82 && length(fract(uv * vec2<f32>(24.0, 14.0)) - 0.5) < 0.34) {
        seedB = 0.85;
      }
    } else if (pat == 2) {
      // grid
      let g = fract(uv * vec2<f32>(10.0, 6.0)) - 0.5;
      if (length(g) < 0.18) {
        seedB = 0.85;
      }
    } else {
      // cross
      if (abs(p.x) < 0.025 || abs(p.y) < 0.025) {
        seedB = 0.85;
      }
    }
    return vec4<f32>(1.0 - seedB * 0.5, seedB, seedB, 1.0);
  }

  let cur = textureLoad(prevTex, coord, 0).xy;
  let a = cur.x;
  var b = cur.y;

  // Anisotropic + dual-scale Laplacian
  let aniso = clamp(u.tensor.x, 0.0, 0.95);
  let flowA = u.tensor.y;
  let flowDir = vec2<f32>(cos(flowA), sin(flowA));

  // Standard 9-point isotropic weights with directional tensor bias
  let sL = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(-1, 0), sz), 0).xy;
  let sR = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(1, 0), sz), 0).xy;
  let sU = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(0, -1), sz), 0).xy;
  let sD = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(0, 1), sz), 0).xy;

  let sUL = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(-1, -1), sz), 0).xy;
  let sUR = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(1, -1), sz), 0).xy;
  let sDL = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(-1, 1), sz), 0).xy;
  let sDR = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(1, 1), sz), 0).xy;

  let wx = 0.2 * (1.0 + aniso * (flowDir.x * flowDir.x - 0.5) * 1.4);
  let wy = 0.2 * (1.0 + aniso * (flowDir.y * flowDir.y - 0.5) * 1.4);
  let wd = 0.05;
  let wSum = 2.0 * (wx + wy) + 4.0 * wd;

  let lapFine = (sL + sR) * wx + (sU + sD) * wy + (sUL + sUR + sDL + sDR) * wd - cur * wSum;

  var lap = lapFine;
  let dual = clamp(u.tensor.z, 0.0, 1.0);
  if (dual > 0.01) {
    let mL = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(-2, 0), sz), 0).xy;
    let mR = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(2, 0), sz), 0).xy;
    let mU = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(0, -2), sz), 0).xy;
    let mD = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(0, 2), sz), 0).xy;
    let lapMacro = (mL + mR + mU + mD) * 0.25 - cur;
    lap = mix(lapFine, lapMacro, dual * 0.45);
  }

  var f = u.chem.x;
  var k = u.chem.y;
  let dA = u.chem.z;
  let dB = u.chem.w;
  let dt = u.tensor.w;

  let vidMode = i32(round(u.vid.x));
  let hasVid = u.vid.y > 0.5;
  if (hasVid) {
    if (vidMode == 1) {
      // nutrient_seed: bright regions gently seed B
      b = max(b, smoothstep(0.45, 0.88, vidLuma) * u.vid.z * 0.55);
    } else if (vidMode == 2) {
      // edge_guide: luminance modulates f and k spatially
      f = clamp(f + (vidLuma - 0.5) * 0.024 * u.vid.z, 0.008, 0.11);
      k = clamp(k - (vidLuma - 0.5) * 0.012 * u.vid.z, 0.025, 0.085);
    }
  }

  // Triggered seed droplets
  if (u.ctrl.z > 0.02) {
    let cell = floor(uv * vec2<f32>(18.0, 10.0));
    let rnd = hash21(cell + vec2<f32>(floor(u.bg.w * 20.0)));
    if (rnd > 0.84 && length(fract(uv * vec2<f32>(18.0, 10.0)) - 0.5) < 0.3) {
      b = max(b, 0.78 * u.ctrl.z);
    }
  }

  let abb = a * b * b;
  let aNext = clamp(a + (dA * lap.x - abb + f * (1.0 - a)) * dt, 0.0, 1.0);
  let bNext = clamp(b + (dB * lap.y + abb - (k + f) * b) * dt, 0.0, 1.0);

  return vec4<f32>(aNext, bNext, mix(cur.y, bNext, 0.2), 1.0);
}
`;

export const TuringLabRenderWGSL = /* wgsl */ `
struct TuringUniforms {
  chem: vec4<f32>,
  tensor: vec4<f32>,
  ctrl: vec4<f32>,         // initFlag, seedPattern, seedPulse, renderMode(0..4)
  look: vec4<f32>,         // relief, paletteShift, contrast, bgOpacity
  bg: vec4<f32>,           // bgColor.rgb, timeSec
  vid: vec4<f32>,          // videoMode(0..3), hasVideo(0/1), videoMix, simW
  res: vec4<f32>,          // simH, hasPalette(0/1), paletteCount, pad0
  paletteColors: array<vec4<f32>, 8>,
  extra: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: TuringUniforms;
@group(0) @binding(1) var turingTex: texture_2d<f32>;
@group(0) @binding(2) var videoTex: texture_2d<f32>;
@group(0) @binding(3) var videoSampler: sampler;

struct VertexOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct FragOut {
  @location(0) color: vec4<f32>,
  @location(1) matte: vec4<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VertexOut {
  var pos = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  var out: VertexOut;
  out.pos = vec4<f32>(pos[vid], 0.0, 1.0);
  out.uv = pos[vid] * vec2<f32>(0.5, -0.5) + 0.5;
  return out;
}

fn sampleTuringBilinear(uv: vec2<f32>) -> vec4<f32> {
  let sz = vec2<i32>(i32(u.vid.w), i32(u.res.x));
  let maxC = sz - vec2<i32>(1);
  let fCoord = clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)) * vec2<f32>(sz) - vec2<f32>(0.5);
  let i0 = vec2<i32>(floor(fCoord));
  let f = clamp(fCoord - vec2<f32>(i0), vec2<f32>(0.0), vec2<f32>(1.0));

  let s00 = textureLoad(turingTex, clamp(i0, vec2<i32>(0), maxC), 0);
  let s10 = textureLoad(turingTex, clamp(i0 + vec2<i32>(1, 0), vec2<i32>(0), maxC), 0);
  let s01 = textureLoad(turingTex, clamp(i0 + vec2<i32>(0, 1), vec2<i32>(0), maxC), 0);
  let s11 = textureLoad(turingTex, clamp(i0 + vec2<i32>(1, 1), vec2<i32>(0), maxC), 0);

  return mix(mix(s00, s10, f.x), mix(s01, s11, f.x), f.y);
}

fn samplePalette(t: f32) -> vec3<f32> {
  let count = u.res.z;
  if (u.res.y < 0.5 || count < 1.0) {
    // Organic bioluminescent coral/teal/magenta cosine palette
    let a = vec3<f32>(0.48, 0.45, 0.52);
    let b = vec3<f32>(0.45, 0.44, 0.44);
    let c = vec3<f32>(1.0, 1.0, 1.0);
    let d = vec3<f32>(0.15, 0.45, 0.72);
    return clamp(a + b * cos(6.28318 * (c * t + d)), vec3<f32>(0.0), vec3<f32>(1.0));
  }
  let idxF = fract(t) * max(1.0, count - 1.0);
  let i0 = clamp(i32(floor(idxF)), 0, 7);
  let i1 = clamp(i0 + 1, 0, min(7, max(0, i32(count) - 1)));
  let f = fract(idxF);
  return mix(u.paletteColors[i0].rgb, u.paletteColors[i1].rgb, f);
}

@fragment
fn fs_main(in: VertexOut) -> FragOut {
  let uv = clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0));
  let eps = vec2<f32>(1.0 / u.vid.w, 1.0 / u.res.x);

  let sC = sampleTuringBilinear(uv);
  let sL = sampleTuringBilinear(uv - vec2<f32>(eps.x, 0.0)).y;
  let sR = sampleTuringBilinear(uv + vec2<f32>(eps.x, 0.0)).y;
  let sU = sampleTuringBilinear(uv - vec2<f32>(0.0, eps.y)).y;
  let sD = sampleTuringBilinear(uv + vec2<f32>(0.0, eps.y)).y;

  let bVal = sC.y;
  let aVal = sC.x;
  let dx = (sR - sL) * 4.5;
  let dy = (sD - sU) * 4.5;
  let gradMag = length(vec2<f32>(dx, dy));
  let normal = normalize(vec3<f32>(-dx, -dy, 1.0));
  let lightDir = normalize(vec3<f32>(0.45, -0.55, 0.72));
  let diffLight = max(0.25, dot(normal, lightDir));
  let spec = pow(max(0.0, dot(reflect(-lightDir, normal), vec3<f32>(0.0, 0.0, 1.0))), 18.0);

  let rMode = i32(round(u.ctrl.w));
  let relief = u.look.x;
  let shift = u.look.y;
  let contrast = u.look.z;
  let bgOp = u.look.w;

  let vidSample = textureSampleLevel(videoTex, videoSampler, uv, 0.0);
  let vidMode = i32(round(u.vid.x));
  let hasVid = u.vid.y > 0.5;

  let morphMask = clamp((bVal - 0.12) * 3.2, 0.0, 1.0);
  var col = samplePalette(fract(bVal * 1.45 + shift));

  if (rMode == 0) {
    // bio_shaded
    col *= mix(1.0, diffLight, relief);
    col += vec3<f32>(spec * 0.45 * relief);
  } else if (rMode == 1) {
    // contour_ink
    let ink = smoothstep(0.18, 0.34, bVal);
    let outline = clamp(gradMag * 1.6, 0.0, 1.0);
    let fgCol = samplePalette(fract(shift + 0.25));
    col = mix(u.bg.rgb, fgCol, ink) + vec3<f32>(outline * 0.35);
  } else if (rMode == 2) {
    // gradient_map
    col = samplePalette(fract((aVal - bVal) * 0.65 + shift));
    col *= mix(1.0, diffLight, relief * 0.6);
  } else if (rMode == 3) {
    // neon_veins
    let vein = exp(-abs(bVal - 0.26) * 18.0) + clamp(gradMag * 1.4, 0.0, 1.0);
    col = samplePalette(fract(bVal * 2.0 + shift)) * vein * 1.35;
  } else {
    // video_morph
    if (hasVid) {
      col = mix(col, vidSample.rgb * (0.4 + bVal * 1.8), 0.75);
    }
    col *= mix(1.0, diffLight, relief * 0.7);
  }

  col = clamp((col - 0.5) * contrast + 0.5, vec3<f32>(0.0), vec3<f32>(1.0));

  var finalRgb = mix(u.bg.rgb, col, max(morphMask, bgOp));
  var finalAlpha = clamp(mix(morphMask, 1.0, bgOp), 0.0, 1.0);

  if (hasVid && vidMode == 3) {
    // composite over video
    finalRgb = mix(vidSample.rgb, col, morphMask * u.vid.z);
    finalAlpha = max(finalAlpha, vidSample.a * u.vid.z);
  }

  let luma = dot(finalRgb, vec3<f32>(0.299, 0.587, 0.114));
  var out: FragOut;
  out.color = vec4<f32>(finalRgb, finalAlpha);
  out.matte = vec4<f32>(vec3<f32>(luma * finalAlpha), finalAlpha);
  return out;
}
`;
