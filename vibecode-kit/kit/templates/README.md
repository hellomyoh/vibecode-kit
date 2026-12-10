---
id: doc-rules
kind: guide
owner: kit
summary: 문서 구조 규칙의 정본 — 폴더 구조(킷 소유·프로젝트 소유), 메타데이터 스키마, 로드 계층, 찾는 법, 사실 단일 소유, 필요할 때 만드는 문서, 템플릿 목록
load: on-demand
read_when: [새 문서 작성, 문서 구조·메타데이터 수정, specmap 오류 해결, 템플릿 찾기, 선택 문서를 만들지 판단]
owns: [docs.schema, docs.structure-rules, docs.template-list, docs.optional-docs]
---
# 문서 규칙과 템플릿

문서는 많아도 된다. 대신 **필요한 것만 읽히게** 만든다. 모든 문서는 앞머리 메타데이터(front-matter)를 갖고,
Agent는 `specmap find`로 필요한 문서와 절만 찾아 읽는다.

킷은 게임과 일반 애플리케이션을 구분하지 않는다. 프로젝트에 필요한 문서만 만든다 (6절).

## 1. 폴더 구조

```text
<프로젝트 루트>
├── AGENTS.md · CLAUDE.md · README.md         # 루트 진입 파일 (항상 로드는 AGENTS·CLAUDE뿐)
├── .github/workflows/speckit-check.yml       # PR마다 문서 검사
└── vibecode-kit/                             # 킷 폴더 (이름은 바꿔도 된다 — 도구가 자기 위치에서 찾는다)
    ├── kit/                # 킷 소유 — 프로젝트에서 고치지 않는다. 업그레이드 때 통째로 교체
    │   ├── KICKOFF.md · ADOPT.md · DEVELOPINIT.md · AUDIT.md · WORKFLOW.md · ASSET_SOURCES.md · VERSION
    │   └── procedures/ · templates/ · tools/
    ├── config.json         # 프로젝트 값 (공유 브랜치·버전 파일·관련 검사 등)
    ├── VISION.md           # 정체성·원칙·질문 트리거
    ├── TECHDESIGN.md       # 기술 계약 요약
    ├── techdesign/         # 주제별 세부 계약 (필요한 주제만)
    ├── design/             # 명세
    ├── adr/                # 결정 기록 (가정 포함)
    ├── qa/                 # 스모크·사람 확인 가이드·릴리즈 체크리스트
    ├── notes/              # 확인된 사실 (주제별)
    ├── SOURCES/            # 사람이 제출한 자료 + 제출마다 상태 파일(.meta.md)
    ├── workitems/          # 작업 항목 (옮기지 않는다)
    ├── team/               # 팀원 (git 이메일 ↔ handle)
    ├── people/<handle>/scratch/   # 작업물 (문서가 아님 — 검사 대상 아님)
    ├── procedures/         # 프로젝트 고유 절차 (킷 절차와 다른 것은 여기에)
    ├── personas/ · discussion/    # 설계 검토를 할 때
    └── .index/             # specmap build가 만드는 지도 — 커밋하지 않는다 (.gitignore)
```

* **킷 소유 파일(`kit/`)은 프로젝트에서 고치지 않는다.** 프로젝트에서 다르게 하고 싶은 규칙은 `AGENTS.md`나 `procedures/`에 적는다 ([킷 업그레이드](../procedures/kit-upgrade.md)).
* 킷 폴더는 저장소 루트 바로 아래에 둔다 (도구가 그렇게 찾는다).
* 코드·에셋 폴더는 킷 산출물이 아니다. 구조는 `TECHDESIGN.md`가 정한다.

## 2. 로드 계층

| load | 뜻 | 문서 |
|---|---|---|
| `always` | 매 세션 읽는다 | `AGENTS.md`, `CLAUDE.md`뿐 — 합계는 `config.json`의 `always_load.budget_chars`(기본 10,000자) 이내 |
| `on-demand` | 찾아서 그 작업에만 읽는다 | 그 밖의 현행 문서 전부 (VISION·TECHDESIGN·명세·절차·템플릿·대장) |
| `archive` | 감사·분쟁 때만 연다 | 검토 로그(discussion/) |

예산을 넘으면 `specmap check`가 오류로 알린다. 꼭 필요한 안전 규칙이 들어가지 않으면 규칙을 빼지 않고 예산을 올린다.

## 3. 메타데이터 (front-matter)

킷 폴더 아래 모든 `.md`와 루트 `AGENTS.md`·`CLAUDE.md`는 맨 앞에 이 블록을 둔다.
예외: `SOURCES/`의 제출 원본, `people/<handle>/scratch/` 작업물, `.index/`, 루트 `README.md`.

