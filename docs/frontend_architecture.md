# フロントエンド再設計アーキテクチャ

## 1. デザインシステム
- **タイポグラフィ**: `font-headline` は Noto Sans JP Bold、`font-body` は Noto Sans JP / Inter のミックス。ルートで `text-base`、セクションタイトルは `text-2xl` 以上。
- **カラーパレット**:
  - Primary: `#1E2CFF` (鮮やかなディープブルー)
  - Secondary: `#FF3EF0` (ネオンマゼンタ)
  - Accent: `#19FFC6` (シアン)
  - Background: 濃紺グラデーション `linear-gradient(180deg, #070E28 0%, #111B3B 100%)`
  - Foreground: `#F5F7FF`
  - Surface(Card): 半透明ガラス `rgba(255, 255, 255, 0.08)`
- **コンポーネント半径**: ベース 18px（`--radius: 1.125rem`）。
- **影・グロー**: ボトムナビ、アクションバーに `shadow-[0_10px_40px_rgba(0,0,0,0.35)]` と `ring-1 ring-white/5`。
- **トークンキー**: Tailwind カスタム変数 `--noise` (背景テクスチャ)と `--glow` (外周グラデーション) を定義。

## 2. レイアウト構造
```
src/
  app/
    layout.tsx        # ルートでモバイルフレーム + Toaster + BottomNav
    page.tsx          # S-02: ホームフィード
    login/page.tsx    # S-01: 認証
    craft/page.tsx    # S-04: 曲作成
    profile/page.tsx  # S-04: ユーザー画面
    settings/page.tsx # S-05: 設定
  components/
    layout/
      app-shell.tsx       # Safe-area + 背景処理
      bottom-nav.tsx      # タブバー
      top-bar.tsx         # セクションタイトル + コンテキストアクション
    feed/
      feed-stack.tsx      # 縦スワイプ制御 (PanResponder)
      mood-overlay.tsx    # 感情エフェクト
      action-bar.tsx      # Play / Like / Loop
      player-card.tsx     # 楽曲カード (ショート / ロング対応)
    forms/
      auth-form.tsx
      craft-form.tsx
    playback/
      tone-player.ts      # Tone.js 管理 hook
      progress-meter.tsx
```

## 3. 画面別要約
### S-01 ログイン
- 2つの `Tabs` でサインイン/サインアップ切り替え。
- フォーム送信時バリデーション + Firebase Auth 呼び出し。
- 背景に「流れるパーティクル」キャンバス。

### S-02 ホームフィード
- `FeedStack` が `GestureDetector` で上下スワイプ → index 更新。
- `MoodOverlay` が曲の `mood` に基づき背景グラデーションとパーティクル強度を変更。
- `ActionBar` が再生/一時停止・いいね・ループ操作。`useTonePlayer` で進捗管理。
- Auto Play: viewport in 時に `Tone.start()` + 再生開始。

### S-04 曲作成 (Craft)
- `CraftForm` で感情・ジャンル・長さ・自由入力。
- 「AI編集」で `generateFeelingDescription`、`onSubmit` で `generateEmopiaStyleMusic`。
- 結果セクション: `MusicPreview` (再生 + スコア概要 + 公開トグル)。

### S-04 ユーザープロフィール
- `ProfileHeader` (アバター + 統計 + 編集CTA)。
- `SongGrid` → `SongDetailSheet` (モーダル) で個別再生。
- 連続再生トグルを `ActionBar` variant で実装。

### S-05 設定
- セクションカード（メール変更 / パスワード変更 / テーマ切替）。
- Logout ボタンは `variant="danger"`。

## 4. データフロー
- Firestore: `public_posts` と `users/{uid}/posts` を `useCollection` で購読。
- Like: `runTransaction` で `likedBy` と `likeCount` を同期。
- Auth: `FirebaseClientProvider` に AuthContext を集約。
- Tone: `useTonePlayer` が `useEffect` で `Tone.Player` を管理し、アンマウント時に停止。

## 5. 実装ステップ
1. Tailwind トークン再定義 (`globals.css`, `tailwind.config.ts`).
2. `AppShell` + `BottomNav` + 背景処理の導入。
3. ログイン・ホーム・Craft・プロフィール・設定を順番に移行。
4. 旧コンポーネントの整理（`ShortMusicPlayer` 等は新 `PlayerCard` に置き換え）。
5. 統合テスト: レスポンシブ確認、Tone.js 再生、Firestore 書き込み。
