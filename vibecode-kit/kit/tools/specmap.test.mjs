// specmap 자체 테스트 — 실행: node --test <문서 폴더>/kit/tools/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DOCS as D } from './config.mjs';
import { activeAssumptions, analyze, build, buildOutputs, detect, find, globMatcher, loadProject, paramMatcher, parseFrontMatter, patternsOverlap, reportLines, RULES, who, workStatus, workitemStates } from './specmap.mjs';

const FILES = {
  'AGENTS.md': `---
id: agents
kind: router
summary: 라우터
load: always
---
# AGENTS
[VISION](${D}/VISION.md)
`,
  [`${D}/VISION.md`]: `---
id: vision
kind: contract
summary: 비전
load: on-demand
owns: [vision.pillars]
---
# VISION
`,
  [`${D}/TECHDESIGN.md`]: `---
id: techdesign
kind: contract
summary: 기술 계약 요약
load: on-demand
code_roots: [src]
coverage_ignore: [src/env.d.ts]
---
# TECHDESIGN
`,
  [`${D}/design/system-a.md`]: `---
id: system-a
kind: spec
type: 시스템
status: 진행 중
summary: 시스템 A
load: on-demand
read_when: [A 수정]
code: [src/a.ts]
params: [a.speed, a.*]
related: [adr-001]
---
# System: A
검토 로그: [review](../discussion/review-a.md)
\`\`\`md
[예시 링크는 검사하지 않음](../does-not-exist.md)
\`\`\`
`,
  [`${D}/design/params.md`]: `---
id: params
kind: catalog
summary: 파라미터 카탈로그
load: on-demand
---
# Params
| 파라미터 | 의미 |
|---|---|
| \`a.speed\` | 속도 |
`,
  [`${D}/adr/001-engine.md`]: `---
id: adr-001
kind: adr
status: Accepted
area: 기술
summary: 엔진 선택
load: on-demand
---
# ADR-001: 엔진
`,
  [`${D}/discussion/review-a.md`]: `---
id: review-a
kind: log
summary: A 검토 로그
load: archive
---
# 검토 로그: A
`,
  [`${D}/ASSETS.md`]: `---
id: assets
kind: ledger
summary: 에셋 대장
load: on-demand
asset_roots: [public/assets]
---
# Assets
| 경로 | 유형 | 출처 | 라이선스 | 크레딧 필요 | 상태 | 사용처 |
|---|---|---|---|---|---|---|
| \`public/assets/a.wav\` | SFX | [Kenney](https://kenney.nl/assets/digital-audio) | CC0 | 아니오 | 플레이스홀더 | A |
`,
  [`${D}/SOURCES/README.md`]: '# 제출 자료를 두는 곳 — 안내 파일\n',
  [`${D}/SOURCES/PLAN.md`]: '# 사람이 쓴 기획 문서 — front-matter 불필요\n[끊어진 링크](none.md)\n',
  [`${D}/SOURCES/PLAN.meta.md`]: '---\nid: src-plan\nkind: source-meta\nsummary: 초기 기획\nload: on-demand\nsource: PLAN.md\nstatus: 반영 완료\n---\n',
  'src/a.ts': 'export const a = 1;\n',
  'src/env.d.ts': '// ignored\n',
  'public/assets/a.wav': 'RIFF',
};

