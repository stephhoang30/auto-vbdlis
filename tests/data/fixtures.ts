// Dữ liệu mẫu TỰ BỊA (không có người thật) + dựng file zip / xlsx nhỏ cho kiểm thử
export const NOW = Date.UTC(2026, 11, 4, 3, 30, 0); // 04/12/2026 10:30 giờ VN

export const jsonData = () => [
  {
    tb: 101,
    soBienNhan: 'KH 2959.07444.12.34',
    diaChiTaiSan: 'Thôn Đông Thử, xã Lục Nam',
    giayTo: ['Đơn đăng ký', 'Bản sao CCCD'],
    nguoiNop: { hoTen: 'Trần Văn Thử', soGiayTo: '024190000111', diaChi: 'Thôn Đông Thử, xã Lục Nam' },
    chu: [
      { hoTen: 'Trần Văn Thử', namSinh: '1990', gioiTinh: 'Nam', soGiayTo: '024190000111', diaChi: 'Thôn Đông Thử' },
      { hoTen: 'Lê Thị Mẫu', ngaySinh: '05/06/1985', gioiTinh: 'Nữ', soGiayTo: '024085000222', diaChi: 'Thôn Đông Thử' },
    ],
    thua: [
      { soThua: '34', soTo: '12', dienTich: '56,5', mdsd: 'LUC', diaChi: 'Xứ đồng Giả' },
      { soThua: '35', soTo: '12', dienTich: '1.712,6', dienTichPL: '1.225', mdsd: 'ONT', diaChi: '' },
    ],
  },
  {
    tb: '102',
    nguoiNop: { hoTen: 'Phạm Thử Nghiệm' },
    chu: [{ hoTen: 'Phạm Thử Nghiệm', soGiayTo: '12345', gioiTinh: 'nam' }],
    thua: [
      { soThua: '034', soTo: '12', dienTich: '120', mdsd: 'CLN', diaChi: 'Xứ Bịa' },
      { soThua: '8', soTo: '15', dienTich: 'abc', mdsd: '', thoiHan: '50 năm' },
    ],
    ghiChu: 'chờ hỏi lại',
  },
  {
    tb: 103,
    soBienNhan: 'KH 2959.07777.5.6-5.7',
    nguoiNop: { hoTen: 'Hoàng Mẫu', soGiayTo: '0241', diaChi: 'Xóm Giả' },
    chu: [],
    thua: [{ soThua: '6', soTo: '5', dienTich: '200', mdsd: 'ONT', nguonGoc: 'Công nhận QSDĐ như giao đất không thu tiền sử dụng đất', diaChi: 'x' }],
    rieng: { giu: true },
  },
  { tb: '104', soBienNhan: 'KH2959.07444.9.10', thua: [] },
];

