// So gộp / thay / xóa / nạp file và xuất CSV với mã bản cũ (kho chrome.storage giả)
import { describe, expect, it } from 'vitest';
import { BASE, XL, buildLegacy, fakeDate } from './legacy';
import { NOW, SHEET_ROWS, jsonData, memStore, toCsv, utf16le, utf8 } from './fixtures';
import * as N from '../../src/data';

const DEFS: (string | [string, number])[] = [
  'XA_DEF', 'isNP', 'XD', ...BASE, ...XL, 'pad2', 'stamp', 'utf16Tsv', 'dupMap', 'chuGaps', 'thuaMdsd', 'isDatO', 'npVyDefault', 'thuaNguonGoc', 'thuaThoiHan', 'thuaErrors',
  'xlChecks', 'dataSheetRows', 'exportDataCsv', 'explainJsonError', 'parseJsonLoose', 'parseData', 'npData', 'tbsFromSheet', 'decodeText', 'parseDelimited',
  'isSheetFile', 'isXlsxFile', 'XLSX_NO', 'csvRows', 'clearDone', 'setPtr', 'removeTbs', 'applyItems', 'importFiles',
];

function legacy(init: Record<string, unknown>, S: any) {
  const store = memStore(init);
  const saved: { name?: string; blob?: Blob } = {};
  const L = buildLegacy(
    DEFS,
    `let CCCD_THAY = cccd; const deletedTbs = new Set(); const dirtyTbs = new Set();
     const saveUi = () => {}; const render = () => {}; const setResult = () => {};
     const saveFile = (name, blob) => { saved.name = name; saved.blob = blob; return name; };
     const readSheetRows = async () => { throw new Error('xlsx không thử ở đây'); };`,
    { store, S, saved, cccd: ['024085000222'], Date: fakeDate(NOW) },
    ['applyItems', 'removeTbs', 'importFiles', 'xlChecks', 'dataSheetRows', 'exportDataCsv']
  );
  return { L, store, saved };
}

const stored = () => N.npData(N.parseData(JSON.stringify(jsonData())).slice().sort(N.byTb));
const DONE = { '101|bn': true, '101|chu0': true, '101|pending': true, '102|thua1': true, '103|x': 1, '1010|bn': true };
const S0 = () => ({ data: stored(), done: { ...DONE }, cur: '102', recv: '103', curBy: 'auto', stage: {} as any });
const INIT = () => ({ tbData: stored(), tbDeleted: { '104': 5, '999': 1, '105': 2 } });

describe('applyItems giống bản cũ', () => {
  const edits = () => {
    const d = jsonData();
    d[0].thua[0].dienTich = '57';
    return [d[0], { tb: 105, chu: [{ hoTen: 'Mới Thử' }], thua: [{ soTo: '1', soThua: '2', dienTich: '3,5' }] }, d[3]];
  };
  for (const replace of [false, true])
    it(replace ? 'thay toàn bộ' : 'gộp', async () => {
      const S = S0();
      const { L, store } = legacy(INIT(), S);
      const items = N.parseData(JSON.stringify(edits()));
      const r1 = await L.applyItems(N.parseData(JSON.stringify(edits())), replace);
      const r2 = N.applyItems({ ...INIT(), tbDone: { ...DONE } }, items, replace, NOW);
      expect({ text: r2.text, bad: r2.bad }).toEqual(r1);
      expect(r2.tbData).toEqual(store.mem.tbData);
      expect(r2.tbDeleted).toEqual(store.mem.tbDeleted);
      expect(r2.tbDone).toEqual(S.done);
      expect([r2.tbCur, r2.tbRecv, r2.tbCurBy]).toEqual([S.cur, S.recv, S.curBy]);
      expect(r2.summary).toEqual(replace ? { added: ['105'], updated: ['101'], kept: ['104'], removed: ['102', '103'] } : { added: ['105'], updated: ['101'], kept: ['104'], removed: [] });
    });
  it('items rỗng → lỗi như bản cũ', async () => {
    const { L } = legacy(INIT(), S0());
    const e1 = await L.applyItems(N.parseData('[]'), false).catch((e: Error) => e.message);
    expect(() => N.applyItems(INIT(), N.parseData('[]'), false)).toThrow(e1);
  });
});

