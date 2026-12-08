const TUBE_YOKE_SHARED_WGSL = /* wgsl */ `
struct TubeYokeUniforms {
  params0: vec4<f32>,              // [mode (0=yoke_raster, 1=rutt_etra, 2=lissajous), hasVideoIn, hasDisplaceIn, hasAudio]
  params1: vec4<f32>,              // [aspect, timeSec, degaussAgeSec, degaussStrength]
  params2: vec4<f32>,              // [ruttDepth, scanlineCount, beamThickness, beamIntensity]
  params3: vec4<f32>,              // [pitchRad, yawRad, rollRad, zoom]
  params4: vec4<f32>,              // [yokeHSize, yokeVSize, yokeRotateRad, keystone]
  params5: vec4<f32>,              // [pincushion, coilCrosstalk, audioYokeH, audioYokeV]
  params6: vec4<f32>,              // [convergence, purityShift, verticalLinesFlag, 0.0]
  params7: vec4<f32>,              // [magnet1X, magnet1Y, magnet1Strength, magnet1Radius]
  params8: vec4<f32>,              // [magnet2X, magnet2Y, magnet2Strength, magnet2Radius]
  params9: vec4<f32>,              // [texWidth, texHeight, 0.0, 0.0]
  audioSamples: array<vec4<f32>, 16>,
};

struct StageOutput {
  @location(0) videoOut: vec4<f32>,
  @location(1) matteOut: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: TubeYokeUniforms;
@group(0) @binding(1) var inTex: texture_2d<f32>;
@group(0) @binding(2) var displaceTex: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

fn getAudioBin(idx: i32) -> f32 {
  let clamped = clamp(idx, 0, 63);
  let vecIdx = clamped / 4;
  let comp = clamped - vecIdx * 4;
  let v = u.audioSamples[vecIdx];
  if (comp == 0) { return v.x; }
  if (comp == 1) { return v.y; }
  if (comp == 2) { return v.z; }
  return v.w;
}

fn sampleAudio(tRaw: f32) -> f32 {
  let f = clamp(tRaw, 0.0, 1.0) * 63.0;
  let i0 = i32(floor(f));
  let i1 = min(63, i0 + 1);
  let frac = f - f32(i0);
  return mix(getAudioBin(i0), getAudioBin(i1), frac);
}

fn evalDegauss(uv: vec2<f32>, age: f32, strength: f32) -> vec3<f32> {
  if (age < 0.0 || age > 1.8 || strength <= 0.001) {
    return vec3<f32>(0.0);
  }
  let aspect = max(0.1, u.params1.x);
  let c = (uv - vec2<f32>(0.5)) * vec2<f32>(aspect, 1.0);
  let r = length(c) + 0.0001;
  let dir = c / r;
  let env = exp(-age * 2.75) * strength;
  let wave = sin(age * 26.0 - r * 12.0);
  let wobble = env * wave * 0.075;
  let perp = vec2<f32>(-dir.y, dir.x);
  let disp = (dir * 0.65 + perp * 0.45) * wobble;
  let purity = env * (0.65 + 0.35 * sin(age * 18.0 - r * 9.0));
  return vec3<f32>(disp.x, disp.y, purity);
}

fn evalSingleMagnet(uv: vec2<f32>, mx: f32, my: f32, strength: f32, radius: f32) -> vec3<f32> {
  if (abs(strength) <= 0.001) {
    return vec3<f32>(0.0);
  }
  let aspect = max(0.1, u.params1.x);
  let delta = (uv - vec2<f32>(mx, my)) * vec2<f32>(aspect, 1.0);
  let dist = length(delta);
  let rad = max(0.05, radius);
  let falloff = exp(-(dist * dist) / (rad * rad * 0.55));
  let safeDir = delta / max(0.015, dist);
  // Lorentz swirl + radial push/pull
  let swirl = vec2<f32>(-safeDir.y, safeDir.x);
  let disp = (swirl * 0.8 + safeDir * 0.45) * (strength * falloff * 0.16);
  let fieldMag = abs(strength) * falloff;
  return vec3<f32>(disp.x, disp.y, fieldMag);
}

fn evalMagnetField(uv: vec2<f32>) -> vec3<f32> {
  let m1 = evalSingleMagnet(uv, u.params7.x, u.params7.y, u.params7.z, u.params7.w);
  let m2 = evalSingleMagnet(uv, u.params8.x, u.params8.y, u.params8.z, u.params8.w);
  return m1 + m2;
}

fn applyPurityShift(rgb: vec3<f32>, fieldMag: f32, purityAmt: f32) -> vec3<f32> {
  let amount = fieldMag * purityAmt;
  if (amount <= 0.002) {
    return rgb;
  }
  let luma = dot(rgb, vec3<f32>(0.299, 0.587, 0.114));
  let phase = amount * 3.8;
  // Shadow-mask RGB phosphor triad mislanding
  let triadShift = vec3<f32>(
    0.5 + 0.5 * cos(phase),
    0.5 + 0.5 * cos(phase + 2.094395),
    0.5 + 0.5 * cos(phase + 4.18879)
  );
  let purityTint = mix(vec3<f32>(1.0), triadShift * 1.45, clamp(amount * 0.85, 0.0, 1.0));
  let iridescent = rgb * purityTint + triadShift * (luma * clamp(amount * 0.35, 0.0, 0.55));
  return clamp(iridescent, vec3<f32>(0.0), vec3<f32>(1.0));
}

fn evalStandaloneGrid(uv: vec2<f32>, timeSec: f32, hasAudio: bool) -> vec3<f32> {
  let c = uv - vec2<f32>(0.5);
  let aspect = max(0.1, u.params1.x);
  let ac = vec2<f32>(c.x * aspect, c.y);
  let grid = abs(fract(uv * vec2<f32>(12.0, 9.0) + 0.5) - 0.5);
  let lineX = smoothstep(0.045, 0.01, grid.x);
  let lineY = smoothstep(0.045, 0.01, grid.y);
  let gridVal = max(lineX, lineY);

  let r = length(ac);
  let ring = smoothstep(0.018, 0.004, abs(r - 0.38)) + smoothstep(0.014, 0.003, abs(r - 0.18));
  let waveY = 0.5 + 0.22 * sin(uv.x * TAU * 2.0 + timeSec * 2.4) + select(0.0, sampleAudio(uv.x) * 0.22, hasAudio);
  let beam = smoothstep(0.025, 0.004, abs(uv.y - waveY));

  let gridCol = vec3<f32>(0.12, 0.65, 0.55) * gridVal * 0.7 + vec3<f32>(0.25, 0.95, 0.7) * ring * 0.85;
  let beamCol = vec3<f32>(0.45, 1.0, 0.85) * beam * 1.1;
  return clamp(gridCol + beamCol, vec3<f32>(0.0), vec3<f32>(1.0));
}
`;

