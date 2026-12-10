// sync.mjs 자체 테스트 — 실행: node --test <문서 폴더>/kit/tools/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOCS as D } from './config.mjs';
import { categoryOf, fixJsonCommas, jsonKey, mdKey, mergeJsonLine, mergeJsonValue, mergeKeyedHunk, parseConflicts, settleFile, settleText } from './sync.mjs';

const conflict = (ours, base, theirs) => ['<<<<<<< ours', ...ours, '||||||| base', ...base, '=======', ...theirs, '>>>>>>> theirs'];
const JSON_LINES = ['data/params.json', 'data/modes/*.json'];

test('categories — one-entry-per-line JSON files come from config (globs); nothing is special-cased by name', () => {
  assert.equal(categoryOf('data/params.json', JSON_LINES), 'json');
  assert.equal(categoryOf('data/modes/challenge.json', JSON_LINES), 'json');
  assert.equal(categoryOf('data/levels/plant01.json', JSON_LINES), 'other');
  assert.equal(categoryOf('data/params.json'), 'other', 'no config → no JSON merging');
  assert.equal(categoryOf(`${D}/assets/models.md`), 'md');
  assert.equal(categoryOf('AGENTS.md'), 'md');
  assert.equal(categoryOf(`${D}/SOURCES/PLAN.md`), 'other', 'submissions are never rewritten');
  assert.equal(categoryOf('src/player/controller.ts'), 'other');
  assert.equal(categoryOf('CHANGELOG.md'), 'md', 'no generated or changelog special case');
});

test('keys', () => {
  assert.equal(jsonKey('  "player.moveSpeed": 4.5,'), 'player.moveSpeed');
  assert.equal(jsonKey('  "params": {'), null);
  assert.equal(jsonKey('  },'), null);
  assert.equal(mdKey('| `a.glb` | 모델 | x |'), 'row:`a.glb`');
  assert.equal(mdKey('|---|---|'), null);
  assert.equal(mdKey('- 새 항목'), 'item:- 새 항목');
  assert.equal(mdKey('그냥 문장'), null);
});

test('parseConflicts reads diff3 hunks', () => {
  const segs = parseConflicts(['a', ...conflict(['o'], ['b'], ['t']), 'z', ''].join('\n'));
  assert.deepEqual(segs.map((s) => s.type), ['text', 'conflict', 'text']);
  assert.deepEqual(segs[1], { type: 'conflict', ours: ['o'], base: ['b'], theirs: ['t'] });
  assert.equal(parseConflicts('<<<<<<< ours\nx\n'), null);
});

test('json: both sides append different keys at the end — keep both, fix commas', () => {
  const merged = ['{', '  "a": 1,', ...conflict(['  "b": 2,', '  "c": 3'], ['  "b": 2'], ['  "b": 2,', '  "d": 4']), '}', ''].join('\n');
  const r = settleText(merged, 'json');
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(JSON.parse(r.text), { a: 1, b: 2, c: 3, d: 4 });
  assert.equal(r.text, '{\n  "a": 1,\n  "b": 2,\n  "c": 3,\n  "d": 4\n}\n');
});

test('json: keeps number formatting it did not touch', () => {
  const merged = ['{', '  "x": 0.10,', ...conflict(['  "y": 1.0,', '  "o": [1.0, 1.5]'], ['  "y": 1.0'], ['  "y": 1.0,', '  "t": 2']), '}', ''].join('\n');
  const r = settleText(merged, 'json');
  assert.equal(r.ok, true, r.reason);
  assert.match(r.text, /"x": 0\.10,/);
  assert.match(r.text, /"o": \[1\.0, 1\.5\],/);
});

test('json: one side changes a key, the other adds next to it — both kept', () => {
  const merged = ['{', ...conflict(['  "a": 9,', '  "b": 2'], ['  "a": 1,', '  "b": 2'], ['  "a": 1,', '  "b": 2,', '  "c": 3']), '}', ''].join('\n');
  const r = settleText(merged, 'json');
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(JSON.parse(r.text), { a: 9, b: 2, c: 3 });
});

