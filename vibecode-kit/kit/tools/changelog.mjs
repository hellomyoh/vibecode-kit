#!/usr/bin/env node
// 버전 태그별 변경 내역 — 필요할 때 깃 기록에서 만들어 보여 준다. 저장소에 파일을 쓰지 않는다(커밋되는 CHANGELOG가 없다).
//
//   node <docs>/kit/tools/changelog.mjs                          아직 태그에 들지 않은 PR과 최근 태그 20개의 PR을 출력 (--limit <n> · --out <파일>)
//   node <docs>/kit/tools/changelog.mjs --tag-message vX.Y.Z     그 태그의 메시지(tag.mjs가 쓰는 것과 같다) 출력 (--at <commit> · --out <파일>)
//   node <docs>/kit/tools/changelog.mjs --release vX.Y.Z         사용자가 지시할 때만: 그 태그의 GitHub Release를 만들거나 고친다 — 변경 내역만, 빌드 파일은 붙이지 않는다
//   options: --base <branch> (공유 브랜치, 기본 config.json shared_branch — origin/<base>를 읽는다)
// 먼저 `git fetch origin --tags`로 공유 브랜치와 태그를 받는다 — 이 도구는 받지 않는다.
//
// 태그마다 넣는 PR: 그 태그에서 공유 브랜치 first-parent로 닿는 `Merge pull request #N` 중 앞 태그(만든 순)에 아직 안 들어간 것 전부.
// PR 한 줄 = 분류(PR 제목의 Conventional Commits 종류, 없으면 브랜치 종류) · 요약(머지 커밋에 남은 PR 제목) · PR 번호 · 작업 항목 id(브랜치 이름).
// 날짜는 태그를 만든 때(annotated tag의 tagger date, 한국 시간)다 — 누가 언제 실행해도 결과가 같다.
// Release는 태그 커밋이 릴리스 브랜치(config.json release_branch)에 들어 있을 때만 만든다 — 그 브랜치가 원격에 있으면.
// Exit codes: 0 · 1 Release 실패 · 2 실행할 수 없음(저장소·옵션·gh).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOOLS, WORK_BRANCH_RE, loadConfig } from './config.mjs';
import { fastTagMessage } from './tag.mjs';
import { compareVersions as cmp, parseVersion as parse } from './version.mjs';

export const RECENT = 20;
const TAG_RE = /^v\d+\.\d+\.\d+$/;
const KST_OFFSET = 9 * 3600;
const CATEGORY = new Map([['feat', '기능'], ['fix', '수정'], ['tune', '튜닝'], ['perf', '성능'], ['refactor', '구조'], ['revert', '되돌림'], ['docs', '문서'], ['test', '검사']]);
const CATEGORY_ORDER = [...CATEGORY.values(), '기타'];
const OFF_BASE_NOTE = '공유 브랜치 머지 흐름 밖의 태그';
const NO_CHANGE = '변경 없음 — 포함할 PR이 모두 앞 태그에 들어 있다';
const TITLE_MAX = 90;

// ---------------------------------------------------------------- 순수 함수 (changelog.test.mjs)

export const parseVersion = (tag) => (TAG_RE.test(String(tag)) ? parse(tag) : null);
export const compareVersions = (a, b) => cmp(a, b);

/** unix 초 → 한국 시간 날짜 YYYY-MM-DD (실행하는 PC의 시간대와 무관) */
export const kstDate = (unix) => new Date((Number(unix) + KST_OFFSET) * 1000).toISOString().slice(0, 10);

/** PR 제목 → { type: Conventional Commits 종류 | null, text: 종류·끝의 (wi-…)·(vX.Y.Z)를 뗀 요약 } */
export function cleanTitle(raw) {
  let text = String(raw ?? '').trim();
  let type = null;
  const m = /^([A-Za-z]+)(\([^)]*\))?!?:\s*/.exec(text);
  if (m) { type = m[1].toLowerCase(); text = text.slice(m[0].length); }
  for (;;) {
    const before = text;
    text = text.replace(/\s*\(v\d+\.\d+\.\d+\)\s*$/, '').replace(/\s*\(wi-[a-z0-9-]+(?:\s*[,·]\s*wi-[a-z0-9-]+)*\)\s*$/i, '').trim();
    if (text === before) break;
  }
  return { type, text };
}

