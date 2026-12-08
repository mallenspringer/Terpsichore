export type RichTextPinState = 'normal' | 'pinned' | 'preredacted';
export type RichTextHeadingLevel = 0 | 1 | 2 | 3;

export interface RichTextRun {
  text: string;
  bold: boolean;
  italic: boolean;
  pin: RichTextPinState;
}

export interface RichTextLine {
  headingLevel: RichTextHeadingLevel;
  runs: RichTextRun[];
  plainText: string;
}

export interface RichTextDocument {
  lines: RichTextLine[];
  plainText: string;
  visibleCharCount: number;
  hasHeadings: boolean;
}

export interface ParseRichTextOptions {
  /** When false, returns literal text with no Markdown parsing. Defaults to true. */
  enabled?: boolean;
  /** When true, preserves [pinned] and [[preredacted]] pin states on runs; when false, brackets are still stripped cleanly (pin normalized to 'normal'). Defaults to false. */
  preserveBlackoutPins?: boolean;
  /** When false, leaves literal [brackets] untouched instead of stripping them. Defaults to true. */
  stripBlackoutBrackets?: boolean;
}

const ESC_HASH = '\uE001';
const ESC_STAR = '\uE002';
const ESC_LBRK = '\uE003';
const ESC_RBRK = '\uE004';
const ESC_BSLH = '\uE005';

