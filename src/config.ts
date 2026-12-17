import { createConfigSchematics } from "@lmstudio/sdk";

/**
 * Configuration schema for the Troglodyte plugin.
 * Defines UI settings that users can customize in LM Studio.
 */
export const configSchematics = createConfigSchematics()
  // Core compression settings
  .field(
    "compressionLevel",
    "select",
    {
      displayName: "Compression Level",
      hint: "How aggressively to compress prompts. Gentle and Balanced strip only filler words and discourse markers, so your questions and meaning survive intact. Aggressive also strips grammar words and common verbs for maximum token savings — opt in only if you trust the compression.",
      options: [
        { value: "gentle", displayName: "Gentle (polite filler words only)" },
        { value: "balanced", displayName: "Balanced (fillers + discourse markers, meaning-safe)" },
        { value: "aggressive", displayName: "Aggressive (max savings, also strips grammar words)" },
      ],
    },
    "balanced",
  )
  // Smart Mode (NEW)
  .field(
    "smartMode",
    "boolean",
    {
      displayName: "Smart Mode (Context-Aware)",
      hint: "Automatically detects if the prompt is technical or conversational and adjusts compression rules accordingly.",
    },
    true,
  )
  // Protection options
  .field(
    "protectUrls",
    "boolean",
    {
      displayName: "Protect URLs & Links",
      hint: "Preserve URLs and web links intact during compression.",
    },
    true,
  )
  .field(
    "protectNumbers",
    "boolean",
    {
      displayName: "Protect Version Numbers & IDs",
      hint: "Keep version numbers (v1.0.0), issue references (#1234), and UUIDs intact.",
    },
    true,
  )
  .field(
    "protectHeaders",
    "boolean",
    {
      displayName: "Protect Markdown Headers",
      hint: "Preserve # Header structure in markdown documents.",
    },
    true,
  )
  .field(
    "protectFilePaths",
    "boolean",
    {
      displayName: "Protect File Paths",
      hint: "Keep file paths intact (prevents 'Source' → 'src' corruption).",
    },
    true,
  )
  // NEW: Protect Structured Data
  .field(
    "protectJsonXml",
    "boolean",
    {
      displayName: "Protect JSON/XML Structures",
      hint: "Preserve structured data formats like JSON and XML from being mangled.",
    },
    true,
  )
  // Language settings
  .field(
    "languageMode",
    "select",
    {
      displayName: "Language Mode",
      hint: "Select the language for compression or enable auto-detection. Currently supports English and German only.",
      options: [
        { value: "auto", displayName: "🔍 Auto-Detect (EN/DE)" },
        { value: "en", displayName: "🇬🇧 English" },
        { value: "de", displayName: "🇩🇪 German" },
      ],
    },
    "auto",
  )
  // Display options
  .field(
    "showStats",
    "boolean",
    {
      displayName: "Show Statistics in Console",
      hint: "Display compression statistics after each message.",
    },
    true,
  )
  .field(
    "exactTokenStats",
    "boolean",
    {
      displayName: "Exact Token Stats (Model Tokenizer)",
      hint: "Measure savings with the loaded model's real tokenizer for precise token counts. Adds a small per-message cost; disable for zero overhead (falls back to character-based savings).",
    },
    true,
  )
  .build();
