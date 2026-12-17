// ==================== MULTI-LANGUAGE SUPPORT (EN/DE ONLY) ====================

import {
  LANGUAGE_DICTIONARIES,
  type LanguageCode,
  SUPPORTED_LANGUAGES,
} from './dictionaries';

export type { LanguageCode };

export type CompressionLevel = "gentle" | "balanced" | "aggressive";

// Runtime guard: config values can be hand-edited, so validate before use.
const VALID_COMPRESSION_LEVELS: CompressionLevel[] = ["gentle", "balanced", "aggressive"];

// Hoisted hot-path regexes (avoid per-call recompilation). Shared /g regexes are safe here:
// String.replace starts at 0 and resets lastIndex, and matchAll clones internally.
const TOKEN_PATTERN = /([\w\u00C0-\u024F\u1E00-\u1EFF\-]+)|([^\w\u00C0-\u024F\u1E00-\u1EFF\-]+)/gu;
const RESTORE_PUA_REGEX = /[\uE000-\uF8FF]/g;

// Balanced-mode function-word carve-out (FIX #2, extended for regression A1/A7).
// These words are NOT "fluff": they carry grammatical role information or core request
// content, so balanced mode must keep compressed prompts parseable. Aggressive still strips them.
// SPLIT PER LANGUAGE (precision fix): the old single shared set let German case-bearing
// articles/prepositions ('um', 'in', 'an', ...) accidentally protect their English
// homograph fillers at balanced level, and vice versa. Exported for the dictionary-lint
// script (src/tests/dictionary-lint.ts).
export const PROTECTED_FUNCTION_WORDS: Record<LanguageCode, Set<string>> = {
  // English pronouns (incl. 1st/2nd person — 'i' was previously missing) + core request verb.
  // EN articles deliberately stay strippable: English tolerates article-less fragments.
  en: new Set([
    'i', 'he', 'him', 'his', 'she', 'her', 'it', 'they', 'them', 'their',
    'help',
  ]),
  // German pronouns ('du' was previously missing → "kannst mir helfen?" lost the subject).
  de: new Set([
    'er', 'ihn', 'ihm', 'sein', 'sie', 'ihr', 'es', 'wir', 'uns', 'euch', 'mein', 'dein', 'du',
    'dich', 'mir', 'dir', 'unser', 'euer', 'sich',
    // German case-bearing articles + core prepositions (preserved so short DE prompts like
    // "Danke für die Hilfe" → "für die Hilfe" instead of the unparseable "Hilfe").
    'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einer', 'einem', 'eines',
    'mit', 'nach', 'von', 'zu', 'bei', 'auf', 'aus', 'in', 'an', 'für', 'um', 'gegen', 'ohne', 'durch',
  ]),
};

// ==================== STATISTICS TRACKING ====================

interface CompressionStats {
  totalCompressions: number;
  totalCharsOriginal: number;
  totalCharsCompressed: number;
  // Exact token totals (model tokenizer). Stay 0 when the tokenizer was unreachable and the
  // caller fell back to character accounting — tokenSavingsPercent then reports 0.
  totalTokensOriginal: number;
  totalTokensCompressed: number;
  lastUpdated: string;
}

/**
 * Per-instance stats to avoid stale data during hot-reload.
 * Each Troglodyte instance gets its own stats object.
 */
