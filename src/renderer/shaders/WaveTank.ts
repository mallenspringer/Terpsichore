// WGSL Shaders for WaveTank:
// 1. WaveTankSimWGSL: 2D Damped Wave-Equation Ping-Pong PDE Solver (rgba16float, 320x180)
// 2. WaveTankRenderWGSL: Caustics, Chladni Nodal Sand, Cymatics, Phase Rainbow & Chrome Normals

export const WAVETANK_SIM_W = 320;
export const WAVETANK_SIM_H = 180;

export const WaveTankSimWGSL = /* wgsl */ `
struct WaveTankUniforms {
  sim: vec4<f32>,         // mode(0..4), renderMode(0..4), emitterLayout(0..4), boundaryMode(0..2)
  wave: vec4<f32>,        // emitterCount, frequency, waveSpeed, damping
  harm: vec4<f32>,        // amplitude, phaseSpread, modeN, modeM
  look: vec4<f32>,        // refraction, specular, paletteShift, bgOpacity
  bg: vec4<f32>,          // bgColor.rgb, dropImpulse(0..1)
  video: vec4<f32>,       // videoMode(0..4), hasVideo(0/1), videoMix, timeSec
  res: vec4<f32>,         // simW, simH, hasPalette(0/1), paletteCount
  audio0: vec4<f32>,      // FFT bands 0..3
  audio1: vec4<f32>,      // FFT bands 4..7
  paletteColors: array<vec4<f32>, 7>,
};

@group(0) @binding(0) var<uniform> u: WaveTankUniforms;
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

fn wrapCoord(c: vec2<i32>, size: vec2<i32>, bMode: i32) -> vec2<i32> {
  if (bMode == 2) {
    return vec2<i32>((c.x + size.x) % size.x, (c.y + size.y) % size.y);
  }
  return clamp(c, vec2<i32>(0), size - vec2<i32>(1));
}

fn getAudioBand(idx: i32) -> f32 {
  let b = idx % 8;
  if (b == 0) { return u.audio0.x; }
  if (b == 1) { return u.audio0.y; }
  if (b == 2) { return u.audio0.z; }
  if (b == 3) { return u.audio0.w; }
  if (b == 4) { return u.audio1.x; }
  if (b == 5) { return u.audio1.y; }
  if (b == 6) { return u.audio1.z; }
  return u.audio1.w;
}

fn getEmitterPos(idx: i32, count: i32, eLayout: i32, aspect: f32) -> vec2<f32> {
  let fIdx = f32(idx);
  let fCount = max(1.0, f32(count));
  if (eLayout == 0) {
    // ring
    let ang = (fIdx / fCount) * 6.2831853;
    return vec2<f32>(0.5 + cos(ang) * 0.28 / aspect, 0.5 + sin(ang) * 0.28);
  }
  if (eLayout == 1) {
    // grid
    let cols = i32(ceil(sqrt(fCount)));
    let rows = i32(ceil(fCount / f32(cols)));
    let col = idx % cols;
    let row = idx / cols;
    let uPos = (f32(col) + 1.0) / f32(cols + 1);
    let vPos = (f32(row) + 1.0) / f32(rows + 1);
    return vec2<f32>(uPos, vPos);
  }
  if (eLayout == 2) {
    // dipole
    let side = select(-1.0, 1.0, (idx % 2) == 0);
    let spread = (f32(idx / 2) - f32(count / 4)) * 0.08;
    return vec2<f32>(0.5 + side * 0.16, 0.5 + spread);
  }
  if (eLayout == 3) {
    // line
    let t = (fIdx + 1.0) / (fCount + 1.0);
    return vec2<f32>(t, 0.5);
  }
  // center
  let jit = vec2<f32>(cos(fIdx * 2.39996), sin(fIdx * 2.39996)) * 0.02 * f32(idx > 0);
  return vec2<f32>(0.5, 0.5) + jit;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
  let uv = clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0));
  let size = vec2<i32>(i32(u.res.x), i32(u.res.y));
  let coord = clamp(vec2<i32>(uv * vec2<f32>(size)), vec2<i32>(0), size - vec2<i32>(1));
  let bMode = i32(round(u.sim.w));
  let eLayout = i32(round(u.sim.z));
  let vidMode = i32(round(u.video.x));
  let hasVid = u.video.y > 0.5;
  let aspect = f32(size.x) / max(1.0, f32(size.y));

  let cur = textureLoad(prevTex, coord, 0);
  let hCurr = cur.r;
  let hPrev = cur.g;

  let cL = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(-1, 0), size, bMode), 0).r;
  let cR = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(1, 0), size, bMode), 0).r;
  let cU = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(0, -1), size, bMode), 0).r;
  let cD = textureLoad(prevTex, wrapCoord(coord + vec2<i32>(0, 1), size, bMode), 0).r;

  let lap = (cL + cR + cU + cD) - 4.0 * hCurr;
  let c2 = clamp(u.wave.z * 0.45, 0.02, 0.48);
  var hNext = (2.0 * hCurr - hPrev + c2 * lap) * clamp(u.wave.w, 0.85, 0.9995);

  // Boundary conditions
  if (bMode == 0 && (coord.x == 0 || coord.x == size.x - 1 || coord.y == 0 || coord.y == size.y - 1)) {
    hNext = 0.0;
  } else if (bMode == 1) {
    // Absorbing sponge near borders
    let edgeDist = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    let sponge = smoothstep(0.0, 0.08, edgeDist);
    hNext *= mix(0.75, 1.0, sponge);
  }

  // Optional video obstacle / excitation
  let vidSample = textureSampleLevel(videoTex, videoSampler, uv, 0.0);
  let vidLuma = dot(vidSample.rgb, vec3<f32>(0.299, 0.587, 0.114));
  var obstacle = 0.0;
  if (hasVid) {
    if (vidMode == 2) {
      // obstacle_reflect
      if (vidLuma > 0.55) {
        obstacle = 1.0;
        hNext = 0.0;
      }
    } else if (vidMode == 3) {
      // obstacle_absorb
      let absorbMask = smoothstep(0.4, 0.8, vidLuma) * u.video.z;
      obstacle = absorbMask;
      hNext *= (1.0 - absorbMask * 0.55);
    } else if (vidMode == 4) {
      // excite waves from bright motion/shapes
      hNext += (vidLuma - 0.5) * 0.12 * u.video.z;
    }
  }

  // Drive harmonic wave emitters
  let emitCount = i32(clamp(round(u.wave.x), 1.0, 12.0));
  let freq = u.wave.y;
  let amp = u.harm.x;
  let pSpread = u.harm.y;
  let timeSec = u.video.w;

  for (var i = 0; i < 12; i = i + 1) {
    if (i >= emitCount) { break; }
    let ePos = getEmitterPos(i, emitCount, eLayout, aspect);
    let dVec = (uv - ePos) * vec2<f32>(aspect, 1.0);
    let dist = length(dVec);
    if (dist < 0.028) {
      let falloff = 1.0 - smoothstep(0.0, 0.028, dist);
      let bandBoost = 1.0 + getAudioBand(i) * 1.8;
      let osc = sin(timeSec * freq * 3.2 + f32(i) * pSpread) * amp * 0.28 * bandBoost;
      hNext = mix(hNext, osc, falloff * 0.65);
    }
  }

  // Drop / splash impulse
  if (u.bg.a > 0.01) {
    let dCenter = length((uv - vec2<f32>(0.5, 0.5)) * vec2<f32>(aspect, 1.0));
    let splash = exp(-dCenter * dCenter * 280.0) * u.bg.a * 1.4;
    hNext += splash;
  }

  hNext = clamp(hNext, -2.5, 2.5);
  let energy = mix(cur.b, abs(hNext), 0.15);
  return vec4<f32>(hNext, hCurr, energy, obstacle);
}
`;

