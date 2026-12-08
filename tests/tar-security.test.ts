import { expect, test } from 'bun:test';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);

test('all npm-locked tar copies use the patched version', async () => {
  const lock = JSON.parse(await readFile(new URL('../package-lock.json', import.meta.url), 'utf8'));
  const versions = Object.entries(lock.packages)
    .filter(([path]) => path.endsWith('/tar'))
    .map(([, entry]) => (entry as { version: string }).version);
  expect(versions.length).toBeGreaterThan(0);
  for (const version of versions) expect(version).toBe('8.1.5');
});

test('Capacitor extracts its bundled template using patched tar', async () => {
  const cliRequire = createRequire(require.resolve('@capacitor/cli/package.json'));
  expect(cliRequire('tar/package.json').version).toBe('8.1.5');
  const { extractTemplate } = cliRequire('./dist/util/template.js');
  const directory = await mkdtemp(join(tmpdir(), 'tar-security-'));
  try {
    await extractTemplate(cliRequire.resolve('./assets/ios-spm-template.tar.gz'), directory);
    const packageSwift = await readFile(join(directory, 'App/CapApp-SPM/Package.swift'), 'utf8');
    expect(packageSwift).toContain('import PackageDescription');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});