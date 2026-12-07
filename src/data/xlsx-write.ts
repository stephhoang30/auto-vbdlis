// Ghi file .xlsx tối thiểu, không thư viện: ZIP không nén (stored) + CRC32, chữ dùng chung (sharedStrings),
// số, ngày (số seri + định dạng dd/mm/yyyy). Đủ để Excel, LibreOffice và các bộ đọc (EPPlus, NPOI…) mở được.

/** Kiểu ô có sẵn trong styles.xml bên dưới */
export const XS = { none: 0, title: 1, head: 2, cell: 3, date: 4 } as const;

/** Một ô: chữ, số, trống, hoặc có kèm kiểu ô */
export type XCell = string | number | null | undefined | { v: string | number | null | undefined; s: number };

export interface XSheet {
  name: string;
  rows: XCell[][];
  /** vùng gộp ô, vd 'A1:J1' */
  merges?: string[];
  /** độ rộng cột (ký tự) */
  widths?: number[];
  /** số hàng đầu ghim lại khi cuộn */
  freeze?: number;
}

const esc = (s: string): string =>
  s
    // ký tự XML 1.0 không cho phép
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 0 → A, 25 → Z, 26 → AA */
export const colName = (i: number): string => {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/** Ngày (năm, tháng 1–12, ngày) → số seri Excel (01/01/1900 = 1, tính cả ngày 29/02/1900 không có thật) */
export const xlSerial = (y: number, m: number, d: number): number => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000);

/** Mốc thời gian (ms) → số seri của ngày theo giờ máy */
export const xlSerialOf = (ts: number): number => {
  const d = new Date(ts);
  return xlSerial(d.getFullYear(), d.getMonth() + 1, d.getDate());
};

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const DOC = 'application/vnd.openxmlformats-officedocument';

const STYLES =
  HEAD +
  `<styleSheet xmlns="${NS}">` +
  '<numFmts count="1"><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>' +
  '<fonts count="4">' +
  '<font><sz val="11"/><name val="Calibri"/></font>' +
  '<font><b/><sz val="14"/><name val="Times New Roman"/></font>' +
  '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
  '<font><sz val="11"/><name val="Times New Roman"/></font>' +
  '</fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF1F497D"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
  '<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="5">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
  '<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
  '<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>' +
  '<xf numFmtId="165" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>' +
  '</cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  '</styleSheet>';

