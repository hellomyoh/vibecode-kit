import crypto from 'node:crypto';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

// Git compare-and-swap works across worktrees and releases Git's internal
// ref lock on exit. A dead process's ownership token can be replaced atomically.
export function withMergeLock(root, number, run) {
  if (!/^[1-9]\d*$/.test(String(number))) throw new Error('Invalid PR number');
  const ref = 'refs/speckit/merging/' + number;
  function git(args, input) {
    return spawnSync('git', args, {cwd: root, input, encoding: 'utf8'});
  }
  const owner = {pid: process.pid, host: os.hostname(), nonce: crypto.randomUUID()};
  const blob = git(['hash-object', '-w', '--stdin'], JSON.stringify(owner));
  if (blob.status !== 0) throw new Error(blob.stderr);
  const token = blob.stdout.trim();
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = git(['rev-parse', '--verify', '--quiet', ref]);
    if (current.status !== 0 && current.status !== 1) throw new Error(current.stderr);
    const old = current.stdout.trim();
    if (old) {
      const stored = git(['cat-file', 'blob', old]);
      if (stored.status !== 0) throw new Error(stored.stderr);
      const holder = JSON.parse(stored.stdout);
      if (holder.host !== owner.host) return {busy: true, holder};
      try { process.kill(holder.pid, 0); return {busy: true, holder}; }
      catch (err) { if (err.code !== 'ESRCH') throw err; }
    }
    if (git(['update-ref', ref, token, old || '0'.repeat(token.length)]).status !== 0) continue;
    try { return {busy: false, value: run()}; }
    finally {
      const release = git(['update-ref', '-d', ref, token]);
      if (release.status !== 0) throw new Error(release.stderr);
    }
  }
  throw new Error('Could not acquire ownership of PR #' + number);
}