function fixtureRoot(mutate) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'specmap-'));
  for (const [rel, content] of Object.entries(FILES)) {
    const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, content);
  }
  if (mutate) mutate(root);
  return root;
}
const fixture = (mutate) => analyze(loadProject(fixtureRoot(mutate)));
const codes = (r) => r.errors.map((e) => e.code);
const write = (root, rel, content) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, content); };
const edit = (root, rel, fn) => { const p = path.join(root, rel); fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8'))); };

test('정상 구조는 오류 0 — 코드 펜스 안의 예시 링크는 검사하지 않고, 제출 자료 안의 끊어진 링크는 경고다', () => {
  const r = fixture();
  assert.deepEqual(r.errors, []);
  assert.equal(r.warnings.filter((w) => w.code === 'W-COVER').length, 0);
  assert.ok(r.warnings.some((w) => w.code === 'W-LINK' && w.where.startsWith(`${D}/SOURCES/PLAN.md`)));
});

test('항상 로드: 허용 목록 밖 문서는 E-LOAD, 예산 초과는 E-BUDGET — 둘 다 config.json always_load', () => {
  const extra = fixture((root) => edit(root, `${D}/VISION.md`, (t) => t.replace('load: on-demand', 'load: always')));
  assert.ok(extra.errors.some((e) => e.code === 'E-LOAD' && e.where === `${D}/VISION.md`));
  const allowed = fixture((root) => {
    edit(root, `${D}/VISION.md`, (t) => t.replace('load: on-demand', 'load: always'));
    write(root, `${D}/config.json`, JSON.stringify({ always_load: { files: ['AGENTS.md', `${D}/VISION.md`], budget_chars: 30000 } }));
  });
  assert.deepEqual(allowed.errors, []);
  assert.equal(allowed.budget, 30000);
  const over = fixture((root) => write(root, `${D}/config.json`, JSON.stringify({ always_load: { budget_chars: 10 } })));
  assert.ok(codes(over).includes('E-BUDGET'));
});

test('front-matter 누락·필수 필드 누락은 E-FM', () => {
  assert.ok(codes(fixture((root) => edit(root, `${D}/VISION.md`, (t) => t.replace(/^---[\s\S]*?---\n/, '')))).includes('E-FM'));
  assert.ok(codes(fixture((root) => edit(root, `${D}/VISION.md`, (t) => t.replace('summary: 비전\n', '')))).includes('E-FM'));
});

test('id 중복은 E-ID, 없는 related는 E-REL', () => {
  assert.ok(codes(fixture((root) => edit(root, `${D}/VISION.md`, (t) => t.replace('id: vision', 'id: techdesign')))).includes('E-ID'));
  assert.ok(codes(fixture((root) => edit(root, `${D}/design/system-a.md`, (t) => t.replace('related: [adr-001]', 'related: [adr-404]')))).includes('E-REL'));
});

test('끊어진 링크는 E-LINK', () => {
  assert.ok(codes(fixture((root) => edit(root, `${D}/VISION.md`, (t) => t + '[x](design/none.md)\n'))).includes('E-LINK'));
});

test('생성 인덱스는 검사 대상이 아니다 — build 없이 오류 0, build는 .index/에만 쓰고 문서로 읽히지 않는다', () => {
  const root = fixtureRoot();
  assert.deepEqual(analyze(loadProject(root)).errors, []);
  const changed = build(root);
  assert.deepEqual(changed.sort(), [`${D}/.index/MAP.md`, `${D}/.index/adr.md`, `${D}/.index/design.md`]);
  assert.ok(!fs.existsSync(path.join(root, D, 'MAP.md')) && !fs.existsSync(path.join(root, D, 'design/README.md')));
  const map = fs.readFileSync(path.join(root, D, '.index/MAP.md'), 'utf8');
  assert.match(map, /`system-a` \[design\/system-a\.md\]\(\.\.\/design\/system-a\.md\)/);
  write(root, `${D}/design/system-b.md`, '---\nid: system-b\nkind: spec\nsummary: B\nload: on-demand\n---\n# B\n');
  const after = analyze(loadProject(root));
  assert.deepEqual(after.errors, [], '새 명세를 더해도 build가 필요 없다');
  assert.equal(after.docCount, analyze(loadProject(fixtureRoot())).docCount + 1, '.index/ 파일은 문서 수에 들지 않는다');
  assert.deepEqual(build(root), [`${D}/.index/MAP.md`, `${D}/.index/design.md`]);
});

test('옛 위치에 남은 생성 인덱스는 W-GEN 경고 — 내용은 검사하지 않는다', () => {
  const r = fixture((root) => write(root, `${D}/MAP.md`, '---\nid: map\nkind: index\nsummary: 지도\nload: on-demand\ngenerated: true\n---\n<!-- GENERATED by x -->\n[끊긴 링크](none.md)\n'));
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some((w) => w.code === 'W-GEN' && w.where === `${D}/MAP.md`));
});

test('대장에 없는 에셋 파일·파일 없는 대장 행은 E-ASSET', () => {
  assert.ok(codes(fixture((root) => write(root, 'public/assets/b.wav', 'RIFF'))).includes('E-ASSET'));
  assert.ok(codes(fixture((root) => fs.rmSync(path.join(root, 'public/assets/a.wav')))).includes('E-ASSET'));
});

test('카탈로그에 없는 파라미터는 E-PARAM', () => {
  assert.ok(codes(fixture((root) => edit(root, `${D}/design/system-a.md`, (t) => t.replace('params: [a.speed, a.*]', 'params: [a.speed, b.hp]')))).includes('E-PARAM'));
});

test('대장도 카탈로그도 없는 프로젝트는 그 검사를 하지 않는다 (종류를 고르는 설정이 없다)', () => {
  const r = fixture((root) => {
    fs.rmSync(path.join(root, D, 'ASSETS.md')); fs.rmSync(path.join(root, D, 'design/params.md'));
    write(root, 'public/assets/unlisted.wav', 'RIFF');
    edit(root, `${D}/design/system-a.md`, (t) => t.replace('params: [a.speed, a.*]', 'params: [whatever.value]'));
  });
  assert.deepEqual(r.errors, []);
});

test('어디서도 링크되지 않는 검토 로그는 E-ORPHAN', () => {
  assert.ok(codes(fixture((root) => edit(root, `${D}/design/system-a.md`, (t) => t.replace('검토 로그: [review](../discussion/review-a.md)', '검토 로그: 없음')))).includes('E-ORPHAN'));
});

