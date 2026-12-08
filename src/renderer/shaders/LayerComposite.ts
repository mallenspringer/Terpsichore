import { LayerBlendMode } from '../../state/types';

export const LAYER_BLEND_MODE_INDEX: Record<LayerBlendMode, number> = {
  normal: 0,
  add: 1,
  screen: 2,
  multiply: 3,
  overlay: 4,
  difference: 5,
};

export const LayerCompositeWGSL = `
struct CompositeParams {
  opacity: f32,
  blendMode: u32,
  pad0: f32,
  pad1: f32,
};

@group(0) @binding(0) var<uniform> params: CompositeParams;
@group(0) @binding(1) var dstTex: texture_2d<f32>;
@group(0) @binding(2) var srcTex: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;

fn blendOverlayChannel(d: f32, s: f32) -> f32 {
  if (d < 0.5) {
    return 2.0 * d * s;
  }
  return 1.0 - 2.0 * (1.0 - d) * (1.0 - s);
}

@fragment
fn fs_main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let dst = textureSample(dstTex, smp, uv);
  let src = textureSample(srcTex, smp, uv);

  let effAlpha = clamp(src.a * params.opacity, 0.0, 1.0);
  if (effAlpha <= 0.0001) {
    return dst;
  }

  var blendedRgb: vec3<f32>;
  let mode = params.blendMode;

  if (mode == 1u) {
    // Add
    blendedRgb = min(dst.rgb + src.rgb * effAlpha, vec3<f32>(1.0));
  } else if (mode == 2u) {
    // Screen
    let scr = vec3<f32>(1.0) - (vec3<f32>(1.0) - dst.rgb) * (vec3<f32>(1.0) - src.rgb);
    blendedRgb = mix(dst.rgb, scr, effAlpha);
  } else if (mode == 3u) {
    // Multiply
    let mul = dst.rgb * src.rgb;
    blendedRgb = mix(dst.rgb, mul, effAlpha);
  } else if (mode == 4u) {
    // Overlay
    let ov = vec3<f32>(
      blendOverlayChannel(dst.r, src.r),
      blendOverlayChannel(dst.g, src.g),
      blendOverlayChannel(dst.b, src.b)
    );
    blendedRgb = mix(dst.rgb, ov, effAlpha);
  } else if (mode == 5u) {
    // Difference
    let diff = abs(dst.rgb - src.rgb);
    blendedRgb = mix(dst.rgb, diff, effAlpha);
  } else {
    // Normal (source-over)
    blendedRgb = mix(dst.rgb, src.rgb, effAlpha);
  }

  let outAlpha = effAlpha + dst.a * (1.0 - effAlpha);
  return vec4<f32>(blendedRgb, outAlpha);
}
`;
