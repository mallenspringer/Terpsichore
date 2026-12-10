import { LayerState, LayerGraph, GraphEdge, ResolvedGraphNode, AnyEffect } from './types';
import { PORT_DEFS, getPrimaryOutput } from '../components/NodeGraph/portDefs';

export const OUTPUT_ID = '__output__';

const SINGLE_INPUT_SIGNAL_TYPES = new Set(['video', 'text', 'palette', 'generic', 'geometry']);
const MIXER_PORTS = ['v1_in', 'v2_in', 'v3_in', 'v4_in'];
const MULTI_INPUT_VIDEO_TYPES = new Set(['VideoMixer', 'KeyMixer', 'VideoMath', 'UVDisplace', 'CircuitBend']);
const STANDALONE_GEN_TYPES = new Set(['TextMaker', 'BlackoutPoetry', 'GeoLoom', 'LatticeLoom', 'HyperFold', 'PixelEcology', 'WaveTank', 'TuringLab', 'OpArtEngine', 'TopoStream']);
const DUAL_VIDEO_GEN_PROCESSOR_TYPES = new Set(['RasterSynth', 'TubeYoke']);
const FEEDBACK_CAPABLE_TYPES = new Set(['FeedbackPro', 'DataMosh']);

export interface NodeMeta {
  id: string;
  type: string;
}

export function isSourceNode(nodeId: string): boolean {
  return nodeId === 'source';
}

export function getNodeFromLayer(layer: LayerState, nodeId: string): ResolvedGraphNode | null {
  if (nodeId === OUTPUT_ID) {
    return {
      id: OUTPUT_ID,
      type: '__OUTPUT__',
      kind: 'output',
      node: null,
    };
  }
  if (nodeId === 'source') {
    if (!layer.source || layer.source.type === 'None') return null;
    return {
      id: 'source',
      type: layer.source.type,
      kind: 'source',
      node: layer.source as AnyEffect,
    };
  }
  const effect = layer.effects?.find(e => e.id === nodeId);
  if (effect) {
    return {
      id: effect.id || nodeId,
      type: effect.type,
      kind: 'effect',
      node: effect,
    };
  }
  const mod = layer.modulators?.[nodeId];
  if (mod) {
    return {
      id: nodeId,
      type: mod.type,
      kind: 'modulator',
      node: mod as AnyEffect,
    };
  }
  return null;
}

export function getAllLayerNodes(layer: LayerState): ResolvedGraphNode[] {
  const result: ResolvedGraphNode[] = [];
  if (layer.source && layer.source.type !== 'None') {
    result.push({
      id: 'source',
      type: layer.source.type,
      kind: 'source',
      node: layer.source as AnyEffect,
    });
  }
  for (const effect of layer.effects || []) {
    if (effect.id) {
      result.push({
        id: effect.id,
        type: effect.type,
        kind: 'effect',
        node: effect,
      });
    }
  }
  for (const [modId, mod] of Object.entries(layer.modulators || {})) {
    result.push({
      id: modId,
      type: mod.type,
      kind: 'modulator',
      node: mod as AnyEffect,
    });
  }
  return result;
}

export function isSingleInputPort(layer: LayerState, toNodeId: string, toPortId: string, signalType?: string): boolean {
  if (toNodeId === OUTPUT_ID && toPortId === 'composite_in') return true;
  if (signalType && SINGLE_INPUT_SIGNAL_TYPES.has(signalType)) return true;
  const resolved = getNodeFromLayer(layer, toNodeId);
  if (!resolved) return false;
  const pDef = (PORT_DEFS[resolved.type] || []).find(p => p.id === toPortId && p.direction === 'in');
  if (!pDef) return false;
  return SINGLE_INPUT_SIGNAL_TYPES.has(pDef.signalType);
}

/**
 * Checks whether adding an edge `fromNodeId -> toNodeId` would introduce a cycle
 * among video/text edges (allowing nodes explicitly designed for feedback loops).
 */
