// Tab chạy thêm, mỗi tab một phiên đăng nhập riêng (phần gọi Chrome). Phần quyết định + lý do ở src/shared/phu.ts.
// Kho cookie + trạng thái lưu ở chrome.storage.local (tải lại tiện ích không mất phiên của các tab đang chạy).
import { GHIM_DOMAIN, alive, applySetCookie, buildRules, fromChrome, inGhimDomain, isLoginRedirect, moTuTrang, nhanCookie, parseSetCookie, type JarCookie } from '../shared/ghim';
import { dangTat, guiLucCua, kheLuat, moLai, tabDo } from './khe-luat';
import { K_PHU, K_PHU_JAR, PHU_RULE_MAX, PHU_RULE_MIN, buocDangNhap, giuPhu, hatGiong, phuCua, phuRuleBase, slotTrong, type Phu } from '../shared/phu';
import { ghimCookies } from './ghim';

const NOTE_ID = 'phu-dn';

let ds: Phu[] = [];
let jars: Record<string, JarCookie[]> = {};
const khe = kheLuat();
let ready: Promise<void> | null = null;
function load(): Promise<void> {
  if (!ready)
    ready = chrome.storage.local.get([K_PHU, K_PHU_JAR]).then((r) => {
      ds = Array.isArray(r[K_PHU]) ? (r[K_PHU] as Phu[]) : [];
      jars = (r[K_PHU_JAR] as Record<string, JarCookie[]>) || {};
    });
  return ready;
}
let chain: Promise<unknown> = Promise.resolve();
function queue<T>(f: () => Promise<T>): Promise<T> {
  const p = chain.then(f, f);
  chain = p.then(
    () => {},
    () => {}
  );
  return p;
}
async function save() {
  const keep: Record<string, JarCookie[]> = {};
  for (const p of ds) keep[p.slot] = alive(jars[p.slot] || [], Date.now());
  jars = keep;
  await chrome.storage.local.set({ [K_PHU]: ds, [K_PHU_JAR]: jars });
}
async function applyRules() {
  const old = (await chrome.declarativeNetRequest.getSessionRules()).filter((r) => r.id >= PHU_RULE_MIN && r.id <= PHU_RULE_MAX).map((r) => r.id);
  const now = Date.now();
  const add = ds.flatMap((p) => buildRules(p.tabs, jars[p.slot] || [], now, { base: phuRuleBase(p.slot), chanChuyen: p.st === 'dn' || p.st === 'cho' }));
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: old, addRules: add as unknown as chrome.declarativeNetRequest.Rule[] });
}

/** các tab chạy thêm hiện có */
export async function dsPhu(): Promise<Phu[]> {
  await load();
  return ds;
}
/** tab chạy thêm chứa tab này (tab đó hoặc tab nó mở ra) */
export async function phuOf(tabId: number | null | undefined): Promise<Phu | null> {
  await load();
  return phuCua(ds, tabId);
}

/** lý do “cần đăng nhập”: tab chạy thêm đóng với lý do này thì không tự mở lại (bộ chạy nền) */
export const CAN_DN = 'Cần đăng nhập';
let onDoi: ((sau: Phu, truoc: Phu) => void) | null = null;
/** gọi khi một tab chạy thêm đổi trạng thái (vào được VBDLIS, cần đăng nhập, lỗi) */
export function khiPhuDoi(f: (sau: Phu, truoc: Phu) => void) {
  onDoi = f;
}

// cookie đang dùng của tab chính: kho của tab đã ghim / kho của tab chạy thêm / kho chung của cửa sổ
async function cookiesOf(tab: chrome.tabs.Tab): Promise<JarCookie[]> {
  if (tab.id == null) return [];
  const g = await ghimCookies(tab.id);
  if (g) return g;
  const p = phuCua(ds, tab.id);
  if (p) return jars[p.slot] || [];
  const stores = await chrome.cookies.getAllCookieStores();
  const store = stores.find((s) => s.tabIds.includes(tab.id!));
  const cookies = await chrome.cookies.getAll({ domain: GHIM_DOMAIN, ...(store ? { storeId: store.id } : {}) });
  return alive(cookies.map(fromChrome), Date.now());
}

/**
 * Mở một tab chạy thêm ở cửa sổ riêng, mang kho cookie riêng gieo từ đăng nhập một lần của tab chính, rồi mở `url` (VBDLIS).
 * Trả số tab; null = hết ô / không mở được. Tab vào được VBDLIS thì `khiPhuDoi` báo st = 'ok'.
 */
