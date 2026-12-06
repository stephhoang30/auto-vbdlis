// Ghim tài khoản vào tab: một tab mang kho cookie riêng do tiện ích giữ, để hai tài khoản VBDLIS (Chuyên viên + Lãnh đạo)
// chạy cạnh nhau trong cùng cửa sổ thường, không cần cửa sổ ẩn danh.
//
// Cách làm (cùng kiểu các tiện ích nhiều phiên trên Chrome MV3): luật phiên declarativeNetRequest gắn theo `tabIds`
//   - bỏ header Cookie mà Chrome tự gắn từ kho chung, đặt lại bằng cookie trong kho của tab;
//   - bỏ header Set-Cookie của máy chủ để kho chung (tài khoản kia) không bị ghi đè; bộ chạy nền đọc Set-Cookie đó
//     qua webRequest và cập nhật kho của tab.
// Chỉ ghim SAU khi đã đăng nhập xong: chuỗi chuyển hướng lúc đăng nhập đổi cookie nhanh hơn tiện ích kịp cập nhật luật.
//
// Tệp này chỉ có phần tính toán (không gọi chrome.*) để kiểm thử được.

/** tên miền gốc của VBDLIS: mọi cookie dưới tên miền này đều thuộc kho của tab đã ghim */
export const GHIM_DOMAIN = 'mplis.gov.vn';
export const GHIM_HOSTS = ['bgi.mplis.gov.vn', 'authen.mplis.gov.vn'];
/** mã luật declarativeNetRequest: mỗi kho cookie một khối 20 mã – khối đầu (9100–9119) của tab đã ghim, các khối sau của tab chạy thêm
 *  (src/shared/phu.ts). Trong khối: +0 luật nền, +1 không dùng bộ đệm, +2…+17 cookie theo tên miền, +18 chặn WebSocket,
 *  +19 chặn chuyển hướng lúc đăng nhập */
export const GHIM_RULE_BASE = 9100;
export const RULE_BLOCK = 20;
export const GHIM_RULE_MAX = GHIM_RULE_BASE + RULE_BLOCK - 1;

export interface JarCookie {
  name: string;
  value: string;
  /** tên miền, không có dấu chấm đầu */
  domain: string;
  /** chỉ gửi cho đúng tên miền này (không gửi cho tên miền con) */
  hostOnly: boolean;
  path: string;
  secure: boolean;
  /** giây (epoch); không có = cookie phiên */
  expires?: number;
}

/** trạng thái ghim cho bảng bên (không có giá trị cookie) */
export interface GhimTt {
  /** tab chính đã ghim; null = còn kho cookie nhưng tab đã đóng */
  tabId: number | null;
  /** tab chính + các tab nó mở ra */
  tabs: number[];
  at: number;
  /** máy chủ đã đẩy tab về trang đăng nhập (phiên hết hạn) */
  het: boolean;
  /** số cookie trong kho + số lần máy chủ đổi cookie đã bắt được (để soát khi thử) */
  n: number;
  doi: number;
}

const lc = (s: string) => s.trim().toLowerCase();
const noDot = (d: string) => lc(d).replace(/^\./, '');

/** tên miền có thuộc mplis.gov.vn không */
export function inGhimDomain(host: string): boolean {
  const h = noDot(host);
  return h === GHIM_DOMAIN || h.endsWith('.' + GHIM_DOMAIN);
}

/** cookie của Chrome (chrome.cookies.Cookie) → cookie trong kho */
export function fromChrome(c: { name: string; value: string; domain: string; hostOnly?: boolean; path?: string; secure?: boolean; expirationDate?: number; session?: boolean }): JarCookie {
  const out: JarCookie = { name: c.name, value: c.value, domain: noDot(c.domain), hostOnly: !!c.hostOnly, path: c.path || '/', secure: !!c.secure };
  if (!c.session && c.expirationDate) out.expires = c.expirationDate;
  return out;
}

/** đường dẫn mặc định của cookie không ghi Path (RFC 6265 §5.1.4) */
function defaultPath(urlPath: string): string {
  if (!urlPath || urlPath[0] !== '/') return '/';
  const i = urlPath.lastIndexOf('/');
  return i <= 0 ? '/' : urlPath.slice(0, i);
}

