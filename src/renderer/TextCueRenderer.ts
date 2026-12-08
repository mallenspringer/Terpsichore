import { parseRichText, RichTextHeadingLevel, RichTextLine } from '../utils/richTextParser';

interface CachedTextCanvas {
  canvas: HTMLCanvasElement;
  lastSignature: string;
  width: number;
  height: number;
}

interface WrappedCueRun {
  text: string;
  bold: boolean;
  italic: boolean;
  width: number;
}

interface WrappedCueLine {
  headingLevel: RichTextHeadingLevel;
  runs: WrappedCueRun[];
  totalWidth: number;
}

function getCueFontCss(fontSize: number, bold: boolean, italic: boolean): string {
  const slant = italic ? 'italic ' : '';
  const weight = bold ? 800 : 600;
  return `${slant}${weight} ${fontSize}px "Inter", "Segoe UI", system-ui, -apple-system, sans-serif`;
}

export class TextCueRenderer {
  private static instance: TextCueRenderer;
  private cache = new Map<string, CachedTextCanvas>();

  public static getInstance(): TextCueRenderer {
    if (!TextCueRenderer.instance) {
      TextCueRenderer.instance = new TextCueRenderer();
    }
    return TextCueRenderer.instance;
  }

  public renderToCanvas(
    key: string,
    text: string,
    width: number = 1280,
    height: number = 720,
    parseMarkdown: boolean = true
  ): { canvas: HTMLCanvasElement; dirty: boolean } {
    const safeW = Math.max(64, width);
    const safeH = Math.max(64, height);
    const sig = `${parseMarkdown ? 'md' : 'raw'}|${text}`;
    let entry = this.cache.get(key);

    if (
      entry &&
      entry.lastSignature === sig &&
      entry.width === safeW &&
      entry.height === safeH
    ) {
      return { canvas: entry.canvas, dirty: false };
    }

    if (!entry) {
      const canvas = document.createElement('canvas');
      canvas.width = safeW;
      canvas.height = safeH;
      entry = { canvas, lastSignature: '', width: safeW, height: safeH };
      this.cache.set(key, entry);
    } else if (entry.width !== safeW || entry.height !== safeH) {
      entry.canvas.width = safeW;
      entry.canvas.height = safeH;
      entry.width = safeW;
      entry.height = safeH;
    }

    entry.lastSignature = sig;
    const ctx = entry.canvas.getContext('2d');
    if (!ctx) {
      return { canvas: entry.canvas, dirty: true };
    }

    ctx.clearRect(0, 0, safeW, safeH);

    const doc = parseRichText(text || '', {
      enabled: parseMarkdown,
      preserveBlackoutPins: false,
      stripBlackoutBrackets: true
    });
    const trimmed = doc.plainText.trim();
    if (!trimmed) {
      return { canvas: entry.canvas, dirty: true };
    }

    const maxTextWidth = safeW * 0.84;
    const maxTextHeight = safeH * 0.82;

    // Pick initial font size based on plain string length, then shrink if wrapped height exceeds safe area
    let fontSize = Math.round(
      trimmed.length <= 24
        ? safeH * 0.11
        : trimmed.length <= 80
        ? safeH * 0.075
        : trimmed.length <= 200
        ? safeH * 0.052
        : safeH * 0.038
    );
    fontSize = Math.max(18, Math.min(120, fontSize));

    const getHeadingScale = (level: RichTextHeadingLevel) =>
      level === 1 ? 1.38 : level === 2 ? 1.2 : level === 3 ? 1.1 : 1.0;

    let wrappedLines: WrappedCueLine[] = [];
    let lineHeights: number[] = [];

    while (fontSize >= 16) {
      wrappedLines = this.wrapRichLines(ctx, doc.lines, maxTextWidth, fontSize, getHeadingScale);
      lineHeights = wrappedLines.map(wl => fontSize * getHeadingScale(wl.headingLevel) * 1.28);
      const totalH = lineHeights.reduce((acc, v) => acc + v, 0);
      if (totalH <= maxTextHeight || fontSize <= 18) {
        break;
      }
      fontSize = Math.max(16, Math.floor(fontSize * 0.86));
    }

    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = Math.max(4, Math.round(fontSize * 0.12));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(2, Math.round(fontSize * 0.05));

    const totalBlockHeight = lineHeights.reduce((acc, v) => acc + v, 0);
    let cursorY = (safeH - totalBlockHeight) / 2;

    for (let i = 0; i < wrappedLines.length; i++) {
      const wl = wrappedLines[i];
      const lh = lineHeights[i];
      const lineFontPx = Math.round(fontSize * getHeadingScale(wl.headingLevel));
      const cy = cursorY + lh / 2;

      let cursorX = (safeW - wl.totalWidth) / 2;
      ctx.textAlign = 'left';
      for (const run of wl.runs) {
        ctx.font = getCueFontCss(lineFontPx, run.bold || wl.headingLevel > 0, run.italic);
        ctx.fillText(run.text, cursorX, cy);
        cursorX += run.width;
      }
      cursorY += lh;
    }

    return { canvas: entry.canvas, dirty: true };
  }

  private wrapRichLines(
    ctx: CanvasRenderingContext2D,
    richLines: RichTextLine[],
    maxWidth: number,
    baseFontSize: number,
    getHeadingScale: (level: RichTextHeadingLevel) => number
  ): WrappedCueLine[] {
    const result: WrappedCueLine[] = [];

    for (const rawLine of richLines) {
      if (!rawLine.plainText.trim()) {
        result.push({ headingLevel: 0, runs: [], totalWidth: 0 });
        continue;
      }

      const lineFontPx = Math.round(baseFontSize * getHeadingScale(rawLine.headingLevel));
      const pieces: { text: string; isSpace: boolean; bold: boolean; italic: boolean }[] = [];
      for (const run of rawLine.runs) {
        for (const p of run.text.split(/(\s+)/)) {
          if (!p) continue;
          pieces.push({ text: p, isSpace: /^\s+$/.test(p), bold: run.bold, italic: run.italic });
        }
      }

      let curRuns: WrappedCueRun[] = [];
      let curWidth = 0;

      const pushLine = () => {
        while (curRuns.length > 0 && /^\s+$/.test(curRuns[curRuns.length - 1].text)) {
          const popped = curRuns.pop()!;
          curWidth -= popped.width;
        }
        result.push({ headingLevel: rawLine.headingLevel, runs: curRuns, totalWidth: Math.max(0, curWidth) });
        curRuns = [];
        curWidth = 0;
      };

      for (const piece of pieces) {
        if (curRuns.length === 0 && piece.isSpace) continue;
        ctx.font = getCueFontCss(lineFontPx, piece.bold || rawLine.headingLevel > 0, piece.italic);
        const pw = ctx.measureText ? ctx.measureText(piece.text).width : piece.text.length * lineFontPx * 0.6;
        if (!piece.isSpace && curRuns.length > 0 && curWidth + pw > maxWidth) {
          pushLine();
        }
        const prev = curRuns[curRuns.length - 1];
        if (prev && prev.bold === piece.bold && prev.italic === piece.italic) {
          prev.text += piece.text;
          prev.width += pw;
        } else {
          curRuns.push({ text: piece.text, bold: piece.bold, italic: piece.italic, width: pw });
        }
        curWidth += pw;
      }

      if (curRuns.length > 0) pushLine();
    }

    return result;
  }
}
