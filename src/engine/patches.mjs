// Các bản vá lên máy điền 1.0.3 (src/legacy/panel.js, np-lib.js) lúc build.
// Tệp gốc giữ nguyên từng chữ để đối chiếu; mọi thay đổi nằm ở đây, mỗi bản vá kiểm đúng số chỗ khớp.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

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
    name: 'ghim-vai-tro',
    // Tab đã ghim tài khoản (kho cookie riêng, xem src/shared/ghim.ts) nằm ở cửa sổ thường nhưng phải dùng tùy chọn + tab Tự động
    // của cửa sổ ẩn danh (tbOptsAn, tbAutoTabAn). Bản cũ chỉ hỏi bộ chạy nền khi trang không có cờ inIncognitoContext;
    // nay luôn hỏi, bộ chạy nền trả "ẩn danh" cho cả tab đã ghim.
    apply(src) {
      src = replaceExact(src, "    if (!(chrome.extension && 'inIncognitoContext' in chrome.extension)) {\n", '    {\n', 1, 'ghim-vai-tro/hoi');
      return replaceExact(src, '        INCOG = !!(w0 && w0.incognito);\n', '        INCOG = INCOG || !!(w0 && w0.incognito);\n', 1, 'ghim-vai-tro/co');
    },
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
  {
    name: 'ont-cln',
    // Thửa ONT+CLN (người dùng 05/12): bản cũ đưa nguyên “ONT+CLN” vào ô MĐSD cấp giấy (chỉ có ONT, CLN riêng) → không chọn được, TB tạm hoãn.
    // Nay bộ điền chọn ONT cho dòng 1; tổng > 360 m² thì bước np-lib B_ontCln sửa dòng 1 còn 360 m² và thêm dòng 2 CLN phần còn lại
    // (cả ở cửa sổ thửa lúc Tiếp nhận nếu cửa sổ đó có khung Mục đích sử dụng); ≤ 360 m² thì cả thửa ONT. Hàm brOntCln… ở bridge.js.
    // ODT+CLN (TDP Thân, 07/12) cùng luật, dòng 1 là ODT.
    apply(src) {
      src = replaceExact(
        src,
        '    if (isNP()) return m; // Xã Lục Nam (xã – đất ở nông thôn): giữ nguyên ONT, không đổi ODT\n',
        '    if (isNP()) return brMdsdNP(t, m); // Xã Lục Nam (xã – đất ở nông thôn): giữ nguyên ONT, không đổi ODT; ONT+CLN ≤ 360 m² → ONT\n',
        1,
        'ont-cln/doi-chieu'
      );
      src = replaceExact(src, '        mdsd: thuaMdsd(t),\n', '        mdsd: brMdsdDien(t),\n', 1, 'ont-cln/dien');
      src = replaceExact(
        src,
        '        if (!pf.f) throw new Error(pf.err);\n        const bad = pf.f.results.filter((x) => !x.ok);\n',
        "        if (!pf.f) throw new Error(pf.err);\n        if (it.kind === 'thua') await brOntCln(it.t, cur);\n        const bad = pf.f.results.filter((x) => !x.ok);\n",
        1,
        'ont-cln/nhap-don'
      );
      return replaceExact(
        src,
        '          if (!pf.f) throw new Error(pf.err);\n          f = pf.f;\n',
        '          if (!pf.f) throw new Error(pf.err);\n          f = pf.f;\n          await brOntCln(t, cur, false);\n',
        1,
        'ont-cln/tiep-nhan'
      );
    },
  },
  {
    name: 'ly-do-gon',
    // Lý do tạm hoãn (người dùng 05/12: “báo lỗi nội dung phải ngắn gọn chính xác, đúng điểm lỗi”, không icon). Bản cũ chỉ ghi
    // “🤖 vướng ở bước “X” – xem dòng báo của lần chạy; sửa xong bỏ tạm hoãn để 🤖 làm lại”, câu lỗi thật mất khi lần chạy sau xóa dòng báo.
    // Nay: “X: câu lỗi thật” (brLyDo); mọi lý do máy tự ghi đi qua brGon (bỏ icon, lời dặn, số giấy tờ); thửa đã có GCN ghi rõ tờ, thửa,
    // số GCN. Lý do bạn tự gõ giữ nguyên. Hàm brGon, brLyDo, brLyDoGcn ở bridge.js.
    apply(src) {
      src = replaceExact(src, '  const nsReason = (c) => {\n', '  const nsReason = (c, m) => {\n', 1, 'ly-do-gon/ham');
      src = replaceExact(
        src,
        "    return `🤖 vướng ở bước “${t || 'tự động'}” – xem dòng báo của lần chạy; sửa xong bỏ tạm hoãn để 🤖 làm lại`;\n",
        '    return brLyDo(t, m);\n',
        1,
        'ly-do-gon/cau'
      );
      src = replaceExact(
        src,
        "              lyDo:\n                (e && e.actHtml ? nsReason(cur).replace(/ – xem dòng báo.*$/, ' – cần bạn xác nhận (đã bấm mà chưa rõ kết quả): chọn TB này, bấm ▶ để hiện nút trả lời') : nsReason(cur)) + kem,\n",
        "              lyDo: nsReason(cur, e && e.actHtml ? 'đã bấm nhưng chưa rõ kết quả, cần bạn xác nhận' : m) + kem,\n",
        1,
        'ly-do-gon/hoan'
      );
      src = replaceExact(src, '          why: nsReason(cur),\n', '          why: nsReason(cur, failMsg),\n', 1, 'ly-do-gon/giu');
      src = replaceExact(
        src,
        "      s.hoan = { at: now, lyDo: (extra && extra.lyDo) || '', ",
        "      s.hoan = { at: now, lyDo: by === 'auto' ? brGon((extra && extra.lyDo) || '') : (extra && extra.lyDo) || '', ",
        1,
        'ly-do-gon/ghi'
      );
      src = replaceExact(
        src,
        "      const lyDo1 = `Thửa biến động${tl ? ' ' + tl : ''}: đã có GCN${gcn ? ' (' + gcn + ')' : ''} – VBDLIS hỏi “Chọn giấy chứng nhận thực hiện biến động”, tiện ích không nhập thửa này; xem lại rồi bỏ tạm hoãn`;\n",
        '      const lyDo1 = brGon(brLyDoGcn(tl, gcn)); // đúng chữ đã ghi (markStage cũng làm gọn) → old.includes(lyDo1) không ghi trùng\n',
        1,
        'ly-do-gon/gcn'
      );
      return replaceExact(
        src,
        "      markStage(id, 'hoan', 'auto', { lyDo: `🤖 đứng ở “${w.kind}” – đã tự làm tiếp ${RESUME_MAX} lần không xong; xem dòng báo của lần chạy, sửa xong bỏ tạm hoãn để 🤖 làm lại` });\n",
        "      markStage(id, 'hoan', 'auto', { lyDo: `${h && h.why ? h.why : 'Đứng ở ' + w.kind}, tự làm lại ${RESUME_MAX} lần không qua` });\n",
        1,
        'ly-do-gon/lap'
      );
    },
  },
  {
    name: 'het-thua',
    // Theo bản gốc 1.22.23. Bản cũ: VBDLIS báo “Thửa đất đã tồn tại” thì bỏ qua thửa đó rồi vẫn bấm “Lưu thông tin đăng ký”, “Hoàn tất” kể cả khi
    // đơn không còn thửa nào, hồ sơ đi tiếp mà không có thửa (Lục Nam 05/12, TB 1054: thửa còn nằm ở đơn gốc). Nay 🤖 gặp đơn không có thửa nào
    // (mọi thửa của TB đều bị trang từ chối) thì tạm hoãn TB, không lưu đơn, làm TB khác. Còn ít nhất một thửa vào đơn: như cũ.
    // Chạy tay (không 🤖) như cũ: người dùng tự quyết bấm Lưu.
    apply: (src) =>
      replaceExact(
        src,
        '      // 5 (Tự động hết). Mọi ô khớp, không thiếu dữ liệu',
        HET_THUA + '      // 5 (Tự động hết). Mọi ô khớp, không thiếu dữ liệu',
        1,
        'het-thua'
      ),
  },
];

