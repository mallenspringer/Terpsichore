import { InterLayerEdge, LayerState } from '../state/types';

export type LayerCullReason =
  | 'none'
  | 'muted'
  | 'soloed_out'
  | 'zero_alpha'
  | 'occluded';

export interface LayerVisibilityInfo {
  layerId: string;
  /** Whether the layer's GPU graph & simulation should execute this frame. */
  shouldRender: boolean;
  /** Whether the layer's output should be composited onto the Main Bus. */
  shouldComposite: boolean;
  /** Effective alpha/opacity in [0, 1] after overrides/automation. */
  effectiveOpacity: number;
  /** Why the layer is not composited (or 'none' if visible). */
  cullReason: LayerCullReason;
  /** True if the layer is only rendering because of keepAlive or an active sidechain consumer. */
  keptAliveByDependency: boolean;
}

export interface LayerVisibilityPlan {
  /** Top-to-bottom visibility records (matching UI stack order). */
  orderedTopToBottom: LayerVisibilityInfo[];
  /** Bottom-to-top list of LayerState objects that must execute GPU/simulation passes. */
  renderLayersBottomToTop: LayerState[];
  /** Lookup by layerId. */
  byId: Record<string, LayerVisibilityInfo>;
  /** True if at least one layer is currently soloed. */
  hasSolo: boolean;
}

const ALPHA_EPSILON = 0.001;
const OPAQUE_EPSILON = 0.999;

/**
 * Computes per-layer rendering and compositing visibility with smart culling:
 * - Solo / Mute / Zero-Alpha culling
 * - Top-to-bottom Occlusion culling when an upper normal-blend layer is marked `opaque` at ~100% alpha
 * - Transitive sidechain protection so culled layers feeding active layers via `interLayerEdges` still evaluate
 * - `keepAlive` support for stateful GPU simulations
 */
export function evaluateLayerVisibility(
  layers: Record<string, LayerState>,
  layerOrder: string[],
  interLayerEdges: InterLayerEdge[] = [],
  effectiveOpacities?: Record<string, number>
): LayerVisibilityPlan {
  const orderedIds = (layerOrder.length > 0 ? layerOrder : Object.keys(layers)).filter(
    id => Boolean(layers[id])
  );

  const hasSolo = orderedIds.some(id => Boolean(layers[id]?.solo));

  const byId: Record<string, LayerVisibilityInfo> = {};
  const orderedTopToBottom: LayerVisibilityInfo[] = [];

  let occludedByUpper = false;

  for (const id of orderedIds) {
    const layer = layers[id];
    const rawOpacity =
      effectiveOpacities && typeof effectiveOpacities[id] === 'number'
        ? effectiveOpacities[id]
        : layer.opacity ?? 1;
    const effectiveOpacity = Math.max(0, Math.min(1, Number.isFinite(rawOpacity) ? rawOpacity : 1));

    let shouldComposite = true;
    let cullReason: LayerCullReason = 'none';

    if (hasSolo && !layer.solo) {
      shouldComposite = false;
      cullReason = 'soloed_out';
    } else if (layer.muted) {
      shouldComposite = false;
      cullReason = 'muted';
    } else if (effectiveOpacity <= ALPHA_EPSILON) {
      shouldComposite = false;
      cullReason = 'zero_alpha';
    } else if (occludedByUpper) {
      shouldComposite = false;
      cullReason = 'occluded';
    }

    if (
      shouldComposite &&
      layer.opaque === true &&
      (layer.blendMode || 'normal') === 'normal' &&
      effectiveOpacity >= OPAQUE_EPSILON
    ) {
      occludedByUpper = true;
    }

    const info: LayerVisibilityInfo = {
      layerId: id,
      shouldRender: shouldComposite || Boolean(layer.keepAlive),
      shouldComposite,
      effectiveOpacity,
      cullReason,
      keptAliveByDependency: !shouldComposite && Boolean(layer.keepAlive),
    };

    byId[id] = info;
    orderedTopToBottom.push(info);
  }

  // Transitive sidechain protection: if a rendered layer consumes an inter-layer edge
  // from a culled layer, keep that producer layer rendering (without compositing it).
  if (interLayerEdges.length > 0) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const edge of interLayerEdges) {
        const consumer = byId[edge.toLayerId];
        const producer = byId[edge.fromLayerId];
        if (consumer?.shouldRender && producer && !producer.shouldRender) {
          producer.shouldRender = true;
          producer.keptAliveByDependency = true;
          changed = true;
        }
      }
    }
  }

  const renderLayersBottomToTop = [...orderedIds]
    .reverse()
    .filter(id => byId[id]?.shouldRender)
    .map(id => layers[id]);

  return {
    orderedTopToBottom,
    renderLayersBottomToTop,
    byId,
    hasSolo,
  };
}
