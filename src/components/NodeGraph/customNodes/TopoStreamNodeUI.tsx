import React, { useState } from 'react';
import { useEngineStore } from '../../../state/store';
import type {
  TopoStreamEffect,
  TopoFieldMode,
  TopoRenderStyle,
  TopoColorMode,
  TopoVideoMode,
  TopoAudioPreset,
} from '../../../state/types';
import './TopoStreamNodeUI.css';

interface TopoStreamNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: TopoStreamEffect;
  rowCtx?: any;
}

const FIELD_OPTIONS: { value: TopoFieldMode; label: string }[] = [
  { value: 'curl_turbulence', label: 'Curl Turbulence' },
  { value: 'dipole_vortex', label: 'Dipole Vortex' },
  { value: 'saddle_node', label: 'Saddle Node' },
  { value: 'harmonic_terrain', label: 'Harmonic Terrain' },
  { value: 'magnetic_ribbons', label: 'Magnetic Ribbons' },
];

export const TopoStreamNodeUI: React.FC<TopoStreamNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'field' | 'look' | 'io'>('field');

  const hasVideoIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'video_in');
  const hasPaletteIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'palette_in');

  const handleUpdate = (patch: Partial<TopoStreamEffect>) => {
    updateEffect(layerId, nodeId, patch as any);
  };

  const renderSlider = (
    label: string,
    value: number,
    defaultVal: number,
    min: number,
    max: number,
    step: number,
    key: keyof TopoStreamEffect,
    digits = 2
  ) => {
    const val = value ?? defaultVal;
    return (
      <div className="topo-row" key={String(key)}>
        <span
          className="topo-label"
          title={`Double-click to reset (${defaultVal})`}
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
        <span className="topo-val">{val.toFixed(digits)}</span>
      </div>
    );
  };

  return (
    <div className="topo-ui">
      <div className="topo-header-bar">
        <select
          className="topo-select"
          value={effect.fieldMode || 'curl_turbulence'}
          onChange={e => handleUpdate({ fieldMode: e.target.value as TopoFieldMode })}
        >
          {FIELD_OPTIONS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        <div className="topo-btn-group">
          <button
            type="button"
            className="topo-btn"
            title="Reseed vector noise field"
            onClick={() => handleUpdate({ reseedTrigger: Date.now() })}
          >
            ↻ Seed
          </button>
          <button
            type="button"
            className="topo-btn"
            title="Pulse streamline advection"
            onClick={() => handleUpdate({ pulseTrigger: Date.now() })}
          >
            ⚡ Pulse
          </button>
        </div>
      </div>

      {(hasVideoIn || hasPaletteIn) && (
        <div className="topo-badges">
          {hasVideoIn && <span className="topo-badge video">VIDEO: {effect.videoMode || 'luma_terrain'}</span>}
          {hasPaletteIn && <span className="topo-badge pal">PALETTE LINKED</span>}
        </div>
      )}

      <div className="topo-tabs">
        <button
          type="button"
          className={`topo-tab ${activeTab === 'field' ? 'active' : ''}`}
          onClick={() => setActiveTab('field')}
        >
          Field
        </button>
        <button
          type="button"
          className={`topo-tab ${activeTab === 'look' ? 'active' : ''}`}
          onClick={() => setActiveTab('look')}
        >
          Topo / Look
        </button>
        <button
          type="button"
          className={`topo-tab ${activeTab === 'io' ? 'active' : ''}`}
          onClick={() => setActiveTab('io')}
        >
          Video / Audio
        </button>
      </div>

      {activeTab === 'field' && (
        <div className="topo-panel">
          {renderSlider('Scale', effect.scale, 3.2, 0.5, 10.0, 0.1, 'scale', 1)}
          {renderSlider('Curl', effect.curlStrength, 1.1, 0.0, 3.0, 0.05, 'curlStrength', 2)}
          {renderSlider('Octaves', effect.octaves, 3, 1, 5, 1, 'octaves', 0)}
          {renderSlider('Flow Spd', effect.flowSpeed, 0.65, -3.0, 3.0, 0.05, 'flowSpeed', 2)}
          {renderSlider('Density', effect.streamDensity, 18.0, 4.0, 48.0, 1.0, 'streamDensity', 0)}
          {renderSlider('Stream Len', effect.streamLength, 0.65, 0.1, 1.5, 0.05, 'streamLength', 2)}
        </div>
      )}

      {activeTab === 'look' && (
        <div className="topo-panel">
          <div className="topo-row">
            <span className="topo-label">Style</span>
            <select
              className="topo-select"
              value={effect.renderStyle || 'hybrid_map'}
              onChange={e => handleUpdate({ renderStyle: e.target.value as TopoRenderStyle })}
            >
              <option value="hybrid_map">Hybrid Stream + Topo</option>
              <option value="streamlines">Streamlines (LIC)</option>
              <option value="topo_contours">Topo Contours</option>
              <option value="vector_ribbons">Vector Ribbons</option>
            </select>
          </div>
          <div className="topo-row">
            <span className="topo-label">Color</span>
            <select
              className="topo-select"
              value={effect.colorMode || 'topo_atlas'}
              onChange={e => handleUpdate({ colorMode: e.target.value as TopoColorMode })}
            >
              <option value="topo_atlas">Topo Atlas</option>
              <option value="neon_flow">Neon Flow</option>
              <option value="ink_paper">Ink &amp; Paper</option>
              <option value="angle_spectrum">Angle Spectrum</option>
              <option value="palette">Palette Input</option>
            </select>
          </div>
          {renderSlider('Contours', effect.contourLevels, 12.0, 2.0, 32.0, 1.0, 'contourLevels', 0)}
          {renderSlider('Line Width', effect.lineWidth, 1.1, 0.3, 3.0, 0.05, 'lineWidth', 2)}
          {renderSlider('Contrast', effect.contrast, 1.25, 0.4, 2.5, 0.05, 'contrast', 2)}
          <div className="topo-colors">
            <label className="topo-color-chip">
              <span>Line</span>
              <input
                type="color"
                value={effect.lineColor || '#38bdf8'}
                onChange={e => handleUpdate({ lineColor: e.target.value })}
              />
            </label>
            <label className="topo-color-chip">
              <span>BG</span>
              <input
                type="color"
                value={effect.bgColor || '#070b14'}
                onChange={e => handleUpdate({ bgColor: e.target.value })}
              />
            </label>
          </div>
          {renderSlider('BG Alpha', effect.bgOpacity, 0.0, 0.0, 1.0, 0.01, 'bgOpacity', 2)}
        </div>
      )}

      {activeTab === 'io' && (
        <div className="topo-panel">
          <div className="topo-row">
            <span className="topo-label">Video In</span>
            <select
              className="topo-select"
              value={effect.videoMode || 'luma_terrain'}
              onChange={e => handleUpdate({ videoMode: e.target.value as TopoVideoMode })}
            >
              <option value="off">Off</option>
              <option value="luma_terrain">Luma Terrain</option>
              <option value="grad_steer">Gradient Steer</option>
              <option value="color_flow">Color Flow</option>
              <option value="mask_stream">Stream Mask</option>
            </select>
          </div>
          {renderSlider('Video Mix', effect.videoMix, 0.65, 0.0, 1.0, 0.01, 'videoMix', 2)}
          <div className="topo-row">
            <span className="topo-label">Audio</span>
            <select
              className="topo-select"
              value={effect.audioPreset || 'off'}
              onChange={e => handleUpdate({ audioPreset: e.target.value as TopoAudioPreset })}
            >
              <option value="off">Off</option>
              <option value="curl_surge">Curl Surge</option>
              <option value="flow_pulse">Flow Pulse</option>
              <option value="contour_shift">Contour Shift</option>
            </select>
          </div>
          {renderSlider('Audio Sens', effect.audioSensitivity, 1.0, 0.0, 3.0, 0.05, 'audioSensitivity', 2)}
        </div>
      )}
    </div>
  );
};
