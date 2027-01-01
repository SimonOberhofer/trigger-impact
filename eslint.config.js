// What a build does not notice: names that do not exist, values nobody uses, keys that are there twice. How it looks is a matter for prettier.
import globals from 'globals';

const filled = { DEV: 'readonly', BUILD: 'readonly', RELEASE: 'readonly', SITE: 'readonly', REPO: 'readonly' }, // by build.mjs
  rules = {
    'no-undef': 'error',
    'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' }],
    'no-dupe-keys': 'error',
    'no-dupe-class-members': 'error',
    'no-dupe-else-if': 'error',
    'no-duplicate-case': 'error',
    'no-const-assign': 'error',
    'no-import-assign': 'error',
    'no-unreachable': 'error',
    'no-self-assign': 'error',
    'no-self-compare': 'error',
    'no-unsafe-negation': 'error',
    'no-unsafe-optional-chaining': 'error',
    'no-sparse-arrays': 'error',
    'no-loss-of-precision': 'error',
    'use-isnan': 'error',
    'valid-typeof': 'error'
  };
// not for tests: they run half in node and half in the page
export default [
  { ignores: ['dist/', 'node_modules/', '**/*.bake.js', 'src/weapons/grips.js', 'test/'] },
  { files: ['src/**/*.js'], languageOptions: { globals: { ...globals.browser, ...filled } }, rules },
  { files: ['*.mjs', '*.js'], languageOptions: { globals: { ...globals.node, ...globals.browser } }, rules }
];
