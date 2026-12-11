// (11/12, người dùng: “sửa lại toàn bộ phần message … cho đẹp hơn, ngắn gọn hơn, đúng trọng tâm hơn, trình bày có logic, mạch lạc”,
// “đổi phong cách hiện message cho thân thiện hơn”) Thẻ Tạm hoãn / Cần bạn ở màn Hồ sơ của bảng bên: mỗi thông báo gồm
// 1. tiêu đề ngắn: chuyện gì (dòng TB ở Danh sách cũng dùng câu này),
// 2. một câu nói thường: vì sao, không icon, không “–”, không lời dặn,
// 3. vài dòng nhãn, giá trị: thửa nào, GCN số mấy, bước nào.
// Lý do máy điền ghi (bản cũ lẫn bản mới) đi qua hienLyDo rồi mới vào đây.
import { hienLyDo, khongDau } from './ly-do';

export interface Dong {
  nhan: string;
  giaTri: string;
}
export interface ThongBao {
  tieuDe: string;
  cau: string;
  dong: Dong[];
}

/** viết hoa chữ đầu, có dấu chấm cuối (câu kết bằng ngoặc kép thì dấu chấm nằm sau ngoặc) */
export function cau(s: string): string {
  let t = String(s || '')
    .replace(/\s+/g, ' ')
    .replace(/[\s,;:–-]+$/, '')
    .trim();
  if (!t) return '';
  t = t[0].toUpperCase() + t.slice(1);
  return /[.!?…]”?$/.test(t) ? t : t + '.';
}
const hoaDau = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** “tờ X thửa Y” | “thửa Y/X” | “X(Y)” (VBDLIS: thửa(tờ)) → “Tờ X thửa Y” */
function thuaTrong(s: string): string {
  let m = /tờ\s+([\w./-]+)\s+thửa\s+([\w./-]+)/i.exec(s);
  if (m) return `Tờ ${m[1]} thửa ${m[2]}`;
  m = /thửa(?: biến động| đất)?\s+(\d+)\/(\d+)/i.exec(s);
  if (m) return `Tờ ${m[2]} thửa ${m[1]}`;
  m = /thửa(?: đất)?\s+(\d+)\((\d+)\)/i.exec(s);
  if (m) return `Tờ ${m[2]} thửa ${m[1]}`;
  return '';
}
const gcnSo = (s: string) => (/số phát hành\s+([^,)·]+)/i.exec(s) || [])[1]?.trim() || '';
const gcnVaoSo = (s: string) => {
  const so = (/số vào sổ\s+([^,)·]+)/i.exec(s) || [])[1]?.trim() || '';
  const ngay = (/ngày vào sổ\s+([^,)·]+)/i.exec(s) || [])[1]?.trim() || '';
  return [so, ngay].filter(Boolean).join(', ');
};
/** chữ trong ngoặc kép dài nhất (thường là câu của hộp / trang) */
function trichDai(s: string): string {
  const all = [...s.matchAll(/“([^”]+)”/g)].map((m) => m[1].trim());
  return all.sort((a, b) => b.length - a.length)[0] || '';
}
/** câu của hộp hỏi, bỏ “Tiêu đề: ” nếu tiêu đề chỉ là “Xác nhận / Thông báo …” */
const cauHop = (s: string) => s.replace(/^(xác nhận|thông báo|cảnh báo|lỗi|hộp thông báo của trang)\s*:\s*/i, '');

/** “Bước: lỗi” của lý do khi vướng (brLyDo) */
function tachBuoc(s: string): { buoc: string; loi: string } {
  const m = /^Dừng ở bước (.+?)(?:: (.+))?$/.exec(s);
  if (m) return { buoc: m[1], loi: m[2] || '' };
  const k = /^([^:“”]{2,60}): (.+)$/.exec(s);
  return k ? { buoc: k[1], loi: k[2] } : { buoc: '', loi: s };
}

