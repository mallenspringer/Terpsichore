import { TextMakerEffect } from '../state/types';
import {
  parseRichText,
  sliceRichTextByVisibleChars,
  RichTextHeadingLevel,
  RichTextRun,
  RichTextLine,
  RichTextDocument
} from '../utils/richTextParser';

export interface TextMakerLayoutMetrics {
  /** Normalized tight bounding box of the rendered text block: [minU, minV, maxU, maxV] */
  bounds: [number, number, number, number];
  /** V coordinate (0..1) separating Line 1 (Header) from Line 2+ */
  headerSplitV: number;
  /** Top V coordinate (0..1) of the first line */
  startV: number;
  /** Height of a single body line in normalized V (0..1) */
  lineStepV: number;
  /** Total number of wrapped lines */
  lineCount: number;
  /** True when the rendered card begins with a Performance Markdown heading (# / ## / ###) */
  hasTopHeading?: boolean;
}

interface CachedGlyphEntry {
  canvas: HTMLCanvasElement;
  cacheSignature: string;
  width: number;
  height: number;
  metrics: TextMakerLayoutMetrics;
}

interface WrappedRichRun {
  text: string;
  bold: boolean;
  italic: boolean;
  width: number;
}

interface WrappedRichLine {
  headingLevel: RichTextHeadingLevel;
  runs: WrappedRichRun[];
  totalWidth: number;
}

const DEFAULT_METRICS: TextMakerLayoutMetrics = {
  bounds: [0.2, 0.4, 0.8, 0.6],
  headerSplitV: 0.5,
  startV: 0.4,
  lineStepV: 0.1,
  lineCount: 1,
  hasTopHeading: false
};

export function getFontCssStack(
  fontFamily: TextMakerEffect['fontFamily'],
  fontSize: number,
  style?: { bold?: boolean; italic?: boolean }
): string {
  const isBold = Boolean(style?.bold);
  const isItalic = Boolean(style?.italic);
  const slant = isItalic ? 'italic ' : '';

  switch (fontFamily) {
    case 'slab_serif':
      return `${slant}${isBold ? 900 : 700} ${fontSize}px "Rockwell", "Courier New", "Georgia", serif`;
    case 'vcr_osd':
      return `${slant}${isBold ? 900 : 600} ${fontSize}px "Consolas", "Lucida Console", "Courier New", monospace`;
    case 'brush_script':
      return `italic ${isBold ? 900 : 700} ${fontSize}px "Brush Script MT", "Segoe Script", "Georgia", cursive`;
    case 'lcd_digital':
      return `${slant}${isBold ? 900 : 600} ${fontSize}px "Consolas", "Impact", "Courier New", monospace`;
    case 'broadcast_sans':
    default:
      return `${slant}${isBold ? 900 : 700} ${fontSize}px "Arial Black", "Impact", "Segoe UI", sans-serif`;
  }
}

export class TextMakerRenderer {
  private static instance: TextMakerRenderer;
  private cache = new Map<string, CachedGlyphEntry>();

  public static getInstance(): TextMakerRenderer {
    if (!TextMakerRenderer.instance) {
      TextMakerRenderer.instance = new TextMakerRenderer();
    }
    return TextMakerRenderer.instance;
  }

