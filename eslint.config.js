const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/**', 'coverage/**'] },
  js.configs.recommended,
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
      // Stays off for tests and scripts without a globals block; the browser code below turns it on.
      'no-undef': 'off',
      'no-unused-vars': ['warn', { vars: 'local', args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    // Browser ES modules import what they use, so an undefined name is a real bug.
    // RC is the one intentional global: the progress bus published on window.
    files: ['assets/js/0*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, RC: 'readonly' },
    },
    rules: { 'no-undef': 'error' },
  },
  {
    // Standalone classic scripts that share nothing with the modules.
    files: ['assets/js/a11y.js', 'assets/js/sw-register.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: { ...globals.browser },
    },
    rules: { 'no-undef': 'error' },
  },
];
