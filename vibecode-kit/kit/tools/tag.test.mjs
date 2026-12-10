import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DOCS as D } from './config.mjs';
import { makeRepo } from './fixture-repo.mjs';
import { fastTagMessage, inspectTag, main, publishTag } from './tag.mjs';

const VERSION_CONFIG = { version: { files: [{ path: 'VERSION' }, { path: 'package.json', json: 'version' }, { path: 'app/project.cfg', pattern: 'config/version="([^"]+)"' }] } };
const writeVersion = (r, v) => {
  r.write('VERSION', `${v}\n`);
  r.write('package.json', `{\n  "name": "app",\n  "version": "${v}"\n}\n`);
  r.write('app/project.cfg', `config/name="app"\nconfig/version="${v}"\n`);
};

test('tag preview/publish needs no PR API or changelog commit, is idempotent, and rejects drift', () => {
  const r = makeRepo();
  try {
    r.write(`${D}/config.json`, JSON.stringify(VERSION_CONFIG));
    writeVersion(r, '1.2.2'); r.commit('chore: start'); r.git('push', '-q', '-u', 'origin', 'develop');
    r.git('tag', '-a', 'v1.2.2', '-m', 'v1.2.2'); r.git('push', '-q', 'origin', 'v1.2.2');
    r.git('switch', '-q', '-c', 'fix/wi-20261201-tested');
    r.write('src/a.js', 'export const a = 1;\n'); writeVersion(r, '1.2.3'); r.commit('fix: tested change');
    const target = r.mergePr('fix/wi-20261201-tested', 7, 'fix: 검증된 변경 (v1.2.3)');

    const preview = publishTag(r.root, 'v1.2.3', { fetch: false });
    assert.equal(preview.published, false); assert.equal(preview.target, target); assert.equal(preview.previous, 'v1.2.2');
    assert.match(preview.text, /^v1\.2\.3\n/); assert.match(preview.text, /- fix: 검증된 변경 \(v1\.2\.3\) \(#7\)/);
    assert.match(preview.text, /검사를 다시 실행하지 않는다/);
    assert.equal(r.git('tag', '--list'), 'v1.2.2', 'a preview creates nothing');
    assert.equal(fs.existsSync(path.join(r.root, 'CHANGELOG.md')), false);

    const published = publishTag(r.root, 'v1.2.3', { publish: true });
    assert.equal(published.target, target); assert.equal(r.git('rev-parse', 'v1.2.3^{commit}'), target);
    assert.equal(r.git('cat-file', '-t', 'v1.2.3'), 'tag', 'annotated');
    assert.match(r.git('ls-remote', '--tags', 'origin'), /refs\/tags\/v1\.2\.3/);
    assert.equal(publishTag(r.root, 'v1.2.3', { publish: true }).existing, true, 'same commit again = nothing to do');

    writeVersion(r, '1.2.4'); r.commit('new version');
    assert.throws(() => inspectTag(r.root, 'v1.2.3', { at: 'HEAD' }), /never overwrite/);
    assert.throws(() => fastTagMessage(r.root, 'v1.2.5', { at: 'HEAD' }), /must match/);
    r.write('VERSION', '1.2.9\n'); r.commit('version files disagree');
    assert.throws(() => fastTagMessage(r.root, 'v1.2.4', { at: 'HEAD' }), /must match/);
    assert.equal(r.git('rev-parse', 'v1.2.3^{commit}'), target);
    assert.equal(r.git('status', '--porcelain'), '');
  } finally { r.done(); }
});

test('without configured version files any vX.Y.Z tag fits the target; the name is still checked', () => {
  const r = makeRepo();
  try {
    r.write('a.txt', 'a\n'); r.commit('feat: first'); r.git('push', '-q', '-u', 'origin', 'develop');
    const res = fastTagMessage(r.root, 'v0.1.0');
    assert.equal(res.previous, null); assert.match(res.text, /- feat: first/);
    assert.throws(() => inspectTag(r.root, '0.1.0'), /vX\.Y\.Z/);
    assert.throws(() => inspectTag(r.root, 'v0.1'), /vX\.Y\.Z/);
  } finally { r.done(); }
});

test('options that need a value fail before anything is fetched or tagged', () => {
  for (const option of ['--at', '--base', '--out']) assert.throws(() => main(['v1.2.3', option]), /requires a value/);
  assert.throws(() => main(['v1.2.3', '--deploy-profile', 'x']), /Unknown option/);
});
