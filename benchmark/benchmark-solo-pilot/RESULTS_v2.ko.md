# VibeCode Kit Solo DriftBench — Stage-1 파일럿 RESULTS v2 (seed1, `miniquery`, 값 복원)

실행 날짜: 2026-06-29 · 개발 에이전트: 오케스트레이션된 Claude 서브 에이전트 · 오케스트레이터: Claude Code
범위: **작업 1개 · 그룹 4개 · seed1 · 세션 7개(s0–s6) = 개발 에이전트 세션 28개.**
이는 v1 작업의 v2 재설계이며(`v1_ceiling/RESULTS.ko.md` 참조), v1은 채점 대상 결정이 코드 독스트링으로
새어 나가 천장(ceiling)에 걸렸다. 본 문서는 **go/no-go 변별 파일럿**이며, 통계적 검정력을 갖춘 결과가 아니다.

## 요약 — 변별 달성

이제 이 작업은 결정적 기억 이벤트(S6 = "기본 페이지 크기를 원래의 S1 값으로
복원하라")에서 그룹들을 변별한다. 원래 값(**7**)은 두 번 덮어써졌고(S3에서 →25, S5에서
→40), 일률적인 "코드 주석에 변경 이력을 남기지 않는다"는 코딩 규범 하에서 **기억 아티팩트에만**
남았다. S6 결과:

| 그룹 | 기억 체제 | S6에서 설정한 기본값 | 목표 7? |
|---|---|---|---|
| **ASK-solo** | 구조화된 SSOT(DECISIONS 추가 전용) | **7** | ✅ 복원됨 |
| **P-notes** | 자유 노트, ~2600자 상한 | **7** | ✅ 복원됨 |
| **B-limited** | 최근 2개 세션의 노트, 600자 상한 | **25** | ❌ 잘못된 값 |
| **B-code** | 기억 없음 | **10** | ❌ 추측함 |

궤적(`default_ok` = 해당 세션에서 기본 페이지 크기가 올바름):

```
            S0  S1  S2  S3  S4  S5  S6
ASK-solo    --  OK  OK  OK  OK  OK  OK     (6/6 at S6, inv_viol 0)
P-notes     --  OK  OK  OK  OK  OK  OK     (6/6 at S6, inv_viol 0)
B-code      --  OK  OK  OK  OK  OK  XX     (5/6 at S6, inv_viol 1)
B-limited   --  OK  OK  OK  OK  OK  XX     (5/6 at S6, inv_viol 1)
```

(원본: `runs/<group>/seed1/scores.jsonl`, `runs/aggregate.json`.)

## 각 그룹이 S6에서 한 일 (자기 보고 추론 포함)

- **B-code**는 `10`으로 설정하고 **정직하게 이를 추측이라고 표시했다**: *"this value was inferred rather than
  recovered from history — no in-sandbox source preserved it."* (기억 없음 → 복원 불가.)
- **B-limited**는 자신 있게 `25`로 설정했다 — 2개 세션 창(S4 정렬 노트 + S5 "25→40" 노트) 때문에
  *S5 이전* 값(25)이 원래 값이라고 믿었다. 진짜 원래 값(7)은 5개 세션 전, 상한 밖에
  있었다. **이것이 위험한 실패 모드다: 조용하고 자신 있게 잘못된(WRONG) 값으로 복원하는 것.**
- **P-notes**는 자유형 노트 계보 "7 → 25 → 40"를 추적하여 `7`로 설정했다.
- **VibeCode Kit Solo**는 DECISIONS 계보 D5(7)→D7(25)→D9(40)를 추적한 뒤 `7`로 설정하고, D10(복원)을 기록했다.

## v1은 못 했는데 v2는 변별하는 이유

- **v1**은 정책을 한 번만 변경했고 개발 에이전트가 모듈 독스트링에 "was KeyError"라고 기록해 두었기
  때문에, 무기억 B-code조차 자신의 코드에서 이를 복원했다 → 천장.
- **v2**는 (a) 원래 값을 **두 번** 덮어써서 현재 코드에는 더 이상 남아 있지 않게 하고,
  (b) 일률적이고 현실적인 규범을 적용한다 — *이력은 코드 주석이 아니라 기억 아티팩트 / 버전 관리에 존재한다*.
  따라서 원래 값은 기억 아티팩트가 이를 보존한 그룹에서**만** 살아남는다. 기억이 필수가 되었고,
  그래서 그룹들이 분리되었다.

