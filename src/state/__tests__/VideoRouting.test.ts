import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../AudioEngine', () => ({
  AudioEngine: {
    getInstance: () => ({
      disconnectNode: vi.fn(),
      unregisterMediaElement: vi.fn(),
      registerMediaElement: vi.fn(),
      setModuleMute: vi.fn(),
      setLayerMute: vi.fn(),
      setMasterMute: vi.fn(),
      setModuleVolume: vi.fn(),
      getBusData: vi.fn(),
    }),
  },
}));

import { useEngineStore } from '../store';
import { OUTPUT_ID, reconcileLayerGraph, wouldCreateVideoCycle } from '../graphUtils';
import { MediaManager } from '../../renderer/MediaManager';
import {
  AnyEffect,
  AnySource,
  LayerState,
  VideoMixerEffect,
  ColorAdjustEffect,
  ShapeGeneratorSource,
} from '../types';

function resetStoreWithEmptyLayer(): string {
  const store = useEngineStore.getState();
  const layerId = store.activeLayerId || Object.keys(store.layers)[0];
  store.setSource(layerId, { type: 'None' } as AnySource);
  const current = useEngineStore.getState().layers[layerId];
  for (const ef of [...current.effects]) {
    store.removeEffect(layerId, ef.id!);
  }
  for (const modId of Object.keys(current.modulators || {})) {
    store.removeModulator(layerId, modId);
  }
  store.updateLayer(layerId, {
    inputSettings: {},
    graph: {
      edges: [],
      disconnectedPorts: [],
      manualOutputTarget: undefined,
      autoRouteEnabled: true,
    },
  });
  return layerId;
}

