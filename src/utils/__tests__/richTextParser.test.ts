import { describe, it, expect } from 'vitest';
import {
  parseRichText,
  sliceRichTextByVisibleChars,
  stripRichText,
  serializeRichLineToMarkdown
} from '../richTextParser';
import {
  parseDocumentContentToStrings,
  parseMarkdownToBanks,
  stripYamlFrontmatter
} from '../textCueUtils';
import { parseBlackoutMarkup } from '../blackoutUtils';
import { tokenizePoetry, formatPoetryStep } from '../poetryUtils';
import { TextMakerRenderer } from '../../renderer/TextMakerRenderer';
import { GlyphMapRenderer } from '../../renderer/GlyphMapRenderer';
import { createDefaultEffect } from '../../state/moduleFactory';
import { TextMakerEffect } from '../../state/types';

describe('Performance Markdown (richTextParser & downstream integration)', () => {
  it('parses headings (#, ##, ###), inline bold/italic, comments, and backslash escapes', () => {
    const md = [
      '<!-- stage cue: slow fade -->',
      '# Interregnum',
      '## Part Two',
      'into **three hundred** *kings* and ***warlords***',
      'literal \\#3 and * * * stars and \\[brackets\\]'
    ].join('\n');

    const doc = parseRichText(md);
    expect(doc.hasHeadings).toBe(true);
    expect(doc.lines.length).toBe(4); // comment-only line stripped cleanly

    expect(doc.lines[0].headingLevel).toBe(1);
    expect(doc.lines[0].plainText).toBe('Interregnum');

    expect(doc.lines[1].headingLevel).toBe(2);
    expect(doc.lines[1].plainText).toBe('Part Two');

    const runs = doc.lines[2].runs;
    expect(runs.find(r => r.text === 'three hundred')?.bold).toBe(true);
    expect(runs.find(r => r.text === 'kings')?.italic).toBe(true);
    const both = runs.find(r => r.text === 'warlords');
    expect(both?.bold).toBe(true);
    expect(both?.italic).toBe(true);

    // Escapes and decorative `* * *` preserved verbatim
    expect(doc.lines[3].plainText).toBe('literal #3 and * * * stars and [brackets]');
  });

  it('respects enabled: false escape hatch for raw literal text', () => {
    const raw = '# Not Heading **raw**';
    const doc = parseRichText(raw, { enabled: false });
    expect(doc.hasHeadings).toBe(false);
    expect(doc.plainText).toBe(raw);
    expect(doc.lines[0].headingLevel).toBe(0);
  });

  it('slices typewriter progress by visible characters only without leaking Markdown markers', () => {
    const doc = parseRichText('# **Hello** *World*');
    expect(doc.plainText).toBe('Hello World');

    const sliced = sliceRichTextByVisibleChars(doc, 7, '█');
    expect(sliced.plainText).toBe('Hello W█');
    expect(sliced.lines[0].headingLevel).toBe(1);
    expect(sliced.lines[0].runs[0]).toMatchObject({ text: 'Hello', bold: true });
    expect(sliced.lines[0].runs[2]).toMatchObject({ text: 'W█', italic: true });
  });

  it('strips YAML frontmatter and splits Markdown cards on --- while preserving multi-stanza blank lines', () => {
    const md = [
      '---',
      'title: Interregnum',
      'author: Test',
      '---',
      '# Interregnum',
      '',
      'first stanza line one',
      'first stanza line two',
      '---',
      'second card stanza one',
      '',
      'second card stanza two'
    ].join('\n');

    expect(stripYamlFrontmatter(md).trim().startsWith('# Interregnum')).toBe(true);

    const cards = parseDocumentContentToStrings(md, { isMarkdown: true });
    expect(cards.length).toBe(2);
    expect(cards[0]).toContain('# Interregnum');
    expect(cards[0]).toContain('first stanza line two');
    expect(cards[1]).toContain('second card stanza one\n\nsecond card stanza two');
  });

  it('splits a multi-poem Markdown anthology across banks on top-level # headings', () => {
    const anthology = [
      '# Poem One',
      '',
      'stanza A',
      '',
      'stanza B',
      '',
      '# Poem Two',
      '',
      'stanza C'
    ].join('\n');

    const banks = parseMarkdownToBanks(anthology);
    expect(banks.length).toBe(2);
    expect(banks[0].name).toBe('Poem One');
    expect(banks[0].cards.length).toBe(3);
    expect(banks[1].name).toBe('Poem Two');
    expect(banks[1].cards.length).toBe(2);
  });

  it('preserves Blackout [pin] and [[preredacted]] alongside Markdown headings and emphasis', () => {
    const tokens = parseBlackoutMarkup('# **Title**\nThe [river] under [[glass]] *gleams* <!-- cue -->');
    expect(tokens.map(t => t.text)).toEqual(['Title', 'The', 'river', 'under', 'glass', 'gleams']);
    expect(tokens[0].headingLevel).toBe(1);
    expect(tokens[0].bold).toBe(true);
    expect(tokens[2].pin).toBe('pinned');
    expect(tokens[4].pin).toBe('preredacted');
    expect(tokens[5].italic).toBe(true);
  });

  it('tokenizes Poetry Sequencer words cleanly with style re-wrapping and single heading prefix on accumulate', () => {
    const md = '<!-- silent note -->\n# **Summer** *Kings*\nnow split';
    const tokens = tokenizePoetry(md, 'word');
    expect(tokens.length).toBe(4);
    expect(tokens[0].text).toBe('**Summer**');
    expect(tokens[1].text).toBe('*Kings*');
    expect(formatPoetryStep(tokens, 0, 'single')).toBe('# **Summer**');
    expect(formatPoetryStep(tokens, 1, 'accumulate_line')).toBe('# **Summer** *Kings*');
    expect(serializeRichLineToMarkdown(parseRichText('# **Summer** *Kings*').lines[0])).toBe('# **Summer** *Kings*');
  });

  it('activates TextMaker hasTopHeading automatically for # cards and strips brackets/comments cleanly', () => {
    const tm = createDefaultEffect('TextMaker', 'tm-md') as TextMakerEffect;
    tm.headerOverrideEnabled = false;
    const renderer = TextMakerRenderer.getInstance();

    const headingPass = renderer.renderGlyphMask('tm-md-h1', '# Interregnum\n[pinned] body', tm, 640, 360, 1.0);
    expect(headingPass.metrics.hasTopHeading).toBe(true);
    expect(headingPass.metrics.lineCount).toBe(2);

    const bodyPass = renderer.renderGlyphMask('tm-md-body', 'plain stanza line', tm, 640, 360, 1.0);
    expect(bodyPass.metrics.hasTopHeading).toBe(false);
  });

  it('strips Performance Markdown syntax and comments before building GlyphMap grids', () => {
    const gm = GlyphMapRenderer.getInstance();
    const grid = gm.buildLayerGrid(['# **AB** <!-- hidden --> [CD]'], 'raw_char', 5, 1);
    const rendered = Array.from(grid.slice(0, 5)).map(code => String.fromCharCode(code)).join('');
    expect(rendered).toBe('AB CD');
    expect(stripRichText('# **AB** <!-- hidden --> [CD]')).toBe('AB CD');
  });
});
