// So hàng chờ file quét (nhận file, khớp hồ sơ, chọn file) với mã bản cũ
import { describe, expect, it } from 'vitest';
import { buildLegacy, fakeDate } from './legacy';
import { NOW, jsonData, memStore } from './fixtures';
import * as N from '../../src/data';
import type { ScanQEntry } from '../../src/shared/types';

const data = () => {
  const d: any[] = N.npData(N.parseData(JSON.stringify(jsonData())).slice());
  d.push({ tb: '120', soBienNhan: 'KH 2959.07444.40.1', thua: [{ soTo: '40', soThua: '1' }, { soTo: '40', soThua: '2' }] });
  d.push({ tb: '121', thua: [] });
  return d.sort(N.byTb);
};
const seq = () => {
  let i = 0;
  return () => (++i * 0.0123456789) % 1;
};
class FR {
  result = '';
  error: unknown = null;
  onload: () => void;
  onerror: () => void;
  readAsDataURL(f: Blob) {
    f.arrayBuffer().then(
      (b) => {
        this.result = 'data:' + (f.type || '') + ';base64,' + Buffer.from(b).toString('base64');
        this.onload();
      },
      (e) => {
        this.error = e;
        this.onerror();
      }
    );
  }
}

function legacy(S: any, init: Record<string, unknown>) {
  const store = memStore(init);
  const out = { html: '' };
  const rnd = seq();
  const M = Object.create(Math, { random: { value: rnd } });
  const L = buildLegacy(
    ['norm', 'idNorm', 'isNP', 'uniq', 'sameSet', 'khPairs', 'thuaKey', 'tbPairs', 'esc', 'isScanFile', 'SCAN_KIND', 'scanKindOf', 'SCANF', 'loadScanQ', 'editScanQ', 'readB64', 'newScanId', 'SHORT83', 'LONG_PATH', 'fileGone', 'queueScanFiles', 'hasScanFor', 'scanPick', 'scanGroups'],
    `const setStatus = () => {}; const setResult = (h) => { out.html = h; }; const renderScanQ = () => {};
     const friendly = (e) => String(e && e.message || e); let scanQChain = Promise.resolve();`,
    { S, store, out, Date: fakeDate(NOW), Math: M, navigator: {}, FileReader: FR },
    ['queueScanFiles', 'scanKindOf', 'khPairs', 'tbPairs', 'scanPick', 'hasScanFor', 'scanGroups', 'isScanFile']
  );
  return { L, store, out };
}

const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const pdf = (name: string, path = '', body = 'PDF-' + name, type = 'application/pdf') => {
  const f: any = new File([body], name, { type });
  if (path) f.__path = path;
  return f;
};