export function wouldCreateVideoCycle(
  edges: GraphEdge[],
  fromNodeId: string,
  toNodeId: string,
  nodeTypeById: Map<string, string>
): boolean {
  if (fromNodeId === toNodeId) return true;
  if (toNodeId === OUTPUT_ID) return false;

  const fromType = nodeTypeById.get(fromNodeId);
  const toType = nodeTypeById.get(toNodeId);
  if ((fromType && FEEDBACK_CAPABLE_TYPES.has(fromType)) || (toType && FEEDBACK_CAPABLE_TYPES.has(toType))) {
    return false;
  }

  // BFS from `toNodeId` following outgoing video/text edges to see if `fromNodeId` is reachable
  const visited = new Set<string>([toNodeId]);
  const queue: string[] = [toNodeId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const e of edges) {
      if (e.fromNodeId !== curr) continue;
      if (e.signalType && e.signalType !== 'video' && e.signalType !== 'text' && e.signalType !== 'generic' && e.signalType !== 'geometry') continue;
      if (e.toNodeId === fromNodeId) return true;
      if (!visited.has(e.toNodeId)) {
        visited.add(e.toNodeId);
        queue.push(e.toNodeId);
      }
    }
  }
  return false;
}

function hasVideoInPort(type: string): boolean {
  return (PORT_DEFS[type] || []).some(p => p.direction === 'in' && p.signalType === 'video');
}

function hasVideoOutPort(type: string): boolean {
  return (PORT_DEFS[type] || []).some(p => p.direction === 'out' && p.signalType === 'video');
}

function hasTextInPort(type: string): boolean {
  return (PORT_DEFS[type] || []).some(p => p.direction === 'in' && p.signalType === 'text');
}

function hasTextOutPort(type: string): boolean {
  return (PORT_DEFS[type] || []).some(p => p.direction === 'out' && p.signalType === 'text');
}

function isVideoGeneratorType(type: string): boolean {
  if (STANDALONE_GEN_TYPES.has(type)) return true;
  return hasVideoOutPort(type) && !hasVideoInPort(type);
}

/**
 * Pure cleanup & invariant enforcement — NEVER invents or re-routes wires.
 * - Drops edges pointing to/from deleted nodes or self-loops.
 * - Enforces at most 1 incoming edge per single-input port (manual edges beat auto edges;
 *   among equal-priority edges, the latest edge wins).
 * - Prunes stale `disconnectedPorts` and `manualOutputTarget`.
 */
export function pruneLayerGraph(layer: LayerState, existingGraph?: LayerGraph): LayerGraph {
  const resolvedNodes = getAllLayerNodes(layer);
  const autoRouteEnabled = existingGraph?.autoRouteEnabled !== false;

  if (resolvedNodes.length === 0) {
    return {
      edges: [],
      manualOutputTarget: undefined,
      disconnectedPorts: [],
      autoRouteEnabled,
    };
  }

  const validNodeIds = new Set<string>(resolvedNodes.map(n => n.id));
  validNodeIds.add(OUTPUT_ID);

  const rawEdges = (existingGraph?.edges ?? []).filter(
    e => e.fromNodeId !== e.toNodeId && validNodeIds.has(e.fromNodeId) && validNodeIds.has(e.toNodeId)
  );

  // Deduplicate exact duplicates and single-input port collisions (manual always beats auto)
  const edges: GraphEdge[] = [];
  const seenExact = new Set<string>();
  const singlePortOwner = new Map<string, number>();

  for (const edge of rawEdges) {
    const exactKey = `${edge.fromNodeId}.${edge.fromPort}->${edge.toNodeId}.${edge.toPort}`;
    if (seenExact.has(exactKey)) continue;
    seenExact.add(exactKey);

    const portKey = `${edge.toNodeId}.${edge.toPort}`;
    if (isSingleInputPort(layer, edge.toNodeId, edge.toPort, edge.signalType)) {
      const prevIdx = singlePortOwner.get(portKey);
      if (prevIdx !== undefined) {
        const prev = edges[prevIdx];
        // Manual edge always beats auto edge; otherwise latest wins
        if (!edge.isAuto || prev.isAuto) {
          edges[prevIdx] = edge;
        }
      } else {
        singlePortOwner.set(portKey, edges.length);
        edges.push(edge);
      }
    } else {
      edges.push(edge);
    }
  }

  const occupiedPorts = new Set<string>(edges.map(e => `${e.toNodeId}.${e.toPort}`));
  const disconnectedPorts = Array.from(
    new Set(
      (existingGraph?.disconnectedPorts ?? []).filter(p => {
        const dotIdx = p.indexOf('.');
        const nid = dotIdx >= 0 ? p.slice(0, dotIdx) : p;
        return validNodeIds.has(nid) && !occupiedPorts.has(p);
      })
    )
  );

  const manualOutEdge = edges.find(e => e.toNodeId === OUTPUT_ID && e.toPort === 'composite_in' && !e.isAuto);
  let manualOutputTarget = manualOutEdge
    ? manualOutEdge.fromNodeId
    : existingGraph?.manualOutputTarget;
  if (manualOutputTarget && !validNodeIds.has(manualOutputTarget)) {
    manualOutputTarget = undefined;
  }

  return {
    edges,
    manualOutputTarget,
    disconnectedPorts,
    autoRouteEnabled,
  };
}