/** 분류 이름 — PR 제목의 종류, 없으면 브랜치 앞부분(feat/…), 모르는 종류는 기타 */
export function categoryOf(type, branch) {
  const t = type ?? String(branch ?? '').split('/')[0].toLowerCase();
  return CATEGORY.get(t) ?? '기타';
}

/** `Merge pull request #N from org/branch` + 빈 줄 + PR 제목 → { n, branch, title, wis } */
export function parseMergeMessage(body) {
  const lines = String(body ?? '').replace(/\r\n/g, '\n').split('\n');
  const m = /^Merge pull request #(\d+) from [^/\s]+\/(\S+)/.exec(lines[0] ?? '');
  if (!m) return null;
  const wi = WORK_BRANCH_RE.exec(m[2])?.[2];
  return { n: Number(m[1]), branch: m[2], title: lines.slice(1).map((s) => s.trim()).find(Boolean) ?? m[2], wis: wi ? [wi] : [] };
}

/** git 원격 주소 → 웹 주소 (https·ssh 모두, 주소 안의 인증 정보는 버린다) */
export function repoWebUrl(remote) {
  const s = String(remote ?? '').trim().replace(/\/$/, '').replace(/\.git$/, '');
  let m = /^https?:\/\/(?:[^@/]+@)?([^/]+)\/(.+)$/.exec(s);
  if (m) return `https://${m[1]}/${m[2]}`;
  m = /^(?:ssh:\/\/)?[^@/]+@([^:/]+)(?::\d+)?[:/](.+)$/.exec(s);
  if (m) return `https://${m[1]}/${m[2]}`;
  return null;
}

/**
 * 태그마다 처음 들어간 PR을 나눈다 — 태그를 만든 순서(time)대로, 같으면 번호 순. 한 커밋에 태그가 둘이면 먼저 만든 태그가 PR을 갖는다.
 * tags: [{ name, commit, date, time, subject }] · fp: 공유 브랜치 first-parent 커밋(오래된 것부터)
 * merges: Map<커밋, { n, branch, title, wis }> · reachOf(tag): first-parent 밖 태그가 닿는 커밋 Set
 * → { entries: 만든 순 [{ tag, date, onBase, subject, sameAs, prs }], unreleased: 어느 태그에도 들지 않은 PR (merge 순서) }
 */
export function assignPrs(tags, fp, merges, reachOf) {
  const pos = new Map(fp.map((h, i) => [h, i]));
  const covered = new Set();
  const firstAt = new Map();
  const entries = [];
  for (const t of [...tags].sort((a, b) => (a.time ?? 0) - (b.time ?? 0) || compareVersions(a.name, b.name))) {
    const onBase = pos.has(t.commit);
    let reach;
    if (onBase) reach = fp.slice(0, pos.get(t.commit) + 1);
    else { const r = reachOf(t); reach = fp.filter((h) => r.has(h)); }
    const prs = [];
    for (const h of reach) if (merges.has(h) && !covered.has(h)) { covered.add(h); prs.push(merges.get(h)); }
    const sameAs = firstAt.get(t.commit) ?? null;
    if (!sameAs) firstAt.set(t.commit, t.name);
    entries.push({ tag: t.name, date: t.date, onBase, subject: t.subject ?? '', sameAs, prs });
  }
  const unreleased = fp.filter((h) => merges.has(h) && !covered.has(h)).map((h) => merges.get(h));
  return { entries, unreleased };
}

const esc = (s) => String(s).replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** PR 줄 — url이 있으면 PR 번호를 링크로 */
export function prLines(prs, url) {
  const rows = prs.map((p) => {
    const { type, text } = cleanTitle(p.title);
    const cat = categoryOf(type, p.branch);
    const num = url ? `[#${p.n}](${url}/pull/${p.n})` : `#${p.n}`;
    const refs = [num, ...(p.wis?.length ? [p.wis.join(', ')] : [])].join(' · ');
    return { cat, line: `- ${cat}: ${esc(text)} (${refs})` };
  });
  return CATEGORY_ORDER.flatMap((c) => rows.filter((r) => r.cat === c).map((r) => r.line));
}

