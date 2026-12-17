/**
 * English filler words organized by compression level.
 * Source: filler-word & discourse-marker research (Schiffrin 1987; Maschler's
 * interpersonal/referential/structural/cognitive taxonomy), COCA frequency lists,
 * NLP filler-detection resources. Tier boundary follows the linguistic criterion that
 * discourse markers "do not change the truth-conditional meaning" of a sentence.
 *
 * Design principle (precision review): the balanced tier — the DEFAULT — strips only genuine
 * fillers: polite words, interjections, and discourse markers. Anything carrying grammar or
 * lexical content (articles, pronouns, prepositions, conjunctions, common verbs) is reserved
 * for the aggressive tier, which the user opts into. Stripping content words by default is what
 * mangled short prompts ("do you know what this plugin does?" → "what plugin?").
 */

// Gentle tier: Only polite filler and basic courtesy words
export const EN_GENTLE = [
  // Courtesy & politeness — pure social filler, stripped at every level
  'please', 'thanks', 'thank', 'appreciate', 'appreciated', 'grateful', 'kindly', 'polite',
  // Hesitation fillers & interjections (no propositional content)
  'um', 'uh', 'er', 'eh', 'hm', 'hmm', 'hmmm', 'oh', 'ah', 'ooh', 'wow', 'well',
  'okay', 'ok', 'alright', 'hey',
  // Mild exclamations (safe — carry no content)
  'yikes', 'whoa', 'oops', 'yuck', 'ew', 'phew', 'gosh', 'gee', 'darn', 'drat',
];

// Balanced tier: genuine fillers only — courtesy, discourse markers, stance words, and
// intensity adverbs. None of these carry propositional content, so removing them can't
// alter what the user is asking or stating: questions and commands survive intact
// ("do you really know" → "do you know", "what is this actually doing" → unchanged core).
// Grammar words (articles, pronouns, prepositions, conjunctions), content verbs, frequency/
// quantifier adverbs ('almost', 'usually', 'only', 'still') and hedges ('maybe', 'perhaps')
// stay in the aggressive tier — those DO carry meaning.
export const EN_BALANCED = [
  ...EN_GENTLE,
  // Discourse markers & stance fillers — attitude/emphasis only, never content
  'basically', 'literally', 'anyway', 'anyhow', 'actually', 'indeed', 'incidentally',
  'essentially', 'fundamentally', 'honestly', 'frankly', 'admittedly', 'truthfully', 'candidly',
  'obviously', 'clearly', 'certainly', 'surely', 'assuredly', 'positively',
  'definitely', 'absolutely', 'truly', 'seriously',
  // Intensity adverbs — removing them reduces emphasis, not meaning ("very broken" → "broken")
  'very', 'really', 'quite', 'rather', 'somewhat', 'pretty', 'simply', 'just',
  'extremely', 'incredibly', 'exceedingly', 'excessively', 'tremendously',
  'greatly', 'intensely', 'hugely', 'massively', 'totally', 'completely', 'utterly',
  'highly', 'particularly', 'especially',
  // Focus/additive particles — emphasis only ("even the tests fail" → "the tests fail")
  'even', 'also',
];

