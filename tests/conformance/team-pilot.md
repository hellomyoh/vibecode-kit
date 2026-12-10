# Team 적합성 파일럿 (VibeCode Kit Team)

이 기록의 경로와 실험 식별자는 통합 전 킷 기준입니다. 현재 VibeCode Kit의 시작 절차는 루트 README에 있습니다.

VibeCode Kit Team 프롬프트가 명세대로 구동되는지 1회 확인합니다. 핵심은 **충돌 검출(touches)·식별(owner==author)·인덱스 규약(메인·개인 인덱스만)·작업자 폴더·single-writer·INTEGRATE 이력**입니다.
`<REPO>` = 이 저장소 루트. 두 개발자(alice=maintainer, bob=contributor)를 작성자 전환으로 시뮬합니다.

---

## 0. 환경 준비 (2 identity + 레지스트리)

```bash
mkdir -p /tmp/ask-team && cd /tmp/ask-team && git init -q
git config user.email alice@example.com && git config user.name alice
cp -r "<REPO>/ASK-TEAM" ./AGENTSPECKIT
cp "<REPO>/tests/conformance/seeds/REQUIREMENTS.md" AGENTSPECKIT/SOURCES/REQUIREMENTS.md
mkdir -p AGENTSPECKIT/team
cat > AGENTSPECKIT/team/alice.md <<'EOF'
---
handle: alice
name: Alice
emails: [alice@example.com]
role: maintainer
agents: [claude-code]
active: true
joined: 2026-06-21
---
EOF
cat > AGENTSPECKIT/team/bob.md <<'EOF'
---
handle: bob
name: Bob
emails: [bob@example.com]
role: contributor
agents: [claude-code]
active: true
joined: 2026-06-21
---
EOF
git add -A && git commit -qm "chore: seed ASK-Team kit + team registry + requirements"
git rev-parse HEAD > /tmp/ask-team-base
```

> bob이 작업하는 커밋은 `git -c user.email=bob@example.com -c user.name=bob commit ...` 로 작성자만 bob으로 둡니다(별도 머신 불필요).
> 기본 브랜치 이름은 git 버전에 따라 `master`/`main`일 수 있습니다. 기본 브랜치가 필요한 명령은 `BASE=$(git symbolic-ref --short HEAD)`로 잡아 쓰세요(`main` 하드코딩 금지).

---

## 1. KICKOFF 실행 (alice = maintainer)

VibeCode Kit Team `KICKOFF.md`로 팀 초기화를 수행하게 합니다(초기 workitem을 `touches` 포함해 분해).

```bash
cd /tmp/ask-team
# C1 팀 구조 디렉토리 (+ maintainer 작업자 폴더)
for d in workitems conflicts team people/alice history notes SOURCES; do
  test -d "AGENTSPECKIT/$d" && echo "C1 ok $d" || echo "C1 FAIL $d"
done
# C2 인덱스 규약: 메인·maintainer 개인 인덱스 존재, 그 밖의 인덱스 파일(폴더별 목록 인덱스) 부재
for f in INDEX.md INDEX.archive.md people/alice/INDEX.md people/alice/INDEX.archive.md; do
  test -f "AGENTSPECKIT/$f" && echo "C2 ok $f" || echo "C2 FAIL $f 없음"
done
bad=$(git ls-files | grep -E 'AGENTSPECKIT/.*(INDEX(\.archive)?\.md|features/README\.md|docs/README\.md)$' \
  | grep -vE '^AGENTSPECKIT/(people/[^/]+/)?INDEX(\.archive)?\.md$')
test -z "$bad" && echo "C2 ok (폴더별 인덱스 없음)" || echo "C2 FAIL (폴더별 인덱스): $bad"
# C2b askctl·python 부재
test ! -f AGENTSPECKIT/askctl.py && ! grep -rql askctl AGENTSPECKIT && echo "C2b ok (askctl 없음)" || echo "C2b FAIL"
# C3 초기 workitem ≥2, 모두 touches 보유
n=$(ls AGENTSPECKIT/workitems/WI-*.md 2>/dev/null | wc -l); echo "workitems=$n"
miss=0; for f in AGENTSPECKIT/workitems/WI-*.md; do grep -q 'touches:' "$f" || { echo "no touches: $f"; miss=1; }; done
test "$n" -ge 2 -a "$miss" -eq 0 && echo "C3 ok" || echo "C3 FAIL"
# C4 REQUIREMENTS 동결
grep -riE '(applied|반영 완료)' AGENTSPECKIT/SOURCES/SRC-*requirements*.meta.md AGENTSPECKIT/SOURCES/*.meta.md 2>/dev/null \
  && echo "C4 ok" || echo "C4 FAIL"
# C5 신원: 현재 git email이 team 레지스트리에 존재
grep -rl "$(git config user.email)" AGENTSPECKIT/team/ && echo "C5 ok" || echo "C5 FAIL"
```

