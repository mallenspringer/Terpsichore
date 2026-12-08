const RASTER_SYNTH_SHARED_WGSL = /* wgsl */ `
struct RasterSynthUniforms {
  params0: vec4<f32>,              // [inputMode, colorStandard, hasVideoIn, hasModVideoIn]
  params1: vec4<f32>,              // [aspect, timeSec, hasAudio, phaseLock]
  params2: vec4<f32>,              // [hSyncDetune, vSyncDetune, vBlankBar, syncCrush]
  params3: vec4<f32>,              // [lineSlip, rampMode, oscAWave, oscBWave]
  params4: vec4<f32>,              // [oscAFreq, oscAAngleRad, oscASpeed, oscBFreq]
  params5: vec4<f32>,              // [oscBAngleRad, oscBSpeed, fmAmount, oscMix]
  params6: vec4<f32>,              // [comparatorThresh, comparatorSoftness, wavefold, wavefoldSymmetry]
  params7: vec4<f32>,              // [subcarrierFreq, colorburstPhaseRad, colorburstDrift, crossColor]
  params8: vec4<f32>,              // [chromaBandwidth, saturation, audioInject, usePalette]
  params9: vec4<f32>,              // [paletteCount, paletteInterp, texWidth, texHeight]
  params10: vec4<f32>,             // [wireInject, carrierDetune, 0.0, 0.0]
  paletteColors: array<vec4<f32>, 8>,
  palettePositions: array<vec4<f32>, 2>,
};

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

fn hash12(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.xyx) * 0.1031);
  p3 = p3 + dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn evalWave(phase: f32, waveType: i32) -> f32 {
  let p = fract(phase);
  if (waveType == 0) {
    return sin(p * TAU);
  } else if (waveType == 1) {
    return 1.0 - 4.0 * abs(p - 0.5);
  } else if (waveType == 2) {
    return p * 2.0 - 1.0;
  } else if (waveType == 3) {
    return select(-1.0, 1.0, p < 0.5);
  } else {
    return (floor(p * 5.0) / 4.0) * 2.0 - 1.0;
  }
}

fn analogFold(x: f32, foldAmt: f32, sym: f32) -> f32 {
  if (foldAmt <= 0.001) {
    return clamp(x * 0.5 + 0.5, 0.0, 1.0);
  }
  let biased = x + sym * 0.85;
  let driven = biased * (1.0 + foldAmt * 2.4);
  let sinFold = sin(driven * PI * 0.5);
  let triPeriod = abs(fract(driven * 0.25 + 0.25) * 4.0 - 2.0) - 1.0;
  let blended = mix(sinFold, triPeriod, clamp(foldAmt / 3.0, 0.0, 0.45));
  return clamp(blended * 0.5 + 0.5, 0.0, 1.0);
}

fn compositeFold(v: f32, foldAmt: f32, sym: f32) -> f32 {
  if (foldAmt <= 0.001) {
    return v;
  }
  // Gentle saturation at low fold; full Sandin/Paik-Abe composite harmonic inversion at higher fold
  let centered = (v - 0.5) * 2.0 + sym * 0.55;
  let gain = 1.0 + foldAmt * 1.45;
  let sinFold = sin(centered * gain * 1.25);
  let triFold = abs(fract(centered * gain * 0.25 + 0.25) * 4.0 - 2.0) - 1.0;
  let folded = mix(sinFold, triFold, clamp((foldAmt - 0.6) / 2.4, 0.0, 0.45)) * 0.5 + 0.5;
  let blend = smoothstep(0.0, 0.75, foldAmt);
  return mix(v, folded, blend);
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

fn computeRampCoord(uv: vec2<f32>, rampMode: i32, aspect: f32) -> vec2<f32> {
  let centered = (uv - vec2<f32>(0.5)) * vec2<f32>(aspect, 1.0);
  if (rampMode == 1) {
    let r = length(centered) * 1.414;
    let ang = atan2(centered.y, centered.x) / TAU + 0.5;
    return vec2<f32>(r, ang);
  } else if (rampMode == 2) {
    let d1 = abs(centered.x) + abs(centered.y);
    let d2 = max(abs(centered.x), abs(centered.y));
    return vec2<f32>(d1, d2);
  } else if (rampMode == 3) {
    let px = centered.x * centered.x * 2.2;
    let py = centered.y * centered.y * 2.2;
    return vec2<f32>(px + uv.y * 0.35, py + uv.x * 0.35);
  } else if (rampMode == 4) {
    let steppedX = floor(uv.x * 8.0) / 8.0;
    return vec2<f32>(steppedX, uv.y);
  }
  return vec2<f32>(uv.x * aspect * 0.5625 + (1.0 - aspect * 0.5625) * 0.5, uv.y);
}
`;

