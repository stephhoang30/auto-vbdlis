// Các bản vá lên máy điền 1.0.3 (src/legacy/panel.js) lúc build.
// Tệp gốc giữ nguyên từng chữ để đối chiếu; mọi thay đổi nằm ở đây, mỗi bản vá kiểm đúng số chỗ khớp.

/** Thay đúng `count` chỗ, sai số chỗ thì dừng build. */
function replaceExact(src, find, to, count, name) {
  const parts = src.split(find);
  if (parts.length - 1 !== count) throw new Error(`Bản vá "${name}": cần ${count} chỗ, thấy ${parts.length - 1}`);
  return parts.join(to);
}

function replaceRegex(src, re, to, count, name) {
  const n = (src.match(re) || []).length;
  if (n !== count) throw new Error(`Bản vá "${name}": cần ${count} chỗ, thấy ${n}`);
  return src.replace(re, to);
}

export const patches = [
  {
    name: 'khoi-dong',
    // Bản cũ: bấm biểu tượng thì chèn panel.js, chèn lần nữa là ẩn/hiện bảng.
    // Bản mới: máy điền tự nạp theo trang, không có chuyện ẩn/hiện; khung cũ còn sót thì bỏ.
    apply(src) {
      const a = src.indexOf('  const old = document.getElementById(HOST_ID);\n');
      const endMark = '  noteShown(true);\n';
      const b = src.indexOf(endMark, a);
      if (a < 0 || b < 0 || b - a > 1500) throw new Error('Bản vá "khoi-dong": không thấy đoạn khởi động');
      return src.slice(0, a) + '  { const old = document.getElementById(HOST_ID); if (old) old.remove(); }\n' + src.slice(b + endMark.length);
    },
  },
  {
    name: 'khung-an',
    // Khung của máy điền nằm ngoài màn hình (vẫn được dựng để logic cũ đọc/ghi như trước), người dùng xem ở bảng bên.
    apply: (src) =>
      replaceExact(
        src,
        "host.style.cssText = 'all:initial;position:fixed;top:72px;right:16px;z-index:2147483647;';",
        "host.style.cssText = 'all:initial;position:fixed;left:-99999px;top:0;opacity:0;pointer-events:none;z-index:-1;';",
        1,
        'khung-an'
      ),
  },
  {
    name: 'khong-gan-canh',
    // Không khôi phục vị trí / gắn cạnh phải của bảng cũ (gắn cạnh sửa CSS của trang VBDLIS).
    apply: (src) => replaceExact(src, '    applyBox(r.tbBox);\n', '    applyBox(null);\n', 1, 'khong-gan-canh'),
  },
  {
    name: 'hop-hoi',
    // confirm()/prompt() của trình duyệt chặn cả trang → câu trả lời do bảng bên đưa sang (xem bridge.js).
    apply(src) {
      src = replaceRegex(src, /(?<![\w.$])confirm\(/g, 'uiConfirm(', 15, 'hop-hoi/confirm');
      return replaceRegex(src, /(?<![\w.$])prompt\(/g, 'uiPrompt(', 2, 'hop-hoi/prompt');
    },
  },
];

/** Áp mọi bản vá rồi chèn lớp nối vào cuối closure. */
export function buildEngine(panelSrc, bridgeSrc) {
  let src = panelSrc;
  for (const p of patches) src = p.apply(src);
  const tail = src.lastIndexOf('})();');
  if (tail < 0 || src.slice(tail + 5).trim()) throw new Error('Không thấy dấu đóng closure của panel.js');
  return src.slice(0, tail) + '\n' + bridgeSrc + '\n})();\n';
}
