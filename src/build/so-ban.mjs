// (07/12) Số bản tự tăng lúc build: trước đây manifest luôn 1.0.0 nên không biết Chrome đã nạp bản mới chưa.
// Gốc = version trong manifest.src.json (bản phát hành, ví dụ 1.0.0). Build đầu tiên của gốc → đúng số gốc; mỗi lần build có nội dung khác
// bản đang có trên đĩa → thêm số thứ tư tăng dần (1.0.0.1, 1.0.0.2…). Nội dung không đổi (mã build.json như cũ) thì giữ số cũ:
// tiện ích không tự tải lại vô ích. Đổi gốc (phát hành 1.1.0) thì đếm lại.

/** `v` là gốc hoặc gốc + một số đếm */
function cungGoc(v, goc) {
  return v === goc || (v.startsWith(goc + '.') && v.split('.').length === goc.split('.').length + 1);
}

/** số bản cho lần build này; `cu` = bản đang có trên đĩa {id, version} */
export function banBuild(id, cu, goc) {
  if (!cu || !cu.version || !cungGoc(cu.version, goc)) return goc;
  if (cu.id === id) return cu.version;
  const dem = cu.version === goc ? 0 : Number(cu.version.split('.').pop()) || 0;
  return `${goc}.${dem + 1}`;
}
