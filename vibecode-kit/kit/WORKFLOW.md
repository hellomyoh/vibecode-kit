---
id: workflow
kind: guide
owner: kit
summary: 작업 흐름 규약 — 신원(git 이메일↔handle), 작업 맡기와 초안 PR, 겹침 알림(막지 않음), 개발, 마무리, 머지, 멈춤·인계·반납, 기록 위치, 작업자 폴더, 에셋 대장, 제출 자료
load: on-demand
read_when: [세션 시작, 작업 맡기·겹침 확인, PR·merge, 인계·반납, 기록 위치 확인, 누가 무엇을 했는지 확인, 팀원 등록]
owns: [workflow.flow, workflow.records, workflow.touches, workflow.people, workflow.ids, workflow.assets, workflow.sources]
---
# WORKFLOW.md — 작업 흐름

여러 사람과 Agent가 같은 저장소에서 동시에 일하는 것을 기본으로 한다. **혼자 쓸 때도 같은 흐름을 그대로 쓴다** — 팀원이 한 명일 뿐이다.

세 가지가 핵심이다.

* **작업을 맡는 즉시 공유한다.** 무엇을 고칠지(touches)를 작업 항목에 적어 작업 브랜치의 첫 커밋으로 push하고 초안 PR을 연다.
  도구가 겹치는 작업을 알려 주지만 **막지는 않는다.** 겹쳐서 생긴 충돌은 나중에 머지하는 쪽이 최신을 받아 푼다.
* **작업 하나의 기록은 작업 항목과 PR 둘뿐이다.** 진행·검토·완료 상태는 깃에서 읽는다. 진행 커서·작업별 이력·계획서 파일을 만들지 않는다.
* **영역 소유자가 없다.** 담당자가 필요한 명세·계약도 함께 고친다. 머지는 사용자 지시로 작성자가 한다.

---

## 1. 기록 위치

| 무엇 | 어디 | 형식 |
|---|---|---|
| 할 일·아이디어 | 작업 항목 `status: proposed` | [templates/records.md](templates/records.md) 2절 |
| 작업의 범위·겹침 | 그 작업 항목 | 같음 |
| 진행 중인 작업·어디까지 했는지 | 작업 브랜치의 커밋과 초안 PR | — |
| 멈출 때 깃으로 알 수 없는 것 (실패한 시도·결정 대기·남은 단계·사람 확인 대기) | 그 작업 항목의 `## 진행 메모` | 같음 |
| 끝난 작업의 결과와 검증 | 그 작업 항목의 `## 결과` (+ PR 본문) | 같음 |
| 사용자 확인 없이 정한 판단 (가정) | ADR `status: Assumed` | [templates/adr.md](templates/adr.md) |
| 확인된 비자명한 사실 | `notes/<주제>.md` | [templates/records.md](templates/records.md) 4절 |
| 테스트 기록·스크린샷·실험 | `people/<handle>/scratch/<wi-id>/` | 같음 3절 |
| 제출 자료의 처리 상태 | `SOURCES/<원본 이름>.meta.md` | 같음 5절 |
| 전체 현황 | `specmap status` (생성 — 파일 없음) | — |

## 2. 질문 받는 사람

| 질문 | 받는 사람 |
|---|---|
| VISION 질문 트리거 (핵심 흐름·원칙·구조 변경 등) | 작업을 지시한 사용자 — 미해결 선택만. 명확한 지시는 재확인하지 않는다 |
| 횡단 계약의 변경 (VISION·TECHDESIGN·ARTSTYLE) | 작업을 지시한 사용자 — 명확한 변경 지시로 확인 충족 |
| 비용·법적·파괴적 작업 (유료 서비스·에셋, force push, `reset --hard`, 원격 변경, 되돌리기 어려운 삭제) | Agent를 운용하는 사람 |

질문 형식은 [DEVELOPINIT](DEVELOPINIT.md) 3.3. 답을 기다리지 않아도 되는 작업은 계속한다.

## 3. 작업 흐름

### 3.1 시작

1. **신원** — `git config user.email`을 `team/*.md`의 `emails`와 맞춰 handle을 얻는다.
   * 등록 절차는 없다. 맞는 팀원이 없으면 **묻지 않고 자동 등록**한다: handle = 이메일의 `@` 앞부분(소문자, 영숫자가 아닌 문자는 `-`),
     같은 handle이 다른 이메일로 이미 있으면 `<handle>-2`. 팀원 파일은 첫 작업 PR에 싣는다.
   * `user.email`이 비어 있으면 그때만 설정을 요청한다.
   * 한 사람이 이메일을 둘 쓰면 한 파일의 `emails`에 더하고, 다른 파일은 `active: false`로 둔다.
