#!/usr/bin/env node
// Related open PRs of a work branch (procedures/related-prs.md).
// File overlap is already handled by claims.mjs / sync.mjs --check. This tool finds the stronger relations those miss:
//   includes  — this branch contains commits of another open PR (its branch was merged into this one)
//   included  — another open PR contains commits of this branch
//   requires  — the work item's depends_on names a work item whose PR is still open
// It reads open PRs only (gh), so it stays fast however many remote branches exist.
//
//   node <docs>/kit/tools/related.mjs            read-only report; says whether anything is left to record on the PRs
//   node <docs>/kit/tools/related.mjs --post     write the "연관 PR" block into this PR's body and upsert one marker comment on each
//                                                PR this branch includes or requires (a body mention alone notifies nobody).
//                                                Nothing is written when there is no include/requires relation.
//   node <docs>/kit/tools/related.mjs --check    exit 1 when this branch includes commits of an open draft PR (merge gate)
//   options: --together <PR number> (the user told us to merge that included PR together with this one — lifts the gate for it,
//            repeatable) · --branch <name> (default: current) · --base <branch> (default config.json shared_branch) · --no-fetch · --json
// Exit codes: 0 · 1 (--check: an included draft PR blocks) · 2 cannot run (gh, options).
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCS, TOOLS, WORK_BRANCH_RE, loadConfig } from './config.mjs';
import { parseFrontMatter } from './frontmatter.mjs';

export const BLOCK_START = '<!-- related-prs:start -->';
export const BLOCK_END = '<!-- related-prs:end -->';
const MARKER_RE = /<!-- related-pr from=(\d+) type=(includes|requires) key=([^ ]*) -->/;
const WI_DIR = `${DOCS}/workitems`;
const wiOfBranch = (branch) => WORK_BRANCH_RE.exec(branch ?? '')?.[2] ?? null;
const short = (sha) => sha.slice(0, 9);

/**
 * Who contains whom, from the best common ancestors that are not on the shared branch ("tips").
 * A tip on the other branch's first-parent line but not on mine came into mine through a merge → I include them.
 * A tip on both lines means one branch was cut from the other; the PR opened first owns the commits.
 */
export function classifyTips({ tips, mineFirst, theirsFirst, myNumber, theirNumber }) {
  const out = { includes: [], included: [], common: [] };
  for (const tip of tips) {
    const mine = mineFirst.has(tip), theirs = theirsFirst.has(tip);
    if (theirs && !mine) out.includes.push(tip);
    else if (mine && !theirs) out.included.push(tip);
    else if (mine && theirs) (myNumber == null || myNumber > theirNumber ? out.includes : out.included).push(tip);
    else out.common.push(tip); // both merged a third branch
  }
  return out;
}

/**
 * Relations of headRef with one other PR. `git(args)` returns stdout.
 * `sharedFiles`: files every PR touches (the configured version files) — an overlap there says nothing about two works being related.
 */
export function analyze(git, { baseRef, headRef, otherRef, myNumber = null, theirNumber, sharedFiles = new Set() }) {
  const list = (args) => git(args).split('\n').filter(Boolean);
  const mine = new Set(list(['rev-list', `${baseRef}..${headRef}`]));
  const theirs = list(['rev-list', `${baseRef}..${otherRef}`]);
  const shared = theirs.filter((c) => mine.has(c));
  const result = { includes: [], included: [], common: [], missing: 0, ahead: 0, files: [], sharedFiles: 0 };
  if (shared.length) {
    const inBase = (c) => { try { git(['merge-base', '--is-ancestor', c, baseRef]); return true; } catch { return false; } };
    const tips = list(['merge-base', '--all', headRef, otherRef]).filter((c) => !inBase(c));
    const mineFirst = new Set(list(['rev-list', '--first-parent', `${baseRef}..${headRef}`]));
    const theirsFirst = new Set(list(['rev-list', '--first-parent', `${baseRef}..${otherRef}`]));
    Object.assign(result, classifyTips({ tips, mineFirst, theirsFirst, myNumber, theirNumber }));
    result.missing = theirs.length - shared.length;      // their commits this branch does not have
    result.ahead = mine.size - shared.length;            // my commits they do not have
  }
  if (!result.includes.length && !result.included.length) {
    const changed = (ref) => list(['diff', '--name-only', `${baseRef}...${ref}`]);
    const theirFiles = new Set(changed(otherRef));
    const both = changed(headRef).filter((f) => theirFiles.has(f));
    result.files = both.filter((f) => !sharedFiles.has(f));
    result.sharedFiles = both.length - result.files.length;
  }
  return result;
}

