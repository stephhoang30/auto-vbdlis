// Demo nhiều tab (07/12): chạy tiện ích thật trong Chromium thử nghiệm với máy chủ VBDLIS giả (server.mjs), đúng thế người dùng chạy:
//   tab Lãnh đạo (ducvc) đã ghim tài khoản + tab Chuyên viên (damlv) ở kho cookie chung, mỗi tab mở thêm tab chạy (kho cookie riêng),
//   các trang tự gọi máy chủ liên tục, tải lại, bấm Tiếp nhận / In, giữa chừng tiện ích tự tải lại (như lúc tự cập nhật).
// Mọi yêu cầu của từng tab được đối chiếu với tài khoản đúng của tab đó; lẫn ở đâu (cookie, phiên, bộ nhớ trang, WebSocket, cửa sổ in…)
// là báo ra kênh đó. Không đụng Chrome của người dùng, không gọi máy chủ thật.
//
// Chạy:  PW_DIR=<thư mục có node_modules/playwright> node dev/nhieu-tab-demo/run.mjs [--giay 120] [--hien] [--khong-build] [--them 2]
//   (cài một lần: npm i playwright && npx playwright install chromium – ở thư mục PW_DIR)
//   --hien   mở cửa sổ Chromium ra màn hình (mặc định chạy ẩn)
//   --them N số tab chạy thêm của MỖI tab chính (mặc định 2)
// Kết quả: dist/demo-nhieu-tab-ket-qua/ (bao-cao.txt, ket-qua.json, ảnh từng tab).
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { USERS, startServer } from './server.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const argv = process.argv.slice(2);
const opt = (k, d) => {
  const i = argv.indexOf(k);
  return i >= 0 ? argv[i + 1] : d;
};
const GIAY = Number(opt('--giay', 120));
const THEM = Number(opt('--them', 2));
const MAT_LUAT = Number(opt('--mat-luat', 1500)); // mô phỏng tải lại tiện ích: số ms không có luật cookie
const HIEN = argv.includes('--hien');
const OUT = opt('--ra', join(root, 'dist', 'demo-nhieu-tab-ket-qua'));
const CV = 'bgi.damlv_lucnam';
const LD = 'bgi.ducvc_lucnam';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now0 = Date.now();
const ts = () => `${((Date.now() - now0) / 1000).toFixed(0).padStart(4)}s`;
const say = (...a) => console.log(ts(), ...a);

const pw = process.env.PW_DIR ? await import(pathToFileURL(join(process.env.PW_DIR, 'node_modules/playwright/index.mjs')).href) : await import('playwright');
if (!argv.includes('--khong-build')) {
  const r = spawnSync(process.execPath, ['build.mjs', '--demo'], { cwd: root, stdio: 'ignore' });
  if (r.status) throw new Error('build --demo hỏng');
}
const EXT = join(root, 'dist', 'demo-nhieu-tab');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const srv = startServer({ httpsPort: 8443, httpPort: 8080 });
const prof = mkdtempSync(join(tmpdir(), 'demo-nhieu-tab-'));
const ctx = await pw.chromium.launchPersistentContext(prof, {
  channel: 'chromium',
  headless: !HIEN,
  viewport: { width: 1000, height: 720 },
  args: [
    `--disable-extensions-except=${EXT}`,
    `--load-extension=${EXT}`,
    '--host-rules=MAP bgi.mplis.gov.vn:443 127.0.0.1:8443, MAP authen.mplis.gov.vn:443 127.0.0.1:8443, MAP bgi.mplis.gov.vn:80 127.0.0.1:8080, MAP authen.mplis.gov.vn:80 127.0.0.1:8080',
    '--ignore-certificate-errors',
  ],
});

