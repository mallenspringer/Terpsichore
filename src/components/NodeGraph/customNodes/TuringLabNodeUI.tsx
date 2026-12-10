import React, { useState } from 'react';
import { useEngineStore } from '../../../state/store';
import { TURING_LAB_PRESETS } from '../../../renderer/shaders/TuringLab';
import type {
  TuringLabEffect,
  TuringLabPreset,
  TuringLabRenderMode,
  TuringLabSeedPattern,
  TuringLabVideoMode,
  TuringLabAudioPreset,
} from '../../../state/types';
import './TuringLabNodeUI.css';

interface TuringLabNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: TuringLabEffect;
  rowCtx?: any;
}

const PRESET_OPTIONS: { value: TuringLabPreset; label: string }[] = [
  { value: 'coral_growth', label: 'Coral Growth' },
  { value: 'mitosis', label: 'Mitosis Cells' },
  { value: 'labyrinth', label: 'Labyrinth' },
  { value: 'leopard_spots', label: 'Leopard Spots' },
  { value: 'soliton_worms', label: 'Soliton Worms' },
  { value: 'chaos_waves', label: 'Chaos Waves' },
];

export const TuringLabNodeUI: React.FC<TuringLabNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'chem' | 'look' | 'io'>('chem');

  const hasVideoIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'video_in');
  const hasPaletteIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'palette_in');

  const handleUpdate = (patch: Partial<TuringLabEffect>) => {
    updateEffect(layerId, nodeId, patch as any);
  };

  const handlePresetChange = (preset: TuringLabPreset) => {
    const p = TURING_LAB_PRESETS[preset];
    handleUpdate({
      preset,
      feedRate: p.feedRate,
      killRate: p.killRate,
      diffA: p.diffA,
      diffB: p.diffB,
    });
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
    <div className="tl-fader-row">
      <div className="tl-label-row">
        <span className="tl-label">{label}</span>
        <span className="tl-val">{format(value)}</span>
      </div>
      <input
        type="range"
        className="tl-range"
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
    <div className="tl-ui">
      {/* Top Preset & Transport */}
      <div className="tl-header-bar">
        <select
          className="tl-select"
          value={effect.preset || 'coral_growth'}
          onChange={e => handlePresetChange(e.target.value as TuringLabPreset)}
        >
          {PRESET_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        <div className="tl-btn-group">
          <button
            type="button"
            className={`tl-btn ${effect.paused ? 'active' : ''}`}
            onClick={() => handleUpdate({ paused: !effect.paused })}
            title={effect.paused ? 'Resume reaction' : 'Pause reaction'}
          >
            {effect.paused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            className="tl-btn"
            onClick={() => handleUpdate({ seedTrigger: Date.now() })}
            title="Drop nutrient seed"
          >
            🌱
          </button>
          <button
            type="button"
            className="tl-btn"
            onClick={() => handleUpdate({ clearTrigger: Date.now() })}
            title="Reset & reseed"
          >
            ↺
          </button>
        </div>
      </div>

      {(hasVideoIn || hasPaletteIn) && (
        <div className="tl-badges">
          {hasVideoIn && <span className="tl-badge video">VIDEO IN</span>}
          {hasPaletteIn && <span className="tl-badge pal">PALETTE</span>}
        </div>
      )}

      {/* Tabs */}
      <div className="tl-tabs">
        <button
          type="button"
          className={`tl-tab ${activeTab === 'chem' ? 'active' : ''}`}
          onClick={() => setActiveTab('chem')}
        >
          Chem
        </button>
        <button
          type="button"
          className={`tl-tab ${activeTab === 'look' ? 'active' : ''}`}
          onClick={() => setActiveTab('look')}
        >
          Look
        </button>
        <button
          type="button"
          className={`tl-tab ${activeTab === 'io' ? 'active' : ''}`}
          onClick={() => setActiveTab('io')}
        >
          IO / Audio
        </button>
      </div>

      {activeTab === 'chem' && (
        <div className="tl-tab-body">
          <div className="tl-field">
            <span className="tl-label">Seed Pattern</span>
            <select
              className="tl-select"
              value={effect.seedPattern || 'center_ring'}
              onChange={e => handleUpdate({ seedPattern: e.target.value as TuringLabSeedPattern, clearTrigger: Date.now() })}
            >
              <option value="center_ring">Center Ring</option>
              <option value="scatter">Scatter Colonies</option>
              <option value="grid">Grid Matrix</option>
              <option value="cross">Axis Cross</option>
            </select>
          </div>
          {renderSlider('Feed (f)', effect.feedRate ?? 0.0545, 0.0545, 0.01, 0.10, 0.0005, v => v.toFixed(4), v => handleUpdate({ feedRate: v }))}
          {renderSlider('Kill (k)', effect.killRate ?? 0.0620, 0.0620, 0.03, 0.08, 0.0005, v => v.toFixed(4), v => handleUpdate({ killRate: v }))}
          {renderSlider('Sim Speed', effect.simSpeed ?? 6, 6, 1, 10, 1, v => `${Math.round(v)}x`, v => handleUpdate({ simSpeed: v }))}
          {renderSlider('Diff A', effect.diffA ?? 1.0, 1.0, 0.4, 1.2, 0.02, v => v.toFixed(2), v => handleUpdate({ diffA: v }))}
          {renderSlider('Diff B', effect.diffB ?? 0.42, 0.42, 0.1, 0.6, 0.01, v => v.toFixed(2), v => handleUpdate({ diffB: v }))}
          {renderSlider('Anisotropy', effect.anisotropy ?? 0.0, 0.0, 0, 0.95, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ anisotropy: v }))}
          {renderSlider('Flow Angle', effect.flowAngle ?? 0, 0, -180, 180, 2, v => `${Math.round(v)}°`, v => handleUpdate({ flowAngle: v }))}
          {renderSlider('Dual Scale', effect.dualScale ?? 0.2, 0.2, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ dualScale: v }))}
        </div>
      )}

      {activeTab === 'look' && (
        <div className="tl-tab-body">
          <div className="tl-field">
            <span className="tl-label">Visual Style</span>
            <select
              className="tl-select"
              value={effect.renderMode || 'bio_shaded'}
              onChange={e => handleUpdate({ renderMode: e.target.value as TuringLabRenderMode })}
            >
              <option value="bio_shaded">Bio Relief</option>
              <option value="contour_ink">Contour Ink</option>
              <option value="gradient_map">Gradient Map</option>
              <option value="neon_veins">Neon Veins</option>
              <option value="video_morph">Video Morph</option>
            </select>
          </div>
          {renderSlider('3D Relief', effect.relief ?? 0.55, 0.55, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ relief: v }))}
          {renderSlider('Palette Shift', effect.paletteShift ?? 0.0, 0.0, 0, 1, 0.01, v => `${Math.round(v * 100)}%`, v => handleUpdate({ paletteShift: v }))}
          {renderSlider('Contrast', effect.contrast ?? 1.2, 1.2, 0.5, 2.5, 0.05, v => v.toFixed(2), v => handleUpdate({ contrast: v }))}
          {renderSlider('Bg Opacity', effect.bgOpacity ?? 0.0, 0.0, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ bgOpacity: v }))}
          <label className="tl-color-row">
            <span>Backdrop</span>
            <input
              type="color"
              value={effect.bgColor || '#060912'}
              onChange={e => handleUpdate({ bgColor: e.target.value })}
            />
          </label>
        </div>
      )}

      {activeTab === 'io' && (
        <div className="tl-tab-body">
          <div className="tl-field">
            <span className="tl-label">Audio Reactivity</span>
            <select
              className="tl-select"
              value={effect.audioPreset || 'off'}
              onChange={e => handleUpdate({ audioPreset: e.target.value as TuringLabAudioPreset })}
            >
              <option value="off">Off</option>
              <option value="kick_seed">Kick Seed Droplets</option>
              <option value="bass_feed">Bass Feed Surge</option>
              <option value="mid_aniso">Mid Anisotropy</option>
              <option value="high_kill">Highs Kill Shift</option>
            </select>
          </div>
          {renderSlider('Audio Sens', effect.audioSensitivity ?? 1.0, 1.0, 0, 2, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ audioSensitivity: v }))}
          <div className="tl-field">
            <span className="tl-label">Video Interaction</span>
            <select
              className="tl-select"
              value={effect.videoMode || 'nutrient_seed'}
              onChange={e => handleUpdate({ videoMode: e.target.value as TuringLabVideoMode })}
            >
              <option value="off">Off</option>
              <option value="nutrient_seed">Nutrient Seeding</option>
              <option value="edge_guide">Edge-Guided Growth</option>
              <option value="composite">Composite Over Video</option>
            </select>
          </div>
          {renderSlider('Video Mix', effect.videoMix ?? 0.55, 0.55, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ videoMix: v }))}
        </div>
      )}
    </div>
  );
};
