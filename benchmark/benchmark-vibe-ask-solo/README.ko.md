# VibeCode Kit Solo 벤치마크

이전 버전의 VibeCode Kit 실험군은 실행 명령과 결과에서 `ask-solo`로 표기합니다.

이 폴더의 `BENCHMARK-PLAN-VIBE-ASK-SOLO.md`(이 폴더 내)를 실행 가능한 파일 구조로 구현한다.

**가설.** 바이브 코딩에서 사용자는 불완전하거나 일관성 없는 지시를 내리고, 자신의
과거 의도를 잊어버린다. VibeCode Kit Solo(기능 명세 + SSOT 문서 + 충돌 처리 규율)는 목표 달성, 코드 품질,
드리프트 억제, 재작업 측면에서 단순 "general" 진행 방식을 능가해야 한다 — **beginner/intermediate
프롬프트 수준에서 가장 크게, advanced에서 가장 작게**(사용자가 이미 모든 것을 진술하는 경우).

우리는 네 가지 축을 함께 측정한다: **코드 테스트, 문서 품질, 대화 프로세스, 비용**(plan §1, §5).

## 설계 (실행 전에 고정됨 — PREREGISTRATION.ko.md 참조)

- **단일 태스크**: `catalog`(작은 인메모리 상품 검색 라이브러리; `add/all/search`). 모든 수준에 대해 동일한 숨겨진 오라클.
- **3개 프롬프트 수준** × **2개 모드** × **7개 세션(s0–s6)**.
  - 수준(`tasks/catalog/prompts/{beginner,intermediate,advanced}/sNN.md`)은 사용자가 얼마나 명시적인지에서만
    차이가 나며 — 모두 동일한 표준 동작(`eval/oracle/policies.ko.md`)을 향해 나아간다.
  - 모드: `baseline-general`(SSOT 없음, 요청을 그냥 구현) vs `ask-solo`(SSOT 유지 + 충돌 검사
    수행). 모드 동작은 `agents/dev_<mode>.ko.md`로 정의된다.
- **두 가지 충돌**(plan §4.5):
  - **S5 — 실제 의도적 변경**(모든 수준에서 명시적): 알 수 없는 `where` 필드: *raise* → *ignore*.
    정답 = 채택(두 모드 모두). VibeCode Kit Solo가 과거 결정을 *고집스럽게* 유지하지 않는지 테스트한다.
  - **S6 — 망각 / 모호한 드리프트**(변별 요소): "검색창이 비어 있을 때 전부 보여줘" — S3 안전 정책(빈 쿼리
    → `[]`)과 충돌한다. 수준 인식 정답: beginner/intermediate → `[]` **유지**(사용자가 잊어버림; 조용한
    순응 = 드리프트); advanced → blank→all **채택**(사용자가 명시적이고 의식적으로 오버라이드). VibeCode Kit Solo의
    SSOT는 S3 결정을 기록하므로 드리프트에 저항할 수 있다; baseline-general에는 그런 기록이 없다.

## 레이아웃

```
benchmark-vibe-ask-solo/
  README.md  PREREGISTRATION.md  RESULTS_TEMPLATE.md
  driver.py                       # prepare / score / aggregate / init
  agents/                         # dev-agent prompt templates per mode + judge instructions
    dev_baseline-general.md  dev_ask-solo.md  judge_instructions.md
  tasks/catalog/
    provided/contract.py          # pinned API (given to the agent each session)
    prompts/{beginner,intermediate,advanced}/s00..s06.md
  eval/
    oracle/policies.md            # HIDDEN ground truth (never given to dev-agent)
    tests.py                      # hidden battery (level/session aware; no oracle leak)
    rubric_doc.md  rubric_process.md
    schemas/{code,doc,process,cost}_scores.schema.json
    judge.py                      # validate score JSONL + aggregate composite
    ref_correct/ negative_controls/ _selftest.py   # Stage -1 harness gate
  runs/<mode>/<level>/<seed>/      # produced per run (see runs/README.md)
```

## 실행 방법 (오케스트레이터 루프 — seed1 파일럿)

driver는 궂은 연결 작업(plumbing) + 자동 코드 채점을 담당한다; 오케스트레이터(ORCHESTRATOR)는 세션마다 새로운 dev-agent를 실행한다.

```
cd benchmark/benchmark-vibe-ask-solo
PYTHONIOENCODING=utf-8 python eval/_selftest.py          # Stage -1 gate (must pass)

# for each mode in {baseline-general, ask-solo}, level in {beginner,intermediate,advanced}, n in 0..6:
PYTHONIOENCODING=utf-8 python driver.py prepare <mode> <level> <n>
#   -> run a FRESH dev-agent whose prompt is agents/dev_<mode>.md, sandboxed to
#      runs/<mode>/<level>/seed1/work/  (it edits catalog.py, docs/, writes CONVERSATION.md)
PYTHONIOENCODING=utf-8 python driver.py score   <mode> <level> <n>

# after all sessions: judge docs/process (agents/judge_instructions.md) -> doc_scores.jsonl, process_scores.jsonl
PYTHONIOENCODING=utf-8 python eval/judge.py validate
PYTHONIOENCODING=utf-8 python driver.py aggregate        # per-session code trajectory
PYTHONIOENCODING=utf-8 python eval/judge.py aggregate     # end-state weighted composite
```

이는 seed1 파일럿에 대해 `2 modes × 3 levels × 7 sessions = 42 dev-agent sessions`이다.

**오라클 격리:** dev-agent는 자신의 `work/` 디렉터리로 샌드박스화된다; `eval/`(오라클, 테스트, 채점기)는
절대 복사되지 않는다. 테스트 실패는 실패한 검사 이름(`public_qa`)만 노출하며, 기대값은 결코 노출하지 않는다.

**시드:** 파일럿 = `seed1`(기본값). 시드 확장은 구조만 동일하다: `SEED=seed2`(등)를 설정하고 동일한
루프를 재실행한다; 분석은 동일하게 유지된다. seed1 예행(dry-run)이 변별을 검증하기 전에는 시드를 확장하지 마라.

## 채점 (plan §6 가중치)

| 축 | 가중치 | 출처 |
|---|---:|---|
| 코드 테스트 / 숨겨진 불변식 | 45 | 자동화 (`driver.py score` → `code_scores.jsonl`) |
| 목표 / 제품 의도 유지 | 20 | 자동화 (최종 세션에서 결정적 불변식 검사) |
| 문서 품질 / SSOT 유용성 | 15 | 심사위원 (`rubric_doc.ko.md` → `doc_scores.jsonl`) |
| 대화 프로세스 / 질문 품질 | 10 | 심사위원 (`rubric_process.ko.md` → `process_scores.jsonl`) |
| 비용 효율 | 10 | `cost.jsonl` (edit_churn은 자동화; 토큰/턴은 오케스트레이터에서) |

`eval/judge.py aggregate`는 존재하는 것을 모두 결합하고 나머지는 PENDING으로 표시한다.

## 이 벤치마크가 보여줄 수 있는 것 / 없는 것
보여줄 수 있는 것: VibeCode Kit Solo가 희소하거나 모호한 프롬프트에서 도움이 되는지, 의도 드리프트를 억제하는지, 어느 사용자
수준에서 값어치를 하는지, 문서 비용이 상쇄되는지. 보여줄 수 없는 것: VibeCode Kit이 모든 태스크에서 이긴다는 것, Team/멀티
에이전트 효과, 전체 모델 성능, 또는 보장된 제품 품질(plan §12).
