// Bộ đọc .xlsx: kiểm bằng kết quả tính tay (bản cũ dùng DOMParser – không chạy được trong Node nên không so trực tiếp)
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHEET_ROWS, ab, makeXlsx, makeZip } from './fixtures';
import * as N from '../../src/data';

describe('xlsxRows (tính tay)', () => {
  it('chữ dùng chung, số, ô trống, trang tính đầu theo rels (nén deflate)', async () => {
    const buf = await makeXlsx([['TB', 'Dòng', 'Diện tích'], [1890, 'Người nộp', null, 'a & <b>'], [], ['x', '', 56.5]], { sheetFile: 'trang-1.xml' });
    expect(await N.xlsxRows(buf)).toEqual([['TB', 'Dòng', 'Diện tích'], ['1890', 'Người nộp', '', 'a & <b>'], [], ['x', '', '56.5']]);
  });
  it('không nén (stored), tiền tố quan hệ khác r:', async () => {
    const buf = await makeXlsx([['A', 'B']], { method: 0, prefix: 'rel' });
    expect(await N.xlsxRows(buf)).toEqual([['A', 'B']]);
  });
  it('inlineStr, chữ có nhiều đoạn + phiên âm (rPh – bản cũ cũng nối vào), thực thể, thiếu r, công thức', async () => {
    const sheet = `<?xml version="1.0"?><x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheetData>
      <x:row r="2"><x:c r="B2" t="inlineStr"><x:is><x:r><x:t>Đỗ </x:t></x:r><x:r><x:t xml:space="preserve">Thử</x:t></x:r></x:is></x:c><x:c t="s"><x:v>0</x:v></x:c><x:c r="AA2"><x:f>1+1</x:f><x:v>2</x:v></x:c></x:row>
      <x:row><x:c r="A3" t="s"><x:v>9</x:v></x:c><x:c r="C3" t="str"><x:v>&#272;&#x1EA1;t &amp; &quot;x&quot;</x:v></x:c><x:c r="D3"/></x:row>
      </x:sheetData></x:worksheet>`;
    const buf = await makeZip([
      { name: 'xl/sharedStrings.xml', text: '<sst><si><r><t>Mẫu</t></r><rPh><t>mau</t></rPh></si><si><t><![CDATA[a<b]]></t></si></sst>' },
      { name: 'xl/worksheets/sheet1.xml', text: sheet },
    ]);
    const rows = await N.xlsxRows(buf);
    expect(rows[0]).toEqual([]);
    expect(rows[1][1]).toBe('Đỗ Thử');
    expect(rows[1][2]).toBe('Mẫumau');
    expect(rows[1][26]).toBe('2');
    expect(rows[1].length).toBe(27);
    expect(rows[2]).toEqual(['', '', 'Đạt & "x"', '']);
  });
  it('lỗi như bản cũ', async () => {
    await expect(N.xlsxRows(ab(new Uint8Array(30)))).rejects.toThrow('file .xlsx hỏng (không đọc được)');
    await expect(N.xlsxRows(await makeZip([{ name: 'a.txt', text: 'x' }]))).rejects.toThrow('không thấy trang tính trong file .xlsx');
    const z = new Uint8Array(await makeZip([{ name: 'xl/worksheets/sheet1.xml', text: '<row/>' }]));
    const dv = new DataView(z.buffer);
    dv.setUint16(dv.getUint32(z.length - 6, true) + 10, 12, true); // phương pháp nén lạ ở bảng trung tâm
    await expect(N.xlsxRows(z.buffer)).rejects.toThrow('file .xlsx nén kiểu tiện ích không đọc được');
  });
  it('readSheetRows: PK → xlsx, D0 CF → lỗi .xls, còn lại là chữ; .xlsx → tbsFromSheet', async () => {
    const buf = await makeXlsx(SHEET_ROWS);
    const items = N.tbsFromSheet(await N.readSheetRows(new File([buf], 'a.xlsx')));
    const fromCsv = N.tbsFromSheet(SHEET_ROWS);
    expect([...items]).toEqual([...fromCsv]);
    await expect(N.readSheetRows(ab(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0])))).rejects.toThrow('file Excel đời cũ (.xls) – mở bằng Excel, “Lưu thành” Excel Workbook (.xlsx) hoặc CSV rồi nạp lại');
    expect(await N.readSheetRows(new File(['a;b\n1;2'], 'x.csv'))).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('importFiles nhận .xlsx (và .xlsb lỗi như bản cũ)', async () => {
    const buf = await makeXlsx(SHEET_ROWS);
    const r = await N.importFiles([new File([buf], 'a.xlsx'), new File([buf.slice(0, 10)], 'b.xlsb')], { tbData: [] }, 1);
    expect(r.write.tbData.map((x) => x.tb)).toEqual(['201', '202', '203']);
    expect(r.text).toContain('✗ Lỗi: b.xlsb: file .xlsx hỏng (không đọc được)');
  });
});

// File thật trên máy (không chép vào repo): chỉ đếm
const DIR = '/Users/stephhoang/Documents/jobs/cdsbn/DĐK_hoan chinh';
const real: [string, number, number, number, number][] = [
  ['du-lieu-LN-04-12-Phan-1.xlsx', 76, 430, 941, 1044],
  ['du-lieu-LN-04-12-Phan-2.xlsx', 105, 427, 0, 0],
];
describe('file thật (bỏ qua khi không có)', () => {
  for (const [f, nTb, nThua, lo, hi] of real) {
    const p = `${DIR}/${f}`;
    it.skipIf(!existsSync(p))(f, async () => {
      const u8 = readFileSync(p);
      const items = N.tbsFromSheet(await N.readSheetRows(ab(new Uint8Array(u8))));
      expect(items.length).toBe(nTb);
      expect(items.reduce((a, x) => a + (x.thua || []).length, 0)).toBe(nThua);
      if (lo) {
        const ids = items.map((x) => +x.tb);
        expect(Math.min(...ids)).toBe(lo);
        expect(Math.max(...ids)).toBe(hi);
      }
    });
  }
});