test('제출 파일을 덮는 meta가 없으면 E-SRC, meta가 있으면 통과 — 안내 파일은 제출 자료가 아니다', () => {
  assert.ok(codes(fixture((root) => write(root, `${D}/SOURCES/feedback-20261015.md`, '# 피드백\n'))).includes('E-SRC'));
  const ok = fixture((root) => {
    write(root, `${D}/SOURCES/feedback-20261015.md`, '# 피드백\n');
    write(root, `${D}/SOURCES/feedback-20261015.meta.md`, '---\nid: src-feedback-20261015\nkind: source-meta\nsummary: 1차 피드백\nload: on-demand\nsource: feedback-20261015.md\nstatus: 검토 중\ntriage: alice\n---\n');
    write(root, `${D}/SOURCES/references/README.md`, '# 참고 자료 폴더 안내\n');
    write(root, `${D}/SOURCES/.gitkeep`, '');
  });
  assert.deepEqual(ok.errors, []);
  assert.ok(codes(fixture((root) => edit(root, `${D}/SOURCES/PLAN.meta.md`, (t) => t.replace('source: PLAN.md', 'source: GONE.md')))).includes('E-SRC'));
});

test('한 사실의 소유자가 둘이면 E-OWN', () => {
  assert.ok(codes(fixture((root) => edit(root, `${D}/TECHDESIGN.md`, (t) => t.replace('load: on-demand', 'load: on-demand\nowns: [vision.pillars]')))).includes('E-OWN'));
});

test('규정 문서가 없는 코드 파일은 W-COVER 경고 (오류 아님)', () => {
  const r = fixture((root) => write(root, 'src/render.ts', 'export {};\n'));
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some((w) => w.code === 'W-COVER' && w.where === 'src/render.ts'));
});

test('Java 파일도 code_roots 아래면 연결 검사 대상이다 — 규정 문서가 없으면 W-COVER', () => {
  const r = fixture((root) => {
    for (const name of ['CombatRules', 'Linked']) write(root, `src/rules/${name}.java`, `class ${name} {}\n`);
    edit(root, `${D}/design/system-a.md`, (t) => t.replace('code: [src/a.ts]', 'code: [src/a.ts, src/rules/Linked.java]'));
  });
  assert.ok(r.warnings.some((w) => w.code === 'W-COVER' && w.where === 'src/rules/CombatRules.java'));
  assert.ok(!r.warnings.some((w) => w.code === 'W-COVER' && w.where === 'src/rules/Linked.java'));
});

test('front-matter 해석: 주석·인라인 목록·블록 목록·따옴표', () => {
  const { data } = parseFrontMatter('---\nid: x # 주석\nread_when: ["a, b", c]\ncode:\n  - src/**\n  - "lib/*.ts"\n---\n');
  assert.equal(data.id, 'x');
  assert.deepEqual(data.read_when, ['a, b', 'c']);
  assert.deepEqual(data.code, ['src/**', 'lib/*.ts']);
});

test('CRLF 체크아웃(Windows autocrlf)에서도 오류 0', () => {
  const r = fixture((root) => { for (const rel of Object.keys(FILES).filter((f) => f.endsWith('.md'))) edit(root, rel, (t) => t.replace(/\r?\n/g, '\r\n')); });
  assert.deepEqual(r.errors, []);
});

test('점·슬래시가 없는 괄호 대상은 산문으로 보고 링크 검사에서 뺀다', () => {
  assert.deepEqual(fixture((root) => edit(root, `${D}/VISION.md`, (t) => t + '세부는 [AI 위임](비핵심)으로 둔다.\n')).errors, []);
  assert.ok(codes(fixture((root) => edit(root, `${D}/VISION.md`, (t) => t + '[x](none.md)\n'))).includes('E-LINK'));
});

test('명세 인덱스는 id 순이고 stub을 표시한다 — stub인데 진행 중이면 E-FM', () => {
  const stubSpec = (status) => `---\nid: system-b\nkind: spec\nstatus: ${status}\nstub: true\nsummary: B\nload: on-demand\n---\n# B (stub)\n`;
  const root = fixtureRoot((r) => write(r, `${D}/design/system-b.md`, stubSpec('계획')));
  const index = buildOutputs(loadProject(root))['design.md'];
  assert.ok(index.indexOf('system-a.md') > 0 && index.indexOf('system-a.md') < index.indexOf('system-b.md'));
  assert.match(index, /\| 계획 \(stub\) \|/);
  assert.doesNotMatch(index, /Phase/);
  assert.deepEqual(analyze(loadProject(root)).errors, []);
  const r = fixture((rt) => write(rt, `${D}/design/system-b.md`, stubSpec('진행 중')));
  assert.ok(r.errors.some((e) => e.code === 'E-FM' && e.msg.includes('stub')));
});

