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
import { CircuitBendWGSL } from '../../renderer/shaders/CircuitBend';
import { AnySource, CircuitBendEffect, ShapeGeneratorSource, VideoMixerEffect } from '../types';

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

describe('CircuitBend (Dirty Video Mixer, Voltage Starve & Bend Switches)', () => {
  let layerId: string;

  beforeEach(() => {
    layerId = resetEmptyLayer();
  });

  it('creates default CircuitBendEffect with dirty mix, overdrive, and bend switches off', () => {
    const ef = createDefaultEffect('CircuitBend', 'cb_test') as CircuitBendEffect;
    expect(ef.id).toBe('cb_test');
    expect(ef.type).toBe('CircuitBend');
    expect(ef.dirtyMix).toBe(0.5);
    expect(ef.syncFight).toBe(0.55);
    expect(ef.diodeClip).toBe(0.35);
    expect(ef.voltageStarve).toBe(0.0);
    expect(ef.enhancerGain).toBe(0.25);
    expect(ef.cometSmear).toBe(0.15);
    expect(ef.bendSyncStarve).toBe(false);
    expect(ef.bendDcClamp).toBe(false);
    expect(ef.bendChromaKill).toBe(false);
    expect(ef.bendLumaInvert).toBe(false);
    expect(ef.bendBusShort).toBe(false);
  });

  it('registers PORT_DEFS, MODULE_DISPLAY_NAMES, and ALL_MODULES catalog entry', () => {
    const ports = PORT_DEFS.CircuitBend;
    expect(ports).toBeDefined();
    const ids = ports.map(p => p.id);
    expect(ids).toContain('a_in');
    expect(ids).toContain('b_in');
    expect(ids).toContain('mix_cv');
    expect(ids).toContain('starve_cv');
    expect(ids).toContain('overdrive_cv');
    expect(ids).toContain('glitch_cv');
    expect(ids).toContain('bend_trig');
    expect(ids).toContain('video_out');
    expect(ids).toContain('matte_out');

    expect(MODULE_DISPLAY_NAMES.CircuitBend).toBe('Circuit Bend');
    const catalogEntry = ALL_MODULES.find(m => m.id === 'CircuitBend');
    expect(catalogEntry).toBeDefined();
    expect(catalogEntry?.moduleType).toBe('effect:CircuitBend');
    expect(catalogEntry?.category).toBe('Effects');
  });

  it('auto-wires cleanly into a_in on linear layers and spawns unwired when VideoMixer exists', () => {
    const store = useEngineStore.getState();

    // 1. Linear layer: source -> CircuitBend.a_in -> __output__
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, createDefaultEffect('CircuitBend', 'cb_inline'));
    let edges = useEngineStore.getState().layers[layerId].graph!.edges;
    expect(edges.some(e => e.fromNodeId === 'source' && e.toNodeId === 'cb_inline' && e.toPort === 'a_in')).toBe(true);
    expect(edges.some(e => e.fromNodeId === 'cb_inline' && e.toNodeId === OUTPUT_ID)).toBe(true);

    // 2. With VideoMixer present: spawns unwired so user can patch A/B intentionally
    resetEmptyLayer();
    store.setSource(layerId, { type: 'ShapeGenerator' } as ShapeGeneratorSource);
    store.addEffect(layerId, { id: 'effect_mix', type: 'VideoMixer' } as VideoMixerEffect);
    store.addEffect(layerId, createDefaultEffect('CircuitBend', 'cb_unwired'));
    edges = useEngineStore.getState().layers[layerId].graph!.edges;
    expect(edges.filter(e => e.fromNodeId === 'cb_unwired' || e.toNodeId === 'cb_unwired')).toHaveLength(0);
    expect(edges.filter(e => e.toNodeId === OUTPUT_ID).map(e => e.fromNodeId)).toEqual(['effect_mix']);
  });

  it('SignalDispatcher propagates video_out / matte_out and triggers bendBurstTrigger on rising bend_trig', () => {
    const store = useEngineStore.getState();
    store.addEffect(layerId, createDefaultEffect('CircuitBend', 'cb_disp'));
    store.updateLayer(layerId, {
      modulators: {
        trig_src: { type: 'TriggerPad', isPressed: true } as any,
      },
    });
    store.connectEdge(layerId, {
      fromNodeId: 'trig_src',
      fromPort: 'trigger_out',
      toNodeId: 'cb_disp',
      toPort: 'bend_trig',
      signalType: 'trigger',
    });

    const dispatcher = SignalDispatcher.getInstance();
    dispatcher.execute();

    const signals = dispatcher.getLatestSignals(layerId);
    expect(signals['cb_disp.video_out']).toBe(1.0);
    expect(signals['cb_disp.matte_out']).toBe(1.0);

    const updated = useEngineStore.getState().layers[layerId].effects.find(e => e.id === 'cb_disp') as CircuitBendEffect;
    expect(updated.bendBurstTrigger).toBeTypeOf('number');
    expect(updated.bendBurstTrigger).toBeGreaterThan(0);
  });

  it('exports valid CircuitBendWGSL shader with CircuitBendUniforms, StageOutput, texA, texB, and fs_main', () => {
    expect(CircuitBendWGSL).toContain('struct CircuitBendUniforms');
    expect(CircuitBendWGSL).toContain('struct StageOutput');
    expect(CircuitBendWGSL).toContain('var texA: texture_2d<f32>');
    expect(CircuitBendWGSL).toContain('var texB: texture_2d<f32>');
    expect(CircuitBendWGSL).toContain('fn fs_main(');
  });
});
