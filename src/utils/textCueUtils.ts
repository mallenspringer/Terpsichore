import { LayerState, TextCueCard, TextCueBankSlot, TextCueSource } from '../state/types';

export const MAX_TEXT_BANKS = 24;
export const MAX_CARDS_PER_BANK = 64;

/**
 * Strips leading YAML frontmatter (`---\n...\n---`) from Markdown files if present.
 */
export function stripYamlFrontmatter(rawText: string): string {
  const normalized = (rawText || '').replace(/\r\n?/g, '\n');
  const match = normalized.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!match) return normalized;
  // Verify the block looks like YAML metadata (contains at least one `key: value` line)
  if (/^[ \t]*[A-Za-z0-9_-]+[ \t]*:/m.test(match[1])) {
    return normalized.slice(match[0].length);
  }
  return normalized;
}

/**
 * Splits raw `.txt` or `.md` content into up to `maxCards` non-empty card strings.
 * - For Markdown (or any file with horizontal-rule `---` card dividers):
 *   1. Strips leading YAML frontmatter if present.
 *   2. If explicit `---` lines exist, splits cards on `---` (preserving multi-stanza blank lines inside each card).
 * - Otherwise:
 *   - If the file contains blank-line-separated paragraphs (\n\s*\n), splits by paragraph.
 *   - Otherwise, if the file has multiple non-empty lines, splits line-by-line.
 *   - Otherwise returns a single card with the trimmed text.
 */
export function parseDocumentContentToStrings(
  rawText: string,
  opts: { isMarkdown?: boolean; maxCards?: number } = {}
): string[] {
  const maxCards = opts.maxCards ?? MAX_CARDS_PER_BANK;
  const cleaned = opts.isMarkdown ? stripYamlFrontmatter(rawText) : (rawText || '').replace(/\r\n?/g, '\n');
  const normalized = cleaned.trim();
  if (!normalized) return [];

  // Check for explicit Markdown horizontal-rule card dividers (`---` alone on a line)
  if (/^[ \t]*-{3,}[ \t]*$/m.test(normalized)) {
    const sections = normalized
      .split(/^[ \t]*-{3,}[ \t]*$/m)
      .map(s => s.trim())
      .filter(Boolean);
    if (sections.length > 0) {
      return sections.slice(0, maxCards);
    }
  }

  // Check if there are paragraph breaks (two or more newlines)
  const paragraphs = normalized
    .split(/\n\s*\n+/)
    .map(p => p.trim())
    .filter(Boolean);

  if (paragraphs.length > 1) {
    return paragraphs.slice(0, maxCards);
  }

  // Fallback: check if there are multiple single-spaced lines
  const lines = normalized
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  if (lines.length > 1) {
    return lines.slice(0, maxCards);
  }

  return [normalized];
}

/**
 * Backwards-compatible `.txt` card splitter (also handles `---` dividers if present).
 */
export function parseTxtContentToStrings(rawText: string, maxCards: number = MAX_CARDS_PER_BANK): string[] {
  return parseDocumentContentToStrings(rawText, { isMarkdown: false, maxCards });
}

/**
 * Splits a multi-section `.md` anthology into banks using top-level `# Heading` lines.
 * Each bank receives the heading as Card 1 (or combined with its section) and splits
 * remaining cards via `parseDocumentContentToStrings`.
 */
