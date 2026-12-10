import { describe, it, expect } from 'vitest';
import { createDefaultEffect } from '../moduleFactory';
import { PORT_DEFS, MODULE_DISPLAY_NAMES } from '../../components/NodeGraph/portDefs';
import { ALL_MODULES } from '../../components/ModuleCatalog/moduleRegistry';
import { autoWireNewNode } from '../graphUtils';
import { OpArtEngineWGSL } from '../../renderer/shaders/OpArtEngine';
import {
  computeComplementHex,
  hexToHsv,
  hsvToHex,
  hsvToWheelPoint,
  wheelPointToHs,
} from '../../utils/colorWheelUtils';
import type { OpArtEngineEffect, LayerState } from '../types';

describe('OpArtEngine Module', () => {
  it('creates valid default OpArtEngine effect state', () => {
    const ef = createDefaultEffect('OpArtEngine', 'op_1') as OpArtEngineEffect;
    expect(ef.type).toBe('OpArtEngine');
    expect(ef.mode).toBe('moire_linear');
    expect(ef.combineOp).toBe('xor');
    expect(ef.colorScheme).toBe('bw');
    expect(ef.videoMode).toBe('phase_mod');
    expect(ef.frequency).toBeGreaterThan(1);
    expect(ef.dutyCycle).toBeGreaterThan(0);
    expect(ef.dutyCycle).toBeLessThan(1);
    expect(ef.invert).toBe(false);
    expect(ef.colorBComplement).toBe(false);
  });

  it('registers OpArtEngine ports, display name, and Sources catalog entry', () => {
    const ports = PORT_DEFS.OpArtEngine;
    expect(ports).toBeDefined();
    const ids = ports.map(p => p.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'video_in',
        'audio_in',
        'palette_in',
        'freq_cv',
        'angle_cv',
        'warp_cv',
        'phase_cv',
        'step_trig',
        'invert_trig',
        'video_out',
        'matte_out',
      ])
    );
    expect(MODULE_DISPLAY_NAMES.OpArtEngine).toBe('Op-Art Engine');

    const entry = ALL_MODULES.find(m => m.id === 'OpArtEngine');
    expect(entry).toBeDefined();
    expect(entry?.category).toBe('Sources');
    expect(entry?.moduleType).toBe('effect:OpArtEngine');
  });

  it('auto-wires standalone OpArtEngine to layer_out.video_in', () => {
    const layer: LayerState = {
      id: 'layer_1',
      name: 'Layer 1',
      visible: true,
      muted: false,
      solo: false,
      opacity: 1,
      blendMode: 'normal',
      source: { type: 'None' } as any,
      effects: [createDefaultEffect('OpArtEngine', 'op_1')],
      modulators: {},
      graph: {
        edges: [],
        autoRouteEnabled: true,
      },
    } as LayerState;

    const wired = autoWireNewNode(layer, layer.graph!, 'op_1');
    const edge = wired.edges.find(
      e => e.fromNodeId === 'op_1' && e.fromPort === 'video_out' && e.toNodeId === '__output__'
    );
    expect(edge).toBeDefined();
  });

  it('has clean WGSL without reserved keywords or invalid textureSample', () => {
    const codeNoComments = OpArtEngineWGSL.replace(/\/\/.*$/gm, '');
    const reserved = [
      'meta', 'mod', 'ref', 'self', 'layout', 'smooth',
      'filter', 'pass', 'target', 'shared', 'type', 'static',
    ];
    for (const kw of reserved) {
      const re = new RegExp(`\\b(let|var|fn|struct)\\s+${kw}\\b|\\b${kw}\\s*:`);
      expect(re.test(codeNoComments), `Found reserved keyword '${kw}' in WGSL`).toBe(false);
    }

    expect(codeNoComments).not.toMatch(/\btextureSample\s*\(/);
    expect(codeNoComments).toMatch(/\btextureSampleLevel\s*\(/);
    expect(codeNoComments).toMatch(/@vertex\s+fn\s+vs_main/);
    expect(codeNoComments).toMatch(/@fragment\s+fn\s+fs_main/);
    expect(codeNoComments).toMatch(/@location\(0\)\s+color:/);
    expect(codeNoComments).toMatch(/@location\(1\)\s+matte:/);
  });

  it('computes 180-degree color complements and wheel geometry accurately', () => {
    // Red (#ff0000) -> Cyan (#00ffff)
    expect(computeComplementHex('#ff0000')).toBe('#00ffff');
    // Yellow (#ffff00) -> Blue (#0000ff)
    expect(computeComplementHex('#ffff00')).toBe('#0000ff');
    // Achromatic white -> black
    expect(computeComplementHex('#ffffff')).toBe('#000000');

    // HSV round-trip
    const hsv = hexToHsv('#ff2a6d');
    expect(hsvToHex(hsv.h, hsv.s, hsv.v)).toBe('#ff2a6d');

    // Wheel point round-trip
    const radius = 68;
    const pt = hsvToWheelPoint(120, 0.75, radius);
    const back = wheelPointToHs(pt.x - radius, pt.y - radius, radius);
    expect(back.h).toBeCloseTo(120, 3);
    expect(back.s).toBeCloseTo(0.75, 3);
  });
});
