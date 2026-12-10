#!/usr/bin/env node
// Merge a ready PR of the current work branch into the shared branch (procedures/merge.md). Run it on the PR's branch, on the user's merge instruction.
//
//   node <docs>/kit/tools/merge-pr.mjs <PR number> [--no-run] [--together <PR number> …]
//
// Steps: merge lock (one process per PR) → the PR must be open, ready (not a draft), from this branch to the shared branch,
// and merged by its author or the merge admin → related-PR gate (an included open PR blocks unless --together)
// → fetch and sync with the shared branch (mechanical conflicts settle, a judgment conflict stops here — fix it, sync.mjs --continue, rerun)
// → declared scope (touches) covers the changed files — a branch without a work item (simple change) skips this
// → document check (errors 0) → related checks (pass records are reused; missing ones run — with --no-run they stop the merge instead)
// → version commit when config.json version.files is set and the PR changes files under version.bump_paths
//   (empty bump_paths = any file outside the docs folder; feat → MINOR+1, otherwise PATCH+1; base = the higher of the shared branch and the latest v* tag)
// → PR title suffix "(vX.Y.Z)" → gh pr merge --merge --match-head-commit <sha> --delete-branch.
// It never edits or moves the work item, never writes a changelog and never tags: a work item is done because its claimed copy is on the shared branch.
// If the shared branch or the latest tag moves meanwhile, preparation runs again (up to 3 times).
// Exit codes: 0 merged (or already merged, or another process is merging it) · 1 not merged — the message says what to fix.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DOCS, KIND_BRANCH_RE, TOOLS, TOOLS_ABS, WORK_BRANCH_RE, loadConfig } from './config.mjs';
import { parseFrontMatter } from './frontmatter.mjs';
import { assigneeOfFm } from './gitstate.mjs';
import { nextVersion, readVersions, writeVersion } from './version.mjs';
import { withMergeLock } from './merge-lock.mjs';
import { inspect, runChecks, selectChecks } from './checks.mjs';
import { analyze, detect, globMatcher, loadProject } from './specmap.mjs';
import { roles } from './sync.mjs';

export { nextVersion };

const TAG = /^refs\/tags\/v(\d+\.\d+\.\d+)$/;

/** Does this PR raise the version? `bumpPaths` empty = any changed file outside the docs folder. */
export function touchesVersionedPaths(files, bumpPaths) {
  if (!bumpPaths.length) return files.some((f) => !f.startsWith(`${DOCS}/`));
  const ms = bumpPaths.map(globMatcher);
  return files.some((f) => ms.some((m) => m.test(f)));
}

/** New contents of the version files — `texts` maps path → current text. Only the version value changes. */
export function stampVersion(entries, texts, version) {
  const out = new Map();
  for (const e of entries) {
    const text = texts.get(e.path);
    if (text === null || text === undefined) throw new Error(`${e.path}: 버전 파일이 없다`);
    out.set(e.path, writeVersion(e, out.get(e.path) ?? text, version));
  }
  return out;
}

/** PR title with the version suffix replaced or appended. */
export const titleWithVersion = (title, version) => (version ? `${title.replace(/ \(v\d+\.\d+\.\d+\)$/, '')} (v${version})` : title);