/**
 * Event-driven initial auto-wiring for a SINGLE newly added node.
 * Existing wires on other nodes are NEVER re-routed or disturbed (except cleanly
 * splicing an inline effect or newly added VideoMixer ahead of `__output__`).
 */
export function autoWireNewNode(
  layer: LayerState,
  existingGraph: LayerGraph | undefined,
  newNodeId: string
): LayerGraph {
  const base = pruneLayerGraph(layer, existingGraph);
  if (!base.autoRouteEnabled) return base;

  const newNode = getNodeFromLayer(layer, newNodeId);
  if (!newNode) return base;

  const resolvedNodes = getAllLayerNodes(layer);
  const nodeTypeById = new Map<string, string>(resolvedNodes.map(n => [n.id, n.type]));
  const edges = [...base.edges];
  const disconnectedSet = new Set(base.disconnectedPorts ?? []);
  const isOutputBlocked = disconnectedSet.has(`${OUTPUT_ID}.composite_in`);

  const hasIncomingOn = (toNodeId: string, toPort: string) =>
    edges.some(e => e.toNodeId === toNodeId && e.toPort === toPort);

  const pushEdgeSafe = (edge: GraphEdge): boolean => {
    if (edge.fromNodeId === edge.toNodeId) return false;
    if (isSingleInputPort(layer, edge.toNodeId, edge.toPort, edge.signalType) && hasIncomingOn(edge.toNodeId, edge.toPort)) {
      return false;
    }
    if (wouldCreateVideoCycle(edges, edge.fromNodeId, edge.toNodeId, nodeTypeById)) {
      return false;
    }
    edges.push(edge);
    return true;
  };

  // 1. Optional text auto-link (e.g., TextCue / PoetrySequencer -> newly added TextMaker / BlackoutPoetry / PoetrySequencer)
  let linkedTextFromId: string | null = null;
  if (hasTextInPort(newNode.type)) {
    const toTextPort = PORT_DEFS[newNode.type]?.find(p => p.direction === 'in' && p.signalType === 'text');
    // Pick the most recent existing text producer
    const producers = resolvedNodes.filter(n => n.id !== newNodeId && hasTextOutPort(n.type));
    const producer = producers[producers.length - 1];
    const fromTextPort = producer ? PORT_DEFS[producer.type]?.find(p => p.direction === 'out' && p.signalType === 'text') : undefined;
    if (producer && fromTextPort && toTextPort) {
      if (
        pushEdgeSafe({
          id: `auto_text_${producer.id}_${newNodeId}`,
          fromNodeId: producer.id,
          fromPort: fromTextPort.id,
          toNodeId: newNodeId,
          toPort: toTextPort.id,
          signalType: 'text',
          isAuto: true,
        })
      ) {
        linkedTextFromId = producer.id;
      }
    }
  }

  // If the new node has neither video_in nor video_out (e.g., modulator, audio, palette, PoetrySequencer), we're done
  if (!hasVideoOutPort(newNode.type) && !hasVideoInPort(newNode.type)) {
    return pruneLayerGraph(layer, { ...base, edges });
  }

  const outEdgeIdx = edges.findIndex(e => e.toNodeId === OUTPUT_ID && e.toPort === 'composite_in');
  const currentOutputEdge = outEdgeIdx >= 0 ? edges[outEdgeIdx] : undefined;
  const existingMixer = resolvedNodes.find(n => n.id !== newNodeId && n.type === 'VideoMixer');

  // 2. Case A: The newly added node IS a VideoMixer
  if (newNode.type === 'VideoMixer') {
    const mixerOutPort = getPrimaryOutput(newNode.type);
    if (currentOutputEdge) {
      // Splice VideoMixer cleanly in front of __output__: prev -> mixer.v1_in, mixer -> __output__
      edges.splice(outEdgeIdx, 1);
      pushEdgeSafe({
        id: `auto_${currentOutputEdge.fromNodeId}_${newNodeId}_v1_in`,
        fromNodeId: currentOutputEdge.fromNodeId,
        fromPort: currentOutputEdge.fromPort,
        toNodeId: newNodeId,
        toPort: 'v1_in',
        signalType: 'video',
        isAuto: true,
      });
      if (mixerOutPort) {
        pushEdgeSafe({
          id: `auto_${newNodeId}_output`,
          fromNodeId: newNodeId,
          fromPort: mixerOutPort.id,
          toNodeId: OUTPUT_ID,
          toPort: 'composite_in',
          signalType: 'video',
          isAuto: true,
        });
      }
    } else {
      // No current output wire: wire mixer to __output__ (unless output was explicitly disconnected)
      if (!isOutputBlocked && mixerOutPort) {
        pushEdgeSafe({
          id: `auto_${newNodeId}_output`,
          fromNodeId: newNodeId,
          fromPort: mixerOutPort.id,
          toNodeId: OUTPUT_ID,
          toPort: 'composite_in',
          signalType: 'video',
          isAuto: true,
        });
      }
      // If there are no edges yet and an unwired source exists, plug source into v1_in
      if (base.edges.length === 0) {
        const srcNode = resolvedNodes.find(n => n.id === 'source' && hasVideoOutPort(n.type));
        const srcPort = srcNode ? getPrimaryOutput(srcNode.type) : null;
        if (srcNode && srcPort && srcPort.signalType === 'video') {
          pushEdgeSafe({
            id: `auto_source_${newNodeId}_v1_in`,
            fromNodeId: srcNode.id,
            fromPort: srcPort.id,
            toNodeId: newNodeId,
            toPort: 'v1_in',
            signalType: 'video',
            isAuto: true,
          });
        }
      }
    }

    return pruneLayerGraph(layer, {
      ...base,
      edges,
      manualOutputTarget: currentOutputEdge && !currentOutputEdge.isAuto ? undefined : base.manualOutputTarget,
    });
  }

  // 3. Case B: A VideoMixer ALREADY exists on this layer
  if (existingMixer) {
    if (isVideoGeneratorType(newNode.type) || DUAL_VIDEO_GEN_PROCESSOR_TYPES.has(newNode.type)) {
      // Auto-patch ONLY into the first open v1_in..v4_in slot; NEVER touch __output__!
      const openSlot = MIXER_PORTS.find(slot => !hasIncomingOn(existingMixer.id, slot));
      const fromPort = getPrimaryOutput(newNode.type);
      if (openSlot && fromPort && fromPort.signalType === 'video') {
        pushEdgeSafe({
          id: `auto_${newNodeId}_${existingMixer.id}_${openSlot}`,
          fromNodeId: newNodeId,
          fromPort: fromPort.id,
          toNodeId: existingMixer.id,
          toPort: openSlot,
          signalType: 'video',
          isAuto: true,
        });
      }
    }
    // Non-generator effects (Transform2D, ColorAdjust, etc.) spawn cleanly UNWIRED when a VideoMixer
    // is present so they never hijack VideoMixer -> Layer Output or connect to both mixer and output.
    return pruneLayerGraph(layer, { ...base, edges });
  }

  // 4. Case C: Standard linear layer (NO VideoMixer present)
  const newOutPort = getPrimaryOutput(newNode.type);

  if (isVideoGeneratorType(newNode.type)) {
    // Special case: TextCue -> newly added TextMaker/BlackoutPoetry (takes over output cleanly without video_in)
    if (linkedTextFromId && currentOutputEdge && currentOutputEdge.fromNodeId === linkedTextFromId && newOutPort?.signalType === 'video') {
      edges.splice(outEdgeIdx, 1);
      pushEdgeSafe({
        id: `auto_${newNodeId}_output`,
        fromNodeId: newNodeId,
        fromPort: newOutPort.id,
        toNodeId: OUTPUT_ID,
        toPort: 'composite_in',
        signalType: 'video',
        isAuto: true,
      });
    } else if (!currentOutputEdge && !isOutputBlocked && newOutPort?.signalType === 'video') {
      // First generator on an unwired output -> connect directly to __output__
      pushEdgeSafe({
        id: `auto_${newNodeId}_output`,
        fromNodeId: newNodeId,
        fromPort: newOutPort.id,
        toNodeId: OUTPUT_ID,
        toPort: 'composite_in',
        signalType: 'video',
        isAuto: true,
      });
    }
    // If __output__ is already occupied by another video source/chain, leave the new generator unwired!
    return pruneLayerGraph(layer, { ...base, edges });
  }

  // Inline video effect (or multi-input video effect like KeyMixer / VideoMath / UVDisplace)
  const toVideoPort = PORT_DEFS[newNode.type]?.find(p => p.direction === 'in' && p.signalType === 'video');
  if (!toVideoPort) {
    return pruneLayerGraph(layer, { ...base, edges });
  }

  if (currentOutputEdge) {
    // Only splice inline if the current output was NOT manually locked, or if it's a normal auto chain
    if (currentOutputEdge.isAuto || base.manualOutputTarget !== currentOutputEdge.fromNodeId) {
      edges.splice(outEdgeIdx, 1);
      pushEdgeSafe({
        id: `auto_${currentOutputEdge.fromNodeId}_${newNodeId}`,
        fromNodeId: currentOutputEdge.fromNodeId,
        fromPort: currentOutputEdge.fromPort,
        toNodeId: newNodeId,
        toPort: toVideoPort.id,
        signalType: 'video',
        isAuto: true,
      });
      if (newOutPort?.signalType === 'video') {
        pushEdgeSafe({
          id: `auto_${newNodeId}_output`,
          fromNodeId: newNodeId,
          fromPort: newOutPort.id,
          toNodeId: OUTPUT_ID,
          toPort: 'composite_in',
          signalType: 'video',
          isAuto: true,
        });
      }
    }
  } else {
    // Output is currently empty: chain from the last existing video-out node with no outgoing video edge
    const candidates = resolvedNodes.filter(
      n => n.id !== newNodeId && hasVideoOutPort(n.type) && !edges.some(e => e.fromNodeId === n.id && e.signalType === 'video')
    );
    const prev = candidates[candidates.length - 1];
    const prevOut = prev ? getPrimaryOutput(prev.type) : null;
    if (prev && prevOut?.signalType === 'video') {
      pushEdgeSafe({
        id: `auto_${prev.id}_${newNodeId}`,
        fromNodeId: prev.id,
        fromPort: prevOut.id,
        toNodeId: newNodeId,
        toPort: toVideoPort.id,
        signalType: 'video',
        isAuto: true,
      });
    }
    if (!isOutputBlocked && newOutPort?.signalType === 'video') {
      pushEdgeSafe({
        id: `auto_${newNodeId}_output`,
        fromNodeId: newNodeId,
        fromPort: newOutPort.id,
        toNodeId: OUTPUT_ID,
        toPort: 'composite_in',
        signalType: 'video',
        isAuto: true,
      });
    }
  }

  return pruneLayerGraph(layer, { ...base, edges });
}

