import { create } from 'zustand';
import {
  AutomationKeyframe,
  AutomationLane,
  HoldMarker,
  InterpolationMode,
  TrackClip,
  evaluateLaneValue,
  evaluateTrackClipEnvelope,
  findCrossedHoldMarker,
} from '../utils/timelineEngine';

export interface TimelineStoreState {
  playheadSec: number;
  durationSec: number;
  isPlaying: boolean;
  isWaitingAtHold: boolean;
  activeHoldMarkerId: string | null;
  lastPassedHoldMarkerId: string | null;
  rulerMode: 'time' | 'beats';
  bpm: number;
  automationMode: 'read' | 'write';
  zoomPxPerSec: number;
  referenceAudioLayerId: string | null;

  lanes: AutomationLane[];
  clips: TrackClip[];
  holdMarkers: HoldMarker[];

  /**
   * Temporary live overrides applied during READ mode playback.
   * Key format: `${layerId}::alpha` or `${layerId}::${effectId}::${paramKey}`
   * Cleared on seek/stop/rewind so authored curves are preserved.
   */
  liveOverrides: Record<string, number>;

  // Transport Actions
  play: () => void;
  pause: () => void;
  stop: () => void;
  seek: (timeSec: number) => void;
  continueFromHold: () => void;
  tickPlayback: (dtSec: number) => void;

  // Settings
  setDurationSec: (sec: number) => void;
  setRulerMode: (mode: 'time' | 'beats') => void;
  setBpm: (bpm: number) => void;
  setAutomationMode: (mode: 'read' | 'write') => void;
  setZoomPxPerSec: (px: number) => void;
  setReferenceAudioLayerId: (layerId: string | null) => void;

  // Hold Markers
  addHoldMarker: (timeSec: number, label?: string) => void;
  removeHoldMarker: (id: string) => void;
  toggleHoldMarker: (id: string) => void;

  // Clips
  addClip: (layerId: string, startSec: number, endSec: number) => void;
  updateClip: (id: string, updates: Partial<TrackClip>) => void;
  removeClip: (id: string) => void;

  // Automation Lanes & Keyframes
  ensureAlphaLane: (layerId: string) => AutomationLane;
  addParamLane: (lane: Omit<AutomationLane, 'id' | 'keyframes' | 'enabled'>, initialValue?: number) => string;
  removeLane: (laneId: string) => void;
  toggleLaneEnabled: (laneId: string) => void;
  upsertKeyframe: (
    laneId: string,
    timeSec: number,
    value: number,
    interpolation?: InterpolationMode
  ) => void;
  updateKeyframe: (laneId: string, keyframeId: string, updates: Partial<AutomationKeyframe>) => void;
  removeKeyframe: (laneId: string, keyframeId: string) => void;

  // Read / Write Live Resolution
  recordOrOverrideAlpha: (layerId: string, value: number) => void;
  recordOrOverrideEffectParam: (
    layerId: string,
    effectId: string,
    paramKey: string,
    value: number,
    meta?: { label?: string; min?: number; max?: number }
  ) => void;
  clearLiveOverrides: () => void;

  // Fast evaluators used by Renderer at 60fps
  resolveLayerEffectiveOpacity: (layerId: string, baseOpacity: number) => number;
  resolveParamValue: (layerId: string, nodeId: string, paramKey: string) => number | null;
}

const MERGE_TIME_TOLERANCE_SEC = 0.08;

export function makeAlphaOverrideKey(layerId: string): string {
  return `${layerId}::alpha`;
}

export function makeParamOverrideKey(layerId: string, effectId: string, paramKey: string): string {
  return `${layerId}::${effectId}::${paramKey}`;
}

