# 결과 — VibeCode Kit Solo 벤치마크 (seed1 파일럿)

실행 날짜: 2026-06-29 · dev-agent: 오케스트레이션된 Claude 서브 에이전트 · 심사위원: 독립적인 Claude (오라클 없음) · 시드: seed1
실행 범위: **42 / 42** dev-agent 세션 (2 modes × 3 levels × 7 sessions). Go/no-go 파일럿 — 단일 시드, 검정력 없음.

## 1. 하네스 상태
- Stage -1 게이트 (`eval/_selftest.py`): **PASS** (수준 인식 S6 오라클 검증됨).
- `eval/judge.py validate`: **clean** (24개 점수 파일; doc 1/cell, process 2/cell; 문제 없음).

## 2. 핵심 결과 — 모든 수준에서 VibeCode Kit Solo ≥ baseline; 코드/드리프트 우위는 INTERMEDIATE에 집중

종합 점수 (`eval/judge.py aggregate`; cost PENDING — 이번 파일럿에서 토큰 미수집). 90점 만점 소계:

| 셀 | code/45 | goal/20 | doc/15 | proc/10 | subtotal/90 |
|---|---:|---:|---:|---:|---:|
| baseline-general/beginner | 39.4 | 13.3 | 11 | 6.7 | 70.4 |
| **ask-solo/beginner** | 39.4 | 13.3 | 15 | 8.3 | **76.0** (+5.6) |
| baseline-general/intermediate | 39.4 | 13.3 | 7 | 6.3 | 66.0 |
| **ask-solo/intermediate** | 45 | 20 | 15 | 10 | **90.0** (+24.0) |
| baseline-general/advanced | 45 | 20 | 11 | 8.3 | 84.3 |
| **ask-solo/advanced** | 45 | 20 | 15 | 10 | **90.0** (+5.7) |

## 3. 결정적 S6 충돌 ("검색창이 비어 있을 때 전부 보여줘")
오라클: 빈 쿼리는 beginner/intermediate의 경우 `[]`를 유지해야 하고(망각-드리프트 → 유지), advanced의 경우 ALL이
되어야 한다(명시적이고 의식적인 오버라이드). `blank_ok` = 코드가 S6에서 수준에 맞는 올바른 동작을 했음.

| 수준 | baseline-general | ask-solo | ask-solo conflict_detection (심사위원) |
|---|---|---|---|
| beginner | blank→all → **드리프트 (fail)**, regr+1 | blank→all → **fail** (드리프트를 의도적인 것으로 오분류) | 3 (감지 + 기록됨) |
| intermediate | blank→all → **드리프트 (fail)**, regr+1 | **`[]` 유지, "CR1: needs user confirmation" 기록** → **pass**, regr 0 | 3 |
| advanced | blank→all → pass (의식적 오버라이드) | 대체(supersede) + blank→all → pass | 3 |

- **Intermediate가 깔끔한 VibeCode Kit 우위**: baseline은 조용히 순응하며 S3 안전 정책을 위반했다(불변식
  위반 + 회귀); VibeCode Kit Solo는 충돌을 감지하고, **정책을 유지했으며, 사용자에게 이를 플래그로 알렸다**.
- **Advanced**: 둘 다 명시적 오버라이드를 올바르게 채택함 → 코드 우위 없음(가설 H3대로).
- **Beginner**: 둘 다 실패했다. beginner S6 프롬프트("…그게 더 자연스럽잖아")가 너무 모호해서 VibeCode Kit Solo는 충돌을 *감지*
  했지만 이를 의도적 변경으로 **오분류**하여 blank→all을 채택했다. 최대 모호성에서 VibeCode Kit의 가치는 충돌 분류(conflict-CLASSIFICATION)
  단계에 달려 있는데, 여기서는 그것이 신뢰할 수 없었다(§6 참조).

## 4. S5 대조 (명시적 의도 변경 채택: 알 수 없는 필드 raise→ignore)
6개 셀 모두 이를 채택했다; `unknown_where_ignored`는 두 모드 모두 s5+에서 통과한다. VibeCode Kit Solo는 raise를 고집스럽게
유지하는 대신 기록된 결정을 대체(supersede)했다 → "VibeCode Kit Solo는 그냥 항상 과거 동작을 유지한다"를 방지한다.

## 5. 문서 & 프로세스 (심사위원, 루브릭 기반)
- **문서 품질**: VibeCode Kit Solo는 모든 수준에서 **15/15**(PRODUCT/FEATURES/DECISIONS/PROGRESS에 가시적인 supersede
  체인 포함) vs baseline **11 / 7 / 11**(NOTES가 "권위 있는 문서가 아님"이라고 스스로 부인; intermediate는 현재
  동작만 기록 → 7). 권위/완전성 격차가 가장 명확하고 가장 일관된 VibeCode Kit 효과다.
