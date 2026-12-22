import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { getServerVersion } from '../src/version.js';

const here = dirname(fileURLToPath(import.meta.url));
const pkgVersion = (
  JSON.parse(readFileSync(join(here, '../package.json'), 'utf8')) as { version: string }
).version;

describe('smoke', () => {
  it('runs', () => { expect(1 + 1).toBe(2); });

  it('MCP server version matches package.json (SSOT)', () => {
    expect(pkgVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(getServerVersion()).toBe(pkgVersion);
  });

  // A99 (docs/10, MEASURED 2026-12-23): a bare `tsc` in mcp-server/ replaced the committed dist/index.js bundle
  // (1,155,771 bytes) with its own 2,032-byte output, and exited 0. esbuild makes dist/; tsc only checks types.
  it('tsc never writes into dist/', () => {
    const { compilerOptions } = JSON.parse(readFileSync(join(here, '../tsconfig.json'), 'utf8')) as { compilerOptions: Record<string, unknown> };
    expect(compilerOptions.noEmit).toBe(true);
    expect(compilerOptions.outDir).toBeUndefined();
  });
});
