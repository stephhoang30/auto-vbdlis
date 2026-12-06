// Nhiều tab chạy Tự động cùng lúc (06/12): giữ chỗ TB. Mỗi tab Tự động báo bộ chạy nền các TB nó đang làm (con trỏ tiếp nhận, hồ sơ mở từ
// danh sách, TB đang tìm) mỗi ~10 giây và trước khi nhận TB mới; bộ chạy nền (một luồng, không tranh nhau) cho giữ TB còn trống, từ chối TB tab
// khác đang giữ. Chỗ giữ hết hạn sau LEASE_MS không báo lại (tab đóng / treo). Bản chép ở chrome.storage.local `tbLease` để các tab lọc TB khi chọn.
// Số tab: “Số tab chạy” ở Cài đặt (tbSoTab3: số – mặc định 1, hoặc 'auto' = theo số TB còn phải làm), không quá mức máy chịu được (maxTabChay).
// Tệp này chỉ có phần quyết định (không gọi chrome.*) để kiểm thử được.

export interface Lease {
  tab: number;
  at: number;
}
export type LeaseMap = Record<string, Lease>;

export const LEASE_MS = 120000;
export const K_LEASE = 'tbLease';
// khóa mới mỗi lần bật lại sau khi tắt hẳn: lựa chọn số tab của bản trước (tbSoTab chung phiên, tbSoTab2 phiên riêng 06/12) không tự mở lại nhiều tab
export const K_SOTAB = 'tbSoTab3';
/**
 * (06/12) bản đầu cho các tab phụ CHUNG phiên với tab chính: thử thật 5 tab → 17 TB tạm hoãn trong 20 phút (máy chủ xếp hàng yêu cầu cùng
 * phiên, các tab giẫm lên nhau). Nay mỗi tab phụ một phiên riêng (src/shared/phu.ts). Cờ này để tắt hẳn khi cần.
 */
// (06/12 trưa) TẮT: thử thật phiên riêng làm lẫn phiên hai tài khoản. (07/12) BẬT lại: demo dev/nhieu-tab-demo tìm ra và sửa các chỗ rò (08b24e3,
// cfab33e), 6 tab hai tài khoản chạy sạch. Số tab vẫn mặc định 1 tới khi người dùng chọn ở Cài đặt; phanh về một tab khi TB hoãn tăng.
export const NHIEU_TAB_BAT: boolean = true;
/** phanh (chrome.storage.session): số TB tạm hoãn lúc mở tab chạy thêm đầu tiên; `on` = đã phanh, chỉ chạy một tab tới khi người dùng chọn lại */
export const K_PHANH = 'phuPhanh';
export interface Phanh {
  base: number;
  on: boolean;
  at: number;
}
/** lỗi gần nhất khi mở tab chạy thêm (chrome.storage.session) – 5 phút sau mới thử lại */
export const K_PHU_LOI = 'phuLoi';
/** từ lúc có tab chạy thêm mà số TB tạm hoãn tăng ≥ 3 → dừng chạy nhiều tab */
export function phanhNhieuTab(base: number, hoan: number): boolean {
  return hoan - base >= 3;
}
export type SoTab = number | 'auto';

/**
 * số tab VBDLIS chạy cùng lúc tối đa để máy không ì: mỗi tab VBDLIS giữ cả bộ danh mục (rất nặng) → 1 tab cho mỗi 2 GB RAM và mỗi 2 nhân,
 * không quá 6. Chrome báo RAM tối đa là 8 (navigator.deviceMemory) nên máy mạnh nhất được 4.
 */
export function maxTabChay(memGb: number | undefined, cores: number | undefined): number {
  const m = Math.floor((memGb && memGb > 0 ? memGb : 4) / 2);
  const c = Math.floor((cores && cores > 0 ? cores : 4) / 2);
  return Math.max(1, Math.min(6, m, c));
}

/** việc còn lại quy ra TB: TB chưa chuyển lãnh đạo tính 1, TB ◐ chờ (chỉ còn tìm + trả) tính 1/3 */
export function viecCon(chua: number, cho: number): number {
  return Math.max(0, chua) + Math.ceil(Math.max(0, cho) / 3);
}

/** 'auto': cứ 4 TB còn phải làm thì một tab (ít việc không mở thừa tab), không quá mức máy chịu được */
export function tabTheoViec(viec: number, max: number): number {
  return Math.max(1, Math.min(max, Math.ceil(viec / 4)));
}

/** số tab muốn có theo cài đặt; null = chưa biết (auto mà chưa có số việc) */
export function tabMuon(so: unknown, viec: number | null, max: number): number | null {
  if (so === 'auto') return viec == null ? null : tabTheoViec(viec, max);
  const n = Math.floor(Number(so));
  return Math.max(1, Math.min(max, Number.isFinite(n) && n > 0 ? n : 1));
}

/** chỗ giữ còn hiệu lực: chưa hết hạn và tab còn mở */
export function leaseAlive(e: Lease | undefined, now: number, tabOpen: (tab: number) => boolean): boolean {
  return !!e && now - e.at < LEASE_MS && tabOpen(e.tab);
}

/**
 * tab `tabId` báo đang làm `ids`: bỏ chỗ giữ hết hạn / của tab đã đóng, bỏ chỗ giữ cũ của tab này không còn trong `ids`, giữ (hoặc gia hạn)
 * TB còn trống / của chính tab này, từ chối TB tab khác đang giữ.
 */
export function applyLease(map: LeaseMap, tabId: number, ids: string[], now: number, tabOpen: (tab: number) => boolean): { map: LeaseMap; ok: string[]; no: string[] } {
  const want = new Set(ids.map(String).filter(Boolean));
  const out: LeaseMap = {};
  for (const [id, e] of Object.entries(map)) {
    if (!leaseAlive(e, now, tabOpen)) continue;
    if (e.tab === tabId && !want.has(id)) continue;
    out[id] = e;
  }
  const ok: string[] = [];
  const no: string[] = [];
  for (const id of want) {
    const e = out[id];
    if (e && e.tab !== tabId) no.push(id);
    else {
      out[id] = { tab: tabId, at: now };
      ok.push(id);
    }
  }
  return { map: out, ok, no };
}

/** bỏ mọi chỗ giữ của một tab (tab đóng) */
export function dropTab(map: LeaseMap, tabId: number): LeaseMap {
  const out: LeaseMap = {};
  for (const [id, e] of Object.entries(map)) if (e.tab !== tabId) out[id] = e;
  return out;
}

/** danh sách tab Tự động phụ sau khi bật Tự động ở `tabId` (tab chính cũ thành tab phụ khi đang chạy nhiều tab) */
export function claimMore(more: number[], oldMain: number | null, tabId: number): number[] {
  const rest = more.filter((x) => x !== tabId);
  if (rest.length && oldMain != null && oldMain !== tabId && !rest.includes(oldMain)) rest.push(oldMain);
  return rest;
}
