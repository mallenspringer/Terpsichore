import React, { useState, useRef } from 'react';
import { useEngineStore } from '../../../state/store';
import { TubeYokeEffect, TubeYokeMode } from '../../../state/types';
import './TubeYokeNodeUI.css';

interface TubeYokeNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: TubeYokeEffect;
  rowCtx?: any;
}

export const TubeYokeNodeUI: React.FC<TubeYokeNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'yoke' | 'rutt' | 'magnets'>('yoke');
  const padRef = useRef<HTMLDivElement>(null);

  const hasVideoIn = edges.some(e => e.toNodeId === nodeId && e.toPort === 'video_in');

  const handleUpdate = (patch: Partial<TubeYokeEffect>) => {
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
    <div className="tube-yoke-fader-row">
      <div className="tube-yoke-label-row">
        <span className="tube-yoke-label">{label}</span>
        <span className="tube-yoke-val">{format(value)}</span>
      </div>
      <input
        type="range"
        className="tube-yoke-range"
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

  const m1Enabled = effect.magnet1Enabled !== false;
  const m1X = effect.magnet1X ?? 0.5;
  const m1Y = effect.magnet1Y ?? 0.5;
  const m1Str = effect.magnet1Strength ?? 0.0;
  const m1Rad = effect.magnet1Radius ?? 0.35;

  const m2Enabled = Boolean(effect.magnet2Enabled);
  const m2X = effect.magnet2X ?? 0.72;
  const m2Y = effect.magnet2Y ?? 0.38;
  const m2Str = effect.magnet2Strength ?? 0.0;
  const m2Rad = effect.magnet2Radius ?? 0.3;

  const startMagnetDrag = (magnetIdx: 1 | 2, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const pad = padRef.current;
    if (!pad) return;

    const updateFromClient = (clientX: number, clientY: number) => {
      const rect = pad.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      if (magnetIdx === 1) {
        handleUpdate({ magnet1X: nx, magnet1Y: ny, magnet1Enabled: true });
      } else {
        handleUpdate({ magnet2X: nx, magnet2Y: ny, magnet2Enabled: true });
      }
    };

    updateFromClient(e.clientX, e.clientY);

    const onMove = (me: PointerEvent) => updateFromClient(me.clientX, me.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handlePadPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));

    // Drag whichever enabled magnet is closer (defaulting to Magnet 1)
    const d1 = Math.hypot(nx - m1X, ny - m1Y);
    const d2 = m2Enabled ? Math.hypot(nx - m2X, ny - m2Y) : Infinity;
    startMagnetDrag(d2 < d1 ? 2 : 1, e);
  };

  const poleColor = (str: number) => (str >= 0 ? '#e63946' : '#3a86ff');

  return (
    <div
      className="tube-yoke-node-ui"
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
      {/* Status & Degauss Trigger */}
      <div className="tube-yoke-header-row">
        <span
          className="tube-yoke-badge"
          style={{
            background: hasVideoIn ? '#0d3b52' : '#3a2c0d',
            color: hasVideoIn ? '#5ce1e6' : '#f5c518',
          }}
        >
          {hasVideoIn ? 'VIDEO IN' : 'STANDALONE'}
        </span>
        <button
          type="button"
          className="tube-yoke-degauss-btn"
          onClick={() => handleUpdate({ degaussTrigger: Date.now() })}
          title="Fire CRT degauss coil shockwave"
        >
          ⚡ Degauss
        </button>
      </div>

      {/* Beam Mode Selector */}
      <div className="tube-yoke-field">
        <span className="tube-yoke-label">Beam Mode</span>
        <select
          className="tube-yoke-select"
          value={effect.mode ?? 'yoke_raster'}
          onChange={e => handleUpdate({ mode: e.target.value as TubeYokeMode })}
        >
          <option value="yoke_raster">CRT Yoke &amp; Magnets</option>
          <option value="rutt_etra">Rutt-Etra 3D Scan</option>
          <option value="lissajous">X-Y Lissajous Beam</option>
        </select>
      </div>

      {/* Tabs */}
      <div className="tube-yoke-tabs">
        <button
          type="button"
          className={`tube-yoke-tab-btn ${activeTab === 'yoke' ? 'active' : ''}`}
          onClick={() => setActiveTab('yoke')}
        >
          YOKE
        </button>
        <button
          type="button"
          className={`tube-yoke-tab-btn ${activeTab === 'rutt' ? 'active' : ''}`}
          onClick={() => setActiveTab('rutt')}
        >
          RUTT-ETRA
        </button>
        <button
          type="button"
          className={`tube-yoke-tab-btn ${activeTab === 'magnets' ? 'active' : ''}`}
          onClick={() => setActiveTab('magnets')}
        >
          MAGNETS
        </button>
      </div>

      {/* TAB 1: YOKE COILS & COLLAPSE */}
      {activeTab === 'yoke' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', width: '100%' }}>
          {renderSlider(
            'H-Size / Collapse',
            effect.yokeHSize ?? 1.0,
            1.0,
            0.02,
            1.8,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ yokeHSize: v })
          )}
          {renderSlider(
            'V-Size / Collapse',
            effect.yokeVSize ?? 1.0,
            1.0,
            0.02,
            1.8,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ yokeVSize: v })
          )}
          {renderSlider(
            'Yoke Rotate',
            effect.yokeRotate ?? 0,
            0,
            -180,
            180,
            1,
            v => `${Math.round(v)}°`,
            v => handleUpdate({ yokeRotate: v })
          )}
          {renderSlider(
            'Keystone',
            effect.keystone ?? 0,
            0,
            -1,
            1,
            0.01,
            v => `${(v * 100).toFixed(0)}%`,
            v => handleUpdate({ keystone: v })
          )}
          {renderSlider(
            'Pincushion',
            effect.pincushion ?? 0,
            0,
            -1,
            1,
            0.01,
            v => `${(v * 100).toFixed(0)}%`,
            v => handleUpdate({ pincushion: v })
          )}
          {renderSlider(
            'Coil Crosstalk',
            effect.coilCrosstalk ?? 0,
            0,
            -1,
            1,
            0.01,
            v => `${(v * 100).toFixed(0)}%`,
            v => handleUpdate({ coilCrosstalk: v })
          )}
          {renderSlider(
            'Audio → H Coil',
            effect.audioYokeH ?? 0.35,
            0.35,
            -1.5,
            1.5,
            0.02,
            v => `${(v * 100).toFixed(0)}%`,
            v => handleUpdate({ audioYokeH: v })
          )}
          {renderSlider(
            'Audio → V Coil',
            effect.audioYokeV ?? 0.35,
            0.35,
            -1.5,
            1.5,
            0.02,
            v => `${(v * 100).toFixed(0)}%`,
            v => handleUpdate({ audioYokeV: v })
          )}
          {renderSlider(
            'RGB Convergence',
            effect.convergence ?? 0.15,
            0.15,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ convergence: v })
          )}
        </div>
      )}

      {/* TAB 2: RUTT-ETRA 3D SCAN */}
      {activeTab === 'rutt' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', width: '100%' }}>
          {renderSlider(
            'Z-Depth',
            effect.ruttDepth ?? 0.55,
            0.55,
            -2,
            2,
            0.02,
            v => `${v.toFixed(2)}`,
            v => handleUpdate({ ruttDepth: v })
          )}
          {renderSlider(
            'Scanlines',
            effect.scanlineCount ?? 96,
            96,
            24,
            200,
            2,
            v => `${Math.round(v)}`,
            v => handleUpdate({ scanlineCount: v })
          )}
          {renderSlider(
            'Beam Width',
            effect.beamThickness ?? 1.0,
            1.0,
            0.3,
            4.0,
            0.05,
            v => `${v.toFixed(2)}px`,
            v => handleUpdate({ beamThickness: v })
          )}
          {renderSlider(
            'Beam Intensity',
            effect.beamIntensity ?? 1.35,
            1.35,
            0.3,
            3.0,
            0.05,
            v => `${v.toFixed(2)}×`,
            v => handleUpdate({ beamIntensity: v })
          )}
          {renderSlider(
            'Pitch (X Tilt)',
            effect.pitch ?? 28,
            28,
            -75,
            75,
            1,
            v => `${Math.round(v)}°`,
            v => handleUpdate({ pitch: v })
          )}
          {renderSlider(
            'Yaw (Y Pan)',
            effect.yaw ?? -12,
            -12,
            -75,
            75,
            1,
            v => `${Math.round(v)}°`,
            v => handleUpdate({ yaw: v })
          )}
          {renderSlider(
            'Roll (Z)',
            effect.roll ?? 0,
            0,
            -180,
            180,
            1,
            v => `${Math.round(v)}°`,
            v => handleUpdate({ roll: v })
          )}
          {renderSlider(
            '3D Zoom',
            effect.zoom ?? 1.0,
            1.0,
            0.4,
            2.2,
            0.02,
            v => `${v.toFixed(2)}×`,
            v => handleUpdate({ zoom: v })
          )}
          <label className="tube-yoke-check-row">
            <input
              type="checkbox"
              checked={Boolean(effect.verticalLines)}
              onChange={e => handleUpdate({ verticalLines: e.target.checked })}
            />
            <span>Cross-Mesh (Vertical Scanlines)</span>
          </label>
        </div>
      )}

      {/* TAB 3: MAGNETIC DIPOLES & PURITY */}
      {activeTab === 'magnets' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
          <div
            ref={padRef}
            className="tube-yoke-magnet-pad nodrag"
            onPointerDown={handlePadPointerDown}
            title="Drag magnets directly on the CRT glass (Red = North, Blue = South)"
          >
            <div className="tube-yoke-magnet-grid" />
            {m1Enabled && (
              <>
                <div
                  className="tube-yoke-magnet-ring"
                  style={{
                    left: `${m1X * 100}%`,
                    top: `${m1Y * 100}%`,
                    width: `${m1Rad * 140}%`,
                    height: `${m1Rad * 186}%`,
                    borderColor: poleColor(m1Str),
                    opacity: Math.min(0.9, 0.25 + Math.abs(m1Str) * 0.35),
                  }}
                />
                <div
                  className="tube-yoke-magnet-handle"
                  style={{
                    left: `${m1X * 100}%`,
                    top: `${m1Y * 100}%`,
                    background: poleColor(m1Str),
                  }}
                  onPointerDown={e => startMagnetDrag(1, e)}
                >
                  1
                </div>
              </>
            )}
            {m2Enabled && (
              <>
                <div
                  className="tube-yoke-magnet-ring"
                  style={{
                    left: `${m2X * 100}%`,
                    top: `${m2Y * 100}%`,
                    width: `${m2Rad * 140}%`,
                    height: `${m2Rad * 186}%`,
                    borderColor: poleColor(m2Str),
                    opacity: Math.min(0.9, 0.25 + Math.abs(m2Str) * 0.35),
                  }}
                />
                <div
                  className="tube-yoke-magnet-handle"
                  style={{
                    left: `${m2X * 100}%`,
                    top: `${m2Y * 100}%`,
                    background: poleColor(m2Str),
                  }}
                  onPointerDown={e => startMagnetDrag(2, e)}
                >
                  2
                </div>
              </>
            )}
          </div>

          {/* Magnet 1 */}
          <div className="tube-yoke-magnet-card">
            <label className="tube-yoke-check-row">
              <input
                type="checkbox"
                checked={m1Enabled}
                onChange={e => handleUpdate({ magnet1Enabled: e.target.checked })}
              />
              <span>Magnet 1 ({m1Str >= 0 ? 'N+' : 'S-'})</span>
            </label>
            {m1Enabled && (
              <>
                {renderSlider(
                  'Strength',
                  m1Str,
                  0.0,
                  -2,
                  2,
                  0.02,
                  v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`,
                  v => handleUpdate({ magnet1Strength: v })
                )}
                {renderSlider(
                  'Field Radius',
                  m1Rad,
                  0.35,
                  0.08,
                  0.85,
                  0.01,
                  v => `${Math.round(v * 100)}%`,
                  v => handleUpdate({ magnet1Radius: v })
                )}
              </>
            )}
          </div>

          {/* Magnet 2 */}
          <div className="tube-yoke-magnet-card">
            <label className="tube-yoke-check-row">
              <input
                type="checkbox"
                checked={m2Enabled}
                onChange={e => handleUpdate({ magnet2Enabled: e.target.checked })}
              />
              <span>Magnet 2 ({m2Str >= 0 ? 'N+' : 'S-'})</span>
            </label>
            {m2Enabled && (
              <>
                {renderSlider(
                  'Strength',
                  m2Str,
                  0.0,
                  -2,
                  2,
                  0.02,
                  v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`,
                  v => handleUpdate({ magnet2Strength: v })
                )}
                {renderSlider(
                  'Field Radius',
                  m2Rad,
                  0.3,
                  0.08,
                  0.85,
                  0.01,
                  v => `${Math.round(v * 100)}%`,
                  v => handleUpdate({ magnet2Radius: v })
                )}
              </>
            )}
          </div>

          {renderSlider(
            'Purity Mislanding',
            effect.purityShift ?? 1.0,
            1.0,
            0,
            2,
            0.02,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ purityShift: v })
          )}
          {renderSlider(
            'Degauss Strength',
            effect.degaussStrength ?? 0.85,
            0.85,
            0,
            2,
            0.02,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ degaussStrength: v })
          )}
        </div>
      )}
    </div>
  );
};
