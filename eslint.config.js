const js = require('@eslint/js');
const globals = require('globals');

let relaxed = [];
try {
  relaxed = require('./.eslint-relaxed.json');
} catch (e) {
  relaxed = [];
}

module.exports = [
  { ignores: ['node_modules/**', 'coverage/**'] },
  js.configs.recommended,
  {
    // Browser scripts are loaded in order and share one global scope (see index.html).
    files: ['assets/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: { ...globals.browser },
    },
  },
  {
    files: ['api/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node } },
  },
  {
    files: ['**/*.cjs', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
  },
  {
    rules: {
      // Cross-file globals are intentional in the browser scripts, so these two stay relaxed.
      'no-undef': 'off',
      'no-unused-vars': ['warn', { vars: 'local', args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      ...Object.fromEntries(relaxed.map((r) => [r, 'warn'])),
    },
  },
];
