// 施設予約アプリ（教材用サンプル）本体
// データはブラウザ内（localStorage / sessionStorage）に保存される。

// 施設ごとの定員
const FACILITIES = {
  '会議室A': { capacity: 10 },
  '会議室B': { capacity: 5 },
};

// 予約の状態：仮予約 → 確定 → 利用済み／仮予約・確定 → キャンセル済み
const STATUS = {
  PROVISIONAL: '仮予約',
  CONFIRMED: '確定',
  USED: '利用済み',
  CANCELLED: 'キャンセル済み',
};

const store = {
  get user() { return sessionStorage.getItem('user'); },
  get role() { return sessionStorage.getItem('role') || '一般利用者'; },
  get managedFacility() { return sessionStorage.getItem('managedFacility'); },
  get reservations() { return JSON.parse(localStorage.getItem('reservations') || '[]'); },
  set reservations(v) { localStorage.setItem('reservations', JSON.stringify(v)); },
};

const loginView = document.getElementById('login-view');
const mainView = document.getElementById('main-view');

function todayString() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// その施設・日時枠で、すでに埋まっている人数（仮予約＋確定）
function bookedPeople(facility, date, time) {
  return store.reservations
    .filter(r => r.facility === facility && r.date === date && r.time === time
      && (r.status === STATUS.PROVISIONAL || r.status === STATUS.CONFIRMED))
    .reduce((sum, r) => sum + r.people, 0);
}

// 空き状況の表示。残りが0になったら「満席」と出す
function renderAvailability() {
  const facility = document.getElementById('facility').value;
  const date = document.getElementById('date').value;
  const time = document.getElementById('time').value;
  const el = document.getElementById('availability');
  if (!date) {
    el.textContent = '日付を選ぶと空き状況が表示されます';
    return;
  }
  const remaining = FACILITIES[facility].capacity - bookedPeople(facility, date, time);
  el.textContent = remaining <= 0 ? '満席' : `空き：残り${remaining}名`;
}

function showMain() {
  loginView.classList.add('hidden');
  mainView.classList.remove('hidden');
  document.getElementById('welcome').textContent =
    store.role === '施設管理者'
      ? `${store.user} さん（施設管理者・担当：${store.managedFacility}）`
      : `${store.user} さん（一般利用者）`;
  document.getElementById('list-title').textContent =
    store.role === '施設管理者'
      ? `担当施設（${store.managedFacility}）の予約一覧`
      : '自分の予約一覧';
  renderList();
  renderAvailability();
}

document.getElementById('login-btn').addEventListener('click', () => {
  const id = document.getElementById('login-id').value.trim();
  const pass = document.getElementById('login-pass').value;
  const err = document.getElementById('login-error');
  if (!id) { err.textContent = 'ユーザーIDを入力してください'; return; }
  if (pass.length < 4) { err.textContent = 'パスワードは4文字以上で入力してください'; return; }
  err.textContent = '';
  sessionStorage.setItem('user', id);
  sessionStorage.setItem('role', document.getElementById('login-role').value);
  sessionStorage.setItem('managedFacility', document.getElementById('login-facility').value);
  showMain();
});

document.getElementById('logout-btn').addEventListener('click', () => {
  sessionStorage.removeItem('user');
  sessionStorage.removeItem('role');
  sessionStorage.removeItem('managedFacility');
  mainView.classList.add('hidden');
  loginView.classList.remove('hidden');
});

['facility', 'date', 'time'].forEach(id => {
  document.getElementById(id).addEventListener('change', renderAvailability);
});

document.getElementById('reserve-btn').addEventListener('click', () => {
  const facility = document.getElementById('facility').value;
  const date = document.getElementById('date').value;
  const time = document.getElementById('time').value;
  const people = Number(document.getElementById('people').value);
  const err = document.getElementById('reserve-error');

  if (!date) { err.textContent = '日付を選択してください'; return; }
  if (date < todayString()) { err.textContent = '過去の日付は予約できません'; return; }
  if (!Number.isInteger(people) || people < 1) {
    err.textContent = '人数は1名以上で入力してください';
    return;
  }
  // 人数の上限は施設の定員まで
  if (people > FACILITIES[facility].capacity) {
    err.textContent = `${facility}は${FACILITIES[facility].capacity}名までです`;
    return;
  }
  const list = store.reservations;
  const dup = list.some(r => r.user === store.user && r.facility === facility
    && r.date === date && r.time === time && r.status !== STATUS.CANCELLED);
  if (dup) { err.textContent = '同じ施設・日時の予約がすでにあります'; return; }
  const remaining = FACILITIES[facility].capacity - bookedPeople(facility, date, time);
  if (people > remaining) {
    err.textContent = remaining <= 0
      ? '満席のため予約できません'
      : `空きが足りないため予約できません（残り${remaining}名）`;
    return;
  }
  err.textContent = '';
  // 予約はまず仮予約として作成され、確定操作で確定になる
  list.push({
    id: Date.now() + Math.random(),
    user: store.user,
    facility,
    date,
    time,
    people,
    status: STATUS.PROVISIONAL,
  });
  store.reservations = list;
  renderList();
  renderAvailability();
});

// この予約を操作（確定・キャンセル）してよいか
// 本人、またはその施設の担当管理者だけが操作できる
function canOperate(r) {
  if (r.user === store.user) return true;
  return store.role === '施設管理者' && r.facility === store.managedFacility;
}

function updateStatus(id, status) {
  store.reservations = store.reservations.map(r => (r.id === id ? { ...r, status } : r));
  renderList();
  renderAvailability();
}

function renderList() {
  const ul = document.getElementById('reservation-list');
  // 一般利用者は自分の予約だけ、施設管理者は担当施設の全予約が見える
  const visible = store.reservations.filter(r => {
    if (r.status === STATUS.CANCELLED) return false;
    if (store.role === '施設管理者') return r.facility === store.managedFacility;
    return r.user === store.user;
  });
  document.getElementById('empty-msg').style.display = visible.length ? 'none' : 'block';
  ul.innerHTML = '';
  visible.forEach(r => {
    const li = document.createElement('li');
    const owner = store.role === '施設管理者' ? ` / 予約者：${r.user}` : '';
    li.textContent = `${r.facility} / ${r.date} ${r.time} / ${r.people}名${owner} `;

    // 確定していない予約は「仮」と表示する
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = r.status === STATUS.PROVISIONAL ? '仮' : r.status;
    li.appendChild(badge);
    li.appendChild(document.createTextNode(' '));

    if (canOperate(r) && r.status === STATUS.PROVISIONAL) {
      const confirmBtn = document.createElement('button');
      confirmBtn.textContent = '確定する';
      confirmBtn.addEventListener('click', () => updateStatus(r.id, STATUS.CONFIRMED));
      li.appendChild(confirmBtn);
    }
    if (canOperate(r) && r.status === STATUS.CONFIRMED) {
      const usedBtn = document.createElement('button');
      usedBtn.textContent = '利用済みにする';
      usedBtn.addEventListener('click', () => updateStatus(r.id, STATUS.USED));
      li.appendChild(usedBtn);
    }
    // 利用済みの予約はキャンセルできない
    if (canOperate(r) && (r.status === STATUS.PROVISIONAL || r.status === STATUS.CONFIRMED)) {
      const cancelBtn = document.createElement('button');
      cancelBtn.textContent = 'キャンセル';
      // キャンセルすると、その分の枠が空きに戻る
      cancelBtn.addEventListener('click', () => updateStatus(r.id, STATUS.CANCELLED));
      li.appendChild(cancelBtn);
    }
    ul.appendChild(li);
  });
}

if (store.user) showMain();
