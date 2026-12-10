// 킷 도구 공통 — 문서 폴더 위치와 프로젝트 설정(<문서 폴더>/config.json).
//
// 도구는 자기 위치에서 문서 폴더를 찾는다 (폴더 이름을 코드에 적지 않는다):
//   <문서 폴더>/kit/tools/x.mjs → 두 단계 위 (부모 폴더 이름이 kit일 때)
//   <문서 폴더>/tools/x.mjs     → 한 단계 위 (옛 배치)
// 문서 폴더는 저장소 루트 바로 아래에 있다고 본다 — 함수는 `root`(저장소 루트)를 받고 `<root>/<DOCS>`를 읽는다.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const posix = (p) => p.split(path.sep).join('/');

/** Absolute path of the tools folder (this file's folder). */
export const TOOLS_ABS = path.dirname(fileURLToPath(import.meta.url));
const toolsParent = path.dirname(TOOLS_ABS);
/** Absolute path of the docs folder this tool set belongs to. */
export const DOCS_ABS = path.basename(toolsParent) === 'kit' ? path.dirname(toolsParent) : toolsParent;
/** Docs folder name — e.g. vibecode-kit (an existing project may keep another name). */
export const DOCS = path.basename(DOCS_ABS);
/** Repository root the tools run on unless `--root` says otherwise. */
export const DEFAULT_ROOT = path.dirname(DOCS_ABS);
/** Tools folder as written in commands and messages — e.g. vibecode-kit/kit/tools. */
export const TOOLS = posix(path.relative(DEFAULT_ROOT, TOOLS_ABS));
export const CONFIG_FILE = `${DOCS}/config.json`;

/** Work branch kinds. `feat` raises MINOR, everything else PATCH. */
export const BRANCH_KINDS = ['feat', 'fix', 'tune', 'docs', 'chore', 'refactor', 'perf', 'test'];
const KINDS_RE = BRANCH_KINDS.join('|');
/** `<kind>/<wi-id>` — group 1 kind, group 2 work item id. */
export const WORK_BRANCH_RE = new RegExp(`^(${KINDS_RE})/(wi-\\d{8}-[a-z0-9-]+)$`);
/** `<kind>/<anything>` — a work branch with or without a work item (simple changes have none). */
export const KIND_BRANCH_RE = new RegExp(`^(${KINDS_RE})/(.+)$`);