function entryBody(e, url) {
  const L = [];
  if (!e.onBase) L.push(`- ${OFF_BASE_NOTE}${e.subject ? ` — 태그 메시지: ${esc(e.subject)}` : ''}`);
  else if (!e.prs.length) L.push(e.sameAs ? `- 변경 없음 — 같은 커밋에 먼저 단 태그: ${e.sameAs}` : `- ${NO_CHANGE}`);
  L.push(...prLines(e.prs, url));
  return L;
}

export const renderEntry = (e, url) => [`## ${e.tag} · ${e.date}`, ...entryBody(e, url)].join('\n') + '\n';

/** 출력 전체 — 아직 태그에 들지 않은 PR, 그리고 최근 태그부터 `limit`개 */
export function renderChangelog({ entries, unreleased }, url, limit = RECENT) {
  const newest = [...entries].sort((a, b) => compareVersions(b.tag, a.tag));
  const L = ['# 변경 내역', '', `## 아직 태그에 들지 않음 (PR ${unreleased.length}개)`, ...(unreleased.length ? prLines(unreleased, url) : ['- 없음']), ''];
  for (const e of newest.slice(0, limit)) L.push(renderEntry(e, url));
  if (newest.length > limit) L.push(`… 더 오래된 태그 ${newest.length - limit}개 (--limit ${newest.length})`);
  return L.join('\n').replace(/\n+$/, '\n');
}

/** 태그를 단 PR(태그 커밋이 그 PR의 merge) — 없으면 마지막 PR */
const mainPr = (e) => e.prs[e.prs.length - 1] ?? null;

export function renderRelease(e, url) {
  const main = mainPr(e);
  let title = main ? `${e.tag} — ${cleanTitle(main.title).text}` : e.tag;
  if (title.length > TITLE_MAX) title = `${title.slice(0, TITLE_MAX - 1)}…`;
  const L = [`${e.date} · 포함 PR ${e.prs.length}개`, '', ...entryBody(e, url), ''];
  return { title, notes: L.join('\n').replace(/\n+$/, '\n') };
}

// ---------------------------------------------------------------- git·gh

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024, ...opts });
}
function ok(cmd, args, opts) { try { run(cmd, args, opts); return true; } catch { return false; } }

/** 공유 브랜치의 first-parent 커밋·머지와 버전 태그를 읽는다 */
export function readRepo(root, base) {
  const git = (args) => run('git', args, { cwd: root });
  const ref = `origin/${base}`;
  if (!ok('git', ['rev-parse', '--verify', '-q', ref], { cwd: root })) throw new Error(`${ref} 이 없다 — git fetch origin --tags`);
  const fp = git(['rev-list', '--first-parent', '--reverse', ref]).split('\n').filter(Boolean);
  const merges = new Map();
  for (const rec of git(['log', '--first-parent', '--merges', '--format=%H%x1f%B%x1e', ref]).split('\x1e')) {
    const i = rec.indexOf('\x1f');
    if (i < 0) continue;
    const info = parseMergeMessage(rec.slice(i + 1).trim());
    if (info) merges.set(rec.slice(0, i).trim(), info);
  }
  const tags = [];
  const fmt = ['refname:short', 'objecttype', '*objectname', 'objectname', 'taggerdate:unix', 'committerdate:unix', 'contents:subject'].map((f) => `%(${f})`).join('%09');
  for (const l of git(['for-each-ref', 'refs/tags/v*', `--format=${fmt}`]).split('\n').filter(Boolean)) {
    const [name, type, peeled, obj, tdate, cdate, subject] = l.split('\t');
    if (!parseVersion(name)) continue;
    const annotated = type === 'tag';
    const time = Number(annotated ? tdate : cdate);
    tags.push({ name, commit: annotated ? peeled : obj, date: kstDate(time), time, subject: subject ?? '' });
  }
  const onFp = new Set(fp);
  for (const t of tags) {
    // 공유 브랜치를 늦게 받았으면 새 태그가 흐름 밖으로 보인다
    if (!onFp.has(t.commit) && ok('git', ['merge-base', '--is-ancestor', ref, t.commit], { cwd: root })) throw new Error(`${ref}이 태그 ${t.name}보다 뒤처져 있다 — git fetch origin --tags`);
  }
  const reachOf = (t) => new Set(git(['rev-list', t.commit]).split('\n').filter(Boolean));
  let url = null;
  try { url = repoWebUrl(git(['remote', 'get-url', 'origin'])); } catch { /* 원격 없음 — PR 번호만 */ }
  return { ref, fp, merges, tags, reachOf, url };
}

