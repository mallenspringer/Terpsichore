import React, { useState } from 'react';
import { useEngineStore } from '../../../state/store';
import type {
  OpArtEngineEffect,
  OpArtMode,
  OpArtCombineOp,
  OpArtColorScheme,
  OpArtVideoMode,
  OpArtAudioPreset,
} from '../../../state/types';
import { RadialColorWheel } from './RadialColorWheel';
import './OpArtEngineNodeUI.css';

interface OpArtEngineNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: OpArtEngineEffect;
  rowCtx?: any;
}

const MODE_OPTIONS: { value: OpArtMode; label: string }[] = [
  { value: 'moire_linear', label: 'Moire Linear' },
  { value: 'moire_radial', label: 'Moire Radial' },
  { value: 'riley_ribbons', label: 'Riley Ribbons' },
  { value: 'vasarely_sphere', label: 'Vasarely Sphere' },
  { value: 'spiral_vortex', label: 'Spiral Vortex' },
  { value: 'hex_illusion', label: 'Hex Illusion' },
];

export const OpArtEngineNodeUI: React.FC<OpArtEngineNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'grating' | 'look' | 'io'>('grating');

  const hasVideoIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'video_in');
  const hasPaletteIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'palette_in');

  const handleUpdate = (patch: Partial<OpArtEngineEffect>) => {
    updateEffect(layerId, nodeId, patch as any);
  };

  const renderSlider = (
    label: string,
    value: number,
    defaultVal: number,
    min: number,
    max: number,
    step: number,
    key: keyof OpArtEngineEffect,
    digits = 2
  ) => {
    const val = value ?? defaultVal;
    return (
      <div className="opart-row" key={String(key)}>
        <span className="opart-label" title={`Double-click to reset (${defaultVal})`}
          onDoubleClick={() => handleUpdate({ [key]: defaultVal } as any)}
        >
          {label}
        </span>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={val}
          onChange={e => handleUpdate({ [key]: parseFloat(e.target.value) } as any)}
        />
        <span className="opart-val">{val.toFixed(digits)}</span>
      </div>
    );
  };

  return (
    <div className="opart-ui">
      <div className="opart-header-bar">
        <select
          className="opart-select"
          value={effect.mode || 'moire_linear'}
          onChange={e => handleUpdate({ mode: e.target.value as OpArtMode })}
        >
          {MODE_OPTIONS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        <div className="opart-btn-group">
          <button
            type="button"
            className="opart-btn"
            title="Step phase +0.5"
            onClick={() => handleUpdate({ stepTrigger: Date.now() })}
          >
            ⏭ Step
          </button>
          <button
            type="button"
            className={`opart-btn ${effect.invert ? 'active' : ''}`}
            title="Invert polarity"
            onClick={() => handleUpdate({ invert: !effect.invert })}
          >
            ◑ Inv
          </button>
        </div>
      </div>

      {(hasVideoIn || hasPaletteIn) && (
        <div className="opart-badges">
          {hasVideoIn && <span className="opart-badge video">VIDEO: {effect.videoMode || 'phase_mod'}</span>}
          {hasPaletteIn && <span className="opart-badge pal">PALETTE LINKED</span>}
        </div>
      )}

      <div className="opart-tabs">
        <button
          type="button"
          className={`opart-tab ${activeTab === 'grating' ? 'active' : ''}`}
          onClick={() => setActiveTab('grating')}
        >
          Grating
        </button>
        <button
          type="button"
          className={`opart-tab ${activeTab === 'look' ? 'active' : ''}`}
          onClick={() => setActiveTab('look')}
        >
          Color
        </button>
        <button
          type="button"
          className={`opart-tab ${activeTab === 'io' ? 'active' : ''}`}
          onClick={() => setActiveTab('io')}
        >
          Video / Audio
        </button>
      </div>

      {activeTab === 'grating' && (
        <div className="opart-panel">
          <div className="opart-row">
            <span className="opart-label">Combine</span>
            <select
              className="opart-select"
              value={effect.combineOp || 'xor'}
              onChange={e => handleUpdate({ combineOp: e.target.value as OpArtCombineOp })}
            >
              <option value="xor">XOR Interference</option>
              <option value="multiply">Multiply</option>
              <option value="difference">Difference</option>
              <option value="add">Additive</option>
              <option value="min">Min</option>
            </select>
          </div>
          {renderSlider('Freq', effect.frequency, 18.0, 2.0, 64.0, 0.5, 'frequency', 1)}
          {renderSlider('Ratio 2', effect.freqRatio, 1.06, 0.5, 2.0, 0.01, 'freqRatio', 2)}
          {renderSlider('Angle °', effect.angleDeg, 15.0, -180, 180, 1, 'angleDeg', 0)}
          {renderSlider('Delta °', effect.angleDelta, 7.0, -45, 45, 0.5, 'angleDelta', 1)}
          {renderSlider('Duty', effect.dutyCycle, 0.5, 0.06, 0.94, 0.01, 'dutyCycle', 2)}
          {renderSlider('Softness', effect.edgeSoftness, 0.08, 0.0, 1.0, 0.01, 'edgeSoftness', 2)}
          {renderSlider('Warp', effect.warpAmount, 0.35, 0.0, 1.5, 0.01, 'warpAmount', 2)}
          {renderSlider('Warp Frq', effect.warpFreq, 2.5, 0.5, 12.0, 0.1, 'warpFreq', 1)}
          {renderSlider('Drift', effect.driftSpeed, 0.35, -3.0, 3.0, 0.05, 'driftSpeed', 2)}
        </div>
      )}

      {activeTab === 'look' && (
        <div className="opart-panel">
          <div className="opart-row">
            <span className="opart-label">Scheme</span>
            <select
              className="opart-select"
              value={effect.colorScheme || 'bw'}
              onChange={e => handleUpdate({ colorScheme: e.target.value as OpArtColorScheme })}
            >
              <option value="bw">High-Contrast B&W</option>
              <option value="complement">Dual + Accent</option>
              <option value="riley_pop">Riley 60s Pop</option>
              <option value="chromostereo">Chromostereopsis</option>
              <option value="palette">Palette Input</option>
              <option value="mono_alpha">Mono Alpha Key</option>
            </select>
          </div>
          <RadialColorWheel
            colorA={effect.colorA || '#f7f7f2'}
            colorB={effect.colorB || '#0c0c10'}
            accentColor={effect.accentColor || '#ff2a6d'}
            colorBComplement={Boolean(effect.colorBComplement)}
            onChange={patch => handleUpdate(patch)}
          />
          {renderSlider('BG Alpha', effect.bgOpacity, 1.0, 0.0, 1.0, 0.01, 'bgOpacity', 2)}
        </div>
      )}

      {activeTab === 'io' && (
        <div className="opart-panel">
          <div className="opart-row">
            <span className="opart-label">Video In</span>
            <select
              className="opart-select"
              value={effect.videoMode || 'phase_mod'}
              onChange={e => handleUpdate({ videoMode: e.target.value as OpArtVideoMode })}
            >
              <option value="off">Off</option>
              <option value="phase_mod">Phase Mod</option>
              <option value="warp_field">Warp Field</option>
              <option value="luma_duty">Luma Duty</option>
              <option value="invert_mask">Invert Mask</option>
            </select>
          </div>
          {renderSlider('Video Mix', effect.videoMix, 0.65, 0.0, 1.0, 0.01, 'videoMix', 2)}
          <div className="opart-row">
            <span className="opart-label">Audio</span>
            <select
              className="opart-select"
              value={effect.audioPreset || 'off'}
              onChange={e => handleUpdate({ audioPreset: e.target.value as OpArtAudioPreset })}
            >
              <option value="off">Off</option>
              <option value="drift">Drift Surge</option>
              <option value="strobe_phase">Strobe Phase</option>
              <option value="warp_pulse">Warp Pulse</option>
            </select>
          </div>
          {renderSlider('Audio Sens', effect.audioSensitivity, 1.0, 0.0, 3.0, 0.05, 'audioSensitivity', 2)}
        </div>
      )}
    </div>
  );
};