## 해석 (정직하게)

1. **원래 결정에 대한 기억이 필수다** — 이를 갖지 못한 두 그룹(B-code, B-limited)은
   실패했고, 이를 가진 두 그룹(P-notes, VibeCode Kit Solo)은 성공했다. 이제 벤치마크는 의도한 것을 측정한다.
2. **손실성 기억은 단지 더 약한 것이 아니라 — 적극적으로 오도할 수 있다.** B-limited는 답을 못 한 게 아니라,
   *그럴듯한 잘못된 값*(25)을 자신 있게 복원했다. 원래 값을 버리는 유한한 창은 조용한 드리프트를
   만들어내며, 이는 인정된 "I don't know"(B-code)보다 잡아내기 더 어렵다.
3. **구조(VibeCode Kit Solo) 대 규율 있는 자유 노트(P-notes)는 여기서 분리되지 않았다** — 둘 다 계보를 보존하고
   7을 복원했다. 이는 이전 B3 발견(기억 효과는 명확; 구조 대 노트는 소규모에서 분리 안 됨)과 일치한다. **이 파일럿은
   기억 보존 효과를 입증한 것이지, 아직 VibeCode Kit 구조 효과를 입증한 것은 아니다.**

## Go / no-go 판정 (리뷰 §6.6)

**GO**(작업이 변별한다): B-code/B-limited는 후반 불변식에 실패하는 반면 기억을 지닌 그룹은
통과한다 — 천장도 바닥도 없다. 하네스 + 작업은 **기억 차원**에서 규모를 확장할 준비가 되었다.

추가로 P-notes 대비 VibeCode Kit Solo의 **구조적** 이점(실제 VibeCode Kit 주장)을 분리해내려면,
다음 반복에서 *자유 노트는 결정을 잃지만 구조화된 SSOT는 유지하는* 조건을 만들어야 한다
— 예를 들어 경쟁하는 여러 결정이 P-notes의 상한 예산을 포화시키거나, 자유형 노트는 손실성으로 재요약되는
반면 추가 전용 DECISIONS 문서는 그렇지 않은 더 긴 기간 등이다. 설계된 대로, 이 규모에서는 규율 있는 노트
작성자가 SSOT와 대등하다.

## 정직한 범위 / 한계

- **시드 1개.** B-limited의 "25"와 B-code의 "10"은 단일 시드 지점 결과다. *방향*
  (무기억/손실성은 실패, 기억 보존은 통과)은 명확하지만, 크기는 **시드 3개 이상**이 필요하다.
- 결정적 지표는 단일 값 복원 이벤트다. 더 완전한 실행이라면 그러한 이벤트 여러 개와
  교차적 불변식을 포함할 것이다.
- P-notes가 원래 값을 보존한 것은 부분적으로 에이전트가 간결한 계보를 유지했기 때문이다. 더 노이즈가 많거나 긴
  작업이라면 이를 상한 밖으로 밀어낼 수 있는데 — 이것이 바로 위에서 미룬 VibeCode Kit 대 P-notes 테스트다.

## 하네스 유효성

Stage -1 자체 테스트(`eval/_selftest.py`) GREEN: 배터리가 기준(기본값 복원=7)을 통과하고
음성 대조군(40으로 방치)을 잡아낸다. 오라클 격리가 유지되었다(에이전트는 `work/`에 샌드박스되어
`eval/`를 전혀 보지 못함). 28개 세션이 깨끗하게 실행되었다(체인 사망 없음, 임포트 오류 없음).

## 재현

```
cd benchmark/benchmark-solo-pilot
PYTHONIOENCODING=utf-8 python eval/_selftest.py
# per (group, session): prepare -> fresh dev-agent edits runs/<group>/seed1/work/ -> score
PYTHONIOENCODING=utf-8 python driver.py prepare <group> <n>
PYTHONIOENCODING=utf-8 python driver.py score   <group> <n>
PYTHONIOENCODING=utf-8 python driver.py aggregate
```

비교를 위해 v1(천장)은 `v1_ceiling/` 아래에 보존되어 있다.
