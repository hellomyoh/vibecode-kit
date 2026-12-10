---
id: proc-tag
kind: procedure
owner: kit
summary: 태그 생성 — 명시적 지시 때만, 기존 PR 검증을 재사용, 대상 커밋과 버전 일치만 확인, 기존 태그 불변
load: on-demand
read_when: [태그 생성, 태그 메시지, GitHub Release, 변경 내역 확인]
related: [proc-git, proc-release]
owns: [proc.tag]
---
# 태그 생성

**명시적 태그 지시만 처리한다.** PR 생성·머지는 태그 지시가 아니다. 태그를 만들 때 PR에서 통과한 검증을 재사용하며 테스트를 다시 실행하지 않는다.

1. 최신 공유 브랜치와 태그를 fetch한다. 대상은 기본 `origin/<공유 브랜치>`이고, 지시에 커밋이 지정됐으면 그 커밋이다.
2. 대상 커밋의 버전 파일(`config.json`의 `version.files`)이 태그 번호와 같은지 확인한다. 버전은 머지할 때 이미 올라가 있다.
3. 같은 태그가 같은 커밋에 있으면 그대로 쓰고, 다른 커밋에 있으면 중단한다. **기존 태그를 옮기거나 덮어쓰지 않는다.**
4. 주석 태그를 만들어 push한다. 메시지는 버전과, 직전 태그 이후 머지된 PR 목록이다 (깃 머지 기록에서 만든다).

```sh
node vibecode-kit/kit/tools/tag.mjs vX.Y.Z            # 미리 보기 — 대상 커밋, 버전 확인, 태그 메시지
node vibecode-kit/kit/tools/tag.mjs vX.Y.Z --push     # 태그를 만들어 push
node vibecode-kit/kit/tools/tag.mjs vX.Y.Z --at <커밋> --push
```

## 변경 내역과 Release

* 변경 내역은 파일로 커밋하지 않는다. 필요할 때 `node vibecode-kit/kit/tools/changelog.mjs`가 머지 기록에서 태그별 PR 목록을 출력한다.
* **GitHub Release는 사용자가 지시할 때만** 만든다: 태그를 push한 뒤 `node vibecode-kit/kit/tools/changelog.mjs --release vX.Y.Z`.
  변경 내역만 싣는다. 실패해도 태그는 그대로 두고 같은 명령을 다시 실행한다.
  릴리스 브랜치가 있으면 **그 브랜치에 올라간 커밋의 태그에만** Release를 만든다 — 먼저 승격한다 ([릴리스 절차](release.md)).
* 릴리스 브랜치 반영과 배포는 [릴리스 절차](release.md).
