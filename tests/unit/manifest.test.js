import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../../', import.meta.url);

test('manifesto da extensão é MV3 e referencia arquivos existentes', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['sidePanel']);
  for (const file of [manifest.side_panel.default_path, manifest.background.service_worker]) {
    assert.ok(existsSync(new URL(file, root)), file);
  }
});
