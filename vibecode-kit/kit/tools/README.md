---
id: kit-tools
kind: guide
owner: kit
summary: 킷 도구 목록 — 명령·옵션·종료 코드와 config.json 키
load: on-demand
read_when: [도구 명령·옵션 확인, 종료 코드 확인, config.json 키 확인, 도구 테스트 실행]
---
# 킷 도구

의존성 없는 Node 18+ 스크립트다. 문서 폴더 이름은 코드에 없다 — 도구가 자기 위치(`<문서 폴더>/kit/tools/`)에서 문서 폴더를 찾고, 프로젝트 값은 `<문서 폴더>/config.json`에서 읽는다. 아래 명령의 `<도구>`는 `node <문서 폴더>/kit/tools`다.

## 명령

| 도구 | 명령 | 하는 일 | 종료 코드 |
|---|---|---|---|
| specmap | `<도구>/specmap.mjs check [--all]` | 문서 구조 검증 (`--all`: 경고 전부) | 0 통과 · 1 오류 있음 · 2 실행 불가 |
| | `<도구>/specmap.mjs find <검색어…> [--section <절 제목 일부>] [--max-chars <80..50000>]` | 코드 경로·파라미터·사실 키·id·키워드로 문서 조회 | 0 찾음 · 1 없음 · 2 사용법 오류 |
| | `<도구>/specmap.mjs status [--pr]` | 진행 중 작업·겹침·활성 가정·미처리 제출물·받는 위치 (마지막으로 받은 원격 기준, `--pr`: gh로 초안/검토 구분) | 0 |
| | `<도구>/specmap.mjs who <handle> [--all]` | 한 사람이 맡은·끝낸 작업, 가정으로 남긴 결정 | 0 · 1 아무것도 없음 · 2 사용법 오류 |
| | `<도구>/specmap.mjs detect <wi-id> [--changed -]` | 겹치는 진행 중 작업, 선언(touches) 밖 변경 알림 | 0 · 2 작업 항목 없음 |
| | `<도구>/specmap.mjs rules` | 검사 규칙과 해결 방법 | 0 |
| | `<도구>/specmap.mjs build` | 읽기용 지도와 폴더 인덱스를 `<문서 폴더>/.index/`에 생성 (커밋하지 않는다) | 0 |
| claims | `<도구>/claims.mjs [<wi-id>] [--no-fetch] [--no-gh] [--base <브랜치>]` | 원격 작업 브랜치까지 본 진행 중 작업, 한 작업의 겹침 (알림) | 0 · 2 실행 불가 |
| sync | `<도구>/sync.mjs [--keep \| --abort] [--no-push] [--no-fetch] [--base <브랜치>]` | 최신 공유 브랜치를 작업 브랜치에 받고 기계적 충돌을 해소, 문서 검사, 커밋, push | 0 받음·이미 최신 · 1 판단 필요 · 2 시작 불가 |
| | `<도구>/sync.mjs --check` | 받기 전 예측 — 공유 브랜치·열린 PR과의 충돌 (아무것도 바꾸지 않는다) | 0 · 1 판단이 필요한 충돌 예상 |
| | `<도구>/sync.mjs --continue` | 남은 충돌을 손으로 고친 뒤 이어서 검사·커밋·push | 0 · 1 · 2 |
| related | `<도구>/related.mjs [--post \| --check] [--together <PR>] [--branch <이름>] [--base <브랜치>] [--no-fetch] [--json]` | 연관 PR(포함·포함됨·선행 필요·파일 겹침) 보고, `--post`는 PR 본문·상대 PR 코멘트에 기록, `--check`는 merge 관문 | 0 · 1 (`--check`) 포함한 초안 PR이 막음 · 2 실행 불가 |
| checks | `<도구>/checks.mjs --list [--all] [--base <ref>] [--json]` | 선택된 관련 검사와 통과 기록 유무 | 0 · 2 |
| | `<도구>/checks.mjs --run [id…]` | 통과 기록이 없는 선택된 검사를 실행하고 기록 (id를 주면 그 검사를 항상 실행) | 0 모두 통과 · 1 실패 · 2 |
| | `<도구>/checks.mjs --check [id…]` | 선택된 검사 모두에 현재 입력의 통과 기록이 있는지 | 0 있음 · 1 없음 · 2 |
| merge-pr | `<도구>/merge-pr.mjs <PR 번호> [--no-run] [--together <PR> …]` | 준비된 PR을 공유 브랜치에 merge — 관문·sync·문서 검사·관련 검사·버전·merge·원격 브랜치 삭제 | 0 merge됨 · 1 merge 안 함 |
| tag | `<도구>/tag.mjs vX.Y.Z [--at <commit>] [--push] [--base <브랜치>] [--out <파일>] [--no-fetch]` | 버전 태그 — 기본은 미리 보기, `--push`가 annotated 태그를 만들어 push | 0 · 1 거부 |
| changelog | `<도구>/changelog.mjs [--limit <n>] [--out <파일>] [--base <브랜치>]` | 미출시 PR과 태그별 PR 출력 (저장소에 쓰지 않는다) | 0 · 2 |
| | `<도구>/changelog.mjs --tag-message vX.Y.Z [--at <commit>] [--out <파일>]` | 그 태그의 메시지 출력 | 0 · 2 |
| | `<도구>/changelog.mjs --release vX.Y.Z` | GitHub Release 만들기·고치기 (사용자 지시가 있을 때만) | 0 · 1 실패 · 2 |

