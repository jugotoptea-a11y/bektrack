import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import { contractsBoundaries } from '../../eslint.boundaries.mjs';

export default [
  {
    ignores: ['node_modules/**', 'dist/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  contractsBoundaries,
];