2. **현황** — 현재 브랜치와 미커밋 변경을 확인한다. 전체 현황이 필요할 때만 `specmap status`.
3. **이어서 하는 작업** — 그 작업 브랜치로 가서 작업 항목(범위·진행 메모)과 PR, 브랜치의 커밋을 읽는다.
   `node vibecode-kit/kit/tools/sync.mjs --keep`으로 최신 공유 브랜치를 받는다. 따로 읽을 진행 파일은 없다.

### 3.2 작업 맡기

표시 문구·오탈자·주석만 바꾸는 단순 변경은 작업 항목 없이 간다 ([Git 절차](procedures/git.md)). 그 밖의 일반 변경:

1. 작업 항목을 고르거나(`proposed`·`ready`) 새로 만든다. 범위(touches — `contracts`·`modules`·`params`·`assets`)를 채운다. 이 작업이 **고칠** 것만.
2. `git fetch` 후 최신 공유 브랜치에서 작업 브랜치를 만든다: `git switch -c <종류>/<wi-id> --no-track origin/<공유 브랜치>`.
   종류는 작업의 주된 목적 — `feat`·`fix`·`tune`·`docs`·`chore`·`refactor`·`perf`·`test`.
3. 겹침을 확인한다: `node vibecode-kit/kit/tools/claims.mjs <wi-id>`. **겹쳐도 시작한다** — 겹치는 PR 번호와 파일을 작업 항목 "겹침" 절에 적는다.
   같은 사람의 다른 열린 PR이 같은 코드 파일을 고치면 그 PR에 이어서 하기를 권하고 사용자가 고른다.
4. 작업 항목에 `status: claimed`, `assignee`, `branch`를 적어 **첫 커밋**으로 push하고 바로 초안 PR을 연다 (`gh pr create --draft`).
5. 초안 PR을 연 직후 `node vibecode-kit/kit/tools/related.mjs`로 연관 PR을 확인한다 ([연관 PR](procedures/related-prs.md)).

### 3.3 겹침 — 막지 않고, 나중 쪽이 푼다

순서는 **먼저 머지한 쪽이 먼저**다. 나중 PR이 최신 공유 브랜치를 받을 때 푼다 — 기계적인 충돌은 `sync.mjs`가 풀고,
판단이 필요한 충돌은 작성자가 자기 PR에서 푼다. 풀 수 없으면 머지 관리자(`config.json`의 `merge_admin`)에게 넘긴다.

| 겹치는 것 | 나중 PR에서 할 일 |
|---|---|
| `modules` (명세 — 그 명세의 코드) | 최신을 받고 남은 코드 충돌을 푼다 |
| `params` (파라미터) | 값을 정하고, 측정값이 있었다면 다시 잰다 |
| `assets` (에셋 경로) | 바이너리는 합쳐지지 않는다 — 어느 파일을 쓸지 정하고 대장 행을 맞춘다. 버린 쪽 작성자에게 알린다 |
| `contracts` (계약 문서) | 바뀐 계약에 맞춰 코드·명세를 고친다 |

작업 중 범위가 넓어지면 작업 항목의 touches를 고쳐 commit·push한다 — 알림이 정확해지도록.

### 3.4 개발

* 작업 브랜치에서 [DEVELOPINIT](DEVELOPINIT.md) 4절대로 한다. 공유·릴리스 브랜치에서는 작업하지 않는다.
* 의미 있는 단위마다 commit·push한다. 커밋이 진행 기록이다.
* 필요한 명세·계약 변경은 같은 작업에서 함께 반영한다. 별도 승인 작업을 선행 조건으로 만들지 않는다.

### 3.5 마무리 · PR

1. 작업 항목 `## 결과`를 쓴다 — 한 일, 실제로 실행한 검사와 통과 여부, 확인하지 못한 것.
2. `node vibecode-kit/kit/tools/checks.mjs --run`(관련 검사)과 `specmap check`(문서 검사) 통과 → commit·push.
3. PR 본문을 쓴다: 작업 항목 id · 요약 · 검증 결과 · 겹침. 초안을 해제한다 (`gh pr ready`).
4. 완료를 보고한다. 머지는 사용자 지시를 기다린다.

### 3.6 머지

