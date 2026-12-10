#!/usr/bin/env node
// Bring the latest shared branch into the current work branch and settle the conflicts that need no judgment.
// The agent runs this before a PR goes to review and when it resumes a work branch; merge-pr.mjs runs it again right before merging.
//
//   node <docs>/kit/tools/sync.mjs              merge origin/<shared> into this branch, settle mechanical conflicts, check documents, commit, push
//   node <docs>/kit/tools/sync.mjs --check      predict only (touches nothing): which files would conflict with the shared branch and with
//                                               every other open PR (gh), which settle by themselves, who changed them
//   node <docs>/kit/tools/sync.mjs --continue   after fixing the remaining conflicts by hand (merge left in place): check, commit, push
//   options: --base <branch> (shared branch, default config.json shared_branch) · --keep (leave a judgment conflict in place — default for the merge admin)
//            · --abort (undo the merge on a judgment conflict — default for everyone else) · --no-push · --no-fetch
//
// Settled automatically:
//   one-entry-per-line JSON (config.json sync.json_line_files)
//                                                three-way by key; a key both sides changed needs judgment — the report shows a
//                                                suggested merge inside its one-line object / flat-array value
//   Markdown table rows and list items           three-way by row key (first cell) / item line — both sides editing the same lines needs judgment
// Everything else (code, prose, binaries, modify/delete) needs judgment.
// Generated indexes are not committed (<docs>/.index/), so they never conflict.
// Exit codes: 0 synced or already up to date · 1 judgment needed (merge undone, or left in place with --keep) · 2 cannot start.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCS, TOOLS, TOOLS_ABS, loadConfig } from './config.mjs';
import { parseFrontMatter } from './frontmatter.mjs';
import { globMatcher } from './specmap.mjs';

const SPECMAP = path.join(TOOLS_ABS, 'specmap.mjs');

// ---------------------------------------------------------------- pure part (sync.test.mjs)

/** json = a one-entry-per-line JSON file named by config (globs) · md = Markdown outside SOURCES · other = needs judgment. */
export function categoryOf(file, jsonLineFiles = []) {
  if (jsonLineFiles.some((g) => globMatcher(g).test(file))) return 'json';
  if (file.endsWith('.md') && !file.startsWith(`${DOCS}/SOURCES/`)) return 'md';
  return 'other';
}

/** Split `git merge-file --diff3 -L ours -L base -L theirs` output into text and conflict segments. */
export function parseConflicts(text) {
  const lines = text.split('\n');
  const segs = [];
  let plain = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== '<<<<<<< ours') { plain.push(lines[i]); continue; }
    const hunk = { ours: [], base: [], theirs: [] };
    let part = 'ours';
    let j = i + 1;
    for (; j < lines.length; j++) {
      const l = lines[j];
      if (part === 'ours' && l === '||||||| base') { part = 'base'; continue; }
      if ((part === 'ours' || part === 'base') && l === '=======') { part = 'theirs'; continue; }
      if (part === 'theirs' && l === '>>>>>>> theirs') break;
      hunk[part].push(l);
    }
    if (j >= lines.length) return null; // unterminated marker — not ours to read
    if (plain.length) segs.push({ type: 'text', lines: plain });
    plain = [];
    segs.push({ type: 'conflict', ...hunk });
    i = j;
  }
  if (plain.length) segs.push({ type: 'text', lines: plain });
  return segs;
}

const MARKER = /^(?:<{7}|>{7}|\|{7})(?: |$)/m;
const JSON_ENTRY = /^\s*"((?:[^"\\]|\\.)*)"\s*:\s*(.*?)\s*$/;
const MD_ROW = /^\s*\|([^|]*)\|/;
const MD_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+\S/;

/** Key of a one-line JSON entry (`"key": value,`), null for structure lines (braces, openers, blanks). */
export function jsonKey(line) {
  const m = JSON_ENTRY.exec(line);
  if (!m) return null;
  const value = m[2].replace(/,$/, '');
  if (value === '' || value.endsWith('{') || value.endsWith('[')) return null;
  return m[1];
}

