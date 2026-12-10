import React, { useState } from 'react';
import { useEngineStore } from '../../../state/store';
import { getPixelEcologyPreset } from '../../../renderer/pixelEcologyPresets';
import { PixelEcologyModal } from './PixelEcologyModal';
import type {
  PixelEcologyEffect,
  PixelEcologyPreset,
  PixelEcologyBoundary,
  PixelEcologyEmitterLayout,
  PixelEcologyStyle,
  PixelEcologyAudioPreset,
  PixelEcologyVideoMode,
} from '../../../state/types';
import './PixelEcologyNodeUI.css';

interface PixelEcologyNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: PixelEcologyEffect;
  rowCtx?: any;
}

const PRESET_OPTIONS: { value: PixelEcologyPreset; label: string }[] = [
  { value: 'predator_prey', label: 'Predator-Prey' },
  { value: 'crystal_acid', label: 'Crystal vs. Acid' },
  { value: 'symbiotic_bloom', label: 'Symbiotic Bloom' },
  { value: 'rps_waves', label: 'Cyclic RPS Waves' },
  { value: 'coral_reef', label: 'Coral Reef' },
  { value: 'viral_contagion', label: 'Viral Contagion' },
];

export const PixelEcologyNodeUI: React.FC<PixelEcologyNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'sim' | 'look' | 'io'>('sim');
  const [showStudio, setShowStudio] = useState(false);

  const hasVideoIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'video_in');
  const hasPaletteIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'palette_in');

  const handleUpdate = (patch: Partial<PixelEcologyEffect>) => {
    updateEffect(layerId, nodeId, patch as any);
  };

  const handlePresetChange = (preset: PixelEcologyPreset) => {
    const p = getPixelEcologyPreset(preset);
    handleUpdate({
      preset,
      species: p.species,
      matrix: p.matrix,
    });
  };

  const toggleSpecies = (idx: number) => {
    const species = (effect.species || []).map((s, i) =>
      i === idx ? { ...s, enabled: !s.enabled } : s
    );
    handleUpdate({ species });
  };

  const renderSlider = (
    label: string,
    value: number,
    defaultVal: number,
    min: number,
    max: number,
    step: number,
    format: (v: number) => string,
    onChange: (v: number) => void
  ) => (
    <div className="pe-fader-row">
      <div className="pe-label-row">
        <span className="pe-label">{label}</span>
        <span className="pe-val">{format(value)}</span>
      </div>
      <input
        type="range"
        className="pe-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        onDoubleClick={() => onChange(defaultVal)}
        title="Double-click to reset"
      />
    </div>
  );

  return (
    <div className="pe-ui">
      {/* Top Preset & Transport */}
      <div className="pe-header-bar">
        <select
          className="pe-select"
          value={effect.preset || 'predator_prey'}
          onChange={e => handlePresetChange(e.target.value as PixelEcologyPreset)}
        >
          {PRESET_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        <div className="pe-btn-group">
          <button
            type="button"
            className={`pe-btn ${effect.paused ? 'active' : ''}`}
            onClick={() => handleUpdate({ paused: !effect.paused })}
            title={effect.paused ? 'Resume simulation' : 'Pause simulation'}
          >
            {effect.paused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            className="pe-btn"
            onClick={() => handleUpdate({ seedTrigger: Date.now() })}
            title="Seed burst"
          >
            🌱
          </button>
          <button
            type="button"
            className="pe-btn"
            onClick={() => handleUpdate({ mutateTrigger: Date.now() })}
            title="Mutate wave"
          >
            ✦
          </button>
          <button
            type="button"
            className="pe-btn"
            onClick={() => handleUpdate({ clearTrigger: Date.now() })}
            title="Clear & reseed"
          >
            ↺
          </button>
        </div>
      </div>

      {/* Quick 6-Species Swatches + Studio Button */}
      <div className="pe-species-strip">
        {(effect.species || []).map((sp, i) => (
          <button
            key={sp.id ?? i}
            type="button"
            className={`pe-species-dot ${sp.enabled !== false ? 'enabled' : 'disabled'}`}
            style={{ backgroundColor: sp.color }}
            onClick={() => toggleSpecies(i)}
            title={`${sp.name} (${sp.enabled !== false ? 'Active' : 'Muted'} — click to toggle)`}
          />
        ))}
        <button
          type="button"
          className="pe-studio-btn"
          onClick={() => setShowStudio(true)}
          title="Edit 6x6 Species Interaction Matrix"
        >
          6×6 Matrix
        </button>
      </div>

      {(hasVideoIn || hasPaletteIn) && (
        <div className="pe-badges">
          {hasVideoIn && <span className="pe-badge video">VIDEO IN</span>}
          {hasPaletteIn && <span className="pe-badge pal">PALETTE</span>}
        </div>
      )}

      {/* Tabs */}
      <div className="pe-tabs">
        <button
          type="button"
          className={`pe-tab ${activeTab === 'sim' ? 'active' : ''}`}
          onClick={() => setActiveTab('sim')}
        >
          Sim
        </button>
        <button
          type="button"
          className={`pe-tab ${activeTab === 'look' ? 'active' : ''}`}
          onClick={() => setActiveTab('look')}
        >
          Look
        </button>
        <button
          type="button"
          className={`pe-tab ${activeTab === 'io' ? 'active' : ''}`}
          onClick={() => setActiveTab('io')}
        >
          IO / Audio
        </button>
      </div>

      {activeTab === 'sim' && (
        <div className="pe-tab-body">
          {renderSlider('Sim Speed', effect.simSpeed ?? 1.2, 1.2, 0.1, 4.0, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ simSpeed: v }))}
          {renderSlider('Seed Density', effect.seedDensity ?? 0.14, 0.14, 0.02, 0.5, 0.01, v => `${Math.round(v * 100)}%`, v => handleUpdate({ seedDensity: v }))}
          {renderSlider('Emit Rate', effect.emitIntensity ?? 0.35, 0.35, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ emitIntensity: v }))}
          {renderSlider('Mutation', effect.mutationRate ?? 0.005, 0.005, 0, 0.1, 0.002, v => `${(v * 100).toFixed(1)}%`, v => handleUpdate({ mutationRate: v }))}

          <div className="pe-grid-2">
            <div className="pe-field">
              <span className="pe-label">Boundary</span>
              <select
                className="pe-select"
                value={effect.boundaryMode || 'wrap'}
                onChange={e => handleUpdate({ boundaryMode: e.target.value as PixelEcologyBoundary })}
              >
                <option value="wrap">Toroidal Wrap</option>
                <option value="walled">Walled</option>
              </select>
            </div>
            <div className="pe-field">
              <span className="pe-label">Emitters</span>
              <select
                className="pe-select"
                value={effect.emitterLayout || 'scatter'}
                onChange={e => handleUpdate({ emitterLayout: e.target.value as PixelEcologyEmitterLayout })}
              >
                <option value="scatter">Scatter</option>
                <option value="ring">Ring</option>
                <option value="center">Center Core</option>
                <option value="corners">Corners</option>
                <option value="bars">Vertical Bars</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'look' && (
        <div className="pe-tab-body">
          <div className="pe-field">
            <span className="pe-label">Pixel Style</span>
            <select
              className="pe-select"
              value={effect.pixelStyle || 'rounded'}
              onChange={e => handleUpdate({ pixelStyle: e.target.value as PixelEcologyStyle })}
            >
              <option value="crisp">Crisp Grid</option>
              <option value="rounded">Rounded Cells</option>
              <option value="glow_dot">Glow Dots</option>
              <option value="soft_bio">Soft Bio Spores</option>
            </select>
          </div>
          {renderSlider('Glow', effect.glow ?? 0.35, 0.35, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ glow: v }))}
          {renderSlider('Reaction Flash', effect.reactionFlash ?? 0.65, 0.65, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ reactionFlash: v }))}
          {renderSlider('Bg Opacity', effect.bgOpacity ?? 0.0, 0.0, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ bgOpacity: v }))}
          <label className="pe-color-row">
            <span>Backdrop</span>
            <input
              type="color"
              value={effect.bgColor || '#06080f'}
              onChange={e => handleUpdate({ bgColor: e.target.value })}
            />
          </label>
        </div>
      )}

      {activeTab === 'io' && (
        <div className="pe-tab-body">
          <div className="pe-field">
            <span className="pe-label">Audio Reactivity</span>
            <select
              className="pe-select"
              value={effect.audioPreset || 'off'}
              onChange={e => handleUpdate({ audioPreset: e.target.value as PixelEcologyAudioPreset })}
            >
              <option value="off">Off</option>
              <option value="kick_spawn">Kick Spawn Burst</option>
              <option value="bass_speed">Bass Sim Speed</option>
              <option value="high_mutate">Highs Mutation</option>
              <option value="spectrum_seed">Peak Mutate Wave</option>
            </select>
          </div>
          {renderSlider('Audio Sens', effect.audioSensitivity ?? 1.0, 1.0, 0, 2, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ audioSensitivity: v }))}
          <div className="pe-field">
            <span className="pe-label">Video Mode</span>
            <select
              className="pe-select"
              value={effect.videoMode || 'backdrop'}
              onChange={e => handleUpdate({ videoMode: e.target.value as PixelEcologyVideoMode })}
            >
              <option value="off">Off</option>
              <option value="backdrop">Backdrop Underlay</option>
              <option value="tint">Tint Cells</option>
              <option value="luma_mask">Luma Mask</option>
            </select>
          </div>
          {renderSlider('Video Mix', effect.videoMix ?? 0.5, 0.5, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ videoMix: v }))}
        </div>
      )}

      {showStudio && (
        <PixelEcologyModal
          layerId={layerId}
          nodeId={nodeId}
          effect={effect}
          onClose={() => setShowStudio(false)}
        />
      )}
    </div>
  );
};
