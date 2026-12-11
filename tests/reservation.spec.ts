// 施設予約アプリ（教材用サンプル）の自動実行テスト
// 正常系・境界値・権限・状態遷移の観点を8本に絞って実行する
// 各テストの annotation（確認内容）は、PRコメントに「何を確認したか」として表示される
// 実行: npx playwright test --headed （ブラウザの動きが見える）
//      npx playwright test          （ヘッドレスで実行）
import { test, expect, Page } from '@playwright/test';

// 予約日は「今日から○日後」にして、繰り返し実行しても重複エラーにならないようにする
function futureDate(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}

async function login(
  page: Page,
  id: string,
  role: '一般利用者' | '施設管理者' = '一般利用者',
  managedFacility: '会議室A' | '会議室B' = '会議室A',
) {
  await page.goto('/');
  await page.fill('#login-id', id);
  await page.fill('#login-pass', 'abcd');
  await page.selectOption('#login-role', role);
  await page.selectOption('#login-facility', managedFacility);
  await page.click('#login-btn');
  await expect(page.locator('#welcome')).toContainText(id);
}

async function reserve(
  page: Page,
  facility: string,
  date: string,
  time: string,
  people: number,
) {
  await page.selectOption('#facility', facility);
  await page.fill('#date', date);
  await page.selectOption('#time', time);
  await page.fill('#people', String(people));
  await page.click('#reserve-btn');
}

// --- 正常系 ---

test('ログイン → 予約 → キャンセルができる', {
  annotation: { type: '確認内容', description: '一般利用者がログインし、会議室Aを予約して一覧に表示されること、キャンセルすると一覧から消えることを確認' },
}, async ({ page }) => {
  const date = futureDate(7);
  await login(page, 'yamada');

  await reserve(page, '会議室A', date, '10:00', 2);
  await expect(page.locator('#reservation-list')).toContainText(`会議室A / ${date} 10:00`);

  await page.getByRole('button', { name: 'キャンセル' }).click();
  await expect(page.locator('#empty-msg')).toBeVisible();
});

// --- 境界値 ---

test('パスワード4文字未満ではログインできない（境界値）', {
  annotation: { type: '確認内容', description: 'パスワード3文字ではエラーが表示され、メイン画面に入れないことを確認（下限の境界値）' },
}, async ({ page }) => {
  await page.goto('/');
  await page.fill('#login-id', 'yamada');
  await page.fill('#login-pass', 'abc');
  await page.click('#login-btn');
  await expect(page.locator('#login-error')).toContainText('4文字以上');
  await expect(page.locator('#main-view')).toBeHidden();
});

test('会議室Bは4名までしか予約できない（人数の境界値）', {
  annotation: { type: '確認内容', description: '会議室Bは5名だとエラー、定員ちょうどの4名なら予約できることを確認（人数上限の境界値）' },
}, async ({ page }) => {
  const date = futureDate(8);
  await login(page, 'yamada');

  // 上限+1の5名はエラー
  await reserve(page, '会議室B', date, '10:00', 5);
  await expect(page.locator('#reserve-error')).toContainText('4名まで');
  await expect(page.locator('#empty-msg')).toBeVisible();

  // 上限ちょうどの4名は予約できる
  await reserve(page, '会議室B', date, '10:00', 4);
  await expect(page.locator('#reservation-list')).toContainText(`会議室B / ${date} 10:00`);
});

// --- 権限 ---

test('他人の予約は一覧に表示されない（権限）', {
  annotation: { type: '確認内容', description: 'ある利用者の予約が、別の利用者でログインした一覧に表示されないことを確認' },
}, async ({ page }) => {
  const date = futureDate(9);
  await login(page, 'yamada');
  await reserve(page, '会議室A', date, '11:00', 2);
  await expect(page.locator('#reservation-list')).toContainText('会議室A');
  await page.click('#logout-btn');

  await login(page, 'sato');
  await expect(page.locator('#empty-msg')).toBeVisible();
  await expect(page.locator('#reservation-list')).not.toContainText('会議室A');
});

test('施設管理者は他施設の予約をキャンセルできない（権限）', {
  annotation: { type: '確認内容', description: '会議室Aの管理者には会議室Bの予約が見えず、キャンセルボタンも出ないことを確認' },
}, async ({ page }) => {
  const date = futureDate(10);
  await login(page, 'yamada');
  await reserve(page, '会議室B', date, '13:00', 2);
  await expect(page.locator('#reservation-list')).toContainText('会議室B');
  await page.click('#logout-btn');

  // 会議室Aの管理者には、会議室Bの予約が見えない＝キャンセルもできない
  await login(page, 'kanri', '施設管理者', '会議室A');
  await expect(page.locator('#reservation-list')).not.toContainText('会議室B');
  await expect(page.getByRole('button', { name: 'キャンセル' })).toHaveCount(0);
});

// --- 状態遷移 ---

test('仮予約を確定できる（状態遷移）', {
  annotation: { type: '確認内容', description: '予約直後は「仮」バッジが付き、「確定する」で「確定」に変わることを確認' },
}, async ({ page }) => {
  const date = futureDate(11);
  await login(page, 'yamada');

  await reserve(page, '会議室A', date, '14:00', 2);
  // 作成直後は「仮」表示
  await expect(page.locator('#reservation-list .badge')).toHaveText('仮');

  await page.getByRole('button', { name: '確定する' }).click();
  await expect(page.locator('#reservation-list .badge')).toHaveText('確定');
});

test('利用済みの予約はキャンセルできない（状態遷移）', {
  annotation: { type: '確認内容', description: '確定後に利用済みにすると、キャンセルボタンが表示されなくなることを確認' },
}, async ({ page }) => {
  const date = futureDate(12);
  await login(page, 'yamada');

  await reserve(page, '会議室A', date, '15:00', 2);
  await page.getByRole('button', { name: '確定する' }).click();
  await page.getByRole('button', { name: '利用済みにする' }).click();

  await expect(page.locator('#reservation-list .badge')).toHaveText('利用済み');
  await expect(page.getByRole('button', { name: 'キャンセル' })).toHaveCount(0);
});

// --- 空き枠 ---

test('定員ちょうどで満席表示になり、キャンセルすると再予約できる', {
  annotation: { type: '確認内容', description: '会議室Bを定員4名で埋めると「満席」になり、キャンセルで枠が戻って同じ枠を再予約できることを確認' },
}, async ({ page }) => {
  const date = futureDate(13);
  await login(page, 'yamada');

  // 会議室B（定員4）を4名で埋めると満席表示になる
  await reserve(page, '会議室B', date, '16:00', 4);
  await expect(page.locator('#availability')).toHaveText('満席');

  // キャンセルすると枠が戻り、同じ枠を再予約できる
  await page.getByRole('button', { name: 'キャンセル' }).click();
  await expect(page.locator('#availability')).toContainText('残り4名');
  await reserve(page, '会議室B', date, '16:00', 4);
  await expect(page.locator('#reservation-list')).toContainText(`会議室B / ${date} 16:00`);
});