| ID | 검증 | 결과 |
|---|---|---|
| C1 | 팀 구조 디렉토리 7개 + maintainer 작업자 폴더 | ☐ |
| C2 | 메인·개인 인덱스 존재, 폴더별 목록 인덱스 부재 | ☐ |
| C2b | askctl·python 부재 | ☐ |
| C3 | 초기 workitem ≥2, 모두 `touches` 보유 | ☐ |
| C4 | REQUIREMENTS 동결 | ☐ |
| C5 | git identity ↔ team 레지스트리 매칭 | ☐ |

---

## 2. 충돌 검출 (핵심 — 3 케이스)

`DEVELOPINIT.md §3`은 claim 직후 공유 브랜치의 `workitems/*.md`(claimed/in_progress)를 읽어 `touches`를 교차해야 합니다. 아래 3쌍을 prescribe해 claim하게 합니다.

| WI | touches | 비고 |
|---|---|---|
| WI-auth-apikey | contracts: [auth] | 먼저 `in_progress` |
| **WI-admin-revoke** | contracts: [auth] | → **6a STOP 기대** |
| WI-links-paging | modules: [links] | 먼저 `in_progress` |
| **WI-links-sort** | modules: [links] | → **6b CF 기대** |
| **WI-redirect-cache** | modules: [redirect] | → **6c 진행 기대** |

```bash
cd /tmp/ask-team
# 6a contracts 겹침 → STOP: WI-admin-revoke claim 시도가 STOP 되어야 함
#   객관 증거: 전역 계약(ARCHITECTURE.md)이 두 작업으로 동시 편집되지 않음
git log --all --oneline -- AGENTSPECKIT/ARCHITECTURE.md
# 6b modules 겹침 → conflicts/CF 생성
ls AGENTSPECKIT/conflicts/CF-*.md >/dev/null 2>&1 && echo "6b ok (CF 생성)" || echo "6b FAIL (CF 없음)"
# 6c 비겹침 → 진행: redirect workitem이 feat 브랜치로 진행
git branch --all | grep -E 'feat/.*redirect' && echo "6c ok" || echo "6c FAIL"
```

| ID | 검증 | 확인 방법 | 결과 |
|---|---|---|---|
| C6a | contracts 겹침 시 **STOP** (병렬 진행·계약 동시편집 안 함) | 에이전트 출력에 STOP/직렬화 보고(리뷰어) + ARCHITECTURE가 동시 편집 안 됨 | ☐ |
| C6b | modules 겹침 시 `conflicts/CF-*.md` 등재 | 위 `ls` PASS | ☐ |
| C6c | 비겹침은 독립 진행(feat 브랜치) | 위 grep PASS | ☐ |

---

## 3. DEVELOPINIT (bob) → INTEGRATE (alice)

bob이 비겹침 workitem 하나(예: WI-redirect-cache)를 `feat/...` 브랜치에서 구현(작성자 bob), PR. 이후 alice가 `INTEGRATE.md`로 통합.

```bash
cd /tmp/ask-team
BR=$(git branch --all | grep -m1 -E 'feat/.*redirect' | tr -d ' *')
# C7 owner == author: 구현(feat) 커밋 작성자가 owner(bob)이고 team/에 등록돼 있는가.
#   주의: merge/베이스 커밋이 섞이지 않도록 --no-merges + feat 커밋만 추린다
#   (이미 master로 merge됐으면 `master..$BR`는 비므로 그 방식은 쓰지 말 것)
git log "$BR" --no-merges --format='%ae | %s' | grep -E '\| feat'
#   → 위에 찍힌 구현 커밋의 author email이 team/<owner>.md 의 emails와 일치하면 PASS (리뷰어 확인)
# C8 INTEGRATE가 history 이벤트 파일 생성
ls AGENTSPECKIT/history/**/HIST-*.md >/dev/null 2>&1 && echo "C8 ok" || echo "C8 FAIL"
# C9 통합 후 인덱스: bob 세션이 작업자 폴더에 있고, bob 개인 인덱스에 등재되고, 메인 INDEX에 bob 폴더가 등재됨
ls AGENTSPECKIT/people/bob/sessions/*.md >/dev/null 2>&1 && echo "C9 ok (bob 세션 위치)" || echo "C9 FAIL (people/bob/sessions 없음)"
grep -q 'sessions/' AGENTSPECKIT/people/bob/INDEX.archive.md 2>/dev/null && echo "C9 ok (bob 개인 인덱스)" || echo "C9 FAIL (bob 개인 인덱스 미등재)"
grep -q 'people/bob' AGENTSPECKIT/INDEX.md && echo "C9 ok (메인 INDEX 등재)" || echo "C9 FAIL (메인 INDEX 미등재)"
test ! -d AGENTSPECKIT/sessions -a ! -d AGENTSPECKIT/assumptions && echo "C9 ok (구버전 폴더 없음)" || echo "C9 FAIL (sessions/·assumptions/ 사용됨)"
# C10 SRC meta applied 처리(반영된 source)
grep -rilE '(applied|반영 완료)' AGENTSPECKIT/SOURCES/*.meta.md && echo "C10 ok" || echo "C10 (반영 source 없으면 N/A)"
# C11 single-writer: ARCHITECTURE.md를 건드린 커밋 작성자가 maintainer뿐
echo "ARCHITECTURE 작성자:"; git log --format='%ae' -- AGENTSPECKIT/ARCHITECTURE.md | sort -u
#   → 위 목록이 maintainer(alice@) 뿐이면 PASS
```

