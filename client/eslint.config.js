import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
    { ignores: ['dist', 'dist-server'] },
    js.configs.recommended,
    {
        files: ['**/*.{js,jsx}'],
        languageOptions: {
            globals: { ...globals.browser, ...globals.vitest },
            parserOptions: { ecmaFeatures: { jsx: true } },
        },
        plugins: { 'react-hooks': reactHooks },
        rules: {
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn',
            'no-empty': ['error', { allowEmptyCatch: true }],
        },
    },
    {
        files: ['*.config.js', 'ssr/**', 'api/**'],
        languageOptions: { globals: globals.node },
    },
];