`merge-lock.mjs`(PR별 merge 잠금)와 `config.mjs` · `frontmatter.mjs` · `gitstate.mjs` · `version.mjs`는 다른 도구가 불러 쓰는 모듈이다. `fixture-repo.mjs`는 테스트용이다.

## 작업 상태는 깃에서 읽는다

작업 항목 파일에는 맡기 전 상태(`proposed` · `ready` · `blocked`)와 맡았다는 사실(`claimed` · `assignee` · `branch`)만 있다. 그 뒤는 저장하지 않는다.

| 상태 | 판정 |
|---|---|
| 끝남 | 담당자가 있는 작업 항목이 공유 브랜치(`origin/<shared_branch>`, 없으면 로컬)의 트리에 있다 |
| 진행 중 | 담당자가 있고, 머지되지 않은 원격 작업 브랜치(`<종류>/<wi-id>`)나 지금 작업 폴더에 있으며, 끝나지 않았다 |
| 대기 | 담당자가 없다 — 파일의 `status` |

`gh`를 쓸 수 있으면 진행 중을 "진행 중 (초안 PR)"과 "검토 중 (PR)"으로 나눠 보여 준다. `gh`가 없거나 오프라인이어도 모든 도구가 동작한다 (`merge-pr`, `related`, `changelog --release`는 GitHub를 다루므로 `gh`가 필요하다).

## config.json

모든 키는 선택이다. 파일이 없으면 기본값으로 동작하고, 파일이 틀리면 도구가 멈추고 이유를 말한다.

| 키 | 기본값 | 쓰는 곳 |
|---|---|---|
| `shared_branch` | `develop` | 모든 도구의 공유 브랜치 |
| `release_branch` | `main` | `changelog --release`(태그가 이 브랜치에 있어야 한다), 작업 브랜치 판정 |
| `merge_admin` | 비어 있음 | `merge-pr`(작성자 외에 merge할 수 있는 handle), `sync`(`--keep` 기본) |
| `always_load.files` | `["AGENTS.md", "CLAUDE.md"]` | `specmap check` — `load: always`를 허용하는 파일 (E-LOAD) |
| `always_load.budget_chars` | `10000` | `specmap check` — 항상 로드 합계 상한 (E-BUDGET) |
| `version.files` | `[]` (버전을 올리지 않는다) | `merge-pr`(버전 커밋), `tag`(태그와 일치 확인), `checks`(버전 값만 바뀐 것은 같은 입력), `related`(겹침에서 제외) |
| `version.bump_paths` | `[]` (문서 폴더 밖의 어떤 파일이든) | `merge-pr` — 이 경로가 바뀐 PR만 버전을 올린다 |
| `checks` | `[]` | `checks`, `merge-pr` — `{ "id", "inputs": [glob…], "run": "명령", "cwd"?: "폴더" }` |
| `sync.json_line_files` | `[]` | `sync` — 한 줄에 한 항목인 JSON 파일(glob)을 키 단위로 합친다 |

버전 파일 한 항목은 셋 중 하나다: `{ "path": "VERSION" }`(파일 전체가 버전) · `{ "path": "package.json", "json": "version" }`(JSON 키 — 점 경로, 여러 개면 목록) · `{ "path": "game/project.godot", "pattern": "config/version=\"([^\"]+)\"" }`(정규식의 첫 묶음). 모든 버전 파일의 값은 같아야 한다. 브랜치 종류가 `feat`이면 MINOR+1, 그 밖은 PATCH+1이고 MAJOR는 자동으로 올리지 않는다.

## 테스트

```
node <문서 폴더>/kit/tools/run-tests.mjs
```

테스트는 OS 임시 폴더에 임시 저장소를 만들어 쓰며 프로젝트 저장소를 건드리지 않는다.
