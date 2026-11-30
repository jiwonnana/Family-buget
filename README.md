# 우리집 가계부

부부가 **실시간으로 함께 쓰는 공유 가계부**. https://jiwonnana.github.io/Family-buget/

아이폰 사파리에서 열고 **공유 → 홈 화면에 추가**하면 앱처럼 전체 화면으로 열려요.

## 무엇을 볼 수 있나요

- **메인** — 이번 달 전체 지출 게이지(월 예산 ↔ 총 입금 전환), 여유자금(입금−지출−저축), 중분류 6개 게이지(`식비 → 생활비 → 교통비 → 육아 → 기타 → 고정비` 고정 순서), 입금·저축 요약, 펀드 수익률
- **부부** — 공동 입출금·저축 내역(제훈·지원 카드로 결제한 공동 내역 포함), 월말 카드값 정산, 고정비 ‘지난달 불러오기’
- **제훈 / 지원** — 개인 입출금·저축, 신용카드 게이지 2개(① 총 이용한도 ② 이번 결제주기), `🙋 개인` / `🤝 부부 공동` 토글
- 공통 — 월 이동, 메모 검색, CSV(엑셀) 내보내기, ⚙️ 설정, 🔗 공유 링크

지출 입력은 오른쪽 아래 `+` 또는 메인의 **➕ 지출 입력** 버튼에서 3초면 끝나요.

## 저장 방식

- Supabase `public.budgets` 테이블에 방(`room_id`) 하나당 문서 하나(jsonb)로 저장합니다.
- 기본 방 코드는 `jiwon-family-budget-2027`이고, `?room=` 주소로 다른 방을 쓸 수 있어요. 🔗 공유 버튼이 같은 방 링크를 복사합니다.
- 저장소가 준비되지 않았거나 오프라인이면 **이 기기의 localStorage**에 먼저 저장하고, 연결되면 자동으로 서버와 맞춥니다.
- 두 사람이 동시에 입력해도 서로의 내역이 사라지지 않도록, 저장할 때 서버 최신본과 **내역을 합쳐서(union)** 올립니다. 설정·펀드는 더 최근에 바꾼 쪽을 따릅니다.

### Supabase 준비 (처음 한 번)

`supabase_setup.sql`을 Supabase Dashboard → SQL Editor에서 실행하면 끝입니다. 테이블·anon 권한·RLS·Realtime 이 한 번에 설정돼요.

## 파일

| 파일 | 설명 |
| --- | --- |
| `index.html` | 화면 뼈대 |
| `styles.css` | 스타일(파스텔/웜톤, 모바일 퍼스트) |
| `js/store.js` | 상수·기본값·계산(카드 주기, 정산, 펀드, CSV) |
| `js/sync.js` | Supabase 실시간 동기화 + localStorage fallback |
| `js/render.js` | 탭별 화면 그리기 |
| `js/app.js` | 입력/설정/공유 모달과 이벤트 |
| `supabase_setup.sql` | 서버 저장소 준비 SQL |
| `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` | 홈 화면 아이콘 |
| `manifest.json` | PWA 설정 |

## 배포

`main` 브랜치 루트가 GitHub Pages 소스입니다. `./deploy.sh jiwonnana/Family-buget` 로 푸시·Pages 활성화·URL 확인을 한 번에 할 수 있어요.
