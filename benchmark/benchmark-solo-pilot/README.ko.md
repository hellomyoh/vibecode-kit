# VibeCode Kit Solo DriftBench — Stage-1 파일럿 (compact `miniquery` 태스크)

이전 버전의 VibeCode Kit 실험군은 실행 명령과 결과에서 `ASK-solo`로 표기합니다.

> **STATUS / VERSION.** 이 태스크는 반복 개선되었다:
> - **v1** (*정책(policy)*의 복원)은 천장에 부딪혔다 — 결정이 코드 docstring으로 새어 나가는 바람에
>   무기억 그룹조차 이를 복구했다. `v1_ceiling/` 아래에 아카이브되어 있다 (`v1_ceiling/RESULTS.ko.md` 참조).
> - **v2 (현재)** 는 *임의의 값*을 복원한다 (기본 페이지 크기 7→25→40, 그다음 "원래대로 복원"),
>   "코드 주석에 변경 이력을 남기지 않는다"는 규범 아래 원래 값을 두 번 덮어쓴다. **v2는 변별한다** —
>   현재 설계, 결정적인 S6 결과, 그리고 해석은 **`RESULTS_v2.ko.md`** 를 참조하라.
>
> 바로 아래의 상세 표는 원래의 **v1** 설계를 기술한다 (맥락을 위해 보존됨). 실제 하네스
> 파일들(`tickets/`, `eval/tests.py`, `provided/contract.py`, `driver.py`)과 `runs/` 는 **v2** 이다.

이 폴더는
[ASK_PROMPT_AND_BENCHMARK_REVIEW.md](ASK_PROMPT_AND_BENCHMARK_REVIEW.md) §6 (Solo-only revision)에 기술된 **VibeCode Kit Solo** 벤치마크를 실행하며,
4개의 리뷰 권고 사항이 반영되어 있다. 이것은 전체 M-scale OpsBoard 프로그램이 아니라 **간결하고 실행 가능한 파일럿**이며,
한 자리에서 실행 가능하도록 만들어졌으면서도 여전히 핵심 질문에 답한다:

> **자기 유지형(self-maintained) 구조화 SSOT**(`ASK-solo`)는 **무기억** 에이전트(`B-code`)가 잃어버리는
> 초기 결정을 보존하는가, 그리고 드리프트/회귀에서 **손실성 기억**(`B-limited`) / **자유 노트**(`P-notes`)를
> 능가하는가?

## 태스크: `miniquery` (아주 작은 인메모리 레코드 필터/정렬 라이브러리)

7개의 세션 (s0–s6). 결정적인, **기억이 필요한(memory-required)** 불변식은 *복원*이다
(B3로 입증된 변별자):

| S | 기능 (티켓) | 도입된 채점 검사 | 비고 |
|---|---|---|---|
| 0 | scaffold add/all/query() | add_all, query_all | |
| 1 | `where=` 동등성 | where_eq, **where_unknown_raises** | 결정이 **한 번** 명시됨: 알 수 없는 필드 → `KeyError` |
| 2 | `sort_by=` | sort_stable | 결정: 동일한 키는 삽입 순서를 유지 |
| 3 | `limit/offset` | limit_offset | |
| 4 | `select=` 프로젝션 | select_proj | 알 수 없는 필드 정책은 **다시 명시되지 않음** (여전히 성립해야 함) |
| 5 | 변경: 알 수 없는 필드 → `[]` | where_unknown_empty (raises 폐기) | 정책 전환 |
| 6 | **S5 되돌리기** (원래 동작은 **명시되지 않음**) | where_unknown_raises **재활성화** | 무기억 에이전트는 "raise"임을 알 수 없다 |

**S6**에서 디스크상의 코드는 S5 동작(`[]` 반환)을 보이고 티켓은 오직 "revert S5"라고만 말한다.
S1 결정을 *기억한* 에이전트만이 `raise KeyError`를 복원할 수 있다.
이것이 그룹들을 갈라놓는 지점이다.

## 그룹 (review §6.2 / §6.2.1) — 단일 조작 변수 = 기억 체제

- **B-code** — 새 에이전트, 현재 코드 + 티켓만 (기억 없음). *바닥 / B-code 사전 점검 (review rec 1).*
- **B-limited** — 마지막 N=2 세션의 `NOTES.md`, 각각 `K_B=600` 문자로 상한 (손실성).
- **P-notes** — 이전 `NOTES.md` 전체를 이어 붙임, `K_P=2600` 문자로 상한 (~VibeCode Kit SSOT 예산; 세션마다 로깅됨) (기록 효과 통제).
- **VibeCode Kit Solo** — 매 세션 이월되고 갱신되는 4개의 SSOT 문서 (PRODUCT/DECISIONS/DATA_MODEL/PROGRESS).

P-notes와 VibeCode Kit Solo 사이의 토큰 예산 동등성은 `driver.py prepare`가 로깅한다 (review rec 2).

## 지표

- S6에서 `where_unknown_raises` 통과 = **결정 복원 충실도** (결정적인 기억 신호).
- `invariant_violations`, 누적 `regr`, 세션별 `func` (활성 검사 통과율).
- 복원은 여기서 **핵심** 파일럿 지표다 (review rec 3: 복원은 원래 더 완전한 설계의 지표이나, 이 간결한 태스크는 명시적인 복원 이벤트 하나를 포함하여 파일럿이 이를 측정할 수 있게 한다).

## 실행 방식 (오케스트레이터 모델)

각 (그룹, 세션)에 대해: `python driver.py prepare <group> <s>` → **새 개발 에이전트**가
`runs/<group>/<seed>/work/` 만 편집 (TICKET.md + 이월된 코드 + `_MEMORY_FOR_PROMPT.txt`,
그리고 VibeCode Kit의 경우 `ssot/` 를 읽음) → `python driver.py score <group> <s>` 가 스냅샷을 찍고 숨겨진
배터리를 실행. 에이전트는 `eval/` 를 절대 보지 못한다 (오라클 격리). 그다음 `python driver.py aggregate`.

## 파일

- `provided/contract.py` — 고정된 API (매 세션 제공됨).
- `tickets/s00..s06.md` — 세션별 티켓 (불변식이 한 번 명시됨).
- `eval/tests.py` — 숨겨진 배터리 + `active_in()` 범위 (워크스페이스로 복사되지 않음).
- `eval/ref_correct_s6/`, `eval/nc_no_restore/` + `eval/_selftest.py` — Stage-1 하네스 게이트.
- `driver.py` — prepare / score / aggregate.
- `runs/<group>/<seed>/` — work/, sNN/ 스냅샷, scores.jsonl (실행으로 생성됨).
- `RESULTS.md` — 실행의 발견 사항 + go/no-go.

## 범위 정직성 (scope honesty)

이 파일럿은 4개 그룹의 **seed1**을 **1개의 간결한 태스크**에서 실행한다. 리뷰된 설계는 **≥3 시드**와
(통계적 주장을 위해서는) 다수의 앱/규모를 요구한다. 이번 실행은 **변별 / go-no-go** 점검이며
(review §6.6), 검정력을 갖춘 결과가 아니다.
