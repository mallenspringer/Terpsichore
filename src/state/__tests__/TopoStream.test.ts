import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createDefaultEffect, isKnownEffectType } from '../moduleFactory';
import { PORT_DEFS, MODULE_DISPLAY_NAMES } from '../../components/NodeGraph/portDefs';
import { ALL_MODULES } from '../../components/ModuleCatalog/moduleRegistry';
import { ModuleNode } from '../../components/NodeGraph/ModuleNode';
import { autoWireNewNode } from '../graphUtils';
import { TopoStreamWGSL } from '../../renderer/shaders/TopoStream';
import type { TopoStreamEffect, LayerState } from '../types';

describe('TopoStream Module', () => {
  it('creates valid default TopoStream effect state', () => {
    const ef = createDefaultEffect('TopoStream', 'ts_1') as TopoStreamEffect;
    expect(ef.type).toBe('TopoStream');
    expect(ef.fieldMode).toBe('curl_turbulence');
    expect(ef.renderStyle).toBe('hybrid_map');
    expect(ef.colorMode).toBe('topo_atlas');
    expect(ef.videoMode).toBe('luma_terrain');
    expect(ef.scale).toBeGreaterThan(0);
    expect(ef.contourLevels).toBeGreaterThan(2);
    expect(ef.bgOpacity).toBe(0);
  });

  it('registers TopoStream ports, display name, and Sources catalog entry', () => {
    const ports = PORT_DEFS.TopoStream;
    expect(ports).toBeDefined();
    const ids = ports.map(p => p.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'video_in',
        'audio_in',
        'palette_in',
        'curl_cv',
        'scale_cv',
        'speed_cv',
        'contour_cv',
        'reseed_trig',
        'pulse_trig',
        'video_out',
        'matte_out',
      ])
    );
    expect(MODULE_DISPLAY_NAMES.TopoStream).toBe('Topo Stream');

    const entry = ALL_MODULES.find(m => m.id === 'TopoStream');
    expect(entry).toBeDefined();
    expect(entry?.category).toBe('Sources');
    expect(entry?.moduleType).toBe('effect:TopoStream');
  });

  it('auto-wires standalone TopoStream to __output__', () => {
    const layer: LayerState = {
      id: 'layer_1',
      name: 'Layer 1',
      visible: true,
      muted: false,
      solo: false,
      opacity: 1,
      blendMode: 'normal',
      source: { type: 'None' } as any,
      effects: [createDefaultEffect('TopoStream', 'ts_1')],
      modulators: {},
      graph: {
        edges: [],
        autoRouteEnabled: true,
      },
    } as LayerState;

    const wired = autoWireNewNode(layer, layer.graph!, 'ts_1');
    const edge = wired.edges.find(
      e => e.fromNodeId === 'ts_1' && e.fromPort === 'video_out' && e.toNodeId === '__output__'
    );
    expect(edge).toBeDefined();
  });

  it('has clean WGSL without reserved keywords or invalid textureSample', () => {
    const codeNoComments = TopoStreamWGSL.replace(/\/\/.*$/gm, '');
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

  it('recognizes TopoStream and recent effects in isKnownEffectType and renders full ModuleNode UI', () => {
    expect(isKnownEffectType('TopoStream')).toBe(true);
    expect(isKnownEffectType('OpArtEngine')).toBe(true);

    const ef = createDefaultEffect('TopoStream', 'ts_ui') as TopoStreamEffect;
    const noop = () => {};
    const html = renderToStaticMarkup(
      React.createElement(ModuleNode, {
        nodeId: 'ts_ui',
        layerId: 'layer_1',
        moduleType: 'TopoStream',
        title: MODULE_DISPLAY_NAMES.TopoStream,
        nodeState: {
          x: 0,
          y: 0,
          controlOrder: [],
          visibleRows: 3,
          expanded: false,
          patchbayExpanded: false,
        },
        rows: [],
        rowCtx: { effect: ef, onUpdate: noop } as any,
        patchbayOpen: false,
        onPortPointerDown: noop,
        onPatchbayDrop: noop,
        onPositionChange: noop,
        onLayoutChange: noop,
        graphRef: { current: null },
        zoom: 1,
      })
    );

    expect(html).toContain('Topo Stream');
    expect(html).toContain('Curl Turbulence');
    expect(html).toContain('data-port-id="video_in"');
    expect(html).toContain('Video Out');
    expect(html).not.toContain('▲ collapse');
  });
});
