# 이 저장소에 넣어 둔 스킬

이 앱 작업(화면 디자인·앱 문구)에서 Claude Code가 쓰는 스킬. 저장소에 있으므로 맥에서도 클라우드에서도 이 저장소를 열면 쓰인다.
같은 이름의 스킬이 맥의 `~/.claude/skills`에 있으면 맥에서는 그쪽(개인 스킬)이 먼저 쓰인다.

## 역할 나누기 (겹치지 않게)

| 스킬 | 언제 | 하지 않는 것 |
| --- | --- | --- |
| `impeccable` | 이미 있는 화면 고치기. `critique`(비평) → `distill`·`quieter`(상자·색 줄이기) → `polish`(마감) → `audit`(접근성·폰 화면) | — |
| `frontend-design` | 완전히 새 화면을 처음 만들 때만 | 이미 있는 화면의 모양을 새로 정하지 않는다(그건 impeccable) |
| `humanizer` | 앱 안 한국어 문구(카드 글·안내·버튼) 다듬기 | 사실·고유 표현 바꾸기. 변경률 30% 넘으면 표시, 50% 넘으면 멈추고 묻는다 |

방향을 정하는 스킬은 한 화면에 하나만 쓴다. 이미 있는 화면은 impeccable, 새 화면은 frontend-design.
문구는 원문의 의도와 고유한 표현을 살린다. humanizer가 "일반적인 말"로 바꾸려 하면 원문을 따른다.

## 출처·라이선스

| 스킬 | 출처 (커밋) | 라이선스 | 손댄 것 |
| --- | --- | --- | --- |
| `frontend-design` | github.com/anthropics/skills `skills/frontend-design` (c82f95b, 2026-12-04) | 폴더의 LICENSE.txt | 그대로 |
| `impeccable` v4.13.1 | github.com/pbakaus/impeccable `.claude/skills/impeccable` (443ce84, 2026-12-08) | Apache-2.0 (LICENSE) | `scripts/` 폴더 뺌 (아래) |
| `humanizer` v1.6.0 | github.com/daleseo/korean-skills `skills/humanizer` (ae12ba2, 2026-05-04) | MIT (LICENSE) | 그대로 |

### impeccable에서 `scripts/`를 뺀 이유
`scripts/impeccable`은 처음 실행할 때 GitHub 릴리스에서 실행 파일(바이너리)을 내려받아 돌린다. 체크섬 확인은 하지만 바이너리 속은 읽어서 점검할 수 없어 저장소에는 넣지 않았다.
스크립트가 없으면 스킬 자체 규칙대로 PRODUCT.md·DESIGN.md와 코드를 직접 읽는 방식으로 돌아간다. 화면 캡처는 Playwright로 따로 한다.
맥에 설치된 impeccable(개인 스킬)은 스크립트가 들어 있어 그대로 쓰인다.

## 점검한 것 (2026-12-09)
- 세 스킬 모두 글(마크다운) 파일만 있음. 실행 파일·스크립트 없음.
- 네트워크 전송, 파일 지우기, 비밀 읽기 지시 없음.
- 갱신할 때는 위 저장소에서 새로 받아 같은 점검을 다시 한다.
