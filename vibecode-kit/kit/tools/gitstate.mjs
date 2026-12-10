// 작업 항목 상태를 깃에서 읽는다 — 파일에는 맡기 전 상태(proposed·ready·blocked)와 맡았다는 사실(claimed·assignee·branch)만 있다.
//
//   끝남      담당자(assignee)가 있는 작업 항목이 공유 브랜치(origin/<shared>, 없으면 로컬 <shared>)의 트리에 있다
//   진행 중   담당자가 있고, 공유 브랜치에 머지되지 않은 원격 작업 브랜치(<종류>/<wi-id>)나 지금 작업 폴더에 있으며, 끝나지 않았다
//   대기      담당자가 없다 → 파일의 status (proposed·ready·blocked)
// 옛 형식: status가 done이거나 workitems/archive/ 아래에 있으면 끝난 것으로 읽는다.
// 작업 항목마다 깃을 부르지 않는다 — ls-tree · for-each-ref · cat-file --batch 한 번씩으로 읽는다.

import { execFileSync, spawnSync } from 'node:child_process';
import { DOCS, WORK_BRANCH_RE } from './config.mjs';
import { asList, parseFrontMatter } from './frontmatter.mjs';

const MAX = 256 * 1024 * 1024;

export function git(root, args, opts = {}) {
  return execFileSync('git', ['-c', 'core.quotepath=false', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: MAX, ...opts });
}

export function tryGit(root, args, opts = {}) {
  try { return git(root, args, opts); } catch { return null; }
}

/** True when `root` is the top folder of a git work tree (a plain folder, or a folder inside another repository, is not). */
export function isRepoRoot(root) {
  const prefix = tryGit(root, ['rev-parse', '--show-prefix']);
  return prefix !== null && prefix.trim() === '';
}

/** The shared branch as a ref: `origin/<shared>` when fetched, else the local branch, else null. */
export function sharedRef(root, cfg) {
  for (const ref of [`origin/${cfg.shared_branch}`, cfg.shared_branch]) {
    if (tryGit(root, ['rev-parse', '--verify', '-q', `${ref}^{commit}`]) !== null) return ref;
  }
  return null;
}

export function currentBranch(root) {
  const b = tryGit(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
  return b === null ? null : b.trim();
}

/** Contents of many `<ref>:<path>` objects with one git process. Missing objects map to null. */
export function readBlobs(root, specs) {
  const out = new Map();
  if (!specs.length) return out;
  let buf;
  try {
    buf = execFileSync('git', ['cat-file', '--batch'], { cwd: root, input: specs.join('\n') + '\n', stdio: ['pipe', 'pipe', 'ignore'], maxBuffer: MAX });
  } catch { for (const s of specs) out.set(s, null); return out; }
  let at = 0;
  for (const spec of specs) {
    const nl = buf.indexOf(0x0a, at);
    if (nl < 0) { out.set(spec, null); continue; }
    const header = buf.toString('utf8', at, nl);
    at = nl + 1;
    const m = /^[0-9a-f]+ (\w+) (\d+)$/.exec(header);
    if (!m) { out.set(spec, null); continue; } // "<spec> missing" 등
    const size = Number(m[2]);
    out.set(spec, m[1] === 'blob' ? buf.toString('utf8', at, at + size) : null);
    at += size + 1;
  }
  return out;
}

export const assigneeOfFm = (fm) => asList(fm?.assignee)[0] || null;

function toItem(text, extra) {
  if (!text) return null;
  const { data } = parseFrontMatter(text);
  if (!data || data.kind !== 'workitem' || !data.id) return null;
  return { id: data.id, fm: data, status: data.status, assignee: assigneeOfFm(data), ...extra };
}

/** Every work item in the tree of `ref`. */
export function workitemsAt(root, ref) {
  const dir = `${DOCS}/workitems`;
  const listed = tryGit(root, ['ls-tree', '-r', '-z', '--name-only', ref, '--', dir]);
  if (!listed) return [];
  const files = listed.split('\0').filter((f) => f.endsWith('.md'));
  const blobs = readBlobs(root, files.map((f) => `${ref}:${f}`));
  const items = [];
  for (const f of files) {
    const it = toItem(blobs.get(`${ref}:${f}`), { file: f, archived: f.startsWith(`${dir}/archive/`), source: ref });
    if (it) items.push(it);
  }
  return items;
}

/** Remote work branches `<kind>/<wi-id>` that are not merged into `ref`. */
export function unmergedWorkBranches(root, ref) {
  const out = tryGit(root, ['for-each-ref', '--no-merged', ref, '--format=%(refname:short)', 'refs/remotes/origin']);
  if (out === null) return [];
  const list = [];
  for (const line of out.split('\n')) {
    const short = line.trim();
    if (!short.startsWith('origin/')) continue;
    const branch = short.slice('origin/'.length);
    const m = WORK_BRANCH_RE.exec(branch);
    if (m) list.push({ ref: short, branch, id: m[2] });
  }
  return list;
}

/** A shared-branch work item is finished when it was claimed (has an assignee) — or says so in the old way. */
export const isFinishedOnShared = (it) => Boolean(it.assignee) || it.archived || it.status === 'done';

/**
 * What git knows about work items, or null when `root` is not a repository or the shared branch cannot be found.
 * { ref, done: Map<id, item>, backlog: Map<id, item>, remote: [item with branch], branches }
 */
export function gitWorkState(root, cfg) {
  if (!isRepoRoot(root)) return null;
  const ref = sharedRef(root, cfg);
  if (!ref) return null;
  const done = new Map(); const backlog = new Map();
  for (const it of workitemsAt(root, ref)) (isFinishedOnShared(it) ? done : backlog).set(it.id, it);
  const branches = unmergedWorkBranches(root, ref);
  const specOf = (b) => `${b.ref}:${DOCS}/workitems/${b.id}.md`;
  const blobs = readBlobs(root, branches.map(specOf));
  const remote = [];
  for (const b of branches) {
    const it = toItem(blobs.get(specOf(b)), { branch: b.branch, source: b.branch });
    if (it && it.id === b.id && !done.has(it.id)) remote.push(it);
  }
  return { ref, done, backlog, remote, branches: branches.length };
}

/** Open PRs by head branch through `gh` — best effort: null when gh is missing, logged out, offline or slow. */
export function prStates(root, { timeout = 15000 } = {}) {
  if (process.env.SPECKIT_NO_GH) return null;
  const r = spawnSync('gh', ['pr', 'list', '--state', 'open', '--limit', '300', '--json', 'number,headRefName,isDraft'],
    { cwd: root, encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 * 1024 * 1024 });
  if (r.error || r.status !== 0) return null;
  try { return new Map(JSON.parse(r.stdout).map((p) => [p.headRefName, { number: p.number, isDraft: Boolean(p.isDraft) }])); } catch { return null; }
}

/** 진행 중 · 검토 중 — with the PR number when gh could tell. */
export function progressLabel(pr) {
  if (!pr) return '진행 중';
  return pr.isDraft ? `진행 중 (초안 PR #${pr.number})` : `검토 중 (PR #${pr.number})`;
}
