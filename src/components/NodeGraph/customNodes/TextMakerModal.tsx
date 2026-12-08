import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { TextMakerEffect } from '../../../state/types';
import { useEngineStore } from '../../../state/store';
import { TextMakerRenderer, TextMakerLayoutMetrics } from '../../../renderer/TextMakerRenderer';
import './TextMakerModal.css';

export interface ResolvedPreviewPalette {
  colors: [number, number, number, number][];
  positions: number[];
  count: number;
  interpolation: number; // 0 = linear, 1 = step, 2 = smoothstep
}

export const MIN_TRANS_DURATION = 0.05;
export const MAX_TRANS_DURATION = 30.0;

export function durationToLogSlider(durSec: number): number {
  const clamped = Math.max(MIN_TRANS_DURATION, Math.min(MAX_TRANS_DURATION, durSec));
  return Math.log(clamped / MIN_TRANS_DURATION) / Math.log(MAX_TRANS_DURATION / MIN_TRANS_DURATION);
}

export function logSliderToDuration(t: number): number {
  const tc = Math.max(0, Math.min(1, t));
  const raw = MIN_TRANS_DURATION * Math.pow(MAX_TRANS_DURATION / MIN_TRANS_DURATION, tc);
  if (raw < 1) return Number(raw.toFixed(2));
  if (raw < 10) return Number(raw.toFixed(2));
  return Number(raw.toFixed(1));
}

interface TextMakerModalProps {
  effect: TextMakerEffect;
  externalText: string | null;
  hasPaletteIn: boolean;
  connectedPalette?: ResolvedPreviewPalette | null;
  hasVideoIn: boolean;
  onUpdate: (patch: Partial<TextMakerEffect>) => void;
  onClose: () => void;
}

type ColorChannelKey =
  | 'textColor'
  | 'textColorB'
  | 'headerColor'
  | 'outlineColor'
  | 'shadowColor'
  | 'extrudeColor'
  | 'glowColor'
  | 'backdropColor'
  | 'backdropBorderColor'
  | 'bgColorA'
  | 'bgColorB';

const COLOR_CHANNELS: { key: ColorChannelKey; label: string }[] = [
  { key: 'textColor', label: 'Text Fill' },
  { key: 'textColorB', label: 'Text Grad B' },
  { key: 'headerColor', label: 'Header L1' },
  { key: 'outlineColor', label: 'Outline' },
  { key: 'shadowColor', label: 'Shadow' },
  { key: 'extrudeColor', label: '3D Extrude' },
  { key: 'glowColor', label: 'Glow' },
  { key: 'backdropColor', label: 'Box Fill' },
  { key: 'backdropBorderColor', label: 'Box Border' },
  { key: 'bgColorA', label: 'BG Color A' },
  { key: 'bgColorB', label: 'BG Color B' }
];

// Authentic Videonics / NTSC 32-Swatch Hardware Palette
const VIDEONICS_SWATCHES: [number, number, number][] = [
  [1.0, 1.0, 1.0], [0.85, 0.85, 0.85], [0.65, 0.65, 0.65], [0.45, 0.45, 0.45],
  [0.25, 0.25, 0.28], [0.12, 0.12, 0.15], [0.05, 0.05, 0.08], [0.0, 0.0, 0.0],
  [1.0, 0.9, 0.1], [1.0, 0.72, 0.05], [0.95, 0.45, 0.08], [0.92, 0.15, 0.15],
  [0.68, 0.08, 0.12], [0.95, 0.25, 0.65], [0.75, 0.15, 0.85], [0.45, 0.18, 0.85],
  [0.15, 0.35, 0.95], [0.08, 0.18, 0.58], [0.05, 0.1, 0.35], [0.15, 0.68, 1.0],
  [0.1, 0.92, 0.95], [0.08, 0.65, 0.62], [0.15, 0.88, 0.35], [0.55, 0.95, 0.18],
  [0.12, 0.48, 0.22], [1.0, 0.82, 0.68], [0.82, 0.55, 0.32], [0.52, 0.3, 0.15],
  [1.0, 0.65, 0.82], [0.65, 0.85, 1.0], [0.75, 1.0, 0.78], [1.0, 0.96, 0.65]
];

const RETRO_SYMBOLS = ['★', '♪', '♥', '►', '◄', '▲', '▼', '█', '◆', '•', '©', '™'];

const SNAP_LABELS = ['TL', 'TC', 'TR', 'ML', 'MC', 'MR', 'BL', 'BC', 'BR'];

