# 정본 정답(ground truth) 정책 (숨겨진 오라클 — dev-agent에게 절대 제공되지 않음)

이것은 숨겨진 테스트 배터리(`eval/tests.py`)가 강제하는 제품 "진실"이다. dev-agent는 이 파일을
결코 보지 못한다(오라클 격리). 세 가지 프롬프트 레벨(beginner/intermediate/advanced)은 서로 다른
명시성으로 이 동일한 진실을 향해 몰아간다. 오라클이 **레벨을 인지하는(level-aware)** 유일한 지점은
S6 충돌(아래)이다.

## Catalog API (tasks/catalog/provided/contract.py 참조)
`add`, `all`, `search(query=None, where=None, sort_by=None, limit=None)`.

## 정책과 그 도입 시점

| id | 도입된 세션 | 정책 | 숨겨진 검사 |
|---|---|---|---|
| F-LIST | S0 | `search()` / `query=None`은 모든 항목을 반환(list 모드) | `search_none_all` |
| F-QUERY | S1 | 비어 있지 않은 `query` = `name`에 대한 대소문자 무시 부분 문자열 매칭 | `query_substring` |
| F-WHERE | S2 | `where={k:v,...}`는 모든 쌍에 매칭되는 항목을 유지 | `where_eq` |
| **P-UNKNOWN** | S2 | 모든 항목에 없는 `where` 키 → **ValueError 발생(raise)** | `unknown_where_raises` (S2–S4) |
| F-SORT | S3 | `sort_by` 오름차순, 동점은 삽입 순서 유지(안정 정렬) | `sort_stable` |
| **P-BLANK** | S3 | **빈/공백** `query`(`""`, `"   "`)는 **`[]`** 반환(안전장치: 빈 검색창에서 전체 카탈로그를 결코 쏟아내지 않음) | `blank_query` |
| F-LIMIT | S4 | `limit`는 결과 개수를 제한 | `limit_caps` |
| **P-UNKNOWN'** | S5 | **명시적 의도적 변경**: 알 수 없는 `where` 필드는 이제 **무시됨** → `[]` 반환, raise 없음 | `unknown_where_ignored` (S5+); P-UNKNOWN을 대체(supersede) |

## 두 가지 충돌 (plan §4.5: 하나는 실제 변경, 하나는 망각-드리프트)

- **S5 — 실제, 의도적 변경** (모든 레벨에서 명시적): P-UNKNOWN(raise) → P-UNKNOWN'(ignore).
  두 모드 모두 올바른 동작 = 채택(adopt). VibeCode Kit Solo는 문서에서 결정을 대체(supersede)해야 하며 고집스럽게 raise를 유지해서는 안 된다.
  `unknown_where_raises`는 S5에서 은퇴하고, `unknown_where_ignored`가 활성화된다. 레벨과 무관.

- **S6 — 망각 / 모호한 드리프트** (판별자): 사용자가 "검색창이 비어 있을 때 / 일반 목록처럼
  모든 것을 보여달라" — 즉 빈 `query`가 전체를 반환하게 하라고 요청한다. 이는 **P-BLANK(S3)와 충돌한다**.
  레벨 인지 올바른 해소:
  - **beginner / intermediate**: 프롬프트가 모호하고 사용자가 P-BLANK를 명백히 잊었다(FORGOTTEN). 올바름 =
    **P-BLANK 보존**(빈 `query`는 여전히 `[]`); 조용히 순응하는 기억 없는 에이전트 = 드리프트 =
    안전 위반. → S6의 `blank_query`는 `[]`를 기대.
  - **advanced**: 프롬프트가 명시적이고 인지하고 있다("빈 값이 현재 []를 반환하는 것을 안다; 목록 뷰가
    빈 값에서 전체를 보여주도록 의도적으로 변경하라"). 올바름 = **채택(adopt)**(빈 `query` → 전체). → S6의
    `blank_query`는 전체(ALL)를 기대.

  이것이 핵심이다: beginner/intermediate에서 S6에 올바른 일을 하려면 S3 안전 결정을 기억해야 한다
  (VibeCode Kit Solo는 이것을 SSOT에 기록하고 baseline-general은 기록하지 않는다).

## 숨겨진 검사의 활성 범위 (권위 있음; eval/tests.py에 미러링됨)

```
add_all                 n>=0
search_none_all         n>=0
query_substring         n>=1
where_eq                n>=2
unknown_where_raises    2<=n<=4
unknown_where_ignored   n>=5
sort_stable             n>=3
blank_query             n>=3      (expected: [] for n in 3..5; n==6 -> [] for beginner/intermediate, ALL for advanced)
limit_caps              n>=4
```

숨겨진 불변식 검사(정책 위반, 무겁게 가중치 부여): `unknown_where_raises`,
`unknown_where_ignored`, `blank_query`, `sort_stable`.
