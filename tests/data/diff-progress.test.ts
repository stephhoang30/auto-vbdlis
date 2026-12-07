// So tiến độ (mức hiện, bảng tiến độ, sao lưu / nạp, nạp trạng thái từ Excel) với mã bản cũ
import { describe, expect, it } from 'vitest';
import { buildLegacy, fakeDate } from './legacy';
import { NOW, jsonData, memStore } from './fixtures';
import * as N from '../../src/data';

const H = 3600e3;
const data = () => {
  const d = N.npData(N.parseData(JSON.stringify(jsonData())).slice());
  for (const id of ['105', '106', '107', '108', '109', '110']) d.push({ tb: id, chu: [{ hoTen: 'Chủ ' + id }], thua: [{ soTo: '1', soThua: id }] });
  return d.sort(N.byTb);
};
const stage = (): Record<string, any> => ({
  '101': { tn: NOW - 9 * H, tnBy: 'auto', don: NOW - 8 * H, lech: 2, boQua: ['12|35'], fwd: { k: 'ld', at: NOW - H } },
  '102': { tnClick: NOW - 5 * H, htClick: NOW - 4 * H, daDung: NOW - 3 * H, cv: NOW - 2 * H },
  '103': { tn: NOW - 30 * H, xong: NOW - 2 * H, xongBy: 'ds', ldUnk: 1, sot: { at: NOW - H, dup: 2 }, chkN: 3, chk: NOW },
  '104': { hoan: { at: NOW - H, lyDo: '' } },
  '105': { tn: 1, ld: NOW - H, ldBy: 'suy', trk: NOW - 1, fwd: { k: 'trk', at: NOW, bad: 1 } },
  '106': { sot: { at: NOW - H, lai: 1 } },
  '107': { sot: { at: NOW - H }, tn: 5 },
  '108': { fwd: { k: 'ld', at: NOW, tt: 1 }, kq: NOW - 3 * H },
  '109': { xong: NOW, hoan: { at: NOW - H, lyDo: 'chờ giấy' }, sot: { at: 1, khac: 1 } },
  '999': { tn: 1 },
});

function legacy(S: any, init: Record<string, unknown> = {}) {
  const store = memStore(init);
  const saved: { name?: string; blob?: Blob } = {};
  const L = buildLegacy(
    [
      'norm', 'idNorm', 'dupMap', 'dupText', 'pad2', 'fmtTime', 'fmtIso', 'stageOf', 'STAGE_ICON', 'STAGE_TEXT', 'showStage', 'FWD_LONG', 'traPhase', 'whoOf',
      'progressInfo', 'progressTsv', 'stageFromText', 'winKey', 'PII_LAB', 'TAI_KHOAN', 'tplForBackup', 'stamp', 'PANEL_VERSION', 'backupStage', 'restoreStage',
      ['stageLatest', 4], ['excelPlan', 4],
    ],
    `const saveFile = (name, blob) => { saved.name = name; saved.blob = blob; return name; };
     const safeSet = () => {}; const renderTop = () => {};
     const tplRestore = async () => ({ tplAdd: 0, tplKeep: 0 });`,
    { S, store, saved, Date: fakeDate(NOW) },
    ['stageOf', 'showStage', 'progressInfo', 'progressTsv', 'stageFromText', 'tplForBackup', 'backupStage', 'restoreStage', 'stageLatest', 'excelPlan']
  );
  return { L, store, saved };
}

