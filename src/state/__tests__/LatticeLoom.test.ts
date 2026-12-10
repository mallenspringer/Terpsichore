import { describe, it, expect } from 'vitest';
import { createDefaultEffect } from '../moduleFactory';
import { PORT_DEFS } from '../../components/NodeGraph/portDefs';
import { ALL_MODULES } from '../../components/ModuleCatalog/moduleRegistry';
import { autoWireNewNode } from '../graphUtils';
import { GeoLoomSimulation } from '../../renderer/GeoLoomSimulation';
import {
  LatticeLoomSimulation,
  type LatticeLoomStepParams,
} from '../../renderer/LatticeLoomSimulation';
import { GEOM_GRID_W, GEOM_GRID_H } from '../../renderer/GeometryBus';
import type { LatticeLoomEffect, LatticeTopology, LayerState } from '../types';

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

function makeLatticeParams(overrides: Partial<LatticeLoomStepParams> = {}): LatticeLoomStepParams {
  return {
    topology: 'diamond',
    growthPattern: 'ripple',
    symmetry: 'none',
    lifecycle: 'fill_hold',
    geomInMode: 'intersect',
    trussBrace: 'x_brace',
    cellScale: 0.12,
    gridAngle: 0,
    rhombusSkew: 60,
    sweepAngle: 0,
    seedCount: 1,
    growthSpeed: 4.0,
    fillCap: 1.0,
    holdDuration: 1.0,
    paused: false,
    aspect: 16 / 9,
    audioEnergy: 0,
    audioTransient: 0,
    audioSpectrumHue: 0,
    ...overrides,
  };
}