export const TubeYokeRasterWGSL = /* wgsl */ `
${TUBE_YOKE_SHARED_WGSL}

fn sampleSource(uv: vec2<f32>, hasVideoIn: bool, timeSec: f32, hasAudio: bool) -> vec3<f32> {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec3<f32>(0.0);
  }
  if (hasVideoIn) {
    return textureSampleLevel(inTex, smp, uv, 0.0).rgb;
  }
  return evalStandaloneGrid(uv, timeSec, hasAudio);
}

fn deflectCoord(uv: vec2<f32>, audioVal: f32) -> vec2<f32> {
  let yokeHSize = max(0.015, u.params4.x);
  let yokeVSize = max(0.015, u.params4.y);
  let yokeRot = u.params4.z;
  let keystone = u.params4.w;
  let pincushion = u.params5.x;
  let crosstalk = u.params5.y;
  let audioYokeH = u.params5.z;
  let audioYokeV = u.params5.w;

  var p = uv - vec2<f32>(0.5);

  // Audio-to-yoke coil Wobbulator drive
  p.x += audioVal * audioYokeH * 0.18;
  p.y += audioVal * audioYokeV * 0.14;

  // Inverse H/V coil scale (collapse zooms center inward -> outside goes black)
  p.x = p.x / yokeHSize;
  p.y = p.y / yokeVSize;

  // Keystone & Coil Crosstalk
  p.x = p.x / max(0.25, 1.0 + p.y * keystone * 0.85);
  p = vec2<f32>(p.x + p.y * crosstalk * 0.45, p.y - p.x * crosstalk * 0.45);

  // Pincushion / Barrel
  let r2 = dot(p, p);
  p = p * (1.0 + pincushion * r2 * 1.15);

  // Physical Yoke Rotation
  let c = cos(-yokeRot);
  let s = sin(-yokeRot);
  p = vec2<f32>(p.x * c - p.y * s, p.x * s + p.y * c);

  return p + vec2<f32>(0.5);
}

@fragment
fn fs_main(@location(0) uv: vec2<f32>) -> StageOutput {
  let mode = i32(round(u.params0.x));           // 0=yoke_raster, 2=lissajous
  let hasVideoIn = u.params0.y > 0.5;
  let hasAudio = u.params0.w > 0.5;
  let aspect = max(0.1, u.params1.x);
  let timeSec = u.params1.y;
  let degaussAge = u.params1.z;
  let degaussStr = u.params1.w;

  let yokeHSize = max(0.015, u.params4.x);
  let yokeVSize = max(0.015, u.params4.y);
  let convergence = max(0.0, u.params6.x);
  let purityShift = max(0.0, u.params6.y);

  let audioVal = select(sin(uv.y * TAU * 3.0 + timeSec * 4.0) * 0.35, sampleAudio(uv.y), hasAudio);
  let mag = evalMagnetField(uv);
  let deg = evalDegauss(uv, degaussAge, degaussStr);

  // Deflected raster coordinate
  let magOffset = vec2<f32>(mag.x + deg.x, mag.y + deg.y);
  let baseUV = deflectCoord(uv - magOffset, audioVal);

  var col = vec3<f32>(0.0);

  if (mode == 2) {
    // X-Y Lissajous / Harmonic Vector Beam subjected to yoke collapse & magnets
    let p = (baseUV - vec2<f32>(0.5)) * vec2<f32>(aspect, 1.0);
    var minDist = 10.0;
    for (var i = 0; i < 48; i = i + 1) {
      let t = f32(i) / 48.0;
      let a = sampleAudio(t);
      let aNext = sampleAudio(fract(t + 0.18));
      let lx = select(sin(t * TAU * 3.0 + timeSec * 1.7) * 0.36, a * 0.42 + sin(t * TAU * 2.0 + timeSec) * 0.18, hasAudio);
      let ly = select(cos(t * TAU * 2.0 - timeSec * 1.3) * 0.36, aNext * 0.42 + cos(t * TAU * 3.0 - timeSec) * 0.18, hasAudio);
      minDist = min(minDist, length(p - vec2<f32>(lx, ly)));
    }
    let beamCore = exp(-minDist * minDist * 3800.0) * 1.4;
    let beamHalo = exp(-minDist * 18.0) * 0.45;
    let srcTint = select(vec3<f32>(0.3, 1.0, 0.72), sampleSource(baseUV, true, timeSec, hasAudio) * 0.65 + vec3<f32>(0.25, 0.9, 0.7), hasVideoIn);
    col = srcTint * (beamCore + beamHalo) * max(0.4, u.params2.w);
  } else {
    // CRT Yoke Raster with RGB corner misconvergence + magnetic Lorentz beam separation
    let cc = baseUV - vec2<f32>(0.5);
    let convOffset = cc * (convergence * 0.025) + magOffset * (0.18 * purityShift);
    let r = sampleSource(baseUV + convOffset, hasVideoIn, timeSec, hasAudio).r;
    let g = sampleSource(baseUV, hasVideoIn, timeSec, hasAudio).g;
    let b = sampleSource(baseUV - convOffset, hasVideoIn, timeSec, hasAudio).b;
    col = vec3<f32>(r, g, b);
  }

  // Energy-conserving phosphor bloom on H/V Deflection Collapse
  let hCollapse = clamp((0.28 - yokeHSize) / 0.265, 0.0, 1.0);
  let vCollapse = clamp((0.28 - yokeVSize) / 0.265, 0.0, 1.0);
  if (hCollapse > 0.0 || vCollapse > 0.0) {
    let distCenter = abs(uv - magOffset - vec2<f32>(0.5));
    let hLineGlow = exp(-distCenter.x * 85.0) * hCollapse * 1.65;
    let vLineGlow = exp(-distCenter.y * 85.0) * vCollapse * 1.65;
    let spotGlow = exp(-dot(distCenter, distCenter) * 900.0) * (hCollapse * vCollapse) * 2.5;
    col += vec3<f32>(0.85, 0.95, 1.0) * (hLineGlow + vLineGlow + spotGlow);
  }

  // Shadow-mask RGB magnetic purity rings
  let totalField = mag.z + deg.z;
  col = applyPurityShift(col, totalField, purityShift);

  var out: StageOutput;
  out.videoOut = vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
  let outLuma = dot(out.videoOut.rgb, vec3<f32>(0.299, 0.587, 0.114));
  out.matteOut = vec4<f32>(vec3<f32>(outLuma), 1.0);
  return out;
}
`;

