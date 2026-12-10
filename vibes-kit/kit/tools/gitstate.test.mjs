// 작업 항목 상태를 깃에서 읽는 부분의 테스트 — 임시 저장소와 bare 원격을 만든다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { collectClaims } from './claims.mjs';
import { DOCS as D, loadConfig } from './config.mjs';
import { makeRepo, member, workitem } from './fixture-repo.mjs';
import { gitWorkState, isRepoRoot, progressLabel, readBlobs, sharedRef, unmergedWorkBranches } from './gitstate.mjs';
import { analyze, detect, loadProject, who, workStatus, workitemStates } from './specmap.mjs';

const WI = { backlog: 'wi-20261201-backlog', done: 'wi-20261201-done', legacy: 'wi-20261101-legacy', open: 'wi-20261202-open', local: 'wi-20261203-local', returned: 'wi-20261204-returned' };

/**
 * develop: a backlog item, a merged claimed item, an old archived item.
 * origin: fix/<open> (claimed, unmerged), chore/<returned> (handed back, unmerged). Local only: feat/<local> (claimed, not pushed) — checked out.
 */
function scenario() {
  const r = makeRepo();
  r.write(`${D}/team/alice.md`, member('alice'));
  r.write(`${D}/team/bob.md`, member('bob'));
  r.write(`${D}/design/system-a.md`, '---\nid: system-a\nkind: spec\nsummary: A\nload: on-demand\ncode: [src/a.ts]\n---\n# A\n');
  r.write('src/a.ts', 'export const a = 1;\n');
  r.write(`${D}/workitems/${WI.backlog}.md`, workitem(WI.backlog, { status: 'ready' }));
  r.write(`${D}/workitems/archive/${WI.legacy}.md`, workitem(WI.legacy, { status: 'done', assignee: 'alice' }));
  r.commit('chore: start'); r.git('push', '-q', '-u', 'origin', 'develop');

  r.git('switch', '-q', '-c', `feat/${WI.done}`);
  r.write(`${D}/workitems/${WI.done}.md`, workitem(WI.done, { assignee: 'alice', touches: 'modules: [system-a]\n' }));
  r.commit(`feat: claim ${WI.done}`);
  r.write('src/a.ts', 'export const a = 2;\n'); r.commit('feat: change a');
  r.git('push', '-q', 'origin', `feat/${WI.done}`);
  r.mergePr(`feat/${WI.done}`, 1, 'feat: a를 바꾼다 (v0.1.0)');
  r.git('push', '-q', 'origin', '--delete', `feat/${WI.done}`); // merged branches are deleted

  r.git('switch', '-q', '-c', `fix/${WI.open}`, 'develop');
  r.write(`${D}/workitems/${WI.open}.md`, workitem(WI.open, { assignee: 'bob', kind: 'fix', touches: 'modules: [system-a]\n' }));
  r.commit(`fix: claim ${WI.open}`); r.git('push', '-q', 'origin', `fix/${WI.open}`);

  r.git('switch', '-q', '-c', `chore/${WI.returned}`, 'develop');
  r.write(`${D}/workitems/${WI.returned}.md`, workitem(WI.returned, { status: 'ready' }));
  r.write('half-done.txt', 'work left on the branch\n');
  r.commit(`chore: hand back ${WI.returned}`); r.git('push', '-q', 'origin', `chore/${WI.returned}`);

  r.git('switch', '-q', '-c', `feat/${WI.local}`, 'develop');
  r.write(`${D}/workitems/${WI.local}.md`, workitem(WI.local, { assignee: 'alice', touches: 'modules: [system-a]\n' }));
  r.commit(`feat: claim ${WI.local}`);
  r.git('fetch', '-q', '--prune', 'origin');
  return r;
}

test('done / in progress / backlog are read from git — nothing is stored after the claim and no file moves', () => {
  const r = scenario();
  try {
    const cfg = loadConfig(r.root);
    assert.equal(isRepoRoot(r.root), true);
    assert.equal(sharedRef(r.root, cfg), 'origin/develop');
    const gs = gitWorkState(r.root, cfg);
    assert.deepEqual([...gs.done.keys()].sort(), [WI.legacy, WI.done].sort(), 'claimed item on the shared branch + the old archived item');
    assert.deepEqual([...gs.backlog.keys()], [WI.backlog]);
    assert.deepEqual(gs.remote.map((i) => [i.id, i.branch, i.assignee]).sort(), [[WI.open, `fix/${WI.open}`, 'bob'], [WI.returned, `chore/${WI.returned}`, null]].sort());
    assert.equal(gs.branches, 2, 'the merged branch is gone, the local-only branch is not remote');
    assert.deepEqual(unmergedWorkBranches(r.root, 'origin/develop').map((b) => b.id).sort(), [WI.open, WI.returned].sort());

    const project = loadProject(r.root); // checked out: feat/<local>
    const states = workitemStates(project);
    assert.equal(states.git, true); assert.equal(states.ref, 'origin/develop'); assert.equal(states.doneCount, 2);
    const by = Object.fromEntries(states.items.map((i) => [i.id, i]));
    assert.equal(by[WI.done].state, 'done');
    assert.equal(by[WI.done].status, 'claimed', 'the stored status never becomes "done"');
    assert.equal(by[WI.legacy].state, 'done');
    assert.equal(by[WI.backlog].state, 'backlog');
    assert.equal(by[WI.local].state, 'in_progress'); assert.equal(by[WI.local].source, '작업 폴더');
    assert.equal(by[WI.open].state, 'in_progress'); assert.equal(by[WI.open].source, `fix/${WI.open}`); assert.equal(by[WI.open].doc.rel, null, 'seen only on its remote branch');
    assert.equal(by[WI.returned].state, 'backlog'); assert.equal(by[WI.returned].returned, true);
    assert.ok(fs.existsSync(path.join(r.root, D, 'workitems', `${WI.done}.md`)), 'the finished item stays where it was');

    assert.deepEqual(analyze(project).errors, []);
    const s = workStatus(project);
    assert.deepEqual(s.inFlight.map((d) => d.id), [WI.open, WI.local]);
    assert.deepEqual(s.backlog.map((d) => d.id), [WI.backlog, WI.returned]);
    assert.equal(s.pairs.length, 1, 'the local claim overlaps the claim on the remote branch');
    assert.ok(s.issues.some((i) => i.includes(WI.returned) && i.includes(`chore/${WI.returned}`)));
    assert.deepEqual(detect(project, WI.local).pairs.map((p) => p.other.id), [WI.open]);
    assert.deepEqual(detect(project, WI.done).pairs, [], 'a finished item overlaps nothing');
    assert.deepEqual(who(project, 'alice').done.map((d) => d.id), [WI.done, WI.legacy]);
    assert.deepEqual(who(project, 'alice').current.map((d) => d.id), [WI.local]);
    assert.deepEqual(who(project, 'bob').current.map((d) => d.id), [WI.open]);
  } finally { r.done(); }
});