// Đoạn chèn của bản vá het-thua (trước bước 5 của runDon)
const HET_THUA = `      // (bản vá het-thua) đơn không có thửa nào → 🤖 tạm hoãn TB, không bấm “Lưu thông tin đăng ký”
      {
        const het = AUTO() ? brHetThua(items, skippedNow, noId.length) : null;
        if (het) {
          const id = String(tb.tb);
          const lyDo1 = brGon(brLyDoHetThua(het));
          const old = ((S.stage[id] || {}).hoan || {}).lyDo || '';
          markStage(id, 'hoan', 'auto', { lyDo: old && !old.includes(lyDo1) ? old + ' · ' + lyDo1 : lyDo1 });
          try {
            await stageChain;
          } catch (e) {}
          S.cvLeave = { tb: id, at: Date.now(), now: 1 }; // 🤖 đóng cửa sổ của TB này (không lưu), làm TB khác
          setEvt('⏸ TB ' + esc(id) + ' – ' + esc(whoOf(tb)) + ': ' + esc(lyDo1) + ' – 🤖 làm TB khác.', true);
          const e = new Error(lyDo1 + ' → đã tạm hoãn TB ' + id + ' – 🤖 làm TB khác');
          e.hoanSkip = true;
          throw e;
        }
      }
`;

