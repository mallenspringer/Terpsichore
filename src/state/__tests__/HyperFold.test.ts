import { describe, it, expect } from 'vitest';
import { createDefaultEffect } from '../moduleFactory';
import { PORT_DEFS, MODULE_DISPLAY_NAMES } from '../../components/NodeGraph/portDefs';
import { ALL_MODULES } from '../../components/ModuleCatalog/moduleRegistry';
import { autoWireNewNode } from '../graphUtils';
import { HyperFoldWGSL } from '../../renderer/shaders/HyperFold';
import type { HyperFoldEffect, LayerState } from '../types';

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

describe('HyperFold module', () => {
  it('creates default HyperFoldEffect with expected defaults', () => {
    const ef = createDefaultEffect('HyperFold', 'hf_1') as HyperFoldEffect;
    expect(ef.type).toBe('HyperFold');
    expect(ef.preset).toBe('kaleido_ifs');
    expect(ef.colorMode).toBe('palette_smooth');
    expect(ef.symmetryOrder).toBe(6);
    expect(ef.iterations).toBe(8);
    expect(ef.outlineEnabled).toBe(false);
    expect(ef.outlineColor).toBe('#000000');
    expect(ef.outlineWidth).toBe(1.5);
  });

  it('registers ports, display name, and Sources catalog entry', () => {
    const ports = PORT_DEFS.HyperFold;
    expect(ports.some(p => p.id === 'video_in' && p.signalType === 'video')).toBe(true);
    expect(ports.some(p => p.id === 'palette_in' && p.signalType === 'palette')).toBe(true);
    expect(ports.some(p => p.id === 'zoom_cv' && p.signalType === 'modulation')).toBe(true);
    expect(ports.some(p => p.id === 'pulse_trig' && p.signalType === 'trigger')).toBe(true);
    expect(ports.some(p => p.id === 'video_out' && p.signalType === 'video')).toBe(true);
    expect(ports.some(p => p.id === 'matte_out' && p.signalType === 'video')).toBe(true);

    expect(MODULE_DISPLAY_NAMES.HyperFold).toBe('Hyper Fold');

    const catEntry = ALL_MODULES.find(m => m.id === 'HyperFold');
    expect(catEntry).toBeDefined();
    expect(catEntry?.category).toBe('Sources');
    expect(catEntry?.moduleType).toBe('effect:HyperFold');
  });

  it('auto-wires HyperFold as a standalone Source', () => {
    const hf = createDefaultEffect('HyperFold', 'hf_1');
    const layer = makeLayer([hf]);
    const g = autoWireNewNode(layer, layer.graph, 'hf_1');
    expect(g.edges.some(e => e.fromNodeId === 'hf_1' && e.toNodeId === '__output__')).toBe(true);
  });

  it('uses valid WGSL without reserved keywords or non-uniform textureSample calls', () => {
    expect(HyperFoldWGSL).toContain('fn vs_main');
    expect(HyperFoldWGSL).toContain('fn fs_main');
    expect(/\b(meta|mod|ref|self)\b/.test(HyperFoldWGSL)).toBe(false);
    expect(/\btextureSample\s*\(/.test(HyperFoldWGSL)).toBe(false);
  });
});