function command(program, args, cwd, capture = true) {
  const result = spawnSync(program, args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
  if (result.status !== 0) {
    const detail = capture ? (result.stderr || result.stdout || '').trim() : '';
    throw new Error((result.error?.message || `${program} ${args.join(' ')} exited ${result.status}`) + (detail ? '\n' + detail : ''));
  }
  return result.stdout?.trim() ?? '';
}

export function argsFor(argv) {
  const [number, ...rest] = argv;
  const usage = `Usage: node ${TOOLS}/merge-pr.mjs <PR number> [--no-run] [--together <PR number> …]`;
  if (!/^[1-9]\d*$/.test(number ?? '')) throw new Error(usage);
  const opt = { number: Number(number), run: true, together: [] };
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--no-run') opt.run = false;
    else if (rest[i] === '--together' && /^#?[1-9]\d*$/.test(rest[i + 1] ?? '')) opt.together.push(Number(rest[++i].replace(/^#/, '')));
    else throw new Error(usage);
  }
  return opt;
}

function operations(root, { number, run, together }) {
  const cfg = loadConfig(root);
  const shared = cfg.shared_branch;
  const BASE = `refs/heads/${shared}`;
  const BASE_REF = `origin/${shared}`;
  const versionFiles = cfg.version.files;
  const versionPaths = versionFiles.map((f) => f.path);
  const git = (...args) => command('git', args, root);
  const gh = (...args) => command('gh', args, root);
  const tool = (file, ...args) => command(process.execPath, [path.join(TOOLS_ABS, file), ...args], root, false);
  const read = (file) => (fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file), 'utf8') : null);
  const show = (ref, file) => { try { return git('show', `${ref}:${file}`); } catch { return null; } };
  const readPr = () => JSON.parse(gh('pr', 'view', String(number), '--json', 'number,state,isDraft,baseRefName,headRefName,headRefOid,isCrossRepository,author,title,url'));
  const branch = git('branch', '--show-current');
  if (!KIND_BRANCH_RE.test(branch)) throw new Error(`Check out the PR's work branch (<kind>/<wi-id>) — now on: ${branch || 'detached HEAD'}`);
  const id = WORK_BRANCH_RE.exec(branch)?.[2] ?? null; // null = a simple change without a work item
  if (git('status', '--porcelain')) throw new Error('Commit or set aside worktree changes before merging');
  const api = `repos/{owner}/{repo}/pulls/${number}`;
  let host, repo, login;
  const ghApi = (...args) => gh('api', '--hostname', host, ...args);

  const stageVersion = (version) => {
    const next = stampVersion(versionFiles, new Map(versionPaths.map((p) => [p, read(p)])), version);
    for (const [file, text] of next) fs.writeFileSync(path.join(root, file), text);
    git('add', '--', ...versionPaths);
  };
  const commit = (message) => { if (git('diff', '--cached', '--name-only')) git('commit', '-m', message); };

  return {
    remoteState() {
      const refs = git('ls-remote', '--refs', 'origin', BASE, 'refs/tags/v*').split('\n').map((line) => line.split('\t'));
      const base = refs.find(([, name]) => name === BASE)?.[0];
      if (!base) throw new Error(`Could not read remote ${shared}`);
      const tags = refs.flatMap(([, name]) => TAG.exec(name ?? '')?.[1] ?? []);
      return { base, tags };
    },
    prepare({ base, tags }) {
      const pr = readPr();
      if (pr.state !== 'OPEN' || pr.baseRefName !== shared || pr.headRefName !== branch || pr.isCrossRepository) {
        throw new Error(`Expected an open PR from this work branch (${branch}) to ${shared}`);
      }
      if (pr.isDraft) throw new Error(`PR #${number} is a draft — a draft is never merged. Finish the work and mark it ready (gh pr ready ${number}).`);
      const url = new URL(pr.url);
      host = url.hostname;
      repo = `${host}/${url.pathname.split('/').filter(Boolean).slice(0, 2).join('/')}`;
      login ??= ghApi('user', '--jq', '.login');
      // merge_admin is a team handle; it also matches when it equals the GitHub login.
      const isAdmin = Boolean(cfg.merge_admin) && (login === cfg.merge_admin || roles(root, cfg).me === cfg.merge_admin);
      if (login !== pr.author?.login && !isAdmin) throw new Error('Only the PR author or the merge admin (config.json merge_admin) can merge');
      git('merge-base', '--is-ancestor', pr.headRefOid, 'HEAD');
      if (id) {
        const fm = parseFrontMatter(read(`${DOCS}/workitems/${id}.md`) ?? read(`${DOCS}/workitems/archive/${id}.md`) ?? '').data;
        if (!fm || !assigneeOfFm(fm)) throw new Error(`Work item ${id} is not claimed on this branch — ${DOCS}/workitems/${id}.md needs status: claimed, assignee and branch`);
        const itemBranch = [].concat(fm.branch ?? [])[0];
        if (itemBranch && itemBranch !== branch) throw new Error(`Work item ${id} names another branch (${itemBranch})`);
      }

      // related.mjs exits 1 when an included draft blocks — its JSON still says which PRs, so read it either way.
      const rel = spawnSync(process.execPath, [path.join(TOOLS_ABS, 'related.mjs'), '--check', '--json', '--base', shared, ...together.flatMap((n) => ['--together', String(n)])],
        { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
      if (rel.status !== 0 && rel.status !== 1) throw new Error('related.mjs could not run:\n' + (rel.stderr || rel.stdout || '').trim());
      const related = JSON.parse(rel.stdout);
      if (related.pr !== number) throw new Error('The open PR did not match the related-PR check');
      const included = related.related.filter((rel) => rel.includes.length && !together.includes(rel.number)).map((rel) => '#' + rel.number + (rel.isDraft ? ' (draft)' : ''));
      if (included.length) throw new Error('This branch includes open PRs — merge them first, or pass --together <number> when the user said to merge them together: ' + included.join(', '));

      if (git('rev-parse', BASE_REF) !== base) git('fetch', '-q', 'origin', shared);
      if (git('rev-parse', BASE_REF) !== base) return null;

      const oldBase = git('merge-base', base, 'HEAD');
      if (oldBase !== base) {
        if (versionFiles.length && git('diff', '--name-only', oldBase, 'HEAD', '--', ...versionPaths)) {
          // A version stamped by an earlier attempt would conflict with the newer shared branch.
          // Put back only the version value of the last common commit before syncing.
          const common = readVersions(versionFiles, (p) => show(oldBase, p) ?? read(p));
          stageVersion(common);
          commit(`chore: reset version before syncing ${shared}`);
        }
        tool('sync.mjs', '--keep', '--no-fetch', '--no-push', '--base', shared);
      }
      git('merge-base', '--is-ancestor', base, 'HEAD');
      const files = git('diff', '--name-only', base + '...HEAD').split('\n').filter(Boolean);

      const project = loadProject(root);
      if (id) {
        const scope = detect(project, id, { changed: files });
        if (scope.error || scope.undeclared.length || scope.intrusions.length) {
          throw new Error(scope.error ?? 'Update the work item scope (touches) or revert the change: ' + JSON.stringify({ undeclared: scope.undeclared, intrusions: scope.intrusions }));
        }
      }
      const docs = analyze(project);
      if (docs.errors.length) {
        throw new Error(`Document check failed (${docs.errors.length}) — fix, commit, and rerun:\n` + docs.errors.slice(0, 30).map((e) => `  [${e.code}] ${e.where} — ${e.msg}`).join('\n'));
      }

      const selected = selectChecks(cfg.checks, files);
      const missing = inspect(root, cfg, selected).filter((s) => !s.passed).map((s) => s.check);
      if (missing.length && !run) {
        throw new Error(`Not merged: no passing record for the current inputs — ${missing.map((c) => c.id).join(', ')}. Nothing was run (--no-run). Run: node ${TOOLS}/checks.mjs --run`);
      }
      const failed = runChecks(root, cfg, missing).filter((r) => !r.passed);
      if (failed.length) throw new Error('Not merged: related checks failed — ' + failed.map((r) => `${r.id} (${r.reason})`).join(', '));

      const versioned = versionFiles.length > 0 && touchesVersionedPaths(files, cfg.version.bump_paths);
      const current = versioned ? readVersions(versionFiles, (p) => show(base, p) ?? read(p)) : null;
      const feature = branch.startsWith('feat/') || /^feat(?:\([^)\r\n]+\))?!?:/m.test(git('log', '--format=%s', '--no-merges', base + '..HEAD'));
      const version = versioned ? nextVersion(current, tags, feature) : null;
      if (version) { stageVersion(version); commit(`chore: version v${version}`); }

      const head = git('rev-parse', 'HEAD');
      if (git('status', '--porcelain')) throw new Error('The worktree changed during validation. Commit or discard the changes and rerun.');
      if (head !== pr.headRefOid) git('push', 'origin', head + ':refs/heads/' + branch);
      const title = titleWithVersion(pr.title, version);
      if (title !== pr.title) ghApi('-X', 'PATCH', api, '-f', 'title=' + title, '--silent');
      return { head, version, current, feature };
    },
    merge(head) {
      // --repo keeps gh away from the local checkout: only the remote branch is deleted.
      gh('pr', 'merge', String(number), '--repo', repo, '--merge', '--match-head-commit', head, '--delete-branch');
      const merged = this.mergedCommit();
      if (!merged) throw new Error('GitHub did not report the PR as merged');
      return merged;
    },
    mergedCommit() {
      const result = JSON.parse(gh('pr', 'view', String(number), '--json', 'state,mergeCommit'));
      return result.state === 'MERGED' ? result.mergeCommit?.oid : null;
    },
  };
}

