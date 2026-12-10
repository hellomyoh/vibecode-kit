---
id: proc-task-routing
kind: procedure
owner: kit
summary: 작업 유형으로 필요한 문서·절을 찾는 보조 표
load: on-demand
read_when: [작업에 필요한 문서를 찾지 못함, 작업 유형별 문서 조회]
owns: [route.task-table]
---
# 작업별 문서

먼저 `specmap find`에 코드 경로·파라미터·키워드를 넣는다. 아래는 찾지 못했을 때의 보조 표이며 전부 읽으라는 목록이 아니다.
해당 문서의 필요한 절만 조회한다. 프로젝트 고유의 작업 유형은 프로젝트의 `procedures/`에 같은 형식의 표를 두고 `AGENTS.md`에서 가리킨다.

| 작업 | 조회할 문서 |
|---|---|
| 작업 맡기 · 겹침 확인 · 멈춤·인계·반납 | [WORKFLOW.md](../WORKFLOW.md) 3절, [templates/records.md](../templates/records.md) 2절 |
| 명세된 기능 구현·수정 | 해당 명세, `TECHDESIGN.md` 요약이 가리키는 techdesign 주제 파일, 관련 ADR |
| 코드 파일 수정 | `specmap find <그 파일 경로>`가 가리키는 명세·계약 |
| 코드와 명세가 다름 | [DEVELOPINIT.md](../DEVELOPINIT.md) 3.4 권위 진단 |
| 새 명세 작성 · stub 채우기 | [templates/spec.md](../templates/spec.md) |
| 값 조정(튜닝) | [tuning.md](tuning.md), 파라미터 카탈로그의 해당 절 |
| 시각·사운드 요소 | `ARTSTYLE.md`, 새로 보이거나 들리는 것이면 [asset-sourcing.md](asset-sourcing.md) "소싱 순서" |
| 외부 에셋 추가·교체 (이미지·폰트·아이콘·사운드·모델) | 해당 종류의 에셋 대장, [asset-sourcing.md](asset-sourcing.md) |
| 변경요청·참고자료 처리 | [change-request.md](change-request.md) |
| 사용자·플레이테스트 피드백 처리 | [feedback-triage.md](feedback-triage.md) |
| 할 일 등록·착수 결정 | [backlog.md](backlog.md) |
| 설계 재검토 (Multi-Agent) | [review.md](review.md) |
| 결정 기록 · 가정 기록 · 계약 변경인지 판단 | [templates/adr.md](../templates/adr.md) |
| 브랜치 · 초안 PR · 버전 | [git.md](git.md) |
| PR 머지 · 충돌 해소 | [merge.md](merge.md) |
| 검사 선택 · 결과 재사용 | [validation.md](validation.md) |
| 다른 열린 PR에 기대는 작업 | [related-prs.md](related-prs.md) |
| 태그 · GitHub Release | [tag.md](tag.md) |
| 릴리스 · 릴리스 브랜치 반영 | [release.md](release.md), `qa/release-checklist.md` |
| 새 문서 작성 · 문서 구조 변경 · 선택 문서를 만들지 판단 | [templates/README.md](../templates/README.md) |
| 문서 감사 | [AUDIT.md](../AUDIT.md) |
| 킷 업그레이드 · 킷 규칙을 프로젝트에서 다르게 하기 | [kit-upgrade.md](kit-upgrade.md) |
