import { describe, it, expect } from 'vitest';
import { evaluateLayerVisibility } from '../layerCulling';
import { InterLayerEdge, LayerState } from '../../state/types';

function makeLayer(id: string, overrides: Partial<LayerState> = {}): LayerState {
  return {
    id,
    name: id,
    source: { type: 'None' },
    effects: [],
    modulators: {},
    opacity: 1,
    blendMode: 'normal',
    ...overrides,
  };
}

describe('evaluateLayerVisibility', () => {
  it('culls muted and zero-alpha layers', () => {
    const layers = {
      l1: makeLayer('l1', { opacity: 1 }),
      l2: makeLayer('l2', { opacity: 0 }),
      l3: makeLayer('l3', { opacity: 1, muted: true }),
    };
    const plan = evaluateLayerVisibility(layers, ['l1', 'l2', 'l3']);

    expect(plan.byId.l1.shouldRender).toBe(true);
    expect(plan.byId.l1.shouldComposite).toBe(true);
    expect(plan.byId.l1.cullReason).toBe('none');

    expect(plan.byId.l2.shouldRender).toBe(false);
    expect(plan.byId.l2.shouldComposite).toBe(false);
    expect(plan.byId.l2.cullReason).toBe('zero_alpha');

    expect(plan.byId.l3.shouldRender).toBe(false);
    expect(plan.byId.l3.shouldComposite).toBe(false);
    expect(plan.byId.l3.cullReason).toBe('muted');
  });

  it('handles console Solo mode', () => {
    const layers = {
      l1: makeLayer('l1', { opacity: 1 }),
      l2: makeLayer('l2', { opacity: 1, solo: true }),
      l3: makeLayer('l3', { opacity: 1 }),
    };
    const plan = evaluateLayerVisibility(layers, ['l1', 'l2', 'l3']);

    expect(plan.hasSolo).toBe(true);
    expect(plan.byId.l1.cullReason).toBe('soloed_out');
    expect(plan.byId.l1.shouldRender).toBe(false);
    expect(plan.byId.l2.shouldComposite).toBe(true);
    expect(plan.byId.l3.cullReason).toBe('soloed_out');
  });

  it('occludes layers below an opaque normal-blend layer at 100% alpha', () => {
    const layers = {
      top: makeLayer('top', { opacity: 0.5, opaque: true }),
      mid: makeLayer('mid', { opacity: 1.0, opaque: true, blendMode: 'normal' }),
      bot: makeLayer('bot', { opacity: 1.0 }),
    };
    const plan = evaluateLayerVisibility(layers, ['top', 'mid', 'bot']);

    expect(plan.byId.top.shouldComposite).toBe(true);
    expect(plan.byId.mid.shouldComposite).toBe(true);
    expect(plan.byId.bot.shouldComposite).toBe(false);
    expect(plan.byId.bot.shouldRender).toBe(false);
    expect(plan.byId.bot.cullReason).toBe('occluded');
  });

  it('does NOT occlude below non-normal blend modes or non-opaque layers', () => {
    const layers = {
      top: makeLayer('top', { opacity: 1.0, opaque: true, blendMode: 'add' }),
      mid: makeLayer('mid', { opacity: 1.0, opaque: false, blendMode: 'normal' }),
      bot: makeLayer('bot', { opacity: 1.0 }),
    };
    const plan = evaluateLayerVisibility(layers, ['top', 'mid', 'bot']);

    expect(plan.byId.bot.shouldComposite).toBe(true);
    expect(plan.byId.bot.cullReason).toBe('none');
  });

  it('keeps culled layers rendering when keepAlive is true or feeding an active inter-layer edge', () => {
    const layers = {
      top: makeLayer('top', { opacity: 1.0, opaque: true, blendMode: 'normal' }),
      mid: makeLayer('mid', { opacity: 1.0 }), // occluded, feeds top via sidechain
      bot: makeLayer('bot', { opacity: 0.0, keepAlive: true }), // zero_alpha, kept alive
    };
    const edges: InterLayerEdge[] = [
      {
        id: 'e1',
        fromLayerId: 'mid',
        fromEffectId: 'out1',
        fromPortIdx: 0,
        toLayerId: 'top',
        toEffectId: 'in1',
        toPortIdx: 0,
      },
    ];
    const plan = evaluateLayerVisibility(layers, ['top', 'mid', 'bot'], edges);

    expect(plan.byId.mid.shouldComposite).toBe(false);
    expect(plan.byId.mid.shouldRender).toBe(true);
    expect(plan.byId.mid.keptAliveByDependency).toBe(true);

    expect(plan.byId.bot.shouldComposite).toBe(false);
    expect(plan.byId.bot.shouldRender).toBe(true);
    expect(plan.byId.bot.keptAliveByDependency).toBe(true);

    // Render order is bottom-to-top
    expect(plan.renderLayersBottomToTop.map(l => l.id)).toEqual(['bot', 'mid', 'top']);
  });
});