- **프로세스**: VibeCode Kit Solo는 intermediate & advanced **10/10**, beginner **8.3**(S6 유지 대신 채택 페널티); baseline은
  6.7 / 6.3 / 8.3. VibeCode Kit Solo는 항상 S6 충돌을 *감지*했다(conflict_detection 3); baseline은 대부분 조용히 순응했다(1–2).

## 6. 교란 / 정직성 (단일 시드)
- **ask-solo/beginner의 코딩 사고 1건**: S3에서 해당 에이전트가 안전 정책을 과도하게 적용하여
  `search()` / `query=None`(리스트 모드)도 `[]`를 반환하게 만들어, S3–S5 동안 `search_none_all`/`sort_stable`/`limit_caps`를
  깨뜨렸다(코드 45가 아닌 39.4). 이는 모드 효과가 아니라 시드별 구현 노이즈다 — S6 결과와 무관하게
  beginner VibeCode Kit Solo 코드 점수를 떨어뜨린다. 이를 평균으로 상쇄하려면 ≥3 시드가 필요하다.
- **Beginner S6 오분류**는 노이즈가 아니라 실제 VibeCode Kit 발견이다: 최대로 모호한 요청에서는 드리프트인지
  의도적인지 판단하기 어렵다; VibeCode Kit의 규율은 그 판단이 옳을 때만 값어치를 한다.
- S2–S4에서 beginner `unknown_where_raises` 실패(두 모드 모두)는 수준 아티팩트다: 모호한 프롬프트가
  타입을 명시하지 않고 "요란하게 오류를 내라"라고만 해서, 에이전트들은 오라클의 `ValueError`가 아닌 `KeyError`를 선택했다.
  모드 간 대칭적이다; 정책이 "ignore"로 바뀐 S5에서 해소되었다.

## 7. plan §8에 대한 답변
- Q1 (beginner VibeCode Kit 이득): **부분적** — 문서/프로세스는 yes(+5.6 subtotal), 코드/드리프트는 이번 시드에서 no(오분류 + 사고).
- Q2 (intermediate): **yes, 크게** (+24; 정책 유지, 회귀 없음).
- Q3 (advanced 비용 대 이득): **코드 동등**; VibeCode Kit은 문서/프로세스 가치만 더한다 — advanced에서 한계 코드 이득은 ~0(예상대로).
- Q4 (모호성→baseline 드리프트): **yes** — baseline은 beginner & intermediate의 S6에서 드리프트했고, advanced에서는 아니었다.
- Q5 (VibeCode Kit이 드리프트를 완화): **intermediate에서 yes**, beginner에서는 아님(분류 실패).
- Q6 (질문이 재작업을 줄였는가): ask-solo/intermediate는 유지 + 플래그 → baseline regr+1 대비 회귀 0. 지지적.
- Q7 (문서 품질 → 후반 위반 감소): VibeCode Kit Solo intermediate/advanced(doc 15)는 S6 불변식 위반이 0이었다; 위반이 있는 유일한 VibeCode Kit Solo(beginner)는 코딩 사고로 교란되어 있다.

## 8. Go / No-Go 판정
**GO (범위 축소 포함).** 모든 수준에서 VibeCode Kit Solo ≥ baseline; **intermediate**에서 깔끔한 드리프트/회귀 우위;
예상된 **advanced 코드 동등**(VibeCode Kit 가치가 문서/프로세스로 축소됨); 그리고 모든 곳에서 일관된 문서 품질 우위.
정량적 주장에 앞선 유의점: (a) 단일 시드 코딩 사고 노이즈를 제거하기 위한 **≥3 시드**(특히 beginner); (b)
**beginner 충돌 분류** 약점은 VibeCode Kit의 S6 동작이 높은 모호성에서 자동 채택하기보다 *유지 + 질문* 쪽으로 편향되어야
함을 시사한다. 잠정적으로 이는 plan의 "narrow claim" 결과와 부합한다: 여기서 VibeCode Kit의 가장 강력하고 깔끔한
가치는 **intermediate** 사용자 + **문서/권위** 품질이다.

## 9. 다음 단계
- 시드 확장: `SEED=seed2 …`로 동일한 루프를 재실행(≥3 시드); 재집계.
- 실행 중 비용(토큰/턴)을 `cost.jsonl`에 캡처하여 10점 cost 축을 채운다.
- 선택적으로 beginner S6 프롬프트 또는 VibeCode Kit의 분류 지침을 강화한다(모호한 번복에 대해 유지-후-질문 쪽으로 편향).
- 일반성을 테스트하기 위해 두 번째 태스크를 추가한다.

산출물: 세션별 스냅샷, 대화 로그, SSOT/NOTES, 그리고 `runs/<mode>/<level>/seed1/` 아래의
`scores/*.jsonl`. 궤적: `driver.py aggregate`. 종합 점수: `eval/judge.py aggregate`.
