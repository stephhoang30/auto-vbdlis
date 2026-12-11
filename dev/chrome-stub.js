// Giả lập chrome.* để xem bảng bên ngoài Chrome (node build.mjs --preview → dist/xem-thu/index.html#run).
// Dữ liệu ở đây là BỊA, không lấy từ hồ sơ thật. Kịch bản theo #: run | ask | hoan | ld | ldask | ldidle | ldold | empty | off | cap | caphelp (tự giải CAPTCHA / cần người giải) | cvld | cvldask (chuyên viên + máy lãnh đạo ở cửa sổ khác) | cvldghim | cvldghimhet (lãnh đạo ở tab đã ghim)
(() => {
  const sc = (location.hash || '#run').slice(1);
  const now = Date.now();
  const names = ['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Văn Cường', 'Phạm Thị Dung', 'Hoàng Văn Em', 'Đỗ Thị Giang', 'Vũ Văn Hải', 'Bùi Thị Khuê', 'Ngô Văn Long', 'Đặng Thị Mai'];
  const loai = ['ONT', 'LUC', 'LUC', 'BHK', 'LUC', 'CLN'];
  const data = names.map((hoTen, k) => {
    const tb = String(944 + k);
    const n = [3, 1, 5, 3, 14, 2, 4, 1, 2, 6][k];
    const thua = Array.from({ length: n }, (_, i) => ({ soTo: String(38 + (i % 3)), soThua: String(11 + k * 7 + i * 13), dienTich: (96.5 + i * 107.3 + k * 11).toFixed(1).replace('.', ','), mdsd: loai[i % loai.length] }));
    return {
      tb,
      soBienNhan: `KH 2959.07444.${thua[0].soTo}.${thua[0].soThua}`,
      nguoiNop: { hoTen },
      chu: k % 3 === 1 ? [{ hoTen, namSinh: String(1960 + k) }, { hoTen: names[(k + 5) % names.length], namSinh: String(1964 + k) }] : [{ hoTen, namSinh: String(1960 + k) }],
      thua,
    };
  });
  const t = (m) => now - m * 60000;
  const full = (m) => ({ tn: t(m + 40), cv: t(m + 38), don: t(m + 30), htClick: t(m + 29), ld: t(m + 28), kq: t(m + 12), quet: t(m + 8), trk: t(m + 5), tra: t(m + 1), xong: t(m) });
  const stage = {
    944: full(64),
    945: { tn: t(90), cv: t(88), hoan: { at: t(80), lyDo: '🤖 vướng ở bước “Hồ sơ đang mở” – xem dòng báo của lần chạy; sửa xong bỏ tạm hoãn để 🤖 làm lại' } },
    946: full(41),
    947: full(22),
    948: { tn: t(9), cv: t(8), nhap: data[4].thua.slice(0, 9).map((x) => `${x.soTo}|${x.soThua}`) },
    949: { tn: t(30), cv: t(29), don: t(20), htClick: t(19), ld: t(18) },
    950: { tn: t(50), cv: t(49), don: t(45), htClick: t(44), ld: t(43), kq: t(15) },
    951: { tn: t(12), lech: 2 },
    // máy lãnh đạo chưa thấy trong phiên: danh sách lãnh đạo lấy theo tiến độ chung (952 đã duyệt hôm qua, 953 chờ ký)
    952: full(1500),
    953: { tn: t(70), cv: t(69), don: t(60), htClick: t(59), ld: t(58) },
  };
  // #hoan: TB tạm hoãn đủ vài nhóm lý do (màn Hoãn gom theo nhóm, nút Bỏ hoãn cả nhóm)
  if (sc === 'hoan') {
    stage[949] = { ...stage[949], hoan: { at: t(40), by: 'auto', lyDo: 'Lỗi Lưu kho hồ sơ quét: tập tin DDK (đơn đăng ký) chưa được ký số' } };
    stage[950] = { ...stage[950], hoan: { at: t(35), by: 'auto', lyDo: 'Lỗi Lưu kho hồ sơ quét: tập tin TBXN chưa được ký số' } };
    stage[951] = { tn: t(12), hoan: { at: t(10), by: 'auto', lyDo: 'Đơn không có thửa: tờ 38 thửa 74 đã có GCN (số phát hành AB 123456)' } };
    stage[953] = { ...stage[953], hoan: { at: t(5), by: 'auto', lyDo: 'Hộp hỏi chưa dạy (trang hỏi “Xác nhận”): “Xác nhận: Bạn có muốn cập nhật lại thông tin chủ?”' } };
  }
  const done = { '948|chu0': true, '948|chu1': true };
  const q = [];
  [947, 948, 949, 950, 951].forEach((id, i) => {
    const x = data.find((y) => y.tb === String(id));
    const pair = `${x.thua[0].soTo}|${x.thua[0].soThua}`;
    q.push({ id: 'fa' + i, name: `${x.soBienNhan}.DDK.pdf`, size: 512000 + i * 9000, type: 'application/pdf', kind: 'don', pairs: [pair], at: now });
    if (id !== 950) q.push({ id: 'fb' + i, name: `${x.soBienNhan}.TBXN.pdf`, size: 204800 + i * 7000, type: 'application/pdf', kind: 'tbxn', pairs: [pair], at: now });
  });
  q.push({ id: 'fz', name: 'KH 2959.07444.99.1.DDK.pdf', size: 300000, type: 'application/pdf', kind: 'don', pairs: ['99|1'], at: now });

  const live = {
    v: 1, ver: 'LN-1.0.3', tabId: 7, windowId: 1, incog: false, path: '/dc/NhapDonDangKy', role: sc === 'ld' ? 'ld' : 'cv', ready: true,
    autoOn: sc !== 'off', auto: sc !== 'off', running: sc === 'run', busy: false, stopReq: false, cur: sc === 'hoan' ? '945' : '948', recv: '948', curBy: '', sig: 'don',
    need: sc === 'ask', status: { text: sc === 'ask' ? 'Chờ trả lời' : sc === 'run' ? 'Lưu thửa 38 / 127' : 'Sẵn sàng', bad: false }, note: '',
    evt: [], result: [], ld: [], holds: [], asks: [], scanN: q.length, at: now,
  };
  if (sc === 'ask') {
    live.result = [
      { cls: 'ok', text: 'Chủ 1: 9 ô khớp' },
      { cls: 'warn', text: 'Giấy tờ tùy thân đã tồn tại – 3 bản ghi trùng số CCCD', acts: [{ bid: '1', label: '⏸ Tạm hoãn', pri: false, act: 'hoan', tb: '948', off: false }, { bid: '2', label: 'Đồng ý, làm tiếp', pri: true, act: 'go', tb: '948', off: false }] },
    ];
  }
  if (sc === 'hoan') {
    // câu máy điền hiện khi TB đang hoãn (gateTb): bảng bên chỉ giữ nút
    live.evt = [
      { cls: 'warn', text: 'TB 945 đang TẠM HOÃN (Hồ sơ đang mở: trang đang hiện hộp “Chọn giấy chứng nhận thực hiện biến động”) – giải quyết xong thì bấm nút dưới để bỏ tạm hoãn và chạy', acts: [{ bid: '3', label: '▶ Bỏ tạm hoãn, chạy TB 945', pri: true, act: 'unHoan', tb: '945', off: false }] },
    ];
  }
  if (sc === 'cap' || sc === 'caphelp') {
    live.captcha =
      sc === 'cap'
        ? { at: now - 5000, resume: true, auto: true, help: false, msg: 'Đang kéo mảnh ghép…' }
        : { at: now - 40000, resume: true, auto: false, help: true, msg: 'Trang báo thử lại sau khi kéo.' };
    live.status = { text: 'Đã dừng', bad: false };
  }
  // vai trò Lãnh đạo: ld = đang duyệt · ldask = chờ bạn bấm Thực thi · ldidle = hết hồ sơ chờ · ldold = máy điền bản cũ (chỉ có dòng chữ)
  const isLdSc = /^ld/.test(sc);
  if (isLdSc) {
    const key = (x) => x.soBienNhan.replace(/\s+/g, '').toUpperCase();
    const it = (k, p) => ({ key: key(data[k]), so: key(data[k]), st: 'cho', at: t(40 - k), okAt: 0, fwdAt: 0, n: 0, retryAt: 0, msg: '', wait: false, ...p });
    const okd = (k, m) => it(k, { st: 'ok', okAt: t(m) });
    const items =
      sc === 'ldidle'
        ? [0, 1, 2, 3, 4, 5, 6, 7].map((k) => okd(k, 3 + k * 4))
        : [it(0), it(1, sc === 'ldask' ? { wait: t(1) } : {}), it(2, { st: 'loi', n: 1, msg: 'Không thấy bước 4' }), it(3), okd(4, 7), okd(5, 12), okd(6, 18), okd(7, 25)];
    live.role = 'ld';
    live.path = '/dc/XuLyCongViec';
    live.cur = null;
    live.recv = null;
    live.running = sc === 'ld';
    live.status = { text: sc === 'ldidle' ? 'Lãnh đạo: hết hồ sơ chờ ký duyệt – tải lại danh sách sau 40 giây.' : sc === 'ldask' ? 'Lãnh đạo: chờ bạn bấm Thực thi' : `Lãnh đạo: chuyển tiếp ${key(data[0])}`, bad: false };
    live.ldv = {
      items,
      cur: sc === 'ld' ? { key: key(data[0]), so: data[0].soBienNhan, phase: 'ct', at: t(0.5) } : null,
      block: '',
      max: 3,
      to4: 'bgi.cv_demo',
      idleAt: sc === 'ldidle' ? now - 20000 : 0,
      waitMs: 60000,
      tt: sc === 'ldask' ? { key: key(data[1]), so: data[1].soBienNhan } : null,
    };
    if (sc === 'ldold') live.ldv = undefined;
  }
  if (sc === 'ld' || sc === 'ldold') {
    live.ld = [
      { cls: 'sum', text: 'Còn 4 hồ sơ ở bước Lãnh đạo' },
      { rows: [{ cells: ['Hồ sơ', 'Trạng thái'], head: true, cls: '', tb: '' }, { cells: ['KH 2959.07444.38.11', 'đã chuyển bước 4'], head: false, cls: '', tb: '' }, { cells: ['KH 2959.07444.39.24', 'đang ký duyệt'], head: false, cls: '', tb: '' }] },
    ];
    if (sc === 'ldold') live.status = { text: 'Đang ký duyệt KH 2959.07444.39.24', bad: false };
    live.running = true;
  }
  const opts = { vaiTro: isLdSc ? 'ld' : 'cv', ctCV: 'bgi.cv_demo', ctLD: 'bgi.ld_demo', autoAck: sc === 'ask', tuDong: sc !== 'off' };
  const vdnTime = { 944: [52000, 118000, 0, 31000, 24000], 946: [61000, 171000, 0, 36000, 29000], 947: [48000, 96000, 0, 28000, 22000], 948: [57000, 83000, 0, 0, 0], 949: [50000, 74000, 0, 0, 0], 950: [55000, 131000, 0, 9000, 0] };
  const vdnErr = { 945: { at: t(80), text: 'trang đang hiện hộp “Chọn giấy chứng nhận thực hiện biến động” – trả lời hộp đó trước' } };
  const local = sc === 'empty' ? {} : { tbData: data, tbStage: stage, tbDone: done, tbOpts: opts, scanQ: q, tbBakAt: t(53), tbCur: '948', vdnTime, vdnErr };
  const session = sc === 'empty' ? {} : { 'live:7': live };
  // tab Lãnh đạo đã ghim tài khoản (kho cookie riêng) ở cùng cửa sổ: #cvldghim, #cvldghimhet (hết phiên)
  if (/^cvldghim/.test(sc)) session.ghimTt = { tabId: 8, tabs: [8], at: t(35), het: sc === 'cvldghimhet', n: 6, doi: 2 };
  // máy Lãnh đạo ở cửa sổ ẩn danh bên cạnh: bảng Chuyên viên hiện một dòng trạng thái
  if (/^cvld/.test(sc)) {
    const key = (x) => x.soBienNhan.replace(/\s+/g, '').toUpperCase();
    const it = (k, p) => ({ key: key(data[k]), so: key(data[k]), st: 'cho', at: t(40 - k), okAt: 0, fwdAt: 0, n: 0, retryAt: 0, msg: '', wait: false, ...p });
    const ask = sc === 'cvldask';
    session['live:8'] = {
      ...live, tabId: 8, windowId: 2, incog: true, role: 'ld', path: '/dc/XuLyCongViec', cur: null, recv: null, running: !ask, need: false, result: [],
      status: { text: ask ? 'Lãnh đạo: chờ bạn bấm Thực thi' : `Lãnh đạo: chuyển tiếp ${key(data[0])}`, bad: false },
      ldv: {
        items: [it(0), it(1, ask ? { wait: t(1) } : {}), it(2, { st: 'loi', n: 1, msg: 'Không thấy bước 4' }), it(4, { st: 'ok', okAt: t(7) }), it(5, { st: 'ok', okAt: t(12) }), it(6, { st: 'ok', okAt: t(18) })],
        cur: ask ? null : { key: key(data[0]), so: data[0].soBienNhan, phase: 'ct', at: t(0.5) },
        block: '', max: 3, to4: 'bgi.cv_demo', idleAt: 0, waitMs: 60000,
        tt: ask ? { key: key(data[1]), so: data[1].soBienNhan } : null,
      },
    };
    if (session.ghimTt) Object.assign(session['live:8'], { windowId: 1, ghim: true }); // tab đã ghim nằm cùng cửa sổ
  }

  const subs = [];
  const fire = (area, ch) => subs.forEach((f) => f(ch, area));
  const area = (store, name) => ({
    async get(keys) {
      if (keys == null) return { ...store };
      const out = {};
      (Array.isArray(keys) ? keys : [keys]).forEach((k) => k in store && (out[k] = store[k]));
      return out;
    },
    async set(obj) {
      const ch = {};
      for (const [k, v] of Object.entries(obj)) {
        ch[k] = { oldValue: store[k], newValue: v };
        store[k] = JSON.parse(JSON.stringify(v));
      }
      fire(name, ch);
    },
    async remove(keys) {
      const ch = {};
      (Array.isArray(keys) ? keys : [keys]).forEach((k) => {
        ch[k] = { oldValue: store[k] };
        delete store[k];
      });
      fire(name, ch);
    },
  });
  const setLive = (p) => chrome.storage.session.set({ 'live:7': { ...session['live:7'], ...p, at: Date.now() } });

  window.chrome = {
    runtime: {
      getManifest: () => ({ version: '1.0.0' }),
      // ghim / bỏ ghim: giả như bộ chạy nền
      async sendMessage(m) {
        if (!m || m.type !== 'vdn-ghim') return { ok: false };
        if (m.act === 'bo') await chrome.storage.session.remove('ghimTt');
        else await chrome.storage.session.set({ ghimTt: { tabId: m.act === 'mo' ? 9 : m.tabId, tabs: [m.tabId || 9], at: Date.now(), het: false, n: 6, doi: 0 } });
        return { ok: true };
      },
    },
    extension: { inIncognitoContext: false },
    storage: { local: area(local, 'local'), session: area(session, 'session'), onChanged: { addListener: (f) => subs.push(f) } },
    windows: { getCurrent: async () => ({ id: 1 }), update: async () => ({ id: 1 }) },
    tabs: {
      query: async () => [{ id: 7 }],
      update: async (id) => (setLive({ captcha: null, running: true, status: { text: 'Lưu thửa 38 / 127', bad: false } }), { id, windowId: 1 }),
      onActivated: { addListener() {} },
      async sendMessage(tabId, m) {
        if (!session['live:7']) throw new Error('Receiving end does not exist');
        if (m.cmd === 'auto') await setLive({ autoOn: m.on, auto: m.on });
        else if (m.cmd === 'run') await setLive({ running: true });
        else if (m.cmd === 'stop') await setLive({ running: false });
        else if (m.cmd === 'tb') await setLive({ cur: String(m.tb) });
        else if (m.cmd === 'click') await setLive({ need: false, result: [], running: true });
        else if (m.cmd === 'unhoan') {
          const s = { ...local.tbStage };
          let n = 0;
          for (const id of m.tbs || [])
            if (s[id] && s[id].hoan) {
              const r = { ...s[id] };
              delete r.hoan;
              s[id] = r;
              n++;
            }
          await chrome.storage.local.set({ tbStage: s });
          return { ok: true, n };
        } else if (m.cmd === 'stage') {
          const s = { ...local.tbStage };
          const r = { ...(s[m.tb] || {}) };
          delete r.hoan;
          delete r.xong;
          if (m.v === 'hoan') r.hoan = { at: Date.now(), lyDo: m.reason || '' };
          if (m.v === 'xong') r.xong = Date.now();
          s[m.tb] = r;
          await chrome.storage.local.set({ tbStage: s });
        }
        return { ok: true };
      },
    },
  };
})();