사용자가 지시하면 **작성자가 머지한다**: `node vibecode-kit/kit/tools/merge-pr.mjs <PR 번호>` ([머지 절차](procedures/merge.md)).
리뷰 승인이 없어도 지시가 있으면 머지한다. 남의 PR은 머지 관리자만 머지한다.
머지 뒤에 고칠 파일은 없다 — 작업 항목은 그 자리에 두고, 완료 여부는 도구가 깃에서 읽는다.

### 3.7 멈춤 · 인계 · 반납

* **멈춤**: 작업을 끝내지 못하고 멈추면 깃으로 알 수 없는 것만 작업 항목 `## 진행 메모`에 적고 commit·push한다.
  커밋과 diff로 알 수 있는 것은 다시 적지 않는다.
* **인계**: 이전 담당자가 진행 메모에 인계 내용을 적고 push → 새 담당자가 같은 브랜치에서 `assignee`를 자기 handle로 바꾸고 진행 메모에 `YYYY-MM-DD <이전> → <새> 인계`를 적는다.
* **반납** (머지 없이 중단): 진행 메모에 중단 사유와 현재 상태를 적고 `assignee`를 비워 push한다. 브랜치와 초안 PR은 닫지 않고 PR 제목에 `[반납]`을 붙인다.
  이어받는 사람은 인계와 같다. 다시 하지 않기로 하면 PR을 닫고 브랜치를 지운다.

## 4. 브랜치

* **공유 브랜치**(기본 `develop`) — 작업 PR이 들어가는 곳. **릴리스 브랜치**(기본 `main`) — 릴리스 때 공유 브랜치를 PR로 승격하는 곳 ([릴리스](procedures/release.md)). 이름은 `config.json`.
* 두 브랜치 모두 직접 커밋·push하지 않는다. 작업 항목·팀원·제출 자료·에셋 원본을 포함한 모든 변경은 작업 브랜치 → PR → (사용자 지시) 머지.
* 등록만 하는 변경(작업 항목 `proposed`, 제출 자료, 팀원 추가)도 PR로 넣는다. 다른 작업의 PR에 함께 실어도 된다.

## 5. 작업자 폴더 — `people/<handle>/scratch/`

작업물(테스트 기록·스크린샷·실험·디버깅 메모)만 둔다. 본인만 만들고 고치며, 예외 없이 모두 커밋한다.
그래서 실제 개인정보·인증정보를 넣지 않는다. 이탈자의 폴더는 지우지 않고 `team/<handle>.md`를 `active: false`로 둔다.

## 6. ID · 파일 이름

순번 대신 날짜 + slug를 쓴다 — 두 사람이 동시에 만들어도 겹치지 않게. id는 kebab-case 소문자다.

| 기록 | 파일 | id |
|---|---|---|
| 작업 항목 | `workitems/wi-<YYYYMMDD>-<slug>.md` (옮기지 않는다) | 파일 이름과 같음 |
| 팀원 | `team/<handle>.md` | `team-<handle>` |
| ADR | `adr/<YYYYMMDD>-<slug>.md` | `adr-<YYYYMMDD>-<slug>` |
| 노트 | `notes/<주제>.md` | `notes-<주제>` |
| 제출 상태 | `SOURCES/<원본 이름>.meta.md` | `src-<slug>` |

`specmap find <wi-id>`가 그 작업의 기록을, `specmap who <handle>`이 한 사람의 진행 중·끝낸 작업을 모은다.

## 7. 에셋 (에셋 대장을 쓰는 프로젝트)

* 외부에서 가져온 에셋 파일은 출처·라이선스를 대장에 등록하기 전에 커밋하지 않는다 ([에셋 소싱](procedures/asset-sourcing.md)).
* 대장은 에셋 폴더(종류)마다 하나씩 둔다 — `assets/<종류>.md`(`kind: ledger`, 자기 `asset_roots`). `ASSETS.md`에는 정책·주 에셋 팩·하위 대장 목록만 둔다 ([templates/assets.md](templates/assets.md)).
  행은 경로 순으로 끼워 넣는다 (끝에 덧붙이지 않는다 — 다른 작업과 같은 줄을 건드리지 않게).
* 에셋을 추가·교체·제거하는 작업은 touches `assets`에 경로를 적는다.

## 8. 제출 자료 — `SOURCES/`

* 사람이 제출한 원본 옆에 상태 파일(`.meta.md`)을 둔다. 원본은 고치지 않는다 ([templates/sources.md](templates/sources.md)).
* 처리 담당은 그 요청을 맡은 사람이다. 처리 결과는 작업 항목(`proposed`)으로 만들고, 구현은 각 작업 항목을 맡은 사람이 한다.
* 피드백은 확인한 빌드의 commit을 상태 파일 `build`에 적는다.