/** Key of a Markdown table row (first cell) or list item (the whole line), null for anything else. */
export function mdKey(line) {
  if (MD_ROW.test(line)) {
    const first = MD_ROW.exec(line)[1].trim();
    if (/^:?-{3,}:?$/.test(first)) return null; // table separator
    return `row:${first}`;
  }
  if (MD_ITEM.test(line)) return `item:${line.trim()}`;
  return null;
}

const normJson = (l) => l.trim().replace(/,$/, '');
const normMd = (l) => l.trim();

function splitTrailingBlank(lines) {
  let end = lines.length;
  while (end > 0 && lines[end - 1].trim() === '') end--;
  return [lines.slice(0, end), lines.length - end];
}

function keyed(lines, keyOf, norm) {
  const map = new Map();
  const order = [];
  for (const line of lines) {
    const k = keyOf(line);
    if (k === null || map.has(k)) return null; // structure line or duplicate key inside the hunk
    map.set(k, { line, norm: norm(line) });
    order.push(k);
  }
  return { map, order };
}

/**
 * Three-way merge of one conflict hunk whose lines are all keyed entries (JSON entries, table rows, list items).
 * Returns { ok: true, lines } or { ok: false, reason }.
 * `lineKeyed(k)` marks keys that are the whole line (list items): there "both sides changed base lines" is an edit of the
 * same text, which needs judgment even though the keys differ.
 */
export function mergeKeyedHunk(hunk, keyOf, norm, lineKeyed = () => false, mergeLine = null) {
  const [oursBody, oursBlank] = splitTrailingBlank(hunk.ours);
  const [theirsBody, theirsBlank] = splitTrailingBlank(hunk.theirs);
  const [baseBody] = splitTrailingBlank(hunk.base);
  const O = keyed(oursBody, keyOf, norm);
  const T = keyed(theirsBody, keyOf, norm);
  const B = keyed(baseBody, keyOf, norm);
  if (!O || !T || !B) return { ok: false, reason: '표·목록·키 줄이 아닌 줄이 겹침 (문장·구조 수정)' };

  const changedBy = (side) => B.order.some((k) => lineKeyed(k) && (!side.map.has(k) || side.map.get(k).norm !== B.map.get(k).norm));
  const addedBy = (side) => side.order.some((k) => !B.map.has(k));
  if (changedBy(O) && changedBy(T) && addedBy(O) && addedBy(T)) return { ok: false, reason: '같은 줄을 양쪽이 고침' };

  const out = []; // { key, line }
  for (const k of O.order) {
    const o = O.map.get(k); const t = T.map.get(k); const b = B.map.get(k);
    if (t) {
      if (o.norm === t.norm || (b && b.norm === t.norm)) out.push({ key: k, line: o.line });
      else if (b && b.norm === o.norm) out.push({ key: k, line: t.line });
      else {
        // same key changed on both sides: a value merge is only a suggestion — the text can merge while the meaning
        // does not (PR #87: a flag added by one side on a key the other side had just wired up)
        const merged = mergeLine ? mergeLine(o.line, b?.line ?? null, t.line) : null;
        const name = k.replace(/^(row|item):/, '');
        if (merged === null) return { ok: false, reason: `같은 항목을 양쪽이 다르게 고침: ${name}` };
        return { ok: false, reason: `같은 키를 양쪽이 고침: ${name} — 값 안까지 합친 제안(뜻을 확인): ${merged.trim()}` };
      }
    } else if (b) {
      if (b.norm !== o.norm) return { ok: false, reason: `한쪽은 고치고 한쪽은 지움: ${k.replace(/^(row|item):/, '')}` };
      // theirs removed it, ours left it alone → removed
    } else out.push({ key: k, line: o.line, oursNew: true }); // added by ours
  }
  for (let i = 0; i < T.order.length; i++) {
    const k = T.order[i];
    if (O.map.has(k)) continue;
    const t = T.map.get(k); const b = B.map.get(k);
    if (b) {
      if (b.norm !== t.norm) return { ok: false, reason: `한쪽은 고치고 한쪽은 지움: ${k.replace(/^(row|item):/, '')}` };
      continue; // ours removed it, theirs left it alone → removed
    }
    // added by theirs: after the nearest preceding theirs key already in the result (and after what ours added
    // right there — both appended at the same place reads ours, then theirs), else at the end
    let at = out.length;
    for (let p = i - 1; p >= 0; p--) {
      const idx = out.findIndex((e) => e.key === T.order[p]);
      if (idx >= 0) { at = idx + 1; break; }
    }
    while (at < out.length && out[at].oursNew) at++;
    out.splice(at, 0, { key: k, line: t.line });
  }
  const blanks = Math.max(oursBlank, theirsBlank);
  return { ok: true, lines: [...out.map((e) => e.line), ...Array(blanks).fill('')] };
}

