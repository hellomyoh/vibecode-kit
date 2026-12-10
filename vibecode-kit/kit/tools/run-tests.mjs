#!/usr/bin/env node
// 킷 도구 테스트를 한 번에 실행한다 — 어느 폴더에서, 어느 Node(18+)로 실행해도 같다:
//   node <문서 폴더>/kit/tools/run-tests.mjs
// (`node --test <폴더>`는 Node 버전에 따라 폴더를 받지 않는다 — 여기서 테스트 파일을 하나씩 넘긴다.)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const files = fs.readdirSync(here).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => path.join(here, f));
const result = spawnSync(process.execPath, ['--test', ...process.argv.slice(2), ...files], { stdio: 'inherit' });
process.exitCode = result.status ?? 1;
