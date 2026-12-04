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
  holds: { tb: string; kind: string }[];
  asks: LiveAsk[];
  /** VBDLIS đang hiện hộp “Xác thực người dùng” (người tự giải); resume = xong thì máy điền tự chạy tiếp */
  captcha?: { at: number; resume: boolean } | null;
  scanN: number;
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
  | { cmd: 'stage'; tb?: string; v: 'chua' | 'tn' | 'xong' | 'hoan'; confirm?: boolean[]; reason?: string }
  | { cmd: 'fill'; kind: 'bienNhan' | 'chu' | 'thua' | 'gt'; i?: number }
  | { cmd: 'click'; bid: string; confirm?: boolean[]; prompt?: string }
  | { cmd: 'clearAsks' };

export interface CmdReply {
  ok: boolean;
  error?: string;
  live?: Live;
}
