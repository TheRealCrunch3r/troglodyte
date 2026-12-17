/**
 * German filler words organized by compression level.
 * Source: Modalpartikeln-Forschung (Weydt 1969; Wikipedia "Modalpartikel" — Partikeln
 * "bewirken keine Änderung der Wahrheitsbedingungen"), Füllwörter-Listen (korrektur.de,
 * BachelorPrint), NLP resources. Tier boundary: only truth-condition-neutral particles,
 * discourse markers and intensity adverbs sit in balanced; connectives (daher/jedoch/
 * folglich) and scope-restrictors (vermutlich/tendenziell) stay aggressive-only.
 *
 * Design principle (precision review): the balanced tier — the DEFAULT — strips only genuine
 * fillers: polite words, interjections, and discourse markers. Anything carrying grammar or
 * lexical content (articles, pronouns, prepositions, conjunctions, common verbs) is reserved
 * for the aggressive tier, which the user opts into. Stripping content words by default mangles
 * short prompts, so it must not happen in the default tier.
 */

// Gentle tier: Only polite filler
export const DE_GENTLE = [
  // Höflichkeit — reine Floskel, bei jeder Stufe gestrichen
  'bitte', 'danke', 'danken', 'dank', 'vielen', 'herzlich', 'freut', 'gerne', 'gern',
  // Interjektionen & Fülllaute
  'ähm', 'äh', 'hm', 'hmm', 'oh', 'ach', 'na', 'tja', 'ui', 'pardon',
  // Gruß- und Abschiedswörter (Füllwort-Charakter)
  'hallo', 'hey', 'tschüss', 'bye', 'ciao', 'okay', 'ok',
];

// Balanced tier: genuine fillers only — courtesy, interjections, discourse markers, modal
// particles, and intensity adverbs. None carry propositional content, so removing them can't
// alter what the user is asking or stating. Kept OUT (aggressive-only): hedges
// ('vielleicht', 'wahrscheinlich'), frequency ('oft', 'immer'), quantifiers ('nur'), and
// words that double as adjectives ('sicher' = safe, 'klar' = clear, 'natürlich' = natural) —
// stripping those changes meaning, not just emphasis.
export const DE_BALANCED = [
  ...DE_GENTLE,
  // Diskursmarker & Modalpartikeln (nur Ton/Haltung, kein propositionaler Inhalt —
  // vgl. Wikipedia "Modalpartikel": keine Änderung der Wahrheitsbedingungen)
  'sozusagen', 'quasi', 'gewissermaßen', 'nun', 'immerhin', 'übrigens',
  'eigentlich', 'tatsächlich', 'halt', 'eben', 'überhaupt', 'durchaus', 'sogar',
  'sicherlich', 'grundsätzlich', 'einfach',
  // Intensivadverbien — Streichen mindert Betonung, nicht Bedeutung ("sehr kaputt" → "kaputt")
  'wirklich', 'sehr', 'ziemlich', 'völlig', 'höchst', 'extrem',
  'überaus', 'außerordentlich', 'enorm',
];

