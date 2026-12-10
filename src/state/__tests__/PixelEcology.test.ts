import { describe, it, expect } from 'vitest';
import { createDefaultEffect } from '../moduleFactory';
import { PORT_DEFS, MODULE_DISPLAY_NAMES } from '../../components/NodeGraph/portDefs';
import { ALL_MODULES } from '../../components/ModuleCatalog/moduleRegistry';
import { autoWireNewNode } from '../graphUtils';
import { getPixelEcologyPreset } from '../../renderer/pixelEcologyPresets';
import { PixelEcologySimulation } from '../../renderer/PixelEcologySimulation';
import { PixelEcologyWGSL } from '../../renderer/shaders/PixelEcology';
import type {
  PixelEcologyEffect,
  PixelEcologyPreset,
  PixelInteractionAction,
  LayerState,
} from '../types';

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

describe('PixelEcology module', () => {
  it('creates default PixelEcologyEffect with 6 species, 6x6 matrix, and transparent background', () => {
    const ef = createDefaultEffect('PixelEcology', 'pe_1') as PixelEcologyEffect;
    expect(ef.type).toBe('PixelEcology');
    expect(ef.preset).toBe('predator_prey');
    expect(ef.species).toHaveLength(6);
    expect(ef.matrix).toHaveLength(6);
    expect(ef.matrix[0]).toHaveLength(6);
    expect(ef.bgOpacity).toBe(0.0);
  });

  it('registers ports, display name, and Sources catalog entry', () => {
    const ports = PORT_DEFS.PixelEcology;
    expect(ports.some(p => p.id === 'video_in' && p.signalType === 'video')).toBe(true);
    expect(ports.some(p => p.id === 'palette_in' && p.signalType === 'palette')).toBe(true);
    expect(ports.some(p => p.id === 'seed_trig' && p.signalType === 'trigger')).toBe(true);
    expect(ports.some(p => p.id === 'mutate_trig' && p.signalType === 'trigger')).toBe(true);
    expect(ports.some(p => p.id === 'video_out' && p.signalType === 'video')).toBe(true);

    expect(MODULE_DISPLAY_NAMES.PixelEcology).toBe('Pixel Ecology');

    const catEntry = ALL_MODULES.find(m => m.id === 'PixelEcology');
    expect(catEntry).toBeDefined();
    expect(catEntry?.category).toBe('Sources');
    expect(catEntry?.moduleType).toBe('effect:PixelEcology');
  });

  it('auto-wires PixelEcology as a standalone Source', () => {
    const pe = createDefaultEffect('PixelEcology', 'pe_1');
    const layer = makeLayer([pe]);
    const g = autoWireNewNode(layer, layer.graph, 'pe_1');
    expect(g.edges.some(e => e.fromNodeId === 'pe_1' && e.toNodeId === '__output__')).toBe(true);
  });

  it('runs all 6 ecosystem presets with active populations', () => {
    const presets: PixelEcologyPreset[] = [
      'predator_prey',
      'crystal_acid',
      'symbiotic_bloom',
      'rps_waves',
      'coral_reef',
      'viral_contagion',
    ];

    for (const preset of presets) {
      const data = getPixelEcologyPreset(preset);
      const sim = new PixelEcologySimulation(12);
      for (let f = 0; f < 10; f++) {
        sim.step(0.04, {
          species: data.species,
          matrix: data.matrix,
          simSpeed: 2.0,
          seedDensity: 0.15,
          emitIntensity: 0.4,
          mutationRate: 0.005,
          boundaryMode: 'wrap',
          emitterLayout: 'scatter',
          paused: false,
          audioEnergy: 0,
          audioMutateBoost: 0,
        });
      }
      expect(sim.countAlive()).toBeGreaterThan(100);
    }
  });

  it('executes deterministic matrix rules: multiply, obliterate, and convert', () => {
    const baseData = getPixelEcologyPreset('predator_prey');
    const species = baseData.species.map(s => ({ ...s, mobility: 0, lifespan: 0 }));
    const matrix: PixelInteractionAction[][] = Array.from({ length: 6 }, () =>
      Array.from({ length: 6 }, () => 'none' as PixelInteractionAction)
    );
    // Species 0 (Green) multiplies on Species 1 (Red), obliterated by Species 2 (Yellow), converts Species 3 (Blue)
    matrix[0][1] = 'multiply';
    matrix[0][2] = 'obliterate';
    matrix[0][3] = 'convert';

    // 1. Multiply: place Green surrounded by Red neighbor
    const simMul = new PixelEcologySimulation(1);
    simMul.clear();
    simMul.setCell(50, 50, 0); // Green
    simMul.setCell(51, 50, 1); // Red
    for (let s = 0; s < 12; s++) simMul.stepOnce(species, matrix, 0, 'walled');
    expect(simMul.countAlive()).toBeGreaterThan(2);

    // 2. Obliterate: place Green completely surrounded by Yellow so any 8-neighbor pick hits Yellow
    const simOblit = new PixelEcologySimulation(2);
    simOblit.clear();
    simOblit.setCell(50, 50, 0); // Green
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        simOblit.setCell(50 + dx, 50 + dy, 2); // Yellow
      }
    }
    simOblit.stepOnce(species, matrix, 0, 'walled');
    expect(simOblit.getCellSpecies(50, 50)).toBe(-1);

    // 3. Convert: place Green completely surrounded by Blue
    const simConv = new PixelEcologySimulation(3);
    simConv.clear();
    simConv.setCell(50, 50, 0); // Green
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        simConv.setCell(50 + dx, 50 + dy, 3); // Blue
      }
    }
    for (let s = 0; s < 25; s++) simConv.stepOnce(species, matrix, 0, 'walled');
    let greenCount = 0;
    for (let i = 0; i < simConv.speciesGrid.length; i++) {
      if (simConv.speciesGrid[i] === 1) greenCount++;
    }
    expect(greenCount).toBeGreaterThan(1);
  });

  it('uses valid WGSL without reserved keywords or non-uniform textureSample calls', () => {
    expect(PixelEcologyWGSL).toContain('fn vs_main');
    expect(PixelEcologyWGSL).toContain('fn fs_main');
    expect(/\b(meta|mod|ref|self)\b/.test(PixelEcologyWGSL)).toBe(false);
    expect(/\btextureSample\s*\(/.test(PixelEcologyWGSL)).toBe(false);
  });
});
