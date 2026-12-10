import { describe, it, expect } from 'vitest';
import { createDefaultEffect } from '../moduleFactory';
import { PORT_DEFS, SIGNAL_COLORS } from '../../components/NodeGraph/portDefs';
import { ALL_MODULES } from '../../components/ModuleCatalog/moduleRegistry';
import { autoWireNewNode, wouldCreateVideoCycle } from '../graphUtils';
import {
  GeoLoomSimulation,
  GEOLOOM_GRID_W,
  GEOLOOM_GRID_H,
  type GeoLoomStepParams,
} from '../../renderer/GeoLoomSimulation';
import type { GeoLoomEffect, GeoLoomPreset, LayerState } from '../types';
import { GeoLoomBgWGSL, GeoLoomLinesWGSL } from '../../renderer/shaders/GeoLoom';
import { stampSegmentColors } from '../../renderer/GeometryBus';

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

function makeStepParams(overrides: Partial<GeoLoomStepParams> = {}): GeoLoomStepParams {
  return {
    preset: 'pcb_traces',
    seedCount: 6,
    growthSpeed: 2.0,
    branchProb: 0.3,
    angleStep: 45,
    maxSegments: 800,
    collisionMode: 'stop',
    fillMode: 'continuous',
    holdDuration: 1.0,
    paused: false,
    seedCv: 0,
    audioEnergy: 0,
    audioTransient: 0,
    audioSpectrumHue: 0,
    ...overrides,
  };
}