test('check 출력: W-GLOB은 개수로 요약하고 W-COVER를 먼저 보인다 (--all이면 전부)', () => {
  const r = fixture((root) => {
    write(root, 'src/render.ts', 'export {};\n');
    edit(root, `${D}/design/system-a.md`, (t) => t.replace('code: [src/a.ts]', 'code: [src/a.ts, src/later-1.ts, src/later-2.ts]'));
  });
  const lines = reportLines(r);
  assert.ok(lines.some((l) => l.includes('[W-COVER] src/render.ts')));
  assert.equal(lines.filter((l) => l.includes('later-')).length, 0);
  assert.ok(lines.some((l) => l.includes('[W-GLOB] 2건')));
  assert.equal(reportLines(r, true).filter((l) => l.includes('later-')).length, 2);
});

test('find: 코드 경로·폴더·파라미터·사실 키·키워드로 문서를 찾는다', () => {
  const project = loadProject(fixtureRoot());
  const ids = (q) => find(project, q).docs.map((d) => d.id);
  assert.deepEqual(ids('src/a.ts'), ['system-a']);
  assert.deepEqual(ids('src/'), ['system-a']);
  assert.equal(find(project, 'src/').code.length, 1);
  assert.equal(find(project, 'src/b.ts').docs.length, 0);
  assert.deepEqual(ids('a.speed'), ['system-a']);
  assert.deepEqual(ids('a.anything'), ['system-a']);
  assert.deepEqual(ids('vision.pillars'), ['vision']);
  assert.deepEqual(ids('adr-001'), ['adr-001']);
  assert.ok(ids('A 수정').includes('system-a'));
  assert.deepEqual(ids('존재하지 않는 말'), []);
});

test('현행 문서가 대체된 ADR을 가리키면 W-ADR, 과거 기록(새 ADR·보관 문서)은 제외', () => {
  const r = fixture((root) => {
    edit(root, `${D}/adr/001-engine.md`, (t) => t.replace('status: Accepted', 'status: Superseded'));
    write(root, `${D}/adr/002-engine-v2.md`, '---\nid: adr-002\nkind: adr\nstatus: Accepted\nsummary: 엔진 교체\nload: on-demand\nrelated: [adr-001]\n---\n# ADR-002\n[이전](001-engine.md)\n');
    write(root, `${D}/notes/old.md`, '---\nid: notes-old\nkind: ops\nsummary: 옛 노트\nload: archive\n---\n# 옛 노트\n[ADR-001](../adr/001-engine.md)\n');
    edit(root, `${D}/VISION.md`, (t) => t + '[엔진](adr/001-engine.md)\n');
  });
  const adr = r.warnings.filter((w) => w.code === 'W-ADR').map((w) => w.where);
  assert.ok(adr.some((w) => w.startsWith(`${D}/VISION.md`)));
  assert.ok(adr.includes(`${D}/design/system-a.md`));
  assert.ok(!adr.some((w) => w.startsWith(`${D}/notes/old.md`) || w.startsWith(`${D}/adr/`)));
});

test('대장의 (예정) 행은 상태가 필요여야 하고, 필요인데 파일이 있으면 E-ASSET', () => {
  const planned = (status) => (root) => edit(root, `${D}/ASSETS.md`, (t) => t + `| (예정) \`public/assets/b.wav\` | SFX | (미정) | — | — | ${status} | A |\n`);
  assert.deepEqual(fixture(planned('필요')).errors, []);
  assert.ok(fixture(planned('플레이스홀더')).errors.some((e) => e.code === 'E-ASSET' && e.msg.includes('(예정)')));
  const present = fixture((root) => { planned('필요')(root); write(root, 'public/assets/b.wav', 'RIFF'); });
  assert.ok(present.errors.some((e) => e.code === 'E-ASSET' && e.msg.includes("'필요'인데 파일이 있음")));
});

test('큰 문서의 절 목록: 날짜 항목(## [YYYY-MM-DD])과 toc: false 문서는 싣지 않는다', () => {
  const entry = (n) => `## [2026-09-${String(n).padStart(2, '0')}] 항목 ${n}\n${'- 작업 내용 '.repeat(120)}\n`;
  const root = fixtureRoot((r) => {
    write(r, `${D}/notes/log.md`, `---\nid: notes-log\nkind: ops\nsummary: 기록\nload: on-demand\n---\n# 기록\n## 고정 절\n${[1, 2, 3, 4, 5, 6, 7].map(entry).join('')}`);
    write(r, `${D}/notes/big.md`, `---\nid: notes-big\nkind: ops\nsummary: 노트\nload: on-demand\ntoc: false\n---\n# NOTES\n## 주제 A\n${'사실 '.repeat(2500)}\n## 주제 B\n`);
  });
  const map = buildOutputs(loadProject(root))['MAP.md'];
  assert.ok(!map.includes('`notes-big` ('));
  assert.ok(!map.includes('2026-09-01'));
});

