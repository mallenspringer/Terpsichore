// WGSL Shader for PixelEcology:
// Renders the 240x135 6-species cellular ecosystem grid with crisp/rounded/glowing pixel styles,
// reaction flash highlights, transparent background support, and optional upstream video interaction.

export const PixelEcologyWGSL = /* wgsl */ `
struct PixelEcologyUniforms {
  bg: vec4<f32>,             // bgColor.rgb, bgOpacity
  grid: vec4<f32>,           // gridW, gridH, pixelStyle(0..3), glow
  fx: vec4<f32>,             // reactionFlash, videoMode(0..3), hasVideo(0/1), videoMix
  res: vec4<f32>,            // canvasW, canvasH, unused, unused
  speciesColors: array<vec4<f32>, 6>,
};

@group(0) @binding(0) var<uniform> u: PixelEcologyUniforms;
@group(0) @binding(1) var stateTex: texture_2d<f32>;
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

fn getSpeciesColor(spIdx: i32) -> vec3<f32> {
  let idx = clamp(spIdx, 0, 5);
  return u.speciesColors[idx].rgb;
}

@fragment
fn fs_main(in: VertexOut) -> FragOut {
  let uv = clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0));
  let gw = i32(u.grid.x);
  let gh = i32(u.grid.y);
  let fCoord = uv * vec2<f32>(f32(gw), f32(gh));
  let cellCoord = clamp(vec2<i32>(floor(fCoord)), vec2<i32>(0), vec2<i32>(gw - 1, gh - 1));
  let cellLocal = fract(fCoord) - vec2<f32>(0.5);

  let st = textureLoad(stateTex, cellCoord, 0);
  let spByte = i32(round(st.r * 255.0));
  let ageVal = st.g;
  let flashVal = st.b;

  // Always sample upstream video in uniform control flow
  let vidSample = textureSampleLevel(videoTex, videoSampler, uv, 0.0);
  let hasVid = u.fx.z > 0.5;
  let vidMode = i32(round(u.fx.y));
  let vidMix = u.fx.w;

  var outRgb = u.bg.rgb;
  var outAlpha = u.bg.a;

  // Backdrop video mode
  if (hasVid && vidMode == 1) {
    if (outAlpha < 0.001) {
      outRgb = vidSample.rgb;
      outAlpha = vidSample.a * vidMix;
    } else {
      outRgb = mix(outRgb, vidSample.rgb, vidMix);
      outAlpha = max(outAlpha, vidSample.a * vidMix);
    }
  }

  let style = i32(round(u.grid.z));
  var cellMask = 0.0;
  var cellCol = vec3<f32>(0.0);

  if (spByte >= 1 && spByte <= 6) {
    cellCol = getSpeciesColor(spByte - 1);
    // Subtle aging brightness & reaction flash highlight
    cellCol *= mix(1.0, 0.78, ageVal * 0.65);
    cellCol = mix(cellCol, vec3<f32>(1.0), flashVal * u.fx.x * 0.72);

    if (hasVid && vidMode == 2) {
      // tint from video
      cellCol = mix(cellCol, vidSample.rgb * cellCol * 1.45, vidMix);
    }

    if (style == 0) {
      // crisp pixel
      cellMask = 1.0;
    } else if (style == 1) {
      // rounded squircle pixel
      let d = length(max(abs(cellLocal) - vec2<f32>(0.28), vec2<f32>(0.0))) - 0.16;
      cellMask = 1.0 - smoothstep(-0.08, 0.08, d);
    } else if (style == 2) {
      // glow_dot
      let r = length(cellLocal);
      cellMask = 1.0 - smoothstep(0.24, 0.46, r);
    } else {
      // soft_bio
      let r = length(cellLocal);
      cellMask = exp(-r * r * 5.2);
    }

    if (hasVid && vidMode == 3) {
      // luma_mask
      let vLuma = dot(vidSample.rgb, vec3<f32>(0.299, 0.587, 0.114));
      cellMask *= mix(1.0, smoothstep(0.15, 0.75, vLuma), vidMix);
    }
  }

  // Optional 3x3 neighborhood glow halo
  let glowAmt = u.grid.w;
  var haloCol = vec3<f32>(0.0);
  var haloWeight = 0.0;
  if (glowAmt > 0.01) {
    for (var dy = -1; dy <= 1; dy = dy + 1) {
      for (var dx = -1; dx <= 1; dx = dx + 1) {
        let nc = clamp(cellCoord + vec2<i32>(dx, dy), vec2<i32>(0), vec2<i32>(gw - 1, gh - 1));
        let nst = textureLoad(stateTex, nc, 0);
        let nsp = i32(round(nst.r * 255.0));
        if (nsp >= 1 && nsp <= 6) {
          let w = select(0.16, 0.35, dx == 0 && dy == 0);
          haloCol += getSpeciesColor(nsp - 1) * w;
          haloWeight += w;
        }
      }
    }
    if (haloWeight > 0.001) {
      haloCol /= haloWeight;
      let haloAlpha = clamp(haloWeight * 0.42 * glowAmt, 0.0, 0.85);
      if (outAlpha < 0.001) {
        outRgb = haloCol;
        outAlpha = haloAlpha;
      } else {
        outRgb = min(outRgb + haloCol * haloAlpha, vec3<f32>(1.0));
        outAlpha = max(outAlpha, haloAlpha);
      }
    }
  }

  if (cellMask > 0.005) {
    if (outAlpha < 0.001) {
      outRgb = cellCol;
      outAlpha = cellMask;
    } else {
      outRgb = mix(outRgb, cellCol, cellMask);
      outAlpha = max(outAlpha, cellMask);
    }
  }

  let luma = dot(outRgb, vec3<f32>(0.299, 0.587, 0.114));
  var out: FragOut;
  out.color = vec4<f32>(outRgb, outAlpha);
  out.matte = vec4<f32>(vec3<f32>(luma * outAlpha), outAlpha);
  return out;
}
`;
