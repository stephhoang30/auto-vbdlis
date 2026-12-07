// (07/12, TB 1379) đơn lưu mà không có Mã đơn: Lưu kho hiện “(không có dữ liệu)”, cây có đủ 3 thửa, còn file quét Lục Nam
// chỉ mang thửa đầu (KH2959.07444.5.43) → trước đây không file nào khớp, TB tạm hoãn. Nay lấy bộ thửa theo số biên nhận của TB.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync('src/legacy/panel.js', 'utf8');

function cut(start: string, end: string) {
  const a = panel.indexOf(start);
  const b = panel.indexOf(end, a + start.length);
  if (a < 0 || b < a) throw new Error(`không thấy ${start.trim()} trong panel.js`);
  return panel.slice(a, b);
}

function load(data: unknown[]) {
  const code = [
    cut('  const idNorm = (s) => {', '  const sameThua = '),
    cut('  const thuaKey = ', '\n'),
    cut('  const khPairs = (s) => {', '  // số biên nhận của hồ sơ đang mở'),
    cut('  const uniq = (a) => ', '\n  // ----- HÀNG CHỜ file quét'),
    cut('  const dosPairs = (info) => {', '  const setNative = '),
  ].join('\n');
  return new Function('S', code + '\nreturn { dosPairs, khPairs };')({ data }) as {
    dosPairs: (info: { maPairs: string[]; treePairs: string[] }) => string[];
    khPairs: (s: string) => string[] | null;
  };
}

const tb1379 = {
  tb: '1379',
  soBienNhan: 'KH2959.07444.5.43',
  thua: [
    { soTo: '5', soThua: '43' },
    { soTo: '5', soThua: '188' },
    { soTo: '12', soThua: '879' },
  ],
};
const tb1380 = { tb: '1380', soBienNhan: 'KH2959.07444.13.700', thua: [{ soTo: '13', soThua: '700' }] };

describe('Lưu kho: đơn không có Mã đơn', () => {
  it('có Mã đơn thì vẫn theo Mã đơn', () => {
    const { dosPairs } = load([tb1379, tb1380]);
    expect(dosPairs({ maPairs: ['5|43'], treePairs: ['5|43', '5|188', '12|879'] })).toEqual(['5|43']);
  });
  it('không có Mã đơn: đúng một TB cùng bộ thửa với cây thì lấy theo số biên nhận của TB đó', () => {
    const { dosPairs } = load([tb1379, tb1380]);
    expect(dosPairs({ maPairs: [], treePairs: ['12|879', '5|43', '5|188'] })).toEqual(['5|43']);
  });
  it('không TB nào, hoặc nhiều TB cùng bộ thửa: giữ bộ thửa của cây như trước', () => {
    const { dosPairs } = load([tb1379, { ...tb1379, tb: '1399', soBienNhan: 'KH2959.07444.5.188' }]);
    expect(dosPairs({ maPairs: [], treePairs: ['5|43', '5|188', '12|879'] })).toEqual(['5|43', '5|188', '12|879']);
    expect(load([tb1380]).dosPairs({ maPairs: [], treePairs: ['5|43'] })).toEqual(['5|43']);
  });
  it('chữ “(không có dữ liệu)” không phải Mã đơn', () => {
    const { khPairs } = load([]);
    expect(khPairs('(không có dữ liệu)')).toBeNull();
    expect(panel).toMatch(/if \(ma && !khPairs\(ma\)\) ma = '';/);
  });
});
