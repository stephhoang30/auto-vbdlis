// Kiểu dữ liệu dùng chung (theo đúng hình dạng bản cũ panel.js 1.0.3 ghi vào chrome.storage.local).
// Bộ máy cũ vẫn chạy trong trang và đọc các khóa này qua storage.onChanged → KHÔNG đổi tên khóa / hình dạng.

/** Người nộp hồ sơ */
export interface NguoiNop {
  hoTen?: string;
  soGiayTo?: string;
  diaChi?: string;
  [k: string]: unknown;
}

/** Chủ sử dụng */
export interface TbChu {
  hoTen?: string;
  ngaySinh?: string; // dd/mm/yyyy
  namSinh?: string;
  gioiTinh?: string; // 'Nam' | 'Nữ'
  loaiGiayTo?: string;
  soGiayTo?: string;
  noiCap?: string;
  diaChi?: string;
  loaiDoiTuong?: string;
  danToc?: string;
  quocTich?: string;
  tuyChon?: unknown; // người sử dụng chung
  [k: string]: unknown;
}

/** Thửa đất */
export interface TbThua {
  soThua?: string;
  soTo?: string;
  dienTich?: string;
  dienTichPL?: string;
  mdsd?: string;
  diaChi?: string;
  thoiHan?: string;
  nguonGoc?: string;
  [k: string]: unknown;
}

/** Một TB (thông báo) – phần tử của tbData */
export interface Tb {
  tb: string;
  soBienNhan?: string;
  diaChiTaiSan?: string;
  giayTo?: string[];
  ghiChu?: string;
  phuongXa?: string;
  quyTrinh?: string;
  dieuKienCapGiay?: string;
  dangKyLanDau?: string; // 'Tích' | '(không đổi)'
  nguoiNop?: NguoiNop;
  chu?: TbChu[];
  thua?: TbThua[];
  [k: string]: unknown; // ô lạ của dữ liệu cũ được giữ nguyên
}

/** Mức hiện cho bạn */
export type Stage = 'chua' | 'tn' | 'xong' | 'hoan';

/** Ai ghi mốc */
export type StageBy = 'auto' | 'tay' | 'don' | 'suy' | 'ds' | 'qt' | 'kq' | string;

/** Tiến độ một TB (tbStage[tb]) – mọi ô đều có thể thiếu; mốc là ms */
export interface StageRec {
  tn?: number; tnBy?: StageBy;
  cv?: number; cvBy?: StageBy;
  don?: number; donBy?: StageBy;
  ld?: number; ldBy?: StageBy;
  trk?: number; trkBy?: StageBy;
  tra?: number; traBy?: StageBy;
  quet?: number; quetBy?: StageBy;
  xong?: number; xongBy?: StageBy;
  lech?: number; // số ô lệch
  hoan?: { at: number; lyDo?: string; by?: string; ask?: 1 };
  fwd?: { k: 'cv' | 'ld' | 'trk' | 'tra' | 'iso' | 'oth' | string; at: number; bad?: unknown; tt?: unknown; user?: unknown };
  tnClick?: number;
  htClick?: number;
  kq?: number;
  kd?: number;
  daDung?: number;
  traMiss?: unknown;
  sot?: { at: number; dup?: number; khac?: unknown; lai?: unknown } | any;
  sotN?: number;
  chk?: number;
  chkTry?: number;
  chkN?: number;
  dsNo?: number;
  ldUnk?: unknown;
  ack?: unknown;
  // danh sách khóa “tờ|thửa”
  nhap?: string[];
  boQua?: string[];
  tonTai?: string[];
  bienDong?: string[];
  [k: string]: unknown;
}

/** Một file trong hàng chờ file quét (scanQ) */
export interface ScanQEntry {
  id: string; // 'f' + Date.now().toString(36) + 5 ký tự base36
  name: string;
  size: number;
  type: string;
  kind: 'don' | 'tbxn';
  pairs: string[]; // ['tờ|thửa', …]
  at: number;
}

/** Nội dung file quét: khóa `scanF:<id>` */
export interface ScanFileBlob {
  t: string; // kiểu MIME
  b: string; // base64
}

