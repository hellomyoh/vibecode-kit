// 버전 파일 읽기·쓰기 — config.json의 version.files 한 항목이 한 파일이다.
//   { "path": "VERSION" }                                   파일 전체가 버전
//   { "path": "package.json", "json": "version" }           JSON 키 (점 경로, 여러 개면 목록 — 값이 모두 같아야 한다)
//   { "path": "game/project.godot", "pattern": "config/version=\"([^\"]+)\"" }   정규식의 첫 묶음
// 쓰기는 버전 값이 있던 자리만 바꾼다 — 파일의 나머지(서식·줄바꿈·다른 키)는 그대로 둔다.

export const VERSION_RE = /^\d+\.\d+\.\d+$/;

export function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v ?? '').trim());
  return m ? m.slice(1).map(Number) : null;
}

export function compareVersions(a, b) {
  const x = parseVersion(a); const y = parseVersion(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** Next version: the higher of `base` and the release tags, then MINOR+1 for a feature, PATCH+1 otherwise. */
export function nextVersion(base, tags, feature) {
  if (!VERSION_RE.test(base)) throw new Error('Invalid shared-branch version: ' + base);
  const versions = [base, ...tags.filter((tag) => VERSION_RE.test(tag))].map((value) => value.split('.').map(Number));
  const [major, minor, patch] = versions.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0];
  return (feature ? [major, minor + 1, 0] : [major, minor, patch + 1]).join('.');
}

/** Spans `[start, end)` of the string literals (quotes included) at the given dot paths of a JSON text. */
function jsonStringSpans(text, paths) {
  JSON.parse(text); // 형식이 틀리면 여기서 던진다 — 아래 스캐너는 올바른 JSON만 읽는다
  const wanted = paths.map((p) => String(p).split('.'));
  const found = new Map();
  let i = 0;
  const ws = () => { while (i < text.length && /\s/.test(text[i])) i++; };
  const string = () => {
    const start = i; i++;
    while (i < text.length && text[i] !== '"') { if (text[i] === '\\') i++; i++; }
    i++;
    return [start, i];
  };
  const value = (trail) => {
    ws();
    const c = text[i];
    if (c === '"') {
      const [start, end] = string();
      if (trail) for (const w of wanted) if (w.length === trail.length && w.every((k, n) => k === trail[n])) found.set(w.join('.'), { start, end });
      return;
    }
    if (c === '{') {
      i++; ws();
      if (text[i] === '}') { i++; return; }
      for (;;) {
        ws();
        const [ks, ke] = string();
        const key = JSON.parse(text.slice(ks, ke));
        ws(); i++; // ':'
        value(trail ? [...trail, key] : null);
        ws();
        if (text[i] === ',') { i++; continue; }
        i++; return; // '}'
      }
    }
    if (c === '[') {
      i++; ws();
      if (text[i] === ']') { i++; return; }
      for (;;) {
        value(null);
        ws();
        if (text[i] === ',') { i++; continue; }
        i++; return; // ']'
      }
    }
    while (i < text.length && !/[,\]}\s]/.test(text[i])) i++; // number · true · false · null
  };
  value([]);
  return found;
}

function patternSpan(entry, text) {
  const m = new RegExp(entry.pattern, 'md').exec(text);
  return m && m.indices[1] ? { start: m.indices[1][0], end: m.indices[1][1] } : null;
}

/** Version held by one version file, or null when the file has none. Throws when its JSON keys disagree. */
export function readVersion(entry, text) {
  if (text === null || text === undefined) return null;
  if (entry.json) {
    const spans = jsonStringSpans(text, entry.json);
    const values = entry.json.map((p) => (spans.has(p) ? JSON.parse(text.slice(spans.get(p).start, spans.get(p).end)) : null));
    if (values.some((v) => v === null)) return null;
    if (new Set(values).size > 1) throw new Error(`${entry.path}: 버전 키 값이 서로 다르다 (${entry.json.map((p, n) => `${p}=${values[n]}`).join(', ')})`);
    return values[0];
  }
  if (entry.pattern) {
    const span = patternSpan(entry, text);
    return span ? text.slice(span.start, span.end) : null;
  }
  return text.trim() || null;
}

/** The same text with the version replaced. Throws when the file has no version to replace. */
export function writeVersion(entry, text, version) {
  if (!VERSION_RE.test(version)) throw new Error('Invalid version: ' + version);
  if (entry.json) {
    const spans = jsonStringSpans(text, entry.json);
    const list = entry.json.map((p) => spans.get(p));
    if (list.some((s) => !s)) throw new Error(`${entry.path}: 버전 키가 없다 (${entry.json.join(', ')})`);
    let out = text;
    for (const s of [...list].sort((a, b) => b.start - a.start)) out = out.slice(0, s.start) + JSON.stringify(version) + out.slice(s.end);
    return out;
  }
  if (entry.pattern) {
    const span = patternSpan(entry, text);
    if (!span) throw new Error(`${entry.path}: pattern에 맞는 버전이 없다`);
    return text.slice(0, span.start) + version + text.slice(span.end);
  }
  const tail = /(\r?\n)*$/.exec(text ?? '')[0];
  return version + (tail || '\n');
}

/**
 * The one version all configured files hold. `read(path)` returns the file text or null.
 * Returns null when no version file is configured; throws when a file is missing or the files disagree.
 */
export function readVersions(entries, read) {
  if (!entries.length) return null;
  const values = entries.map((e) => {
    const v = readVersion(e, read(e.path));
    if (v === null) throw new Error(`${e.path}: 버전을 읽지 못함`);
    return v;
  });
  if (new Set(values).size > 1) throw new Error(`버전 파일의 값이 서로 다르다: ${entries.map((e, n) => `${e.path}=${values[n]}`).join(', ')}`);
  return values[0];
}

/** Text of a version file with its version value replaced by a fixed one — so a version-only change keeps a check's fingerprint. */
export function withoutVersion(entry, text) {
  try { return readVersion(entry, text) === null ? text : writeVersion(entry, text, '0.0.0'); } catch { return text; }
}
