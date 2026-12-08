import React, { useRef, useState } from 'react';
import {
  AutomationKeyframe,
  AutomationLane,
  evaluateLaneValue,
  nextInterpolationMode,
} from '../../utils/timelineEngine';

interface AutomationLaneSvgProps {
  lane: AutomationLane;
  durationSec: number;
  widthPx: number;
  heightPx: number;
  accentColor?: string;
  liveOverrideValue?: number;
  onUpsertKeyframe: (timeSec: number, value: number) => void;
  onUpdateKeyframe: (kfId: string, updates: Partial<AutomationKeyframe>) => void;
  onRemoveKeyframe: (kfId: string) => void;
}

export function AutomationLaneSvg({
  lane,
  durationSec,
  widthPx,
  heightPx,
  accentColor = '#4a9eff',
  liveOverrideValue,
  onUpsertKeyframe,
  onUpdateKeyframe,
  onRemoveKeyframe,
}: AutomationLaneSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const padY = 6;
  const innerH = Math.max(8, heightPx - padY * 2);
  const range = Math.max(0.0001, lane.max - lane.min);

  const timeToX = (t: number) => (Math.max(0, Math.min(durationSec, t)) / Math.max(0.001, durationSec)) * widthPx;
  const valToY = (v: number) => {
    const norm = Math.max(0, Math.min(1, (v - lane.min) / range));
    return padY + (1 - norm) * innerH;
  };
  const clientToTimeVal = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { timeSec: 0, value: lane.min };
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const y = Math.max(padY, Math.min(rect.height - padY, clientY - rect.top));
    const timeSec = (x / Math.max(1, rect.width)) * durationSec;
    const norm = 1 - (y - padY) / innerH;
    const value = lane.min + Math.max(0, Math.min(1, norm)) * range;
    return { timeSec, value };
  };

  // Sample curve path across width for accurate eased & step segments
  const buildCurvePath = () => {
    if (lane.keyframes.length === 0) return { line: '', fill: '' };
    const samples = Math.max(60, Math.min(400, Math.floor(widthPx / 4)));
    const pts: string[] = [];
    for (let i = 0; i <= samples; i++) {
      const t = (i / samples) * durationSec;
      const v = evaluateLaneValue(lane, t);
      if (v === null) continue;
      pts.push(`${timeToX(t).toFixed(1)},${valToY(v).toFixed(1)}`);
    }
    if (pts.length === 0) return { line: '', fill: '' };
    const line = `M ${pts.join(' L ')}`;
    const fill = `${line} L ${widthPx.toFixed(1)},${heightPx.toFixed(1)} L 0,${heightPx.toFixed(1)} Z`;
    return { line, fill };
  };

  const { line, fill } = buildCurvePath();

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingId) return;
    const { timeSec, value } = clientToTimeVal(e.clientX, e.clientY);
    onUpdateKeyframe(draggingId, { timeSec, value });
  };

  const handlePointerUp = () => {
    if (draggingId) setDraggingId(null);
  };

  return (
    <svg
      ref={svgRef}
      width={widthPx}
      height={heightPx}
      style={{ display: 'block', cursor: draggingId ? 'grabbing' : 'crosshair' }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        const { timeSec, value } = clientToTimeVal(e.clientX, e.clientY);
        onUpsertKeyframe(timeSec, value);
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Subtle horizontal midline */}
      <line
        x1={0}
        y1={heightPx / 2}
        x2={widthPx}
        y2={heightPx / 2}
        stroke="rgba(255,255,255,0.06)"
        strokeDasharray="3 3"
      />

      {fill && (
        <path
          d={fill}
          fill={lane.enabled ? accentColor : '#666'}
          fillOpacity={lane.enabled ? 0.14 : 0.05}
        />
      )}
      {line && (
        <path
          d={line}
          fill="none"
          stroke={lane.enabled ? accentColor : '#666'}
          strokeWidth={1.6}
          strokeDasharray={lane.enabled ? undefined : '4 3'}
        />
      )}

      {/* Live Override Indicator Line */}
      {typeof liveOverrideValue === 'number' && (
        <line
          x1={0}
          y1={valToY(liveOverrideValue)}
          x2={widthPx}
          y2={valToY(liveOverrideValue)}
          stroke="#f59e0b"
          strokeWidth={1.2}
          strokeDasharray="4 2"
        />
      )}

      {/* Keyframe Handles */}
      {lane.keyframes.map((kf) => {
        const cx = timeToX(kf.timeSec);
        const cy = valToY(kf.value);
        const isStep = kf.interpolation === 'step';
        return (
          <g key={kf.id}>
            {isStep ? (
              <rect
                x={cx - 4.5}
                y={cy - 4.5}
                width={9}
                height={9}
                fill={draggingId === kf.id ? '#fff' : '#f59e0b'}
                stroke="#0e0f12"
                strokeWidth={1.5}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.button === 2) return;
                  if (e.shiftKey) {
                    onUpdateKeyframe(kf.id, {
                      interpolation: nextInterpolationMode(kf.interpolation),
                    });
                    return;
                  }
                  setDraggingId(kf.id);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onRemoveKeyframe(kf.id);
                }}
              >
                <title>{`${kf.timeSec.toFixed(2)}s = ${kf.value.toFixed(2)} [${kf.interpolation}] (Shift+Click: curve, Right-Click: delete)`}</title>
              </rect>
            ) : (
              <circle
                cx={cx}
                cy={cy}
                r={4.5}
                fill={draggingId === kf.id ? '#fff' : accentColor}
                stroke="#0e0f12"
                strokeWidth={1.5}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.button === 2) return;
                  if (e.shiftKey) {
                    onUpdateKeyframe(kf.id, {
                      interpolation: nextInterpolationMode(kf.interpolation),
                    });
                    return;
                  }
                  setDraggingId(kf.id);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onRemoveKeyframe(kf.id);
                }}
              >
                <title>{`${kf.timeSec.toFixed(2)}s = ${kf.value.toFixed(2)} [${kf.interpolation}] (Shift+Click: curve, Right-Click: delete)`}</title>
              </circle>
            )}
          </g>
        );
      })}
    </svg>
  );
}
