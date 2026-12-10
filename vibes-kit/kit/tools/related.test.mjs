import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { analyze, BLOCK_END, BLOCK_START, bodyUpdate, classifyTips, commentFor, describe, gate, isStrong, planComment, renderBlock, upsertBlock } from './related.mjs';

/** A throwaway repository: `base` is the shared branch, work branches are cut from it. */
function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'related-'));
  const git = (args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git(['init', '-q', '-b', 'base']);
  git(['config', 'user.email', 'test@example.com']);
  git(['config', 'user.name', 'test']);
  git(['config', 'commit.gpgsign', 'false']);
  let n = 0;
  const commit = (file) => {
    fs.writeFileSync(path.join(dir, file), `${++n}\n`, { flag: 'a' });
    git(['add', file]);
    git(['commit', '-q', '-m', `${file} ${n}`]);
    return git(['rev-parse', 'HEAD']).trim();
  };
  commit('root.txt');
  return { dir, git, commit, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('a branch that merged another PR branch includes it up to the merge point', () => {
  const r = repo();
  try {
    r.git(['switch', '-q', '-c', 'f1', 'base']);
    r.commit('f1.txt');
    const point = r.commit('f1.txt');
    r.git(['switch', '-q', '-c', 'f2', 'base']);
    r.commit('f2.txt');
    r.git(['merge', '-q', '--no-ff', '-m', 'merge f1', 'f1']);
    r.commit('f2.txt');
    r.git(['switch', '-q', 'f1']);
    r.commit('f1.txt'); // f1 moves on after f2 took it
    r.commit('f1.txt');

    const mine = analyze(r.git, { baseRef: 'base', headRef: 'f2', otherRef: 'f1', myNumber: 400, theirNumber: 410 });
    assert.deepEqual(mine.includes, [point]);
    assert.deepEqual(mine.included, []);
    assert.equal(mine.missing, 2);
    assert.deepEqual(mine.files, [], 'file overlap is not listed for an include relation');

    const theirs = analyze(r.git, { baseRef: 'base', headRef: 'f1', otherRef: 'f2', myNumber: 410, theirNumber: 400 });
    assert.deepEqual(theirs.included, [point]);
    assert.deepEqual(theirs.includes, []);
    assert.equal(theirs.ahead, 2);
  } finally { r.done(); }
});

test('a shared-branch merge on both sides is not a relation; a common file is an overlap', () => {
  const r = repo();
  try {
    r.git(['switch', '-q', '-c', 'a', 'base']);
    r.commit('same.txt');
    r.commit("VERSION");
    r.git(['switch', '-q', '-c', 'b', 'base']);
    r.commit('same.txt');
    r.commit('VERSION');
    r.commit('only-b.txt');
    r.git(['switch', '-q', 'base']);
    r.commit('root.txt');
    for (const branch of ['a', 'b']) { r.git(['switch', '-q', branch]); r.git(['merge', '-q', '--no-ff', '-m', 'sync', 'base']); }

    const rel = analyze(r.git, { baseRef: 'base', headRef: 'a', otherRef: 'b', myNumber: 2, theirNumber: 1, sharedFiles: new Set(['VERSION']) });
    assert.deepEqual([rel.includes, rel.included, rel.common], [[], [], []]);
    assert.deepEqual(rel.files, ['same.txt'], 'the version file every PR touches is not an overlap');
    assert.equal(rel.sharedFiles, 1);
    assert.deepEqual(analyze(r.git, { baseRef: 'base', headRef: 'a', otherRef: 'b', myNumber: 2, theirNumber: 1 }).files.sort(), ['VERSION', 'same.txt']);
  } finally { r.done(); }
});

test('a branch cut from another PR branch: the PR opened first owns the shared commits', () => {
  const tip = 'c1';
  const sets = { tips: [tip], mineFirst: new Set([tip, 'm']), theirsFirst: new Set([tip, 't']) };
  assert.deepEqual(classifyTips({ ...sets, myNumber: 12, theirNumber: 10 }).includes, [tip]);
  assert.deepEqual(classifyTips({ ...sets, myNumber: 10, theirNumber: 12 }).included, [tip]);
  assert.deepEqual(classifyTips({ ...sets, myNumber: null, theirNumber: 12 }).includes, [tip], 'no PR yet = the later one');
  assert.deepEqual(classifyTips({ tips: [tip], mineFirst: new Set(), theirsFirst: new Set(), myNumber: 1, theirNumber: 2 }).common, [tip]);
});

const rel = (over = {}) => ({ number: 410, title: 'F1', isDraft: true, includes: [], included: [], common: [], missing: 0, ahead: 0, files: [], requires: null, ...over });

test('body block lists each relation and is replaced in place', () => {
  const block = renderBlock([rel({ includes: ['c3f982fe1aaaa'], missing: 4 }), rel({ number: 412, isDraft: false, title: 'mortar', files: ['a.gd', 'b.gd'] })]);
  assert.match(block, /\*\*포함\*\* #410 \(초안\) F1/);
  assert.match(block, /포함 지점 c3f982fe1, 그 뒤 그 PR에 더해진 커밋 4개는 없음/);
  assert.match(block, /\*\*파일 겹침\*\* #412 mortar — a\.gd, b\.gd/);
  assert.match(renderBlock([]), /- 없음/);
  assert.deepEqual(describe(rel({ requires: 'wi-20261110-campaign-f1' })).length, 1);

  const first = upsertBlock('설명\n', block);
  assert.ok(first.startsWith('설명\n\n' + BLOCK_START) && first.trimEnd().endsWith(BLOCK_END));
  const second = upsertBlock(`${first}\n## 검증\n통과`, renderBlock([]));
  assert.equal(second.split(BLOCK_START).length, 2, 'one block only');
  assert.match(second, /- 없음/);
  assert.match(second, /## 검증\n통과/, 'text after the block is kept');
  assert.equal(upsertBlock('', block), `${block}\n`);
});

test('comment on the other PR: new relation notifies, changed facts edit in place, same facts are left alone', () => {
  const me = { number: 400, title: 'F2', isDraft: false };
  const wanted = commentFor(me, rel({ includes: ['c3f982fe1aaaa'], missing: 4 }));
  assert.equal(wanted.type, 'includes');
  assert.match(wanted.body, /^<!-- related-pr from=400 type=includes key=c3f982fe1\/4 -->/);
  assert.match(wanted.body, /커밋 4개는 #400에 없습니다/);

  assert.deepEqual(planComment([], 400, wanted), { action: 'create' });
  assert.deepEqual(planComment([{ id: 7, body: wanted.body }], 400, wanted), { action: 'skip', id: 7 });
  const older = commentFor(me, rel({ includes: ['c3f982fe1aaaa'], missing: 0 }));
  assert.deepEqual(planComment([{ id: 7, body: older.body }], 400, wanted), { action: 'update', id: 7 });
  assert.deepEqual(planComment([{ id: 7, body: older.body.replace('from=400', 'from=401') }], 400, wanted), { action: 'create' }, 'another PR\'s marker');
  const requires = commentFor(me, rel({ requires: 'wi-20261110-campaign-f1' }));
  assert.equal(requires.type, 'requires');
  assert.deepEqual(planComment([{ id: 7, body: requires.body }], 400, wanted), { action: 'create' }, 'relation type changed');
  assert.deepEqual(planComment([{ id: 1, body: '그냥 코멘트' }, { id: 2, body: null }], 400, wanted), { action: 'create' });
});

test('nothing is written for file overlap alone; an old block is still kept up to date', () => {
  const overlap = rel({ number: 412, isDraft: false, files: ['a.gd'] });
  const include = rel({ includes: ['c3f982fe1aaaa'] });
  assert.equal(isStrong(overlap), false);
  assert.equal(isStrong(include), true);
  assert.equal(isStrong(rel({ included: ['c3f982fe1aaaa'] })), true);
  assert.equal(isStrong(rel({ requires: 'wi-20261110-campaign-f1' })), true);

  assert.equal(bodyUpdate('설명', [overlap]), null, 'no strong relation, no block → body untouched');
  assert.equal(bodyUpdate(null, []), null);
  const written = bodyUpdate('설명', [include, overlap]);
  assert.match(written, /\*\*포함\*\* #410/);
  assert.doesNotMatch(written, /파일 겹침/, 'the block lists strong relations only');
  assert.equal(bodyUpdate(written, [include, overlap]), null, 'same facts → nothing to write');
  assert.match(bodyUpdate(written, [overlap]), /- 없음/, 'relation gone → the old block says so');
});

test('merge gate: an included draft PR blocks unless the user said to merge it together', () => {
  const draft = rel({ includes: ['c3f982fe1aaaa'] });
  const ready = rel({ number: 403, isDraft: false, includes: ['da43e8d9daaaa'] });
  const includedByDraft = rel({ number: 420, included: ['abc'] });
  assert.deepEqual(gate([draft, ready, includedByDraft]).blockers.map((r) => r.number), [410]);
  const lifted = gate([draft, ready], new Set([410]));
  assert.deepEqual([lifted.blockers.length, lifted.allowed.map((r) => r.number)], [0, [410]]);
  assert.match(describe({ ...draft, together: true })[0], /사용자 지시로 함께 merge한다/);
});
