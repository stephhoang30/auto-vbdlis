// Đọc file .xlsx tự viết (không thư viện): ZIP (thư mục trung tâm) + DecompressionStream('deflate-raw'),
// sharedStrings, trang tính đầu tiên. Chép từ panel.js 1.0.3 (xlsxRows / readSheetRows).
// Bản cũ dùng DOMParser; ở đây thay bằng bộ đọc XML nhỏ (DOMParser không có ở service worker / Node) –
// tìm thẻ theo tên cục bộ ở mọi tầng như getElementsByTagNameNS('*', tên).
import { decodeText, parseDelimited } from './text';
import type { FileLike } from './text';

// ---------- bộ đọc XML nhỏ ----------
interface XNode {
  local: string; // tên bỏ tiền tố
  qname: string; // tên đủ (có tiền tố)
  attrs: Record<string, string>; // theo tên đủ
  ns: Record<string, string>; // tiền tố → URI (kể cả của cha)
  kids: (XNode | string)[];
}

const ENT: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unent = (s: string): string =>
  s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try {
        return String.fromCodePoint(n);
      } catch (err) {
        return m;
      }
    }
    return e in ENT ? ENT[e] : m;
  });

function parseXml(src: string): XNode {
  const doc: XNode = { local: '#document', qname: '#document', attrs: {}, ns: {}, kids: [] };
  const stack: XNode[] = [doc];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray;
  while ((m = re.exec(src || ''))) {
    const top = stack[stack.length - 1];
    if (m[1] != null) top.kids.push(m[1]);
    else if (m[2] != null) {
      // thẻ đóng: lùi tới thẻ cùng tên gần nhất
      for (let i = stack.length - 1; i > 0; i--)
        if (stack[i].qname === m[2]) {
          stack.length = i;
          break;
        }
    } else if (m[3] != null) {
      const attrs: Record<string, string> = {};
      const ns: Record<string, string> = { ...top.ns };
      const ar = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let a: RegExpExecArray;
      while ((a = ar.exec(m[4] || ''))) {
        const v = unent(a[2] != null ? a[2] : a[3]);
        attrs[a[1]] = v;
        if (a[1] === 'xmlns') ns[''] = v;
        else if (a[1].startsWith('xmlns:')) ns[a[1].slice(6)] = v;
      }
      const qname = m[3];
      const el: XNode = { local: qname.includes(':') ? qname.slice(qname.indexOf(':') + 1) : qname, qname, attrs, ns, kids: [] };
      top.kids.push(el);
      if (!m[5]) stack.push(el);
    } else if (m[6] != null) top.kids.push(unent(m[6]));
  }
  return doc;
}
// mọi thẻ con cháu có tên cục bộ t, theo thứ tự trong tài liệu
function tags(n: XNode, t: string): XNode[] {
  const out: XNode[] = [];
  const walk = (x: XNode) => {
    for (const k of x.kids)
      if (typeof k !== 'string') {
        if (k.local === t) out.push(k);
        walk(k);
      }
  };
  walk(n);
  return out;
}
const textOf = (n: XNode): string => n.kids.map((k) => (typeof k === 'string' ? k : textOf(k))).join('');
const attr = (n: XNode, name: string): string | null => (name in n.attrs ? n.attrs[name] : null);
// getAttributeNS: thuộc tính tên cục bộ `local` có tiền tố trỏ tới URI `uri`
const attrNS = (n: XNode, uri: string, local: string): string | null => {
  for (const [k, v] of Object.entries(n.attrs)) {
    const i = k.indexOf(':');
    if (i > 0 && k.slice(i + 1) === local && k.slice(0, i) !== 'xmlns' && n.ns[k.slice(0, i)] === uri) return v;
  }
  return null;
};

// gốc: panel.js:13556 – file .xlsx → các hàng (ô chữ); ô ngày ra số seri, ô số ra dạng “1890.0” như Excel lưu
export async function xlsxRows(buf: ArrayBuffer): Promise<string[][]> {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error('file .xlsx hỏng (không đọc được)');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const ents: Record<string, { method: number; csize: number; lho: number }> = {};
  for (let k = 0; k < n && p + 46 <= u8.length; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const nlen = dv.getUint16(p + 28, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    ents[name] = { method: dv.getUint16(p + 10, true), csize: dv.getUint32(p + 20, true), lho: dv.getUint32(p + 42, true) };
    p += 46 + nlen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  const read = async (name: string): Promise<string | null> => {
    const e = ents[name];
    if (!e) return null;
    const off = e.lho + 30 + dv.getUint16(e.lho + 26, true) + dv.getUint16(e.lho + 28, true);
    const data = u8.subarray(off, off + e.csize);
    if (e.method === 0) return dec.decode(data);
    if (e.method !== 8) throw new Error('file .xlsx nén kiểu tiện ích không đọc được');
    return dec.decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  };
  let sheetPath = 'xl/worksheets/sheet1.xml';
  try {
    const wb = parseXml(await read('xl/workbook.xml'));
    const rel = parseXml(await read('xl/_rels/workbook.xml.rels'));
    const first = tags(wb, 'sheet')[0];
    const rid = first && (attr(first, 'r:id') || attrNS(first, 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
    const r = rid && tags(rel, 'Relationship').find((x) => attr(x, 'Id') === rid);
    if (r) sheetPath = 'xl/' + String(attr(r, 'Target') || '').replace(/^\/?(xl\/)?/, '');
  } catch (e) {}
  const sst: string[] = [];
  const ss = await read('xl/sharedStrings.xml');
  if (ss) tags(parseXml(ss), 'si').forEach((si) => sst.push(tags(si, 't').map(textOf).join('')));
  const sx = await read(sheetPath);
  if (!sx) throw new Error('không thấy trang tính trong file .xlsx');
  const rows: string[][] = [];
  for (const row of tags(parseXml(sx), 'row')) {
    const ri = (parseInt(attr(row, 'r'), 10) || rows.length + 1) - 1;
    const arr: string[] = [];
    for (const c of tags(row, 'c')) {
      const ref = (attr(c, 'r') || '').replace(/\d+/g, '');
      const col = ref ? ref.split('').reduce((a, ch) => a * 26 + (ch.charCodeAt(0) - 64), 0) - 1 : arr.length;
      const t = attr(c, 't');
      const vEl = tags(c, 'v')[0];
      let val = '';
      if (t === 's') val = sst[+(vEl ? textOf(vEl) : -1)] || '';
      else if (t === 'inlineStr') val = tags(c, 't').map(textOf).join('');
      else val = vEl ? textOf(vEl) : '';
      arr[col] = val;
    }
    rows[ri] = Array.from(arr, (x) => x || '');
  }
  return Array.from(rows, (r) => r || []);
}

/** File (hoặc byte) → các hàng. “PK” → .xlsx; “D0 CF” → lỗi .xls đời cũ; còn lại là chữ csv / tsv / txt */
// gốc: panel.js:13622
export async function readSheetRows(file: FileLike | ArrayBuffer): Promise<string[][]> {
  const buf = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  const u8 = new Uint8Array(buf);
  if (u8[0] === 0x50 && u8[1] === 0x4b) return xlsxRows(buf);
  if (u8[0] === 0xd0 && u8[1] === 0xcf) throw new Error('file Excel đời cũ (.xls) – mở bằng Excel, “Lưu thành” Excel Workbook (.xlsx) hoặc CSV rồi nạp lại');
  return parseDelimited(decodeText(buf));
}
