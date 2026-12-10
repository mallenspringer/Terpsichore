import { describe, it, expect } from 'vitest';
import { createDefaultEffect } from '../moduleFactory';
import { PORT_DEFS, MODULE_DISPLAY_NAMES } from '../../components/NodeGraph/portDefs';
import { ALL_MODULES } from '../../components/ModuleCatalog/moduleRegistry';
import { autoWireNewNode } from '../graphUtils';
import { WaveTankSimWGSL, WaveTankRenderWGSL } from '../../renderer/shaders/WaveTank';
import type { WaveTankEffect, LayerState } from '../types';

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

describe('WaveTank module', () => {
  it('creates default WaveTankEffect with expected defaults', () => {
    const ef = createDefaultEffect('WaveTank', 'wt_1') as WaveTankEffect;
    expect(ef.type).toBe('WaveTank');
    expect(ef.mode).toBe('ripple_tank');
    expect(ef.renderMode).toBe('caustics');
    expect(ef.emitterLayout).toBe('ring');
    expect(ef.emitterCount).toBe(4);
  });

  it('registers ports, display name, and Sources catalog entry', () => {
    const ports = PORT_DEFS.WaveTank;
    expect(ports.some(p => p.id === 'video_in' && p.signalType === 'video')).toBe(true);
    expect(ports.some(p => p.id === 'audio_in' && p.signalType === 'audio')).toBe(true);
    expect(ports.some(p => p.id === 'palette_in' && p.signalType === 'palette')).toBe(true);
    expect(ports.some(p => p.id === 'drop_trig' && p.signalType === 'trigger')).toBe(true);
    expect(ports.some(p => p.id === 'video_out' && p.signalType === 'video')).toBe(true);
    expect(ports.some(p => p.id === 'matte_out' && p.signalType === 'video')).toBe(true);

    expect(MODULE_DISPLAY_NAMES.WaveTank).toBe('Wave Tank');

    const catEntry = ALL_MODULES.find(m => m.id === 'WaveTank');
    expect(catEntry).toBeDefined();
    expect(catEntry?.category).toBe('Sources');
    expect(catEntry?.moduleType).toBe('effect:WaveTank');
  });

  it('auto-wires WaveTank as a standalone Source', () => {
    const wt = createDefaultEffect('WaveTank', 'wt_1');
    const layer = makeLayer([wt]);
    const g = autoWireNewNode(layer, layer.graph, 'wt_1');
    expect(g.edges.some(e => e.fromNodeId === 'wt_1' && e.toNodeId === '__output__')).toBe(true);
  });

  it('uses valid WGSL without reserved keywords or non-uniform textureSample calls', () => {
    for (const shader of [WaveTankSimWGSL, WaveTankRenderWGSL]) {
      expect(shader).toContain('fn vs_main');
      expect(shader).toContain('fn fs_main');
      expect(/\b(meta|mod|ref|self|layout)\b/.test(shader)).toBe(false);
      expect(/\btextureSample\s*\(/.test(shader)).toBe(false);
    }
  });
});
