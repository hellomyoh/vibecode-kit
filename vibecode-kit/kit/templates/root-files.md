---
id: tpl-root-files
kind: template
owner: kit
summary: 루트 진입 파일과 프로젝트 설정 템플릿 — AGENTS.md(작업 진입점), CLAUDE.md(참조), 프로젝트 README, .gitignore, config.json(프로젝트 값), PR 검사 워크플로
load: on-demand
read_when: [AGENTS.md·CLAUDE.md·README.md 작성·병합, config.json 작성·키 확인, 공유 브랜치·버전 파일·관련 검사 설정, PR 검사 워크플로 설치]
owns: [config.schema]
---
# 루트 진입 파일과 프로젝트 설정

항상 로드되는 문서는 `AGENTS.md`와 `CLAUDE.md`뿐이고 합계 10,000자 이내로 유지한다.
`AGENTS.md`는 필수 제약과 검색 진입점만 담고, 상세 절차는 킷 문서를 링크한다 (복제하지 않는다).

## 1. AGENTS.md

```md
---
id: agents
kind: router
summary: 작업 진입점 — 필요한 문서 검색, 작업과 Git, 필수 제약, 검증
load: always
owns: [route.always-load]
---
# <프로젝트명> 작업 진입점

<스택 한 줄>. 코드는 `<폴더>`, 킷 문서는 `vibecode-kit/`.

## 필요한 것만 읽는다
상시 규칙은 이 파일 하나다. CLAUDE.md는 이 파일의 참조만 둔다. VISION·TECHDESIGN·킷 문서와 전체 지도를 세션마다 읽지 않는다.
- 조사·질문은 근거를 확인해 보고한다. 변경 요청은 아래 Git 절차로, 기존 PR의 머지·태그 요청은 해당 절차로 바로 간다.
- 시작: git 신원·현재 브랜치·미커밋 변경을 확인한다. 이어서 하는 작업이면 그 브랜치의 작업 항목과 PR을 읽는다. 전체 현황이 필요할 때만 `node vibecode-kit/kit/tools/specmap.mjs status`.
- 검색: `node vibecode-kit/kit/tools/specmap.mjs find <코드 경로 | 파라미터 | 키워드>`. 관련 명세·계약의 필요한 절만 `--section`으로 읽는다. 출력이 잘렸으면 `--max-chars`를 올리거나 절을 좁힌다. 잘린 절차를 끝까지 읽지 않고 따르지 않는다.
- 작업 유형으로 찾을 때는 [작업별 문서](vibecode-kit/kit/procedures/task-routing.md). 규칙이 충돌하면 최신 사용자 지시를 우선하고 문서를 함께 고친다.
- 작업의 순서·의존성·결과는 작업 항목이 관리한다. 계획서·진행 현황 파일·작업별 이력 파일을 만들지 않는다.

## 작업과 Git
- 신원은 `git config user.email`. 팀원 파일이 없으면 첫 작업 PR에서 자동 등록한다 ([작업 흐름](vibecode-kit/kit/WORKFLOW.md) 3.1).
- 공유 브랜치는 <develop>, 릴리스 브랜치는 <main>. 작업 전 fetch하고 최신 공유 브랜치에서 `<종류>/<wi-id>` 브랜치를 만든다. 미커밋 파일을 보존한다.
- 표시 문구·오탈자·주석만 바꾸는 단순 변경은 작업 브랜치와 PR 본문의 범위·확인 결과로 끝낸다 (작업 항목 생략). 동작·설정값·의존성이 바뀌면 일반 절차다.
- 일반 변경은 범위(touches)를 채운 작업 항목을 첫 커밋으로 push하고 바로 초안 PR을 연다. 작업 하나 = 작업 항목 하나 = PR 하나.
- 겹치는 작업이 있어도 시작하고 작업 항목에 적는다. 충돌은 나중에 머지하는 쪽이 최신을 받아 푼다.
- 공유·릴리스 브랜치에 직접 커밋·push하지 않는다. 초안 PR은 머지하지 않는다. 머지·태그·Release·릴리스 브랜치 반영은 각각 사용자 지시가 있을 때만 한다. 기존 태그를 옮기지 않는다.
- 머지 지시를 받으면 `node vibecode-kit/kit/tools/merge-pr.mjs <PR 번호>`. 버전은 머지할 때 도구가 올린다.
- 멈출 때는 깃으로 알 수 없는 것만 작업 항목 진행 메모에, 끝낼 때는 결과를 작업 항목에 적는다.
- 상세: [Git](vibecode-kit/kit/procedures/git.md) · [머지](vibecode-kit/kit/procedures/merge.md) · [태그](vibecode-kit/kit/procedures/tag.md) · [검증](vibecode-kit/kit/procedures/validation.md).

## 구현의 필수 제약
- <이 프로젝트에서 어기면 안 되는 규칙 3~7개 — 각 한 줄 + 소유 문서 링크. 예: 값은 데이터 파일에만, 서버가 판정, 외부 에셋은 대장 등록 전 커밋 금지>
- 지시받지 않은 핵심 흐름·원칙·구조·비용·라이선스·파괴적 변경은 [VISION 질문 트리거](vibecode-kit/VISION.md)를 확인한다. 명확한 사용자 지시는 재승인받지 않는다.
- 코드와 명세가 다르면 명세를 고쳐 불일치를 숨기지 않는다. 최신 의도를 확인해 맞는 쪽을 고친다 ([권위 진단](vibecode-kit/kit/DEVELOPINIT.md) 3.4).
- 제출 자료 원본(vibecode-kit/SOURCES/)과 킷 소유 파일(vibecode-kit/kit/)은 고치지 않는다.
- Secret·인증서·개인키·토큰·개인정보는 커밋하지 않는다. reset --hard·원격 변경·되돌리기 어려운 삭제·10MB 초과 파일은 사용자 확인이 필요하다.

## 검증을 중복하지 않는다
- PR의 변경에 관련된 검사와 Git 충돌 검사만 한다. 전체 검사·스모크를 세션 종료·머지 전후·태그의 자동 필수 단계로 두지 않는다.
- `node vibecode-kit/kit/tools/checks.mjs --run`으로 관련 검사를 실행·기록하고, 머지는 같은 입력의 통과 기록을 재사용한다.
- 문서 검사는 `node vibecode-kit/kit/tools/specmap.mjs check` (PR마다 CI도 실행).
- 실행하지 않은 검사와 사람 확인을 통과로 보고하지 않는다. 실패·미확인은 작업 항목 결과에 남긴다.
```

