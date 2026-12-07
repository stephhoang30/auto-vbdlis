// Tự cập nhật tiện ích (06/12). Build ghi `build.json` {id} = mã nội dung mọi tệp của bản (tệp ghi sau cùng). Bộ chạy nền nhớ mã của bản
// đang chạy (đọc lúc khởi động lần đầu sau khi nạp, giữ ở storage.session – tải lại tiện ích thì đọc lại) và so với tệp trên đĩa.
// Có bản mới, bản đó nằm yên đủ lâu và không tab nào đang chạy / bận / đang giải CAPTCHA → chrome.runtime.reload().
// Ghim tài khoản giữ qua lần tải lại (src/background/ghim.ts); máy điền được nạp lại vào các tab VBDLIS đang mở (noi-tab).
// Tệp này chỉ có phần quyết định (không gọi chrome.*) để kiểm thử được.
import type { Live } from './protocol';

/** bản mới đang có trên đĩa: mã + lúc bộ chạy nền thấy lần đầu */
export interface CapNhat {
  id: string;
  seenAt: number;
}

/** bản mới phải nằm yên trên đĩa ít nhất chừng này mới tự tải lại (build thay tệp lần lượt, build.json sau cùng) */
export const CN_YEN_MS = 8000;

/** tab đang làm dở: tải lại lúc này là cắt ngang */
export function liveBan(l: Partial<Live> | null | undefined): boolean {
  return !!l && !!(l.running || l.busy || (l.captcha && l.captcha.resume));
}

/** so bản đang chạy với bản trên đĩa: khác thì có bản mới (giữ lúc thấy đầu tiên nếu vẫn là bản đó) */
export function capNhatMoi(prev: CapNhat | null, loaded: string, disk: string, now: number): CapNhat | null {
  if (!loaded || !disk || disk === loaded) return null;
  return prev && prev.id === disk ? prev : { id: disk, seenAt: now };
}

/** tự tải lại tiện ích bây giờ được không */
export function nenTaiLai(cn: CapNhat | null, lives: Partial<Live>[], now: number, tuCapNhat: boolean): boolean {
  return !!cn && tuCapNhat && now - cn.seenAt >= CN_YEN_MS && !lives.some(liveBan);
}
