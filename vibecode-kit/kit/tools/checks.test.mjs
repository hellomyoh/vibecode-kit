import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { changedFiles, fingerprint, inspect, receiptDir, runChecks, selectChecks, selectedFor } from './checks.mjs';
import { DOCS as D, loadConfig } from './config.mjs';
import { makeRepo } from './fixture-repo.mjs';

const CONFIG = {
  version: { files: [{ path: 'package.json', json: 'version' }] },
  checks: [
    { id: 'unit', inputs: ['src/**', 'package.json'], run: 'node --version' },
    { id: 'server', inputs: ['server/**'], run: 'node --version' },
  ],
};

function repo() {
  const r = makeRepo();
  r.write(`${D}/config.json`, JSON.stringify(CONFIG, null, 2));
  r.write('package.json', '{\n  "name": "app",\n  "version": "0.1.0"\n}\n');
  r.write('src/a.js', 'export const a = 1;\n');
  r.write('server/main.js', 'export const s = 1;\n');
  r.write('.gitignore', 'node_modules/\n');
  r.commit('chore: start'); r.git('push', '-q', '-u', 'origin', 'develop');
  r.git('switch', '-q', '-c', 'feat/wi-20261201-x');
  return r;
}

test('checks are selected by the files changed against the shared branch', () => {
  const r = repo();
  try {
    const cfg = loadConfig(r.root);
    assert.deepEqual(changedFiles(r.root, 'origin/develop'), []);
    assert.deepEqual(selectedFor(r.root, cfg), []);
    r.write('src/a.js', 'export const a = 2;\n');            // unstaged
    r.write('src/new.js', 'export const n = 1;\n');          // untracked
    assert.deepEqual(changedFiles(r.root, 'origin/develop'), ['src/a.js', 'src/new.js']);
    assert.deepEqual(selectedFor(r.root, cfg).map((c) => c.id), ['unit']);
    r.commit('feat: change');
    assert.deepEqual(selectedFor(r.root, cfg).map((c) => c.id), ['unit'], 'committed changes count the same');
    assert.deepEqual(selectedFor(r.root, cfg, { all: true }).map((c) => c.id), ['unit', 'server']);
    assert.deepEqual(selectedFor(r.root, cfg, { ids: ['server'] }).map((c) => c.id), ['server']);
    assert.throws(() => selectedFor(r.root, cfg, { ids: ['nope'] }), /nope/);
    assert.deepEqual(selectChecks(cfg.checks, null).length, 2, 'unknown base → every check');
    assert.deepEqual(selectChecks(cfg.checks, [`${D}/design/a.md`]), [], 'documents alone select no code check');
  } finally { r.done(); }
});

test('a pass leaves a receipt for the current inputs; the same inputs are not run again; a changed input asks again', () => {
  const r = repo();
  try {
    const cfg = loadConfig(r.root);
    const unit = cfg.checks.filter((c) => c.id === 'unit');
    let runs = 0;
    const exec = () => { runs++; return 0; };
    assert.equal(inspect(r.root, cfg, unit)[0].passed, false);
    assert.deepEqual(runChecks(r.root, cfg, unit, { exec, log: () => {} }).map((x) => [x.ran, x.passed]), [[true, true]]);
    assert.equal(inspect(r.root, cfg, unit)[0].passed, true);
    assert.deepEqual(runChecks(r.root, cfg, unit, { exec, log: () => {} }).map((x) => [x.ran, x.passed]), [[false, true]], 'reused');
    assert.equal(runs, 1);
    assert.equal(runChecks(r.root, cfg, unit, { exec, force: true, log: () => {} })[0].ran, true, 'a named check always runs');

    // receipts live under the git dir, never in the work tree
    assert.ok(receiptDir(r.root).replace(/\\/g, '/').includes('/.git/speckit/receipts'));
    assert.equal(r.git('status', '--porcelain'), '');

    // a version-only change keeps the fingerprint; a real change of the same file does not
    const before = fingerprint(r.root, unit[0], { versionFiles: cfg.version.files }).value;
    r.write('package.json', '{\n  "name": "app",\n  "version": "0.2.0"\n}\n');
    assert.equal(fingerprint(r.root, unit[0], { versionFiles: cfg.version.files }).value, before);
    assert.equal(inspect(r.root, cfg, unit)[0].passed, true);
    r.write('package.json', '{\n  "name": "app2",\n  "version": "0.2.0"\n}\n');
    assert.notEqual(fingerprint(r.root, unit[0], { versionFiles: cfg.version.files }).value, before);
    assert.equal(inspect(r.root, cfg, unit)[0].passed, false);

    // files outside the inputs do not matter
    r.write('package.json', '{\n  "name": "app",\n  "version": "0.2.0"\n}\n');
    r.write('server/main.js', 'export const s = 2;\n');
    assert.equal(inspect(r.root, cfg, unit)[0].passed, true);
  } finally { r.done(); }
});

test('a failing check, or one whose inputs changed while it ran, leaves no receipt', () => {
  const r = repo();
  try {
    const cfg = loadConfig(r.root);
    const unit = cfg.checks.filter((c) => c.id === 'unit');
    assert.deepEqual(runChecks(r.root, cfg, unit, { exec: () => 1, log: () => {} }).map((x) => x.passed), [false]);
    assert.equal(inspect(r.root, cfg, unit)[0].passed, false);
    const moving = runChecks(r.root, cfg, unit, { exec: () => { fs.writeFileSync(path.join(r.root, 'src/a.js'), 'changed by the check\n'); return 0; }, log: () => {} });
    assert.equal(moving[0].passed, false); assert.match(moving[0].reason, /입력 파일이 바뀜/);
    assert.equal(inspect(r.root, cfg, unit)[0].passed, false);
  } finally { r.done(); }
});

test('the configured command really runs through the shell', () => {
  const r = repo();
  try {
    const cfg = loadConfig(r.root);
    const res = runChecks(r.root, cfg, cfg.checks.filter((c) => c.id === 'server'), { log: () => {} });
    assert.deepEqual(res.map((x) => [x.id, x.ran, x.passed]), [['server', true, true]]);
    const bad = { ...cfg, checks: [{ id: 'bad', inputs: ['src/**'], run: 'node -e "process.exit(3)"' }] };
    assert.deepEqual(runChecks(r.root, bad, bad.checks, { log: () => {} }).map((x) => [x.passed, x.reason]), [[false, 'exit 3']]);
  } finally { r.done(); }
});