export const TubeYokeRuttWGSL = /* wgsl */ `
${TUBE_YOKE_SHARED_WGSL}

struct RuttVertexOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) color: vec3<f32>,
  @location(1) localV: f32,
  @location(2) fieldMag: f32,
  @location(3) collapseBoost: f32,
};

struct RuttSample {
  clipPos: vec4<f32>,
  color: vec3<f32>,
  fieldMag: f32,
};

fn rotate3D(p: vec3<f32>, pitch: f32, yaw: f32, roll: f32) -> vec3<f32> {
  // Roll (Z)
  let cr = cos(roll);
  let sr = sin(roll);
  let p1 = vec3<f32>(p.x * cr - p.y * sr, p.x * sr + p.y * cr, p.z);
  // Yaw (Y)
  let cy = cos(yaw);
  let sy = sin(yaw);
  let p2 = vec3<f32>(p1.x * cy + p1.z * sy, p1.y, -p1.x * sy + p1.z * cy);
  // Pitch (X)
  let cp = cos(pitch);
  let sp = sin(pitch);
  return vec3<f32>(p2.x, p2.y * cp - p2.z * sp, p2.y * sp + p2.z * cp);
}

fn evalScanVertex(uCoord: f32, vCoord: f32) -> RuttSample {
  let hasVideoIn = u.params0.y > 0.5;
  let hasDisplaceIn = u.params0.z > 0.5;
  let hasAudio = u.params0.w > 0.5;
  let aspect = max(0.1, u.params1.x);
  let timeSec = u.params1.y;
  let degaussAge = u.params1.z;
  let degaussStr = u.params1.w;

  let ruttDepth = u.params2.x;
  let pitch = u.params3.x;
  let yaw = u.params3.y;
  let roll = u.params3.z;
  let zoom = max(0.25, u.params3.w);

  let yokeHSize = max(0.015, u.params4.x);
  let yokeVSize = max(0.015, u.params4.y);
  let yokeRot = u.params4.z;
  let keystone = u.params4.w;
  let pincushion = u.params5.x;
  let crosstalk = u.params5.y;
  let audioYokeH = u.params5.z;
  let audioYokeV = u.params5.w;

  let uv = vec2<f32>(uCoord, vCoord);
  var srcCol = vec3<f32>(0.0);
  if (hasVideoIn) {
    srcCol = textureSampleLevel(inTex, smp, uv, 0.0).rgb;
  } else {
    srcCol = evalStandaloneGrid(uv, timeSec, hasAudio);
  }

  var dispLuma = dot(srcCol, vec3<f32>(0.299, 0.587, 0.114));
  if (hasDisplaceIn) {
    let dCol = textureSampleLevel(displaceTex, smp, uv, 0.0).rgb;
    dispLuma = dot(dCol, vec3<f32>(0.299, 0.587, 0.114));
  }

  let audioVal = select(0.0, sampleAudio(uCoord), hasAudio);

  // Forward deflection yoke geometry
  var p = (uv - vec2<f32>(0.5)) * vec2<f32>(aspect, 1.0);
  p.y = -p.y; // NDC Y-up

  let cy = cos(yokeRot);
  let sy = sin(yokeRot);
  p = vec2<f32>(p.x * cy - p.y * sy, p.x * sy + p.y * cy);

  let r2 = dot(p, p);
  p = p / max(0.25, 1.0 + pincushion * r2 * 0.65);
  p = vec2<f32>(p.x + p.y * crosstalk * 0.35, p.y - p.x * crosstalk * 0.35);
  p.x = p.x * max(0.25, 1.0 + p.y * keystone * 0.65);

  p.x = p.x * yokeHSize + audioVal * audioYokeH * 0.16;
  p.y = p.y * yokeVSize + audioVal * audioYokeV * 0.16;

  // Magnetic dipoles & degauss coil
  let mag = evalMagnetField(uv);
  let deg = evalDegauss(uv, degaussAge, degaussStr);
  p.x += (mag.x + deg.x) * aspect;
  p.y -= (mag.y + deg.y);

  let z = (dispLuma - 0.35) * ruttDepth * 0.65;
  let rotP = rotate3D(vec3<f32>(p.x, p.y, z), pitch, yaw, roll);

  let zProj = max(0.35, 2.35 - rotP.z);
  let scale = (zoom * 1.85) / zProj;
  let ndcXY = vec2<f32>(rotP.x / aspect, rotP.y) * scale;

  var out: RuttSample;
  out.clipPos = vec4<f32>(ndcXY, 0.0, 1.0);
  out.color = srcCol;
  out.fieldMag = mag.z + deg.z;
  return out;
}

@vertex
fn vs_main(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> RuttVertexOut {
  let SEGMENTS: u32 = 160u;
  let lineCount = max(8u, u32(round(u.params2.y)));
  let isVert = iid >= lineCount;
  let lineIdx = select(iid, iid - lineCount, isVert);
  let lineT = (f32(lineIdx) + 0.5) / f32(lineCount);

  let seg = vid / 6u;
  let corner = vid % 6u;
  let t0 = f32(seg) / f32(SEGMENTS);
  let t1 = f32(seg + 1u) / f32(SEGMENTS);

  let uv0 = select(vec2<f32>(t0, lineT), vec2<f32>(lineT, t0), isVert);
  let uv1 = select(vec2<f32>(t1, lineT), vec2<f32>(lineT, t1), isVert);

  let s0 = evalScanVertex(uv0.x, uv0.y);
  let s1 = evalScanVertex(uv1.x, uv1.y);

  let dir = s1.clipPos.xy - s0.clipPos.xy;
  let len = max(0.0001, length(dir));
  let normal = vec2<f32>(-dir.y, dir.x) / len;

  let texH = max(120.0, u.params9.w);
  let halfWidthNdc = (max(0.3, u.params2.z) * 2.2) / texH;

  // Triangle strip quad expansion: (0,0), (1,0), (0,1), (0,1), (1,0), (1,1)
  var along = 0.0;
  var side = -1.0;
  if (corner == 1u || corner == 4u) {
    along = 1.0;
    side = -1.0;
  } else if (corner == 2u || corner == 3u) {
    along = 0.0;
    side = 1.0;
  } else if (corner == 5u) {
    along = 1.0;
    side = 1.0;
  }

  let basePos = mix(s0.clipPos.xy, s1.clipPos.xy, along);
  let finalPos = basePos + normal * (side * halfWidthNdc);

  let hCollapse = clamp((0.28 - max(0.015, u.params4.x)) / 0.265, 0.0, 1.0);
  let vCollapse = clamp((0.28 - max(0.015, u.params4.y)) / 0.265, 0.0, 1.0);

  var out: RuttVertexOut;
  out.pos = vec4<f32>(finalPos, 0.0, 1.0);
  out.color = mix(s0.color, s1.color, along);
  out.localV = side;
  out.fieldMag = mix(s0.fieldMag, s1.fieldMag, along);
  out.collapseBoost = 1.0 + (hCollapse + vCollapse) * 0.75;
  return out;
}

@fragment
fn fs_main(
  @location(0) color: vec3<f32>,
  @location(1) localV: f32,
  @location(2) fieldMag: f32,
  @location(3) collapseBoost: f32
) -> StageOutput {
  let beamIntensity = max(0.1, u.params2.w);
  let purityShift = max(0.0, u.params6.y);

  let beamProfile = exp(-localV * localV * 3.8);
  var col = applyPurityShift(color, fieldMag, purityShift) * (beamProfile * beamIntensity * collapseBoost);
  col = clamp(col, vec3<f32>(0.0), vec3<f32>(1.0));

  var out: StageOutput;
  out.videoOut = vec4<f32>(col, 1.0);
  let outLuma = dot(col, vec3<f32>(0.299, 0.587, 0.114));
  out.matteOut = vec4<f32>(vec3<f32>(outLuma), 1.0);
  return out;
}
`;