/** Tùy chọn (tbOpts / tbOptsAn) */
export interface Opts {
  tuDong?: boolean; // 🤖 bật
  autoAck?: boolean;
  autoAckLd?: boolean;
  ldLoop?: boolean; // mặc định coi là true (!== false)
  tuISO?: boolean; // (11/12) mặc định coi là true (!== false)
  ctCV?: string;
  ctLD?: string;
  ctB4?: string;
  thuaTN?: 'dau' | 'tatca' | string;
  xa?: 'np' | 'vy' | string;
  vaiTro?: 'cv' | 'ld' | string;
  ldBuoc?: string;
  ldWait?: number; // giây, ≥ 15, mặc định 60
  tocDo?: 'ratnhanh' | 'nhanh' | 'vua' | 'cham' | 'ratcham' | string;
  lienMach?: boolean;
  thuThucThi?: boolean;
  goiThang?: boolean; // (23/12) chuyển tiếp bằng API của VBDLIS, không qua cửa sổ chọn người; mặc định coi là true (!== false)
  tuSangTB?: boolean;
  tuLuuChu?: boolean;
  tuHsq?: boolean;
  tuQT?: boolean;
  /** tự bỏ tạm hoãn làm lại các TB máy đã hoãn vì lần chạy dừng (mặc định bật) */
  tuLaiHoan?: boolean;
  tuCaptcha?: boolean; // tự giải CAPTCHA thanh trượt của VBDLIS (mặc định bật)
  amBao?: boolean;
  enterLuu?: boolean;
  sotLoat?: boolean;
  [k: string]: unknown;
}

/** Mẫu tab Trường (tbTpl[key]) – chỉ ghi phần cần dùng ở đây */
export interface TplRec {
  key: string;
  name?: string;
  base?: string;
  scope?: 'modal' | 'page' | string;
  titleKey?: string;
  dlg?: boolean;
  items: any[];
  btns?: any[];
  at?: number;
  kv?: number;
  [k: string]: unknown;
}

/** Mọi khóa chrome.storage.local (dùng chung với bộ máy cũ) */
export interface StorageShape {
  tbData?: Tb[]; // sắp theo số TB
  tbDone?: Record<string, unknown>; // "<tb>|<khóa>" → dấu ✓ (giữ “…|pending”)
  tbStage?: Record<string, StageRec>;
  tbCur?: string | null;
  tbRecv?: string | null;
  tbCurBy?: '' | 'auto';
  tbTab?: string; // bn / chu / thua / gt / tr
  tbOpts?: Opts;
  tbOptsAn?: Opts; // cửa sổ ẩn danh
  tbAutoTab?: number | null;
  tbAutoTabAn?: number | null;
  tbDeleted?: Record<string, number>; // TB đã xóa → lúc xóa (ms)
  tbFile?: Record<string, string>; // ảnh chụp data/du-lieu.json: TB → JSON
  tbTpl?: Record<string, TplRec>;
  tbTplDel?: Record<string, number>;
  tbBox?: { left?: number; top?: number; w?: number; h?: number; rh?: number; dock?: boolean; dw?: number };
  tbBakAt?: number; // lần sao lưu tiến độ gần nhất
  tbShownTabs?: Record<string, boolean>; // bộ chạy nền: tab nào đang hiện bảng
  tbGoList?: { tb: string; at: number; tabId: number | null };
  tbListUrl?: string;
  tbRecvUrl?: string;
  scanQ?: ScanQEntry[];
  /** (1.0.0) thời gian máy điền đã chạy cho từng TB, ms */
  vdnTime?: Record<string, number[] | number>;
  /** (1.0.0) câu lỗi cuối của từng TB – không vào file sao lưu */
  vdnErr?: Record<string, { at: number; text: string }>;
  recState?: { on?: boolean; id?: string; start?: number; ver?: string; ua?: string; stopped?: unknown; exported?: unknown };
  [k: `scanF:${string}`]: ScanFileBlob;
  [k: `recEv:${string}`]: { ev: unknown[]; sn: unknown[] };
}