export const useTimelineStore = create<TimelineStoreState>((set, get) => ({
  playheadSec: 0,
  durationSec: 60,
  isPlaying: false,
  isWaitingAtHold: false,
  activeHoldMarkerId: null,
  lastPassedHoldMarkerId: null,
  rulerMode: 'time',
  bpm: 120,
  automationMode: 'read',
  zoomPxPerSec: 36,
  referenceAudioLayerId: null,

  lanes: [],
  clips: [],
  holdMarkers: [],
  liveOverrides: {},

  play: () =>
    set((state) => ({
      isPlaying: true,
      isWaitingAtHold: false,
      activeHoldMarkerId: null,
      playheadSec: state.playheadSec >= state.durationSec ? 0 : state.playheadSec,
    })),

  pause: () => set({ isPlaying: false }),

  stop: () =>
    set({
      isPlaying: false,
      isWaitingAtHold: false,
      activeHoldMarkerId: null,
      lastPassedHoldMarkerId: null,
      playheadSec: 0,
      liveOverrides: {},
    }),

  seek: (timeSec: number) =>
    set((state) => ({
      playheadSec: Math.max(0, Math.min(state.durationSec, timeSec)),
      isWaitingAtHold: false,
      activeHoldMarkerId: null,
      lastPassedHoldMarkerId: null,
      liveOverrides: {},
    })),

  continueFromHold: () =>
    set((state) => ({
      isWaitingAtHold: false,
      isPlaying: true,
      lastPassedHoldMarkerId: state.activeHoldMarkerId,
      activeHoldMarkerId: null,
    })),

  tickPlayback: (dtSec: number) => {
    const state = get();
    if (!state.isPlaying || state.isWaitingAtHold || dtSec <= 0) return;

    const prev = state.playheadSec;
    const next = Math.min(state.durationSec, prev + dtSec);

    const crossedHold = findCrossedHoldMarker(
      state.holdMarkers,
      prev,
      next,
      state.lastPassedHoldMarkerId
    );

    if (crossedHold) {
      set({
        playheadSec: crossedHold.timeSec,
        isWaitingAtHold: true,
        activeHoldMarkerId: crossedHold.id,
      });
      return;
    }

    if (next >= state.durationSec) {
      set({
        playheadSec: state.durationSec,
        isPlaying: false,
      });
      return;
    }

    set({
      playheadSec: next,
      lastPassedHoldMarkerId: null,
    });
  },

  setDurationSec: (sec) => set({ durationSec: Math.max(5, Math.min(3600, sec)) }),
  setRulerMode: (rulerMode) => set({ rulerMode }),
  setBpm: (bpm) => set({ bpm: Math.max(30, Math.min(300, bpm)) }),
  setAutomationMode: (automationMode) => set({ automationMode }),
  setZoomPxPerSec: (zoomPxPerSec) => set({ zoomPxPerSec: Math.max(8, Math.min(200, zoomPxPerSec)) }),
  setReferenceAudioLayerId: (referenceAudioLayerId) => set({ referenceAudioLayerId }),

  addHoldMarker: (timeSec, label) =>
    set((state) => {
      const clamped = Math.max(0, Math.min(state.durationSec, timeSec));
      const marker: HoldMarker = {
        id: `hold_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timeSec: clamped,
        label: label || `Cue ${state.holdMarkers.length + 1}`,
        enabled: true,
      };
      return { holdMarkers: [...state.holdMarkers, marker] };
    }),

  removeHoldMarker: (id) =>
    set((state) => ({
      holdMarkers: state.holdMarkers.filter((m) => m.id !== id),
      ...(state.activeHoldMarkerId === id
        ? { isWaitingAtHold: false, activeHoldMarkerId: null }
        : {}),
    })),

  toggleHoldMarker: (id) =>
    set((state) => ({
      holdMarkers: state.holdMarkers.map((m) =>
        m.id === id ? { ...m, enabled: !m.enabled } : m
      ),
    })),

  addClip: (layerId, startSec, endSec) =>
    set((state) => {
      const s = Math.max(0, Math.min(state.durationSec - 0.5, startSec));
      const e = Math.max(s + 0.5, Math.min(state.durationSec, endSec));
      const clip: TrackClip = {
        id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        layerId,
        startSec: s,
        endSec: e,
        fadeInSec: Math.min(1.0, (e - s) * 0.2),
        fadeOutSec: Math.min(1.0, (e - s) * 0.2),
      };
      return { clips: [...state.clips, clip] };
    }),

  updateClip: (id, updates) =>
    set((state) => ({
      clips: state.clips.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    })),

  removeClip: (id) =>
    set((state) => ({
      clips: state.clips.filter((c) => c.id !== id),
    })),

  ensureAlphaLane: (layerId) => {
    const existing = get().lanes.find(
      (l) => l.layerId === layerId && l.targetType === 'layer_alpha'
    );
    if (existing) return existing;
    const lane: AutomationLane = {
      id: `lane_alpha_${layerId}`,
      layerId,
      targetType: 'layer_alpha',
      paramKey: 'opacity',
      label: 'Alpha',
      min: 0,
      max: 1,
      keyframes: [],
      enabled: true,
    };
    set((state) => ({ lanes: [...state.lanes, lane] }));
    return lane;
  },

  addParamLane: (laneSpec, initialValue) => {
    const existing = get().lanes.find(
      (l) =>
        l.layerId === laneSpec.layerId &&
        l.targetType === laneSpec.targetType &&
        l.effectId === laneSpec.effectId &&
        l.paramKey === laneSpec.paramKey
    );
    if (existing) return existing.id;

    const id = `lane_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const keyframes: AutomationKeyframe[] =
      typeof initialValue === 'number'
        ? [
            {
              id: `kf_${Date.now()}`,
              timeSec: 0,
              value: initialValue,
              interpolation: 'linear',
            },
          ]
        : [];
    const newLane: AutomationLane = {
      ...laneSpec,
      id,
      keyframes,
      enabled: true,
    };
    set((state) => ({ lanes: [...state.lanes, newLane] }));
    return id;
  },

  removeLane: (laneId) =>
    set((state) => ({
      lanes: state.lanes.filter((l) => l.id !== laneId),
    })),

  toggleLaneEnabled: (laneId) =>
    set((state) => ({
      lanes: state.lanes.map((l) => (l.id === laneId ? { ...l, enabled: !l.enabled } : l)),
    })),

  upsertKeyframe: (laneId, timeSec, value, interpolation = 'linear') =>
    set((state) => ({
      lanes: state.lanes.map((lane) => {
        if (lane.id !== laneId) return lane;
        const clampedTime = Math.max(0, Math.min(state.durationSec, timeSec));
        const clampedVal = Math.max(lane.min, Math.min(lane.max, value));
        const existingIdx = lane.keyframes.findIndex(
          (kf) => Math.abs(kf.timeSec - clampedTime) <= MERGE_TIME_TOLERANCE_SEC
        );
        if (existingIdx >= 0) {
          const updated = [...lane.keyframes];
          updated[existingIdx] = {
            ...updated[existingIdx],
            timeSec: clampedTime,
            value: clampedVal,
          };
          return { ...lane, keyframes: updated };
        }
        const newKf: AutomationKeyframe = {
          id: `kf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timeSec: clampedTime,
          value: clampedVal,
          interpolation,
        };
        return {
          ...lane,
          keyframes: [...lane.keyframes, newKf].sort((a, b) => a.timeSec - b.timeSec),
        };
      }),
    })),

  updateKeyframe: (laneId, keyframeId, updates) =>
    set((state) => ({
      lanes: state.lanes.map((lane) => {
        if (lane.id !== laneId) return lane;
        const updated = lane.keyframes
          .map((kf) => {
            if (kf.id !== keyframeId) return kf;
            const nextTime =
              updates.timeSec !== undefined
                ? Math.max(0, Math.min(state.durationSec, updates.timeSec))
                : kf.timeSec;
            const nextVal =
              updates.value !== undefined
                ? Math.max(lane.min, Math.min(lane.max, updates.value))
                : kf.value;
            return { ...kf, ...updates, timeSec: nextTime, value: nextVal };
          })
          .sort((a, b) => a.timeSec - b.timeSec);
        return { ...lane, keyframes: updated };
      }),
    })),

  removeKeyframe: (laneId, keyframeId) =>
    set((state) => ({
      lanes: state.lanes.map((lane) =>
        lane.id === laneId
          ? { ...lane, keyframes: lane.keyframes.filter((kf) => kf.id !== keyframeId) }
          : lane
      ),
    })),

  recordOrOverrideAlpha: (layerId, value) => {
    const state = get();
    const clamped = Math.max(0, Math.min(1, value));
    if (state.automationMode === 'write') {
      const lane = state.ensureAlphaLane(layerId);
      state.upsertKeyframe(lane.id, state.playheadSec, clamped, 'linear');
      // Remove any stale live override so the written curve takes effect immediately
      const key = makeAlphaOverrideKey(layerId);
      if (key in get().liveOverrides) {
        const next = { ...get().liveOverrides };
        delete next[key];
        set({ liveOverrides: next });
      }
      return;
    }

    // READ mode: if an enabled alpha lane with keyframes exists, store temporary live override
    const alphaLane = state.lanes.find(
      (l) => l.layerId === layerId && l.targetType === 'layer_alpha' && l.enabled && l.keyframes.length > 0
    );
    if (alphaLane) {
      set((s) => ({
        liveOverrides: { ...s.liveOverrides, [makeAlphaOverrideKey(layerId)]: clamped },
      }));
    }
  },

  recordOrOverrideEffectParam: (layerId, effectId, paramKey, value, meta) => {
    const state = get();
    if (state.automationMode === 'write') {
      const laneId = state.addParamLane({
        layerId,
        targetType: 'effect_param',
        effectId,
        paramKey,
        label: meta?.label || paramKey,
        min: meta?.min ?? 0,
        max: meta?.max ?? 1,
      });
      state.upsertKeyframe(laneId, state.playheadSec, value, 'linear');
      const key = makeParamOverrideKey(layerId, effectId, paramKey);
      if (key in get().liveOverrides) {
        const next = { ...get().liveOverrides };
        delete next[key];
        set({ liveOverrides: next });
      }
      return;
    }

    // READ mode: temporary live override only if this parameter is automated
    const lane = state.lanes.find(
      (l) =>
        l.layerId === layerId &&
        l.targetType === 'effect_param' &&
        l.effectId === effectId &&
        l.paramKey === paramKey &&
        l.enabled &&
        l.keyframes.length > 0
    );
    if (lane) {
      set((s) => ({
        liveOverrides: {
          ...s.liveOverrides,
          [makeParamOverrideKey(layerId, effectId, paramKey)]: value,
        },
      }));
    }
  },

  clearLiveOverrides: () => set({ liveOverrides: {} }),

  resolveLayerEffectiveOpacity: (layerId, baseOpacity) => {
    const state = get();
    const overrideKey = makeAlphaOverrideKey(layerId);
    let alpha = baseOpacity;

    if (overrideKey in state.liveOverrides) {
      alpha = state.liveOverrides[overrideKey];
    } else {
      const alphaLane = state.lanes.find(
        (l) => l.layerId === layerId && l.targetType === 'layer_alpha'
      );
      if (alphaLane) {
        const evaluated = evaluateLaneValue(alphaLane, state.playheadSec);
        if (evaluated !== null) {
          alpha = evaluated;
        }
      }
    }

    const layerClips = state.clips.filter((c) => c.layerId === layerId);
    const clipEnv = evaluateTrackClipEnvelope(layerClips, state.playheadSec);
    return Math.max(0, Math.min(1, alpha * clipEnv));
  },

  resolveParamValue: (layerId, nodeId, paramKey) => {
    const state = get();
    const overrideKey = makeParamOverrideKey(layerId, nodeId, paramKey);
    if (overrideKey in state.liveOverrides) {
      return state.liveOverrides[overrideKey];
    }
    const lane = state.lanes.find(
      (l) =>
        l.layerId === layerId &&
        l.targetType === 'effect_param' &&
        l.effectId === nodeId &&
        l.paramKey === paramKey
    );
    if (!lane) return null;
    return evaluateLaneValue(lane, state.playheadSec);
  },
}));
