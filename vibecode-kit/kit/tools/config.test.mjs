import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BRANCH_KINDS, CONFIG_FILE, DEFAULTS, DOCS, DOCS_ABS, KIND_BRANCH_RE, TOOLS, TOOLS_ABS, WORK_BRANCH_RE, loadConfig, normalizeConfig } from './config.mjs';
import { nextVersion, readVersion, readVersions, withoutVersion, writeVersion } from './version.mjs';

function rootWith(config) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-config-'));
  fs.mkdirSync(path.join(root, DOCS));
  if (config !== undefined) fs.writeFileSync(path.join(root, DOCS, 'config.json'), typeof config === 'string' ? config : JSON.stringify(config));
  return root;
}

test('the docs folder comes from where the tools are — no folder name in code', () => {
  assert.equal(path.basename(path.dirname(TOOLS_ABS)), 'kit', 'this test runs from <docs>/kit/tools');
  assert.equal(DOCS, path.basename(DOCS_ABS));
  assert.equal(DOCS_ABS, path.dirname(path.dirname(TOOLS_ABS)));
  assert.equal(TOOLS, `${DOCS}/kit/tools`);
  assert.equal(CONFIG_FILE, `${DOCS}/config.json`);
});

test('a missing config means defaults; every key is optional', () => {
  const cfg = loadConfig(rootWith());
  assert.deepEqual(cfg, { ...DEFAULTS, always_load: { files: ['AGENTS.md', 'CLAUDE.md'], budget_chars: 10000 }, version: { files: [], bump_paths: [] }, checks: [], sync: { json_line_files: [] } });
  assert.equal(cfg.shared_branch, 'develop'); assert.equal(cfg.release_branch, 'main'); assert.equal(cfg.merge_admin, '');
  const partial = loadConfig(rootWith({ shared_branch: 'main', merge_admin: 'alice', always_load: { budget_chars: 8000 } }));
  assert.equal(partial.shared_branch, 'main'); assert.equal(partial.release_branch, 'main'); assert.equal(partial.merge_admin, 'alice');
  assert.deepEqual(partial.always_load, { files: ['AGENTS.md', 'CLAUDE.md'], budget_chars: 8000 });
});

test('the full config is read as written', () => {
  const cfg = loadConfig(rootWith({
    shared_branch: 'develop', release_branch: 'main', merge_admin: 'alice',
    always_load: { files: ['AGENTS.md'], budget_chars: 9000 },
    version: { files: [{ path: 'VERSION' }, { path: 'package.json', json: 'version' }, { path: 'game/data/version.json', json: ['client', 'server'] }, { path: 'game/project.godot', pattern: 'config/version="([^"]+)"' }, 'OTHER_VERSION'], bump_paths: ['src/', 'game/**'] },
    checks: [{ id: 'unit', inputs: ['src/**', 'tests/**'], run: 'npm test' }, { id: 'server', inputs: 'server/**', run: 'gradle test', cwd: 'server' }],
    sync: { json_line_files: ['data/params.json'] },
  }));
  assert.deepEqual(cfg.version.files, [{ path: 'VERSION' }, { path: 'package.json', json: ['version'] }, { path: 'game/data/version.json', json: ['client', 'server'] }, { path: 'game/project.godot', pattern: 'config/version="([^"]+)"' }, { path: 'OTHER_VERSION' }]);
  assert.deepEqual(cfg.version.bump_paths, ['src/', 'game/**']);
  assert.deepEqual(cfg.checks, [{ id: 'unit', inputs: ['src/**', 'tests/**'], run: 'npm test' }, { id: 'server', inputs: ['server/**'], run: 'gradle test', cwd: 'server' }]);
  assert.deepEqual(cfg.sync.json_line_files, ['data/params.json']);
});

test('a broken config stops the tool with the file name instead of running on defaults', () => {
  assert.throws(() => loadConfig(rootWith('{ not json')), new RegExp(`${DOCS}/config\\.json`));
  assert.throws(() => normalizeConfig({ shared_branch: '--force' }), /shared_branch/);
  assert.throws(() => normalizeConfig({ always_load: { budget_chars: 0 } }), /budget_chars/);
  assert.throws(() => normalizeConfig({ version: { files: [{ json: 'version' }] } }), /path/);
  assert.throws(() => normalizeConfig({ version: { files: [{ path: 'a', pattern: 'no group' }] } }), /묶음/);
  assert.throws(() => normalizeConfig({ version: { files: [{ path: 'a', pattern: '(a)(b)' }] } }), /묶음/);
  assert.throws(() => normalizeConfig({ version: { files: [{ path: 'a', json: 'v', pattern: '(v)' }] } }), /하나만/);
  assert.throws(() => normalizeConfig({ checks: [{ id: 'a', inputs: ['x'], run: 'x' }, { id: 'a', inputs: ['x'], run: 'x' }] }), /중복/);
  assert.throws(() => normalizeConfig({ checks: [{ id: 'a', inputs: [], run: 'x' }] }), /inputs/);
  assert.throws(() => normalizeConfig({ checks: [{ id: 'a', inputs: ['x'], run: 'x', cwd: '../out' }] }), /cwd/);
});