describe('nhận file quét vào hàng chờ giống bản cũ (queueScanFiles)', () => {
  const Q0: ScanQEntry[] = [
    { id: 'fold1aaaaa', name: 'kh 2959.07444.12.34.ddk.pdf', size: 31, type: 'application/pdf', kind: 'don', pairs: ['12|34'], at: 1 },
    { id: 'fold2bbbbb', name: 'KH2959.07444.12.34.TBXN.pdf', size: 1, type: 'application/pdf', kind: 'tbxn', pairs: ['12|34'], at: 2 },
    { id: 'hong', name: 'x' } as any,
  ];
  const files = () => [
    pdf('KH 2959.07444.12.34.DDK.pdf', '', 'x'.repeat(31)),
    pdf('KH2959.07444.12.34.TBXN.pdf'),
    pdf('DDK.pdf', 'Goc/TB 101/DDK.pdf'),
    pdf('KH 2959.07444.12.99.TBXN.pdf', 'Goc/TB 101/KH 2959.07444.12.99.TBXN.pdf'),
    pdf('KH 2959.07444.40.1-40.2.DDK.pdf', 'Ho so/TB 0120 abc/sub/KH 2959.07444.40.1-40.2.DDK.pdf'),
    pdf('KH 2959.07444.7.7.TBXN.pdf', 'TB 555/KH 2959.07444.7.7.TBXN.pdf'),
    pdf('TBXN.pdf', 'TB 555/TBXN.pdf'),
    pdf('DDK.pdf', 'TB 121/DDK.pdf'),
    pdf('KH2959~1.PDF', 'A/KH2959~1.PDF'),
    pdf('random.pdf'),
    pdf('Thong bao xac nhan.pdf'),
    pdf('KH2959.07444.9.10.DDK.jpg', 'X\\TB 104\\KH2959.07444.9.10.DDK.jpg', 'img', 'image/jpeg'),
    { name: 'KH 2959.07444.1.1.DDK.pdf', size: 90 * 1024 * 1024, type: 'application/pdf' },
    pdf('KH 2959.07444.12.34.DDK.pdf', '', 'khác dung lượng'),
  ];
  it('cùng hàng chờ, cùng nội dung lưu, cùng câu báo', async () => {
    const S: any = { data: data(), scanQ: [], running: false, busy: false };
    const init = { scanQ: Q0, 'scanF:fold1aaaaa': { t: 'application/pdf', b: 'AA==' }, 'scanF:fold2bbbbb': { t: 'x', b: 'AA==' } };
    const { L, store, out } = legacy(S, init);
    await L.queueScanFiles(files());

    // bản mới: các bước thuần + kho giả
    const mem: Record<string, any> = JSON.parse(JSON.stringify(init));
    const rnd = seq();
    const { good, bad, byTbDir } = N.intakeScanFiles(files() as any[], data());
    const q0 = N.validScanQ(mem.scanQ);
    const entries: ScanQEntry[] = [];
    let same = 0;
    for (const a of good) {
      if (N.isQueued(q0, a.f.name, a.pairs, a.f.size)) {
        same++;
        continue;
      }
      const id = N.newScanId(NOW, rnd());
      mem[N.SCANF + id] = N.scanFileValue(a.f.type, N.bytesToB64(new Uint8Array(await a.f.arrayBuffer())));
      entries.push(N.queueEntryFor(a, a.f, id, NOW));
    }
    const m = N.mergeScanQ(q0, entries);
    mem.scanQ = m.queue;
    for (const id of m.dropIds) delete mem[N.SCANF + id];

    expect(mem).toEqual(store.mem);
    const badOld = [...out.html.matchAll(/<div class="ln bad">&nbsp;&nbsp;• (.*?)<\/div>/g)].map((x) => unesc(x[1]));
    expect(bad).toEqual(badOld);
    const warnOld = [...out.html.matchAll(/<div class="ln warn">⚠ (.*?)<\/div>/g)].map((x) => unesc(x[1]));
    expect(N.scanDirNotes(byTbDir)).toEqual(warnOld);
    expect(out.html).toContain(`✓ Đã thêm ${m.added} file${m.replaced ? ` (thay ${m.replaced} file cùng tên)` : ''}`);
    expect(out.html).toContain(`• ${same + m.same} file đã có sẵn`);
    expect(out.html).toContain(`Hàng chờ có ${m.queue.length} file (${N.scanGroups(m.queue, data()).length} hồ sơ)`);
  });
});

