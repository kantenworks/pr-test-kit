# PRを作るとテストが自動で走る実験キット(編集済み)

架空の施設予約アプリを題材に、「Pull Requestを作るとPlaywrightテストが自動実行され、結果がPRにコメントされる」流れを再現する実験用リポジトリです。

人が手でやっていた「変更を確認して、テストを回して、結果をPRに書く」を、GitHub ActionsとPlaywrightに任せる形になっています。

## 構成

- `app/` … 架空の施設予約アプリ（HTML + JavaScript、ビルド不要）
- `tests/reservation.spec.ts` … Playwrightテスト8件（正常系／境界値／権限／状態遷移／満席）
- `playwright.config.ts` … テスト設定。実行時に `app/` を静的サーバーで配信し、失敗時はスクリーンショットとトレースを残す
- `.github/workflows/pr-test.yml` … PR作成・更新時にテストを実行し、結果をPRにコメントするワークフロー

## PRでの動き

1. PRを作る（またはPRに新しいコミットを積む）
2. GitHub Actionsが起動し、Chromiumでテスト8件を実行する
3. 結果（パス／フェイル件数、失敗したテスト名）がPRにコメントされる。コメントは毎回更新されるので、増え続けない
4. 失敗時はスクリーンショットとHTMLレポートがArtifacts（`playwright-evidence`）に保存される
5. テストが落ちていれば、PRのチェックも赤くなる

## ローカルで実行する

前提：Node.js（LTS版）とPython 3（静的サーバー用）。

```bash
npm ci
npx playwright install chromium
npm test
```


ブラウザを見ながら実行する場合は `npm run test:headed` です。

## 注意

- 題材・画面・数値はすべて架空です。実在のプロダクトの仕様や固有名詞は含みません
- 実験は個人のPC・個人のアカウント・架空の題材で行っています

