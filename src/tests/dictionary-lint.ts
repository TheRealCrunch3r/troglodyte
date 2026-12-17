/**
 * Dictionary consistency checks — keeps compression precise as the filler lists grow.
 * Run with: npx ts-node src/tests/dictionary-lint.ts  (or: npm run lint-dict)
 *
 * Enforced invariants:
 *  1. Negation words must never sit in the gentle or balanced tiers — stripping them
 *     inverts meaning ("I never said that" → "I said that", "nichts tun" → "tun").
 *     Aggressive mode is the author's explicit opt-in choice → informational only.
 *  2. Protected function words must never sit in the gentle tier. The carve-out only
 *     covers balanced, so a protected word listed in gentle would still be filtered.
 *  3. A blacklist entry that is also a phrase-replacement value is an inconsistency
 *     (currently harmless — replacements are placeholder-protected — but the two
 *     dictionaries should not contradict each other). Warning only.
 *
 * Exit code 1 on any error; warnings are informational.
 */

import { LANGUAGE_DICTIONARIES, SUPPORTED_LANGUAGES } from '../dictionaries';
import { ENGLISH_PHRASES, GERMAN_PHRASES } from '../dictionaries/phrases';
import { PROTECTED_FUNCTION_WORDS, type LanguageCode } from '../troglodyte';

// Strict negation words — stripping any of these flips what the user asked.
// (Correlating conjunctions like 'nor'/'weder' are deliberately excluded: stripping
// them weakens the "neither...nor" frame but does not invert meaning.)
const NEGATION_WORDS = new Set([
  // English
  'not', 'no', 'never', 'none', 'nothing', 'nobody', 'cannot',
  // German
  'nicht', 'nie', 'niemals', 'kein', 'keine', 'keiner', 'keines', 'keinen',
  'nichts', 'niemand', 'nein', 'kaum', // 'kaum' = "hardly" — near-negation, flips meaning
]);

const PHRASE_SETS: Record<LanguageCode, Record<string, string>> = {
  en: ENGLISH_PHRASES,
  de: GERMAN_PHRASES,
};

let errors = 0;
let warnings = 0;

for (const lang of SUPPORTED_LANGUAGES) {
  const dict = LANGUAGE_DICTIONARIES[lang];

  // Check 1: negation words in gentle/balanced → error; aggressive → info.
  for (const tier of ['gentle', 'balanced'] as const) {
    for (const w of dict[tier]) {
      if (NEGATION_WORDS.has(w.toLowerCase())) {
        console.error(`❌ [${lang}/${tier}] negation word "${w}" — stripping it inverts meaning. Move it to aggressive-only or remove it.`);
        errors++;
      }
    }
  }
  const aggressiveNegation = new Set<string>();
  for (const w of dict.aggressive) {
    if (NEGATION_WORDS.has(w.toLowerCase())) aggressiveNegation.add(w.toLowerCase());
  }
  if (aggressiveNegation.size > 0) {
    console.log(`ℹ️  [${lang}/aggressive] negation words strippable in aggressive mode only (author's choice): ${[...aggressiveNegation].join(', ')}`);
  }

  // Check 2: protected function words in gentle → error (carve-out covers balanced only).
  for (const w of dict.gentle) {
    if (PROTECTED_FUNCTION_WORDS[lang].has(w.toLowerCase())) {
      console.error(`❌ [${lang}/gentle] "${w}" is a protected function word but listed in gentle — the carve-out only protects balanced. Remove it from gentle.`);
      errors++;
    }
  }

  // Check 3: blacklist entries that are also phrase-replacement values → warning (deduped).
  const phraseReplacements = new Set(
    Object.values(PHRASE_SETS[lang]).map((r) => r.toLowerCase().trim()).filter((r) => r.length > 0),
  );
  const colliding = new Set<string>();
  for (const tier of ['gentle', 'balanced', 'aggressive'] as const) {
    for (const w of dict[tier]) {
      if (phraseReplacements.has(w.toLowerCase())) colliding.add(w.toLowerCase());
    }
  }
  for (const w of colliding) {
    console.warn(`⚠️ [${lang}] "${w}" is both a blacklist entry and a phrase-replacement value — inconsistent, but harmless (replacements are placeholder-protected).`);
    warnings++;
  }
}

console.log(`\nDictionary lint: ${errors} error(s), ${warnings} warning(s)`);
if (errors > 0) {
  process.exit(1);
}
console.log('✅ Dictionary invariants hold.');