describe('mức tiến độ + bảng tiến độ giống bản cũ', () => {
  it('stageOf / showStage / progressInfo / progressTsv', () => {
    const S = { data: data(), stage: stage() };
    const { L } = legacy(S);
    for (const x of [...S.data, { tb: 'không có' }, null]) {
      expect(N.stageOf(x, S.stage)).toBe(L.stageOf(x));
      expect(N.showStage(x, S.stage)).toBe(L.showStage(x));
    }
    for (const x of S.data) expect(N.progressInfo(x, S.data, S.stage)).toEqual(L.progressInfo(x));
    expect(N.progressTsv(S.data, S.stage)).toBe(L.progressTsv());
    const rows = N.progressRows(S.data, S.stage);
    expect(rows[0]).toEqual(['TB', 'Trạng thái', 'Người nộp', 'Số thửa', 'Tiếp nhận lúc', 'Nhập đơn xong lúc', 'Chuyển lãnh đạo lúc', 'Xong lúc', 'Cần xem']);
    expect(rows.length).toBe(S.data.length + 1);
  });
  it('stageFromText', () => {
    const { L } = legacy({ data: [], stage: {} });
    for (const v of ['', '  ', '﻿○ Chưa xong', '◐ Đã nhập nhưng chưa xong', '✓ Xong', '✔', '⏸ Tạm hoãn', 'Chưa xong', 'Ch?a xong', 'Đã tiếp nhận', 'Đã nhập', 'nhập nhưng chưa xong', 'Chuyển lãnh đạo', 'Hoàn thành', 'Tạm hoãn', 'hoãn', 'xong', 'Đã xong', 'x', 'X', 'xong rồi', 'abc', null, 5])
      expect(N.stageFromText(v)).toBe(L.stageFromText(v));
  });
});

describe('nạp trạng thái từ bảng Excel giống bản cũ (excelPlan)', () => {
  const rows = [
    ['Bảng tiến độ'],
    ['Số TB', 'Người nộp', 'Tình trạng', 'Cần xem'],
    ['101.0', 'x', '✓ Xong', ''],
    ['102', '', 'Tạm hoãn', 'tạm hoãn: chờ giấy; trùng thửa'],
    ['103', '', '○ Chưa xong', ''],
    ['104', '', '⏸', 'tạm hoãn: không ghi lý do'],
    ['105', '', '', ''],
    ['106', '', 'lung tung', ''],
    ['107', '', 'Ch?a xong', ''],
    ['﻿108', '', 'Đã nhập', ''],
    ['777', '', 'Xong', ''],
    ['', '', 'Xong', ''],
    ['110', '', 'x'],
  ];
  for (const fileAt of [0, NOW - 2 * H, NOW + H])
    it(`fileAt=${fileAt}`, () => {
      const S = { data: data(), stage: stage() };
      const { L } = legacy(S);
      expect(N.parseProgressSheet(rows, S.data, S.stage, fileAt, 'f.csv')).toEqual(L.excelPlan(rows, 'f.csv', fileAt));
    });
  it('không có tiêu đề → lỗi như bản cũ', () => {
    const S = { data: data(), stage: stage() };
    const { L } = legacy(S);
    let msg = '';
    try {
      L.excelPlan([['TB', 'Dòng']], 'a', 0);
    } catch (e) {
      msg = e.message;
    }
    expect(() => N.parseProgressSheet([['TB', 'Dòng']], S.data, S.stage)).toThrow(msg);
    for (const s of Object.values(stage())) expect(N.stageLatest(s)).toBe(L.stageLatest(s));
    expect(N.stageLatest(undefined)).toBe(L.stageLatest(undefined));
  });
});