/** One-line JSON value in the one-entry-per-line style: `{"k": v, "k2": v2}` · `[a, b]`. */
export function formatJsonValue(v) {
  if (Array.isArray(v)) return `[${v.map(formatJsonValue).join(', ')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${formatJsonValue(x)}`).join(', ')}}`;
  return JSON.stringify(v);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isFlatArray = (x) => Array.isArray(x) && x.every((y) => y === null || typeof y !== 'object');

/** Three-way merge of JSON values: objects by key (recursively), flat arrays by item. `base` undefined = absent. */
export function mergeJsonValue(ours, base, theirs) {
  if (same(ours, theirs) || (base !== undefined && same(base, theirs))) return { ok: true, value: ours };
  if (base !== undefined && same(base, ours)) return { ok: true, value: theirs };
  if (isObj(ours) && isObj(theirs) && (base === undefined || isObj(base))) {
    const B = base ?? {};
    const value = {};
    for (const k of [...Object.keys(ours), ...Object.keys(theirs).filter((x) => !(x in ours))]) {
      const inO = k in ours; const inT = k in theirs; const inB = k in B;
      if (inO && inT) {
        const r = mergeJsonValue(ours[k], inB ? B[k] : undefined, theirs[k]);
        if (!r.ok) return r;
        value[k] = r.value;
      } else if (inB) {
        if (!same(B[k], inO ? ours[k] : theirs[k])) return { ok: false }; // one side removed, the other changed
      } else value[k] = inO ? ours[k] : theirs[k];
    }
    return { ok: true, value };
  }
  if (isFlatArray(ours) && isFlatArray(theirs) && (base === undefined || isFlatArray(base))) {
    const key = (x) => JSON.stringify(x);
    const B = new Set((base ?? []).map(key)); const O = new Set(ours.map(key)); const T = new Set(theirs.map(key));
    if (O.size !== ours.length || T.size !== theirs.length) return { ok: false }; // repeated items — position matters
    const value = ours.filter((x) => !(B.has(key(x)) && !T.has(key(x))));
    for (let i = 0; i < theirs.length; i++) {
      const x = theirs[i];
      if (O.has(key(x)) || B.has(key(x))) continue;
      let at = value.length;
      for (let p = i - 1; p >= 0; p--) {
        const idx = value.findIndex((y) => key(y) === key(theirs[p]));
        if (idx >= 0) { at = idx + 1; break; }
      }
      while (at < value.length && !B.has(key(value[at])) && !T.has(key(value[at]))) at++;
      value.splice(at, 0, x);
    }
    return { ok: true, value };
  }
  return { ok: false };
}

/** Same key changed on both sides of a one-line JSON entry — merge the values when they are objects/flat arrays in house style. */
export function mergeJsonLine(oursLine, baseLine, theirsLine) {
  const parse = (line) => {
    if (line === null) return { ok: true, value: undefined };
    const m = JSON_ENTRY.exec(line);
    if (!m) return { ok: false };
    const text = m[2].replace(/,$/, '');
    try {
      const value = JSON.parse(text);
      return formatJsonValue(value) === text ? { ok: true, value } : { ok: false }; // only values that round-trip unchanged
    } catch { return { ok: false }; }
  };
  const o = parse(oursLine); const b = parse(baseLine); const t = parse(theirsLine);
  if (!o.ok || !b.ok || !t.ok) return null;
  const r = mergeJsonValue(o.value, b.value, t.value);
  if (!r.ok) return null;
  const head = /^(\s*"(?:[^"\\]|\\.)*"\s*:\s*)/.exec(oursLine)[1];
  return `${head}${formatJsonValue(r.value)}${/,\s*$/.test(oursLine) ? ',' : ''}`;
}

/** Make trailing commas of one-line JSON entries match what follows (a closing bracket or another member). */
export function fixJsonCommas(lines) {
  const out = [...lines];
  for (let i = 0; i < out.length; i++) {
    if (jsonKey(out[i]) === null) continue;
    let j = i + 1;
    while (j < out.length && out[j].trim() === '') j++;
    const next = j < out.length ? out[j].trim() : '';
    const closes = next.startsWith('}') || next.startsWith(']');
    const hasComma = /,\s*$/.test(out[i]);
    if (closes && hasComma) out[i] = out[i].replace(/,(\s*)$/, '$1');
    else if (!closes && next !== '' && !hasComma) out[i] = out[i].replace(/(\s*)$/, ',$1');
  }
  return out;
}

/**
 * Settle a merged text (diff3 markers) of one file. Returns { ok, text, how } or { ok: false, reason }.
 * `kind` is 'json' or 'md'.
 */
export function settleText(merged, kind) {
  const crlf = merged.includes('\r\n');
  const segs = parseConflicts(crlf ? merged.replace(/\r\n/g, '\n') : merged);
  if (!segs) return { ok: false, reason: '충돌 표시를 읽지 못함' };
  const keyOf = kind === 'json' ? jsonKey : mdKey;
  const norm = kind === 'json' ? normJson : normMd;
  const lineKeyed = kind === 'md' ? (k) => k.startsWith('item:') : () => false;
  const lines = [];
  let hunks = 0;
  for (const s of segs) {
    if (s.type === 'text') { lines.push(...s.lines); continue; }
    hunks++;
    const r = mergeKeyedHunk(s, keyOf, norm, lineKeyed, kind === 'json' ? mergeJsonLine : null);
    if (!r.ok) return r;
    lines.push(...r.lines);
  }
  const out = kind === 'json' ? fixJsonCommas(lines) : lines;
  const text = out.join('\n');
  if (MARKER.test(text)) return { ok: false, reason: '충돌 표시가 남음' };
  if (kind === 'json') {
    try { JSON.parse(text); } catch (e) { return { ok: false, reason: `합친 JSON이 올바르지 않음 (${e.message})` }; }
  }
  return { ok: true, text: crlf ? text.replace(/\n/g, '\r\n') : text, how: kind === 'json' ? `양쪽 키 합침 (${hunks}곳)` : `양쪽 행·항목 합침 (${hunks}곳)` };
}

// ---------------------------------------------------------------- git part

function git(args, opts = {}) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024, ...opts });
}

function gitOk(args) {
  try { git(args); return true; } catch { return false; }
}

function tryGit(args) {
  try { return { code: 0, out: git(args) }; } catch (e) { return { code: e.status ?? 1, out: String(e.stdout ?? ''), err: String(e.stderr ?? '') }; }
}

function blob(spec) {
  try { return execFileSync('git', ['cat-file', 'blob', spec], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 }); } catch { return null; }
}

/** Three-way text merge of blob contents with diff3 markers; null side = missing. */
function mergeBlobs(ours, base, theirs) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-'));
  try {
    const files = ['ours', 'base', 'theirs'].map((n) => path.join(dir, n));
    fs.writeFileSync(files[0], ours); fs.writeFileSync(files[1], base ?? ''); fs.writeFileSync(files[2], theirs);
    const r = tryGit(['merge-file', '-p', '--diff3', '-L', 'ours', '-L', 'base', '-L', 'theirs', ...files]);
    return r.out;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const CODE_FILE = /\.(?:[cm]?[jt]sx?|py|java|kt|swift|go|rs|rb|php|cs|c|cc|cpp|h|hpp|gd|lua|sh|ps1|sql|vue|svelte|tscn|tres|godot)$/;

/**
 * Decide one conflicted file. `ours`/`base`/`theirs` are contents (null = absent on that side).
 * Returns { auto: true, how, text } or { auto: false, reason }.
 */
export function settleFile(file, ours, base, theirs, jsonLineFiles = []) {
  const cat = categoryOf(file, jsonLineFiles);
  if (ours === null || theirs === null) return { auto: false, reason: '한쪽은 고치고 한쪽은 지움' };
  if (cat === 'other') return { auto: false, reason: CODE_FILE.test(file) ? '코드 충돌' : '판단이 필요한 파일' };
  if (ours.includes('\0') || theirs.includes('\0')) return { auto: false, reason: '바이너리' };
  const r = settleText(mergeBlobs(ours, base, theirs), cat);
  return r.ok ? { auto: true, how: r.how, text: r.text } : { auto: false, reason: r.reason };
}

function repoRoot() {
  return git(['rev-parse', '--show-toplevel']).trim();
}

/** Team handle of this PC's git user (team/*.md emails) and the merge admin (config.json `merge_admin`). */
export function roles(root, cfg) {
  const admin = cfg.merge_admin || null;
  const handles = new Map();
  const teamDir = path.join(root, DOCS, 'team');
  if (fs.existsSync(teamDir)) {
    for (const f of fs.readdirSync(teamDir).filter((n) => n.endsWith('.md'))) {
      const { data } = parseFrontMatter(fs.readFileSync(path.join(teamDir, f), 'utf8'));
      if (!data?.handle) continue;
      const emails = Array.isArray(data.emails) ? data.emails : String(data.emails ?? '').replace(/[[\]]/g, '').split(',');
      for (const e of emails.map((x) => String(x).trim().toLowerCase()).filter(Boolean)) handles.set(e, data.handle);
    }
  }
  let me = null;
  try { me = handles.get(git(['config', 'user.email']).trim().toLowerCase()) ?? null; } catch { /* no identity */ }
  return { admin, me, handleOf: (email) => handles.get(String(email).trim().toLowerCase()) ?? null };
}

/** PRs merged into the shared branch since `from`, and per file the PRs / people that changed it there. */
function developSide(from, to, handleOf) {
  const prs = [];
  for (const s of git(['log', '--first-parent', '--format=%s', `${from}..${to}`]).split('\n')) {
    const m = /^Merge pull request #(\d+) from [^/]+\/(\S+)/.exec(s);
    if (m) prs.push({ n: m[1], branch: m[2] });
  }
  const touched = (file) => {
    const who = new Set(); const nums = new Set();
    for (const l of git(['log', '--format=%ae%x09%s', `${from}..${to}`, '--', file]).split('\n').filter(Boolean)) {
      const [email, subject] = l.split('\t');
      const h = handleOf(email); if (h) who.add(h);
      const m = /#(\d+)/.exec(subject ?? ''); if (m) nums.add(m[1]);
    }
    for (const l of git(['log', '--first-parent', '-m', '--format=%s', `${from}..${to}`, '--', file]).split('\n')) {
      const m = /^Merge pull request #(\d+)/.exec(l); if (m) nums.add(m[1]);
    }
    return { who: [...who], prs: [...nums] };
  };
  return { prs, touched };
}

function specmap(root, cmd) {
  try {
    const out = execFileSync(process.execPath, [SPECMAP, cmd, '--root', root], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, out };
  } catch (e) { return { ok: false, out: `${e.stdout ?? ''}${e.stderr ?? ''}` }; }
}

const say = (...l) => console.log(...l);

function describeOwners(t) {
  const parts = [];
  if (t.prs.length) parts.push(t.prs.map((n) => `#${n}`).join(' '));
  if (t.who.length) parts.push(t.who.join(', '));
  return parts.length ? ` — 공유 브랜치 쪽 변경: ${parts.join(' · ')}` : '';
}

