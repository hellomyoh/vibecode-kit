import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DOCS as D } from './config.mjs';
import { loadProject, findText, sectionText } from './specmap.mjs';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('section lookup includes its subheadings, excludes siblings, and ignores fenced headings', () => {
  const text = '# Rules\n## Selected\none\n### Child\ntwo\n```md\n## fake\n```\n## Other\nsecret\n';
  const excerpt = sectionText(text, 'selected');
  assert.match(excerpt, /one/); assert.match(excerpt, /two/); assert.doesNotMatch(excerpt, /secret/);
  assert.equal(sectionText(text, 'missing'), '');
});

test('bounded lookup prioritizes an exact code owner and returns only requested section content', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-search-'));
  try {
    fs.mkdirSync(path.join(root, D));
    for (const [name, code, body] of [['a-contract', 'src/**', '# Contract\n## Details\nbroad'], ['z-owner', 'src/a.mjs', '# Owner\n## Details\n' + '관련 규칙 '.repeat(200) + '\n## Else\nhidden']])
      fs.writeFileSync(path.join(root, `${D}/${name}.md`), `---\nid: ${name}\nkind: guide\nsummary: test\nload: on-demand\ncode: [${code}]\n---\n${body}`);
    const project = loadProject(root);
    const result = findText(project, ['src/a.mjs'], { section: 'Details', maxChars: 300 });
    assert.ok(result.text.indexOf('z-owner') < result.text.indexOf('a-contract') || !result.text.includes('a-contract'));
    assert.ok(result.text.length <= 300); assert.doesNotMatch(result.text, /hidden/);
    assert.equal(findText(project, ['src/a.mjs'], { section: 'Absent' }).hits, 0);
    assert.throws(() => findText(project, ['x'], { maxChars: 0 }));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

const doc = (id, kind, extra, body) => `---\nid: ${id}\nkind: ${kind}\nsummary: ${id} 요약\nload: on-demand\n${extra}---\n${body}`;

function searchFixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-rank-'));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}

test('keyword lookup ranks current procedures before decisions, marks retired decisions, and lists records as paths only', () => {
  const root = searchFixture({
    [`${D}/adr/001-old.md`]: doc('adr-001-old', 'adr', 'status: Superseded\nread_when: [머지 순서]\n', '# 옛 머지 결정\n'),
    [`${D}/adr/002-now.md`]: doc('adr-002-now', 'adr', 'status: Accepted\nread_when: [머지 순서]\n', '# 지금 머지 결정\n'),
    [`${D}/design/system-a.md`]: doc('system-a', 'spec', 'type: 시스템\nstatus: 진행 중\nread_when: [머지 화면]\n', '# System A\n'),
    [`${D}/kit/procedures/merge.md`]: doc('proc-merge', 'procedure', 'read_when: [머지 절차]\n', '# 머지 절차\n## 단계\n본문\n'),
    [`${D}/workitems/wi-1.md`]: doc('wi-1', 'workitem', 'status: ready\n', '# 머지 작업\n## 진행 메모\n기록\n'),
  });
  try {
    const project = loadProject(root);
    const text = findText(project, ['머지']).text;
    const at = (s) => text.indexOf(s);
    assert.ok(at('kit/procedures/merge.md') > 0 && at('kit/procedures/merge.md') < at('design/system-a.md'), 'kit procedure before spec');
    assert.ok(at('design/system-a.md') < at('adr/002-now.md'), 'spec before decision');
    assert.ok(at('adr/002-now.md') < at('adr/001-old.md'), 'retired decision last among current documents');
    assert.match(text, new RegExp(`→ ${esc(D)}/adr/001-old\\.md \\(adr-001-old, on-demand, 대체된 결정\\)`));
    assert.doesNotMatch(text, new RegExp(`→ ${esc(D)}/workitems/wi-1\\.md`));
    assert.match(text, /기록 1건 포함/); assert.match(text, new RegExp(`\\n {2}${esc(D)}/workitems/wi-1\\.md`));
    // 기록 id로 찾으면 기록도 요약과 함께 나온다
    assert.match(findText(project, ['wi-1']).text, new RegExp(`→ ${esc(D)}/workitems/wi-1\\.md`));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('cut output says what was left out: a long section is cut at a line with its size, later documents stay visible as paths', () => {
  const long = Array.from({ length: 120 }, (_, i) => `${i + 1}. 단계 설명 문장`).join('\n');
  const root = searchFixture({
    [`${D}/procedures/a-long.md`]: doc('proc-a-long', 'procedure', 'read_when: [배포 절차]\n', `# 배포 절차\n## 단계\n${long}\n`),
    [`${D}/procedures/b-next.md`]: doc('proc-b-next', 'procedure', 'read_when: [배포 절차 뒤]\n', '# 배포 뒤\n## 단계\n짧다\n'),
  });
  try {
    const project = loadProject(root);
    const cut = findText(project, ['배포'], { section: '단계', maxChars: 700 }).text;
    assert.ok(cut.length <= 700);
    assert.match(cut, /이 절 [\d,]+자 중 앞부분만 표시/); assert.match(cut, /--max-chars/);
    assert.doesNotMatch(cut, /120\. 단계/);
    assert.match(cut, /외 1건은 경로만/); assert.match(cut, /procedures\/b-next\.md/);
    const whole = findText(project, ['배포'], { section: '단계' }).text;
    assert.match(whole, /120\. 단계/); assert.match(whole, /짧다/); assert.doesNotMatch(whole, /앞부분만/);
    assert.throws(() => findText(project, ['x'], { maxChars: 50001 }));
    assert.ok(findText(project, ['배포'], { maxChars: 50000 }).hits > 0);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