describe('LatticeLoom module', () => {
  it('creates default LatticeLoomEffect with transparent background', () => {
    const ef = createDefaultEffect('LatticeLoom', 'lat_1') as LatticeLoomEffect;
    expect(ef.type).toBe('LatticeLoom');
    expect(ef.topology).toBe('diamond');
    expect(ef.growthPattern).toBe('ripple');
    expect(ef.bgOpacity).toBe(0.0);
    expect(ef.geomInMode).toBe('intersect');
  });

  it('registers geometry ports and Sources catalog entry', () => {
    const ports = PORT_DEFS.LatticeLoom;
    expect(ports.some(p => p.id === 'geom_in' && p.signalType === 'geometry' && p.direction === 'in')).toBe(true);
    expect(ports.some(p => p.id === 'geom_out' && p.signalType === 'geometry' && p.direction === 'out')).toBe(true);
    expect(ports.some(p => p.id === 'step_trig' && p.signalType === 'trigger')).toBe(true);

    const catEntry = ALL_MODULES.find(m => m.id === 'LatticeLoom');
    expect(catEntry).toBeDefined();
    expect(catEntry?.category).toBe('Sources');
    expect(catEntry?.moduleType).toBe('effect:LatticeLoom');
  });

  it('auto-wires LatticeLoom as a standalone Source', () => {
    const lat = createDefaultEffect('LatticeLoom', 'lat_1');
    const layer = makeLayer([lat]);
    const g = autoWireNewNode(layer, layer.graph, 'lat_1');
    expect(g.edges.some(e => e.fromNodeId === 'lat_1' && e.toNodeId === '__output__')).toBe(true);
  });

  it('grows segments and shades enclosed cells across all 7 topologies', () => {
    const topologies: LatticeTopology[] = [
      'diamond',
      'tri_grid',
      'rhombille',
      'truss',
      'hex_grid',
      'semi_regular',
      'polar_web',
    ];

    for (const topology of topologies) {
      const sim = new LatticeLoomSimulation(11);
      const params = makeLatticeParams({ topology, growthSpeed: 6.0 });
      for (let f = 0; f < 40; f++) {
        sim.step(0.04, params, null);
      }
      expect(sim.ownSegments.length).toBeGreaterThan(20);

      sim.rebuildCellMap();
      let enclosedPixels = 0;
      for (let i = 0; i < GEOM_GRID_W * GEOM_GRID_H; i++) {
        if (sim.cellMapRGBA[i * 4 + 3] === 255) enclosedPixels++;
      }
      expect(enclosedPixels).toBeGreaterThan(0);
      // Viewport corner must remain unshaded
      expect(sim.cellMapRGBA[3]).toBe(0);
    }
  });

  it('syncs cross-module geometry cleanly in both directions with GeoLoom', () => {
    // 1. LatticeLoom -> GeoLoom
    const lat = new LatticeLoomSimulation(3);
    const geo = new GeoLoomSimulation(5);
    const latParams = makeLatticeParams({ topology: 'diamond', growthSpeed: 5.0 });
    for (let f = 0; f < 25; f++) {
      lat.step(0.04, latParams, null);
      geo.step(0.04, {
        preset: 'pcb_traces',
        seedCount: 4,
        growthSpeed: 2.0,
        branchProb: 0.25,
        angleStep: 45,
        maxSegments: 1000,
        collisionMode: 'stop',
        fillMode: 'continuous',
        holdDuration: 1.0,
        paused: false,
        seedCv: 0,
        audioEnergy: 0,
        audioTransient: 0,
        audioSpectrumHue: 0,
      }, lat.getGeomOutData());
    }
    expect(geo.combinedSegments.length).toBeGreaterThanOrEqual(lat.ownSegments.length);

    // 2. GeoLoom -> LatticeLoom (intersect vs clip)
    const latIntersect = new LatticeLoomSimulation(9);
    const latClip = new LatticeLoomSimulation(9);
    const geoUpstream = new GeoLoomSimulation(12);
    geoUpstream.clear();
    // Horizontal & vertical barrier wall across center
    geoUpstream.addManualSegment(0.2, 0.5, 0.8, 0.5);
    geoUpstream.addManualSegment(0.5, 0.2, 0.5, 0.8);

    const intersectParams = makeLatticeParams({ geomInMode: 'intersect', growthSpeed: 8.0 });
    const clipParams = makeLatticeParams({ geomInMode: 'clip', growthSpeed: 8.0 });
    for (let f = 0; f < 30; f++) {
      latIntersect.step(0.04, intersectParams, geoUpstream.getGeomOutData());
      latClip.step(0.04, clipParams, geoUpstream.getGeomOutData());
    }
    expect(latIntersect.ownSegments.length).toBeGreaterThan(latClip.ownSegments.length);
  });

  it('advances rings cleanly in cue_step mode on triggerStep()', () => {
    const sim = new LatticeLoomSimulation(15);
    const params = makeLatticeParams({ lifecycle: 'cue_step', growthSpeed: 10.0 });
    for (let f = 0; f < 20; f++) sim.step(0.04, params, null);
    const countAfterRing1 = sim.ownSegments.length;

    sim.triggerStep();
    sim.triggerStep();
    for (let f = 0; f < 20; f++) sim.step(0.04, params, null);
    expect(sim.ownSegments.length).toBeGreaterThan(countAfterRing1);
  });

  it('preserves growth progress when live-modulating cellScale, gridAngle, and rhombusSkew', () => {
    const sim = new LatticeLoomSimulation(21);
    const baseParams = makeLatticeParams({ topology: 'diamond', cellScale: 0.1, gridAngle: 0, rhombusSkew: 60, growthSpeed: 5.0 });
    for (let f = 0; f < 25; f++) {
      sim.step(0.04, baseParams, null);
    }
    const resetBefore = sim.resetCount;
    const countBefore = sim.ownSegments.length;
    const seg0BeforeX1 = sim.ownSegments[0].x1;
    expect(countBefore).toBeGreaterThan(20);

    // Live-modulate scale, angle, and skew without resetting the pattern
    sim.step(0.04, { ...baseParams, cellScale: 0.14, gridAngle: 35, rhombusSkew: 40 }, null);
    expect(sim.resetCount).toBe(resetBefore);
    expect(sim.ownSegments.length).toBeGreaterThanOrEqual(countBefore * 0.5);
    expect(sim.ownSegments[0].x1).not.toBeCloseTo(seg0BeforeX1, 3);
  });

  it('freezes already-emitted segments in Bake on Emit mode while modulating new ones', () => {
    const sim = new LatticeLoomSimulation(33);
    const bakeParams = makeLatticeParams({ topology: 'diamond', cellScale: 0.12, gridAngle: 0, growthSpeed: 2.5, modScope: 'bake' });
    for (let f = 0; f < 6; f++) {
      sim.step(0.04, bakeParams, null);
    }
    expect(sim.ownSegments.length).toBeGreaterThan(10);
    const bakedX1 = sim.ownSegments[0].x1;
    const bakedY1 = sim.ownSegments[0].y1;
    const prevCount = sim.ownSegments.length;

    // Change scale and angle dramatically while growing more segments
    const modParams = { ...bakeParams, cellScale: 0.16, gridAngle: 45 };
    for (let f = 0; f < 10; f++) {
      sim.step(0.04, modParams, null);
    }

    // Previously baked segment 0 stayed frozen in place while new segments were added
    expect(sim.ownSegments[0].x1).toBeCloseTo(bakedX1, 5);
    expect(sim.ownSegments[0].y1).toBeCloseTo(bakedY1, 5);
    expect(sim.ownSegments.length).toBeGreaterThan(prevCount);
  });

  it('sits inactive when waitForTrigger is true and syncs initial trigger through geom_in/geom_out', () => {
    const geo = new GeoLoomSimulation(71);
    const lat = new LatticeLoomSimulation(72);
    geo.setWaitForTrigger(true);
    lat.setWaitForTrigger(true);

    const geoParams = {
      preset: 'pcb_traces' as const,
      seedCount: 4,
      growthSpeed: 2.0,
      branchProb: 0.25,
      angleStep: 45,
      maxSegments: 1000,
      collisionMode: 'stop' as const,
      fillMode: 'continuous' as const,
      holdDuration: 1.0,
      paused: false,
      seedCv: 0,
      audioEnergy: 0,
      audioTransient: 0,
      audioSpectrumHue: 0,
    };
    const latParams = makeLatticeParams({ topology: 'diamond', growthSpeed: 4.0 });

    // Both sit completely inactive before initial trigger
    for (let f = 0; f < 10; f++) {
      geo.step(0.04, geoParams, null);
      lat.step(0.04, latParams, geo.getGeomOutData(2.0));
    }
    expect(geo.triggered).toBe(false);
    expect(lat.triggered).toBe(false);
    expect(geo.ownSegments.length).toBe(0);
    expect(lat.combinedSegments.length).toBe(0);

    // Trigger upstream GeoLoom -> downstream LatticeLoom activates in sync via geom_in
    geo.trigger('pcb_traces', 4, 45, 0);
    for (let f = 0; f < 10; f++) {
      geo.step(0.04, geoParams, null);
      lat.step(0.04, latParams, geo.getGeomOutData(2.0));
    }
    expect(geo.triggered).toBe(true);
    expect(lat.triggered).toBe(true);
    expect(geo.ownSegments.length).toBeGreaterThan(0);
    expect(lat.ownSegments.length).toBeGreaterThan(0);

    // Clearing upstream GeoLoom re-arms both in waitForTrigger mode
    geo.clear();
    lat.step(0.04, latParams, geo.getGeomOutData(2.0));
    expect(geo.triggered).toBe(false);
    expect(lat.triggered).toBe(false);
    expect(lat.combinedSegments.length).toBe(0);
  });
});