export const WaveTankRenderWGSL = /* wgsl */ `
struct WaveTankUniforms {
  sim: vec4<f32>,         // mode(0..4), renderMode(0..4), emitterLayout(0..4), boundaryMode(0..2)
  wave: vec4<f32>,        // emitterCount, frequency, waveSpeed, damping
  harm: vec4<f32>,        // amplitude, phaseSpread, modeN, modeM
  look: vec4<f32>,        // refraction, specular, paletteShift, bgOpacity
  bg: vec4<f32>,          // bgColor.rgb, dropImpulse(0..1)
  video: vec4<f32>,       // videoMode(0..4), hasVideo(0/1), videoMix, timeSec
  res: vec4<f32>,         // simW, simH, hasPalette(0/1), paletteCount
  audio0: vec4<f32>,
  audio1: vec4<f32>,
  paletteColors: array<vec4<f32>, 7>,
};

@group(0) @binding(0) var<uniform> u: WaveTankUniforms;
@group(0) @binding(1) var waveTex: texture_2d<f32>;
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

fn sampleWaveBilinear(uv: vec2<f32>) -> vec4<f32> {
  let size = vec2<i32>(i32(u.res.x), i32(u.res.y));
  let maxC = size - vec2<i32>(1);
  let fCoord = clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)) * vec2<f32>(size) - vec2<f32>(0.5);
  let i0 = vec2<i32>(floor(fCoord));
  let f = clamp(fCoord - vec2<f32>(i0), vec2<f32>(0.0), vec2<f32>(1.0));

  let s00 = textureLoad(waveTex, clamp(i0, vec2<i32>(0), maxC), 0);
  let s10 = textureLoad(waveTex, clamp(i0 + vec2<i32>(1, 0), vec2<i32>(0), maxC), 0);
  let s01 = textureLoad(waveTex, clamp(i0 + vec2<i32>(0, 1), vec2<i32>(0), maxC), 0);
  let s11 = textureLoad(waveTex, clamp(i0 + vec2<i32>(1, 1), vec2<i32>(0), maxC), 0);

  return mix(mix(s00, s10, f.x), mix(s01, s11, f.x), f.y);
}

fn samplePalette(t: f32) -> vec3<f32> {
  let count = u.res.w;
  if (u.res.z < 0.5 || count < 1.0) {
    // Deep cyan / aquamarine / pearl caustic gradient
    let a = vec3<f32>(0.15, 0.45, 0.62);
    let b = vec3<f32>(0.35, 0.42, 0.38);
    let c = vec3<f32>(1.0, 1.0, 1.0);
    let d = vec3<f32>(0.05, 0.22, 0.45);
    return clamp(a + b * cos(6.28318 * (c * t + d)), vec3<f32>(0.0), vec3<f32>(1.0));
  }
  let idxF = fract(t) * max(1.0, count - 1.0);
  let i0 = clamp(i32(floor(idxF)), 0, 6);
  let i1 = clamp(i0 + 1, 0, min(6, max(0, i32(count) - 1)));
  let f = fract(idxF);
  return mix(u.paletteColors[i0].rgb, u.paletteColors[i1].rgb, f);
}

fn evalHeight(uv: vec2<f32>, mode: i32) -> f32 {
  let simH = sampleWaveBilinear(uv).r;
  if (mode == 1) {
    // Chladni rectangular plate eigenmode blended with live ripple
    let pi = 3.14159265;
    let n = u.harm.z;
    let m = u.harm.w;
    let p = uv * 2.0 - 1.0;
    let chladni = cos(n * pi * p.x) * cos(m * pi * p.y) - cos(m * pi * p.x) * cos(n * pi * p.y);
    return chladni * 0.65 * u.harm.x + simH * 0.55;
  }
  if (mode == 2) {
    // Cymatics circular dish Bessel-like harmonic + live ripple
    let p = (uv - 0.5) * vec2<f32>(1.777, 1.0) * 2.0;
    let r = length(p);
    let theta = atan2(p.y, p.x);
    let n = round(u.harm.z);
    let m = u.harm.w;
    let cym = cos(r * m * 3.14159) * cos(n * theta) * exp(-r * 0.45);
    return cym * 0.7 * u.harm.x + simH * 0.6;
  }
  return simH;
}

@fragment
fn fs_main(in: VertexOut) -> FragOut {
  let uv = clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0));
  let mode = i32(round(u.sim.x));
  let rMode = i32(round(u.sim.y));
  let vidMode = i32(round(u.video.x));
  let hasVid = u.video.y > 0.5;
  let eps = vec2<f32>(1.0 / u.res.x, 1.0 / u.res.y);

  let hC = evalHeight(uv, mode);
  let hL = evalHeight(uv - vec2<f32>(eps.x, 0.0), mode);
  let hR = evalHeight(uv + vec2<f32>(eps.x, 0.0), mode);
  let hU = evalHeight(uv - vec2<f32>(0.0, eps.y), mode);
  let hD = evalHeight(uv + vec2<f32>(0.0, eps.y), mode);

  let dx = (hR - hL) * 4.5;
  let dy = (hD - hU) * 4.5;
  let normal = normalize(vec3<f32>(-dx, -dy, 1.0));
  let lightDir = normalize(vec3<f32>(0.45, -0.55, 0.7));
  let specPow = pow(max(0.0, dot(reflect(-lightDir, normal), vec3<f32>(0.0, 0.0, 1.0))), 24.0) * u.look.y;
  let lap = (hL + hR + hU + hD) - 4.0 * hC;
  let caustic = clamp(-lap * 6.5, 0.0, 1.5);

  let refrUv = clamp(uv + vec2<f32>(dx, dy) * u.look.x * 0.045, vec2<f32>(0.0), vec2<f32>(1.0));
  let vidSample = textureSampleLevel(videoTex, videoSampler, refrUv, 0.0);

  let shift = u.look.z;
  let bgRgb = u.bg.rgb;
  var col = bgRgb;
  var waveMask = clamp(abs(hC) * 1.4 + caustic * 0.6 + specPow, 0.0, 1.0);

  if (rMode == 0) {
    // caustics
    let baseCol = samplePalette(fract(hC * 0.35 + shift));
    col = mix(bgRgb, baseCol, clamp(abs(hC) * 0.85, 0.0, 1.0));
    col += (baseCol * 0.7 + vec3<f32>(0.35)) * caustic * 0.85 + vec3<f32>(specPow);
  } else if (rMode == 1) {
    // crests
    let crest = smoothstep(0.05, 0.65, hC);
    let trough = smoothstep(0.05, 0.65, -hC);
    let crestCol = samplePalette(fract(0.2 + shift));
    let troughCol = samplePalette(fract(0.68 + shift));
    col = mix(bgRgb, crestCol, crest) + troughCol * trough * 0.55 + vec3<f32>(specPow * 0.9);
  } else if (rMode == 2) {
    // chladni_sand (bright grains settling along zero-crossing nodal lines!)
    let nodal = exp(-abs(hC) * 12.0);
    let sandCol = samplePalette(fract(0.15 + shift)) * 0.55 + vec3<f32>(0.55);
    col = mix(bgRgb, sandCol, nodal) + vec3<f32>(specPow * 0.35);
    waveMask = nodal;
  } else if (rMode == 3) {
    // phase_rainbow
    let phase = fract(atan2(dy, dx) / 6.2831853 + hC * 0.25 + shift);
    let phCol = samplePalette(phase);
    col = mix(bgRgb, phCol, clamp(length(vec2<f32>(dx, dy)) * 1.6 + abs(hC) * 0.8, 0.0, 1.0)) + vec3<f32>(specPow * 0.7);
  } else {
    // normal_chrome
    let refl = normal.xy * 0.5 + 0.5;
    let envCol = samplePalette(fract(refl.x * 0.5 + refl.y * 0.5 + shift));
    col = envCol * (0.45 + 0.55 * max(0.0, normal.z)) + vec3<f32>(specPow * 1.35);
    waveMask = 1.0;
  }

  // Video refraction / underlay integration
  if (hasVid && vidMode == 1) {
    col = mix(col, vidSample.rgb + vec3<f32>(specPow * 0.8 + caustic * 0.35), u.video.z * 0.75);
    waveMask = max(waveMask, vidSample.a * u.video.z);
  }

  col = clamp(col, vec3<f32>(0.0), vec3<f32>(1.0));
  let alpha = clamp(mix(waveMask, 1.0, u.look.w), 0.0, 1.0);
  let luma = dot(col, vec3<f32>(0.299, 0.587, 0.114));

  var out: FragOut;
  out.color = vec4<f32>(col, alpha);
  out.matte = vec4<f32>(vec3<f32>(luma * alpha), alpha);
  return out;
}
`;
