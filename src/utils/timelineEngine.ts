import { LayerState } from '../state/types';

export type InterpolationMode = 'linear' | 'step' | 'ease-in' | 'ease-out' | 'ease-in-out';

export interface AutomationKeyframe {
  id: string;
  timeSec: number;
  value: number;
  interpolation: InterpolationMode;
}

export interface AutomationLane {
  id: string;
  layerId: string;
  targetType: 'layer_alpha' | 'effect_param';
  effectId?: string;
  paramKey: string;
  label: string;
  min: number;
  max: number;
  keyframes: AutomationKeyframe[];
  enabled: boolean;
}

export interface TrackClip {
  id: string;
  layerId: string;
  startSec: number;
  endSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  label?: string;
}

export interface HoldMarker {
  id: string;
  timeSec: number;
  label: string;
  enabled: boolean;
}

export interface AutomatableParamDescriptor {
  effectId: string;
  effectType: string;
  paramKey: string;
  label: string;
  currentValue: number;
  min: number;
  max: number;
}

export const INTERPOLATION_CYCLE: InterpolationMode[] = [
  'linear',
  'step',
  'ease-in-out',
  'ease-in',
  'ease-out',
];

export function nextInterpolationMode(mode: InterpolationMode): InterpolationMode {
  const idx = INTERPOLATION_CYCLE.indexOf(mode);
  return INTERPOLATION_CYCLE[(idx + 1) % INTERPOLATION_CYCLE.length];
}

function applyEasing(t: number, mode: InterpolationMode): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (mode) {
    case 'step':
      return clamped >= 1 ? 1 : 0;
    case 'ease-in':
      return clamped * clamped;
    case 'ease-out':
      return 1 - (1 - clamped) * (1 - clamped);
    case 'ease-in-out':
      return clamped < 0.5
        ? 2 * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
    case 'linear':
    default:
      return clamped;
  }
}

/**
 * Evaluates an AutomationLane at `timeSec`.
 * Returns `null` if the lane is disabled or has no keyframes.
 */
export function evaluateLaneValue(lane: AutomationLane, timeSec: number): number | null {
  if (!lane.enabled || lane.keyframes.length === 0) return null;

  const sorted = [...lane.keyframes].sort((a, b) => a.timeSec - b.timeSec);
  if (timeSec <= sorted[0].timeSec) {
    return sorted[0].value;
  }
  const last = sorted[sorted.length - 1];
  if (timeSec >= last.timeSec) {
    return last.value;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (timeSec >= a.timeSec && timeSec <= b.timeSec) {
      const span = b.timeSec - a.timeSec;
      if (span <= 0.000001) return b.value;
      const t = (timeSec - a.timeSec) / span;
      if (a.interpolation === 'step') {
        return a.value;
      }
      const eased = applyEasing(t, a.interpolation);
      return a.value + (b.value - a.value) * eased;
    }
  }

  return last.value;
}

/**
 * Evaluates a track's clip envelope multiplier in [0, 1] at `timeSec`.
 * - If a track has NO clips, returns 1.0 (always-on mode).
 * - If a track has one or more clips, returns 0.0 outside all clips, and applies
 *   smooth fade-in/fade-out ramps at clip edges.
 */
export function evaluateTrackClipEnvelope(clipsForLayer: TrackClip[], timeSec: number): number {
  if (!clipsForLayer || clipsForLayer.length === 0) return 1.0;

  let maxEnv = 0;
  for (const clip of clipsForLayer) {
    if (timeSec < clip.startSec || timeSec > clip.endSec) continue;
    const len = Math.max(0.0001, clip.endSec - clip.startSec);
    const localT = timeSec - clip.startSec;
    const remainingT = clip.endSec - timeSec;

    let env = 1.0;
    if (clip.fadeInSec > 0 && localT < clip.fadeInSec) {
      env = Math.min(env, localT / Math.min(clip.fadeInSec, len));
    }
    if (clip.fadeOutSec > 0 && remainingT < clip.fadeOutSec) {
      env = Math.min(env, remainingT / Math.min(clip.fadeOutSec, len));
    }
    if (env > maxEnv) maxEnv = env;
  }

  return Math.max(0, Math.min(1, maxEnv));
}

/**
 * Detects the first enabled HoldMarker crossed while advancing from `prevTimeSec` to `nextTimeSec`.
 */
export function findCrossedHoldMarker(
  markers: HoldMarker[],
  prevTimeSec: number,
  nextTimeSec: number,
  ignoredMarkerId?: string | null
): HoldMarker | null {
  if (nextTimeSec <= prevTimeSec || markers.length === 0) return null;

  const crossed = markers
    .filter(
      m =>
        m.enabled &&
        m.id !== ignoredMarkerId &&
        m.timeSec >= prevTimeSec - 0.0001 &&
        m.timeSec <= nextTimeSec &&
        m.timeSec > prevTimeSec - 0.00001
    )
    .sort((a, b) => a.timeSec - b.timeSec);

  return crossed[0] ?? null;
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const wholeSec = Math.floor(rem);
  const centis = Math.floor((rem - wholeSec) * 100);
  return `${mins.toString().padStart(2, '0')}:${wholeSec.toString().padStart(2, '0')}.${centis
    .toString()
    .padStart(2, '0')}`;
}

export function formatBeats(sec: number, bpm: number): string {
  const safeSec = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const safeBpm = Math.max(20, Number.isFinite(bpm) ? bpm : 120);
  const totalBeats = (safeSec * safeBpm) / 60;
  const bar = Math.floor(totalBeats / 4) + 1;
  const beat = Math.floor(totalBeats % 4) + 1;
  const sub = Math.floor((totalBeats % 1) * 4) + 1;
  return `${bar}.${beat}.${sub}`;
}

const SKIP_PARAM_KEYS = new Set([
  'id',
  'type',
  'active',
  'portCount',
  'seed',
  'activeBankIndex',
  'activeDirIndex',
  'activeCardIndex',
]);

/**
 * Discovers numeric parameters on a layer's effects that can be exposed as automation lanes.
 */
export function discoverAutomatableParams(layer: LayerState | undefined): AutomatableParamDescriptor[] {
  if (!layer) return [];
  const results: AutomatableParamDescriptor[] = [];

  for (const eff of layer.effects || []) {
    if (!eff.id) continue;
    const effAny = eff as Record<string, any>;
    for (const [key, val] of Object.entries(effAny)) {
      if (SKIP_PARAM_KEYS.has(key)) continue;
      if (typeof val !== 'number' || !Number.isFinite(val)) continue;

      let min = 0;
      let max = 1;
      if (key.toLowerCase().includes('angle') || key.toLowerCase().includes('rot')) {
        min = -360;
        max = 360;
      } else if (val < 0) {
        min = Math.min(-1, Math.floor(val * 2));
        max = Math.max(1, Math.ceil(Math.abs(val) * 2));
      } else if (val > 1) {
        min = 0;
        max = Math.ceil(val * 2);
      }

      results.push({
        effectId: eff.id,
        effectType: eff.type,
        paramKey: key,
        label: `${eff.type}.${key}`,
        currentValue: val,
        min,
        max,
      });
    }
  }

  return results;
}
