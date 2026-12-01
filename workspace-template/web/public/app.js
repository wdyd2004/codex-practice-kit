// ev charge 웹 화면 (해시 라우팅, 프레임워크 없음)
const app = document.getElementById('app');

// ── 공통 ─────────────────────────────────────────────
const store = {
  get user() { return JSON.parse(sessionStorage.getItem('user') ?? 'null'); },
  set user(u) { sessionStorage.setItem('user', JSON.stringify(u)); },
};

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'content-type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? '요청에 실패했습니다');
  return data;
}

const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;
const kst = (iso) => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function requireLogin() {
  if (!store.user) { location.hash = '#/login'; return false; }
  return true;
}

function showError(el, e) {
  el.textContent = e.message;
  el.hidden = false;
}

// ── 로그인 · 회원가입 ─────────────────────────────────
function loginPage() {
  app.innerHTML = `
    <section class="card narrow">
      <h1>로그인</h1>
      <form id="login">
        <label>이메일 <input name="email" type="email" required></label>
        <label>비밀번호 <input name="password" type="password" required></label>
        <p class="error" hidden></p>
        <button class="primary" type="submit">로그인</button>
      </form>
      <p class="muted">처음이신가요? <a href="#/signup">회원가입</a></p>
    </section>`;
  const form = document.getElementById('login');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      store.user = await api('/api/login', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      location.hash = '#/stations';
    } catch (err) { showError(form.querySelector('.error'), err); }
  });
}

function signupPage() {
  app.innerHTML = `
    <section class="card narrow">
      <h1>회원가입</h1>
      <form id="signup">
        <label>이름 <input name="name" required></label>
        <label>이메일 <input name="email" type="email" required></label>
        <label>비밀번호 <input name="password" type="password" minlength="8" required></label>
        <p class="error" hidden></p>
        <button class="primary" type="submit">가입하기</button>
      </form>
    </section>`;
  const form = document.getElementById('signup');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form));
    try {
      await api('/api/users', { method: 'POST', body });
      store.user = await api('/api/login', { method: 'POST', body: { email: body.email, password: body.password } });
      location.hash = '#/vehicle';
    } catch (err) { showError(form.querySelector('.error'), err); }
  });
}

// ── 차량 등록 ─────────────────────────────────────────
async function vehiclePage() {
  if (!requireLogin()) return;
  const list = await api(`/api/vehicles?userId=${store.user.id}`);
  app.innerHTML = `
    <section class="card narrow">
      <h1>내 차량</h1>
      <ul class="list">${list.map((v) => `<li><b>${esc(v.plate)}</b> ${esc(v.model)}</li>`).join('') || '<li class="muted">등록된 차량이 없습니다</li>'}</ul>
      <form id="vehicle">
        <label>차량 번호 <input name="plate" placeholder="예: 12가3456" required></label>
        <label>차종 <input name="model" placeholder="예: 아이오닉 5"></label>
        <p class="error" hidden></p>
        <button class="primary" type="submit">차량 등록</button>
      </form>
    </section>`;
  const form = document.getElementById('vehicle');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/vehicles', { method: 'POST', body: { userId: store.user.id, ...Object.fromEntries(new FormData(form)) } });
      location.hash = '#/stations';
    } catch (err) { showError(form.querySelector('.error'), err); }
  });
}

// ── 충전소 검색 ───────────────────────────────────────
async function stationsPage() {
  app.innerHTML = `
    <section class="card">
      <h1>충전소 찾기</h1>
      <form id="search" class="row"><input name="q" placeholder="충전소 이름이나 주소"><button>검색</button></form>
      <ul id="stations" class="list"></ul>
    </section>`;
  const form = document.getElementById('search');
  const render = async (q = '') => {
    const rows = await api(`/api/stations?q=${encodeURIComponent(q)}`);
    document.getElementById('stations').innerHTML = rows.map((s) => `
      <li class="station">
        <div><a href="#/stations/${s.id}"><b>${esc(s.name)}</b></a><br><span class="muted">${esc(s.address)}</span></div>
        <div class="right"><span class="badge ${s.available ? 'ok' : 'no'}">${s.available}/${s.total} 가능</span>
        <a class="button" href="#/reserve?station=${s.id}">바로 예약</a></div>
      </li>`).join('');
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); render(new FormData(form).get('q')); });
  render();
}

