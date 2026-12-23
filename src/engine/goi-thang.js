// (23/12) Gọi thẳng API của VBDLIS cho bước chuyển tiếp hồ sơ, chạy trong chính trang (world: MAIN, phiên đăng nhập + mã xác thực của trang).
// Đúng chuỗi lệnh trang gửi khi người dùng tích “Đã xử lý” → “Chuyển tiếp” → chọn người → “Thực thi” (đọc từ bundle.min.js ngày 23/12):
//   DangKyAjax/GetXuLyCongViec (tìm theo số biên nhận) · WorkflowAjax/GetActionByStateCode · WorkflowAjax/GetListCommandBySchemaCode ·
//   WorkflowAjax/GetNextState · WorkflowAjax/GetActivityBySchemaCode · DangKyAjax/GetUserInOuHasPermissionOnActivity ·
//   DangKyAjax/UpdateTacVuDaXuLy · WorkflowAjax/executeCommand
// Hai pha: chuanBi() CHỈ ĐỌC, kiểm đủ như lúc bấm giao diện (đúng hồ sơ, đúng bước, đúng tác vụ, đúng bước nhận, đúng tài khoản) và giữ lệnh
// lại; thucThi() gửi lệnh đã giữ, mỗi lệnh đúng một lần. Kết quả thucThi luôn có `daGui`: false = chắc chắn chưa chuyển (bấm giao diện tiếp
// được), true = đã gửi (không bao giờ gửi lại, chờ danh sách trả lời).
// Gom nhiều hồ sơ (tối đa LO_MAX) vào một lệnh: dsCho() đọc danh sách · chuanBiLo() CHỈ ĐỌC, kiểm từng hồ sơ, hồ sơ lạ để riêng · tichLo() tích
// “Đã xử lý” một hồ sơ · thucThiLo() gửi WorkflowAjax/ChuyenHoSoHangLoat đúng một lần (lệnh trang gửi khi chọn nhiều hồ sơ rồi chuyển), đọc kết
// quả của từng hồ sơ · kiemLo() CHỈ ĐỌC, xem hồ sơ đã rời bước chưa.
// VBDLIS đòi xác thực (captchaRequired) → trả về loai 'captcha', KHÔNG hiện, không giải: máy điền thôi gọi thẳng một lúc.
(() => {
  const NHIP_MS = 1000; // nghỉ giữa hai lượt gọi: gọi liền khoảng 30 lượt là VBDLIS báo lỗi (đo 06/12)
  const HET_GIO_MS = 45000;
  const NHO_MS = 10 * 60 * 1000; // danh mục (bước, tác vụ, người nhận) dùng lại 10 phút như trang
  const LENH_MS = 60 * 1000; // lệnh đã chuẩn bị chỉ dùng trong 1 phút
  const LO_MAX = 20; // số hồ sơ nhiều nhất của một lệnh gom
  const LENH_LO_MS = 3 * 60 * 1000; // lệnh gom: tích “Đã xử lý” 20 hồ sơ mất khoảng nửa phút
  const HET_GIO_LO_MS = 90000; // máy chủ chuyển 20 hồ sơ trong một lệnh: chờ lâu hơn lệnh thường
  const DS_DAI = 100; // một lượt đọc danh sách (thử 23/12: 100 dòng khoảng 1,3 giây)
  const DS_MS = 20 * 1000; // danh sách vừa đọc dùng lại trong 20 giây

  const kho = (window.__vdnGTKho = window.__vdnGTKho || { cuoi: 0, nho: {}, lenh: {}, lo: {}, ds: null, so: 0 });
  const ngu = (ms) => new Promise((r) => setTimeout(r, ms));
  const chu = (s) =>
    String(s == null ? '' : s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  const soChuan = (s) =>
    String(s == null ? '' : s)
      .replace(/\s+/g, '')
      .replace(/[.\-]+$/, '')
      .toUpperCase();
  const tkChuan = (s) =>
    String(s == null ? '' : s)
      .normalize('NFC')
      .replace(/[\u200b-\u200d\ufeff\s]/g, '')
      .toLowerCase();
  const loi = (loai, why) => Object.assign(new Error(why), { loai });

  /** một lượt gọi; lỗi thì ném { loai: 'captcha' | 'token' | 'mang' | 'may' } */
  async function goi(url, data, laDanhSach, hetGio) {
    const $ = window.jQuery;
    const G = window.GLOBAL;
    if (!$ || !G || !G.linkRoot) throw loi('trang', 'trang chưa tải xong');
    const cho = kho.cuoi + NHIP_MS - Date.now();
    if (cho > 0) await ngu(cho);
    const opt = {
      url: G.linkRoot + url,
      type: 'POST',
      dataType: 'json',
      global: false,
      timeout: hetGio || HET_GIO_MS,
      headers: { __RequestVerificationToken: $('input[name="__RequestVerificationToken"]:eq(0)').val(), 'X-Requested-With': 'XMLHttpRequest' },
      data: laDanhSach ? data : JSON.stringify(data),
    };
    if (!laDanhSach) opt.contentType = 'application/json; charset=utf-8';
    const r = await new Promise((xong) => {
      $.ajax(opt).then(
        (d) => xong({ d }),
        (x, st) => xong({ hong: `${st || 'error'}${x && x.status ? ' ' + x.status : ''}` })
      );
    });
    kho.cuoi = Date.now();
    if (r.hong) throw loi('mang', `VBDLIS không trả lời (${r.hong})`);
    const d = r.d;
    if (!d || typeof d !== 'object') throw loi('mang', 'VBDLIS trả lời trống');
    if (d.captchaRequired) throw loi('captcha', 'VBDLIS đòi xác thực người dùng');
    const e = d.error || d.Error || '';
    if (/invalid token/i.test(String(e))) throw loi('token', 'mã xác thực của trang đã cũ');
    if (e || d.success === false) throw loi('may', `VBDLIS báo “${String((e && e.Message) || e || 'không thành công').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150)}”`);
    return d;
  }
  async function goiNho(url, data) {
    const k = `${url}|${JSON.stringify(data)}`;
    const c = kho.nho[k];
    if (c && Date.now() - c.at < NHO_MS) return c.v;
    const v = (await goi(url, data)).value;
    if (Array.isArray(v) && v.length) kho.nho[k] = { at: Date.now(), v };
    return v;
  }

  /** dòng mới nhất của đúng một hồ sơ trong danh sách thụ lý của tài khoản đang đăng nhập */
  async function timSo(so) {
    // tham số tối thiểu máy chủ cần (thử 23/12): không phụ thuộc trang đang mở có bảng danh sách hay không; filterBy 0 = “Tất cả”
    const p = { draw: 1, start: 0, length: 10, query: soChuan(so), sortField: 'ngayTiepNhan', sortDirection: 'asc', filterBy: 0 };
    return ((await goi('DangKyAjax/GetXuLyCongViec', p, true)).data || []).filter((x) => x && soChuan(x.soBienNhan) === soChuan(so));
  }
  async function dongHoSo(so) {
    const ds = await timSo(so);
    if (ds.length !== 1) throw loi('khac', ds.length ? 'có nhiều hồ sơ trùng số biên nhận' : 'không tìm được hồ sơ theo số biên nhận');
    return ds[0];
  }

  const buocCua = (h) => (h.state && (h.state.State || h.state)) || '';
  const buocTenCua = (h) => (h.state && h.state.Title) || '';
  const quyTrinhCua = (h) => {
    const s = (h.quytrinh && (h.quytrinh.SchemaCode || h.quytrinh)) || '';
    return typeof s === 'string' ? s : '';
  };
  /** kiểm một dòng hồ sơ theo a (tai, tacVu, tich): { roi, st, buocTen } = đã ở bước khác; { schemaCode, st, thieu } = làm được; lạ thì ném lỗi */
  async function kiemDong(h, a) {
    const st = buocCua(h);
    if (st !== a.tai) return { roi: true, st, buocTen: buocTenCua(h) };
    if (h.choBoSung) throw loi('khac', 'hồ sơ đang chờ bổ sung');
    const schemaCode = quyTrinhCua(h);
    if (!h.Id || !h.processId || !schemaCode) throw loi('khac', 'thiếu mã quy trình của hồ sơ');
    // tác vụ của bước phải đúng bộ đã biết (như qtVariant ở máy điền) – thêm / bớt tác vụ thì để bấm giao diện
    const tv = ((await goiNho('WorkflowAjax/GetActionByStateCode', { schemaCode, stateCode: st })) || []).map((x) => String(x.ActionCode || ''));
    const can = (a.tacVu || []).map((s) => new RegExp(s, 'i'));
    if (!can.length || tv.length !== can.length || !can.every((re) => tv.filter((x) => re.test(x)).length === 1)) throw loi('khac', `bước này có tác vụ khác (${tv.join(', ') || 'trống'})`);
    const daTich = String(h.TacVuDaXuLy || '').split('|');
    const thieu = tv.filter((x) => !daTich.includes(x));
    if (thieu.length && !a.tich) throw loi('khac', `còn tác vụ chưa tích “Đã xử lý” (${thieu.join(', ')})`);
    return { schemaCode, st, thieu };
  }
  /** lệnh “Chuyển tiếp” của hồ sơ, bước nhận và tài khoản nhận: đúng cả ba mới trả về */
  async function lenhChuyen(h, k, a) {
    const { schemaCode, st } = k;
    const lenh = ((await goi('WorkflowAjax/GetListCommandBySchemaCode', { schemaCode, processId: h.processId })).value || []).filter((x) => chu(x) === 'chuyen tiep');
    if (lenh.length !== 1) throw loi('khac', 'hồ sơ không có đúng một lệnh “Chuyển tiếp”');
    const nextState = (await goi('WorkflowAjax/GetNextState', { schemaCode, processId: h.processId, commandName: lenh[0] })).value;
    const nhan = ((await goiNho('WorkflowAjax/GetActivityBySchemaCode', { schemaCode })) || []).filter((x) => x && x.State === nextState);
    const buocTen = nhan.length === 1 ? String(nhan[0].ActivityName || '') : '';
    if (!nextState || nextState === st || !buocTen || !new RegExp(a.buoc).test(chu(buocTen)) || /tra ve|\(truoc\)/.test(chu(buocTen))) throw loi('khac', `bước nhận là “${buocTen || nextState || 'trống'}”`);
    const ng = ((await goiNho('DangKyAjax/GetUserInOuHasPermissionOnActivity', { schemaCode, state: nextState, tinhId: h.tinhId >> 0, xaId: h.xaId >> 0, forceReload: false })) || []).filter(
      (x) => x && x.UserName && tkChuan(x.UserName) === tkChuan(a.acc)
    );
    const uName = [...new Set(ng.map((x) => x.UserName))];
    if (!tkChuan(a.acc) || uName.length !== 1) throw loi('khac', `không thấy tài khoản “${a.acc}” trong danh sách người nhận`);
    return { lenh: lenh[0], buocTen, acc: uName[0], ten: String(ng[0].FullName || '') };
  }

  /**
   * a: { so, tai: mã bước đang đứng, buoc: chuỗi regex của tên bước nhận, acc: tài khoản nhận, tacVu: [mã tác vụ phải có của bước], tich: true = tự
   *      tích các tác vụ đó khi thực thi; false = phải tích sẵn }
   */
  async function chuanBi(a) {
    const h = await dongHoSo(a.so);
    const k = await kiemDong(h, a);
    if (k.roi) return { ok: false, loai: 'roi', why: `hồ sơ đang ở bước “${k.buocTen || k.st}”`, buocTen: k.buocTen, st: k.st };
    const n = await lenhChuyen(h, k, a);

    const ma = `gt${Date.now().toString(36)}${++kho.so}`;
    kho.lenh = {
      [ma]: {
        at: Date.now(),
        tich: k.thieu,
        id: h.Id,
        gui: { schemaCode: k.schemaCode, processId: h.processId, commandName: n.lenh, hoSoTiepNhanId: h.Id, userName: n.acc, moveToState: null, ghiChuChuyenViec: '' },
      },
    };
    return { ok: true, ma, buocTen: n.buocTen, acc: n.acc, ten: n.ten };
  }

  /** gửi lệnh đã chuẩn bị. Lấy lệnh ra khỏi kho TRƯỚC khi gửi: không có đường nào gửi hai lần */
  async function thucThi(a) {
    const l = kho.lenh[a.ma];
    delete kho.lenh[a.ma];
    if (!l || Date.now() - l.at > LENH_MS) return { ok: false, daGui: false, loai: 'khac', why: 'lệnh đã quá hạn' };
    try {
      for (const actionCode of l.tich) {
        const v = (await goi('DangKyAjax/UpdateTacVuDaXuLy', { hoSoTiepNhanId: l.id, actionCode, daXuLy: true })).value;
        if (!Array.isArray(v) || !v.includes(actionCode)) throw loi('khac', `VBDLIS chưa ghi tác vụ ${actionCode}`);
      }
    } catch (e) {
      return { ok: false, daGui: false, loai: e.loai || 'mang', why: e.message };
    }
    try {
      const d = await goi('WorkflowAjax/executeCommand', l.gui);
      if (!d.value) return { ok: false, daGui: true, loai: 'may', why: 'VBDLIS không báo thành công' };
    } catch (e) {
      // đòi xác thực / mã trang cũ: máy chủ chặn ở cửa, lệnh chưa chạy. Các lỗi khác: không biết chắc → coi như đã gửi
      const chan = e.loai === 'captcha' || e.loai === 'token' || e.loai === 'trang';
      return { ok: false, daGui: !chan, loai: e.loai || 'mang', why: e.message };
    }
    if (a.donTrang) donTrang(l.id);
    return { ok: true, daGui: true };
  }

  // ---------- gom nhiều hồ sơ vào một lệnh ----------
  /** danh sách thụ lý của tài khoản, mới nhất trước; vừa đọc xong thì dùng lại */
  async function docDs(moi) {
    if (!moi && kho.ds && Date.now() - kho.ds.at < DS_MS) return kho.ds;
    const p = { draw: 1, start: 0, length: DS_DAI, query: '', sortField: 'ngayTiepNhan', sortDirection: 'desc', filterBy: 0 };
    const d = await goi('DangKyAjax/GetXuLyCongViec', p, true);
    kho.ds = { at: Date.now(), rows: (d.data || []).filter((x) => x && x.soBienNhan), tong: Number(d.recordsTotal) || 0 };
    return kho.ds;
  }
  /** a: { tai } → các hồ sơ đang đứng ở bước đó, kể cả hồ sơ ở trang sau của danh sách */
  async function dsCho(a) {
    const d = await docDs(true);
    const ds = d.rows.filter((h) => buocCua(h) === a.tai).map((h) => ({ so: String(h.soBienNhan), buocTen: buocTenCua(h) }));
    return { ok: true, ds, tong: d.tong };
  }
  /**
   * a: như chuanBi nhưng `so` là mảng số biên nhận. Từng hồ sơ phải đúng bước, đúng bộ tác vụ, không chờ bổ sung, cùng quy trình, cùng xã; lệnh,
   * bước nhận, người nhận hỏi một lần cho cả nhóm. Trả { ok, ma, ho: [{ so, thieu }], roi: [{ so, buocTen }], rieng: [{ so, why }] }; chỉ còn một
   * hồ sơ hợp lệ thì { ok: false, le: [so] }
   */
  async function chuanBiLo(a) {
    const so = [...new Map((a.so || []).map((x) => [soChuan(x), x])).values()].filter((x) => soChuan(x)).slice(0, LO_MAX);
    if (so.length < 2) throw loi('khac', 'chưa đủ 2 hồ sơ để gom');
    let rows = [];
    try {
      rows = (await docDs(false)).rows;
    } catch (e) {
      if (e.loai !== 'may') throw e; // máy chủ không cho đọc cả danh sách → hỏi từng hồ sơ ở dưới
    }
    let ho = [];
    const roi = [];
    const rieng = [];
    for (const s of so) {
      try {
        const c = rows.filter((x) => soChuan(x.soBienNhan) === soChuan(s));
        if (c.length > 1) throw loi('khac', 'có nhiều hồ sơ trùng số biên nhận');
        const h = c[0] || (await dongHoSo(s));
        const k = await kiemDong(h, a);
        if (k.roi) {
          roi.push({ so: s, buocTen: k.buocTen, why: `hồ sơ đang ở bước “${k.buocTen || k.st}”` });
          continue;
        }
        ho.push({ so: s, id: h.Id, thieu: k.thieu, h, k, nhom: `${k.schemaCode}|${h.tinhId >> 0}|${h.xaId >> 0}` });
      } catch (e) {
        if (e.loai !== 'khac') throw e;
        rieng.push({ so: s, why: e.message });
      }
    }
    // một lệnh chỉ gồm hồ sơ cùng quy trình, cùng xã: lấy nhóm đông nhất
    const dem = {};
    ho.forEach((x) => (dem[x.nhom] = (dem[x.nhom] || 0) + 1));
    const nhom = Object.keys(dem).sort((x, y) => dem[y] - dem[x])[0];
    ho.filter((x) => x.nhom !== nhom).forEach((x) => rieng.push({ so: x.so, why: 'khác quy trình hoặc khác xã với các hồ sơ còn lại' }));
    ho = ho.filter((x) => x.nhom === nhom);
    if (ho.length < 2) return { ok: false, loai: 'khac', why: 'không đủ 2 hồ sơ gom được', le: ho.map((x) => x.so), roi, rieng };
    const n = await lenhChuyen(ho[0].h, ho[0].k, a);
    const ma = `lo${Date.now().toString(36)}${++kho.so}`;
    kho.lo = { [ma]: { at: Date.now(), ho: ho.map((x) => ({ so: x.so, id: x.id, thieu: x.thieu })), lenh: n.lenh, acc: n.acc } };
    kho.ds = null; // sắp đổi: lần gom sau đọc lại danh sách
    return { ok: true, ma, ho: ho.map((x) => ({ so: x.so, thieu: x.thieu.length })), roi, rieng, buocTen: n.buocTen, acc: n.acc, ten: n.ten };
  }
  /** a: { ma, so } → tích “Đã xử lý” các tác vụ còn thiếu của một hồ sơ. Không tích được thì bỏ hồ sơ đó khỏi lệnh gom */
  async function tichLo(a) {
    const l = kho.lo[a.ma];
    const x = l && l.ho.find((y) => y.so === a.so);
    if (!x) return { ok: false, loai: 'khac', why: 'lệnh đã quá hạn' };
    try {
      for (const actionCode of x.thieu.slice()) {
        const v = (await goi('DangKyAjax/UpdateTacVuDaXuLy', { hoSoTiepNhanId: x.id, actionCode, daXuLy: true })).value;
        if (!Array.isArray(v) || !v.includes(actionCode)) throw loi('khac', `VBDLIS chưa ghi tác vụ ${actionCode}`);
        x.thieu = x.thieu.filter((y) => y !== actionCode);
      }
    } catch (e) {
      l.ho = l.ho.filter((y) => y !== x);
      throw e;
    }
    return { ok: true };
  }
  /**
   * gửi lệnh gom. Trả { ok, daGui, ms, kq: [{ so, kq: 'ok' | 'loi' | 'khongRo', why }] }. 'loi' = VBDLIS nói rõ hồ sơ đó không chuyển được;
   * 'khongRo' = đã gửi mà VBDLIS không trả lời về hồ sơ đó. Lệnh lấy ra khỏi kho TRƯỚC khi gửi: không có đường nào gửi hai lần
   */
  async function thucThiLo(a) {
    const l = kho.lo[a.ma];
    delete kho.lo[a.ma];
    if (!l || Date.now() - l.at > LENH_LO_MS) return { ok: false, daGui: false, loai: 'khac', why: 'lệnh đã quá hạn' };
    if (!l.ho.length || l.ho.length > LO_MAX || l.ho.some((x) => x.thieu.length)) return { ok: false, daGui: false, loai: 'khac', why: 'còn tác vụ chưa tích “Đã xử lý”' };
    const t0 = Date.now();
    let d;
    try {
      const gui = { hoSoTiepNhanIds: l.ho.map((x) => x.id), commandName: l.lenh, nguoiTiepNhanMoi: l.acc, ghiChuChuyenViec: '', moveToState: null };
      d = await goi('WorkflowAjax/ChuyenHoSoHangLoat', gui, false, HET_GIO_LO_MS);
    } catch (e) {
      const chan = e.loai === 'captcha' || e.loai === 'token' || e.loai === 'trang';
      return { ok: false, daGui: !chan, loai: e.loai || 'mang', why: e.message };
    }
    // mỗi dòng: “…|số biên nhận|true hoặc false|câu lỗi”
    const tra = new Map();
    for (const r of Array.isArray(d.value) ? d.value : []) {
      const c = String(r).split('|');
      if (c[1]) tra.set(soChuan(c[1]), { ok: c[2] === 'true', loi: c[2] === 'false', why: c.slice(3).join('|').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) });
    }
    if (!tra.size) return { ok: false, daGui: true, loai: 'may', why: 'VBDLIS không báo kết quả từng hồ sơ' };
    const kq = l.ho.map((x) => {
      const t = tra.get(soChuan(x.so));
      if (t && t.ok) return { so: x.so, kq: 'ok', why: '' };
      if (t && t.loi) return { so: x.so, kq: 'loi', why: t.why || 'VBDLIS báo luân chuyển không thành công' };
      return { so: x.so, kq: 'khongRo', why: 'VBDLIS không trả lời về hồ sơ này' };
    });
    return { ok: true, daGui: true, ms: Date.now() - t0, kq };
  }
  /** a: { so: [...], tai } → số biên nhận còn đứng ở bước cũ (hỏi từng hồ sơ) */
  async function kiemLo(a) {
    const con = [];
    for (const s of (a.so || []).slice(0, LO_MAX)) if ((await timSo(s)).some((h) => buocCua(h) === a.tai)) con.push(s);
    return { ok: true, con };
  }

  /** như trang làm sau Thực thi: đóng Quy trình, tải lại danh sách */
  function donTrang(id) {
    try {
      const $ = window.jQuery;
      const nut = $('.btnWorkflowCommand').filter((i, e) => e.getAttribute('hoSoTiepNhanId') === id);
      if (!nut.length) return;
      nut.first().trigger('danhsachcongviecquytrinh.executecommand', { success: true, value: true });
      nut.first().closest('.modal').modal('hide');
    } catch (e) {}
  }

  window.__vdnGT = {
    async run(viec, a) {
      try {
        const lam = { chuanBi, thucThi, dsCho, chuanBiLo, tichLo, thucThiLo, kiemLo };
        if (Object.prototype.hasOwnProperty.call(lam, viec)) return await lam[viec](a);
        return { ok: false, loai: 'khac', why: 'việc lạ' };
      } catch (e) {
        return { ok: false, daGui: false, loai: (e && e.loai) || 'trang', why: String((e && e.message) || e) };
      }
    },
  };
})();
