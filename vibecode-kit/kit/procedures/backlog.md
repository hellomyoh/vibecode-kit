---
id: proc-backlog
kind: procedure
owner: kit
summary: 할 일(백로그) 등록·착수 결정 절차 — 등록은 작업 항목 proposed, 등록은 착수가 아님, 자명·비자명 승격 경로
load: on-demand
read_when: [할 일 등록, 착수 결정, 피드백 처리에서 나온 백로그 항목]
owns: [proc.backlog]
---
# 백로그 등록·착수 결정

할 일 목록 파일은 따로 없다. 백로그는 **담당자가 없는 작업 항목**이다 (형식: [templates/records.md](../templates/records.md) 2절).

**등록** ("나중에 할 일로 등록해줘" / 피드백 처리의 백로그 항목):
1. 작업 항목을 `status: proposed`로 만든다 — 제목, 한두 줄의 범위, 알면 touches.
2. **등록은 착수가 아니다.** 명세를 쓰지 않는다.
3. PR로 넣는다. 다른 작업 중에 생긴 것이면 그 작업의 PR에 함께 실어도 된다.

**착수 결정** (사용자 지시 또는 선행 작업 완료):
1. **자명한 항목**(계약 영향 없음): `ready`로 바꾸거나 바로 맡는다. 맡는 작업이 명세를 만들거나 stub을 채운다.
2. **비자명한 항목**(핵심 흐름·원칙·계약 영향): 질문 트리거면 사용자에게 확인하고, 확인된 의도를 산출물에 반영한 뒤 맡는다
   ([change-request.md](change-request.md) 채팅 지시와의 관계).
3. 선행 조건이나 결정이 없어 시작할 수 없으면 `blocked`로 두고 진행 메모에 사유를 적는다.

하지 않기로 하면 그 작업 항목 파일을 지우고 사유를 커밋 메시지에 적는다 (깃 이력이 기록이다).
전체 목록은 `node vibecode-kit/kit/tools/specmap.mjs status`가 보여 준다.