// bảng mẫu dạng hàng (CSV): vài hàng tiêu đề phụ, tên cột kiểu khác, hàng lỗi
export const SHEET_ROWS: string[][] = [
  ['DANH SÁCH THỬ NGHIỆM', '', ''],
  [],
  ['Số TB', 'Loại dòng', 'Họ và tên', 'Ngày sinh', 'Năm sinh', 'Giới tính', 'Loại giấy tờ', 'Số CCCD', 'Tờ bản đồ', 'Thửa số', 'Diện tích m2', 'Mục đích', 'Số BN', 'Giấy tờ', 'Ghi chú', 'Cần xem', 'Địa chỉ'],
  ['TB 201', 'Người nộp', 'Đỗ Thử', '', '', '', '', '="024190000333"', '', '', '', '', 'KH 2959.07444.3.4', 'Đơn; Sổ hộ khẩu\nGiấy khác', '', 'bỏ qua', 'Thôn Bịa'],
  ['201', 'Chủ 1', 'Đỗ Thử', '22655', '', 'nam', 'Căn cước công dân', '24190000333', '', '', '', '', '', '', '', '', 'Thôn Bịa'],
  ['201', 'Chủ 2', 'Vũ Mẫu', '1962-09-09', '', 'Nữ', '', '2.4019E+11', '', '', '', '', 'KH 2959.07444.3.5', '', '', '', ''],
  ['201', 'Thửa 1', '', '', '', '', '', '', '3.0', '4', '56,5', 'LUC', '', '', '', '', 'Đồng Giả'],
  ['201', 'Thửa 2', '', '', '', '', '', '', '3', '5', '1.225', 'ONT', '', '', '', '', ''],
  ['202', 'Chủ', 'Bùi Giả', '5/6/1970', '', 'NU', 'CMND', '024 190 000 444', '', '', '', '', '', '', 'ghi chú 202', '', ''],
  ['202', 'thửa', '', '', '', '', '', '', '7', '8', '="99.5"', 'CLN', '', '', '', '', 'x'],
  ['202', 'Chung', '', '', '', '', '', '', '', '', '', '', 'KH2959.07444.7.8', '', '', '', ''],
  ['', 'Chủ 3', 'Không Số', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
  ['203', 'Ghi chép', 'X', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
  ['203', 'Chủ 1', 'Ngày Sai', '31/13/1990', '19x', '', '', '', '', '', '', '', '', '', '', '', ''],
  ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
];

export const toCsv = (rows: string[][], d = ',') =>
  rows.map((r) => r.map((c) => (/[",\n;\t]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(d)).join('\r\n');

export const utf16le = (s: string, bom = true): Uint8Array<ArrayBuffer> => {
  const u = new Uint8Array((bom ? 2 : 0) + s.length * 2);
  let o = 0;
  if (bom) {
    u[0] = 0xff;
    u[1] = 0xfe;
    o = 2;
  }
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    u[o + 2 * i] = c & 255;
    u[o + 2 * i + 1] = c >> 8;
  }
  return u;
};
export const utf8 = (s: string, bom = false): Uint8Array<ArrayBuffer> => {
  const b = new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
  if (!bom) return b;
  const u = new Uint8Array(b.length + 3);
  u.set([0xef, 0xbb, 0xbf]);
  u.set(b, 3);
  return u;
};
export const ab = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

// ---------- zip nhỏ (không CRC – bộ đọc không kiểm) ----------
export async function deflateRaw(u8: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([u8 as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
}
export async function makeZip(files: { name: string; text: string; method?: 0 | 8 }[]): Promise<ArrayBuffer> {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const raw = enc.encode(f.text);
    const method = f.method ?? 8;
    const data = method === 8 ? await deflateRaw(raw) : raw;
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, method, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, method, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, off, true);
    ch.set(name, 46);
    parts.push(lh, data);
    central.push(ch);
    off += lh.length + data.length;
  }
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, off, true);
  const all = [...parts, ...central, eocd];
  const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
  let p = 0;
  for (const c of all) {
    out.set(c, p);
    p += c.length;
  }
  return out.buffer;
}

const xesc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const colName = (i: number) => {
  let s = '';
  i++;
  while (i) {
    const m = (i - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
};

/** xlsx tối thiểu: chữ vào sharedStrings, số ghi <v>; `sheetFile` đổi tên file trang tính (qua rels) */
export async function makeXlsx(rows: (string | number | null)[][], o: { method?: 0 | 8; sheetFile?: string; prefix?: string } = {}): Promise<ArrayBuffer> {
  const sst: string[] = [];
  const si = (s: string) => {
    let k = sst.indexOf(s);
    if (k < 0) k = sst.push(s) - 1;
    return k;
  };
  const rowsXml = rows
    .map((r, ri) => {
      const cells = r
        .map((v, ci) => {
          if (v == null || v === '') return '';
          const ref = colName(ci) + (ri + 1);
          if (typeof v === 'number') return `<c r="${ref}"><v>${v}</v></c>`;
          return `<c r="${ref}" t="s"><v>${si(v)}</v></c>`;
        })
        .join('');
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join('');
  const p = o.prefix || 'r';
  const sheetFile = o.sheetFile || 'sheet1.xml';
  return makeZip(
    [
      { name: '[Content_Types].xml', text: '<?xml version="1.0"?><Types/>' },
      {
        name: 'xl/workbook.xml',
        text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:${p}="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Một" sheetId="1" ${p}:id="rId7"/><sheet name="Hai" sheetId="2" ${p}:id="rId8"/></sheets></workbook>`,
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        text: `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId8" Type="x" Target="worksheets/other.xml"/><Relationship Id="rId7" Type="x" Target="/xl/worksheets/${sheetFile}"/></Relationships>`,
      },
      {
        name: 'xl/sharedStrings.xml',
        text: `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sst.length}">${sst
          .map((s) => `<si><t xml:space="preserve">${xesc(s)}</t></si>`)
          .join('')}</sst>`,
      },
      { name: `xl/worksheets/${sheetFile}`, text: `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>` },
      { name: 'xl/worksheets/other.xml', text: '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>SAI</t></is></c></row></sheetData></worksheet>' },
    ].map((f) => ({ ...f, method: o.method ?? 8 }))
  );
}

/** kho chrome.storage.local giả cho mã bản cũ */
export function memStore(init: Record<string, unknown> = {}) {
  const mem: Record<string, unknown> = JSON.parse(JSON.stringify(init));
  const pick = (k: unknown) => {
    if (k == null) return { ...mem };
    const ks = Array.isArray(k) ? k : typeof k === 'string' ? [k] : Object.keys(k as object);
    const o: Record<string, unknown> = {};
    for (const x of ks) if (x in mem) o[x] = JSON.parse(JSON.stringify(mem[x]));
    return o;
  };
  return {
    mem,
    get: async (k: unknown) => pick(k),
    set: async (o: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(o)) mem[k] = JSON.parse(JSON.stringify(v));
    },
    remove: async (k: string | string[]) => {
      for (const x of Array.isArray(k) ? k : [k]) delete mem[x];
    },
    getKeys: async () => Object.keys(mem),
  };
}