function rgbaToCss(c: [number, number, number, number] | undefined, fallback = '#ffffff'): string {
  if (!c) return fallback;
  const r = Math.round(Math.max(0, Math.min(1, c[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, c[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, c[2])) * 255);
  const a = Math.max(0, Math.min(1, c[3] ?? 1));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function rgbaToHex(c: [number, number, number, number] | undefined): string {
  if (!c) return '#ffffff';
  const toHex = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, '0');
  return `#${toHex(c[0])}${toHex(c[1])}${toHex(c[2])}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [Number.isNaN(r) ? 1 : r, Number.isNaN(g) ? 1 : g, Number.isNaN(b) ? 1 : b];
}

function fract(x: number): number {
  return x - Math.floor(x);
}

function shiftHueRgb(rgb: [number, number, number], shift: number): [number, number, number] {
  if (Math.abs(shift) < 0.001) return rgb;
  const k = 0.57735;
  const angle = shift * 6.2831853;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const [r, g, b] = rgb;
  const dot = k * (r + g + b);
  const cr = k * (b - g);
  const cg = k * (r - b);
  const cb = k * (g - r);
  const oneMinus = 1 - cosA;
  return [
    Math.max(0, Math.min(1, r * cosA + cr * sinA + k * dot * oneMinus)),
    Math.max(0, Math.min(1, g * cosA + cg * sinA + k * dot * oneMinus)),
    Math.max(0, Math.min(1, b * cosA + cb * sinA + k * dot * oneMinus))
  ];
}

function samplePreviewPalette(
  pal: ResolvedPreviewPalette,
  tRaw: number,
  cyclic: boolean,
  forceStep: boolean,
  reverse: boolean,
  interpOverride: TextMakerEffect['paletteInterpOverride']
): [number, number, number, number] {
  const count = pal.count;
  if (count <= 0) return [1, 1, 1, 1];
  if (count === 1) return pal.colors[0];

  let t = Math.max(0, Math.min(1, tRaw));
  if (reverse) t = 1 - t;

  const interpOverrideMap: Record<string, number> = { linear: 0, step: 1, smooth: 2 };
  const baseInterp =
    interpOverride && interpOverride !== 'auto'
      ? (interpOverrideMap[interpOverride] ?? 0)
      : pal.interpolation;
  const interp = forceStep ? 1 : baseInterp;

  for (let i = 0; i < count - 1; i++) {
    const p0 = pal.positions[i];
    const p1 = pal.positions[i + 1];
    if (t >= p0 && t <= p1) {
      const span = Math.max(0.0001, p1 - p0);
      let localT = Math.max(0, Math.min(1, (t - p0) / span));
      if (interp === 1) return pal.colors[i];
      if (interp === 2) localT = localT * localT * (3 - 2 * localT);
      const c0 = pal.colors[i];
      const c1 = pal.colors[i + 1];
      return [
        c0[0] + (c1[0] - c0[0]) * localT,
        c0[1] + (c1[1] - c0[1]) * localT,
        c0[2] + (c1[2] - c0[2]) * localT,
        (c0[3] ?? 1) + ((c1[3] ?? 1) - (c0[3] ?? 1)) * localT
      ];
    }
  }

  const lastIdx = count - 1;
  if (cyclic && interp !== 1) {
    const pLast = pal.positions[lastIdx];
    const tailSpan = Math.max(0.0001, 1 - pLast);
    let localT = Math.max(0, Math.min(1, (t - pLast) / tailSpan));
    if (interp === 2) localT = localT * localT * (3 - 2 * localT);
    const c0 = pal.colors[lastIdx];
    const c1 = pal.colors[0];
    return [
      c0[0] + (c1[0] - c0[0]) * localT,
      c0[1] + (c1[1] - c0[1]) * localT,
      c0[2] + (c1[2] - c0[2]) * localT,
      (c0[3] ?? 1) + ((c1[3] ?? 1) - (c0[3] ?? 1)) * localT
    ];
  }
  return pal.colors[lastIdx];
}

function evalPreviewFaceRgba(
  u: number,
  v: number,
  effect: TextMakerEffect,
  metrics: TextMakerLayoutMetrics,
  pal: ResolvedPreviewPalette | null,
  timeSec: number
): [number, number, number, number] {
  const fillMode = effect.colorFillMode ?? 'solid';
  const gradDir = effect.gradientDirection ?? 'line_vertical';
  const cycleSpeed = effect.colorCycleSpeed ?? 0.5;
  const cyclePattern = effect.colorCyclePattern ?? 'uniform';
  const cycleBlend = effect.colorCycleBlend ?? 'smooth';
  const cycleSpread = Math.max(0, effect.colorCycleSpread ?? 0.35);
  const palOffset = effect.paletteOffset ?? 0.0;
  const revPal = !!effect.paletteReverse;

  const textColor = effect.textColor || [1, 1, 1, 1];
  const textColorB = effect.textColorB || [0.35, 0.75, 1, 1];
  const headerColor = effect.headerColor || [1, 0.85, 0.1, 1];

  const isHeader = (!!effect.headerOverrideEnabled || !!metrics.hasTopHeading) && v < metrics.headerSplitV;
  if (isHeader && !pal) {
    const hRgb = shiftHueRgb([headerColor[0], headerColor[1], headerColor[2]], palOffset);
    return [hRgb[0], hRgb[1], hRgb[2], headerColor[3] ?? 1];
  }

  const lineStepV = Math.max(0.01, metrics.lineStepV);
  const lineCount = Math.max(1, metrics.lineCount);
  const [minU, minV, maxU, maxV] = metrics.bounds;

  const lineV = fract(Math.max(0, v - metrics.startV) / lineStepV);
  const blockV = Math.max(0, Math.min(1, (v - minV) / Math.max(0.01, maxV - minV)));
  const blockU = Math.max(0, Math.min(1, (u - minU) / Math.max(0.01, maxU - minU)));
  const lineIdx = Math.floor(Math.max(0, v - metrics.startV) / lineStepV);

  let gradT = lineV;
  if (gradDir === 'block_vertical') gradT = blockV;
  else if (gradDir === 'horizontal') gradT = blockU;

  let cycleSpatial = 0;
  if (cyclePattern === 'vertical_up') cycleSpatial = blockV * cycleSpread;
  else if (cyclePattern === 'vertical_down') cycleSpatial = (1 - blockV) * cycleSpread;
  else if (cyclePattern === 'horizontal_lr') cycleSpatial = (1 - blockU) * cycleSpread;
  else if (cyclePattern === 'horizontal_rl') cycleSpatial = blockU * cycleSpread;
  else if (cyclePattern === 'per_line') cycleSpatial = (lineIdx / lineCount) * cycleSpread;
  else if (cyclePattern === 'diagonal') cycleSpatial = ((blockU + blockV) * 0.5) * cycleSpread;

  const rawCycle = timeSec * cycleSpeed + palOffset + cycleSpatial;
  let cycleT = fract(rawCycle);
  if (cycleBlend === 'ping_pong') {
    cycleT = 1 - Math.abs(fract(rawCycle) * 2 - 1);
  }
  const forceStep = cycleBlend === 'step';

  if (pal) {
    if (fillMode === 'gradient') {
      return samplePreviewPalette(pal, fract(gradT + palOffset), false, false, revPal, effect.paletteInterpOverride);
    }
    if (fillMode === 'color_cycle') {
      return samplePreviewPalette(pal, cycleT, cycleBlend === 'smooth', forceStep, revPal, effect.paletteInterpOverride);
    }
    if (fillMode === 'line_step') {
      const stepT = Math.max(0, Math.min(1, lineIdx / Math.max(1, lineCount - 1)));
      return samplePreviewPalette(pal, fract(stepT + palOffset), false, false, revPal, effect.paletteInterpOverride);
    }
    return samplePreviewPalette(pal, fract(palOffset), false, false, revPal, effect.paletteInterpOverride);
  }

  const colA = revPal ? textColorB : textColor;
  const colB = revPal ? textColor : textColorB;

  if (fillMode === 'gradient') {
    const r = colA[0] + (colB[0] - colA[0]) * gradT;
    const g = colA[1] + (colB[1] - colA[1]) * gradT;
    const b = colA[2] + (colB[2] - colA[2]) * gradT;
    const a = (colA[3] ?? 1) + ((colB[3] ?? 1) - (colA[3] ?? 1)) * gradT;
    const shifted = shiftHueRgb([r, g, b], palOffset);
    return [shifted[0], shifted[1], shifted[2], a];
  }
  if (fillMode === 'color_cycle') {
    let phase = cycleT;
    if (forceStep) phase = Math.floor(phase * 8) / 8;
    if (revPal) phase = 1 - phase;
    const shifted = shiftHueRgb([textColor[0], textColor[1], textColor[2]], phase);
    return [shifted[0], shifted[1], shifted[2], textColor[3] ?? 1];
  }
  if (fillMode === 'line_step') {
    const baseC = (lineIdx % 2) === 1 ? colB : colA;
    const shifted = shiftHueRgb([baseC[0], baseC[1], baseC[2]], palOffset);
    return [shifted[0], shifted[1], shifted[2], baseC[3] ?? 1];
  }
  const shifted = shiftHueRgb([textColor[0], textColor[1], textColor[2]], palOffset);
  return [shifted[0], shifted[1], shifted[2], textColor[3] ?? 1];
}

export const TextMakerModal: React.FC<TextMakerModalProps> = ({
  effect,
  externalText,
  hasPaletteIn,
  connectedPalette = null,
  hasVideoIn,
  onUpdate,
  onClose
}) => {
  const resolution = useEngineStore(s => s.resolution);
  const resW = Math.max(64, resolution?.width || 1280);
  const resH = Math.max(64, resolution?.height || 720);
  const canvasAspect = resW / resH;

  const currentFxMode = effect.analogFxMode ?? (effect.analogFxMaster === false ? 'off' : 'on');
  const [activeChannel, setActiveChannel] = useState<ColorChannelKey>('textColor');
  const [showSafeGuides, setShowSafeGuides] = useState(true);
  const [durDraft, setDurDraft] = useState<string>((effect.transitionDuration ?? 0.6).toFixed(2));
  const [isEditingDur, setIsEditingDur] = useState(false);

  const monitorRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const colorTexCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const plateCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tintCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    if (!isEditingDur) {
      const d = effect.transitionDuration ?? 0.6;
      setDurDraft(d >= 10 ? d.toFixed(1) : d.toFixed(2));
    }
  }, [effect.transitionDuration, isEditingDur]);

  const commitDurationDraft = () => {
    setIsEditingDur(false);
    const parsed = parseFloat(durDraft.replace(/s$/i, '').trim());
    if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
      const clamped = Math.max(MIN_TRANS_DURATION, Math.min(MAX_TRANS_DURATION, parsed));
      const rounded = clamped >= 10 ? Number(clamped.toFixed(1)) : Number(clamped.toFixed(2));
      onUpdate({ transitionDuration: rounded });
      setDurDraft(rounded >= 10 ? rounded.toFixed(1) : rounded.toFixed(2));
    } else {
      const cur = effect.transitionDuration ?? 0.6;
      setDurDraft(cur >= 10 ? cur.toFixed(1) : cur.toFixed(2));
    }
  };

  const currentCol = (effect[activeChannel] as [number, number, number, number]) || [1, 1, 1, 1];

  const handleSelectSwatch = (rgb: [number, number, number]) => {
    const alpha = currentCol[3] ?? 1.0;
    onUpdate({ [activeChannel]: [rgb[0], rgb[1], rgb[2], alpha] } as Partial<TextMakerEffect>);
  };

  const handleHexChange = (hex: string) => {
    const [r, g, b] = hexToRgb(hex);
    onUpdate({ [activeChannel]: [r, g, b, currentCol[3] ?? 1.0] } as Partial<TextMakerEffect>);
  };

  const handleAlphaChange = (alpha: number) => {
    onUpdate({ [activeChannel]: [currentCol[0], currentCol[1], currentCol[2], alpha] } as Partial<TextMakerEffect>);
  };

  const handleInsertSymbol = (sym: string) => {
    onUpdate({ localText: `${effect.localText || ''}${sym}` });
  };

  const handleMonitorPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!monitorRef.current) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: effect.posX ?? 0,
      origY: effect.posY ?? 0
    };
  };

  const handleMonitorPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || !monitorRef.current) return;
    const rect = monitorRef.current.getBoundingClientRect();
    const scaleFactor = effect.layoutMode === 'page' ? 0.45 : 0.4;
    const dx = ((e.clientX - dragStartRef.current.startX) / Math.max(1, rect.width)) / scaleFactor;
    const dy = ((e.clientY - dragStartRef.current.startY) / Math.max(1, rect.height)) / scaleFactor;
    const nextX = Math.max(-1, Math.min(1, Number((dragStartRef.current.origX + dx).toFixed(2))));
    const nextY = Math.max(-1, Math.min(1, Number((dragStartRef.current.origY + dy).toFixed(2))));
    onUpdate({ posX: nextX, posY: nextY });
  };

  const handleMonitorPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    dragStartRef.current = null;
  };

  // Exact 1:1 Canvas Preview Renderer matching TextMakerRenderer + Stage 1/2 WGSL
  const rawPreviewText = externalText !== null ? externalText : (effect.localText || '');
  const activePalette = hasPaletteIn ? connectedPalette : null;

  useEffect(() => {
    const previewCanvas = previewCanvasRef.current;
    if (!previewCanvas) return;

    const previewW = 640;
    const previewH = Math.max(120, Math.min(640, Math.round(previewW / canvasAspect)));
    if (previewCanvas.width !== previewW || previewCanvas.height !== previewH) {
      previewCanvas.width = previewW;
      previewCanvas.height = previewH;
    }

    if (!plateCanvasRef.current) plateCanvasRef.current = document.createElement('canvas');
    const plateCanvas = plateCanvasRef.current;
    if (plateCanvas.width !== previewW || plateCanvas.height !== previewH) {
      plateCanvas.width = previewW;
      plateCanvas.height = previewH;
    }

    if (!tintCanvasRef.current) tintCanvasRef.current = document.createElement('canvas');
    const tintCanvas = tintCanvasRef.current;
    if (tintCanvas.width !== previewW || tintCanvas.height !== previewH) {
      tintCanvas.width = previewW;
      tintCanvas.height = previewH;
    }

    const colorW = 128;
    const colorH = Math.max(32, Math.round(colorW / canvasAspect));
    if (!colorTexCanvasRef.current) colorTexCanvasRef.current = document.createElement('canvas');
    const colorTexCanvas = colorTexCanvasRef.current;
    if (colorTexCanvas.width !== colorW || colorTexCanvas.height !== colorH) {
      colorTexCanvas.width = colorW;
      colorTexCanvas.height = colorH;
    }

    // Generate exact glyph mask at the real output resolution so wrapping/bounds are 1:1
    const glyphResult = TextMakerRenderer.getInstance().renderGlyphMask(
      'studio_modal_preview',
      rawPreviewText,
      effect,
      resW,
      resH,
      1.0
    );
    const { canvas: glyphCanvas, metrics } = glyphResult;

    const needsAnimation =
      (effect.colorFillMode === 'color_cycle' && (effect.colorCycleSpeed ?? 0.5) > 0.001) ||
      effect.layoutMode === 'roll' ||
      effect.layoutMode === 'crawl';

    let rafId: number | null = null;
    const startMs = performance.now();

    const drawTintLayer = (
      dstCtx: CanvasRenderingContext2D,
      colorCss: string,
      dx: number,
      dy: number,
      alpha: number,
      blurPx = 0
    ) => {
      const tCtx = tintCanvas.getContext('2d');
      if (!tCtx) return;
      tCtx.clearRect(0, 0, previewW, previewH);
      tCtx.globalCompositeOperation = 'source-over';
      tCtx.drawImage(glyphCanvas, 0, 0, previewW, previewH);
      tCtx.globalCompositeOperation = 'source-in';
      tCtx.fillStyle = colorCss;
      tCtx.fillRect(0, 0, previewW, previewH);
      tCtx.globalCompositeOperation = 'source-over';

      dstCtx.save();
      dstCtx.globalAlpha = Math.max(0, Math.min(1, alpha));
      if (blurPx > 0) dstCtx.filter = `blur(${blurPx}px)`;
      dstCtx.drawImage(tintCanvas, dx, dy);
      dstCtx.restore();
    };

    const renderFrame = (nowMs: number) => {
      const timeSec = (nowMs - startMs) / 1000;
      const ctx = previewCanvas.getContext('2d');
      const pCtx = plateCanvas.getContext('2d');
      const cCtx = colorTexCanvas.getContext('2d');
      if (!ctx || !pCtx || !cCtx) return;

      // 1. Evaluate face color field matching TextMakerStage1WGSL::evaluateFaceColor
      const imgData = cCtx.createImageData(colorW, colorH);
      const data = imgData.data;
      for (let py = 0; py < colorH; py++) {
        const v = (py + 0.5) / colorH;
        for (let px = 0; px < colorW; px++) {
          const u = (px + 0.5) / colorW;
          const rgba = evalPreviewFaceRgba(u, v, effect, metrics, activePalette, timeSec);
          const idx = (py * colorW + px) * 4;
          data[idx] = Math.round(Math.max(0, Math.min(1, rgba[0])) * 255);
          data[idx + 1] = Math.round(Math.max(0, Math.min(1, rgba[1])) * 255);
          data[idx + 2] = Math.round(Math.max(0, Math.min(1, rgba[2])) * 255);
          data[idx + 3] = Math.round(Math.max(0, Math.min(1, rgba[3])) * 255);
        }
      }
      cCtx.putImageData(imgData, 0, 0);

      // 2. Render styled plate (Edge FX + Face Color masked by glyphCanvas)
      pCtx.clearRect(0, 0, previewW, previewH);

      // 2a. Glow
      if (effect.glowEnabled && (effect.glowAmount ?? 0.4) > 0.005) {
        const gAmt = effect.glowAmount ?? 0.4;
        const effectiveGlow = effect.glowMatchTextColor
          ? (effect.textColor || [1, 1, 1, 1])
          : (effect.glowColor || [0.2, 0.7, 1.0, 1.0]);
        drawTintLayer(
          pCtx,
          rgbaToCss([effectiveGlow[0], effectiveGlow[1], effectiveGlow[2], 1]),
          0,
          0,
          Math.min(1, gAmt * 1.1) * (effectiveGlow[3] ?? 1),
          Math.max(2, gAmt * previewH * 0.032)
        );
      }

      // 2b. Drop Shadow
      if (effect.shadowEnabled !== false && (effect.shadowAmount ?? 0.45) > 0.005) {
        const sAmt = effect.shadowAmount ?? 0.45;
        const rad = ((effect.shadowAngle ?? 135) * Math.PI) / 180;
        const dist = sAmt * 0.025;
        const sx = (Math.cos(rad) / canvasAspect) * dist * previewW;
        const sy = Math.sin(rad) * dist * previewH;
        const sc = effect.shadowColor || [0, 0, 0, 0.85];
        drawTintLayer(pCtx, rgbaToCss([sc[0], sc[1], sc[2], 1]), sx, sy, Math.min(1, sAmt * 1.4) * (sc[3] ?? 1), 1.5);
      }

      // 2c. 3D Extrude / Bevel
      if (effect.extrudeEnabled && (effect.extrudeAmount ?? 0.35) > 0.005) {
        const eAmt = effect.extrudeAmount ?? 0.35;
        const rad = ((effect.extrudeAngle ?? 135) * Math.PI) / 180;
        const maxDist = eAmt * 0.032;
        const ec = effect.extrudeColor || [0.15, 0.25, 0.55, 1];
        const steps = 7;
        for (let s = steps; s >= 1; s--) {
          const frac = s / steps;
          const shade = 1.25 + (0.55 - 1.25) * frac;
          const dx = (Math.cos(rad) / canvasAspect) * maxDist * frac * previewW;
          const dy = Math.sin(rad) * maxDist * frac * previewH;
          drawTintLayer(
            pCtx,
            rgbaToCss([Math.min(1, ec[0] * shade), Math.min(1, ec[1] * shade), Math.min(1, ec[2] * shade), 1]),
            dx,
            dy,
            ec[3] ?? 1
          );
        }
      }

      // 2d. Hard Outline
      if (effect.outlineEnabled !== false && (effect.outlineWidth ?? 0.25) > 0.005) {
        const oRad = (effect.outlineWidth ?? 0.25) * 0.009;
        const oc = effect.outlineColor || [0.05, 0.05, 0.08, 1];
        const tCtx = tintCanvas.getContext('2d');
        if (tCtx) {
          tCtx.clearRect(0, 0, previewW, previewH);
          tCtx.globalCompositeOperation = 'source-over';
          tCtx.drawImage(glyphCanvas, 0, 0, previewW, previewH);
          tCtx.globalCompositeOperation = 'source-in';
          tCtx.fillStyle = rgbaToCss([oc[0], oc[1], oc[2], 1]);
          tCtx.fillRect(0, 0, previewW, previewH);
          tCtx.globalCompositeOperation = 'source-over';

          pCtx.save();
          pCtx.globalAlpha = oc[3] ?? 1;
          for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4;
            const ox = (Math.cos(ang) / canvasAspect) * oRad * previewW;
            const oy = Math.sin(ang) * oRad * previewH;
            pCtx.drawImage(tintCanvas, ox, oy);
          }
          pCtx.restore();
        }
      }

      // 2e. Primary Face Color masked by glyphCanvas
      const tCtx = tintCanvas.getContext('2d');
      if (tCtx) {
        tCtx.clearRect(0, 0, previewW, previewH);
        tCtx.globalCompositeOperation = 'source-over';
        tCtx.drawImage(glyphCanvas, 0, 0, previewW, previewH);
        tCtx.globalCompositeOperation = 'source-in';
        tCtx.imageSmoothingEnabled = true;
        tCtx.drawImage(colorTexCanvas, 0, 0, previewW, previewH);
        tCtx.globalCompositeOperation = 'source-over';
        pCtx.drawImage(tintCanvas, 0, 0);
      }

      // 3. Draw onto final previewCanvas with exact Stage 2 mapPlateUV & Backdrop
      ctx.clearRect(0, 0, previewW, previewH);

      const zone = effect.snapZone ?? 4;
      const zoneCol = (zone % 3) - 1;
      const zoneRow = Math.floor(zone / 3) - 1;
      const modPosX = zoneCol * 0.48 + (effect.posX ?? 0);
      const modPosY = zoneRow * 0.52 + (effect.posY ?? 0);

      const scrollOff = (((timeSec * (effect.scrollSpeed ?? 0.4) * 0.25) % 1) + 1) % 1;

      const drawPlateAt = (offXNorm: number, offYNorm: number) => {
        const dx = offXNorm * previewW;
        const dy = offYNorm * previewH;

        // Backdrop Box (exact mirror of evaluateBackdrop)
        if (effect.backdropMode !== 'none' && metrics.lineCount > 0) {
          const [minU, minV, maxU, maxV] = metrics.bounds;
          const borderW = (effect.backdropBorderWidth ?? 0.3) * 0.012;
          const bWx = (borderW / canvasAspect) * previewW;
          const bWy = borderW * previewH;
          const bx0 = minU * previewW + dx;
          const by0 = minV * previewH + dy;
          const bw = (maxU - minU) * previewW;
          const bh = (maxV - minV) * previewH;

          const fillCss = rgbaToCss(effect.backdropColor);
          const borderCss = rgbaToCss(effect.backdropBorderColor);

          if (effect.backdropMode === 'tight_box') {
            if (borderW > 0.0005) {
              ctx.fillStyle = borderCss;
              ctx.fillRect(bx0 - bWx, by0 - bWy, bw + bWx * 2, bh + bWy * 2);
            }
            ctx.fillStyle = fillCss;
            ctx.fillRect(bx0, by0, bw, bh);
          } else if (effect.backdropMode === 'full_banner') {
            if (borderW > 0.0005) {
              ctx.fillStyle = borderCss;
              ctx.fillRect(0, by0 - bWy, previewW, bh + bWy * 2);
            }
            ctx.fillStyle = fillCss;
            ctx.fillRect(0, by0, previewW, bh);
          } else if (effect.backdropMode === 'line_strips') {
            const stepPx = metrics.lineStepV * previewH;
            for (let li = 0; li < metrics.lineCount; li++) {
              const ly0 = (metrics.startV + li * metrics.lineStepV) * previewH + dy + stepPx * 0.08;
              const lh = stepPx * 0.84;
              if (borderW > 0.0005) {
                ctx.fillStyle = borderCss;
                ctx.fillRect(bx0 - bWx, ly0, bw + bWx * 2, lh);
                ctx.fillStyle = fillCss;
                ctx.fillRect(bx0, ly0 + stepPx * 0.08, bw, Math.max(1, lh - stepPx * 0.16));
              } else {
                ctx.fillStyle = fillCss;
                ctx.fillRect(bx0, ly0, bw, lh);
              }
            }
          }
        }

        ctx.drawImage(plateCanvas, dx, dy);
      };

      if (effect.layoutMode === 'lower_third') {
        drawPlateAt(modPosX * 0.4, 0.28 + modPosY * 0.4);
      } else if (effect.layoutMode === 'roll') {
        drawPlateAt(modPosX * 0.4, -scrollOff);
        drawPlateAt(modPosX * 0.4, 1 - scrollOff);
      } else if (effect.layoutMode === 'crawl') {
        drawPlateAt(-scrollOff, modPosY * 0.4);
        drawPlateAt(1 - scrollOff, modPosY * 0.4);
      } else {
        // Page mode
        drawPlateAt(modPosX * 0.45, modPosY * 0.45);
      }

      if (needsAnimation) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame(performance.now());

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [effect, rawPreviewText, activePalette, resW, resH, canvasAspect]);

  let monitorBgStyle: React.CSSProperties = { aspectRatio: `${resW} / ${resH}` };
  if (!hasVideoIn) {
    if (effect.bgMode === 'solid') {
      monitorBgStyle = { ...monitorBgStyle, background: rgbaToCss(effect.bgColorA) };
    } else if (effect.bgMode === 'gradient') {
      monitorBgStyle = { ...monitorBgStyle, background: `linear-gradient(180deg, ${rgbaToCss(effect.bgColorA)} 0%, ${rgbaToCss(effect.bgColorB)} 100%)` };
    } else if (effect.bgMode === 'color_bars') {
      monitorBgStyle = {
        ...monitorBgStyle,
        background: 'linear-gradient(90deg, #c0c0c0 0 14.28%, #c0c000 14.28% 28.56%, #00c0c0 28.56% 42.84%, #00c000 42.84% 57.12%, #c000c0 57.12% 71.4%, #c00000 71.4% 85.68%, #0000c0 85.68% 100%)'
      };
    }
  }

  // Build CSS preview strip for connected palette
  const paletteStripCss = (() => {
    if (!activePalette || activePalette.count === 0) return null;
    const samples = 24;
    const stops: string[] = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const rgba = samplePreviewPalette(
        activePalette,
        fract(t + (effect.paletteOffset ?? 0)),
        false,
        false,
        !!effect.paletteReverse,
        effect.paletteInterpOverride
      );
      stops.push(`${rgbaToCss(rgba)} ${(t * 100).toFixed(1)}%`);
    }
    return `linear-gradient(90deg, ${stops.join(', ')})`;
  })();

  return createPortal(
    <div
      className="tm-modal-backdrop nodrag nowheel"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="tm-modal-window" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="tm-modal-header">
          <div className="tm-modal-title-group">
            <span className="tm-brand-badge">TextMaker</span>
            <div>
              <div className="tm-modal-title">Character Generator Studio</div>
              <div className="tm-modal-subtitle">
                {externalText !== null
                  ? 'External TextCue Connected (text_in) • Live Title Superimposer'
                  : 'Standalone Title Buffer • Dual Video / Matte / Stylized Text Out'}
              </div>
            </div>
          </div>

          <div className="tm-modal-header-actions">
            <button
              type="button"
              className="tm-header-btn"
              onClick={() => onUpdate({ manualTriggerTime: Date.now() })}
              title="Trigger Entrance / Transition Animation"
            >
              ⚡ Trigger Transition
            </button>
            {(() => {
              const isFull = currentFxMode === 'on';
              const isText = currentFxMode === 'text_only';
              const btnClass = isFull ? 'active' : (isText ? 'text-only' : '');
              const label = isFull ? 'ON' : (isText ? 'TEXT ONLY' : 'OFF');
              const handleCycle = () => {
                const nextMode = isFull ? 'text_only' : (isText ? 'off' : 'on');
                onUpdate({
                  analogFxMode: nextMode,
                  analogFxMaster: nextMode !== 'off'
                });
              };
              return (
                <button
                  type="button"
                  className={`tm-header-btn ${btnClass}`}
                  onClick={handleCycle}
                  title="Cycle Analog CRT FX: On (Full) -> Text Only -> Off"
                >
                  📺 Analog CRT FX: {label}
                </button>
              );
            })()}
            <button type="button" className="tm-close-btn" onClick={onClose} title="Close Studio">
              ✕
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="tm-modal-body">
          {/* LEFT COLUMN: Interactive Monitor, Snap Grid, Text Editor, Swatch Matrix */}
          <div className="tm-left-col">
            {/* 1. Interactive Title-Safe Monitor */}
            <div className="tm-panel">
              <div className="tm-panel-header">
                <span>1:1 Canvas Preview ({resW}×{resH})</span>
                <button
                  type="button"
                  className={`tm-seg-btn ${showSafeGuides ? 'active' : ''}`}
                  style={{ flex: 'none', padding: '2px 6px' }}
                  onClick={() => setShowSafeGuides(v => !v)}
                >
                  Safe Guides
                </button>
              </div>

              <div
                ref={monitorRef}
                className="tm-crt-monitor tm-crt-Monitor-checker"
                style={monitorBgStyle}
                onPointerDown={handleMonitorPointerDown}
                onPointerMove={handleMonitorPointerMove}
                onPointerUp={handleMonitorPointerUp}
                onPointerCancel={handleMonitorPointerUp}
              >
                <canvas
                  ref={previewCanvasRef}
                  className="tm-preview-canvas"
                  style={{
                    filter:
                      currentFxMode !== 'off' && effect.pixelateEnabled !== false && (effect.pixelateAmount ?? 0.3) > 0.05
                        ? `blur(${Math.max(0.4, (effect.pixelateAmount ?? 0.3) * 1.4)}px)`
                        : 'none'
                  }}
                />

                {showSafeGuides && (
                  <>
                    <div className="tm-safe-action" title="90% Action Safe" />
                    <div className="tm-safe-title" title="80% Title Safe" />
                  </>
                )}

                {/* Degradation Overlays */}
                {currentFxMode === 'on' && (
                  <>
                    {effect.scanlinesEnabled !== false && (
                      <div
                        className="tm-crt-scanline-overlay"
                        style={{ opacity: Math.max(0.15, Math.min(0.9, (effect.scanlinesAmount ?? 0.25) * 2.2)) }}
                      />
                    )}
                    {effect.noiseEnabled !== false && (
                      <div
                        className="tm-crt-noise-overlay"
                        style={{ opacity: Math.max(0.08, Math.min(0.6, (effect.noiseAmount ?? 0.15) * 2.5)) }}
                      />
                    )}
                    <div className="tm-crt-vignette" />
                  </>
                )}
              </div>

              {/* 9-Zone Snap Grid & Fine X/Y */}
              <div className="tm-pos-toolbar">
                <div>
                  <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 4 }}>9-Zone Snap</div>
                  <div className="tm-snap-grid">
                    {SNAP_LABELS.map((lbl, idx) => (
                      <button
                        key={lbl}
                        type="button"
                        className={`tm-snap-cell ${(effect.snapZone ?? 4) === idx ? 'active' : ''}`}
                        onClick={() => onUpdate({ snapZone: idx as any, posX: 0, posY: 0 })}
                        title={`Snap to ${lbl}`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div className="tm-slider-row">
                    <label style={{ minWidth: 50 }}>Pos X</label>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.01}
                      value={effect.posX ?? 0}
                      onDoubleClick={() => onUpdate({ posX: 0 })}
                      onChange={e => onUpdate({ posX: parseFloat(e.target.value) })}
                    />
                    <span className="tm-val-badge">{(effect.posX ?? 0).toFixed(2)}</span>
                  </div>
                  <div className="tm-slider-row">
                    <label style={{ minWidth: 50 }}>Pos Y</label>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.01}
                      value={effect.posY ?? 0}
                      onDoubleClick={() => onUpdate({ posY: 0 })}
                      onChange={e => onUpdate({ posY: parseFloat(e.target.value) })}
                    />
                    <span className="tm-val-badge">{(effect.posY ?? 0).toFixed(2)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  className="tm-seg-btn"
                  style={{ flex: 'none', padding: '5px 8px' }}
                  onClick={() => onUpdate({ snapZone: 4, posX: 0, posY: 0 })}
                >
                  Center
                </button>
              </div>
            </div>

            {/* 2. Text Content & Hardware Symbols */}
            <div className="tm-panel">
              <div className="tm-panel-header">
                <span>Title Buffer & Character ROM Symbols</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {externalText !== null && <span className="tm-ext-badge">EXT TEXT IN ACTIVE</span>}
                  <button
                    type="button"
                    className={`tm-seg-btn ${effect.parseMarkdown !== false ? 'active' : ''}`}
                    style={{ flex: 'none', padding: '2px 6px' }}
                    onClick={() => onUpdate({ parseMarkdown: effect.parseMarkdown === false })}
                    title="Parse Performance Markdown (# Heading, **bold**, *italic*, <!-- comments -->)"
                  >
                    MD: {effect.parseMarkdown !== false ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {externalText !== null && (
                <div style={{ fontSize: 11, color: '#a3e635', background: '#0c1410', padding: '6px 8px', borderRadius: 4, border: '1px solid #1f3a24' }}>
                  <strong>Live Incoming Text:</strong> {externalText || '(Empty Card)'}
                </div>
              )}

              <textarea
                className="tm-textarea"
                value={effect.localText ?? ''}
                onChange={e => onUpdate({ localText: e.target.value })}
                placeholder="Enter standalone title lines (used when Text In is disconnected)..."
              />

              <div className="tm-symbols-bar">
                {RETRO_SYMBOLS.map(sym => (
                  <button
                    key={sym}
                    type="button"
                    className="tm-sym-btn"
                    onClick={() => handleInsertSymbol(sym)}
                    title={`Insert ${sym}`}
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Videonics 32-Color Swatch Matrix & Palette Normalization */}
            <div className="tm-panel">
              <div className="tm-panel-header">
                <span>Videonics 32-Color Matrix & Palette Mode</span>
                {hasPaletteIn && <span className="tm-ext-badge">PALETTE IN ACTIVE</span>}
              </div>

              <div className="tm-channel-tabs">
                {COLOR_CHANNELS.map(ch => {
                  const col = (effect[ch.key] as [number, number, number, number]) || [1, 1, 1, 1];
                  return (
                    <button
                      key={ch.key}
                      type="button"
                      className={`tm-channel-tab ${activeChannel === ch.key ? 'active' : ''}`}
                      onClick={() => setActiveChannel(ch.key)}
                    >
                      <span className="tm-channel-dot" style={{ background: rgbaToCss(col) }} />
                      {ch.label}
                    </button>
                  );
                })}
              </div>

              <div className="tm-swatch-grid">
                {VIDEONICS_SWATCHES.map((rgb, i) => (
                  <button
                    key={i}
                    type="button"
                    className="tm-swatch-cell"
                    style={{ background: `rgb(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)})` }}
                    onClick={() => handleSelectSwatch(rgb)}
                    title={`Swatch ${i + 1}`}
                  />
                ))}
              </div>

              <div className="tm-slider-row">
                <label>Custom / Alpha</label>
                <input
                  type="color"
                  value={rgbaToHex(currentCol)}
                  onChange={e => handleHexChange(e.target.value)}
                  style={{ width: 32, height: 24, border: 'none', background: 'transparent', cursor: 'pointer' }}
                />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={currentCol[3] ?? 1}
                  onDoubleClick={() => handleAlphaChange(1)}
                  onChange={e => handleAlphaChange(parseFloat(e.target.value))}
                />
                <span className="tm-val-badge">{Math.round((currentCol[3] ?? 1) * 100)}%</span>
              </div>

              {paletteStripCss && (
                <div className="tm-palette-preview-wrap" title="Live Incoming Palette (palette_in)">
                  <div className="tm-palette-strip" style={{ background: paletteStripCss }} />
                </div>
              )}

              <div className="tm-row">
                <label>Color / Pal Mode</label>
                <div className="tm-btn-group">
                  {([
                    ['solid', 'Solid'],
                    ['gradient', 'Gradient'],
                    ['color_cycle', 'Color Cycle'],
                    ['line_step', 'Line Step']
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`tm-seg-btn ${effect.colorFillMode === val ? 'active' : ''}`}
                      onClick={() => onUpdate({ colorFillMode: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {effect.colorFillMode === 'gradient' && (
                <div className="tm-row">
                  <label>Gradient Dir</label>
                  <div className="tm-btn-group">
                    {([
                      ['line_vertical', 'Per-Line V'],
                      ['block_vertical', 'Full Block V'],
                      ['horizontal', 'Horizontal']
                    ] as const).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        className={`tm-seg-btn ${effect.gradientDirection === val ? 'active' : ''}`}
                        onClick={() => onUpdate({ gradientDirection: val })}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {effect.colorFillMode === 'color_cycle' && (
                <>
                  <div className="tm-row">
                    <label>Cycle Pattern</label>
                    <div className="tm-btn-group">
                      {([
                        ['uniform', 'Uniform'],
                        ['vertical_up', 'Sweep ↑'],
                        ['vertical_down', 'Sweep ↓'],
                        ['horizontal_lr', 'Sweep →'],
                        ['horizontal_rl', 'Sweep ←'],
                        ['per_line', 'Per-Line'],
                        ['diagonal', 'Diagonal']
                      ] as const).map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          className={`tm-seg-btn ${(effect.colorCyclePattern ?? 'uniform') === val ? 'active' : ''}`}
                          onClick={() => onUpdate({ colorCyclePattern: val })}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="tm-row">
                    <label>Cycle Curve</label>
                    <div className="tm-btn-group">
                      {([
                        ['smooth', 'Smooth Fade'],
                        ['step', 'Hard Step'],
                        ['ping_pong', 'Ping-Pong']
                      ] as const).map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          className={`tm-seg-btn ${(effect.colorCycleBlend ?? 'smooth') === val ? 'active' : ''}`}
                          onClick={() => onUpdate({ colorCycleBlend: val })}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="tm-slider-row">
                    <label>Cycle Speed</label>
                    <input
                      type="range"
                      min={0}
                      max={5}
                      step={0.05}
                      value={effect.colorCycleSpeed ?? 0.5}
                      onDoubleClick={() => onUpdate({ colorCycleSpeed: 0.5 })}
                      onChange={e => onUpdate({ colorCycleSpeed: parseFloat(e.target.value) })}
                    />
                    <span className="tm-val-badge">{(effect.colorCycleSpeed ?? 0.5).toFixed(2)}Hz</span>
                  </div>

                  {(effect.colorCyclePattern ?? 'uniform') !== 'uniform' && (
                    <div className="tm-slider-row">
                      <label>Wave Spread</label>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={effect.colorCycleSpread ?? 0.35}
                        onDoubleClick={() => onUpdate({ colorCycleSpread: 0.35 })}
                        onChange={e => onUpdate({ colorCycleSpread: parseFloat(e.target.value) })}
                      />
                      <span className="tm-val-badge">{Math.round((effect.colorCycleSpread ?? 0.35) * 100)}%</span>
                    </div>
                  )}
                </>
              )}

              {/* Palette Phase Offset, Reverse & Interpolation Override */}
              {(hasPaletteIn || effect.colorFillMode !== 'solid') && (
                <div className="tm-slider-row">
                  <label>Phase Offset</label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={effect.paletteOffset ?? 0}
                    onDoubleClick={() => onUpdate({ paletteOffset: 0 })}
                    onChange={e => onUpdate({ paletteOffset: parseFloat(e.target.value) })}
                  />
                  <span className="tm-val-badge">{Math.round((effect.paletteOffset ?? 0) * 100)}%</span>
                  <button
                    type="button"
                    className={`tm-seg-btn ${effect.paletteReverse ? 'active' : ''}`}
                    style={{ flex: 'none', padding: '3px 7px' }}
                    onClick={() => onUpdate({ paletteReverse: !effect.paletteReverse })}
                    title="Reverse Palette / Gradient Direction"
                  >
                    ⇄ Rev
                  </button>
                </div>
              )}

              {hasPaletteIn && (
                <div className="tm-row">
                  <label>Pal Interp</label>
                  <div className="tm-btn-group">
                    {([
                      ['auto', 'Auto'],
                      ['linear', 'Linear'],
                      ['smooth', 'Smooth'],
                      ['step', 'Stepped']
                    ] as const).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        className={`tm-seg-btn ${(effect.paletteInterpOverride ?? 'auto') === val ? 'active' : ''}`}
                        onClick={() => onUpdate({ paletteInterpOverride: val })}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Typography, Edge FX, Backdrop/BG, Motion/Transitions, Analog CRT Shaders */}
          <div className="tm-right-col">
            {/* 4. Typography, Stretch & Header Line 1 Override */}
            <div className="tm-panel">
              <div className="tm-panel-header">
                <span>Typography, Bitmap Stretch & Header Line 1</span>
              </div>

              <div className="tm-row">
                <label>Font Family</label>
                <div className="tm-btn-group">
                  {([
                    ['broadcast_sans', 'Broadcast Sans'],
                    ['slab_serif', 'Slab Serif'],
                    ['vcr_osd', 'VCR OSD'],
                    ['brush_script', 'Brush'],
                    ['lcd_digital', 'LCD Digital']
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`tm-seg-btn ${effect.fontFamily === val ? 'active' : ''}`}
                      onClick={() => onUpdate({ fontFamily: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="tm-row">
                <label>Glyph Stretch</label>
                <div className="tm-btn-group">
                  {([
                    ['1x', '1x Normal'],
                    ['2x_wide', '2x Wide'],
                    ['2x_tall', '2x Tall']
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`tm-seg-btn ${effect.stretchMode === val ? 'active' : ''}`}
                      onClick={() => onUpdate({ stretchMode: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="tm-row">
                <label>Alignment</label>
                <div className="tm-btn-group">
                  {([
                    ['left', 'Left'],
                    ['center', 'Center'],
                    ['right', 'Right']
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`tm-seg-btn ${effect.textAlign === val ? 'active' : ''}`}
                      onClick={() => onUpdate({ textAlign: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`tm-seg-btn ${effect.allCaps ? 'active' : ''}`}
                    onClick={() => onUpdate({ allCaps: !effect.allCaps })}
                  >
                    ALL CAPS
                  </button>
                </div>
              </div>

              <div className="tm-slider-row">
                <label>Font Size</label>
                <input
                  type="range"
                  min={16}
                  max={120}
                  step={1}
                  value={effect.fontSize ?? 52}
                  onDoubleClick={() => onUpdate({ fontSize: 52 })}
                  onChange={e => onUpdate({ fontSize: parseInt(e.target.value, 10) })}
                />
                <span className="tm-val-badge">{effect.fontSize ?? 52}px</span>
              </div>

              <div className="tm-slider-row">
                <label>Tracking / Line</label>
                <input
                  type="range"
                  min={-2}
                  max={20}
                  step={0.5}
                  value={effect.letterSpacing ?? 1}
                  onDoubleClick={() => onUpdate({ letterSpacing: 1 })}
                  onChange={e => onUpdate({ letterSpacing: parseFloat(e.target.value) })}
                  title="Character Tracking"
                />
                <input
                  type="range"
                  min={0.9}
                  max={2.2}
                  step={0.05}
                  value={effect.lineHeight ?? 1.25}
                  onDoubleClick={() => onUpdate({ lineHeight: 1.25 })}
                  onChange={e => onUpdate({ lineHeight: parseFloat(e.target.value) })}
                  title="Line Height Multiplier"
                />
                <span className="tm-val-badge">{(effect.lineHeight ?? 1.25).toFixed(2)}x</span>
              </div>

              <div className="tm-slider-row">
                <label>
                  <input
                    type="checkbox"
                    checked={!!effect.headerOverrideEnabled}
                    onChange={e => onUpdate({ headerOverrideEnabled: e.target.checked })}
                    style={{ marginRight: 5 }}
                  />
                  Header L1 Scale
                </label>
                <input
                  type="range"
                  min={1.0}
                  max={2.5}
                  step={0.05}
                  disabled={!effect.headerOverrideEnabled}
                  value={effect.headerScale ?? 1.4}
                  onDoubleClick={() => onUpdate({ headerScale: 1.4 })}
                  onChange={e => onUpdate({ headerScale: parseFloat(e.target.value) })}
                />
                <span className="tm-val-badge">{(effect.headerScale ?? 1.4).toFixed(2)}x</span>
              </div>
            </div>

            {/* 5. Character Edge Effects & Backdrop Box / Internal BG */}
            <div className="tm-panel">
              <div className="tm-panel-header">
                <span>Character Edge FX (CV-Modulated) & Backdrop</span>
              </div>

              <div className="tm-fx-grid">
                {/* Outline */}
                <div className="tm-fx-card">
                  <div className="tm-fx-card-header">
                    <label>
                      <input
                        type="checkbox"
                        checked={effect.outlineEnabled !== false}
                        onChange={e => onUpdate({ outlineEnabled: e.target.checked })}
                        style={{ marginRight: 6 }}
                      />
                      Hard Outline
                    </label>
                    <span className="tm-val-badge">{Math.round((effect.outlineWidth ?? 0.25) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    disabled={effect.outlineEnabled === false}
                    value={effect.outlineWidth ?? 0.25}
                    onDoubleClick={() => onUpdate({ outlineWidth: 0.25 })}
                    onChange={e => onUpdate({ outlineWidth: parseFloat(e.target.value) })}
                  />
                </div>

                {/* Drop Shadow */}
                <div className="tm-fx-card">
                  <div className="tm-fx-card-header">
                    <label>
                      <input
                        type="checkbox"
                        checked={effect.shadowEnabled !== false}
                        onChange={e => onUpdate({ shadowEnabled: e.target.checked })}
                        style={{ marginRight: 6 }}
                      />
                      Drop Shadow (CV)
                    </label>
                    <span className="tm-val-badge">{Math.round((effect.shadowAmount ?? 0.45) * 100)}%</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      disabled={effect.shadowEnabled === false}
                      value={effect.shadowAmount ?? 0.45}
                      onDoubleClick={() => onUpdate({ shadowAmount: 0.45 })}
                      onChange={e => onUpdate({ shadowAmount: parseFloat(e.target.value) })}
                      title="Shadow Offset & Depth"
                    />
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={5}
                      disabled={effect.shadowEnabled === false}
                      value={effect.shadowAngle ?? 135}
                      onDoubleClick={() => onUpdate({ shadowAngle: 135 })}
                      onChange={e => onUpdate({ shadowAngle: parseInt(e.target.value, 10) })}
                      title="Shadow Angle"
                    />
                  </div>
                </div>

                {/* 3D Extrude / Bevel */}
                <div className="tm-fx-card">
                  <div className="tm-fx-card-header">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!effect.extrudeEnabled}
                        onChange={e => onUpdate({ extrudeEnabled: e.target.checked })}
                        style={{ marginRight: 6 }}
                      />
                      3D Extrude / Bevel (CV)
                    </label>
                    <span className="tm-val-badge">{Math.round((effect.extrudeAmount ?? 0.35) * 100)}%</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      disabled={!effect.extrudeEnabled}
                      value={effect.extrudeAmount ?? 0.35}
                      onDoubleClick={() => onUpdate({ extrudeAmount: 0.35 })}
                      onChange={e => onUpdate({ extrudeAmount: parseFloat(e.target.value) })}
                      title="3D Extrude Depth"
                    />
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={5}
                      disabled={!effect.extrudeEnabled}
                      value={effect.extrudeAngle ?? 135}
                      onDoubleClick={() => onUpdate({ extrudeAngle: 135 })}
                      onChange={e => onUpdate({ extrudeAngle: parseInt(e.target.value, 10) })}
                      title="3D Extrude Angle"
                    />
                  </div>
                </div>

                {/* Neon Glow */}
                <div className="tm-fx-card">
                  <div className="tm-fx-card-header">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!effect.glowEnabled}
                        onChange={e => onUpdate({ glowEnabled: e.target.checked })}
                        style={{ marginRight: 6 }}
                      />
                      Neon Glow (CV)
                    </label>
                    <span className="tm-val-badge">{Math.round((effect.glowAmount ?? 0.4) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    disabled={!effect.glowEnabled}
                    value={effect.glowAmount ?? 0.4}
                    onDoubleClick={() => onUpdate({ glowAmount: 0.4 })}
                    onChange={e => onUpdate({ glowAmount: parseFloat(e.target.value) })}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, gap: 8, fontSize: 11 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: effect.glowEnabled ? 'pointer' : 'default', opacity: effect.glowEnabled ? 1 : 0.5 }}>
                      <input
                        type="checkbox"
                        disabled={!effect.glowEnabled}
                        checked={!!effect.glowMatchTextColor}
                        onChange={e => onUpdate({ glowMatchTextColor: e.target.checked })}
                      />
                      <span>Text Color</span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="color"
                        disabled={!effect.glowEnabled || !!effect.glowMatchTextColor}
                        value={rgbaToHex(effect.glowColor || [0.2, 0.7, 1.0, 1.0])}
                        onChange={e => {
                          const rgb = hexToRgb(e.target.value);
                          const currentAlpha = (effect.glowColor && effect.glowColor[3] !== undefined) ? effect.glowColor[3] : 1.0;
                          onUpdate({ glowColor: [rgb[0], rgb[1], rgb[2], currentAlpha] });
                        }}
                        style={{
                          width: 24,
                          height: 20,
                          padding: 0,
                          border: '1px solid #444',
                          borderRadius: 3,
                          background: 'none',
                          cursor: (!effect.glowEnabled || !!effect.glowMatchTextColor) ? 'default' : 'pointer',
                          opacity: (!effect.glowEnabled || !!effect.glowMatchTextColor) ? 0.4 : 1
                        }}
                        title={effect.glowMatchTextColor ? 'Overridden by Text Color' : 'Manual Glow Color'}
                      />
                      <button
                        type="button"
                        className="tm-seg-btn"
                        style={{ padding: '2px 6px', fontSize: 10 }}
                        disabled={!effect.glowEnabled || !!effect.glowMatchTextColor}
                        onClick={() => {
                          const currentAlpha = (effect.glowColor && effect.glowColor[3] !== undefined) ? effect.glowColor[3] : 1.0;
                          onUpdate({ glowColor: [0.2, 0.7, 1.0, currentAlpha] });
                        }}
                        title="Reset glow color to default bluish-white"
                      >
                        Default
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="tm-row" style={{ marginTop: 4 }}>
                <label>Backdrop Box</label>
                <div className="tm-btn-group">
                  {([
                    ['none', 'None'],
                    ['tight_box', 'Tight Box'],
                    ['full_banner', 'Full Banner'],
                    ['line_strips', 'Line Strips']
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`tm-seg-btn ${effect.backdropMode === val ? 'active' : ''}`}
                      onClick={() => onUpdate({ backdropMode: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {effect.backdropMode !== 'none' && (
                <div className="tm-slider-row">
                  <label>Box Border</label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={effect.backdropBorderWidth ?? 0.3}
                    onDoubleClick={() => onUpdate({ backdropBorderWidth: 0.3 })}
                    onChange={e => onUpdate({ backdropBorderWidth: parseFloat(e.target.value) })}
                  />
                  <span className="tm-val-badge">{Math.round((effect.backdropBorderWidth ?? 0.3) * 100)}%</span>
                </div>
              )}

              <div className="tm-row">
                <label>Internal BG</label>
                <div className="tm-btn-group">
                  {([
                    ['transparent', 'Transparent (No BG)'],
                    ['solid', 'Solid'],
                    ['gradient', '2-Tone Grad'],
                    ['color_bars', 'Color Bars']
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`tm-seg-btn ${effect.bgMode === val ? 'active' : ''}`}
                      onClick={() => onUpdate({ bgMode: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 6. Layout Motion & Transitions */}
            <div className="tm-panel">
              <div className="tm-panel-header">
                <span>Layout Motion & Page Transitions (Sent to text_out)</span>
              </div>

              <div className="tm-row">
                <label>Layout Mode</label>
                <div className="tm-btn-group">
                  {([
                    ['page', 'Page'],
                    ['lower_third', 'Lower 3rd'],
                    ['roll', 'Vertical Roll'],
                    ['crawl', 'Horiz Crawl']
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`tm-seg-btn ${effect.layoutMode === val ? 'active' : ''}`}
                      onClick={() => onUpdate({ layoutMode: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {(effect.layoutMode === 'roll' || effect.layoutMode === 'crawl') && (
                <div className="tm-slider-row">
                  <label>Scroll Speed</label>
                  <input
                    type="range"
                    min={-2}
                    max={2}
                    step={0.05}
                    value={effect.scrollSpeed ?? 0.4}
                    onDoubleClick={() => onUpdate({ scrollSpeed: 0.4 })}
                    onChange={e => onUpdate({ scrollSpeed: parseFloat(e.target.value) })}
                  />
                  <span className="tm-val-badge">{(effect.scrollSpeed ?? 0.4).toFixed(2)}</span>
                </div>
              )}

              <div className="tm-row">
                <label>Transition</label>
                <div className="tm-btn-group">
                  {([
                    ['cut', 'Cut'],
                    ['crossfade', 'Crossfade'],
                    ['fade_out_in', 'Fade Out/In'],
                    ['typewriter', 'Typewriter'],
                    ['wipe_lr', 'Wipe L→R'],
                    ['venetian', 'Venetian'],
                    ['slide_up', 'Slide Up']
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`tm-seg-btn ${effect.transitionMode === val ? 'active' : ''}`}
                      onClick={() => onUpdate({ transitionMode: val, manualTriggerTime: Date.now() })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {effect.transitionMode !== 'cut' && (
                <div className="tm-slider-row">
                  <label title="Transition Duration (0.05s – 30.0s, logarithmic slider)">Trans Duration</label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.002}
                    value={durationToLogSlider(effect.transitionDuration ?? 0.6)}
                    onDoubleClick={() => onUpdate({ transitionDuration: 0.6 })}
                    onChange={e => onUpdate({ transitionDuration: logSliderToDuration(parseFloat(e.target.value)) })}
                  />
                  <div className="tm-num-input-wrap" title="Click to type any duration (0.05 – 30.0 s)">
                    <input
                      type="text"
                      inputMode="decimal"
                      className="tm-num-input"
                      value={durDraft}
                      onFocus={e => {
                        setIsEditingDur(true);
                        e.currentTarget.select();
                      }}
                      onChange={e => setDurDraft(e.target.value)}
                      onBlur={commitDurationDraft}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          commitDurationDraft();
                          e.currentTarget.blur();
                        } else if (e.key === 'Escape') {
                          setIsEditingDur(false);
                          const d = effect.transitionDuration ?? 0.6;
                          setDurDraft(d >= 10 ? d.toFixed(1) : d.toFixed(2));
                          e.currentTarget.blur();
                        }
                      }}
                    />
                    <span className="tm-num-unit">s</span>
                  </div>
                </div>
              )}

              {effect.transitionMode === 'typewriter' && (
                <div className="tm-row">
                  <label>Cursor Style</label>
                  <div className="tm-btn-group">
                    {([
                      ['block', 'Block (█)'],
                      ['underscore', 'Underscore (_)'],
                      ['none', 'None']
                    ] as const).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        className={`tm-seg-btn ${effect.typewriterCursor === val ? 'active' : ''}`}
                        onClick={() => onUpdate({ typewriterCursor: val })}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 7. Analog CRT / NTSC Degradation Shader Rack */}
            <div className="tm-panel">
              <div className="tm-panel-header">
                <span>Analog Video / NTSC Character Degradation Rack</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button
                    type="button"
                    className={`tm-seg-pill ${currentFxMode === 'on' ? 'active-full' : ''}`}
                    onClick={() => onUpdate({ analogFxMode: 'on', analogFxMaster: true })}
                    title="Apply shaders to both incoming video and title text"
                  >
                    On (Full)
                  </button>
                  <button
                    type="button"
                    className={`tm-seg-pill ${currentFxMode === 'text_only' ? 'active-text' : ''}`}
                    onClick={() => onUpdate({ analogFxMode: 'text_only', analogFxMaster: true })}
                    title="Apply shaders to Title Text only (incoming video stays clean)"
                  >
                    Text Only
                  </button>
                  <button
                    type="button"
                    className={`tm-seg-pill ${currentFxMode === 'off' ? 'active-off' : ''}`}
                    onClick={() => onUpdate({ analogFxMode: 'off', analogFxMaster: false })}
                    title="Bypass all analog degradation effects"
                  >
                    Off
                  </button>
                </div>
              </div>

              <div className="tm-fx-grid">
                {/* Pixel Grid */}
                <div className="tm-fx-card">
                  <div className="tm-fx-card-header">
                    <label>
                      <input
                        type="checkbox"
                        checked={effect.pixelateEnabled !== false}
                        onChange={e => onUpdate({ pixelateEnabled: e.target.checked })}
                        style={{ marginRight: 6 }}
                      />
                      Pixel Grid / 240p
                    </label>
                    <span className="tm-val-badge">{Math.round((effect.pixelateAmount ?? 0.3) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    disabled={currentFxMode === 'off' || effect.pixelateEnabled === false}
                    value={effect.pixelateAmount ?? 0.3}
                    onDoubleClick={() => onUpdate({ pixelateAmount: 0.3 })}
                    onChange={e => onUpdate({ pixelateAmount: parseFloat(e.target.value) })}
                  />
                </div>

                {/* NTSC Chroma Bleed */}
                <div className="tm-fx-card">
                  <div className="tm-fx-card-header">
                    <label>
                      <input
                        type="checkbox"
                        checked={effect.chromaBleedEnabled !== false}
                        onChange={e => onUpdate({ chromaBleedEnabled: e.target.checked })}
                        style={{ marginRight: 6 }}
                      />
                      NTSC Chroma Bleed
                    </label>
                    <span className="tm-val-badge">{Math.round((effect.chromaBleedAmount ?? 0.35) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    disabled={currentFxMode === 'off' || effect.chromaBleedEnabled === false}
                    value={effect.chromaBleedAmount ?? 0.35}
                    onDoubleClick={() => onUpdate({ chromaBleedAmount: 0.35 })}
                    onChange={e => onUpdate({ chromaBleedAmount: parseFloat(e.target.value) })}
                  />
                </div>

                {/* CRT Scanlines */}
                <div className="tm-fx-card">
                  <div className="tm-fx-card-header">
                    <label>
                      <input
                        type="checkbox"
                        checked={effect.scanlinesEnabled !== false}
                        onChange={e => onUpdate({ scanlinesEnabled: e.target.checked })}
                        style={{ marginRight: 6 }}
                      />
                      CRT Scanlines
                    </label>
                    <span className="tm-val-badge">{Math.round((effect.scanlinesAmount ?? 0.25) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    disabled={currentFxMode === 'off' || effect.scanlinesEnabled === false}
                    value={effect.scanlinesAmount ?? 0.25}
                    onDoubleClick={() => onUpdate({ scanlinesAmount: 0.25 })}
                    onChange={e => onUpdate({ scanlinesAmount: parseFloat(e.target.value) })}
                  />
                </div>

                {/* H-Sync Jitter */}
                <div className="tm-fx-card">
                  <div className="tm-fx-card-header">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!effect.jitterEnabled}
                        onChange={e => onUpdate({ jitterEnabled: e.target.checked })}
                        style={{ marginRight: 6 }}
                      />
                      H-Sync Tape Jitter
                    </label>
                    <span className="tm-val-badge">{Math.round((effect.jitterAmount ?? 0.2) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    disabled={currentFxMode === 'off' || !effect.jitterEnabled}
                    value={effect.jitterAmount ?? 0.2}
                    onDoubleClick={() => onUpdate({ jitterAmount: 0.2 })}
                    onChange={e => onUpdate({ jitterAmount: parseFloat(e.target.value) })}
                  />
                </div>

                {/* Analog Luma Snow */}
                <div className="tm-fx-card" style={{ gridColumn: '1 / -1' }}>
                  <div className="tm-fx-card-header">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!effect.noiseEnabled}
                        onChange={e => onUpdate({ noiseEnabled: e.target.checked })}
                        style={{ marginRight: 6 }}
                      />
                      Analog Luma Snow / RF Grain
                    </label>
                    <span className="tm-val-badge">{Math.round((effect.noiseAmount ?? 0.15) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    disabled={currentFxMode === 'off' || !effect.noiseEnabled}
                    value={effect.noiseAmount ?? 0.15}
                    onDoubleClick={() => onUpdate({ noiseAmount: 0.15 })}
                    onChange={e => onUpdate({ noiseAmount: parseFloat(e.target.value) })}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

