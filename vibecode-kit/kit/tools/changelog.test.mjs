// changelog.mjs 자체 테스트 — 실행: node --test <문서 폴더>/kit/tools/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignPrs, categoryOf, cleanTitle, compareVersions, kstDate, parseMergeMessage, parseVersion, prLines, readRepo, renderChangelog, renderEntry, renderRelease, repoWebUrl } from './changelog.mjs';
import { makeRepo } from './fixture-repo.mjs';

const URL_ = 'https://github.example.com/org/repo';

test('PR 제목 정리 — 종류, 끝의 작업 항목·버전 떼기', () => {
  assert.deepEqual(cleanTitle('fix: 기동 검사 — 준비 완료 로그 (wi-20261028-ready-log) (v0.45.2)'), { type: 'fix', text: '기동 검사 — 준비 완료 로그' });
  assert.deepEqual(cleanTitle('feat(ui)!: 설정 창 (v1.2.0) (wi-a, wi-b)'), { type: 'feat', text: '설정 창' });
  assert.deepEqual(cleanTitle('Comic Physics, Visual Juice'), { type: null, text: 'Comic Physics, Visual Juice' });
  assert.deepEqual(cleanTitle('tune: 번들 v0.39.1 — 투척 거리 증가 (throw-distance)'), { type: 'tune', text: '번들 v0.39.1 — 투척 거리 증가 (throw-distance)' });
});

test('분류 — 제목 종류, 없으면 브랜치, 모르면 기타', () => {
  assert.equal(categoryOf('feat', 'fix/x'), '기능');
  assert.equal(categoryOf(null, 'tune/wi-1'), '튜닝');
  assert.equal(categoryOf(null, 'refactor/wi-1'), '구조');
  assert.equal(categoryOf(null, 'experiment/comic'), '기타');
  assert.equal(categoryOf('chore', 'chore/x'), '기타');
  assert.equal(categoryOf('docs', 'docs/x'), '문서');
});

test('머지 커밋 메시지 — 작업 항목 id는 브랜치 이름에서 읽는다', () => {
  assert.deepEqual(parseMergeMessage('Merge pull request #234 from org/fix/wi-20261028-one\n\nfix: 제목 (v0.45.2)\n'), { n: 234, branch: 'fix/wi-20261028-one', title: 'fix: 제목 (v0.45.2)', wis: ['wi-20261028-one'] });
  assert.deepEqual(parseMergeMessage('Merge pull request #9 from org/docs/typo'), { n: 9, branch: 'docs/typo', title: 'docs/typo', wis: [] });
  assert.equal(parseMergeMessage('merge: origin/develop (#1) into x — sync'), null);
});

test('저장소 웹 주소 — https·ssh, 인증 정보는 버린다', () => {
  assert.equal(repoWebUrl('https://github.example.com/org/repo.git\n'), URL_);
  assert.equal(repoWebUrl('https://user:secret@github.example.com/org/repo.git'), URL_);
  assert.equal(repoWebUrl('git@github.example.com:org/repo.git'), URL_);
  assert.equal(repoWebUrl('ssh://git@github.example.com:22/org/repo.git'), URL_);
  assert.equal(repoWebUrl(''), null);
});

test('버전 비교 · 한국 시간 날짜', () => {
  assert.ok(compareVersions('v0.10.0', 'v0.9.9') > 0);
  assert.equal(compareVersions('v1.2.3', 'v1.2.3'), 0);
  assert.equal(parseVersion('1.2.3'), null, '태그는 v로 시작한다');
  assert.equal(kstDate(Date.UTC(2026, 9, 28, 15, 30) / 1000), '2026-10-29');
  assert.equal(kstDate(Date.UTC(2026, 9, 28, 14, 59) / 1000), '2026-10-28');
});

// first-parent a─b─c─d─e─f─g, merge: b #1 · c #2 · e #3(문서, 태그 없음) · f #4 · g #5(아직 태그 없음)
const fp = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const pr = (n, branch, title, wis = []) => ({ n, branch, title, wis });
const merges = new Map([
  ['b', pr(1, 'feat/wi-one', 'feat: 하나')],
  ['c', pr(2, 'fix/wi-two', 'fix: 둘 (v0.1.0)')],
  ['e', pr(3, 'docs/wi-three', 'docs: 셋')],
  ['f', pr(4, 'tune/wi-20261101-four', 'tune: 넷 (v0.2.0)', ['wi-20261101-four'])],
  ['g', pr(5, 'feat/wi-five', 'feat: 다섯')],
]);