  public renderGlyphMask(
    key: string,
    rawText: string,
    ef: TextMakerEffect,
    width: number = 1280,
    height: number = 720,
    typewriterProgress: number = 1.0,
    parseMarkdownOverride?: boolean
  ): { canvas: HTMLCanvasElement; dirty: boolean; metrics: TextMakerLayoutMetrics } {
    const safeW = Math.max(64, width);
    const safeH = Math.max(64, height);
    const mdEnabled = parseMarkdownOverride !== undefined ? parseMarkdownOverride : (ef.parseMarkdown !== false);

    // 1. Parse Performance Markdown into structured lines & runs
    let doc: RichTextDocument = parseRichText(rawText || '', {
      enabled: mdEnabled,
      preserveBlackoutPins: false,
      stripBlackoutBrackets: true
    });

    if (ef.allCaps) {
      const upperLines: RichTextLine[] = doc.lines.map(l => ({
        headingLevel: l.headingLevel,
        runs: l.runs.map(r => ({ ...r, text: r.text.toUpperCase() })),
        plainText: l.plainText.toUpperCase()
      }));
      const plainText = upperLines.map(l => l.plainText).join('\n');
      doc = {
        lines: upperLines,
        plainText,
        visibleCharCount: plainText.length,
        hasHeadings: doc.hasHeadings
      };
    }

    if (ef.layoutMode === 'crawl') {
      const nonEmpty = doc.lines.filter(l => l.plainText.trim().length > 0);
      const crawlRuns: RichTextRun[] = [];
      nonEmpty.forEach((line, idx) => {
        if (idx > 0) {
          crawlRuns.push({ text: '   •   ', bold: false, italic: false, pin: 'normal' });
        }
        line.runs.forEach(r => crawlRuns.push({ ...r }));
      });
      const plain = crawlRuns.map(r => r.text).join('');
      doc = {
        lines: [{ headingLevel: nonEmpty[0]?.headingLevel ?? 0, runs: crawlRuns, plainText: plain }],
        plainText: plain,
        visibleCharCount: plain.length,
        hasHeadings: (nonEmpty[0]?.headingLevel ?? 0) > 0
      };
    }

    // 2. Apply visible-character typewriter slicing (never leaks raw Markdown syntax)
    if (ef.transitionMode === 'typewriter' && typewriterProgress < 0.999) {
      const totalChars = doc.visibleCharCount;
      const visibleChars = Math.max(0, Math.floor(totalChars * Math.max(0, typewriterProgress)));
      const cursorChar =
        ef.typewriterCursor === 'block'
          ? '█'
          : ef.typewriterCursor === 'underscore'
          ? '_'
          : '';
      doc = sliceRichTextByVisibleChars(doc, visibleChars, cursorChar);
    }

    const docSig = doc.lines
      .map(l => `${l.headingLevel}:${l.runs.map(r => `${r.bold ? 'b' : ''}${r.italic ? 'i' : ''}/${r.text}`).join('`')}`)
      .join('\n');

    const signature = [
      docSig,
      ef.fontFamily,
      ef.fontSize,
      ef.stretchMode,
      ef.textAlign,
      ef.letterSpacing,
      ef.lineHeight,
      ef.headerOverrideEnabled ? '1' : '0',
      ef.headerScale,
      ef.layoutMode === 'crawl' ? 'crawl' : 'wrap',
      safeW,
      safeH
    ].join('|');

    let entry = this.cache.get(key);
    if (entry && entry.cacheSignature === signature && entry.width === safeW && entry.height === safeH) {
      return { canvas: entry.canvas, dirty: false, metrics: entry.metrics };
    }

    if (!entry) {
      const canvas = document.createElement('canvas');
      canvas.width = safeW;
      canvas.height = safeH;
      entry = {
        canvas,
        cacheSignature: '',
        width: safeW,
        height: safeH,
        metrics: { ...DEFAULT_METRICS }
      };
      this.cache.set(key, entry);
    } else if (entry.width !== safeW || entry.height !== safeH) {
      entry.canvas.width = safeW;
      entry.canvas.height = safeH;
      entry.width = safeW;
      entry.height = safeH;
    }

    entry.cacheSignature = signature;
    const ctx = entry.canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, safeW, safeH);
    }

    const trimmed = doc.plainText.trim();
    if (!trimmed) {
      entry.metrics = {
        bounds: [0.5, 0.5, 0.5, 0.5],
        headerSplitV: 0.5,
        startV: 0.5,
        lineStepV: 0.1,
        lineCount: 0,
        hasTopHeading: false
      };
      return { canvas: entry.canvas, dirty: true, metrics: entry.metrics };
    }

    const scaleFactor = safeH / 720;
    const baseFontSize = Math.max(12, Math.round((ef.fontSize ?? 52) * scaleFactor));
    const stretchX = ef.stretchMode === '2x_wide' ? 1.65 : 1.0;
    const stretchY = ef.stretchMode === '2x_tall' ? 1.65 : 1.0;
    const maxTextWidth = (safeW * 0.82) / stretchX;
    const headerScale = ef.headerScale ?? 1.4;

    if (ctx && 'letterSpacing' in ctx) {
      (ctx as any).letterSpacing = `${Math.round((ef.letterSpacing ?? 1) * scaleFactor)}px`;
    }

    const getLineScale = (headingLevel: RichTextHeadingLevel, lineIdx: number): number => {
      if (headingLevel === 1) return headerScale;
      if (headingLevel === 2) return 1 + (headerScale - 1) * 0.55;
      if (headingLevel === 3) return 1 + (headerScale - 1) * 0.25;
      if (lineIdx === 0 && ef.headerOverrideEnabled) return headerScale;
      return 1.0;
    };