// Grammar & content words. These carry meaning, so they are NEVER stripped at gentle/balanced.
// They remain strippable in aggressive mode (the user's explicit opt-in). Moved here from the
// old balanced tier during the precision review — stripping them by default destroyed prompts.
const EN_CONTENT = [
  // Articles
  'a', 'an', 'the',
  // Subject pronouns
  'i', 'me', 'my', 'mine', 'myself', 'we', 'us', 'our', 'ours', 'ourselves',
  'you', 'your', 'yours', 'yourself', 'yourselves',
  // Copulas
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
  // Auxiliaries (modal will/would/could/should stay aggressive-only; see EN_AGGRESSIVE)
  'have', 'has', 'had', 'do', 'does', 'did',
  'may', 'might', 'can', 'shall',
  // Prepositions
  'of', 'in', 'to', 'for', 'with', 'on', 'at', 'from', 'by', 'about', 'up', 'down',
  'out', 'off', 'over', 'through', 'into', 'after', 'before', 'during', 'again',
  'here', 'there', 'between', 'under', 'above', 'below', 'near', 'around', 'against',
  'within', 'without', 'along', 'across', 'behind', 'beyond', 'inside', 'outside',
  'toward', 'towards', 'upon', 'via', 'per', 'among',
  // Conjunctions
  'and', 'but', 'or', 'nor', 'yet', 'so', 'because', 'since', 'unless', 'while',
  'although', 'though', 'if', 'whether', 'as', 'than', 'that', 'when', 'where',
  // Demonstratives
  'this', 'these', 'those', 'such',
  // Quantifiers & determiners
  'some', 'any', 'all', 'each', 'every', 'both', 'few', 'many', 'much', 'more',
  'most', 'other', 'another', 'same', 'own', 'enough', 'only',
  // Degree / frequency adverbs that still encode aspect or quantity (aggressive-only).
  // Pure intensity adverbs moved up to EN_BALANCED; 'too'/'still'/'already'/'almost'/'nearly'
  // stay here because removing them shifts meaning, not just emphasis.
  'too', 'still', 'already', 'almost', 'nearly',
  'generally', 'typically', 'usually', 'normally', 'commonly', 'frequently', 'often',
  'regularly', 'always', 'ever', 'sometimes', 'rarely', 'seldom',
  // High-frequency verbs (deduplicated)
  'get', 'got', 'go', 'goes', 'going', 'gone', 'make', 'made', 'take', 'took',
  'give', 'gave', 'know', 'knew', 'think', 'thought', 'see', 'saw', 'look',
  'find', 'tell', 'ask', 'need', 'try', 'feel', 'keep', 'let', 'begin', 'start',
  'show', 'hear', 'call', 'turn', 'move', 'live', 'hold', 'bring', 'happen',
  'write', 'provide', 'sit', 'stand', 'pay', 'meet', 'include', 'continue',
  'set', 'learn', 'change', 'lead', 'understand', 'watch', 'follow', 'create',
  'speak', 'read', 'allow', 'add', 'spend', 'grow', 'open', 'walk', 'offer',
  'remember', 'consider', 'appear', 'wait', 'serve', 'send', 'expect', 'build',
  'stay', 'fall', 'reach', 'remain', 'suggest', 'raise', 'pass', 'sell',
  'require', 'report', 'decide', 'pull', 'return', 'develop', 'accept', 'argue',
  'die', 'believe', 'seem', 'hate', 'love', 'like', 'want', 'hope', 'wish',
  'suppose', 'imagine', 'realize', 'notice', 'recognize', 'wonder',
  'pretend', 'refuse', 'claim', 'announce', 'explain', 'describe', 'mention',
  'discuss', 'recommend', 'advise', 'warn', 'promise', 'agree',
  'disagree', 'reject', 'deny', 'admit', 'confess', 'declare',
  'discover', 'invent', 'design', 'produce', 'prepare', 'arrange', 'organize',
  'manage', 'control', 'operate', 'run', 'drive', 'fly', 'swim', 'jump',
  'climb', 'push', 'pull', 'lift', 'carry', 'deliver', 'receive', 'obtain',
  'achieve', 'accomplish', 'complete', 'finish', 'end', 'stop', 'pause',
  'proceed', 'advance', 'progress', 'improve', 'increase',
  'decrease', 'reduce', 'expand', 'extend', 'limit', 'restrict', 'prevent',
  'avoid', 'escape', 'protect', 'defend', 'attack', 'fight', 'win', 'lose',
  'succeed', 'fail', 'attempt', 'practice', 'train', 'study', 'teach',
  'explore', 'search', 'seek', 'hunt', 'catch', 'capture',
  'release', 'free', 'save', 'rescue', 'help', 'support', 'assist',
  'employ', 'hire', 'fire', 'promote', 'demote', 'appoint', 'elect', 'vote',
  'choose', 'select', 'prefer', 'determine', 'conclude', 'judge',
  'evaluate', 'assess', 'measure', 'calculate', 'count', 'estimate', 'predict',
  'forecast', 'plan', 'schedule', 'book',
  'order', 'request', 'demand', 'command', 'direct', 'instruct', 'guide',
  'accompany', 'join', 'leave', 'depart', 'arrive',
  'enter', 'exit', 'approach', 'withdraw', 'retreat', 'shift',
  'transfer', 'transport', 'collect', 'gather',
  'distribute', 'spread', 'scatter', 'concentrate', 'focus', 'aim', 'target',
  'hit', 'miss', 'strike', 'touch', 'grab',
  'permit', 'enable', 'force', 'compel', 'oblige',
  'desire', 'anticipate', 'fear', 'dread', 'worry',
  'concern', 'interest', 'attract', 'appeal', 'please', 'satisfy', 'disappoint',
  'surprise', 'amaze', 'astonish', 'shock', 'frighten', 'scare', 'terrify',
  'calm', 'relax', 'rest', 'sleep', 'wake', 'rise', 'lie',
  'lean', 'bend', 'twist', 'spin', 'rotate', 'revolve', 'orbit',
  'circle', 'surround', 'enclose', 'contain', 'exclude', 'involve',
  'affect', 'influence', 'impact', 'alter', 'modify', 'adjust',
  'adapt', 'transform', 'convert', 'translate', 'interpret',
  'clarify', 'simplify', 'complicate', 'confuse', 'puzzle', 'mystify',
  'reveal', 'expose', 'hide', 'conceal', 'cover', 'uncover',
  'locate', 'identify', 'distinguish', 'differentiate',
  'compare', 'contrast', 'match', 'fit', 'suit', 'work', 'function',
  'perform', 'execute', 'attain', 'gain',
  'earn', 'cost', 'charge', 'price', 'value', 'worth',
  'rich', 'poor', 'cheap', 'expensive', 'free', 'paid', 'affordable', 'costly',
  // Software/dev verbs (aggressive tier — coding-assistant context)
  'analyze', 'implement', 'integrate', 'configure', 'install', 'deploy', 'debug',
  'test', 'verify', 'validate', 'check', 'examine', 'inspect', 'review', 'refactor',
  'optimize', 'benchmark', 'monitor', 'track', 'log', 'record', 'document',
  'specify', 'define', 'assign', 'allocate', 'initialize', 'instantiate', 'invoke',
  'yield', 'throw', 'handle', 'process', 'parse', 'serialize', 'encode', 'decode',
  'encrypt', 'decrypt', 'hash', 'sanitize', 'escape', 'wrap', 'unpack', 'compress',
  'mount', 'connect', 'disconnect', 'bind', 'attach', 'detach', 'link', 'merge',
  'branch', 'checkout', 'commit', 'fetch', 'clone', 'fork', 'stash', 'revert',
  'reset', 'restore', 'backup', 'sync',
];

