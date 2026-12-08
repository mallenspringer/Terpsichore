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
import { RasterSynthEncodeWGSL, RasterSynthDecodeWGSL } from '../../renderer/shaders/RasterSynth';
import { AnySource, RasterSynthEffect, ShapeGeneratorSource, VideoMixerEffect } from '../types';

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

describe('RasterSynth (Composite Video Synthesizer & Timing Processor)', () => {
  let layerId: string;

  beforeEach(() => {
    layerId = resetEmptyLayer();
  });

  it('creates default RasterSynthEffect with NTSC composite & dual VCO defaults', () => {
    const ef = createDefaultEffect('RasterSynth', 'rs_test') as RasterSynthEffect;
    expect(ef.id).toBe('rs_test');
    expect(ef.type).toBe('RasterSynth');
    expect(ef.inputMode).toBe('auto');
    expect(ef.colorStandard).toBe('ntsc');
    expect(ef.oscAFreq).toBe(4.0);
    expect(ef.oscBFreq).toBe(3.0);
    expect(ef.wavefold).toBe(0.6);
    expect(ef.phaseLock).toBe(true);
    expect(ef.wireInject).toBe(0.0);
    expect(ef.carrierDetune).toBe(0.0);
  });

  it('registers PORT_DEFS, MODULE_DISPLAY_NAMES, and ALL_MODULES catalog entry', () => {
    const ports = PORT_DEFS.RasterSynth;
    expect(ports).toBeDefined();
    const ids = ports.map(p => p.id);
    expect(ids).toContain('video_in');
    expect(ids).toContain('mod_video_in');
    expect(ids).toContain('audio_in');
    expect(ids).toContain('palette_in');
    expect(ids).toContain('h_freq_cv');
    expect(ids).toContain('v_freq_cv');
    expect(ids).toContain('fm_cv');
    expect(ids).toContain('fold_cv');
    expect(ids).toContain('phase_cv');
    expect(ids).toContain('sync_crush_cv');
    expect(ids).toContain('sync_reset_trig');
    expect(ids).toContain('video_out');
    expect(ids).toContain('matte_out');

    expect(MODULE_DISPLAY_NAMES.RasterSynth).toBe('Raster Synth');
    const catalogEntry = ALL_MODULES.find(m => m.id === 'RasterSynth');
    expect(catalogEntry).toBeDefined();
    expect(catalogEntry?.moduleType).toBe('effect:RasterSynth');
    expect(catalogEntry?.category).toBe('Effects');
  });

  it('auto-wires cleanly in standalone, inline upstream, and VideoMixer topologies', () => {
    const store = useEngineStore.getState();

    // 1. Standalone on empty layer -> connects directly to __output__
    store.addEffect(layerId, createDefaultEffect('RasterSynth', 'rs_solo'));
    let edges = useEngineStore.getState().layers[layerId].graph!.edges;
    expect(edges.some(e => e.fromNodeId === 'rs_solo' && e.toNodeId === OUTPUT_ID)).toBe(true);

    // 2. Added after a source (no mixer) -> splices source -> RasterSynth -> __output__
    resetEmptyLayer();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, createDefaultEffect('RasterSynth', 'rs_inline'));
    edges = useEngineStore.getState().layers[layerId].graph!.edges;
    expect(edges.some(e => e.fromNodeId === 'source' && e.toNodeId === 'rs_inline' && e.toPort === 'video_in')).toBe(true);
    expect(edges.some(e => e.fromNodeId === 'rs_inline' && e.toNodeId === OUTPUT_ID)).toBe(true);

    // 3. Added when a VideoMixer exists -> auto-patches into open mixer slot without touching __output__
    resetEmptyLayer();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, { id: 'effect_mix', type: 'VideoMixer' } as VideoMixerEffect);
    store.addEffect(layerId, createDefaultEffect('RasterSynth', 'rs_mix'));
    edges = useEngineStore.getState().layers[layerId].graph!.edges;
    expect(edges.some(e => e.fromNodeId === 'rs_mix' && e.toNodeId === 'effect_mix' && e.toPort === 'v2_in')).toBe(true);
    expect(edges.filter(e => e.toNodeId === OUTPUT_ID).map(e => e.fromNodeId)).toEqual(['effect_mix']);
  });

  it('SignalDispatcher propagates video_out / matte_out and triggers syncResetTrigger on rising sync_reset_trig', () => {
    const store = useEngineStore.getState();
    store.addEffect(layerId, createDefaultEffect('RasterSynth', 'rs_disp'));
    store.updateLayer(layerId, {
      modulators: {
        trig_src: { type: 'TriggerPad', isPressed: true } as any,
      },
    });
    store.connectEdge(layerId, {
      fromNodeId: 'trig_src',
      fromPort: 'trigger_out',
      toNodeId: 'rs_disp',
      toPort: 'sync_reset_trig',
      signalType: 'trigger',
    });

    const dispatcher = SignalDispatcher.getInstance();
    dispatcher.execute();

    const signals = dispatcher.getLatestSignals(layerId);
    expect(signals['rs_disp.video_out']).toBe(1.0);
    expect(signals['rs_disp.matte_out']).toBe(1.0);

    const updated = useEngineStore.getState().layers[layerId].effects.find(e => e.id === 'rs_disp') as RasterSynthEffect;
    expect(updated.syncResetTrigger).toBeTypeOf('number');
    expect(updated.syncResetTrigger).toBeGreaterThan(0);
  });

  it('exports valid 2-pass encode/decode WGSL shaders with RasterSynthUniforms, StageOutput, audioWave, wireTex, and fs_main', () => {
    expect(RasterSynthEncodeWGSL).toContain('struct RasterSynthUniforms');
    expect(RasterSynthEncodeWGSL).toContain('var<storage, read> audioWave: array<f32>');
    expect(RasterSynthEncodeWGSL).toContain('fn fs_main(');

    expect(RasterSynthDecodeWGSL).toContain('struct RasterSynthUniforms');
    expect(RasterSynthDecodeWGSL).toContain('struct StageOutput');
    expect(RasterSynthDecodeWGSL).toContain('var wireTex: texture_2d<f32>');
    expect(RasterSynthDecodeWGSL).toContain('fn fs_main(');
  });
});
