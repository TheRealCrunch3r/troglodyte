/**
 * Unit tests for Troglodyte compression logic.
 * Run with: npx ts-node src/tests/compression.test.ts
 */

import { Troglodyte } from '../troglodyte';
import { ENGLISH_PHRASES, GERMAN_PHRASES } from '../dictionaries/phrases';
import { synonyms } from '../dictionaries/synonyms';

// Simple test runner
let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${message}`);
    failed++;
  }
}

// Golden-output helper: prints actual value on failure for fast debugging
function assertEq(actual: string, expected: string, message: string) {
  if (actual === expected) {
    assert(true, message);
  } else {
    console.error(`   expected: "${expected}"`);
    console.error(`   actual:   "${actual}"`);
    assert(false, message);
  }
}

// Initialize Troglodyte instance (mirrors production wiring in promptPreprocessor.ts)
const troglodyte = new Troglodyte({
  englishPhrases: ENGLISH_PHRASES,
  germanPhrases: GERMAN_PHRASES,
  blacklist: [],
  synonyms,
});

console.log('🧪 Running Troglodyte Unit Tests...\n');

// ==================== TEST 1: Basic Compression (regression A1 — word shifting) ====================
console.log('--- Test Group 1: Word Filter Correctness ---');

// FIX A1 regression: blacklist filtering + phrase removal must NOT shift surviving words.
// Old code produced "you, help bug" style corruption (words moved onto each other's slots).
// Safe balanced tier: only the polite filler "Please" is stripped; grammar/content survive.
const t1Input = 'Please, could you help me with the bug?';
const t1Output = troglodyte.compress(t1Input, { level: 'balanced', verbose: false });
assertEq(t1Output, 'could you help me with the bug?', `A1 no word shifting (got "${t1Output}")`);

// German equivalent — under the C1 short-input guardrail this 5-token prompt now passes through
// verbatim (previously expected "kannst du mir helfen?" after stripping "bitte" — that stripping
// is exactly the meaning-destruction class FIX C1 removes at command scale).
const t1bInput = 'Bitte kannst du mir helfen?';
const t1bOutput = troglodyte.compress(t1bInput, { level: 'balanced', verbose: false });
assertEq(t1bOutput, 'Bitte kannst du mir helfen?', `A1/C1 DE short request preserved verbatim (got "${t1bOutput}")`);

// Basic length check still holds
const t1cInput = 'Hello there! I was wondering if you could possibly help me out?';
const t1cOutput = troglodyte.compress(t1cInput, { level: 'balanced', verbose: false });
assert(
  t1cOutput.length < t1cInput.length && t1cOutput.trim().length > 0,
  `Compression reduces length (${t1cInput.length} → ${t1cOutput.length})`
);

// ==================== TEST 2: Language Detection (regression A7) ====================
console.log('\n--- Test Group 2: Language Detection ---');

const enText = 'The quick brown fox jumps over the lazy dog.';
const deText = 'Der schnelle braune Fuchs springt über den faulen Hund.';

// Indirect test: English text should use English phrase replacements
const enOutput = troglodyte.compress(enText, { level: 'balanced', verbose: false });
assert(
  typeof enOutput === 'string' && enOutput.length > 0,
  `English input produces valid output: "${enOutput}"`
);

// Indirect test: German text should use German phrase replacements
const deOutput = troglodyte.compress(deText, { level: 'balanced', verbose: false });
assert(
  typeof deOutput === 'string' && deOutput.length > 0,
  `German input produces valid output: "${deOutput}"`
);

// FIX A7 regression: short pure-German prompts must be treated as German.
// NOTE (C1): under the short-input guardrail this 4-token prompt now passes through verbatim —
// previously it compressed to "für die Hilfe" by stripping "danke", which is exactly the
// meaning-destruction class ("thanks for the help" → "for the help") that FIX C1 removes at
// command scale. Language classification itself is still exercised: DE function words (für, die)
// are never stripped even in aggressive mode.
const shortDe = troglodyte.compress('Danke für die Hilfe', { level: 'balanced', verbose: false });
assertEq(shortDe, 'Danke für die Hilfe', `A7/C1 short German preserved verbatim (got "${shortDe}")`);

// A7 language classification still verified on a >6-token DE prompt: politeness filler "bitte" is
// stripped while case-bearing words survive (DE rules, not EN rules).
const shortDeLong = troglodyte.compress('Bitte kannst du mir bitte bei dem Problem helfen?', { level: 'balanced', verbose: false });
assert(
  !shortDeLong.toLowerCase().includes('bitte') && shortDeLong.includes('dem Problem'),
  `A7 longer DE prompt still uses German filtering rules (got "${shortDeLong}")`);

// Explicit language overrides still work
const enForced = troglodyte.compress(deText, { level: 'balanced', verbose: false, language: 'en' });
assert(typeof enForced === 'string' && enForced.length > 0, `Explicit English language override works`);

const deForced = troglodyte.compress(enText, { level: 'balanced', verbose: false, language: 'de' });
assert(typeof deForced === 'string' && deForced.length > 0, `Explicit German language override works`);

// ==================== TEST 3: Protection Rules ====================
console.log('\n--- Test Group 3: Protection Rules ---');

// URL Protection
const urlInput = 'Check out https://example.com/path?id=123 for more info.';
const urlOutput = troglodyte.compress(urlInput, { protectUrls: true, verbose: false });
assert(
  urlOutput.includes('https://example.com/path?id=123'),
  `URLs are preserved during compression (got "${urlOutput}")`
);

// JSON Protection — braces and string literals survive intact
const jsonInput = 'Here is the data: {"key": "value", "number": 42}.';
const jsonOutput = troglodyte.compress(jsonInput, { protectJsonXml: true, verbose: false });
assert(
  jsonOutput.includes('{"key": "value", "number": 42}'),
  `JSON structures are preserved (got "${jsonOutput}")`
);

// FIX A8 regression: nesting beyond MAX_BRACE_DEPTH must not DROP the abort brace.
const deepInput = 'Data: {' + '{}'.repeat(10) + '} end.'; // depth 10+ at one position
const deepBefore = deepInput.length;
const deepOutput = troglodyte.compress(deepInput, { protectJsonXml: true, verbose: false });
assert(
  deepOutput.split('{').length - 1 === deepInput.split('{').length - 1 &&
  deepOutput.split('}').length - 1 === deepInput.split('}').length - 1,
  `A8 deep-JSON brace count preserved (${deepBefore} chars → "${deepOutput}")`
);

// XML Protection
const xmlInput = 'The <root><child>text</child></root> is valid.';
const xmlOutput = troglodyte.compress(xmlInput, { protectJsonXml: true, verbose: false });
assert(
  xmlOutput.includes('<root><child>text</child></root>'),
  `XML structures are preserved (got "${xmlOutput}")`
);

// File path protection (Windows + Linux)
const pathInput = 'See C:\\Source Code\\myproject\\main.ts and /home/user/project/src/lib.ts for details.';
const pathOutput = troglodyte.compress(pathInput, { protectFilePaths: true, verbose: false });
assert(
  pathOutput.includes('C:\\Source Code\\myproject\\main.ts') && pathOutput.includes('/home/user/project/src/lib.ts'),
  `File paths preserved (got "${pathOutput}")`
);

// ==================== TEST 4: Smart Mode + Synonym Hashing (regression A6) ====================
console.log('\n--- Test Group 4: Smart Mode & Deterministic Synonyms ---');

const technicalInput = 'const config = { fileSystem: true, webSearch: false };';
const conversationalInput = 'I would really appreciate it if you could help me with this.';

// In smart mode, technical prompts preserve code structure and keywords
const techOutputSmart = troglodyte.compress(technicalInput, { smartMode: true, verbose: false });
assert(techOutputSmart.includes('config'), `Smart Mode preserves technical keywords (got "${techOutputSmart}")`);

// Conversational text still compresses meaningfully
const convOutputSmart = troglodyte.compress(conversationalInput, { smartMode: true, verbose: false });
assert(convOutputSmart.length < conversationalInput.length, `Smart Mode still compresses conversational text (got "${convOutputSmart}")`);

// FIX A6 regression 1: ratio 1.0 must actually apply a well-distributed subset of synonyms —
// with the old char-sum hash, EVERY synonym had sum-hash ≥ 30 and behavior degraded to all-or-nothing.
const convDefault = troglodyte.compress(conversationalInput); // smartMode on (default), technical? no → ratio 1.0
const convNoSmart = troglodyte.compress(conversationalInput, { smartMode: false });
assertEq(
  convDefault,
  convNoSmart,
  `A6 non-technical prompt: same result with/without Smart Mode (both ratio 1.0) ("${convDefault}" vs "${convNoSmart}")`
);

// FIX A6 regression 2: determinism — identical input always yields identical output
const runA = troglodyte.compress('Please utilize the application documentation for configuration.');
const runB = troglodyte.compress('Please utilize the application documentation for configuration.');
assertEq(runA, runB, `A6 deterministic output across calls`);

// FIX A6 regression 3: technical prompts must differ from conversational ones (30% vs 100% ratio)
const techWithSyn = 'utilize the application in detail';
const tRatioTech = troglodyte.compress(`const x = 1; ${techWithSyn}`, { smartMode: true, verbose: false });
const tRatioConv = troglodyte.compress(techWithSyn, { smartMode: true, verbose: false });
assert(tRatioTech !== tRatioConv, `A6 technical context throttles synonym ratio ("${tRatioTech}" vs "${tRatioConv}")`);

// ==================== TEST 5: Trailing Punctuation (regression A2) ====================
console.log('\n--- Test Group 5: Trailing Punctuation ---');

const t5a = troglodyte.compress('Please confirm;', { level: 'balanced', verbose: false });
assert(t5a.endsWith(';'), `A2 semicolon trailing preserved (got "${t5a}")`);

const t5b = troglodyte.compress('Is this fine?', { level: 'balanced', verbose: false });
assert(t5b.endsWith('?'), `Question mark preserved at end (got "${t5b}")`);

// ==================== TEST 6: Edge Cases ====================
console.log('\n--- Test Group 6: Edge Cases ---');

// Empty input returns empty output (also guards the NaN status path in promptPreprocessor)
const emptyOutput = troglodyte.compress('', { verbose: false });
assertEq(emptyOutput, '', 'Empty input returns empty output');

// Very short input is not expanded
const shortInput = 'Hi.';
const shortOutput = troglodyte.compress(shortInput, { verbose: false });
assert(
  shortOutput.length <= shortInput.length + 1 && shortOutput.trim().length > 0,
  `Short input is not expanded (got "${shortOutput}")`
);

// Invalid input handled gracefully
const invalidOutput = troglodyte.compress(undefined as unknown as string, { verbose: false });
assertEq(invalidOutput, '', 'Non-string input returns empty string');

// ==================== TEST 7: Stats (regression A5) ====================
console.log('\n--- Test Group 7: Statistics ---');

const statsInstance = new Troglodyte({ englishPhrases: ENGLISH_PHRASES, germanPhrases: GERMAN_PHRASES, blacklist: [], synonyms });
statsInstance.resetStats();
const before = statsInstance.getStats();
assertEq(String(before.totalCompressions), '0', `Fresh instance has zero compressions`);

statsInstance.compress('Hello there, friend.', { verbose: false });
const after = statsInstance.getStats();
assertEq(String(after.totalCompressions), '1', `One compression recorded (got ${after.totalCompressions})`);
assert(
  after.totalCharsOriginal === 'Hello there, friend.'.length && after.totalCharsCompressed > 0,
  `Char totals match input/output lengths (${after.totalCharsOriginal}/${after.totalCharsCompressed})`
);

// ==================== TEST 8: Short-Input Guardrail (regression C1) ====================
console.log('\n--- Test Group 8: Short-Input Guardrail (C1) ---');

// FIX C1 regression (observed live in LM Studio, 17.10.2026): "go to troglodyte" was compressed
// to the bare word "troglodyte" ("go"/"to" stripped as EN fillers), and the model then answered a
// single-word dictionary query instead of acting on the command. At/under 6 tokens, verb+preposition
// must survive intact.
const c1Cmd = troglodyte.compress('go to troglodyte', { level: 'balanced' });
assertEq(c1Cmd, 'go to troglodyte', `C1 imperative command passes through verbatim (got "${c1Cmd}")`);

// "look at the error" → previously "error" ("look"/"at"/"the" all stripped)
const c1Look = troglodyte.compress('look at the error', { level: 'balanced' });
assertEq(c1Look, 'look at the error', `C1 short command with article passes through verbatim (got "${c1Look}")`);

// Boundary: exactly 6 tokens → still skipped
const c1Boundary = troglodyte.compress('a b c d e f', { level: 'balanced' });
assertEq(c1Boundary, 'a b c d e f', `C1 boundary: exactly 6 tokens is skipped (got "${c1Boundary}")`);

// Beyond boundary (8 tokens) → C1 does not skip; filler stripping resumes. Grammar/content words
// are preserved (safe balanced tier), so only the filler "please" is removed here.
const c1Beyond = troglodyte.compress('fix the bug and add tests please now', { level: 'balanced' });
assert(
  !c1Beyond.toLowerCase().includes('please') && c1Beyond.includes('the'),
  `C1 boundary: >6 tokens still filtered (filler gone, content kept) (got "${c1Beyond}")`
);

// Protection must still apply to short inputs (URL survives)
const c1Url = troglodyte.compress('check https://example.com/some/long/path now', { level: 'balanced' });
assert(
  c1Url.includes('https://example.com/some/long/path'),
  `C1 protection still applies to short inputs (got "${c1Url}")`
);

// Guard against over-protection: longer conversational text must STILL be compressed at balanced level
const c1Long = troglodyte.compress('I was wondering if you could please help me with this bug in the application', { level: 'balanced' });
assert(
  c1Long.length < 50,
  `C1 longer prose still compresses (${c1Long.length} chars, got "${c1Long}")`
);

// ==================== TEST 9: Review Regression Fixes ====================
console.log('\n--- Test Group 9: Review Regression Fixes ---');

// FIX: greeting-only messages must not vanish into an empty prompt
assertEq(troglodyte.compress('Hi', { level: 'balanced' }), 'Hi', 'Review: bare "Hi" stays intact');
assertEq(troglodyte.compress('Thanks', { level: 'balanced' }), 'Thanks', 'Review: bare "Thanks" stays intact');
assertEq(troglodyte.compress('Hello there', { level: 'balanced' }), 'Hello there', 'Review: bare "Hello there" stays intact');

// FIX: trailing brackets/quotes must survive compression (old class stripped ")" "]" quotes)
const rbOut = troglodyte.compress('review the report (see attached)', { level: 'balanced' });
assert(rbOut.endsWith(')'), `Review: trailing ")" preserved (got "${rbOut}")`);
const rqOut = troglodyte.compress('the value is stored in config.json "done"', { level: 'balanced' });
assert(rqOut.endsWith('"'), `Review: trailing quote preserved (got "${rqOut}")`);
const rb2Out = troglodyte.compress('the final answer is 42 [confirmed]', { level: 'balanced' });
assert(rb2Out.endsWith(']'), `Review: trailing "]" preserved (got "${rb2Out}")`);

// FIX: user PUA characters must not collide with placeholders (URL must appear exactly once)
const puaOut = troglodyte.compress('check \uE000 and https://example.com/very/long/path', { level: 'balanced' });
assert(puaOut.includes('\uE000'), `Review: user PUA char preserved (got "${JSON.stringify(puaOut)}")`);
assert(
  (puaOut.match(/https:\/\/example\.com/g) || []).length === 1,
  `Review: URL appears exactly once, not duplicated over user PUA (got "${puaOut}")`
);

// FIX: placeholders beyond PUA capacity must not leak into real CJK codepoints
let manySpans = '';
for (let i = 0; i < 7000; i++) manySpans += '`block number ${i} abcdef` ';
const overflowOut = troglodyte.compress(manySpans, { level: 'balanced' });
let leaked = 0;
for (const ch of overflowOut) {
  const cp = ch.codePointAt(0);
  if (cp !== undefined && cp > 0xF8FF && cp < 0x10000) leaked++;
}
assertEq(String(leaked), '0', `Review: no placeholder leaks past U+F8FF (${leaked} leaked)`);

// FIX: German phrases must apply in German mode (explicit language split, no heuristic)
const deHallo = troglodyte.compress('Hallo, kannst du mir bitte bei einem kleinen Problem helfen?', { language: 'de', level: 'balanced' });
assert(!deHallo.includes('Hallo'), `Review: DE phrase "Hallo" collapses in DE mode (got "${deHallo}")`);
const deGrund = troglodyte.compress('Aufgrund der Tatsache, dass ich sehr müde bin, brauche ich Hilfe', { language: 'de', level: 'balanced' });
assert(deGrund.includes('Weil'), `Review: DE phrase "Aufgrund der Tatsache, dass" → "Weil" (got "${deGrund}")`);

// FIX: invalid compression level must fall back gracefully, not throw
const badLevel = troglodyte.compress('help me fix the bug in this project today', { level: 'bogus' as never });
assert(typeof badLevel === 'string' && badLevel.length > 0, `Review: invalid level falls back gracefully (got "${badLevel}")`);

// FIX: non-string input returns empty string, never the object itself
assertEq(troglodyte.compress(42 as unknown as string), '', 'Review: number input returns empty string');

// FIX: line breaks survive compression (old cleanup flattened multi-line prompts)
const nlOut = troglodyte.compress('line one here\nline two here\nline three here', { level: 'balanced' });
assert(nlOut.includes('\n'), `Review: newlines preserved (got "${JSON.stringify(nlOut)}")`);

// ==================== TEST 10: Precision Fixes (Dictionary + Per-Language Protection) ====================
console.log('\n--- Test Group 10: Precision Fixes ---');

// FIX: negation adverbs must survive at balanced level (stripping them inverts meaning)
const neverOut = troglodyte.compress('I never said that about the report yesterday', { level: 'balanced' });
assert(/\bnever\b/.test(neverOut), `Precision: "never" survives balanced filtering (got "${neverOut}")`);
const nieOut = troglodyte.compress('Warum hast du mir das nie früher gesagt?', { language: 'de', level: 'balanced' });
assert(/\bnie\b/.test(nieOut), `Precision: "nie" survives balanced filtering (got "${nieOut}")`);

// FIX (precision review): a legitimate question must not be shredded into a fragment. The old
// balanced tier stripped do/this/does/know AND the "you know" filler phrase collapsed inside
// "do you know", turning "do you know what this plugin does?" into "what plugin?". Balanced now
// keeps grammar/content words, and a pronoun-initial filler directly after an auxiliary is left
// intact (it is part of the question, not a filler tag).
const questionOut = troglodyte.compress('do you know what this plugin does?', { level: 'balanced' });
assert(
  /do you know/.test(questionOut) && /what this plugin does/.test(questionOut),
  `Precision: question preserved, not shredded (got "${questionOut}")`
);
const seemsOut = troglodyte.compress('does it seem reasonable to you overall?', { level: 'balanced' });
assert(
  /it seem/.test(seemsOut),
  `Precision: "it seems" after an auxiliary is not collapsed (got "${seemsOut}")`
);
// A genuine filler tag is still removed when it is NOT part of a question.
const fillerOut = troglodyte.compress('the report is basically complete, you know,', { level: 'balanced' });
assert(
  !fillerOut.toLowerCase().includes('you know') && !fillerOut.toLowerCase().includes('basically'),
  `Precision: filler still collapses outside questions (got "${fillerOut}")`
);

// FIX: per-language protection — EN filler 'um' is strippable, DE preposition 'um' is protected
const umEn = troglodyte.compress('um, I really think this is wrong', { level: 'balanced' });
assert(!/\bum\b/i.test(umEn), `Precision: EN filler "um" filtered at balanced (got "${umEn}")`);
const umDe = troglodyte.compress('Er geht jeden Tag um das große Haus herum', { language: 'de', level: 'balanced' });
assert(/\bum\b/.test(umDe), `Precision: DE preposition "um" protected at balanced (got "${umDe}")`);

// FIX: phrase replacements adapt to the match's casing (lowercase match → lowercase replacement)
const caseOut = troglodyte.compress('aufgrund der tatsache, dass ich müde bin', { language: 'de', level: 'balanced' });
assert(caseOut.includes('weil') && !caseOut.includes('Weil'), `Precision: lowercase phrase match → lowercase replacement (got "${caseOut}")`);

// FIX: oversized input skips compression instead of grinding regexes over it
const huge = 'word '.repeat(200001); // ~1M chars, above MAX_INPUT_LENGTH
assert(troglodyte.compress(huge, { level: 'balanced' }) === huge, 'Precision: oversized input returned unchanged');

// ==================== TEST 11: Balanced Rebalance (real savings, meaning-safe) ====================
console.log('\n--- Test Group 11: Balanced Rebalance ---');

// Regression: after the precision review the balanced tier was cut down to 23 words and
// barely compressed anything. It now strips intensity adverbs + discourse/stance fillers —
// words with no propositional content — so real prompts lose real tokens.
const rebalanceIn = 'this function is really quite broken and basically useless';
const rebalanceOut = troglodyte.compress(rebalanceIn, { level: 'balanced' });
assert(
  !/\breally\b/.test(rebalanceOut) && !/\bquite\b/.test(rebalanceOut) && !/\bbasically\b/.test(rebalanceOut)
    && /\bbroken\b/.test(rebalanceOut) && /\buseless\b/.test(rebalanceOut),
  `Rebalance: intensity fillers stripped, content survives (got "${rebalanceOut}")`
);

// Questions stay intact even with the expanded tier — only the intensity words go.
const qReOut = troglodyte.compress('do you really know what this plugin actually does?', { level: 'balanced' });
assert(
  /do you know/.test(qReOut) && /what this plugin does/.test(qReOut),
  `Rebalance: question preserved, intensity words stripped (got "${qReOut}")`
);

// Hedges and modals must NOT be stripped at balanced (removing them makes statements assertive).
const hedgeOut = troglodyte.compress('maybe you should check the cache, it is probably fine', { level: 'balanced' });
assert(
  /\bmaybe\b/.test(hedgeOut) && /\bprobably\b/.test(hedgeOut) && /\bshould\b/.test(hedgeOut),
  `Rebalance: hedges/modals survive balanced (got "${hedgeOut}")`
);

// Frequency/quantifier adverbs carry scope ("usually" ≠ always, "almost" ≠ done) — aggressive only.
const freqOut = troglodyte.compress('the test usually passes but sometimes it fails almost every run', { level: 'balanced' });
assert(
  /\busually\b/.test(freqOut) && /\bsometimes\b/.test(freqOut) && /\balmost\b/.test(freqOut),
  `Rebalance: frequency/quantifier adverbs survive balanced (got "${freqOut}")`
);

// German: intensity fillers stripped; hedges and quantifiers survive.
const deReOut = troglodyte.compress('das ist wirklich sehr kaputt, vielleicht liegt das nur an dem Cache', { language: 'de', level: 'balanced' });
assert(
  !/\bwirklich\b/.test(deReOut) && !/\bsehr\b/.test(deReOut)
    && /\bvielleicht\b/.test(deReOut) && /\bnur\b/.test(deReOut),
  `Rebalance: DE intensity stripped, hedge/quantifier survive (got "${deReOut}")`
);

// Measurable savings: a filler-rich prompt must lose a real share of tokens at balanced.
const tokenCount = (s: string) => s.split(/\s+/).filter(Boolean).length;
const savIn = 'Honestly, this API is basically returning stale data and it is really annoying. Could you please fix that?';
const savOut = troglodyte.compress(savIn, { level: 'balanced' });
const savedPct = ((tokenCount(savIn) - tokenCount(savOut)) / tokenCount(savIn)) * 100;
assert(savedPct >= 20, `Rebalance: balanced removes a real share of tokens (${savedPct.toFixed(1)}%)`);

// ==================== SUMMARY ====================
console.log('\n📊 Test Summary:');
console.log(`✅ Passed: ${passed}`);
console.log(`❌ Failed: ${failed}`);
console.log(`Total: ${passed + failed}`);

if (failed > 0) {
  process.exit(1);
} else {
  console.log('\n🎉 All tests passed!');
}
