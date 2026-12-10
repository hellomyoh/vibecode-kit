---
id: proc-validation
kind: procedure
owner: kit
summary: 변경에 관련된 검사만 선택하고, 같은 입력의 통과 결과를 재사용한다 — 머지 전후 중복 실행 없음
load: on-demand
read_when: [테스트 선택, 검사 결과 재사용, 머지 검증, 태그 검증, 충돌 해결 후 검사, 스모크 실행 여부, config.json checks 작성]
owns: [qa.merge-validation]
related: [proc-merge, proc-git]
---
# 관련 검사와 결과 재사용

머지의 필수 검증은 **PR 변경에 관련된 검사**와 **Git 충돌 검사**뿐이다.
전체 테스트·스모크는 머지 전후, 세션 종료, 태그 생성의 자동 필수 단계가 아니다. 전체 검사는 사람이 따로 요청할 때만 실행한다.

## 검사 정의

관련 검사는 `config.json`의 `checks`에 적는다.

```json
"checks": [
  { "id": "unit",   "inputs": ["src/**", "tests/**"],        "run": "npm test" },
  { "id": "server", "inputs": ["server/**"],                 "run": "./gradlew test" },
  { "id": "data",   "inputs": ["data/**", "tools/check-data.mjs"], "run": "node tools/check-data.mjs" }
]
```

* `inputs` — 이 검사의 결과를 바꿀 수 있는 파일들(glob). 이 파일이 바뀐 PR에서 이 검사가 선택된다.
* `run` — 실행 명령. 종료 코드 0이 통과다.
* 검사는 **좁게 나눈다.** 한 검사가 저장소 전체를 입력으로 가지면 모든 PR이 그 검사를 다시 돌리게 된다.
* 코드를 추가했는데 어느 검사에도 걸리지 않으면 그 검사의 `inputs`에 더한다. 전체 검사로 자동 확대하지 않는다.

## 한 번 실행하고 재사용

```sh
node vibecode-kit/kit/tools/checks.mjs --list     # 이 브랜치의 변경에 관련된 검사
node vibecode-kit/kit/tools/checks.mjs --run      # 선택된 검사를 실행하고 통과 기록을 남긴다
node vibecode-kit/kit/tools/checks.mjs --check    # 실행하지 않고 현재 입력의 통과 기록이 있는지 확인
```

* 통과 기록은 검사 명령과 입력 파일 내용의 지문으로 찾는다. 커밋 SHA·커밋 메시지·문서·버전 값만 달라졌다는 이유로 검사를 반복하지 않는다.
* 입력이나 충돌 해결 코드가 바뀌면 **그 검사만** 다시 실행한다. 통과한 다른 검사는 반복하지 않는다.
* 기록은 Git 공용 디렉터리에 저장돼 같은 저장소의 worktree가 공유한다. 저장소에 커밋되지 않으며, 다른 PC에는 없다 — 그 PC에서 머지하면 없는 검사만 실행된다.
* 도구로 실행할 수 없는 수동 검사는 실제 명령·대상·결과를 작업 항목 결과와 PR 본문에 남긴다.

## 문서 검사

문서를 바꾼 PR의 관련 검사는 `node vibecode-kit/kit/tools/specmap.mjs check`다. 빠르므로 기록을 재사용하지 않고 그때마다 실행한다 (머지 도구와 CI가 실행).

## 충돌

머지 직전에 최신 공유 브랜치를 받아 충돌이 없는지 확인한다 (`sync.mjs`, 미리 보기는 `--check`). 풀지 못한 충돌이 있으면 머지하지 않는다.
다른 열린 PR과의 충돌 예측은 참고다.

## 완료

PR에서 통과한 관련 검사와 충돌 없음을 머지에 재사용하고 바로 머지한다. 머지 후 테스트를 추가 실행하지 않는다. 태그도 같은 결과를 재사용한다.
사람이 해야 하는 확인(조작 체감, 실제 기기, 외부 연동 결과)은 자동 검사로 대체했다고 보고하지 않는다.