export function moPhu(main: chrome.tabs.Tab, an: boolean, url: string): Promise<number | null> {
  return queue(async () => {
    await load();
    if (main.id == null) return null;
    const slot = slotTrong(ds);
    if (slot == null) return null;
    const seed = hatGiong(await cookiesOf(main));
    const mw = await chrome.windows.get(main.windowId);
    // cửa sổ lệch dần sang trái + xuống dưới so với cửa sổ chính để không nằm chồng khít (bảng bên có danh sách, bấm là tới)
    const vt =
      mw.left != null && mw.top != null && mw.width && mw.height
        ? { left: Math.max(0, mw.left - 56 * slot), top: mw.top + 32 * slot, width: mw.width, height: Math.max(480, mw.height - 32 * slot) }
        : {};
    const w = await chrome.windows.create({ url: 'about:blank', focused: false, incognito: !!mw.incognito, ...vt });
    const t = w && w.tabs && w.tabs[0];
    if (!w || !t || t.id == null) return null;
    ds = [...ds, { slot, tabId: t.id, tabs: [t.id], windowId: w.id, an, main: main.id, st: 'dn', at: Date.now(), okAt: 0, buoc: 0, lai: 0, msg: '' }];
    jars = { ...jars, [slot]: seed };
    await save();
    await applyRules(); // luật phải có trước yêu cầu đầu tiên của tab
    await chrome.tabs.update(t.id, { url });
    return t.id;
  });
}

function restore(fresh: boolean) {
  return queue(async () => {
    await load();
    if (!ds.length) return;
    const coLuat = (await chrome.declarativeNetRequest.getSessionRules()).some((r) => r.id >= PHU_RULE_MIN && r.id <= PHU_RULE_MAX);
    const open = new Set<number>();
    const urls = new Map<number, string>();
    for (const t of await chrome.tabs.query({}))
      if (t.id != null) {
        open.add(t.id);
        urls.set(t.id, t.url || t.pendingUrl || '');
      }
    ds = giuPhu(ds, open, fresh);
    await save();
    await applyRules();
    // luật vừa mất (tiện ích tải lại): như tab đã ghim (src/background/khe-luat.ts)
    if (!coLuat && ds.length) {
      khe.datLai();
      await moLai(
        ds.filter((p) => p.st === 'ok').map((p) => p.tabId),
        urls,
        await tabDo()
      );
    }
  });
}

/** đặt lại luật từ kho đã lưu như lúc bộ chạy nền khởi động (demo nhiều tab mô phỏng tiện ích tự tải lại) */
export const datLaiPhu = (): Promise<void> => restore(false);

