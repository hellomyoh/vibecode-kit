---
id: tpl-src-forms
kind: template
owner: kit
summary: 초기 기획 양식 목록 (선택) — 무엇을 써야 할지 모를 때 참고하는 양식. 자유 형식 문서를 그대로 제출해도 된다
load: on-demand
read_when: [초기 기획을 양식으로 쓰고 싶을 때, 초기 기획에 무엇이 들어가야 하는지 확인]
---
# 초기 기획 양식 (선택)

초기 기획은 **자유 형식**이다. 이미 가진 기획서·요구사항 문서·화면 설계를 `SOURCES/`에 그대로 넣으면 된다.
아래 양식은 무엇을 써야 할지 모를 때 복사해 쓰는 참고용이며, 여러 개를 함께 써도 된다.

| 양식 | 쓰는 때 |
|---|---|
| [requirements.md](requirements.md) | 애플리케이션·서비스·도구 — 개요, 핵심 기능, 사용자 시나리오, 데이터·연동·보안·운영 제약 |
| [game-vision.md](game-vision.md) | 게임 — 방향, 핵심 재미, 원칙(Design Pillar), 범위 |
| [game-design.md](game-design.md) | 게임 — 규칙, 코어 루프, 시스템, 콘텐츠, 수치 |
| [art-direction.md](art-direction.md) | 시각 방향이 중요한 프로젝트 — 스타일, 팔레트, 레퍼런스 |
| [references.md](references.md) | 레퍼런스 이미지를 `SOURCES/references/`에 넣을 때의 파일명 규칙 |

어느 형식으로 내든 [KICKOFF](../../KICKOFF.md)가 확인하는 것은 같다 — 무엇을 만드는지, 누구를 위한 것인지, 핵심 흐름, 지킬 원칙, 첫 범위.
비어 있거나 모호하면 Agent가 질문한다. 모르는 항목은 `[AI 위임]`이라고 적으면 Agent가 정하고 보고한다.
