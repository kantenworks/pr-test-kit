// Playwrightの結果（results.json）から、PRに投稿するコメント本文（Markdown）を生成する。
//
// 結果の件数だけでなく、各テストの「何を確認したか」
// （テスト側の annotation: { type: '確認内容', description: '...' }）を一覧表示する。
// 失敗したテストにはエラー要約と、失敗時スクリーンショットを付ける。
//
// 使い方:
//   node scripts/build-pr-comment.mjs [results.jsonのパス] > comment.md
//
// 環境変数:
//   EVIDENCE_BASE_URL … スクリーンショットを置いた場所のベースURL。
//                       例: https://raw.githubusercontent.com/<owner>/<repo>/evidence/pr-3/run-123
//                       設定されている場合、コメント内に画像を埋め込む。
//                       未設定（プライベートリポジトリ等）の場合は画像を埋め込まず、
//                       Artifacts／添付コメントへの案内を書く。
import fs from 'node:fs';
import path from 'node:path';

const MARKER = '<!-- pr-test-report -->';
const resultsPath = process.argv[2] || 'results.json';
const evidenceBase = (process.env.EVIDENCE_BASE_URL || '').replace(/\/$/, '');

if (!fs.existsSync(resultsPath)) {
  console.log(
    `${MARKER}\n## 🧪 Playwrightテスト結果\n\n結果ファイルが生成されませんでした。Actionsのログを確認してください。`,
  );
  process.exit(0);
}

const report = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));

// スイートを再帰的にたどって全テスト（spec）を集める
const specs = [];
const walk = (suite) => {
  for (const spec of suite.specs || []) specs.push(spec);
  for (const child of suite.suites || []) walk(child);
};
for (const suite of report.suites || []) walk(suite);

const passed = specs.filter((s) => s.ok);
const failed = specs.filter((s) => !s.ok);
const icon = failed.length === 0 ? '✅' : '❌';

// テスト側に書かれた「確認内容」の説明を取り出す
function descriptionOf(spec) {
  for (const t of spec.tests || []) {
    for (const a of t.annotations || []) {
      if (a.type === '確認内容' && a.description) return a.description;
    }
  }
  return '';
}

// 失敗した実行結果（リトライ分を含む最後のもの）を取り出す
function lastResult(spec) {
  const results = (spec.tests || []).flatMap((t) => t.results || []);
  return results[results.length - 1];
}

// エラーメッセージからANSIカラーコードを除き、先頭数行だけを要約にする
function errorSummary(spec) {
  const result = lastResult(spec);
  const message = result?.error?.message || result?.errors?.[0]?.message || '';
  const clean = message.replace(/\u001b\[[0-9;]*m/g, '').trim();
  if (!clean) return '';
  const lines = clean.split('\n').slice(0, 6);
  return lines.join('\n');
}

// 失敗時スクリーンショットの添付ファイルパス（test-results/ 配下の相対パス）
function screenshotPaths(spec) {
  const result = lastResult(spec);
  return (result?.attachments || [])
    .filter((a) => a.contentType === 'image/png' && a.path)
    .map((a) => {
      const idx = a.path.indexOf('test-results/');
      return idx >= 0 ? a.path.slice(idx) : path.basename(a.path);
    });
}

const lines = [
  MARKER,
  `## ${icon} Playwrightテスト結果`,
  '',
  `✅ パス ${passed.length}件 ／ ❌ フェイル ${failed.length}件 ／ 合計 ${specs.length}件`,
  '',
  '### 確認した内容',
  '',
];

for (const spec of specs) {
  const mark = spec.ok ? '✅' : '❌';
  const desc = descriptionOf(spec);
  lines.push(`- ${mark} **${spec.title}**${desc ? ` ― ${desc}` : ''}`);
}

if (failed.length > 0) {
  lines.push('', '### 失敗の詳細', '');
  for (const spec of failed) {
    lines.push(`#### ❌ ${spec.title}`, '');
    const summary = errorSummary(spec);
    if (summary) {
      lines.push('<details>', '<summary>エラー要約</summary>', '', '```', summary, '```', '', '</details>', '');
    }
    const shots = screenshotPaths(spec);
    if (evidenceBase && shots.length > 0) {
      for (const shot of shots) {
        // evidenceブランチ側は test-results/ からの相対パスを保って置いてある
        const rel = shot.replace(/^test-results\//, '');
        const url = `${evidenceBase}/${rel.split('/').map(encodeURIComponent).join('/')}`;
        lines.push(`![失敗時のスクリーンショット：${spec.title}](${url})`, '');
      }
    }
  }
  if (!evidenceBase) {
    lines.push(
      '失敗時のスクリーンショットは、このワークフロー実行のArtifacts（`playwright-evidence`）からダウンロードできます。',
      '（公開リポジトリでは、スクリーンショットがこのコメント内に直接表示されます。プライベートリポジトリで直接表示したい場合は、手順書の「失敗スクリーンショットをPRコメントに直接貼る」を参照してください。）',
    );
  }
}

console.log(lines.join('\n'));