function protectEscapes(input: string): string {
  return input
    .replace(/\\\\/g, ESC_BSLH)
    .replace(/\\#/g, ESC_HASH)
    .replace(/\\\*/g, ESC_STAR)
    .replace(/\\\[/g, ESC_LBRK)
    .replace(/\\\]/g, ESC_RBRK);
}

function restoreEscapes(input: string): string {
  return input
    .replace(/\uE001/g, '#')
    .replace(/\uE002/g, '*')
    .replace(/\uE003/g, '[')
    .replace(/\uE004/g, ']')
    .replace(/\uE005/g, '\\');
}

/**
 * Strips HTML-style <!-- stage notes / comments --> while avoiding phantom blank lines
 * where an entire line consisted solely of a comment.
 */
export function stripHtmlComments(raw: string): string {
  const normalized = (raw || '').replace(/\r\n?/g, '\n');
  if (!normalized.includes('<!--')) return normalized;

  // Remove standalone comment-only lines (including their trailing newline) first
  let out = normalized.replace(/^[ \t]*<!--[\s\S]*?-->[ \t]*\n?/gm, '');
  // Collapse inline comments surrounded by horizontal spaces into a single space
  out = out.replace(/[ \t]+<!--[\s\S]*?-->[ \t]+/g, ' ');
  // Remove any remaining inline comments
  out = out.replace(/<!--[\s\S]*?-->/g, '');
  return out;
}

/**
 * Finds the matching closing delimiter for `***`, `**`, or `*` starting after `openEnd`.
 * Guards against whitespace immediately inside the opening/closing delimiters so
 * decorative dividers like `* * *` remain literal.
 */
function findClosingStar(line: string, delim: string, openEnd: number): number {
  const len = delim.length;
  if (openEnd >= line.length) return -1;
  // Disallow whitespace immediately after opening delimiter
  if (/\s/.test(line[openEnd])) return -1;

  let pos = openEnd;
  while (pos <= line.length - len) {
    const idx = line.indexOf(delim, pos);
    if (idx === -1) return -1;
    // Disallow whitespace immediately before closing delimiter
    if (idx > openEnd && !/\s/.test(line[idx - 1])) {
      // Avoid matching `**` as the start of `***` if looking for `**` (allow if exact or end)
      if (delim === '*' && line[idx + 1] === '*') {
        pos = idx + 2;
        continue;
      }
      return idx;
    }
    pos = idx + 1;
  }
  return -1;
}

function parseInlineRuns(
  text: string,
  bold: boolean,
  italic: boolean,
  pin: RichTextPinState,
  stripBrackets: boolean,
  preservePins: boolean,
  out: RichTextRun[]
): void {
  let i = 0;
  let buf = '';

  const flush = () => {
    if (!buf) return;
    const restored = restoreEscapes(buf);
    const effectivePin: RichTextPinState = preservePins ? pin : 'normal';
    const prev = out[out.length - 1];
    if (prev && prev.bold === bold && prev.italic === italic && prev.pin === effectivePin) {
      prev.text += restored;
    } else {
      out.push({ text: restored, bold, italic, pin: effectivePin });
    }
    buf = '';
  };

  while (i < text.length) {
    const ch = text[i];

    // Blackout bracket pinning: [[preredacted]] or [pinned]
    if (stripBrackets && ch === '[') {
      const isDouble = text[i + 1] === '[';
      const closeMarker = isDouble ? ']]' : ']';
      const innerStart = i + (isDouble ? 2 : 1);
      const closeIdx = text.indexOf(closeMarker, innerStart);
      if (closeIdx !== -1 && closeIdx > innerStart) {
        flush();
        const inner = text.slice(innerStart, closeIdx);
        const nextPin: RichTextPinState = isDouble
          ? 'preredacted'
          : pin === 'preredacted'
          ? 'preredacted'
          : 'pinned';
        parseInlineRuns(inner, bold, italic, nextPin, stripBrackets, preservePins, out);
        i = closeIdx + closeMarker.length;
        continue;
      }
    }

    // Emphasis: ***bold+italic***, **bold**, *italic*
    if (ch === '*') {
      if (text.startsWith('***', i)) {
        const closeIdx = findClosingStar(text, '***', i + 3);
        if (closeIdx !== -1) {
          flush();
          parseInlineRuns(text.slice(i + 3, closeIdx), true, true, pin, stripBrackets, preservePins, out);
          i = closeIdx + 3;
          continue;
        }
      }
      if (text.startsWith('**', i)) {
        const closeIdx = findClosingStar(text, '**', i + 2);
        if (closeIdx !== -1) {
          flush();
          parseInlineRuns(text.slice(i + 2, closeIdx), true, italic, pin, stripBrackets, preservePins, out);
          i = closeIdx + 2;
          continue;
        }
      }
      const closeIdx = findClosingStar(text, '*', i + 1);
      if (closeIdx !== -1) {
        flush();
        parseInlineRuns(text.slice(i + 1, closeIdx), bold, true, pin, stripBrackets, preservePins, out);
        i = closeIdx + 1;
        continue;
      }
    }

    buf += ch;
    i++;
  }

  flush();
}

/**
 * Parses a Performance Markdown string into structured lines and styled runs.
 * Preserves Blackout [pin]/[[redact]] annotations when `preserveBlackoutPins` is true.
 */
export function parseRichText(raw: string, opts: ParseRichTextOptions = {}): RichTextDocument {
  const enabled = opts.enabled ?? true;
  const preservePins = opts.preserveBlackoutPins ?? false;
  const stripBrackets = opts.stripBlackoutBrackets ?? true;

  const normalized = (raw || '').replace(/\r\n?/g, '\n');

  if (!enabled) {
    const rawLines = normalized.split('\n');
    const lines: RichTextLine[] = rawLines.map(l => ({
      headingLevel: 0,
      runs: l ? [{ text: l, bold: false, italic: false, pin: 'normal' }] : [],
      plainText: l
    }));
    const plainText = rawLines.join('\n');
    return {
      lines,
      plainText,
      visibleCharCount: plainText.length,
      hasHeadings: false
    };
  }

  const withoutComments = stripHtmlComments(normalized);
  const protectedText = protectEscapes(withoutComments);
  const rawLines = protectedText.split('\n');

  const lines: RichTextLine[] = [];
  let hasHeadings = false;

  for (const rawLine of rawLines) {
    let headingLevel: RichTextHeadingLevel = 0;
    let body = rawLine;

    const headingMatch = rawLine.match(/^[ \t]*(#{1,3})[ \t]+(.*)$/);
    if (headingMatch) {
      headingLevel = Math.min(3, headingMatch[1].length) as RichTextHeadingLevel;
      body = headingMatch[2];
      hasHeadings = true;
    }

    const runs: RichTextRun[] = [];
    if (body.length > 0) {
      parseInlineRuns(body, false, false, 'normal', stripBrackets, preservePins, runs);
    }

    const plainText = runs.map(r => r.text).join('');
    lines.push({ headingLevel, runs, plainText });
  }

  const plainText = lines.map(l => l.plainText).join('\n');
  return {
    lines,
    plainText,
    visibleCharCount: plainText.length,
    hasHeadings
  };
}

/**
 * Slices a parsed RichTextDocument by visible character count (for Typewriter animation)
 * so Markdown syntax never leaks while typing.
 */
export function sliceRichTextByVisibleChars(
  doc: RichTextDocument,
  visibleChars: number,
  cursorChar: string = ''
): RichTextDocument {
  const maxChars = Math.max(0, Math.floor(visibleChars));
  let remaining = maxChars;
  const outLines: RichTextLine[] = [];
  let hasHeadings = false;

  for (let li = 0; li < doc.lines.length; li++) {
    const line = doc.lines[li];
    if (li > 0) {
      if (remaining <= 0) break;
      remaining -= 1; // count newline
    }

    const outRuns: RichTextRun[] = [];
    for (const run of line.runs) {
      if (remaining <= 0) break;
      if (run.text.length <= remaining) {
        outRuns.push({ ...run });
        remaining -= run.text.length;
      } else {
        outRuns.push({ ...run, text: run.text.slice(0, remaining) });
        remaining = 0;
        break;
      }
    }

    if (line.headingLevel > 0) hasHeadings = true;
    const plainText = outRuns.map(r => r.text).join('');
    outLines.push({ headingLevel: line.headingLevel, runs: outRuns, plainText });

    if (remaining <= 0) break;
  }

  if (outLines.length === 0) {
    outLines.push({ headingLevel: 0, runs: [], plainText: '' });
  }

  if (cursorChar) {
    const lastLine = outLines[outLines.length - 1];
    const lastRun = lastLine.runs[lastLine.runs.length - 1];
    if (lastRun) {
      lastRun.text += cursorChar;
    } else {
      lastLine.runs.push({ text: cursorChar, bold: false, italic: false, pin: 'normal' });
    }
    lastLine.plainText += cursorChar;
  }

  const plainText = outLines.map(l => l.plainText).join('\n');
  return {
    lines: outLines,
    plainText,
    visibleCharCount: plainText.length,
    hasHeadings
  };
}

/**
 * Fast plain-text projection stripping Performance Markdown syntax, comments, and (optionally) Blackout brackets.
 */
export function stripRichText(
  raw: string,
  opts: { enabled?: boolean; stripBlackoutBrackets?: boolean } = {}
): string {
  return parseRichText(raw, {
    enabled: opts.enabled ?? true,
    preserveBlackoutPins: false,
    stripBlackoutBrackets: opts.stripBlackoutBrackets ?? true
  }).plainText;
}

/**
 * Serializes a single styled run back into Performance Markdown (for Poetry Sequencer token re-emission).
 */
export function serializeRichRunToMarkdown(run: RichTextRun): string {
  let s = run.text;
  if (!s) return '';
  if (run.bold && run.italic) s = `***${s}***`;
  else if (run.bold) s = `**${s}**`;
  else if (run.italic) s = `*${s}*`;

  if (run.pin === 'preredacted') s = `[[${s}]]`;
  else if (run.pin === 'pinned') s = `[${s}]`;
  return s;
}

export function serializeHeadingPrefix(level: RichTextHeadingLevel): string {
  if (level === 1) return '# ';
  if (level === 2) return '## ';
  if (level === 3) return '### ';
  return '';
}

export function serializeRichLineToMarkdown(line: RichTextLine): string {
  const prefix = serializeHeadingPrefix(line.headingLevel);
  return prefix + line.runs.map(serializeRichRunToMarkdown).join('');
}
