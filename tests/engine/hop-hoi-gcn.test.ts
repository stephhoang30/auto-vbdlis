// (11/12, người dùng: “tích hợp hết vào cho xịn hơn”, theo VBDLIS Điền Nhanh 3.5.0–3.5.5)
// 1. Hộp hỏi 🤖 không tự trả lời được lúc Tự động: chờ 3 giây, tạm hoãn TB (lý do là chữ của hộp), bấm nút phủ định, làm TB khác.
// 2. Cửa sổ “Chọn giấy chứng nhận thực hiện biến động”: đóng, bỏ riêng thửa đó, nhập tiếp các thửa khác (không hoãn cả TB).
// 3. Mọi thửa đều bị bỏ qua: tạm hoãn “Đơn không có thửa”, ghi rõ từng thửa vì sao.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync(new URL('../../src/legacy/panel.js', import.meta.url), 'utf8');
const filler = readFileSync(new URL('../../src/legacy/filler.js', import.meta.url), 'utf8');

const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[*:：?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function cut(start: string, end: string) {
  const a = panel.indexOf(start);
  const b = panel.indexOf(end, a + start.length);
  if (a < 0 || b < a) throw new Error(`không thấy ${start.trim()}`);
  return panel.slice(a, b);
}

const BD_WIN = new Function(`return ${/const BD_WIN = (\/.*\/);/.exec(panel)![1]}`)() as RegExp;
const BD_SKIP = new Function(`return ${/const BD_SKIP = (\{.*\});/.exec(panel)![1]}`)() as { re: string; btn: string[] };
const THUA_ANY_WIN = new Function(`return ${/const THUA_ANY_WIN = (\/.*\/);/.exec(panel)![1]}`)() as RegExp;
const NEG_BTNS = new Function(`return ${/const NEG_BTNS = (\[.*\]);/.exec(panel)![1]}`)() as string[];

interface Page {
  bd: boolean; // cửa sổ chọn GCN đang mở
  bdShut: boolean; // nút Đóng của cửa sổ chọn GCN có ăn không
  skipAsk: boolean; // hộp “bỏ qua bước chọn GCN?”
  thua: boolean; // cửa sổ thửa đang mở
  dlg: null | { title: string; text: string; btns: string[] }; // hộp hỏi lạ
}

function harness(o: { auto?: boolean; page?: Partial<Page>; stage?: Record<string, unknown> } = {}) {
  const page: Page = { bd: false, bdShut: true, skipAsk: false, thua: false, dlg: null, ...o.page };
  const pressed: string[] = [];
  const marks: unknown[][] = [];
  const evts: string[] = [];
  const lists: Record<string, Set<string>> = {};
  const S: Record<string, unknown> = { stage: o.stage || {}, done: {}, cvLeave: null };
  const act = async (a: string, x: Record<string, unknown> = {}) => {
    if (a === 'modalState') return page.bd ? [{ open: true, key: 'chon giay chung nhan thuc hien bien dong' }] : [];
    if (a === 'winOpen') return [{ open: page.bd }];
    if (a === 'bdRead') return [{ ok: true, rows: [{ soPhatHanh: 'AB 123', soVaoSo: 'H001', ngayVaoSo: '' }] }];
    if (a === 'closeTop') {
      if (x.win === BD_WIN.source && page.bd && page.bdShut) {
        page.bd = false;
        page.skipAsk = true;
        pressed.push('Đóng');
        return [{ ok: true, btn: 'Đóng' }];
      }
      if (x.win === THUA_ANY_WIN.source && page.thua) {
        page.thua = false;
        pressed.push('Hủy bỏ');
        return [{ ok: true, btn: 'Hủy bỏ' }];
      }
      return [{ ok: false }];
    }
    if (a === 'closeWin') return [{ ok: false, why: 'không ăn', btns: ['Chọn', 'Đóng'] }];
    if (a === 'dialogState') return page.dlg || page.skipAsk ? [{ open: true, titles: [page.dlg ? page.dlg.title : 'Thông báo'], texts: [page.dlg ? page.dlg.text : ''] }] : [];
    if (a === 'answerDialog') {
      const rules = (x.rules || []) as { re: string; btn: string[] }[];
      if (rules[0] === BD_SKIP && page.skipAsk) {
        page.skipAsk = false;
        pressed.push('Đồng ý');
        return [{ ok: true, btn: 'Đồng ý' }];
      }
      const want = rules[0] && rules[0].btn[0];
      if (page.dlg && want && page.dlg.btns.includes(want)) {
        pressed.push(want);
        page.dlg = null;
        return [{ ok: true, btn: want }];
      }
      return [{ ok: false, open: !!page.dlg }];
    }
    throw new Error('act lạ: ' + a);
  };
  const env: Record<string, unknown> = {
    S,
    act,
    AUTO: () => o.auto !== false,
    sleep: () => Promise.resolve(),
    POP_MS: 0,
    NEG_BTNS,
    BD_WIN,
    BD_SKIP,
    THUA_ANY_WIN,
    norm,
    esc: (s: string) => s,
    whoOf: () => 'Nguyễn Văn A',
    idNorm: (s: unknown) => String(s ?? '').trim(),
    stageList: (id: string, k: string) => [...(lists[`${id}|${k}`] || [])],
    setStageList: (id: string, k: string, v: string, on: boolean) => {
      const s = (lists[`${id}|${k}`] = lists[`${id}|${k}`] || new Set());
      if (on) s.add(v);
      else s.delete(v);
    },
    markStage: (...a: unknown[]) => marks.push(a),
    stageChain: Promise.resolve(),
    saveUi: () => {},
    setEvt: (h: string) => evts.push(h),
    popupText: async () => (page.dlg ? `${page.dlg.title}: ${page.dlg.text}` : ''),
    topNow: async () => (page.thua ? { key: 'them moi thua dat' } : null),
    modalKey: (x: { key: string }) => x.key,
    log: [] as unknown[],
    ask: (m: string) => Object.assign(new Error(m), { actHtml: '' }),
  };
  const body = cut('    const holdLeave = async', '    // noLearn: chỉ trả lời theo rules') + '\nreturn { holdLeave, popupLeave, noThuaLeave, bdGuard, bdWhy };';
  const lib = new Function(...Object.keys(env), body)(...Object.values(env)) as {
    holdLeave: (...a: unknown[]) => Promise<never>;
    popupLeave: (tb: unknown, what: string, pendKey: string, c: unknown) => Promise<never>;
    noThuaLeave: (tb: unknown, tls: string[], c: unknown) => Promise<never>;
    bdGuard: (tb: unknown, tk: string, pendKey: string, c: unknown) => Promise<null | { bd: boolean; how: string; text: string }>;
    bdWhy: (id: string, tl: string) => string;
  };
  return { lib, page, pressed, marks, evts, lists, S };
}

const tb = { tb: 1054 };
const cur = { wait: () => {} };

describe('hộp hỏi chưa dạy lúc Tự động', () => {
  it('tạm hoãn TB, lý do là chữ của hộp, bấm nút phủ định đầu tiên hộp có, không bấm Đồng ý', async () => {
    const h = harness({ page: { dlg: { title: 'Xác nhận', text: 'Bạn có muốn cập nhật lại thông tin chủ?', btns: ['Đồng ý', 'Hủy bỏ'] } } });
    h.S.done = { '1054|don-thua0|pending': true };
    await expect(h.lib.popupLeave(tb, 'trang hỏi “Xác nhận”', '1054|don-thua0|pending', cur)).rejects.toMatchObject({ hoanSkip: true });
    expect(h.pressed).toEqual(['Hủy bỏ']);
    expect(h.marks.length).toBe(1);
    const lyDo = (h.marks[0][3] as { lyDo: string }).lyDo;
    expect(lyDo).toContain('Hộp hỏi chưa dạy');
    expect(lyDo).toContain('Bạn có muốn cập nhật lại thông tin chủ?');
    expect(h.S.cvLeave).toMatchObject({ tb: '1054', now: 1 });
    expect((h.S.done as Record<string, unknown>)['1054|don-thua0|pending']).toBeUndefined();
  });

  it('thứ tự nút phủ định: Không trước Hủy bỏ, Hủy, Đóng, Thoát, Bỏ qua', () => {
    expect(NEG_BTNS).toEqual(['Không', 'Hủy bỏ', 'Hủy', 'Đóng', 'Thoát', 'Bỏ qua']);
    expect(NEG_BTNS).not.toContain('Đồng ý');
  });

  it('TB đã có lý do khác: nối thêm, không ghi trùng', async () => {
    const h = harness({ page: { dlg: { title: 'Thông báo', text: 'Lỗi lạ', btns: ['Đóng'] } }, stage: { '1054': { hoan: { lyDo: 'Lý do cũ' } } } });
    await expect(h.lib.popupLeave(tb, 'trang hỏi “Thông báo”', '', cur)).rejects.toMatchObject({ hoanSkip: true });
    expect((h.marks[0][3] as { lyDo: string }).lyDo).toMatch(/^Lý do cũ · Hộp hỏi chưa dạy/);
  });

  it('được gọi ở vòng lưu đơn, vòng lưu thửa tiếp nhận, chờ hộp hỏi, rời TB tạm hoãn', () => {
    const don = cut('        let popAt = 0;', '        // đã vào đơn chưa');
    expect(don).toContain('if (d && fromAuto && AUTO()) {');
    expect(don).toContain('else if (Date.now() - popAt >= POP_MS) await popupLeave(tb, `trang hỏi “${d.titles[0]}”`, autoSaved && !tonTai ? \'\' : pendKey, cur);');
    expect(don).toContain('Date.now() - tAct > 8000 * slowK() + POP_MS');
    expect(don).not.toContain('30000 * slowK()');
    const tn = cut('        let popAtT = 0;', '        // chờ bảng cập nhật');
    expect(tn).toContain('if (dT && fromAuto && AUTO()) {');
    expect(tn).toContain('Date.now() - tActT > 8000 * slowK() + POP_MS');
    expect(tn).not.toContain('30000 * slowK()');
    const wd = cut('    const waitDialogs = async (c) => {', '    const waitLateWin = async');
    expect(wd).toContain("if (fromAuto && AUTO() && tb && Date.now() - t0 >= POP_MS) await popupLeave(tb, `trang hỏi “${d.titles[0]}”`, '', c);");
    const cv = cut('      let negN = 0;', '        let tp = await topNow();');
    expect(cv).toContain('await sleep(POP_MS);');
    expect(cv).toContain('for (const btn of NEG_BTNS) {');
  });
});

describe('cửa sổ chọn GCN biến động: bỏ riêng thửa, làm tiếp', () => {
  it('không có cửa sổ → null, không làm gì', async () => {
    const h = harness();
    expect(await h.lib.bdGuard(tb, '119|139', '', cur)).toBeNull();
    expect(h.pressed).toEqual([]);
  });

  it('trong cửa sổ thửa: Đóng, Đồng ý bỏ qua bước chọn GCN, đóng cửa sổ thửa không lưu; ghi thửa biến động + bỏ qua; KHÔNG tạm hoãn TB', async () => {
    const h = harness({ page: { bd: true, thua: true } });
    const r = await h.lib.bdGuard(tb, '119|139', '1054|thua0|pending', cur);
    expect(r).toMatchObject({ bd: true, closed: true });
    expect(h.pressed).toEqual(['Đóng', 'Đồng ý', 'Hủy bỏ']);
    expect(h.pressed).not.toContain('Chọn');
    expect(h.marks).toEqual([]);
    expect(h.S.cvLeave).toBeNull();
    expect([...h.lists['1054|bienDong']]).toEqual(['119|139']);
    expect([...h.lists['1054|boQua']]).toEqual(['119|139']);
    expect(h.lib.bdWhy('1054', '139/119')).toBe('đã có GCN (số phát hành AB 123, số vào sổ H001)');
  });

  it('lúc vào hồ sơ (không biết thửa): đóng rồi làm tiếp, không ghi danh sách', async () => {
    const h = harness({ page: { bd: true } });
    const r = await h.lib.bdGuard(tb, '', '', cur);
    expect(r).toMatchObject({ bd: true });
    expect(h.marks).toEqual([]);
    expect(h.lists['1054|boQua']).toBeUndefined();
  });

  it('không đóng được, 🤖: tạm hoãn TB, lý do thửa biến động (không tự làm lại)', async () => {
    const h = harness({ page: { bd: true, bdShut: false, thua: true } });
    await expect(h.lib.bdGuard(tb, '119|139', '', cur)).rejects.toMatchObject({ hoanSkip: true });
    const lyDo = (h.marks[0][3] as { lyDo: string }).lyDo;
    expect(lyDo).toBe('Thửa biến động (tờ 119 thửa 139): cửa sổ chọn GCN không đóng được');
    const re = new Function(`return ${/const HOAN_KHONG_LAI = (\/.*\/);/.exec(panel)![1]}`)() as RegExp;
    expect(re.test(norm(lyDo))).toBe(true);
  });

  it('không đóng được, bạn tự chạy: hỏi bạn, không tạm hoãn', async () => {
    const h = harness({ auto: false, page: { bd: true, bdShut: false } });
    await expect(h.lib.bdGuard(tb, '119|139', '', cur)).rejects.toThrow(/bạn bấm “Đóng” giúp/);
    expect(h.marks).toEqual([]);
  });

  it('vòng lưu thửa coi cửa sổ GCN như thửa bị trang từ chối: bỏ qua thửa đó, làm tiếp thửa sau', () => {
    const don = cut('        let popAt = 0;', '        // đã vào đơn chưa');
    expect(don).toMatch(/const bdx = await bdGuard\(tb, it\.tk, pendKey, cur\);[^\n]*\n\s+if \(bdx\) \{\n\s+tonTai = bdx;/);
    const tn = cut('        let popAtT = 0;', '        // chờ bảng cập nhật');
    expect(tn).toMatch(/const bdx = await bdGuard\(tb, thuaKey\(t\), pendKey, cur\);[^\n]*\n\s+if \(bdx\) \{\n\s+tonTaiT = bdx;/);
  });

  it('bộ điền có cách đóng dự phòng, không bấm Chọn / Lưu / Đồng ý', () => {
    expect(filler).toContain("case 'closeWin': {");
    expect(filler).toContain("case 'winOpen': {");
    expect(filler).toContain('const BAD = /^(chon|luu|dong y|xac nhan|ghi|cap nhat|them|thuc hien|ok)$/;');
  });
});

describe('mọi thửa đều bị bỏ qua', () => {
  it('lý do ghi từng thửa vì sao, không kèm chữ trang', async () => {
    const h = harness();
    h.lists['1054|bienDong'] = new Set(['119|139']);
    h.lists['1054|tonTai'] = new Set(['12|6']);
    await expect(h.lib.noThuaLeave(tb, ['139/119', '6/12', '7/12'], cur)).rejects.toMatchObject({ hoanSkip: true });
    expect((h.marks[0][3] as { lyDo: string }).lyDo).toBe('Đơn không có thửa: tờ 119 thửa 139 đã có GCN, tờ 12 thửa 6 đã tồn tại trên VBDLIS, tờ 12 thửa 7 VBDLIS không nhận');
  });

  it('tiếp nhận: không thêm được thửa nào → 🤖 tạm hoãn TB trước khi hỏi bạn', () => {
    const f = cut('        if (!rowsB.some((r) => usableNow.some((t) => sameThua(r, t)))) {', "      // 5. Người nộp hồ sơ");
    const hold = f.indexOf('await noThuaLeave(tb, tls, cur);');
    const ask = f.indexOf('throw ask(');
    expect(hold).toBeGreaterThan(0);
    expect(ask).toBeGreaterThan(hold);
  });
});

describe('Tự Kết ISO bật sẵn', () => {
  it('chưa chọn gì thì bật; bạn đã tắt thì vẫn tắt', () => {
    const m = /const isoAuto = \(\) => AUTO\(\) && (S\.opts\.tuISO [!=]== \w+);/.exec(panel)!;
    const isOn = (tuISO: unknown) => new Function('S', `return ${m[1]};`)({ opts: { tuISO } }) as boolean;
    expect(isOn(undefined)).toBe(true);
    expect(isOn(true)).toBe(true);
    expect(isOn(false)).toBe(false);
    expect(panel).not.toContain('tuISO === true');
  });
  it('bật ở bảng bên (ghi thẳng kho) cũng mở lại TB đang chờ Kết ISO', () => {
    expect(panel).toContain('if (!isoWas && S.opts.tuISO !== false) liftIsoWait();');
    expect(panel).toContain("if (e.target.checked) liftIsoWait();");
  });
});
