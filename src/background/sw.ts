// Bộ chạy nền (service worker).
// - Chuyển lệnh của máy điền tới các khung của trang VBDLIS (bộ điền filler.js, thư viện np-lib.js, page-setter.js).
// - Giữ trạng thái đang chạy của từng tab (chrome.storage.session) cho bảng bên đọc.
// - Bấm biểu tượng tiện ích → mở bảng bên.
// Phần định tuyến `vbdlis-ln-*` giữ đúng hành vi của background.js bản 1.0.3.

import { boGhim, datLaiGhim, ghim, initGhim, isGhim, moLaiGhim, tabGhimChinh } from './ghim';
import { K_DO, demoTat, initKheLuat } from './khe-luat';
import { CAN_DN, datLaiPhu, dsPhu, initPhu, khiPhuDoi, moPhu, phuOf } from './phu';
import { DEMO } from '../shared/demo';
import { noiTabDangMo } from './noi-tab';
import { capNhatMoi, liveBan, nenTaiLai, type CapNhat } from '../shared/cap-nhat';
import type { Live } from '../shared/protocol';
import { K_LEASE, K_PHANH, K_PHU_LOI, K_SOTAB, NHIEU_TAB_BAT, applyLease, claimMore, dropTab, maxTabChay, phanhNhieuTab, tabMuon, type LeaseMap, type Phanh } from '../shared/lease';

declare function importScripts(...urls: string[]): void;
declare const vbdlisPageSetter: (...a: any[]) => any;
declare const vbdlisFireSelect2: (...a: any[]) => any;
declare const vbdlisArmFile: (...a: any[]) => any;

importScripts('page-setter.js'); // vbdlisPageSetter, vbdlisFireSelect2, vbdlisArmFile (chạy trong trang)

const VBDLIS = /^https:\/\/bgi\.mplis\.gov\.vn\//i;
const liveKey = (tabId: number) => `live:${tabId}`;

// ghim tài khoản vào tab (kho cookie riêng theo tab); nạp máy điền vào tab sau khi luật của tab đã ghim đặt lại xong
initKheLuat(); // ghi lúc gửi từng yêu cầu: khoảng hở luật lúc tiện ích tải lại (src/background/khe-luat.ts)
const ghimSan = Promise.all([initGhim(), initPhu()]).then(async () => {
  await chrome.storage.local.remove(K_DO).catch(() => {}); // tab để trống trước khi tự tải lại: đã mở lại
}); // luật cookie của tab đã ghim + các tab chạy thêm

/**
 * tải lại tiện ích (tự cập nhật / bấm Cập nhật). Luật cookie theo tab mất tới khi bộ chạy nền mới đặt lại → trước đó để trống các tab mang kho
 * riêng (không gửi yêu cầu bằng cookie kho chung, không có Set-Cookie của chúng rơi vào kho chung), bộ chạy nền mới mở lại trang cũ.
 */
async function trongTabRieng() {
  const ids = [await tabGhimChinh(), ...(await dsPhu()).map((p) => p.tabId)].filter((x): x is number => x != null);
  const tabs: Record<string, string> = {};
  for (const id of ids) {
    const t = await chrome.tabs.get(id).catch(() => null);
    if (t && t.url && VBDLIS.test(t.url)) tabs[String(id)] = t.url;
  }
  if (!Object.keys(tabs).length) return {};
  await chrome.storage.local.set({ [K_DO]: { at: Date.now(), tabs } });
  await Promise.all(Object.keys(tabs).map((id) => chrome.tabs.update(Number(id), { url: 'about:blank' }).catch(() => {})));
  await new Promise((r) => setTimeout(r, 400));
  return tabs;
}
async function taiLaiAnToan() {
  const tabs = await trongTabRieng().catch(() => ({}) as Record<string, string>);
  chrome.runtime.reload();
  // còn chạy tới đây = không tải lại được → mở lại các trang vừa để trống
  setTimeout(() => {
    for (const [id, url] of Object.entries(tabs)) void chrome.tabs.update(Number(id), { url }).catch(() => {});
    void chrome.storage.local.remove(K_DO).catch(() => {});
  }, 5000);
}

