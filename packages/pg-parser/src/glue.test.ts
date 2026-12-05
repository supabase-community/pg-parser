/// <reference path="../test/types/raw.d.ts" />

import { describe, expect, it } from 'vitest';

import glue15 from '../wasm/15/pg-parser.js?raw';
import glue16 from '../wasm/16/pg-parser.js?raw';
import glue17 from '../wasm/17/pg-parser.js?raw';

describe.each([
  [15, glue15],
  [16, glue16],
  [17, glue17],
])('Emscripten glue (v%i)', (_version, glue) => {
  it('hides the Node.js module import from bundlers', () => {
    // The build patches this import so browser bundles don't try to resolve it.
    expect(glue).toMatch(
      /await import\(\/\* webpackIgnore: true \*\/ ["']node:module["']\)/,
    );
    expect(glue).not.toMatch(/await import\(["'](node:)?module["']\)/);
  });
});
