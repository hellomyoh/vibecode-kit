---
id: tpl-records
kind: template
owner: kit
summary: 기록 템플릿 — 팀원, 작업 항목(범위 선언 touches·진행 메모·결과), 작업물, 노트, 제출 상태
load: on-demand
read_when: [작업 항목 작성, 범위 선언(touches) 작성, 작업을 멈출 때 남길 것, 마무리 기록, 노트 작성, 제출 자료 상태, 팀원 등록]
owns: [records.formats, workitem.state-rule]
---
# 기록 템플릿

규약은 [WORKFLOW.md](../WORKFLOW.md). 작업 하나의 기록은 **작업 항목과 PR** 둘뿐이다.
진행 중 작업의 커서(세션 파일), 작업별 이력 파일, 계획서(PLAN), 진행 현황 파일은 만들지 않는다.

## 1. 팀원 — `team/<handle>.md` (첫 작업 PR에 싣는다)

```md
---
id: team-<handle>
kind: member
summary: <이름>
load: on-demand
handle: <handle>               # 파일 이름과 같음 — git 이메일의 @ 앞부분
emails: [<git config user.email>]   # 여러 개 가능
active: true                   # 이탈 시 false (파일은 지우지 않음)
joined: YYYY-MM-DD
---
```

혼자 쓰는 프로젝트도 같다. 팀원 파일 하나가 생길 뿐이다.

## 2. 작업 항목 — `workitems/wi-<YYYYMMDD>-<slug>.md`

```md
---
id: wi-YYYYMMDD-slug
kind: workitem
summary: <작업 한 줄>
load: on-demand
status: proposed               # proposed | ready | blocked | claimed
assignee:                      # 맡을 때 채운다 (handle)
branch:                        # 맡을 때 채운다 — <종류>/wi-YYYYMMDD-slug
source_refs: []                # 근거가 된 SOURCES 원본 (있으면)
depends_on: []                 # 먼저 끝나야 하는 wi-id
# 범위 선언(touches) — 이 작업이 고칠 것. 겹치면 도구가 알린다 (막지 않는다)
contracts: []                  # 계약 문서 id (vision, techdesign, techdesign-<주제>, artstyle)
modules: []                    # 명세 id (design/)
params: []                     # 파라미터 (이름 또는 접두 auth.*)
assets: []                     # 에셋 경로·glob (폴더는 끝에 /)
created: YYYY-MM-DD
---
# <작업 제목>

## 범위
- 하는 것:
- 하지 않는 것:

## 겹침
(겹치는 열린 PR 번호와 파일 — 없으면 절을 두지 않는다)

## 진행 메모
(작업을 끝내지 못하고 멈출 때만 — 깃으로 알 수 없는 것: 실패한 시도, 결정 대기, 남은 단계, 사람 확인 대기, 인계·반납)

## 결과
(마무리할 때 — 한 일 / 실제로 실행한 검사와 통과 여부 / 확인하지 못한 것)
```

### 상태는 한 번만 적는다

| 파일에 적는 것 | 언제 |
|---|---|
| `proposed` | 등록만 한 아이디어·할 일 |
| `ready` | 착수해도 되는 작업 |
| `blocked` | 맡기 전인데 선행 조건·결정이 없어 시작할 수 없음 (사유는 진행 메모) |
| `claimed` + `assignee` + `branch` | 맡을 때 — 작업 브랜치의 첫 커밋 |

**맡은 뒤의 상태는 파일에 적지 않는다.** 도구가 깃에서 읽는다.

| 도구가 보여 주는 상태 | 판정 |
|---|---|
| 진행 중 | 담당자가 있는 작업 항목이 아직 머지되지 않은 작업 브랜치에 있다 (초안 PR) |
| 검토 중 | 그 PR이 초안이 아니다 (`gh`를 쓸 수 있을 때만 구분) |
| 완료 | 담당자가 있는 작업 항목이 공유 브랜치에 있다 (= 머지됐다) |

그래서 진행·검토·완료로 바꾸는 커밋, 보관 폴더로 옮기는 커밋이 없다. 작업 항목은 `workitems/`에 그대로 둔다.
맡은 작업이 막히면 `status`는 그대로 두고 진행 메모에 막힌 이유와 받는 사람을 적는다.

### 작성 규칙

* `touches`에는 **고칠** 것만 적는다 (읽기만 하는 계약은 적지 않는다). 새로 만드는 명세·파라미터도 적는다.
* `modules`는 코드 경로가 아니라 명세 id다. 코드 변경은 `specmap detect <wi-id> --changed -`가 명세의 `code`로 대조한다.
* **결과는 저장소 안의 유일한 완료 기록이다.** PR 본문은 GitHub에만 있다. 실행하지 않은 검사를 통과로 적지 않는다.
* 값을 조정한 작업은 결과에 `파라미터: 이전 → 이후 (근거)`를 적는다.
* 표시 문구·오탈자·주석만 바꾸는 단순 변경은 작업 항목 없이 PR 본문에 범위와 확인 결과를 적는다 ([Git 절차](../procedures/git.md)).

## 3. 작업물 — `people/<handle>/scratch/<wi-id>/<파일>`

테스트 기록, 스크린샷, 측정 결과, 실험, 디버깅 메모. 형식이 없고 front-matter도 없다 (문서 검사 대상이 아니다).

* 본인 폴더만 만들고 고친다. **예외 없이 모두 커밋한다.** 그래서 실제 개인정보·인증정보는 넣지 않고(테스트 데이터는 더미 값), 큰 원본 로그는 발췌만 넣는다.
* 큰 바이너리는 Git LFS를 쓴다.
* 작업물은 근거가 아니라 참고용이다. 다른 사람도 알아야 할 사실은 `notes/`에, 다시 쓸 절차는 `procedures/`나 `qa/`에 옮긴다.

## 4. 노트 — `notes/<주제>.md`

```md
---
id: notes-<주제>
kind: ops
summary: <주제> — 확인된 비자명한 사실
load: on-demand
read_when: [<주제> 작업 전 확인]
---
# <주제>
- [YYYY-MM-DD] <사실>. (근거: <어떻게 확인했는지>) — <handle>
```

* **확인된 사실만** 쓴다. 판단·결정은 ADR로 ([adr.md](adr.md)).
* 기록 대상: 라이브러리·엔진의 문서화되지 않은 동작, 브라우저·기기 차이, 측정값, 환경 함정, 디버깅으로 확인한 원인.
* 같은 주제는 한 파일에 줄로 더한다. 다른 작업과 겹치면 두 줄을 모두 남긴다.

## 5. 제출 상태 — `SOURCES/<원본 이름>.meta.md`

```md
---
id: src-<slug>
kind: source-meta
summary: <유형> — <요약 한 줄>
load: on-demand
source: <원본 파일 이름 — 또는 references/ 같은 폴더>
type: 변경요청                  # 초기 기획 | 변경요청 | 참고자료 | 피드백
submitted: YYYY-MM-DD
status: 미반영                  # 미반영 | 검토 중 | 반영 완료 | 반려(사유) | 대체됨(대체 문서)
triage: <handle>               # 처리 담당
build: <확인한 빌드의 commit — 피드백만>
applied: []                    # 반영 산출물 (명세 id · 작업 항목 id)
---
```

유형·불변·권위·보안 규칙은 [sources.md](sources.md). 제출 파일마다 상태 파일이 없으면 `specmap check`의 E-SRC.
