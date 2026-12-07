// So kết quả đọc dữ liệu TB với mã bản cũ (panel.js) chạy trong hộp cát
import { describe, expect, it } from 'vitest';
import { BASE, XL, buildLegacy } from './legacy';
import { SHEET_ROWS, ab, jsonData, toCsv, utf16le, utf8 } from './fixtures';
import * as N from '../../src/data';

const L = buildLegacy(
  ['XA_DEF', 'isNP', ...BASE, ...XL, 'explainJsonError', 'parseJsonLoose', 'parseData', 'npData', 'tbsFromSheet', 'decodeText', 'parseDelimited', 'utf16Tsv', 'isSheetFile', 'isXlsxFile', 'XLSX_NO', 'csvRows'],
  'let CCCD_THAY = [];',
  {},
  ['norm', 'idNorm', 'byTb', 'khPairs', 'tbPairs', 'normArea', 'csvCell', 'csvUnwrap', 'xlKeyOf', 'xlCanon', 'xlId', 'explainJsonError', 'parseJsonLoose', 'parseData', 'npData', 'tbsFromSheet', 'decodeText', 'parseDelimited', 'utf16Tsv', 'isSheetFile', 'isXlsxFile', 'csvRows']
);

// mảng có thuộc tính gắn thêm → đối tượng thường để so
const plain = (a: any) => (Array.isArray(a) ? { items: [...a], fixed: (a as any).fixed, bad: (a as any).bad, autofix: (a as any).autofix, errs: (a as any).errs, xl: (a as any).xl } : a);
const run = (f: () => unknown) => {
  try {
    return { ok: plain(f()) };
  } catch (e) {
    return { err: String(e && e.message) };
  }
};
const same = (a: () => unknown, b: () => unknown) => expect(run(a)).toEqual(run(b));

const JSON_CASES: string[] = [
  JSON.stringify(jsonData()),
  JSON.stringify({ tb: jsonData() }),
  JSON.stringify({ data: jsonData().slice(0, 2) }),
  JSON.stringify(jsonData()[0], null, 2),
  '﻿' + JSON.stringify(jsonData(), null, 2),
  // lỗi tự sửa được
  '[{"tb": 1, "thua": [{"dienTich": 56,5, "soThua": "1",}],},]',
  '[\n {"tb": "2"}\n {"tb": "3"}\n]',
  '[{“tb”: “4”}]',
  '{"tb": 5,\n "x": 1\n "y": [1,2]}',
  // lỗi không sửa được
  '[{"tb": 1, "a": KH 2959.07}]',
  '[{"tb": 1',
  '{"tb": 1}}',
  '',
  '   ',
  'null',
  '[{"x": 1}]',
  '[{"tb": ""}]',
  '[1, {"tb": 2}]',
  '[]',
  '{"tb": {"a": 1}}',
];

describe('JSON TB (parseData / parseJsonLoose) giống bản cũ', () => {
  it.each(JSON_CASES.map((c, i) => [i, c]))('ca %i', (_i, txt) => {
    same(() => N.parseData(txt), () => L.parseData(txt));
    same(() => N.parseJsonLoose(txt), () => L.parseJsonLoose(txt));
  });
  it('explainJsonError với các câu lỗi kiểu Chrome', () => {
    const src = '[\n {"a": 1}\n {"b": 2}\n]';
    for (const m of [
      'Unexpected token { in JSON at position 13',
      `Expected ',' or ']' after array element in JSON at position 13 (line 3 column 2)`,
      `Unexpected token 'K', ..."a": KH 2959.07"... is not valid JSON`,
      `Unexpected token 'b', "{"b": 2}" is not valid JSON`,
      'Unexpected end of JSON input',
      'something else',
    ])
      expect(N.explainJsonError(new Error(m), src)).toBe(L.explainJsonError(new Error(m), src));
  });
});

describe('npData giống bản cũ', () => {
  it('đổi số biên nhận về thửa đầu (Lục Nam), không đụng xã khác', () => {
    const d = [
      ...jsonData(),
      { tb: '9', soBienNhan: 'KH 2959.07444.12A.3B-1.2', thua: [] },
      { tb: '10', soBienNhan: 'KH 2959 . 07444.1.1', thua: [{ soTo: ' 7 ', soThua: '9' }] },
      { tb: '11', thua: [{ soTo: '', soThua: '1' }, { soTo: '2', soThua: '3' }] },
      null,
      5,
    ];
    expect(N.npData(JSON.parse(JSON.stringify(d)))).toEqual(L.npData(JSON.parse(JSON.stringify(d))));
    expect(N.npData('x' as any)).toBe(L.npData('x'));
  });
});