test('work branch names: <kind>/<wi-id> with the fixed kinds', () => {
  assert.deepEqual(BRANCH_KINDS, ['feat', 'fix', 'tune', 'docs', 'chore', 'refactor', 'perf', 'test']);
  for (const k of BRANCH_KINDS) assert.equal(WORK_BRANCH_RE.exec(`${k}/wi-20261204-some-work`)?.[2], 'wi-20261204-some-work', k);
  assert.equal(WORK_BRANCH_RE.exec('experiment/wi-20261204-x'), null);
  assert.equal(WORK_BRANCH_RE.exec('feat/typo-fix'), null, 'a simple change has no work item');
  assert.ok(KIND_BRANCH_RE.test('docs/typo-fix'));
  assert.ok(!KIND_BRANCH_RE.test('develop'));
});

// ───────────────────────────── version files ─────────────────────────────

test('version file kinds: whole file, JSON keys, regex group — writing changes only the version value', () => {
  const plain = { path: 'VERSION' };
  assert.equal(readVersion(plain, '1.2.3\n'), '1.2.3');
  assert.equal(writeVersion(plain, '1.2.3\r\n', '1.3.0'), '1.3.0\r\n');
  assert.equal(writeVersion(plain, '1.2.3', '1.3.0'), '1.3.0\n');

  const pkg = { path: 'package.json', json: ['version'] };
  const text = '{\r\n  "name": "app",\r\n  "version": "1.2.3",\r\n  "engines": { "version": "keep" },\r\n  "deps": [{ "version": "9.9.9" }],\r\n  "n": 1.0\r\n}\r\n';
  assert.equal(readVersion(pkg, text), '1.2.3');
  assert.equal(writeVersion(pkg, text, '1.2.4'), text.replace('"version": "1.2.3"', '"version": "1.2.4"'), 'nested and array "version" keys, CRLF and number formatting are untouched');

  const multi = { path: 'version.json', json: ['client', 'server', 'meta.build'] };
  const mtext = '{ "client": "2.0.0", "server": "2.0.0", "protocol": 42, "meta": { "build": "2.0.0", "min_client": "1.9.0" } }';
  assert.equal(readVersion(multi, mtext), '2.0.0');
  assert.deepEqual(JSON.parse(writeVersion(multi, mtext, '2.0.1')), { client: '2.0.1', server: '2.0.1', protocol: 42, meta: { build: '2.0.1', min_client: '1.9.0' } });
  assert.throws(() => readVersion(multi, mtext.replace('"server": "2.0.0"', '"server": "2.0.9"')), /서로 다르다/);
  assert.equal(readVersion(multi, '{ "client": "2.0.0" }'), null, 'a missing key means the file holds no version');
  assert.throws(() => writeVersion(multi, '{ "client": "2.0.0" }', '2.0.1'), /버전 키가 없다/);

  const godot = { path: 'game/project.godot', pattern: 'config/version="([^"]+)"' };
  const gtext = '[application]\r\nconfig/name="game"\r\nconfig/version="1.0.0"\r\nconfig/other="1.0.0"\r\n';
  assert.equal(readVersion(godot, gtext), '1.0.0');
  assert.equal(writeVersion(godot, gtext, '1.0.1'), gtext.replace('config/version="1.0.0"', 'config/version="1.0.1"'));
  assert.throws(() => writeVersion(godot, 'nothing here', '1.0.1'), /pattern/);
  assert.throws(() => writeVersion(plain, '1.0.0', 'v1'), /Invalid version/);
});

test('all version files must agree; a version-only change leaves a normalized text unchanged', () => {
  const entries = [{ path: 'VERSION' }, { path: 'package.json', json: ['version'] }];
  const files = { VERSION: '0.4.1\n', 'package.json': '{"version": "0.4.1"}' };
  assert.equal(readVersions(entries, (p) => files[p] ?? null), '0.4.1');
  assert.equal(readVersions([], () => null), null, 'no version file configured = no version');
  assert.throws(() => readVersions(entries, (p) => (p === 'VERSION' ? '0.4.2\n' : files[p])), /서로 다르다/);
  assert.throws(() => readVersions(entries, (p) => (p === 'VERSION' ? null : files[p])), /VERSION/);
  const pkg = entries[1];
  assert.equal(withoutVersion(pkg, '{"version": "0.4.1", "dep": 1}'), withoutVersion(pkg, '{"version": "0.5.0", "dep": 1}'));
  assert.notEqual(withoutVersion(pkg, '{"version": "0.4.1", "dep": 1}'), withoutVersion(pkg, '{"version": "0.4.1", "dep": 2}'));
});

test('next version: the higher of the shared branch and the latest tag — feat raises MINOR, anything else PATCH, MAJOR never', () => {
  assert.equal(nextVersion('0.341.0', ['0.99.9', '0.340.99'], false), '0.341.1');
  assert.equal(nextVersion('0.341.0', ['0.341.1', '0.99.9'], true), '0.342.0');
  assert.equal(nextVersion('0.341.0', ['1.0.2', '2.0.0-rc'], false), '1.0.3');
  assert.equal(nextVersion('0.9.9', [], true), '0.10.0');
  assert.throws(() => nextVersion('invalid', [], false), /Invalid shared-branch version/);
});