/**
 * Removes a node from a layer's graph cleanly:
 * - Deletes all edges touching `removedNodeId` and prunes stale metadata.
 * - If `removedNodeId` was a simple 1-in -> 1-out inline video effect (NOT a source or multi-input mixer)
 *   and `autoRouteEnabled !== false`, cleanly bypasses it (`upstream -> downstream`) without disturbing any other wire.
 */
export function removeNodeFromGraph(
  layerBefore: LayerState,
  layerAfter: LayerState,
  removedNodeId: string
): LayerGraph {
  const existingGraph = layerBefore.graph;
  const autoRouteEnabled = existingGraph?.autoRouteEnabled !== false;
  const prevEdges = existingGraph?.edges ?? [];
  const removedNode = getNodeFromLayer(layerBefore, removedNodeId);

  const remainingEdges = prevEdges.filter(
    e => e.fromNodeId !== removedNodeId && e.toNodeId !== removedNodeId
  );

  // Clean 1-in -> 1-out bypass ONLY for inline single-input effects
  if (
    autoRouteEnabled &&
    removedNode &&
    removedNode.kind === 'effect' &&
    !MULTI_INPUT_VIDEO_TYPES.has(removedNode.type) &&
    !isVideoGeneratorType(removedNode.type)
  ) {
    const incomingVideo = prevEdges.filter(
      e => e.toNodeId === removedNodeId && (e.signalType === 'video' || e.toPort === 'video_in')
    );
    const outgoingVideo = prevEdges.filter(
      e => e.fromNodeId === removedNodeId && (e.signalType === 'video' || e.toPort === 'composite_in')
    );

    if (incomingVideo.length === 1 && outgoingVideo.length === 1) {
      const up = incomingVideo[0];
      const down = outgoingVideo[0];
      const alreadyOccupied = remainingEdges.some(
        e => e.toNodeId === down.toNodeId && e.toPort === down.toPort
      );
      if (!alreadyOccupied && up.fromNodeId !== down.toNodeId) {
        remainingEdges.push({
          id: `auto_bypass_${up.fromNodeId}_${down.toNodeId}_${down.toPort}`,
          fromNodeId: up.fromNodeId,
          fromPort: up.fromPort,
          toNodeId: down.toNodeId,
          toPort: down.toPort,
          signalType: down.signalType || 'video',
          isAuto: true,
        });
      }
    }
  }

  return pruneLayerGraph(layerAfter, {
    ...existingGraph,
    edges: remainingEdges,
    manualOutputTarget:
      existingGraph?.manualOutputTarget === removedNodeId ? undefined : existingGraph?.manualOutputTarget,
    disconnectedPorts: (existingGraph?.disconnectedPorts ?? []).filter(
      p => !p.startsWith(`${removedNodeId}.`)
    ),
  });
}

/**
 * Reconciles a static LayerState + LayerGraph (used when hydrating a layer from scratch or in tests).
 * If `existingGraph` already has edges, preserves and prunes them cleanly without re-scrambling.
 * If `existingGraph` has no edges and `autoRouteEnabled !== false`, replays `autoWireNewNode`
 * in node creation order.
 */
export function reconcileLayerGraph(layer: LayerState, existingGraph?: LayerGraph): LayerGraph {
  const pruned = pruneLayerGraph(layer, existingGraph);
  if (!pruned.autoRouteEnabled) return pruned;
  if (pruned.edges.length > 0) return pruned;

  const nodes = getAllLayerNodes(layer);
  let graph: LayerGraph = pruned;
  for (const n of nodes) {
    graph = autoWireNewNode(layer, graph, n.id);
  }
  return graph;
}

export function buildAutoEdges(layer: LayerState, existingGraph?: LayerGraph): GraphEdge[] {
  return reconcileLayerGraph(layer, existingGraph).edges;
}