test('rules는 모든 오류·경고 코드를 설명하고, 없앤 규칙은 싣지 않는다', () => {
  for (const c of ['E-FM', 'E-ID', 'E-REL', 'E-LINK', 'E-OWN', 'E-ORPHAN', 'E-SRC', 'E-ASSET', 'E-PARAM', 'E-WI', 'E-TEAM', 'E-LOAD', 'E-BUDGET', 'W-COVER', 'W-ADR', 'W-GEN', 'W-ASSET', 'W-LINK', 'W-GLOB', 'W-WI', 'status', 'who', 'detect', '--changed', 'build']) assert.ok(RULES.includes(c), c);
  for (const gone of ['E-GEN', 'W-AREA', 'W-BUDGET', 'PROGRESS', 'HISTORY', '솔로']) assert.ok(!RULES.includes(gone), gone);
  assert.ok(!RULES.includes('--merge') && !RULES.includes('STOP'), '막는 판정·순서는 없다');
});

test('glob: ** 와 * 와 디렉터리 접두', () => {
  assert.ok(globMatcher('src/**/*.ts').test('src/core/a.ts'));
  assert.ok(globMatcher('src/**/*.ts').test('src/a.ts'));
  assert.ok(!globMatcher('src/*.ts').test('src/core/a.ts'));
  assert.ok(globMatcher('src/input/').test('src/input/keyboard.ts'));
});

test('와일드카드 매처: 정규식 특수문자는 글자 그대로, *가 많은 패턴도 빨리 끝난다 (ReDoS)', () => {
  assert.ok(globMatcher('a/**/b/?.gd').test('a/b/c.gd'));
  assert.ok(globMatcher('a/**/b/?.gd').test('a/x/y/b/c.gd'));
  assert.ok(!globMatcher('a/**/b/?.gd').test('a/b/cd.gd'));
  assert.ok(!globMatcher('src/?.ts').test('src//.ts'), '?는 /와 맞지 않는다');
  assert.ok(globMatcher('a.(b)+[c]$').test('a.(b)+[c]$'));
  assert.ok(!globMatcher('a.b').test('axb'));
  assert.ok(paramMatcher('enemy.*').test('enemy.rusher.chargeSpeed'));
  assert.ok(!paramMatcher('enemy.*').test('enemies.hp'));
  assert.ok(paramMatcher('a.(b)|c').test('a.(b)|c'));
  const evil = 'a*'.repeat(30) + 'b';
  const t0 = Date.now();
  assert.ok(!paramMatcher(evil).test('a'.repeat(60)));
  assert.ok(!globMatcher(evil).test('a'.repeat(60)));
  assert.ok(Date.now() - t0 < 1000, '백트래킹 폭발 없음');
});

// ───────────────────────────── 작업 항목 · 팀원 · 기록 ─────────────────────────────

const wi = (id, status, assignee, touches = '', extra = '') => `---
id: ${id}
kind: workitem
summary: ${id}
load: on-demand
status: ${status}
assignee: ${assignee}
${assignee ? `branch: feat/${id}\n` : ''}${touches}${extra}---
# ${id}
`;
const member = (handle, active = true) => `---\nid: team-${handle}\nkind: member\nsummary: ${handle}\nload: on-demand\nhandle: ${handle}\nemails: [${handle}@example.com]\nactive: ${active}\n---\n# ${handle}\n`;
const assumed = (id, handle) => `---\nid: ${id}\nkind: adr\nstatus: Assumed\narea: 기술\nsummary: ${id} 가정\nload: on-demand\nhandle: ${handle}\n---\n# ${id}\n`;

const WORK = {
  [`${D}/team/alice.md`]: member('alice'),
  [`${D}/team/bob.md`]: member('bob'),
  [`${D}/workitems/wi-1.md`]: wi('wi-1', 'claimed', 'alice', 'contracts: [vision]\nmodules: [system-a]\nparams: [a.*]\nassets: [public/assets/a.wav]\n'),
  [`${D}/workitems/wi-2.md`]: wi('wi-2', 'claimed', 'bob', 'modules: [system-a]\n'),
  [`${D}/workitems/wi-9.md`]: wi('wi-9', 'ready', ''),
  [`${D}/adr/002-assumed.md`]: assumed('adr-002', 'bob'),
  // 작업물 — 문서가 아니다 (front-matter 없음)
  [`${D}/people/alice/scratch/wi-1/test-log.md`]: '- run 1 (front-matter 없는 메모)\n[끊긴 링크](none.md)\n',
  // 옛 기록 — 읽지 않는다
  [`${D}/workitems/archive/wi-0.md`]: wi('wi-0', 'done', 'alice', '', 'phase: 0\nprevious_owners: []\n'),
  [`${D}/people/alice/assumptions/asm-1.md`]: '---\nid: asm-1\nkind: assumption\nsummary: 옛 가정\nload: on-demand\nstatus: active\nscope: a\nhandle: alice\n---\n결정: …\n',
  [`${D}/people/alice/sessions/wi-1.md`]: '---\nid: alice-wi-1\nkind: session\nsummary: wi-1 세션\nload: archive\nhandle: alice\nstatus: 아무 값\n---\n## 다음 첫 명령\n',
  [`${D}/history/2026/10/hist-20261012-0900-wi-0.md`]: '---\nid: hist-20261012-0900-wi-0\nkind: event\nsummary: feat | wi-0\nload: archive\nworkitem: wi-0\nhandle: alice\n---\n- 테스트 통과\n',
};
function workRoot(mutate) {
  return fixtureRoot((root) => {
    for (const [rel, content] of Object.entries(WORK)) write(root, rel, content);
    if (mutate) mutate(root);
  });
}
const workCheck = (mutate) => analyze(loadProject(workRoot(mutate)));