test('json: same key changed differently needs judgment', () => {
  const merged = ['{', ...conflict(['  "a": 2'], ['  "a": 1'], ['  "a": 3']), '}', ''].join('\n');
  const r = settleText(merged, 'json');
  assert.equal(r.ok, false);
  assert.match(r.reason, /같은 항목/);
});

test('json: nested object entries (balance_meta params)', () => {
  const merged = ['{', '  "params": {', '    "a": {"min": 0},', ...conflict(['    "b": {"min": 1}'], [], ['    "c": {"min": 2}']), '  }', '}', ''].join('\n');
  // ours/theirs each added one entry after "a" — base empty
  const r = settleText(merged, 'json');
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(Object.keys(JSON.parse(r.text).params), ['a', 'b', 'c']);
});

test('json: both sides change the same key (balance_meta groups) — judgment, with the merged value as a suggestion', () => {
  const merged = ['{', ...conflict(
    ['  "groups": {"총기": ["처리총", "청소기", "압축포"], "근접무기": ["빗자루", "삽"]},'],
    ['  "groups": {"총기": ["처리총", "청소기"], "근접무기": ["빗자루", "삽"]},'],
    ['  "groups": {"총기": ["처리총", "청소기"], "근접무기": ["빗자루", "삽", "자세"]},'],
  ), '  "x": 1', '}', ''].join('\n');
  const r = settleText(merged, 'json');
  assert.equal(r.ok, false);
  assert.match(r.reason, /같은 키를 양쪽이 고침: groups/);
  assert.match(r.reason, /"groups": \{"총기": \["처리총", "청소기", "압축포"\], "근접무기": \["빗자루", "삽", "자세"\]\}/);
});

test('json: a flag added on one side to a key the other side rewrote stays a judgment (PR #87 case)', () => {
  const merged = ['{', ...conflict(
    ['  "k": {"label": "속도", "min": 4}'],
    ['  "k": {"label": "속도 [적용 안 됨]", "min": 4, "note": "읽지 않음"}'],
    ['  "k": {"label": "속도", "applied": false, "min": 4, "note": "읽지 않음"}'],
  ), '}', ''].join('\n');
  const r = settleText(merged, 'json');
  assert.equal(r.ok, false);
  assert.match(r.reason, /"applied": false/); // the suggestion shows exactly what to check
});

test('json: value merge refuses values that would change formatting, and same leaf changed twice', () => {
  assert.equal(mergeJsonLine('  "s": [1.0, 2.0],', '  "s": [1.0],', '  "s": [1.0, 3.0],'), null); // 1.0 would print as 1
  assert.equal(mergeJsonLine('  "g": {"a": 2},', '  "g": {"a": 1},', '  "g": {"a": 3},'), null);
  assert.equal(mergeJsonLine('  "g": {"a": 1, "b": 2},', '  "g": {"a": 1},', '  "g": {"a": 1, "c": 3},'), '  "g": {"a": 1, "b": 2, "c": 3},');
  assert.deepEqual(mergeJsonValue(['a', 'b'], ['a', 'b', 'c'], ['a', 'c', 'd']), { ok: true, value: ['a', 'd'] });
});

test('json: structure lines in a hunk need judgment', () => {
  const merged = ['{', ...conflict(['  "a": {', '    "x": 1', '  }'], ['  "a": 1'], ['  "a": 2']), '}', ''].join('\n');
  assert.equal(settleText(merged, 'json').ok, false);
});

test('fixJsonCommas', () => {
  assert.deepEqual(fixJsonCommas(['{', '  "a": 1', '  "b": 2,', '}']), ['{', '  "a": 1,', '  "b": 2', '}']);
  assert.deepEqual(fixJsonCommas(['{', '  "a": 1', '  "p": {', '  },', '  "b": 2', '}']), ['{', '  "a": 1,', '  "p": {', '  },', '  "b": 2', '}']);
});