let sw = null;
async function layBoChayNen(cu) {
  for (let i = 0; i < 150; i++) {
    // bộ chạy nền MV3 chỉ dậy khi có việc: tải lại tiện ích xong mà chưa thấy → mở một trang của tiện ích cho nó dậy
    if (cu && i === 15) {
      const pg = await ctx.newPage();
      await pg.goto(cu.url().replace('/background.js', '/sidepanel/index.html')).catch(() => {});
      setTimeout(() => void pg.close().catch(() => {}), 3000);
    }
    for (const w of ctx.serviceWorkers()) {
      if (w === cu || !w.url().endsWith('/background.js')) continue;
      try {
        if (await w.evaluate(() => !!globalThis.__avDemo)) return w;
      } catch (e) {}
    }
    await sleep(200);
  }
  throw new Error('không thấy bộ chạy nền của tiện ích (bản --demo?)');
}
sw = await layBoChayNen(null);
await sw.evaluate(() => globalThis.__avDemo.ghimSan);
// ghi lại tab mới lúc tạo (opener, địa chỉ đang tới) để soát cửa sổ in có vào kho của tab mở nó không
await sw.evaluate(() => {
  globalThis.__taoTab = [];
  chrome.tabs.onCreated.addListener((t) => globalThis.__taoTab.push({ id: t.id, op: t.openerTabId, di: t.pendingUrl || t.url || '' }));
});
say('tiện ích đã nạp');

// số tab Chrome → tài khoản đúng của tab đó
const dung = new Map();
const vai = new Map();
async function gan() {
  await sw.evaluate(async () => {
    for (const t of await chrome.tabs.query({ url: ['https://bgi.mplis.gov.vn/*'] }))
      await chrome.scripting.executeScript({ target: { tabId: t.id }, world: 'MAIN', func: (id) => (window.__tabId = id), args: [t.id] }).catch(() => {});
  });
}
async function trangCua(id) {
  for (const p of ctx.pages()) {
    try {
      if ((await p.evaluate(() => window.__tabId)) === id) return p;
    } catch (e) {}
  }
  return null;
}
async function soTab(page) {
  await gan();
  return page.evaluate(() => window.__tabId);
}
async function dangNhap(page, u) {
  await page.goto('https://bgi.mplis.gov.vn/dc/Home/XuLyCongViec');
  if (page.url().includes('authen.mplis.gov.vn')) {
    await page.click(`#dn-${u.split('.')[1].split('_')[0]}`);
    await page.waitForURL(/bgi\.mplis\.gov\.vn\/dc\/Home\/XuLyCongViec/, { timeout: 20000 });
  }
  await page.waitForFunction(() => window.__st && window.__st.whoami, null, { timeout: 20000 });
}
async function moThem(mainId) {
  const id = await sw.evaluate(async (m) => {
    const t = await chrome.tabs.get(m);
    const an = await globalThis.__avDemo.isGhim(m);
    return globalThis.__avDemo.moPhu(t, an, String(t.url).split('#')[0]);
  }, mainId);
  if (id == null) throw new Error('không mở được tab chạy thêm');
  for (let i = 0; i < 80; i++) {
    const p = (await sw.evaluate(() => globalThis.__avDemo.dsPhu())).find((x) => x.tabId === id);
    if (p && p.st === 'ok') return id;
    if (p && p.st === 'loi') throw new Error('tab chạy thêm lỗi: ' + p.msg);
    await sleep(250);
  }
  throw new Error('tab chạy thêm không vào được VBDLIS');
}

// ---- dựng thế chạy ----
const pLD = await ctx.newPage();
await dangNhap(pLD, LD);
const idLD = await soTab(pLD);
const g = await sw.evaluate((id) => globalThis.__avDemo.ghim(id), idLD);
if (!g.ok) throw new Error('ghim hỏng: ' + g.error);
await pLD.waitForFunction(() => window.__st && window.__st.whoami, null, { timeout: 20000 });
dung.set(idLD, LD);
vai.set(idLD, 'tab Lãnh đạo (đã ghim)');
say('tab Lãnh đạo đăng nhập + ghim xong');
const moiTrang = ctx.waitForEvent('page');
await sw.evaluate((op) => chrome.tabs.create({ url: 'chrome://newtab/', openerTabId: op }), idLD); // như bấm Cmd+T ở tab Lãnh đạo
const pCV = await moiTrang;
await dangNhap(pCV, CV);
const idCV = await soTab(pCV);
dung.set(idCV, CV);
vai.set(idCV, 'tab Chuyên viên (kho chung)');
say('tab Chuyên viên đăng nhập xong');
for (const [m, u, ten] of [
  [idCV, CV, 'Chuyên viên'],
  [idLD, LD, 'Lãnh đạo'],
]) {
  for (let k = 1; k <= THEM; k++) {
    const id = await moThem(m);
    dung.set(id, u);
    vai.set(id, `tab chạy thêm ${k} của ${ten}`);
    say(`mở tab chạy thêm ${k} của ${ten}: vào VBDLIS được`);
  }
}

