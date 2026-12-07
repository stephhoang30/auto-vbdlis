// (07/12) danh sách TB phải làm lại (S.redo) giữ cả ở chrome.storage.local: tab đóng / tab khác vẫn biết.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const panel = readFileSync('src/legacy/panel.js', 'utf8');

function load() {
  const a = panel.indexOf("  const REDO_KEY = 'vbdlis-ln-dien-nhanh-redo';");
  const b = panel.indexOf('  const stageSnap = ', a);
  if (a < 0 || b < a) throw new Error('không thấy redoSet trong panel.js');
  const S: any = { redo: [] };
  const ss = new Map<string, string>();
  const sessionStorage = { setItem: (k: string, v: string) => ss.set(k, v), getItem: (k: string) => ss.get(k) ?? null, removeItem: (k: string) => ss.delete(k) };
  const local: Record<string, unknown> = {};
  const store = {
    get: async (k: string) => ({ [k]: local[k] }),
    set: async (o: Record<string, unknown>) => void Object.assign(local, o),
  };
  const redoSet = new Function('S', 'sessionStorage', 'store', 'kRedo', panel.slice(a, b) + '\nreturn redoSet;')(S, sessionStorage, store, () => 'tbRedo');
  return { S, ss, local, redoSet: redoSet as (id: string | number, on: boolean) => void };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('TB phải làm lại', () => {
  it('thêm / bỏ ghi cả sessionStorage của tab và bản chung', async () => {
    const t = load();
    t.redoSet(1205, true);
    await tick();
    t.redoSet('1246', true);
    await tick();
    expect(t.S.redo).toEqual(['1205', '1246']);
    expect(JSON.parse(t.ss.get('vbdlis-ln-dien-nhanh-redo')!)).toEqual(['1205', '1246']);
    expect(t.local.tbRedo).toEqual(['1205', '1246']);
    t.redoSet(1205, false);
    await tick();
    expect(t.local.tbRedo).toEqual(['1246']);
  });
  it('tab mới cộng bản chung vào danh sách của mình; tab khác đổi thì theo', () => {
    expect(panel).toMatch(/const chung = Array\.isArray\(r\[kRedo\(\)\]\) \? r\[kRedo\(\)\]\.map\(String\) : \[\];\s*S\.redo = \[\.\.\.new Set\(\[\.\.\.\(S\.redo \|\| \[\]\), \.\.\.chung\]\)\];/);
    expect(panel).toMatch(/kOptsOther\(\), kRedo\(\)\]\);/);
    expect(panel).toMatch(/if \(ch\[kRedo\(\)\]\) \{[\s\S]{0,400}S\.redo = \[\.\.\.new Set\(\[\.\.\.\(S\.redo \|\| \[\]\)\.filter\(\(x\) => !bo\.includes\(x\)\), \.\.\.nv\]\)\];/);
  });
});
