import tseslint from 'typescript-eslint';

// The previous config imported '@eslint/js' (not installed) and referenced
// 'tseslint.configs.immutableTypeChecked1' (does not exist in typescript-eslint),
// so eslint could not load it at all. typescript-eslint bundles the recommended
// JS config as 'eslintRecommended'; the valid type-checked tier is 'strictTypeChecked'.
// Type information only exists for files covered by tsconfig.json (src/**/*.ts),
// so type-aware rules are disabled for the compiled dist/ output and the .cjs/.mjs
// scripts (official 'disableTypeChecked' pattern). .lmstudio/ holds dev-server
// helpers that are not part of the plugin build and are not in tsconfig.json.
export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'release/**', '.lmstudio/**'] },
  tseslint.configs.eslintRecommended,
  ...tseslint.configs.strictTypeChecked,
  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: tseslint.config.parser,
      parserOptions: {
        project: ['./tsconfig.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['**/*.js', '**/*.cjs', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'warn',
      '@typescript-eslint/no-explicit-any': 'error',
      // Numbers in template literals are fine (log messages, counters).
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // SDK hooks (preprocess/main) must stay async per the plugin contract.
      '@typescript-eslint/require-await': 'warn',
      // Defensive ?? guards against runtime shapes the SDK types don't capture
      // (e.g. pluginConfig.get() returning undefined for unset values).
      '@typescript-eslint/no-unnecessary-condition': 'warn',
    },
  },
  {
    // CommonJS build/install scripts intentionally use require().
    files: ['scripts/**/*.cjs', '**/*.cjs'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
);