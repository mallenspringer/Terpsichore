import {
  parseRichText,
  RichTextHeadingLevel,
  RichTextLine,
  RichTextRun,
  serializeHeadingPrefix,
  serializeRichLineToMarkdown,
  serializeRichRunToMarkdown
} from './richTextParser';

export type PoetryUnit = 'word' | 'line' | 'stanza';
export type PoetryRevealMode = 'single' | 'accumulate_line' | 'accumulate_stanza';

export interface PoetryToken {
  text: string;
  lineIndex: number;
  stanzaIndex: number;
  isLineEnd: boolean;
  isStanzaEnd: boolean;
  headingLevel?: RichTextHeadingLevel;
}

/**
 * Splits a rich line into styled word strings (each individually re-wrapped in its active
 * Performance Markdown markers so downstream renderers never receive unclosed `**` or `*`).
 */
function extractStyledWordsFromLine(line: RichTextLine): string[] {
  const words: string[] = [];
  let curParts: RichTextRun[] = [];

  const flushWord = () => {
    if (curParts.length === 0) return;
    words.push(curParts.map(serializeRichRunToMarkdown).join(''));
    curParts = [];
  };

  for (const run of line.runs) {
    const pieces = run.text.split(/(\s+)/);
    for (const p of pieces) {
      if (!p) continue;
      if (/^\s+$/.test(p)) {
        flushWord();
      } else {
        const prev = curParts[curParts.length - 1];
        if (prev && prev.bold === run.bold && prev.italic === run.italic && prev.pin === run.pin) {
          prev.text += p;
        } else {
          curParts.push({ text: p, bold: run.bold, italic: run.italic, pin: run.pin });
        }
      }
    }
  }
  flushWord();
  return words;
}

/**
 * Splits multi-line / multi-stanza poetry or prose into sequential step tokens.
 * Strips HTML stage comments (`<!-- ... -->`), preserves Performance Markdown headings and
 * inline bold/italic cleanly across word/line/stanza boundaries.
 */
export function tokenizePoetry(rawText: string, unit: PoetryUnit): PoetryToken[] {
  const doc = parseRichText(rawText || '', {
    enabled: true,
    preserveBlackoutPins: true,
    stripBlackoutBrackets: true
  });
  if (!doc.plainText.trim()) return [];

  // Group non-empty rich lines into stanzas separated by blank lines
  const stanzas: RichTextLine[][] = [];
  let currentStanza: RichTextLine[] = [];

  for (const line of doc.lines) {
    if (!line.plainText.trim()) {
      if (currentStanza.length > 0) {
        stanzas.push(currentStanza);
        currentStanza = [];
      }
    } else {
      currentStanza.push(line);
    }
  }
  if (currentStanza.length > 0) {
    stanzas.push(currentStanza);
  }

  const tokens: PoetryToken[] = [];
  let globalLineIndex = 0;

  stanzas.forEach((stanzaLines, stanzaIdx) => {
    if (unit === 'stanza') {
      tokens.push({
        text: stanzaLines.map(serializeRichLineToMarkdown).join('\n'),
        lineIndex: globalLineIndex,
        stanzaIndex: stanzaIdx,
        isLineEnd: true,
        isStanzaEnd: true,
        headingLevel: stanzaLines[0]?.headingLevel ?? 0,
      });
      globalLineIndex += stanzaLines.length;
      return;
    }

    stanzaLines.forEach((line, lineOffset) => {
      const isLastLineOfStanza = lineOffset === stanzaLines.length - 1;
      const curLineIdx = globalLineIndex++;

      if (unit === 'line') {
        tokens.push({
          text: serializeRichLineToMarkdown(line),
          lineIndex: curLineIdx,
          stanzaIndex: stanzaIdx,
          isLineEnd: true,
          isStanzaEnd: isLastLineOfStanza,
          headingLevel: line.headingLevel,
        });
        return;
      }

      const words = extractStyledWordsFromLine(line);
      words.forEach((word, wordIdx) => {
        const isLastWordOfLine = wordIdx === words.length - 1;
        tokens.push({
          text: word,
          lineIndex: curLineIdx,
          stanzaIndex: stanzaIdx,
          isLineEnd: isLastWordOfLine,
          isStanzaEnd: isLastWordOfLine && isLastLineOfStanza,
          headingLevel: line.headingLevel,
        });
      });
    });
  });

  return tokens;
}

/**
 * Formats the displayed string for step `index` given the active reveal mode.
 * Applies heading prefix (`# `, `## `, `### `) once per accumulated line.
 */
export function formatPoetryStep(
  tokens: PoetryToken[],
  index: number,
  revealMode: PoetryRevealMode
): string {
  if (!tokens || tokens.length === 0) return '';
  const safeIdx = Math.max(0, Math.min(tokens.length - 1, Math.floor(index)));
  const active = tokens[safeIdx];

  const withHeadingPrefix = (text: string, level?: RichTextHeadingLevel) => {
    if (!level) return text;
    const prefix = serializeHeadingPrefix(level);
    return text.startsWith(prefix) ? text : `${prefix}${text}`;
  };

  if (revealMode === 'single') {
    return withHeadingPrefix(active.text, active.headingLevel);
  }

  if (revealMode === 'accumulate_line') {
    const parts: string[] = [];
    for (let i = 0; i <= safeIdx; i++) {
      if (tokens[i].lineIndex === active.lineIndex) {
        parts.push(tokens[i].text);
      }
    }
    return withHeadingPrefix(parts.join(' '), active.headingLevel);
  }

  // accumulate_stanza: group by lineIndex within active.stanzaIndex
  const linesByIdx: Map<number, { level?: RichTextHeadingLevel; parts: string[] }> = new Map();
  for (let i = 0; i <= safeIdx; i++) {
    const tok = tokens[i];
    if (tok.stanzaIndex !== active.stanzaIndex) continue;
    let bucket = linesByIdx.get(tok.lineIndex);
    if (!bucket) {
      bucket = { level: tok.headingLevel, parts: [] };
      linesByIdx.set(tok.lineIndex, bucket);
    }
    bucket.parts.push(tok.text);
  }
  return Array.from(linesByIdx.values())
    .map(b => withHeadingPrefix(b.parts.join(' '), b.level))
    .join('\n');
}
