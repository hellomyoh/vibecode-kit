#!/usr/bin/env node
// Related checks with reusable pass records (procedures/validation.md).
// Checks are defined in <docs>/config.json:
//   "checks": [ { "id": "unit", "inputs": ["src/**", "tests/**"], "run": "npm test" } ]
// A check is *selected* when a file changed against origin/<shared_branch> matches its inputs.
// A passing run leaves a receipt keyed by a fingerprint of the command and the content of every file matching the inputs,
// so the same inputs are never checked twice — and a changed input (a sync that brought other PRs in, a fix) asks for the check again.
// A change of only the version value in a configured version file keeps the fingerprint.
// Receipts live under the git common dir (<common>/speckit/receipts/), shared by worktrees and never committed.
//
//   node <docs>/kit/tools/checks.mjs --list            selected checks and whether each has a passing receipt
//   node <docs>/kit/tools/checks.mjs --run [id…]       run the selected checks that lack a receipt (or the named ones, always) and record passes
//   node <docs>/kit/tools/checks.mjs --check [id…]     exit 0 only when every selected (or named) check has a passing receipt for the current inputs
//   options: --all (every configured check, whatever changed) · --base <ref> (compare against this instead of origin/<shared_branch>) · --json
// Exit codes: 0 ok · 1 a check failed or lacks a receipt · 2 cannot run (config, repository, unknown id).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TOOLS, loadConfig } from './config.mjs';
import { git, sharedRef, tryGit } from './gitstate.mjs';
import { withoutVersion } from './version.mjs';
import { globMatcher } from './specmap.mjs';

// Bump when a receipt's meaning changes. Ordinary edits to this file keep earlier receipts valid.
const FINGERPRINT = 1;
const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');

/** Files in the work tree that git knows or would add (tracked + untracked, not ignored), without deleted ones. */
export function workFiles(root) {
  const out = git(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']);
  return [...new Set(out.split('\0').filter(Boolean))].filter((f) => fs.existsSync(path.join(root, f))).sort();
}

/** Files changed against `base` (committed, staged, unstaged, untracked). null = unknown → every check is selected. */
export function changedFiles(root, base) {
  if (!base) return null;
  const mb = tryGit(root, ['merge-base', 'HEAD', base]);
  if (mb === null) return null;
  const diff = git(root, ['diff', '--name-only', '-z', mb.trim()]).split('\0').filter(Boolean);
  const untracked = git(root, ['ls-files', '-z', '--others', '--exclude-standard']).split('\0').filter(Boolean);
  return [...new Set([...diff, ...untracked])].sort();
}

/** Checks whose inputs match one of the changed files. `changed === null` selects all. */
export function selectChecks(checks, changed) {
  if (changed === null) return [...checks];
  return checks.filter((c) => { const ms = c.inputs.map(globMatcher); return changed.some((f) => ms.some((m) => m.test(f))); });
}

/** Fingerprint of a check: its command and the content of every work-tree file matching its inputs. */
export function fingerprint(root, check, { files = workFiles(root), versionFiles = [] } = {}) {
  const ms = check.inputs.map(globMatcher);
  const versionOf = new Map(versionFiles.map((v) => [v.path, v]));
  const h = crypto.createHash('sha256');
  h.update(`speckit-check ${FINGERPRINT}\0${check.id}\0${check.run}\0${check.cwd ?? ''}\0`);
  let count = 0;
  for (const f of files) {
    if (!ms.some((m) => m.test(f))) continue;
    let data = fs.readFileSync(path.join(root, f));
    if (versionOf.has(f)) data = Buffer.from(withoutVersion(versionOf.get(f), data.toString('utf8')), 'utf8');
    h.update(`${f}\0${sha(data)}\0`);
    count++;
  }
  return { value: h.digest('hex'), files: count };
}

export function receiptDir(root) {
  return path.resolve(root, git(root, ['rev-parse', '--git-common-dir']).trim(), 'speckit', 'receipts');
}
const receiptFile = (dir, check, fp) => path.join(dir, sha(check.id).slice(0, 16), `${fp}.json`);

export function hasReceipt(dir, check, fp) {
  try { const r = JSON.parse(fs.readFileSync(receiptFile(dir, check, fp), 'utf8')); return r.passed === true && r.fingerprint === fp && r.id === check.id; }
  catch { return false; }
}

function writeReceipt(dir, check, fp, extra) {
  const file = receiptFile(dir, check, fp);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ id: check.id, run: check.run, fingerprint: fp, passed: true, ...extra }, null, 2) + '\n');
}

/** State of each given check for the current inputs: { check, fingerprint, files, passed }. */
export function inspect(root, cfg, checks) {
  const dir = receiptDir(root); const files = workFiles(root);
  return checks.map((check) => {
    const fp = fingerprint(root, check, { files, versionFiles: cfg.version.files });
    return { check, fingerprint: fp.value, files: fp.files, passed: hasReceipt(dir, check, fp.value) };
  });
}

