# 회원·관리자 기능 연결하기 (Supabase)

## 지금 쓰는 방법: 틈틈의 세계와 같은 프로젝트 (2026-12-16)
틈틈의 세계(kids-hub)를 위해 만든 Supabase 프로젝트를 지구본도 같이 써요. 주소와 공개 키는 이미 `app/account-config.json`에 들어가 있어요.
지구본의 표(admins, card_checks, card_check_log)는 틈틈의 세계 표(profiles, app_state, play_log)와 이름이 겹치지 않아요.
새 아이디 만들기는 꺼 두고, 관리자는 틈틈의 세계 **가족 계정**(이메일·비밀번호)으로 로그인해요. 그래서 아래 옛 방법의 1, 3, 4, 6단계는 하지 않아도 돼요.

한소쌤이 직접 하는 두 단계예요.
1. 틈틈의 세계 프로젝트의 **SQL Editor** → New query → 이 폴더의 `setup.sql`을 통째로 붙여 넣고 **Run**. 마지막 4) 부분은 주석이라 실행되지 않아요.
2. New query를 하나 더 열고, 아래 세 줄에서 주소를 가족 계정 이메일로 바꿔 **Run**. 가족 계정이 관리자가 돼요.
   ```sql
   insert into public.admins (user_id)
     select id from auth.users where email = '가족계정이메일'
     on conflict do nothing;
   ```

확인하는 법(2026-12-18부터): 로그인은 **틈틈의 세계**에서만 해요. 지구본은 틈틈의 세계 로그인을 그대로 읽어요(같은 주소라 저장공간을 같이 씀).
틈틈의 세계에서 가족 계정으로 로그인 → 지구본 열기 → **⋯ → 카드 확인**(관리자에게만 보여요). `account.html`을 열면 "관리자예요"가 보여요.
- "틈틈의 세계를 한 번 열어 주세요"가 보이면: 로그인이 오래된 것이에요. 틈틈의 세계를 한 번 열면 새로 이어져요(지구본은 로그인을 새로 받지 않아요. 받으면 틈틈의 세계 쪽이 풀려서요).
- iPad 홈 화면에 올린 앱은 아이콘마다 저장공간이 따로예요. 지구본 아이콘을 홈 화면에서 따로 열면 틈틈의 세계 로그인이 안 보여요. 틈틈의 세계(또는 그 홈 화면 아이콘) 안에서 지구본을 열어 주세요.

## 옛 방법: 지구본만의 프로젝트와 아이디
아래는 지구본 혼자 프로젝트를 쓰고 아이디로 가입받을 때의 방법이에요. 지금은 쓰지 않아요.

앱은 정적 웹(GitHub Pages)이라 아이디와 확인 체크를 저장할 곳이 따로 필요해요. 무료 Supabase 프로젝트 하나를 써요.
아래 1~6은 한소쌤이 직접 하는 단계예요(계정 만들기·약관 동의·비밀번호는 Claude가 대신하지 않아요).

## 1. Supabase 프로젝트 만들기
1. https://supabase.com 에 가입하고 새 프로젝트를 만들어요(지역은 Northeast Asia (Seoul) 권장).
2. 데이터베이스 비밀번호는 한소쌤만 아는 곳에 적어 두세요. 앱에는 쓰지 않아요.

## 2. 표 만들기
1. 왼쪽 **SQL Editor** → New query.
2. 이 폴더의 `setup.sql`을 통째로 붙여 넣고 **Run**.

## 3. 이메일 확인 끄기 (아이디만 받으려고)
1. **Authentication → Sign In / Providers → Email**에서 **Confirm email**을 꺼요.
2. 앱은 이메일 대신 아이디만 받아요. Supabase는 이메일 모양이 필요해서 앱이 `아이디@idDomain`으로 바꿔 보내요. 그 주소로 메일은 가지 않아요.

## 4. 앱에 연결값 넣기 (`app/account-config.json`)
**Project Settings → API**(또는 API Keys)에서 두 값을 복사해 넣어요. 둘 다 공개돼도 되는 값이에요.

```json
{
  "supabaseUrl": "https://프로젝트주소.supabase.co",
  "supabaseKey": "공개 키 (anon 또는 sb_publishable_로 시작하는 것)",
  "idDomain": "아이디용 주소"
}
```

- `service_role`이나 `sb_secret_`으로 시작하는 **비밀 키는 절대 넣지 마세요.** 저장소에 올라가면 누구나 봐요.
- `idDomain`: 아이디 뒤에 붙일 주소예요. 한소쌤이 가진 도메인이 있으면 그것을 쓰는 게 가장 안전해요(예: `id.내도메인`).
  Supabase가 받지 않는 주소면 가입할 때 "아이디용 주소(idDomain)를 Supabase가 받지 않아요"라고 나와요. 그때 다른 주소로 바꿔요.
- 값을 넣은 뒤 `python3 -I tools/bump_build.py`로 빌드 번호를 올려 커밋하면 아이패드도 새 설정을 읽어요.

## 5. 관리자 아이디 만들기
1. 앱 처음 화면 아래 **계정** → **새 아이디 만들기**에서 한소쌤 아이디와 비밀번호를 만들어요.
2. Supabase **SQL Editor**에서 아래 주소를 `내아이디@idDomain 값`으로 바꿔 Run 해요(예: 아이디 hanso, idDomain id.example.kr → hanso@id.example.kr). 이메일로 찾아야 다른 사람이 같은 아이디 이름을 흉내 내도 관리자가 되지 않아요.

```sql
insert into public.admins (user_id)
  select id from auth.users where email = '내아이디@아이디용주소'
  on conflict do nothing;
```
3. 앱 **계정** 화면을 다시 열면 "관리자예요"가 보이고 **카드 확인하러 가기**가 생겨요.

## 6. (선택) 아무나 아이디를 만들지 못하게
관리자 아이디를 만든 뒤 가족 아이디도 다 만들었다면 **Authentication → Sign In / Providers**에서
**Allow new users to sign up**을 꺼도 돼요. 그러면 '새 아이디 만들기'를 눌러도 만들어지지 않아요.

## 확인 체크가 저장소로 들어오는 길
- 체크하면 바로 Supabase에 저장되고, 관리자 화면(admin.html)은 열 때마다 Supabase에서 읽어 확인 여부를 보여 줘요(앱 카드에는 '미확인'/'확인함' 표시가 없어요).
- 저장소에도 남기려면 GitHub **Actions → 확인 체크 가져오기 → Run workflow**를 누르세요.
  `content/cards/review-state.json`과 카드 목록·내용 문서(`content/review/cards-*.md`)를 새로 만들어 main에 올려요.
  (Claude에게 "확인 체크 가져와 줘"라고 해도 같은 일을 해요: `python3 -I tools/pull_checks.py` → `python3 -I tools/build_card_docs.py`)
