import { type PromptPreprocessorController, type ChatMessage } from "@lmstudio/sdk";
import { Troglodyte, savingsPercent, type CompressionLevel, type LanguageCode } from './troglodyte';
import { ENGLISH_PHRASES, GERMAN_PHRASES } from './dictionaries/phrases';
import { synonyms } from './dictionaries/synonyms';
import { configSchematics } from './config';

// Initialize Troglodyte with dictionaries (explicit EN/DE phrase split — no heuristic)
const troglodyte = new Troglodyte({
  englishPhrases: ENGLISH_PHRASES,
  germanPhrases: GERMAN_PHRASES,
  blacklist: [], // Blacklist now handled internally by compression level
  synonyms,
});

// ==================== RATE LIMITING (P2-8 / FIX A4) ====================
// Sliding-window rate limiter to prevent resource exhaustion from rapid message flooding.
// Default: max 10 requests per second PER SESSION — previously the window was a single
// module-global array, so all chats shared one budget and any burst silently disabled
// compression for unrelated sessions (A4). Sessions without an id share a 'global' key.
const RATE_LIMIT = {
  MAX_REQUESTS_PER_SECOND: 10,
  WINDOW_MS: 1000,
};

type RateLimitWindow = number[]; // timestamps of allowed requests inside the current window

const rateLimitWindows = new Map<string, RateLimitWindow>();

// FIX A4 (revised 17.10.): the official SDK (@lmstudio/sdk ^1.5.0) exposes NO chat/session ID on
// PromptPreprocessorController — it is declared as `Omit<ProcessingController, "createContentBlock" |
// "setSenderName">` and neither ProcessingController nor its BaseController parent declare any
// sessionId/chatId accessor (verified in node_modules/@lmstudio/sdk/dist/index.d.ts). The previous
// ctl.getSessionId() call was a non-existent API → compile error TS2339. Use getWorkingDirectory(),
// the only identity token actually available; empty result degrades gracefully to the shared 'global' key.
function sessionKey(ctl: PromptPreprocessorController): string {
  let workingDir = "";
  try {
    workingDir = ctl.getWorkingDirectory();
  } catch {
    workingDir = ""; // defensive: test stubs or future SDK changes
  }
  return typeof workingDir === "string" && workingDir.length > 0 ? workingDir : "global";
}

function checkRateLimit(ctl: PromptPreprocessorController): boolean {
  const key = sessionKey(ctl);
  const now = Date.now();

  // Drop timestamps outside the current window (and prune dead sessions lazily — no timer needed)
  let window = rateLimitWindows.get(key);
  if (!window) {
    window = [];
    rateLimitWindows.set(key, window);
  } else {
    // Prune from the FRONT: timestamps are ascending, so stale entries sit at the start of
    // the array. The old back-to-front loop broke at the first fresh entry and therefore
    // never removed stale ones — the window over-counted and steady traffic below the
    // limit was spuriously rate-limited (compression silently skipped for chatty sessions).
    while (window.length > 0 && now - window[0] >= RATE_LIMIT.WINDOW_MS) {
      window.shift();
    }
  }

  if (window.length >= RATE_LIMIT.MAX_REQUESTS_PER_SECOND) {
    console.warn(`[Troglodyte] ⚠️ Rate limit exceeded (${RATE_LIMIT.MAX_REQUESTS_PER_SECOND} req/s for session ${key}). Skipping compression.`);
    return false; // Reject request
  }

  window.push(now);
  return true; // Allow request
}

// Periodic sweep: drop fully-expired session windows so long-lived processes don't
// accumulate entries (A4 memory hygiene). unref() keeps this timer from holding the
// event loop open in bare-node contexts.
const rateLimitSweep = setInterval(() => {
  const now = Date.now();
  for (const [key, window] of rateLimitWindows) {
    while (window.length > 0 && now - window[0] >= RATE_LIMIT.WINDOW_MS) {
      window.shift();
    }
    if (window.length === 0) rateLimitWindows.delete(key);
  }
}, 60_000);
if (typeof rateLimitSweep.unref === 'function') {
  rateLimitSweep.unref();
}