// Bước np-lib B_ontCln (chèn vào STEPS). a: { datO, tong, ont, cln, thoiHan, nguonGoc, batBuoc }; datO = mã đất ở dòng 1 (ONT, ODT – 07/12), `ont` = diện tích dòng 1
const NP_ONT_CLN = `    async B_ontCln(a, log) {
      const pm = qa('.modal').filter(vis).filter((m) => q('.form-mucdichsudung', m)).pop();
      if (!pm) {
        if (a.batBuoc) throw new Error('Không thấy khung Mục đích sử dụng trong cửa sổ thửa');
        log.push('Cửa sổ thửa không có khung Mục đích sử dụng – không thêm CLN');
        return { skipped: true };
      }
      const fs = q('.form-mucdichsudung', pm);
      const ma = a.datO || 'ONT';
      const sels = () => qa('select[name="loaiMucDichSuDungId"]', fs);
      const rowOf = (s) => s.closest('.item-duplicate');
      const s1 = must(sels()[0], 'MĐSD dòng 1');
      if (s1.value !== ma) await sel2(s1, ma);
      const r1 = rowOf(s1);
      const d1 = qa('input[name="dienTich"]', r1);
      await fill(must(d1[0], 'Diện tích MĐSD dòng 1'), a.ont, { numeric: true, label: 'Diện tích ' + ma });
      if (d1[1]) await fill(d1[1], a.ont, { numeric: true, label: 'Diện tích nguồn gốc ' + ma });
      await sleep(300);
      if (sels().length < 2) {
        const fw = q(':scope > .form-wrapper', r1);
        const add = must(fw && q(':scope > .group-action > a.btnAdd', fw), 'nút Thêm (+) của dòng MĐSD');
        // nút Thêm chỉ ăn khi dòng đang được chọn (thử trên trang 05/12: bấm thẳng không ăn, bấm vào khung trước thì ăn) → chọn dòng như người bấm vào khung
        for (let k = 0; k < 2 && sels().length < 2; k++) {
          fw.click();
          await sleep(300);
          add.click();
          try { await waitFor(() => sels().length >= 2, 4000, 150, 'dòng MĐSD thứ 2'); } catch (e) { /* thử lại */ }
        }
        if (sels().length < 2) {
          const tip = qa('.tooltip-inner, .help-block, .error, .validation-message', pm).filter(vis).map((e) => norm(e.textContent)).filter(Boolean).slice(0, 2).join(' · ');
          throw new Error('Bấm Thêm (+) của dòng MĐSD mà không có dòng 2' + (tip ? ' (trang báo: ' + tip + ')' : ''));
        }
      }
      const s2 = sels()[1];
      const r2 = rowOf(s2);
      await sel2(s2, 'CLN');
      await sleep(300);
      const d2 = qa('input[name="dienTich"]', r2);
      await fill(must(d2[0], 'Diện tích MĐSD dòng 2'), a.cln, { numeric: true, label: 'Diện tích CLN' });
      if (d2[1]) await fill(d2[1], a.cln, { numeric: true, label: 'Diện tích nguồn gốc CLN' });
      const th = q('input[name="thoiHanSuDung"]', r2);
      if (th && a.thoiHan) setVal(th, a.thoiHan);
      const ng = q('select[name="loaiNguonGocSuDungDatId"]', r2);
      if (ng && a.nguonGoc) await sel2(ng, a.nguonGoc);
      await sleep(300);
      // kiểm lại cả hai dòng + diện tích thửa
      const errs = [];
      const [x1, x2] = sels();
      if (sels().length !== 2) errs.push('có ' + sels().length + ' dòng MĐSD');
      if (x1.value !== ma) errs.push('dòng 1 là ' + x1.value);
      if (!x2 || x2.value !== 'CLN') errs.push('dòng 2 là ' + (x2 ? x2.value : 'trống'));
      if (!sameVal(d1[0], a.ont, true)) errs.push('DT dòng 1 "' + d1[0].value + '"');
      if (!sameVal(d2[0], a.cln, true)) errs.push('DT dòng 2 "' + d2[0].value + '"');
      const stt = qa('input[name="soThuTu"]', fs).map((x) => norm(x.value));
      if (stt.join(',') !== '1,2') errs.push('số thứ tự ' + stt.join(','));
      const dtThua = qa('input[name="dienTich"]', pm).find((x) => !fs.contains(x));
      if (a.tong && dtThua && !sameVal(dtThua, a.tong, true)) errs.push('DT thửa "' + dtThua.value + '"');
      if (th && a.thoiHan && norm(th.value) !== norm(a.thoiHan)) errs.push('thời hạn dòng 2 "' + th.value + '"');
      if (errs.length) throw new Error('MĐSD ' + ma + '+CLN chưa đúng: ' + errs.join(', '));
      log.push('MĐSD: ' + ma + ' ' + a.ont + ' m² (STT 1) + CLN ' + a.cln + ' m² (STT 2)');
      return { datO: ma, ont: a.ont, cln: a.cln };
    },

`;

