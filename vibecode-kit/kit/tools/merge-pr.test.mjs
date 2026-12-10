import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOCS as D, normalizeConfig } from './config.mjs';
import { argsFor, mergeWhenCurrent, nextVersion, stampVersion, titleWithVersion, touchesVersionedPaths } from './merge-pr.mjs';

test('version uses the higher of the shared branch and the latest release tag', () => {
  assert.equal(nextVersion('0.341.0', ['0.99.9', '0.340.99'], false), '0.341.1');
  assert.equal(nextVersion('0.341.0', ['0.341.1', '0.99.9'], true), '0.342.0');
  assert.equal(nextVersion('0.341.0', ['1.0.2', '2.0.0-rc'], false), '1.0.3');
  assert.throws(() => nextVersion('invalid', [], false), /Invalid shared-branch version/);
});

test('a PR raises the version when it changes files under bump_paths — empty bump_paths means anything outside the docs folder', () => {
  assert.equal(touchesVersionedPaths([`${D}/design/a.md`, `${D}/workitems/wi-1.md`], []), false, 'documents only → no version');
  assert.equal(touchesVersionedPaths([`${D}/design/a.md`, 'src/a.ts'], []), true);
  assert.equal(touchesVersionedPaths(['README.md'], []), true);
  assert.equal(touchesVersionedPaths(['README.md', 'tools/x.mjs'], ['src/', 'game/**']), false);
  assert.equal(touchesVersionedPaths(['game/data/a.json'], ['src/', 'game/**']), true);
  assert.equal(touchesVersionedPaths(['src/core/a.ts'], ['src/']), true);
});

test('stamping writes the same version into every configured file and keeps everything else', () => {
  const entries = normalizeConfig({ version: { files: [
    { path: 'VERSION' },
    { path: 'game/data/version.json', json: ['client', 'server'] },
    { path: 'game/project.godot', pattern: 'config/version="([^"]+)"' },
  ] } }).version.files;
  const json = '{\r\n  "client": "1.0.0",\r\n  "server": "1.0.0",\r\n  "protocol": 42,\r\n  "min_client": "0.9.0"\r\n}\r\n';
  const project = '[application]\r\nconfig/version="1.0.0"\r\nconfig/name="game"\r\n';
  const out = stampVersion(entries, new Map([['VERSION', '1.0.0\n'], ['game/data/version.json', json], ['game/project.godot', project]]), '1.0.1');
  assert.equal(out.get('VERSION'), '1.0.1\n');
  assert.deepEqual(JSON.parse(out.get('game/data/version.json')), { client: '1.0.1', server: '1.0.1', protocol: 42, min_client: '0.9.0' });
  assert.equal(out.get('game/data/version.json'), json.replace(/"1\.0\.0"/g, '"1.0.1"'), 'line endings and other keys untouched');
  assert.equal(out.get('game/project.godot'), project.replace('1.0.0', '1.0.1'));
  assert.throws(() => stampVersion(entries, new Map([['VERSION', '1.0.0\n'], ['game/data/version.json', json]]), '1.0.1'), /project\.godot/);
  assert.deepEqual([...stampVersion([], new Map(), '1.0.1')], [], 'no version file configured → nothing to stamp');
});

test('the PR title carries the version once', () => {
  assert.equal(titleWithVersion('feat: 새 기능', '0.3.0'), 'feat: 새 기능 (v0.3.0)');
  assert.equal(titleWithVersion('feat: 새 기능 (v0.2.9)', '0.3.0'), 'feat: 새 기능 (v0.3.0)');
  assert.equal(titleWithVersion('docs: 문서만', null), 'docs: 문서만');
});

test('arguments: a PR number, --no-run, repeatable --together', () => {
  assert.deepEqual(argsFor(['12']), { number: 12, run: true, together: [] });
  assert.deepEqual(argsFor(['12', '--no-run', '--together', '#9', '--together', '10']), { number: 12, run: false, together: [9, 10] });
  assert.throws(() => argsFor([]), /Usage/);
  assert.throws(() => argsFor(['12', '--gut', 'x']), /Usage/);
  assert.throws(() => argsFor(['12', '--together']), /Usage/);
});

test('a moved shared branch or a newer release tag triggers preparation again before merging', () => {
  const before = { base: 'old', tags: [] };
  const after = { base: 'new', tags: [] };
  const tagged = { base: 'new', tags: ['1.0.2'] };
  const states = [before, after, after, tagged, tagged, tagged];
  const prepared = [], merged = [];
  const sha = mergeWhenCurrent({
    remoteState: () => states.shift(),
    prepare(state) {
      const current = '1.0.0', feature = false;
      const version = nextVersion(current, state.tags, feature);
      prepared.push([state.base, version]);
      return { current, feature, version, head: state.base + '-' + version };
    },
    merge(head) { merged.push(head); return 'merge-commit'; }
  });
  assert.equal(sha, 'merge-commit');
  assert.deepEqual(prepared, [['old', '1.0.1'], ['new', '1.0.1'], ['new', '1.0.3']]);
  assert.deepEqual(merged, ['new-1.0.3']);
});

test('validation failures and a moved PR head are never retried as merges', () => {
  const state = { base: 'stable', tags: [] };
  let attempts = 0;
  const ops = {
    remoteState: () => state,
    prepare: () => { throw new Error('check failed'); },
    merge: () => { attempts++; throw new Error('head changed'); },
    mergedCommit: () => null
  };
  assert.throws(() => mergeWhenCurrent(ops), /check failed/);
  assert.equal(attempts, 0);
  ops.prepare = () => ({ head: 'validated', version: null });
  assert.throws(() => mergeWhenCurrent(ops), /head changed/);
  assert.equal(attempts, 1);
});

test('a lost merge response reports the already merged result', () => {
  const state = { base: 'stable', tags: [] };
  assert.equal(mergeWhenCurrent({
    remoteState: () => state,
    prepare: () => ({ head: 'validated', version: null }),
    merge: () => { throw new Error('network loss'); },
    mergedCommit: () => 'confirmed'
  }), 'confirmed');
});

test('a second invocation for the same PR cannot enter merge preparation', async () => {
  const { withMergeLock } = await import('./merge-lock.mjs');
  const fs = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  const root = fs.mkdtempSync(join(tmpdir(), 'merge-lock-'));
  try {
    execFileSync('git', ['init', '-q', root]);
    let entered = 0;
    withMergeLock(root, 1025, () => {
      entered++;
      assert.equal(withMergeLock(root, 1025, () => entered++).busy, true);
      assert.match(execFileSync('git', ['for-each-ref', '--format=%(refname)'], { cwd: root, encoding: 'utf8' }), /^refs\/speckit\/merging\/1025$/m);
    });
    assert.equal(entered, 1);
    assert.equal(withMergeLock(root, 1025, () => 'done').value, 'done');
    assert.equal(execFileSync('git', ['for-each-ref', 'refs/speckit'], { cwd: root, encoding: 'utf8' }).trim(), '', 'the lock is released');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
