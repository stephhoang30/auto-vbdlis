// Ghim tài khoản vào tab (phần chạy nền): giữ kho cookie của tab đã ghim, đặt luật declarativeNetRequest theo tab và cập nhật kho
// khi máy chủ đổi cookie.
// (06/12) kho + trạng thái lưu ở chrome.storage.local, bộ chạy nền khởi động là đặt lại luật. Bản cũ để ở storage.session (mất khi tải
// lại tiện ích): mỗi lần tải lại tiện ích tab Lãnh đạo thành tab thường, dùng chung vai trò + phiên với tab Chuyên viên (“nhầm role”).
// storage.session chỉ còn bản sao ghimTt (không cookie) cho bảng bên đọc.
// Phần tính toán ở src/shared/ghim.ts.
import { GHIM_DOMAIN, GHIM_RULE_BASE, GHIM_RULE_MAX, alive, applySetCookie, buildRules, fromChrome, inGhimDomain, isLoginRedirect, keepTabs, parseSetCookie, type GhimTt, type JarCookie } from '../shared/ghim';

const VBDLIS = /^https:\/\/bgi\.mplis\.gov\.vn\//i;
const HOME = 'https://bgi.mplis.gov.vn/dc/';
export const K_TT = 'ghimTt';
const K_JAR = 'ghimJar';
const NOTE_ID = 'ghim-het';

let tt: GhimTt | null = null;
let jar: JarCookie[] = [];
let ready: Promise<void> | null = null;
function load(): Promise<void> {
  if (!ready)
    ready = chrome.storage.local.get([K_TT, K_JAR]).then((r) => {
      tt = (r[K_TT] as GhimTt) || null;
      jar = (r[K_JAR] as JarCookie[]) || [];
    });
  return ready;
}
// mọi thay đổi kho + luật chạy lần lượt (Set-Cookie tới dồn dập không ghi đè nhau)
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
  if (!tt) {
    await chrome.storage.local.remove([K_TT, K_JAR]);
    await chrome.storage.session.remove([K_TT, K_JAR]);
    return;
  }
  jar = alive(jar, Date.now());
  tt.n = jar.length;
  await chrome.storage.local.set({ [K_TT]: tt, [K_JAR]: jar });
  await chrome.storage.session.set({ [K_TT]: tt });
}
async function applyRules() {
  const old = (await chrome.declarativeNetRequest.getSessionRules()).filter((r) => r.id >= GHIM_RULE_BASE && r.id <= GHIM_RULE_MAX).map((r) => r.id);
  const add = tt ? buildRules(tt.tabs, jar, Date.now()) : [];
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: old, addRules: add as unknown as chrome.declarativeNetRequest.Rule[] });
}

/** tab này có đang mang kho cookie riêng không (máy điền + bảng bên coi nó như cửa sổ ẩn danh: vai Lãnh đạo, tùy chọn riêng) */
export async function isGhim(tabId: number | null | undefined): Promise<boolean> {
  if (tabId == null) return false;
  await load();
  return !!tt && tt.tabs.includes(tabId);
}

export interface GhimReply {
  ok: boolean;
  error?: string;
  tabId?: number;
}

/**
 * Ghim tài khoản đang đăng nhập ở `tabId`.
 *  - tab ẩn danh: chép phiên sang một tab mới ở cửa sổ thường (tab ẩn danh để nguyên, người dùng tự đóng khi tab mới chạy ổn);
 *  - tab thường: ghim tại chỗ rồi xoá cookie khỏi kho chung, để tab khác đăng nhập tài khoản kia.
 */
export function ghim(tabId: number): Promise<GhimReply> {
  return queue(async () => {
    await load();
    if (tt) return { ok: false, error: 'Đã có tab ghim' };
    const tab = await chrome.tabs.get(tabId);
    if (!VBDLIS.test(tab.url || '')) return { ok: false, error: 'Chưa mở VBDLIS ở tab này' };
    const stores = await chrome.cookies.getAllCookieStores();
    const store = stores.find((s) => s.tabIds.includes(tabId));
    const cookies = await chrome.cookies.getAll({ domain: GHIM_DOMAIN, ...(store ? { storeId: store.id } : {}) });
    const got = alive(cookies.map(fromChrome), Date.now());
    if (!got.some((c) => c.domain === 'bgi.mplis.gov.vn')) return { ok: false, error: 'Chưa đăng nhập VBDLIS ở tab này' };
    jar = got;
    const base = { at: Date.now(), het: false, n: got.length, doi: 0 };
    if (tab.incognito) {
      const wins = (await chrome.windows.getAll({ windowTypes: ['normal'] })).filter((w) => !w.incognito).sort((a, b) => Number(b.focused) - Number(a.focused));
      let nt: chrome.tabs.Tab | undefined;
      if (wins[0]) nt = await chrome.tabs.create({ windowId: wins[0].id, url: 'about:blank', active: true });
      else nt = ((await chrome.windows.create({ url: 'about:blank' })).tabs || [])[0];
      if (!nt || nt.id == null) {
        jar = [];
        return { ok: false, error: 'Không mở được tab mới' };
      }
      tt = { tabId: nt.id, tabs: [nt.id], ...base };
      await save();
      await applyRules(); // luật phải có trước yêu cầu đầu tiên của tab
      await chrome.tabs.update(nt.id, { url: tab.url });
      if (nt.windowId != null) await chrome.windows.update(nt.windowId, { focused: true }).catch(() => {});
      return { ok: true, tabId: nt.id };
    }
    tt = { tabId, tabs: [tabId], ...base };
    await save();
    await applyRules();
    for (const c of cookies) {
      const host = c.domain.replace(/^\./, '');
      await chrome.cookies.remove({ url: `https://${host}${c.path}`, name: c.name, storeId: c.storeId }).catch(() => {});
    }
    await chrome.tabs.reload(tabId).catch(() => {});
    return { ok: true, tabId };
  });
}