/** One line per related PR — the text that goes into this PR's body. */
export function describe(rel) {
  const pr = `#${rel.number}${rel.isDraft ? ' (초안)' : ''} ${rel.title}`;
  const lines = [];
  if (rel.includes.length) {
    lines.push(`- **포함** ${pr} — 이 브랜치가 그 PR의 커밋을 포함한다 (포함 지점 ${rel.includes.map(short).join(', ')}`
      + `${rel.missing ? `, 그 뒤 그 PR에 더해진 커밋 ${rel.missing}개는 없음` : ', 그 PR의 최신까지'}).`
      + ` 그 PR의 초안 상태·실패 테스트·미결정 사항을 물려받는다.`
      + (rel.together ? ' **사용자 지시로 함께 merge한다.**' : ''));
  }
  if (rel.included.length) lines.push(`- **포함됨** ${pr} — 그 PR이 이 브랜치의 커밋을 포함한다 (포함 지점 ${rel.included.map(short).join(', ')}${rel.ahead ? `, 그 뒤 이 브랜치에 더한 커밋 ${rel.ahead}개는 그쪽에 없음` : ''}).`);
  if (rel.requires) lines.push(`- **선행 필요** ${pr} — 작업 항목 depends_on(${rel.requires}). 그 PR이 먼저 merge되어야 한다.`);
  if (rel.common.length && !lines.length) lines.push(`- **공유 커밋** ${pr} — 두 브랜치가 같은 제3 브랜치를 포함한다 (${rel.common.map(short).join(', ')}).`);
  if (rel.files.length) lines.push(`- **파일 겹침** ${pr} — ${rel.files.slice(0, 8).join(', ')}${rel.files.length > 8 ? ` 외 ${rel.files.length - 8}개` : ''}. 먼저 merge한 쪽이 먼저, 나중 쪽이 받아 푼다.`);
  return lines;
}

export function renderBlock(rels) {
  const lines = rels.flatMap(describe);
  return [BLOCK_START, '## 연관 PR', ...(lines.length ? lines : ['- 없음']), '', `_\`node ${TOOLS}/related.mjs --post\`가 만든 절 — 손으로 고치지 않는다._`, BLOCK_END].join('\n');
}

/** Replace the generated block in a PR body, or append it. */
export function upsertBlock(body, block) {
  const text = body ?? '';
  const start = text.indexOf(BLOCK_START), end = text.indexOf(BLOCK_END);
  if (start >= 0 && end > start) return text.slice(0, start) + block + text.slice(end + BLOCK_END.length);
  return `${text.replace(/\s+$/, '')}${text.trim() ? '\n\n' : ''}${block}\n`;
}

/** Relations worth writing on the PRs. File overlap alone stays in the work item's "겹침" section, as before. */
export const isStrong = (rel) => rel.includes.length > 0 || rel.included.length > 0 || Boolean(rel.requires);

/** New PR body, or null when there is nothing to write: no strong relation and no block from an earlier run. */
export function bodyUpdate(body, rels) {
  const strong = rels.filter(isStrong);
  if (!strong.length && !(body ?? '').includes(BLOCK_START)) return null;
  const next = upsertBlock(body, renderBlock(strong));
  return next === (body ?? '') ? null : next;
}

/** Merge gate: an included open draft PR blocks, unless the user said to merge it together with this one. */
export function gate(rels, together = new Set()) {
  const drafts = rels.filter((r) => r.includes.length && r.isDraft);
  return { blockers: drafts.filter((r) => !together.has(r.number)), allowed: drafts.filter((r) => together.has(r.number)) };
}

/** The comment left on the other PR. `key` changes when the facts change (include point, missing commits). */
export function commentFor(me, rel) {
  const type = rel.includes.length ? 'includes' : 'requires';
  const key = type === 'includes' ? `${rel.includes.map(short).join('+')}/${rel.missing}` : rel.requires;
  const from = `PR #${me.number}${me.isDraft ? ' (초안)' : ''} ${me.title}`;
  const text = type === 'includes'
    ? [`**${from}** 이(가) 이 PR의 커밋을 자기 브랜치에 **포함**했습니다.`,
      `- 포함 지점: ${rel.includes.map(short).join(', ')}${rel.missing ? ` — 그 뒤 이 PR에 더해진 커밋 ${rel.missing}개는 #${me.number}에 없습니다.` : ' (이 PR의 최신까지)'}`,
      `- 이 PR에 실패하는 테스트나 정하지 못한 사항이 있으면 #${me.number}도 같은 문제를 갖습니다. 이 PR 본문에 적어 두면 #${me.number}이(가) 옮겨 적습니다.`,
      `- 이 PR이 초안인 동안 #${me.number}도 merge하지 않습니다. 함께 merge할지는 사용자가 정합니다.`]
    : [`**${from}** 이(가) 이 PR을 **선행 작업**으로 둡니다 (작업 항목 depends_on: ${rel.requires}). 이 PR이 먼저 merge되어야 합니다.`];
  const body = [`<!-- related-pr from=${me.number} type=${type} key=${key} -->`, ...text, '',
    `_연관 PR 알림 (\`${TOOLS}/related.mjs --post\` — procedures/related-prs.md)_`].join('\n');
  return { type, key, body };
}

