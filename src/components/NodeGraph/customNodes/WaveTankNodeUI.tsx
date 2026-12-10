import React, { useState } from 'react';
import { useEngineStore } from '../../../state/store';
import type {
  WaveTankEffect,
  WaveTankMode,
  WaveTankRenderMode,
  WaveTankEmitterLayout,
  WaveTankBoundary,
  WaveTankVideoMode,
  WaveTankAudioPreset,
} from '../../../state/types';
import './WaveTankNodeUI.css';

interface WaveTankNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: WaveTankEffect;
  rowCtx?: any;
}

const MODE_OPTIONS: { value: WaveTankMode; label: string }[] = [
  { value: 'ripple_tank', label: 'Ripple Tank' },
  { value: 'chladni_plate', label: 'Chladni Plate' },
  { value: 'cymatics_dish', label: 'Cymatics Dish' },
  { value: 'caustic_pool', label: 'Caustic Pool' },
  { value: 'interference_array', label: 'Interference Array' },
];

export const WaveTankNodeUI: React.FC<WaveTankNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'tank' | 'look' | 'io'>('tank');

  const hasVideoIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'video_in');
  const hasPaletteIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'palette_in');

  const handleUpdate = (patch: Partial<WaveTankEffect>) => {
    updateEffect(layerId, nodeId, patch as any);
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
    <div className="wt-fader-row">
      <div className="wt-label-row">
        <span className="wt-label">{label}</span>
        <span className="wt-val">{format(value)}</span>
      </div>
      <input
        type="range"
        className="wt-range"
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
    <div className="wt-ui">
      {/* Top Mode & Transport */}
      <div className="wt-header-bar">
        <select
          className="wt-select"
          value={effect.mode || 'ripple_tank'}
          onChange={e => handleUpdate({ mode: e.target.value as WaveTankMode })}
        >
          {MODE_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        <div className="wt-btn-group">
          <button
            type="button"
            className={`wt-btn ${effect.paused ? 'active' : ''}`}
            onClick={() => handleUpdate({ paused: !effect.paused })}
            title={effect.paused ? 'Resume waves' : 'Pause waves'}
          >
            {effect.paused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            className="wt-btn"
            onClick={() => handleUpdate({ dropTrigger: Date.now() })}
            title="Drop splash impulse"
          >
            💧
          </button>
          <button
            type="button"
            className="wt-btn"
            onClick={() => handleUpdate({ clearTrigger: Date.now() })}
            title="Calm tank"
          >
            ↺
          </button>
        </div>
      </div>

      {(hasVideoIn || hasPaletteIn) && (
        <div className="wt-badges">
          {hasVideoIn && <span className="wt-badge video">VIDEO IN</span>}
          {hasPaletteIn && <span className="wt-badge pal">PALETTE</span>}
        </div>
      )}

      {/* Tabs */}
      <div className="wt-tabs">
        <button
          type="button"
          className={`wt-tab ${activeTab === 'tank' ? 'active' : ''}`}
          onClick={() => setActiveTab('tank')}
        >
          Tank
        </button>
        <button
          type="button"
          className={`wt-tab ${activeTab === 'look' ? 'active' : ''}`}
          onClick={() => setActiveTab('look')}
        >
          Look
        </button>
        <button
          type="button"
          className={`wt-tab ${activeTab === 'io' ? 'active' : ''}`}
          onClick={() => setActiveTab('io')}
        >
          IO / Audio
        </button>
      </div>

      {activeTab === 'tank' && (
        <div className="wt-tab-body">
          <div className="wt-grid-2">
            <div className="wt-field">
              <span className="wt-label">Emitters</span>
              <select
                className="wt-select"
                value={effect.emitterLayout || 'ring'}
                onChange={e => handleUpdate({ emitterLayout: e.target.value as WaveTankEmitterLayout })}
              >
                <option value="ring">Ring</option>
                <option value="grid">Grid</option>
                <option value="dipole">Dipole</option>
                <option value="line">Line Array</option>
                <option value="center">Center</option>
              </select>
            </div>
            <div className="wt-field">
              <span className="wt-label">Boundary</span>
              <select
                className="wt-select"
                value={effect.boundaryMode || 'reflect'}
                onChange={e => handleUpdate({ boundaryMode: e.target.value as WaveTankBoundary })}
              >
                <option value="reflect">Reflective</option>
                <option value="absorb">Absorbing</option>
                <option value="wrap">Wrap</option>
              </select>
            </div>
          </div>

          {renderSlider('Emitters', effect.emitterCount ?? 4, 4, 1, 12, 1, v => `${Math.round(v)}`, v => handleUpdate({ emitterCount: v }))}
          {renderSlider('Frequency', effect.frequency ?? 5.0, 5.0, 0.5, 24, 0.25, v => `${v.toFixed(1)} Hz`, v => handleUpdate({ frequency: v }))}
          {renderSlider('Wave Speed', effect.waveSpeed ?? 0.55, 0.55, 0.1, 1.0, 0.02, v => `${v.toFixed(2)}`, v => handleUpdate({ waveSpeed: v }))}
          {renderSlider('Damping', effect.damping ?? 0.988, 0.988, 0.90, 0.999, 0.001, v => `${v.toFixed(3)}`, v => handleUpdate({ damping: v }))}
          {renderSlider('Amplitude', effect.amplitude ?? 1.0, 1.0, 0.1, 2.0, 0.05, v => `${v.toFixed(2)}`, v => handleUpdate({ amplitude: v }))}
          {renderSlider('Phase Spread', effect.phaseSpread ?? 0.0, 0.0, 0, 6.28, 0.1, v => `${v.toFixed(2)}`, v => handleUpdate({ phaseSpread: v }))}
          {renderSlider('Harmonic N', effect.modeN ?? 3, 3, 1, 12, 1, v => `${Math.round(v)}`, v => handleUpdate({ modeN: v }))}
          {renderSlider('Harmonic M', effect.modeM ?? 5, 5, 1, 12, 1, v => `${Math.round(v)}`, v => handleUpdate({ modeM: v }))}
        </div>
      )}

      {activeTab === 'look' && (
        <div className="wt-tab-body">
          <div className="wt-field">
            <span className="wt-label">Visual Style</span>
            <select
              className="wt-select"
              value={effect.renderMode || 'caustics'}
              onChange={e => handleUpdate({ renderMode: e.target.value as WaveTankRenderMode })}
            >
              <option value="caustics">Caustics</option>
              <option value="crests">Wave Crests</option>
              <option value="chladni_sand">Chladni Sand</option>
              <option value="phase_rainbow">Phase Rainbow</option>
              <option value="normal_chrome">Chrome Normals</option>
            </select>
          </div>
          {renderSlider('Refraction', effect.refraction ?? 0.45, 0.45, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ refraction: v }))}
          {renderSlider('Specular', effect.specular ?? 0.55, 0.55, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ specular: v }))}
          {renderSlider('Palette Shift', effect.paletteShift ?? 0.0, 0.0, 0, 1, 0.01, v => `${Math.round(v * 100)}%`, v => handleUpdate({ paletteShift: v }))}
          {renderSlider('Bg Opacity', effect.bgOpacity ?? 1.0, 1.0, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ bgOpacity: v }))}
          <label className="wt-color-row">
            <span>Backdrop</span>
            <input
              type="color"
              value={effect.bgColor || '#050a14'}
              onChange={e => handleUpdate({ bgColor: e.target.value })}
            />
          </label>
        </div>
      )}

      {activeTab === 'io' && (
        <div className="wt-tab-body">
          <div className="wt-field">
            <span className="wt-label">Audio Reactivity</span>
            <select
              className="wt-select"
              value={effect.audioPreset || 'off'}
              onChange={e => handleUpdate({ audioPreset: e.target.value as WaveTankAudioPreset })}
            >
              <option value="off">Off</option>
              <option value="harmonic_fft">Harmonic FFT Emitters</option>
              <option value="bass_drop">Bass Splash Drops</option>
              <option value="freq_track">Spectrum Frequency</option>
              <option value="chladni_morph">Mid Chladni Morph</option>
            </select>
          </div>
          {renderSlider('Audio Sens', effect.audioSensitivity ?? 1.0, 1.0, 0, 2, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ audioSensitivity: v }))}
          <div className="wt-field">
            <span className="wt-label">Video Interaction</span>
            <select
              className="wt-select"
              value={effect.videoMode || 'refract'}
              onChange={e => handleUpdate({ videoMode: e.target.value as WaveTankVideoMode })}
            >
              <option value="off">Off</option>
              <option value="refract">Optical Refraction</option>
              <option value="obstacle_reflect">Luma Reflect Walls</option>
              <option value="obstacle_absorb">Luma Absorb Sponge</option>
              <option value="excite">Video Wave Exciter</option>
            </select>
          </div>
          {renderSlider('Video Mix', effect.videoMix ?? 0.65, 0.65, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ videoMix: v }))}
        </div>
      )}
    </div>
  );
};
