// Các bản vá lên máy điền 1.0.3 (src/legacy/panel.js, np-lib.js) lúc build.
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
  {
    name: 'tra-hop-tien-trinh',
    // Rà phiên nhập 04–05/12: sau “Thực hiện” Trả hồ sơ, VBDLIS hiện hộp tiến trình “Kiểm tra ngăn chặn trả hồ sơ … Đang xử lý … 0%”.
    // Bản cũ coi là hộp hỏi lạ → dừng, người dùng phải bấm ▶ cho từng TB. Nay coi như trang đang xử lý: chờ tiếp, quá 5 phút mới dừng như cũ.
    apply: (src) =>
      replaceExact(
        src,
        '          const d = await dlgNow(canAsk ? TRA_DIALOGS : [], !canAsk);\n          if (d && d.answered) confirmed++;\n          else if (d) {\n',
        '          const d = await dlgNow(canAsk ? TRA_DIALOGS : [], !canAsk);\n          if (d && d.answered) confirmed++;\n          else if (d) {\n' +
          '            if (brProgressDlg(d) && Date.now() - t0 <= 5 * 60000 * slowK()) {\n              lastBusy = Date.now();\n              await sleep(300);\n              continue;\n            }\n',
        1,
        'tra-hop-tien-trinh'
      ),
  },
  {
    name: 'giu-ly-do-vuong',
    // Lý do tạm hoãn của bản cũ chỉ ghi tên bước (để file sao lưu không chứa chữ lỗi); câu lỗi thật mất khi lần chạy sau xóa dòng báo.
    // Nay giữ câu lỗi cuối của từng TB ở khóa riêng `vdnErr` (không vào file sao lưu) cho bảng bên hiện.
    apply: (src) => replaceExact(src, '\n        if (ns) {\n', '\n        brErr(tb && tbKnown ? tb.tb : null, m);\n        if (ns) {\n', 1, 'giu-ly-do-vuong'),
  },
  {
    name: 'do-thoi-gian',
    // Đo thời gian máy điền thật sự chạy cho từng TB: báo cho lớp nối biết lần chạy đang làm TB nào (lúc bắt đầu và khi đổi TB giữa chừng).
    apply(src) {
      src = replaceExact(src, '    S.running = true;\n    S.stopReq = false;\n', '    S.running = true;\n    S.stopReq = false;\n    brRunTb(tb);\n', 1, 'do-thoi-gian/chay');
      return replaceExact(src, '    const setTb = (x) => {\n      tb = x;\n', '    const setTb = (x) => {\n      tb = x;\n      brRunTb(x);\n', 1, 'do-thoi-gian/doi-tb');
    },
  },
  {
    name: 'rat-nhanh',
    // Thêm mức tốc độ “Rất nhanh”: các khoảng nghỉ giữa bước còn 0,35 lần (mức Nhanh là 0,6). Thời hạn chờ trang không ngắn đi (slowK ≥ 1).
    apply: (src) => replaceExact(src, 'const SPEEDS = { nhanh: 0.6, vua: 1, cham: 1.8, ratcham: 3 };', 'const SPEEDS = { ratnhanh: 0.35, nhanh: 0.6, vua: 1, cham: 1.8, ratcham: 3 };', 1, 'rat-nhanh'),
  },
  {
    name: 'soat-nhip-nhanh',
    // waitUntil (32 chỗ chờ “tới khi trang xong”) soát lại mỗi 250 ms → 80 ms: trang xong lúc nào làm tiếp lúc đó, bớt trung bình ~85 ms mỗi chỗ chờ.
    // Điều kiện và thời hạn giữ nguyên; lần soát đầu vẫn là ngay lập tức như cũ.
    apply: (src) => replaceExact(src, '      await new Promise((r) => setTimeout(r, 250));\n', '      await new Promise((r) => setTimeout(r, 80));\n', 1, 'soat-nhip-nhanh'),
  },
  {
    name: 'gt-da-tai-that',
    // Nhập Phần 2 (05/12): dòng Giấy tờ đính kèm của trang Tiếp nhận luôn có sẵn nút “Xem lại” (#btnReview) bị ẩn → bản cũ tưởng file đã tải xong
    // ngay khi vừa thêm dòng, bấm “Lưu hồ sơ” lúc file chưa lên → hồ sơ lưu không có file. Nay chỉ tính là đã tải khi nút hiện ra hoặc ô tepDinhKem có giá trị.
    apply: (src) =>
      replaceExact(
        src,
        `uploaded: () => !!(tr.querySelector('#btnReview, a[type="delete"]') || (tr.querySelector('input[name="tepDinhKem"]') || {}).value),`,
        `uploaded: () => !!([...tr.querySelectorAll('#btnReview, a[type="delete"]')].some(shownEl) || (tr.querySelector('input[name="tepDinhKem"]') || {}).value),`,
        1,
        'gt-da-tai-that'
      ),
  },
  {
    name: 'dau-chon-khong-tinh-re-chuot',
    // Nhập Phần 2 (05/12, TB 1066): bảng “Chọn người xử lý” hiện ✓ ở cột STT cho cả dòng đang RÊ CHUỘT (CSS :hover). Cửa sổ Chrome nhỏ → hộp chọn
    // hiện ngay dưới con trỏ → máy thấy 2 dòng “được chọn”, không dám Thực thi. Dòng đang rê chuột mà không có lớp chọn thật (selectUser…) → không tính.
    apply: (src) =>
      replaceExact(
        src,
        '  function rowMarkTier(tr) {\n',
        "  function rowMarkTier(tr) {\n    if (tr.matches && tr.matches(':hover') && !/(^|\\s)(selected|selectuser|select-user|is-selected|selected-row|row-selected|active|chosen)(\\s|$)/i.test(tr.className || '')) return 0;\n",
        1,
        'dau-chon-khong-tinh-re-chuot'
      ),
  },
  {
    name: 'gt-thieu-thi-hoan',
    // Tự động mà hàng chờ thiếu file DDK/TBXN của TB: bản cũ vẫn Lưu hồ sơ (hồ sơ không có file, phải gắn tay sau). Nay tạm hoãn TB đó, chưa lưu.
    apply: (src) =>
      replaceExact(
        src,
        '        const g = await ganGiayToTN(tb, cur, stopIf);\n        (g.thieu ? cur.skip : cur.ok)(g.text);\n',
        "        const g = await ganGiayToTN(tb, cur, stopIf);\n        if (g.thieu && AUTO()) throw new Error('Giấy tờ đính kèm chưa đủ – ' + g.text);\n        (g.thieu ? cur.skip : cur.ok)(g.text);\n",
        1,
        'gt-thieu-thi-hoan'
      ),
  },
];

