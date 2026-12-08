import { useEngineStore } from '../../state/store';
import { useTimelineStore } from '../../state/timelineStore';
import { LayerBlendMode } from '../../state/types';
import { evaluateLayerVisibility } from '../../utils/layerCulling';
import './ConsoleSidebar.css';

interface ConsoleSidebarProps {
  activeLayerId: string | null;
  onSelectLayer: (id: string) => void;
}

export function ConsoleSidebar({ activeLayerId, onSelectLayer }: ConsoleSidebarProps) {
  const layers = useEngineStore(s => s.layers);
  const layerOrder = useEngineStore(s => s.layerOrder);
  const interLayerEdges = useEngineStore(s => s.interLayerEdges);
  const updateLayer = useEngineStore(s => s.updateLayer);
  const addLayer = useEngineStore(s => s.addLayer);
  const toggleLayerSolo = useEngineStore(s => s.toggleLayerSolo);
  const masterBus = useEngineStore(s => s.masterBus);
  const setMasterBus = useEngineStore(s => s.setMasterBus);
  const setWorkspaceMode = useEngineStore(s => s.setWorkspaceMode);
  const globalAudioMuted = useEngineStore(s => s.globalAudioMuted);
  const setGlobalAudioMuted = useEngineStore(s => s.setGlobalAudioMuted);

  const playheadSec = useTimelineStore(s => s.playheadSec);
  const tlLanes = useTimelineStore(s => s.lanes);
  const tlClips = useTimelineStore(s => s.clips);
  const tlLiveOverrides = useTimelineStore(s => s.liveOverrides);
  const recordOrOverrideAlpha = useTimelineStore(s => s.recordOrOverrideAlpha);
  const resolveLayerEffectiveOpacity = useTimelineStore(s => s.resolveLayerEffectiveOpacity);

  // Compute effective opacities incorporating timeline automation & clips
  void playheadSec;
  void tlLanes;
  void tlClips;
  void tlLiveOverrides;
  const effectiveOpacities: Record<string, number> = {};
  for (const id of layerOrder) {
    const l = layers[id];
    if (l) {
      effectiveOpacities[id] = resolveLayerEffectiveOpacity(id, l.opacity ?? 1);
    }
  }

  const visibilityPlan = evaluateLayerVisibility(layers, layerOrder, interLayerEdges, effectiveOpacities);

  const handleAddTrack = () => {
    if (layerOrder.length >= 12) return;
    const newId = `layer_${Date.now()}`;
    addLayer({
      id: newId,
      name: `Track ${layerOrder.length + 1}`,
      source: { type: 'None' },
      effects: [],
      modulators: {},
      opacity: 1.0,
      blendMode: 'normal',
      graph: { edges: [], disconnectedPorts: [] },
      signalValues: {},
      inputSettings: {},
    });
    onSelectLayer(newId);
  };

  return (
    <aside className="console-sidebar">
      <div className="cs-section-header">
        <span>Main Bus</span>
        <span style={{ color: '#00ffaa', fontFamily: 'monospace', fontSize: 9 }}>
          {masterBus.mode === 'auto-stack' ? 'AUTO-STACK' : 'CUSTOM GRAPH'}
        </span>
      </div>

      <div className="cs-master-bus">
        <div className="cs-fader-row">
          <span className="cs-fader-label">
            BUS α{Math.round((masterBus?.masterOpacity ?? 1) * 100)}
          </span>
          <input
            type="range"
            className="cs-fader-slider master"
            min={0}
            max={1}
            step={0.01}
            value={masterBus?.masterOpacity ?? 1}
            onChange={e => setMasterBus({ masterOpacity: Number(e.target.value) })}
            title="Master Bus Opacity"
          />
        </div>

        <div className="cs-master-actions">
          <button
            className={`cs-btn ${masterBus?.blackout ? 'active-danger' : ''}`}
            style={{ flex: 1 }}
            onClick={() => setMasterBus({ blackout: !masterBus?.blackout })}
            title="Instant Master Blackout"
          >
            {masterBus?.blackout ? '⬛ BLACKOUT ON' : '⬛ BLACKOUT'}
          </button>
          <button
            className={`cs-btn ${globalAudioMuted ? 'active-danger' : 'active-blue'}`}
            onClick={() => setGlobalAudioMuted(!globalAudioMuted)}
            title={globalAudioMuted ? 'Unmute master audio' : 'Mute master audio'}
          >
            {globalAudioMuted ? '🔇' : '🔊'}
          </button>
        </div>
      </div>

      <div className="cs-section-header">
        <span>Channel Strips ({layerOrder.length})</span>
        <span style={{ fontSize: 9, color: '#6b7280' }}>TOP → BOT</span>
      </div>

      <div className="cs-strips-scroll">
        {layerOrder.map((id, index) => {
          const layer = layers[id];
          if (!layer) return null;
          const isActive = activeLayerId === id;
          const vis = visibilityPlan.byId[id];
          const isCulled = vis && !vis.shouldComposite;

          let statusText = 'ACTIVE';
          let statusClass = 'live';
          if (isCulled) {
            const reason =
              vis.cullReason === 'occluded'
                ? 'OCCLUDED'
                : vis.cullReason === 'zero_alpha'
                ? '0% α'
                : vis.cullReason === 'soloed_out'
                ? 'SOLOED OUT'
                : 'MUTED';
            statusText = vis.keptAliveByDependency
              ? `${reason} · SIM ALIVE`
              : `${reason} · GPU CULLED`;
            statusClass = vis.keptAliveByDependency ? 'sim' : 'culled';
          }

          return (
            <div
              key={id}
              className={`cs-strip ${isActive ? 'active' : ''} ${isCulled ? 'culled' : ''}`}
              onClick={() => onSelectLayer(id)}
            >
              <div className="cs-strip-top">
                <span className="cs-z-pill">z{index}</span>
                <span className="cs-strip-name" title={layer.name}>
                  {layer.name}
                </span>
                <button
                  className="cs-btn"
                  style={{ padding: '2px 5px', fontSize: 9 }}
                  title="Edit this track's node graph in Patchbay"
                  onClick={e => {
                    e.stopPropagation();
                    onSelectLayer(id);
                    setWorkspaceMode('patchbay');
                  }}
                >
                  🧩 Patch
                </button>
              </div>

              <div className="cs-fader-row" onClick={e => e.stopPropagation()}>
                <span className="cs-fader-label">
                  α {Math.round((effectiveOpacities[id] ?? layer.opacity ?? 1) * 100)}%
                </span>
                <input
                  type="range"
                  className="cs-fader-slider"
                  min={0}
                  max={1}
                  step={0.01}
                  value={effectiveOpacities[id] ?? layer.opacity ?? 1}
                  onChange={e => {
                    const nextVal = Number(e.target.value);
                    updateLayer(id, { opacity: nextVal });
                    recordOrOverrideAlpha(id, nextVal);
                  }}
                  title={`Track Alpha: ${Math.round((effectiveOpacities[id] ?? layer.opacity ?? 1) * 100)}%`}
                />
              </div>

              <div className="cs-strip-controls" onClick={e => e.stopPropagation()}>
                <select
                  className="cs-blend-select"
                  value={layer.blendMode || 'normal'}
                  onChange={e => updateLayer(id, { blendMode: e.target.value as LayerBlendMode })}
                  title="Blend Mode"
                >
                  <option value="normal">Normal</option>
                  <option value="add">Add</option>
                  <option value="screen">Screen</option>
                  <option value="multiply">Multiply</option>
                  <option value="overlay">Overlay</option>
                  <option value="difference">Difference</option>
                </select>

                <button
                  className={`cs-btn ${layer.muted ? 'active-danger' : ''}`}
                  style={{ padding: '2px 5px' }}
                  title={layer.muted ? 'Unmute track' : 'Mute track'}
                  onClick={() => updateLayer(id, { muted: !layer.muted })}
                >
                  M
                </button>
                <button
                  className={`cs-btn ${layer.solo ? 'active-solo' : ''}`}
                  style={{ padding: '2px 5px' }}
                  title={layer.solo ? 'Unsolo track' : 'Solo track'}
                  onClick={() => toggleLayerSolo(id)}
                >
                  S
                </button>
                <button
                  className={`cs-btn ${layer.opaque ? 'active-opaque' : ''}`}
                  style={{ padding: '2px 5px' }}
                  title="Opaque: culls lower tracks when at 100% normal blend"
                  onClick={() => updateLayer(id, { opaque: !layer.opaque })}
                >
                  O
                </button>
                <button
                  className={`cs-btn ${layer.keepAlive ? 'active-keepalive' : ''}`}
                  style={{ padding: '2px 5px' }}
                  title="Keep Alive: keep stateful simulation running when culled"
                  onClick={() => updateLayer(id, { keepAlive: !layer.keepAlive })}
                >
                  K
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className={`cs-status-pill ${statusClass}`}>{statusText}</span>
                <button
                  className="cs-btn"
                  style={{ padding: '1px 5px', fontSize: 9 }}
                  title={layer.audioMuted ? 'Unmute track audio' : 'Mute track audio'}
                  onClick={e => {
                    e.stopPropagation();
                    updateLayer(id, { audioMuted: !layer.audioMuted });
                  }}
                >
                  {layer.audioMuted ? '🔇' : '🔊'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="cs-footer">
        <button
          className="cs-btn"
          style={{ width: '100%', padding: '6px 8px' }}
          disabled={layerOrder.length >= 12}
          onClick={handleAddTrack}
        >
          + Add Channel Track ({layerOrder.length}/12)
        </button>
      </div>
    </aside>
  );
}