// bản demo: kịch bản thử (dev/nhieu-tab-demo/run.mjs) gọi thẳng ghim / mở tab chạy thêm, mô phỏng tiện ích tải lại
if (DEMO)
  (globalThis as unknown as Record<string, unknown>).__avDemo = {
    ghim,
    boGhim,
    moPhu,
    dsPhu,
    isGhim,
    ghimSan,
    /** như taiLaiAnToan (coTrong) hoặc tải lại kiểu khác: bộ chạy nền “tắt” + mất luật `ms` mili giây, rồi bộ chạy nền mới đặt lại luật */
    async moPhongTaiLai(ms: number, coTrong: boolean) {
      if (coTrong) await trongTabRieng();
      demoTat(true);
      const r = await chrome.declarativeNetRequest.getSessionRules();
      await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: r.map((x) => x.id) });
      await new Promise((ok) => setTimeout(ok, ms));
      demoTat(false);
      await Promise.all([datLaiGhim(), datLaiPhu()]);
      await chrome.storage.local.remove(K_DO);
      return r.length;
    },
  };
// nhiều tab đang tắt hẳn → tab chạy thêm còn mở từ bản trước thì đóng ngay khi bộ chạy nền khởi động
if (!NHIEU_TAB_BAT)
  void ghimSan.then(async () => {
    for (const p of await dsPhu()) await chrome.tabs.remove(p.tabId).catch(() => {});
    // danh sách tab phụ để trống hẳn: số tab cũ còn sót trong đó làm máy điền tưởng đang chạy nhiều tab (xin giữ chỗ TB, tab lạ tự chạy)
    await chrome.storage.local.set({ [K_MORE(false)]: [], [K_MORE(true)]: [] });
  });

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  void ghimSan.then(() => noiTabDangMo()); // vừa cài / nạp lại tiện ích: tab VBDLIS mở sẵn chưa có máy điền
});
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
void ghimSan.then(() => noiTabDangMo()); // bộ chạy nền vừa khởi động (cả lúc bật lại tiện ích, không có sự kiện onInstalled)

// ----- tự cập nhật (06/12): build.json trên đĩa khác bản đang chạy → máy rảnh thì tải lại tiện ích (xem src/shared/cap-nhat.ts) -----
const K_LOADED = 'buildLoaded'; // storage.session: mã bản đang chạy
const K_CN = 'capNhat'; // storage.session: bản mới đang chờ (bảng bên đọc)
const K_TU_CN = 'tuCapNhat'; // storage.local: tự cập nhật khi máy rảnh (mặc định bật)
async function diskBuild(): Promise<string> {
  try {
    const r = await fetch(chrome.runtime.getURL('build.json'), { cache: 'no-store' });
    return String(((await r.json()) as { id?: string }).id || '');
  } catch (e) {
    return '';
  }
}
let loadedP: Promise<string> | null = null;
function loadedBuild(): Promise<string> {
  if (!loadedP)
    loadedP = chrome.storage.session.get(K_LOADED).then(async (r) => {
      if (r[K_LOADED]) return String(r[K_LOADED]);
      const id = await diskBuild(); // lần khởi động đầu sau khi nạp: tệp trên đĩa chính là bản vừa nạp
      if (id) await chrome.storage.session.set({ [K_LOADED]: id });
      return id;
    });
  return loadedP;
}
void loadedBuild();
let cnAt = 0;
let cnBusy = false;
async function checkCapNhat(force = false): Promise<CapNhat | null> {
  const now = Date.now();
  if (cnBusy || (!force && now - cnAt < 15000)) return null;
  cnBusy = true;
  cnAt = now;
  try {
    const [loaded, disk, ses, loc] = await Promise.all([loadedBuild(), diskBuild(), (chrome.storage.session.get as any)(null) as Promise<Record<string, unknown>>, chrome.storage.local.get(K_TU_CN)]);
    const prev = (ses[K_CN] as CapNhat) || null;
    const cn = capNhatMoi(prev, loaded, disk, now);
    if (JSON.stringify(cn) !== JSON.stringify(prev)) await chrome.storage.session.set({ [K_CN]: cn });
    const lives = Object.entries(ses)
      .filter(([k, v]) => k.startsWith('live:') && v)
      .map(([, v]) => v as Partial<Live>);
    if (nenTaiLai(cn, lives, now, loc[K_TU_CN] !== false)) void taiLaiAnToan();
    return cn;
  } finally {
    cnBusy = false;
  }
}

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(liveKey(tabId)).catch(() => {});
  capNotify(tabId, false);
  void boTabChay(tabId); // nhiều tab: tab đóng thì thôi là tab Tự động phụ, nhả các TB nó giữ
});