test('claims: remote work branches plus the current branch own unpushed claim; overlaps for one item; works without gh', () => {
  const r = scenario();
  try {
    const cfg = loadConfig(r.root);
    const c = collectClaims(r.root, cfg, { wiId: WI.local });
    assert.deepEqual(c.inFlight.map((i) => [i.id, i.branch]), [[WI.open, `fix/${WI.open}`], [WI.local, `feat/${WI.local}`]]);
    assert.equal(c.me.id, WI.local); assert.equal(c.meState, 'in_progress'); assert.equal(c.gh, false);
    assert.equal(collectClaims(r.root, cfg, { wiId: WI.done }).meState, 'done');
    assert.equal(collectClaims(r.root, cfg, { wiId: WI.backlog }).meState, 'backlog');
    assert.equal(collectClaims(r.root, cfg, { wiId: 'wi-20990101-none' }).me, null);
    // on the shared branch itself nothing local is added
    r.git('switch', '-q', 'develop');
    assert.deepEqual(collectClaims(r.root, cfg).inFlight.map((i) => i.id), [WI.open]);
    assert.equal(progressLabel(null), '진행 중');
    assert.equal(progressLabel({ number: 7, isDraft: true }), '진행 중 (초안 PR #7)');
    assert.equal(progressLabel({ number: 7, isDraft: false }), '검토 중 (PR #7)');
  } finally { r.done(); }
});

test('without origin the local shared branch is used; outside a repository git state is simply absent', () => {
  const r = makeRepo();
  try {
    r.write(`${D}/team/alice.md`, member('alice'));
    r.write(`${D}/workitems/wi-20261201-a.md`, workitem('wi-20261201-a', { assignee: 'alice' }));
    r.commit('chore: start');
    const cfg = loadConfig(r.root);
    assert.equal(sharedRef(r.root, cfg), 'develop');
    assert.deepEqual([...gitWorkState(r.root, cfg).done.keys()], ['wi-20261201-a']);
    assert.equal(sharedRef(r.root, { ...cfg, shared_branch: 'trunk' }), null);
    assert.equal(gitWorkState(r.root, { ...cfg, shared_branch: 'trunk' }), null);
    assert.equal(collectClaims(r.root, { ...cfg, shared_branch: 'trunk' }), null);
    const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-plain-'));
    assert.equal(isRepoRoot(plain), false);
    assert.equal(gitWorkState(plain, cfg), null);
    assert.equal(isRepoRoot(path.join(r.root, D)), false, 'a folder inside a repository is not its root');
    fs.rmSync(plain, { recursive: true, force: true });
  } finally { r.done(); }
});

test('readBlobs reads many objects with one process and maps missing ones to null', () => {
  const r = makeRepo();
  try {
    r.write('a.txt', '가나다\n'); r.write('dir/b b.txt', 'B\n'); r.commit('files');
    const blobs = readBlobs(r.root, ['HEAD:a.txt', 'HEAD:none.txt', 'HEAD:dir/b b.txt', 'HEAD:dir']);
    assert.equal(blobs.get('HEAD:a.txt'), '가나다\n');
    assert.equal(blobs.get('HEAD:none.txt'), null);
    assert.equal(blobs.get('HEAD:dir/b b.txt'), 'B\n');
    assert.equal(blobs.get('HEAD:dir'), null, 'a tree is not a file');
    assert.equal(readBlobs(r.root, []).size, 0);
  } finally { r.done(); }
});

test('a committed generated index is reported (W-GEN) — the index folder is meant to be ignored', () => {
  const r = makeRepo();
  try {
    r.write(`${D}/VISION.md`, '---\nid: vision\nkind: contract\nsummary: 비전\nload: on-demand\n---\n# VISION\n');
    r.write(`${D}/.index/MAP.md`, '<!-- GENERATED -->\n');
    r.commit('chore: start (index committed by mistake)');
    const tracked = analyze(loadProject(r.root));
    assert.deepEqual(tracked.errors, []);
    assert.ok(tracked.warnings.some((w) => w.code === 'W-GEN' && w.where === `${D}/.index/MAP.md`));
    r.git('rm', '-q', '--cached', `${D}/.index/MAP.md`);
    r.write('.gitignore', `${D}/.index/\n`); r.commit('chore: ignore the index');
    assert.ok(!analyze(loadProject(r.root)).warnings.some((w) => w.code === 'W-GEN'));
  } finally { r.done(); }
});
