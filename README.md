# TossFxTarget — 환전 예약 환율 계산기

앱인토스(Apps in Toss) WebView 미니앱이에요. 오늘의 예상 최저·최고 환율을 넣으면 토스 환전 수수료를 반영해
**얼마에 환전 예약(목표환율 자동환전)을 걸어 두면 되는지** 알려줘요.

- 살 때 예약 환율 = 예상 최저 매매기준율 × (1 + 수수료)
- 팔 때 예약 환율 = 예상 최고 매매기준율 × (1 − 수수료)
- 왕복 차익·수익률, 손익분기 변동폭, 원화 예산 기준 외화 수량과 예상 손익

수수료 프리셋 (편도, 매매기준율 대비): 토스증권 주간 0.05%(기본) · 토스증권 야간·주말 0.5% · 토스뱅크 외화통장 0% · 직접 입력.
우대율은 바뀔 수 있으니 실제 적용 환율은 토스 앱에서 확인하세요. 이 앱은 투자 조언이 아니에요.

## 개발

```sh
pnpm install
pnpm dev      # 로컬 개발 서버 (오른쪽 아래 AIT 버튼으로 환경 미리보기)
pnpm test     # 계산 로직 테스트
pnpm build    # dist + fx-target.ait 번들
pnpm deploy   # ait deploy
```

스택: Vite + React 18 + TypeScript, `@apps-in-toss/web-framework`, TDS Mobile.
계산 로직은 [`src/lib/fx.ts`](src/lib/fx.ts)에 있어요.
