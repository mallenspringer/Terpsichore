import React, { useState } from 'react';
import { useEngineStore } from '../../../state/store';
import type {
  GeoLoomEffect,
  GeoLoomPreset,
  GeoLoomCollisionMode,
  GeoLoomFillMode,
  GeoLoomNegSpaceMode,
  GeoLoomAudioPreset,
  GeoLoomLineColorMode,
  GeoLoomLineBlendMode,
  LoomModScope,
} from '../../../state/types';
import './GeoLoomNodeUI.css';

interface GeoLoomNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: GeoLoomEffect;
  rowCtx?: any;
}

const PRESET_OPTIONS: { value: GeoLoomPreset; label: string }[] = [
  { value: 'pcb_traces', label: 'PCB Traces' },
  { value: 'hex_lattice', label: 'Hex Lattice' },
  { value: 'subdivision', label: 'Subdivision' },
  { value: 'radial_star', label: 'Radial Star' },
  { value: 'truchet_maze', label: 'Truchet Maze' },
  { value: 'chord_loom', label: 'Chord Loom' },
];

export const GeoLoomNodeUI: React.FC<GeoLoomNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'pattern' | 'cells' | 'io'>('pattern');

  const hasGeomIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'geom_in');
  const hasVideoIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'video_in');

  const handleUpdate = (patch: Partial<GeoLoomEffect>) => {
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
    <div className="geoloom-fader-row">
      <div className="geoloom-label-row">
        <span className="geoloom-label">{label}</span>
        <span className="geoloom-val">{format(value)}</span>
      </div>
      <input
        type="range"
        className="geoloom-range"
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
    <div className="geoloom-ui">
      {/* Top Transport & Preset Row */}
      <div className="geoloom-header-bar">
        <select
          className="geoloom-select"
          value={effect.preset || 'pcb_traces'}
          onChange={e => handleUpdate({ preset: e.target.value as GeoLoomPreset })}
        >
          {PRESET_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        <div className="geoloom-btn-group">
          <button
            type="button"
            className={`geoloom-btn ${effect.paused ? 'active' : ''}`}
            onClick={() => handleUpdate({ paused: !effect.paused })}
            title={effect.paused ? 'Resume growth' : 'Pause growth'}
          >
            {effect.paused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            className="geoloom-btn"
            onClick={() => handleUpdate({ seedTrigger: Date.now() })}
            title="Spawn new seeds"
          >
            🌱
          </button>
          <button
            type="button"
            className="geoloom-btn"
            onClick={() => handleUpdate({ clearTrigger: Date.now(), seedTrigger: Date.now() + 1 })}
            title="Clear & reseed"
          >
            ↺
          </button>
        </div>
      </div>

      {/* Sync / Video / Armed badges */}
      {(hasGeomIn || hasVideoIn || effect.waitForTrigger) && (
        <div className="geoloom-badges">
          {effect.waitForTrigger && <span className="geoloom-badge armed">WAIT TRIG</span>}
          {hasGeomIn && <span className="geoloom-badge geom">GEOM SYNCED</span>}
          {hasVideoIn && <span className="geoloom-badge video">VIDEO LINKED</span>}
        </div>
      )}

      {/* Tabs */}
      <div className="geoloom-tabs">
        <button
          type="button"
          className={`geoloom-tab ${activeTab === 'pattern' ? 'active' : ''}`}
          onClick={() => setActiveTab('pattern')}
        >
          Pattern
        </button>
        <button
          type="button"
          className={`geoloom-tab ${activeTab === 'cells' ? 'active' : ''}`}
          onClick={() => setActiveTab('cells')}
        >
          Cells
        </button>
        <button
          type="button"
          className={`geoloom-tab ${activeTab === 'io' ? 'active' : ''}`}
          onClick={() => setActiveTab('io')}
        >
          Sync / IO
        </button>
      </div>

      {activeTab === 'pattern' && (
        <div className="geoloom-tab-body">
          {renderSlider('Seeds', effect.seedCount ?? 6, 6, 1, 32, 1, v => `${Math.round(v)}`, v => handleUpdate({ seedCount: v }))}
          {renderSlider('Speed', effect.growthSpeed ?? 1.5, 1.5, 0.05, 8.0, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ growthSpeed: v }))}
          {renderSlider('Branch Prob', effect.branchProb ?? 0.25, 0.25, 0, 1, 0.01, v => `${Math.round(v * 100)}%`, v => handleUpdate({ branchProb: v }))}
          {renderSlider('Line Width', effect.lineWidth ?? 2.0, 2.0, 0.5, 12, 0.25, v => `${v.toFixed(1)}px`, v => handleUpdate({ lineWidth: v }))}
          {renderSlider('Max Segs', effect.maxSegments ?? 1200, 1200, 100, 40000, 100, v => `${Math.round(v)}`, v => handleUpdate({ maxSegments: v }))}

          <div className="geoloom-grid-2">
            <div className="geoloom-field">
              <span className="geoloom-label">Angle</span>
              <select
                className="geoloom-select"
                value={effect.angleStep ?? 45}
                onChange={e => handleUpdate({ angleStep: Number(e.target.value) })}
              >
                <option value={15}>15°</option>
                <option value={30}>30°</option>
                <option value={45}>45°</option>
                <option value={60}>60°</option>
                <option value={90}>90°</option>
                <option value={0}>Free</option>
              </select>
            </div>
            <div className="geoloom-field">
              <span className="geoloom-label">Collision</span>
              <select
                className="geoloom-select"
                value={effect.collisionMode || 'stop'}
                onChange={e => handleUpdate({ collisionMode: e.target.value as GeoLoomCollisionMode })}
              >
                <option value="stop">Stop</option>
                <option value="bounce">Bounce</option>
                <option value="cross">Cross</option>
                <option value="wrap">Wrap</option>
              </select>
            </div>
          </div>

          <div className="geoloom-grid-2">
            <div className="geoloom-field">
              <span className="geoloom-label">Fill Mode</span>
              <select
                className="geoloom-select"
                value={effect.fillMode || 'continuous'}
                onChange={e => handleUpdate({ fillMode: e.target.value as GeoLoomFillMode })}
              >
                <option value="continuous">Continuous</option>
                <option value="cycle">Cycle Reset</option>
                <option value="cue_step">Cue Step</option>
              </select>
            </div>
            <div className="geoloom-field">
              <span className="geoloom-label">Line Color</span>
              <select
                className="geoloom-select"
                value={effect.lineColorMode || 'palette'}
                onChange={e => handleUpdate({ lineColorMode: e.target.value as GeoLoomLineColorMode })}
              >
                <option value="palette">Palette</option>
                <option value="solid">Solid</option>
                <option value="age">Age</option>
                <option value="angle">Angle/Hue</option>
                <option value="upstream_video">Video</option>
              </select>
            </div>
          </div>

          {effect.fillMode === 'cycle' &&
            renderSlider('Hold Time', effect.holdDuration ?? 2.0, 2.0, 0.2, 10, 0.1, v => `${v.toFixed(1)}s`, v => handleUpdate({ holdDuration: v }))
          }

          {renderSlider('Glow', effect.glow ?? 0.35, 0.35, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ glow: v }))}
          {renderSlider('Junctions', effect.junctionDots ?? 0.5, 0.5, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ junctionDots: v }))}
          {renderSlider('Bg Opacity', effect.bgOpacity ?? 0.0, 0.0, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ bgOpacity: v }))}

          <div className="geoloom-color-row">
            <label className="geoloom-color-item">
              <span>Line</span>
              <input
                type="color"
                value={effect.lineColor || '#00f0ff'}
                onChange={e => handleUpdate({ lineColor: e.target.value })}
              />
            </label>
            <label className="geoloom-color-item">
              <span>Backdrop</span>
              <input
                type="color"
                value={effect.bgColor || '#06080f'}
                onChange={e => handleUpdate({ bgColor: e.target.value })}
              />
            </label>
          </div>
        </div>
      )}

      {activeTab === 'cells' && (
        <div className="geoloom-tab-body">
          <div className="geoloom-field">
            <span className="geoloom-label">Negative Space Fill</span>
            <select
              className="geoloom-select"
              value={effect.negSpaceMode || 'solid_palette'}
              onChange={e => handleUpdate({ negSpaceMode: e.target.value as GeoLoomNegSpaceMode })}
            >
              <option value="none">None</option>
              <option value="solid_palette">Solid Palette Cells</option>
              <option value="gradient">Cell Gradient</option>
              <option value="luma_matte">Luma Matte Cells</option>
              <option value="video_stained">Video Stained Glass</option>
            </select>
          </div>
          {renderSlider('Cell Opacity', effect.negSpaceOpacity ?? 0.35, 0.35, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ negSpaceOpacity: v }))}
          {renderSlider('Palette Shift', effect.negSpaceShift ?? 0.0, 0.0, 0, 1, 0.01, v => `${Math.round(v * 100)}%`, v => handleUpdate({ negSpaceShift: v }))}
          <div className="geoloom-hint">
            Enclosed regions formed by lines are flooded into unique cells. Chain another Geo Loom into <b>G-In</b> to share cell boundaries.
          </div>
        </div>
      )}

      {activeTab === 'io' && (
        <div className="geoloom-tab-body">
          <div className="geoloom-field">
            <span className="geoloom-label">Initial Generation</span>
            <select
              className="geoloom-select"
              value={effect.waitForTrigger ? 'wait' : 'immediate'}
              onChange={e => handleUpdate({ waitForTrigger: e.target.value === 'wait' })}
            >
              <option value="immediate">Immediate (Start Active)</option>
              <option value="wait">Wait for Trigger (Armed)</option>
            </select>
          </div>
          <div className="geoloom-field">
            <span className="geoloom-label">Mod Scope</span>
            <select
              className="geoloom-select"
              value={effect.modScope || 'live'}
              onChange={e => handleUpdate({ modScope: e.target.value as LoomModScope })}
            >
              <option value="live">Live Pattern (Modulate All)</option>
              <option value="bake">Bake on Emit (Generating Head Only)</option>
            </select>
          </div>
          <div className="geoloom-field">
            <span className="geoloom-label">Synced Line Intersections</span>
            <select
              className="geoloom-select"
              value={effect.lineBlendMode || 'over'}
              onChange={e => handleUpdate({ lineBlendMode: e.target.value as GeoLoomLineBlendMode })}
            >
              <option value="over">Stack (Downstream Over)</option>
              <option value="mix">50/50 Pigment Mix</option>
              <option value="screen">Optical Screen Mix</option>
              <option value="add">Additive Neon Mix</option>
              <option value="difference">Chromatic Difference</option>
            </select>
          </div>
          <div className="geoloom-field">
            <span className="geoloom-label">Audio Reactivity</span>
            <select
              className="geoloom-select"
              value={effect.audioPreset || 'off'}
              onChange={e => handleUpdate({ audioPreset: e.target.value as GeoLoomAudioPreset })}
            >
              <option value="off">Off</option>
              <option value="kick_burst">Kick Burst</option>
              <option value="bass_speed">Bass Speed</option>
              <option value="spectrum_hue">Spectrum Hue</option>
              <option value="transient_branch">Transient Branch</option>
            </select>
          </div>
          {renderSlider('Audio Sens', effect.audioSensitivity ?? 1.0, 1.0, 0, 2, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ audioSensitivity: v }))}
          {renderSlider('Video Blend', effect.videoBlend ?? 0.5, 0.5, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ videoBlend: v }))}
          {renderSlider('Video Barrier', effect.videoBarrier ?? 0.0, 0.0, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ videoBarrier: v }))}
        </div>
      )}
    </div>
  );
};