describe('GeoLoom module', () => {
  it('creates default GeoLoomEffect with balanced defaults', () => {
    const ef = createDefaultEffect('GeoLoom', 'geo_1') as GeoLoomEffect;
    expect(ef.type).toBe('GeoLoom');
    expect(ef.preset).toBe('pcb_traces');
    expect(ef.negSpaceMode).toBe('solid_palette');
    expect(ef.lineColorMode).toBe('palette');
    expect(ef.bgOpacity).toBe(0.0);
    expect(ef.maxSegments).toBe(1200);
  });

  it('registers geometry signal type, ports, and Sources catalog entry', () => {
    expect(SIGNAL_COLORS.geometry).toBe('#00e5a0');
    const ports = PORT_DEFS.GeoLoom;
    expect(ports.some(p => p.id === 'geom_in' && p.signalType === 'geometry' && p.direction === 'in')).toBe(true);
    expect(ports.some(p => p.id === 'geom_out' && p.signalType === 'geometry' && p.direction === 'out')).toBe(true);
    expect(ports.some(p => p.id === 'video_in' && p.signalType === 'video')).toBe(true);
    expect(ports.some(p => p.id === 'video_out' && p.signalType === 'video')).toBe(true);

    const catEntry = ALL_MODULES.find(m => m.id === 'GeoLoom');
    expect(catEntry).toBeDefined();
    expect(catEntry?.category).toBe('Sources');
    expect(catEntry?.moduleType).toBe('effect:GeoLoom');
  });

  it('auto-wires GeoLoom as a standalone Source', () => {
    const geo1 = createDefaultEffect('GeoLoom', 'geo_1');
    const layerEmpty = makeLayer([geo1]);
    const g1 = autoWireNewNode(layerEmpty, layerEmpty.graph, 'geo_1');
    expect(g1.edges.some(e => e.fromNodeId === 'geo_1' && e.toNodeId === '__output__')).toBe(true);

    // Second GeoLoom leaves __output__ untouched when first occupies it
    const geo2 = createDefaultEffect('GeoLoom', 'geo_2');
    const layerWithOne = makeLayer([geo1, geo2], g1.edges);
    const g2 = autoWireNewNode(layerWithOne, layerWithOne.graph, 'geo_2');
    expect(g2.edges.some(e => e.fromNodeId === 'geo_2' && e.toNodeId === '__output__')).toBe(false);
  });

  it('detects geometry cycles via wouldCreateVideoCycle', () => {
    const edges = [
      { id: 'e1', fromNodeId: 'geo_1', fromPort: 'geom_out', toNodeId: 'geo_2', toPort: 'geom_in', signalType: 'geometry' },
    ];
    const nodeTypes = new Map([
      ['geo_1', 'GeoLoom'],
      ['geo_2', 'GeoLoom'],
      ['geo_3', 'GeoLoom'],
    ]);
    expect(wouldCreateVideoCycle(edges as any, 'geo_2', 'geo_1', nodeTypes)).toBe(true);
    expect(wouldCreateVideoCycle(edges as any, 'geo_1', 'geo_3', nodeTypes)).toBe(false);
  });

  it('grows segments across all 6 presets and leaves unenclosed corners transparent', () => {
    const presets: GeoLoomPreset[] = [
      'pcb_traces',
      'hex_lattice',
      'subdivision',
      'radial_star',
      'truchet_maze',
      'chord_loom',
    ];

    for (const preset of presets) {
      const sim = new GeoLoomSimulation(42);
      const params = makeStepParams({ preset });
      for (let f = 0; f < 30; f++) {
        sim.step(0.033, params, null);
      }
      expect(sim.ownSegments.length).toBeGreaterThan(0);

      sim.rebuildCellMap();
      let hasOccupied = false;
      for (let i = 0; i < GEOLOOM_GRID_W * GEOLOOM_GRID_H; i++) {
        if (sim.sharedOccupancy[i] === 1) hasOccupied = true;
      }
      expect(hasOccupied).toBe(true);
      // Corner (0,0) touches viewport border so it must remain unshaded (A === 0)
      expect(sim.cellMapRGBA[3]).toBe(0);
    }
  });

  it('shades only enclosed cells and leaves unenclosed exterior space transparent', () => {
    const sim = new GeoLoomSimulation(7);
    sim.clear();
    // Draw a closed square box in the center
    sim.addManualSegment(0.25, 0.25, 0.75, 0.25);
    sim.addManualSegment(0.75, 0.25, 0.75, 0.75);
    sim.addManualSegment(0.75, 0.75, 0.25, 0.75);
    sim.addManualSegment(0.25, 0.75, 0.25, 0.25);
    sim.rebuildCellMap();

    // Exterior pixel near top-left (10, 10) must be transparent (A === 0)
    const extIdx = (10 * GEOLOOM_GRID_W + 10) * 4;
    expect(sim.cellMapRGBA[extIdx + 3]).toBe(0);

    // Interior center pixel must be shaded (A === 255, R > 0)
    const cx = Math.floor(GEOLOOM_GRID_W / 2);
    const cy = Math.floor(GEOLOOM_GRID_H / 2);
    const intIdx = (cy * GEOLOOM_GRID_W + cx) * 4;
    expect(sim.cellMapRGBA[intIdx + 3]).toBe(255);
    expect(sim.cellMapRGBA[intIdx]).toBeGreaterThan(0);

    // Enclosing line pixel at top edge midpoint must be dilated (A === 255) so no inner gap appears
    const edgeX = Math.round(0.5 * (GEOLOOM_GRID_W - 1));
    const edgeY = Math.round(0.25 * (GEOLOOM_GRID_H - 1));
    const edgeIdx = (edgeY * GEOLOOM_GRID_W + edgeX) * 4;
    expect(sim.cellMapRGBA[edgeIdx + 3]).toBe(255);
  });

  it('preserves locked segment color & width when stamping in Bake on Emit mode', () => {
    const sim = new GeoLoomSimulation(55);
    sim.clear();
    sim.addManualSegment(0.2, 0.2, 0.4, 0.2, 0.1, 1.0, true);
    stampSegmentColors(sim.ownSegments, 0, 'solid', [1, 0, 0], null, 8.0, true);
    expect(sim.ownSegments[0].locked).toBe(true);

    // Add a second segment and stamp with blue 2px in lockOnStamp mode
    sim.addManualSegment(0.4, 0.2, 0.6, 0.2, 0.5, 1.0, true);
    stampSegmentColors(sim.ownSegments, 0, 'solid', [0, 0, 1], null, 2.0, true);

    expect(sim.ownSegments[0].r).toBeCloseTo(1, 3);
    expect(sim.ownSegments[0].widthPx).toBeCloseTo(8.0, 3);
    expect(sim.ownSegments[1].b).toBeCloseTo(1, 3);
    expect(sim.ownSegments[1].widthPx).toBeCloseTo(2.0, 3);
  });

  it('supports up to 40000 maxSegments without clamping at 4000', () => {
    const sim = new GeoLoomSimulation(99);
    const params = makeStepParams({ maxSegments: 40000, growthSpeed: 6.0, branchProb: 0.8 });
    for (let i = 0; i < 4050; i++) {
      sim.addManualSegment(0.1, 0.1 + (i % 100) * 0.008, 0.9, 0.1 + (i % 100) * 0.008);
    }
    sim.step(0.016, params, null);
    expect(sim.ownSegments.length).toBeGreaterThanOrEqual(4050);
  });

  it('merges upstream geom_in occupancy & segments into downstream GeoLoom', () => {
    const upstream = new GeoLoomSimulation(10);
    const downstream = new GeoLoomSimulation(20);
    const params = makeStepParams();

    for (let f = 0; f < 25; f++) {
      upstream.step(0.033, params, null);
      downstream.step(0.033, params, upstream.getGeomOutData());
    }

    expect(downstream.combinedSegments.length).toBeGreaterThanOrEqual(upstream.ownSegments.length);
    // Stamp distinct colors & independent line widths: upstream = yellow 8px, downstream = green 2px
    stampSegmentColors(upstream.ownSegments, 0, 'solid', [1, 1, 0], null, 8.0);
    stampSegmentColors(downstream.ownSegments, 0, 'solid', [0, 1, 0], null, 2.0);
    downstream.step(0.001, { ...params, paused: true }, upstream.getGeomOutData(8.0));

    const packBuf = new Float32Array(downstream.combinedSegments.length * 12);
    const packedCount = downstream.packInstanceData(packBuf, downstream.combinedSegments.length);
    expect(packedCount).toBe(downstream.combinedSegments.length);
    // First segment (upstream) retains yellow RGB (1, 1, 0) and 8px width
    expect(packBuf[6]).toBeCloseTo(8.0, 3);
    expect(packBuf[8]).toBeCloseTo(1, 3);
    expect(packBuf[9]).toBeCloseTo(1, 3);
    expect(packBuf[10]).toBeCloseTo(0, 3);
    // Last segment (downstream own) retains green RGB (0, 1, 0) and 2px width
    const lastBase = (packedCount - 1) * 12;
    expect(packBuf[lastBase + 6]).toBeCloseTo(2.0, 3);
    expect(packBuf[lastBase + 8]).toBeCloseTo(0, 3);
    expect(packBuf[lastBase + 9]).toBeCloseTo(1, 3);
    expect(packBuf[lastBase + 10]).toBeCloseTo(0, 3);
  });

  it('does not use WGSL reserved keyword meta in GeoLoom shaders', () => {
    expect(/\bmeta\b/.test(GeoLoomBgWGSL)).toBe(false);
    expect(/\bmeta\b/.test(GeoLoomLinesWGSL)).toBe(false);
  });
});