/** Bản vá lên np-lib.js (bước riêng Lục Nam, chạy trong trang – world MAIN). */
export const npLibPatches = [
  {
    name: 'np-doi-ban',
    // np-lib nạp lại mỗi lần gọi nhưng bỏ qua nếu trang đã có bản cùng số → đổi số để bản vá có hiệu lực cả ở tab chưa F5.
    apply: (src) => replaceExact(src, '  const VERSION = 35;', '  const VERSION = 36;', 1, 'np-doi-ban'),
  },
  {
    name: 'dong-lich-sau-khi-dien',
    // Nhập Phần 2 (05/12): điền Ngày sinh (Thông tin cá nhân của chủ hộ) → fill() focus ô → lịch jQuery UI của VBDLIS tự mở (showOn = focus).
    // blur giả không đóng được lịch (chỉ đóng khi bấm chuột thật ra ngoài / Tab / Esc) → lịch nằm đè cửa sổ Nhập đơn tới khi người dùng bấm chuột.
    // Nay điền xong ô có lịch thì đóng lịch bằng API của trang (chỉ đóng khi lịch đang mở cho chính ô đó).
    apply: (src) =>
      replaceExact(
        src,
        "  async function fill(el, v, { numeric = false, label = '' } = {}) {\n",
        '  function hideDp(el) {\n' +
          "    try { const $ = J(); if (el && $ && $.datepicker && $(el).hasClass('hasDatepicker')) $(el).datepicker('hide'); } catch (e) {}\n" +
          '  }\n' +
          '  async function fill(el, v, o) {\n' +
          '    try { return await fillRaw(el, v, o); } finally { hideDp(el); }\n' +
          '  }\n' +
          "  async function fillRaw(el, v, { numeric = false, label = '' } = {}) {\n",
        1,
        'dong-lich-sau-khi-dien'
      ),
  },
];

export function buildNpLib(src) {
  for (const p of npLibPatches) src = p.apply(src);
  return src;
}

/** Áp mọi bản vá rồi chèn lớp nối vào cuối closure. */
export function buildEngine(panelSrc, bridgeSrc) {
  let src = panelSrc;
  for (const p of patches) src = p.apply(src);
  const tail = src.lastIndexOf('})();');
  if (tail < 0 || src.slice(tail + 5).trim()) throw new Error('Không thấy dấu đóng closure của panel.js');
  return src.slice(0, tail) + '\n' + bridgeSrc + '\n})();\n';
}
