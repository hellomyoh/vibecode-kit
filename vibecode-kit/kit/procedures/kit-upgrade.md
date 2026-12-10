---
id: proc-kit-upgrade
kind: procedure
owner: kit
summary: 킷 업그레이드와 프로젝트 고유 규칙 — kit/ 폴더 교체, 킷 규칙을 프로젝트에서 다르게 하는 법, 개선을 킷으로 돌려보내기, 0.2 이하 구조에서 옮기기
load: on-demand
read_when: [킷 업그레이드, 킷 규칙을 프로젝트에서 다르게 하고 싶음, 킷 파일을 고쳐야 할 것 같음, 옛 구조의 프로젝트를 새 구조로 옮기기]
owns: [proc.kit-upgrade, kit.ownership]
---
# 킷 업그레이드와 프로젝트 고유 규칙

## 1. 소유 경계

| 위치 | 소유 | 프로젝트에서 |
|---|---|---|
| `vibecode-kit/kit/` | 킷 | **고치지 않는다.** 업그레이드 때 통째로 교체된다 |
| `vibecode-kit/config.json` | 프로젝트 | 공유 브랜치·버전 파일·관련 검사 같은 값을 적는다 |
| `vibecode-kit/procedures/` | 프로젝트 | 프로젝트 고유 절차, 킷 절차와 다르게 하는 규칙 |
| `AGENTS.md` | 프로젝트 | 필수 제약과 진입점 |
| 그 밖의 `vibecode-kit/` 문서 | 프로젝트 | 계약·명세·기록 |

킷 버전은 `kit/VERSION`에 있다.

## 2. 킷 규칙을 프로젝트에서 다르게 하고 싶을 때

`kit/` 안의 파일을 고치지 않는다. 대신:

1. 값이 다른 것이면(브랜치 이름, 버전 파일, 검사 명령) `config.json`에 적는다.
2. 규칙이 다른 것이면 `vibecode-kit/procedures/<이름>.md`를 만들어 **어느 킷 절차의 어느 부분을 무엇으로 바꾸는지** 적고,
   `AGENTS.md`에서 그 문서를 가리킨다. 프로젝트 절차가 킷 절차보다 우선한다.
3. 결정의 이유는 ADR로 남긴다.

이렇게 하면 프로젝트가 킷과 다르게 하는 것이 `procedures/` 목록으로 드러나고, 업그레이드가 그 결정을 덮어쓰지 않는다.

## 3. 개선을 킷으로 돌려보내기

프로젝트 절차가 다른 프로젝트에도 맞는 개선이라면 킷 저장소에 PR로 제안한다. 근거는 실제 사용 기록이다
(몇 번의 작업에서 어떻게 달라졌는지). 킷에 반영된 뒤 프로젝트를 업그레이드하고 프로젝트 절차를 지운다.

## 4. 업그레이드 절차

1. 작업 브랜치를 만든다 (`chore/<wi-id>` — 일반 작업 흐름).
2. 프로젝트의 `vibecode-kit/kit/`를 지우고 킷 저장소의 `vibecode-kit/kit/`를 복사한다.
3. 킷의 변경 내역에서 `config.json`의 새 키와 바뀐 규칙을 확인한다 ([templates/root-files.md](../templates/root-files.md) 4절). `AGENTS.md`가 가리키는 킷 문서 경로가 그대로인지 본다.
4. `procedures/`의 프로젝트 절차 중 킷에 반영된 것은 지운다.
5. `node vibecode-kit/kit/tools/specmap.mjs check` 오류 0 → commit → PR.

## 5. 0.2 이하 구조에서 옮길 때 (1회)

0.2 이하의 킷은 킷 파일과 프로젝트 문서가 한 폴더에 섞여 있고, 개인 모드·팀 모드가 나뉘어 있었다. 옮기는 순서:

1. 킷 소유 파일(프롬프트, `procedures/`·`templates/`·`tools/`의 킷 원본)을 `kit/`로 교체한다. 프로젝트가 그 파일을 고쳐 쓴 부분과
   프로젝트가 더한 절차·도구는 `procedures/`(문서)와 프로젝트 도구 폴더로 옮긴다 — 무엇을 옮겼는지 PR 본문에 목록으로 적는다.
2. `config.json`을 만든다 — 공유 브랜치, 버전 파일, 관련 검사. `AGENTS.md` front-matter의 `mode`·`merge_admin`·예산 키는 `config.json`으로 옮긴다.
3. 생성 인덱스(`MAP.md`, `design/README.md`, `adr/INDEX.md`, `personas/INDEX.md`)를 `git rm --cached`로 추적에서 빼고 `.gitignore`에 `.index/`를 넣는다.
4. 더는 쓰지 않는 기록 — PLAN·PROGRESS·HISTORY, 세션 파일, 이력 파일, 가정 파일 — 은 **지우지 않고 그대로 둔다** (보관 기록). 새로 만들지만 않는다.
   살아 있는 가정은 ADR(`status: Assumed`)로 옮긴다.
5. 작업 항목: 보관 폴더(`workitems/archive/`)의 파일은 그대로 둔다 — 도구가 완료로 읽는다. 새 작업부터 옮기지 않는다.
6. PR 검사 워크플로를 설치한다 ([templates/root-files.md](../templates/root-files.md) 5절).
7. `specmap check` 오류 0 → 한 PR로 머지. 다른 작업자는 이 머지 뒤에 새 작업을 맡는다.

진행 중인 프로젝트는 옮기지 않고 기존 구조로 계속 써도 된다.