export const DEFAULTS = Object.freeze({
  shared_branch: 'develop',
  release_branch: 'main',
  merge_admin: '',
  always_load: { files: ['AGENTS.md', 'CLAUDE.md'], budget_chars: 10000 },
  version: { files: [], bump_paths: [] },
  checks: [],
  sync: { json_line_files: [] },
});

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const strList = (v, where) => {
  if (v === undefined || v === null) return [];
  const list = Array.isArray(v) ? v : [v];
  for (const x of list) if (typeof x !== 'string' || !x.trim()) throw new Error(`${CONFIG_FILE}: ${where}는 문자열 목록이어야 한다`);
  return list.map((x) => x.trim().replace(/\\/g, '/').replace(/^\.\//, ''));
};
const branchName = (v, where, fallback) => {
  if (v === undefined || v === null || v === '') return fallback;
  if (typeof v !== 'string' || !/^[\w./-]+$/.test(v) || v.startsWith('-')) throw new Error(`${CONFIG_FILE}: ${where} 값 오류: ${v}`);
  return v;
};

/** Validate and fill defaults. Throws with the config path in the message. */
export function normalizeConfig(raw = {}) {
  if (!isObj(raw)) throw new Error(`${CONFIG_FILE}: 최상위는 객체여야 한다`);
  const al = isObj(raw.always_load) ? raw.always_load : {};
  const budget = al.budget_chars === undefined ? DEFAULTS.always_load.budget_chars : Number(al.budget_chars);
  if (!Number.isFinite(budget) || budget <= 0) throw new Error(`${CONFIG_FILE}: always_load.budget_chars는 양수여야 한다`);
  const ver = isObj(raw.version) ? raw.version : {};
  const files = (Array.isArray(ver.files) ? ver.files : []).map((f, i) => {
    const e = typeof f === 'string' ? { path: f } : f;
    if (!isObj(e) || typeof e.path !== 'string' || !e.path.trim()) throw new Error(`${CONFIG_FILE}: version.files[${i}].path가 없다`);
    const out = { path: e.path.trim().replace(/\\/g, '/').replace(/^\.\//, '') };
    if (e.json !== undefined && e.pattern !== undefined) throw new Error(`${CONFIG_FILE}: version.files[${i}]는 json과 pattern 중 하나만 쓴다`);
    if (e.json !== undefined) {
      out.json = strList(e.json, `version.files[${i}].json`);
      if (!out.json.length) throw new Error(`${CONFIG_FILE}: version.files[${i}].json이 비었다`);
    }
    if (e.pattern !== undefined) {
      if (typeof e.pattern !== 'string') throw new Error(`${CONFIG_FILE}: version.files[${i}].pattern은 문자열이어야 한다`);
      let groups;
      try { groups = new RegExp(`${e.pattern}|`).exec('').length - 1; } catch (err) { throw new Error(`${CONFIG_FILE}: version.files[${i}].pattern 정규식 오류 — ${err.message}`); }
      if (groups !== 1) throw new Error(`${CONFIG_FILE}: version.files[${i}].pattern에는 버전을 잡는 묶음(괄호)이 하나 있어야 한다`);
      out.pattern = e.pattern;
    }
    return out;
  });
  const seen = new Set();
  const checks = (Array.isArray(raw.checks) ? raw.checks : []).map((c, i) => {
    if (!isObj(c) || typeof c.id !== 'string' || !/^[a-z0-9][a-z0-9._-]*$/i.test(c.id)) throw new Error(`${CONFIG_FILE}: checks[${i}].id 값 오류 (영숫자·점·밑줄·하이픈)`);
    if (seen.has(c.id)) throw new Error(`${CONFIG_FILE}: checks id 중복: ${c.id}`);
    seen.add(c.id);
    if (typeof c.run !== 'string' || !c.run.trim()) throw new Error(`${CONFIG_FILE}: checks[${i}].run이 없다`);
    const inputs = strList(c.inputs, `checks[${i}].inputs`);
    if (!inputs.length) throw new Error(`${CONFIG_FILE}: checks[${i}].inputs가 비었다`);
    const out = { id: c.id, inputs, run: c.run.trim() };
    if (c.cwd !== undefined) {
      const cwd = strList(c.cwd, `checks[${i}].cwd`)[0] ?? '';
      if (path.isAbsolute(cwd) || cwd.split('/').includes('..')) throw new Error(`${CONFIG_FILE}: checks[${i}].cwd는 저장소 안의 상대 경로여야 한다`);
      out.cwd = cwd;
    }
    return out;
  });
  const sync = isObj(raw.sync) ? raw.sync : {};
  return {
    shared_branch: branchName(raw.shared_branch, 'shared_branch', DEFAULTS.shared_branch),
    release_branch: branchName(raw.release_branch, 'release_branch', DEFAULTS.release_branch),
    merge_admin: typeof raw.merge_admin === 'string' ? raw.merge_admin.trim() : '',
    always_load: { files: al.files === undefined ? [...DEFAULTS.always_load.files] : strList(al.files, 'always_load.files'), budget_chars: budget },
    version: { files, bump_paths: strList(ver.bump_paths, 'version.bump_paths') },
    checks,
    sync: { json_line_files: strList(sync.json_line_files, 'sync.json_line_files') },
  };
}

/** Project config with defaults. A missing file means defaults; a broken file throws. */
export function loadConfig(root = DEFAULT_ROOT) {
  const file = path.join(root, DOCS, 'config.json');
  if (!fs.existsSync(file)) return normalizeConfig({});
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); }
  catch (e) { throw new Error(`${CONFIG_FILE}: JSON을 읽지 못함 — ${e.message}`); }
  return normalizeConfig(raw);
}

/** Config read from a commit instead of the work tree (`read(file)` returns text or null). */
export function configFromText(text) {
  if (text === null || text === undefined) return normalizeConfig({});
  return normalizeConfig(JSON.parse(String(text).replace(/^﻿/, '')));
}
