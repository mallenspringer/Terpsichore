import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ALL_MODULES,
  PURPOSE_TAGS,
  DEFAULT_BANK_CONFIG,
  filterModules,
  getPurposeTagCounts,
  type PurposeTagId,
} from '../../components/ModuleCatalog/moduleRegistry';
import { MasterCatalogModal } from '../../components/ModuleCatalog/MasterCatalogModal';

describe('Module Bank Revamp & Cross-Category Purpose Tags', () => {
  it('assigns at least one valid PurposeTagId to every module in ALL_MODULES', () => {
    const validIds = new Set<PurposeTagId>(PURPOSE_TAGS.map(p => p.id));
    expect(ALL_MODULES.length).toBeGreaterThanOrEqual(70);

    for (const mod of ALL_MODULES) {
      expect(Array.isArray(mod.purposes), `${mod.id} missing purposes`).toBe(true);
      expect(mod.purposes.length, `${mod.id} has empty purposes`).toBeGreaterThan(0);
      for (const pid of mod.purposes) {
        expect(validIds.has(pid), `${mod.id} has invalid purpose tag '${pid}'`).toBe(true);
      }
    }
  });

  it('bridges existing categories with cross-category purpose tags', () => {
    const analogMods = filterModules(ALL_MODULES, { purposeTags: ['analog'] });
    const analogCats = new Set(analogMods.map(m => m.category));
    expect(analogCats.has('Effects')).toBe(true);
    expect(analogCats.has('Audio')).toBe(true);
    expect(analogMods.some(m => m.id === 'BadAnalog')).toBe(true);
    expect(analogMods.some(m => m.id === 'RasterSynth')).toBe(true);
    expect(analogMods.some(m => m.id === 'Oscilloscope')).toBe(true);

    const audioReactive = filterModules(ALL_MODULES, { purposeTags: ['audio_reactive'] });
    const audioCats = new Set(audioReactive.map(m => m.category));
    expect(audioCats.has('Sources')).toBe(true);
    expect(audioCats.has('Utility')).toBe(true);
    expect(audioCats.has('Effects')).toBe(true);
    expect(audioCats.has('Audio')).toBe(true);

    const textMods = filterModules(ALL_MODULES, { purposeTags: ['text_poetry'] });
    const textCats = new Set(textMods.map(m => m.category));
    expect(textCats.has('Sources')).toBe(true);
    expect(textCats.has('Effects')).toBe(true);
    expect(textCats.has('Audio')).toBe(true);
  });

  it('supports search queries, category filtering, ANY/ALL tag matching, and counts', () => {
    const anyMatch = filterModules(ALL_MODULES, {
      purposeTags: ['analog', '3d_depth'],
      matchMode: 'any',
    });
    const allMatch = filterModules(ALL_MODULES, {
      purposeTags: ['analog', '3d_depth'],
      matchMode: 'all',
    });
    expect(anyMatch.length).toBeGreaterThan(allMatch.length);
    expect(allMatch.some(m => m.id === 'TubeYoke')).toBe(true);
    expect(allMatch.every(m => m.purposes.includes('analog') && m.purposes.includes('3d_depth'))).toBe(true);

    const queryMatch = filterModules(ALL_MODULES, { query: 'analog emulation' });
    expect(queryMatch.some(m => m.id === 'BadAnalog')).toBe(true);

    const catMatch = filterModules(ALL_MODULES, { category: 'Sources', purposeTags: ['geometric'] });
    expect(catMatch.every(m => m.category === 'Sources')).toBe(true);
    expect(catMatch.some(m => m.id === 'GeoLoom')).toBe(true);
    expect(catMatch.some(m => m.id === 'OpArtEngine')).toBe(true);

    const counts = getPurposeTagCounts(ALL_MODULES);
    for (const tag of PURPOSE_TAGS) {
      expect(counts[tag.id]).toBeGreaterThan(0);
    }
  });

  it('renders MasterCatalogModal with purpose tag chips and module list', () => {
    const noop = () => {};
    const html = renderToStaticMarkup(
      React.createElement(MasterCatalogModal, {
        isOpen: true,
        onClose: noop,
        bankConfig: DEFAULT_BANK_CONFIG,
        onUpdateBankConfig: noop,
        activeLayerId: 'layer_1',
        onAddModuleToLayer: noop,
      })
    );

    expect(html).toContain('MASTER MODULE CATALOG');
    expect(html).toContain('Analog Emulation');
    expect(html).toContain('Audio Reactive');
    expect(html).toContain('Dual Source / FX');
    expect(html).toContain('Topo Stream');
  });
});