/**
 * Một dòng Set-Cookie của máy chủ → cookie trong kho. `del` = máy chủ xoá cookie (hết hạn / Max-Age ≤ 0).
 * Trả null khi dòng hỏng hoặc Domain không thuộc tên miền của trang trả về.
 */
export function parseSetCookie(line: string, url: string, now: number): (JarCookie & { del: boolean }) | null {
  let host = '';
  let urlPath = '/';
  try {
    const u = new URL(url);
    host = u.hostname.toLowerCase();
    urlPath = u.pathname;
  } catch (e) {
    return null;
  }
  const parts = String(line).split(';');
  const first = parts.shift() || '';
  const eq = first.indexOf('=');
  if (eq <= 0) return null;
  const name = first.slice(0, eq).trim();
  const value = first.slice(eq + 1).trim();
  if (!name) return null;
  const c: JarCookie & { del: boolean } = { name, value, domain: host, hostOnly: true, path: defaultPath(urlPath), secure: false, del: false };
  let maxAge: number | null = null;
  let expires: number | null = null;
  for (const p of parts) {
    const i = p.indexOf('=');
    const k = lc(i < 0 ? p : p.slice(0, i));
    const v = i < 0 ? '' : p.slice(i + 1).trim();
    if (k === 'domain' && v) {
      const d = noDot(v);
      if (host !== d && !host.endsWith('.' + d)) return null; // máy chủ không được đặt cookie cho tên miền khác
      c.domain = d;
      c.hostOnly = false;
    } else if (k === 'path' && v[0] === '/') c.path = v;
    else if (k === 'secure') c.secure = true;
    else if (k === 'max-age' && /^-?\d+$/.test(v)) maxAge = parseInt(v, 10);
    else if (k === 'expires') {
      const t = Date.parse(v);
      if (!Number.isNaN(t)) expires = t / 1000;
    }
  }
  const nowS = now / 1000;
  if (maxAge != null) {
    if (maxAge <= 0) c.del = true;
    else c.expires = nowS + maxAge;
  } else if (expires != null) {
    if (expires <= nowS) c.del = true;
    else c.expires = expires;
  }
  return c;
}

const same = (a: JarCookie, b: JarCookie) => a.name === b.name && a.domain === b.domain && a.path === b.path;

export const CHAN_WS_UU_TIEN = 100;
const PHIEN = /^asp\.net_sessionid$/i;

/**
 * (07/12 demo) Set-Cookie này có được ghi vào kho riêng không. Kho đã có mã phiên ASP.NET mà máy chủ trả mã phiên KHÁC cho một yêu cầu
 * không phải trang chính → bỏ: đó là yêu cầu gửi lúc luật chưa mang mã phiên (trang đầu tiên của tab vừa mở gọi máy chủ ngay, trước khi
 * luật kịp đặt) – máy chủ cấp phiên mới cho từng yêu cầu như thế, mã sau cùng đè mã của trang → trang báo “Invalid Token” tới khi tải lại.
 * ASP.NET không tự đổi mã phiên của yêu cầu có mang mã (phiên hết hạn vẫn dùng lại mã cũ), nên bỏ ở đây không làm mất phiên thật.
 */
export function nhanCookie(jar: JarCookie[], c: JarCookie & { del?: boolean }, trangChinh: boolean, now: number): boolean {
  if (c.del || trangChinh || !PHIEN.test(c.name)) return true;
  const cu = alive(jar, now).find((x) => PHIEN.test(x.name) && same(x, c));
  return !cu || cu.value === c.value;
}

/** ghi một cookie máy chủ vừa đặt / xoá vào kho; trả kho mới (không sửa kho cũ) */
export function applySetCookie(jar: JarCookie[], c: JarCookie & { del?: boolean }): JarCookie[] {
  const rest = jar.filter((x) => !same(x, c));
  if (c.del) return rest;
  const { del: _del, ...keep } = c;
  return [...rest, keep];
}