test('태그마다 처음 들어간 PR 전부 — 흐름 밖 태그, 같은 커밋 태그, 태그 없는 PR은 다음 태그로, 마지막 태그 뒤는 미출시', () => {
  const tags = [
    { name: 'v0.2.0', commit: 'f', date: '2026-11-01', time: 40 },
    { name: 'v0.1.0', commit: 'c', date: '2026-10-30', time: 20 },
    { name: 'v0.1.1', commit: 'c', date: '2026-10-31', time: 30 },
    { name: 'v0.0.9', commit: 'main1', date: '2026-10-29', time: 10, subject: 'v0.0.9 — main 반영' },
  ];
  const reach = { main1: new Set(['main1', 'a', 'b']) };
  const out = assignPrs(tags, fp, merges, (t) => reach[t.commit]);
  assert.deepEqual(out.entries.map((e) => [e.tag, e.onBase, e.sameAs, e.prs.map((p) => p.n)]), [
    ['v0.0.9', false, null, [1]],
    ['v0.1.0', true, null, [2]],
    ['v0.1.1', true, 'v0.1.0', []],
    ['v0.2.0', true, null, [3, 4]],
  ]);
  assert.deepEqual(out.unreleased.map((p) => p.n), [5]);
  assert.deepEqual(assignPrs([], fp, merges, () => new Set()).unreleased.map((p) => p.n), [1, 2, 3, 4, 5]);
});

test('태그 한 절 — 분류 순서, PR 링크, 작업 항목 id', () => {
  const e = { tag: 'v0.2.0', date: '2026-11-01', onBase: true, prs: [merges.get('e'), merges.get('f')] };
  assert.equal(renderEntry(e, URL_), [
    '## v0.2.0 · 2026-11-01',
    `- 튜닝: 넷 ([#4](${URL_}/pull/4) · wi-20261101-four)`,
    `- 문서: 셋 ([#3](${URL_}/pull/3))`,
    '',
  ].join('\n'));
  assert.deepEqual(prLines([pr(5, 'feat/x', 'feat: a < b')], null), ['- 기능: a &lt; b (#5)']);
  assert.match(renderEntry({ tag: 'v0.1.1', date: '2026-10-31', onBase: true, prs: [] }, URL_), /변경 없음/);
  assert.match(renderEntry({ tag: 'v0.0.9', date: '2026-10-29', onBase: false, subject: 'v0.0.9 — main 반영', prs: [] }, URL_), /머지 흐름 밖의 태그 — 태그 메시지: v0\.0\.9 — main 반영/);
});

test('출력 전체 — 미출시 PR이 먼저, 그다음 최근 태그부터; Release는 태그를 단 PR이 제목', () => {
  const e1 = { tag: 'v0.1.0', date: '2026-10-30', onBase: true, prs: [merges.get('b'), merges.get('c')] };
  const e2 = { tag: 'v0.2.0', date: '2026-11-01', onBase: true, prs: [merges.get('e'), merges.get('f')] };
  const text = renderChangelog({ entries: [e1, e2], unreleased: [merges.get('g')] }, null);
  assert.match(text, /^# 변경 내역\n\n## 아직 태그에 들지 않음 \(PR 1개\)\n- 기능: 다섯 \(#5\)\n/);
  assert.ok(text.indexOf('## v0.2.0') < text.indexOf('## v0.1.0'), '최신 태그가 위');
  assert.ok(text.endsWith('\n') && !text.endsWith('\n\n'));
  const limited = renderChangelog({ entries: [e1, e2], unreleased: [] }, null, 1);
  assert.match(limited, /- 없음/); assert.ok(!limited.includes('## v0.1.0')); assert.match(limited, /더 오래된 태그 1개/);
  const r = renderRelease(e2, URL_);
  assert.equal(r.title, 'v0.2.0 — 넷');
  assert.match(r.notes, /^2026-11-01 · 포함 PR 2개\n/);
  assert.ok(renderRelease({ ...e2, prs: [pr(9, 'feat/x', `feat: ${'가'.repeat(200)}`)] }, URL_).title.length <= 90);
});

test('readRepo: first-parent 머지와 태그를 깃에서 읽는다 — 저장소에 아무 파일도 쓰지 않는다', () => {
  const r = makeRepo();
  try {
    r.write('a.txt', '1\n'); r.commit('chore: start'); r.git('push', '-q', '-u', 'origin', 'develop');
    const branch = (name, n, title) => { r.git('switch', '-q', '-c', name, 'develop'); r.write(`${n}.txt`, `${n}\n`); r.commit(title); return r.mergePr(name, n, title); };
    const first = branch('feat/wi-20261201-one', 1, 'feat: 하나 (v0.1.0)');
    r.git('tag', '-a', 'v0.1.0', first, '-m', 'v0.1.0'); r.git('push', '-q', 'origin', 'v0.1.0');
    branch('docs/typo', 2, 'docs: 오탈자');
    const repo = readRepo(r.root, 'develop');
    const out = assignPrs(repo.tags, repo.fp, repo.merges, repo.reachOf);
    assert.deepEqual(out.entries.map((e) => [e.tag, e.prs.map((p) => [p.n, p.wis])]), [['v0.1.0', [[1, ['wi-20261201-one']]]]]);
    assert.deepEqual(out.unreleased.map((p) => [p.n, p.title, p.wis]), [[2, 'docs: 오탈자', []]]);
    assert.equal(r.git('status', '--porcelain'), '');
    assert.throws(() => readRepo(r.root, 'no-such-branch'), /git fetch/);
  } finally { r.done(); }
});
