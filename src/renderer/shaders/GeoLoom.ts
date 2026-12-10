// WGSL Shaders for GeoLoom & LatticeLoom:
// Pass 1 (GeoLoomBgWGSL): Background + Sub-Texel Anti-Aliased Enclosed Cell Shading + Optional Upstream Video
// Pass 2 (GeoLoomLinesWGSL): Instanced Anti-Aliased SDF Line Segments + Per-Loom RGB + Pixel-Exact Intersection Mixing

export const GeoLoomBgWGSL = /* wgsl */ `
struct GeoLoomUniforms {
  bgColor: vec4<f32>,         // rgb + bgOpacity
  lineColor: vec4<f32>,       // rgb + lineWidthPx
  negSpace: vec4<f32>,        // mode(0..4), opacity, shift, cellGridW
  params: vec4<f32>,          // cellGridH, glow, junctionDots, lineColorMode(0..4)
  videoParams: vec4<f32>,     // hasVideo(0/1), videoBlend, lineBlendMode(0..4), timeSec
  resolution: vec4<f32>,      // canvasW, canvasH, hasPalette(0/1), paletteCount
  paletteColors: array<vec4<f32>, 8>,
};

@group(0) @binding(0) var<uniform> u: GeoLoomUniforms;
@group(0) @binding(1) var videoTex: texture_2d<f32>;
@group(0) @binding(2) var cellMapTex: texture_2d<f32>;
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
  let count = u.resolution.w;
  if (u.resolution.z < 0.5 || count < 1.0) {
    return hsl2rgb(t, 0.72, 0.45);
  }
  let idxF = fract(t) * max(1.0, count - 1.0);
  let i0 = clamp(i32(floor(idxF)), 0, 7);
  let i1 = clamp(i0 + 1, 0, min(7, max(0, i32(count) - 1)));
  let f = fract(idxF);
  return mix(u.paletteColors[i0].rgb, u.paletteColors[i1].rgb, f);
}

fn resolveCellTexel(coord: vec2<i32>, mode: i32, uv: vec2<f32>, vidRgb: vec3<f32>) -> vec4<f32> {
  let cell = textureLoad(cellMapTex, coord, 0);
  if (cell.a < 0.5) {
    return vec4<f32>(0.0);
  }
  let cellId = cell.r;
  let cellArea = cell.g;
  let t = fract(cellId + u.negSpace.z);
  var cellCol = vec3<f32>(0.0);
  if (mode == 1) {
    // solid_palette
    cellCol = samplePalette(t);
  } else if (mode == 2) {
    // gradient across region
    let gradT = fract(t + uv.y * 0.35 + uv.x * 0.15);
    cellCol = samplePalette(gradT);
  } else if (mode == 3) {
    // luma_matte
    let l = mix(0.12, 0.95, fract(cellId * 1.37 + cellArea * 0.5 + u.negSpace.z));
    cellCol = vec3<f32>(l);
  } else if (mode == 4) {
    // video_stained
    if (u.videoParams.x > 0.5) {
      let tint = samplePalette(t);
      cellCol = mix(vidRgb, vidRgb * tint * 1.4, 0.55);
    } else {
      cellCol = samplePalette(t);
    }
  }
  return vec4<f32>(cellCol, 1.0);
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
  let uv = clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0));
  var outRgb = u.bgColor.rgb;
  var outAlpha = u.bgColor.a;

  // Optional upstream video backdrop (always sample in uniform control flow)
  let vidSample = textureSample(videoTex, videoSampler, uv);
  if (u.videoParams.x > 0.5) {
    if (outAlpha < 0.001) {
      outRgb = vidSample.rgb;
      outAlpha = vidSample.a * u.videoParams.y;
    } else {
      outRgb = mix(outRgb, vidSample.rgb, u.videoParams.y);
      outAlpha = max(outAlpha, vidSample.a * u.videoParams.y);
    }
  }

  // Sub-texel anti-aliased negative-space cell shading:
  // Resolve discrete cellId -> RGB per texel BEFORE bilinear weighting
  // so diagonal boundaries stay razor-smooth with zero bogus intermediate palette seams.
  let mode = i32(round(u.negSpace.x));
  let negOpacity = u.negSpace.y;
  if (mode > 0 && negOpacity > 0.001) {
    let gw = i32(u.negSpace.w);
    let gh = i32(u.params.x);
    let maxC = vec2<i32>(gw - 1, gh - 1);

    let fCoord = uv * vec2<f32>(f32(gw), f32(gh)) - vec2<f32>(0.5);
    let i0 = vec2<i32>(floor(fCoord));
    let frac = clamp(fCoord - vec2<f32>(i0), vec2<f32>(0.0), vec2<f32>(1.0));

    let c00 = resolveCellTexel(clamp(i0, vec2<i32>(0), maxC), mode, uv, vidSample.rgb);
    let c10 = resolveCellTexel(clamp(i0 + vec2<i32>(1, 0), vec2<i32>(0), maxC), mode, uv, vidSample.rgb);
    let c01 = resolveCellTexel(clamp(i0 + vec2<i32>(0, 1), vec2<i32>(0), maxC), mode, uv, vidSample.rgb);
    let c11 = resolveCellTexel(clamp(i0 + vec2<i32>(1, 1), vec2<i32>(0), maxC), mode, uv, vidSample.rgb);

    let w00 = (1.0 - frac.x) * (1.0 - frac.y);
    let w10 = frac.x * (1.0 - frac.y);
    let w01 = (1.0 - frac.x) * frac.y;
    let w11 = frac.x * frac.y;

    let totalA = w00 * c00.a + w10 * c10.a + w01 * c01.a + w11 * c11.a;
    if (totalA > 0.01) {
      let blendedRgb = (
        c00.rgb * (w00 * c00.a) +
        c10.rgb * (w10 * c10.a) +
        c01.rgb * (w01 * c01.a) +
        c11.rgb * (w11 * c11.a)
      ) / totalA;
      let cellAlpha = smoothstep(0.12, 0.88, totalA) * negOpacity;
      if (outAlpha < 0.001) {
        outRgb = blendedRgb;
        outAlpha = cellAlpha;
      } else {
        outRgb = mix(outRgb, blendedRgb, cellAlpha);
        outAlpha = max(outAlpha, cellAlpha);
      }
    }
  }

  return vec4<f32>(outRgb, outAlpha);
}
`;

