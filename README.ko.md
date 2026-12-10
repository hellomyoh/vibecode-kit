# 바이브코드킷 (VibeCode Kit)

[English README](README.md)

Claude Code, Codex, Cursor Agent로 바이브 코딩을 할 때 쓰는 명세 주도 개발(SDD) 키트입니다. 대화에서 기획이 바뀌면 에이전트가 저장소의 명세를 고칩니다. 동료는 같은 풀 리퀘스트(PR)에서 새 규칙과 구현을 함께 검토할 수 있습니다.

## 빠른 시작

Git, GitHub 저장소, 로그인된 GitHub CLI(`gh`), Node.js 18 이상이 필요합니다.

1. 프로젝트 루트에 [vibecode-kit/](vibecode-kit/) 폴더를 복사합니다.
2. 기획서가 있으면 `vibecode-kit/SOURCES/`에 넣습니다. 대화로 설명해도 됩니다.
3. 새 프로젝트에서는 **“`vibecode-kit/kit/KICKOFF.md`를 읽고 내 기획으로 프로젝트를 초기화해 줘”**라고 말합니다. 기존 코드에 적용할 때는 [ADOPT.md](vibecode-kit/kit/ADOPT.md)를 지정합니다.
4. 초기화 PR을 검토하고 머지를 요청합니다. 이제 “회피를 연속 두 번 할 수 있게 해 줘”처럼 첫 작업을 지시합니다.

## 대화에서 합의한 내용은 어디에 기록하나요?

동료가 대화에 없었어도 “무엇을 만들기로 했지?”에 답할 수 있어야 합니다. 에이전트는 요청의 성격에 따라 다음 사람이 확인할 내용을 기록합니다.

```mermaid
flowchart LR
    rule["합의한 규칙 · 회피는 연속 두 번까지"] --> spec["design/ · 팀이 따를 게임 규칙"]
    feature["구현 요청 · 두 번째 회피를 추가해 줘"] --> item["workitems/ · 작업 범위와 결과"]
    choice["기술 결정 · 회피 판정은 서버가 맡자"] --> adr["adr/ · 선택지와 채택 이유"]
    feedback["플레이 후기 · 두 번째 회피가 늦게 나가"] --> triage["피드백 분류"]
    triage -->|"시간 조정"| data["데이터·설정 파일 · 현재 적용값"]
    triage -->|"규칙 변경"| spec
    pause["인계 · 컨트롤러 테스트가 남았어"] --> memo["작업 항목의 진행 메모 · 다음 할 일"]
```

대화에서 내린 결정으로 명세가 바뀌면 채팅 날짜를 출처로 적습니다. 다음 작업자는 작업 항목과 브랜치의 커밋, PR을 읽고 이어갑니다. [기록 양식](vibecode-kit/kit/templates/records.md) · [피드백 처리](vibecode-kit/kit/procedures/feedback-triage.md)

## 팀 작업 흐름

| 시점 | 팀이 하는 일 |
|---|---|
| 구현 전 | 바꿀 계약·기능·파라미터·에셋을 작업 항목에 적고 브랜치를 푸시해 초안 PR을 엽니다. `claims`가 다른 브랜치와 겹치는 범위를 알려 주면 담당자끼리 조율합니다. |
| 기획 변경 | `specmap find`에 코드 경로나 파라미터 이름을 넣어 관련 명세를 찾고 고칩니다. 수치를 조정할 때는 카탈로그에서 의미와 허용 범위를, 데이터 파일에서 현재 값을 확인합니다. |
| 검토와 머지 | 실행한 검사와 결과를 기록합니다. 머지 요청을 받으면 작성자가 공유 브랜치의 최신 변경을 받아 충돌을 풉니다. 검사 명령과 입력이 같으면 머지 도구가 로컬의 통과 기록을 재사용합니다. |

보통 작업 하나를 작업 항목 하나와 PR 하나로 관리합니다. 오탈자는 PR만으로 고칠 수 있습니다. [팀 작업 절차](vibecode-kit/kit/WORKFLOW.md) · [도구 명령](vibecode-kit/kit/tools/README.md)

## 파일과 폴더

| 경로 | 용도 |
|---|---|
| `vibecode-kit/kit/` | 공통 프롬프트·절차·템플릿·도구. 업그레이드할 때 이 폴더를 교체합니다. |
| `vibecode-kit/config.json` | 프로젝트의 브랜치, 버전 파일, 검사 설정 |
| `vibecode-kit/SOURCES/` | 팀이 제출한 기획서와 피드백 |
| `AGENTS.md`, `CLAUDE.md` | 초기화할 때 만들거나 갱신하는 에이전트 진입 문서 |
| `vibecode-kit/VISION.md`, `vibecode-kit/TECHDESIGN.md` | 제품 원칙과 기술 계약 |
| `vibecode-kit/design/`, `adr/`, `workitems/` | 킷 폴더 안에 두는 기능 명세, 결정 기록, 작업 항목 |

## 게임 개발 사례

개발자 5명이 0.2 버전 킷으로 협동 게임을 개발했습니다. 6주 동안 PR 1,021개를 머지하고 설계 결정 124건을 기록했습니다.

작업 상태를 대조해 보니 ‘검토 중’으로 표시된 69건 중 68건은 이미 머지된 상태였습니다. 이 경험을 반영해 0.3부터는 브랜치와 PR에서 진행 상태를 읽습니다. [설계 기록](DESIGN.md) · [벤치마크 보고서](benchmark/FINAL_REPORT.md)