// ----- nhiều tab chạy Tự động cùng lúc (06/12, xem src/shared/lease.ts) -----
// tbAutoTab(An) = tab chính (tab bạn bật Tự động); tbAutoMore(An) = các tab phụ bộ chạy nền mở theo “Số tab chạy”. Mọi lần đổi chạy lần lượt.
const K_MORE = (an: boolean) => (an ? 'tbAutoMoreAn' : 'tbAutoMore');
let chayQ: Promise<unknown> = Promise.resolve();
function lanLuot<T>(f: () => Promise<T>): Promise<T> {
  const p = chayQ.then(f, f);
  chayQ = p.then(
    () => {},
    () => {}
  );
  return p;
}
function giuCho(tabId: number, ids: string[]) {
  return lanLuot(async () => {
    const cur = ((await chrome.storage.local.get(K_LEASE))[K_LEASE] as LeaseMap) || {};
    const r = applyLease(cur, tabId, ids, Date.now(), () => true); // tab đóng đã bỏ ở onRemoved; tab treo thì hết hạn
    await chrome.storage.local.set({ [K_LEASE]: r.map });
    return { ok: true, giu: r.ok, no: r.no };
  });
}
function boTabChay(tabId: number) {
  return lanLuot(async () => {
    const st = await chrome.storage.local.get([K_LEASE, K_MORE(false), K_MORE(true)]);
    const set: Record<string, unknown> = {};
    const lm = (st[K_LEASE] as LeaseMap) || {};
    if (Object.values(lm).some((e) => e.tab === tabId)) set[K_LEASE] = dropTab(lm, tabId);
    for (const an of [false, true]) {
      const m = (st[K_MORE(an)] as number[]) || [];
      if (m.includes(tabId)) set[K_MORE(an)] = m.filter((x) => x !== tabId);
    }
    if (Object.keys(set).length) await chrome.storage.local.set(set);
  });
}
// tab này dùng tùy chọn của cửa sổ ẩn danh không: cửa sổ ẩn danh, tab đã ghim tài khoản, hoặc tab chạy thêm của một tab chính như vậy
async function ctxAn(tab: chrome.tabs.Tab | undefined | null): Promise<boolean> {
  if (!tab || tab.id == null) return false;
  const p = await phuOf(tab.id);
  if (p) return p.an;
  return !!tab.incognito || (await isGhim(tab.id));
}
// mở thêm một tab chạy: cửa sổ riêng, PHIÊN ĐĂNG NHẬP RIÊNG (src/shared/phu.ts). Tab vào được VBDLIS mới thành tab Tự động phụ (khiPhuDoi)
async function themTabChay(main: chrome.tabs.Tab, an: boolean) {
  const st = await chrome.storage.local.get('tbListUrl');
  const url = VBDLIS.test(String(st.tbListUrl || '')) ? String(st.tbListUrl) : VBDLIS.test(main.url || '') ? String(main.url) : '';
  if (!url) return;
  await moPhu(main, an, url);
}
khiPhuDoi((sau) => {
  if (sau.st === 'ok')
    void lanLuot(async () => {
      const m = ((await chrome.storage.local.get(K_MORE(sau.an)))[K_MORE(sau.an)] as number[]) || [];
      if (!m.includes(sau.tabId)) await chrome.storage.local.set({ [K_MORE(sau.an)]: [...m, sau.tabId] });
    });
  // không vào được VBDLIS → ghi lý do cho bảng bên, đóng tab đó; 5 phút sau mới thử mở lại (dongBoTab)
  if (sau.st === 'loi') {
    void chrome.storage.session.set({ [K_PHU_LOI]: { at: Date.now(), msg: sau.msg, dung: sau.msg === CAN_DN } }); // cần đăng nhập mà cửa sổ bị đóng → thôi hẳn tới khi chọn lại Số tab chạy
    void chrome.tabs.remove(sau.tabId).catch(() => {});
  }
});
// bớt một tab chạy: thôi là tab Tự động (máy điền dừng lượt đang chạy); tab chạy thêm tiện ích tự mở thì rảnh là đóng.
// (07/12) tab bạn tự mở (tab chính cũ thành tab phụ, tab phụ kiểu cũ) KHÔNG đóng: trước đây bị đóng sau ≤ 60 giây (tab Chuyên viên mất 06/12)
async function botTabChay(id: number, an: boolean) {
  await lanLuot(async () => {
    const m = ((await chrome.storage.local.get(K_MORE(an)))[K_MORE(an)] as number[]) || [];
    await chrome.storage.local.set({ [K_MORE(an)]: m.filter((x) => x !== id) });
  });
  if (!(await phuOf(id))) return;
  let lan = 0;
  const thu = async () => {
    const live = (await chrome.storage.session.get(liveKey(id)))[liveKey(id)] as Live | undefined;
    if (!liveBan(live) || ++lan >= 20) return void chrome.tabs.remove(id).catch(() => {});
    setTimeout(() => void thu(), 3000);
  };
  setTimeout(() => void thu(), 3000);
}
// giữ số tab chạy đúng “Số tab chạy” (Cài đặt): tab chính báo số việc còn lại + số TB tạm hoãn mỗi 10 giây. Mỗi lần chỉ thêm / bớt MỘT tab,
// cách nhau ≥ 20 giây; tab đang đăng nhập chưa xong thì chưa mở tab kế. Phanh: từ lúc có tab chạy thêm mà TB tạm hoãn tăng ≥ 3 → về một tab
// (lần thử 06/12: 5 tab chung phiên làm 17 TB tạm hoãn trong 20 phút mà không gì chặn lại).
let dbAt = 0;
let dbBusy = false;
async function dongBoTab(main: number, viec: number | null, hoan: number | null) {
  if (dbBusy || Date.now() - dbAt < 20000) return;
  dbBusy = true;
  try {
    const t = await chrome.tabs.get(main).catch(() => null);
    if (!t || t.id == null) return;
    const an = await ctxAn(t);
    const kMain = an ? 'tbAutoTabAn' : 'tbAutoTab';
    const st = await chrome.storage.local.get([K_SOTAB, K_MORE(an), kMain]);
    if (Number(st[kMain]) !== main) return; // chỉ tab chính quyết số tab
    const ses = await chrome.storage.session.get([K_PHANH, K_PHU_LOI]);
    let phanh = (ses[K_PHANH] as Phanh) || null;
    const loi = ses[K_PHU_LOI] as { at: number; dung?: boolean } | undefined;
    const now = Date.now();
    const open = new Set((await chrome.tabs.query({})).map((x) => x.id));
    const moi = (await dsPhu()).filter((p) => open.has(p.tabId));
    // tab chạy thêm không thuộc tab chính này (mở từ tab khác – vd. tab Lãnh đạo bị nhận nhầm vai trò) → đóng
    const la = moi.find((p) => p.an !== an || p.main !== main);
    if (la) {
      dbAt = now;
      await botTabChay(la.tabId, la.an);
      return;
    }
    const ps = moi;
    const more = ((st[K_MORE(an)] as number[]) || []).filter((x) => open.has(x));
    // tab phụ kiểu cũ (chung phiên với tab chính, không có kho riêng) → bỏ
    const cu = more.find((id) => !ps.some((p) => p.tabId === id));
    if (cu != null) {
      dbAt = now;
      await botTabChay(cu, an);
      return;
    }
    if (ps.length && phanh && !phanh.on && hoan != null && phanhNhieuTab(phanh.base, hoan)) {
      phanh = { ...phanh, on: true, at: now };
      await chrome.storage.session.set({ [K_PHANH]: phanh });
      chrome.notifications.create('phu-phanh', { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: 'auto-vbdlis', message: 'TB tạm hoãn tăng · đã về một tab', priority: 2 });
    }
    const nav = navigator as Navigator & { deviceMemory?: number };
    const want = NHIEU_TAB_BAT && !(phanh && phanh.on) ? tabMuon(st[K_SOTAB], viec, maxTabChay(nav.deviceMemory, nav.hardwareConcurrency)) : 1;
    if (want == null) return;
    const okN = ps.filter((p) => p.st === 'ok').length;
    if (okN > want - 1) {
      dbAt = now;
      const bo = ps.filter((p) => p.st === 'ok').sort((a, b) => b.slot - a.slot)[0];
      await botTabChay(bo.tabId, an);
      return;
    }
    if (ps.some((p) => p.st === 'dn' || p.st === 'cho')) return; // một tab đang đăng nhập → chưa mở tab kế
    if (okN < want - 1 && !(loi && (loi.dung || now - loi.at < 5 * 60 * 1000))) {
      dbAt = now;
      if (!phanh && hoan != null) await chrome.storage.session.set({ [K_PHANH]: { base: hoan, on: false, at: now } as Phanh });
      await themTabChay(t, an);
    }
  } catch (e) {
    // không mở được cửa sổ (vd. ẩn danh chưa cho phép) → thôi, lần báo sau thử lại
  } finally {
    dbBusy = false;
  }
}