function publishRelease(root, e, repo, cfg, exists) {
  const release = `refs/remotes/origin/${cfg.release_branch}`;
  if (ok('git', ['rev-parse', '--verify', '-q', release], { cwd: root }) && !ok('git', ['merge-base', '--is-ancestor', `refs/tags/${e.tag}^{commit}`, release], { cwd: root })) {
    throw new Error(`태그 ${e.tag}의 커밋이 릴리스 브랜치(${cfg.release_branch})에 없다 — 먼저 ${cfg.shared_branch} → ${cfg.release_branch} 승격 PR을 merge한다`);
  }
  const { title, notes } = renderRelease(e, repo.url);
  const file = path.join(os.tmpdir(), `changelog-release-${process.pid}.md`);
  fs.writeFileSync(file, notes);
  try {
    if (exists) run('gh', ['release', 'edit', e.tag, '--title', title, '--notes-file', file, '--draft=false', '--prerelease=false'], { cwd: root });
    else run('gh', ['release', 'create', e.tag, '--title', title, '--notes-file', file, '--verify-tag', '--prerelease=false'], { cwd: root });
  } finally { fs.rmSync(file, { force: true }); }
  return title;
}

function main(argv) {
  const args = argv.slice(2);
  const opt = { base: null, tagMessage: null, out: null, release: null, at: null, limit: RECENT };
  const usage = `사용법: node ${TOOLS}/changelog.mjs [--limit <n>] [--out <파일>] | --tag-message vX.Y.Z [--at <commit>] [--out <파일>] | --release vX.Y.Z   (--base <branch>)`;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const value = () => { const v = args[++i]; if (!v || v.startsWith('--')) throw new Error(`${a} requires a value`); return v; };
    try {
      if (a === '--base') opt.base = value();
      else if (a === '--tag-message') opt.tagMessage = value();
      else if (a === '--out') opt.out = value();
      else if (a === '--at') opt.at = value();
      else if (a === '--release') opt.release = value();
      else if (a === '--limit') { opt.limit = Number(value()); if (!Number.isInteger(opt.limit) || opt.limit < 1) throw new Error('--limit: 1 이상의 정수'); }
      else { console.error(`모르는 옵션: ${a}\n${usage}`); return 2; }
    } catch (e) { console.error(`${e.message}\n${usage}`); return 2; }
  }
  let root, cfg;
  try { root = run('git', ['rev-parse', '--show-toplevel']).trim(); cfg = loadConfig(root); } catch (e) { console.error(e.stderr ? 'git 저장소 안에서 실행한다' : e.message); return 2; }
  opt.base ??= cfg.shared_branch;
  const emit = (text) => { if (opt.out) { fs.writeFileSync(opt.out, text); console.log(`쓴 파일: ${opt.out}`); } else process.stdout.write(text); };

  if (opt.tagMessage) {
    try { emit(fastTagMessage(root, opt.tagMessage, { at: opt.at, base: opt.base }).text); return 0; }
    catch (e) { console.error(e.message); return 2; }
  }
  let repo;
  try { repo = readRepo(root, opt.base); } catch (e) { console.error(e.message); return 2; }
  const assigned = assignPrs(repo.tags, repo.fp, repo.merges, repo.reachOf);

  if (opt.release) {
    const entry = assigned.entries.find((e) => e.tag === opt.release);
    if (!entry) { console.error(`태그 ${opt.release}가 없다 — 태그를 만들어 push한 뒤 git fetch origin --tags`); return 2; }
    let exists;
    try { exists = ok('gh', ['release', 'view', opt.release, '--json', 'tagName'], { cwd: root }); run('gh', ['auth', 'status'], { cwd: root }); }
    catch (e) { console.error(`gh를 쓸 수 없다 — gh 로그인·권한을 확인한다\n${String(e.stderr ?? e.message).trim()}`); return 2; }
    try { console.log(`${exists ? '고침' : '만듦'}  ${publishRelease(root, entry, repo, cfg, exists)}`); return 0; }
    catch (err) { console.error(`실패  ${entry.tag} — ${String(err.stderr || err.message).trim()}`); return 1; }
  }
  emit(renderChangelog(assigned, repo.url, opt.limit));
  return 0;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exitCode = main(process.argv);
