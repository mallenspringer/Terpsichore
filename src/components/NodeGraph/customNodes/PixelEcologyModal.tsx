import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useEngineStore } from '../../../state/store';
import {
  getPixelEcologyPreset,
  randomizePixelEcologyMatrix,
} from '../../../renderer/pixelEcologyPresets';
import type {
  PixelEcologyEffect,
  PixelEcologyPreset,
  PixelInteractionAction,
  PixelSpeciesConfig,
} from '../../../state/types';

interface PixelEcologyModalProps {
  layerId: string;
  nodeId: string;
  effect: PixelEcologyEffect;
  onClose: () => void;
}

const ACTION_ORDER: PixelInteractionAction[] = [
  'none',
  'multiply',
  'obliterate',
  'convert',
  'mutate',
  'repel',
  'spawn_next',
];

const ACTION_META: Record<PixelInteractionAction, { symbol: string; label: string; desc: string; bg: string; fg: string }> = {
  none:       { symbol: '·',  label: 'None',       desc: 'No reaction when touching',                          bg: '#161d29', fg: '#5a6a82' },
  multiply:   { symbol: '×4', label: 'Multiply',   desc: 'Actor multiplies into up to 4 copies',               bg: '#11442c', fg: '#34f599' },
  obliterate: { symbol: '✕',  label: 'Obliterate', desc: 'Actor is destroyed on contact',                      bg: '#4b1622', fg: '#ff5c7c' },
  convert:    { symbol: '→',  label: 'Convert',    desc: 'Actor converts target pixel into its own species',   bg: '#173759', fg: '#54b7ff' },
  mutate:     { symbol: '✦',  label: 'Mutate',     desc: 'Actor mutates into the next species',                bg: '#3f1e5a', fg: '#d084ff' },
  repel:      { symbol: '⇄',  label: 'Repel',      desc: 'Actor bounces away from target',                     bg: '#4b3b12', fg: '#ffd24d' },
  spawn_next: { symbol: '+',  label: 'Spawn',      desc: 'Spawns a third hybrid species nearby',               bg: '#164549', fg: '#2ee8e8' },
};

