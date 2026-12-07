// (07/12 demo nhiều tab) Khoảng hở luật cookie lúc tiện ích tải lại (tự cập nhật, bấm Cập nhật, tải lại ở chrome://extensions).
// Luật theo tab là luật của phiên tiện ích: tải lại là mất. Tới lúc bộ chạy nền mới đặt lại luật, tab mang kho riêng (đã ghim, chạy thêm)
// gửi yêu cầu bằng cookie kho chung (tài khoản của tab thường) và Set-Cookie của máy chủ rơi vào kho chung. Demo bắt được: Set-Cookie trả về
// cho các yêu cầu đó được ghi vào kho của tab Lãnh đạo → tab Lãnh đạo mang cookie đăng nhập Chuyên viên + phiên Lãnh đạo (lẫn phiên).
// Ở đây:
//   - ghi lúc gửi của từng yêu cầu; luật vừa đặt lại sau khoảng hở thì Set-Cookie của yêu cầu gửi trước lúc đó không vào kho (kheLuat().tin)
//   - tiện ích tự tải lại (taiLaiAnToan ở sw.ts) thì để trống các tab mang kho riêng trước, luật đặt lại xong mới mở lại trang cũ (moLai);
//     tải lại kiểu khác thì tải lại trang các tab đó (trang có thể đã giữ dữ liệu tài khoản kia).
import { GHIM_DOMAIN } from '../shared/ghim';

const guiLuc = new Map<string, number>();
let tat = false;
/** bản demo: giả bộ chạy nền đang tắt (tiện ích đang tải lại) – không nghe yêu cầu nào */
export function demoTat(v: boolean) {
  tat = v;
}
export function dangTat(): boolean {
  return tat;
}
/** lúc gửi của yêu cầu (bộ chạy nền thấy); không thấy = gửi lúc bộ chạy nền chưa dậy */
export function guiLucCua(requestId: string): number | undefined {
  return guiLuc.get(requestId);
}
/** một bộ luật (ghim / chạy thêm): Set-Cookie trả cho yêu cầu gửi lúc đó có tin được không */
export function kheLuat() {
  let tu = 0;
  return {
    /** luật vừa đặt lại sau khoảng hở */
    datLai() {
      tu = Date.now();
    },
    tin(gui: number | undefined): boolean {
      return !tu || (gui != null && gui >= tu);
    },
  };
}
/** gọi một lần lúc bộ chạy nền khởi động, trước initGhim / initPhu */
export function initKheLuat() {
  const f = { urls: [`*://*.${GHIM_DOMAIN}/*`] };
  chrome.webRequest.onSendHeaders.addListener((d) => {
    if (tat || d.tabId < 0) return;
    guiLuc.set(d.requestId, Date.now());
    if (guiLuc.size > 3000) for (const k of [...guiLuc.keys()].slice(0, 1000)) guiLuc.delete(k);
  }, f);
  const bo = (d: { requestId: string }) => void setTimeout(() => guiLuc.delete(d.requestId), 30000); // hàng đợi ghi kho có thể còn đang chờ
  chrome.webRequest.onCompleted.addListener(bo, f);
  chrome.webRequest.onErrorOccurred.addListener(bo, f);
}

/** các tab tiện ích để trống trước khi tự tải lại: số tab → địa chỉ trang lúc đó */
export const K_DO = 'taiLaiDo';
export async function tabDo(): Promise<Record<string, string>> {
  const v = (await chrome.storage.local.get(K_DO))[K_DO] as { at: number; tabs: Record<string, string> } | undefined;
  return v && Date.now() - v.at < 120000 ? v.tabs || {} : {};
}
const MPLIS = /^https?:\/\/([a-z0-9-]+\.)*mplis\.gov\.vn\//i;
/** luật đã đặt lại sau khoảng hở: tab để trống thì mở lại trang cũ, tab đang ở VBDLIS thì tải lại */
export async function moLai(ids: number[], urls: Map<number, string>, doTabs: Record<string, string>) {
  for (const id of ids) {
    const cu = doTabs[String(id)];
    if (cu && !MPLIS.test(urls.get(id) || '')) await chrome.tabs.update(id, { url: cu }).catch(() => {});
    else if (MPLIS.test(urls.get(id) || '')) await chrome.tabs.reload(id).catch(() => {});
  }
}