// ----- VBDLIS hiện hộp “Xác thực người dùng”: báo ra ngoài Chrome để người dùng quay lại tự giải -----
const CAP_ID = 'cap:';
function capNotify(tabId: number, on: boolean) {
  try {
    if (!on) chrome.notifications.clear(CAP_ID + tabId);
    else
      chrome.notifications.create(CAP_ID + tabId, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/icon128.png'),
        title: 'auto-vbdlis',
        message: 'Chờ xác thực',
        requireInteraction: true,
        priority: 2,
      });
  } catch (e) {}
}
chrome.notifications.onClicked.addListener((id) => {
  if (!id.startsWith(CAP_ID)) return;
  const tabId = Number(id.slice(CAP_ID.length));
  chrome.tabs
    .update(tabId, { active: true })
    .then((t) => t && chrome.windows.update(t.windowId, { focused: true }))
    .catch(() => {});
});
// trang rời VBDLIS → trạng thái của tab đó không còn đúng
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === 'loading' && tab && !VBDLIS.test(tab.url || '')) {
    chrome.storage.session.remove(liveKey(tabId)).catch(() => {});
    capNotify(tabId, false);
  }
});

// Lỗi của Chrome → câu tiếng Việt dễ hiểu
function friendlyError(e: any): string {
  const m = String((e && e.message) || e);
  if (/Cannot access|must request permission|Missing host permission|cannot be scripted/i.test(m)) return 'Tiện ích chưa có quyền trên trang này. Tải lại trang VBDLIS.';
  if (/No tab with id|Frame with ID|was removed|No frame/i.test(m)) return 'Trang vừa tải lại hoặc đã đóng.';
  return m;
}

