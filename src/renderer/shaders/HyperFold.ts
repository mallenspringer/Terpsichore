// WGSL Shader for HyperFold:
// Infinite-Zoom Fractals, Hyperbolic Tessellations, Kaleidoscopic IFS,
// Morphing Voronoi-Delaunay Duals & 3D Raymarched Folding Cathedrals.

export const HyperFoldWGSL = /* wgsl */ `
struct HyperFoldUniforms {
  geom: vec4<f32>,         // preset(0..4), colorMode(0..4), zoomPhase, zoomScale
  fold: vec4<f32>,         // symmetryOrder, iterations, foldAngleRad, morph
  motion: vec4<f32>,       // warpAmount, rotPhase, tiltX, tiltY
  shade: vec4<f32>,        // depthFog, paletteShift, paletteCycles, edgeGlow
  video: vec4<f32>,        // contrast, bgOpacity, hasVideo(0/1), videoMix
  res: vec4<f32>,          // canvasW, canvasH, hasPalette(0/1), paletteCount
  pulse: vec4<f32>,        // pulseEnergy(0..1), invertFlag(0/1), timeSec, aspect
  paletteColors: array<vec4<f32>, 8>,
  outline: vec4<f32>,      // rgb + width (0 when disabled)
};

@group(0) @binding(0) var<uniform> u: HyperFoldUniforms;
@group(0) @binding(1) var videoTex: texture_2d<f32>;
@group(0) @binding(2) var videoSampler: sampler;

struct VertexOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

struct FragOut {
  @location(0) color: vec4<f32>,
  @location(1) matte: vec4<f32>,
};

struct FoldEval {
  val: f32,
  edge: f32,
  depth: f32,
  trapUV: vec2<f32>,
  mask: f32,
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

fn rot2(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(vec2<f32>(c, s), vec2<f32>(-s, c));
}

fn hash22(p: vec2<f32>) -> vec2<f32> {
  let p3 = fract(vec3<f32>(p.x, p.y, p.x) * vec3<f32>(0.1031, 0.1030, 0.0973));
  let p4 = p3 + dot(p3, vec3<f32>(p3.y + 33.33, p3.z + 33.33, p3.x + 33.33));
  return fract((p4.xx + p4.yz) * p4.zy);
}

fn hash21(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn hsl2rgb(h: f32, s: f32, l: f32) -> vec3<f32> {
  let c = (1.0 - abs(2.0 * l - 1.0)) * s;
  let hp = fract(h) * 6.0;
  let x = c * (1.0 - abs(hp % 2.0 - 1.0));
  var rgb = vec3<f32>(0.0);
  if (hp < 1.0) { rgb = vec3<f32>(c, x, 0.0); }
  else if (hp < 2.0) { rgb = vec3<f32>(x, c, 0.0); }
  else if (hp < 3.0) { rgb = vec3<f32>(0.0, c, x); }
  else if (hp < 4.0) { rgb = vec3<f32>(0.0, x, c); }
  else if (hp < 5.0) { rgb = vec3<f32>(x, 0.0, c); }
  else { rgb = vec3<f32>(c, 0.0, x); }
  let m = l - 0.5 * c;
  return rgb + vec3<f32>(m);
}

fn samplePalette(t: f32) -> vec3<f32> {
  let count = u.res.w;
  if (u.res.z < 0.5 || count < 1.0) {
    // Rich cosmic cosine fallback palette
    let a = vec3<f32>(0.5, 0.5, 0.55);
    let b = vec3<f32>(0.48, 0.45, 0.45);
    let c = vec3<f32>(1.0, 1.0, 1.0);
    let d = vec3<f32>(0.0, 0.28, 0.62);
    return clamp(a + b * cos(6.28318 * (c * t + d)), vec3<f32>(0.0), vec3<f32>(1.0));
  }
  let idxF = fract(t) * max(1.0, count - 1.0);
  let i0 = clamp(i32(floor(idxF)), 0, 7);
  let i1 = clamp(i0 + 1, 0, min(7, max(0, i32(count) - 1)));
  let f = fract(idxF);
  return mix(u.paletteColors[i0].rgb, u.paletteColors[i1].rgb, f);
}

fn applyWarpAndTilt(uvIn: vec2<f32>) -> vec2<f32> {
  var p = (uvIn - 0.5) * vec2<f32>(u.pulse.w, 1.0) * 2.0;

  // Perspective 3D tilt projection
  let tx = u.motion.z;
  let ty = u.motion.w;
  let denom = max(0.32, 1.0 + p.y * tx * 0.55 + p.x * ty * 0.55);
  p = vec2<f32>(p.x + ty * 0.25, p.y + tx * 0.25) / denom;

  // Global rotation
  p = rot2(u.motion.y) * p;

  // Optional spiral / domain warp
  let warp = u.motion.x;
  if (warp > 0.001) {
    let r = length(p);
    let twist = warp * (1.8 * sin(r * 3.5 - u.geom.z * 1.5) + r * 1.2);
    p = rot2(twist) * p;
  }

  return p / max(0.15, u.geom.w);
}

// Preset 0: Julia / Mandelbrot Orbit-Trap Hybrid
fn evalJuliaOrbit(pIn: vec2<f32>) -> FoldEval {
  let sym = max(3.0, round(u.fold.x));
  let maxIter = i32(clamp(u.fold.y, 2.0, 16.0));
  let foldAng = u.fold.z;
  let morph = u.fold.w;

  // Seamless log-zoom breathing + continuous phase
  let zLoop = 1.0 + 0.65 * sin(u.geom.z * 0.85);
  var p = pIn * pow(2.0, -zLoop * 1.35);

  // Symmetry fold around origin
  let ang = atan2(p.y, p.x);
  let sector = 6.2831853 / sym;
  let foldedA = abs(((ang % sector) + sector) % sector - sector * 0.5);
  p = vec2<f32>(cos(foldedA), sin(foldedA)) * length(p);

  let cAngle = foldAng + u.geom.z * 0.35;
  let c = mix(
    vec2<f32>(-0.745, 0.186),
    vec2<f32>(0.355 * cos(cAngle), 0.355 * sin(cAngle)) + vec2<f32>(-0.35, 0.15),
    morph
  );

  var z = p * 1.25;
  var minTrap = 1e6;
  var trapPt = vec2<f32>(0.5);
  var smoothIter = 0.0;
  var escaped = false;

  for (var i = 0; i < 16; i = i + 1) {
    if (i >= maxIter) { break; }
    let zx = z.x * z.x - z.y * z.y + c.x;
    let zy = 2.0 * z.x * z.y + c.y;
    z = rot2(foldAng * 0.12) * vec2<f32>(zx, zy);

    let dCross = min(abs(z.x), abs(z.y));
    let dCircle = abs(length(z) - 0.65);
    let dTrap = min(dCross, dCircle);
    if (dTrap < minTrap) {
      minTrap = dTrap;
      trapPt = fract(z * 0.35 + 0.5);
    }

    let r2 = dot(z, z);
    if (r2 > 24.0 && !escaped) {
      smoothIter = f32(i) + 1.0 - log2(max(1.0, log(r2) * 0.5));
      escaped = true;
    }
  }

  let normIter = select(f32(maxIter), smoothIter, escaped) / f32(maxIter);
  let edge = exp(-minTrap * 14.0);
  let depth = clamp(1.0 - normIter, 0.0, 1.0);
  let mask = clamp(select(0.92, 0.35 + 0.65 * (1.0 - normIter), escaped) + edge * 0.4, 0.0, 1.0);
  return FoldEval(normIter + minTrap * 0.5, edge, depth, trapPt, mask);
}

// Preset 1: Hyperbolic Poincare Disk Circle-Inversion Tessellation
fn evalHyperbolicTiling(pIn: vec2<f32>) -> FoldEval {
  let sym = max(3.0, round(u.fold.x));
  let maxIter = i32(clamp(u.fold.y, 2.0, 16.0));
  let foldAng = u.fold.z;
  let morph = u.fold.w;

  // Map plane smoothly into Poincare unit disk (infinite zoom via cyclic hyperbolic Mobius shift)
  var z = pIn * 0.92;
  let r2 = dot(z, z);
  let inDisk = 1.0 - smoothstep(0.96, 1.02, r2);
  if (r2 > 1.0) {
    z = z / (r2 + 0.0001);
  }

  // Hyperbolic translation driven by zoomPhase
  let shiftMag = tanh(0.45 * sin(u.geom.z * 0.9));
  let shiftDir = vec2<f32>(cos(foldAng), sin(foldAng)) * shiftMag;
  // Mobius transform: (z + a) / (1 + conj(a)*z)
  let num = z + shiftDir;
  let den = vec2<f32>(1.0 + shiftDir.x * z.x + shiftDir.y * z.y, shiftDir.x * z.y - shiftDir.y * z.x);
  z = vec2<f32>(
    (num.x * den.x + num.y * den.y),
    (num.y * den.x - num.x * den.y)
  ) / max(0.0001, dot(den, den));

  let sector = 3.14159265 / sym;
  let cR = mix(1.08, 1.35, morph);
  let cCenter = vec2<f32>(cR, 0.0);
  let cRadius2 = cR * cR - 1.0;

  var parity = 0.0;
  var minEdge = 1e6;

  for (var i = 0; i < 16; i = i + 1) {
    if (i >= maxIter) { break; }
    let ang = atan2(z.y, z.x);
    let k = floor(ang / (2.0 * sector) + 0.5);
    z = rot2(-k * 2.0 * sector) * z;
    if (z.y < 0.0) {
      z.y = -z.y;
      parity += 1.0;
    }

    let d = z - cCenter;
    let d2 = dot(d, d);
    let distCircle = abs(sqrt(d2) - sqrt(cRadius2));
    minEdge = min(minEdge, distCircle);

    if (d2 < cRadius2) {
      z = cCenter + d * (cRadius2 / max(0.0001, d2));
      parity += 1.0;
    }
  }

  let edge = exp(-minEdge * 22.0);
  let cellVal = fract((parity * 0.13) + length(z) * 0.45);
  let depth = clamp(1.0 - dot(pIn, pIn) * 0.4, 0.0, 1.0);
  let trapUV = clamp(z * 0.5 + 0.5, vec2<f32>(0.0), vec2<f32>(1.0));
  return FoldEval(cellVal, edge, depth, trapUV, inDisk);
}

// Preset 2: Multi-Octave Infinite-Zoom Kaleidoscopic IFS
fn evalKaleidoOctave(pIn: vec2<f32>, sym: f32, maxIter: i32, foldAng: f32, morph: f32) -> FoldEval {
  var p = pIn;
  let sector = 6.2831853 / sym;
  var minTrap = 1e6;
  var acc = 0.0;
  var scaleAcc = 1.0;

  for (var i = 0; i < 16; i = i + 1) {
    if (i >= maxIter) { break; }
    let ang = atan2(p.y, p.x);
    let aFold = abs(((ang % sector) + sector) % sector - sector * 0.5);
    p = vec2<f32>(cos(aFold), sin(aFold)) * length(p);

    p = abs(p) - vec2<f32>(0.42 + morph * 0.32, 0.28 + morph * 0.25);
    p = rot2(foldAng) * p;
    let sc = 1.48;
    p *= sc;
    scaleAcc *= sc;

    let dLine = min(abs(p.x), abs(p.y)) / scaleAcc;
    minTrap = min(minTrap, dLine);
    acc += exp(-length(p) * 1.4) * 0.25;
  }

  let val = fract(acc * 0.75 + length(p) * 0.08);
  let edge = exp(-minTrap * 120.0);
  let depth = clamp(1.0 - minTrap * 18.0, 0.0, 1.0);
  let trapUV = fract(p * 0.15 + 0.5);
  return FoldEval(val, edge, depth, trapUV, 1.0);
}

fn evalKaleidoIFS(pIn: vec2<f32>) -> FoldEval {
  let sym = max(3.0, round(u.fold.x));
  let maxIter = i32(clamp(u.fold.y, 2.0, 16.0));
  let foldAng = u.fold.z;
  let morph = u.fold.w;

  // Seamless 2-octave log-zoom wrapping: as zoomPhase advances, octave A zooms in
  // and crossfades cleanly into octave B at 2x coarser scale!
  let zF = fract(u.geom.z * 0.35);
  let sA = pow(2.0, -zF);
  let sB = pow(2.0, -(zF - 1.0));
  let w = smoothstep(0.0, 1.0, zF);

  let eA = evalKaleidoOctave(pIn * sA, sym, maxIter, foldAng, morph);
  let eB = evalKaleidoOctave(pIn * sB, sym, maxIter, foldAng, morph);

  return FoldEval(
    mix(eA.val, eB.val, w),
    mix(eA.edge, eB.edge, w),
    mix(eA.depth, eB.depth, w),
    mix(eA.trapUV, eB.trapUV, w),
    1.0
  );
}

// Preset 3: Infinite-Zoom Morphing Voronoi + Delaunay Dual Tessellation
fn evalVoronoiOctave(pIn: vec2<f32>, morph: f32, phase: f32) -> FoldEval {
  let n = floor(pIn);
  let f = fract(pIn);

  var d1 = 8.0;
  var d2 = 8.0;
  var cellId = vec2<f32>(0.0);
  var nearestVec = vec2<f32>(0.0);

  for (var j = -1; j <= 1; j = j + 1) {
    for (var i = -1; i <= 1; i = i + 1) {
      let g = vec2<f32>(f32(i), f32(j));
      let rnd = hash22(n + g);
      let jitter = 0.5 + 0.42 * sin(phase * 1.5 + 6.2831 * rnd);
      let o = mix(vec2<f32>(0.5), jitter, 0.35 + morph * 0.65);
      let r = g + o - f;
      let d = dot(r, r);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        cellId = n + g;
        nearestVec = r;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }

  let f1 = sqrt(d1);
  let f2 = sqrt(d2);
  let vorEdge = exp(-(f2 - f1) * 18.0);
  let dualWeb = exp(-abs(f1 - 0.32 * (0.5 + morph)) * 22.0) * morph;
  let edge = max(vorEdge, dualWeb);
  let cellVal = hash21(cellId);
  let depth = clamp(1.0 - f1 * 1.15, 0.0, 1.0);
  let trapUV = clamp(nearestVec + 0.5, vec2<f32>(0.0), vec2<f32>(1.0));
  return FoldEval(cellVal, edge, depth, trapUV, 1.0);
}

fn evalVoronoiDual(pIn: vec2<f32>) -> FoldEval {
  let morph = u.fold.w;
  let zF = fract(u.geom.z * 0.35);
  let sA = 2.6 * pow(2.0, -zF);
  let sB = 2.6 * pow(2.0, -(zF - 1.0));
  let w = smoothstep(0.0, 1.0, zF);

  let eA = evalVoronoiOctave(pIn * sA, morph, u.geom.z);
  let eB = evalVoronoiOctave(pIn * sB, morph, u.geom.z);

  return FoldEval(
    mix(eA.val, eB.val, w),
    mix(eA.edge, eB.edge, w),
    mix(eA.depth, eB.depth, w),
    mix(eA.trapUV, eB.trapUV, w),
    1.0
  );
}

// Preset 4: 3D Raymarched Box-Fold Cathedral Tunnel
fn sdFoldCathedral(pIn: vec3<f32>, iters: i32, foldAng: f32, morph: f32) -> vec2<f32> {
  // Repeat infinitely along Z and X/Y lattice
  var p = pIn;
  p.x = ((p.x + 1.5) % 3.0 + 3.0) % 3.0 - 1.5;
  p.y = ((p.y + 1.5) % 3.0 + 3.0) % 3.0 - 1.5;
  p.z = ((p.z + 1.5) % 3.0 + 3.0) % 3.0 - 1.5;

  var scale = 1.0;
  var trap = 1e6;
  let boxSize = 0.65 + morph * 0.35;

  for (var i = 0; i < 8; i = i + 1) {
    if (i >= iters) { break; }
    p = abs(p) - vec3<f32>(boxSize * 0.55);
    let xy = rot2(foldAng * 0.5) * p.xy;
    p.x = xy.x;
    p.y = xy.y;
    if (p.x < p.y) { let t = p.x; p.x = p.y; p.y = t; }
    if (p.x < p.z) { let t = p.x; p.x = p.z; p.z = t; }
    if (p.y < p.z) { let t = p.y; p.y = p.z; p.z = t; }
    p = p * 1.65 - vec3<f32>(0.38, 0.32, 0.25);
    scale *= 1.65;
    trap = min(trap, length(p.xy) / scale);
  }

  let dBox = (length(max(abs(p) - vec3<f32>(0.45), vec3<f32>(0.0))) - 0.04) / scale;
  // Carve central viewing corridor so camera flies through cleanly
  let corridor = 0.38 - length(pIn.xy);
  let dist = max(dBox, corridor);
  return vec2<f32>(dist, trap);
}

fn evalMandelbulbSlice(uvIn: vec2<f32>) -> FoldEval {
  let screen = (uvIn - 0.5) * vec2<f32>(u.pulse.w, 1.0) * 2.0;
  let foldIters = i32(clamp(u.fold.y * 0.5, 2.0, 8.0));
  let foldAng = u.fold.z;
  let morph = u.fold.w;

  let ro = vec3<f32>(u.motion.w * 0.25, u.motion.z * 0.25, u.geom.z * 1.4);
  var rd = normalize(vec3<f32>(screen.x, screen.y, 1.35 / max(0.3, u.geom.w)));
  let rXY = rot2(u.motion.y) * rd.xy;
  rd.x = rXY.x;
  rd.y = rXY.y;
  let rYZ = rot2(u.motion.z * 0.55) * rd.yz;
  rd.y = rYZ.x;
  rd.z = rYZ.y;

  var t = 0.0;
  var trapMin = 1.0;
  var stepsUsed = 0.0;

  for (var s = 0; s < 32; s = s + 1) {
    let pos = ro + rd * t;
    let res = sdFoldCathedral(pos, foldIters, foldAng, morph);
    trapMin = min(trapMin, res.y);
    stepsUsed = f32(s) / 32.0;
    if (res.x < 0.004 || t > 7.5) {
      break;
    }
    t += res.x * 0.85;
  }

  let hitPos = ro + rd * t;
  let depth = clamp(1.0 - t / 7.5, 0.0, 1.0);
  let edge = clamp(stepsUsed * 1.4 + exp(-trapMin * 18.0) * 0.5, 0.0, 1.0);
  let val = fract(trapMin * 2.5 + hitPos.z * 0.12);
  let trapUV = fract(hitPos.xy * 0.4 + 0.5);
  return FoldEval(val, edge, depth, trapUV, clamp(depth * 1.35, 0.0, 1.0));
}

@fragment
fn fs_main(in: VertexOut) -> FragOut {
  let uv = clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0));
  let preset = i32(round(u.geom.x));
  let colorMode = i32(round(u.geom.y));

  let p = applyWarpAndTilt(uv);

  var ev = FoldEval(0.0, 0.0, 1.0, uv, 1.0);
  if (preset == 0) {
    ev = evalJuliaOrbit(p);
  } else if (preset == 1) {
    ev = evalHyperbolicTiling(p);
  } else if (preset == 2) {
    ev = evalKaleidoIFS(p);
  } else if (preset == 3) {
    ev = evalVoronoiDual(p);
  } else {
    ev = evalMandelbulbSlice(uv);
  }

  // Always sample videoTex in uniform control flow
  let vidTrap = textureSampleLevel(videoTex, videoSampler, clamp(ev.trapUV, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0);
  let vidDirect = textureSampleLevel(videoTex, videoSampler, uv, 0.0);

  let cycles = u.shade.z;
  let shift = u.shade.y + u.pulse.x * 0.15;
  let palCoord = fract(ev.val * cycles + shift);

  var col = samplePalette(palCoord);

  if (colorMode == 1) {
    // orbit_trap
    let trapCol = samplePalette(fract(ev.edge * cycles + shift));
    col = mix(col * 0.45, trapCol * 1.25, ev.edge);
  } else if (colorMode == 2) {
    // edge_wire
    let bgTint = samplePalette(palCoord) * 0.14;
    let wireCol = samplePalette(fract(shift + 0.35)) * 1.35;
    col = mix(bgTint, wireCol, ev.edge);
  } else if (colorMode == 3) {
    // depth_shade
    col = samplePalette(fract(ev.depth * cycles + shift)) * (0.25 + 0.85 * ev.depth);
  } else if (colorMode == 4) {
    // video_trap
    if (u.video.z > 0.5) {
      let vidCol = mix(vidDirect.rgb, vidTrap.rgb, u.video.w);
      col = mix(vidCol, vidCol * col * 1.45, 0.55);
    } else {
      col = samplePalette(palCoord);
    }
  }

  // Blend upstream video softly into orbit traps when video_in is linked in non-video_trap modes
  if (colorMode != 4 && u.video.z > 0.5 && u.video.w > 0.01) {
    col = mix(col, mix(col, vidTrap.rgb, 0.65), u.video.w * 0.5);
  }

  // Edge glow highlight
  let edgeGlow = u.shade.w;
  if (edgeGlow > 0.01) {
    let glowCol = samplePalette(fract(palCoord + 0.25)) + vec3<f32>(0.25);
    col += glowCol * ev.edge * edgeGlow * (0.85 + u.pulse.x * 0.65);
  }

  // Depth fog attenuation
  let fog = u.shade.x;
  col *= mix(1.0, ev.depth, fog * 0.85);

  // Contrast & kick-invert
  col = clamp((col - 0.5) * u.video.x + 0.5, vec3<f32>(0.0), vec3<f32>(1.0));
  if (u.pulse.y > 0.5) {
    col = vec3<f32>(1.0) - col;
  }

  // Optional crisp outlines for tessellation / fold presets (hyperbolic, kaleido_ifs, voronoi_dual)
  var outlineMask = 0.0;
  if (u.outline.a > 0.01 && (preset == 1 || preset == 2 || preset == 3)) {
    let thresh = clamp(0.86 - u.outline.a * 0.14, 0.18, 0.88);
    outlineMask = smoothstep(thresh, min(0.99, thresh + 0.12), ev.edge) * ev.mask;
    col = mix(col, u.outline.rgb, outlineMask);
  }

  let bgOp = u.video.y;
  let alpha = clamp(max(mix(ev.mask * max(ev.edge, ev.depth * 0.85), 1.0, bgOp), outlineMask), 0.0, 1.0);
  let luma = dot(col, vec3<f32>(0.299, 0.587, 0.114));

  var out: FragOut;
  out.color = vec4<f32>(col, alpha);
  out.matte = vec4<f32>(vec3<f32>(luma * alpha), alpha);
  return out;
}
`;