/** gọi một lần lúc bộ chạy nền khởi động; xong khi luật của các tab chạy thêm đã đặt lại */
export function initPhu(): Promise<void> {
  const san = restore(false);
  chrome.runtime.onStartup.addListener(() => void restore(true));
  chrome.tabs.onRemoved.addListener((tabId) => {
    void queue(async () => {
      await load();
      const p = phuCua(ds, tabId);
      if (!p) return;
      ds = p.tabId === tabId ? ds.filter((x) => x.slot !== p.slot) : ds.map((x) => (x.slot === p.slot ? { ...x, tabs: x.tabs.filter((t) => t !== tabId) } : x));
      await save();
      await applyRules();
      // cửa sổ đang chờ đăng nhập mà bị đóng → báo để thôi mở lại (không thì 20 giây sau lại bật cửa sổ đăng nhập)
      if (p.tabId === tabId && (p.st === 'dn' || p.st === 'cho')) {
        chrome.notifications.clear(NOTE_ID);
        if (onDoi) onDoi({ ...p, st: 'loi', msg: CAN_DN }, p);
      }
    });
  });
  // tab do tab chạy thêm mở ra (cửa sổ in, tải tệp…) dùng chung kho của nó; tab người dùng tự mở thì không (moTuTrang)
  chrome.tabs.onCreated.addListener((tab) => {
    if (dangTat() || tab.id == null || tab.openerTabId == null || !moTuTrang(tab)) return;
    const id = tab.id;
    const opener = tab.openerTabId;
    void queue(async () => {
      await load();
      const p = phuCua(ds, opener);
      if (!p || p.tabs.includes(id)) return;
      ds = ds.map((x) => (x.slot === p.slot ? { ...x, tabs: [...x.tabs, id] } : x));
      await applyRules(); // luật trước: yêu cầu đầu của tab mới đang tới
      await save();
    });
  });
  // đang đăng nhập mà trình duyệt vẫn tự đi tiếp chuỗi chuyển hướng (luật chặn không ăn) → ghi lại để soát
  chrome.webRequest.onBeforeRedirect.addListener(
    (d) => {
      if (d.tabId < 0 || d.type !== 'main_frame') return;
      void queue(async () => {
        await load();
        const p = phuCua(ds, d.tabId);
        if (!p || p.tabId !== d.tabId || (p.st !== 'dn' && p.st !== 'cho')) return;
        ds = ds.map((x) => (x.slot === p.slot ? { ...x, msg: 'trình duyệt tự chuyển hướng' } : x));
        await save();
      });
    },
    { urls: [`*://*.${GHIM_DOMAIN}/*`] }
  );
  // máy chủ đổi cookie → ghi vào kho của tab; trang chính lúc đang đăng nhập → dắt từng bước chuyển hướng
  chrome.webRequest.onHeadersReceived.addListener(
    (d) => {
      if (dangTat() || d.tabId < 0) return;
      const gui = guiLucCua(d.requestId);
      void queue(async () => {
        await load();
        const p = phuCua(ds, d.tabId);
        if (!p || !khe.tin(gui)) return;
        const now = Date.now();
        let jar = jars[p.slot] || [];
        let changed = false;
        let location = '';
        for (const h of d.responseHeaders || []) {
          const name = h.name.toLowerCase();
          if (name === 'location') location = h.value || '';
          if (name !== 'set-cookie' || !h.value) continue;
          for (const line of h.value.split('\n')) {
            const c = parseSetCookie(line, d.url, now);
            if (!c || !inGhimDomain(c.domain) || !nhanCookie(jar, c, d.type === 'main_frame', now)) continue;
            jar = applySetCookie(jar, c);
            changed = true;
          }
        }
        let sau: Phu = p;
        let di = '';
        let taiLai = false;
        if (d.type === 'main_frame' && d.tabId === p.tabId) {
          if (p.st === 'dn' || p.st === 'cho') {
            const b = buocDangNhap(d.statusCode, d.url, location, p.buoc);
            if (b.k === 'di') {
              sau = { ...p, st: 'dn', buoc: p.buoc + 1, msg: '' };
              di = b.url;
            } else if (b.k === 'xong') {
              sau = { ...p, st: 'ok', okAt: now, msg: '' };
              // (07/12 demo) trang đầu tiên được máy chủ cấp phiên mới (Set-Cookie ASP.NET_SessionId) mà script của trang gọi máy chủ ngay,
              // trước khi luật mang cookie mới kịp đặt → mỗi yêu cầu đó máy chủ cấp thêm một phiên, mã chống giả mạo của trang không
              // khớp (Invalid Token). Luật đã có phiên → tải lại trang một lần cho trang chạy trên đúng một phiên.
              taiLai = changed;
            }
            else if (b.k === 'cho') sau = p.st === 'cho' ? p : { ...p, st: 'cho', msg: CAN_DN };
            else sau = { ...p, st: 'loi', msg: b.msg };
          } else if (p.st === 'ok' && isLoginRedirect(d.statusCode, location)) {
            // phiên của tab hết hạn → đăng nhập lại (đăng nhập một lần còn thì tự vào), quá 3 lần thì thôi
            if (p.lai >= 3) sau = { ...p, st: 'loi', msg: 'Hết phiên' };
            else {
              sau = { ...p, st: 'dn', buoc: 0, lai: p.lai + 1, msg: '' };
              di = d.url;
            }
          }
        }
        if (!changed && sau === p) return;
        if (changed) jars = { ...jars, [p.slot]: jar };
        ds = ds.map((x) => (x.slot === p.slot ? sau : x));
        if (changed || sau.st !== p.st) await applyRules(); // luật trước, lưu sau: yêu cầu kế của trang mang ngay cookie mới
        await save();
        if (di) await chrome.tabs.update(p.tabId, { url: di }).catch(() => {});
        if (taiLai) await chrome.tabs.reload(p.tabId).catch(() => {});
        if (sau.st !== p.st) {
          if (sau.st === 'cho')
            chrome.notifications.create(NOTE_ID, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: 'auto-vbdlis', message: 'Tab chạy thêm cần đăng nhập', priority: 2 });
          else chrome.notifications.clear(NOTE_ID);
          if (onDoi) onDoi(sau, p);
        }
      });
    },
    { urls: [`*://*.${GHIM_DOMAIN}/*`] },
    ['responseHeaders', 'extraHeaders']
  );
  return san.catch(() => {});
}
