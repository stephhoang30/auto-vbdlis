  // =====================================================================================
  // LỚP NỐI (bản mới 1.0.0) – được chèn vào cuối closure của máy điền lúc build.
  // Máy điền chạy ẩn trong trang; bảng bên (Side Panel) xem trạng thái và gửi lệnh qua đây.
  //  - ra:  { type: 'vdn-live', live }  → bộ chạy nền lưu theo tab cho bảng bên đọc
  //  - vào: { type: 'vdn-cmd', cmd, … } ← bảng bên
  // =====================================================================================
  const BR = { pre: null, seq: 0, timer: null, last: '', asks: [], pageErr: null };

  host.inert = true; // không nhận tiêu điểm / phím Tab của trang
  host.setAttribute('aria-hidden', 'true');

  // --- hộp hỏi: bảng bên hỏi người dùng trước rồi gửi sẵn câu trả lời kèm lệnh ---
  function brPre(pre) {
    BR.pre = pre || null;
    if (pre) setTimeout(() => BR.pre === pre && (BR.pre = null), 4000); // bộ xử lý cũ có thể hỏi sau một nhịp chờ
  }
  function uiConfirm(msg) {
    const p = BR.pre;
    if (p && Array.isArray(p.confirm) && p.confirm.length) return !!p.confirm.shift();
    BR.asks.push({ at: Date.now(), kind: 'confirm', text: String(msg || '') });
    BR.asks = BR.asks.slice(-5);
    brSoon();
    return false;
  }
  function uiPrompt(msg) {
    const p = BR.pre;
    if (p && typeof p.prompt === 'string') {
      const v = p.prompt;
      p.prompt = null;
      return v;
    }
    BR.asks.push({ at: Date.now(), kind: 'prompt', text: String(msg || '') });
    BR.asks = BR.asks.slice(-5);
    brSoon();
    return null;
  }

  // --- đọc phần hiển thị của máy điền thành dữ liệu (dòng chữ + nút) ---
  const BR_CLS = ['bad', 'warn', 'ok', 'sum', 'muted', 'hint', 'ldblock'];
  const brClean = (s) => String(s || '').replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  const brIsBtn = (el) => el.tagName === 'BUTTON';
  function brBid(el) {
    if (!el.dataset.bid) el.dataset.bid = String(++BR.seq);
    return el.dataset.bid;
  }
  function brActs(el) {
    return [...el.querySelectorAll('button')].map((b) => ({
      bid: brBid(b),
      label: brClean(b.textContent),
      pri: b.classList.contains('pri'),
      act: b.dataset.act || b.id || '',
      tb: b.dataset.tb || '',
      off: !!b.disabled,
    }));
  }
  function brLeafText(el) {
    let t = '';
    el.childNodes.forEach((n) => {
      if (n.nodeType === 3) t += n.nodeValue;
      else if (n.nodeType === 1 && !brIsBtn(n)) t += n.tagName === 'BR' ? '\n' : brLeafText(n);
    });
    return t;
  }
  function brLines(el, out, depth) {
    if (!el) return out;
    el.childNodes.forEach((n) => {
      if (n.nodeType === 3) {
        const t = brClean(n.nodeValue);
        if (t) out.push({ text: t });
        return;
      }
      if (n.nodeType !== 1 || n.style.display === 'none') return;
      const tag = n.tagName;
      if (tag === 'HR') return out.push({ hr: true });
      if (tag === 'STYLE' || tag === 'SCRIPT') return;
      if (tag === 'TABLE') {
        const rows = [...n.querySelectorAll('tr')].map((tr) => ({
          cells: [...tr.children].map((c) => brClean(c.textContent)),
          head: !!tr.querySelector('th'),
          cls: tr.className || '',
          tb: tr.dataset.tb || '',
        }));
        return out.push({ rows });
      }
      if (brIsBtn(n)) return out.push({ text: '', acts: [{ bid: brBid(n), label: brClean(n.textContent), pri: n.classList.contains('pri'), act: n.dataset.act || n.id || '', tb: n.dataset.tb || '', off: !!n.disabled }] });
      const blocky = depth < 4 && n.querySelector(':scope > div, :scope > p, :scope > table, :scope > details, :scope > pre, :scope > ul');
      if (blocky || tag === 'DETAILS') return brLines(n, out, depth + 1);
      const text = brClean(brLeafText(n));
      const acts = brActs(n);
      if (!text && !acts.length) return;
      const cls = BR_CLS.find((c) => n.classList.contains(c)) || '';
      out.push({ cls, text, ...(acts.length ? { acts } : {}) });
    });
    return out;
  }
  const brBlock = (sel) => {
    const el = root.querySelector(sel);
    if (!el || el.style.display === 'none') return [];
    return brLines(el, [], 0).slice(-400);
  };

  // --- hộp tiến trình của trang (“Đang xử lý … 35%”): không phải câu hỏi, chỉ cần chờ ---
  function brProgressDlg(d) {
    const t = norm(`${(d && d.title) || ''} ${(d && d.text) || ''}`);
    return /dang xu ly/.test(t) && /\d\s*%/.test(t);
  }

  // --- câu lỗi cuối của từng TB (khóa `vdnErr`, không vào file sao lưu) ---
  function brErr(tb, msg) {
    const text = String(msg || '').replace(/\s+/g, ' ').trim().slice(0, 400);
    if (tb == null || !text) return;
    try {
      chrome.storage.local.get('vdnErr', (r) => {
        if (chrome.runtime.lastError) return;
        const all = { ...((r && r.vdnErr) || {}), [String(tb)]: { at: Date.now(), text } };
        const keys = Object.keys(all);
        if (keys.length > 300) keys.sort((x, y) => all[x].at - all[y].at).slice(0, keys.length - 300).forEach((k) => delete all[k]);
        chrome.storage.local.set({ vdnErr: all });
      });
    } catch (e) {}
  }

  // --- hộp báo lỗi script của VBDLIS (“Nội dung lỗi: … Tập tin lỗi: … Dòng: …”) mà page-alert.js đã không cho hiện: giữ câu cuối cho bảng bên ---
  document.addEventListener('vdn-page-alert', (e) => {
    const text = brClean(e && e.detail).slice(0, 300);
    if (!text) return;
    BR.pageErr = { at: Date.now(), text, n: ((BR.pageErr && BR.pageErr.n) || 0) + 1 };
    brSoon();
  });

  // --- (23/12) ghi lệnh mẫu: src/engine/mau-lenh.js ghi ở trang khi công tắc bật, ở đây chỉ cất. Mỗi lệnh một khóa (nhiều tab không đè nhau) ---
  const MAU = 'mauLenh:';
  const MAU_MAX = 1500; // số lệnh mỗi lần nạp trang
  const MAU_MS = 2 * 3600 * 1000; // quên tắt: tự tắt sau 2 giờ (mauBat = lúc bật)
  let mauTu = 0;
  let mauN = 0;
  const mauBat = (tu) => {
    mauTu = Number(tu) || 0;
    try {
      sessionStorage.setItem('vdn-mau-bat', mauTu && Date.now() - mauTu < MAU_MS ? '1' : '0');
    } catch (e) {}
  };
  try {
    chrome.storage.local.get('mauBat', (r) => {
      if (!chrome.runtime.lastError) mauBat(r && r.mauBat);
    });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch.mauBat) mauBat(ch.mauBat.newValue);
    });
  } catch (e) {}
  document.addEventListener('vdn-mau-lenh', (e) => {
    if (typeof (e && e.detail) !== 'string' || mauN >= MAU_MAX) return;
    if (Date.now() - mauTu >= MAU_MS) return void chrome.storage.local.set({ mauBat: 0 });
    mauN++;
    try {
      chrome.storage.local.set({ [`${MAU}${Date.now()}-${String(mauN).padStart(4, '0')}`]: e.detail }, () => void chrome.runtime.lastError);
    } catch (er) {}
  });

  // --- hộp “Invalid Token” của VBDLIS (thử thật 06/12) ---
  // Một tab khác cùng tài khoản vừa mở phiên làm việc mới (tab chạy thêm) → mã xác thực nằm trong trang ĐANG MỞ thành cũ, mọi thao tác bị
  // máy chủ từ chối bằng hộp “Invalid Token”; tải lại trang là có mã mới. Tự động đang bật → tự tải lại (🤖 làm tiếp TB đang dở sau khi trang
  // tải xong), tối đa TOK_MAX lần trong TOK_MS – quá thì để nguyên cho bộ ngắt của 🤖 xử lý (tạm hoãn, phanh nhiều tab).
  const TOK_KEY = 'vbdlis-ln-dien-nhanh-invtok';
  const TOK_MAX = 3;
  const TOK_MS = 10 * 60 * 1000;
  let tokDang = false;
  function tokTick() {
    const pd = pageDialog();
    if (pd && /^invalid token\W*$/.test(dlgBody(pd))) tokLai();
  }
  // yêu cầu bị từ chối ngầm, không hộp báo (src/engine/page-alert.js bắt ở trang)
  document.addEventListener('vdn-invalid-token', () => tokLai());
  function tokLai() {
    if (tokDang || !AUTO()) return;
    const now = Date.now();
    let ds = [];
    try {
      ds = (JSON.parse(sessionStorage.getItem(TOK_KEY) || '[]') || []).filter((t) => now - t < TOK_MS);
    } catch (e) {}
    if (ds.length >= TOK_MAX) return;
    tokDang = true;
    try {
      sessionStorage.setItem(TOK_KEY, JSON.stringify([...ds, now]));
    } catch (e) {}
    log0(`🤖 Trang báo “Invalid Token” (mã xác thực của trang đã cũ) – tải lại trang rồi làm tiếp (lần ${ds.length + 1}/${TOK_MAX})`);
    setTimeout(() => location.reload(), 400);
  }
  setInterval(tokTick, 1000);

  // --- đo thời gian máy điền chạy cho từng TB (khóa `vdnTime`: TB → ms; chỉ tính lúc đang chạy, không tính lúc chờ hộp xác thực) ---
  const TM = { tb: null, last: 0, add: {}, flushAt: 0, busy: false };
  function brRunTb(x) {
    TM.tb = x && x.tb != null ? String(x.tb) : null;
  }
  // bước đang làm 0…4 (Tiếp nhận · Nhập đơn · Duyệt · Lưu kho · Trả) – cùng cách tính với src/shared/steps.ts
  function brStepIdx(id) {
    const r = (S.stage && S.stage[id]) || {};
    const fwd = r.fwd && !r.fwd.bad ? r.fwd.k : '';
    if (r.tra || r.xong || r.trk || fwd === 'trk' || fwd === 'tra') return 4;
    if (r.kq || r.kd || r.quet) return 3;
    if (r.ld || fwd === 'ld') return 2;
    if (r.cv || r.don || fwd === 'cv') return 1;
    return 0;
  }
  function brTimeTick(now) {
    const dt = TM.last ? now - TM.last : 0;
    TM.last = now;
    // nhịp cách nhau quá 5 giây (máy ngủ, tab bị đóng băng) chỉ tính 5 giây
    if (S.running && TM.tb != null && dt > 0 && !CAP.at) {
      const a = TM.add[TM.tb] || (TM.add[TM.tb] = [0, 0, 0, 0, 0]);
      a[brStepIdx(TM.tb)] += Math.min(dt, 5000);
    }
    if (TM.busy || !Object.keys(TM.add).length) return;
    if (now - TM.flushAt < (S.running ? 10000 : 2000)) return;
    const add = TM.add;
    TM.add = {};
    TM.flushAt = now;
    TM.busy = true;
    try {
      chrome.storage.local.get('vdnTime', (r) => {
        TM.busy = false;
        if (chrome.runtime.lastError) return;
        const all = { ...((r && r.vdnTime) || {}) };
        for (const [k, v] of Object.entries(add)) {
          const old = Array.isArray(all[k]) ? all[k] : [Number(all[k]) || 0, 0, 0, 0, 0];
          all[k] = v.map((x, i) => x + (Number(old[i]) || 0));
        }
        chrome.storage.local.set({ vdnTime: all });
      });
    } catch (e) {
      TM.busy = false;
    }
  }

  // đồng hồ 1 giây của trang trễ bao nhiêu (trang ẩn bị Chrome hãm): cho bảng bên biết tab chạy thêm nào đang chậm
  let brTickAt = Date.now();
  let brTre = 0;
  setInterval(() => {
    const n = Date.now();
    brTre = Math.max(n - brTickAt - 1000, Math.round(brTre * 0.7));
    brTickAt = n;
  }, 1000);
  // --- hộp “Xác thực người dùng” của VBDLIS (xác nhận không phải người máy) ---
  // Có bộ tự giải CAPTCHA thanh trượt (captcha.js, cùng kho mã với lớp nối): thấy hộp hiện → dừng gọn
  // lần chạy, để bộ giải kéo; tự chạy tiếp khi hộp mất. Tắt tự giải / bộ giải không xong → kêu báo
  // (nhắc lại mỗi 30 giây) và chờ NGƯỜI giải như bản cũ.
  const CAP = { at: 0, resume: false, beepAt: 0, lastRun: 0, gone: 0, back: 0, loops: 0, auto: false, help: false, msg: '', want: null };
  function brCapAuto() {
    if (S.tabId === undefined) return false; // chưa đọc xong tùy chọn của tab → chưa tự giải
    return !S.opts || S.opts.tuCaptcha !== false; // mặc định bật
  }
  function brCapSync() {
    const c = globalThis.C4CaptchaExtension;
    if (!c || typeof c.status !== 'function' || typeof c.setEnabled !== 'function') return null;
    const want = brCapAuto();
    if (CAP.want !== want) {
      CAP.want = want;
      try {
        c.setEnabled(want);
      } catch (e) {}
    }
    try {
      return c.status();
    } catch (e) {
      return null;
    }
  }
  function brCapMsg(st) {
    if (!st) return 'Chưa nạp được bộ giải CAPTCHA.';
    const a = st.lastAttempt;
    if (st.phase === 'analyzing') return 'Đang phân tích ảnh CAPTCHA…';
    if (st.phase === 'dragging') return 'Đang kéo mảnh ghép…';
    if (st.phase === 'attempted') return 'Đã kéo; đang chờ trang trả lời…';
    if (st.phase === 'blocked' || st.phase === 'error')
      return String((a && a.error && a.error.message) || st.message || 'Bộ giải CAPTCHA bị chặn.').slice(0, 180);
    if (st.phase === 'waiting') {
      if (a && a.error) return String(a.error.message || 'Lần trước chưa kéo được.').slice(0, 180);
      if (a && a.action && a.action.siteOutcome && a.action.siteOutcome.status === 'rejected') return 'Trang báo thử lại sau khi kéo.';
      return String(st.message || 'Đang chờ ảnh CAPTCHA ổn định…').slice(0, 180);
    }
    if (st.phase === 'ready') return 'Đã tìm thấy vị trí mảnh ghép.';
    return String(st.message || 'Đang chờ CAPTCHA…').slice(0, 180);
  }
  function brCapFailed(st, now) {
    if (!st) return true;
    const a = st.lastAttempt;
    const at = a ? Date.parse(a.at) : NaN;
    const recent = Number.isFinite(at) && at >= CAP.at - 2000; // lượt của hộp đang mở, không phải hộp cũ
    if (recent && a.error) return true;
    if (recent && a.action && a.action.siteOutcome && a.action.siteOutcome.status === 'rejected') return true;
    if (!st.widgetCount && now - CAP.at >= 12000) return true; // trang báo hộp nhưng bộ giải không thấy widget
    if (!['analyzing', 'dragging', 'attempted'].includes(st.phase) && now - CAP.at >= 25000) return true;
    return false;
  }
  function brCaptchaOn() {
    let it;
    try {
      // hai dạng đã gặp trên VBDLIS: hộp báo “Xác thực người dùng – … không phải là người máy!” và hộp thanh trượt “Kéo sang phải”
      it = document.evaluate("//text()[contains(., 'người máy') or contains(., 'Xác thực người dùng') or contains(., 'Kéo sang phải')]", document.body, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    } catch (e) {
      return false;
    }
    for (let i = 0; i < it.snapshotLength; i++) {
      const el = it.snapshotItem(i).parentElement;
      if (!el || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|TEXTAREA|OPTION)$/.test(el.tagName)) continue;
      if (!el.getClientRects().length) continue; // đang ẩn (display:none ở nó hoặc ở cha)
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      return true;
    }
    return false;
  }
  function brCapTick() {
    if (!host.isConnected) return clearInterval(brCapTimer);
    const now = Date.now();
    brTimeTick(now);
    if (S.running) CAP.lastRun = now;
    const want = brCapAuto();
    const st = brCapSync();
    if (brCaptchaOn()) {
      CAP.gone = 0;
      if (!CAP.at) {
        CAP.at = now;
        // hộp hiện lại ngay sau khi vừa chạy tiếp, 3 lần liền → thôi tự chạy tiếp, để bạn xem
        CAP.loops = CAP.back && now - CAP.back < 30000 ? CAP.loops + 1 : 0;
        CAP.resume = (S.running || now - CAP.lastRun < 15000) && CAP.loops < 3;
        CAP.beepAt = 0;
        CAP.auto = want;
        CAP.help = !want || !st;
        if (S.running && !S.stopReq) {
          try {
            brEl('#runAll').click(); // ■ Dừng: máy điền dừng ở nhịp kiểm kế tiếp
          } catch (e) {}
        }
        brSoon();
      }
      CAP.msg = brCapMsg(st);
      if (!want) {
        CAP.help = true;
      } else {
        if (brCapFailed(st, now)) CAP.help = true;
        else if (st && ['analyzing', 'dragging', 'attempted'].includes(st.phase)) CAP.help = false;
      }
      CAP.auto = want && !CAP.help;
      if (CAP.help && CAP.resume && now - CAP.beepAt >= 30000) {
        CAP.beepAt = now;
        needYou('Chờ xác thực', 'bad');
      }
    } else if (CAP.at) {
      if (!CAP.gone) CAP.gone = now;
      // hộp đã mất đủ 2 giây và máy điền đã dừng hẳn
      if (now - CAP.gone >= 2000 && !S.running && !S.busy) {
        const resume = CAP.resume;
        CAP.at = 0;
        CAP.gone = 0;
        CAP.back = now;
        CAP.auto = false;
        CAP.help = false;
        CAP.msg = '';
        if (resume) {
          try {
            brEl('#runAll').click(); // ▶ làm tiếp
          } catch (e) {}
        } else stopNeed();
        brSoon();
      }
    }
  }
  const brCapTimer = setInterval(brCapTick, 1000);

  // vai trò Lãnh đạo: dấu từng hồ sơ + hồ sơ đang làm, để bảng bên vẽ thẻ / danh sách (không đọc chữ của bảng cũ)
  const BR_LD_ST = ['cho', 'lam', 'ok', 'loi', 'bo'];
  function brLd() {
    const L = S.ld || {};
    const items = Object.entries(L.items || {}).map(([key, x]) => ({
      key,
      so: String((x && x.so) || ''),
      st: BR_LD_ST.includes(x && x.st) ? x.st : 'cho',
      at: Number(x && x.at) || 0,
      okAt: Number(x && x.okAt) || 0,
      fwdAt: Number(x && x.fwdAt) || 0,
      n: Number(x && x.n) || 0,
      retryAt: Number(x && x.retryAt) || 0,
      msg: brClean(x && x.msg),
      wait: !!(x && x.wait),
    }));
    const c = L.cur;
    return {
      items,
      cur: c && c.key ? { key: String(c.key), so: String(c.so || ''), phase: String(c.phase || ''), at: Number(c.at) || 0 } : null,
      block: brClean(L.block),
      max: LD_MAX,
      to4: ldRecv(),
      idleAt: Number(L.idleAt) || 0,
      waitMs: ldWaitMs(),
      tt: L.tt && L.tt.key ? { key: String(L.tt.key), so: String(L.tt.so || '') } : null,
    };
  }
  function brSnapshot() {
    const st = root.querySelector('#status');
    const note = root.querySelector('#note');
    const q = Array.isArray(S.scanQ) ? S.scanQ : [];
    return {
      v: 1,
      ver: PANEL_VERSION,
      tabId: S.tabId == null ? null : S.tabId,
      incog: !!INCOG,
      path: location.pathname,
      khuat: document.hidden,
      tre: brTre > 2000 ? brTre : 0,
      role: isLd() ? 'ld' : 'cv',
      ready: S.tabId !== undefined,
      autoOn: S.opts.tuDong === true,
      auto: AUTO(),
      running: !!S.running,
      busy: !!S.busy,
      stopReq: !!S.stopReq,
      cur: S.cur == null ? null : String(S.cur),
      recv: S.recv == null ? null : String(S.recv),
      curBy: S.curBy || '',
      sig: S.autoSig || '',
      need: !!ATT.badge,
      status: st && st.textContent ? { text: st.textContent, bad: st.classList.contains('bad') } : null,
      note: note && note.style.display !== 'none' ? brClean(note.textContent) : '',
      evt: brBlock('#evt'),
      result: brBlock('#result'),
      ld: isLd() ? brBlock('#ldBox') : [],
      ldv: isLd() ? brLd() : null,
      holds: [...S.autoHold].map(([tb, h]) => ({ tb: String(tb), kind: (h && h.kind) || '' })),
      asks: BR.asks,
      captcha: CAP.at ? { at: CAP.at, resume: CAP.resume, auto: CAP.auto, help: CAP.help, msg: CAP.msg } : null,
      pageErr: BR.pageErr,
      scanN: q.length,
      rec: brRecOn(),
    };
  }
  function brPublish() {
    BR.timer = null;
    if (!host.isConnected || !isAlive()) return;
    let live;
    try {
      live = brSnapshot();
    } catch (e) {
      return;
    }
    const sig = JSON.stringify(live);
    if (sig === BR.last) return;
    BR.last = sig;
    live.at = Date.now();
    try {
      const p = chrome.runtime.sendMessage({ type: 'vdn-live', live });
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }
  function brSoon() {
    if (!BR.timer) BR.timer = setTimeout(brPublish, 150);
  }
  // mọi thay đổi trạng thái của máy điền đều vẽ vào khung ẩn → theo dõi khung là đủ
  new MutationObserver(brSoon).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'disabled'] });
  const brBeat = setInterval(() => (host.isConnected ? brSoon() : clearInterval(brBeat)), 1500);

  // --- thửa ONT+CLN (Lục Nam, người dùng 05/12): tổng > 360 m² → MĐSD dòng 1 ONT 360 m², bấm Thêm → dòng 2 CLN phần còn lại;
  // tổng ≤ 360 m² → cả thửa ONT, không có CLN. Dữ liệu (đơn, TBXN, phân khai) chỉ có tổng diện tích.
  // ODT+CLN (TDP Thân, đất thị trấn Đồi Ngô cũ, người dùng 07/12): cùng luật 360 m², dòng 1 là ODT.
  // Chỉ dùng khai báo function (không const): thuaMdsd gọi tới lúc bảng vừa dựng, trước khi đoạn này chạy.
  function brOntClnTach(t) {
    const m = String((t && t.mdsd) || '').trim();
    const k = m.match(/^(?:(ONT|ODT)\s*[+,/;&]\s*CLN|CLN\s*[+,/;&]\s*(ONT|ODT))$/i);
    if (!k) return null;
    const datO = (k[1] || k[2]).toUpperCase();
    const a = normArea(t.dienTich);
    if (a.err || !a.v) return null;
    const tong = parseFloat(a.v);
    if (!(tong > 360)) return { datO, tong: a.v, ont: a.v, cln: '' };
    return { datO, tong: a.v, ont: '360', cln: String(Math.round((tong - 360) * 100) / 100) };
  }
  // mã MĐSD để đối chiếu với đơn: ≤ 360 m² chỉ còn ONT / ODT
  function brMdsdNP(t, m) {
    const x = brOntClnTach(t);
    return x && !x.cln ? x.datO : m;
  }
  // mã bộ điền chọn ở ô MĐSD cấp giấy của dòng 1 (ô chỉ chọn được một mã)
  function brMdsdDien(t) {
    const m = thuaMdsd(t);
    const x = isNP() ? brOntClnTach(t) : null;
    return x ? x.datO : m;
  }
  // cửa sổ thửa đã điền xong dòng 1 (ONT/ODT, cả diện tích) → sửa dòng 1 còn 360 m², thêm dòng 2 CLN (np-lib B_ontCln, chạy trong trang)
  async function brOntCln(t, cur, batBuoc = true) {
    const x = isNP() ? brOntClnTach(t) : null;
    if (!x || !x.cln) return;
    cur.wait(`MĐSD: ${x.datO} ${x.ont} m² dòng 1, thêm CLN ${x.cln} m² dòng 2…`);
    const args = { datO: x.datO, tong: x.tong, ont: x.ont, cln: x.cln, thoiHan: XD().thoiHan, nguonGoc: XD().nguonGoc, batBuoc };
    const r = await send({ type: 'vbdlis-ln-np-lib', step: 'B_ontCln', args });
    if (!r || !r.ok) throw new Error(`MĐSD ${x.datO}+CLN: ` + ((r && r.error) || 'không chạy được'));
  }

  // --- lý do tạm hoãn ngắn, đúng chỗ lỗi (người dùng 05/12: “báo lỗi nội dung phải ngắn gọn chính xác, đúng điểm lỗi”, không icon,
  // không “–”): “bước: câu lỗi thật”. Bỏ icon, lời dặn (“xem dòng báo…”, “sửa xong bỏ tạm hoãn…”, “bạn bấm…”), dãy số dài (số giấy tờ).
  // Cùng luật với src/shared/ly-do.ts (bảng bên làm gọn lý do cũ). Chỉ khai báo function: markStage có thể gọi trước khi đoạn này chạy.
  function brGon1(s) {
    let t = String(s || '')
      .replace(/[\u{1F000}-\u{1FAFF}\u2190-\u21FF\u2300-\u23FF\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
    t = t.replace(/cần bạn xác nhận \(đã bấm mà chưa rõ kết quả\).*$/i, 'đã bấm nhưng chưa rõ kết quả');
    t = t.replace(/^vướng ở bước “([^”]*)”/i, 'Dừng ở bước $1').replace(/^đứng ở “([^”]*)”/i, 'Đứng ở $1');
    const dan = /^(xem |sửa xong|bạn |hãy |chọn TB|bấm |thả |gắn tay|kiểm tra lại|rồi |trả lời hộp|tiện ích |máy |làm TB khác)|bỏ tạm hoãn/i;
    const ve = t
      .split(/ – |; /)
      .map((x) => x.trim().replace(/[\s.,;:]+$/, ''))
      .filter((x) => x && !dan.test(x));
    t = ve.join(', ').replace(/\d{9,}/g, '…').trim();
    return t ? t[0].toUpperCase() + t.slice(1) : '';
  }
  function brGon(s) {
    return String(s || '')
      .split(' · ')
      .map(brGon1)
      .filter(Boolean)
      .join(' · ');
  }
  // lý do khi 🤖 vướng ở một bước: tên bước (bỏ phần sau “: ”) + câu lỗi thật của lần chạy
  function brLyDo(buoc, loi) {
    const b = brGon1(String(buoc || '').split(': ')[0]);
    const e = brGon(loi);
    if (!e) return b ? `Dừng ở bước ${b}` : 'Dừng giữa chừng';
    if (!b || norm(e).startsWith(norm(b))) return e;
    return `${b}: ${/^[A-ZĐÀ-Ỹ][a-zđà-ỹ]/.test(e) ? e[0].toLowerCase() + e.slice(1) : e}`;
  }
  // “thửa/tờ” (khóa thửa “tờ|thửa” đảo lại, như bdGuard ghi) → chữ rõ “tờ … thửa …”
  function brToThua(tl) {
    const [so, to] = String(tl || '').split('/');
    return to && so ? `tờ ${to} thửa ${so}` : String(tl || '');
  }
  // lý do tạm hoãn khi VBDLIS hỏi “Chọn giấy chứng nhận thực hiện biến động” (thửa đã có GCN)
  function brLyDoGcn(tl, gcn) {
    const t = tl ? brToThua(tl) : '';
    return `${t ? t[0].toUpperCase() + t.slice(1) : 'Có thửa'} đã có GCN${gcn ? ' (' + gcn + ')' : ''}: VBDLIS hỏi chọn GCN biến động, chưa nhập thửa này`;
  }
  // (theo bản gốc 1.22.23) VBDLIS không nhận thửa nào của TB (“Thửa đất đã tồn tại”: cửa sổ thửa đóng không lưu, lần này hoặc lần chạy trước)
  // → trả danh sách “thửa/tờ” của các thửa bị từ chối. Còn thửa đã vào đơn, hoặc còn thửa bạn tự thêm (dữ liệu thiếu số thửa / số tờ) → null.
  function brHetThua(items, skippedNow, noId) {
    const thua = items.filter((it) => it.kind === 'thua');
    const tuChoi = thua.filter((it) => skippedNow.has(it.key) || (it.sk && it.sk.kind === 'boQua'));
    if (!tuChoi.length || noId) return null;
    if (thua.some((it) => !it.sk && !skippedNow.has(it.key))) return null; // còn thửa đã vào đơn
    return tuChoi.map((it) => `${it.t.soThua}/${it.t.soTo}`);
  }
  function brLyDoHetThua(list) {
    return `Đơn không có thửa: VBDLIS không nhận ${list.map(brToThua).join(', ')}`;
  }

  // --- ghi thao tác: bộ ghi cũ (recorder.js) bật / dừng từ bảng bên vì bảng cũ trên trang đã bị giấu ---
  const brRecOn = () => {
    const b = root.querySelector('#rec');
    return !!(b && b.classList.contains('on'));
  };
  async function brRec() {
    const R = await recorder();
    if (!R) throw new Error('Không bật được bộ ghi thao tác trên trang này');
    const i = await R.info();
    // (08/12, bạn: “không muốn nó tải”) không tự tải file bản ghi cũ: ghi mới thay bản cũ; cần gửi người hỗ trợ thì dừng ghi rồi bấm
    // “Xuất file bản ghi”
    brPre({ confirm: [true] });
    await toggleRec();
    brSoon();
    return !i.on;
  }
  document.addEventListener('vbdlis-ln-rec', () => brSoon());

  // --- vai trò theo tài khoản đang đăng nhập ---
  // Mỗi cửa sổ đăng nhập một tài khoản (thường = Chuyên viên, ẩn danh = Lãnh đạo). Tài khoản trên trang trùng ô Lãnh đạo → vai trò Lãnh đạo,
  // trùng ô Chuyên viên → Chuyên viên. Vai trò đang lưu lệch (bản trước bảng ẩn danh có thể ghi nhầm sang cửa sổ thường) thì tự sửa
  // bằng chính ô chọn vai trò của máy điền (đổi vai trò lúc Tự động đang bật thì máy tắt Tự động như khi người đổi tay).
  const brAcc = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
  function brPageUser() {
    const b = document.querySelector('a.user-profile b');
    return brAcc(b && b.textContent);
  }
  function brRoleByUser() {
    if (!host.isConnected || S.running || S.busy) return '';
    const u = brPageUser();
    const cv = brAcc(S.opts.ctCV);
    const ld = brAcc(S.opts.ctLD);
    if (!u || !cv || !ld || cv === ld) return '';
    const want = u === ld ? 'ld' : u === cv ? 'cv' : '';
    if (!want || want === (isLd() ? 'ld' : 'cv')) return '';
    const sel = root.querySelector('#optVaiTro');
    if (!sel) return '';
    sel.value = want;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return want;
  }
  const brRoleTimer = setInterval(() => (host.isConnected ? brRoleByUser() : clearInterval(brRoleTimer)), 3000);

  // --- lệnh từ bảng bên ---
  const brEl = (sel) => {
    const el = root.querySelector(sel);
    if (!el) throw new Error('Không thấy ' + sel);
    return el;
  };
  const brChange = (el) => el.dispatchEvent(new Event('change', { bubbles: true }));
  const BR_NAV = ['prev', 'next', 'nextTodo', 'scan', 'raChk', 'bulkBtn', 'rec', 'resetDone', 'ldScanBtn'];
  const BR_OPT = {
    optXa: 'v', optVaiTro: 'v', optThuaTN: 'v', optTocDo: 'v', optCtCV: 'v', optCtLD: 'v',
    optAmBao: 'c', optEnter: 'c', optTuChu: 'c', optTuHsq: 'c', optTuQT: 'c', optLienMach: 'c', optThuTT: 'c', optTuISO: 'c', optSangTB: 'c',
  };
  async function brCmd(m) {
    switch (m.cmd) {
      case 'ping':
        return { live: brSnapshot() };
      case 'auto': {
        if (m.on) {
          if (!AUTO()) {
            brPre({ confirm: [true] }); // bảng bên đã hỏi xác nhận lần bật đầu
            toggleAuto(true);
          }
        } else if (AUTO()) toggleAuto(true);
        else if (S.opts.tuDong === true) {
          S.opts = { ...S.opts, tuDong: false };
          safeSet({ [kOpts()]: S.opts });
          render();
        }
        return {};
      }
      case 'run':
        if (!S.running) brEl('#runAll').click();
        return {};
      case 'giaiCap': {
        const c = globalThis.C4CaptchaExtension;
        if (!c || typeof c.handle !== 'function') throw new Error('Chưa nạp được bộ giải CAPTCHA – tải lại trang VBDLIS');
        const r = await c.handle({ command: 'solve' });
        if (!r || !r.ok) throw new Error((r && r.error && r.error.message) || 'Không giải được CAPTCHA này');
        return {};
      }
      case 'stop':
        if (S.running) brEl('#runAll').click();
        return {};
      case 'tb': {
        if (S.running) throw new Error('Đang chạy – dừng trước đã');
        const sel = brEl('#tbSel');
        sel.value = String(m.tb);
        if (sel.value !== String(m.tb)) throw new Error('Không có TB ' + m.tb);
        brChange(sel);
        return {};
      }
      case 'nav':
        if (!BR_NAV.includes(m.id)) throw new Error('Lệnh không hợp lệ');
        brEl('#' + m.id).click();
        return {};
      case 'rec':
        await brRec();
        return {};
      case 'stage': {
        if (S.running) {
          // (07/12) 🤖 đang chạy TB khác → đổi tiến độ TB này ngay, không đổi TB đang chọn
          const tb = S.data.find((x) => String(x.tb) === String(m.tb));
          if (!tb || !doiTienDoDuoc(tb.tb)) throw new Error('Đang chạy TB này – dừng trước đã');
          brPre({ confirm: Array.isArray(m.confirm) ? m.confirm.slice() : [], prompt: typeof m.reason === 'string' ? m.reason : null });
          doiTienDo(tb, String(m.v));
          return {};
        }
        if (m.tb != null && String(S.cur) !== String(m.tb)) {
          const sel = brEl('#tbSel');
          sel.value = String(m.tb);
          brChange(sel);
        }
        const st = brEl('#tbStage');
        brPre({ confirm: Array.isArray(m.confirm) ? m.confirm.slice() : [], prompt: typeof m.reason === 'string' ? m.reason : null });
        st.value = String(m.v);
        brChange(st);
        return {};
      }
      case 'opt': {
        const kind = BR_OPT[m.id];
        if (!kind) throw new Error('Tùy chọn không hợp lệ');
        let el = root.querySelector('#' + m.id);
        if (!el) {
          S.tab = 'bn'; // các ô cài đặt nằm ở tab Biên nhận của khung ẩn
          render();
          el = brEl('#' + m.id);
        }
        if (kind === 'c') el.checked = !!m.value;
        else el.value = String(m.value == null ? '' : m.value);
        if (m.id === 'optXa') brPre({ confirm: [true] });
        brChange(el);
        return {};
      }
      case 'ldopt': {
        // ô của bảng Lãnh đạo (tài khoản bước 4, chờ, chạy liên tục…) – theo id trong khung ẩn
        const el = brEl('#ldBox #' + String(m.id).replace(/[^\w-]/g, ''));
        if (el.type === 'checkbox') el.checked = !!m.value;
        else el.value = String(m.value == null ? '' : m.value);
        brChange(el);
        return {};
      }
      case 'fill': {
        const tabOf = { bienNhan: 'bn', chu: 'chu', thua: 'thua', gt: 'gt' };
        if (!tabOf[m.kind]) throw new Error('Mục không hợp lệ');
        S.tab = tabOf[m.kind];
        render();
        brEl(`#content [data-fill="${m.kind}"]${m.i != null ? `[data-i="${parseInt(m.i, 10)}"]` : ''}`).click();
        return {};
      }
      case 'click': {
        const b = root.querySelector(`[data-bid="${String(m.bid).replace(/\D/g, '')}"]`);
        if (!b) throw new Error('Nút này không còn');
        if (m.confirm || m.prompt != null) brPre({ confirm: Array.isArray(m.confirm) ? m.confirm.slice() : [], prompt: typeof m.prompt === 'string' ? m.prompt : null });
        b.click();
        return {};
      }
      case 'unhoan': {
        // (11/12) bảng bên “Bỏ hoãn cả nhóm”: như nút “Bỏ tạm hoãn” của từng TB (chỉ xóa dấu hoãn, giữ tiến độ, thửa đã nhập, thửa bỏ qua;
        // TB chưa chuyển lãnh đạo vào danh sách làm lại). Không chọn TB, không bấm chạy: 🤖 đang bật thì tự làm. TB 🤖 đang chạy thì để nguyên
        const ids = (Array.isArray(m.tbs) ? m.tbs : []).map(String);
        let n = 0;
        for (const id of ids) {
          const s0 = S.stage[id];
          if (!s0 || !s0.hoan || !doiTienDoDuoc(id)) continue;
          const s1 = { ...s0 };
          delete s1.hoan;
          if (Object.keys(s1).length) S.stage[id] = s1;
          else delete S.stage[id];
          if (!s1.ld) redoSet(id, true);
          saveStage(id);
          n++;
        }
        if (n) {
          setSweepPause(false);
          renderTop();
        }
        return { n };
      }
      case 'clearAsks':
        BR.asks = [];
        return {};
      default:
        throw new Error('Lệnh không hợp lệ: ' + m.cmd);
    }
  }
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'vdn-cmd' || !host.isConnected) return;
    (async () => {
      try {
        const r = await brCmd(msg);
        brSoon();
        sendResponse({ ok: true, ...r });
      } catch (e) {
        sendResponse({ ok: false, error: String((e && e.message) || e) });
      }
    })();
    return true;
  });
  brSoon();