/**
 * Run checks and record the ones that pass. `exec(check)` returns the exit status (default: the shell command, output inherited).
 * A check whose inputs changed while it ran is not recorded — run it again from the final state.
 * Returns [{ id, ran, passed, reason }].
 */
export function runChecks(root, cfg, checks, { force = false, exec = null, log = console.log } = {}) {
  const dir = receiptDir(root);
  const results = [];
  for (const check of checks) {
    const before = fingerprint(root, check, { versionFiles: cfg.version.files });
    if (!force && hasReceipt(dir, check, before.value)) { results.push({ id: check.id, ran: false, passed: true, reason: '통과 기록 재사용' }); continue; }
    log(`▶ ${check.id}: ${check.run}`);
    const started = Date.now();
    const status = exec ? exec(check) : spawnSync(check.run, { cwd: path.join(root, check.cwd ?? ''), shell: true, stdio: 'inherit' }).status;
    if (status !== 0) { results.push({ id: check.id, ran: true, passed: false, reason: `exit ${status}` }); continue; }
    const after = fingerprint(root, check, { versionFiles: cfg.version.files });
    if (after.value !== before.value) { results.push({ id: check.id, ran: true, passed: false, reason: '검사 중에 입력 파일이 바뀜 — 마지막 상태에서 다시 실행한다' }); continue; }
    writeReceipt(dir, check, before.value, { at: new Date().toISOString(), head: (tryGit(root, ['rev-parse', 'HEAD']) ?? '').trim(), duration_ms: Date.now() - started, files: before.files });
    results.push({ id: check.id, ran: true, passed: true, reason: '통과 — 기록함' });
  }
  return results;
}

/** Checks selected for the current branch: changed against `base` (default origin/<shared_branch>), or every check with `all`. */
export function selectedFor(root, cfg, { all = false, base = null, ids = [] } = {}) {
  if (ids.length) {
    const unknown = ids.filter((id) => !cfg.checks.some((c) => c.id === id));
    if (unknown.length) throw new Error(`config.json checks에 없는 id: ${unknown.join(', ')}`);
    return cfg.checks.filter((c) => ids.includes(c.id));
  }
  if (all) return [...cfg.checks];
  return selectChecks(cfg.checks, changedFiles(root, base ?? sharedRef(root, cfg)));
}

function main(argv) {
  const args = argv.slice(2);
  const opt = { mode: null, all: false, base: null, json: false, ids: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--list' || a === '--run' || a === '--check') { if (opt.mode) { console.error('--list · --run · --check 중 하나만 쓴다'); return 2; } opt.mode = a.slice(2); }
    else if (a === '--all') opt.all = true;
    else if (a === '--json') opt.json = true;
    else if (a === '--base') { opt.base = args[++i]; if (!opt.base) { console.error('--base requires a ref'); return 2; } }
    else if (a.startsWith('--')) { console.error(`모르는 옵션: ${a}`); return 2; }
    else opt.ids.push(a);
  }
  if (!opt.mode) { console.error(`사용법: node ${TOOLS}/checks.mjs --list | --run [id…] | --check [id…]  [--all] [--base <ref>] [--json]`); return 2; }
  let root, cfg, selected;
  try {
    root = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
    cfg = loadConfig(root);
    selected = selectedFor(root, cfg, opt);
  } catch (e) { console.error(e.stderr?.toString().trim() || e.message); return 2; }
  if (!cfg.checks.length) { console.log('검사가 정의되지 않았다 (config.json checks) — 확인할 것이 없다.'); return 0; }

  if (opt.mode === 'run') {
    const results = runChecks(root, cfg, selected, { force: opt.ids.length > 0 });
    if (opt.json) console.log(JSON.stringify(results, null, 2));
    else {
      if (!results.length) console.log('선택된 검사 없음 — 바뀐 파일이 어떤 검사의 inputs에도 들지 않는다.');
      for (const r of results) console.log(`${r.passed ? '✓' : '✗'} ${r.id} — ${r.reason}`);
    }
    return results.every((r) => r.passed) ? 0 : 1;
  }
  const states = inspect(root, cfg, selected);
  const missing = states.filter((s) => !s.passed);
  if (opt.json) console.log(JSON.stringify(states.map((s) => ({ id: s.check.id, run: s.check.run, passed: s.passed, files: s.files, fingerprint: s.fingerprint })), null, 2));
  else {
    console.log(`선택된 검사 ${states.length}개 (전체 ${cfg.checks.length}개)${opt.all || opt.ids.length ? '' : ' — 바뀐 파일이 inputs에 드는 것만'}`);
    for (const s of states) console.log(`  ${s.passed ? '✓ 통과 기록 있음' : '✗ 통과 기록 없음'}  ${s.check.id} — ${s.check.run} (입력 파일 ${s.files}개)`);
    if (opt.mode === 'check' && missing.length) console.log(`다시 실행할 검사: node ${TOOLS}/checks.mjs --run ${missing.map((s) => s.check.id).join(' ')}`);
  }
  return opt.mode === 'check' && missing.length ? 1 : 0;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exitCode = main(process.argv);
