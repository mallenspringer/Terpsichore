import { describe, it, expect } from 'vitest';
import {
  AutomationLane,
  HoldMarker,
  TrackClip,
  evaluateLaneValue,
  evaluateTrackClipEnvelope,
  findCrossedHoldMarker,
  formatBeats,
  formatTimecode,
} from '../timelineEngine';

describe('timelineEngine', () => {
  it('evaluates linear, step, and ease keyframes accurately', () => {
    const lane: AutomationLane = {
      id: 'l1',
      layerId: 'layer1',
      targetType: 'layer_alpha',
      paramKey: 'opacity',
      label: 'Alpha',
      min: 0,
      max: 1,
      enabled: true,
      keyframes: [
        { id: 'k1', timeSec: 0, value: 0, interpolation: 'linear' },
        { id: 'k2', timeSec: 2, value: 1, interpolation: 'step' },
        { id: 'k3', timeSec: 4, value: 0.25, interpolation: 'linear' },
      ],
    };

    expect(evaluateLaneValue(lane, 0)).toBeCloseTo(0);
    expect(evaluateLaneValue(lane, 1)).toBeCloseTo(0.5);
    expect(evaluateLaneValue(lane, 2)).toBeCloseTo(1);
    // Step holds previous value until next keyframe
    expect(evaluateLaneValue(lane, 3.5)).toBeCloseTo(1);
    expect(evaluateLaneValue(lane, 4)).toBeCloseTo(0.25);
    expect(evaluateLaneValue(lane, 10)).toBeCloseTo(0.25);
  });

  it('returns 1.0 when a track has no clips (always-on), and applies fade ramps when clips exist', () => {
    expect(evaluateTrackClipEnvelope([], 5)).toBe(1);

    const clips: TrackClip[] = [
      { id: 'c1', layerId: 'l1', startSec: 2, endSec: 10, fadeInSec: 2, fadeOutSec: 2 },
    ];
    expect(evaluateTrackClipEnvelope(clips, 1)).toBe(0);
    expect(evaluateTrackClipEnvelope(clips, 3)).toBeCloseTo(0.5);
    expect(evaluateTrackClipEnvelope(clips, 5)).toBeCloseTo(1);
    expect(evaluateTrackClipEnvelope(clips, 9)).toBeCloseTo(0.5);
    expect(evaluateTrackClipEnvelope(clips, 11)).toBe(0);
  });

  it('detects crossed HoldMarkers and respects ignoredMarkerId on resume', () => {
    const markers: HoldMarker[] = [
      { id: 'h1', timeSec: 5, label: 'Cue 1', enabled: true },
      { id: 'h2', timeSec: 10, label: 'Cue 2', enabled: false },
    ];

    expect(findCrossedHoldMarker(markers, 4.9, 5.1)?.id).toBe('h1');
    expect(findCrossedHoldMarker(markers, 5.0, 5.1, 'h1')).toBeNull();
    expect(findCrossedHoldMarker(markers, 9.9, 10.1)).toBeNull();
  });

  it('formats timecode and musical bars/beats', () => {
    expect(formatTimecode(65.25)).toBe('01:05.25');
    expect(formatBeats(2.0, 120)).toBe('2.1.1');
  });
});