```yaml
---
id: feature-login            # 필수. 전체에서 유일한 kebab-case
kind: spec                   # 필수. 아래 표
summary: 로그인·세션 만료·잠금   # 필수. 한 줄 — 파일을 열지 않고 관련성을 판단할 수 있게
load: on-demand              # 필수. always | on-demand | archive
read_when: [로그인 수정, 세션 만료 변경]   # 선택. 이 문서를 읽어야 하는 작업
code: [src/auth/**]          # 선택. 이 문서가 규정하는 코드 경로 (glob: *, **, 끝 / = 폴더)
params: [auth.lockThreshold] # 선택. 참조하는 파라미터 — 카탈로그가 있으면 거기 있어야 함
owns: [auth.session-rule]    # 선택. 이 문서가 단일 소유하는 사실 키 (5절)
related: [adr-20270104-session-store]   # 선택. 관련 문서 id
type: 기능                   # spec: 기능 | API | UI | 시스템 | 콘텐츠 | 운영
status: 진행 중              # spec: 계획 | 진행 중 | 사람 확인 대기 | 완료 | 보류 / adr: Proposed | Assumed | Accepted | Superseded
stub: true                   # spec: 본문 없는 stub (6절)
owner: project               # 선택. kit(킷 소유) | project(기본)
---
```

