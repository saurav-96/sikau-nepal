import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  {
    ignores: [
      '.next/**',
      'out/**',
      'build/**',
      'node_modules/**',
      '.demo-data/**',
      'dist-cards/**',
      'public/sw.js',
    ],
  },
  ...compat.extends('next/core-web-vitals').map((config) => ({
    ...config,
    files: config.files || ['**/*.{js,jsx,mjs,cjs}'],
  })),
  {
    files: ['**/*.{js,jsx,mjs,cjs}'],
    rules: {
      '@next/next/no-img-element': 'off',
    },
  },
];

export default eslintConfig;
