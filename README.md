# NEON CORE オンライン対戦

2人でおじゃまを送り合う、リアルタイム対戦版です。ソロ版とは独立しています。

## 誰でも遊べるURLで公開する（Cloudflare Workers）
Node.js と Cloudflare のアカウントが必要です。
```
npm install
npx wrangler login
npm run deploy
```
最後に表示される `https://neon-core-battle.<あなたの名前>.workers.dev` を配ると、ログインなしで対戦できます。
### ブラウザだけで公開する
このフォルダの中身を GitHub の公開リポジトリに置き、`https://deploy.workers.cloudflare.com/?url=<リポジトリのURL>` を開いて画面どおりに進める。

手元で試すときは `npm run serve`（http://localhost:8787）。

## 通信のしくみ
- 自分の盤面は自分の端末だけが計算する。操作に通信待ちはない
- 相手には「最新の状態」を丸ごと送る（盤面64文字、送ったおじゃまの**累計**、直近のJAM、勝敗）。差分は送らないので、途中が抜けても次の1回で追いつく
- 約12秒応答がなければ切断とみなし、残った側の勝ち
- 負けは負けた本人が宣言する。友だちどうしの対戦向けで、改造した端末による不正は防げない
- サーバー（`server/worker.js`）は同じ合言葉の人へ配るだけで、何も保存しない

| 場所 | 役割 |
|---|---|
| `src/game/vs.ts` | 攻撃・相殺・おじゃま・JAM・決着。数値の調整もここ |
| `src/battle/battle.ts` | 部屋、開始の合意、勝敗、再戦、CPU |
| `src/net/claude.ts` / `ws.ts` | 通信の差し替え部品（Claudeのページ用 / 自前サーバー用） |
| `src/net/match.ts` | 「だれかと対戦」の組み合わせ |

## テスト
`npm test`（ルールとCPU対戦）。2台同時の操作は `npm run serve` 中に `python3 e2e/duel.py http://localhost:8787/ 保存先`（要 Playwright）。
フォント Mochiy Pop One は SIL OFL。