// Chạy bộ điền trong các khung của tab, trả kết quả thô (kèm frameId).
// allFrames tự bỏ qua khung không có quyền; chỉ khi chèn file thất bại mới chạy riêng khung chính.
// Lệnh đã bắt đầu chạy thì KHÔNG chạy lại (tránh bấm "Thêm thửa đất" hai lần).
async function execRaw(tabId: number, msg: any) {
  let allFrames = true;
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['filler.js'] });
  } catch (e) {
    allFrames = false;
    await chrome.scripting.executeScript({ target: { tabId }, files: ['filler.js'] });
  }
  return chrome.scripting.executeScript({
    target: { tabId, allFrames },
    func: (m: any) => ((window as any).__vbdlisCl ? (window as any).__vbdlisCl.run(m) : null),
    args: [msg],
  });
}

// Ô chọn select2 mà trang chỉ nghe sự kiện "select2:select" → bắn sự kiện đó trong trang
async function fireSelect2(tabId: number, label: string) {
  const res: any[] = await execRaw(tabId, { type: 'vbdlis-ln-act', action: 'markSelect', label });
  const hits = res.filter((r) => r && r.result && r.result.ok);
  if (hits.length !== 1) return [{ ok: false, why: hits.length ? 'thấy nhiều ô ' + label : 'không thấy ô ' + label }];
  const hit = hits[0];
  const [p] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [hit.frameId] },
    world: 'MAIN',
    func: vbdlisFireSelect2,
    args: [hit.result.id],
  });
  return [p && p.result];
}

