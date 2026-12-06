// (07/12) Số bản tự đóng lúc build: trước đây manifest luôn 1.0.0 nên không biết Chrome đã nạp bản mới chưa.
// version (Chrome đòi 1–4 số nguyên ≤ 65535, phải tăng dần) = <chính>.<năm 2 số>.<thángngày>.<giờphút>, ví dụ 1.26.1207.318
// version_name (hiện ở Cài đặt › Phiên bản và chrome://extensions) = "07/12 03:18"
// Build lại mà nội dung không đổi (mã build.json như cũ) thì giữ số bản cũ: tiện ích không tự tải lại vô ích.

const hai = (n) => String(n).padStart(2, '0');

/** số bản theo giờ máy build */
export function soBan(d, chinh = 1) {
  const version = [chinh, d.getFullYear() % 100, (d.getMonth() + 1) * 100 + d.getDate(), d.getHours() * 100 + d.getMinutes()].join('.');
  const version_name = `${hai(d.getDate())}/${hai(d.getMonth() + 1)} ${hai(d.getHours())}:${hai(d.getMinutes())}`;
  return { version, version_name };
}

/** số bản cho lần build này: nội dung như bản đang có trên đĩa thì giữ số cũ */
export function banBuild(id, cu, d, chinh = 1) {
  if (cu && cu.id === id && cu.version && cu.version_name) return { version: cu.version, version_name: cu.version_name };
  return soBan(d, chinh);
}