describe('khớp tên / chọn file giống bản cũ', () => {
  it('scanKindOf / khPairs / isScanFile / tbPairs', () => {
    const { L } = legacy({ data: [], scanQ: [] }, {});
    for (const s of ['KH 2959.07777.254.13.DDK.pdf', 'kh2959.07444.01.002-3.4-.TBXN.pdf', 'Đơn đăng ký.pdf', 'thông báo xác nhận', 'xddk.pdf', 'KH 2959.0777.1.2', 'KH 2959.07777.1.2.3-4', '', null])
      expect([N.scanKindOf(s), N.khPairs(s)]).toEqual([L.scanKindOf(s), L.khPairs(s)]);
    for (const f of [{ name: 'a.PDF' }, { name: 'a.jpeg' }, { name: 'a.tif' }, { name: 'a', type: 'image/png' }, { name: 'a.doc' }, { name: 'a', type: 'application/pdf' }])
      expect(N.isScanFile(f)).toBe(L.isScanFile(f));
    for (const x of data()) expect(N.tbPairs(x)).toEqual(L.tbPairs(x));
  });
  it('scanPick / hasScanFor / scanGroups (đúng bộ, tên dài bị chia, xung đột, một phần)', () => {
    const e = (id: string, kind: 'don' | 'tbxn', pairs: string[], size: number, at = 0, name = id + '.' + (kind === 'don' ? 'DDK' : 'TBXN') + '.pdf'): ScanQEntry => ({ id, name, size, type: 'application/pdf', kind, pairs, at });
    const q = [
      e('a1', 'don', ['1|1', '1|2'], 10, 1), e('a2', 'don', ['1|1', '1|2'], 10, 5), e('a3', 'tbxn', ['1|1', '1|2'], 7, 1), e('a4', 'tbxn', ['1|2', '1|1'], 8, 2),
      e('b1', 'don', ['2|1'], 3), e('b2', 'don', ['2|2', '2|3'], 3), e('b3', 'don', ['2|2'], 3), e('b4', 'tbxn', ['2|1', '2|2', '2|3'], 4), e('b5', 'don', ['2|3'], 9),
      e('c1', 'tbxn', ['3|1'], 1), e('c2', 'don', ['9|9'], 1, 0, 'la.DDK.pdf'),
    ];
    const { L } = legacy({ data: [], scanQ: q }, {});
    for (const pairs of [['1|1', '1|2'], ['2|1', '2|2', '2|3'], ['3|1', '3|2'], ['9|9'], [], ['2|2', '2|3']]) {
      expect(N.scanPick(pairs, q)).toEqual(L.scanPick(pairs, q));
      expect(N.hasScanFor(pairs, q)).toBe(L.hasScanFor(pairs));
    }
    const d = [{ tb: '7', soBienNhan: 'KH 2959.07444.2.1-2.2-2.3' }, { tb: '30', thua: [{ soTo: '1', soThua: '1' }, { soTo: '1', soThua: '2' }] }];
    const S2 = { data: d, scanQ: q };
    const { L: L2 } = legacy(S2, {});
    expect(N.scanGroups(q, d as any)).toEqual(L2.scanGroups());
  });
  it('matchScanFile: Lục Nam lấy thửa đầu; bản khác giữ đủ', () => {
    const d = data();
    expect(N.matchScanFile('', 'KH 2959.07444.40.1-40.2.DDK.pdf', d)).toMatchObject({ ok: true, kind: 'don', pairs: ['40|1'], dirTb: '' });
    expect(N.matchScanFile('', 'KH 2959.07444.40.1-40.2.DDK.pdf', d, 0, false)).toMatchObject({ ok: true, pairs: ['40|1', '40|2'] });
    expect(N.matchScanFile('TB 120/x.TBXN.pdf', 'x.TBXN.pdf', d)).toMatchObject({ ok: true, kind: 'tbxn', pairs: ['40|1'], dirTb: '120' });
    expect(N.newScanId(NOW, 0.5)).toBe('f' + NOW.toString(36) + (0.5).toString(36).slice(2, 7));
    const k = N.SCANF + N.newScanId(NOW - 11 * 60e3, 0.123456789);
    expect(N.scanKeyTime(k)).toBe(NOW - 11 * 60e3);
    expect(N.isScanOrphan(k, [], NOW)).toBe(true);
    expect(N.isScanOrphan(k, [], NOW - 60e3)).toBe(false);
    expect(N.b64ToBytes(N.bytesToB64(Uint8Array.from([0, 255, 1, 128])))).toEqual(Uint8Array.from([0, 255, 1, 128]));
  });
});