/** create (new notification) · update (same relation, facts changed — edit in place) · skip. */
export function planComment(existing, myNumber, wanted) {
  const mineOnly = existing.map((c) => ({ c, m: MARKER_RE.exec(c.body ?? '') })).filter((x) => x.m && Number(x.m[1]) === myNumber);
  const same = mineOnly.find((x) => x.m[2] === wanted.type);
  if (!same) return { action: 'create' };
  return same.m[3] === wanted.key ? { action: 'skip', id: same.c.id } : { action: 'update', id: same.c.id };
}

function run(cmd, args, input) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: [input == null ? 'ignore' : 'pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024, input });
}
const git = (args) => run('git', args);
const ghSend = (method, route, payload) => run('gh', ['api', '-X', method, route, '--input', '-'], JSON.stringify(payload));
// --paginate prints one JSON document per page, so each comment is reduced to one JSON line with --jq.
const ghComments = (number) => run('gh', ['api', `repos/{owner}/{repo}/issues/${number}/comments`, '--paginate', '--jq', '.[] | {id, body} | @json'])
  .split('\n').filter(Boolean).map((line) => JSON.parse(line));

function main(argv) {
  const opt = { post: false, check: false, json: false, fetch: true, base: null, branch: null, together: new Set() };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--post') opt.post = true; else if (a === '--check') opt.check = true; else if (a === '--json') opt.json = true;
    else if (a === '--no-fetch') opt.fetch = false; else if (a === '--base') opt.base = argv[++i]; else if (a === '--branch') opt.branch = argv[++i];
    else if (a === '--together') opt.together.add(Number(String(argv[++i]).replace(/^#/, '')));
    else { console.error(`알 수 없는 옵션: ${a}`); return 2; }
  }
  let cfg;
  try { cfg = loadConfig(git(['rev-parse', '--show-toplevel']).trim()); } catch (e) { console.error(e.message); return 2; }
  opt.base ??= cfg.shared_branch;
  const sharedFiles = new Set(cfg.version.files.map((f) => f.path));
  const current = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  const branch = opt.branch ?? current;
  const headRef = branch === current ? 'HEAD' : `origin/${branch}`;
  const baseRef = `origin/${opt.base}`;

  let prs;
  try { prs = JSON.parse(run('gh', ['pr', 'list', '--state', 'open', '--limit', '200', '--json', 'number,title,headRefName,baseRefName,isDraft,body,url'])); }
  catch (e) { console.error(`gh pr list 실패 — gh 로그인·권한을 확인한다\n${e.stderr ?? e.message}`); return 2; }
  const me = prs.find((p) => p.headRefName === branch) ?? null;
  const others = prs.filter((p) => p.headRefName !== branch && p.baseRefName === opt.base);
  if (opt.fetch) {
    try { git(['fetch', '-q', 'origin', opt.base, ...others.map((p) => p.headRefName)]); }
    catch { console.error('git fetch 실패 — 마지막으로 받은 원격 상태로 본다'); }
  }

  // depends_on of this branch's work item → the open PR of that work item
  const requires = new Map();
  const wi = wiOfBranch(branch);
  if (wi) {
    let text = null;
    try { text = git(['show', `${headRef}:${WI_DIR}/${wi}.md`]); } catch { /* no work item on this branch */ }
    for (const dep of [].concat(parseFrontMatter(text ?? '').data?.depends_on ?? [])) {
      const pr = others.find((p) => wiOfBranch(p.headRefName) === dep);
      if (pr) requires.set(pr.number, dep);
    }
  }

  const rels = [];
  for (const p of others) {
    const otherRef = `origin/${p.headRefName}`;
    try { git(['rev-parse', '--verify', '-q', otherRef]); } catch { continue; }
    const r = analyze(git, { baseRef, headRef, otherRef, myNumber: me?.number ?? null, theirNumber: p.number, sharedFiles });
    r.requires = r.includes.length ? null : requires.get(p.number) ?? null;
    r.together = r.includes.length > 0 && opt.together.has(p.number);
    if (r.includes.length || r.included.length || r.common.length || r.requires || r.files.length) {
      rels.push({ number: p.number, title: p.title, isDraft: p.isDraft, url: p.url, ...r });
    }
  }
  rels.sort((a, b) => (b.includes.length - a.includes.length) || (b.included.length - a.included.length) || (a.number - b.number));

  const { blockers, allowed } = gate(rels, opt.together);
  const warnings = [];
  for (const r of rels.filter((x) => x.includes.length)) {
    if (!r.isDraft && !r.together) warnings.push(`#${r.number}을(를) 포함한다 — #${r.number}이(가) 먼저 merge되어야 한다. 함께 merge하려면 사용자가 정한다 (--together ${r.number}).`);
    if (r.missing) warnings.push(`#${r.number}에 포함 뒤 더해진 커밋 ${r.missing}개가 이 브랜치에 없다 — 다시 받거나 차이를 PR에 적는다.`);
  }

  // What is left to record: the body block and one comment per PR this branch includes or requires.
  // The other PRs' comments are read only when such a relation exists, so the usual run makes no extra calls.
  const nextBody = me ? bodyUpdate(me.body, rels) : null;
  const comments = [];
  if (me) {
    for (const r of rels.filter((x) => x.includes.length || x.requires)) {
      const wanted = commentFor(me, r);
      let plan = { action: 'create' };
      try { plan = planComment(ghComments(r.number), me.number, wanted); } catch { /* cannot read — assume it is missing */ }
      comments.push({ r, wanted, plan });
    }
  }
  const pending = Boolean(nextBody) || comments.some((c) => c.plan.action !== 'skip');
  const exit = opt.check && blockers.length ? 1 : 0;

  if (opt.json) {
    console.log(JSON.stringify({ branch, pr: me?.number ?? null, related: rels, blockers: blockers.map((r) => r.number), together: allowed.map((r) => r.number), warnings, pending }, null, 2));
    return exit;
  }
  console.log(`${branch}${me ? ` (PR #${me.number}${me.isDraft ? ' 초안' : ''})` : ' (PR 없음)'} — 열린 PR ${others.length}개와 대조`);
  const lines = rels.flatMap(describe);
  console.log(['## 연관 PR', ...(lines.length ? lines : ['- 없음'])].join('\n'));
  for (const r of blockers) console.log(`\n✗ #${r.number}은(는) 초안이다 — 초안 PR의 커밋을 포함한 PR은 merge하지 않는다. 이 PR도 초안으로 두고, #${r.number}의 실패 테스트·미결정 사항을 이 PR 본문에 옮겨 적는다. 사용자가 함께 merge하라고 지시했으면 --together ${r.number}.`);
  for (const r of allowed) console.log(`! #${r.number}은(는) 초안이지만 사용자 지시로 함께 merge한다 (--together) — 그 지시를 PR 본문에 남긴다 (--post가 "연관 PR" 절에 적는다).`);
  for (const w of warnings) console.log(`! ${w}`);
  if (rels.some((r) => r.includes.length)) console.log('! 포함한 PR의 실패·미결정 사항을 물려받고 관련 검사와 연결 경계를 확인한다. 통과 기록은 그대로 쓰며 포함만으로 전체 검사를 요구하지 않는다 (procedures/related-prs.md).');

  if (!opt.post) {
    if (!rels.some(isStrong)) console.log('\n기록할 것 없음 — 포함·선행 관계가 없다.');
    else if (!me) console.log('\n기록할 것 있음 — PR을 만든 뒤 --post');
    else console.log(pending ? '\n기록할 것 있음 — --post로 PR 본문과 상대 PR 코멘트에 반영한다.' : '\n기록할 것 없음 — PR에 이미 반영돼 있다.');
    return exit;
  }
  if (!me) { console.error('\n이 브랜치의 열린 PR이 없다 — PR을 먼저 만든다 (gh pr create --draft).'); return 2; }
  if (!pending) { console.log('\n쓸 것 없음.'); return exit; }
  if (nextBody) { ghSend('PATCH', `repos/{owner}/{repo}/pulls/${me.number}`, { body: nextBody }); console.log(`\n본문 갱신: #${me.number} "연관 PR" 절`); }
  for (const { r, wanted, plan } of comments) {
    if (plan.action === 'update') {
      // Someone else's session may have written the old comment — if editing is refused, leave a new one.
      try { ghSend('PATCH', `repos/{owner}/{repo}/issues/comments/${plan.id}`, { body: wanted.body }); } catch { plan.action = 'create'; }
    }
    if (plan.action === 'create') ghSend('POST', `repos/{owner}/{repo}/issues/${r.number}/comments`, { body: wanted.body });
    console.log(`코멘트 ${{ create: '작성', update: '갱신', skip: '그대로' }[plan.action]}: #${r.number} (${wanted.type})`);
  }
  return exit;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exitCode = main(process.argv);
