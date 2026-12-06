// Tab chạy thêm, mỗi tab một phiên đăng nhập riêng (06/12).
//
// Vì sao: thử thật 5 tab cùng một phiên → máy chủ VBDLIS xếp hàng mọi yêu cầu của phiên đó (đo: 3 yêu cầu song song xong ở 0,15 / 0,65 /
// 1,15 giây) và các tab giẫm lên nhau – 17 TB tạm hoãn trong 20 phút. Mỗi tab phải có phiên ứng dụng (bgi.mplis.gov.vn) của riêng nó.
//
// Cách làm: tab chạy thêm mang một kho cookie riêng như tab đã ghim (src/shared/ghim.ts), gieo sẵn CHỈ cookie đăng nhập một lần
// (authen.mplis.gov.vn / mplis.gov.vn) của tab chính, bỏ cookie của bgi. Mở VBDLIS ở tab đó → máy chủ đẩy sang đăng nhập một lần → còn
// phiên nên quay về ngay, cấp một phiên bgi mới cho riêng tab – không ai phải gõ mật khẩu. Chuỗi chuyển hướng đó bộ chạy nền dắt từng bước
// (luật `chanChuyen`): mỗi bước ghi cookie vào kho, đặt lại luật rồi mới mở bước sau. Đăng nhập một lần hết hạn thì trang đăng nhập hiện ở
// tab đó, người dùng đăng nhập tại chỗ (cũng được dắt từng bước).
//
// Tệp này chỉ có phần quyết định (không gọi chrome.*) để kiểm thử được.
import { GHIM_RULE_BASE, RULE_BLOCK, inGhimDomain, type JarCookie } from './ghim';

/** số tab chạy thêm tối đa (mỗi tab một khối mã luật) */
export const PHU_MAX = 5;
export const K_PHU = 'phuTt';
export const K_PHU_JAR = 'phuJar';
/** mã luật đầu của tab chạy thêm ở ô `slot` (1…PHU_MAX): 9120, 9140… */
export const phuRuleBase = (slot: number): number => GHIM_RULE_BASE + RULE_BLOCK * slot;
export const PHU_RULE_MIN = phuRuleBase(1);
export const PHU_RULE_MAX = phuRuleBase(PHU_MAX) + RULE_BLOCK - 1;

export interface Phu {
  /** ô 1…PHU_MAX (khối mã luật + kho cookie) */
  slot: number;
  tabId: number;
  /** tab đó + các tab nó mở ra (cửa sổ in…) */
  tabs: number[];
  windowId?: number;
  /** dùng tùy chọn của cửa sổ ẩn danh / tab đã ghim (theo tab chính) */
  an: boolean;
  /** tab chính lúc mở */
  main: number;
  /** dn = đang đăng nhập (bộ chạy nền dắt) · cho = trang đăng nhập đang hiện, chờ người dùng · ok = đã vào VBDLIS · loi = không vào được */
  st: 'dn' | 'cho' | 'ok' | 'loi';
  at: number;
  okAt: number;
  /** số bước chuyển hướng đã dắt trong lần đăng nhập này */
  buoc: number;
  /** số lần phải đăng nhập lại (phiên hết hạn) */
  lai: number;
  msg: string;
}

/** ô còn trống nhỏ nhất; hết ô → null */
export function slotTrong(ds: Phu[]): number | null {
  for (let s = 1; s <= PHU_MAX; s++) if (!ds.some((p) => p.slot === s)) return s;
  return null;
}

/** cookie phiên làm việc của máy chủ (ASP.NET): máy chủ xếp hàng / giữ trạng thái theo cookie này, không theo lần đăng nhập */
const PHIEN = /^asp\.net_sessionid$/i;

/**
 * cookie gieo cho tab chạy thêm: mọi cookie của tab chính (cùng lần đăng nhập – không hỏi mật khẩu) TRỪ cookie phiên làm việc →
 * máy chủ cấp phiên làm việc mới cho tab này. (Thử thật 06/12: chỉ gieo cookie đăng nhập một lần thì trang đăng nhập vẫn hiện.)
 */
export function hatGiong(cookies: JarCookie[]): JarCookie[] {
  return cookies.filter((c) => inGhimDomain(c.domain) && !PHIEN.test(c.name));
}

const LOGIN_PATH = /\/(account\/|signin|oauth\/|connect\/|login)/i;

export type Buoc =
  /** mở địa chỉ này (bước chuyển hướng kế) */
  | { k: 'di'; url: string }
  /** đã vào VBDLIS */
  | { k: 'xong' }
  /** trang đăng nhập đang hiện – chờ người dùng */
  | { k: 'cho' }
  | { k: 'loi'; msg: string };

/** trang chính của tab chạy thêm vừa trả về (đang đăng nhập): làm gì tiếp. `buoc` = số bước đã dắt */
export function buocDangNhap(status: number, url: string, location: string, buoc: number): Buoc {
  let u: URL;
  try {
    u = new URL(url);
  } catch (e) {
    return { k: 'loi', msg: 'địa chỉ hỏng' };
  }
  if (status >= 300 && status < 400 && status !== 304 && location) {
    let next: URL;
    try {
      next = new URL(location, url);
    } catch (e) {
      return { k: 'loi', msg: 'địa chỉ chuyển hướng hỏng' };
    }
    if (!inGhimDomain(next.hostname)) return { k: 'loi', msg: `chuyển ra ngoài VBDLIS (${next.hostname})` };
    // máy chủ VBDLIS trả Location dạng http:// (cổng 80 chỉ có 301 sang https cùng địa chỉ) → đi thẳng https, cookie không qua đường trần
    if (next.protocol === 'http:' && (!next.port || next.port === '80')) {
      next.protocol = 'https:';
      next.port = '';
    }
    if (next.protocol !== 'https:') return { k: 'loi', msg: `chuyển hướng lạ (${next.protocol}//${next.host})` };
    if (buoc >= 25) return { k: 'loi', msg: 'chuyển hướng lặp' };
    return { k: 'di', url: next.href };
  }
  if (status === 200 || status === 304) return u.hostname === 'bgi.mplis.gov.vn' && !LOGIN_PATH.test(u.pathname) ? { k: 'xong' } : { k: 'cho' };
  return { k: 'loi', msg: `máy chủ trả ${status}` };
}

/** bộ chạy nền khởi động lại: chỉ giữ tab chạy thêm còn mở (`open` = số các tab đang mở); mở lại Chrome (`fresh`) thì bỏ hết */
export function giuPhu(ds: Phu[], open: Set<number>, fresh = false): Phu[] {
  if (fresh) return [];
  return ds.filter((p) => open.has(p.tabId)).map((p) => ({ ...p, tabs: p.tabs.filter((t) => open.has(t)) }));
}

/** tab này thuộc tab chạy thêm nào (tab đó hoặc tab nó mở ra) */
export function phuCua(ds: Phu[], tabId: number | null | undefined): Phu | null {
  if (tabId == null) return null;
  return ds.find((p) => p.tabs.includes(tabId)) || null;
}