| kind | 쓰는 문서 |
|---|---|
| `router` | AGENTS.md |
| `prompt` / `procedure` / `template` / `guide` | 킷과 프로젝트의 프롬프트·절차·템플릿·안내 |
| `contract` | VISION, TECHDESIGN, techdesign/*, ARTSTYLE |
| `spec` | design/의 명세 (stub 포함) |
| `catalog` | 파라미터 카탈로그 (design/balance.md 등) |
| `ledger` | 에셋 대장 (`asset_roots: [에셋 폴더]`) |
| `registry` | ASSET_SOURCES.md |
| `qa` | qa/* |
| `ops` | CLAUDE.md, notes/* |
| `adr` / `persona` / `log` | adr/*, personas/*, discussion/* |
| `workitem` / `member` / `source-meta` | workitems/*, team/*, SOURCES/*.meta.md — 형식은 [records.md](records.md) |

특수 필드: `TECHDESIGN.md`의 `code_roots`(코드 커버리지 검사 대상 폴더)·`coverage_ignore`(제외 glob).
프로젝트 값(공유 브랜치·버전 파일·관련 검사·예산)은 front-matter가 아니라 `config.json`에 둔다 ([root-files.md](root-files.md) 4절).

## 4. 찾는 법

1. `node vibecode-kit/kit/tools/specmap.mjs find <검색어>` — 코드 경로, 파라미터 이름, 사실 키, 문서 id, 키워드로 찾는다.
   본문은 `--section <제목 일부>`로 그 절만 읽는다. 출력이 잘렸다는 안내가 나오면 `--max-chars`를 올리거나 절을 좁힌다.
2. **코드 → 문서**: 코드를 고치기 전에 `find <그 파일 경로>`로 그 파일을 규정하는 명세·계약을 찾는다. 그래서 명세와 세부 계약에 `code`를 적는다.
3. 작업 유형으로 찾을 때는 [작업별 문서](../procedures/task-routing.md).
4. 전체 지도가 필요하면(감사·구조 파악) `specmap build`로 `.index/MAP.md`를 만들어 본다. 이 파일은 커밋하지 않는다.

## 5. 사실 단일 소유

한 사실은 소유 문서 한 곳에만 쓰고, 다른 문서는 링크한다. `owns`로 소유를 선언하며 같은 키를 두 문서가 선언하면 오류다.

| 사실 | 소유 |
|---|---|
| 원칙(필러)·질문 트리거·자율권 | VISION.md |
| 판단 사다리·권위 진단·완료 조건 | kit/DEVELOPINIT.md |
| 작업 흐름·기록 위치 | kit/WORKFLOW.md |
| 브랜치·PR·버전·태그 규칙 | kit/procedures/git.md |
| 기술 계약 | TECHDESIGN.md(요약) + techdesign/<주제>.md |
| 값 | 데이터·설정 파일 (문서에는 파라미터 **이름**만) |
| 파라미터 의미·허용 범위 | 파라미터 카탈로그 |
| 사용 중인 에셋·출처·라이선스 | 에셋 대장 |
| 작업의 범위·겹침·결과 | 그 작업 항목 |
| 작업의 진행 상태(진행·검토·완료) | 깃 (브랜치와 PR) — 파일에 적지 않는다 |
| 변경 이력 | 깃과 PR — 코드 주석·데이터 파일에 이력 주석을 달지 않는다 |

## 6. 필요할 때 만드는 문서

항상 있는 것: AGENTS.md, VISION.md, TECHDESIGN.md, 명세(design/), 작업 항목, config.json.
나머지는 필요가 생긴 작업에서 만든다. 미리 빈 문서를 만들지 않는다.

| 문서 | 만드는 때 | 템플릿 |
|---|---|---|
| techdesign/<주제>.md | 그 주제의 규칙이 한 줄 요약으로 부족해질 때 | [techdesign.md](techdesign.md) |
| ARTSTYLE.md | 사람이 보거나 듣는 산출물(화면·그래픽·사운드)의 방향을 정해야 할 때 | [artstyle.md](artstyle.md) |
| 에셋 대장 | 외부에서 가져온 에셋 파일(이미지·폰트·아이콘·사운드·모델)을 처음 커밋할 때 | [assets.md](assets.md) |
| 파라미터 카탈로그 | 조정할 값을 데이터·설정 파일로 뺄 때 | [balance.md](balance.md) |
| ADR | 트리거에 해당하는 결정을 했을 때, 사용자 확인 없이 정한 판단(가정)을 남길 때 | [adr.md](adr.md) |
| qa/ 문서 | 처음 실행 가능한 빌드가 생길 때(스모크), 사람 확인이 필요해질 때, 릴리즈 전 | [qa.md](qa.md) |
| notes/<주제>.md | 다시 발견하기 어려운 사실을 확인했을 때 | [records.md](records.md) 4절 |
| 페르소나·검토 로그 | 설계 검토를 할 때 | [procedures/review.md](../procedures/review.md) |
| 프로젝트 절차 | 프로젝트 고유의 반복 절차가 생기거나 킷 절차와 다르게 할 때 | 킷 절차와 같은 front-matter |

명세도 같다. 착수하지 않은 범위는 **stub**만 둔다: front-matter(`status: 계획`, `stub: true`, `summary`, `read_when`) + 의도 1~3줄.
본문은 그 범위에 착수하는 작업이 채우면서 `stub: true`를 지운다.

## 7. 검사

`node vibecode-kit/kit/tools/specmap.mjs check` — 오류가 있으면 종료 코드 1. PR마다 CI가 실행하고, 머지 도구도 실행한다.
코드별 뜻과 해결 방법의 정본은 `specmap rules` 출력이다 (도구 소스를 읽을 필요 없음).

| 코드 | 뜻 |
|---|---|
| E-FM / E-ID / E-REL | 메타데이터 누락·형식 오류 / id 중복 / 없는 related |
| E-LINK | 끊어진 상대경로 링크 |
| E-OWN | 한 사실의 소유자가 둘 이상 |
| E-ORPHAN | 어떤 문서에서도 링크되지 않는 검토 로그 |
| E-SRC | 상태 파일(.meta.md)이 없는 제출 파일 |
| E-ASSET | 에셋 대장과 실제 파일 불일치 (대장이 있을 때만) |
| E-PARAM | 명세 `params`가 카탈로그에 없음 (카탈로그가 있을 때만) |
| E-WI / E-TEAM | 작업 항목 형식·담당자 / 팀원 파일·handle 불일치, 팀원 파일 없는 작업자 폴더 |
| E-LOAD / E-BUDGET | `always_load.files` 밖의 문서가 `load: always` / 항상 로드 예산 초과 |
| W-COVER / W-GLOB | 규정 문서가 없는 코드 파일 / 파일이 아직 없는 `code` (구현 전 정상) |
| W-WI / W-ADR / W-GEN | 작업 항목 주의 사항 / 대체된 ADR을 아직 가리키는 문서 / 생성 인덱스가 커밋돼 있음 |
| W-ASSET / W-LINK | `제거됨` 행인데 파일이 남아 있음 / 제출 원본 안의 끊어진 링크 |

## 8. 템플릿 목록

| 템플릿 | 만드는 문서 |
|---|---|
| [root-files.md](root-files.md) | AGENTS.md · CLAUDE.md · 프로젝트 README.md · .gitignore · config.json · CI 워크플로 |
| [records.md](records.md) | 팀원 · 작업 항목 · 작업물 · 노트 · 제출 상태 |
| [vision.md](vision.md) | VISION.md |
| [techdesign.md](techdesign.md) | TECHDESIGN.md + techdesign/<주제>.md |
| [spec.md](spec.md) | design/ 명세와 stub |
| [adr.md](adr.md) | adr/*.md, 작성 트리거, 가정 |
| [qa.md](qa.md) | qa/ 문서 |
| [sources.md](sources.md) | SOURCES/ 규칙 |
| [artstyle.md](artstyle.md) · [assets.md](assets.md) · [balance.md](balance.md) | 선택 문서 — ARTSTYLE · 에셋 대장 · 파라미터 카탈로그 |
| [sources/](sources/README.md) | 초기 기획을 쓸 때 참고할 수 있는 양식 (선택) |

## 9. 공통 작성 규칙

* **언어:** 서술 산문은 초기 기획 문서의 주 언어. 코드 식별자·파라미터 이름·commit 메시지는 영어.
* **링크:** 다른 문서는 상대경로 마크다운 링크로 참조한다. 예시 링크는 코드 펜스 안에 둔다.
* **경로:** 킷 문서는 킷 폴더 안에만 만든다. 루트에는 README.md·AGENTS.md·CLAUDE.md만 둔다.
* **비밀값:** Secret·토큰·비밀번호·개인정보는 어떤 문서에도 쓰지 않는다. 환경변수는 이름과 용도만 적는다.
