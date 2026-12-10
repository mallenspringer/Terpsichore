import { describe, it, expect } from 'vitest';
import { createDefaultEffect } from '../moduleFactory';
import { PORT_DEFS, MODULE_DISPLAY_NAMES } from '../../components/NodeGraph/portDefs';
import { ALL_MODULES } from '../../components/ModuleCatalog/moduleRegistry';
import { autoWireNewNode } from '../graphUtils';
import {
  TURING_LAB_PRESETS,
  TuringLabSimWGSL,
  TuringLabRenderWGSL,
} from '../../renderer/shaders/TuringLab';
import type { TuringLabEffect, TuringLabPreset, LayerState } from '../types';

function makeLayer(effects: any[] = [], edges: any[] = []): LayerState {
  return {
    id: 'layer_1',
    name: 'Layer 1',
    visible: true,
    muted: false,
    solo: false,
    opacity: 1,
    blendMode: 'normal',
    source: { type: 'None' } as any,
    effects,
    modulators: {},
    graph: {
      edges,
      autoRouteEnabled: true,
    },
  } as LayerState;
}

describe('TuringLab module', () => {
  it('creates default TuringLabEffect with coral_growth defaults and transparent background', () => {
    const ef = createDefaultEffect('TuringLab', 'tl_1') as TuringLabEffect;
    expect(ef.type).toBe('TuringLab');
    expect(ef.preset).toBe('coral_growth');
    expect(ef.renderMode).toBe('bio_shaded');
    expect(ef.bgOpacity).toBe(0.0);
    expect(ef.feedRate).toBeCloseTo(0.0545, 4);
    expect(ef.killRate).toBeCloseTo(0.0620, 4);
  });

  it('defines all 6 reaction-diffusion presets', () => {
    const keys: TuringLabPreset[] = [
      'coral_growth',
      'mitosis',
      'labyrinth',
      'leopard_spots',
      'soliton_worms',
      'chaos_waves',
    ];
    for (const k of keys) {
      expect(TURING_LAB_PRESETS[k]).toBeDefined();
      expect(TURING_LAB_PRESETS[k].feedRate).toBeGreaterThan(0);
      expect(TURING_LAB_PRESETS[k].killRate).toBeGreaterThan(0);
    }
  });

  it('registers ports, display name, and Sources catalog entry', () => {
    const ports = PORT_DEFS.TuringLab;
    expect(ports.some(p => p.id === 'video_in' && p.signalType === 'video')).toBe(true);
    expect(ports.some(p => p.id === 'audio_in' && p.signalType === 'audio')).toBe(true);
    expect(ports.some(p => p.id === 'palette_in' && p.signalType === 'palette')).toBe(true);
    expect(ports.some(p => p.id === 'seed_trig' && p.signalType === 'trigger')).toBe(true);
    expect(ports.some(p => p.id === 'video_out' && p.signalType === 'video')).toBe(true);
    expect(ports.some(p => p.id === 'matte_out' && p.signalType === 'video')).toBe(true);

    expect(MODULE_DISPLAY_NAMES.TuringLab).toBe('Turing Lab');

    const catEntry = ALL_MODULES.find(m => m.id === 'TuringLab');
    expect(catEntry).toBeDefined();
    expect(catEntry?.category).toBe('Sources');
    expect(catEntry?.moduleType).toBe('effect:TuringLab');
  });

  it('auto-wires TuringLab as a standalone Source', () => {
    const tl = createDefaultEffect('TuringLab', 'tl_1');
    const layer = makeLayer([tl]);
    const g = autoWireNewNode(layer, layer.graph, 'tl_1');
    expect(g.edges.some(e => e.fromNodeId === 'tl_1' && e.toNodeId === '__output__')).toBe(true);
  });

  it('uses valid WGSL without reserved keywords or non-uniform textureSample calls', () => {
    for (const shader of [TuringLabSimWGSL, TuringLabRenderWGSL]) {
      const codeOnly = shader.replace(/\/\/.*$/gm, '');
      expect(codeOnly).toContain('fn vs_main');
      expect(codeOnly).toContain('fn fs_main');
      expect(/\b(meta|mod|ref|self|layout|smooth|filter|pass|target|shared|type|static)\b/.test(codeOnly)).toBe(false);
      expect(/\btextureSample\s*\(/.test(codeOnly)).toBe(false);
    }
  });
});