export function parseMarkdownToBanks(
  rawText: string,
  maxBanks: number = MAX_TEXT_BANKS,
  maxCardsPerBank: number = MAX_CARDS_PER_BANK
): { name: string; cards: string[] }[] {
  const cleaned = stripYamlFrontmatter(rawText).trim();
  if (!cleaned) return [];

  // Split right before each top-level `# Heading` line
  const parts = cleaned
    .split(/(?=^[ \t]*#[ \t]+.+)/m)
    .map(s => s.trim())
    .filter(Boolean);

  const banks: { name: string; cards: string[] }[] = [];
  for (const part of parts) {
    if (banks.length >= maxBanks) break;
    const firstLine = part.split('\n')[0] || '';
    const headingMatch = firstLine.match(/^[ \t]*#[ \t]+(.+)$/);
    const name = headingMatch ? headingMatch[1].trim().slice(0, 32) : `Bank ${banks.length + 1}`;
    const cards = parseDocumentContentToStrings(part, { isMarkdown: true, maxCards: maxCardsPerBank });
    if (cards.length > 0) {
      banks.push({ name, cards });
    }
  }
  return banks;
}

export function createTextCueCards(texts: string[], existingCount: number = 0, maxCards: number = MAX_CARDS_PER_BANK): TextCueCard[] {
  const availableSlots = Math.max(0, maxCards - existingCount);
  const sliced = texts.slice(0, availableSlots);
  const now = Date.now();
  return sliced.map((text, idx) => ({
    id: `card-${now}-${existingCount + idx}-${Math.random().toString(36).slice(2, 6)}`,
    text
  }));
}

/**
 * Helper to get candidates for bank stepping based on grid mode, skipEmpty, and populated cards.
 */
export function getPopulatedBankCandidates(cue: TextCueSource, banks: TextCueBankSlot[] = cue.banks || []): number[] {
  const maxBanks = cue.bankGridMode === '24' ? 24 : cue.bankGridMode === '16' ? 16 : 8;
  const skipEmpty = cue.bankSkipEmpty ?? true;
  const populatedIndices: number[] = [];
  if (skipEmpty) {
    for (let i = 0; i < maxBanks; i++) {
      if (banks[i]?.cards && banks[i].cards.length > 0) {
        populatedIndices.push(i);
      }
    }
  }
  return (skipEmpty && populatedIndices.length > 0)
    ? populatedIndices
    : Array.from({ length: maxBanks }, (_, i) => i);
}

/**
 * Chooses the next bank index according to bankPlaybackOrder and bankLoopMode.
 */
export function getNextBankIndex(cue: TextCueSource, currentBankIdx: number, candidates: number[]): number {
  if (candidates.length === 0) return currentBankIdx;

  if (cue.bankPlaybackOrder === 'shuffle') {
    if (candidates.length > 1) {
      const otherCandidates = candidates.filter(idx => idx !== currentBankIdx);
      return otherCandidates[Math.floor(Math.random() * otherCandidates.length)];
    }
    return candidates[0];
  }

  // In Order
  const nextCandidate = candidates.find(idx => idx > currentBankIdx);
  if (nextCandidate !== undefined) {
    return nextCandidate;
  }
  if (cue.bankLoopMode !== 'stop' && candidates.length > 0) {
    return candidates[0];
  }
  return currentBankIdx;
}

/**
 * Steps to the next card within the active bank of a TextCueSource.
 * If the active bank's loopMode is 'bank' and the last card is reached,
 * proceeds to the first card in the next bank according to bankPlaybackOrder and bankLoopMode.
 */
export function stepTextCueCard(cue: TextCueSource): Partial<TextCueSource> {
  const banks = cue.banks || [];
  let activeBankIdx = cue.activeBankIndex ?? 0;
  const curBank = banks[activeBankIdx];
  const updatedBanks = [...banks];
  let nextText = cue.currentText ?? '';

  if (curBank && curBank.cards && curBank.cards.length > 0) {
    const count = curBank.cards.length;
    let nextCardIdx = curBank.activeCardIndex ?? 0;
    const universalOrder = cue.cardPlaybackOrder ?? curBank.playbackOrder ?? 'in_order';
    const universalLoop = cue.cardLoopMode ?? curBank.loopMode ?? 'loop';

    if (universalOrder === 'shuffle') {
      if (count > 1) {
        let rand = Math.floor(Math.random() * count);
        if (rand === nextCardIdx) rand = (rand + 1) % count;
        nextCardIdx = rand;
      }
      updatedBanks[activeBankIdx] = { ...curBank, activeCardIndex: nextCardIdx };
      nextText = curBank.cards[nextCardIdx]?.text ?? '';
    } else {
      // In Order
      if (nextCardIdx + 1 < count) {
        nextCardIdx = nextCardIdx + 1;
        updatedBanks[activeBankIdx] = { ...curBank, activeCardIndex: nextCardIdx };
        nextText = curBank.cards[nextCardIdx]?.text ?? '';
      } else {
        // Last card reached
        if (universalLoop === 'bank') {
          const candidates = getPopulatedBankCandidates(cue, banks);
          const nextBankIdx = getNextBankIndex(cue, activeBankIdx, candidates);

          if (nextBankIdx !== activeBankIdx) {
            // Proceed to the first card in the next bank
            const targetBank = banks[nextBankIdx];
            updatedBanks[nextBankIdx] = { ...targetBank, activeCardIndex: 0 };
            nextText = targetBank?.cards?.[0]?.text ?? '';
            activeBankIdx = nextBankIdx;
          } else {
            // Only 1 candidate bank or stopped at end of banks
            if (cue.bankLoopMode !== 'stop') {
              nextCardIdx = 0;
            } else {
              nextCardIdx = count - 1;
            }
            updatedBanks[activeBankIdx] = { ...curBank, activeCardIndex: nextCardIdx };
            nextText = curBank.cards[nextCardIdx]?.text ?? '';
          }
        } else if (universalLoop === 'stop') {
          nextCardIdx = count - 1;
          updatedBanks[activeBankIdx] = { ...curBank, activeCardIndex: nextCardIdx };
          nextText = curBank.cards[nextCardIdx]?.text ?? '';
        } else {
          // loopMode === 'loop'
          nextCardIdx = 0;
          updatedBanks[activeBankIdx] = { ...curBank, activeCardIndex: nextCardIdx };
          nextText = curBank.cards[nextCardIdx]?.text ?? '';
        }
      }
    }
  } else {
    // Current bank is empty; if in 'bank' mode, try to jump to first populated bank
    const candidates = getPopulatedBankCandidates(cue, banks);
    if (candidates.length > 0 && candidates[0] !== activeBankIdx) {
      activeBankIdx = candidates[0];
      const targetBank = banks[activeBankIdx];
      updatedBanks[activeBankIdx] = { ...targetBank, activeCardIndex: 0 };
      nextText = targetBank?.cards?.[0]?.text ?? '';
    }
  }

  return {
    activeBankIndex: activeBankIdx,
    banks: updatedBanks,
    prevText: cue.currentText ?? '',
    currentText: nextText,
    lastStepTime: Date.now(),
    stepCount: (cue.stepCount ?? 0) + 1
  };
}

/**
 * Steps to the next bank of a TextCueSource, respecting bankGridMode, bankSkipEmpty, bankPlaybackOrder, and bankLoopMode.
 */
export function stepTextCueBank(cue: TextCueSource): Partial<TextCueSource> {
  const banks = cue.banks || [];
  let nextBankIndex = cue.activeBankIndex ?? 0;
  const candidates = getPopulatedBankCandidates(cue, banks);
  nextBankIndex = getNextBankIndex(cue, nextBankIndex, candidates);

  const targetBank = banks[nextBankIndex];
  const nextCard = targetBank?.cards?.[targetBank?.activeCardIndex ?? 0];
  const nextText = nextCard?.text ?? '';

  return {
    activeBankIndex: nextBankIndex,
    prevText: cue.currentText ?? '',
    currentText: nextText,
    lastStepTime: Date.now(),
    stepCount: (cue.stepCount ?? 0) + 1
  };
}

/**
 * Independently steps forward or backward through cards within the active bank
 * without crossing into other banks when `stayInBank` is true.
 */
export function stepTextCueCardBy(
  cue: TextCueSource,
  delta: 1 | -1,
  stayInBank = true
): Partial<TextCueSource> {
  if (delta === 1 && !stayInBank) {
    return stepTextCueCard(cue);
  }
  const banks = cue.banks || [];
  const activeBankIdx = cue.activeBankIndex ?? 0;
  const curBank = banks[activeBankIdx];
  if (!curBank || !curBank.cards || curBank.cards.length === 0) {
    return {};
  }
  const count = curBank.cards.length;
  const prevIdx = curBank.activeCardIndex ?? 0;
  const nextCardIdx = ((prevIdx + delta) % count + count) % count;
  const updatedBanks = [...banks];
  updatedBanks[activeBankIdx] = { ...curBank, activeCardIndex: nextCardIdx };
  const nextText = curBank.cards[nextCardIdx]?.text ?? '';

  return {
    activeBankIndex: activeBankIdx,
    banks: updatedBanks,
    prevText: cue.currentText ?? '',
    currentText: nextText,
    lastStepTime: Date.now(),
    stepCount: (cue.stepCount ?? 0) + 1
  };
}

/**
 * Independently steps forward or backward across populated banks in a TextCueSource.
 */
export function stepTextCueBankBy(cue: TextCueSource, delta: 1 | -1): Partial<TextCueSource> {
  if (delta === 1 && cue.bankPlaybackOrder === 'shuffle') {
    return stepTextCueBank(cue);
  }
  const banks = cue.banks || [];
  const currentBankIdx = cue.activeBankIndex ?? 0;
  const candidates = getPopulatedBankCandidates(cue, banks);
  if (candidates.length === 0) return {};

  const curPos = candidates.indexOf(currentBankIdx);
  let nextBankIndex: number;
  if (curPos === -1) {
    nextBankIndex = delta > 0 ? candidates[0] : candidates[candidates.length - 1];
  } else {
    nextBankIndex = candidates[((curPos + delta) % candidates.length + candidates.length) % candidates.length];
  }

  const targetBank = banks[nextBankIndex];
  const nextCard = targetBank?.cards?.[targetBank?.activeCardIndex ?? 0];
  const nextText = nextCard?.text ?? '';

  return {
    activeBankIndex: nextBankIndex,
    prevText: cue.currentText ?? '',
    currentText: nextText,
    lastStepTime: Date.now(),
    stepCount: (cue.stepCount ?? 0) + 1
  };
}

/**
 * Directly selects a specific bank index on a TextCueSource.
 */
export function selectTextCueBankIndex(cue: TextCueSource, targetBankIndex: number): Partial<TextCueSource> {
  const banks = cue.banks || [];
  const safeIdx = Math.max(0, Math.min(banks.length - 1, targetBankIndex));
  const targetBank = banks[safeIdx];
  const card = targetBank?.cards?.[targetBank?.activeCardIndex ?? 0];
  return {
    activeBankIndex: safeIdx,
    prevText: cue.currentText ?? '',
    currentText: card?.text ?? '',
    lastStepTime: Date.now(),
    stepCount: (cue.stepCount ?? 0) + 1
  };
}

export function findConnectedTextCue(
  layer: LayerState | undefined,
  targetNodeId: string,
  portName = 'text_in'
): { nodeId: string; isSource: boolean; cue: TextCueSource } | null {
  if (!layer) return null;
  const edge = layer.graph?.edges?.find(e => e.toNodeId === targetNodeId && e.toPort === portName);
  if (!edge) return null;
  if (edge.fromNodeId === 'source' && layer.source?.type === 'TextCue') {
    return { nodeId: 'source', isSource: true, cue: layer.source as TextCueSource };
  }
  const fe = layer.effects?.find(e => e.id === edge.fromNodeId);
  if (fe && fe.type === 'TextCue' && fe.id) {
    return { nodeId: fe.id, isSource: false, cue: fe as unknown as TextCueSource };
  }
  return null;
}