// ---- chạy ----
const chanBan = new Map(); // số tab → { lần kiểm, lỗi theo kênh }
const KENH = (s) => s.split(' ')[0];
function kiem(st, u) {
  const loi = [];
  if (!st) return ['không đọc được trang'];
  if (st.page !== u) loi.push(`trang ${st.page}`);
  if (st.whoami && st.whoami !== u) loi.push(`whoami ${st.whoami}`);
  if (st.chuong && !String(st.chuong).startsWith(u + ':')) loi.push(`chuông ${st.chuong}`);
  if (st.cfg && st.cfg !== u) loi.push(`cấu-hình ${st.cfg}`);
  if (st.ds != null && st.ds !== USERS[u].hoSo) loi.push(`danh-sách ${st.ds}`);
  if (st.ws && String(st.ws).replace(/^poll:/, '') !== u) loi.push(`websocket ${st.ws}`);
  if (st.worker && st.worker !== u) loi.push(`worker ${st.worker}`);
  if (st.khung && st.khung !== u) loi.push(`khung-con ${st.khung}`);
  if (st.in && st.in !== u) loi.push(`cửa-sổ-in ${st.in}`);
  if (st.bn && st.bn !== '-' && st.bn !== u) loi.push(`biên-nhận-vừa-tiếp-nhận ${st.bn}`);
  return loi;
}
async function chup() {
  await gan();
  for (const [id, u] of dung) {
    const p = await trangCua(id);
    const st = p ? await p.evaluate(() => window.__st || null).catch(() => null) : null;
    const r = chanBan.get(id) || { n: 0, loi: {} };
    r.n++;
    for (const l of kiem(st, u)) {
      const k = KENH(l);
      if (!r.loi[k]) {
        r.loi[k] = { lan: 0, dau: l, at: ts() };
        say(`LẪN  ${vai.get(id)}: ${l}`);
      }
      r.loi[k].lan++;
    }
    chanBan.set(id, r);
  }
}
async function khoChung() {
  const ck = await sw.evaluate(async () => (await chrome.cookies.getAll({ domain: 'mplis.gov.vn' })).map((c) => [c.name, c.value]));
  const auth = ck.filter(([n]) => n === '.AspNet.ApplicationCookie').map(([, v]) => srv.whose(v) || 'không rõ');
  const ses = ck.filter(([n]) => n === 'ASP.NET_SessionId').map(([, v]) => srv.sessOf(v) || 'không rõ');
  return { auth, ses };
}
async function khoRieng() {
  const r = await sw.evaluate(async () => chrome.storage.local.get(['ghimJar', 'phuJar', 'phuTt']));
  const out = [];
  const of = (jar) => ({
    auth: (jar || []).filter((c) => c.name === '.AspNet.ApplicationCookie').map((c) => srv.whose(c.value) || 'không rõ'),
    ses: (jar || []).filter((c) => c.name === 'ASP.NET_SessionId').map((c) => srv.sessOf(c.value) || 'không rõ'),
  });
  out.push({ kho: 'ghim', ...of(r.ghimJar) });
  for (const p of r.phuTt || []) out.push({ kho: `tab chạy thêm ô ${p.slot}`, tab: p.tabId, ...of((r.phuJar || {})[p.slot]) });
  return out;
}
const khoLech = [];
async function soatKho(luc) {
  const c = await khoChung();
  if (c.auth.some((x) => x !== CV) || c.ses.some((x) => x !== CV)) {
    khoLech.push({ luc, ...c });
    say(`LẪN  kho cookie chung (của tab Chuyên viên): đăng nhập ${c.auth.join(',')} · phiên ${c.ses.join(',')}`);
  }
  for (const k of await khoRieng()) {
    const u = k.kho === 'ghim' ? LD : dung.get(k.tab);
    if (k.auth.some((x) => x !== u) || k.ses.some((x) => x !== u)) {
      khoLech.push({ luc, ...k, dung: u });
      say(`LẪN  kho ${k.kho}: đăng nhập ${k.auth.join(',')} · phiên ${k.ses.join(',')} (đúng ${u})`);
    }
  }
}