// Aggressive tier: everything — fillers + grammar/content + more. Explicit opt-in.
export const EN_AGGRESSIVE = [
  ...EN_BALANCED,
  ...EN_CONTENT,
  // Modal auxiliaries — stripped here (aggressive only; kept out of balanced).
  'will', 'would', 'could', 'should',
  // Object pronouns
  'he', 'him', 'his', 'himself', 'she', 'her', 'hers', 'herself', 'it', 'its',
  'itself', 'they', 'them', 'their', 'theirs', 'themselves',
  // Relative pronouns
  'which', 'who', 'whom', 'whose', 'what', 'where', 'when', 'why', 'how',
  // Frequency/connective adverbs — carry frequency or discourse-linking meaning, so they stay
  // aggressive-only. Pure intensity adverbs (very/really/extremely/totally/...) now live in
  // EN_BALANCED and reach aggressive via the spread above.
  'generally', 'typically', 'usually', 'normally', 'commonly', 'frequently',
  'regularly', 'consistently', 'constantly', 'continuously', 'perpetually',
  'always', 'never', 'ever', 'however', 'moreover', 'furthermore', 'additionally',
  'either', 'neither', 'least', 'less', 'beyond',
  // Hedging/epistemic modals — aggressive only: stripping them makes statements more
  // assertive, so they must not sit in balanced.
  'perhaps', 'probably', 'maybe', 'presumably', 'possibly', 'supposedly', 'allegedly',
  'apparently', 'seemingly', 'reportedly', 'arguably', 'ostensibly', 'approximately',
  'fairly', 'virtually', 'practically',
  // Conjunctive adverbs & discourse connectives — carry logical relations (aggressive only)
  'nevertheless', 'nonetheless', 'notwithstanding', 'therefore', 'thus', 'hence',
  'consequently', 'accordingly', 'likewise', 'similarly', 'instead', 'otherwise',
  'meanwhile', 'subsequently', 'previously', 'besides', 'whereas',
  // Frequency (aggressive only — additional; encode how often, not just emphasis)
  'occasionally', 'repeatedly', 'nowadays',
  // Quantifiers/degree that encode scope or quantity (aggressive only)
  'barely', 'scarcely', 'hardly', 'entirely', 'wholly', 'fully', 'partly',
  'partially', 'mostly', 'mainly', 'chiefly', 'primarily',
];

export const EN_BLACKLIST = {
  gentle: EN_GENTLE,
  balanced: EN_BALANCED,
  aggressive: EN_AGGRESSIVE,
};