export const PixelEcologyModal: React.FC<PixelEcologyModalProps> = ({
  layerId,
  nodeId,
  effect,
  onClose,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const [hoveredCell, setHoveredCell] = useState<{ r: number; c: number } | null>(null);

  const species: PixelSpeciesConfig[] = effect.species?.length === 6
    ? effect.species
    : getPixelEcologyPreset(effect.preset || 'predator_prey').species;

  const matrix: PixelInteractionAction[][] = effect.matrix?.length === 6
    ? effect.matrix
    : getPixelEcologyPreset(effect.preset || 'predator_prey').matrix;

  const updateMatrixCell = (r: number, c: number, reverse = false) => {
    const cur = matrix[r][c];
    const idx = ACTION_ORDER.indexOf(cur);
    const nextIdx = reverse
      ? (idx - 1 + ACTION_ORDER.length) % ACTION_ORDER.length
      : (idx + 1) % ACTION_ORDER.length;
    const nextMatrix = matrix.map((row, ri) =>
      ri === r ? row.map((cell, ci) => (ci === c ? ACTION_ORDER[nextIdx] : cell)) : [...row]
    );
    updateEffect(layerId, nodeId, { matrix: nextMatrix } as any);
  };

  const clearMatrixCell = (e: React.MouseEvent, r: number, c: number) => {
    e.preventDefault();
    const nextMatrix = matrix.map((row, ri) =>
      ri === r ? row.map((cell, ci) => (ci === c ? 'none' : cell)) : [...row]
    );
    updateEffect(layerId, nodeId, { matrix: nextMatrix } as any);
  };

  const updateSpeciesField = (idx: number, patch: Partial<PixelSpeciesConfig>) => {
    const nextSpecies = species.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    updateEffect(layerId, nodeId, { species: nextSpecies } as any);
  };

  const applyPreset = (preset: PixelEcologyPreset) => {
    const data = getPixelEcologyPreset(preset);
    updateEffect(layerId, nodeId, {
      preset,
      species: data.species,
      matrix: data.matrix,
    } as any);
  };

  const hoveredRuleText = hoveredCell
    ? `When ${species[hoveredCell.r].name} touches ${species[hoveredCell.c].name}: ${ACTION_META[matrix[hoveredCell.r][hoveredCell.c]].label} — ${ACTION_META[matrix[hoveredCell.r][hoveredCell.c]].desc}`
    : 'Click any cell to cycle reaction rule (Right-click to clear to None)';

  return createPortal(
    <div
      className="pe-modal-backdrop"
      onMouseDown={e => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      onWheel={e => e.stopPropagation()}
    >
      <div className="pe-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="pe-modal-header">
          <div>
            <h3>🧬 Pixel Ecology — 6×6 Interaction Matrix Studio</h3>
            <p className="pe-modal-sub">{hoveredRuleText}</p>
          </div>
          <div className="pe-modal-actions">
            <button
              type="button"
              className="pe-btn"
              onClick={() => updateEffect(layerId, nodeId, { matrix: randomizePixelEcologyMatrix() } as any)}
            >
              🎲 Randomize
            </button>
            <button
              type="button"
              className="pe-btn"
              onClick={() => updateEffect(layerId, nodeId, {
                matrix: Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 'none' as PixelInteractionAction)),
              } as any)}
            >
              Clear Matrix
            </button>
            <button type="button" className="pe-btn" onClick={onClose}>
              Done
            </button>
          </div>
        </div>

        <div className="pe-modal-presets">
          {(['predator_prey', 'crystal_acid', 'symbiotic_bloom', 'rps_waves', 'coral_reef', 'viral_contagion'] as PixelEcologyPreset[]).map(p => (
            <button
              key={p}
              type="button"
              className={`pe-preset-chip ${effect.preset === p ? 'active' : ''}`}
              onClick={() => applyPreset(p)}
            >
              {p.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        <div className="pe-modal-body">
          {/* 6x6 Interaction Matrix */}
          <div className="pe-matrix-panel">
            <div className="pe-matrix-grid">
              <div className="pe-matrix-corner">Actor ↓ / Target →</div>
              {species.map(colSp => (
                <div key={`col_${colSp.id}`} className="pe-matrix-col-hdr">
                  <span className="pe-hdr-dot" style={{ backgroundColor: colSp.color }} />
                  <span>{colSp.name}</span>
                </div>
              ))}

              {species.map((rowSp, r) => (
                <React.Fragment key={`row_${rowSp.id}`}>
                  <div className="pe-matrix-row-hdr">
                    <span className="pe-hdr-dot" style={{ backgroundColor: rowSp.color }} />
                    <span>{rowSp.name}</span>
                  </div>
                  {species.map((colSp, c) => {
                    const action = matrix[r]?.[c] ?? 'none';
                    const meta = ACTION_META[action];
                    return (
                      <button
                        key={`cell_${r}_${c}`}
                        type="button"
                        className="pe-matrix-cell"
                        style={{ backgroundColor: meta.bg, color: meta.fg }}
                        onClick={e => updateMatrixCell(r, c, e.shiftKey)}
                        onContextMenu={e => clearMatrixCell(e, r, c)}
                        onMouseEnter={() => setHoveredCell({ r, c })}
                        onMouseLeave={() => setHoveredCell(null)}
                        title={`${rowSp.name} touches ${colSp.name}: ${meta.label}`}
                      >
                        <span className="pe-cell-sym">{meta.symbol}</span>
                        <span className="pe-cell-lbl">{meta.label}</span>
                      </button>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* 6 Species Controls */}
          <div className="pe-species-panel">
            <h4>Species Properties</h4>
            {species.map((sp, i) => (
              <div key={sp.id ?? i} className="pe-species-row">
                <input
                  type="checkbox"
                  checked={sp.enabled !== false}
                  onChange={e => updateSpeciesField(i, { enabled: e.target.checked })}
                  title="Enable/disable species"
                />
                <input
                  type="color"
                  className="pe-species-color"
                  value={sp.color}
                  onChange={e => updateSpeciesField(i, { color: e.target.value })}
                />
                <span className="pe-species-name">{sp.name}</span>
                <label className="pe-sp-slider">
                  <span>Mob</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sp.mobility}
                    onChange={e => updateSpeciesField(i, { mobility: parseFloat(e.target.value) })}
                  />
                </label>
                <label className="pe-sp-slider">
                  <span>Decay</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={sp.lifespan}
                    onChange={e => updateSpeciesField(i, { lifespan: parseFloat(e.target.value) })}
                  />
                </label>
                <label className="pe-sp-slider">
                  <span>Emit</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sp.emitRate}
                    onChange={e => updateSpeciesField(i, { emitRate: parseFloat(e.target.value) })}
                  />
                </label>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
