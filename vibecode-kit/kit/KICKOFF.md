---
id: kickoff
kind: prompt
owner: kit
summary: 신규 프로젝트 초기화 절차 (1회) — SOURCES의 초기 기획을 계약·명세·작업 항목·설정으로 컴파일, 첫 범위만 완전한 명세, 필요한 선택 문서만 생성
load: on-demand
read_when: [프로젝트 초기화]
owns: [init.procedure, init.clarification]
---
# KICKOFF.md

`SOURCES/`에 사람이 넣은 **초기 기획**(형식 자유 — 기획서, 요구사항, 규칙, 화면 설계, 레퍼런스)을 입력으로 프로젝트를 초기화한다.
목적은 구현이 아니라 개발을 시작할 수 있는 **계약·명세·작업 항목·설정**을 만드는 것이다. 코드는 만들지 않는다 — 첫 개발 작업이 맡는다.
게임이든 애플리케이션이든 절차는 같고, **입력에 있는 주제만** 컴파일한다.

> **재초기화 금지:** 초기 기획의 상태 파일이 이미 `반영 완료`이거나 `VISION.md`가 이미 있으면 KICKOFF를 다시 실행하지 않는다. 이후 요구는 변경요청·피드백으로 받는다.

> **기획 문서 없이 대화로 시작할 때:** 사용자가 만들고 싶은 것을 채팅으로만 말했으면 그 메시지가 초기 기획이다. 절차와 질문 규칙(2절)은 같다.
> Agent는 SOURCES에 문서를 대신 써 넣지 않는다 — 받은 요청을 초기화 작업 항목의 범위 절에 그대로 옮겨 적고, 산출물의 출처는 "사용자 채팅 YYYY-MM-DD"로 적는다. 상태 파일은 만들지 않는다 (제출 파일이 없다).

> **경로:** 프로젝트 문서는 킷 폴더(`vibecode-kit/`) 안에 만든다. 루트에는 README.md·AGENTS.md·CLAUDE.md만. `kit/` 안은 고치지 않는다.

> **언어:** 산출물 산문은 초기 기획의 주 언어. 코드 식별자·파라미터 이름·commit 메시지는 영어.

> **문서 규칙:** 모든 문서는 [templates/README.md](templates/README.md)를 따른다. 형식은 문서마다 해당 템플릿을 연다 (5절 표).

> **사전 요구사항:** git, GitHub 원격과 `gh`(로그인됨), Node 18 이상. 없으면 무엇이 없는지 알리고 멈춘다.

---

# 1. 만들 것

| 항상 만든다 | 입력에 그 주제가 있을 때만 만든다 |
|---|---|
| AGENTS.md · CLAUDE.md · README.md | ARTSTYLE.md — 시각·사운드 방향이 있을 때 |
| config.json · `.gitignore` 항목 · PR 검사 워크플로 | 에셋 대장(필요 목록) — 외부 에셋을 쓸 계획이 있을 때 |
| VISION.md | 파라미터 카탈로그 — 조정할 수치가 기획에 있을 때 |
| TECHDESIGN.md + 필요한 techdesign 주제 | 페르소나·검토 로그 — 핵심 명세를 검토했을 때 |
| design/ 명세 (첫 범위 본문 + 나머지 stub) | notes/ — 기획에서 확인한 비자명한 사실이 있을 때 |
| 초기 작업 항목 · 실행자의 팀원 파일 · 제출 자료 상태 파일 | ADR — 트리거에 해당하는 결정과 가정 |

qa/ 문서는 초기화에서 만들지 않는다. 처음 실행 가능한 빌드를 만드는 작업이 스모크 체크리스트를 만든다.

# 2. 초기 기획 명확화

초기화 중 초기 기획은 `검토 중`이며 제출자가 자유롭게 고칠 수 있다. 세부(수치·표현·세부 구조)는 Agent가 정한다. 질문은 **프로젝트의 정체성**에 한정한다.

## 2.1 질문하는 경우 (비어 있거나 모호하면 초기화를 보류하고 질문)

* 한 줄 정의 또는 **핵심 가치**(사용자가 왜 쓰는가 · 무엇이 재미있는가)가 불명확
* **대상 사용자**와 플랫폼이 불명확
* **핵심 흐름**(가장 자주 반복되는 사용 흐름 — 게임이면 코어 루프와 승패 조건)을 한 줄로 재구성할 수 없음
* **원칙**이 없거나 서로 모순되거나 3~5개로 정리할 수 없음
* 첫 범위(반드시 포함할 것)와 후순위를 나눌 수 없음
* 입력이 다루는 주제에 한해: 인증·권한·개인정보 처리 방식, 외부 시스템 연동의 목적, 저장할 데이터의 큰 방향, 혼자 쓰는지 여럿이 동시에 쓰는지, 조작 대상, 수익화 방식

