import React, { useState } from 'react';
import { useEngineStore } from '../../../state/store';
import { CircuitBendEffect } from '../../../state/types';
import './CircuitBendNodeUI.css';

interface CircuitBendNodeUIProps {
  layerId: string;
  nodeId: string;
  effect: CircuitBendEffect;
  rowCtx?: any;
}

export const CircuitBendNodeUI: React.FC<CircuitBendNodeUIProps> = ({
  layerId,
  nodeId,
  effect,
}) => {
  const updateEffect = useEngineStore(s => s.updateEffect);
  const edges = useEngineStore(s => s.layers[layerId]?.graph?.edges ?? []);
  const [activeTab, setActiveTab] = useState<'mix' | 'switches'>('mix');

  const hasA = edges.some(e => e.toNodeId === nodeId && e.toPort === 'a_in');
  const hasB = edges.some(e => e.toNodeId === nodeId && e.toPort === 'b_in');

  const handleUpdate = (patch: Partial<CircuitBendEffect>) => {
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
    <div className="circuit-bend-fader-row">
      <div className="circuit-bend-label-row">
        <span className="circuit-bend-label">{label}</span>
        <span className="circuit-bend-val">{format(value)}</span>
      </div>
      <input
        type="range"
        className="circuit-bend-range"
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

  const toggleSwitch = (key: keyof CircuitBendEffect, label: string) => {
    const active = Boolean(effect[key]);
    return (
      <button
        type="button"
        className={`circuit-bend-switch-btn ${active ? 'on' : ''}`}
        onClick={() => handleUpdate({ [key]: !active } as any)}
      >
        <span>{label}</span>
        <span className="circuit-bend-led" />
      </button>
    );
  };

  return (
    <div
      className="circuit-bend-node-ui"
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
      {/* Header Badge & Bend Burst */}
      <div className="circuit-bend-header-row">
        <span
          className="circuit-bend-badge"
          style={{
            background: hasA && hasB ? '#422014' : '#262626',
            color: hasA && hasB ? '#ff9d66' : '#aaa',
          }}
        >
          {hasA && hasB ? 'DIRTY MIX A+B' : 'SINGLE BUS'}
        </span>
        <button
          type="button"
          className="circuit-bend-burst-btn"
          onClick={() => handleUpdate({ bendBurstTrigger: Date.now() })}
          title="Fire momentary voltage short / sync tear burst"
        >
          ⚡ Bend Burst
        </button>
      </div>

      {/* Tabs */}
      <div className="circuit-bend-tabs">
        <button
          type="button"
          className={`circuit-bend-tab-btn ${activeTab === 'mix' ? 'active' : ''}`}
          onClick={() => setActiveTab('mix')}
        >
          MIX &amp; DRIVE
        </button>
        <button
          type="button"
          className={`circuit-bend-tab-btn ${activeTab === 'switches' ? 'active' : ''}`}
          onClick={() => setActiveTab('switches')}
        >
          BEND SWITCHES
        </button>
      </div>

      {/* TAB 1: DIRTY MIX & ENHANCER DRIVE */}
      {activeTab === 'mix' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', width: '100%' }}>
          {renderSlider(
            'Dirty Mix (A ↔ B)',
            effect.dirtyMix ?? 0.5,
            0.5,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ dirtyMix: v })
          )}
          {renderSlider(
            'Sync Fight',
            effect.syncFight ?? 0.55,
            0.55,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ syncFight: v })
          )}
          {renderSlider(
            'Ch-B Drift Roll',
            effect.bDriftSpeed ?? 0.35,
            0.35,
            -2,
            2,
            0.02,
            v => `${v.toFixed(2)}`,
            v => handleUpdate({ bDriftSpeed: v })
          )}
          {renderSlider(
            'Diode Clip',
            effect.diodeClip ?? 0.35,
            0.35,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ diodeClip: v })
          )}
          {renderSlider(
            'Voltage Starve',
            effect.voltageStarve ?? 0,
            0,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ voltageStarve: v })
          )}
          {renderSlider(
            'Enhancer Overdrive',
            effect.enhancerGain ?? 0.25,
            0.25,
            0,
            2,
            0.02,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ enhancerGain: v })
          )}
          {renderSlider(
            'Comet Smear',
            effect.cometSmear ?? 0.15,
            0.15,
            0,
            1,
            0.01,
            v => `${Math.round(v * 100)}%`,
            v => handleUpdate({ cometSmear: v })
          )}
        </div>
      )}

      {/* TAB 2: HARDWARE BEND SWITCHES */}
      {activeTab === 'switches' && (
        <div className="circuit-bend-switches">
          {toggleSwitch('bendSyncStarve', 'SYNC STARVE')}
          {toggleSwitch('bendDcClamp', 'DC CLAMP BREAK')}
          {toggleSwitch('bendChromaKill', 'CHROMA KILL')}
          {toggleSwitch('bendLumaInvert', 'LUMA INVERT')}
          {toggleSwitch('bendBusShort', 'BUS SHORT')}
        </div>
      )}
    </div>
  );
};