describe('removeTbs giống bản cũ', () => {
  const cases: [string, string[] | null, Partial<ReturnType<typeof S0>>][] = [
    ['một TB đang hiện', ['102'], {}],
    ['TB tiếp nhận', ['103'], { cur: '103', curBy: '' }],
    ['TB cuối', ['104'], { cur: '104', recv: '104', curBy: '' }],
    ['tất cả', null, {}],
    ['TB không có', ['999'], {}],
  ];
  it.each(cases)('%s', async (_n, ids, over) => {
    const S = { ...S0(), ...over };
    const st = { ...INIT(), tbDone: { ...DONE }, tbCur: S.cur, tbRecv: S.recv, tbCurBy: S.curBy };
    const { L, store } = legacy(INIT(), S);
    await L.removeTbs(ids);
    const r = N.removeTbs(st, ids, NOW);
    expect(r.tbData).toEqual(store.mem.tbData);
    expect(r.tbDeleted).toEqual(store.mem.tbDeleted);
    expect(r.tbDone).toEqual(S.done);
    expect([r.tbCur, r.tbRecv, r.tbCurBy]).toEqual([S.cur, S.recv, S.curBy]);
  });
});

describe('importFiles giống bản cũ', () => {
  const exported = () => {
    const { rows } = N.dataSheetRows(stored(), stored(), []);
    return N.dataCsvText(rows);
  };
  const sets: [string, () => File[]][] = [
    ['csv utf-16 + json + file lỗi', () => [
      new File([utf16le(toCsv(SHEET_ROWS, '\t'))], 'du-lieu.csv', { type: 'text/csv' }),
      new File([JSON.stringify([{ tb: 201, ghiChu: 'từ json' }, { tb: 301, thua: [{ dienTich: '1,25' }] }])], 'them.json'),
      new File(['x'], 'cu.xls'),
      new File(['{bad'], 'hong.json'),
      new File(['%PDF'], 'scan.pdf'),
      new File([utf8('a,b\n1,2')], 'khong-tieu-de.csv'),
      new File([utf8('TB,Dòng\n')], 'trong.csv'),
    ]],
    ['xuất ra rồi nạp lại y nguyên', () => [new File([utf16le(exported())], 'du-lieu-tb.csv')]],
    ['CSV sửa số biên nhận + bỏ hàng thửa', () => {
      const t = exported().replace('KH2959.07444.12.34', 'KH2959.07444.12.99').split('\r\n').filter((l) => !/^="?103"?\tThửa/.test(l) && !l.startsWith('103\tThửa')).join('\r\n');
      return [new File([utf16le(t)], 'sua.csv')];
    }],
    ['không file dữ liệu', () => [new File(['x'], 'a.pdf')]],
    ['mọi file đều lỗi', () => [new File(['{'], 'a.json'), new File(['x'], 'b.xls')]],
  ];
  it.each(sets)('%s', async (_n, mk) => {
    const S = S0();
    S.stage = { '101': { tn: 1 }, '103': { don: 2 } };
    const { L, store } = legacy(INIT(), S);
    const r1 = await L.importFiles(mk());
    const r2 = await N.importFiles(mk(), { ...INIT(), tbDone: { ...DONE }, tbStage: S.stage }, NOW);
    expect({ text: r2.text, bad: r2.bad }).toEqual(r1);
    if (r2.write) {
      expect(r2.write.tbData).toEqual(store.mem.tbData);
      expect(r2.write.tbDeleted).toEqual(store.mem.tbDeleted);
      expect(r2.write.tbDone).toEqual(S.done);
    } else expect(store.mem.tbData).toEqual(stored());
  });
});

describe('xuất CSV dữ liệu TB giống bản cũ', () => {
  it('xlChecks / dataSheetRows / exportDataCsv', async () => {
    const data = stored();
    data.push({ tb: '110', soBienNhan: 'KH 2959.07444.12.34', chu: [{ hoTen: 'A', soGiayTo: '024190000999', namSinh: '1985', gioiTinh: 'Nữ', diaChi: 'x' }], thua: [{ soTo: '12', soThua: '34', dienTich: '5', mdsd: 'ONT', diaChi: 'y' }] });
    const S = { ...S0(), data };
    const { L, saved } = legacy(INIT(), S);
    for (const x of data) expect(N.xlChecks(x, data, ['024085000222'])).toEqual(L.xlChecks(x));
    expect(N.dataSheetRows(data, data, ['024085000222'])).toEqual(L.dataSheetRows(data));
    expect(N.dataSheetRows([data[1]], data, ['024085000222'])).toEqual(L.dataSheetRows([data[1]]));
    const r1 = L.exportDataCsv();
    const r2 = N.exportDataCsv(data, ['024085000222'], new (fakeDate(NOW))());
    expect({ name: r2.name, n: r2.n, warn: r2.warn }).toEqual(r1);
    expect(r2.bytes).toEqual(new Uint8Array(await saved.blob.arrayBuffer()));
    expect(saved.blob.type).toBe('text/csv');
    // đọc lại file vừa xuất → cùng TB (vòng tròn)
    const back = N.tbsFromSheet(N.csvRows(r2.bytes));
    expect(back.map((x) => x.tb)).toEqual(data.map((x) => x.tb));
  });
});