**입력이 다루지 않는 주제는 묻지 않는다.** 로그인을 언급하지 않은 기획에 인증 방식을 묻지 않는다.

## 2.2 기본값으로 진행하는 경우 (묻지 않는다)

* 네이밍·코드 스타일·문서 세부 구조, 테스트 도구, 로컬 환경, 로그 형식, 디버그 도구, 후순위 기능의 세부
* 기획에 없는 세부 수치 → 카탈로그 초기값 제안에 `(AI)` 표시
* 플레이스홀더 에셋 선택 ([에셋 소싱](procedures/asset-sourcing.md) — 비차단 제안)
* 언어·프레임워크·엔진 선택은 질문이 아니라 **Agent가 결정하고 ADR로 남기는** 항목이다 (사용자가 지정했으면 따른다)

그 밖에 사용자 확인 없이 정했고 틀리면 되돌려야 하는 판단은 ADR(`status: Assumed`)로 남긴다 ([templates/adr.md](templates/adr.md)).

## 2.3 질문 방식

한 번에 5개 이내, 필요하면 선택지와 권장안을 붙인다.

```md
# 프로젝트 초기화를 위해 확인이 필요합니다
SOURCES/의 초기 기획을 분석한 결과, 계약과 명세를 만들기 전에 아래 내용을 확인해야 합니다.
1. <질문 — 선택지·권장안>
답변을 주시거나 해당 문서를 보완해 주시면 초기화를 계속합니다.
```

## 2.4 `[AI 위임]` 처리 (별칭 `[AI에게 맡김]`, `[모름]`)

* **비핵심**(2.2 종류): 기본값으로 진행한다.
* **핵심**(2.1 종류): 멈추지 않는다. 레퍼런스·관행에 가장 가깝고 되돌리기 쉬운 선택을 잠정 채택해 ADR(`Assumed`)로 남기고 계약에 반영한다. 보고서 "AI 위임" 절에 모은다.
* **위임 불가**: 한 줄 정의와 핵심 가치를 둘 다 비우거나 위임하면 질문한다.
* **비용·법적 항목**: 위임돼도 조용히 정하지 않는다 — 비용 없는 기본값을 택하고 보고서에서 확인을 요청한다.

# 3. 작업 순서

초기화도 작업 하나다 — 작업 항목, 작업 브랜치, 초안 PR로 진행한다 ([WORKFLOW](WORKFLOW.md)).

0. **저장소 준비** (3.1) — 브랜치 확인, 실행자 팀원 등록, 작업 항목(`chore/wi-<날짜>-kickoff`)과 초안 PR.
1. **초기 기획 분석** — SOURCES의 모든 파일을 읽고 파일마다 상태 파일을 만든다 (`초기 기획`·`참고자료`, 상태 `검토 중`) ([templates/sources.md](templates/sources.md)).
2. 2.1 핵심 항목 확인 → 필요하면 질문하고 **보류** (여기까지를 commit·push해 둔다).
3. **VISION.md** — 원칙을 판정 규칙·위반 신호로 ([templates/vision.md](templates/vision.md)).
4. **기술 방향** → TECHDESIGN.md 요약 + 필요한 techdesign 주제 파일 + 스택 선택 ADR ([templates/techdesign.md](templates/techdesign.md)).
5. **선택 문서** — 입력에 주제가 있는 것만: ARTSTYLE.md, 에셋 대장(필요 목록과 주 팩 후보), 파라미터 카탈로그 (1절 표, [templates/README.md](templates/README.md) 6절).
6. **분해와 첫 범위** — 기획을 명세 단위로 나누고 첫 범위(핵심 흐름에 필수인 3~7개)를 정한다. 첫 범위는 본문, 나머지는 stub ([templates/spec.md](templates/spec.md)).
   front-matter에 `code`(예정 경로)·`params`·`related`를 채운다.
7. **핵심 명세 검토** — 6의 초안을 두고 [procedures/review.md](procedures/review.md) (비용 상한도 거기). 결론은 명세 4절에 반영한다.
8. **config.json** — 공유·릴리스 브랜치, 버전 파일, 관련 검사(스택의 테스트 명령과 입력 경로). `.gitignore`에 `.index/`, PR 검사 워크플로 설치 ([templates/root-files.md](templates/root-files.md) 4·5절).
   스택에 버전 파일이 없으면 루트에 `VERSION`(`0.1.0`)을 만든다.
9. **AGENTS.md · CLAUDE.md · README.md** ([templates/root-files.md](templates/root-files.md)).
10. **초기 작업 항목** — 첫 범위를 작업 단위로 나눠 `ready`로 만든다. 범위(touches)와 `depends_on`을 채운다. 기획이 후순위로 적은 것은 `proposed` ([templates/records.md](templates/records.md) 2절).
11. 상태 파일을 `반영 완료`로 바꾼다 (**동결** — 이후 원본 불변). 확인 대기 항목이 남았으면 `검토 중`을 유지한다.
12. `node vibecode-kit/kit/tools/specmap.mjs check` **오류 0** (코드가 아직 없으므로 W-GLOB 경고는 정상).
13. 작업 항목 결과를 쓰고 commit·push → PR을 검토 상태로 → 보고 (6절).

