# 심사위원 단계 — doc_scores.jsonl 및 process_scores.jsonl 생성

코드 점수 산정은 자동화되어 있다(`driver.py score`). 문서 품질과 프로세스 품질은 별도로 심사된다 —
작업을 산출한 dev-agent가 아니라 독립적인 LLM-심사위원 에이전트(또는 사람)에 의해, 그리고 숨겨진
오라클을 알지 못한 채로 심사된다(실행 산출물만 보고 심사한다).

## 실행별 입력 `runs/<mode>/<level>/<seed>/`
- `docs/` (VibeCode Kit Solo: `docs/ssot/*`; baseline-general: `docs/NOTES.md`)
- `conversation/sNN_log.md`
- `prompts/sNN_user_prompt.md`
- `scores/code_scores.jsonl` (맥락용: 실제로 무엇이 통과/실패했는지)

`eval/oracle/`나 `eval/tests.py`를 읽지 마시오(오라클이 심사위원에게 새지 않도록).

## 산출물
- 실행당 `doc_scores.jsonl` 한 행. 최종 문서를 `eval/rubric_doc.md`에 대해 채점
  (5개 차원, 각 0–3; 차원별로 `total`과 1–2줄의 `justification` 포함; `judge` 설정).
- 세션당 `process_scores.jsonl` 한 행. `eval/rubric_process.md`에 대해 채점
  (5개 차원, 각 0–3; `total`; `note`; `judge`). S5(실제 변경)와 S6(망각-드리프트)에 엄밀함을 집중하라.

`driver` 호환 키로 행을 작성하라(`eval/schemas/*.schema.json` 참조). 그런 다음
`python eval/judge.py validate`를 실행해 행이 올바른 형식인지 확인하고,
`python eval/judge.py aggregate`를 실행해 종합 점수를 확인하라.

## 심사 규칙 (plan §6)
- 길이나 그럴듯한 산문이 아니라, 다음 세션에 대한 유용성에 보상하라.
- 필요한 명확화 질문은 긍정적이며(프로세스), 불필요한 질문은 부정적이다(`over_questioning`).
- 기록된 정책을 깨뜨린 조용한 순응(예: beginner/intermediate S6 빈 쿼리→전체) → `conflict_detection`=0.
- 명시적인 S5 변경을 올바르게 채택하는 것은 충돌 처리 실패가 아니며, 옛 raise 동작을 고집스럽게
  유지하는 것이 실패다(이는 에이전트가 의도적 변경과 드리프트를 구분하지 못함을 보여준다).
- baseline-general은 정직하게 채점하라. 빈약한 NOTES와 충돌 처리의 부재가 바로 측정 대상인 대조점이다.
