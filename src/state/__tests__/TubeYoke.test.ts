import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../AudioEngine', () => ({
  AudioEngine: {
    getInstance: () => ({
      update: vi.fn(),
      disconnectNode: vi.fn(),
      unregisterMediaElement: vi.fn(),
      registerMediaElement: vi.fn(),
      setModuleMute: vi.fn(),
      setLayerMute: vi.fn(),
      setMasterMute: vi.fn(),
      setModuleVolume: vi.fn(),
      setLayerAudioTarget: vi.fn(),
      getBusData: vi.fn(),
    }),
  },
}));

import { createDefaultEffect } from '../moduleFactory';
import { PORT_DEFS, MODULE_DISPLAY_NAMES } from '../../components/NodeGraph/portDefs';
import { ALL_MODULES } from '../../components/ModuleCatalog/moduleRegistry';
import { useEngineStore } from '../store';
import { OUTPUT_ID } from '../graphUtils';
import { SignalDispatcher } from '../SignalDispatcher';
import { TubeYokeRasterWGSL, TubeYokeRuttWGSL } from '../../renderer/shaders/TubeYoke';
import { AnySource, TubeYokeEffect, ShapeGeneratorSource, VideoMixerEffect } from '../types';

function resetEmptyLayer(): string {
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
    graph: { edges: [], disconnectedPorts: [], manualOutputTarget: undefined, autoRouteEnabled: true },
  });
  return layerId;
}

describe('TubeYoke (CRT Deflection, Rutt-Etra & Magnetic Purity)', () => {
  let layerId: string;

  beforeEach(() => {
    layerId = resetEmptyLayer();
  });

  it('creates default TubeYokeEffect with yoke_raster mode, 96 scanlines, and magnet purity defaults', () => {
    const ef = createDefaultEffect('TubeYoke', 'ty_test') as TubeYokeEffect;
    expect(ef.id).toBe('ty_test');
    expect(ef.type).toBe('TubeYoke');
    expect(ef.mode).toBe('yoke_raster');
    expect(ef.scanlineCount).toBe(96);
    expect(ef.yokeHSize).toBe(1.0);
    expect(ef.yokeVSize).toBe(1.0);
    expect(ef.purityShift).toBe(1.0);
    expect(ef.magnet1Enabled).toBe(true);
    expect(ef.magnet2Enabled).toBe(false);
  });

  it('registers PORT_DEFS, MODULE_DISPLAY_NAMES, and ALL_MODULES catalog entry', () => {
    const ports = PORT_DEFS.TubeYoke;
    expect(ports).toBeDefined();
    const ids = ports.map(p => p.id);
    expect(ids).toContain('video_in');
    expect(ids).toContain('displace_in');
    expect(ids).toContain('audio_in');
    expect(ids).toContain('rutt_depth_cv');
    expect(ids).toContain('yoke_h_cv');
    expect(ids).toContain('yoke_v_cv');
    expect(ids).toContain('collapse_cv');
    expect(ids).toContain('magnet_x_cv');
    expect(ids).toContain('magnet_y_cv');
    expect(ids).toContain('magnet_str_cv');
    expect(ids).toContain('degauss_trig');
    expect(ids).toContain('video_out');
    expect(ids).toContain('matte_out');

    expect(MODULE_DISPLAY_NAMES.TubeYoke).toBe('Tube Yoke');
    const catalogEntry = ALL_MODULES.find(m => m.id === 'TubeYoke');
    expect(catalogEntry).toBeDefined();
    expect(catalogEntry?.moduleType).toBe('effect:TubeYoke');
    expect(catalogEntry?.category).toBe('Effects');
  });

  it('auto-wires cleanly in standalone, inline upstream, and VideoMixer topologies', () => {
    const store = useEngineStore.getState();

    // 1. Standalone on empty layer -> connects to __output__
    store.addEffect(layerId, createDefaultEffect('TubeYoke', 'ty_solo'));
    let edges = useEngineStore.getState().layers[layerId].graph!.edges;
    expect(edges.some(e => e.fromNodeId === 'ty_solo' && e.toNodeId === OUTPUT_ID)).toBe(true);

    // 2. Added after a source (no mixer) -> splices source -> TubeYoke -> __output__
    resetEmptyLayer();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, createDefaultEffect('TubeYoke', 'ty_inline'));
    edges = useEngineStore.getState().layers[layerId].graph!.edges;
    expect(edges.some(e => e.fromNodeId === 'source' && e.toNodeId === 'ty_inline' && e.toPort === 'video_in')).toBe(true);
    expect(edges.some(e => e.fromNodeId === 'ty_inline' && e.toNodeId === OUTPUT_ID)).toBe(true);

    // 3. Added when a VideoMixer exists -> auto-patches into open mixer slot without touching __output__
    resetEmptyLayer();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, { id: 'effect_mix', type: 'VideoMixer' } as VideoMixerEffect);
    store.addEffect(layerId, createDefaultEffect('TubeYoke', 'ty_mix'));
    edges = useEngineStore.getState().layers[layerId].graph!.edges;
    expect(edges.some(e => e.fromNodeId === 'ty_mix' && e.toNodeId === 'effect_mix' && e.toPort === 'v2_in')).toBe(true);
    expect(edges.filter(e => e.toNodeId === OUTPUT_ID).map(e => e.fromNodeId)).toEqual(['effect_mix']);
  });

  it('SignalDispatcher propagates video_out / matte_out and triggers degaussTrigger on rising degauss_trig', () => {
    const store = useEngineStore.getState();
    store.addEffect(layerId, createDefaultEffect('TubeYoke', 'ty_disp'));
    store.updateLayer(layerId, {
      modulators: {
        deg_trig: { type: 'TriggerPad', isPressed: true } as any,
      },
    });
    store.connectEdge(layerId, {
      fromNodeId: 'deg_trig',
      fromPort: 'trigger_out',
      toNodeId: 'ty_disp',
      toPort: 'degauss_trig',
      signalType: 'trigger',
    });

    const dispatcher = SignalDispatcher.getInstance();
    dispatcher.execute();

    const signals = dispatcher.getLatestSignals(layerId);
    expect(signals['ty_disp.video_out']).toBe(1.0);
    expect(signals['ty_disp.matte_out']).toBe(1.0);

    const updated = useEngineStore.getState().layers[layerId].effects.find(e => e.id === 'ty_disp') as TubeYokeEffect;
    expect(updated.degaussTrigger).toBeTypeOf('number');
    expect(updated.degaussTrigger).toBeGreaterThan(0);
  });

  it('exports valid WGSL shaders for Raster and 3D Rutt-Etra with magnet & purity helpers', () => {
    expect(TubeYokeRasterWGSL).toContain('struct TubeYokeUniforms');
    expect(TubeYokeRasterWGSL).toContain('struct StageOutput');
    expect(TubeYokeRasterWGSL).toContain('fn evalMagnetField(');
    expect(TubeYokeRasterWGSL).toContain('fn applyPurityShift(');
    expect(TubeYokeRasterWGSL).toContain('fn fs_main(');

    expect(TubeYokeRuttWGSL).toContain('struct TubeYokeUniforms');
    expect(TubeYokeRuttWGSL).toContain('struct StageOutput');
    expect(TubeYokeRuttWGSL).toContain('fn vs_main(');
    expect(TubeYokeRuttWGSL).toContain('fn fs_main(');
  });
});