describe('bảng tính → TB (tbsFromSheet) giống bản cũ', () => {
  const variants: [string, string[][]][] = [
    ['mẫu', SHEET_ROWS],
    ['tiêu đề sau 15 hàng', [...Array(15).fill(['x']), ...SHEET_ROWS.slice(2)]],
    ['file tiến độ', [['TB', 'Trạng thái'], ['1', 'Xong']]],
    ['không tiêu đề', [['a', 'b'], ['1', '2']]],
    ['rỗng', []],
    ['tiêu đề chuẩn', [N.XL_COLS.map((c) => c[1]), ['7', 'Người nộp', 'Ai Đó'], ['7', 'Thửa 1', '', '', '', '', '', '', '', '1', '2', '3']]],
  ];
  it.each(variants)('%s', (_n, rows) => {
    same(() => N.tbsFromSheet(JSON.parse(JSON.stringify(rows))), () => L.tbsFromSheet(JSON.parse(JSON.stringify(rows))));
  });
  it('xlKeyOf / xlId / normArea / csvCell / csvUnwrap', () => {
    for (const h of ['TB', 'Số TB', 'Tb số', 'Dòng', 'loại dòng', 'Họ và tên', 'MĐSD', 'Mục đích sử dụng', 'Diện tích (m2)', 'Phường/Xã', '', '???', 'Cần xem'])
      expect(N.xlKeyOf(h)).toBe(L.xlKeyOf(h));
    for (const [v, loai] of [['2.4E+11', ''], ['24190000333', ''], ['24190000333', 'CMND'], ['024.190.000-333', ''], ['1234.00', ''], ['abc', ''], ['', ''], ['24190000333', 'Căn cước']]) {
      const n1: string[] = [], b1: string[] = [], n2: string[] = [], b2: string[] = [];
      expect(N.xlId(v, loai, 'w', n1, b1)).toBe(L.xlId(v, loai, 'w', n2, b2));
      expect([n1, b1]).toEqual([n2, b2]);
    }
    for (const a of ['56,5', '1.712,6', '1.225', '1,225', '12 m²', '="99.5"', '', 'x', '1.234.567', '7.5m2', null, 12])
      expect(N.normArea(a)).toEqual(L.normArea(a));
    for (const c of ['0241', '56.5', '123456789012', '12345678901', '=SUM(A1)', '+84', '-', '@x', 'a"b', 'tab\there', '1/2/2020', '="x"'.repeat(100), '=' + 'x'.repeat(300), 42, null])
      expect(N.csvCell(c)).toBe(L.csvCell(c));
    for (const c of ['="0241"', ' ="a""b" ', '=x', 'plain', null]) expect(N.csvUnwrap(c)).toBe(L.csvUnwrap(c));
  });
});

describe('đọc file chữ (mã hóa, dấu phân cách) giống bản cũ', () => {
  const csv = toCsv(SHEET_ROWS);
  const tsv = toCsv(SHEET_ROWS, '\t');
  const semi = toCsv(SHEET_ROWS, ';');
  const bufs: [string, Uint8Array][] = [
    ['utf-8', utf8(csv)],
    ['utf-8 BOM', utf8(csv, true)],
    ['utf-16le BOM tab', utf16le(tsv)],
    ['utf-16be BOM', Uint8Array.from([0xfe, 0xff, 0, 0x41, 0, 0x2c, 0x1e, 0xa1])],
    ['chấm phẩy', utf8(semi)],
    ['windows-1258', Uint8Array.from([0x54, 0x42, 0x3b, 0xe0, 0x2c, 0xd2, 0x0d, 0x0a, 0x31, 0x3b, 0x32])],
    ['dòng đầu trống, ngoặc kép', utf8('\r\n\n a,"b,""c""\nd",e\r1,2\n"x"y,3')],
    ['xlsx đổi tên', Uint8Array.from([0x50, 0x4b, 3, 4])],
    ['xls đổi tên', Uint8Array.from([0xd0, 0xcf, 0x11])],
    ['rỗng', new Uint8Array(0)],
  ];
  it.each(bufs)('%s', async (_n, u8) => {
    same(() => N.decodeText(ab(u8)), () => L.decodeText(ab(u8)));
    const b = await L.csvRows({ arrayBuffer: async () => ab(u8) }).then(
      (ok: unknown) => ({ ok: plain(ok) }),
      (e: Error) => ({ err: e.message })
    );
    expect(run(() => N.csvRows(ab(u8)))).toEqual(b);
  });
  it('csvRows → tbsFromSheet cả chuỗi (utf-16le tab và utf-8 phẩy)', async () => {
    for (const u8 of [utf16le(tsv), utf8(csv), utf8(semi, true)]) {
      const a = N.tbsFromSheet(N.csvRows(ab(u8)));
      const b = L.tbsFromSheet(await L.csvRows({ arrayBuffer: async () => ab(u8) }));
      expect(plain(a)).toEqual(plain(b));
    }
  });
  it('utf16Tsv: cùng byte', async () => {
    const s = 'TB\tDòng\r\n1\t="0241"\t😀';
    const blob: Blob = L.utf16Tsv(s);
    expect(blob.type).toBe('text/csv');
    expect(N.utf16Tsv(s)).toEqual(new Uint8Array(await blob.arrayBuffer()));
  });
  it('isSheetFile / isXlsxFile', () => {
    for (const f of [
      { name: 'a.csv' }, { name: 'a.TSV' }, { name: 'a.txt' }, { name: 'a.json', type: 'text/csv' }, { name: 'a', type: 'text/tab-separated-values' },
      { name: 'a.xlsx' }, { name: 'a.xlsm' }, { name: 'a.xlsb' }, { name: 'a.xls' }, { name: 'a.XLSX' }, { name: 'a.pdf' },
    ]) {
      expect(N.isSheetFile(f)).toBe(L.isSheetFile(f));
      expect(N.isXlsxFile(f)).toBe(L.isXlsxFile(f));
    }
  });
});