test('md table: both sides add rows at the same place — keep both', () => {
  const merged = ['| 파일 | 상태 |', '|---|---|', '| `a` | 최종 |', ...conflict(['| `b` | 최종 |'], [], ['| `c` | 미사용 |']), ''].join('\n');
  const r = settleText(merged, 'md');
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.text, '| 파일 | 상태 |\n|---|---|\n| `a` | 최종 |\n| `b` | 최종 |\n| `c` | 미사용 |\n');
});

test('md table: same row changed differently needs judgment', () => {
  const merged = [...conflict(['| `a` | 최종 |'], ['| `a` | 필요 |'], ['| `a` | 제거됨 |']), ''].join('\n');
  assert.equal(settleText(merged, 'md').ok, false);
});

test('md list: both append items — keep both, trailing blank kept', () => {
  const merged = ['## 13. 미결정', '- 기존', ...conflict(['- 우리 결정', ''], [''], ['- 그쪽 결정', '']), '## 14', ''].join('\n');
  const r = settleText(merged, 'md');
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.text, '## 13. 미결정\n- 기존\n- 우리 결정\n- 그쪽 결정\n\n## 14\n');
});

test('md list: one side edits an item, the other appends — both changes kept', () => {
  const r = mergeKeyedHunk({ ours: ['- 고친 항목'], base: ['- 항목'], theirs: ['- 항목', '- 새 항목'] }, mdKey, (l) => l.trim(), (k) => k.startsWith('item:'));
  assert.deepEqual(r, { ok: true, lines: ['- 고친 항목', '- 새 항목'] });
});

test('md list: both sides edit the same item — judgment', () => {
  const r = mergeKeyedHunk({ ours: ['- 항목 A'], base: ['- 항목'], theirs: ['- 항목 B'] }, mdKey, (l) => l.trim(), (k) => k.startsWith('item:'));
  assert.equal(r.ok, false);
});

test('md prose conflict needs judgment', () => {
  assert.equal(settleText([...conflict(['우리 문장'], ['원래 문장'], ['그쪽 문장']), ''].join('\n'), 'md').ok, false);
});

test('crlf text is settled and written back with crlf', () => {
  const merged = ['{', '  "a": 1,', ...conflict(['  "b": 2'], [], ['  "c": 3']), '}', ''].join('\r\n');
  const r = settleText(merged, 'json');
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.text, '{\r\n  "a": 1,\r\n  "b": 2,\r\n  "c": 3\r\n}\r\n');
});

test('settleFile: code and modify/delete need judgment, real three-way json merges', () => {
  assert.equal(settleFile('src/a.ts', 'x', 'y', 'z').auto, false);
  assert.match(settleFile('src/a.ts', 'x', 'y', 'z').reason, /코드/);
  assert.equal(settleFile(`${D}/assets/models.md`, null, 'y', 'z').auto, false);
  assert.equal(settleFile('data/params.json', 'a\n', 'b\n', null, JSON_LINES).auto, false, 'modify/delete is always a judgment');
  const base = '{\n  "a": 1,\n  "b": 2\n}\n';
  const ours = '{\n  "a": 1,\n  "b": 2,\n  "c": 3\n}\n';
  const theirs = '{\n  "a": 1,\n  "b": 2,\n  "d": 4\n}\n';
  const s = settleFile('data/params.json', ours, base, theirs, JSON_LINES);
  assert.equal(s.auto, true, s.reason);
  assert.deepEqual(JSON.parse(s.text), { a: 1, b: 2, c: 3, d: 4 });
  assert.equal(settleFile('data/params.json', ours, base, theirs).auto, false, 'not listed in config → judgment');
});

test('settleFile: Markdown tables merge by row without any config', () => {
  const head = '| 파일 | 상태 |\n|---|---|\n| `a` | 최종 |\n';
  const s = settleFile(`${D}/assets/models.md`, head + '| `b` | 최종 |\n', head, head + '| `c` | 미사용 |\n');
  assert.equal(s.auto, true, s.reason);
  assert.equal(s.text, head + '| `b` | 최종 |\n| `c` | 미사용 |\n');
});