// ── 충전소 상세 ───────────────────────────────────────
// TODO: 디자인 시안(design/station-detail.png)대로 만들어야 한다
async function stationDetailPage(id) {
  app.innerHTML = `
    <section class="card">
      <h1>충전소 상세</h1>
      <p class="muted">준비 중인 화면입니다. (충전소 ${esc(id)})</p>
      <a class="button" href="#/reserve?station=${esc(id)}">예약하러 가기</a>
    </section>`;
}

// ── 예약 ─────────────────────────────────────────────
async function reservePage(params) {
  if (!requireLogin()) return;
  const station = await api(`/api/stations/${params.get('station')}`);
  const options = station.chargers.map((c) =>
    `<option value="${c.id}" ${c.status !== 'AVAILABLE' ? 'disabled' : ''} ${c.id === params.get('charger') ? 'selected' : ''}>${c.id} · ${c.type} ${c.kw}kW${c.status !== 'AVAILABLE' ? ' (사용 중)' : ''}</option>`).join('');
  const now = new Date(Date.now() + 30 * 60_000);
  now.setMinutes(now.getMinutes() < 30 ? 30 : 60, 0, 0);
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  app.innerHTML = `
    <section class="card reserve">
      <h1>${esc(station.name)} 예약</h1>
      <p class="muted">${esc(station.address)} · ${esc(station.open_hours)}</p>
      <form id="reserve">
        <label>충전기 <select name="chargerId">${options}</select></label>
        <label>시작 시각 <input name="startAt" type="datetime-local" value="${local}" required></label>
        <label>이용 시간
          <select name="durationMin"><option value="30">30분</option><option value="60" selected>1시간</option><option value="120">2시간</option></select>
        </label>
        <p class="error" hidden></p>
        <div class="reserve-bar">
          <div class="summary">예상 요금은 충전량에 따라 결제 단계에서 계산됩니다 · 예약 후 시작 시각까지 무료 취소</div>
          <button class="primary" type="submit">예약하기</button>
        </div>
      </form>
    </section>`;
  const form = document.getElementById('reserve');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form));
    try {
      const r = await api('/api/reservations', { method: 'POST', body: { userId: store.user.id, chargerId: body.chargerId, startAt: new Date(body.startAt).toISOString(), durationMin: Number(body.durationMin) } });
      location.hash = `#/pay/${r.id}`;
    } catch (err) { showError(form.querySelector('.error'), err); }
  });
}

// ── 결제 · 영수증 ─────────────────────────────────────
function payPage(reservationId) {
  if (!requireLogin()) return;
  app.innerHTML = `
    <section class="card narrow">
      <h1>충전 결제</h1>
      <p class="muted">예약 번호 ${esc(reservationId)} · 실습용이라 실제 결제는 일어나지 않습니다</p>
      <form id="pay">
        <label>충전량(kWh) <input name="kwh" type="number" step="0.1" min="1" value="30" required></label>
        <label>카드 번호 <input name="card" value="4111-1111-1111-1111" required></label>
        <p class="error" hidden></p>
        <button class="primary" type="submit">결제하기</button>
      </form>
    </section>`;
  const form = document.getElementById('pay');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const receipt = await api('/api/payments', { method: 'POST', body: { reservationId: Number(reservationId), kwh: Number(new FormData(form).get('kwh')) } });
      sessionStorage.setItem('receipt', JSON.stringify(receipt));
      location.hash = '#/receipt';
    } catch (err) { showError(form.querySelector('.error'), err); }
  });
}

