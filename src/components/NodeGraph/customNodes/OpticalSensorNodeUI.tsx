import React, { useState, useEffect } from 'react';
import { useEngineStore } from '../../../state/store';
import { OpticalSensorEffect } from '../../../state/types';
import { SensorEngine } from '../../../sensor/SensorEngine';

interface OpticalSensorNodeUIProps {
  nodeId: string;
  layerId: string;
  effect: OpticalSensorEffect;
  rowCtx?: any;
}

export function OpticalSensorNodeUI({
  nodeId,
  layerId,
  effect
}: OpticalSensorNodeUIProps) {
  const sensorSystem = useEngineStore(s => s.sensorSystem);
  const updateEffect = useEngineStore(s => s.updateEffect);
  const updateSensorZone = useEngineStore(s => s.updateSensorZone);
  const sensors = sensorSystem?.sensors || [];

  // Local tick state for 30-60fps UI meter updates
  const [, setTick] = useState(0);

  useEffect(() => {
    return SensorEngine.getInstance().subscribe(() => {
      setTick(t => (t + 1) % 1000);
    });
  }, []);

  const selectedSensor = sensors.find(s => s.id === effect.sensorId);
  const signals = effect.sensorId ? SensorEngine.getInstance().getSensorSignals(effect.sensorId) : undefined;

  const isProximity = selectedSensor?.type === 'proximity';
  const motion = Math.min(1.0, (signals?.motion ?? 0) * (effect.gain ?? 1.0));
  const proximity = Math.min(1.0, (signals?.proximity ?? 0) * (effect.gain ?? 1.0));
  const velocity = Math.max(-1.0, Math.min(1.0, (signals?.velocity ?? 0) * (effect.gain ?? 1.0)));
  const isGate = (signals?.gate ?? 0) > 0;
  const isTrig = (signals?.trig ?? 0) > 0;
  const threshTrigs = signals?.thresholdTrigs || [0, 0, 0, 0];
  const proxThresholds = (selectedSensor?.proximityThresholds || []).slice(0, 4);
  const velFloor = selectedSensor?.velocityFloor ?? 0.05;
  const velCeil = selectedSensor?.velocityCeiling ?? 1.0;

  const handleOpenConfig = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent('terp_open_sensor_modal'));
  };

  return (
    <div
      style={{
        padding: '8px 10px',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        userSelect: 'none',
        fontSize: 11,
        color: '#cbd5e1'
      }}
      onPointerDown={e => e.stopPropagation()}
    >
      {/* Sensor Channel Selector */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <select
          value={effect.sensorId || ''}
          onChange={e => updateEffect(layerId, nodeId, { sensorId: e.target.value } as any)}
          style={{
            flex: 1,
            background: '#151922',
            border: '1px solid #334155',
            color: '#f8fafc',
            borderRadius: 3,
            padding: '3px 6px',
            fontSize: 11,
            outline: 'none',
            cursor: 'pointer'
          }}
        >
          <option value="">(Select Sensor Channel)</option>
          {sensors.map(s => (
            <option key={s.id} value={s.id}>
              {s.type === 'line' ? '─' : s.type === 'circle' ? '○' : s.type === 'proximity' ? '↕' : '▭'} {s.name} ({s.type === 'proximity' ? 'Prox' : s.algorithm === 'chrominance' ? 'RGB' : 'Motion'})
            </option>
          ))}
        </select>

        <button
          onClick={handleOpenConfig}
          title="Open Sensor Zones Setup"
          style={{
            background: '#1e293b',
            border: '1px solid #00e5ff66',
            color: '#00e5ff',
            borderRadius: 3,
            padding: '3px 8px',
            cursor: 'pointer',
            fontSize: 10,
            fontWeight: 700
          }}
        >
          🎯 EDIT
        </button>
      </div>

      {/* Live Activity / Proximity Meter */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 10, color: '#94a3b8', width: 44 }}>{isProximity ? 'Prox CV' : 'Activity'}</span>
        <div
          style={{
            flex: 1,
            height: 6,
            background: '#090d14',
            borderRadius: 3,
            overflow: 'hidden',
            border: '1px solid #1e293b'
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${Math.round((isProximity ? proximity : motion) * 100)}%`,
              background: selectedSensor?.color || '#00e5ff',
              transition: 'width 0.04s linear'
            }}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <div
            title="Gate Out"
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: isGate ? '#00ff66' : '#222',
              boxShadow: isGate ? '0 0 6px #00ff66' : 'none',
              border: '1px solid rgba(255,255,255,0.2)'
            }}
          />
          <div
            title="Trigger Out"
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: isTrig ? '#ffaa00' : '#222',
              boxShadow: isTrig ? '0 0 6px #ffaa00' : 'none',
              border: '1px solid rgba(255,255,255,0.2)'
            }}
          />
        </div>
      </div>

      {/* Live Bipolar Velocity Meter & Dynamic Threshold LEDs for Proximity */}
      {isProximity && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 10, color: '#94a3b8', width: 44 }}>Vel CV</span>
            <div
              style={{
                flex: 1,
                height: 6,
                background: '#090d14',
                borderRadius: 3,
                overflow: 'hidden',
                border: '1px solid #1e293b',
                position: 'relative'
              }}
            >
              {/* Center zero tick */}
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: 0,
                  bottom: 0,
                  width: 1,
                  background: '#334155'
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: velocity >= 0 ? '50%' : `${50 + velocity * 50}%`,
                  width: `${Math.abs(velocity) * 50}%`,
                  background: velocity >= 0 ? '#f43f5e' : '#38bdf8',
                  transition: 'left 0.04s linear, width 0.04s linear'
                }}
              />
            </div>
            <span style={{ fontSize: 9, fontFamily: 'monospace', color: velocity > 0.01 ? '#f43f5e' : velocity < -0.01 ? '#38bdf8' : '#64748b', width: 32, textAlign: 'right' }}>
              {velocity >= 0 ? '+' : ''}{velocity.toFixed(2)}
            </span>
          </div>

          {proxThresholds.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 10, color: '#94a3b8', width: 44 }}>Lines</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}>
                {proxThresholds.map((line, idx) => {
                  const active = (threshTrigs[idx] ?? 0) > 0;
                  return (
                    <div
                      key={line.id}
                      title={`${line.name || `T${idx + 1}`} (${line.direction})`}
                      style={{ display: 'flex', alignItems: 'center', gap: 3 }}
                    >
                      <div
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: active ? '#ffaa00' : '#222',
                          boxShadow: active ? '0 0 6px #ffaa00' : 'none',
                          border: '1px solid rgba(255,255,255,0.25)'
                        }}
                      />
                      <span style={{ fontSize: 9, fontFamily: 'monospace', color: '#94a3b8' }}>
                        {line.name || `T${idx + 1}`}
                      </span>
                    </div>
                  );
                })}
                <span style={{ marginLeft: 'auto', fontSize: 9, fontFamily: 'monospace', color: '#00e5ff' }}>
                  {Math.round(proximity * 100)}%
                </span>
              </div>
            </div>
          )}
        </>
      )}

      {/* Live Chrominance Swatch if selected sensor is chrominance */}
      {selectedSensor?.algorithm === 'chrominance' && signals && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 10, color: '#94a3b8', width: 44 }}>Color</span>
          <div
            style={{
              width: 20,
              height: 14,
              borderRadius: 3,
              background: `rgb(${Math.round(signals.r * 255)}, ${Math.round(signals.g * 255)}, ${Math.round(signals.b * 255)})`,
              border: '1px solid rgba(255,255,255,0.3)'
            }}
          />
          <span style={{ fontSize: 9, fontFamily: 'monospace', color: '#cbd5e1' }}>
            H:{Math.round(signals.hue * 360)}° S:{Math.round(signals.sat * 100)}% L:{Math.round(signals.luma * 100)}%
          </span>
        </div>
      )}

      {/* Gain Fine-tune */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 10, color: '#94a3b8', width: 44 }}>Gain</span>
        <input
          type="range"
          min="0.1"
          max="2.0"
          step="0.05"
          value={effect.gain ?? 1.0}
          onChange={e => updateEffect(layerId, nodeId, { gain: parseFloat(e.target.value) } as any)}
          style={{ flex: 1, height: 4, accentColor: '#00e5ff', cursor: 'pointer' }}
        />
        <span style={{ fontSize: 10, width: 28, textAlign: 'right', fontFamily: 'monospace' }}>
          {(effect.gain ?? 1.0).toFixed(1)}x
        </span>
      </div>

      {/* Dynamic Controls: Velocity Floor/Ceil for Proximity vs Threshold for Motion/Color */}
      {isProximity && selectedSensor ? (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 10, color: '#94a3b8', width: 44 }} title="Minimum speed deadzone (corridor lengths / sec)">V-Floor</span>
            <input
              type="range"
              min="0.0"
              max="0.5"
              step="0.01"
              value={velFloor}
              onChange={e => {
                const nextFloor = parseFloat(e.target.value);
                updateSensorZone(selectedSensor.id, {
                  velocityFloor: nextFloor,
                  velocityCeiling: Math.max(velCeil, nextFloor + 0.05)
                });
              }}
              style={{ flex: 1, height: 4, accentColor: '#38bdf8', cursor: 'pointer' }}
            />
            <span style={{ fontSize: 10, width: 28, textAlign: 'right', fontFamily: 'monospace' }}>
              {velFloor.toFixed(2)}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 10, color: '#94a3b8', width: 44 }} title="Speed mapped to full-scale ±1.0 CV (corridor lengths / sec)">V-Ceil</span>
            <input
              type="range"
              min="0.15"
              max="3.0"
              step="0.05"
              value={velCeil}
              onChange={e => {
                const nextCeil = parseFloat(e.target.value);
                updateSensorZone(selectedSensor.id, {
                  velocityCeiling: nextCeil,
                  velocityFloor: Math.min(velFloor, Math.max(0, nextCeil - 0.05))
                });
              }}
              style={{ flex: 1, height: 4, accentColor: '#f43f5e', cursor: 'pointer' }}
            />
            <span style={{ fontSize: 10, width: 28, textAlign: 'right', fontFamily: 'monospace' }}>
              {velCeil.toFixed(2)}
            </span>
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 10, color: '#94a3b8', width: 44 }}>Thresh</span>
          <input
            type="range"
            min="0.05"
            max="0.95"
            step="0.05"
            value={effect.threshold ?? 0.3}
            onChange={e => updateEffect(layerId, nodeId, { threshold: parseFloat(e.target.value) } as any)}
            style={{ flex: 1, height: 4, accentColor: '#00e5ff', cursor: 'pointer' }}
          />
          <span style={{ fontSize: 10, width: 28, textAlign: 'right', fontFamily: 'monospace' }}>
            {Math.round((effect.threshold ?? 0.3) * 100)}%
          </span>
        </div>
      )}
    </div>
  );
}