// Grammar & content words — carry meaning, so NEVER stripped at gentle/balanced. Stripped only
// in aggressive mode. Moved here from the old balanced tier during the precision review.
const DE_CONTENT = [
  // Articles
  'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'eines',
  // Pronouns
  'ich', 'mich', 'mir', 'mein', 'meine', 'meiner', 'uns', 'unsere', 'unserer',
  'du', 'dich', 'dir', 'dein', 'deine', 'er', 'ihn', 'ihm', 'sein', 'seine',
  'sie', 'ihr', 'ihre', 'es', 'wir', 'euch', 'man', 'mensch',
  // Copulas
  'ist', 'sind', 'war', 'waren', 'gewesen', 'werde', 'werden', 'wurde',
  // Auxiliaries
  'haben', 'hat', 'habe', 'hatten', 'können', 'kann', 'müssen', 'sollen', 'dürfen',
  'mögen', 'mochte', 'wollen', 'will', 'wollte', 'musste', 'sollte', 'konnte',
  // Prepositions
  'von', 'in', 'zu', 'für', 'mit', 'an', 'auf', 'bei', 'nach', 'über', 'unter',
  'durch', 'um', 'bis', 'ohne', 'aus', 'vor', 'zwischen', 'gegen', 'seit',
  'während', 'hinter', 'neben', 'oberhalb', 'unterhalb', 'innerhalb', 'außerhalb',
  'statt', 'trotz', 'wegen', 'gemäß', 'laut', 'entlang', 'entgegen', 'fern',
  'jenseits', 'nördlich', 'östlich', 'südlich', 'westlich', 'ab',
  // Conjunctions
  'und', 'oder', 'aber', 'denn', 'sondern', 'weil', 'da', 'obwohl', 'wenn',
  'falls', 'bevor', 'nachdem', 'sobald', 'als', 'wie', 'dass', 'ob',
  'entweder', 'noch', 'sowohl', 'weder',
  // Demonstratives
  'dieser', 'diese', 'dieses', 'diesem', 'diesen', 'jener', 'jene', 'solch',
  'solcher', 'selbst', 'selber', 'gerade', 'nämlich',
  // Quantifiers — negation words (nichts, keine/keiner/keines, niemand) stay out of every tier:
  // stripping them inverts meaning. The dictionary-lint script enforces this.
  'alle', 'alles', 'viel', 'viele', 'vieler', 'mehr', 'mehrere', 'wenig',
  'wenige', 'manch', 'manche', 'jeder', 'jede', 'jedes', 'etwas',
  'irgend', 'irgendein', 'einige', 'verschiedene', 'zahlreiche',
  // Degree / frequency / emphasis (not pure discourse markers)
  'auch', 'so', 'also', 'mal', 'doch', 'schon',
  'nur', 'allein', 'immer', 'oft', 'manchmal', 'häufig', 'selten',
  'vielleicht', 'wahrscheinlich', 'sicher', 'klar', 'natürlich', 'freilich',
  // Connective adverbs & time/place
  'allerdings', 'jedoch', 'sonst', 'dann', 'jetzt', 'heute',
  'morgen', 'gestern', 'hier', 'dort', 'wohin', 'her', 'weg', 'hin',
  'ran', 'rum', 'herum', 'dabei', 'davon', 'darum', 'damit', 'dafür',
  'dagegen', 'dazu', 'daher', 'darüber', 'darunter', 'dazwischen', 'dran',
  'drauf', 'drin', 'drüber', 'drunter', 'ja',
  // High-frequency verbs
  'machen', 'macht', 'sagen', 'sagt', 'sagte', 'geben', 'gibt', 'gab',
  'nehmen', 'nimmt', 'nahm', 'finden', 'findet', 'fand', 'wissen', 'weiß',
  'wusste', 'denken', 'denkt', 'dachte', 'sehen', 'sieht', 'sah', 'kommen',
  'kommt', 'kam', 'gehen', 'geht', 'ging', 'stehen', 'steht', 'liegen', 'liegt',
  'lassen', 'lässt', 'halten', 'hält', 'hielt', 'bringen', 'bringt', 'brachte',
  'bleiben', 'bleibt', 'blieb', 'fragen', 'fragt', 'fragte', 'antworten',
  'antwortet', 'zeigen', 'zeigt', 'zeigte', 'sprechen', 'spricht', 'sprach',
  'hören', 'hört', 'hörte', 'lernen', 'lernt', 'lernte', 'verstehen', 'versteht',
  'verstand', 'beginnen', 'beginnt', 'begann', 'enden', 'endet', 'endete',
  'arbeiten', 'arbeitet', 'arbeitete', 'leben', 'lebt', 'lebte', 'spielen',
  'spielt', 'spielte', 'schauen', 'schaut', 'schaute', 'schreiben', 'schreibt',
  'schrieb', 'lesen', 'liest', 'las', 'meinen', 'meint', 'meinte', 'glauben',
  'glaubt', 'glaubte', 'hoffen', 'hofft', 'hoffte', 'brauchen', 'braucht',
  'brauchte', 'darf', 'durfte', 'soll', 'muss', 'mag', 'kennen', 'kennt',
  'kannte', 'heißen', 'heißt', 'hieß',
  // Remaining fillers & hedging (not pure discourse markers)
  'irgendwie', 'irgendwelche', 'sogenannte', 'möglicherweise',
  'eventuell', 'gegebenenfalls', 'letztendlich', 'fast',
];

// Aggressive tier: everything — fillers + grammar/content + more. Explicit opt-in.
export const DE_AGGRESSIVE = [
  ...DE_BALANCED,
  ...DE_CONTENT,
  // Negation adverbs — strippable in aggressive mode ONLY (mirrors EN 'never').
  'nie', 'niemals',
  'ihnen', 'ihrer', 'seinen', 'deren', 'dessen', 'welcher', 'welche', 'wer',
  'was', 'wo', 'wie', 'genau',
  // Konnektoren — tragen logische Beziehungen (nur aggressiv; vgl. korrektur.de:
  // 'daher/jedoch/folglich' kennzeichnen Gedankengang und gehören nicht in balanced)
  'trotzdem', 'dennoch', 'nichtsdestotrotz', 'gleichwohl', 'deswegen', 'deshalb',
  'folglich', 'somit',
  // Hedging/Epistemik — nur aggressiv (Streichen macht Aussagen assertiver)
  'vermutlich', 'offenbar', 'anscheinend', 'angeblich', 'tendenziell',
  // Häufigkeit — kodiert wie oft, nicht nur Betonung (nur aggressiv)
  'meistens', 'meist', 'regelmäßig', 'beständig', 'fortwährend', 'gewöhnlich',
  // Modalpartikeln mit Einschätzung/Quantor (nur aggressiv)
  'wohl', 'etwa', 'ruhig', 'zumindest', 'wenigstens', 'annähernd', 'nahezu', 'bloß',
];

export const DE_BLACKLIST = {
  gentle: DE_GENTLE,
  balanced: DE_BALANCED,
  aggressive: DE_AGGRESSIVE,
};