function receiptPage() {
  const r = JSON.parse(sessionStorage.getItem('receipt') ?? 'null');
  if (!r) { location.hash = '#/stations'; return; }
  app.innerHTML = `
    <section class="card narrow receipt">
      <h1>결제 완료</h1>
      <dl>
        <dt>영수증 번호</dt><dd id="receipt-no">${esc(r.receiptNo)}</dd>
        <dt>충전기</dt><dd>${esc(r.chargerId)}</dd>
        <dt>충전량</dt><dd>${r.kwh} kWh</dd>
        <dt>단가</dt><dd>${won(r.unitPrice)} / kWh (${r.rateType === 'NIGHT' ? '심야' : '주간'})</dd>
        <dt>결제 금액</dt><dd class="amount">${won(r.amount)}</dd>
      </dl>
      <a class="button" href="#/history">충전 이력 보기</a>
    </section>`;
}

// ── 내 예약 ───────────────────────────────────────────
async function cancelReservation(id) {
  return api(`/api/reservations/${id}`, { method: 'DELETE' });
}

async function reservationsPage() {
  if (!requireLogin()) return;
  const rows = await api(`/api/reservations?userId=${store.user.id}`);
  app.innerHTML = `
    <section class="card">
      <h1>내 예약</h1>
      <ul class="list">${rows.map((r) => `
        <li class="station">
          <div><b>${esc(r.station)}</b> · ${esc(r.chargerId)}<br><span class="muted">${kst(r.startAt)} ~ ${kst(r.endAt)}</span></div>
          <div class="right"><span class="badge">${r.status}</span>
          ${r.status === 'RESERVED' ? `<button data-cancel="${r.id}">취소</button><button data-change="${r.id}" data-charger="${r.chargerId}">시간 변경</button>` : ''}</div>
        </li>`).join('') || '<li class="muted">예약이 없습니다</li>'}</ul>
    </section>`;
  app.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('예약을 취소할까요?')) return;
    await cancelReservation(b.dataset.cancel);
    reservationsPage();
  }));
  // 시간 변경 = 기존 예약을 취소하고 새로 예약
  app.querySelectorAll('[data-change]').forEach((b) => b.addEventListener('click', async () => {
    await cancelReservation(b.dataset.change);
    const st = (await api('/api/stations')).find(() => true);
    location.hash = `#/reserve?station=${st.id}&charger=${b.dataset.charger}`;
  }));
}

// ── 충전 이력 ─────────────────────────────────────────
async function historyPage() {
  if (!requireLogin()) return;
  const rows = await api(`/api/charges?userId=${store.user.id}`);
  app.innerHTML = `
    <section class="card">
      <h1>충전 이력</h1>
      <table class="table">
        <thead><tr><th>일시</th><th>충전소</th><th>충전량</th><th>금액</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td>${kst(r.startedAt)}</td><td>${esc(r.station)}</td><td>${r.kwh} kWh</td><td>${r.status === 'OK' ? won(r.amount) : '실패'}</td></tr>`).join('')}</tbody>
      </table>
    </section>`;
}

// ── 라우터 ───────────────────────────────────────────
async function router() {
  const [path, query] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(query);
  document.getElementById('nav-login').textContent = store.user ? `${store.user.name}님` : '로그인';
  try {
    if (!path || path === '/stations') return await stationsPage();
    if (path === '/login') return loginPage();
    if (path === '/signup') return signupPage();
    if (path === '/vehicle') return await vehiclePage();
    if (path.startsWith('/stations/')) return await stationDetailPage(path.split('/')[2]);
    if (path === '/reserve') return await reservePage(params);
    if (path.startsWith('/pay/')) return payPage(path.split('/')[2]);
    if (path === '/receipt') return receiptPage();
    if (path === '/reservations') return await reservationsPage();
    if (path === '/history') return await historyPage();
    app.innerHTML = '<section class="card"><h1>페이지를 찾을 수 없습니다</h1></section>';
  } catch (e) {
    app.innerHTML = `<section class="card"><h1>오류</h1><p class="error">${esc(e.message)}</p></section>`;
  }
}

window.addEventListener('hashchange', router);
router();
