import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import { mobileBoundaries } from '../../eslint.boundaries.mjs';

export default [
  {
    ignores: ['node_modules/**', '.expo/**', 'dist/**', 'metro.config.js'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  mobileBoundaries,
];
