// (23/12) Ghi lệnh mẫu, chạy trong trang (world: MAIN, document_start). Bật ở Cài đặt → mỗi lệnh trang gửi về VBDLIS được ghi lại theo thứ tự:
// tên lệnh, KHUNG dữ liệu gửi đi, khung kết quả. Dùng để viết đường gọi API đúng như trang (nhập đơn, tải file, pháp lý, lưu kho, trả).
// Không ghi header, cookie, mã xác thực. Giá trị đều che: tên, số giấy tờ, địa chỉ… chỉ còn độ dài; mã nội bộ (GUID) đổi thành #1, #2… để
// còn thấy lệnh sau dùng lại mã của lệnh trước. Chỉ giữ nguyên: true/false, số nhỏ, mã danh mục viết liền không dấu (vd. NhapDangKy).
(() => {
  const X = window.XMLHttpRequest;
  if (typeof X !== 'function' || !X.prototype || X.prototype.__vdnMau) return;
  const K_BAT = 'vdn-mau-bat'; // sessionStorage: '1' = đang ghi (engine.js đặt theo công tắc)
  const K_MA = 'vdn-mau-ma'; // sessionStorage: GUID đã gặp → số thứ tự, còn nguyên khi trang tải lại
  const BO = /signalr|GetNotify|ClearNotify|MarkToRead|captcha|account|token/i; // không ghi
  const DOC = /\/(Get|Search|AdvancedSearch|GraphSearch|Check|KiemTra|TraCuu|ThongKe|DanhSach)[A-Za-z]*$/; // lệnh chỉ đọc: kết quả ghi ngắn
  const MAT = /token|verification|captcha|password|matkhau|cookie|session/i;
  const RIENG = /ten|ho(va|dem)|diachi|sonha|giayto|cccd|cmnd|dinhdanh|dienthoai|sdt|email|ngaysinh|namsinh|user|nguoi|account|ghichu|noidung|fullname|birth|phone|address/i;
  const GUID = /^\{?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\}?$/i;
  const DAI_DOC = 3000;
  const DAI_GHI = 60000;

  const bat = () => {
    try {
      return sessionStorage.getItem(K_BAT) === '1';
    } catch (e) {
      return false;
    }
  };
  let ma = null;
  function maCua(g) {
    if (!ma) {
      try {
        ma = JSON.parse(sessionStorage.getItem(K_MA) || '{}') || {};
      } catch (e) {
        ma = {};
      }
    }
    const k = g.replace(/[{}]/g, '').toLowerCase();
    if (/^[0-]+$/.test(k)) return '#0';
    if (!ma[k]) {
      ma[k] = Object.keys(ma).length + 1;
      try {
        sessionStorage.setItem(K_MA, JSON.stringify(ma));
      } catch (e) {}
    }
    return `#${ma[k]}`;
  }
  function cheChu(s, k) {
    if (s === '') return '';
    if (GUID.test(s)) return maCua(s);
    const t = s.trim();
    if (/^[[{]/.test(t) && t.length > 2) {
      try {
        return { $json: che(JSON.parse(t), k, 0, 5) };
      } catch (e) {}
    }
    if (/^\/Date\(/.test(s)) return '/Date()/';
    if (/^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}([T ].*)?$/.test(s)) return s.replace(/\d/g, '9');
    if (RIENG.test(k)) return `chữ(${s.length})`;
    if (/^-?\d{1,5}([.,]\d+)?$/.test(s)) return s;
    if (/^[A-Za-z][A-Za-z_]{1,39}$/.test(s)) return s; // mã danh mục, mã tác vụ
    if (/^[A-Za-z0-9_.\-+|]+$/.test(s) && s.length < 60) return s.replace(/\d/g, '9');
    return `chữ(${s.length})`;
  }
  /** khung của một giá trị; mảng giữ tối đa `n` phần tử đầu */
  function che(v, k, sau, n) {
    if (v === null || v === undefined || typeof v === 'boolean') return v === undefined ? null : v;
    if (MAT.test(k)) return 'đã bỏ';
    if (typeof v === 'number') return RIENG.test(k) || Math.abs(v) >= 100000 ? `số(${String(v).length})` : v;
    if (typeof v === 'string') return cheChu(v, k);
    if (sau > 12) return '…';
    if (Array.isArray(v)) {
      const a = v.slice(0, n).map((x) => che(x, k, sau + 1, n));
      if (v.length > n) a.push(`… ${v.length} phần tử`);
      return a;
    }
    if (typeof v === 'object') {
      const o = {};
      for (const x of Object.keys(v)) o[GUID.test(x) ? maCua(x) : /^[\w$.[\]-]{1,120}$/.test(x) ? x : `chữ(${x.length})`] = che(v[x], x, sau + 1, n);
      return o;
    }
    return typeof v;
  }
  function than(b) {
    if (b == null) return null;
    if (typeof FormData === 'function' && b instanceof FormData) {
      const o = {};
      b.forEach((v, k) => {
        const x = typeof v === 'string' ? che(v, k, 0, 5) : { $tep: v.type || '', kb: Math.round((v.size || 0) / 1024), duoi: (/\.[a-z0-9]{1,5}$/i.exec(v.name || '') || [''])[0] };
        o[k] = k in o ? [].concat(o[k], [x]) : x;
      });
      return { $form: o };
    }
    if (typeof b !== 'string') return `(${Object.prototype.toString.call(b)})`;
    if (/^\s*[[{]/.test(b)) {
      try {
        return che(JSON.parse(b), '', 0, 5);
      } catch (e) {}
    }
    const o = {};
    for (const [k, v] of new URLSearchParams(b)) o[k] = MAT.test(k) ? 'đã bỏ' : cheChu(v, (/([A-Za-z]+)\]*$/.exec(k) || ['', k])[1]);
    return { $url: o };
  }
  function ghi(x, e) {
    let tra = `(${x.status})`;
    if (!x.responseType || x.responseType === 'text' || x.responseType === 'json') {
      const t = x.responseType === 'json' ? x.response : String(x.responseText || '');
      try {
        tra = che(typeof t === 'string' ? JSON.parse(t) : t, '', 0, e.doc ? 2 : 5);
      } catch (er) {
        tra = `(${x.status}, không phải JSON)`;
      }
    }
    const gon = (v, n) => {
      const s = JSON.stringify(v);
      return s && s.length > n ? `${s.slice(0, n)}…` : v;
    };
    const d = { at: e.at, ms: Date.now() - e.at, trang: location.pathname, lenh: e.lenh, kieu: e.kieu, st: x.status, gui: gon(e.gui, DAI_GHI), tra: gon(tra, e.doc ? DAI_DOC : DAI_GHI) };
    document.dispatchEvent(new CustomEvent('vdn-mau-lenh', { detail: JSON.stringify(d) }));
  }

  const open = X.prototype.open;
  const send = X.prototype.send;
  X.prototype.open = function vdnMauOpen(m, u, ...r) {
    this.__vdnMauU = [String(m || ''), String(u || '')];
    return open.call(this, m, u, ...r);
  };
  X.prototype.send = function vdnMauSend(...args) {
    try {
      if (bat()) {
        const [m, u] = this.__vdnMauU || ['', ''];
        const url = new URL(u, location.href);
        if (url.host === location.host && /post/i.test(m) && !BO.test(url.pathname)) {
          const e = { at: Date.now(), lenh: url.pathname, kieu: m.toUpperCase(), doc: DOC.test(url.pathname), gui: than(args[0]) };
          this.addEventListener('loadend', () => {
            try {
              ghi(this, e);
            } catch (er) {}
          });
        }
      }
    } catch (e) {} // ghi hỏng thì thôi, không bao giờ cản lệnh của trang
    return send.apply(this, args);
  };
  X.prototype.__vdnMau = true;
})();
