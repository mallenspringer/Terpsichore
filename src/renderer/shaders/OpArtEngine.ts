export const OpArtEngineWGSL = /* wgsl */ `
struct OpArtUniforms {
  res: vec4<f32>,       // width, height, aspect, time
  grating: vec4<f32>,   // frequency, freqRatio, angleRad, angleDeltaRad
  wave: vec4<f32>,      // dutyCycle, edgeSoftness, warpAmount, warpFreq
  motion: vec4<f32>,    // phase, mode, combineOp, colorScheme
  videoCtrl: vec4<f32>, // videoMode, videoMix, hasVideo, invertFlag
  audioCtrl: vec4<f32>, // audioEnv, bgOpacity, hasPalette, stepOffset
  colorA: vec4<f32>,
  colorB: vec4<f32>,
  accent: vec4<f32>,
  palette0: vec4<f32>,
  palette1: vec4<f32>,
  palette2: vec4<f32>,
  palette3: vec4<f32>,
  palette4: vec4<f32>,
  pad0: vec4<f32>,
  pad1: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: OpArtUniforms;
@group(0) @binding(1) var videoTex: texture_2d<f32>;
@group(0) @binding(2) var texSampler: sampler;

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
  var positions = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  let p = positions[vid];
  var out: VertexOut;
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 1.0 - (p.y * 0.5 + 0.5));
  return out;
}

fn rot2(p: vec2<f32>, a: f32) -> vec2<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec2<f32>(p.x * c - p.y * s, p.x * s + p.y * c);
}

fn pulseWave(coord: f32, duty: f32, softness: f32) -> f32 {
  let f = fract(coord);
  let d = clamp(duty, 0.04, 0.96);
  let w = max(fwidth(coord) * 1.15, max(0.002, softness * 0.45));
  let rise = smoothstep(0.0, w, f) * (1.0 - smoothstep(1.0 - w, 1.0, f));
  let fall = 1.0 - smoothstep(d - w, d + w, f);
  return clamp(rise * fall, 0.0, 1.0);
}

fn combineSignals(a: f32, b: f32, op: u32) -> f32 {
  if (op == 0u) {
    // Soft XOR
    return a + b - 2.0 * a * b;
  } else if (op == 1u) {
    // Multiply
    return a * b;
  } else if (op == 2u) {
    // Difference
    return abs(a - b);
  } else if (op == 3u) {
    // Add (clamped)
    return clamp((a + b) * 0.65, 0.0, 1.0);
  }
  // Min
  return min(a, b);
}

fn samplePalette5(t: f32) -> vec3<f32> {
  let x = clamp(t, 0.0, 1.0) * 4.0;
  let idx = u32(floor(x));
  let frac = fract(x);
  var c0 = u.palette0.rgb;
  var c1 = u.palette1.rgb;
  if (idx == 1u) {
    c0 = u.palette1.rgb;
    c1 = u.palette2.rgb;
  } else if (idx == 2u) {
    c0 = u.palette2.rgb;
    c1 = u.palette3.rgb;
  } else if (idx >= 3u) {
    c0 = u.palette3.rgb;
    c1 = u.palette4.rgb;
  }
  return mix(c0, c1, frac);
}

@fragment
fn fs_main(in: VertexOut) -> FragOut {
  let aspect = max(0.1, u.res.z);
  var p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);

  let freq = max(1.0, u.grating.x);
  let freqRatio = max(0.2, u.grating.y);
  let angle1 = u.grating.z;
  let angle2 = u.grating.z + u.grating.w;

  var duty = u.wave.x;
  let softness = u.wave.y;
  var warpAmt = u.wave.z;
  let warpFreq = u.wave.w;

  var phase = u.motion.x + u.audioCtrl.w;
  let modeId = u32(round(u.motion.y));
  let opId = u32(round(u.motion.z));
  let schemeId = u32(round(u.motion.w));

  let videoMode = u32(round(u.videoCtrl.x));
  let videoMix = u.videoCtrl.y;
  let hasVideo = u.videoCtrl.z > 0.5;
  let invertOut = u.videoCtrl.w > 0.5;

  var vidInvert = 0.0;
  if (hasVideo && videoMode > 0u) {
    let vidSample = textureSampleLevel(videoTex, texSampler, in.uv, 0.0);
    let luma = dot(vidSample.rgb, vec3<f32>(0.299, 0.587, 0.114));
    if (videoMode == 1u) {
      // Phase mod
      phase = phase + (luma - 0.5) * 3.0 * videoMix;
    } else if (videoMode == 2u) {
      // Warp field
      let dx = (vidSample.r - 0.5) * 0.25 * videoMix;
      let dy = (vidSample.g - 0.5) * 0.25 * videoMix;
      p = p + vec2<f32>(dx, dy);
    } else if (videoMode == 3u) {
      // Luma duty
      duty = clamp(mix(duty, 0.12 + luma * 0.76, videoMix), 0.06, 0.94);
    } else if (videoMode == 4u) {
      // Invert mask
      vidInvert = step(0.5, luma) * videoMix;
    }
  }

  var val = 0.0;
  var secondary = 0.0;

  if (modeId == 0u) {
    // 0: Moire Linear
    let q1 = rot2(p, angle1);
    let q2 = rot2(p, angle2);
    let w1 = sin(q1.y * warpFreq * 3.14159 + phase * 1.3) * warpAmt * 0.35;
    let w2 = cos(q2.y * warpFreq * 3.14159 - phase * 1.1) * warpAmt * 0.35;
    let g1 = pulseWave(q1.x * freq + w1 + phase * 0.5, duty, softness);
    let g2 = pulseWave(q2.x * freq * freqRatio + w2 - phase * 0.35, duty, softness);
    val = combineSignals(g1, g2, opId);
    secondary = abs(g1 - g2);
  } else if (modeId == 1u) {
    // 1: Moire Radial
    let offset = vec2<f32>(cos(angle2), sin(angle2)) * (0.12 + 0.18 * warpAmt);
    let c1 = vec2<f32>(cos(phase * 0.4), sin(phase * 0.3)) * 0.04 * warpAmt;
    let r1 = length(p - c1) * freq;
    let r2 = length(p - offset) * freq * freqRatio;
    let g1 = pulseWave(r1 - phase * 0.6, duty, softness);
    let g2 = pulseWave(r2 - phase * 0.45, duty, softness);
    val = combineSignals(g1, g2, opId);
    secondary = 0.5 + 0.5 * sin((r1 - r2) * 3.14159);
  } else if (modeId == 2u) {
    // 2: Riley Ribbons (undulating phase-shifted op-art bands)
    let q = rot2(p, angle1);
    let bandIdx = floor(q.y * max(2.0, warpFreq * 2.0));
    let bandSign = select(-1.0, 1.0, (i32(bandIdx) & 1) == 0);
    let waveDisp = sin(q.y * warpFreq * 6.283185 + phase * 1.5) * warpAmt * 0.45;
    let xCoord = q.x * freq + waveDisp + bandSign * phase * 0.35;
    let g1 = pulseWave(xCoord, duty, softness);
    let g2 = pulseWave(q.y * max(2.0, warpFreq * 2.0), 0.5, softness * 0.5);
    val = combineSignals(g1, g2, opId);
    secondary = fract(q.y * max(2.0, warpFreq * 2.0));
  } else if (modeId == 3u) {
    // 3: Vasarely Sphere (checkerboard + spherical lens bulge)
    let q = rot2(p, angle1);
    let radius = 0.42;
    let d = length(q);
    var warped = q;
    var sphereMask = 0.0;
    if (d < radius) {
      let normD = d / radius;
      let bulge = pow(1.0 - normD * normD, 0.55);
      let scale = mix(1.0, 0.45 + 0.55 * (1.0 - bulge), clamp(warpAmt, 0.0, 1.4));
      warped = q * scale;
      sphereMask = bulge;
    }
    let gx = pulseWave(warped.x * freq * 0.6 + phase * 0.25, duty, softness);
    let gy = pulseWave(warped.y * freq * 0.6 * freqRatio - phase * 0.2, duty, softness);
    let checker = combineSignals(gx, gy, opId);
    val = clamp(checker + sphereMask * 0.14 * (1.0 - checker), 0.0, 1.0);
    secondary = sphereMask;
  } else if (modeId == 4u) {
    // 4: Spiral Vortex (dual counter-rotating spirals)
    let r = length(p);
    let theta = atan2(p.y, p.x);
    let arms1 = max(2.0, round(warpFreq * 2.5));
    let arms2 = max(2.0, round(warpFreq * 2.5 * freqRatio));
    let twist = log(max(0.02, r)) * freq * 0.45 + r * freq * 0.65 * (0.4 + warpAmt);
    let s1 = pulseWave((theta / 6.283185) * arms1 + twist - phase * 0.5, duty, softness);
    let s2 = pulseWave((theta / 6.283185) * arms2 - twist * freqRatio + phase * 0.4, duty, softness);
    val = combineSignals(s1, s2, opId);
    secondary = clamp(r * 1.4, 0.0, 1.0);
  } else {
    // 5: Hex Illusion (isometric tumbling cubes / hex facets)
    let q = rot2(p, angle1) * (freq * 0.45);
    let a1 = q.x + phase * 0.3;
    let a2 = (-0.5 * q.x + 0.8660254 * q.y) - phase * 0.2;
    let a3 = (-0.5 * q.x - 0.8660254 * q.y) + warpAmt * sin(q.x * 0.5 + phase);
    let f1 = pulseWave(a1, duty, softness);
    let f2 = pulseWave(a2 * freqRatio, duty, softness);
    let f3 = pulseWave(a3, duty, softness);
    let tri = combineSignals(f1, f2, opId);
    val = combineSignals(tri, f3, opId);
    secondary = (f1 + f2 + f3) / 3.0;
  }

  if (invertOut) {
    val = 1.0 - val;
  }
  val = mix(val, 1.0 - val, vidInvert);

  var outRgb = vec3<f32>(val);
  var outAlpha = 1.0;

  if (schemeId == 0u) {
    // B&W / Dual custom colors
    outRgb = mix(u.colorB.rgb, u.colorA.rgb, val);
    outAlpha = mix(u.audioCtrl.y, 1.0, val);
  } else if (schemeId == 1u) {
    // Complement + Accent
    let baseCol = mix(u.colorB.rgb, u.colorA.rgb, val);
    outRgb = mix(baseCol, u.accent.rgb, clamp(secondary * 0.65, 0.0, 1.0));
    outAlpha = mix(u.audioCtrl.y, 1.0, max(val, secondary * 0.5));
  } else if (schemeId == 2u) {
    // Riley Pop
    let c1 = vec3<f32>(0.02, 0.04, 0.08);
    let c2 = vec3<f32>(0.98, 0.96, 0.90);
    let c3 = vec3<f32>(0.05, 0.72, 0.92);
    let c4 = vec3<f32>(0.96, 0.18, 0.48);
    let pop = mix(c3, c4, clamp(secondary, 0.0, 1.0));
    outRgb = mix(mix(c1, pop, 0.45), c2, val);
    outAlpha = mix(u.audioCtrl.y, 1.0, val);
  } else if (schemeId == 3u) {
    // Chromostereopsis (Red/Blue optical depth on dark ground)
    let redDepth = vec3<f32>(0.96, 0.12, 0.14);
    let blueDepth = vec3<f32>(0.10, 0.34, 0.98);
    let fg = mix(blueDepth, redDepth, smoothstep(0.25, 0.75, secondary));
    outRgb = mix(u.colorB.rgb * 0.2, fg, val);
    outAlpha = mix(u.audioCtrl.y, 1.0, val);
  } else if (schemeId == 4u) {
    // Palette input
    if (u.audioCtrl.z > 0.5) {
      let pal = samplePalette5(fract(val * 0.75 + secondary * 0.35 + phase * 0.05));
      outRgb = mix(u.colorB.rgb, pal, max(0.15, val));
    } else {
      outRgb = mix(u.colorB.rgb, mix(u.colorA.rgb, u.accent.rgb, secondary), val);
    }
    outAlpha = mix(u.audioCtrl.y, 1.0, val);
  } else {
    // Mono Alpha (keyed pattern)
    outRgb = u.colorA.rgb;
    outAlpha = clamp(val * max(0.05, u.audioCtrl.y + (1.0 - u.audioCtrl.y) * val), 0.0, 1.0);
  }

  var out: FragOut;
  out.color = vec4<f32>(outRgb, outAlpha);
  out.matte = vec4<f32>(val, val, val, outAlpha);
  return out;
}
`;