/** câu lỗi của máy điền → câu nói thường */
export function noiThuong(s: string): string {
  let t = String(s || '').trim();
  t = t.replace(/^trang (đang )?(hiện|báo|hỏi)/i, 'VBDLIS $1$2');
  t = t.replace(/\btrang đang hiện hộp\b/gi, 'VBDLIS đang hiện hộp');
  t = t.replace(/^đang mở (.+)$/i, (_, w: string) => (/^(cửa sổ|hộp|khung)/i.test(w) ? `Còn ${w} đang mở` : `Còn cửa sổ ${w} đang mở`));
  t = t.replace(/\(trang báo lỗi \/ thiếu ô\?\)/gi, '(VBDLIS báo lỗi hoặc thiếu ô)');
  t = t.replace(/\btiện ích\b/gi, 'máy').replace(/🤖\s*/g, '');
  t = t.replace(/\bTẠM HOÃN\b/g, 'tạm hoãn').replace(/“\s+/g, '“');
  return t;
}
/** bỏ vế chỉ là lời dặn còn sót (“…, đóng cửa sổ đó rồi bấm “Chạy cả TB” lại”) – thẻ Tạm hoãn chỉ nói chuyện gì, vì sao */
const DAN = /rồi bấm|bấm “|bấm nút|để làm tiếp|tắt \/ bật|bật lại|tắt rồi|^(bạn|hãy|xem|kiểm tra)\b/i;
const boDan = (s: string) =>
  s
    .split(/, (?![^“]*”)/)
    .filter((x, i) => i === 0 || !DAN.test(x.trim()))
    .join(', ');

const TAY: ThongBao = { tieuDe: 'Bạn tạm hoãn', cau: '', dong: [] };

/** Thẻ Tạm hoãn: lý do đã ghi (và câu lỗi thật của lần chạy) → tiêu đề, câu, dòng. by 'tay' = bạn tự hoãn */
export function thongBaoHoan(lyDo: string | undefined | null, loi?: string | null, by?: string): ThongBao {
  const ly = hienLyDo(lyDo, loi);
  const ve = ly.text.split(' · ').filter(Boolean);
  const s = ve[ve.length - 1] || '';
  const out = docLyDo(s, by);
  // câu lỗi thật chưa gộp được vào lý do → thêm một dòng
  const e = !ly.gop ? hienLyDo('', loi).text : '';
  if (e && !khongDau(out.cau + out.dong.map((d) => d.giaTri).join(' ')).includes(khongDau(e))) out.dong.push({ nhan: 'Lần chạy cuối', giaTri: cau(noiThuong(e)) });
  return out;
}