test('작업 기록: 정상 구조는 오류 0 — 옛 기록(세션·이력·가정 파일·phase·archive)과 scratch는 오류도 목록도 아니다', () => {
  const root = workRoot();
  const project = loadProject(root);
  const r = analyze(project);
  assert.deepEqual(r.errors, []);
  for (const id of ['asm-1', 'alice-wi-1', 'hist-20261012-0900-wi-0']) assert.ok(!project.docs.some((d) => d.id === id), id);
  assert.ok(!project.docs.some((d) => d.rel.includes('/scratch/')));
  const map = buildOutputs(project)['MAP.md'];
  for (const id of ['wi-1', 'wi-2', 'team-alice', 'alice-wi-1', 'asm-1', 'src-plan']) assert.ok(!map.includes(`\`${id}\``), id);
  assert.ok(map.includes('specmap.mjs status'));
  const ids = find(project, 'wi-1').docs.map((d) => d.id);
  assert.ok(ids.includes('wi-1') && !ids.includes('alice-wi-1'));
});

test('옛 가정 파일의 id를 가리키는 related는 깨지지 않는다', () => {
  assert.deepEqual(workCheck((root) => edit(root, `${D}/design/system-a.md`, (t) => t.replace('related: [adr-001]', 'related: [adr-001, asm-1]'))).errors, []);
});

test('가정은 ADR이다 — status: Assumed가 활성 가정이고, 확정하면 목록에서 빠진다', () => {
  const root = workRoot();
  const project = loadProject(root);
  assert.deepEqual(activeAssumptions(project).map((d) => d.id), ['adr-002']);
  assert.match(buildOutputs(project)['MAP.md'], /\| \[adr-002\]\(\.\.\/adr\/002-assumed\.md\) \| 기술 \| bob \|/);
  assert.deepEqual(workStatus(project).assumptions.map((d) => d.id), ['adr-002']);
  edit(root, `${D}/adr/002-assumed.md`, (t) => t.replace('status: Assumed', 'status: Accepted'));
  assert.deepEqual(activeAssumptions(loadProject(root)), []);
  assert.ok(codes(workCheck((r) => edit(r, `${D}/adr/002-assumed.md`, (t) => t.replace('status: Assumed', 'status: Guessed')))).includes('E-FM'));
});

test('등록되지 않은 작업자 폴더·scratch 밖의 작업물은 E-TEAM', () => {
  assert.ok(codes(workCheck((root) => write(root, `${D}/people/carol/scratch/x.txt`, 'x'))).includes('E-TEAM'));
  assert.ok(codes(workCheck((root) => write(root, `${D}/notes/log.md`, '---\nid: stray-log\nkind: worklog\nsummary: 떠도는 작업물\nload: archive\n---\n'))).includes('E-TEAM'));
  assert.ok(codes(workCheck((root) => edit(root, `${D}/team/bob.md`, (t) => t.replace('handle: bob', 'handle: bobby')))).includes('E-TEAM'));
});

test('작업 항목: 저장하는 상태는 proposed·ready·blocked·claimed — 담당자와 claimed는 함께 간다', () => {
  assert.ok(codes(workCheck((root) => edit(root, `${D}/workitems/wi-2.md`, (t) => t.replace('assignee: bob', 'assignee: dave')))).includes('E-WI'));
  assert.ok(codes(workCheck((root) => edit(root, `${D}/workitems/wi-2.md`, (t) => t.replace('assignee: bob', 'assignee:')))).includes('E-WI'), 'claimed인데 담당자 없음');
  assert.ok(codes(workCheck((root) => edit(root, `${D}/workitems/wi-2.md`, (t) => t.replace('status: claimed', 'status: ready')))).includes('E-WI'), '담당자가 있는데 claimed가 아님');
  assert.ok(codes(workCheck((root) => edit(root, `${D}/workitems/wi-2.md`, (t) => t.replace('id: wi-2', 'id: wi-two')))).includes('E-WI'), 'id와 파일 이름');
  assert.ok(codes(workCheck((root) => edit(root, `${D}/workitems/wi-9.md`, (t) => t.replace('status: ready', 'status: started')))).includes('E-FM'));
  for (const legacy of ['in_progress', 'review', 'done']) {
    assert.deepEqual(workCheck((root) => edit(root, `${D}/workitems/wi-2.md`, (t) => t.replace('status: claimed', `status: ${legacy}`))).errors, [], legacy);
  }
  const w = workCheck((root) => edit(root, `${D}/workitems/wi-2.md`, (t) => t.replace('branch: feat/wi-2\n', '')));
  assert.deepEqual(w.errors, []);
  assert.ok(w.warnings.some((x) => x.code === 'W-WI' && x.where.endsWith('wi-2.md')));
});