/** Bản vá lên np-lib.js (bước riêng Lục Nam, chạy trong trang – world MAIN). */
export const npLibPatches = [
  {
    name: 'np-doi-ban',
    // np-lib nạp lại mỗi lần gọi nhưng bỏ qua nếu trang đã có bản cùng số → đổi số để bản vá có hiệu lực cả ở tab chưa F5.
    apply: (src) => replaceExact(src, '  const VERSION = 35;', '  const VERSION = 37;', 1, 'np-doi-ban'),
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
  {
    name: 'np-ont-cln',
    // Thửa ONT+CLN / ODT+CLN > 360 m² (người dùng 05/12, 07/12): cửa sổ “Thông tin thửa đất” › Mục đích sử dụng. Bộ điền đã chọn ONT (ODT) dòng 1 với cả diện tích.
    // Bước này: dòng 1 còn 360 m² (cả Diện tích của Nguồn gốc dòng 1), bấm nút Thêm (+) của dòng 1 (nút chỉ hiện và chỉ ăn khi dòng đang được chọn,
    // trang không cho thêm khi dòng 1 còn trống) → dòng 2 (Số thứ tự 2 trang tự đánh): CLN, phần còn lại, thời hạn + nguồn gốc của đất nông nghiệp.
    apply: (src) =>
      replaceExact(
        src,
        '    async B_ensureTicks(a, log) {',
        NP_ONT_CLN + '    async B_ensureTicks(a, log) {',
        1,
        'np-ont-cln'
      ),
  },
];

// Bộ hẹn giờ không bị bóp khi tab bị che (hen-gio.js): chèn ngay sau dòng mở closure / mở hàm, từ đó mọi setTimeout, setInterval,
// clearTimeout, clearInterval bên trong dùng bản này. Tệp gốc không đổi.
const HEN_GIO = readFileSync(new URL('./hen-gio.js', import.meta.url), 'utf8');
const MO_CLOSURE = '\n(() => {\n';
export function addTimers(src, open, name) {
  return replaceExact(src, open, open + HEN_GIO, 1, 'hen-gio/' + name);
}

export function buildNpLib(src) {
  src = addTimers(src, MO_CLOSURE, 'np-lib');
  for (const p of npLibPatches) src = p.apply(src);
  // (06/12) số bản kèm mã nội dung: sửa np-lib (a72447c, ae48811, a79bf14) mà quên đổi số thì tab chưa F5 vẫn chạy bản cũ sau khi tải lại tiện ích
  const h = createHash('sha1').update(src).digest('hex').slice(0, 8);
  return replaceExact(src, '  const VERSION = 37;', `  const VERSION = '37-${h}';`, 1, 'np-so-ban-theo-noi-dung');
}

/** bộ điền chạy trong từng khung của trang */
export function buildFiller(src) {
  return addTimers(src, MO_CLOSURE, 'filler');
}

/** hàm điền ô khó: bộ chạy nền gửi cả thân hàm vào trang nên bộ hẹn giờ phải nằm trong thân hàm */
export function buildPageSetter(src) {
  return addTimers(src, 'var vbdlisPageSetter = async function (items) {\n', 'page-setter');
}

/** Áp mọi bản vá rồi chèn lớp nối vào cuối closure. */
export function buildEngine(panelSrc, bridgeSrc) {
  let src = addTimers(panelSrc, MO_CLOSURE, 'panel');
  for (const p of patches) src = p.apply(src);
  const tail = src.lastIndexOf('})();');
  if (tail < 0 || src.slice(tail + 5).trim()) throw new Error('Không thấy dấu đóng closure của panel.js');
  return src.slice(0, tail) + '\n' + bridgeSrc + '\n})();\n';
}
