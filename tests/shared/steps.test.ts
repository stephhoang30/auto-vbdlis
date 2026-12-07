import { describe, expect, it } from 'vitest';
import { hasError, pairKey, stepIndex, stepsDone, stepsOf, thuaDone } from '../../src/shared/steps';
import type { Tb } from '../../src/shared/types';

const tb: Tb = {
  tb: '900',
  chu: [{ hoTen: 'A' }, { hoTen: 'B' }],
  thua: [
    { soTo: '38', soThua: '011' },
    { soTo: '38', soThua: '96' },
    { soTo: '41', soThua: '8' },
  ],
};
const states = (vm: { steps: { state: string }[] }) => vm.steps.map((s) => s.state).join(',');

describe('luồng 5 bước', () => {
  it('TB chưa làm: đang ở bước 1', () => {
    const vm = stepsOf(tb, undefined);
    expect(vm.cur).toBe(0);
    expect(states(vm)).toBe('now,todo,todo,todo,todo');
    expect(vm.tasks.map((t) => t.state)).toEqual(['now', 'todo']);
  });

  it('đã lưu hồ sơ, chưa chuyển chuyên viên', () => {
    const vm = stepsOf(tb, { tn: 1 });
    expect(vm.cur).toBe(0);
    expect(vm.tasks.map((t) => t.state)).toEqual(['done', 'now']);
  });

  it('đang nhập đơn: đếm chủ và thửa', () => {
    const vm = stepsOf(tb, { tn: 1, cv: 2, nhap: ['38|11'] }, { '900|chu0': true, '900|chu1': true, '900|thua1': true, '900|thua2|pending': true });
    expect(vm.cur).toBe(1);
    expect(states(vm)).toBe('done,now,todo,todo,todo');
    const [chu, thua, don] = vm.tasks;
    expect(chu).toMatchObject({ state: 'done', value: '2 / 2' });
    expect(thua).toMatchObject({ state: 'now', value: '2 / 3' });
    expect(don.state).toBe('todo');
  });

  it('đã lưu đăng ký thì chủ và thửa coi như đủ', () => {
    const vm = stepsOf(tb, { tn: 1, cv: 2, don: 3 });
    expect(vm.tasks.map((t) => t.state)).toEqual(['done', 'done', 'done', 'now', 'todo']);
    expect(vm.tasks[1].value).toBe('3 / 3');
  });

  it('đã chuyển lãnh đạo: chờ duyệt', () => {
    expect(stepIndex({ tn: 1, cv: 2, don: 3, ld: 4 })).toBe(2);
    expect(stepIndex({ tn: 1, fwd: { k: 'ld', at: 5 } })).toBe(2);
    expect(stepIndex({ tn: 1, fwd: { k: 'ld', at: 5, bad: 1 } })).toBe(0);
  });

  it('lãnh đạo trả về → lưu kho → trả → xong', () => {
    expect(stepIndex({ ld: 4, kq: 5 })).toBe(3);
    expect(stepIndex({ ld: 4, kd: 5 })).toBe(3);
    expect(stepsOf(tb, { ld: 4, kq: 5, quet: 6 }).tasks.map((t) => t.state)).toEqual(['done', 'now']);
    expect(stepIndex({ ld: 4, kq: 5, trk: 6 })).toBe(4);
    expect(stepIndex({ tra: 7 })).toBe(5);
    const vm = stepsOf(tb, { xong: 8 });
    expect(vm.cur).toBe(5);
    expect(vm.xong).toBe(true);
    expect(states(vm)).toBe('done,done,done,done,done');
    expect(vm.tasks).toEqual([]);
  });

  it('mốc sau kéo theo mốc trước', () => {
    expect(stepsDone({ trk: 1 })).toEqual([true, true, true, true, false]);
    expect(stepsDone({ don: 1 })).toEqual([true, false, false, false, false]);
  });

  it('tạm hoãn / đang chờ người dùng: bước hiện màu cần xem', () => {
    const vm = stepsOf(tb, { tn: 1, cv: 2, hoan: { at: 9 } });
    expect(vm.hoan).toBe(true);
    expect(states(vm)).toBe('done,ask,todo,todo,todo');
    expect(stepsOf(tb, { tn: 1 }, {}, { ask: true }).tasks[1].state).toBe('ask');
    expect(stepsOf(tb, { xong: 1, hoan: { at: 2 } }).hoan).toBe(false);
  });

  it('khóa tờ|thửa bỏ số 0 đầu', () => {
    expect(pairKey({ soTo: '038', soThua: '011' })).toBe('38|11');
    expect(thuaDone(tb, { tonTai: ['41|8'] }, {})).toEqual([false, false, true]);
  });

  it('TB cần xem', () => {
    expect(hasError({ lech: 2 })).toBe(true);
    expect(hasError({ fwd: { k: 'ld', at: 1, bad: 1 } })).toBe(true);
    expect(hasError({ lech: 2, xong: 1 })).toBe(false);
    expect(hasError({ tn: 1 })).toBe(false);
  });
});
