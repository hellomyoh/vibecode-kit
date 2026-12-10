// 테스트용 임시 저장소 — 작업 저장소(repo)와 bare 원격(origin.git)을 OS 임시 폴더에 만든다. 도구가 쓰는 파일이 아니다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function makeRepo({ shared = 'develop' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-repo-'));
  const root = path.join(dir, 'repo'); const remote = path.join(dir, 'origin.git');
  fs.mkdirSync(root);
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  execFileSync('git', ['init', '-q', '--bare', remote], { stdio: 'pipe' });
  git('init', '-q', '-b', shared);
  git('config', 'user.email', 'alice@example.com');
  git('config', 'user.name', 'Alice');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.autocrlf', 'false');
  git('remote', 'add', 'origin', remote);
  const write = (rel, content) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, content); };
  const commit = (message) => { git('add', '-A'); git('commit', '-q', '-m', message); return git('rev-parse', 'HEAD'); };
  /** Merge `branch` into the shared branch the way GitHub does (merge commit, PR title in the body), then push. */
  const mergePr = (branch, number, title) => {
    git('switch', '-q', shared);
    git('merge', '-q', '--no-ff', '-m', `Merge pull request #${number} from org/${branch}\n\n${title}`, branch);
    git('push', '-q', 'origin', shared);
    return git('rev-parse', 'HEAD');
  };
  return { dir, root, remote, git, write, commit, mergePr, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

/** A work item file body. An empty assignee means backlog. */
export const workitem = (id, { status = 'claimed', assignee = '', kind = 'feat', touches = '' } = {}) => `---
id: ${id}
kind: workitem
summary: ${id} 작업
load: on-demand
status: ${status}
assignee: ${assignee}
branch: ${assignee ? `${kind}/${id}` : ''}
${touches}created: 2026-12-01
---
# ${id}

## 범위
`;

export const member = (handle) => `---\nid: team-${handle}\nkind: member\nsummary: ${handle}\nload: on-demand\nhandle: ${handle}\nemails: [${handle}@example.com]\nactive: true\n---\n# ${handle}\n`;
