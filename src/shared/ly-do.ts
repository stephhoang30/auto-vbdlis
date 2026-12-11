// Câu tạm hoãn hiện ở bảng bên (người dùng 05/12: “báo lỗi nội dung phải ngắn gọn chính xác, đúng điểm lỗi”, không icon, không “–”).
// Máy điền bản cũ ghi lý do kèm icon và lời dặn chung (“xem dòng báo của lần chạy; sửa xong bỏ tạm hoãn để 🤖 làm lại”), còn câu lỗi
// thật nằm riêng ở khóa vdnErr. Ở đây bỏ icon + lời dặn, và ghép “bước: lỗi thật” khi lý do chỉ ghi tên bước.
// Cùng luật với brGon / brLyDo ở src/engine/bridge.js (máy điền ghi lý do mới đã gọn sẵn).

const ICON = /[\u{1F000}-\u{1FAFF}\u2190-\u21FF\u2300-\u23FF\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D]/gu;
// vế chỉ là lời dặn / việc tiện ích tự làm, không phải chỗ lỗi
const DAN = /^(xem |sửa xong|bạn |hãy |chọn TB|bấm |thả |gắn tay|kiểm tra lại|rồi |trả lời hộp|tiện ích |máy |làm TB khác)|bỏ tạm hoãn/i;

function gonMot(s: string): string {
  let t = s.replace(ICON, '').replace(/\s+/g, ' ').trim();
  t = t.replace(/cần bạn xác nhận \(đã bấm mà chưa rõ kết quả\).*$/i, 'đã bấm nhưng chưa rõ kết quả');
  t = t.replace(/^vướng ở bước “([^”]*)”/i, 'Dừng ở bước $1').replace(/^đứng ở “([^”]*)”/i, 'Đứng ở $1');
  const ve = t
    .split(/ – |; /)
    .map((x) => x.trim().replace(/[\s.,;:]+$/, ''))
    .filter((x) => x && !DAN.test(x));
  t = ve.join(', ').replace(/\d{9,}/g, '…').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

/** Bỏ icon, lời dặn, dãy số dài (số giấy tờ); nhiều lý do nối bằng “ · ” thì làm gọn từng cái. */
export function gonLyDo(s: string | undefined | null): string {
  return String(s || '')
    .split(' · ')
    .map(gonMot)
    .filter(Boolean)
    .join(' · ');
}

const thuong = (e: string) => (/^[A-ZĐÀ-Ỹ][a-zđà-ỹ]/.test(e) ? e[0].toLowerCase() + e.slice(1) : e);
export const khongDau = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

/**
 * Câu hiện cho TB tạm hoãn: lý do đã gọn; lý do chỉ ghi “Dừng ở bước X” mà có câu lỗi thật (vdnErr) cùng lúc → “X: lỗi thật”.
 * `gop` = đã ghép câu lỗi vào (khỏi hiện câu lỗi thêm một dòng nữa).
 */
export function hienLyDo(lyDo: string | undefined | null, loi?: string | null): { text: string; gop: boolean } {
  const g = gonLyDo(lyDo);
  const e = gonLyDo(loi);
  if (!e) return { text: g, gop: false };
  if (!g) return { text: e, gop: true };
  if (khongDau(g).includes(khongDau(e))) return { text: g, gop: true };
  const m = /^Dừng ở bước (.+)$/.exec(g);
  if (!m) return { text: g, gop: false };
  const buoc = m[1].split(': ')[0];
  return { text: khongDau(e).startsWith(khongDau(buoc)) ? e : `${buoc}: ${thuong(e)}`, gop: true };
}

/** Nhóm của TB tạm hoãn (bảng bên, màn Hoãn: gom theo nhóm, nút “Bỏ hoãn” cả nhóm). Theo thứ tự: luật trên khớp trước. */
export const NHOM_HOAN = [
  { k: 'tay', label: 'Bạn tự hoãn' },
  { k: 'chuaRo', label: 'Đã bấm, chưa rõ kết quả', re: /chua ro ket qua/ },
  { k: 'hetThua', label: 'Đơn không có thửa', re: /don khong co thua|khong con thua/ },
  { k: 'hop', label: 'Hộp hỏi lạ', re: /hop hoi chua day|hop khi roi tb/ },
  { k: 'kySo', label: 'Chưa ký số', re: /ky so/ },
  { k: 'gcn', label: 'Thửa đã có GCN', re: /thua bien dong|da co gcn|giay chung nhan/ },
  { k: 'tonTai', label: 'Thửa đã tồn tại', re: /ton tai/ },
  { k: 'trung', label: 'Trùng hồ sơ', re: /cung so bien nhan|so bien nhan .*da dung|trung ho so|trung thua/ },
  { k: 'phapLy', label: 'Pháp lý', re: /phap ly/ },
  { k: 'kho', label: 'Lưu kho, hồ sơ quét', re: /luu kho|ho so quet|tap tin|file/ },
  { k: 'cuaSo', label: 'Cửa sổ không đóng', re: /khong dong|chua dong|dung o (?!buoc)/ },
  { k: 'buoc', label: 'Dừng ở một bước', re: /dung o buoc|tu lam lai|^[^:]{2,60}: / },
  { k: 'khac', label: 'Khác' },
] as const;
export type NhomHoan = (typeof NHOM_HOAN)[number]['k'];

/** Nhóm theo lý do mới nhất (lý do nối bằng “ · ”, cái sau mới hơn); bạn tự hoãn (by 'tay') là nhóm riêng. */
export function nhomHoan(hoan: { lyDo?: string; by?: string } | undefined | null): NhomHoan {
  if (!hoan) return 'khac';
  if (hoan.by === 'tay') return 'tay';
  const ve = gonLyDo(hoan.lyDo).split(' · ').filter(Boolean);
  const t = khongDau(ve[ve.length - 1] || '');
  if (!t) return 'khac';
  for (const n of NHOM_HOAN) if ('re' in n && n.re.test(t)) return n.k;
  return 'khac';
}
