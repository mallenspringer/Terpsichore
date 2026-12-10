export const TopoStreamWGSL = /* wgsl */ `
struct TopoStreamUniforms {
  res: vec4<f32>,       // width, height, aspect, time
  field: vec4<f32>,     // scale, curlStrength, octaves, phase
  stream: vec4<f32>,    // streamDensity, streamLength, contourLevels, lineWidth
  modes: vec4<f32>,     // fieldMode, renderStyle, colorMode, contrast
  videoCtrl: vec4<f32>, // videoMode, videoMix, hasVideo, pulseEnv
  extra: vec4<f32>,     // bgOpacity, hasPalette, seedOffset, audioEnv
  lineColor: vec4<f32>,
  bgColor: vec4<f32>,
  palette0: vec4<f32>,
  palette1: vec4<f32>,
  palette2: vec4<f32>,
  palette3: vec4<f32>,
  palette4: vec4<f32>,
  pad0: vec4<f32>,
  pad1: vec4<f32>,
  pad2: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: TopoStreamUniforms;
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

fn hash21(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031);
  p3 = p3 + dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn valueNoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u2 = f * f * (3.0 - 2.0 * f);
  let a = hash21(i + vec2<f32>(0.0, 0.0));
  let b = hash21(i + vec2<f32>(1.0, 0.0));
  let c = hash21(i + vec2<f32>(0.0, 1.0));
  let d = hash21(i + vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, u2.x), mix(c, d, u2.x), u2.y);
}

// Analytical-gradient 2D value noise: returns (val, dVal/dx, dVal/dy)
fn valueNoiseGrad(p: vec2<f32>) -> vec3<f32> {
  let i = floor(p);
  let f = fract(p);
  let u2 = f * f * (3.0 - 2.0 * f);
  let du = 6.0 * f * (1.0 - f);

  let a = hash21(i + vec2<f32>(0.0, 0.0));
  let b = hash21(i + vec2<f32>(1.0, 0.0));
  let c = hash21(i + vec2<f32>(0.0, 1.0));
  let d = hash21(i + vec2<f32>(1.0, 1.0));

  let k0 = a;
  let k1 = b - a;
  let k2 = c - a;
  let k3 = a - b - c + d;

  let val = k0 + k1 * u2.x + k2 * u2.y + k3 * u2.x * u2.y;
  let dx = du.x * (k1 + k3 * u2.y);
  let dy = du.y * (k2 + k3 * u2.x);
  return vec3<f32>(val, dx, dy);
}

// Analytical-gradient FBM: returns (val, dVal/dx, dVal/dy)
fn fbm2Grad(pInit: vec2<f32>, octaves: u32) -> vec3<f32> {
  var p = pInit;
  var sum = 0.0;
  var grad = vec2<f32>(0.0, 0.0);
  var amp = 0.5;
  var norm = 0.0;
  var m = mat2x2<f32>(1.0, 0.0, 0.0, 1.0);
  let rotStep = mat2x2<f32>(0.8, 0.6, -0.6, 0.8);
  let maxOct = min(5u, max(1u, octaves));
  for (var i = 0u; i < maxOct; i = i + 1u) {
    let ng = valueNoiseGrad(p);
    sum = sum + amp * ng.x;
    grad = grad + amp * (transpose(m) * ng.yz);
    norm = norm + amp;
    p = rotStep * (p * 2.03) + vec2<f32>(17.1, 31.7);
    m = rotStep * (m * 2.03);
    amp = amp * 0.5;
  }
  let invN = 1.0 / max(0.001, norm);
  return vec3<f32>(sum * invN, grad.x * invN, grad.y * invN);
}

// Single-pass elevation + curl vector field: returns (elevation, curlX, curlY)
fn evalFieldGrad(p: vec2<f32>, phase: f32, fieldMode: u32, octaves: u32, curlStr: f32, seedOff: f32) -> vec3<f32> {
  let q = p + vec2<f32>(seedOff * 3.7, seedOff * 5.3) + vec2<f32>(phase * 0.14, -phase * 0.11);
  let fg = fbm2Grad(q, octaves);
  var elev = fg.x;
  var dhdx = fg.y;
  var dhdy = fg.z;

  if (fieldMode == 0u) {
    // Curl turbulence
    elev = fg.x;
    dhdx = fg.y * (1.0 + curlStr * 0.65);
    dhdy = fg.z * (1.0 + curlStr * 0.65);
  } else if (fieldMode == 1u) {
    // Dipole vortex
    let r1 = p - vec2<f32>(-0.55, 0.15);
    let r2 = p - vec2<f32>(0.55, -0.15);
    let d1Sq = dot(r1, r1) + 0.08;
    let d2Sq = dot(r2, r2) + 0.08;
    let d1 = sqrt(d1Sq);
    let d2 = sqrt(d2Sq);
    let pot = 0.35 / d1 - 0.35 / d2;
    elev = clamp(0.5 + 0.28 * pot + (fg.x - 0.5) * curlStr * 0.45, 0.0, 1.0);
    // Curl of potential + explicit swirl
    let swirl1 = vec2<f32>(-r1.y, r1.x) / d1Sq;
    let swirl2 = vec2<f32>(r2.y, -r2.x) / d2Sq;
    let curlNoise = vec2<f32>(fg.z, -fg.y) * curlStr * 0.45;
    let v = (swirl1 + swirl2) * 0.35 + curlNoise;
    return vec3<f32>(elev, v.x, v.y);
  } else if (fieldMode == 2u) {
    // Saddle-node hyperbolic terrain
    let saddle = 0.35 * (p.x * p.x - p.y * p.y);
    elev = clamp(0.5 + saddle + (fg.x - 0.5) * curlStr * 0.55, 0.0, 1.0);
    let v = vec2<f32>(p.x, -p.y) * 0.45 + vec2<f32>(fg.z, -fg.y) * curlStr * 0.55;
    return vec3<f32>(elev, v.x, v.y);
  } else if (fieldMode == 3u) {
    // Harmonic terrain
    let ax = p.x * 2.4 + phase * 0.4;
    let ay = p.y * 2.4 - phase * 0.3;
    let ab = (p.x + p.y) * 1.8 - phase * 0.25;
    let h1 = sin(ax) * cos(ay);
    let h2 = sin(ab) * 0.5;
    elev = clamp(0.5 + 0.25 * (h1 + h2) + (fg.x - 0.5) * curlStr * 0.4, 0.0, 1.0);
    let gx = 0.25 * (2.4 * cos(ax) * cos(ay) + 0.9 * cos(ab)) + fg.y * curlStr * 0.4;
    let gy = 0.25 * (-2.4 * sin(ax) * sin(ay) + 0.9 * cos(ab)) + fg.z * curlStr * 0.4;
    return vec3<f32>(elev, gy, -gx);
  } else {
    // 4: Magnetic ribbons
    let r = length(p);
    let ang = atan2(p.y, p.x);
    let arg = ang * 2.0 + r * 3.0 - phase * 0.4;
    let env = exp(-r * 0.45);
    let mag = sin(arg) * env;
    elev = clamp(0.5 + 0.45 * mag + (fg.x - 0.5) * curlStr * 0.4, 0.0, 1.0);
    let invR2 = 1.0 / max(0.02, dot(p, p));
    let dArgDx = -2.0 * p.y * invR2 + 3.0 * p.x / max(0.05, r);
    let dArgDy = 2.0 * p.x * invR2 + 3.0 * p.y / max(0.05, r);
    let gx = 0.45 * env * (cos(arg) * dArgDx - 0.45 * sin(arg) * p.x / max(0.05, r)) + fg.y * curlStr * 0.4;
    let gy = 0.45 * env * (cos(arg) * dArgDy - 0.45 * sin(arg) * p.y / max(0.05, r)) + fg.z * curlStr * 0.4;
    return vec3<f32>(elev, gy, -gx);
  }

  return vec3<f32>(elev, dhdy, -dhdx);
}

fn normDir(v: vec2<f32>) -> vec2<f32> {
  let mag = length(v);
  if (mag < 1e-4) {
    return vec2<f32>(1.0, 0.0);
  }
  return v / mag;
}

fn carrierSignal(p: vec2<f32>, density: f32, phase: f32, seedOff: f32) -> f32 {
  let q = p * density + vec2<f32>(seedOff * 11.3, seedOff * 7.9);
  let n = valueNoise(q);
  let stripes = 0.5 + 0.5 * sin(q.x * 1.9 + n * 4.2 - phase * 2.2);
  return mix(n, stripes, 0.45);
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
  let scale = max(0.4, u.field.x);
  let curlStr = max(0.0, u.field.y);
  let octaves = u32(round(clamp(u.field.z, 1.0, 5.0)));
  let phase = u.field.w;

  let density = max(2.0, u.stream.x);
  let streamLen = clamp(u.stream.y, 0.1, 1.5);
  let contourLevels = max(2.0, u.stream.z);
  let lineWidth = clamp(u.stream.w, 0.3, 3.0);

  let fieldMode = u32(round(u.modes.x));
  let renderStyle = u32(round(u.modes.y));
  let colorMode = u32(round(u.modes.z));
  let contrast = max(0.4, u.modes.w);

  let videoMode = u32(round(u.videoCtrl.x));
  let videoMix = u.videoCtrl.y;
  let hasVideo = u.videoCtrl.z > 0.5;
  let pulseEnv = u.videoCtrl.w;

  let bgOpacity = clamp(u.extra.x, 0.0, 1.0);
  let hasPalette = u.extra.y > 0.5;
  let seedOff = u.extra.z;

  let p = vec2<f32>((in.uv.x - 0.5) * aspect, in.uv.y - 0.5) * scale;

  var vidSample = vec4<f32>(0.0);
  var vidLuma = 0.0;
  var vidSteer = vec2<f32>(0.0);
  if (hasVideo) {
    vidSample = textureSampleLevel(videoTex, texSampler, in.uv, 0.0);
    let lumaW = vec3<f32>(0.299, 0.587, 0.114);
    vidLuma = dot(vidSample.rgb, lumaW);
    if (videoMode == 2u) {
      let du = vec2<f32>(0.004, 0.0);
      let dv = vec2<f32>(0.0, 0.004);
      let lx1 = dot(textureSampleLevel(videoTex, texSampler, clamp(in.uv + du, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb, lumaW);
      let lx0 = dot(textureSampleLevel(videoTex, texSampler, clamp(in.uv - du, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb, lumaW);
      let ly1 = dot(textureSampleLevel(videoTex, texSampler, clamp(in.uv + dv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb, lumaW);
      let ly0 = dot(textureSampleLevel(videoTex, texSampler, clamp(in.uv - dv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb, lumaW);
      vidSteer = vec2<f32>(ly1 - ly0, -(lx1 - lx0)) * 28.0;
    }
  }

  let centerField = evalFieldGrad(p, phase, fieldMode, octaves, curlStr, seedOff);
  var elev = centerField.x;
  if (hasVideo && videoMode == 1u) {
    elev = clamp(mix(elev, vidLuma, videoMix * 0.75), 0.0, 1.0);
  }

  var centerVel = centerField.yz;
  if (hasVideo && videoMode == 2u) {
    centerVel = mix(centerVel, vidSteer, videoMix);
  }
  let dirCenter = normDir(centerVel);

  // Fast 5-step bidirectional analytical-gradient LIC
  let advOct = min(2u, octaves);
  let stepDist = (0.032 * streamLen) / max(0.5, scale * 0.35);
  let advPhase = phase + pulseEnv * 1.5;
  var licSum = carrierSignal(p, density, advPhase, seedOff);
  var licWeight = 1.0;

  var pf = p;
  var pb = p;
  var vf = dirCenter;
  var vb = dirCenter;
  for (var i = 1; i <= 5; i = i + 1) {
    let w = 1.0 - f32(i) / 6.0;
    pf = pf + vf * stepDist;
    licSum = licSum + carrierSignal(pf, density, advPhase, seedOff) * w;
    pb = pb - vb * stepDist;
    licSum = licSum + carrierSignal(pb, density, advPhase, seedOff) * w;
    licWeight = licWeight + 2.0 * w;

    if (i < 5) {
      var gf = evalFieldGrad(pf, phase, fieldMode, advOct, curlStr, seedOff).yz;
      var gb = evalFieldGrad(pb, phase, fieldMode, advOct, curlStr, seedOff).yz;
      if (hasVideo && videoMode == 2u) {
        gf = mix(gf, vidSteer, videoMix);
        gb = mix(gb, vidSteer, videoMix);
      }
      vf = normDir(gf);
      vb = normDir(gb);
    }
  }

  let licNorm = clamp((licSum / licWeight - 0.5) * contrast + 0.5, 0.0, 1.0);
  let streamRidge = smoothstep(0.45 - 0.12 * lineWidth, 0.85, licNorm);

  // Topographic contour isolines (minor + every-5th major index line)
  let scaledElev = elev * contourLevels;
  let contourFrac = abs(fract(scaledElev - 0.5) - 0.5);
  let contourFw = max(0.015, fwidth(scaledElev) * 1.15);
  let minorLine = 1.0 - smoothstep(0.04 * lineWidth, 0.04 * lineWidth + contourFw, contourFrac);

  let majorScaled = scaledElev * 0.2;
  let majorFrac = abs(fract(majorScaled - 0.5) - 0.5);
  let majorFw = max(0.01, fwidth(majorScaled) * 1.25);
  let majorLine = 1.0 - smoothstep(0.03 * lineWidth, 0.03 * lineWidth + majorFw, majorFrac);

  let contourMask = clamp(max(minorLine * 0.72, majorLine), 0.0, 1.0);

  // Vector ribbons
  let ribbonCoord = elev * contourLevels * 0.5 + licNorm * 1.2;
  let ribbonBand = 0.5 + 0.5 * sin(ribbonCoord * 6.283185);
  let ribbonMask = smoothstep(0.25, 0.75, ribbonBand);

  var patternVal = streamRidge;
  if (renderStyle == 1u) {
    patternVal = contourMask;
  } else if (renderStyle == 2u) {
    patternVal = clamp(max(streamRidge * 0.82, contourMask), 0.0, 1.0);
  } else if (renderStyle == 3u) {
    patternVal = clamp(mix(ribbonMask, streamRidge, 0.45), 0.0, 1.0);
  }

  if (hasVideo && videoMode == 4u) {
    patternVal = patternVal * mix(1.0, vidLuma, videoMix);
  }

  let flowAngle = atan2(dirCenter.y, dirCenter.x) / 6.283185 + 0.5;
  var fgRgb = u.lineColor.rgb;
  var bgRgb = u.bgColor.rgb;

  if (colorMode == 0u) {
    // Topo Atlas
    let lowCol = vec3<f32>(0.05, 0.22, 0.36);
    let midCol = vec3<f32>(0.13, 0.58, 0.52);
    let highCol = vec3<f32>(0.93, 0.78, 0.42);
    let peakCol = vec3<f32>(0.98, 0.96, 0.90);
    var terrain = mix(lowCol, midCol, smoothstep(0.15, 0.5, elev));
    terrain = mix(terrain, highCol, smoothstep(0.5, 0.8, elev));
    terrain = mix(terrain, peakCol, smoothstep(0.8, 0.98, elev));
    fgRgb = mix(terrain, u.lineColor.rgb, clamp(contourMask * 0.65 + streamRidge * 0.35, 0.0, 1.0));
    bgRgb = mix(u.bgColor.rgb, terrain * 0.35, 0.55);
  } else if (colorMode == 1u) {
    // Neon Flow
    let cyanCol = vec3<f32>(0.10, 0.88, 0.96);
    let magCol = vec3<f32>(0.98, 0.22, 0.58);
    fgRgb = mix(cyanCol, magCol, elev);
  } else if (colorMode == 2u) {
    // Ink & Paper
    fgRgb = vec3<f32>(0.09, 0.10, 0.13);
    bgRgb = vec3<f32>(0.95, 0.93, 0.88);
  } else if (colorMode == 3u) {
    // Angle Spectrum
    let hue = flowAngle * 6.283185;
    fgRgb = 0.55 + 0.45 * cos(hue + vec3<f32>(0.0, 2.094, 4.188));
  } else {
    // Palette input
    if (hasPalette) {
      fgRgb = samplePalette5(fract(elev * 0.85 + flowAngle * 0.25));
    } else {
      fgRgb = mix(u.lineColor.rgb, vec3<f32>(0.98, 0.65, 0.25), elev);
    }
  }

  if (hasVideo && videoMode == 3u) {
    fgRgb = mix(fgRgb, vidSample.rgb, videoMix);
  }

  let outRgb = mix(bgRgb, fgRgb, patternVal);
  let outAlpha = clamp(mix(bgOpacity, 1.0, patternVal), 0.0, 1.0);

  var out: FragOut;
  out.color = vec4<f32>(outRgb, outAlpha);
  out.matte = vec4<f32>(patternVal, patternVal, patternVal, outAlpha);
  return out;
}
`;
