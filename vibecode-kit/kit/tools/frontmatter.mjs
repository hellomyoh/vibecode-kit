// front-matter 해석 (의존성 없음) — 스칼라 · 인라인 목록 [a, b] · 블록 목록(- 항목) · 따옴표 · # 주석.

function stripComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) { if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}

const unquote = (s) => {
  const t = s.trim();
  return (t.length >= 2 && ((t[0] === '"' && t.at(-1) === '"') || (t[0] === "'" && t.at(-1) === "'"))) ? t.slice(1, -1) : t;
};

function parseInlineList(value) {
  const inner = value.trim().replace(/^\[/, '').replace(/\]$/, '');
  const items = []; let cur = ''; let quote = null;
  for (const c of inner) {
    if (quote) { if (c === quote) quote = null; else cur += c; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === ',') { if (cur.trim()) items.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) items.push(cur.trim());
  return items;
}

export function parseFrontMatter(text) {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m) return { data: null, body: text, errors: [] };
  const data = {}; const errors = []; let listKey = null;
  for (const raw of m[1].split(/\r?\n/)) {
    const line = stripComment(raw);
    if (!line.trim()) continue;
    const item = /^\s+-\s+(.*)$/.exec(line) ?? /^-\s+(.*)$/.exec(line);
    if (item) {
      if (listKey) data[listKey].push(unquote(item[1])); else errors.push(`목록 키 없이 항목: ${raw.trim()}`);
      continue;
    }
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) { errors.push(`해석 불가: ${raw.trim()}`); listKey = null; continue; }
    const key = kv[1]; const value = kv[2].trim(); listKey = null;
    if (value === '') { data[key] = []; listKey = key; }
    else if (value.startsWith('[')) data[key] = parseInlineList(value);
    else data[key] = unquote(value);
  }
  return { data, body: text.slice(m[0].length), errors };
}

/** Front-matter value as a list — an empty or missing value is an empty list. */
export const asList = (v) => (v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v]);
