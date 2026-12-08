import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEngineStore } from '../../state/store';
import {
  makeAlphaOverrideKey,
  makeParamOverrideKey,
  useTimelineStore,
} from '../../state/timelineStore';
import { evaluateLayerVisibility } from '../../utils/layerCulling';
import {
  discoverAutomatableParams,
  formatBeats,
  formatTimecode,
} from '../../utils/timelineEngine';
import { DecodedWaveform, extractAudioWaveform } from '../../utils/audioWaveform';
import { AutomationLaneSvg } from './AutomationLaneSvg';
import './TimelineWorkspace.css';

interface TimelineWorkspaceProps {
  activeLayerId: string | null;
  onSelectLayer: (id: string) => void;
}

export function TimelineWorkspace({ activeLayerId, onSelectLayer }: TimelineWorkspaceProps) {
  const layers = useEngineStore(s => s.layers);
  const layerOrder = useEngineStore(s => s.layerOrder);
  const interLayerEdges = useEngineStore(s => s.interLayerEdges);

  const playheadSec = useTimelineStore(s => s.playheadSec);
  const durationSec = useTimelineStore(s => s.durationSec);
  const isPlaying = useTimelineStore(s => s.isPlaying);
  const isWaitingAtHold = useTimelineStore(s => s.isWaitingAtHold);
  const rulerMode = useTimelineStore(s => s.rulerMode);
  const bpm = useTimelineStore(s => s.bpm);
  const automationMode = useTimelineStore(s => s.automationMode);
  const zoomPxPerSec = useTimelineStore(s => s.zoomPxPerSec);
  const referenceAudioLayerId = useTimelineStore(s => s.referenceAudioLayerId);
  const lanes = useTimelineStore(s => s.lanes);
  const clips = useTimelineStore(s => s.clips);
  const holdMarkers = useTimelineStore(s => s.holdMarkers);
  const liveOverrides = useTimelineStore(s => s.liveOverrides);

  const play = useTimelineStore(s => s.play);
  const pause = useTimelineStore(s => s.pause);
  const stop = useTimelineStore(s => s.stop);
  const seek = useTimelineStore(s => s.seek);
  const continueFromHold = useTimelineStore(s => s.continueFromHold);
  const setDurationSec = useTimelineStore(s => s.setDurationSec);
  const setRulerMode = useTimelineStore(s => s.setRulerMode);
  const setBpm = useTimelineStore(s => s.setBpm);
  const setAutomationMode = useTimelineStore(s => s.setAutomationMode);
  const setZoomPxPerSec = useTimelineStore(s => s.setZoomPxPerSec);
  const setReferenceAudioLayerId = useTimelineStore(s => s.setReferenceAudioLayerId);
  const addHoldMarker = useTimelineStore(s => s.addHoldMarker);
  const removeHoldMarker = useTimelineStore(s => s.removeHoldMarker);
  const toggleHoldMarker = useTimelineStore(s => s.toggleHoldMarker);
  const addClip = useTimelineStore(s => s.addClip);
  const removeClip = useTimelineStore(s => s.removeClip);
  const ensureAlphaLane = useTimelineStore(s => s.ensureAlphaLane);
  const addParamLane = useTimelineStore(s => s.addParamLane);
  const removeLane = useTimelineStore(s => s.removeLane);
  const toggleLaneEnabled = useTimelineStore(s => s.toggleLaneEnabled);
  const upsertKeyframe = useTimelineStore(s => s.upsertKeyframe);
  const updateKeyframe = useTimelineStore(s => s.updateKeyframe);
  const removeKeyframe = useTimelineStore(s => s.removeKeyframe);
  const clearLiveOverrides = useTimelineStore(s => s.clearLiveOverrides);
  const resolveLayerEffectiveOpacity = useTimelineStore(s => s.resolveLayerEffectiveOpacity);

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [waveform, setWaveform] = useState<DecodedWaveform | null>(null);
  const [waveformStatus, setWaveformStatus] = useState<string>('');
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const timelineWidthPx = Math.max(600, Math.round(durationSec * zoomPxPerSec));
  const playheadX = (playheadSec / Math.max(0.001, durationSec)) * timelineWidthPx;
  const overrideCount = Object.keys(liveOverrides).length;

  // Find all AudioFile layers for the Audio Reference Track selector
  const audioFileLayers = useMemo(() => {
    return layerOrder
      .map(id => layers[id])
      .filter(l => l && l.source?.type === 'AudioFile' && (l.source as any).fileUrl);
  }, [layers, layerOrder]);

  // Auto-select first AudioFile layer if none selected
  useEffect(() => {
    if (!referenceAudioLayerId && audioFileLayers.length > 0) {
      setReferenceAudioLayerId(audioFileLayers[0].id);
    }
  }, [audioFileLayers, referenceAudioLayerId, setReferenceAudioLayerId]);

  // Decode waveform whenever selected reference AudioFile URL changes
  const selectedAudioUrl = useMemo(() => {
    const l = referenceAudioLayerId ? layers[referenceAudioLayerId] : undefined;
    if (l?.source?.type === 'AudioFile') {
      return (l.source as any).fileUrl as string;
    }
    return '';
  }, [layers, referenceAudioLayerId]);

  useEffect(() => {
    if (!selectedAudioUrl) {
      setWaveform(null);
      setWaveformStatus('');
      return;
    }
    let cancelled = false;
    setWaveformStatus('Decoding waveform…');
    extractAudioWaveform(selectedAudioUrl, 900)
      .then((decoded) => {
        if (cancelled) return;
        setWaveform(decoded);
        setWaveformStatus('');
        if (decoded.durationSec > durationSec) {
          setDurationSec(Math.ceil(decoded.durationSec));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setWaveform(null);
        setWaveformStatus(`Waveform unavailable (${err?.message || 'decode error'})`);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAudioUrl]);

  // Draw waveform peaks onto canvas
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!waveform || waveform.peaks.length === 0) return;

    const audioFraction = Math.min(1, waveform.durationSec / Math.max(0.001, durationSec));
    const drawWidth = canvas.width * audioFraction;
    const midY = canvas.height / 2;

    ctx.fillStyle = 'rgba(96, 165, 250, 0.48)';
    const count = waveform.peaks.length;
    const barW = Math.max(1, drawWidth / count);
    for (let i = 0; i < count; i++) {
      const h = Math.max(1, waveform.peaks[i] * (canvas.height - 6));
      const x = (i / count) * drawWidth;
      ctx.fillRect(x, midY - h / 2, barW, h);
    }
  }, [waveform, timelineWidthPx, durationSec]);

  // Spacebar shortcut for Continue Cue / Play / Pause while Timeline is mounted
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        const st = useTimelineStore.getState();
        if (st.isWaitingAtHold) {
          st.continueFromHold();
        } else if (st.isPlaying) {
          st.pause();
        } else {
          st.play();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const scrubFromClientX = (clientX: number) => {
    const rect = rulerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    seek((x / Math.max(1, rect.width)) * durationSec);
  };

  // Compute live visibility with timeline opacities & clips
  const effectiveOpacities: Record<string, number> = {};
  for (const id of layerOrder) {
    const l = layers[id];
    if (l) {
      effectiveOpacities[id] = resolveLayerEffectiveOpacity(id, l.opacity ?? 1);
    }
  }
  const visibilityPlan = evaluateLayerVisibility(layers, layerOrder, interLayerEdges, effectiveOpacities);

  // Ruler tick marks
  const ticks = useMemo(() => {
    const result: { sec: number; label: string }[] = [];
    const stepSec =
      rulerMode === 'beats'
        ? (60 / Math.max(30, bpm)) * 4 // 1 bar per major tick
        : zoomPxPerSec >= 60
        ? 1
        : zoomPxPerSec >= 25
        ? 2
        : 5;

    for (let t = 0; t <= durationSec + 0.001; t += stepSec) {
      result.push({
        sec: t,
        label: rulerMode === 'beats' ? formatBeats(t, bpm) : formatTimecode(t).slice(0, 5),
      });
    }
    return result;
  }, [durationSec, rulerMode, bpm, zoomPxPerSec]);

  return (
    <div className="tl-root">
      {/* Transport & Toolbar */}
      <div className="tl-toolbar">
        <span className="tl-timecode">
          {rulerMode === 'beats' ? formatBeats(playheadSec, bpm) : formatTimecode(playheadSec)}
        </span>

        {isWaitingAtHold ? (
          <button
            className="tl-btn active-amber"
            onClick={continueFromHold}
            title="Resume past Hold Cue (Space)"
          >
            ⏭ CONTINUE CUE
          </button>
        ) : (
          <button
            className={`tl-btn ${isPlaying ? 'active-green' : ''}`}
            onClick={() => (isPlaying ? pause() : play())}
            title="Play / Pause Timeline (Space)"
          >
            {isPlaying ? '⏸ Pause' : '▶ Play'}
          </button>
        )}

        <button className="tl-btn" onClick={stop} title="Stop, Rewind to 00:00, and Clear Live Overrides">
          ⏮ Stop
        </button>

        <button
          className="tl-btn"
          onClick={() => addHoldMarker(playheadSec)}
          title="Place a Wait/Hold Cue Marker at the current playhead"
        >
          ⏸ +Hold Cue
        </button>

        <div className="tl-divider" />

        {/* Ruler Unit Toggle */}
        <button
          className={`tl-btn ${rulerMode === 'time' ? 'active-blue' : ''}`}
          onClick={() => setRulerMode('time')}
        >
          MM:SS
        </button>
        <button
          className={`tl-btn ${rulerMode === 'beats' ? 'active-blue' : ''}`}
          onClick={() => setRulerMode('beats')}
        >
          Bars
        </button>
        {rulerMode === 'beats' && (
          <input
            type="number"
            className="tl-num-input"
            min={30}
            max={300}
            value={bpm}
            onChange={(e) => setBpm(Number(e.target.value) || 120)}
            title="BPM"
          />
        )}

        <span style={{ color: '#777', fontSize: 10 }}>Len(s):</span>
        <input
          type="number"
          className="tl-num-input"
          min={5}
          max={3600}
          value={durationSec}
          onChange={(e) => setDurationSec(Number(e.target.value) || 60)}
          title="Timeline Duration (seconds)"
        />

        <span style={{ color: '#777', fontSize: 10 }}>Zoom:</span>
        <input
          type="range"
          min={10}
          max={120}
          value={zoomPxPerSec}
          onChange={(e) => setZoomPxPerSec(Number(e.target.value))}
          style={{ width: 64, accentColor: '#4a9eff' }}
          title="Horizontal Zoom"
        />

        <div style={{ flex: 1 }} />

        {overrideCount > 0 && (
          <button
            className="tl-btn active-amber"
            onClick={clearLiveOverrides}
            title="Clear temporary live overrides and snap back to authored automation"
          >
            ↺ Clear {overrideCount} Live Override{overrideCount > 1 ? 's' : ''}
          </button>
        )}

        <span style={{ fontSize: 10, color: '#888' }}>AUTO:</span>
        <button
          className={`tl-btn ${automationMode === 'read' ? 'active-green' : ''}`}
          onClick={() => setAutomationMode('read')}
          title="Read mode: live tweaks override temporarily without modifying saved keyframes"
        >
          READ
        </button>
        <button
          className={`tl-btn ${automationMode === 'write' ? 'active-red' : ''}`}
          onClick={() => setAutomationMode('write')}
          title="Write mode: live tweaks record keyframes at the playhead"
        >
          ● WRITE
        </button>
      </div>

      {/* Scrollable Body: Sticky Track Headers + Scrollable Lanes */}
      <div className="tl-body">
        {/* Left Sticky Column: Track & Parameter Headers */}
        <div className="tl-headers-col">
          <div className="tl-ruler-corner">
            <span>TRACKS / LANES</span>
          </div>

          {/* Audio Reference Track Header */}
          <div className="tl-audio-row-header">
            <span style={{ fontSize: 9.5, fontWeight: 700, color: '#60a5fa' }}>
              🎵 AUDIO REF
            </span>
            <select
              value={referenceAudioLayerId || ''}
              onChange={(e) => setReferenceAudioLayerId(e.target.value || null)}
              style={{
                background: '#0d1017',
                color: '#cbd5e1',
                border: '1px solid #263145',
                borderRadius: 2,
                fontSize: 9.5,
                padding: '1px 4px',
              }}
            >
              <option value="">None (Load an AudioFile layer)</option>
              {audioFileLayers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({(l.source as any).fileName || 'Audio'})
                </option>
              ))}
            </select>
          </div>

          {/* Track Headers & Expanded Parameter Headers */}
          {layerOrder.map((id, idx) => {
            const layer = layers[id];
            if (!layer) return null;
            const isActive = activeLayerId === id;
            const paramLanes = lanes.filter(
              (l) => l.layerId === id && l.targetType === 'effect_param'
            );
            const automatableParams = discoverAutomatableParams(layer);

            return (
              <React.Fragment key={id}>
                <div
                  className={`tl-track-header ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectLayer(id)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 9, color: '#6b7280' }}>
                      z{idx}
                    </span>
                    <span
                      style={{
                        flex: 1,
                        fontWeight: 600,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {layer.name}
                    </span>
                    <span style={{ fontFamily: 'monospace', fontSize: 9.5, color: '#60a5fa' }}>
                      α{Math.round((effectiveOpacities[id] ?? 1) * 100)}%
                    </span>
                  </div>

                  <div
                    style={{ display: 'flex', gap: 4, alignItems: 'center' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      className="tl-btn"
                      style={{ padding: '1px 5px', fontSize: 9 }}
                      onClick={() =>
                        addClip(id, playheadSec, Math.min(durationSec, playheadSec + Math.max(4, durationSec * 0.25)))
                      }
                      title="Add a cropped clip region at the playhead"
                    >
                      + Clip
                    </button>

                    <select
                      value=""
                      onChange={(e) => {
                        const [effId, paramKey] = e.target.value.split('::');
                        const desc = automatableParams.find(
                          (p) => p.effectId === effId && p.paramKey === paramKey
                        );
                        if (desc) {
                          addParamLane(
                            {
                              layerId: id,
                              targetType: 'effect_param',
                              effectId: desc.effectId,
                              paramKey: desc.paramKey,
                              label: desc.label,
                              min: desc.min,
                              max: desc.max,
                            },
                            desc.currentValue
                          );
                        }
                      }}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        background: '#101218',
                        color: '#9ca3af',
                        border: '1px solid #2b2f3d',
                        borderRadius: 2,
                        fontSize: 9,
                        padding: '1px 3px',
                      }}
                      title="Expose an effect parameter as an automation lane"
                    >
                      <option value="">+ Automate Param…</option>
                      {automatableParams.map((p) => (
                        <option key={`${p.effectId}::${p.paramKey}`} value={`${p.effectId}::${p.paramKey}`}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div style={{ fontSize: 8.5, color: '#64748b' }}>
                    Dbl-click lane: +key · Shift+click: curve · R-click: del
                  </div>
                </div>

                {/* Parameter Lane Headers */}
                {paramLanes.map((lane) => (
                  <div key={lane.id} className="tl-param-header">
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        color: lane.enabled ? '#c4b5fd' : '#6b7280',
                      }}
                      title={lane.label}
                    >
                      ↳ {lane.label}
                    </span>
                    <div style={{ display: 'flex', gap: 3 }}>
                      <button
                        className="tl-btn"
                        style={{ padding: '1px 4px', fontSize: 9 }}
                        onClick={() => toggleLaneEnabled(lane.id)}
                        title={lane.enabled ? 'Bypass lane' : 'Enable lane'}
                      >
                        {lane.enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        className="tl-btn"
                        style={{ padding: '1px 4px', fontSize: 9 }}
                        onClick={() => removeLane(lane.id)}
                        title="Remove automation lane"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </React.Fragment>
            );
          })}
        </div>

        {/* Right Scrollable Column: Ruler + Waveform + Tracks + Curves */}
        <div className="tl-lanes-col" style={{ width: timelineWidthPx }}>
          {/* Scrubbable Time Ruler */}
          <div
            ref={rulerRef}
            className="tl-ruler"
            onPointerDown={(e) => {
              setIsScrubbing(true);
              scrubFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (isScrubbing) scrubFromClientX(e.clientX);
            }}
            onPointerUp={() => setIsScrubbing(false)}
            onPointerLeave={() => setIsScrubbing(false)}
          >
            {ticks.map((tick) => {
              const x = (tick.sec / Math.max(0.001, durationSec)) * timelineWidthPx;
              return (
                <div
                  key={tick.sec}
                  style={{
                    position: 'absolute',
                    left: x,
                    top: 0,
                    bottom: 0,
                    borderLeft: '1px solid #2b2e3b',
                    paddingLeft: 4,
                    paddingTop: 4,
                    fontSize: 9,
                    fontFamily: 'monospace',
                    color: '#7c8596',
                    pointerEvents: 'none',
                  }}
                >
                  {tick.label}
                </div>
              );
            })}

            {/* Hold Cue Flags on Ruler */}
            {holdMarkers.map((m) => {
              const x = (m.timeSec / Math.max(0.001, durationSec)) * timelineWidthPx;
              return (
                <div
                  key={m.id}
                  className={`tl-hold-flag ${m.enabled ? '' : 'disabled'}`}
                  style={{ left: x }}
                  title={`${m.label} @ ${formatTimecode(m.timeSec)} (Click: toggle, Right-click: delete)`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleHoldMarker(m.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    removeHoldMarker(m.id);
                  }}
                >
                  ⏸ {m.label}
                </div>
              );
            })}
          </div>

          {/* Hold Marker Vertical Dashed Lines */}
          {holdMarkers
            .filter((m) => m.enabled)
            .map((m) => (
              <div
                key={`line-${m.id}`}
                className="tl-hold-line"
                style={{ left: (m.timeSec / Math.max(0.001, durationSec)) * timelineWidthPx }}
              />
            ))}

          {/* Audio Reference Waveform Lane */}
          <div
            className="tl-audio-row-lane"
            style={{ position: 'relative', cursor: 'pointer' }}
            onClick={(e) => scrubFromClientX(e.clientX)}
          >
            <canvas
              ref={waveformCanvasRef}
              width={timelineWidthPx}
              height={45}
              style={{ display: 'block', width: timelineWidthPx, height: 45 }}
            />
            {(!waveform || waveformStatus) && (
              <span
                style={{
                  position: 'absolute',
                  left: 10,
                  top: 14,
                  fontSize: 10,
                  color: '#64748b',
                  pointerEvents: 'none',
                }}
              >
                {waveformStatus || 'Select an AudioFile layer to display its waveform'}
              </span>
            )}
          </div>

          {/* Visual Track Lanes + Alpha Curve + Expanded Param Lanes */}
          {layerOrder.map((id) => {
            const layer = layers[id];
            if (!layer) return null;
            const vis = visibilityPlan.byId[id];
            const isCulled = vis && !vis.shouldComposite;
            const layerClips = clips.filter((c) => c.layerId === id);
            const alphaLane =
              lanes.find((l) => l.layerId === id && l.targetType === 'layer_alpha') || {
                id: `lane_alpha_${id}`,
                layerId: id,
                targetType: 'layer_alpha' as const,
                paramKey: 'opacity',
                label: 'Alpha',
                min: 0,
                max: 1,
                keyframes: [],
                enabled: true,
              };
            const paramLanes = lanes.filter(
              (l) => l.layerId === id && l.targetType === 'effect_param'
            );

            return (
              <React.Fragment key={id}>
                <div className={`tl-track-lane ${isCulled ? 'culled' : ''}`}>
                  {/* Optional Clips Bar */}
                  <div className="tl-clip-strip">
                    {layerClips.length === 0 ? (
                      <span
                        style={{
                          fontSize: 8.5,
                          color: '#525a6b',
                          paddingLeft: 6,
                          lineHeight: '20px',
                        }}
                      >
                        Always-On Track (click &quot;+ Clip&quot; to crop active regions)
                      </span>
                    ) : (
                      layerClips.map((clip) => {
                        const leftPx = (clip.startSec / Math.max(0.001, durationSec)) * timelineWidthPx;
                        const widthPx =
                          ((clip.endSec - clip.startSec) / Math.max(0.001, durationSec)) *
                          timelineWidthPx;
                        return (
                          <div
                            key={clip.id}
                            className="tl-clip-block"
                            style={{ left: leftPx, width: Math.max(18, widthPx) }}
                            title={`Clip ${clip.startSec.toFixed(1)}s – ${clip.endSec.toFixed(1)}s (fade ${clip.fadeInSec.toFixed(1)}s / ${clip.fadeOutSec.toFixed(1)}s)`}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {clip.startSec.toFixed(1)}s–{clip.endSec.toFixed(1)}s
                            </span>
                            <button
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#bfdbfe',
                                cursor: 'pointer',
                                fontSize: 9,
                                padding: 0,
                              }}
                              onClick={() => removeClip(clip.id)}
                              title="Remove clip"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Built-in Alpha Automation Lane */}
                  <AutomationLaneSvg
                    lane={alphaLane}
                    durationSec={durationSec}
                    widthPx={timelineWidthPx}
                    heightPx={55}
                    accentColor="#4a9eff"
                    liveOverrideValue={liveOverrides[makeAlphaOverrideKey(id)]}
                    onUpsertKeyframe={(t, v) => {
                      const ensured = ensureAlphaLane(id);
                      upsertKeyframe(ensured.id, t, v, 'linear');
                    }}
                    onUpdateKeyframe={(kfId, updates) => updateKeyframe(alphaLane.id, kfId, updates)}
                    onRemoveKeyframe={(kfId) => removeKeyframe(alphaLane.id, kfId)}
                  />
                </div>

                {/* Expanded Parameter Lanes */}
                {paramLanes.map((lane) => (
                  <div key={lane.id} className="tl-param-lane">
                    <AutomationLaneSvg
                      lane={lane}
                      durationSec={durationSec}
                      widthPx={timelineWidthPx}
                      heightPx={44}
                      accentColor="#a78bfa"
                      liveOverrideValue={
                        lane.effectId
                          ? liveOverrides[makeParamOverrideKey(id, lane.effectId, lane.paramKey)]
                          : undefined
                      }
                      onUpsertKeyframe={(t, v) => upsertKeyframe(lane.id, t, v, 'linear')}
                      onUpdateKeyframe={(kfId, updates) => updateKeyframe(lane.id, kfId, updates)}
                      onRemoveKeyframe={(kfId) => removeKeyframe(lane.id, kfId)}
                    />
                  </div>
                ))}
              </React.Fragment>
            );
          })}

          {/* Full-Height Playhead Line */}
          <div className="tl-playhead" style={{ left: playheadX }} />
        </div>
      </div>
    </div>
  );
}