say(`chạy ${GIAY} giây: ${dung.size} tab, mỗi trang gọi máy chủ 2 giây một lần`);
const t0 = Date.now();
let vong = 0;
let taiLaiTienIch = false;
let khe = null; // [lúc mất luật, lúc đặt lại] của lần mô phỏng tải lại
let inXong = false;
while (Date.now() - t0 < GIAY * 1000) {
  vong++;
  await gan();
  for (const id of dung.keys()) {
    const p = await trangCua(id);
    if (!p) continue;
    try {
      if (vong % 2 === 0) await p.click('#btnTn', { timeout: 3000 }); // tiếp nhận: VBDLIS ghi bienNhanVuaTiepNhan
      if (vong % 5 === 0) await p.reload({ timeout: 20000 }); // tải lại: cookie đăng nhập đổi giá trị, phiên mới…
      if (!inXong && vong === 3) await p.click('#btnIn', { timeout: 3000 }); // cửa sổ in (tab mới do tab này mở)
    } catch (e) {}
  }
  if (vong === 3) inXong = true;
  if (vong === 5) {
    const tt = await sw.evaluate(() => globalThis.__taoTab || []).catch(() => []);
    for (const t of tt.filter((x) => x.op != null)) say(`tab mới ${t.id} do tab ${t.op} mở, lúc tạo đang tới: ${t.di || '(trống)'}`);
  }
  await sleep(2500);
  await chup();
  await soatKho(ts());
  if (!taiLaiTienIch && Date.now() - t0 > (GIAY * 1000) / 2) {
    taiLaiTienIch = true;
    // Playwright không theo được bộ chạy nền sau chrome.runtime.reload() (trang tiện ích bị chặn ERR_BLOCKED_BY_CLIENT) → mô phỏng điều
    // tải lại làm: mất hết luật cookie của phiên một lúc (các trang vẫn gọi máy chủ), rồi bộ chạy nền mới đặt lại luật từ kho đã lưu
    // TAI_LAI_TRONG: như tiện ích tự tải lại (để trống tab mang kho riêng trước); không thì như tải lại ở chrome://extensions
    const k0 = Date.now();
    const tr = await sw.evaluate(([ms, trong]) => globalThis.__avDemo.moPhongTaiLai(ms, trong), [MAT_LUAT, !argv.includes('--tai-lai-ngoai')]);
    khe = [k0, Date.now()];
    const ds = await sw.evaluate(() => globalThis.__avDemo.dsPhu());
    const sau = await sw.evaluate(async () => (await chrome.declarativeNetRequest.getSessionRules()).length);
    say(`mô phỏng tiện ích ${argv.includes('--tai-lai-ngoai') ? 'bị tải lại từ ngoài' : 'tự tải lại'}: mất ${tr} luật cookie ${MAT_LUAT / 1000} giây, đặt lại ${sau} luật, ${ds.length} tab chạy thêm còn giữ`);
  }
}