export const RasterSynthEncodeWGSL = /* wgsl */ `
${RASTER_SYNTH_SHARED_WGSL}

@group(0) @binding(0) var<uniform> u: RasterSynthUniforms;
@group(0) @binding(1) var inTex: texture_2d<f32>;
@group(0) @binding(2) var modTex: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var<storage, read> audioWave: array<f32>;

@fragment
fn fs_main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let rawInputMode = i32(round(u.params0.x));     // 0=auto, 1=standalone, 2=fm_mod, 3=sync_bend, 4=colorize, 5=ring_mod
  let colorStd = i32(round(u.params0.y));         // 0=ntsc, 1=pal, 2=rgb_matrix, 3=monochrome
  let hasVideoIn = u.params0.z > 0.5;
  let hasModVideoIn = u.params0.w > 0.5;

  let aspect = max(0.1, u.params1.x);
  let timeSec = u.params1.y;
  let hasAudio = u.params1.z > 0.5;
  let phaseLock = u.params1.w > 0.5;

  let hSyncDetune = u.params2.x;
  let vSyncDetune = u.params2.y;
  let vBlankBar = clamp(u.params2.z, 0.0, 1.0);
  let syncCrush = max(0.0, u.params2.w);

  let lineSlip = max(0.0, u.params3.x);
  let rampMode = i32(round(u.params3.y));
  let oscAWave = i32(round(u.params3.z));
  let oscBWave = i32(round(u.params3.w));

  let oscAFreq = max(0.1, u.params4.x);
  let oscAAngle = u.params4.y;
  let oscASpeed = u.params4.z;
  let oscBFreq = max(0.1, u.params4.w);

  let oscBAngle = u.params5.x;
  let oscBSpeed = u.params5.y;
  let fmAmount = max(0.0, u.params5.z);
  let oscMix = clamp(u.params5.w, 0.0, 1.0);

  let compThresh = clamp(u.params6.x, 0.0, 1.0);
  let compSoft = max(0.005, u.params6.y);
  let wavefold = max(0.0, u.params6.z);
  let foldSym = clamp(u.params6.w, -1.0, 1.0);

  let subcarrierFreq = max(16.0, u.params7.x);
  let audioInject = clamp(u.params8.z, 0.0, 1.0);
  let texW = max(64.0, u.params9.z);
  let wireInject = clamp(u.params10.x, 0.0, 1.0);

  var effMode = rawInputMode;
  if (effMode == 0) {
    effMode = select(1, 3, hasVideoIn);
  }

  // ── 1. Virtual Raster Timing & Sync Separator ───────────────────────────────
  let vRollRaw = uv.y + timeSec * vSyncDetune * 1.25;
  let vWrapped = fract(vRollRaw);
  let scanY = floor(vWrapped * 240.0);

  var vBlankMask = 1.0;
  if (abs(vSyncDetune) > 0.002 && vBlankBar > 0.005) {
    let barHalf = 0.015 + vBlankBar * 0.085;
    let distEdge = min(vWrapped, 1.0 - vWrapped);
    vBlankMask = smoothstep(barHalf * 0.55, barHalf, distEdge);
  }

  var audioSamp = 0.0;
  if (hasAudio && audioInject > 0.001) {
    let audioIdx = u32(clamp(fract(vWrapped * 2.0 + uv.x * 0.12) * 2047.0, 0.0, 2047.0));
    audioSamp = clamp(audioWave[audioIdx], -1.0, 1.0);
  }

  var hShift = vWrapped * hSyncDetune * 5.0 + fract(timeSec * hSyncDetune * 1.35);
  if (lineSlip > 0.001) {
    let lineRand = hash12(vec2<f32>(scanY, floor(timeSec * 30.0))) * 2.0 - 1.0;
    let burstEnvelope = smoothstep(0.55, 1.0, sin(vWrapped * 9.0 + timeSec * 4.2));
    hShift += (lineRand * 0.025 + burstEnvelope * lineRand * 0.08) * lineSlip;
  }

  if (hasVideoIn && syncCrush > 0.001) {
    let probeA = textureSampleLevel(inTex, smp, vec2<f32>(0.25, vWrapped), 0.0).rgb;
    let probeB = textureSampleLevel(inTex, smp, vec2<f32>(0.55, vWrapped), 0.0).rgb;
    let probeLuma = dot((probeA + probeB) * 0.5, vec3<f32>(0.299, 0.587, 0.114));
    hShift += (probeLuma - 0.35) * syncCrush * 0.38 + smoothstep(0.65, 1.0, probeLuma) * syncCrush * 0.25;
  }

  hShift += audioSamp * audioInject * 0.14;
  let syncUV = vec2<f32>(fract(uv.x + hShift), vWrapped);

  // ── 2. Upstream Video & External FM Source ──────────────────────────────────
  var inSample = vec4<f32>(0.0, 0.0, 0.0, 1.0);
  if (hasVideoIn) {
    inSample = textureSampleLevel(inTex, smp, syncUV, 0.0);
  }
  let srcYiq = rgbToYiq(inSample.rgb);

  var modLuma = srcYiq.x;
  if (hasModVideoIn) {
    let mSample = textureSampleLevel(modTex, smp, syncUV, 0.0);
    modLuma = dot(mSample.rgb, vec3<f32>(0.299, 0.587, 0.114));
  } else if (!hasVideoIn) {
    modLuma = 0.0;
  }

  // ── 3. Ramp Core & Dual Video-Rate Oscillators ──────────────────────────────
  let ramp = computeRampCoord(syncUV, rampMode, aspect);
  let rc = ramp - vec2<f32>(0.5);
  let rotA = vec2<f32>(cos(oscAAngle), sin(oscAAngle));
  let rotB = vec2<f32>(cos(oscBAngle), sin(oscBAngle));

  let axisA = dot(rc, rotA) + 0.5;
  let axisB = dot(rc, rotB) + 0.5;

  let tA = select(timeSec * oscASpeed, floor(timeSec * 60.0) / 60.0 * oscASpeed, phaseLock);
  let tB = select(timeSec * oscBSpeed, floor(timeSec * 60.0) / 60.0 * oscBSpeed, phaseLock);

  let videoFm = select(0.0, modLuma * fmAmount * 1.4, hasVideoIn || hasModVideoIn);
  let phaseA = axisA * oscAFreq + tA + audioSamp * audioInject * 0.75 + select(0.0, videoFm * 0.5, effMode == 2);
  let oscA = evalWave(phaseA, oscAWave);

  let phaseB = axisB * oscBFreq + tB + oscA * fmAmount * 0.35 + videoFm * select(0.35, 1.0, effMode == 2);
  let oscB = evalWave(phaseB, oscBWave);
  let oscCombined = mix(oscA, oscB, oscMix);

  // ── 4. Subcarrier Phase Alignment Along Horizontal Wire ─────────────────────
  let carrierPeriodPx = max(4.0, texW / clamp(subcarrierFreq, 16.0, texW * 0.24));
  let px = uv.x * texW;
  let lineNum = floor(uv.y * 240.0);
  let linePhase = select(lineNum * PI, lineNum * (PI * 0.5), colorStd == 1);
  let palSign = select(1.0, select(1.0, -1.0, (i32(lineNum) & 1) == 1), colorStd == 1);
  var encTheta = TAU * (px / carrierPeriodPx) + linePhase;

  // ── 5. Encode Single 1D Composite Baseband Voltage V(x, y) ──────────────────
  var wireV = 0.0;

  if (effMode == 1 || !hasVideoIn) {
    // Standalone pattern synthesis encoded onto the composite wire
    var sig = oscCombined;
    if (compThresh > 0.005) {
      let keyed = smoothstep(compThresh - compSoft, compThresh + compSoft, sig * 0.5 + 0.5);
      sig = keyed * 2.0 - 1.0;
    }
    let ySynth = analogFold(sig, wavefold, foldSym);
    let iSynth = cos(oscA * PI + ySynth * 3.0) * 0.42;
    let qSynth = sin(oscB * PI - ySynth * 3.0) * 0.42;
    wireV = ySynth + iSynth * cos(encTheta) + qSynth * sin(encTheta) * palSign;
  } else if (effMode == 3) {
    // Sync Bend (default auto mode for video_in): ZERO overlay when wireInject == 0!
    // Encode real RGB -> Y + I*cos + Q*sin onto the 1D wire
    var vBase = srcYiq.x + srcYiq.y * cos(encTheta) + srcYiq.z * sin(encTheta) * palSign;
    vBase += oscCombined * wireInject * 0.65 + audioSamp * audioInject * 0.45;
    if (compThresh > 0.005) {
      let keyed = smoothstep(compThresh - compSoft, compThresh + compSoft, vBase);
      vBase = keyed;
    }
    wireV = compositeFold(vBase, wavefold, foldSym);
  } else if (effMode == 2) {
    // Video FM: incoming luma frequency-modulates the composite subcarrier & oscillators
    encTheta += srcYiq.x * fmAmount * TAU * 0.65;
    let yMix = mix(srcYiq.x, analogFold(oscCombined, wavefold, foldSym), 0.35 + wireInject * 0.45);
    let iFm = mix(srcYiq.y, cos(oscA * PI) * 0.42, 0.5);
    let qFm = mix(srcYiq.z, sin(oscB * PI) * 0.42, 0.5);
    wireV = yMix + iFm * cos(encTheta) + qFm * sin(encTheta) * palSign + audioSamp * audioInject * 0.35;
  } else if (effMode == 4) {
    // Analog Colorize: incoming luma drives Sandin/Paik-Abe wavefolder -> quadrature NTSC/PAL chroma
    var sig = srcYiq.x * 2.0 - 1.0 + oscCombined * wireInject * 0.5;
    if (compThresh > 0.005) {
      sig = smoothstep(compThresh - compSoft, compThresh + compSoft, sig * 0.5 + 0.5) * 2.0 - 1.0;
    }
    let foldedY = analogFold(sig, wavefold, foldSym);
    let hueAngle = foldedY * TAU * 1.1 + oscCombined * 0.5;
    let colI = cos(hueAngle) * 0.44;
    let colQ = sin(hueAngle) * 0.44;
    wireV = mix(srcYiq.x, foldedY, 0.65) + colI * cos(encTheta) + colQ * sin(encTheta) * palSign + audioSamp * audioInject * 0.35;
  } else {
    // Ring Mod (effMode == 5): four-quadrant multiplier directly on the composite baseband signal
    let ringY = (srcYiq.x - 0.5) * 2.0 * oscCombined * 0.5 + 0.5;
    let ringI = srcYiq.y * oscA;
    let ringQ = srcYiq.z * oscB;
    var vRing = ringY + ringI * cos(encTheta) + ringQ * sin(encTheta) * palSign + audioSamp * audioInject * 0.4;
    vRing = mix(vRing, srcYiq.x + oscCombined * 0.45, wireInject * 0.35);
    wireV = compositeFold(vRing, wavefold, foldSym);
  }

  return vec4<f32>(wireV, vBlankMask, oscA, oscB);
}
`;

