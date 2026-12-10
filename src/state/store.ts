import { create } from 'zustand';
import { LayerState, LayerGraph, GraphEdge, InterLayerEdge, EngineState, PortSettings, AnySource, AnyEffect, MidiBinding, AbsoluteTargetSpec, QueryTargetSpec, SensorZoneConfig, MasterBusState } from './types';
import {
  pruneLayerGraph,
  autoWireNewNode,
  removeNodeFromGraph,
  isSingleInputPort,
  getAllLayerNodes,
  wouldCreateVideoCycle,
  OUTPUT_ID
} from './graphUtils';
import { AudioEngine } from './AudioEngine';
import { useTimelineStore } from './timelineStore';

interface EngineActions {
  // Global Settings
  setResolution: (width: number, height: number) => void;
  setGlobalAudioMuted: (muted: boolean) => void;

  // Actions
  addLayer: (layer: LayerState) => void;
  updateLayer: (id: string, updates: Partial<LayerState>) => void;
  removeLayer: (id: string) => void;
  reorderLayer: (fromIndex: number, toIndex: number) => void;
  loadProject: (project: any) => void;
  reorderEffect: (layerId: string, fromIndex: number, toIndex: number) => void;
  updateLayerGraph: (layerId: string, graph: LayerGraph) => void;
  connectEdge: (layerId: string, edge: Omit<GraphEdge, 'id'> & { id?: string }) => void;
  disconnectEdge: (layerId: string, edgeId: string) => void;
  setAutoRouteEnabled: (layerId: string, enabled: boolean) => void;
  updateLayerSignals: (layerId: string, signals: Record<string, number>) => void;
  updateInputSettings: (layerId: string, portKey: string, updates: Partial<PortSettings>) => void;
  
  // High-level mutations with auto-wiring
  setSource: (layerId: string, source: AnySource) => void;
  addEffect: (layerId: string, effect: AnyEffect) => void;
  updateEffect: (layerId: string, effectId: string, updates: Partial<AnyEffect>) => void;
  removeEffect: (layerId: string, effectId: string) => void;
  addModulator: (layerId: string, id: string, mod: any) => void;
  updateModulatorGlobal: (id: string, updates: any) => void;
  removeModulator: (layerId: string, id: string) => void;
  
  // Inter-layer routing
  addInterLayerEdge: (edge: InterLayerEdge) => void;
  removeInterLayerEdge: (id: string) => void;

  // Selection
  setActiveLayerId: (id: string | null) => void;

  // MIDI Mappings
  addMidiBinding: (binding: MidiBinding) => void;
  removeMidiBinding: (id: string) => void;
  updateMidiBinding: (id: string, updates: Partial<MidiBinding>) => void;
  setMidiLearnTarget: (target: AbsoluteTargetSpec | QueryTargetSpec | null) => void;
  setMidiOverlayActive: (active: boolean) => void;

  // Sensor System
  setSensorSystemDevice: (deviceId: string) => void;
  setSensorSystemEnabled: (enabled: boolean) => void;
  setSensorSystemMirror: (mirror: boolean) => void;
  addSensorZone: (zone: SensorZoneConfig) => void;
  updateSensorZone: (id: string, updates: Partial<SensorZoneConfig>) => void;
  removeSensorZone: (id: string) => void;
  reorderSensorZones: (fromIndex: number, toIndex: number) => void;
}

export type StoreState = EngineState & EngineActions & {
  resolution: { width: number; height: number };
  globalAudioMuted: boolean;
  interLayerEdges: InterLayerEdge[];
  isGlobalPaused: boolean;
  globalResetSignal: number;
  isRecording: boolean;
  setIsRecording: (recording: boolean) => void;
  masterBus: MasterBusState;
  setMasterBus: (updates: Partial<MasterBusState>) => void;
  toggleLayerSolo: (id: string) => void;
  workspaceMode: 'patchbay' | 'timeline';
  setWorkspaceMode: (mode: 'patchbay' | 'timeline') => void;
  projectName: string;
  authorName: string;
  isDirty: boolean;
  currentFilePath: string | null;
  lastSavedAt: string | null;
  setIsGlobalPaused: (paused: boolean) => void;
  triggerGlobalReset: () => void;
  setProjectName: (name: string) => void;
  setAuthorName: (name: string) => void;
  setDirty: (dirty: boolean) => void;
  setProjectFilePath: (path: string | null) => void;
  markSaved: (path?: string) => void;
  newProject: () => void;
};

