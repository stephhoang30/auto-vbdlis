// (23/12) Gọi thẳng API của VBDLIS cho bước chuyển tiếp hồ sơ, chạy trong chính trang (world: MAIN, phiên đăng nhập + mã xác thực của trang).
// Đúng chuỗi lệnh trang gửi khi người dùng tích “Đã xử lý” → “Chuyển tiếp” → chọn người → “Thực thi” (đọc từ bundle.min.js ngày 23/12):
//   DangKyAjax/GetXuLyCongViec (tìm theo số biên nhận) · WorkflowAjax/GetActionByStateCode · WorkflowAjax/GetListCommandBySchemaCode ·
//   WorkflowAjax/GetNextState · WorkflowAjax/GetActivityBySchemaCode · DangKyAjax/GetUserInOuHasPermissionOnActivity ·
//   DangKyAjax/UpdateTacVuDaXuLy · WorkflowAjax/executeCommand
// Hai pha: chuanBi() CHỈ ĐỌC, kiểm đủ như lúc bấm giao diện (đúng hồ sơ, đúng bước, đúng tác vụ, đúng bước nhận, đúng tài khoản) và giữ lệnh
// lại; thucThi() gửi lệnh đã giữ, mỗi lệnh đúng một lần. Kết quả thucThi luôn có `daGui`: false = chắc chắn chưa chuyển (bấm giao diện tiếp
// được), true = đã gửi (không bao giờ gửi lại, chờ danh sách trả lời).
// VBDLIS đòi xác thực (captchaRequired) → trả về loai 'captcha', KHÔNG hiện, không giải: máy điền thôi gọi thẳng một lúc.
(() => {
  const NHIP_MS = 1000; // nghỉ giữa hai lượt gọi: gọi liền khoảng 30 lượt là VBDLIS báo lỗi (đo 06/12)
  const HET_GIO_MS = 45000;
  const NHO_MS = 10 * 60 * 1000; // danh mục (bước, tác vụ, người nhận) dùng lại 10 phút như trang
  const LENH_MS = 60 * 1000; // lệnh đã chuẩn bị chỉ dùng trong 1 phút

  const kho = (window.__vdnGTKho = window.__vdnGTKho || { cuoi: 0, nho: {}, lenh: {}, so: 0 });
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
  async function goi(url, data, laDanhSach) {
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
      timeout: HET_GIO_MS,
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
  async function dongHoSo(so) {
    // tham số tối thiểu máy chủ cần (thử 23/12): không phụ thuộc trang đang mở có bảng danh sách hay không; filterBy 0 = “Tất cả”
    const p = { draw: 1, start: 0, length: 10, query: soChuan(so), sortField: 'ngayTiepNhan', sortDirection: 'asc', filterBy: 0 };
    const ds = ((await goi('DangKyAjax/GetXuLyCongViec', p, true)).data || []).filter((x) => x && soChuan(x.soBienNhan) === soChuan(so));
    if (ds.length !== 1) throw loi('khac', ds.length ? 'có nhiều hồ sơ trùng số biên nhận' : 'không tìm được hồ sơ theo số biên nhận');
    return ds[0];
  }

  /**
   * a: { so, tai: mã bước đang đứng, buoc: chuỗi regex của tên bước nhận, acc: tài khoản nhận, tacVu: [mã tác vụ phải có của bước], tich: true = tự
   *      tích các tác vụ đó khi thực thi; false = phải tích sẵn }
   */
  async function chuanBi(a) {
    const h = await dongHoSo(a.so);
    const st = (h.state && (h.state.State || h.state)) || '';
    if (st !== a.tai) return { ok: false, loai: 'roi', why: `hồ sơ đang ở bước “${(h.state && h.state.Title) || st}”`, buocTen: (h.state && h.state.Title) || '', st };
    if (h.choBoSung) throw loi('khac', 'hồ sơ đang chờ bổ sung');
    const schemaCode = (h.quytrinh && (h.quytrinh.SchemaCode || h.quytrinh)) || '';
    if (!h.Id || !h.processId || typeof schemaCode !== 'string' || !schemaCode) throw loi('khac', 'thiếu mã quy trình của hồ sơ');

    // tác vụ của bước phải đúng bộ đã biết (như qtVariant ở máy điền) – thêm / bớt tác vụ thì để bấm giao diện
    const tv = ((await goiNho('WorkflowAjax/GetActionByStateCode', { schemaCode, stateCode: st })) || []).map((x) => String(x.ActionCode || ''));
    const can = (a.tacVu || []).map((s) => new RegExp(s, 'i'));
    if (!can.length || tv.length !== can.length || !can.every((re) => tv.filter((x) => re.test(x)).length === 1)) throw loi('khac', `bước này có tác vụ khác (${tv.join(', ') || 'trống'})`);
    const daTich = String(h.TacVuDaXuLy || '').split('|');
    const thieu = tv.filter((x) => !daTich.includes(x));
    if (thieu.length && !a.tich) throw loi('khac', `còn tác vụ chưa tích “Đã xử lý” (${thieu.join(', ')})`);

    const lenh = ((await goi('WorkflowAjax/GetListCommandBySchemaCode', { schemaCode, processId: h.processId })).value || []).filter((x) => chu(x) === 'chuyen tiep');
    if (lenh.length !== 1) throw loi('khac', 'hồ sơ không có đúng một lệnh “Chuyển tiếp”');
    const nextState = (await goi('WorkflowAjax/GetNextState', { schemaCode, processId: h.processId, commandName: lenh[0] })).value;
    const nhan = ((await goiNho('WorkflowAjax/GetActivityBySchemaCode', { schemaCode })) || []).filter((x) => x && x.State === nextState);
    const ten = nhan.length === 1 ? String(nhan[0].ActivityName || '') : '';
    if (!nextState || nextState === st || !ten || !new RegExp(a.buoc).test(chu(ten)) || /tra ve|\(truoc\)/.test(chu(ten))) throw loi('khac', `bước nhận là “${ten || nextState || 'trống'}”`);

    const ng = ((await goiNho('DangKyAjax/GetUserInOuHasPermissionOnActivity', { schemaCode, state: nextState, tinhId: h.tinhId >> 0, xaId: h.xaId >> 0, forceReload: false })) || []).filter(
      (x) => x && x.UserName && tkChuan(x.UserName) === tkChuan(a.acc)
    );
    const uName = [...new Set(ng.map((x) => x.UserName))];
    if (!tkChuan(a.acc) || uName.length !== 1) throw loi('khac', `không thấy tài khoản “${a.acc}” trong danh sách người nhận`);

    const ma = `gt${Date.now().toString(36)}${++kho.so}`;
    kho.lenh = {
      [ma]: {
        at: Date.now(),
        tich: thieu,
        id: h.Id,
        gui: { schemaCode, processId: h.processId, commandName: lenh[0], hoSoTiepNhanId: h.Id, userName: uName[0], moveToState: null, ghiChuChuyenViec: '' },
      },
    };
    return { ok: true, ma, buocTen: ten, acc: uName[0], ten: String((ng[0] && ng[0].FullName) || '') };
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
        if (viec === 'chuanBi') return await chuanBi(a);
        if (viec === 'thucThi') return await thucThi(a);
        return { ok: false, loai: 'khac', why: 'việc lạ' };
      } catch (e) {
        return { ok: false, daGui: false, loai: (e && e.loai) || 'trang', why: String((e && e.message) || e) };
      }
    },
  };
})();