export const RasterSynthDecodeWGSL = /* wgsl */ `
${RASTER_SYNTH_SHARED_WGSL}

struct StageOutput {
  @location(0) videoOut: vec4<f32>,
  @location(1) matteOut: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: RasterSynthUniforms;
@group(0) @binding(1) var wireTex: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;

fn getPalettePos(idx: i32) -> f32 {
  let vecIdx = idx / 4;
  let compIdx = idx - vecIdx * 4;
  let v = u.palettePositions[vecIdx];
  if (compIdx == 0) { return v.x; }
  if (compIdx == 1) { return v.y; }
  if (compIdx == 2) { return v.z; }
  return v.w;
}

fn sampleCustomPalette(tRaw: f32) -> vec3<f32> {
  let count = clamp(i32(round(u.params9.x)), 1, 8);
  let interp = i32(round(u.params9.y));
  let t = fract(tRaw);

  if (count == 1) {
    return u.paletteColors[0].rgb;
  }

  var prevColor = u.paletteColors[0].rgb;
  var prevPos = getPalettePos(0);
  if (t <= prevPos) {
    return prevColor;
  }

  for (var i = 1; i < 8; i = i + 1) {
    if (i >= count) { break; }
    let curPos = getPalettePos(i);
    let curColor = u.paletteColors[i].rgb;
    if (t <= curPos) {
      if (interp == 1) {
        return prevColor;
      }
      let span = max(0.0001, curPos - prevPos);
      let f = clamp((t - prevPos) / span, 0.0, 1.0);
      return mix(prevColor, curColor, f);
    }
    prevPos = curPos;
    prevColor = curColor;
  }
  return prevColor;
}

@fragment
fn fs_main(@location(0) uv: vec2<f32>) -> StageOutput {
  let colorStd = i32(round(u.params0.y));         // 0=ntsc, 1=pal, 2=rgb_matrix, 3=monochrome
  let timeSec = u.params1.y;
  let wavefold = max(0.0, u.params6.z);
  let foldSym = clamp(u.params6.w, -1.0, 1.0);

  let subcarrierFreq = max(16.0, u.params7.x);
  let burstPhase = u.params7.y;
  let burstDrift = u.params7.z;
  let crossColor = clamp(u.params7.w, 0.0, 1.5);

  let chromaBW = clamp(u.params8.x, 0.05, 1.0);
  let sat = max(0.0, u.params8.y);
  let usePalette = u.params8.w > 0.5;

  let texW = max(64.0, u.params9.z);
  let texH = max(64.0, u.params9.w);
  let carrierDetune = clamp(u.params10.y, -1.0, 1.0);

  let wireCenter = textureSampleLevel(wireTex, smp, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
  let vCenter = wireCenter.r;
  let vBlankMask = wireCenter.g;
  let oscA = wireCenter.b;
  let oscB = wireCenter.a;

  let carrierPeriodPx = max(4.0, texW / clamp(subcarrierFreq, 16.0, texW * 0.24));
  let px = uv.x * texW;
  let lineNum = floor(uv.y * 240.0);
  let linePhase = select(lineNum * PI, lineNum * (PI * 0.5), colorStd == 1);
  let palSign = select(1.0, select(1.0, -1.0, (i32(lineNum) & 1) == 1), colorStd == 1);

  let detuneScale = 1.0 + carrierDetune * 0.12;
  let burstOffset = burstPhase + timeSec * burstDrift * PI;

  var finalRgb = vec3<f32>(clamp(vCenter, 0.0, 1.0));

  if (colorStd == 3) {
    // Monochrome composite receiver: averages carrier, with optional dot-crawl subcarrier visibility
    var yMono = 0.0;
    for (var k = 0; k < 8; k = k + 1) {
      let offPx = ((f32(k) + 0.5) / 8.0 - 0.5) * carrierPeriodPx;
      let uTap = clamp(uv.x + offPx / texW, 0.0, 1.0);
      yMono += textureSampleLevel(wireTex, smp, vec2<f32>(uTap, uv.y), 0.0).r * 0.125;
    }
    let monoOut = clamp(mix(yMono, vCenter, clamp(crossColor, 0.0, 1.0)), 0.0, 1.0);
    finalRgb = vec3<f32>(monoOut);
  } else if (colorStd == 2) {
    // RGB Matrix (LZX 3-phase colorizer driven by wire voltage + VCOs)
    let phaseShift = burstOffset;
    let r = analogFold(oscA * 0.55 + (vCenter - 0.5) * 1.1 + cos(phaseShift) * 0.22, wavefold, foldSym);
    let g = analogFold((vCenter - 0.5) * 1.4 + cos(phaseShift + 2.094395) * 0.22, wavefold, foldSym);
    let b = analogFold(oscB * 0.55 + (vCenter - 0.5) * 1.1 + cos(phaseShift + 4.18879) * 0.22, wavefold, foldSym);
    finalRgb = mix(vec3<f32>(clamp(vCenter, 0.0, 1.0)), vec3<f32>(r, g, b), clamp(sat, 0.0, 1.5));
  } else {
    // NTSC (0) or PAL (1) Quadrature Subcarrier Demodulator
    // 1. 2-line vertical comb separation for clean Y/C when Cross-Color is low
    let prevLineY = clamp(uv.y - 1.0 / min(240.0, texH), 0.0, 1.0);
    let vPrevLine = textureSampleLevel(wireTex, smp, vec2<f32>(uv.x, prevLineY), 0.0).r;
    let yComb = 0.5 * (vCenter + vPrevLine);

    // 2. 8-tap horizontal carrier-period quadrature demodulation
    let chromaSpan = carrierPeriodPx * mix(3.2, 1.0, chromaBW);
    var yNotch = 0.0;
    var decI = 0.0;
    var decQ = 0.0;

    for (var k = 0; k < 8; k = k + 1) {
      let frac = (f32(k) + 0.5) / 8.0 - 0.5;
      let pxL = px + frac * carrierPeriodPx;
      let uL = clamp(pxL / texW, 0.0, 1.0);
      yNotch += textureSampleLevel(wireTex, smp, vec2<f32>(uL, uv.y), 0.0).r * 0.125;

      let pxC = px + frac * chromaSpan;
      let uC = clamp(pxC / texW, 0.0, 1.0);
      let vC = textureSampleLevel(wireTex, smp, vec2<f32>(uC, uv.y), 0.0).r;
      let vCPrev = textureSampleLevel(wireTex, smp, vec2<f32>(uC, prevLineY), 0.0).r;

      // Blend clean comb-filtered chroma (0 cross-color) with raw 1D signal (physical cross-color moiré!)
      let cRaw = vC - yNotch;
      let cComb = select(0.5 * (vC - vCPrev), 0.5 * (vC - vCPrev) * 0.7 + cRaw * 0.3, colorStd == 1);
      let cWire = mix(cComb, cRaw, clamp(crossColor, 0.0, 1.0));

      let theta = TAU * ((pxC / carrierPeriodPx) * detuneScale) + linePhase + burstOffset;
      decI += cWire * cos(theta) * 0.25;
      decQ += cWire * sin(theta) * 0.25 * palSign;
    }

    let yFinal = clamp(mix(yComb, mix(yNotch, vCenter, crossColor * 0.45), clamp(crossColor * 1.15, 0.0, 1.0)), 0.0, 1.0);
    finalRgb = yiqToRgb(vec3<f32>(yFinal, decI * sat, decQ * sat));
  }

  if (usePalette) {
    let decLuma = dot(finalRgb, vec3<f32>(0.299, 0.587, 0.114));
    let palT = decLuma + burstOffset / TAU;
    finalRgb = sampleCustomPalette(palT);
  }

  finalRgb = finalRgb * vBlankMask;

  var out: StageOutput;
  out.videoOut = vec4<f32>(finalRgb, 1.0);
  let outLuma = dot(finalRgb, vec3<f32>(0.299, 0.587, 0.114));
  out.matteOut = vec4<f32>(vec3<f32>(outLuma), 1.0);
  return out;
}
`;

export const RasterSynthWGSL = RasterSynthEncodeWGSL;
