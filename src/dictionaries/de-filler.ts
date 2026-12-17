/**
 * German filler words organized by compression level.
 * Source: Linguistic research, NLP resources
 */

// Gentle tier: Only polite filler
export const DE_GENTLE = [
  'bitte', 'danke', 'danken', 'vielen', 'herzlich', 'freut',
  'ähm', 'äh', 'hm', 'hmm', 'oh', 'ach', 'na', 'tja',
];

// Balanced tier: ~250 high-frequency German words (deduplicated)
export const DE_BALANCED = [
  ...DE_GENTLE,
  // Articles
  'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'eines',
  // Pronouns
  'ich', 'mich', 'mir', 'mein', 'meine', 'meiner', 'uns', 'unsere', 'unserer',
  'du', 'dich', 'dir', 'dein', 'deine', 'er', 'ihn', 'ihm', 'sein', 'seine',
  'sie', 'ihr', 'ihre', 'es', 'wir', 'euch', 'man', 'mensch',
  // Copulas
  'ist', 'sind', 'war', 'waren', 'sein', 'gewesen', 'werde', 'werden', 'wurde',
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
  'solcher', 'selbst', 'selber', 'eben', 'gerade', 'nämlich',
  // Quantifiers — negation words (nichts, keine/keiner/keines, niemand) were removed from
  // this tier: stripping them inverts meaning ("nichts tun" → "tun"). English has no
  // equivalents filtered anywhere ('nothing'/'no'/'nobody' are not on any EN list), so they
  // are not re-listed in aggressive either. The dictionary-lint script enforces this rule.
  'alle', 'alles', 'viel', 'viele', 'vieler', 'mehr', 'mehrere', 'wenig',
  'wenige', 'manch', 'manche', 'jeder', 'jede', 'jedes', 'etwas',
  'irgend', 'irgendein', 'einige', 'verschiedene', 'zahlreiche',
  // Intensifiers/Fillers
  'auch', 'so', 'also', 'halt', 'mal', 'doch', 'eigentlich', 'tatsächlich',
  'wirklich', 'sehr', 'ziemlich', 'schon', 'nur', 'allein', 'immer',
  // 'nie'/'niemals' moved to DE_AGGRESSIVE — negation adverbs invert meaning when stripped
  'oft', 'manchmal', 'häufig', 'selten',
  'vielleicht', 'wahrscheinlich', 'sicher', 'klar', 'natürlich', 'freilich',
  'übrigens', 'allerdings', 'jedoch', 'sonst', 'dann', 'jetzt', 'heute',
  'morgen', 'gestern', 'hier', 'dort', 'da', 'wohin', 'her', 'weg', 'hin',
  'ran', 'rum', 'herum', 'dabei', 'davon', 'darum', 'damit', 'dafür',
  'dagegen', 'dazu', 'daher', 'darüber', 'darunter', 'dazwischen', 'dran',
  'drauf', 'drin', 'drüber', 'drunter', 'ja', // 'nein' removed — negation (must survive; stripping inverts meaning)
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
  // Filler words & hedging (curated from German stopword/filler lists; negation words like
  // kaum/nicht deliberately excluded — enforced by dictionary-lint)
  'einfach', 'sozusagen', 'quasi', 'gewissermaßen', 'irgendwie', 'irgendwelche',
  'sogenannte', 'möglicherweise', 'eventuell', 'gegebenenfalls', 'letztendlich',
  'grundsätzlich', 'überhaupt', 'nun', 'immerhin', 'gern', 'fast',
];

// Aggressive tier (deduplicated)
export const DE_AGGRESSIVE = [
  ...DE_BALANCED,
  // Negation adverbs — strippable in aggressive mode ONLY (mirrors EN 'never').
  'nie', 'niemals',
  'ihnen', 'ihrer', 'seinen', 'deren', 'dessen', 'welcher', 'welche', 'wer',
  'was', 'wo', 'wie', 'genau',
];

export const DE_BLACKLIST = {
  gentle: DE_GENTLE,
  balanced: DE_BALANCED,
  aggressive: DE_AGGRESSIVE,
};
