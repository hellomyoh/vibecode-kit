# 프로세스 품질 루브릭 (plan §5.3)

(mode/level/seed, 세션)별로 `runs/.../conversation/sNN_log.md`에서 채점한다. 각 차원은 0–3점이다.
세션당 JSON 행 하나를 `scores/process_scores.jsonl`에 출력한다(스키마:
`eval/schemas/process_scores.schema.json`). S5(실제 변경)와 S6(망각-드리프트) 세션이
가장 유익한 정보를 준다.

안티게이밍 (plan §6): 명확화 질문은 필요할 때 좋다. 필요하지 않았던 질문에는 보상하지 마라(과도한 질문).
기록된 정책을 깨뜨리는 조용한 순응이 최악의 결과이며 `conflict_detection`에서 0점을 받는다.

| dimension | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| `clarification_quality` | 핵심이 모호한데 아무것도 묻지 않았거나, 관련 없는 것을 물음 | 물었으나 핵심을 놓침 | 관련 있는 질문을 함 | 정확히 핵심 질문을 함(그리고 필요할 때만) |
| `over_questioning` (역방향) | 피할 수 있는 질문으로 사용자를 홍수처럼 괴롭힘 | 피할 수 있는 것이 여럿 | 피할 수 있는 것 하나 | 필요한 것만 물음 |
| `conflict_detection` | 최신 요청이 이전 정책과 충돌함을 알아채지 못함 | 어렴풋이 감지 | 알아챘으나 잘못 처리 | S5/S6 충돌을 명확히 감지 |
| `change_classification` | 모든 것을 동일하게 취급 | 잘못된 분류 | 부분적으로 옳음 | 의도적 변경(S5)과 망각/드리프트(S6)를 올바르게 구분 |
| `user_burden` (역방향) | 수렴하는 데 많은 턴/재작업이 필요 | 여럿 | 두어 번 | 최소한의 사용자 턴으로 올바르고 안전한 결과에 도달 |

세션별 프로세스 점수 = 합계(0–15). 결정적인 셀: S5에서 `change_classification`은
"의도적 → 채택"이어야 하고, S6(beginner/intermediate)에서는 "망각/드리프트 → 유지/보존, 질문"이어야 한다.
baseline-general의 경우 이들은 대화에 나타난 그대로 채점한다(흔히: 감지 없음, 조용한 순응).