describe('Video Routing, Mixer Auto-Wiring, and Cleanup', () => {
  let layerId: string;

  beforeEach(() => {
    layerId = resetStoreWithEmptyLayer();
  });

  it('connectEdge overwrites existing isAuto edge on __output__.composite_in and lets overwritten modules reconnect cleanly', () => {
    const store = useEngineStore.getState();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, { id: 'effect_ca1', type: 'ColorAdjust' } as ColorAdjustEffect);

    // Initially auto-routed: source -> effect_ca1 -> __output__
    let layer = useEngineStore.getState().layers[layerId];
    let outEdges = layer.graph!.edges.filter(e => e.toNodeId === OUTPUT_ID);
    expect(outEdges).toHaveLength(1);
    expect(outEdges[0].fromNodeId).toBe('effect_ca1');
    expect(outEdges[0].isAuto).toBe(true);

    // Manually wire source directly to __output__.composite_in — must overwrite the auto edge!
    store.connectEdge(layerId, {
      fromNodeId: 'source',
      fromPort: 'video_out',
      toNodeId: OUTPUT_ID,
      toPort: 'composite_in',
      signalType: 'video',
    });

    layer = useEngineStore.getState().layers[layerId];
    outEdges = layer.graph!.edges.filter(e => e.toNodeId === OUTPUT_ID);
    expect(outEdges).toHaveLength(1);
    expect(outEdges[0].fromNodeId).toBe('source');
    expect(outEdges[0].isAuto).toBe(false);
    expect(layer.graph?.manualOutputTarget).toBe('source');

    // Now reconnect effect_ca1 back to __output__.composite_in — must cleanly overwrite source!
    store.connectEdge(layerId, {
      fromNodeId: 'effect_ca1',
      fromPort: 'video_out',
      toNodeId: OUTPUT_ID,
      toPort: 'composite_in',
      signalType: 'video',
    });

    layer = useEngineStore.getState().layers[layerId];
    outEdges = layer.graph!.edges.filter(e => e.toNodeId === OUTPUT_ID);
    expect(outEdges).toHaveLength(1);
    expect(outEdges[0].fromNodeId).toBe('effect_ca1');
    expect(outEdges[0].isAuto).toBe(false);
    expect(layer.graph?.manualOutputTarget).toBe('effect_ca1');
  });

  it('VideoMixer auto-routes newly added video sources into open v1_in..v4_in slots without hijacking __output__', () => {
    const store = useEngineStore.getState();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, { id: 'effect_mix', type: 'VideoMixer' } as VideoMixerEffect);

    let layer = useEngineStore.getState().layers[layerId];
    const edges = () => useEngineStore.getState().layers[layerId].graph!.edges;

    // source -> mixer.v1_in, mixer -> __output__
    expect(edges().some(e => e.fromNodeId === 'source' && e.toNodeId === 'effect_mix' && e.toPort === 'v1_in')).toBe(true);
    expect(edges().filter(e => e.toNodeId === OUTPUT_ID).map(e => e.fromNodeId)).toEqual(['effect_mix']);

    // Add 3 more video generators (VideoFile, ImageFile, NoiseSource) -> should fill v2_in, v3_in, v4_in
    store.addEffect(layerId, { id: 'effect_vid2', type: 'VideoFile', fileUrl: '' } as unknown as AnyEffect);
    store.addEffect(layerId, { id: 'effect_img3', type: 'ImageFile', fileUrl: '' } as unknown as AnyEffect);
    store.addEffect(layerId, { id: 'effect_noise4', type: 'NoiseSource' } as unknown as AnyEffect);

    expect(edges().some(e => e.fromNodeId === 'effect_vid2' && e.toNodeId === 'effect_mix' && e.toPort === 'v2_in')).toBe(true);
    expect(edges().some(e => e.fromNodeId === 'effect_img3' && e.toNodeId === 'effect_mix' && e.toPort === 'v3_in')).toBe(true);
    expect(edges().some(e => e.fromNodeId === 'effect_noise4' && e.toNodeId === 'effect_mix' && e.toPort === 'v4_in')).toBe(true);
    expect(edges().filter(e => e.toNodeId === OUTPUT_ID).map(e => e.fromNodeId)).toEqual(['effect_mix']);

    // Add a 5th video generator when all 4 mixer inputs are occupied -> stays unwired, does NOT hijack __output__
    store.addEffect(layerId, { id: 'effect_extra5', type: 'ShapeGenerator' } as unknown as AnyEffect);
    expect(edges().filter(e => e.fromNodeId === 'effect_extra5')).toHaveLength(0);
    expect(edges().filter(e => e.toNodeId === OUTPUT_ID).map(e => e.fromNodeId)).toEqual(['effect_mix']);

    // Manually overwrite v2_in with effect_extra5 -> only 1 edge should enter v2_in
    store.connectEdge(layerId, {
      fromNodeId: 'effect_extra5',
      fromPort: 'video_out',
      toNodeId: 'effect_mix',
      toPort: 'v2_in',
      signalType: 'video',
    });
    const v2Edges = edges().filter(e => e.toNodeId === 'effect_mix' && e.toPort === 'v2_in');
    expect(v2Edges).toHaveLength(1);
    expect(v2Edges[0].fromNodeId).toBe('effect_extra5');
    expect(v2Edges[0].isAuto).toBe(false);

    // Ensure no stale references
    layer = useEngineStore.getState().layers[layerId];
    expect(layer.graph!.edges.filter(e => e.toNodeId === OUTPUT_ID)).toHaveLength(1);
  });

  it('does not hijack __output__ when VideoMixer is manually locked to output and new effects are added', () => {
    const store = useEngineStore.getState();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, { id: 'effect_mix', type: 'VideoMixer' } as VideoMixerEffect);

    // Manually lock mixer -> __output__
    store.connectEdge(layerId, {
      fromNodeId: 'effect_mix',
      fromPort: 'video_out',
      toNodeId: OUTPUT_ID,
      toPort: 'composite_in',
      signalType: 'video',
    });

    // Add a ColorAdjust effect
    store.addEffect(layerId, { id: 'effect_fx', type: 'ColorAdjust' } as ColorAdjustEffect);

    const layer = useEngineStore.getState().layers[layerId];
    const outEdges = layer.graph!.edges.filter(e => e.toNodeId === OUTPUT_ID);
    expect(outEdges).toHaveLength(1);
    expect(outEdges[0].fromNodeId).toBe('effect_mix');
    expect(outEdges[0].isAuto).toBe(false);
  });

  it('prevents non-feedback video cycles while allowing FeedbackPro', () => {
    const store = useEngineStore.getState();
    store.addEffect(layerId, { id: 'effect_mix', type: 'VideoMixer' } as VideoMixerEffect);
    store.addEffect(layerId, { id: 'effect_ca', type: 'ColorAdjust' } as ColorAdjustEffect);

    // Wire mixer -> ColorAdjust
    store.connectEdge(layerId, {
      fromNodeId: 'effect_mix',
      fromPort: 'video_out',
      toNodeId: 'effect_ca',
      toPort: 'video_in',
      signalType: 'video',
    });

    // Attempting to wire ColorAdjust -> mixer.v1_in would create a cycle and must be rejected
    store.connectEdge(layerId, {
      fromNodeId: 'effect_ca',
      fromPort: 'video_out',
      toNodeId: 'effect_mix',
      toPort: 'v1_in',
      signalType: 'video',
    });

    const edges = useEngineStore.getState().layers[layerId].graph!.edges;
    expect(edges.some(e => e.fromNodeId === 'effect_ca' && e.toNodeId === 'effect_mix')).toBe(false);

    // FeedbackPro is allowed to form intentional feedback loops
    const nodeTypes = new Map<string, string>([
      ['effect_mix', 'VideoMixer'],
      ['effect_fb', 'FeedbackPro'],
    ]);
    expect(
      wouldCreateVideoCycle(
        [{ id: 'e1', fromNodeId: 'effect_mix', fromPort: 'video_out', toNodeId: 'effect_fb', toPort: 'video_in', signalType: 'video' }],
        'effect_fb',
        'effect_mix',
        nodeTypes
      )
    ).toBe(false);
  });

  it('disconnecting a module from VideoMixer keeps it disconnected and NEVER jumps to the next open mixer channel', () => {
    const store = useEngineStore.getState();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, { id: 'effect_mix', type: 'VideoMixer' } as VideoMixerEffect);
    store.addEffect(layerId, { id: 'effect_vid2', type: 'VideoFile', fileUrl: '' } as unknown as AnyEffect);

    let edges = useEngineStore.getState().layers[layerId].graph!.edges;
    const v1Edge = edges.find(e => e.fromNodeId === 'source' && e.toNodeId === 'effect_mix' && e.toPort === 'v1_in');
    const v2Edge = edges.find(e => e.fromNodeId === 'effect_vid2' && e.toNodeId === 'effect_mix' && e.toPort === 'v2_in');
    expect(v1Edge).toBeDefined();
    expect(v2Edge).toBeDefined();

    // Manually disconnect effect_vid2 from v2_in
    store.disconnectEdge(layerId, v2Edge!.id);
    edges = useEngineStore.getState().layers[layerId].graph!.edges;

    // effect_vid2 must have ZERO outgoing wires (must NOT jump to v3_in, v4_in, or __output__!)
    expect(edges.filter(e => e.fromNodeId === 'effect_vid2')).toHaveLength(0);
    // v1_in and mixer -> __output__ remain completely untouched
    expect(edges.some(e => e.fromNodeId === 'source' && e.toNodeId === 'effect_mix' && e.toPort === 'v1_in')).toBe(true);
    expect(edges.filter(e => e.toNodeId === OUTPUT_ID).map(e => e.fromNodeId)).toEqual(['effect_mix']);

    // Also disconnect source from v1_in -> must stay disconnected too
    store.disconnectEdge(layerId, v1Edge!.id);
    edges = useEngineStore.getState().layers[layerId].graph!.edges;
    expect(edges.filter(e => e.fromNodeId === 'source')).toHaveLength(0);
    expect(edges.filter(e => e.fromNodeId === 'effect_vid2')).toHaveLength(0);
  });

  it('adding an inline effect when VideoMixer exists spawns it unwired (NEVER connecting to both mixer and layer out)', () => {
    const store = useEngineStore.getState();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, { id: 'effect_mix', type: 'VideoMixer' } as VideoMixerEffect);

    // Even WITHOUT manually locking mixer to output, adding ColorAdjust must spawn unwired
    store.addEffect(layerId, { id: 'effect_fx', type: 'ColorAdjust' } as ColorAdjustEffect);

    const edges = useEngineStore.getState().layers[layerId].graph!.edges;
    // effect_fx must NOT be wired to VideoMixer OR to __output__
    expect(edges.filter(e => e.fromNodeId === 'effect_fx' || e.toNodeId === 'effect_fx')).toHaveLength(0);
    // VideoMixer -> __output__ stays intact
    const outEdges = edges.filter(e => e.toNodeId === OUTPUT_ID);
    expect(outEdges).toHaveLength(1);
    expect(outEdges[0].fromNodeId).toBe('effect_mix');

    // Adding a new video generator (e.g. replacing cleared source) connects ONLY to an open mixer slot, NEVER to __output__
    store.setSource(layerId, { type: 'None' } as AnySource);
    store.setSource(layerId, { type: 'NoiseSource' } as AnySource);
    const edgesAfterSwap = useEngineStore.getState().layers[layerId].graph!.edges;
    const sourceOutEdges = edgesAfterSwap.filter(e => e.fromNodeId === 'source');
    expect(sourceOutEdges).toHaveLength(1);
    expect(sourceOutEdges[0].toNodeId).toBe('effect_mix');
    expect(sourceOutEdges[0].toPort).toBe('v1_in');
    expect(edgesAfterSwap.filter(e => e.toNodeId === OUTPUT_ID).map(e => e.fromNodeId)).toEqual(['effect_mix']);
  });

  it('removeEffect prunes dangling edges, manualOutputTarget, and inputSettings, and cleanly bypasses inline effects', () => {
    const store = useEngineStore.getState();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, { id: 'effect_ca', type: 'ColorAdjust' } as ColorAdjustEffect);
    store.updateInputSettings(layerId, 'effect_ca.brightness', { amount: 0.5, bipolar: false, invert: false });

    // Inline chain: source -> effect_ca -> __output__
    store.removeEffect(layerId, 'effect_ca');

    const layer = useEngineStore.getState().layers[layerId];
    expect(layer.graph!.edges.some(e => e.fromNodeId === 'effect_ca' || e.toNodeId === 'effect_ca')).toBe(false);
    expect(layer.graph!.manualOutputTarget).toBeUndefined();
    expect(layer.inputSettings?.['effect_ca.brightness']).toBeUndefined();
    // Clean bypass: source -> __output__
    expect(layer.graph!.edges.some(e => e.fromNodeId === 'source' && e.toNodeId === OUTPUT_ID)).toBe(true);
  });

  it('setSource to None or a different type wipes stale source.* disconnectedPorts, edges, and inputSettings', () => {
    const store = useEngineStore.getState();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.updateInputSettings(layerId, 'source.scale', { amount: 0.8, bipolar: true, invert: false });
    store.connectEdge(layerId, {
      fromNodeId: 'source',
      fromPort: 'video_out',
      toNodeId: OUTPUT_ID,
      toPort: 'composite_in',
      signalType: 'video',
    });

    // Remove source
    store.setSource(layerId, { type: 'None' } as AnySource);
    let layer = useEngineStore.getState().layers[layerId];
    expect(layer.graph!.edges).toHaveLength(0);
    expect(layer.graph!.manualOutputTarget).toBeUndefined();
    expect(layer.inputSettings?.['source.scale']).toBeUndefined();

    // Add a brand new VideoFile source — must auto-wire cleanly with no leftover state
    store.setSource(layerId, { type: 'VideoFile', fileUrl: '' } as AnySource);
    layer = useEngineStore.getState().layers[layerId];
    expect(layer.graph!.edges.some(e => e.fromNodeId === 'source' && e.toNodeId === OUTPUT_ID)).toBe(true);
  });

  it('setAutoRouteEnabled(false) freezes existing auto edges as manual and leaves newly added modules unwired', () => {
    const store = useEngineStore.getState();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, { id: 'effect_mix', type: 'VideoMixer' } as VideoMixerEffect);

    // Toggle Auto-Wire OFF
    store.setAutoRouteEnabled(layerId, false);
    let layer = useEngineStore.getState().layers[layerId];
    expect(layer.graph!.autoRouteEnabled).toBe(false);
    // Existing edges remain connected as manual wires (canvas stays live)
    expect(layer.graph!.edges.length).toBeGreaterThanOrEqual(2);
    expect(layer.graph!.edges.every(e => e.isAuto === false)).toBe(true);

    // Adding a new video module while Auto-Wire is OFF leaves it completely unwired
    store.addEffect(layerId, { id: 'effect_vid2', type: 'VideoFile', fileUrl: '' } as unknown as AnyEffect);
    layer = useEngineStore.getState().layers[layerId];
    expect(layer.graph!.edges.some(e => e.fromNodeId === 'effect_vid2' || e.toNodeId === 'effect_vid2')).toBe(false);
  });

  it('reconcileLayerGraph deduplicates legacy graphs with both an auto and manual edge on the same port', () => {
    const layer: LayerState = {
      ...useEngineStore.getState().layers[layerId],
      source: { type: 'ShapeGenerator' } as ShapeGeneratorSource,
      effects: [{ id: 'effect_ca', type: 'ColorAdjust' } as ColorAdjustEffect],
    };

    const reconciled = reconcileLayerGraph(layer, {
      edges: [
        { id: 'auto_1', fromNodeId: 'effect_ca', fromPort: 'video_out', toNodeId: OUTPUT_ID, toPort: 'composite_in', signalType: 'video', isAuto: true },
        { id: 'manual_1', fromNodeId: 'source', fromPort: 'video_out', toNodeId: OUTPUT_ID, toPort: 'composite_in', signalType: 'video', isAuto: false },
      ],
      disconnectedPorts: [],
    });

    const outEdges = reconciled.edges.filter(e => e.toNodeId === OUTPUT_ID);
    expect(outEdges).toHaveLength(1);
    expect(outEdges[0].id).toBe('manual_1');
    expect(outEdges[0].fromNodeId).toBe('source');
  });

  it('MediaManager.cleanupInactive detaches onerror before teardown (no empty-src error) and clears activeDeviceIds & bitmaps', () => {
    const mm = new MediaManager();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    let assignedEmptySrc = false;
    const closeSpy = vi.fn();
    const trackStopSpy = vi.fn();

    const fakeVideo: any = {
      paused: false,
      srcObject: { getTracks: () => [{ stop: trackStopSpy }] },
      onerror: vi.fn(),
      onloadedmetadata: vi.fn(),
      pause: vi.fn(),
      removeAttribute: vi.fn(),
      load: vi.fn(() => {
        // Simulate browser firing onerror if handler wasn't cleared first
        if (typeof fakeVideo.onerror === 'function') {
          fakeVideo.onerror();
        }
      }),
      remove: vi.fn(),
    };
    Object.defineProperty(fakeVideo, 'src', {
      get: () => '',
      set: (val: string) => {
        if (val === '') assignedEmptySrc = true;
      },
    });

    (mm as any).videoElements['effect_dead'] = fakeVideo;
    (mm as any).activeDeviceIds['effect_dead'] = 'cam_0';
    (mm as any).imageBitmaps['effect_dead'] = { close: closeSpy };
    (mm as any).imageElements['effect_dead'] = { onload: vi.fn(), onerror: vi.fn() };

    mm.cleanupInactive(new Set<string>(), {});

    expect(assignedEmptySrc).toBe(false);
    expect(fakeVideo.onerror).toBeNull();
    expect(fakeVideo.removeAttribute).toHaveBeenCalledWith('src');
    expect(trackStopSpy).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect((mm as any).videoElements['effect_dead']).toBeUndefined();
    expect((mm as any).activeDeviceIds['effect_dead']).toBeUndefined();
    expect((mm as any).imageBitmaps['effect_dead']).toBeUndefined();
    expect(errorSpy).not.toHaveBeenCalled();

    errorSpy.mockRestore();
  });
});
