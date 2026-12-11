import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  // CIでは失敗時に1回だけ再実行して、偶然の失敗（フレーク）を拾う
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://localhost:8000',
    // 失敗したテストだけ、証跡（スクリーンショットとトレース）を残す
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  // レポート3種：画面表示(list)／HTMLレポート／PRコメント生成用JSON
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'results.json' }],
  ],
  // テスト実行時に、app/ フォルダを静的サーバーで配信する。
  // すでに http://localhost:8000 が動いていればそれを使い回す（ローカル用）。
  webServer: {
    command: 'python3 -m http.server 8000 --directory app',
    url: 'http://localhost:8000',
    reuseExistingServer: !process.env.CI,
    timeout: 30 * 1000,
  },
});