function sameRelease(state, prepared, latest) {
  return state.base === latest.base &&
    (!prepared.version || prepared.version === nextVersion(prepared.current, latest.tags, prepared.feature));
}

export function mergeWhenCurrent(ops) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const state = ops.remoteState();
    const prepared = ops.prepare(state);
    if (!prepared || !sameRelease(state, prepared, ops.remoteState())) continue;
    try {
      return ops.merge(prepared.head);
    } catch (error) {
      const merged = ops.mergedCommit();
      if (merged) return merged; // The request may have succeeded despite a lost response.
      if (sameRelease(state, prepared, ops.remoteState())) throw error;
    }
  }
  throw new Error('The shared branch or the latest tag kept changing. Rerun the command to resume this PR.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opt = argsFor(process.argv.slice(2));
    const root = command('git', ['rev-parse', '--show-toplevel'], process.cwd());
    const result = withMergeLock(root, opt.number, () => {
      const pr = JSON.parse(command('gh', ['pr', 'view', String(opt.number), '--json', 'state,mergeCommit'], root));
      return pr.state === 'MERGED' ? pr.mergeCommit.oid : mergeWhenCurrent(operations(root, opt));
    });
    console.log(result.busy ? `PR #${opt.number} is being merged by process ${result.holder.pid}` :
      `Merged #${opt.number} at ${result.value} — the remote work branch is deleted; the work item is done because its claimed copy is on the shared branch.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