// Chạy trong các khung, kèm bước 2 cho lệnh điền.
async function runInFrames(tabId: number, msg: any) {
  const res: any[] = await execRaw(tabId, msg);
  // Bước 2: ô ngày / ô số "m²" / ô trang không giữ giá trị → điền bằng thư viện của trang rồi kiểm tra lại
  if (msg.type === 'vbdlis-ln-fill') {
    for (const r of res) {
      const out = r && r.result;
      if (!out || !out.retry || !out.retry.length) continue;
      try {
        const [p] = await chrome.scripting.executeScript({
          target: { tabId, frameIds: [r.frameId] },
          world: 'MAIN',
          func: vbdlisPageSetter,
          args: [out.retry],
        });
        const [v] = await chrome.scripting.executeScript({
          target: { tabId, frameIds: [r.frameId] },
          func: (t: any, m: any) => ((window as any).__vbdlisCl ? (window as any).__vbdlisCl.verify(t, m) : null),
          args: [out.token, (p && p.result) || []],
        });
        if (v && v.result) r.result = v.result;
      } catch (e) {
        // không kiểm tra được → các ô của bước 2 coi như CHƯA chắc chắn
        for (const it of out.retry) {
          const x = out.results[it.idx];
          if (x) {
            x.ok = false;
            x.msg = 'chưa kiểm tra được (' + friendlyError(e) + ')';
          }
        }
      }
    }
  }
  return res.map((r) => r && r.result).filter(Boolean);
}

// tiếng “ting” khi máy điền dừng chờ mà trang chưa cho phát tiếng (trang vừa tải lại): trang ẩn offscreen.html phát
let offscreenReady: Promise<void> | null = null;
async function beepOffscreen(kind: string) {
  if (!chrome.offscreen) return { ok: false, error: 'trình duyệt chưa hỗ trợ trang ẩn (offscreen)' };
  // Chrome tự đóng trang ẩn phát tiếng sau một lúc im lặng → lần gửi sau lỗi → tạo lại trang ẩn rồi gửi lại 1 lần
  let err = '';
  for (let lan = 0; lan < 2; lan++) {
    try {
      if (!offscreenReady)
        offscreenReady = chrome.offscreen
          .createDocument({ url: 'offscreen.html', reasons: ['AUDIO_PLAYBACK' as chrome.offscreen.Reason], justification: 'Phát tiếng báo khi tiện ích dừng chờ người dùng' })
          .catch((e) => {
            // đã có sẵn (service worker vừa khởi động lại) → dùng luôn
            if (!/single offscreen|already|only one/i.test(String((e && e.message) || e))) throw e;
          });
      await offscreenReady;
      const r = await chrome.runtime.sendMessage({ type: 'vbdlis-ln-offscreen-beep', kind: kind === 'bad' ? 'bad' : 'ok' });
      if (r && r.ok) return r;
      err = (r && r.error) || 'trang ẩn không trả lời';
    } catch (e: any) {
      err = String((e && e.message) || e);
    }
    offscreenReady = null;
  }
  return { ok: false, error: err };
}