    const wrappedLines: WrappedRichLine[] =
      ef.layoutMode === 'crawl'
        ? doc.lines.map((l, idx) =>
            this.measureSingleLine(ctx, l, ef.fontFamily, Math.round(baseFontSize * getLineScale(l.headingLevel, idx)))
          )
        : this.wrapRichLines(ctx, doc.lines, maxTextWidth, ef.fontFamily, baseFontSize, getLineScale);

    const lineMult = ef.lineHeight ?? 1.25;
    const lineStepPxs = wrappedLines.map((wl, idx) => {
      const lScale = getLineScale(wl.headingLevel, idx);
      return baseFontSize * lScale * lineMult * stretchY;
    });
    const bodyStepPx = baseFontSize * lineMult * stretchY;
    const totalHeightPx = lineStepPxs.reduce((acc, s) => acc + s, 0);

    const startYPx = (safeH - totalHeightPx) / 2;
    let maxMeasuredW = 0;

    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
    }

    let currentTopY = startYPx;
    const hasTopHeading = wrappedLines.length > 0 && wrappedLines[0].headingLevel > 0;
    let headerSplitYPx = startYPx + (lineStepPxs[0] ?? bodyStepPx);
    let inTopHeadingBlock = hasTopHeading;

    for (let i = 0; i < wrappedLines.length; i++) {
      const wl = wrappedLines[i];
      const lScale = getLineScale(wl.headingLevel, i);
      const lineFontSize = Math.round(baseFontSize * lScale);
      const stepPx = lineStepPxs[i];
      const lineCenterY = currentTopY + stepPx / 2;

      const stretchedW = wl.totalWidth * stretchX;
      if (stretchedW > maxMeasuredW) {
        maxMeasuredW = stretchedW;
      }

      if (ctx && wl.runs.length > 0) {
        let startX = (safeW - stretchedW) / 2;
        if (ef.textAlign === 'left') {
          startX = safeW * 0.12;
        } else if (ef.textAlign === 'right') {
          startX = safeW * 0.88 - stretchedW;
        }

        let cursorX = startX;
        for (const run of wl.runs) {
          ctx.save();
          ctx.font = getFontCssStack(ef.fontFamily, lineFontSize, {
            bold: run.bold || wl.headingLevel > 0,
            italic: run.italic
          });
          ctx.textAlign = 'left';
          ctx.translate(cursorX, lineCenterY);
          ctx.scale(stretchX, stretchY);
          ctx.fillText(run.text, 0, 0);
          ctx.restore();
          cursorX += run.width * stretchX;
        }
      }

      if (i === 0) {
        headerSplitYPx = currentTopY + stepPx;
      } else if (inTopHeadingBlock && wl.headingLevel > 0) {
        headerSplitYPx = currentTopY + stepPx;
      } else {
        inTopHeadingBlock = false;
      }
      currentTopY += stepPx;
    }

    const padX = Math.max(16, baseFontSize * 0.45);
    const padY = Math.max(10, baseFontSize * 0.25);

    let minX = (safeW - maxMeasuredW) / 2 - padX;
    let maxX = (safeW + maxMeasuredW) / 2 + padX;
    if (ef.textAlign === 'left') {
      minX = safeW * 0.12 - padX;
      maxX = safeW * 0.12 + maxMeasuredW + padX;
    } else if (ef.textAlign === 'right') {
      minX = safeW * 0.88 - maxMeasuredW - padX;
      maxX = safeW * 0.88 + padX;
    }

    const minU = Math.max(0.02, Math.min(0.98, minX / safeW));
    const maxU = Math.max(0.02, Math.min(0.98, maxX / safeW));
    const minV = Math.max(0.02, Math.min(0.98, (startYPx - padY) / safeH));
    const maxV = Math.max(0.02, Math.min(0.98, (startYPx + totalHeightPx + padY) / safeH));

    entry.metrics = {
      bounds: [minU, minV, maxU, maxV],
      headerSplitV: Math.max(0, Math.min(1, headerSplitYPx / safeH)),
      startV: Math.max(0, Math.min(1, startYPx / safeH)),
      lineStepV: Math.max(0.01, bodyStepPx / safeH),
      lineCount: wrappedLines.length,
      hasTopHeading
    };

    return { canvas: entry.canvas, dirty: true, metrics: entry.metrics };
  }

  private measureTextPiece(
    ctx: CanvasRenderingContext2D | null,
    fontFamily: TextMakerEffect['fontFamily'],
    fontSize: number,
    text: string,
    bold: boolean,
    italic: boolean
  ): number {
    if (!text) return 0;
    if (ctx && ctx.measureText) {
      ctx.font = getFontCssStack(fontFamily, fontSize, { bold, italic });
      return ctx.measureText(text).width;
    }
    return text.length * fontSize * 0.6;
  }

  private measureSingleLine(
    ctx: CanvasRenderingContext2D | null,
    line: RichTextLine,
    fontFamily: TextMakerEffect['fontFamily'],
    fontSize: number
  ): WrappedRichLine {
    let totalWidth = 0;
    const runs: WrappedRichRun[] = line.runs.map(r => {
      const w = this.measureTextPiece(ctx, fontFamily, fontSize, r.text, r.bold || line.headingLevel > 0, r.italic);
      totalWidth += w;
      return { text: r.text, bold: r.bold, italic: r.italic, width: w };
    });
    return { headingLevel: line.headingLevel, runs, totalWidth };
  }

  private wrapRichLines(
    ctx: CanvasRenderingContext2D | null,
    richLines: RichTextLine[],
    maxWidth: number,
    fontFamily: TextMakerEffect['fontFamily'],
    baseFontSize: number,
    getLineScale: (headingLevel: RichTextHeadingLevel, lineIdx: number) => number
  ): WrappedRichLine[] {
    const result: WrappedRichLine[] = [];

    for (let rIdx = 0; rIdx < richLines.length; rIdx++) {
      const rawLine = richLines[rIdx];
      if (!rawLine.plainText.trim()) {
        result.push({ headingLevel: 0, runs: [], totalWidth: 0 });
        continue;
      }

      // Tokenize runs into alternating word / whitespace pieces preserving bold & italic
      const pieces: { text: string; isSpace: boolean; bold: boolean; italic: boolean }[] = [];
      for (const run of rawLine.runs) {
        const parts = run.text.split(/(\s+)/);
        for (const p of parts) {
          if (!p) continue;
          pieces.push({
            text: p,
            isSpace: /^\s+$/.test(p),
            bold: run.bold,
            italic: run.italic
          });
        }
      }

      let curRuns: WrappedRichRun[] = [];
      let curWidth = 0;

      const pushLine = () => {
        // Trim trailing whitespace runs on wrapped line
        while (curRuns.length > 0 && /^\s+$/.test(curRuns[curRuns.length - 1].text)) {
          const popped = curRuns.pop()!;
          curWidth -= popped.width;
        }
        result.push({
          headingLevel: rawLine.headingLevel,
          runs: curRuns,
          totalWidth: Math.max(0, curWidth)
        });
        curRuns = [];
        curWidth = 0;
      };

      for (const piece of pieces) {
        const lineFontSize = Math.round(baseFontSize * getLineScale(rawLine.headingLevel, result.length));
        const effBold = piece.bold || rawLine.headingLevel > 0;

        // Skip leading whitespace at the start of a wrapped line
        if (curRuns.length === 0 && piece.isSpace) continue;

        const pieceW = this.measureTextPiece(ctx, fontFamily, lineFontSize, piece.text, effBold, piece.italic);

        if (!piece.isSpace && curRuns.length > 0 && curWidth + pieceW > maxWidth) {
          pushLine();
        }

        // Recalculate width if line index changed from 0 (header) to 1 (body)
        const activeFontSize = Math.round(baseFontSize * getLineScale(rawLine.headingLevel, result.length));
        const finalW =
          activeFontSize === lineFontSize
            ? pieceW
            : this.measureTextPiece(ctx, fontFamily, activeFontSize, piece.text, effBold, piece.italic);

        const prev = curRuns[curRuns.length - 1];
        if (prev && prev.bold === piece.bold && prev.italic === piece.italic) {
          prev.text += piece.text;
          prev.width += finalW;
        } else {
          curRuns.push({ text: piece.text, bold: piece.bold, italic: piece.italic, width: finalW });
        }
        curWidth += finalW;
      }

      if (curRuns.length > 0) {
        pushLine();
      }
    }

    return result;
  }
}
