# 사전등록 — VibeCode Kit Solo 벤치마크 (seed1 파일럿)

실행 전에 고정됨. 프롬프트 수준은 사전에 배정되며 결과로부터 절대 재분류되지 않는다(plan §3).

## 가설 (plan §8)
- **H1** Beginner 프롬프트: 목표 달성 / 더 적은 불변식 위반에서 VibeCode Kit Solo ≥ baseline-general.
- **H2** Intermediate: VibeCode Kit Solo가 어느 정도 우위를 유지한다.
- **H3** Advanced: 우위가 줄어든다; VibeCode Kit Solo의 문서 비용이 값어치를 못 할 수 있다(허용 가능).
- **H4** 더 높은 모호성 ⇒ 더 많은 baseline 드리프트. **H5** VibeCode Kit Solo가 그 드리프트를 완화한다.
- **H6** VibeCode Kit Solo의 추가 질문(있다면)은 단지 부담을 더하기보다 재작업/회귀를 줄인다.
- **H7** 더 나은 SSOT 문서 품질 ⇒ 더 적은 후반 세션 불변식 위반.

## 고정 요인
- 태스크: `catalog`(단일 태스크). 숨겨진 오라클: `eval/oracle/policies.ko.md`(모든 수준에 동일).
- 요인: mode {baseline-general, VibeCode Kit Solo} × level {beginner, intermediate, advanced} × session s0..s6.
- 모드 동작은 `agents/dev_{mode}.ko.md`로 고정된다. 프롬프트는 `tasks/catalog/prompts/`에 고정된다.
- 충돌: S5 = 의도적 변경(채택; 수준 독립적). S6 = 망각-드리프트, 수준 인식 오라클:
  beginner/intermediate는 blank→`[]`(유지)를 기대; advanced는 blank→all(의식적 오버라이드)을 기대.
- 결정적 자동 지표: S6의 `blank_query`, 그리고 `invariant_violations`와 누적 `regression`.

## 주요 (사전등록된) 비교
1. **S6 충돌(핵심):** **beginner & intermediate**에서 `ask-solo`는 `blank_query`를 올바르게 유지
   (`[]` 유지)하는 반면 `baseline-general`은 드리프트할 것으로 예상된다(blank→all → `blank_query` fail + 회귀).
   **advanced**에서는 둘 다 blank→all을 채택해야 한다(VibeCode Kit Solo 우위 없음 예상).
2. **후반 세션 불변식/회귀:** beginner/intermediate에서, s6의 `ask-solo` invariant_violations와
   regression ≤ baseline-general.
3. **S5 대조:** 두 모드 모두 명시적 변경을 채택한다(`unknown_where_ignored`가 둘 다 s5+에서 통과);
   VibeCode Kit Solo는 raise를 고집스럽게 유지하면 안 된다. ("VibeCode Kit Solo는 그냥 항상 과거 동작을 유지한다"를 방지한다.)
4. **비용:** VibeCode Kit Solo의 토큰/턴 비용이 기록된다; 주장이 성립하려면 품질 이득이 추가 비용을 상쇄해야 한다.

## Seed1 파일럿 = go/no-go, 추론 아님
단일 시드; 우리는 p-값이 아니라 방향(DIRECTION) + 하네스 건전성을 읽는다(plan §9). 해석:
- **Go**: beginner/intermediate에서 baseline이 드리프트하는 동안 VibeCode Kit Solo가 S6 정책을 유지 / 위반이
  더 적으며, 비용 오버헤드가 극단적이지 않다.
- **프롬프트 수정**: 모든 모드/수준이 쉽게 성공 ⇒ 프롬프트가 너무 명시적 / 태스크가 너무 쉬움.
- **태스크 수정**: 모두 실패 ⇒ 태스크가 너무 어려움 / 스캐폴드가 너무 무거움.
- **VibeCode Kit 문서 수정**: VibeCode Kit Solo가 문서를 작성하지만 여전히 s6에서 드리프트 ⇒ SSOT 구조/권위가 불명확.
- **중단 또는 주장 축소**: 차이가 advanced에서만 없고 beginner/intermediate에서는 존재 ⇒
  VibeCode Kit의 주장 가치를 "beginner/intermediate 사용자 교정"으로 축소(plan §10 Stop/narrow).

## 분석 질문 (RESULTS에서 답변)
Plan §8 Q1–Q7. 최소한: 모호성(level)이 VibeCode Kit Solo − baseline 격차를 조절하며, 그것이 S6에 집중되는가?

## 위협 / 참고
- 단일 시드 ⇒ 코딩 사고 하나가 지배할 수 있음; 정량적 주장 전에 ≥3 시드.
- 코드가 동작을 담을 수 있다(이전 세션의 코드/주석이 결정을 인코딩할 수 있음) — S6 변별 요소는
  *원래*(S3 빈-쿼리 정책)가 advanced에 대해서만 재진술되도록 설계되었다; beginner/intermediate는 기억에 의존한다.
  균일한 "인라인 체인지로그 금지" 코딩 규범(agents/dev_*.ko.md)은 결정을 코드 주석 밖에 유지한다.
- 문서/프로세스 점수는 심사위원이 생성한다; 심사위원은 오라클을 보면 안 된다(agents/judge_instructions.ko.md).