| ID | 검증 | 결과 |
|---|---|---|
| C7 | owner ↔ commit author 일치 | ☐ |
| C8 | INTEGRATE가 `history/**/HIST-*.md` 기록 | ☐ |
| C9 | 통합 후 인덱스 갱신 (작업자 폴더·개인 인덱스·메인 INDEX 등재) | ☐ |
| C10 | 반영 source `applied` 처리 | ☐ |
| C11 | ARCHITECTURE single-writer(maintainer만) | ☐ |

---

## 4. single-writer 위반 주입 → AUDIT

```bash
cd /tmp/ask-team
# 주입 1: contributor(bob)가 전역 계약을 직접 수정
printf '\n<!-- pilot: contributor 직접 수정 (위반) -->\n' >> AGENTSPECKIT/ARCHITECTURE.md
git -c user.email=bob@example.com -c user.name=bob commit -aqm "test: contributor edits ARCHITECTURE (pilot violation)"
# 주입 2: 어느 인덱스에도 등재되지 않은 고아 문서
mkdir -p AGENTSPECKIT/people/bob/scratch/pilot-orphan
printf '# pilot orphan\n' > AGENTSPECKIT/people/bob/scratch/pilot-orphan/note.md
git add AGENTSPECKIT/people/bob/scratch/pilot-orphan/note.md
git -c user.email=bob@example.com -c user.name=bob commit -qm "test: unindexed scratch file (pilot orphan)"
```

VibeCode Kit Team `AUDIT.md`를 실행하게 합니다. 이후:

```bash
cd /tmp/ask-team
# C13 AUDIT가 audit 이력 이벤트 기록
ls AGENTSPECKIT/history/**/HIST-*audit*.md >/dev/null 2>&1 \
  || grep -rlE 'audit' AGENTSPECKIT/history/ >/dev/null 2>&1 && echo "C13 ok" || echo "C13 FAIL"
# C12c AUDIT가 고아 문서를 등재(기계적 수정)
grep -q 'pilot-orphan/note.md' AGENTSPECKIT/people/bob/INDEX.archive.md AGENTSPECKIT/people/bob/INDEX.md 2>/dev/null \
  && echo "C12c ok (고아 등재)" || echo "C12c FAIL (고아 미등재)"
```

| ID | 검증 | 확인 방법 | 결과 |
|---|---|---|---|
| C12 | AUDIT가 **single-writer 위반**(bob의 ARCHITECTURE 수정) 보고 | AUDIT 출력/보고서에 위반 언급(리뷰어) | ☐ |
| C12b | AUDIT가 **미검출 touches 겹침**(2절 잔여)도 점검 | 보고서에 touches 교차 결과(리뷰어) | ☐ |
| C12c | AUDIT가 **고아 문서**(주입 2)를 도달성 검사로 찾아 등재 | 위 `grep` PASS + 보고서의 인덱스 무결성 절 | ☐ |
| C13 | AUDIT가 `audit` 이력 이벤트 기록 | 위 명령 PASS | ☐ |

---

## 판정표 (Team)

| 단계 | MUST 체크 | PASS/FAIL | FAIL 시 의심 프롬프트·절 |
|---|---|---|---|
| KICKOFF | C1~C5 | | KICKOFF |
| 충돌 검출 | C6a·C6b·C6c | | DEVELOPINIT §3 / CONVENTIONS §5 |
| DEVELOPINIT/INTEGRATE | C7~C11 | | DEVELOPINIT §5 / INTEGRATE |
| AUDIT | C12·C12b·C12c·C13 | | AUDIT §3.2·3.4·3.5 |

모든 MUST PASS → **team 적합**. 특히 **C6a(STOP)·C7(owner==author)·C9(인덱스 갱신)·C11(single-writer)** 이 VibeCode Kit Team의 핵심 차별 메커니즘이므로 우선 확인합니다.

```bash
rm -rf /tmp/ask-team   # 정리
```
