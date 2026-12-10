#!/usr/bin/env node
// Fast, immutable version tag (procedures/tag.md). Only on the user's explicit tag instruction — merging never tags.
// No tests, PR APIs, changelog commit or historical re-audit: the PRs were checked when they merged.
//
//   node <docs>/kit/tools/tag.mjs vX.Y.Z                 preview: target commit and the tag message (creates nothing)
//   node <docs>/kit/tools/tag.mjs vX.Y.Z --push          create the annotated tag and push it
//   options: --at <commit> (default origin/<shared_branch>) · --base <branch> · --out <file> (write the message) · --no-fetch
//
// Checks: the tag is vX.Y.Z · an existing tag is never moved (same commit = nothing to do) · when config.json version.files is set,
// every version file at the target commit holds exactly this version.
// Message: the version, the target commit, and what merged since the previous tag (first-parent `Merge pull request #N` + its title).
// Exit codes: 0 · 1 refused (version mismatch, tag exists elsewhere, bad option).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TOOLS, loadConfig } from './config.mjs';
import { readVersions } from './version.mjs';

const git = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const optional = (root, ...args) => { try { return git(root, ...args); } catch { return null; } };
const resolve = (root, ref) => git(root, 'rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`);

export function inspectTag(root, tag, { at, base } = {}) {
  const cfg = loadConfig(root);
  base ??= cfg.shared_branch;
  if (!/^v\d+\.\d+\.\d+$/.test(tag ?? '')) throw new Error('Tag must be vX.Y.Z');
  if (!/^[\w./-]+$/.test(base)) throw new Error('Invalid base branch');
  const existing = optional(root, 'rev-parse', '--verify', `refs/tags/${tag}^{commit}`);
  const target = resolve(root, at || existing || `origin/${base}`);
  if (existing && existing !== target) throw new Error('Existing tag points to a different commit; never overwrite it');
  if (cfg.version.files.length) {
    let version;
    try { version = readVersions(cfg.version.files, (p) => optional(root, 'show', `${target}:${p}`)); }
    catch (e) { throw new Error(`Tag and version files must match — ${e.message}`); }
    if (version !== tag.slice(1)) throw new Error(`Tag and version files must match — the target commit holds ${version}, the tag says ${tag.slice(1)}`);
  }
  return { tag, target, existing: Boolean(existing) };
}

export function fastTagMessage(root, tag, options = {}) {
  const target = inspectTag(root, tag, options);
  const previous = optional(root, 'describe', '--first-parent', '--tags', '--match', 'v[0-9]*', '--abbrev=0', `${target.target}^`);
  const range = previous ? `${previous}..${target.target}` : target.target;
  const notes = git(root, 'log', '--first-parent', '--format=%s%x1f%b%x1e', range).split('\x1e').filter((s) => s.trim()).map((s) => {
    const [subject, body = ''] = s.trim().split('\x1f');
    const pr = subject.match(/^Merge pull request #(\d+)/);
    return `- ${pr ? `${body.trim().split('\n').find(Boolean) || subject} (#${pr[1]})` : subject}`;
  });
  const text = `${tag}\n\n대상 커밋: ${target.target}\n${previous ? `앞 태그: ${previous}\n` : ''}\n변경 내역 (Git 머지 기록)\n${notes.join('\n') || '- 변경 없음'}\n\n검증 결과는 각 PR 기록을 참조한다. 태그를 만들 때 검사를 다시 실행하지 않는다.\n`;
  return { ...target, previous, text };
}

export function publishTag(root, tag, { fetch = true, publish = false, ...options } = {}) {
  if (fetch) git(root, 'fetch', 'origin', '--tags');
  const result = fastTagMessage(root, tag, options);
  if (publish) {
    if (!result.existing) execFileSync('git', ['tag', '-a', tag, result.target, '-F', '-'], { cwd: root, input: result.text, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    git(root, 'push', 'origin', `refs/tags/${tag}`);
  }
  return { ...result, published: publish };
}

export function main(args) {
  args = [...args];
  const tag = args.shift(); const options = {}; let out;
  for (let i = 0; i < args.length; i++) {
    if (['--at', '--base', '--out'].includes(args[i]) && (!args[i + 1] || args[i + 1].startsWith('--'))) throw new Error(`${args[i]} requires a value`);
    if (args[i] === '--push' || args[i] === '--publish') options.publish = true;
    else if (args[i] === '--no-fetch') options.fetch = false;
    else if (args[i] === '--at') options.at = args[++i];
    else if (args[i] === '--base') options.base = args[++i];
    else if (args[i] === '--out') out = args[++i];
    else throw new Error(`Unknown option: ${args[i]}\nUsage: node ${TOOLS}/tag.mjs vX.Y.Z [--at <commit>] [--push] [--base <branch>] [--out <file>] [--no-fetch]`);
  }
  const root = git(process.cwd(), 'rev-parse', '--show-toplevel');
  const result = publishTag(root, tag, options);
  if (out) fs.writeFileSync(out, result.text);
  console.log(JSON.stringify({ tag: result.tag, target: result.target, previous: result.previous, existing: result.existing, published: result.published, notes: out || result.text }, null, 2));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