function commitAndPush(root, opt, branch, prs, settled) {
  // check exits non-zero on any document error — only a missing "specmap check" line means the tool itself failed
  const built = specmap(root, 'check');
  if (!built.ok && !/specmap check/.test(built.out)) { say('specmap check 실행 실패:'); say(built.out.trim()); return 1; }
  if (!built.ok) {
    // errors in files this branch brings (differ from the shared branch) block; the rest came with the shared branch
    const mine = new Set(git(['diff', '--cached', '--name-only', `origin/${opt.base}`]).split('\n').filter(Boolean));
    const errors = built.out.split('\n').filter((l) => /\[E-[A-Z]+\]/.test(l));
    const fileOf = (l) => (/\[E-[A-Z]+\]\s+([^\s:]+)/.exec(l) ?? [])[1] ?? '';
    const blocking = errors.filter((l) => mine.has(fileOf(l)) || !fileOf(l));
    const inherited = errors.filter((l) => !blocking.includes(l));
    if (inherited.length) say(`참고 — ${opt.base}에 이미 있는 문서 오류 ${inherited.length}개 (이 브랜치 탓이 아님):\n${inherited.map((l) => l.trim()).join('\n')}`);
    if (blocking.length || !errors.length) {
      say(`specmap check 오류 — 합친 상태에 이 브랜치의 문서 오류가 있다. 고친 뒤 \`node ${TOOLS}/sync.mjs --continue\`:`);
      say((blocking.length ? blocking : built.out.split('\n').slice(-20)).map((l) => l.trim()).join('\n'));
      return 1;
    }
  }
  if (git(['diff', '--name-only', '--diff-filter=U']).trim()) { say('아직 풀리지 않은 충돌이 있다.'); return 1; }
  const nums = prs.map((p) => `#${p.n}`);
  const subject = `merge: origin/${opt.base}${nums.length ? ` (${nums.slice(0, 8).join(', ')}${nums.length > 8 ? ', …' : ''})` : ''} into ${branch} — sync`;
  const body = settled.length ? `\n\nsync.mjs 자동 해소:\n${settled.map((s) => `- ${s.file}: ${s.how}`).join('\n')}\n` : '\n';
  const msgFile = path.join(os.tmpdir(), `sync-msg-${process.pid}.txt`);
  fs.writeFileSync(msgFile, subject + body);
  try { git(['commit', '-q', '-F', msgFile], { stdio: ['ignore', 'pipe', 'pipe'] }); } finally { fs.rmSync(msgFile, { force: true }); }
  say(`커밋: ${subject}`);
  if (opt.push) {
    const r = tryGit(['push', '-q', 'origin', `HEAD:refs/heads/${branch}`]);
    if (r.code !== 0) { say('push 실패 — 원격 작업 브랜치에 다른 커밋이 있으면 그것부터 받는다:'); say(r.err.trim()); return 1; }
    say(`push: origin/${branch}`);
  }
  say(`다음: 입력이 바뀌지 않은 관련 검사는 통과 기록을 그대로 쓴다 — \`node ${TOOLS}/checks.mjs --check\`가 다시 돌릴 검사를 알려 준다 (procedures/validation.md).`);
  return 0;
}