function docLyDo(s: string, by?: string): ThongBao {
  const t = khongDau(s);
  if (by === 'tay') return { ...TAY, cau: cau(s), dong: [] };
  if (!t) return { tieuDe: 'Tạm hoãn', cau: '', dong: [] };

  // đơn không có thửa nào (mọi thửa bị bỏ qua)
  if (/^don khong co thua/.test(t)) {
    let rest = s.replace(/^Đơn không có thửa:\s*/i, '');
    let chung = '';
    if (/^VBDLIS không nhận /i.test(rest)) {
      chung = 'VBDLIS không nhận';
      rest = rest.replace(/^VBDLIS không nhận /i, '');
    }
    const dong = rest
      .split(/,\s*(?=tờ\s)/i)
      .map((x) => {
        const m = /^tờ\s+(\S+)\s+thửa\s+(\S+)\s*(.*)$/i.exec(x.trim());
        if (!m) return null;
        const why = chung || m[3];
        const w = khongDau(why);
        const giaTri = /da co gcn/.test(w)
          ? `Đã có GCN${gcnSo(why) ? ' ' + gcnSo(why) : ''}`
          : /ton tai/.test(w)
            ? 'Đã có trên VBDLIS'
            : /trung trong tb/.test(w)
              ? 'Trùng thửa khác trong TB'
              : /khong nhan/.test(w)
                ? 'VBDLIS không nhận'
                : hoaDau(why) || 'Không nhập được';
        return { nhan: `Tờ ${m[1]} thửa ${m[2]}`, giaTri };
      })
      .filter((x): x is Dong => !!x);
    return {
      tieuDe: 'Đơn chưa có thửa nào',
      cau: dong.length > 1 ? `Cả ${dong.length} thửa đều không nhập được.` : 'Thửa của hồ sơ không nhập được.',
      dong,
    };
  }

  // thửa đã có GCN: VBDLIS hỏi chọn GCN biến động
  if (/thua bien dong|da co gcn|chon giay chung nhan|chon gcn/.test(t)) {
    const thua = thuaTrong(s);
    const so = gcnSo(s);
    const vs = gcnVaoSo(s);
    const dong: Dong[] = [];
    if (thua) dong.push({ nhan: 'Thửa', giaTri: thua });
    if (so) dong.push({ nhan: 'GCN', giaTri: so });
    if (vs) dong.push({ nhan: 'Vào sổ', giaTri: vs });
    return {
      tieuDe: 'Thửa đã có GCN',
      cau: /khong dong duoc/.test(t)
        ? 'Không đóng được cửa sổ chọn GCN biến động.'
        : thua
          ? 'VBDLIS hỏi chọn GCN biến động nên chưa nhập thửa này.'
          : 'VBDLIS mở cửa sổ chọn GCN biến động nên chưa làm tiếp được.',
      dong,
    };
  }

  // tệp quét chưa ký số
  if (/ky so/.test(t)) {
    const tep = /\bddk\b|don dang ky/.test(t) ? 'Đơn đăng ký (DDK)' : /\btbxn\b|thong bao/.test(t) ? 'Thông báo xác nhận (TBXN)' : 'Tệp quét';
    return { tieuDe: 'Tệp chưa ký số', cau: `${tep} chưa có chữ ký số.`, dong: [] };
  }

  // thửa đã tồn tại trên VBDLIS
  if (/ton tai thua|da ton tai/.test(t)) {
    const thua = thuaTrong(s);
    return {
      tieuDe: 'Thửa đã có trên VBDLIS',
      cau: /lich su/.test(t) ? 'VBDLIS báo thửa này đã tồn tại trong lịch sử.' : 'VBDLIS báo thửa này đã tồn tại.',
      dong: thua ? [{ nhan: 'Thửa', giaTri: thua }] : [],
    };
  }

  // hộp hỏi chưa gặp (Tự động chờ 3 giây rồi bấm nút từ chối)
  if (/hop hoi chua day|hop khi roi tb|^hop hoi/.test(t) || (/vbdlis (dang )?hien hop|trang (dang )?hien hop|trang hoi/.test(t) && !/chon giay/.test(t))) {
    const q = cauHop(trichDai(s));
    return {
      tieuDe: 'VBDLIS hỏi một câu chưa gặp',
      cau: q ? `“${cau(q).replace(/\.$/, '')}”` : 'VBDLIS hiện một hộp hỏi máy chưa biết trả lời.',
      dong: [],
    };
  }

  // đã bấm mà chưa rõ kết quả
  if (/chua ro ket qua|chua thay .*thanh cong/.test(t)) {
    const { buoc } = tachBuoc(s);
    const luu = /luu ho so/.test(t);
    return {
      tieuDe: 'Chưa rõ đã xong chưa',
      cau: luu ? 'Đã bấm Lưu hồ sơ nhưng VBDLIS chưa báo thành công.' : 'Đã bấm nhưng VBDLIS chưa báo kết quả.',
      dong: buoc && !luu && !/^da bam/.test(khongDau(buoc)) ? [{ nhan: 'Bước', giaTri: buoc }] : [],
    };
  }

  // trùng hồ sơ / số biên nhận
  if (/cung so bien nhan/.test(t)) return { tieuDe: 'Trùng số biên nhận', cau: 'VBDLIS có nhiều hồ sơ cùng số biên nhận này.', dong: [] };
  if (/so bien nhan .*da dung/.test(t)) {
    const n = (/tìm (\d+) lần/.exec(s) || [])[1];
    return {
      tieuDe: 'Số biên nhận đã được dùng',
      cau: 'Số biên nhận đã gắn với hồ sơ khác mà tài khoản này không thấy hồ sơ đó.',
      dong: n ? [{ nhan: 'Đã tìm', giaTri: `${n} lần` }] : [],
    };
  }
  if (/^trung thua/.test(t)) return { tieuDe: 'Trùng thửa', cau: cau(s), dong: [] };

  // cửa sổ không đóng sau khi bấm Lưu
  if (/khong dong sau khi bam luu|chua dong/.test(t)) {
    const q = trichDai(s);
    const cs = /cua so chu/.test(t) ? 'chủ' : 'thửa';
    return {
      tieuDe: 'Cửa sổ chưa đóng sau khi Lưu',
      cau: q ? `VBDLIS báo: “${cau(cauHop(q)).replace(/\.$/, '')}”` : `Đã bấm Lưu nhưng cửa sổ ${cs} vẫn mở.`,
      dong: thuaTrong(s) ? [{ nhan: 'Thửa', giaTri: thuaTrong(s) }] : [],
    };
  }

  // làm lại nhiều lần không qua
  const lap = /^(.*?),? tự làm lại (\d+) lần không qua$/i.exec(s);
  if (lap) {
    const inner = docLyDo(lap[1].replace(/^Đứng ở /i, 'Dừng ở bước '), by);
    return { tieuDe: 'Làm lại nhiều lần chưa qua', cau: inner.cau || cau(inner.tieuDe), dong: [...inner.dong, { nhan: 'Đã thử', giaTri: `${lap[2]} lần` }] };
  }

  // pháp lý
  if (/phap ly/.test(t)) {
    const { loi } = tachBuoc(s);
    const l = /^lỗi cập nhật dữ liệu pháp lý$/i.test(loi) ? '' : loi;
    return { tieuDe: 'Vướng ở bước pháp lý', cau: l ? cau(noiThuong(l)) : 'Chưa cập nhật được dữ liệu pháp lý.', dong: [] };
  }

  // vướng ở một bước: “Bước: lỗi” → chuyện gì (chưa làm tiếp được), vì sao (câu lỗi), ở đâu (bước)
  const { buoc, loi } = tachBuoc(s);
  if (buoc) return { tieuDe: 'Chưa làm tiếp được', cau: cau(noiThuong(boDan(loi))), dong: [{ nhan: 'Bước', giaTri: hoaDau(buoc.replace(/^Lỗi\s+/i, '')) }] };
  return { tieuDe: 'Chưa làm tiếp được', cau: cau(noiThuong(boDan(s))), dong: [] };
}

/** dòng máy điền gửi lên thẻ (hỏi bạn, báo lỗi): bỏ icon, bỏ “TB 945 – Tên:” ở đầu (thẻ đã có), chia vế “–” thành câu */
export function dongMay(text: string): string {
  const t = String(text || '')
    .replace(/[\p{Extended_Pictographic}️▶⏸⚡✗✓•]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(Đã tạm hoãn )?TB \d+( – [^:]{1,60})?:\s*/, '');
  return t
    .split(/ – | → /)
    .map((x) => x.trim())
    .filter((x) => x && !/^(làm TB khác|đã tạm hoãn TB \d+|máy làm TB khác)\.?$/i.test(noiThuong(x)))
    .map((x) => cau(noiThuong(x)))
    .join(' ');
}

/** chữ nút của máy điền, gọn lại */
export function nutMay(label: string): string {
  const t = String(label || '')
    .replace(/[\p{Extended_Pictographic}️▶⏸⚡]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^Bỏ tạm hoãn, chạy TB \d+$/i.test(t)) return 'Bỏ hoãn và chạy';
  if (/^Mở lại thửa đã bỏ qua$/i.test(t)) return 'Mở lại thửa bỏ qua';
  return t;
}