function createStats(): CompressionStats {
  return {
    totalCompressions: 0,
    totalCharsOriginal: 0,
    totalCharsCompressed: 0,
    totalTokensOriginal: 0,
    totalTokensCompressed: 0,
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * Single source of truth for the savings percentage, so the engine report and the preprocessor
 * status line can never drift apart. Returns 0 for empty input (no divide-by-zero).
 */
export function savingsPercent(original: number, compressed: number): number {
  return original > 0 ? ((original - compressed) / original) * 100 : 0;
}

// ==================== LANGUAGE DETECTION (EN/DE ONLY) - IMPROVED ====================

/**
 * Detects whether text is English or German using weighted word frequency analysis.
 *
 * Strategy:
 * - High-weight words: articles, pronouns, common function words (strong signal)
 * - Neutral words: code keywords / bilingual overlap — excluded from scoring
 * - FIX A7: unambiguous German (DE signals present, zero EN signals) classifies as 'de'
 *   even below the minimum word count, so short German prompts no longer fall back to
 *   English rules. Ambiguous/weak-signal text still defaults to English (safer fallback).
 */

// High-confidence English indicators — rare or absent in German
const EN_HIGH = new Set([
  'the', 'a', 'is', 'are', 'were', 'be', 'been', 'have', 'has', 'had',
  'do', 'does', 'did', 'would', 'could', 'should', 'may', 'might', 'must',
  'this', 'that', 'these', 'those', 'it', 'its', 'they', 'them', 'their', 'there',
  'here', 'what', 'when', 'where', 'who', 'how', 'why', 'which', 'not', 'no', 'nor',
  'but', 'and', 'or', 'for', 'so', 'if', 'then', 'than', 'too', 'very', 'just',
  'about', 'above', 'after', 'again', 'all', 'also', 'any', 'because', 'before',
  'between', 'both', 'can', 'each', 'from', 'further', 'get', 'got', 'him', 'his',
  'into', 'more', 'most', 'other', 'our', 'out', 'over', 'own', 'same', 'some',
  'such', 'through', 'under', 'until', 'up', 'while',
]);

// High-confidence German indicators — rare or absent in English
// FIX #3: 'würde' lives here (was incorrectly in NEUTRAL_WORDS)
const DE_HIGH = new Set([
  'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einer', 'einem', 'eines',
  'ich', 'mich', 'mir', 'du', 'dich', 'dir', 'er', 'sie', 'es', 'wir', 'uns', 'ihr', 
  'euch', 'ist', 'sind', 'war', 'waren', 'sein', 'haben', 'hat', 'habe',
  'und', 'oder', 'aber', 'nicht', 'auch', 'sehr', 'viel', 'mehr', 
  'alle', 'alles', 'dieser', 'diese', 'dieses', 'jeder', 'jede', 'jedes', 'kein', 
  'keine', 'mit', 'nach', 'von', 'zu', 'bei', 'auf', 'aus', 'in', 'an',
  'für', 'um', 'gegen', 'ohne', 'durch', 'wie', 'was', 'wenn', 'weil',
  'sollte', 'könnte', 'müsste', 'darf', 'dürfe', 'mag', 'möge', 'will', 'wollen',
  'würde', // FIX #3: Moved from NEUTRAL_WORDS to DE_HIGH
]);

// Low-weight words that appear in both languages (code context noise) — excluded from detection
const NEUTRAL_WORDS = new Set([
  // Common English/German overlap or code keywords. 'an'/'was'/'will' are bilingual
  // (EN article/verb vs. DE preposition/interrogative/modal) and were moved here from
  // EN_HIGH so they stop biasing detection toward English. 'if'/'for'/'while' were
  // REMOVED from this set — they are unambiguous strong English signals.
  'code', 'function', 'return', 'class', 'import', 'export', 
  'const', 'let', 'var', 'else', 'an', 'was', 'will',
  'daß',
]);

// OPTIMIZATION #1: Hoisted regex to avoid recompilation on every call
const WORD_TOKEN_REGEX = /\b[a-zäöüß]{3,}\b/g;

/**
 * Detect language with confidence threshold.
 * Returns 'en' as default if text is too short or signal is weak.
 */
function detectLanguage(text: string): LanguageCode {
  // OPTIMIZATION: Limit scan to first 1000 chars. Language signal is strongest at the start.
  const scanLimit = Math.min(text.length, 1000);
  const snippet = text.substring(0, scanLimit).toLowerCase();

  const words = snippet.match(WORD_TOKEN_REGEX) || [];

  let enScore = 0;
  let deScore = 0;

  for (const word of words) {
    if (NEUTRAL_WORDS.has(word)) continue; // Skip code/technical noise
    
    if (EN_HIGH.has(word)) enScore++;
    else if (DE_HIGH.has(word)) deScore++;
  }

  const total = enScore + deScore;
  if (total === 0) return 'en';

  // FIX A7: Unambiguous German — any DE signal with zero EN signal wins immediately,
  // even for short prompts ("Danke für die Hilfe" etc.). Previously these fell through
  // to the <5-words rule and were compressed with English rules.
  if (deScore > 0 && enScore === 0) return 'de';

  if (words.length < 5) return 'en';
  if (deScore === 0) return 'en'; // Pure EN signal — ratio would be infinite

  // Confidence threshold: need at least 1.2x ratio to commit (was 1.5, lowered for mixed-language).
  // Division by zero is impossible here: both scores are ≥ 1.
  const min = Math.min(enScore, deScore);
  if (Math.max(enScore, deScore) / min < 1.2) return 'en'; // Weak signal → default to English

  return deScore > enScore ? 'de' : 'en';
}

// ==================== SMART MODE DETECTION ====================

/**
 * Detects if the prompt is technical (code-heavy) or conversational.
 * Returns true if technical, false if conversational.
 * FIX #4: Only count braces adjacent to code keywords, not all braces in text.
 * OPTIMIZATION P1: single-pass scan with one combined regex instead of per-keyword
 * substring() windows (no O(n·k) allocations on code-heavy prompts).
 */
function detectTechnicalContext(text: string): boolean {
  const keywordOrBrace = /\b(?:const|let|var|function|class|import|export)\b|[{}]/g;

  let codeScore = 0;
  for (const match of text.matchAll(keywordOrBrace)) {
    if (match[0] === '{' || match[0] === '}') {
      // Brace? Count it when a code keyword appears earlier on the SAME line. The old
      // 8-char window missed realistic patterns like "function handleRequest(req, res) {"
      // (keyword sits 19 chars before the brace), weakening smart-mode detection on real code.
      const lineStart = text.lastIndexOf('\n', match.index - 1) + 1;
      codeScore += /(?:const|let|var|function|class|import|export)\b/.test(text.substring(lineStart, match.index)) ? 1 : 0;
    } else {
      // Keyword — always a signal
      codeScore++;
    }
  }

  const totalTokens = text.split(/\s+/).length;
  return totalTokens > 0 && (codeScore / totalTokens) > 0.15; // Lowered from 0.25 for short code snippets
}

// ==================== PHRASE MATCHING ====================

/** Batched phrase matcher: one chunked alternation regex plus an O(1) replacement map. */
interface PhraseSet {
  batchedRegex: RegExp | null;
  /** OPTIMIZATION P4: keyed by lowercase(phrase) — replaces the old CaseInsensitiveMap,
   *  whose miss path was a linear scan per match on the compression hot path. */
  replacements: Map<string, string>;
}

const BATCHED_REGEX_CHUNK_SIZE = 50;

/**
 * Builds the batched alternation regex + lowercase-keyed replacement map for one language.
 * OPTIMIZATION P5: shared by EN and DE — previously copy-pasted in the constructor.
 */
function buildBatchedPhraseSet(phrases: Record<string, string>, wordChar: string): PhraseSet {
  const entries = Object.entries(phrases)
    .filter(([phrase]) => phrase && phrase.length >= 2);

  if (entries.length === 0) return { batchedRegex: null, replacements: new Map() };

  // Longest first so alternation prefers the most specific match at each position.
  const sorted = [...entries].sort((a, b) => b[0].length - a[0].length);

  const escapedPhrases = sorted.map(([phrase]) => phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  // FIX #6: Split alternation into chunks of 50 to avoid regex explosion.
  const chunkPieces: string[] = [];
  for (let i = 0; i < escapedPhrases.length; i += BATCHED_REGEX_CHUNK_SIZE) {
    chunkPieces.push(`(?:${escapedPhrases.slice(i, i + BATCHED_REGEX_CHUNK_SIZE).join('|')})`);
  }

  const alternation = chunkPieces.join('|'); // each piece is already a (?:...) group

  return {
    // Whole alternation wrapped in one non-capturing group so the lookaround boundaries
    // apply to EVERY branch, not just the first/last.
    batchedRegex: new RegExp(`(?<![${wordChar}])(?:${alternation})(?![${wordChar}])`, 'gi'),
    replacements: new Map(sorted.map(([phrase, replacement]) => [phrase.toLowerCase(), replacement])),
  };
}

// Filler phrases that begin with a pronoun ("you know", "I mean", "it seems") are ambiguous: the
// same words form genuine questions/constructions when an auxiliary precedes them ("do you know",
// "does it seem"). The phrase phase must not collapse those — see the guard in compress().
const PRONOUN_INITIAL_FILLERS = new Set(['you', 'i', 'he', 'she', 'it', 'we', 'they']);
const AUXILIARY_PRECEDES = /\b(?:do|does|did|can|could|will|would|shall|should|may|might|must|don't|doesn't|didn't|can't|couldn't|won't|wouldn't|shouldn't)\s*$/i;

// FIX C1 (17.10.): command-scale messages at or below this many whitespace-separated tokens
// skip phrase collapsing AND word filtering entirely. At this scale every word carries intent —
// stripping verb+preposition from imperatives destroyed meaning ("go to troglodyte" →
// "troglodyte", observed live in LM Studio: the model then answered a single-word dictionary
// query instead of acting on the command). Counted AFTER the protection phase, so each
// protected item (PUA placeholder) counts as one token. Only protection still applies.
// (Phrase collapsing joined the skip list once German phrases were correctly routed to the DE
// set — otherwise "Bitte"/"Danke" rewrite short DE requests that C1 preserves verbatim.)
const SHORT_INPUT_TOKEN_LIMIT = 6;

// ==================== TROGLODYTE CLASS ====================

/** Deterministic FNV-1a 32-bit hash — stable per word, well distributed (FIX A6). */
function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = ((h << 13) + h) | 0;          // multiply by FNV prime 0x01000193 (int32 wraparound is intentional)
    h ^= h >>> 16;                     // final avalanche mix
  }
  return h >>> 0;
}

export class Troglodyte {
  // Language-specific phrase maps (isolated to prevent cross-language mixing)
  private enPhrases: Record<string, string>;
  private dePhrases: Record<string, string>;

  // Pre-compiled language-isolated phrase sets (batched regex + lowercase-keyed map)
  private enPhraseSet: PhraseSet;
  private dePhraseSet: PhraseSet;

  // OPTIMIZATION #2: Map for O(1) synonym lookups without prototype chain traversal
  private synonymMap: Map<string, string>;
  // OPTIMIZATION P3: effective blacklists precomputed per language + level (including the
  // balanced-mode pronoun carve-out), so compress() never allocates a filtered Set.
  private cachedBlacklists: Map<LanguageCode, Map<CompressionLevel, Set<string>>>;

  private stats: CompressionStats;
  private readonly MAX_COMPRESSIONS_BEFORE_RESET = 10000;
  private readonly MAX_CHARS_BEFORE_RESET = 10_000_000;

  constructor(dictionaries: {
    englishPhrases: Record<string, string>;
    germanPhrases: Record<string, string>;
    blacklist: string[];
    synonyms?: Record<string, string>;
  }) {
    // Language-specific phrase maps from explicitly separated dictionaries.
    // (The old umlaut/prefix heuristic misrouted German phrases such as "Hallo",
    // "Guten Morgen", "Aufgrund der Tatsache, dass" or "Um zu" into the English set —
    // dead in German mode and leaking English replacements into German text.)
    this.enPhrases = { ...dictionaries.englishPhrases };
    this.dePhrases = { ...dictionaries.germanPhrases };

    // OPTIMIZATION #2: Convert synonyms to Map immediately
    this.synonymMap = new Map(Object.entries(dictionaries.synonyms || {}));

    // Build language-isolated phrase sets (batched regex + lowercase-keyed map) — P5 shared builder
    const wordChar = "a-zA-Z0-9_'ßäöüÄÖÜ";
    this.enPhraseSet = buildBatchedPhraseSet(this.enPhrases, wordChar);
    this.dePhraseSet = buildBatchedPhraseSet(this.dePhrases, wordChar);

    // OPTIMIZATION P3: Pre-compute effective blacklists per language + level.
    // Balanced mode preserves pronouns (FIX #2) — the filtered Set is built ONCE here
    // instead of on every compress() call.
    this.cachedBlacklists = new Map();
    for (const langCode of SUPPORTED_LANGUAGES) {
      const langDict = LANGUAGE_DICTIONARIES[langCode];
      const levelMap = new Map<CompressionLevel, Set<string>>();

      (['gentle', 'balanced', 'aggressive'] as CompressionLevel[]).forEach((lvl) => {
        let words = langDict[lvl].map(w => w.toLowerCase());
        if (lvl === 'balanced') {
          // Function-word protection in balanced mode: preserve reference + grammar tracking
          // (language-specific set — see PROTECTED_FUNCTION_WORDS above).
          words = words.filter(w => !PROTECTED_FUNCTION_WORDS[langCode].has(w));
        }
        levelMap.set(lvl, new Set(words));
      });

      this.cachedBlacklists.set(langCode, levelMap);
    }

    // Initialize per-instance stats
    this.stats = createStats();
  }

  compress(prompt: string, options?: { 
    level?: CompressionLevel;
    protectUrls?: boolean;
    protectNumbers?: boolean;
    protectHeaders?: boolean;
    protectFilePaths?: boolean;
    protectJsonXml?: boolean;
    language?: LanguageCode;
    smartMode?: boolean;
    verbose?: boolean;
  }): string {
    // INPUT VALIDATION (SECURITY/STABILITY)
    if (!prompt || typeof prompt !== 'string') {
      console.warn('[Troglodyte] Invalid input: prompt must be a non-empty string');
      // Never hand a non-string back as the "string" result (old `prompt || ''` returned
      // truthy objects/numbers as-is).
      return typeof prompt === 'string' ? prompt : '';
    }

    // DoS guard: skip compression entirely for oversized input. Returning the original
    // prompt loses nothing (compression is best-effort) and avoids grinding regexes over
    // megabyte-scale inputs.
    const MAX_INPUT_LENGTH = 1_000_000;
    if (prompt.length > MAX_INPUT_LENGTH) {
      console.warn(`[Troglodyte] Input exceeds ${MAX_INPUT_LENGTH} chars, skipping compression.`);
      return prompt;
    }

    let level = options?.level ?? "balanced";
    if (!VALID_COMPRESSION_LEVELS.includes(level)) {
      // Hand-edited config could carry an invalid level; the old code did
      // `levelBlacklistMap.get(level)!` → undefined → TypeError mid-compression.
      console.warn(`[Troglodyte] Unknown compression level: ${level}, falling back to "balanced"`);
      level = "balanced";
    }
    const protectUrls = options?.protectUrls ?? true;
    const protectNumbers = options?.protectNumbers ?? true;
    const protectHeaders = options?.protectHeaders ?? true;
    const protectFilePaths = options?.protectFilePaths ?? true;
    const protectJsonXml = options?.protectJsonXml ?? true;
    const smartMode = options?.smartMode ?? true;

    let langCode: LanguageCode;
    if (options?.language) {
      langCode = options.language;
    } else {
      langCode = detectLanguage(prompt);
    }

    const debug = options?.verbose ?? false;

    if (debug) {
      console.log(`[Troglodyte] Detected language: ${langCode} for prompt: "${prompt.substring(0, 80)}..."`);
    }

    let text = prompt;
    // Placeholder codepoint → protected original. Keyed by the ACTUAL assigned codepoint so
    // restoration stays correct even when occupied PUA codepoints are skipped.
    const protectedMap = new Map<string, string>();

    // Precomputed effective blacklist (balanced-mode pronoun carve-out applied at construction — P3)
    let levelBlacklistMap = this.cachedBlacklists.get(langCode);
    if (!levelBlacklistMap) {
      console.warn(`[Troglodyte] Unknown language code: ${langCode}, falling back to English`);
      langCode = 'en';
      levelBlacklistMap = this.cachedBlacklists.get(langCode);
    }
    const effectiveBlacklist = levelBlacklistMap?.get(level);
    if (!effectiveBlacklist) {
      // Should be unreachable: the construction-time cache covers every valid level for
      // both languages. Degrade gracefully instead of crashing mid-compression.
      console.warn('[Troglodyte] Blacklist unavailable for this level, passing prompt through unfiltered.');
      return prompt;
    }

    // Smart Mode Adjustment — cached to avoid double computation
    const isTechnical = smartMode && detectTechnicalContext(prompt);
    // FIX #7/15 + A6: synonym ratio actually varies with context now that the decision
    // hash is well distributed (FNV-1a over the lowercased word).
    const synonymReplacementRatio = isTechnical ? 0.3 : 1.0; // 30% of synonyms in technical mode
    if (isTechnical && debug) {
      console.log('[Troglodyte] Smart Mode: Detected technical context. Reducing synonym replacement to 30%.');
    }

    // ==================== PROTECTION PHASE ====================
    let placeholderCounter = 0;
    // Placeholder codepoints run from U+E000 upward; the Unicode Private Use Area (BMP)
    // ends at U+F8FF, so the safe capacity is 0xF8FF - 0xE000 + 1 = 6400. The old value
    // (0xFFFFF) let placeholders run past U+F8FF into real CJK codepoints, which the
    // restoration regex never matched → invisible/garbage chars leaked into the prompt.
    const MAX_PLACEHOLDERS = 0xF8FF - 0xE000 + 1;
    const BREAK_EVEN_LENGTH = 8; // Minimum length for protection to be worthwhile
    
    // PUA codepoints already present in the user's input must never collide with our
    // placeholders — otherwise restoration would overwrite user content (a protected item
    // substituted for a character the user actually typed).
    const occupiedPua = new Set<number>();
    // Cheap regex pre-check: the per-character scan only runs when the input actually
    // contains PUA characters (the common case is a single regex test).
    if (/[\uE000-\uF8FF]/.test(text)) {
      for (const ch of text) {
        const cp = ch.codePointAt(0);
        if (cp !== undefined && cp >= 0xE000 && cp <= 0xF8FF) occupiedPua.add(cp);
      }
    }
    if (occupiedPua.size > 0 && debug) {
      console.log(`[Troglodyte] Input contains ${occupiedPua.size} PUA characters; placeholders will avoid them.`);
    }
    
    const protectIfWorthwhile = (match: string, minLen: number = BREAK_EVEN_LENGTH): string => {
      if (match.length <= minLen) return match;
      // Advance past codepoints the user already uses.
      while (placeholderCounter < MAX_PLACEHOLDERS && occupiedPua.has(0xE000 + placeholderCounter)) {
        placeholderCounter++;
      }
      // Check for overflow before protecting
      if (placeholderCounter >= MAX_PLACEHOLDERS) {
        console.warn('[Troglodyte] ⚠️ Placeholder limit reached, skipping protection.');
        return match; // Return original without protection
      }
      const placeholder = String.fromCodePoint(0xE000 + placeholderCounter++);
      protectedMap.set(placeholder, match);
      return placeholder;
    };

    // 1. Protect code blocks
    text = text.replace(/(```[\s\S]*?```|`[^`]+`)/g, (match) => {
      return protectIfWorthwhile(match, 15);
    });

    // 2. Protect URLs
    if (protectUrls) {
      text = text.replace(/(https?:\/\/[^\s<>()"'\[\]]+|www.[^\s<>()"'\[\]]+)/gi, (match) => {
        return protectIfWorthwhile(match, 20);
      });
    }

    // 3. Protect version numbers and software names with dots
    if (protectNumbers) {
      // NOTE: wrap in an arrow — String.replace passes capture groups/offsets as trailing
      // args, which would silently override minLen (NaN comparison disabled the length guard).
      text = text.replace(/\b(v\d+\.\d+(?:\.\d+)?)\b/g, (m) => protectIfWorthwhile(m));
      text = text.replace(/\b([A-Z][a-zA-Z0-9]*\.[a-zA-Z0-9]+)\b/g, (match) => {
        return protectIfWorthwhile(match, 6);
      });
      text = text.replace(/(#\d{3,})/g, (m) => protectIfWorthwhile(m));
      text = text.replace(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi, (m) => protectIfWorthwhile(m));
      // Protect standalone semantic versions like "3.10.4" or "2023.11"
      text = text.replace(/\b\d+\.\d+(\.\d+)?\b/g, (m) => protectIfWorthwhile(m));
    }

    // 4. Protect markdown headers
    if (protectHeaders) {
      text = text.replace(/(^|\n)(#{1,6}\s+.+)/g, (match: string, newline: string, header: string) => {
        const protectedHeader = protectIfWorthwhile(header, 12);
        return `${newline}${protectedHeader}`;
      });
    }

    // 5. Protect file paths - MUST come before synonym replacement!
    if (protectFilePaths) {
      // Windows absolute paths FIRST (C:\...) with optional extension
      text = text.replace(/([A-Za-z]:[\\/][^<>"|?*\r\n\uE000-\uF8FF]{10,})(?=\s|$|[,)])/g, (m) => protectIfWorthwhile(m));

      // Relative paths with ./ or ../ - match complete path including extension
      text = text.replace(/(\.\.?[/\\][^\s<>"|?*]+)(?=\s|$|[,)])/g, (m) => protectIfWorthwhile(m));

      // Linux/macOS absolute paths (/path/to/file) - match complete path including extension
      text = text.replace(/(\/[^\s<>"|?*]{10,})(?=\s|$|[,)])/g, (m) => protectIfWorthwhile(m));

      // Home directories (~/file.ext)
      text = text.replace(/(~[/\\][^\s<>"|?*]+)(?=\s|$|[,)])/g, (m) => protectIfWorthwhile(m));
    }

    // 6. Protect JSON/XML structures (handles nested objects and validates XML tags)
    if (protectJsonXml) {
      // Properly track string literals for JSON (double-quote only).
      // Single quotes inside double-quoted JSON strings are literal characters, NOT delimiters.
      const MAX_BRACE_DEPTH = 10; // ReDoS protection — prevent exponential backtracking on deeply nested structures

      const protectBalancedBraces = (input: string, openChar: string, closeChar: string): string => {
        let result = '';
        let depth = 0;
        let currentBlock = '';
        let inString = false;

        for (let i = 0; i < input.length; i++) {
          const char = input[i];

          if (!inString && char === '"') {
            // Check for escaped quote
            let escapeCount = 0;
            let j = i - 1;
            while (j >= 0 && input[j] === '\\') {
              escapeCount++;
              j--;
            }
            if (escapeCount % 2 === 0) {
              inString = true;
            }
          } else if (inString && char === '"') {
            // Check for escaped quote
            let escapeCount = 0;
            let j = i - 1;
            while (j >= 0 && input[j] === '\\') {
              escapeCount++;
              j--;
            }
            if (escapeCount % 2 === 0) {
              inString = false;
            }
          }

          if (inString) {
            currentBlock += char;
            continue;
          }

          if (char === openChar) {
            depth++;
            // ReDoS protection: abort tracking if nesting exceeds safe limit.
            // FIX A8: emit the pending block INCLUDING this character — previously the
            // brace at index i was silently dropped from output for deeply nested input.
            if (depth > MAX_BRACE_DEPTH) {
              return result + currentBlock + input.substring(i);
            }
            currentBlock += char;
          } else if (char === closeChar) {
            depth--;
            currentBlock += char;

            if (depth === 0 && currentBlock.length > 10) {
              // Protect this block
              result += protectIfWorthwhile(currentBlock, 5);
              currentBlock = '';
            } else if (depth < 0) {
              depth = 0;
              currentBlock = '';
            }
          } else {
            currentBlock += char;
          }
        }

        return result + currentBlock; // Append any remaining unparsed text
      };

      // Protect JSON objects (curly braces) - handles nesting AND string literals!
      text = protectBalancedBraces(text, '{', '}');

      // XML Protection - validates tag pairing to prevent mismatched tags
      const findOutermostXml = (input: string): { start: number; end: number }[] => {
        const results: { start: number; end: number }[] = [];
        const tagRegex = /<\/?([a-zA-Z][a-zA-Z0-9]*)([^>]*?)>/g;
        let match: RegExpExecArray | null;
        let depth = 0;
        const openTagStack: string[] = []; 
        let blockStartIndex = -1;

        while ((match = tagRegex.exec(input)) !== null) {
          const fullTag = match[0];
          const tagName = match[1];

          if (fullTag.endsWith('/>')) continue; 

          const isClosing = fullTag.startsWith('</') && fullTag.length > 2;

          if (isClosing) {
            if (depth === 0 || tagName !== openTagStack[openTagStack.length - 1]) {
              continue; 
            }
            openTagStack.pop();
            depth--;
            if (depth === 0 && blockStartIndex >= 0) {
              results.push({ start: blockStartIndex, end: match.index + fullTag.length });
            }
          } else {
            if (depth === 0) blockStartIndex = match.index; 
            openTagStack.push(tagName);
            depth++;
          }
        }
        return results;
      };

      const xmlStructures = findOutermostXml(text);
      // Protect from end to start to preserve indices
      for (let i = xmlStructures.length - 1; i >= 0; i--) {
        const structure = xmlStructures[i];
        const xmlText = text.substring(structure.start, structure.end);
        text = text.substring(0, structure.start) + 
               protectIfWorthwhile(xmlText, 5) + 
               text.substring(structure.end);
      }
    }

    // ==================== COMPRESSION PHASE ====================

    // FIX C1 (extended): command-scale messages at or below SHORT_INPUT_TOKEN_LIMIT tokens
    // skip BOTH phrase collapsing and word filtering — at this scale every word carries
    // intent. Token count is taken AFTER the protection phase, so each protected item (PUA
    // placeholder) counts as one token.
    const tokenCount = text.split(/\s+/).filter(Boolean).length;
    const shortInputSkip = tokenCount <= SHORT_INPUT_TOKEN_LIMIT;

    let phraseMatches = 0;
    let phraseCharsSaved = 0;

    // Language-specific batched regex and replacement map (FIX #16, P4: lowercase-keyed O(1) lookup)
    const isDe = langCode === 'de';
    const activePhraseSet = isDe ? this.dePhraseSet : this.enPhraseSet;

    if (activePhraseSet.batchedRegex && !shortInputSkip) {
      text = text.replace(activePhraseSet.batchedRegex, (match: string, offset: number, source: string) => {
        // Guard: a pronoun-initial filler directly after an auxiliary verb is part of a question
        // or auxiliary construction ("do you know", "does it seem", "do I mean"), not the filler
        // tag — collapsing it there mangles the question. Leave it intact.
        const firstWord = match.split(/\s+/)[0].toLowerCase();
        if (PRONOUN_INITIAL_FILLERS.has(firstWord) && AUXILIARY_PRECEDES.test(source.slice(0, offset))) {
          return match;
        }

        // O(1) lookup keyed by lowercase phrase — no linear fallback scan (P4)
        const repl = activePhraseSet.replacements.get(match.toLowerCase());

        if (!repl || !repl.trim()) {
          phraseMatches++;
          phraseCharsSaved += match.length - 1; // Replace with space
          return ' ';
        }

        const saved = match.length - repl.length;
        phraseMatches++;
        phraseCharsSaved += saved;
        // Match the match's casing: an all-lowercase match ("in order to") gets a lowercase
        // replacement ("to") so mid-sentence replacements read naturally; anything else keeps
        // the dictionary casing ("In order to" → "To").
        const adaptedRepl = match === match.toLowerCase() ? repl.toLowerCase() : repl;
        // Protect non-empty replacements with a placeholder so the word-filtering phase
        // below can't eat them (e.g. "Aufgrund der Tatsache, dass" → "Weil", but "weil" is
        // itself a DE filler word and would be stripped). Falls back to direct insertion if
        // the placeholder budget is exhausted.
        while (placeholderCounter < MAX_PLACEHOLDERS && occupiedPua.has(0xE000 + placeholderCounter)) {
          placeholderCounter++;
        }
        if (placeholderCounter >= MAX_PLACEHOLDERS) {
          console.warn('[Troglodyte] ⚠️ Placeholder limit reached, phrase replacement left unprotected.');
          return adaptedRepl;
        }
        const placeholder = String.fromCodePoint(0xE000 + placeholderCounter++);
        protectedMap.set(placeholder, adaptedRepl);
        return placeholder;
      });
    }

    // ==================== WORD FILTERING PHASE (SINGLE PASS — FIX A1/P2) ====================

    // One scan does tokenization, blacklist filtering and synonym replacement. The previous
    // two-pass version built a keptWords[] that desynchronized from the reconstruction pass as
    // soon as blacklisted words were skipped — surviving words shifted onto each other's slots (A1).

    const finalParts: string[] = [];
    let filteredCount = 0;
    let synonymCount = 0;

    if (shortInputSkip) {
      // Copy through verbatim. TOKEN_PATTERN's two classes are complementary and cover every
      // character, so the old token loop only ever rebuilt `text` unchanged — push it directly.
      finalParts.push(text);
    } else {
      // Full filtering pass — original single-pass logic (FIX A1/P2), unchanged.
      for (const m of text.matchAll(TOKEN_PATTERN)) {
        if (m[1]) {
          // Word token
          const lower = m[1].toLowerCase();

          // Blacklist → drop the word entirely. Adjacent delimiters merge, and the whitespace
          // collapse below removes the residue — no index bookkeeping to desynchronize (A1).
          if (effectiveBlacklist.has(lower)) {
            filteredCount++;
            continue;
          }

          // FIX A6: deterministic FNV-1a hash over the LOWERCASED word → stable, case-insensitive
          // and well distributed. The old char-sum % 100 made ratio throttling a no-op (every
          // current synonym had sum-hash ≥ 30).
          const replacement = this.synonymMap.get(lower);
          if (replacement !== undefined && synonymReplacementRatio > 0) {
            if ((fnv1a(lower) % 100) < synonymReplacementRatio * 100) {
              synonymCount++;
              finalParts.push(replacement);
              continue;
            }
          }

          // Keep original word
          finalParts.push(m[1]);
        } else if (m[2]) {
          // Delimiter preserved verbatim
          finalParts.push(m[2]);
        }
      }
    }

    if (debug) {
      console.log(
        `[Troglodyte] Blacklist: ${effectiveBlacklist.size} words, Filtered: ${filteredCount}, Synonyms: ${synonymCount}` +
        (shortInputSkip ? ` (filtering SKIPPED — short input: ${tokenCount} tokens ≤ ${SHORT_INPUT_TOKEN_LIMIT})` : '')
      );
    }

    // Clean up whitespace and punctuation artifacts
    text = finalParts.join('')
      // 1. Normalize line endings, then collapse HORIZONTAL whitespace only — line breaks
      //    carry structure (lists, paragraphs) and must survive compression. The old
      //    `\s+ → ' '` flattened every multi-line prompt onto a single line.
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+/g, ' ')
      // 2. Add space AFTER sentence-ending punct (before CAPITAL)
      .replace(/([.,?!;:])(?=[A-ZßÄÖÜ])/g, '$1 ')
      // Collapse excessive blank lines (filtering can leave artifacts) but keep single ones
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    // Remove orphaned punctuation that survived filtering (preserve ? and ! at end)
    text = text
      .replace(/[ \t]+([.,?!;:])/g, '$1')             // 3. Remove space BEFORE punctuation
      .replace(/^([.,?!;:]|\s)+/g, '')                // 4. Remove leading punctuation/spaces
      // 5. Strip trailing junk, but KEEP brackets/quotes/dashes (\p{Ps}\p{Pe}\p{Po}) —
      //    the old class removed legitimate trailing ")" / "]" / quotes from user text.
      //    Preserve emoji and all Unicode symbols (not just letters/digits).
      .replace(/[^\p{L}\p{N}\p{So}\p{Sk}\p{Sc}\p{Sm}\p{Ps}\p{Pe}\p{Po}\uE000-\uF8FF]+$/gu, '');

    // ==================== RESTORATION PHASE ====================
    if (debug) {
      console.log(`[Troglodyte] Restoring ${protectedMap.size} protected items...`);
    }

    if (protectedMap.size > 0) {
      // Repeat until stable: replacement text can contain inner placeholders (nested protected
      // items), which a single /g pass never rescans — they would leak to the LLM as invisible
      // chars. Nesting is acyclic (an item only contains EARLIER placeholders), so this converges;
      // the iteration cap is just a safety net (raised from 5 — deeper nesting previously left
      // placeholders in the output).
      let prev = '';
      for (let iter = 0; iter < 64 && text !== prev; iter++) {
        prev = text;
        text = text.replace(RESTORE_PUA_REGEX, (match) => {
          const restored = protectedMap.get(match);
          if (restored === undefined) {
            // Not one of our placeholders — a PUA character from the user's own input.
            // Keep it verbatim (placeholder assignment deliberately avoided those codepoints).
            return match;
          }
          return restored;
        });
      }
    }

    // TRAILING PUNCTUATION NORMALIZATION (MUST be after restoration to prevent double periods)
    // FIX A2: single unified character class, consistent with the cleanup passes above and also
    // covering '.', ';', ':'. The old else-if branch was dead code (subsumed by this match).
    const originalTrailing = prompt.trim().match(/[?!.;:]+$/)?.[0] || '';
    if (originalTrailing) {
      text = text.replace(/[?!.;:]+$/, '');
      text += originalTrailing;
    }

    // NEVER hand an empty prompt to the model. Phrase collapsing can remove an entire
    // message (e.g. "Hi", "Thanks", "Hello there"); if nothing meaningful survived,
    // keep the original text untouched.
    if (/[\p{L}\p{N}]/u.test(prompt) && !/[\p{L}\p{N}]/u.test(text)) {
      return prompt;
    }

    // ==================== METRICS / STATS (FIX A5: update first, report second) ====================

    this.stats.totalCompressions++;
    this.stats.totalCharsOriginal += prompt.length;
    this.stats.totalCharsCompressed += text.length;

    if (this.stats.totalCompressions >= this.MAX_COMPRESSIONS_BEFORE_RESET || 
        this.stats.totalCharsOriginal >= this.MAX_CHARS_BEFORE_RESET) {
      console.log('[Troglodyte] Stats threshold reached, resetting');
      // Reset AFTER recording: cumulative totals stay exact up to the cap; the one call that
      // crossed it is dropped (documented reset semantics — no off-by-one drift).
      this.stats = createStats();
    } else {
      this.stats.lastUpdated = new Date().toISOString();
    }

    const originalLength = prompt.length;
    const compressedLength = text.length;
    const savings = originalLength - compressedLength;
    const percentSavings = savingsPercent(originalLength, compressedLength);

    if (options?.verbose ?? false) {
      // Cumulative snapshot taken AFTER this call's stats update (was one compression stale).
      const cumulativeStats = this.getStats();
      const avgSavingsPercent = savingsPercent(cumulativeStats.totalCharsOriginal, cumulativeStats.totalCharsCompressed);

      console.log('==================================================\n');
      console.log(`[Troglodyte] Compression Report (${level.toUpperCase()})`);
      console.log('==================================================');
      console.log(`Result: ${originalLength} → ${compressedLength} chars (${percentSavings.toFixed(1)}% ${savings >= 0 ? 'savings' : 'overhead'})`);

      const truncate = (s: string, max = 150) => s.length > max ? `${s.substring(0, max)}...` : s;
      console.log(`▶ INPUT:      "${truncate(prompt)}"`);
      console.log(`▶ COMPRESSED: "${truncate(text)}"`);

      if (phraseMatches > 0) {
        console.log(`Phrase collapsing: ${phraseMatches} matches, -${phraseCharsSaved} chars`);
      }
      if (filteredCount > 0) {
        console.log(`Word filtering: ${filteredCount} words removed, ${synonymCount} synonyms applied`);
      }
      if (protectedMap.size > 0) {
        console.log(`Protection: ${protectedMap.size} items preserved`);
      }

      console.log(`Cumulative: ${cumulativeStats.totalCompressions} compressions, ${avgSavingsPercent.toFixed(1)}% avg savings`);
      if (cumulativeStats.totalTokensOriginal > 0) {
        console.log(`Tokens (model tokenizer): ${cumulativeStats.totalTokenSavings} saved, ${cumulativeStats.tokenSavingsPercent}% avg`);
      }
      console.log('==================================================\n');
    }

    return text;
  }

  /** Record exact token usage for a compression (fed by the preprocessor when the model's
   *  tokenizer is reachable). Keeps cumulative token savings accurate across messages. */
  recordTokenUsage(originalTokens: number, compressedTokens: number): void {
    this.stats.totalTokensOriginal += originalTokens;
    this.stats.totalTokensCompressed += compressedTokens;
    this.stats.lastUpdated = new Date().toISOString();
  }

  getStats(): CompressionStats & {
    totalSavings: number;
    savingsPercent: number;
    totalTokenSavings: number;
    tokenSavingsPercent: number;
  } {
    const totalSavings = this.stats.totalCharsOriginal - this.stats.totalCharsCompressed;
    const totalTokenSavings = this.stats.totalTokensOriginal - this.stats.totalTokensCompressed;
    return {
      ...this.stats,
      totalSavings,
      savingsPercent: Math.round(savingsPercent(this.stats.totalCharsOriginal, this.stats.totalCharsCompressed)),
      totalTokenSavings,
      tokenSavingsPercent: Math.round(savingsPercent(this.stats.totalTokensOriginal, this.stats.totalTokensCompressed)),
    };
  }

  resetStats(): void {
    this.stats = createStats();
  }
}