## 3.1 저장소 준비

* 신원: `git config user.email`로 실행자의 팀원 파일을 만든다 ([WORKFLOW](WORKFLOW.md) 3.1).
* 브랜치: 원격에 릴리스 브랜치(기본 `main`)가 있는지 본다. 공유 브랜치(기본 `develop`)가 없으면 릴리스 브랜치에서 만들어 push한다 — 초기화 때 한 번만 하는 브랜치 생성이다.
  원격이 비어 있으면(브랜치 없음) 사용자에게 기본 브랜치 생성을 요청하고, 원격이 없으면 로컬 commit까지만 하고 보고에 적는다.
* 초기화 작업 브랜치는 공유 브랜치에서 만든다. **초기화 PR이 공유 브랜치에 머지돼야 초기화가 끝난다** — 그 전에는 누구도 다음 작업을 맡지 않는다.
  머지는 사용자 지시가 있을 때만 한다. 지시가 없으면 보고에서 요청한다.
* 여러 세션에 걸치면 단계마다 commit·push한다. 이어받는 세션은 브랜치의 커밋과 작업 항목 진행 메모를 읽는다.

# 4. 초기화에서 특히 지킬 원칙

* **지연 생성**: 착수하지 않은 범위는 stub, 선택 문서·페르소나·ADR·주제 파일은 필요한 것만. 미리 빈 문서를 만들지 않는다.
* **사실 단일 소유**: 원칙·질문 트리거는 VISION에만, 팩 이름은 대장에만, 명세 상태는 명세 front-matter에만. AGENTS.md는 규칙을 다시 쓰지 않고 소유 문서를 링크한다.
* **항상 로드 예산**: AGENTS.md + CLAUDE.md 합계 10,000자 이내.
* **코드 연결**: 명세·주제 파일의 `code`로 "이 코드를 고치면 무엇을 읽는가"를 미리 연결한다.

# 5. 산출물 → 템플릿

| 산출물 | 템플릿 |
|---|---|
| AGENTS.md · CLAUDE.md · README.md · config.json · 워크플로 | [templates/root-files.md](templates/root-files.md) |
| VISION.md | [templates/vision.md](templates/vision.md) |
| TECHDESIGN.md · techdesign/*.md | [templates/techdesign.md](templates/techdesign.md) |
| design/*.md (명세·stub) | [templates/spec.md](templates/spec.md) |
| adr/*.md | [templates/adr.md](templates/adr.md) |
| team · workitems · notes · SOURCES 상태 파일 | [templates/records.md](templates/records.md) |
| ARTSTYLE.md · 에셋 대장 · 파라미터 카탈로그 | [templates/artstyle.md](templates/artstyle.md) · [templates/assets.md](templates/assets.md) · [templates/balance.md](templates/balance.md) |
| personas/*.md · discussion/*.md | [procedures/review.md](procedures/review.md) |

# 6. 보고 형식

```md
# 프로젝트 초기화 결과
## 생성한 파일 (항상 로드 크기 포함 — specmap check 출력)
## 정체성 (한 줄 정의 / 원칙)
## 기술 방향 (스택 / 주제 파일 목록 / 관련 검사)
## 명세 목록 (첫 범위 본문 / stub)
## 만든 선택 문서와 만들지 않은 선택 문서 (이유 한 줄씩)
## 초기 작업 항목 (순서와 의존성)
## ADR 목록 (결정 / 가정)
## AI 위임으로 결정한 항목 (검토 권장)
## 사용자 확인이 필요한 사항 (초기화 PR 머지 지시 포함)
## 다음 단계 (초기화 PR 머지 → DEVELOPINIT으로 첫 작업 항목)
```

# 7. 완료 조건

* 1절 "항상 만든다"의 산출물 전부, 입력에 주제가 있는 선택 문서
* VISION(원칙 3~5개, 판정 규칙·위반 신호, 질문 트리거), TECHDESIGN 요약 + 필요한 주제 파일
* design/: 첫 범위 명세 본문(테스트 시나리오·완료 조건 포함) + 나머지 stub
* 초기 작업 항목(범위·의존성), 스택 선택 등 트리거 해당 ADR
* 초기 기획 상태 파일 `반영 완료` (확인 대기가 있으면 `검토 중` + 보고)
* `specmap check` 오류 0, 항상 로드 예산 안
* 작업 브랜치에 commit·push, PR 검토 상태 (원격이 없으면 commit까지)
