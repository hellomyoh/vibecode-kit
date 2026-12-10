---
id: proc-git
kind: procedure
owner: kit
summary: Git·작업 발행·버전의 규칙 — 브랜치, 단순 변경 경로, 초안 PR, 동기화, 머지, 버전 번호, 태그, 보호
load: on-demand
read_when: [브랜치 생성, 초안 PR, 작업 겹침, 머지, 버전 증가, 태그, 릴리스 브랜치 반영, 단순 변경인지 판단]
owns: [git.rules]
related: [workflow, proc-merge, proc-related-prs, proc-tag, proc-release]
---
# Git 규칙

공유 브랜치(기본 `develop`)와 릴리스 브랜치(기본 `main`)에 직접 커밋·push하지 않는다. 이름은 `config.json`.
모든 변경(작업 항목·팀원·제출 자료·에셋 원본·작업물 포함)은 작업별 PR로 반영한다.

## 시작과 발행

**단순 변경** — 표시 문구·오탈자·주석만 바꾸는 변경은 최신 공유 브랜치에서 작업 브랜치(`<종류>/<짧은-설명>`)를 만들고
PR 본문에 범위와 확인 결과를 적는다. 작업 항목을 만들지 않는다. 동작·설정값·의존성이 바뀌면 일반 절차로 전환한다.

**일반 변경**:

1. 신원은 `git config user.email`을 `team/*.md`와 맞춘다. 없으면 첫 PR에서 등록한다 ([WORKFLOW](../WORKFLOW.md) 3.1).
2. fetch 후 최신 공유 브랜치에서 `git switch -c <종류>/<wi-id> --no-track origin/<공유 브랜치>`.
   종류는 `feat`·`fix`·`tune`·`docs`·`chore`·`refactor`·`perf`·`test`.
3. `node vibecode-kit/kit/tools/claims.mjs <wi-id>`로 겹침을 확인한다. 겹쳐도 시작하고 PR 번호와 파일을 작업 항목에 적는다.
   같은 사람의 같은 코드 파일이면 한 PR로 합치기를 권하고 사용자가 고른다.
4. 범위(touches)를 채운 작업 항목(`status: claimed`·`assignee`·`branch`)을 첫 커밋으로 push하고 바로 초안 PR을 연다. 작업 하나 = PR 하나.
5. 초안 PR을 연 직후 `node vibecode-kit/kit/tools/related.mjs`를 실행한다. 결과가 **기록할 것 있음**이면 `--post`를 붙여 기록한다 ([연관 PR](related-prs.md)).
6. 구현하고 의미 있는 단위마다 Conventional Commits로 commit·push한다. 남의 작업자 폴더를 고치지 않는다. 다른 작업의 미커밋 파일은 보존한다.

## 동기화와 머지

- 작업 브랜치에서 세션을 다시 시작할 때와 머지 직전에 `node vibecode-kit/kit/tools/sync.mjs --keep`으로 최신 공유 브랜치를 받는다.
  기계적인 충돌은 도구가 풀고, 코드·문장은 작성자가 양쪽 의도를 살려 푼다. 판단할 수 없으면 머지 관리자에게 넘긴다.
- 머지 검증은 관련 검사와 Git 충돌 검사뿐이다. 통과한 결과는 재사용하고, 머지 전후에 전체 검사를 실행하지 않는다 ([검증](validation.md)).
- 초안·미완료 작업은 머지하지 않는다. 리뷰 승인이 없어도 사용자 머지 지시로 진행한다. 지시가 없으면 완료를 보고하고 기다린다.
- 머지는 `node vibecode-kit/kit/tools/merge-pr.mjs <PR 번호>` ([머지](merge.md)). 머지된 작업 브랜치는 도구가 지운다.
- 남의 PR은 머지 관리자만 머지한다.
- 릴리스 브랜치 반영은 공유 브랜치 → 릴리스 브랜치 PR 승격이며 사용자가 지시할 때만 한다. 승격만으로 새 버전을 만들지 않는다 ([릴리스](release.md)).

## 버전과 태그

- 형식은 `MAJOR.MINOR.PATCH`. **버전은 머지할 때 올린다** — `config.json`의 `version.files`에 적힌 파일을 머지 도구가 머지 직전 커밋에서 같은 번호로 맞추고 PR 제목 끝에 `(vX.Y.Z)`를 붙인다.
- 번호: `feat` 작업은 MINOR +1(PATCH 0), 그 밖은 PATCH +1. MAJOR는 사용자가 지시할 때만 올린다.
  기준은 최신 공유 브랜치의 버전과 원격 최신 `v*` 태그 중 큰 값이다.
- `version.bump_paths`에 해당하지 않는 변경(문서·킷 도구만 바꾼 PR 등)은 버전을 올리지 않는다.
- **태그 생성·push는 명시적 태그 지시 때만** 한다. PR 생성·머지 지시는 태그 지시가 아니다. 기존 태그는 옮기거나 덮어쓰지 않는다 ([태그](tag.md)).
- 빌드는 `v*` 태그 또는 커밋 문자열로 식별한다.

## 보호

- force push는 자기 작업 브랜치의 `--force-with-lease`만. `reset --hard`·원격 추가/변경·공유 브랜치 force push·되돌리기 어려운 삭제는 사용자 확인 후 한다.
- Secret·인증서·개인키·토큰·개인정보·대장에 없는 외부 에셋은 커밋하지 않는다. 10MB 초과 파일은 확인 후, 큰 바이너리는 Git LFS를 쓴다.
- 생성 인덱스(`vibecode-kit/.index/`)는 커밋하지 않는다.
- 값 조정(튜닝)은 기능 변경과 섞지 않고 별도 커밋으로 둔다.