작성 규칙:
* 필수 제약은 **이 프로젝트 고유의 것만** 적는다. 킷 절차의 내용을 옮겨 적지 않는다.
* 기존 프로젝트에 이미 `AGENTS.md`가 있으면 덮어쓰지 않고 병합한다 ([ADOPT](../ADOPT.md) 3절).

## 2. CLAUDE.md

```md
---
id: claude
kind: ops
summary: AGENTS.md 참조
load: always
---
작업 규칙은 [AGENTS.md](AGENTS.md)에 있다. 먼저 읽는다.
```

## 3. 프로젝트 README.md · .gitignore

README는 프로젝트를 소개하는 파생 산출물이다 (front-matter 없음). 포함: 프로젝트명과 한 줄 설명, 실행·빌드·테스트 방법,
사전 요구사항, 환경변수 **이름과 용도**(값은 적지 않는다), 구조 개요, 주요 문서 링크, 에셋 크레딧(있으면).
조정 가능한 값(수치)을 README에 적지 않는다.

`.gitignore`에 다음을 넣는다 (그 밖의 항목은 `TECHDESIGN.md`의 스택 주제가 정한다).

```text
vibecode-kit/.index/
```

## 4. config.json — 프로젝트 값

킷 도구는 프로젝트마다 다른 값을 `vibecode-kit/config.json`에서만 읽는다. 모든 키는 생략할 수 있다 (괄호 안이 기본값).

```json
{
  "shared_branch": "develop",
  "release_branch": "main",
  "merge_admin": "",
  "always_load": { "files": ["AGENTS.md", "CLAUDE.md"], "budget_chars": 10000 },
  "version": {
    "files": [ { "path": "VERSION" } ],
    "bump_paths": []
  },
  "checks": [
    { "id": "unit", "inputs": ["src/**", "tests/**"], "run": "npm test" }
  ],
  "sync": { "json_line_files": [] }
}
```

| 키 | 뜻 |
|---|---|
| `shared_branch` (`develop`) | 작업 PR이 들어가는 공유 브랜치 |
| `release_branch` (`main`) | 릴리스 때 공유 브랜치를 승격하는 브랜치 |
| `merge_admin` (없음) | 작성자가 풀 수 없는 충돌을 넘겨받는 사람의 handle |
| `always_load` | 항상 로드 파일과 글자 수 예산 |
| `version.files` (없음) | 버전을 담은 파일들. 머지할 때 도구가 같은 번호로 올린다. 비우면 버전을 올리지 않는다 |
| `version.bump_paths` (없음) | 이 경로가 바뀐 PR만 버전을 올린다. 비우면 킷 폴더 밖의 파일이 바뀐 PR 전부 |
| `checks` (없음) | 관련 검사 — `inputs`에 해당하는 파일이 바뀐 PR에서 `run`을 실행한다 ([검증](../procedures/validation.md)) |
| `sync.json_line_files` (없음) | 한 줄에 키 하나인 JSON 데이터 파일 — 최신을 받을 때 키 단위로 합친다 |

버전 파일 항목의 세 가지 형태:

```json
{ "path": "VERSION" }
{ "path": "package.json", "json": "version" }
{ "path": "game/project.godot", "pattern": "config/version=\"([^\"]+)\"" }
```

파일 전체가 버전인 경우, JSON 키(점 경로, 배열로 여러 개 가능), 정규식의 첫 그룹. 여러 파일을 적으면 모두 같은 버전이어야 한다.
스택에 버전 파일이 없으면 루트에 `VERSION` 파일을 만든다 (내용은 `0.1.0` 한 줄).

## 5. PR 검사 워크플로

[ci/speckit-check.yml](ci/speckit-check.yml)을 `.github/workflows/speckit-check.yml`로 복사한다. PR마다 문서 검사를 실행한다.
자체 호스팅 러너를 쓰면 저장소 변수 `SPECKIT_RUNNER_LABELS`에 라벨 배열(JSON)을 넣는다.
`config.json`의 `checks`를 CI에서도 돌리려면 그 워크플로에 단계를 더한다 — 킷은 문서 검사만 넣는다.