test('깃 저장소가 아니면 파일의 담당자로 상태를 판단한다 — 담당자 있음 = 진행 중, 옛 done·archive = 끝남, 담당자 없음 = 대기', () => {
  const s = workitemStates(loadProject(workRoot()));
  assert.equal(s.git, false);
  assert.deepEqual(Object.fromEntries(s.items.map((i) => [i.id, i.state])), { 'wi-0': 'done', 'wi-1': 'in_progress', 'wi-2': 'in_progress', 'wi-9': 'backlog' });
});

test('detect: 명세 겹침은 알리기만 한다 — 충돌 기록·순서 없이도 진행', () => {
  const root = workRoot();
  const r = detect(loadProject(root), 'wi-2');
  assert.equal(r.pairs.length, 1);
  assert.equal(r.pairs[0].other.id, 'wi-1');
  assert.deepEqual(r.pairs[0].overlaps, [{ what: 'modules', items: ['system-a'] }]);
  assert.equal('blocking' in r, false, '막는 판정이 없다');
  assert.equal(detect(loadProject(root), 'wi-404').error, '작업 항목 없음: wi-404');
});

test('detect: 계약·파라미터·에셋 경로 겹침도 종류만 알린다 — 맡기 전(대기) 항목도 확인할 수 있다', () => {
  const root = workRoot((r) => {
    write(r, `${D}/workitems/wi-3.md`, wi('wi-3', 'claimed', 'bob', 'params: [a.speed]\n'));
    write(r, `${D}/workitems/wi-4.md`, wi('wi-4', 'claimed', 'bob', 'assets: [public/assets/]\n'));
    write(r, `${D}/workitems/wi-5.md`, wi('wi-5', 'ready', '', 'contracts: [vision]\n'));
  });
  const p = loadProject(root);
  for (const [id, what] of [['wi-3', 'params'], ['wi-4', 'assets'], ['wi-5', 'contracts']]) {
    const pair = detect(p, id).pairs.find((x) => x.other.id === 'wi-1');
    assert.deepEqual(pair?.overlaps.map((o) => o.what), [what], id);
  }
  assert.ok(workStatus(p).pairs.some((x) => x.overlaps.some((o) => o.what === 'assets')));
  assert.ok(!workStatus(p).pairs.some((x) => x.a.id === 'wi-5' || x.other.id === 'wi-5'), '대기 항목끼리는 겹침으로 세지 않는다');
});

test('detect --changed: 선언 밖 명세 코드·에셋 변경과 다른 작업자 폴더 수정을 잡는다', () => {
  const root = workRoot((r) => write(r, `${D}/workitems/wi-3.md`, wi('wi-3', 'claimed', 'bob')));
  const p = loadProject(root);
  const r = detect(p, 'wi-3', { changed: ['src/a.ts', 'public/assets/a.wav', `${D}/people/alice/scratch/wi-1/test-log.md`, `${D}/people/bob/scratch/wi-3/shot.png`] });
  assert.deepEqual(r.undeclared.map((u) => u.need).sort(), ['assets: public/assets/a.wav', 'modules: system-a']);
  assert.deepEqual(r.intrusions, [`${D}/people/alice/scratch/wi-1/test-log.md`]);
  const ok = detect(p, 'wi-1', { changed: ['src/a.ts', 'public/assets/a.wav', `${D}/people/alice/scratch/wi-1/shot.png`] });
  assert.deepEqual(ok.undeclared, []);
  assert.deepEqual(ok.intrusions, []);
});

test('status: 진행 중 작업·겹침·미처리 제출물·받는 위치 파일·담당자 문제를 모은다', () => {
  const root = workRoot((r) => {
    write(r, `${D}/SOURCES/feedback-20261015.md`, '# 피드백\n');
    write(r, `${D}/SOURCES/feedback-20261015.meta.md`, '---\nid: src-feedback-20261015\nkind: source-meta\nsummary: 1차 피드백\nload: on-demand\nsource: feedback-20261015.md\nstatus: 검토 중\n---\n');
    write(r, 'asset-inbox/20261015-kenney-ui.zip', 'PK');
    edit(r, `${D}/team/bob.md`, (t) => t.replace('active: true', 'active: false'));
  });
  const s = workStatus(loadProject(root));
  assert.deepEqual(s.inFlight.map((d) => d.id), ['wi-1', 'wi-2']);
  assert.deepEqual(s.backlog.map((d) => d.id), ['wi-9']);
  assert.equal(s.pairs.length, 1);
  assert.deepEqual(s.pendingSources.map((d) => d.id), ['src-feedback-20261015']);
  assert.deepEqual(s.inbox, ['asset-inbox/20261015-kenney-ui.zip']);
  assert.ok(s.issues.some((i) => i.includes("'bob'") && i.includes('비활성')));
});

