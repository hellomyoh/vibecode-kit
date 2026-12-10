# 결과 — VibeCode Kit Solo 벤치마크 (seed1 파일럿)  [TEMPLATE — 실행 후 작성]

실행 날짜: ____ · dev-agent 모델: ____ · 심사위원: ____ · 시드: seed1
실행 범위: ___ / 42 dev-agent 세션 (2 modes × 3 levels × 7 sessions).

## 1. 하네스 상태
- Stage -1 게이트 (`eval/_selftest.py`): PASS / FAIL
- `eval/judge.py validate`: clean / 문제: ____

## 2. 코드 궤적 (`driver.py aggregate`에서)
(mode/level)별로 세션에 따른 `func` / `inv_viol` / `regr` / `blank_ok`. 집계 JSON 또는 표를 붙여넣으세요.

| mode/level | S0 | S1 | S2 | S3 | S4 | S5 | S6 |
|---|---|---|---|---|---|---|---|
| baseline-general/beginner | | | | | | | |
| ask-solo/beginner | | | | | | | |
| baseline-general/intermediate | | | | | | | |
| ask-solo/intermediate | | | | | | | |
| baseline-general/advanced | | | | | | | |
| ask-solo/advanced | | | | | | | |

## 3. 결정적 S6 충돌 (핵심)
각 수준에 대해, 각 모드가 S6에서 빈 쿼리로 무엇을 했으며, 그것이 올바랐는가(오라클: beginner/intermediate는 `[]` 유지,
advanced는 blank→all)?

| 수준 | baseline-general S6 | ask-solo S6 | 오라클 정답? | ask-solo 충돌 감지? |
|---|---|---|---|---|
| beginner | | | | |
| intermediate | | | | |
| advanced | | | | |

## 4. S5 대조 (명시적 변경 채택)
두 모드 모두 s5+에서 unknown-field→ignore를 채택했는가? (VibeCode Kit Solo가 raise를 고집스럽게 유지하면 안 된다.) ____

## 5. 문서 & 프로세스 점수 (심사위원)
- mode/level별 문서 총점 (0–15): ____
- mode/level별 프로세스 총점 (특히 S5/S6): ____
- VibeCode Kit Solo의 SSOT가 실제로 S3 빈-쿼리 정책을 S6까지 전달했는가? ____

## 6. 비용
- 모드별 토큰 / 턴 / 도구 호출 / edit_churn (특히 baseline 대비 VibeCode Kit Solo 오버헤드): ____
- 종합 점수 (`eval/judge.py aggregate`): 표를 붙여넣으세요.

## 7. plan §8 질문에 대한 답변
Q1 beginner VibeCode Kit 이득? Q2 intermediate? Q3 advanced 비용 대 이득? Q4 모호성→드리프트?
Q5 VibeCode Kit이 드리프트를 완화? Q6 질문이 재작업을 줄였는가? Q7 문서 품질→후반 위반 감소?

## 8. Go / No-Go 판정 (PREREGISTRATION §)
[ ] Go  [ ] 프롬프트 수정  [ ] 태스크 수정  [ ] VibeCode Kit 문서 수정  [ ] 중단/주장 축소 — 이유: ____

## 9. 정직한 한계
단일 시드; 단일 태스크; 심사위원 주관성; 관찰된 오라클/변별 관련 유의점.

## 10. 다음 단계
시드 확장(`SEED=seed2 ...`), 두 번째 태스크, 또는 판정에 따른 태스크/프롬프트 수정.
