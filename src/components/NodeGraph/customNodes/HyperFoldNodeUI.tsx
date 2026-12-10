import React, { useState } from 'react';
import { useEngineStore } from '../../../state/store';
import type {
  HyperFoldEffect,
  HyperFoldPreset,
  HyperFoldColorMode,
  HyperFoldAudioPreset,
} from '../../../state/types';
import './HyperFoldNodeUI.css';

interface HyperFoldNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: HyperFoldEffect;
  rowCtx?: any;
}

const PRESET_OPTIONS: { value: HyperFoldPreset; label: string }[] = [
  { value: 'kaleido_ifs', label: 'Kaleidoscopic IFS' },
  { value: 'hyperbolic_tiling', label: 'Hyperbolic Tiling' },
  { value: 'julia_orbit', label: 'Julia / Mandelbrot Orbit' },
  { value: 'voronoi_dual', label: 'Voronoi-Delaunay Dual' },
  { value: 'mandelbulb_slice', label: '3D Folding Cathedral' },
];

export const HyperFoldNodeUI: React.FC<HyperFoldNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'fold' | 'color' | 'io'>('fold');

  const hasVideoIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'video_in');
  const hasPaletteIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'palette_in');

  const handleUpdate = (patch: Partial<HyperFoldEffect>) => {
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
    <div className="hyperfold-fader-row">
      <div className="hyperfold-label-row">
        <span className="hyperfold-label">{label}</span>
        <span className="hyperfold-val">{format(value)}</span>
      </div>
      <input
        type="range"
        className="hyperfold-range"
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
    <div className="hyperfold-ui">
      {/* Top Preset & Transport */}
      <div className="hyperfold-header-bar">
        <select
          className="hyperfold-select"
          value={effect.preset || 'kaleido_ifs'}
          onChange={e => handleUpdate({ preset: e.target.value as HyperFoldPreset })}
        >
          {PRESET_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        <div className="hyperfold-btn-group">
          <button
            type="button"
            className={`hyperfold-btn ${effect.paused ? 'active' : ''}`}
            onClick={() => handleUpdate({ paused: !effect.paused })}
            title={effect.paused ? 'Resume zoom/rotation' : 'Pause zoom/rotation'}
          >
            {effect.paused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            className="hyperfold-btn"
            onClick={() => handleUpdate({ pulseTrigger: Date.now() })}
            title="Pulse energy"
          >
            ⚡
          </button>
          <button
            type="button"
            className="hyperfold-btn"
            onClick={() => handleUpdate({ resetTrigger: Date.now() })}
            title="Reset zoom phase"
          >
            ↺
          </button>
        </div>
      </div>

      {(hasVideoIn || hasPaletteIn) && (
        <div className="hyperfold-badges">
          {hasVideoIn && <span className="hyperfold-badge video">VIDEO TRAP</span>}
          {hasPaletteIn && <span className="hyperfold-badge pal">PALETTE</span>}
        </div>
      )}

      {/* Tabs */}
      <div className="hyperfold-tabs">
        <button
          type="button"
          className={`hyperfold-tab ${activeTab === 'fold' ? 'active' : ''}`}
          onClick={() => setActiveTab('fold')}
        >
          Fold
        </button>
        <button
          type="button"
          className={`hyperfold-tab ${activeTab === 'color' ? 'active' : ''}`}
          onClick={() => setActiveTab('color')}
        >
          3D / Color
        </button>
        <button
          type="button"
          className={`hyperfold-tab ${activeTab === 'io' ? 'active' : ''}`}
          onClick={() => setActiveTab('io')}
        >
          IO / Audio
        </button>
      </div>

      {activeTab === 'fold' && (
        <div className="hyperfold-tab-body">
          {renderSlider('Zoom Speed', effect.zoomSpeed ?? 0.45, 0.45, -3.0, 3.0, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ zoomSpeed: v }))}
          {renderSlider('Zoom Scale', effect.zoomScale ?? 1.0, 1.0, 0.25, 4.0, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ zoomScale: v }))}
          {renderSlider('Symmetry', effect.symmetryOrder ?? 6, 6, 3, 12, 1, v => `${Math.round(v)}-fold`, v => handleUpdate({ symmetryOrder: v }))}
          {renderSlider('Iterations', effect.iterations ?? 8, 8, 2, 16, 1, v => `${Math.round(v)}`, v => handleUpdate({ iterations: v }))}
          {renderSlider('Fold Angle', effect.foldAngle ?? 32, 32, -180, 180, 1, v => `${Math.round(v)}°`, v => handleUpdate({ foldAngle: v }))}
          {renderSlider('Morph', effect.morph ?? 0.45, 0.45, 0, 1, 0.01, v => `${Math.round(v * 100)}%`, v => handleUpdate({ morph: v }))}
          {renderSlider('Domain Warp', effect.warpAmount ?? 0.15, 0.15, 0, 1, 0.01, v => `${Math.round(v * 100)}%`, v => handleUpdate({ warpAmount: v }))}
          {renderSlider('Rotation', effect.rotationSpeed ?? 0.12, 0.12, -2.0, 2.0, 0.02, v => `${v.toFixed(2)}`, v => handleUpdate({ rotationSpeed: v }))}
        </div>
      )}

      {activeTab === 'color' && (
        <div className="hyperfold-tab-body">
          <div className="hyperfold-field">
            <span className="hyperfold-label">Color Mode</span>
            <select
              className="hyperfold-select"
              value={effect.colorMode || 'palette_smooth'}
              onChange={e => handleUpdate({ colorMode: e.target.value as HyperFoldColorMode })}
            >
              <option value="palette_smooth">Palette Smooth</option>
              <option value="orbit_trap">Orbit Trap</option>
              <option value="edge_wire">Wireframe / Edge</option>
              <option value="depth_shade">Depth Shade</option>
              <option value="video_trap">Video Orbit Trap</option>
            </select>
          </div>
          {renderSlider('Tilt X', effect.tiltX ?? 0.0, 0.0, -1.0, 1.0, 0.02, v => v.toFixed(2), v => handleUpdate({ tiltX: v }))}
          {renderSlider('Tilt Y', effect.tiltY ?? 0.0, 0.0, -1.0, 1.0, 0.02, v => v.toFixed(2), v => handleUpdate({ tiltY: v }))}
          {renderSlider('Depth Fog', effect.depthFog ?? 0.35, 0.35, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ depthFog: v }))}
          {renderSlider('Edge Glow', effect.edgeGlow ?? 0.45, 0.45, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ edgeGlow: v }))}
          {renderSlider('Palette Cycles', effect.paletteCycles ?? 2.0, 2.0, 0.25, 8.0, 0.1, v => `${v.toFixed(1)}x`, v => handleUpdate({ paletteCycles: v }))}
          {renderSlider('Palette Shift', effect.paletteShift ?? 0.0, 0.0, 0, 1, 0.01, v => `${Math.round(v * 100)}%`, v => handleUpdate({ paletteShift: v }))}
          {renderSlider('Contrast', effect.contrast ?? 1.15, 1.15, 0.5, 2.5, 0.05, v => `${v.toFixed(2)}`, v => handleUpdate({ contrast: v }))}
          {renderSlider('Bg Opacity', effect.bgOpacity ?? 1.0, 1.0, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ bgOpacity: v }))}
          {(effect.preset === 'voronoi_dual' || effect.preset === 'hyperbolic_tiling' || effect.preset === 'kaleido_ifs') && (
            <>
              <div className="hyperfold-outline-row">
                <label className="hyperfold-check-label">
                  <input
                    type="checkbox"
                    checked={Boolean(effect.outlineEnabled)}
                    onChange={e => handleUpdate({ outlineEnabled: e.target.checked })}
                  />
                  <span>Outlines</span>
                </label>
                {effect.outlineEnabled && (
                  <input
                    type="color"
                    className="hyperfold-color-picker"
                    value={effect.outlineColor || '#000000'}
                    onChange={e => handleUpdate({ outlineColor: e.target.value })}
                    title="Outline color"
                  />
                )}
              </div>
              {effect.outlineEnabled &&
                renderSlider('Outline Width', effect.outlineWidth ?? 1.5, 1.5, 0.5, 4.0, 0.1, v => `${v.toFixed(1)}px`, v => handleUpdate({ outlineWidth: v }))
              }
            </>
          )}
        </div>
      )}

      {activeTab === 'io' && (
        <div className="hyperfold-tab-body">
          <div className="hyperfold-field">
            <span className="hyperfold-label">Audio Reactivity</span>
            <select
              className="hyperfold-select"
              value={effect.audioPreset || 'off'}
              onChange={e => handleUpdate({ audioPreset: e.target.value as HyperFoldAudioPreset })}
            >
              <option value="off">Off</option>
              <option value="bass_zoom">Bass Zoom Surge</option>
              <option value="mid_fold">Mid Fold Angle</option>
              <option value="high_morph">High Morph</option>
              <option value="kick_invert">Kick Color Invert</option>
            </select>
          </div>
          {renderSlider('Audio Sens', effect.audioSensitivity ?? 1.0, 1.0, 0, 2, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ audioSensitivity: v }))}
          {renderSlider('Video Mix', effect.videoMix ?? 0.65, 0.65, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ videoMix: v }))}
        </div>
      )}
    </div>
  );
};