describe('sao lưu / nạp tiến độ giống bản cũ', () => {
  const tpl = () => ({
    'w:cua so chu': {
      key: 'w:cua so chu', name: 'Cửa sổ Trần Văn Thử', scope: 'modal', titleKey: 'cua so chu',
      items: [
        { label: 'Họ tên', on: true, src: 'fix', val: 'Ai Đó' },
        { label: 'Ghi chú', on: true, src: 'fix', val: 'ok', key: 'gc', loc: { a: 1 } },
        { label: 'Tài khoản', on: true, src: 'fix', val: 'bgi.thu_vy' },
        { label: 'Trần Văn Thử', on: false },
        { label: 'Số', on: true, src: 'tb', val: '123456789012', key: 'so' },
      ],
      btns: [{ on: true, text: 'Lưu', ord: 1, lock: 'link' }, { on: false, text: 'x' }, { on: true, text: '123456789012' }, { on: true, text: 'Gửi', tip: 'cho Lê Thị Mẫu' }],
      at: 5,
    },
    'd:hop 024190000111': { key: 'd:hop 024190000111', items: [], titleKey: 'hop' },
    'w:ho so kh 2959.07444.1.2': { key: 'w:ho so kh 2959.07444.1.2', scope: 'modal', titleKey: 'ho so kh 2959.07444.1.2', items: [] },
    chu: { key: 'chu', scope: 'page', name: 'tài khoản nv.abc', items: [{ label: 'Số giấy tờ', on: true, src: 'fix', val: 'x' }] },
    hong: { items: 'no' },
  });
  it('buildBackup = backupStage', async () => {
    const S = { data: data(), stage: stage(), tpl: tpl(), opts: { ctCV: 'nv.abc' } as any };
    const { L, saved } = legacy(S);
    const name = L.backupStage();
    const r = N.buildBackup({ stage: S.stage, tpl: tpl() as any, data: S.data, opts: S.opts }, new (fakeDate(NOW))());
    expect(r.name).toBe(name);
    expect(r.text).toBe(await saved.blob.text());
    expect(saved.blob.type).toBe('application/json');
    expect({ n: Object.keys(r.obj.mauTruong).length, dropped: r.dropped, droppedTpl: r.droppedTpl }).toEqual((S as any).bakTpl);
  });
  const latest = () => ({
    '101': { tn: 10, tnBy: 'auto', hoan: { at: 5 } },
    '102': { tn: 1, sot: { at: 100 }, kq: 150 },
    '103': { tn: 1, dsNo: 200, nhap: ['1|2'] },
    '104': { xong: 50, xongBy: 'tay' },
    '105': { tn: 1, fwd: { k: 'ld', at: 3 } },
  });
  const inc = {
    '101': { don: 20, xong: 30, xongBy: 'auto' },
    '102': { xong: 90, tra: 80, kq: 90, trk: 120, trkBy: 'auto', kd: 300 },
    '103': { xong: 300, tra: 300, nhap: ['1|2', '3|4'] },
    '104': { hoan: { at: 60, lyDo: 'x' } },
    '105': { ld: 4, ldBy: 'auto' },
    '106': { tn: 7 },
    '107': null,
    '108': 'x',
  };
  const files: [string, string][] = [
    ['hợp lệ', JSON.stringify({ loai: 'vbdlis-ln-tien-do', luc: '2026-12-01T00:00:00.000Z', tienDo: inc, mauTruong: {} })],
    ['loại khác', JSON.stringify({ loai: 'khac', tienDo: inc })],
    ['không có tienDo', JSON.stringify({ loai: 'vbdlis-ln-tien-do' })],
    ['JSON hỏng', '{oops'],
  ];
  it.each(files)('parseBackup + mergeStage = restoreStage: %s', async (_n, text) => {
    const S = { data: data(), stage: {} };
    const { L, store } = legacy(S, { tbStage: latest() });
    const r1 = await L.restoreStage({ text: async () => text }).then(
      (r: any) => ({ ok: { add: r.add, upd: r.upd, luc: r.luc } }),
      (e: Error) => ({ err: e.message })
    );
    let r2: any;
    try {
      const b = N.parseBackup(text);
      const m = N.mergeStage(latest(), b.tienDo);
      r2 = { ok: { add: m.add, upd: m.upd, luc: b.luc } };
      expect(m.stage).toEqual(store.mem.tbStage);
    } catch (e) {
      r2 = { err: e.message };
    }
    expect(r2).toEqual(r1);
  });
  it('mergeTplRestore: chỉ thêm mẫu chưa có, mẫu đã xóa sau lúc sao lưu không sống lại', () => {
    const r = N.mergeTplRestore(
      { chu: { key: 'chu', items: [] } },
      { thua: 10 },
      { chu: { key: 'chu', items: [] }, thua: { key: 'thua', items: [], at: 5 }, 'w:a': { key: 'w:a', items: [] }, lạ: { key: 'lạ', items: [] }, 'w:b': { key: 'sai', items: [] } }
    );
    expect(r.tplAdd).toBe(1);
    expect(r.tplKeep).toBe(1);
    expect(Object.keys(r.tpl).sort()).toEqual(['chu', 'w:a']);
    expect(r.tpl['w:a'].btns).toEqual([]);
  });
});
