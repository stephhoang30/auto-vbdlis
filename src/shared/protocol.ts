// Giao thức giữa bảng bên (Side Panel) ↔ bộ chạy nền ↔ máy điền trong trang (src/engine/bridge.js).

/** Một nút của máy điền mà bảng bên bấm hộ (theo `bid`) */
export interface LiveAct {
  bid: string;
  label: string;
  pri: boolean;
  act: string;
  tb: string;
  off: boolean;
}

/** Một dòng máy điền đang hiện: chữ + nút, hoặc bảng, hoặc vạch ngăn */
export interface LiveLine {
  cls?: string; // bad | warn | ok | sum | muted | hint | ldblock
  text?: string;
  acts?: LiveAct[];
  rows?: { cells: string[]; head: boolean; cls: string; tb: string }[];
  hr?: boolean;
}

/** Câu máy điền hỏi (thay confirm / prompt của trình duyệt) */
export interface LiveAsk {
  at: number;
  kind: 'confirm' | 'prompt';
  text: string;
}

/** Một hồ sơ ở bước Lãnh đạo mà máy điền đã thấy (khóa = số biên nhận chuẩn hóa) */
export interface LdItem {
  key: string;
  so: string;
  /** cho = chờ ký duyệt · lam = đã bấm Thực thi, chờ xác nhận · ok = đã chuyển bước 4 · loi = lỗi (thử lại) · bo = bỏ qua */
  st: 'cho' | 'lam' | 'ok' | 'loi' | 'bo';
  at: number;
  okAt: number;
  fwdAt: number;
  n: number;
  retryAt: number;
  msg: string;
  /** đang chờ người dùng bấm Thực thi (đã chọn sẵn người) */
  wait: boolean;
}

/** Vai trò Lãnh đạo: danh sách hồ sơ + hồ sơ đang ký duyệt */
export interface LdLive {
  items: LdItem[];
  /** phase: open = mở hồ sơ · qt = ký duyệt · ct = chuyển tiếp · ch = chọn người · kt = kiểm tra */
  cur: { key: string; so: string; phase: string; at: number } | null;
  /** máy điền dừng hẳn, chờ người dùng sửa */
  block: string;
  max: number;
  /** tài khoản nhận bước 4 */
  to4: string;
  /** lúc thấy hết hồ sơ chờ (0 = còn) */
  idleAt: number;
  waitMs: number;
  /** hồ sơ đang chờ người dùng bấm Thực thi */
  tt: { key: string; so: string } | null;
}

/** Trạng thái đang chạy của máy điền ở một tab (chrome.storage.session, khóa `live:<tabId>`) */
export interface Live {
  v: 1;
  ver: string;
  tabId: number | null;
  windowId?: number;
  incog: boolean;
  path: string;
  role: 'ld' | 'cv';
  ready: boolean;
  autoOn: boolean; // người dùng đã bật Tự động
  auto: boolean; // Tự động đang có hiệu lực ở tab này
  running: boolean;
  busy: boolean;
  stopReq: boolean;
  cur: string | null;
  recv: string | null;
  curBy: string;
  sig: string;
  need: boolean; // đang chờ người dùng
  status: { text: string; bad: boolean } | null;
  note: string;
  evt: LiveLine[];
  result: LiveLine[];
  ld: LiveLine[];
  /** có ở bản máy điền mới; bản cũ chỉ có các dòng `ld` */
  ldv?: LdLive | null;
  holds: { tb: string; kind: string }[];
  asks: LiveAsk[];
  /** VBDLIS đang hiện hộp “Xác thực người dùng”; resume = xong thì máy điền tự chạy tiếp.
   *  auto = đang tự giải (không cần người), help = bộ giải không xong, cần người giải tay. */
  captcha?: { at: number; resume: boolean; auto?: boolean; help?: boolean; msg?: string } | null;
  /** hộp báo lỗi script của VBDLIS gần nhất mà tiện ích đã không cho hiện (n = số lần từ lúc trang tải) */
  pageErr?: { at: number; text: string; n: number } | null;
  /** tab mang kho cookie riêng (đã ghim tài khoản) – nằm ở cửa sổ thường nhưng dùng tùy chọn của cửa sổ ẩn danh */
  ghim?: boolean;
  /** tab chạy thêm (phiên đăng nhập riêng): số ô 1…5; 0 / không có = không phải */
  phu?: number;
  /** trang đang bị ẩn (tab nằm sau / cửa sổ bị che kín) – Chrome hãm đồng hồ của trang ẩn */
  khuat?: boolean;
  /** đồng hồ 1 giây của trang đang trễ bao nhiêu ms (lớn = đang bị hãm nặng) */
  tre?: number;
  scanN: number;
  /** đang ghi thao tác (bộ ghi recorder.js) */
  rec?: boolean;
  at: number;
}

export const liveKey = (tabId: number | string): string => `live:${tabId}`;

/** Lệnh bảng bên gửi máy điền: chrome.tabs.sendMessage(tabId, { type: 'vdn-cmd', … }) */
export type Cmd =
  | { cmd: 'ping' }
  | { cmd: 'auto'; on: boolean }
  | { cmd: 'run' }
  | { cmd: 'stop' }
  | { cmd: 'tb'; tb: string }
  | { cmd: 'nav'; id: 'prev' | 'next' | 'nextTodo' | 'scan' | 'raChk' | 'bulkBtn' | 'rec' | 'resetDone' | 'ldScanBtn' }
  | { cmd: 'rec' }
  | { cmd: 'stage'; tb?: string; v: 'chua' | 'tn' | 'xong' | 'hoan'; confirm?: boolean[]; reason?: string }
  | { cmd: 'unhoan'; tbs: string[] }
  | { cmd: 'fill'; kind: 'bienNhan' | 'chu' | 'thua' | 'gt'; i?: number }
  | { cmd: 'click'; bid: string; confirm?: boolean[]; prompt?: string }
  | { cmd: 'giaiCap' }
  | { cmd: 'clearAsks' };

export interface CmdReply {
  ok: boolean;
  error?: string;
  /** unhoan: số TB đã bỏ hoãn */
  n?: number;
  live?: Live;
}
