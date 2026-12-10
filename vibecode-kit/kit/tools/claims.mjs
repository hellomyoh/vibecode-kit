#!/usr/bin/env node
// In-progress work across the shared branch AND every pushed work branch — a claim is visible as soon as its branch is pushed.
// Work item state is read from git (gitstate.mjs): claimed and on the shared branch = done; claimed and on an unmerged work branch = in progress.
// `specmap status` reads the same state from the last fetch; this tool fetches first and also reads the current branch's own copy.
//
//   node <docs>/kit/tools/claims.mjs                 list in-progress work (fetches origin first)
//   node <docs>/kit/tools/claims.mjs <wi-id>         + overlaps of that item with the others (informational — nothing blocks)
//   options: --no-fetch · --no-gh (do not ask gh which PRs are drafts / ready) · --base <branch> (shared branch, default config.json shared_branch)
// Exit codes: 0 (always, once it could read the repository) · 2 not a repository / shared branch not found / bad option.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCS, TOOLS, loadConfig } from './config.mjs';
import { parseFrontMatter } from './frontmatter.mjs';
import { assigneeOfFm, currentBranch, git, gitWorkState, isFinishedOnShared, prStates, progressLabel, readBlobs, tryGit } from './gitstate.mjs';
import { OVERLAP_ACTION, overlapBetween } from './specmap.mjs';

function itemFrom(text, source) {
  if (!text) return null;
  const { data } = parseFrontMatter(text);
  if (!data || data.kind !== 'workitem' || !data.id) return null;
  return { id: data.id, fm: data, status: data.status, assignee: assigneeOfFm(data), source };
}

/**
 * In-progress work and (with `wiId`) the item to compare against the others.
 * Returns null when git cannot tell (no repository, no shared branch).
 * { ref, branches, inFlight: [item], me: item | null, meState: 'in_progress' | 'done' | 'backlog' | null }
 */
export function collectClaims(root, cfg, { wiId = null, gh = false } = {}) {
  const gs = gitWorkState(root, cfg);
  if (!gs) return null;
  const prs = gh ? prStates(root) : null;
  const items = new Map(gs.remote.filter((it) => it.assignee).map((it) => [it.id, { ...it, pr: prs?.get(it.branch) ?? null }]));
  // The current branch's own claim counts even before its first push.
  const branch = currentBranch(root);
  const here = branch && branch !== 'HEAD' && branch !== cfg.shared_branch && branch !== cfg.release_branch ? branch : null;
  if (here) {
    const listed = tryGit(root, ['ls-tree', '-r', '-z', '--name-only', 'HEAD', '--', `${DOCS}/workitems`]) ?? '';
    const mine = listed.split('\0').filter((f) => f.endsWith('.md') && !f.includes('/archive/'));
    // Only items the shared branch has not finished and no remote branch shows yet — read together with one git process.
    const candidates = mine.filter((f) => { const id = path.posix.basename(f, '.md'); return !gs.done.has(id) && !items.has(id); });
    const blobs = readBlobs(root, candidates.map((f) => `HEAD:${f}`));
    for (const f of candidates) {
      const it = itemFrom(blobs.get(`HEAD:${f}`), here);
      if (it?.assignee && !gs.done.has(it.id) && !items.has(it.id)) items.set(it.id, { ...it, branch: here, pr: prs?.get(here) ?? null });
    }
  }
  const inFlight = [...items.values()].sort((a, b) => a.id.localeCompare(b.id));
  let me = null; let meState = null;
  if (wiId) {
    me = items.get(wiId) ?? null;
    if (me) meState = 'in_progress';
    else {
      const local = itemFrom(tryGit(root, ['show', `HEAD:${DOCS}/workitems/${wiId}.md`]), here ?? 'HEAD');
      const shared = gs.done.get(wiId) ?? gs.backlog.get(wiId) ?? null;
      me = local ?? shared;
      if (me) meState = gs.done.has(wiId) || (shared && isFinishedOnShared(shared)) ? 'done' : me.assignee ? 'in_progress' : 'backlog';
    }
  }
  return { ref: gs.ref, branches: gs.branches, inFlight, me, meState, gh: prs !== null };
}

function main(argv) {
  const args = argv.slice(2);
  const opt = { fetch: true, gh: true, base: null, wi: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--no-fetch') opt.fetch = false;
    else if (args[i] === '--no-gh') opt.gh = false;
    else if (args[i] === '--base') opt.base = args[++i];
    else if (args[i].startsWith('--')) { console.error(`모르는 옵션: ${args[i]}\n사용법: node ${TOOLS}/claims.mjs [<wi-id>] [--no-fetch] [--no-gh] [--base <branch>]`); return 2; }
    else opt.wi = args[i];
  }
  let root, cfg;
  try { root = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim(); cfg = loadConfig(root); }
  catch (e) { console.error(e.stderr ? 'git 저장소 안에서 실행한다' : e.message); return 2; }
  if (opt.base) cfg = { ...cfg, shared_branch: opt.base };
  if (opt.fetch && tryGit(root, ['fetch', '-q', '--prune', 'origin']) === null) console.error('git fetch 실패 — 마지막으로 받은 원격 상태로 본다');

  const r = collectClaims(root, cfg, { wiId: opt.wi, gh: opt.gh });
  if (!r) { console.error(`공유 브랜치를 찾지 못함: origin/${cfg.shared_branch} (또는 로컬 ${cfg.shared_branch})`); return 2; }
  const who = (it) => it.assignee || '(미지정)';
  console.log(`진행 중 작업 ${r.inFlight.length} (${r.ref} + 머지 안 된 원격 작업 브랜치 ${r.branches}개 기준${opt.gh && !r.gh ? ' — gh를 쓸 수 없어 초안/검토 구분 없음' : ''})`);
  for (const it of r.inFlight) console.log(`  ${it.id} · ${progressLabel(it.pr)} · ${who(it)} · ${it.branch ?? it.source}`);

  if (opt.wi) {
    if (!r.me) { console.log(`\n작업 항목을 찾지 못함: ${opt.wi}`); return 0; }
    const label = { in_progress: '진행 중', done: '끝남', backlog: '대기' }[r.meState];
    const pairs = r.inFlight.filter((o) => o.id !== r.me.id).map((o) => ({ o, ov: overlapBetween(r.me, o) })).filter((p) => p.ov.length);
    console.log(`\n${r.me.id} (${label}) 겹침 — 알림만, 막지 않는다 (WORKFLOW.md 겹침)`);
    if (!pairs.length) console.log('  겹치는 진행 중 작업 없음');
    for (const { o, ov } of pairs) {
      console.log(`  ↔ ${o.id} (${who(o)} · ${progressLabel(o.pr)} · ${o.branch ?? o.source})`);
      for (const x of ov) console.log(`      ${x.what}: ${x.items.join(', ')} — 나중에 merge하는 쪽: ${OVERLAP_ACTION[x.what]}`);
    }
  }
  return 0;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exitCode = main(process.argv);