export const GeoLoomLinesWGSL = /* wgsl */ `
struct GeoLoomUniforms {
  bgColor: vec4<f32>,
  lineColor: vec4<f32>,
  negSpace: vec4<f32>,
  params: vec4<f32>,          // cellGridH, glow, junctionDots, lineColorMode(0..4)
  videoParams: vec4<f32>,     // hasVideo(0/1), videoBlend, lineBlendMode(0..4), timeSec
  resolution: vec4<f32>,      // canvasW, canvasH, hasPalette(0/1), paletteCount
  paletteColors: array<vec4<f32>, 8>,
};

@group(0) @binding(0) var<uniform> u: GeoLoomUniforms;
@group(0) @binding(1) var videoTex: texture_2d<f32>;
@group(0) @binding(2) var videoSampler: sampler;
@group(0) @binding(3) var upstreamLineTex: texture_2d<f32>;

struct InstanceIn {
  @location(0) p0p1: vec4<f32>,     // x0, y0, x1, y1 (0..1)
  @location(1) segMeta: vec4<f32>,  // hue, age, widthScale, hasJunction
  @location(2) segColor: vec4<f32>, // r, g, b, colorValid (1 = use rgb, 0 = sample upstream_video)
};

struct VertexOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) localCoord: vec2<f32>, // x along segment (0..segLenPx), y perp signed (-halfW..+halfW)
  @location(1) segInfo: vec4<f32>,    // segLenPx, halfWidthPx, hue, age
  @location(2) extra: vec2<f32>,      // hasJunction, widthScale
  @location(3) midUV: vec2<f32>,      // midpoint UV for upstream video sampling
  @location(4) segCol: vec4<f32>,     // resolved per-loom rgb + colorValid
};

@vertex
fn vs_main(
  @builtin(vertex_index) vid: u32,
  inst: InstanceIn
) -> VertexOut {
  var corners = array<vec2<f32>, 6>(
    vec2<f32>(0.0, -1.0),
    vec2<f32>(1.0, -1.0),
    vec2<f32>(0.0,  1.0),
    vec2<f32>(0.0,  1.0),
    vec2<f32>(1.0, -1.0),
    vec2<f32>(1.0,  1.0)
  );
  let c = corners[vid];

  let res = max(vec2<f32>(1.0), u.resolution.xy);
  let p0Px = inst.p0p1.xy * res;
  let p1Px = inst.p0p1.zw * res;
  let delta = p1Px - p0Px;
  let segLenPx = max(0.5, length(delta));
  let dir = delta / segLenPx;
  let perp = vec2<f32>(-dir.y, dir.x);

  let ownHalfW = max(0.25, inst.segMeta.z * 0.5);
  let minNodeHalfW = u.lineColor.a * 0.5;
  let quadHalfW = max(ownHalfW, minNodeHalfW);
  let pad = quadHalfW + 2.5 + u.params.y * 8.0; // room for AA + glow + junction dot + intersection node

  let alongPx = mix(-pad, segLenPx + pad, c.x);
  let perpPx = c.y * pad;
  let posPx = p0Px + dir * alongPx + perp * perpPx;

  let ndcX = (posPx.x / res.x) * 2.0 - 1.0;
  let ndcY = 1.0 - (posPx.y / res.y) * 2.0;

  var out: VertexOut;
  out.pos = vec4<f32>(ndcX, ndcY, 0.0, 1.0);
  out.localCoord = vec2<f32>(alongPx, perpPx);
  out.segInfo = vec4<f32>(segLenPx, ownHalfW, inst.segMeta.x, inst.segMeta.y);
  out.extra = vec2<f32>(inst.segMeta.w, quadHalfW);
  out.midUV = (inst.p0p1.xy + inst.p0p1.zw) * 0.5;
  out.segCol = inst.segColor;
  return out;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
  let segLen = in.segInfo.x;
  let ownHalfW = in.segInfo.y;
  let quadHalfW = in.extra.y;
  let blendMode = i32(round(u.videoParams.z));

  // Capsule SDF distance to centerline in pixel coordinates
  let clampedX = clamp(in.localCoord.x, 0.0, segLen);
  let centerDist = length(in.localCoord - vec2<f32>(clampedX, 0.0));

  // When rendering upstream intersection mask (blendMode == 0 && u.lineColor.a > 0), expand width to quadHalfW = max(upW, ownW).
  // Otherwise draw this segment at its exact independent ownHalfW.
  let activeHalfW = select(ownHalfW, quadHalfW, blendMode == 0 && u.lineColor.a > 0.01);
  let dist = centerDist - activeHalfW;

  // Optional junction dot at segment end (p1)
  var dotDist = 999.0;
  if (in.extra.x > 0.5 && u.params.z > 0.01) {
    let dotR = activeHalfW * (1.2 + u.params.z * 1.5);
    dotDist = length(in.localCoord - vec2<f32>(segLen, 0.0)) - dotR;
  }

  let d = min(dist, dotDist);
  let coreAlpha = 1.0 - smoothstep(-0.75, 0.75, d);

  let glowAmt = u.params.y;
  let glowAlpha = select(0.0, exp(-max(0.0, d) / (1.5 + glowAmt * 4.5)) * glowAmt * 0.65, glowAmt > 0.01);
  var alpha = clamp(max(coreAlpha, glowAlpha), 0.0, 1.0);

  // Per-loom distinct color (or upstream video fallback when colorValid < 0.5)
  var col = in.segCol.rgb;
  if (in.segCol.a < 0.5 && u.videoParams.x > 0.5) {
    col = textureSampleLevel(videoTex, videoSampler, clamp(in.midUV, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).rgb;
  }

  // Hot white core highlight when glow is high
  var finalRgb = mix(col, vec3<f32>(1.0), coreAlpha * glowAmt * 0.35);

  // Pixel-exact intersection color mixing against upstream loom lines,
  // with intersection nodes sized to max(upstreamWidth, ownWidth)
  if (blendMode > 0) {
    let maxPx = max(vec2<i32>(0), vec2<i32>(u.resolution.xy) - vec2<i32>(1));
    let pxCoord = clamp(vec2<i32>(in.pos.xy), vec2<i32>(0), maxPx);
    let up = textureLoad(upstreamLineTex, pxCoord, 0);
    if (up.a > 0.05) {
      let nodeAlpha = (1.0 - smoothstep(-0.75, 0.75, centerDist - quadHalfW)) * up.a;
      if (nodeAlpha > 0.005) {
        var mixedCol = finalRgb;
        if (blendMode == 1) {
          // 50/50 Pigment Mix
          mixedCol = mix(up.rgb, finalRgb, 0.5);
        } else if (blendMode == 2) {
          // Optical Screen
          mixedCol = vec3<f32>(1.0) - (vec3<f32>(1.0) - up.rgb) * (vec3<f32>(1.0) - finalRgb);
        } else if (blendMode == 3) {
          // Additive Neon
          mixedCol = min(up.rgb + finalRgb, vec3<f32>(1.0));
        } else if (blendMode == 4) {
          // Chromatic Difference
          mixedCol = abs(up.rgb - finalRgb);
        }
        finalRgb = mix(finalRgb, mixedCol, up.a);
        alpha = max(alpha, nodeAlpha);
      }
    }
  }

  if (alpha < 0.005) {
    discard;
  }

  return vec4<f32>(finalRgb, alpha);
}
`;