/**
 * Conflicts this branch would have with every other open PR (informational — whoever merges first goes first).
 * Only files both sides changed against the shared branch count, so a PR that is merely behind the shared branch
 * does not show the shared branch's own changes as "conflicts".
 */
function openPrPreview(branch, target, jsonLineFiles) {
  let prs;
  try {
    prs = JSON.parse(execFileSync('gh', ['pr', 'list', '--state', 'open', '--limit', '100', '--json', 'number,headRefName,isDraft,author'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch { say('열린 PR 대조 생략 — gh를 쓸 수 없다'); return; }
  const changed = (a, b) => new Set(tryGit(['diff', '--name-only', `${a}...${b}`]).out.split('\n').filter(Boolean));
  const mine = changed(target, 'HEAD');
  const lines = [];
  for (const pr of prs) {
    if (pr.headRefName === branch) continue;
    const ref = `origin/${pr.headRefName}`;
    if (!gitOk(['rev-parse', '--verify', '-q', ref])) continue;
    const theirs = changed(target, ref);
    const both = [...mine].filter((f) => theirs.has(f));
    if (!both.length) continue;
    const conflicted = new Set(tryGit(['merge-tree', '--write-tree', '--name-only', '--no-messages', 'HEAD', ref]).out.split('\n').slice(1).filter(Boolean));
    const mb = tryGit(['merge-base', 'HEAD', ref]).out.trim();
    for (const f of both.filter((x) => conflicted.has(x))) {
      const s = settleFile(f, blob(`HEAD:${f}`), mb ? blob(`${mb}:${f}`) : null, blob(`${ref}:${f}`), jsonLineFiles);
      lines.push(`  #${pr.number} (${pr.author?.login ?? '?'}${pr.isDraft ? ', 초안' : ''}) ${f} — ${s.auto ? `자동 해소 예상: ${s.how}` : `판단 필요: ${s.reason}`}`);
    }
  }
  if (!lines.length) { say('열린 PR과 충돌 예상 없음.'); return; }
  say('열린 PR과 충돌 예상 (참고 — 먼저 merge하는 쪽이 먼저, 나중 쪽이 받아 푼다. 판단 필요면 그 PR 담당자와 순서를 맞춘다):');
  for (const l of lines) say(l);
}

function main(argv) {
  const args = argv.slice(2);
  const opt = { base: null, check: false, cont: false, keep: null, push: true, fetch: true };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--base') opt.base = args[++i];
    else if (a === '--check') opt.check = true;
    else if (a === '--continue') opt.cont = true;
    else if (a === '--keep') opt.keep = true;
    else if (a === '--abort') opt.keep = false;
    else if (a === '--no-push') opt.push = false;
    else if (a === '--no-fetch') opt.fetch = false;
    else { console.error(`모르는 옵션: ${a}`); return 2; }
  }
  let root;
  try { root = repoRoot(); } catch { console.error('git 저장소 안에서 실행한다'); return 2; }
  process.chdir(root);
  let cfg;
  try { cfg = loadConfig(root); } catch (e) { console.error(e.message); return 2; }
  opt.base ??= cfg.shared_branch;
  const jsonLineFiles = cfg.sync.json_line_files;
  const protectedBranches = new Set([opt.base, cfg.shared_branch, cfg.release_branch, 'main', 'master']);
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  if (branch === 'HEAD' || protectedBranches.has(branch)) { console.error(`작업 브랜치에서 실행한다 (지금: ${branch})`); return 2; }
  const { admin, me, handleOf } = roles(root, cfg);
  const keep = opt.keep ?? (admin !== null && me === admin);
  const target = `origin/${opt.base}`;
  const merging = fs.existsSync(path.join(git(['rev-parse', '--git-dir']).trim(), 'MERGE_HEAD'));

  if (opt.cont) {
    if (!merging) { console.error('이어 할 merge가 없다'); return 2; }
    const left = git(['diff', '--name-only', '--diff-filter=U']).trim();
    if (left) { say('아직 풀리지 않은 충돌 (고친 뒤 git add):'); say(left); return 1; }
    const marked = git(['diff', '--cached', '--name-only']).split('\n').filter(Boolean)
      .filter((f) => fs.existsSync(f) && fs.statSync(f).isFile() && fs.statSync(f).size < 8 * 1024 * 1024 && MARKER.test(fs.readFileSync(f, 'utf8')));
    if (marked.length) { say('충돌 표시(<<<<<<<)가 남은 파일:'); say(marked.join('\n')); return 1; }
    const mb = git(['merge-base', 'HEAD', 'MERGE_HEAD']).trim();
    return commitAndPush(root, opt, branch, developSide(mb, 'MERGE_HEAD', handleOf).prs, []);
  }
  if (merging) { console.error('진행 중인 merge가 있다 — 고쳤으면 --continue, 버리려면 git merge --abort'); return 2; }
  if (!opt.check && git(['status', '--porcelain', '--untracked-files=no']).trim()) { console.error('커밋하지 않은 변경이 있다 — 먼저 커밋한다'); return 2; }

  const fetchArgs = opt.check ? ['fetch', '-q', '--prune', 'origin'] : ['fetch', '-q', 'origin', opt.base]; // --check also reads open PR branches
  if (opt.fetch && !gitOk(fetchArgs)) say('git fetch 실패 — 마지막으로 받은 원격 상태로 진행한다');
  if (!gitOk(['rev-parse', '--verify', '-q', target])) { console.error(`${target} 이 없다`); return 2; }

  if (opt.check) {
    let code = 0;
    if (gitOk(['merge-base', '--is-ancestor', target, 'HEAD'])) say(`${opt.base}: 이미 최신 — ${target}이 이 브랜치에 들어 있다.`);
    else {
      const mb = git(['merge-base', 'HEAD', target]).trim();
      const side = developSide(mb, target, handleOf);
      say(`sync 미리 보기: ${target} → ${branch}${side.prs.length ? ` (${opt.base}에 새로 들어온 PR: ${side.prs.map((p) => `#${p.n}`).join(' ')})` : ''}`);
      const files = tryGit(['merge-tree', '--write-tree', '--name-only', '--no-messages', 'HEAD', target]).out.split('\n').slice(1).filter(Boolean);
      let judgment = 0;
      for (const f of files) {
        const s = settleFile(f, blob(`HEAD:${f}`), blob(`${mb}:${f}`), blob(`${target}:${f}`), jsonLineFiles);
        if (s.auto) say(`  자동 해소 예상  ${f} — ${s.how}`);
        else { judgment++; say(`  판단 필요      ${f} — ${s.reason}${describeOwners(side.touched(f))}`); }
      }
      say(!files.length ? '예상: 충돌 없음 — 그대로 합쳐진다.' : judgment ? `예상: 판단이 필요한 충돌 ${judgment}개.` : '예상: 모두 자동으로 풀린다.');
      code = judgment ? 1 : 0;
    }
    openPrPreview(branch, target, jsonLineFiles);
    return code;
  }

  if (gitOk(['merge-base', '--is-ancestor', target, 'HEAD'])) { say(`이미 최신 — ${target}이 이 브랜치에 들어 있다.`); return 0; }
  const mb = git(['merge-base', 'HEAD', target]).trim();
  const side = developSide(mb, target, handleOf);
  say(`sync: ${target} → ${branch}${side.prs.length ? ` (${opt.base}에 새로 들어온 PR: ${side.prs.map((p) => `#${p.n}`).join(' ')})` : ''}`);

  const m = tryGit(['merge', '--no-ff', '--no-commit', target]);
  if (m.code !== 0 && !fs.existsSync(path.join(git(['rev-parse', '--git-dir']).trim(), 'MERGE_HEAD'))) {
    say('merge를 시작하지 못함:'); say((m.err || m.out).trim()); return 2;
  }
  const settled = []; const judgment = [];
  const unmerged = [...new Set(git(['diff', '--name-only', '--diff-filter=U']).split('\n').filter(Boolean))];
  for (const f of unmerged) {
    const s = settleFile(f, blob(`:2:${f}`), blob(`:1:${f}`), blob(`:3:${f}`), jsonLineFiles);
    if (s.auto) {
      fs.writeFileSync(f, s.text); git(['add', '--', f]);
      settled.push({ file: f, how: s.how });
    } else judgment.push({ file: f, reason: s.reason, owners: side.touched(f) });
  }
  for (const s of settled) say(`  자동 해소  ${s.file} — ${s.how}`);
  if (!judgment.length) {
    const code = commitAndPush(root, opt, branch, side.prs, settled);
    if (code !== 0 && !keep && fs.existsSync(path.join(git(['rev-parse', '--git-dir']).trim(), 'MERGE_HEAD'))) {
      git(['merge', '--abort']);
      say(`merge를 취소했다 — 이 브랜치는 sync 전 그대로다. 관리자${admin ? `(${admin})` : ''}에게 넘긴다.`);
    } else if (code !== 0 && fs.existsSync(path.join(git(['rev-parse', '--git-dir']).trim(), 'MERGE_HEAD'))) {
      say(`merge를 그대로 두었다 — 고친 뒤 \`node ${TOOLS}/sync.mjs --continue\`.`);
    }
    return code;
  }

  say(`판단이 필요한 충돌 ${judgment.length}개:`);
  for (const j of judgment) say(`  ${j.file} — ${j.reason}${describeOwners(j.owners)}`);
  if (keep) {
    say(`merge를 그대로 두었다 — 충돌 표시(<<<<<<<)가 남은 파일을 양쪽 의도를 살려 고치고 git add 한 뒤 \`node ${TOOLS}/sync.mjs --continue\`.`);
    say('어느 동작이 맞는지 판단이 필요하면 작성자에게 묻는다 (procedures/merge.md).');
  } else {
    git(['merge', '--abort']);
    say(`merge를 취소했다 — 이 브랜치는 sync 전 그대로다. 관리자${admin ? `(${admin})` : ''}에게 넘긴다: PR에 위 목록을 적는다.`);
    say(`(직접 풀려면 \`node ${TOOLS}/sync.mjs --keep\`)`);
  }
  return 1;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exitCode = main(process.argv);