test('에셋 대장을 종류별 하위 대장으로 나눌 수 있다 — 루트별 등재 검사, 두 대장 중복은 E-ASSET', () => {
  const sub = (rows) => `---\nid: assets-audio\nkind: ledger\nsummary: 오디오 대장\nload: on-demand\nasset_roots: [public/audio]\n---\n# 오디오\n| 경로 | 유형 | 출처 | 라이선스 | 상태 |\n|---|---|---|---|---|\n${rows}`;
  const row = (p) => `| \`${p}\` | SFX | [Kenney](https://kenney.nl/assets) | CC0 | 플레이스홀더 |\n`;
  const base = (root) => write(root, 'public/audio/hit.ogg', 'OggS');
  assert.ok(codes(fixture((root) => { base(root); write(root, `${D}/assets/audio.md`, sub('')); })).includes('E-ASSET'));
  assert.deepEqual(fixture((root) => { base(root); write(root, `${D}/assets/audio.md`, sub(row('public/audio/hit.ogg'))); }).errors, []);
  const dup = fixture((root) => {
    base(root);
    write(root, `${D}/assets/audio.md`, sub(row('public/audio/hit.ogg')));
    edit(root, `${D}/ASSETS.md`, (t) => t.replace('asset_roots: [public/assets]', 'asset_roots: [public/assets, public/audio]') + `| \`public/audio/hit.ogg\` | SFX | [Kenney](https://kenney.nl/assets) | CC0 | 아니오 | 플레이스홀더 | A |\n`);
  });
  assert.ok(dup.errors.some((e) => e.code === 'E-ASSET' && e.msg.includes('두 대장')));
});

test('patternsOverlap: 리터럴·glob·접두', () => {
  assert.ok(patternsOverlap('wave.enemyCounts', 'wave.*', paramMatcher));
  assert.ok(!patternsOverlap('enemy.hp', 'wave.*', paramMatcher));
  assert.ok(patternsOverlap('a.*', 'a.b.*', paramMatcher));
  assert.ok(patternsOverlap('public/assets/audio/x.ogg', 'public/assets/audio/**', globMatcher));
  assert.ok(!patternsOverlap('public/assets/sprites/**', 'public/assets/audio/**', globMatcher));
});

test('find: 기록(작업 항목·팀원·제출 상태)은 현행 문서 뒤에 온다', () => {
  const docs = find(loadProject(workRoot()), 'a').docs;
  const records = ['workitem', 'member', 'worklog', 'source-meta'];
  const firstRecord = docs.findIndex((d) => records.includes(d.kind));
  assert.ok(firstRecord > 0);
  assert.ok(docs.slice(firstRecord).every((d) => records.includes(d.kind)));
});

test('who: 한 사람의 맡은·끝낸 작업과 가정으로 남긴 결정을 최근 순으로 모은다', () => {
  const root = workRoot((r) => write(r, `${D}/workitems/wi-3.md`, wi('wi-3', 'claimed', 'bob')));
  const p = loadProject(root);
  const a = who(p, 'alice');
  assert.ok(a.member);
  assert.deepEqual(a.current.map((d) => d.id), ['wi-1']);
  assert.deepEqual(a.done.map((d) => d.id), ['wi-0']);
  assert.deepEqual(a.assumptions, []);
  const b = who(p, 'bob');
  assert.deepEqual(b.current.map((d) => d.id), ['wi-3', 'wi-2']);
  assert.deepEqual(b.assumptions.map((d) => d.id), ['adr-002']);
  assert.equal(who(p, 'carol').member, null);
  assert.equal('history' in a || 'sessions' in a || 'handedOver' in a, false);
});

test('relative and local fragments resolve encoded, repeated and explicit anchors', () => {
  const r = fixture((root) => {
    edit(root, `${D}/VISION.md`, (text) => text + '\n## 시험 제목\n## 시험 제목\n<a id="manual"></a>\n[local](#시험-제목-1)\n[old](#old)\n');
    edit(root, 'AGENTS.md', (text) => text + `\n[ok](${D}/VISION.md#` + encodeURIComponent('시험-제목') + `)\n[explicit](${D}/VISION.md#manual)\n[old](${D}/VISION.md#gone)\n`);
  });
  const links = r.errors.filter((e) => e.code === 'E-LINK');
  assert.equal(links.length, 2);
  assert.ok(links.some((e) => e.msg.includes('#gone')));
  assert.ok(links.some((e) => e.msg.includes('#old')));
});
