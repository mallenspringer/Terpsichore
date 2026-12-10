import React, { useState } from 'react';
import { useEngineStore } from '../../../state/store';
import type {
  LatticeLoomEffect,
  LatticeTopology,
  LatticeGrowthPattern,
  LatticeSymmetry,
  LatticeLifecycle,
  LatticeGeomInMode,
  LatticeTrussBrace,
  GeoLoomNegSpaceMode,
  GeoLoomAudioPreset,
  GeoLoomLineColorMode,
  GeoLoomLineBlendMode,
  LoomModScope,
} from '../../../state/types';
import './GeoLoomNodeUI.css';

interface LatticeLoomNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: LatticeLoomEffect;
  rowCtx?: any;
}

const TOPOLOGY_OPTIONS: { value: LatticeTopology; label: string }[] = [
  { value: 'diamond', label: 'Diamond / Rhombus' },
  { value: 'tri_grid', label: 'Triangular' },
  { value: 'rhombille', label: 'Isometric Cubes' },
  { value: 'truss', label: 'Square Truss' },
  { value: 'hex_grid', label: 'Hex Honeycomb' },
  { value: 'semi_regular', label: 'Octagon-Square' },
  { value: 'polar_web', label: 'Polar Web' },
];

export const LatticeLoomNodeUI: React.FC<LatticeLoomNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'matrix' | 'cells' | 'io'>('matrix');

  const hasGeomIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'geom_in');
  const hasVideoIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'video_in');

  const handleUpdate = (patch: Partial<LatticeLoomEffect>) => {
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
      {/* Top Transport & Topology Row */}
      <div className="geoloom-header-bar">
        <select
          className="geoloom-select"
          value={effect.topology || 'diamond'}
          onChange={e => handleUpdate({ topology: e.target.value as LatticeTopology })}
        >
          {TOPOLOGY_OPTIONS.map(opt => (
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
            onClick={() => handleUpdate({ stepTrigger: Date.now() })}
            title="Advance one ring (Cue Step)"
          >
            ⏭
          </button>
          <button
            type="button"
            className="geoloom-btn"
            onClick={() => handleUpdate({ clearTrigger: Date.now() })}
            title="Restart lattice growth"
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
          className={`geoloom-tab ${activeTab === 'matrix' ? 'active' : ''}`}
          onClick={() => setActiveTab('matrix')}
        >
          Matrix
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

      {activeTab === 'matrix' && (
        <div className="geoloom-tab-body">
          <div className="geoloom-grid-2">
            <div className="geoloom-field">
              <span className="geoloom-label">Growth</span>
              <select
                className="geoloom-select"
                value={effect.growthPattern || 'ripple'}
                onChange={e => handleUpdate({ growthPattern: e.target.value as LatticeGrowthPattern })}
              >
                <option value="ripple">Crystal Ripple</option>
                <option value="sweep">Plotter Sweep</option>
                <option value="dfs_weave">Weave + Close</option>
                <option value="spark">Random Spark</option>
              </select>
            </div>
            <div className="geoloom-field">
              <span className="geoloom-label">Symmetry</span>
              <select
                className="geoloom-select"
                value={effect.symmetry || 'none'}
                onChange={e => handleUpdate({ symmetry: e.target.value as LatticeSymmetry })}
              >
                <option value="none">None</option>
                <option value="mirror_2">2x Mirror</option>
                <option value="quad_4">4x Quad</option>
                <option value="radial_6">6x Radial</option>
              </select>
            </div>
          </div>

          <div className="geoloom-grid-2">
            <div className="geoloom-field">
              <span className="geoloom-label">Lifecycle</span>
              <select
                className="geoloom-select"
                value={effect.lifecycle || 'fill_hold'}
                onChange={e => handleUpdate({ lifecycle: e.target.value as LatticeLifecycle })}
              >
                <option value="fill_hold">Fill &amp; Hold</option>
                <option value="cycle_clear">Cycle Clear</option>
                <option value="cycle_retract">Cycle Retract</option>
                <option value="ping_pong">Ping-Pong</option>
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
                <option value="age">Ring / Age</option>
                <option value="angle">Angle / Hue</option>
                <option value="upstream_video">Video</option>
              </select>
            </div>
          </div>

          {effect.topology === 'truss' && (
            <div className="geoloom-field">
              <span className="geoloom-label">Cross-Bracing</span>
              <select
                className="geoloom-select"
                value={effect.trussBrace || 'x_brace'}
                onChange={e => handleUpdate({ trussBrace: e.target.value as LatticeTrussBrace })}
              >
                <option value="none">None (Square)</option>
                <option value="single">Single Diagonal</option>
                <option value="x_brace">X-Brace</option>
                <option value="alternating">Alternating</option>
              </select>
            </div>
          )}

          {renderSlider('Cell Scale', effect.cellScale ?? 0.09, 0.09, 0.03, 0.28, 0.005, v => `${(v * 100).toFixed(1)}%`, v => handleUpdate({ cellScale: v }))}
          {renderSlider('Grid Angle', effect.gridAngle ?? 0, 0, -180, 180, 1, v => `${Math.round(v)}°`, v => handleUpdate({ gridAngle: v }))}
          {effect.topology === 'diamond' &&
            renderSlider('Rhombus Skew', effect.rhombusSkew ?? 60, 60, 20, 90, 1, v => `${Math.round(v)}°`, v => handleUpdate({ rhombusSkew: v }))
          }
          {effect.growthPattern === 'sweep' &&
            renderSlider('Sweep Angle', effect.sweepAngle ?? 0, 0, 0, 360, 1, v => `${Math.round(v)}°`, v => handleUpdate({ sweepAngle: v }))
          }
          {renderSlider('Speed', effect.growthSpeed ?? 1.8, 1.8, 0.05, 10, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ growthSpeed: v }))}
          {renderSlider('Seeds', effect.seedCount ?? 1, 1, 1, 8, 1, v => `${Math.round(v)}`, v => handleUpdate({ seedCount: v }))}
          {renderSlider('Fill Cap', effect.fillCap ?? 1.0, 1.0, 0.1, 1.0, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ fillCap: v }))}
          {(effect.lifecycle === 'cycle_clear' || effect.lifecycle === 'cycle_retract') &&
            renderSlider('Hold Time', effect.holdDuration ?? 2.0, 2.0, 0.2, 10, 0.1, v => `${v.toFixed(1)}s`, v => handleUpdate({ holdDuration: v }))
          }

          {renderSlider('Line Width', effect.lineWidth ?? 2.0, 2.0, 0.5, 12, 0.25, v => `${v.toFixed(1)}px`, v => handleUpdate({ lineWidth: v }))}
          {renderSlider('Glow', effect.glow ?? 0.35, 0.35, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ glow: v }))}
          {renderSlider('Vertex Dots', effect.vertexDots ?? 0.4, 0.4, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ vertexDots: v }))}
          {renderSlider('Bg Opacity', effect.bgOpacity ?? 0.0, 0.0, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ bgOpacity: v }))}

          <div className="geoloom-color-row">
            <label className="geoloom-color-item">
              <span>Line</span>
              <input
                type="color"
                value={effect.lineColor || '#38f5c8'}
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
          {renderSlider('Cell Opacity', effect.negSpaceOpacity ?? 0.38, 0.38, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ negSpaceOpacity: v }))}
          {renderSlider('Palette Shift', effect.negSpaceShift ?? 0.0, 0.0, 0, 1, 0.01, v => `${Math.round(v * 100)}%`, v => handleUpdate({ negSpaceShift: v }))}
          <div className="geoloom-hint">
            Only fully enclosed polygons are shaded. Chain <b>G-Out → G-In</b> with <b>Geo Loom</b> or another <b>Lattice Loom</b> to share boundaries and cells.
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
            <span className="geoloom-label">Geom In Mode</span>
            <select
              className="geoloom-select"
              value={effect.geomInMode || 'intersect'}
              onChange={e => handleUpdate({ geomInMode: e.target.value as LatticeGeomInMode })}
            >
              <option value="intersect">Intersect / Overlay (Unify Cells)</option>
              <option value="clip">Clip / Stop at Upstream Lines</option>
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
              <option value="kick_burst">Kick Burst / Ring Step</option>
              <option value="bass_speed">Bass Speed</option>
              <option value="spectrum_hue">Spectrum Hue</option>
              <option value="transient_branch">Transient Boost</option>
            </select>
          </div>
          {renderSlider('Audio Sens', effect.audioSensitivity ?? 1.0, 1.0, 0, 2, 0.05, v => `${v.toFixed(2)}x`, v => handleUpdate({ audioSensitivity: v }))}
          {renderSlider('Video Blend', effect.videoBlend ?? 0.5, 0.5, 0, 1, 0.02, v => `${Math.round(v * 100)}%`, v => handleUpdate({ videoBlend: v }))}
        </div>
      )}
    </div>
  );
};