// ---- yêu cầu máy chủ nhận được, theo từng tab ----
const theoTab = new Map();
for (const r of srv.reqs) {
  const u = dung.get(r.tab);
  if (!u) continue;
  const x = theoTab.get(r.tab) || { n: 0, sai: 0, chua: 0, vd: null, khe: 0 };
  x.n++;
  if (r.u == null) x.chua++;
  else if ((r.u !== u || r.au !== u) && khe && r.t >= khe[0] && r.t <= khe[1]) x.khe++;
  else if (r.u !== u || r.au !== u) {
    x.sai++;
    if (!x.vd) x.vd = `${new Date(r.t).toLocaleTimeString('vi-VN')} ${r.path}: máy chủ thấy ${r.au}/${r.u}`;
  }
  theoTab.set(r.tab, x);
}

// ---- ảnh + báo cáo ----
await gan();
for (const [id] of dung) {
  const p = await trangCua(id);
  if (p) await p.screenshot({ path: join(OUT, `tab-${id}.png`) }).catch(() => {});
}
const dong = [];
dong.push(`Demo nhiều tab · ${new Date().toLocaleString('vi-VN')} · ${GIAY} giây · ${dung.size} tab · ${srv.dem.req} yêu cầu · ${srv.dem.dangNhap} lần đăng nhập · cookie đăng nhập đổi ${srv.dem.xoay} lần`);
dong.push('');
let tong = 0;
for (const [id, u] of dung) {
  const r = chanBan.get(id) || { n: 0, loi: {} };
  const q = theoTab.get(id) || { n: 0, sai: 0, chua: 0 };
  const loi = Object.entries(r.loi);
  tong += loi.length + (q.sai ? 1 : 0);
  dong.push(`${vai.get(id)} · ${u}`);
  dong.push(`  máy chủ nhận ${q.n} yêu cầu: sai tài khoản ${q.sai}, chưa đăng nhập ${q.chua}${q.khe ? `, đi bằng cookie kho chung trong lúc tiện ích đang tải lại ${q.khe}` : ''}${q.vd ? ` · vd ${q.vd}` : ''}`);
  dong.push(loi.length ? loi.map(([k, v]) => `  LẪN ${k}: ${v.lan}/${r.n} lần kiểm, đầu tiên lúc ${v.at} (${v.dau})`).join('\n') : `  trang: đúng tài khoản cả ${r.n} lần kiểm`);
}
dong.push('');
dong.push(khoLech.length ? `Kho cookie lẫn ${khoLech.length} lần kiểm: ${JSON.stringify(khoLech.slice(0, 3))}` : 'Kho cookie (chung + từng tab): đúng tài khoản mọi lần kiểm');
const lp = srv.log.filter((x) => x.k === 'lan-phien').length;
const it = srv.log.filter((x) => x.k === 'invalid-token').length;
dong.push(`Máy chủ: lẫn phiên ${lp} lần, Invalid Token ${it} lần`);
dong.push('');
dong.push(tong || khoLech.length || lp ? 'KẾT LUẬN: CÒN LẪN (xem từng kênh ở trên)' : 'KẾT LUẬN: các tab chạy cùng lúc, không tab nào lẫn tài khoản');
const kheN = [...theoTab.values()].reduce((s, x) => s + (x.khe || 0), 0);
if (kheN) dong.push(`  riêng lúc tiện ích bị tải lại từ ngoài: ${kheN} yêu cầu của tab mang kho riêng đi bằng cookie kho chung trong ${MAT_LUAT / 1000} giây chưa có luật; sau đó kho không nhận cookie lạ, trang được tải lại`);
const text = dong.join('\n');
writeFileSync(join(OUT, 'bao-cao.txt'), text + '\n');
writeFileSync(join(OUT, 'ket-qua.json'), JSON.stringify({ tabs: [...dung].map(([id, u]) => ({ id, u, vai: vai.get(id), trang: chanBan.get(id), mayChu: theoTab.get(id) })), khoLech, log: srv.log.slice(0, 200) }, null, 1));
console.log('\n' + text + `\n\nẢnh + báo cáo: ${OUT}`);
await ctx.close();
srv.close();
rmSync(prof, { recursive: true, force: true });
process.exit(0);