/** bỏ cookie đã hết hạn */
export function alive(jar: JarCookie[], now: number): JarCookie[] {
  const nowS = now / 1000;
  return jar.filter((c) => c.expires == null || c.expires > nowS);
}

/** cookie trong kho gửi cho tên miền `host` (chỉ dùng cho https nên gửi cả cookie Secure) → giá trị header Cookie */
export function cookieHeader(jar: JarCookie[], host: string, now: number): string {
  const h = noDot(host);
  return alive(jar, now)
    .filter((c) => (c.hostOnly ? c.domain === h : c.domain === h || h.endsWith('.' + c.domain)))
    .sort((a, b) => b.path.length - a.path.length) // đường dẫn dài hơn đứng trước (như trình duyệt)
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
}

/**
 * (07/12) tab mới có opener là tab mang kho riêng: chỉ coi là tab DO TRANG mở ra (cửa sổ in, liên kết mở tab mới…) khi lúc tạo nó đã đang
 * đi tới VBDLIS. Chrome gán opener cả cho tab mở bằng Cmd+T / thanh địa chỉ khi tab đang đứng là tab đã ghim (demo nhiều tab bắt được:
 * tab Chuyên viên mở sau tab Lãnh đạo bị gộp vào kho Lãnh đạo, mọi tab chạy thêm mở từ nó chạy bằng tài khoản Lãnh đạo).
 */
export function moTuTrang(tab: { pendingUrl?: string; url?: string }): boolean {
  const di = String(tab.pendingUrl || tab.url || '');
  if (!di || di === 'about:blank') return true; // window.open của trang: lúc tạo tab còn trống (demo: cửa sổ in)
  return /^https?:\/\/([a-z0-9-]+\.)*mplis\.gov\.vn\//i.test(di); // chrome://newtab/ (Cmd+T), trang khác → không
}

/** máy chủ đẩy trang chính về trang đăng nhập → phiên trong kho đã hết hạn */
export function isLoginRedirect(status: number, location: string): boolean {
  if (status < 300 || status >= 400 || !location) return false;
  return /\/Account\/Login\b/i.test(location) || /^https?:\/\/authen\.mplis\.gov\.vn\//i.test(location) || /\/oauth\/authorize\b/i.test(location);
}

const ALL_TYPES = ['main_frame', 'sub_frame', 'stylesheet', 'script', 'image', 'font', 'object', 'xmlhttprequest', 'ping', 'csp_report', 'media', 'websocket', 'webtransport', 'webbundle', 'other'];

export interface GhimRule {
  id: number;
  priority: number;
  action: { type: 'modifyHeaders' | 'block'; requestHeaders?: { header: string; operation: 'set' | 'remove'; value?: string }[]; responseHeaders?: { header: string; operation: 'remove' }[] };
  condition: { tabIds: number[]; requestDomains: string[]; resourceTypes: string[]; urlFilter?: string; regexFilter?: string };
}

export interface RuleOpts {
  /** mã luật đầu của khối (mặc định khối của tab đã ghim) */
  base?: number;
  /**
   * bỏ header Location của trang chính: trình duyệt KHÔNG tự đi tiếp chuỗi chuyển hướng, bộ chạy nền ghi cookie của bước vừa xong vào kho,
   * đặt lại luật rồi mới mở bước sau (đăng nhập ngay trong tab mang kho riêng – tự đi thì yêu cầu sau gửi cookie cũ)
   */
  chanChuyen?: boolean;
}

/**
 * Luật phiên cho các tab đã ghim.
 *  - luật nền (ưu tiên 1): mọi yêu cầu tới mplis.gov.vn của tab bỏ Cookie của kho chung và bỏ Set-Cookie trả về;
 *    trang chính / khung / XHR xin bản mới (hai tài khoản không dùng chung bộ đệm trang).
 *  - mỗi tên miền có cookie trong kho một luật đặt Cookie (chỉ https); tên miền cụ thể hơn ưu tiên cao hơn,
 *    luật ưu tiên cao đã đặt Cookie thì luật thấp không sửa được nữa.
 */