export const useEngineStore = create<StoreState>((set) => ({
  layers: {
    'layer_initial': {
      id: 'layer_initial',
      name: 'Layer 1',
      source: { type: 'None' } as any,
      effects: [],
      modulators: {},
      opacity: 1.0,
      blendMode: 'normal',
      graph: { nodes: [], edges: [], disconnectedPorts: [] },
      signals: {},
      inputSettings: {}
    }
  },
  layerOrder: ['layer_initial'],
  activeLayerId: 'layer_initial',
  resolution: { width: 1920, height: 1080 },
  globalAudioMuted: false,
  interLayerEdges: [],
  canvasWidth: 1920,
  canvasHeight: 1080,
  isGlobalPaused: false,
  globalResetSignal: 0,
  isRecording: false,
  masterBus: {
    mode: 'auto-stack',
    masterOpacity: 1.0,
    blackout: false,
  },
  workspaceMode: 'patchbay',
  projectName: 'Untitled Project',
  authorName: 'User',
  isDirty: false,
  currentFilePath: null,
  lastSavedAt: null,
  midiBindings: [],
  midiLearnTarget: null,
  midiOverlayActive: false,
  sensorSystem: {
    deviceId: '',
    enabled: true,
    sensors: [],
    mirror: true,
  },

  setDirty: (dirty) => set({ isDirty: dirty }),
  setProjectFilePath: (path) => set({ currentFilePath: path }),
  markSaved: (path) => set(() => ({
    isDirty: false,
    lastSavedAt: new Date().toISOString(),
    ...(path !== undefined ? { currentFilePath: path } : {})
  })),

  newProject: () => {
    const state = useEngineStore.getState();
    Object.values(state.layers).forEach(layer => {
      layer.effects.forEach(e => {
        if (e.id) AudioEngine.getInstance().disconnectNode(e.id);
      });
      AudioEngine.getInstance().unregisterMediaElement(layer.id);
    });

    const initialLayerId = 'layer_initial';
    set(() => ({
      layers: {
        [initialLayerId]: {
          id: initialLayerId,
          name: 'Layer 1',
          source: { type: 'None' } as any,
          effects: [],
          modulators: {},
          opacity: 1.0,
          blendMode: 'normal',
          graph: { nodes: [], edges: [], disconnectedPorts: [] },
          signals: {},
          inputSettings: {}
        }
      },
      layerOrder: [initialLayerId],
      activeLayerId: initialLayerId,
      resolution: { width: 1920, height: 1080 },
      globalAudioMuted: false,
      interLayerEdges: [],
      projectName: 'Untitled Project',
      authorName: 'User',
      isDirty: false,
      currentFilePath: null,
      lastSavedAt: null,
      midiBindings: [],
      midiLearnTarget: null,
      sensorSystem: { deviceId: '', enabled: true, sensors: [], mirror: true }
    }));
  },

  setProjectName: (name) => set({ projectName: name, isDirty: true }),
  setAuthorName: (name) => set({ authorName: name, isDirty: true }),
  setIsGlobalPaused: (paused) => set({ isGlobalPaused: paused }),
  triggerGlobalReset: () => set((state) => ({ globalResetSignal: state.globalResetSignal + 1 })),
  setIsRecording: (recording) => set({ isRecording: recording }),
  setMasterBus: (updates) =>
    set((state) => ({
      masterBus: { ...state.masterBus, ...updates },
      isDirty: true,
    })),
  setWorkspaceMode: (mode) => set({ workspaceMode: mode }),
  toggleLayerSolo: (id: string) =>
    set((state) => {
      const layer = state.layers[id];
      if (!layer) return state;
      return {
        layers: {
          ...state.layers,
          [id]: { ...layer, solo: !layer.solo },
        },
        isDirty: true,
      };
    }),

  setResolution: (width: number, height: number) =>
    set((state) => (state.isRecording ? state : { resolution: { width, height }, isDirty: true })),
  
  setGlobalAudioMuted: (muted: boolean) =>
    set(() => ({ globalAudioMuted: muted })),

  addLayer: (layer) =>
    set((state) => ({
      layers: { ...state.layers, [layer.id]: layer },
      layerOrder: [layer.id, ...state.layerOrder],
      isDirty: true,
    })),
  
  updateLayer: (id, updates) =>
    set((state) => ({
      layers: {
        ...state.layers,
        [id]: { ...state.layers[id], ...updates }
      },
      isDirty: true,
    })),

  removeLayer: (id) =>
    set((state) => {
      const layer = state.layers[id];
      if (layer) {
        layer.effects.forEach(e => {
          if (e.id) AudioEngine.getInstance().disconnectNode(e.id);
        });
        AudioEngine.getInstance().unregisterMediaElement(id);
      }
      const newLayers = { ...state.layers };
      delete newLayers[id];
      return {
        layers: newLayers,
        layerOrder: state.layerOrder.filter(lid => lid !== id),
        isDirty: true,
      };
    }),

  reorderLayer: (fromIndex, toIndex) =>
    set((state) => {
      const newOrder = [...state.layerOrder];
      const [moved] = newOrder.splice(fromIndex, 1);
      newOrder.splice(toIndex, 0, moved);
      return { layerOrder: newOrder, isDirty: true };
    }),

  loadProject: (project) =>
    set(() => ({
      layers: project.layers,
      layerOrder: project.layerOrder,
      resolution: project.resolution,
      globalAudioMuted: project.globalAudioMuted,
      interLayerEdges: project.interLayerEdges,
      projectName: project.projectName || 'Untitled Project',
      authorName: project.authorName || 'User',
      activeLayerId: project.layerOrder[0] || null,
      midiBindings: project.midiBindings || [],
      midiLearnTarget: null,
      sensorSystem: project.sensorSystem || { deviceId: '', enabled: true, sensors: [], mirror: true },
      isDirty: false,
      lastSavedAt: new Date().toISOString()
    })),

  reorderEffect: (layerId, fromIndex, toIndex) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      const effects = [...layer.effects];
      const [moved] = effects.splice(fromIndex, 1);
      effects.splice(toIndex, 0, moved);
      return { layers: { ...state.layers, [layerId]: { ...layer, effects } }, isDirty: true };
    }),

  updateLayerGraph: (layerId, graph) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      const pruned = pruneLayerGraph(layer, graph);
      return {
        layers: { ...state.layers, [layerId]: { ...layer, graph: pruned } },
        isDirty: true
      };
    }),

  connectEdge: (layerId, edgeInput) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      if (edgeInput.fromNodeId === edgeInput.toNodeId) return {};

      const newEdge: GraphEdge = {
        ...edgeInput,
        id: edgeInput.id || `edge_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        isAuto: false,
      };

      const singleInput = isSingleInputPort(layer, newEdge.toNodeId, newEdge.toPort, newEdge.signalType);
      const currentEdges = layer.graph?.edges ?? [];
      // Remove ALL previous edges (both manual AND auto!) targeting this single-input port
      const filteredEdges = currentEdges.filter(e => {
        if (singleInput && e.toNodeId === newEdge.toNodeId && e.toPort === newEdge.toPort) {
          return false;
        }
        if (
          e.fromNodeId === newEdge.fromNodeId &&
          e.fromPort === newEdge.fromPort &&
          e.toNodeId === newEdge.toNodeId &&
          e.toPort === newEdge.toPort
        ) {
          return false;
        }
        return true;
      });

      if (newEdge.signalType === 'video' || newEdge.signalType === 'text' || newEdge.signalType === 'geometry') {
        const nodeTypeById = new Map<string, string>();
        for (const n of getAllLayerNodes(layer)) {
          nodeTypeById.set(n.id, n.type);
        }
        if (wouldCreateVideoCycle(filteredEdges, newEdge.fromNodeId, newEdge.toNodeId, nodeTypeById)) {
          return {};
        }
      }

      const targetPortKey = `${newEdge.toNodeId}.${newEdge.toPort}`;
      const disconnectedPorts = (layer.graph?.disconnectedPorts ?? []).filter(p => p !== targetPortKey);
      const manualOutputTarget =
        newEdge.toNodeId === OUTPUT_ID ? newEdge.fromNodeId : layer.graph?.manualOutputTarget;

      // Pure prune — NEVER auto-route or move any other cables!
      const nextGraph = pruneLayerGraph(layer, {
        ...layer.graph,
        edges: [...filteredEdges, newEdge],
        manualOutputTarget,
        disconnectedPorts,
      });

      return {
        layers: { ...state.layers, [layerId]: { ...layer, graph: nextGraph } },
        isDirty: true,
      };
    }),

  disconnectEdge: (layerId, edgeId) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      const currentEdges = layer.graph?.edges ?? [];
      const removedEdge = currentEdges.find(e => e.id === edgeId);
      if (!removedEdge) return {};

      const remainingEdges = currentEdges.filter(e => e.id !== edgeId);
      const disconnectedPorts = [...(layer.graph?.disconnectedPorts ?? [])];

      // Only record explicit __output__ disconnection so adding new linear modules respects an unplugged output;
      // NEVER auto-rewire disconnected cables into other ports or mixer channels!
      if (removedEdge.toNodeId === OUTPUT_ID) {
        const portKey = `${removedEdge.toNodeId}.${removedEdge.toPort}`;
        if (!disconnectedPorts.includes(portKey)) {
          disconnectedPorts.push(portKey);
        }
      }

      const manualOutputTarget =
        removedEdge.toNodeId === OUTPUT_ID ? undefined : layer.graph?.manualOutputTarget;

      const nextGraph = pruneLayerGraph(layer, {
        ...layer.graph,
        edges: remainingEdges,
        manualOutputTarget,
        disconnectedPorts,
      });

      return {
        layers: { ...state.layers, [layerId]: { ...layer, graph: nextGraph } },
        isDirty: true,
      };
    }),

  setAutoRouteEnabled: (layerId, enabled) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      const currentGraph = layer.graph ?? { edges: [], disconnectedPorts: [] };

      if (!enabled) {
        const frozenEdges = (currentGraph.edges ?? []).map(e => ({ ...e, isAuto: false }));
        const outEdge = frozenEdges.find(e => e.toNodeId === OUTPUT_ID && e.toPort === 'composite_in');
        const nextGraph = pruneLayerGraph(layer, {
          ...currentGraph,
          edges: frozenEdges,
          manualOutputTarget: outEdge?.fromNodeId ?? currentGraph.manualOutputTarget,
          disconnectedPorts: [],
          autoRouteEnabled: false,
        });
        return {
          layers: { ...state.layers, [layerId]: { ...layer, graph: nextGraph } },
          isDirty: true,
        };
      }

      // Turning Auto-Wire ON preserves all existing wires untouched; only future added modules will auto-wire
      const nextGraph = pruneLayerGraph(layer, {
        ...currentGraph,
        autoRouteEnabled: true,
      });
      return {
        layers: { ...state.layers, [layerId]: { ...layer, graph: nextGraph } },
        isDirty: true,
      };
    }),

  updateLayerSignals: (layerId, signals) =>
    set((state) => ({
      layers: { ...state.layers, [layerId]: { ...state.layers[layerId], signalValues: signals } }
    })),
  
  updateInputSettings: (layerId, portKey, updates) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      const settings = { ...(layer.inputSettings || {}) };
      settings[portKey] = { ...(settings[portKey] || { amount: 1.0, bipolar: false, invert: false }), ...updates };
      return { layers: { ...state.layers, [layerId]: { ...layer, inputSettings: settings } }, isDirty: true };
    }),

  setSource: (layerId, source) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      const isTypeChange = source.type !== layer.source?.type;
      const isClearing = source.type === 'None';

      let baseGraph: LayerGraph = layer.graph ?? { edges: [], disconnectedPorts: [] };
      let nextInputSettings = layer.inputSettings;

      // Wipe stale 'source.*' metadata when removing or replacing source type
      if (isClearing || isTypeChange) {
        baseGraph = {
          ...baseGraph,
          edges: (baseGraph.edges ?? []).filter(e => e.fromNodeId !== 'source' && e.toNodeId !== 'source'),
          disconnectedPorts: (baseGraph.disconnectedPorts ?? []).filter(p => !p.startsWith('source.')),
          manualOutputTarget: baseGraph.manualOutputTarget === 'source' ? undefined : baseGraph.manualOutputTarget,
        };
        if (nextInputSettings) {
          const pruned: Record<string, PortSettings> = {};
          for (const [k, v] of Object.entries(nextInputSettings)) {
            if (!k.startsWith('source.')) pruned[k] = v;
          }
          nextInputSettings = pruned;
        }
      }

      const nextLayer = { ...layer, source, inputSettings: nextInputSettings };
      const nextGraph = isClearing
        ? pruneLayerGraph(nextLayer, baseGraph)
        : isTypeChange
          ? autoWireNewNode(nextLayer, baseGraph, 'source')
          : pruneLayerGraph(nextLayer, baseGraph);
      return {
        layers: {
          ...state.layers,
          [layerId]: { ...nextLayer, graph: nextGraph }
        },
        isDirty: true
      };
    }),

  addEffect: (layerId, effect) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      const nextLayer = { ...layer, effects: [...layer.effects, effect] };
      const nextGraph = effect.id
        ? autoWireNewNode(nextLayer, layer.graph, effect.id)
        : pruneLayerGraph(nextLayer, layer.graph);
      return {
        layers: {
          ...state.layers,
          [layerId]: { ...nextLayer, graph: nextGraph }
        },
        isDirty: true
      };
    }),
  
  updateEffect: (layerId, effectId, updates) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      const targetEffect = layer.effects.find(e => e.id === effectId);
      if (targetEffect) {
        const tl = useTimelineStore.getState();
        for (const [key, val] of Object.entries(updates as Record<string, any>)) {
          if (typeof val === 'number' && Number.isFinite(val)) {
            tl.recordOrOverrideEffectParam(layerId, effectId, key, val, {
              label: `${targetEffect.type}.${key}`,
            });
          }
        }
      }
      const effects = layer.effects.map(e => e.id === effectId ? { ...e, ...updates } as AnyEffect : e);
      return { layers: { ...state.layers, [layerId]: { ...layer, effects } }, isDirty: true };
    }),

  removeEffect: (layerId, effectId) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      AudioEngine.getInstance().disconnectNode(effectId);

      let nextInputSettings = layer.inputSettings;
      if (nextInputSettings) {
        const pruned: Record<string, PortSettings> = {};
        for (const [k, v] of Object.entries(nextInputSettings)) {
          if (!k.startsWith(`${effectId}.`)) pruned[k] = v;
        }
        nextInputSettings = pruned;
      }

      const nextLayer = {
        ...layer,
        effects: layer.effects.filter(e => e.id !== effectId),
        inputSettings: nextInputSettings,
      };
      const nextGraph = removeNodeFromGraph(layer, nextLayer, effectId);
      return {
        layers: {
          ...state.layers,
          [layerId]: { ...nextLayer, graph: nextGraph }
        },
        isDirty: true
      };
    }),

  addModulator: (layerId, id, mod) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      const nextLayer = { ...layer, modulators: { ...layer.modulators, [id]: mod } };
      const nextGraph = pruneLayerGraph(nextLayer, layer.graph);
      return {
        layers: {
          ...state.layers,
          [layerId]: { ...nextLayer, graph: nextGraph }
        },
        isDirty: true
      };
    }),

  updateModulatorGlobal: (id, updates) =>
    set((state) => {
      const nextLayers = { ...state.layers };
      let changed = false;
      Object.entries(nextLayers).forEach(([layerId, layer]) => {
        if (layer.modulators && layer.modulators[id]) {
          nextLayers[layerId] = {
            ...layer,
            modulators: {
              ...layer.modulators,
              [id]: { ...layer.modulators[id], ...updates }
            }
          };
          changed = true;
        }
      });
      return changed ? { layers: nextLayers, isDirty: true } : {};
    }),

  removeModulator: (layerId, id) =>
    set((state) => {
      const layer = state.layers[layerId];
      if (!layer) return {};
      const nextModulators = { ...layer.modulators };
      delete nextModulators[id];

      let nextInputSettings = layer.inputSettings;
      if (nextInputSettings) {
        const pruned: Record<string, PortSettings> = {};
        for (const [k, v] of Object.entries(nextInputSettings)) {
          if (!k.startsWith(`${id}.`)) pruned[k] = v;
        }
        nextInputSettings = pruned;
      }

      const nextLayer = { ...layer, modulators: nextModulators, inputSettings: nextInputSettings };
      const nextGraph = removeNodeFromGraph(layer, nextLayer, id);
      return {
        layers: {
          ...state.layers,
          [layerId]: { ...nextLayer, graph: nextGraph }
        },
        isDirty: true
      };
    }),

  addInterLayerEdge: (edge) =>
    set((state) => ({ interLayerEdges: [...state.interLayerEdges, edge], isDirty: true })),

  removeInterLayerEdge: (id) =>
    set((state) => ({
      interLayerEdges: state.interLayerEdges.filter(e => e.id !== id),
      isDirty: true
    })),

  setActiveLayerId: (id) => set({ activeLayerId: id }),

  addMidiBinding: (binding) => set((state) => ({ midiBindings: [...state.midiBindings, binding] })),
  removeMidiBinding: (id) => set((state) => ({ midiBindings: state.midiBindings.filter(b => b.id !== id) })),
  updateMidiBinding: (id, updates) => set((state) => ({
    midiBindings: state.midiBindings.map(b => b.id === id ? { ...b, ...updates } : b)
  })),
  setMidiLearnTarget: (target) => set({ midiLearnTarget: target }),
  setMidiOverlayActive: (active) => set({ midiOverlayActive: active }),

  setSensorSystemDevice: (deviceId) =>
    set((state) => ({
      sensorSystem: {
        ...(state.sensorSystem || { enabled: true, sensors: [] }),
        deviceId,
      }
    })),

  setSensorSystemEnabled: (enabled) =>
    set((state) => ({
      sensorSystem: {
        ...(state.sensorSystem || { deviceId: '', sensors: [] }),
        enabled,
      }
    })),

  setSensorSystemMirror: (mirror) =>
    set((state) => ({
      sensorSystem: {
        ...(state.sensorSystem || { deviceId: '', enabled: true, sensors: [] }),
        mirror,
      },
      isDirty: true
    })),

  addSensorZone: (zone) =>
    set((state) => {
      const current = state.sensorSystem || { deviceId: '', enabled: true, sensors: [] };
      return {
        sensorSystem: {
          ...current,
          sensors: [...current.sensors, zone],
        }
      };
    }),

  updateSensorZone: (id, updates) =>
    set((state) => {
      const current = state.sensorSystem || { deviceId: '', enabled: true, sensors: [] };
      return {
        sensorSystem: {
          ...current,
          sensors: current.sensors.map(s => s.id === id ? { ...s, ...updates } : s),
        }
      };
    }),

  removeSensorZone: (id) =>
    set((state) => {
      const current = state.sensorSystem || { deviceId: '', enabled: true, sensors: [] };
      return {
        sensorSystem: {
          ...current,
          sensors: current.sensors.filter(s => s.id !== id),
        }
      };
    }),

  reorderSensorZones: (fromIndex, toIndex) =>
    set((state) => {
      const current = state.sensorSystem || { deviceId: '', enabled: true, sensors: [] };
      const nextSensors = [...current.sensors];
      const [moved] = nextSensors.splice(fromIndex, 1);
      nextSensors.splice(toIndex, 0, moved);
      return {
        sensorSystem: {
          ...current,
          sensors: nextSensors,
        }
      };
    }),
}));

if (typeof window !== 'undefined') {
  (window as any).__TERPSICHORE_STORE__ = useEngineStore;
}