/** tab `id` dùng chung kho với tab đã ghim `opener` (tab chạy thêm của “Số tab chạy”): đặt luật xong mới trả về. false = `opener` không ghim */
export function ghimTheo(opener: number, id: number): Promise<boolean> {
  return queue(async () => {
    await load();
    if (!tt || !tt.tabs.includes(opener)) return false;
    if (!tt.tabs.includes(id)) {
      tt = { ...tt, tabs: [...tt.tabs, id] };
      await save();
      await applyRules();
    }
    return true;
  });
}

/** bỏ ghim: bỏ luật, bỏ kho (phiên của tài khoản đã ghim mất theo), các tab đó tải lại và dùng kho chung */
export function boGhim(): Promise<GhimReply> {
  return queue(async () => {
    await load();
    const tabs = tt ? tt.tabs : [];
    tt = null;
    jar = [];
    await save();
    await applyRules();
    chrome.notifications.clear(NOTE_ID);
    for (const id of tabs) chrome.tabs.reload(id).catch(() => {});
    return { ok: true };
  });
}

/** tab đã ghim bị đóng nhưng kho cookie còn → mở lại một tab mang kho đó */
export function moLaiGhim(): Promise<GhimReply> {
  return queue(async () => {
    await load();
    if (!tt) return { ok: false, error: 'Chưa ghim' };
    if (tt.tabId != null) return { ok: true, tabId: tt.tabId };
    const nt = await chrome.tabs.create({ url: 'about:blank', active: true });
    if (nt.id == null) return { ok: false, error: 'Không mở được tab mới' };
    tt = { ...tt, tabId: nt.id, tabs: [nt.id], het: false };
    await save();
    await applyRules();
    await chrome.tabs.update(nt.id, { url: HOME });
    return { ok: true, tabId: nt.id };
  });
}

/** bộ chạy nền khởi động: đọc ghim đã lưu, bỏ tab đã đóng, đặt lại luật (tải lại tiện ích không còn làm mất ghim) */
function restore(fresh: boolean) {
  return queue(async () => {
    await load();
    if (!tt) return;
    const urls = new Map<number, string>();
    for (const t of await chrome.tabs.query({})) if (t.id != null) urls.set(t.id, t.url || t.pendingUrl || '');
    tt = keepTabs(tt, urls, fresh);
    await save();
    await applyRules();
  });
}

/** gọi một lần lúc bộ chạy nền khởi động (đăng ký nghe sự kiện); xong khi luật của tab đã ghim đã đặt lại (nạp máy điền sau đó) */
export function initGhim(): Promise<void> {
  const san = restore(false);
  // mở lại Chrome: số tab cấp lại từ đầu, tab cũ không còn → bỏ hết tab (giữ kho, bảng bên hiện “Mở lại tab”)
  chrome.runtime.onStartup.addListener(() => void restore(true));
  chrome.tabs.onRemoved.addListener((tabId) => {
    void queue(async () => {
      await load();
      if (!tt || !tt.tabs.includes(tabId)) return;
      tt = { ...tt, tabs: tt.tabs.filter((x) => x !== tabId), tabId: tt.tabId === tabId ? null : tt.tabId };
      await save();
      await applyRules();
    });
  });
  // tab do tab đã ghim mở ra (cửa sổ in, tải tệp…) dùng chung kho. Luật tới sau yêu cầu đầu tiên của tab mới một nhịp.
  chrome.tabs.onCreated.addListener((tab) => {
    if (tab.id == null || tab.openerTabId == null) return;
    const id = tab.id;
    const opener = tab.openerTabId;
    void queue(async () => {
      await load();
      if (!tt || !tt.tabs.includes(opener) || tt.tabs.includes(id)) return;
      tt = { ...tt, tabs: [...tt.tabs, id] };
      await save();
      await applyRules();
    });
  });
  // máy chủ đổi cookie (luật đã bỏ Set-Cookie khỏi kho chung) → ghi vào kho của tab, đặt lại luật
  chrome.webRequest.onHeadersReceived.addListener(
    (d) => {
      if (d.tabId < 0) return;
      void queue(async () => {
        await load();
        if (!tt || !tt.tabs.includes(d.tabId)) return;
        let changed = false;
        let location = '';
        for (const h of d.responseHeaders || []) {
          const name = h.name.toLowerCase();
          if (name === 'location') location = h.value || '';
          if (name !== 'set-cookie' || !h.value) continue;
          for (const line of h.value.split('\n')) {
            const c = parseSetCookie(line, d.url, Date.now());
            if (!c || !inGhimDomain(c.domain)) continue;
            jar = applySetCookie(jar, c);
            changed = true;
          }
        }
        let het = tt.het;
        if (d.type === 'main_frame' && d.tabId === tt.tabId) {
          if (isLoginRedirect(d.statusCode, location)) het = true;
          else if (d.statusCode === 200 && VBDLIS.test(d.url) && !/\/Account\/Login\b/i.test(d.url)) het = false;
        }
        if (!changed && het === tt.het) return;
        if (het && !tt.het)
          chrome.notifications.create(NOTE_ID, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: 'auto-vbdlis', message: 'Tab ghim hết phiên', priority: 2 });
        if (!het && tt.het) chrome.notifications.clear(NOTE_ID);
        tt = { ...tt, het, doi: tt.doi + (changed ? 1 : 0) };
        await save();
        if (changed) await applyRules();
      });
    },
    { urls: [`*://*.${GHIM_DOMAIN}/*`] },
    ['responseHeaders', 'extraHeaders']
  );
  return san.catch(() => {});
}