export function buildRules(tabIds: number[], jar: JarCookie[], now: number, opts: RuleOpts = {}): GhimRule[] {
  if (!tabIds.length) return [];
  const base = opts.base == null ? GHIM_RULE_BASE : opts.base;
  const max = base + RULE_BLOCK - 3; // hai mã cuối khối: chặn WebSocket, chặn chuyển hướng
  const rules: GhimRule[] = [
    {
      id: base,
      priority: 1,
      action: { type: 'modifyHeaders', requestHeaders: [{ header: 'cookie', operation: 'remove' }], responseHeaders: [{ header: 'set-cookie', operation: 'remove' }] },
      condition: { tabIds, requestDomains: [GHIM_DOMAIN], resourceTypes: ALL_TYPES },
    },
    {
      id: base + 1,
      priority: 1,
      action: { type: 'modifyHeaders', requestHeaders: [{ header: 'cache-control', operation: 'set', value: 'no-cache' }] },
      condition: { tabIds, requestDomains: [GHIM_DOMAIN], resourceTypes: ['main_frame', 'sub_frame', 'xmlhttprequest'] },
    },
  ];
  // (07/12 demo) luật đặt Cookie KHÔNG ăn vào bắt tay WebSocket (Chrome tự gắn cookie kho chung / bỏ trống): SignalR (chuông thông báo) của
  // tab mang kho riêng thành của tài khoản kia hoặc chưa đăng nhập. Chặn WebSocket ở các tab này → SignalR tự lùi về gọi thường (long polling),
  // đi qua luật cookie như mọi yêu cầu khác. Ưu tiên cao hơn mọi luật cookie: DNR chỉ làm theo luật ưu tiên cao nhất khớp yêu cầu
  // (chặn ưu tiên 1 thua luật đặt Cookie ưu tiên 3–4 → WebSocket vẫn đi).
  rules.push({
    id: base + RULE_BLOCK - 2,
    priority: CHAN_WS_UU_TIEN,
    action: { type: 'block' },
    condition: { tabIds, requestDomains: [GHIM_DOMAIN], resourceTypes: ['websocket'] },
  });
  const hosts = [...new Set([...GHIM_HOSTS, ...alive(jar, now).map((c) => c.domain)])].filter(inGhimDomain).sort();
  if (opts.chanChuyen)
    rules.push({
      id: base + RULE_BLOCK - 1,
      priority: 1,
      action: { type: 'modifyHeaders', responseHeaders: [{ header: 'location', operation: 'remove' }] },
      condition: { tabIds, requestDomains: [GHIM_DOMAIN], resourceTypes: ['main_frame'] },
    });
  let id = base + 2;
  for (const h of hosts) {
    const value = cookieHeader(jar, h, now);
    if (!value || id > max) continue;
    rules.push({
      id: id++,
      priority: 1 + h.split('.').length,
      action: { type: 'modifyHeaders', requestHeaders: [{ header: 'cookie', operation: 'set', value }] },
      condition: { tabIds, requestDomains: [h], resourceTypes: ALL_TYPES, urlFilter: '|https://' },
    });
  }
  return rules;
}

/**
 * (06/12) bộ chạy nền khởi động lại (tải lại tiện ích): ghim lưu ở chrome.storage.local nên còn, nhưng chỉ giữ các tab còn mở
 * và đang ở VBDLIS (tab in / tải tệp đã đóng thì bỏ). `urls` = số tab → địa chỉ của các tab đang mở.
 * Mở lại Chrome (`fresh`) thì số tab cấp lại từ đầu → bỏ hết, tab chính null (bảng bên hiện “Mở lại tab” mang kho cũ).
 */
export function keepTabs(tt: GhimTt, urls: Map<number, string>, fresh = false): GhimTt {
  const ok = (id: number) => !fresh && /^https:\/\/[a-z0-9.-]*mplis\.gov\.vn\//i.test(urls.get(id) || '');
  const tabs = tt.tabs.filter(ok);
  return { ...tt, tabs, tabId: tt.tabId != null && ok(tt.tabId) ? tt.tabId : null };
}