function sheetXml(sh: XSheet, sst: Map<string, number>, list: string[]): string {
  const str = (s: string): number => {
    let i = sst.get(s);
    if (i == null) {
      i = list.length;
      sst.set(s, i);
      list.push(s);
    }
    return i;
  };
  const nCol = Math.max(1, ...sh.rows.map((r) => r.length));
  let body = '';
  sh.rows.forEach((row, ri) => {
    let cs = '';
    row.forEach((cell, ci) => {
      const o = cell != null && typeof cell === 'object' ? cell : { v: cell, s: 0 };
      const ref = colName(ci) + (ri + 1);
      const st = o.s ? ` s="${o.s}"` : '';
      if (o.v == null || o.v === '') {
        if (o.s) cs += `<c r="${ref}"${st}/>`;
      } else if (typeof o.v === 'number') {
        if (Number.isFinite(o.v)) cs += `<c r="${ref}"${st}><v>${o.v}</v></c>`;
      } else cs += `<c r="${ref}"${st} t="s"><v>${str(String(o.v))}</v></c>`;
    });
    if (cs) body += `<row r="${ri + 1}">${cs}</row>`;
  });
  const view = sh.freeze
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : '';
  const cols = sh.widths && sh.widths.length ? `<cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const merges = sh.merges && sh.merges.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
  return (
    HEAD +
    `<worksheet xmlns="${NS}" xmlns:r="${REL}"><dimension ref="A1:${colName(nCol - 1)}${Math.max(1, sh.rows.length)}"/>` +
    `${view}${cols}<sheetData>${body}</sheetData>${merges}</worksheet>`
  );
}

// ---------- ZIP không nén ----------
let crcTable: Uint32Array | null = null;
export function crc32(u8: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zipStore(files: { name: string; text: string }[], now: Date = new Date()): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = files.map((f) => {
    const data = enc.encode(f.text);
    return { name: enc.encode(f.name), data, crc: crc32(data) };
  });
  const size = parts.reduce((a, p) => a + 30 + p.name.length + p.data.length + 46 + p.name.length, 22);
  const out = new Uint8Array(new ArrayBuffer(size));
  const dv = new DataView(out.buffer);
  let p = 0;
  const offs: number[] = [];
  for (const f of parts) {
    offs.push(p);
    dv.setUint32(p, 0x04034b50, true);
    dv.setUint16(p + 4, 20, true);
    dv.setUint16(p + 6, 0x0800, true); // tên file UTF-8
    dv.setUint16(p + 8, 0, true); // không nén
    dv.setUint16(p + 10, time, true);
    dv.setUint16(p + 12, date, true);
    dv.setUint32(p + 14, f.crc, true);
    dv.setUint32(p + 18, f.data.length, true);
    dv.setUint32(p + 22, f.data.length, true);
    dv.setUint16(p + 26, f.name.length, true);
    out.set(f.name, p + 30);
    out.set(f.data, p + 30 + f.name.length);
    p += 30 + f.name.length + f.data.length;
  }
  const cd = p;
  parts.forEach((f, i) => {
    dv.setUint32(p, 0x02014b50, true);
    dv.setUint16(p + 4, 20, true);
    dv.setUint16(p + 6, 20, true);
    dv.setUint16(p + 8, 0x0800, true);
    dv.setUint16(p + 10, 0, true);
    dv.setUint16(p + 12, time, true);
    dv.setUint16(p + 14, date, true);
    dv.setUint32(p + 16, f.crc, true);
    dv.setUint32(p + 20, f.data.length, true);
    dv.setUint32(p + 24, f.data.length, true);
    dv.setUint16(p + 28, f.name.length, true);
    dv.setUint32(p + 42, offs[i], true);
    out.set(f.name, p + 46);
    p += 46 + f.name.length;
  });
  dv.setUint32(p, 0x06054b50, true);
  dv.setUint16(p + 8, parts.length, true);
  dv.setUint16(p + 10, parts.length, true);
  dv.setUint32(p + 12, p - cd, true);
  dv.setUint32(p + 16, cd, true);
  return out;
}

/** Các trang tính → byte của file .xlsx */
export function xlsxFile(sheets: XSheet[], now: Date = new Date()): Uint8Array<ArrayBuffer> {
  const sst = new Map<string, number>();
  const list: string[] = [];
  const xmls = sheets.map((sh) => sheetXml(sh, sst, list));
  const files = [
    {
      name: '[Content_Types].xml',
      text:
        HEAD +
        `<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="${DOC}.spreadsheetml.sheet.main+xml"/>` +
        sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${DOC}.spreadsheetml.worksheet+xml"/>`).join('') +
        `<Override PartName="/xl/styles.xml" ContentType="${DOC}.spreadsheetml.styles+xml"/>` +
        `<Override PartName="/xl/sharedStrings.xml" ContentType="${DOC}.spreadsheetml.sharedStrings+xml"/></Types>`,
    },
    { name: '_rels/.rels', text: HEAD + `<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    {
      name: 'xl/workbook.xml',
      text:
        HEAD +
        `<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>` +
        sheets.map((sh, i) => `<sheet name="${esc(sh.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
        '</sheets></workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      text:
        HEAD +
        `<Relationships xmlns="${PKG}/relationships">` +
        sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
        `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/>` +
        `<Relationship Id="rId${sheets.length + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    },
    { name: 'xl/styles.xml', text: STYLES },
    {
      name: 'xl/sharedStrings.xml',
      text: HEAD + `<sst xmlns="${NS}" count="${list.length}" uniqueCount="${list.length}">${list.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>`,
    },
    ...xmls.map((text, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text })),
  ];
  return zipStore(files, now);
}