/**
 * Extracts only the actual user input from a message that may contain system metadata.
 * System metadata markers: [Zeit:, **SYSTEMEMPFEHLUNG:**, SYSTEMEMPFEHLUNG!
 * Case-insensitive matching with word boundary to avoid false positives on timestamps/file names.
 *
 * FIX A3: returns markerIndex (the cut position in the ORIGINAL text) so callers can
 * reassemble without depending on trimmed lengths — previously `fullText.substring(userInput.length)`
 * dropped or duplicated characters whenever trimming changed the length.
 */
function extractUserInput(text: string): { userInput: string; hasSystemMetadata: boolean; markerIndex: number } {
  // Look for system metadata markers
  const zeitMatch = text.match(/(?<=\s|^)\[zeit:\s*/i);
  const systemEmpfehlungMatch1 = text.match(/\*\*SYSTEMEMPFEHLUNG:\*\*/);  // With asterisks and colon
  const systemEmpfehlungMatch2 = text.match(/\bSYSTEMEMPFEHLUNG!/);        // Without asterisks, with exclamation

  let markerIndex = -1;

  // Find the earliest matching marker
  if (zeitMatch) {
    markerIndex = zeitMatch.index ?? -1;
  }
  if (systemEmpfehlungMatch1 && systemEmpfehlungMatch1.index != null) {
    const idx = systemEmpfehlungMatch1.index;
    if (markerIndex === -1 || idx < markerIndex) {
      markerIndex = idx;
    }
  }
  if (systemEmpfehlungMatch2 && systemEmpfehlungMatch2.index != null) {
    const idx = systemEmpfehlungMatch2.index;
    if (markerIndex === -1 || idx < markerIndex) {
      markerIndex = idx;
    }
  }

  // If no system metadata found, return full text
  if (markerIndex === -1) {
    return { userInput: text, hasSystemMetadata: false, markerIndex: -1 };
  }

  // Extract everything before the first system metadata marker
  const userInput = text.substring(0, markerIndex).trim();

  // Safety: if userInput is empty but text isn't, the marker was at the start — process full text
  if (!userInput && text.trim()) {
    return { userInput: text, hasSystemMetadata: false, markerIndex: -1 };
  }

  return { userInput, hasSystemMetadata: true, markerIndex };
}

interface TokenSavings {
  original: number;
  compressed: number;
}

/**
 * Exact token savings using the loaded model's real tokenizer (SDK `tokenSource().countTokens()`).
 * Returns null whenever the tokenizer is unreachable — generator handle, no model loaded, aborted
 * prediction, or any IPC error — so the caller falls back to character-based savings. Never throws.
 */
async function getTokenSavings(
  ctl: PromptPreprocessorController,
  original: string,
  compressed: string,
): Promise<TokenSavings | null> {
  try {
    const source = await ctl.tokenSource();
    // LLMGeneratorHandle has no tokenizer; only the model handle exposes countTokens.
    if (!('countTokens' in source)) return null;
    const [origTokens, compTokens] = await Promise.all([
      source.countTokens(original),
      source.countTokens(compressed),
    ]);
    if (!Number.isFinite(origTokens) || !Number.isFinite(compTokens)) return null;
    return { original: origTokens, compressed: compTokens };
  } catch {
    return null; // no model / generator handle / aborted / IPC error → char fallback
  }
}

/**
 * Prompt Preprocessor - Compresses user prompts by removing fluff and filler words.
 * Reduces token usage while preserving core meaning.
 */
export async function preprocess(ctl: PromptPreprocessorController, userMessage: ChatMessage): Promise<string> {
  // Handle abort signal - exit early if preprocessing was cancelled
  if (ctl.abortSignal.aborted) {
    return userMessage.getText();
  }

  // ==================== RATE LIMIT CHECK (per session — FIX A4) ====================
  if (!checkRateLimit(ctl)) {
    return userMessage.getText(); // Return original text on rate limit rejection
  }

  // Read all configuration from plugin config. Every field declares a schema default, so the
  // SDK's parsed config always yields a value (get() is typed non-null) — no defensive ?? needed.
  const pluginConfig = ctl.getPluginConfig(configSchematics);

  // The schematic types compressionLevel as a bare string, so the cast is load-bearing.
  const compressionLevel: CompressionLevel = pluginConfig.get("compressionLevel") as CompressionLevel;
  const smartMode = pluginConfig.get("smartMode");
  const protectUrls = pluginConfig.get("protectUrls");
  const protectNumbers = pluginConfig.get("protectNumbers");
  const protectHeaders = pluginConfig.get("protectHeaders");
  const protectFilePaths = pluginConfig.get("protectFilePaths");
  const protectJsonXml = pluginConfig.get("protectJsonXml");
  const languageMode = pluginConfig.get("languageMode");
  const showStats = pluginConfig.get("showStats");
  // Exact-token measurement via the model tokenizer. When disabled, the countTokens
  // round-trips are skipped entirely → zero overhead, char-based savings.
  const exactTokenStats = pluginConfig.get("exactTokenStats");

  // Create status report for UI feedback
  const status = ctl.createStatus({
    status: "loading" as const,
    text: `Compressing prompt (${compressionLevel})...`,
  });

  let compressedText = userMessage.getText(); // Default to original text

  try {
    const fullText = userMessage.getText();

    // Extract only actual user input, skip system metadata (FIX A3: markerIndex-based reassembly)
    const { userInput, hasSystemMetadata, markerIndex } = extractUserInput(fullText);

    if (showStats && hasSystemMetadata) {
      console.log(`[Troglodyte] Detected system metadata. Processing ${userInput.length} chars of user input (skipped ${fullText.length - userInput.length} chars of metadata)`);
    }

    // Compress only the actual user input (verbose now follows showStats — previously always on)
    const compressedUserInput = troglodyte.compress(userInput, { 
      level: compressionLevel,
      protectUrls,
      protectNumbers,
      protectHeaders,
      protectFilePaths,
      protectJsonXml,
      smartMode,
      language: languageMode !== "auto" ? (languageMode as LanguageCode) : undefined,
      verbose: showStats, // FIX B3: only emit the console report when stats are enabled
    });

    // Reconstruct the full message with compressed user input + original system metadata.
    // FIX A3: slice from markerIndex in the ORIGINAL text — independent of any trimming.
    const systemMetadata = hasSystemMetadata ? fullText.substring(markerIndex) : '';
    compressedText = compressedUserInput + systemMetadata;

    // Compression stats (user-input portion only). Prefer EXACT token savings via the loaded
    // model's real tokenizer (SDK tokenSource().countTokens()); fall back to characters when the
    // tokenizer is unreachable (generator plugin, no model loaded, aborted, IPC error).
    const originalLength = userInput.length;
    const compressedLength = compressedUserInput.length;

    // Only contact the model tokenizer when enabled — disabling skips the await entirely.
    const tokenSavings = exactTokenStats
      ? await getTokenSavings(ctl, userInput, compressedUserInput)
      : null;
    if (tokenSavings) {
      troglodyte.recordTokenUsage(tokenSavings.original, tokenSavings.compressed);
      if (showStats) {
        console.log(`[Troglodyte] Tokens (model tokenizer): ${tokenSavings.original} → ${tokenSavings.compressed} (${savingsPercent(tokenSavings.original, tokenSavings.compressed).toFixed(1)}%)`);
      }
    }

    const pct = tokenSavings && tokenSavings.original > 0
      ? savingsPercent(tokenSavings.original, tokenSavings.compressed)
      : savingsPercent(originalLength, compressedLength);
    const basis = tokenSavings ? "tokens" : "chars";

    // Build the status text. Overhead (compression making the prompt longer) is reported
    // honestly instead of being clamped to 0%.
    const protectionInfo: string[] = [];
    if (protectUrls) protectionInfo.push("URLs");
    if (protectNumbers) protectionInfo.push("IDs");

    const roundedPct = Math.round(pct);
    let statusText = roundedPct >= 0
      ? `Compressed by ${roundedPct}% (${basis})`
      : `Expanded by ${Math.abs(roundedPct)}% (${basis})`;
    if (protectionInfo.length > 0) {
      statusText += ` | Protecting: ${protectionInfo.join(', ')}`;
    }
    if (smartMode) {
      statusText += " | Smart Mode";
    }

    // Update status with compression rate + active protections
    status.setState({
      status: "done",
      text: statusText,
    });

  } catch (error) {
    console.error('[Troglodyte] Compression failed:', error);

    // Provide user feedback instead of silent failure
    status.setState({ 
      status: "error" as const, 
      text: `Compression failed: ${error instanceof Error ? error.message.substring(0, 50) : 'Unknown'}` 
    });

    // Keep original text on error (existing behavior)
  }

  return compressedText;
}
