// (07/12) Số bản tự tăng lúc build: trước đây manifest luôn 1.0.0 nên không biết Chrome đã nạp bản mới chưa.
// Gốc = version trong manifest.src.json (bản phát hành, ví dụ 1.0.0). Mỗi lần build có nội dung khác bản đang có trên đĩa → bản sau:
// 1.0.0 → 1.0.1 → … → 1.0.9 → 1.1.0 → … → 1.1.9 → 1.2.0 (người dùng chọn: số cuối 0–9, hết 9 thì sang số giữa).
// Nội dung không đổi (mã build.json như cũ) thì giữ số cũ: tiện ích không tự tải lại vô ích. Gốc lớn hơn bản trên đĩa thì lấy gốc.

const so3 = (v) => {
  const p = String(v || '').split('.');
  return p.length === 3 && p.every((x) => /^\d+$/.test(x)) ? p.map(Number) : null;
};
const lonHon = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** bản cập nhật kế tiếp */
export function banSau(v) {
  const [a, b, c] = so3(v);
  return c < 9 ? `${a}.${b}.${c + 1}` : `${a}.${b + 1}.0`;
}

/** số bản cho lần build này; `cu` = bản đang có trên đĩa {id, version} */
export function banBuild(id, cu, goc) {
  const g = so3(goc);
  const v = cu && so3(cu.version);
  if (!g) return goc;
  if (!v || lonHon(v, g) < 0) return goc;
  if (cu.id === id) return cu.version;
  return banSau(cu.version);
}
