export const CircuitBendWGSL = /* wgsl */ `
struct CircuitBendUniforms {
  params0: vec4<f32>,   // [hasA, hasB, aspect, timeSec]
  params1: vec4<f32>,   // [dirtyMix, syncFight, bDriftSpeed, diodeClip]
  params2: vec4<f32>,   // [voltageStarve, enhancerGain, cometSmear, burstEnv]
  params3: vec4<f32>,   // [bendSyncStarve, bendDcClamp, bendChromaKill, bendLumaInvert]
  params4: vec4<f32>,   // [bendBusShort, glitchCv, texWidth, texHeight]
  params5: vec4<f32>,   // [0.0, 0.0, 0.0, 0.0]
};

struct StageOutput {
  @location(0) videoOut: vec4<f32>,
  @location(1) matteOut: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: CircuitBendUniforms;
@group(0) @binding(1) var texA: texture_2d<f32>;
@group(0) @binding(2) var texB: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;

const PI: f32 = 3.14159265359;

fn hash12(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.xyx) * 0.1031);
  p3 = p3 + dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn rgbToYiq(rgb: vec3<f32>) -> vec3<f32> {
  let y = dot(rgb, vec3<f32>(0.299, 0.587, 0.114));
  let i = dot(rgb, vec3<f32>(0.5959, -0.2746, -0.3213));
  let q = dot(rgb, vec3<f32>(0.2115, -0.5227, 0.3112));
  return vec3<f32>(y, i, q);
}

fn yiqToRgb(yiq: vec3<f32>) -> vec3<f32> {
  let r = yiq.x + 0.9563 * yiq.y + 0.6210 * yiq.z;
  let g = yiq.x - 0.2721 * yiq.y - 0.6474 * yiq.z;
  let b = yiq.x - 1.1070 * yiq.y + 1.7046 * yiq.z;
  return clamp(vec3<f32>(r, g, b), vec3<f32>(0.0), vec3<f32>(1.0));
}

fn sampleMixedBus(uv: vec2<f32>) -> vec4<f32> {
  let hasA = u.params0.x > 0.5;
  let hasB = u.params0.y > 0.5;
  let timeSec = u.params0.w;

  let dirtyMix = clamp(u.params1.x, 0.0, 1.0);
  let syncFight = clamp(u.params1.y, 0.0, 1.5);
  let bDriftSpeed = u.params1.z;
  let diodeClip = clamp(u.params1.w, 0.0, 1.0);

  let starveBase = clamp(u.params2.x, 0.0, 1.5);
  let burstEnv = clamp(u.params2.w, 0.0, 1.0);
  let bendSyncStarve = u.params3.x > 0.5;
  let bendBusShort = u.params4.x > 0.5;
  let glitchCv = clamp(u.params4.y, 0.0, 1.0);

  let totalStarve = clamp(starveBase + select(0.0, 0.55, bendSyncStarve) + burstEnv * 0.65 + glitchCv * 0.5, 0.0, 1.5);
  let scanY = floor(uv.y * 240.0);
  let lineNoise = hash12(vec2<f32>(scanY, floor(timeSec * 30.0))) * 2.0 - 1.0;

  var uvA = uv;
  if (totalStarve > 0.01) {
    let tearBand = smoothstep(0.72, 1.0, sin(uv.y * 16.0 + timeSec * 7.5 + burstEnv * 8.0));
    uvA.x = fract(uvA.x + (lineNoise * 0.012 + tearBand * lineNoise * 0.075) * totalStarve);
  }

  if (hasA && !hasB) {
    return textureSampleLevel(texA, smp, uvA, 0.0);
  }
  if (!hasA && hasB) {
    return textureSampleLevel(texB, smp, uvA, 0.0);
  }
  if (!hasA && !hasB) {
    return vec4<f32>(0.0, 0.0, 0.0, 0.0);
  }

  // Dirty Video Mixer: unsynchronized passive mixing between A & B
  let battle = clamp((sin(dirtyMix * PI) * syncFight) * (1.0 + burstEnv * 0.8 + glitchCv * 0.6), 0.0, 1.5);
  let bRollY = fract(uv.y + timeSec * bDriftSpeed * 0.32 * (0.25 + battle));
  let bSlipX = fract(uv.x + sin(uv.y * 19.0 + timeSec * 11.0) * 0.035 * battle + lineNoise * 0.04 * battle);

  // Sync tug-of-war: B's horizontal sync pulls A on lines where battle peaks
  let aSamplePre = textureSampleLevel(texA, smp, uvA, 0.0);
  let bSamplePre = textureSampleLevel(texB, smp, vec2<f32>(bSlipX, bRollY), 0.0);
  let lumaA = dot(aSamplePre.rgb, vec3<f32>(0.299, 0.587, 0.114));
  let lumaB = dot(bSamplePre.rgb, vec3<f32>(0.299, 0.587, 0.114));

  let tugOffset = (lumaB - lumaA) * 0.08 * battle + lineNoise * 0.035 * battle;
  let uvAFight = vec2<f32>(fract(uvA.x + tugOffset * (1.0 - dirtyMix)), uvA.y);
  let uvBFight = vec2<f32>(fract(bSlipX - tugOffset * dirtyMix), bRollY);

  let colA = textureSampleLevel(texA, smp, uvAFight, 0.0);
  let colB = textureSampleLevel(texB, smp, uvBFight, 0.0);

  // Passive diode / threshold mixing
  let linearMix = mix(colA.rgb, colB.rgb, dirtyMix);
  let diodeGate = smoothstep(-0.18, 0.18, (lumaB * dirtyMix - lumaA * (1.0 - dirtyMix)) + lineNoise * 0.15 * battle);
  let hardSwitch = mix(colA.rgb, colB.rgb, diodeGate);
  let diodeClamp = max(colA.rgb * (1.0 - dirtyMix * 0.7), colB.rgb * (0.3 + dirtyMix * 0.7));
  var mixedRgb = mix(linearMix, mix(hardSwitch, diodeClamp, 0.45), diodeClip);

  if (bendBusShort) {
    let shortX = fract(uv.x + 0.012);
    let rShort = textureSampleLevel(texB, smp, vec2<f32>(shortX, bRollY), 0.0).r;
    mixedRgb.r = mix(mixedRgb.r, rShort, 0.45);
  }

  let outAlpha = max(colA.a, colB.a);
  return vec4<f32>(mixedRgb, outAlpha);
}

@fragment
fn fs_main(@location(0) uv: vec2<f32>) -> StageOutput {
  let timeSec = u.params0.w;
  let starveBase = clamp(u.params2.x, 0.0, 1.5);
  let enhancerGain = clamp(u.params2.y, 0.0, 2.5);
  let cometSmear = clamp(u.params2.z, 0.0, 1.0);
  let burstEnv = clamp(u.params2.w, 0.0, 1.0);

  let bendSyncStarve = u.params3.x > 0.5;
  let bendDcClamp = u.params3.y > 0.5;
  let bendChromaKill = u.params3.z > 0.5;
  let bendLumaInvert = u.params3.w > 0.5;
  let bendBusShort = u.params4.x > 0.5;
  let glitchCv = clamp(u.params4.y, 0.0, 1.0);
  let texW = max(64.0, u.params4.z);

  let centerSamp = sampleMixedBus(uv);
  var rgb = centerSamp.rgb;

  // 1. Analog Enhancer Overdrive (5-tap horizontal peaking filter -> Gibbs edge overshoot)
  let dx = 1.6 / texW;
  if (enhancerGain > 0.005) {
    let l1 = sampleMixedBus(vec2<f32>(clamp(uv.x - dx, 0.0, 1.0), uv.y)).rgb;
    let r1 = sampleMixedBus(vec2<f32>(clamp(uv.x + dx, 0.0, 1.0), uv.y)).rgb;
    let l2 = sampleMixedBus(vec2<f32>(clamp(uv.x - dx * 2.5, 0.0, 1.0), uv.y)).rgb;
    let r2 = sampleMixedBus(vec2<f32>(clamp(uv.x + dx * 2.5, 0.0, 1.0), uv.y)).rgb;
    let peaking = rgb * 2.0 - (l1 + r1) * 0.65 - (l2 + r2) * 0.35;
    rgb = clamp(rgb + peaking * enhancerGain * 0.9, vec3<f32>(0.0), vec3<f32>(1.0));
  }

  // 2. Comet-Tail Highlight Smear (Vidicon / op-amp horizontal bright streaking)
  if (cometSmear > 0.005) {
    var smearAccum = vec3<f32>(0.0);
    for (var k = 1; k <= 5; k = k + 1) {
      let offX = clamp(uv.x - f32(k) * (0.008 * cometSmear), 0.0, 1.0);
      let s = sampleMixedBus(vec2<f32>(offX, uv.y)).rgb;
      let sLuma = dot(s, vec3<f32>(0.299, 0.587, 0.114));
      let bright = smoothstep(0.55, 0.98, sLuma);
      let weight = exp(-f32(k) * 0.45) * cometSmear * bright;
      smearAccum += s * weight;
    }
    rgb = clamp(max(rgb, smearAccum * 1.15), vec3<f32>(0.0), vec3<f32>(1.0));
  }

  // 3. Voltage Starve / Power Rail Sag & Oscillation Bands
  let totalStarve = clamp(starveBase + select(0.0, 0.55, bendSyncStarve) + burstEnv * 0.65 + glitchCv * 0.5, 0.0, 1.5);
  if (totalStarve > 0.01) {
    let railOsc = 0.5 + 0.5 * sin(uv.y * 42.0 - timeSec * 14.0);
    let railSag = clamp(1.0 - totalStarve * 0.35 + railOsc * totalStarve * 0.28, 0.2, 1.4);
    rgb = clamp((rgb - vec3<f32>(totalStarve * 0.12)) * (1.0 + totalStarve * 0.55) * railSag, vec3<f32>(0.0), vec3<f32>(1.0));
  }

  // 4. DC Clamp Break (per-scanline black-level offset drift)
  if (bendDcClamp) {
    let probe = sampleMixedBus(vec2<f32>(0.25, uv.y)).rgb;
    let probeLuma = dot(probe, vec3<f32>(0.299, 0.587, 0.114));
    let dcShift = (0.35 - probeLuma) * 0.42 + sin(uv.y * 24.0 + timeSec * 6.0) * 0.08;
    rgb = clamp(rgb + vec3<f32>(dcShift), vec3<f32>(0.0), vec3<f32>(1.0));
  }

  // 5. Bus Short 5-Level Quantization
  if (bendBusShort) {
    rgb = floor(rgb * 4.5 + 0.25) / 4.0;
  }

  // 6. Analog Luma Invert / Chroma Kill in YIQ Domain
  if (bendLumaInvert || bendChromaKill) {
    var yiq = rgbToYiq(rgb);
    if (bendLumaInvert) {
      yiq.x = 1.0 - yiq.x;
    }
    if (bendChromaKill) {
      yiq.y = 0.0;
      yiq.z = 0.0;
    }
    rgb = yiqToRgb(yiq);
  }

  var out: StageOutput;
  out.videoOut = vec4<f32>(clamp(rgb, vec3<f32>(0.0), vec3<f32>(1.0)), max(centerSamp.a, 1.0));
  let outLuma = dot(out.videoOut.rgb, vec3<f32>(0.299, 0.587, 0.114));
  out.matteOut = vec4<f32>(vec3<f32>(outLuma), 1.0);
  return out;
}
`;
