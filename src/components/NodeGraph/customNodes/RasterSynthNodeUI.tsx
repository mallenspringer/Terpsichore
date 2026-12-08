import React, { useState } from 'react';
import { useEngineStore } from '../../../state/store';
import {
  RasterSynthEffect,
  RasterInputMode,
  RasterColorStandard,
  RasterRampMode,
  RasterOscWave,
} from '../../../state/types';
import './RasterSynthNodeUI.css';

interface RasterSynthNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: RasterSynthEffect;
  rowCtx?: any;
}

export const RasterSynthNodeUI: React.FC<RasterSynthNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'sync' | 'osc' | 'color'>('sync');

  const hasVideoIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'video_in');

  const handleUpdate = (patch: Partial<RasterSynthEffect>) => {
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
    <div className="raster-synth-fader-row">
      <div className="raster-synth-label-row">
        <span className="raster-synth-label">{label}</span>
        <span className="raster-synth-val">{format(value)}</span>
      </div>
      <input
        type="range"
        className="raster-synth-range"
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

  const inputMode = effect.inputMode ?? 'auto';
  const colorStandard = effect.colorStandard ?? 'ntsc';

  return (
    <div
      className="raster-synth-node-ui"
      onPointerDown={e => {
        if (
          !(
            e.target instanceof HTMLInputElement ||
            e.target instanceof HTMLSelectElement ||
            e.target instanceof HTMLButtonElement
          )
        ) {
          e.stopPropagation();
        }
      }}
    >
      {/* Status & Sync Reset */}
      <div className="raster-synth-header-row">
        <span
          className="raster-synth-badge"
          style={{
            background: hasVideoIn ? '#0d3b52' : '#3a2c0d',
            color: hasVideoIn ? '#5ce1e6' : '#f5c518',
          }}
        >
          {hasVideoIn ? 'VIDEO IN' : 'STANDALONE'}
        </span>
        <button
          type="button"
          className="raster-synth-reset-btn"
          onClick={() => handleUpdate({ syncResetTrigger: Date.now() })}
          title="Re-lock oscillator & scanline phase"
        >
          ⟳ Sync Reset
        </button>
      </div>

      {/* Input Mode & Color Standard */}
      <div className="raster-synth-split-row">
        <div className="raster-synth-field">
          <span className="raster-synth-label">Signal Mode</span>
          <select
            className="raster-synth-select"
            value={inputMode}
            onChange={e => handleUpdate({ inputMode: e.target.value as RasterInputMode })}
          >
            <option value="auto">Auto</option>
            <option value="standalone">Standalone</option>
            <option value="fm_mod">Video FM</option>
            <option value="sync_bend">Sync Bend</option>
            <option value="colorize">Colorize</option>
            <option value="ring_mod">Ring Mod</option>
          </select>
        </div>

        <div className="raster-synth-field">
          <span className="raster-synth-label">Color System</span>
          <select
            className="raster-synth-select"
            value={colorStandard}
            onChange={e => handleUpdate({ colorStandard: e.target.value as RasterColorStandard })}
          >
            <option value="ntsc">NTSC 3.58MHz</option>
            <option value="pal">PAL 4.43MHz</option>
            <option value="rgb_matrix">RGB Matrix</option>
            <option value="monochrome">Monochrome</option>
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="raster-synth-tabs">
        <button
          type="button"
          className={`raster-synth-tab-btn ${activeTab === 'sync' ? 'active' : ''}`}
          onClick={() => setActiveTab('sync')}
        >
          SYNC
        </button>
        <button
          type="button"
          className={`raster-synth-tab-btn ${activeTab === 'osc' ? 'active' : ''}`}
          onClick={() => setActiveTab('osc')}
        >
          OSC
        </button>
        <button
          type="button"
          className={`raster-synth-tab-btn ${activeTab === 'color' ? 'active' : ''}`}
          onClick={() => setActiveTab('color')}
        >
          COLOR
        </button>
      </div>

      {/* TAB 1: SYNC & TIMING */}
      {activeTab === 'sync' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', width: '100%' }}>
          {renderSlider(
            'H-Sync Detune',
            effect.hSyncDetune ?? 0,
            0,
            -1,
            1,
            0.01,
            v => `${(v * 100).toFixed(0)}%`,
            v => handleUpdate({ hSyncDetune: v })
          )}
          {renderSlider(
            'V-Sync Hold / Roll',
            effect.vSyncDetune ?? 0,
            0,
            -1,
            1,
            0.01,
            v => `${(v * 100).toFixed(0)}%`,
            v => handleUpdate({ vSyncDetune: v })
          )}
          {renderSlider(
            'V-Blank Bar',
            effect.vBlankBar ?? 0.12,
            0.12,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ vBlankBar: v })
          )}
          {renderSlider(
            'Sync Crush',
            effect.syncCrush ?? 0,
            0,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ syncCrush: v })
          )}
          {renderSlider(
            'Line Slip',
            effect.lineSlip ?? 0,
            0,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ lineSlip: v })
          )}
          {renderSlider(
            'Audio Inject',
            effect.audioInject ?? 0.4,
            0.4,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ audioInject: v })
          )}
          <div title="Mix internal VCO voltage directly onto the composite video wire">
            {renderSlider(
              'Wire Osc Inject',
              effect.wireInject ?? 0,
              0,
              0,
              1,
              0.01,
              v => `${Math.round(v * 100)}%`,
              v => handleUpdate({ wireInject: v })
            )}
          </div>
          <label className="raster-synth-check-row">
            <input
              type="checkbox"
              checked={effect.phaseLock !== false}
              onChange={e => handleUpdate({ phaseLock: e.target.checked })}
            />
            <span>Phase-Lock to 60Hz Frame Sync</span>
          </label>
        </div>
      )}

      {/* TAB 2: RAMP & DUAL VCOs */}
      {activeTab === 'osc' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', width: '100%' }}>
          <div className="raster-synth-field">
            <span className="raster-synth-label">Ramp Core</span>
            <select
              className="raster-synth-select"
              value={effect.rampMode ?? 'h_v'}
              onChange={e => handleUpdate({ rampMode: e.target.value as RasterRampMode })}
            >
              <option value="h_v">H / V Linear Ramps</option>
              <option value="radial">Radial / Polar</option>
              <option value="diamond">Diamond / Chebyshev</option>
              <option value="parabolic">Parabolic Key Curve</option>
              <option value="bars">Stepped Test Bars</option>
            </select>
          </div>

          <div className="raster-synth-split-row">
            <div className="raster-synth-field">
              <span className="raster-synth-label">Osc A Wave</span>
              <select
                className="raster-synth-select"
                value={effect.oscAWave ?? 'sine'}
                onChange={e => handleUpdate({ oscAWave: e.target.value as RasterOscWave })}
              >
                <option value="sine">Sine</option>
                <option value="tri">Triangle</option>
                <option value="saw">Saw</option>
                <option value="square">Square</option>
                <option value="staircase">Staircase</option>
              </select>
            </div>
            <div className="raster-synth-field">
              <span className="raster-synth-label">Osc B Wave</span>
              <select
                className="raster-synth-select"
                value={effect.oscBWave ?? 'tri'}
                onChange={e => handleUpdate({ oscBWave: e.target.value as RasterOscWave })}
              >
                <option value="sine">Sine</option>
                <option value="tri">Triangle</option>
                <option value="saw">Saw</option>
                <option value="square">Square</option>
                <option value="staircase">Staircase</option>
              </select>
            </div>
          </div>

          {renderSlider(
            'Osc A Freq',
            effect.oscAFreq ?? 4.0,
            4.0,
            0.25,
            48,
            0.25,
            v => `${v.toFixed(2)}×`,
            v => handleUpdate({ oscAFreq: v })
          )}
          {renderSlider(
            'Osc A Angle',
            effect.oscAAngle ?? 0,
            0,
            0,
            360,
            1,
            v => `${Math.round(v)}°`,
            v => handleUpdate({ oscAAngle: v })
          )}
          {renderSlider(
            'Osc A Drift',
            effect.oscASpeed ?? 0.35,
            0.35,
            -4,
            4,
            0.05,
            v => `${v.toFixed(2)}`,
            v => handleUpdate({ oscASpeed: v })
          )}
          {renderSlider(
            'Osc B Freq',
            effect.oscBFreq ?? 3.0,
            3.0,
            0.25,
            48,
            0.25,
            v => `${v.toFixed(2)}×`,
            v => handleUpdate({ oscBFreq: v })
          )}
          {renderSlider(
            'Osc B Angle',
            effect.oscBAngle ?? 90,
            90,
            0,
            360,
            1,
            v => `${Math.round(v)}°`,
            v => handleUpdate({ oscBAngle: v })
          )}
          {renderSlider(
            'Osc B Drift',
            effect.oscBSpeed ?? -0.2,
            -0.2,
            -4,
            4,
            0.05,
            v => `${v.toFixed(2)}`,
            v => handleUpdate({ oscBSpeed: v })
          )}
          {renderSlider(
            'Cross-FM Depth',
            effect.fmAmount ?? 0.45,
            0.45,
            0,
            2,
            0.02,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ fmAmount: v })
          )}
          {renderSlider(
            'Osc A/B Mix',
            effect.oscMix ?? 0.5,
            0.5,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ oscMix: v })
          )}
          {renderSlider(
            'Comparator Key',
            effect.comparatorThresh ?? 0,
            0,
            0,
            1,
            0.01,
            v => (v <= 0.005 ? 'OFF' : `${Math.round(v * 100)}%`),
            v => handleUpdate({ comparatorThresh: v })
          )}
          {(effect.comparatorThresh ?? 0) > 0.005 &&
            renderSlider(
              'Comparator Knee',
              effect.comparatorSoftness ?? 0.08,
              0.08,
              0.01,
              0.5,
              0.01,
              v => `${v.toFixed(2)}`,
              v => handleUpdate({ comparatorSoftness: v })
            )}
        </div>
      )}

      {/* TAB 3: WAVEFOLDER & SUBCARRIER */}
      {activeTab === 'color' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', width: '100%' }}>
          {renderSlider(
            'Wavefold Gain',
            effect.wavefold ?? 0.6,
            0.6,
            0,
            3,
            0.02,
            v => `${v.toFixed(2)}×`,
            v => handleUpdate({ wavefold: v })
          )}
          {renderSlider(
            'Fold Symmetry',
            effect.wavefoldSymmetry ?? 0,
            0,
            -1,
            1,
            0.01,
            v => `${v.toFixed(2)}`,
            v => handleUpdate({ wavefoldSymmetry: v })
          )}
          {renderSlider(
            'Subcarrier Freq',
            effect.subcarrierFreq ?? 64,
            64,
            16,
            180,
            1,
            v => `${Math.round(v)}`,
            v => handleUpdate({ subcarrierFreq: v })
          )}
          {renderSlider(
            'Burst Phase',
            effect.colorburstPhase ?? 0,
            0,
            -180,
            180,
            1,
            v => `${Math.round(v)}°`,
            v => handleUpdate({ colorburstPhase: v })
          )}
          {renderSlider(
            'Burst Drift',
            effect.colorburstDrift ?? 0.15,
            0.15,
            -2,
            2,
            0.02,
            v => `${v.toFixed(2)}`,
            v => handleUpdate({ colorburstDrift: v })
          )}
          <div title="Detune receiver chroma oscillator vs encoder subcarrier">
            {renderSlider(
              'Carrier Detune',
              effect.carrierDetune ?? 0,
              0,
              -1,
              1,
              0.01,
              v => `${(v * 100).toFixed(0)}%`,
              v => handleUpdate({ carrierDetune: v })
            )}
          </div>
          {renderSlider(
            'Cross-Color / Crawl',
            effect.crossColor ?? 0.35,
            0.35,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ crossColor: v })
          )}
          {renderSlider(
            'Chroma Bandwidth',
            effect.chromaBandwidth ?? 0.65,
            0.65,
            0.05,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ chromaBandwidth: v })
          )}
          {renderSlider(
            'Saturation',
            effect.saturation ?? 1.2,
            1.2,
            0,
            2.5,
            0.02,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ saturation: v })
          )}
        </div>
      )}
    </div>
  );
};