async function handle(msg: any, sender: chrome.runtime.MessageSender): Promise<any> {
  const tab = sender.tab;
  const tabId = tab ? tab.id : null;
  switch (msg.type) {
    // ----- trạng thái đang chạy của máy điền (lớp nối) -----
    case 'vdn-live': {
      if (tabId == null) return { ok: false };
      const key = liveKey(tabId);
      const prev = (await chrome.storage.session.get(key))[key] as { captcha?: any } | undefined;
      // tab đã ghim tài khoản: coi như cửa sổ ẩn danh (tùy chọn riêng tbOptsAn) dù nằm ở cửa sổ thường
      const g = await isGhim(tabId);
      const ph = await phuOf(tabId);
      await chrome.storage.session.set({ [key]: { ...msg.live, tabId, windowId: tab.windowId, incog: ph ? ph.an : !!tab.incognito || g, ghim: g, phu: ph ? ph.slot : 0 } });
      // chỉ báo ra ngoài Chrome khi máy điền đang chờ và bộ tự giải không xong (auto = đang tự kéo)
      const cap = msg.live && msg.live.captcha;
      const help = !!(cap && cap.resume && !cap.auto);
      const prevHelp = !!(prev && prev.captcha && prev.captcha.resume && !prev.captcha.auto);
      if (help && !prevHelp) capNotify(tabId, true);
      else if (!help && prevHelp) capNotify(tabId, false);
      void checkCapNhat(); // máy điền báo trạng thái thường xuyên → xét bản mới (tối đa 15 giây một lần)
      return { ok: true };
    }
    // ----- máy điền hỏi -----
    case 'vbdlis-ln-shown':
      return { ok: true }; // bản mới không có ẩn/hiện bảng trong trang
    case 'vbdlis-ln-whoami':
      return { ok: true, tabId, incognito: await ctxAn(tab) };
    case 'vbdlis-ln-claim': {
      // bật Tự động ở tab này → tab này là tab chính (cửa sổ ẩn danh giữ tab riêng). Đang chạy nhiều tab: tab chính cũ thành tab phụ
      if (tabId == null) return { ok: false };
      const an = await ctxAn(tab);
      const kMain = an ? 'tbAutoTabAn' : 'tbAutoTab';
      await lanLuot(async () => {
        const st = await chrome.storage.local.get([kMain, K_MORE(an)]);
        const old = st[kMain] == null ? null : Number(st[kMain]);
        await chrome.storage.local.set({ [kMain]: tabId, [K_MORE(an)]: NHIEU_TAB_BAT ? claimMore((st[K_MORE(an)] as number[]) || [], old, tabId) : [] });
      });
      if (msg.cv) void dongBoTab(tabId, typeof msg.viec === 'number' ? msg.viec : null, typeof msg.hoan === 'number' ? msg.hoan : null);
      return { ok: true, tabId };
    }
    case 'vbdlis-ln-beep':
      return beepOffscreen(msg.kind);
    case 'vbdlis-ln-badge': {
      if (tabId != null) {
        await chrome.action.setBadgeBackgroundColor({ tabId, color: '#b45309' });
        await chrome.action.setBadgeText({ tabId, text: String(msg.text || '').slice(0, 3) });
      }
      return { ok: true };
    }
    case 'vbdlis-ln-config':
      return { ok: true, config: {} }; // bản mới: tài khoản nhận đặt trong Cài đặt, không đọc file cấu hình
    case 'vbdlis-ln-sample':
      return { ok: true, text: '[]' }; // bản mới: dữ liệu nạp từ bảng bên, không đọc thư mục data
    case 'vbdlis-ln-fill':
    case 'vbdlis-ln-scan':
    case 'vbdlis-ln-act':
      return { ok: true, frames: await runInFrames(tabId, msg) };
    case 'vbdlis-ln-np-lib': {
      // bước riêng của Lục Nam (Thêm → Hộ gia đình + Chủ hộ): np-lib.js chạy trong trang (khung chính, world MAIN,
      // dùng jQuery / Select2 của trang); chỉ thao tác giao diện như người dùng
      await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', files: ['np-lib.js'] });
      const [r] = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: (s: string, a: any) => (window as any).__vbd.run(s, a),
        args: [String(msg.step || ''), { ...(msg.args || {}), __delay: 1500 }],
      });
      return (r && r.result) || { ok: false, error: 'không nhận được kết quả (trang vừa chuyển?)' };
    }
    case 'vbdlis-ln-goi-thang': {
      // (23/12) chuyển tiếp hồ sơ bằng chính API của trang (src/engine/goi-thang.js, khung chính, world MAIN)
      const gui = msg.viec === 'thucThi' || msg.viec === 'thucThiLo'; // hai việc có gửi lệnh chuyển
      if (tabId == null || !['chuanBi', 'thucThi', 'dsCho', 'chuanBiLo', 'tichLo', 'thucThiLo', 'kiemLo'].includes(msg.viec)) return { ok: false, daGui: false, loai: 'khac', why: 'lệnh không hợp lệ' };
      await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', files: ['goi-thang.js'] });
      const [r] = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: (v: string, a: any) => (window as any).__vdnGT.run(v, a),
        args: [String(msg.viec), msg.args || {}],
      });
      // thực thi mà mất trả lời: không biết lệnh đã tới máy chủ chưa → coi như đã gửi, máy điền không gửi lại
      return (r && r.result) || { ok: false, daGui: gui, loai: 'mang', why: 'không nhận được kết quả (trang vừa chuyển?)' };
    }
    case 'vbdlis-ln-rec-inject':
      await chrome.scripting.executeScript({ target: { tabId }, files: ['recorder.js'] });
      return { ok: true };
    case 'vbdlis-ln-select2':
      return { ok: true, frames: await fireSelect2(tabId, msg.label) };
    case 'vbdlis-ln-arm-file': {
      // đính kèm file quét: cài móc trong trang (world MAIN) để nút “Tải lên” dùng file tiện ích đã đặt sẵn
      const [r] = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [sender.frameId || 0] },
        world: 'MAIN',
        func: vbdlisArmFile,
      });
      return { ok: true, result: r && r.result };
    }
    // ----- bảng bên: ghim tài khoản vào tab -----
    // ----- bảng bên vừa mở / đổi tab mà chưa thấy máy điền: nạp vào tab VBDLIS đang mở, khỏi tải lại trang -----
    case 'vdn-noi': {
      if (tab) return { ok: false }; // chỉ nhận từ trang của tiện ích
      return { ok: true, n: await noiTabDangMo() };
    }
    case 'vdn-ghim': {
      if (tab) return { ok: false, error: 'Lệnh không hợp lệ' }; // chỉ nhận từ trang của tiện ích, không nhận từ trang web
      if (msg.act === 'ghim') return ghim(Number(msg.tabId));
      if (msg.act === 'bo') return boGhim();
      if (msg.act === 'mo') return moLaiGhim();
      return { ok: false, error: 'Lệnh không hợp lệ' };
    }
    // ----- nhiều tab: giữ chỗ TB (máy điền báo các TB đang làm) / mở thêm tab chạy (bảng bên) -----
    case 'vbdlis-ln-lease': {
      if (tabId == null) return { ok: false };
      const r = await giuCho(tabId, Array.isArray(msg.ids) ? msg.ids.map(String) : []);
      if (msg.cv) void dongBoTab(tabId, typeof msg.viec === 'number' ? msg.viec : null, typeof msg.hoan === 'number' ? msg.hoan : null);
      return r;
    }
    // ----- bảng bên: cập nhật tiện ích -----
    case 'vdn-capnhat': {
      if (tab) return { ok: false, error: 'Lệnh không hợp lệ' };
      if (msg.act === 'now') {
        setTimeout(() => void taiLaiAnToan(), 300); // trả lời bảng bên trước
        return { ok: true };
      }
      return { ok: true, cn: (await checkCapNhat(true)) || null };
    }
    default:
      return { ok: false, error: 'Lệnh không hợp lệ' };
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return;
  if (msg.type === 'vbdlis-ln-offscreen-beep') return; // của trang ẩn
  if (!msg.type.startsWith('vbdlis-ln-') && msg.type !== 'vdn-live' && msg.type !== 'vdn-ghim' && msg.type !== 'vdn-noi' && msg.type !== 'vdn-capnhat') return;
  handle(msg, sender).then(sendResponse, (e) => sendResponse({ ok: false, error: friendlyError(e) }));
  return true; // trả lời bất đồng bộ
});
