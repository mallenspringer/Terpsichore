import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeComplementHex,
  hexToHsv,
  hsvToHex,
  hsvToRgb,
  hsvToWheelPoint,
  normalizeHex,
  wheelPointToHs,
} from '../../../utils/colorWheelUtils';
import './RadialColorWheel.css';

export type OpArtColorSlot = 'A' | 'B' | 'accent';

export interface RadialColorWheelProps {
  colorA: string;
  colorB: string;
  accentColor: string;
  colorBComplement: boolean;
  onChange: (patch: {
    colorA?: string;
    colorB?: string;
    accentColor?: string;
    colorBComplement?: boolean;
  }) => void;
}

const WHEEL_SIZE = 148;
const WHEEL_RADIUS = WHEEL_SIZE / 2;
const HANDLE_HIT_RADIUS = 13;

function getContrastInk(hex: string): string {
  const { s, v } = hexToHsv(hex);
  if (v > 0.62 && s < 0.65) return '#0b0f17';
  if (v > 0.78) return '#0b0f17';
  return '#f8fafc';
}

export const RadialColorWheel: React.FC<RadialColorWheelProps> = ({
  colorA,
  colorB,
  accentColor,
  colorBComplement,
  onChange,
}) => {
  const normA = normalizeHex(colorA, '#f7f7f2');
  const normB = normalizeHex(colorB, '#0c0c10');
  const normAcc = normalizeHex(accentColor, '#ff2a6d');

  const [activeSlot, setActiveSlot] = useState<OpArtColorSlot>('A');
  const [hexDraft, setHexDraft] = useState<string>(normA);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wheelBoxRef = useRef<HTMLDivElement | null>(null);
  const draggingSlotRef = useRef<OpArtColorSlot | null>(null);

  const activeHex = activeSlot === 'A' ? normA : activeSlot === 'B' ? normB : normAcc;

  useEffect(() => {
    setHexDraft(activeHex);
  }, [activeHex]);

  // Render the radial HSV wheel once on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pxSize = Math.round(WHEEL_SIZE * dpr);
    canvas.width = pxSize;
    canvas.height = pxSize;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(pxSize, pxSize);
    const data = img.data;
    const half = pxSize / 2;
    const rMax = half - dpr * 1.5;

    for (let y = 0; y < pxSize; y++) {
      const dy = y - half;
      for (let x = 0; x < pxSize; x++) {
        const dx = x - half;
        const dist = Math.hypot(dx, dy);
        const idx = (y * pxSize + x) * 4;
        if (dist > rMax + dpr) {
          data[idx + 3] = 0;
          continue;
        }
        const s = Math.min(1, dist / rMax);
        let h = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (h < 0) h += 360;
        const [r, g, b] = hsvToRgb(h, s, 1.0);
        const edgeAlpha = dist > rMax ? Math.max(0, 1 - (dist - rMax) / dpr) : 1;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = Math.round(edgeAlpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }, []);

  const hsvA = useMemo(() => hexToHsv(normA), [normA]);
  const hsvB = useMemo(() => hexToHsv(normB), [normB]);
  const hsvAcc = useMemo(() => hexToHsv(normAcc), [normAcc]);

  const ptA = useMemo(() => hsvToWheelPoint(hsvA.h, hsvA.s, WHEEL_RADIUS - 6), [hsvA]);
  const ptB = useMemo(() => hsvToWheelPoint(hsvB.h, hsvB.s, WHEEL_RADIUS - 6), [hsvB]);
  const ptAcc = useMemo(() => hsvToWheelPoint(hsvAcc.h, hsvAcc.s, WHEEL_RADIUS - 6), [hsvAcc]);

  const activeHsv = activeSlot === 'A' ? hsvA : activeSlot === 'B' ? hsvB : hsvAcc;

  const commitSlotHex = (slot: OpArtColorSlot, nextHex: string, unlockCompIfB = true) => {
    if (slot === 'A') {
      if (colorBComplement) {
        onChange({ colorA: nextHex, colorB: computeComplementHex(nextHex) });
      } else {
        onChange({ colorA: nextHex });
      }
    } else if (slot === 'B') {
      if (colorBComplement && unlockCompIfB) {
        onChange({ colorB: nextHex, colorBComplement: false });
      } else {
        onChange({ colorB: nextHex });
      }
    } else {
      onChange({ accentColor: nextHex });
    }
  };

  const applyWheelPointer = (clientX: number, clientY: number, slot: OpArtColorSlot) => {
    const box = wheelBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const dx = px - WHEEL_RADIUS;
    const dy = py - WHEEL_RADIUS;
    const { h, s } = wheelPointToHs(dx, dy, WHEEL_RADIUS - 6);

    const slotHsv = slot === 'A' ? hsvA : slot === 'B' ? hsvB : hsvAcc;
    let v = slotHsv.v;
    if (v < 0.08 && s > 0.25) {
      v = 0.85;
    }
    const nextHex = hsvToHex(h, s, v);
    commitSlotHex(slot, nextHex, true);
  };

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const box = wheelBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    // Hit-test existing handles first (active slot wins ties)
    const candidates: { slot: OpArtColorSlot; pt: { x: number; y: number } }[] = [
      { slot: activeSlot, pt: activeSlot === 'A' ? ptA : activeSlot === 'B' ? ptB : ptAcc },
      { slot: 'A', pt: ptA },
      { slot: 'B', pt: ptB },
      { slot: 'accent', pt: ptAcc },
    ];
    let targetSlot: OpArtColorSlot = activeSlot;
    let bestDist = HANDLE_HIT_RADIUS;
    for (const c of candidates) {
      const d = Math.hypot(px - c.pt.x, py - c.pt.y);
      if (d <= bestDist) {
        bestDist = d;
        targetSlot = c.slot;
      }
    }

    setActiveSlot(targetSlot);
    draggingSlotRef.current = targetSlot;
    e.currentTarget.setPointerCapture(e.pointerId);
    applyWheelPointer(e.clientX, e.clientY, targetSlot);
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSlotRef.current) return;
    e.stopPropagation();
    applyWheelPointer(e.clientX, e.clientY, draggingSlotRef.current);
  };

  const handleWheelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSlotRef.current) return;
    e.stopPropagation();
    draggingSlotRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleToggleComplement = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!colorBComplement) {
      onChange({
        colorBComplement: true,
        colorB: computeComplementHex(normA),
      });
    } else {
      onChange({ colorBComplement: false });
    }
  };

  const handleValueChange = (nextV: number) => {
    const nextHex = hsvToHex(activeHsv.h, activeHsv.s, nextV);
    commitSlotHex(activeSlot, nextHex, true);
  };

  const handleHexCommit = (raw: string) => {
    const trimmed = raw.trim();
    const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
      const norm = withHash.toLowerCase();
      commitSlotHex(activeSlot, norm, true);
      setHexDraft(norm);
    } else {
      setHexDraft(activeHex);
    }
  };

  const handleResetBW = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange({
      colorA: '#f7f7f2',
      colorB: '#0c0c10',
      colorBComplement: false,
    });
  };

  const ticks = useMemo(() => {
    const arr: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let deg = 0; deg < 360; deg += 30) {
      const rad = (deg * Math.PI) / 180;
      const rIn = WHEEL_RADIUS - 12;
      const rOut = WHEEL_RADIUS - 6;
      arr.push({
        x1: WHEEL_RADIUS + Math.cos(rad) * rIn,
        y1: WHEEL_RADIUS + Math.sin(rad) * rIn,
        x2: WHEEL_RADIUS + Math.cos(rad) * rOut,
        y2: WHEEL_RADIUS + Math.sin(rad) * rOut,
      });
    }
    return arr;
  }, []);

  const renderHandle = (
    slot: OpArtColorSlot,
    label: string,
    pt: { x: number; y: number },
    hex: string
  ) => {
    const isActive = activeSlot === slot;
    const isCompLocked = slot === 'B' && colorBComplement;
    const r = isActive ? 8.5 : 7;
    return (
      <g key={slot} className="rcw-handle-group" transform={`translate(${pt.x}, ${pt.y})`}>
        {isActive && (
          <circle r={r + 3.5} fill="none" stroke="#38bdf8" strokeWidth={1.6} opacity={0.9} />
        )}
        <circle
          r={r}
          fill={hex}
          stroke={isCompLocked ? '#38bdf8' : isActive ? '#ffffff' : '#0f172a'}
          strokeWidth={isCompLocked || isActive ? 2 : 1.5}
        />
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={7.5}
          fontWeight={700}
          fill={getContrastInk(hex)}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {label}
        </text>
      </g>
    );
  };

  return (
    <div
      className="rcw-root"
      onPointerDown={e => e.stopPropagation()}
      onMouseDown={e => e.stopPropagation()}
    >
      <div
        ref={wheelBoxRef}
        className="rcw-wheel-box"
        style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}
        onPointerDown={handleWheelPointerDown}
        onPointerMove={handleWheelPointerMove}
        onPointerUp={handleWheelPointerUp}
        onPointerCancel={handleWheelPointerUp}
      >
        <canvas ref={canvasRef} className="rcw-canvas" />
        <svg className="rcw-overlay" width={WHEEL_SIZE} height={WHEEL_SIZE} viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}>
          <circle
            cx={WHEEL_RADIUS}
            cy={WHEEL_RADIUS}
            r={(WHEEL_RADIUS - 6) * 0.5}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={0.8}
            strokeDasharray="2 2"
          />
          {ticks.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="rgba(15,23,42,0.45)"
              strokeWidth={1}
            />
          ))}
          <line
            x1={ptA.x}
            y1={ptA.y}
            x2={ptAcc.x}
            y2={ptAcc.y}
            stroke="rgba(255,255,255,0.35)"
            strokeWidth={1}
            strokeDasharray="2 3"
          />
          <line
            x1={ptA.x}
            y1={ptA.y}
            x2={ptB.x}
            y2={ptB.y}
            stroke={colorBComplement ? '#38bdf8' : 'rgba(255,255,255,0.6)'}
            strokeWidth={colorBComplement ? 1.6 : 1.1}
            strokeDasharray={colorBComplement ? '3 2' : '2 2'}
          />
          {renderHandle('accent', 'Ac', ptAcc, normAcc)}
          {renderHandle('B', 'B', ptB, normB)}
          {renderHandle('A', 'A', ptA, normA)}
        </svg>
      </div>

      <div className="rcw-slots">
        <button
          type="button"
          className={`rcw-slot-btn ${activeSlot === 'A' ? 'active' : ''}`}
          onClick={() => setActiveSlot('A')}
        >
          <span className="rcw-swatch" style={{ backgroundColor: normA }} />
          <span className="rcw-slot-name">Col A</span>
          <span className="rcw-slot-hex">{normA}</span>
        </button>

        <div className="rcw-slot-b-row">
          <button
            type="button"
            className={`rcw-slot-btn ${activeSlot === 'B' ? 'active' : ''}`}
            onClick={() => setActiveSlot('B')}
          >
            <span className="rcw-swatch" style={{ backgroundColor: normB }} />
            <span className="rcw-slot-name">Col B</span>
            <span className="rcw-slot-hex">{normB}</span>
          </button>
          <button
            type="button"
            className={`rcw-comp-btn ${colorBComplement ? 'active' : ''}`}
            title="Lock Color B to 180° complement of Color A"
            onClick={handleToggleComplement}
          >
            180° Comp
          </button>
        </div>

        <button
          type="button"
          className={`rcw-slot-btn ${activeSlot === 'accent' ? 'active' : ''}`}
          onClick={() => setActiveSlot('accent')}
        >
          <span className="rcw-swatch" style={{ backgroundColor: normAcc }} />
          <span className="rcw-slot-name">Accent</span>
          <span className="rcw-slot-hex">{normAcc}</span>
        </button>
      </div>

      <div className="rcw-controls">
        <div className="rcw-val-row">
          <span className="rcw-ctrl-label">Bright ({activeSlot === 'accent' ? 'Ac' : activeSlot})</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={activeHsv.v}
            onChange={e => handleValueChange(parseFloat(e.target.value))}
          />
          <span className="rcw-ctrl-num">{Math.round(activeHsv.v * 100)}%</span>
        </div>

        <div className="rcw-hex-row">
          <span className="rcw-ctrl-label">Hex</span>
          <input
            type="text"
            className="rcw-hex-input"
            value={hexDraft}
            maxLength={7}
            onChange={e => {
              const v = e.target.value;
              setHexDraft(v);
              if (/^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
                handleHexCommit(v);
              }
            }}
            onBlur={() => handleHexCommit(hexDraft)}
          />
          <button
            type="button"
            className="rcw-bw-btn"
            title="Reset Color A & B to high-contrast B&W"
            onClick={handleResetBW}
          >
            B&amp;W
          </button>
        </div>
      </div>
    </div>
  );
};
