// Gộp / thay / xóa dữ liệu TB – hàm thuần trên giá trị (người gọi tự đọc / ghi chrome.storage.local).
// Chép từ panel.js 1.0.3: applyItems, removeTbs, importFiles, syncFromFolder.
import type { StageRec, Tb } from '../shared/types';
import { byTb, sameSet } from './text';
import type { FileLike } from './text';
import { XLSX_NO, XL_KNOWN, csvRows, isSheetFile, isXlsxFile, npData, parseData, tbPairs, tbsFromSheet, xlCanon } from './tb-parse';
import type { TbList } from './tb-parse';
import { readSheetRows } from './xlsx-read';

export interface MergeSummary {
  added: string[]; // TB mới
  updated: string[]; // TB đã có, nội dung khác
  kept: string[]; // TB đã có, nội dung y hệt (applyItems) / bạn đã sửa nên giữ (syncFromFolder)
  removed: string[]; // TB bị xóa / bị thay mất
}

/** Phần storage mà các hàm dưới đọc */
export interface DataState {
  tbData?: Tb[];
  tbDeleted?: Record<string, number>;
  tbDone?: Record<string, unknown>;
  tbCur?: string | null;
  tbRecv?: string | null;
  tbCurBy?: string;
}

/** Giá trị mới để ghi (tbData, tbDeleted, tbDone, tbCur, tbRecv, tbCurBy) */
export interface DataWrite {
  tbData: Tb[];
  tbDeleted: Record<string, number>;
  tbDone: Record<string, unknown>;
  tbCur: string | null;
  tbRecv: string | null;
  tbCurBy: string;
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

// gốc: panel.js:235 – bỏ dấu ✓ từng mục của một TB, giữ dấu “…|pending”
export function clearDone(done: Record<string, unknown>, id: unknown): Record<string, unknown> {
  const out = { ...done };
  Object.keys(out)
    .filter((k) => k.startsWith(String(id) + '|') && !k.endsWith('|pending'))
    .forEach((k) => delete out[k]);
  return out;
}

/**
 * Gộp (replace=false) hoặc thay toàn bộ (replace=true). Trả giá trị mới + câu báo như bản cũ.
 * Như bản cũ: `items` rỗng → lỗi (items[0].tb); TB có nội dung khác bản cũ → bỏ dấu ✓ từng mục; TB nạp lại thì bỏ khỏi tbDeleted;
 * con trỏ TB đang hiện + con trỏ tiếp nhận = TB đầu của items; dữ liệu lưu đã qua npData.
 */
// gốc: panel.js:7697
export function applyItems(
  st: DataState,
  items: TbList | (Tb[] & Partial<Pick<TbList, 'fixed' | 'bad' | 'autofix'>>),
  replace: boolean,
  now: number = Date.now()
): DataWrite & { summary: MergeSummary; text: string; bad: boolean } {
  const fixed = items.fixed;
  const before: Tb[] = st.tbData || [];
  const del: Record<string, number> = { ...(st.tbDeleted || {}) };
  let arr: Tb[];
  const removed: string[] = [];
  if (replace) {
    arr = items.slice();
    before.forEach((x) => {
      if (!items.some((y) => String(y.tb) === String(x.tb))) {
        del[String(x.tb)] = now; // TB bị thay mất → coi như đã xóa
        removed.push(String(x.tb));
      }
    });
  } else {
    arr = before.slice();
    items.forEach((x) => {
      const k = arr.findIndex((y) => String(y.tb) === x.tb);
      if (k >= 0) arr[k] = x;
      else arr.push(x);
    });
  }
  let done = { ...(st.tbDone || {}) };
  const added: string[] = [];
  const updated: string[] = [];
  const kept: string[] = [];
  const seen = new Set<string>();
  items.forEach((x) => {
    const o = before.find((y) => String(y.tb) === String(x.tb));
    if (o && JSON.stringify(o) !== JSON.stringify(x)) done = clearDone(done, x.tb);
    const id = String(x.tb);
    if (seen.has(id)) return;
    seen.add(id);
    (!o ? added : JSON.stringify(o) !== JSON.stringify(x) ? updated : kept).push(id);
  });
  arr.sort(byTb);
  items.forEach((x) => {
    delete del[String(x.tb)];
  });
  const data = npData(clone(arr));
  const cur = String(items[0].tb); // setPtr
  const bad = items.bad || [];
  return {
    tbData: data,
    tbDeleted: del,
    tbDone: done,
    tbCur: cur,
    tbRecv: cur,
    tbCurBy: '',
    summary: { added, updated, kept, removed },
    text:
      `Đã nạp ${items.length} TB (${items.map((x) => x.tb).join(', ')}). Tổng cộng ${data.length} TB.` +
      (fixed ? ` Đã đổi ${fixed} diện tích từ dấu phẩy sang dấu chấm (56,5 → 56.5).` : '') +
      (items.autofix && items.autofix.length ? ` Đã tự sửa: ${items.autofix.join('; ')}.` : '') +
      (bad.length ? ` ⚠ Cần sửa: ${bad.join('; ')}` : ''),
    bad: bad.length > 0,
  };
}

/**
 * Xóa các TB `ids` (null = tất cả). Dấu ✓ của TB đó (kể cả …|pending) bị bỏ; TB ghi vào tbDeleted (lúc xóa);
 * con trỏ TB đang hiện / tiếp nhận chuyển sang TB đứng cùng chỗ.
 */
// gốc: panel.js:7665
export function removeTbs(st: DataState, ids: string[] | null, now: number = Date.now()): DataWrite & { summary: MergeSummary } {
  const cur0: Tb[] = st.tbData || [];
  const all = ids === null;
  const gone = all ? cur0.map((x) => String(x.tb)) : ids;
  const k0 = cur0.findIndex((x) => String(x.tb) === String(st.tbCur));
  const kR = cur0.findIndex((x) => String(x.tb) === String(st.tbRecv));
  const done = { ...(st.tbDone || {}) };
  gone.forEach((id) => {
    Object.keys(done)
      .filter((k) => k.startsWith(id + '|'))
      .forEach((k) => delete done[k]);
  });
  const data: Tb[] = npData(all ? [] : clone(cur0).filter((x) => !gone.includes(String(x.tb))).sort(byTb));
  let tbCur: any = st.tbCur;
  let tbRecv: any = st.tbRecv;
  if (!data.some((x) => String(x.tb) === String(tbCur))) {
    const next = data[Math.min(Math.max(k0, 0), data.length - 1)];
    tbCur = next ? next.tb : null;
  }
  if (!data.some((x) => String(x.tb) === String(tbRecv))) {
    const nextR = data[Math.min(Math.max(kR, 0), data.length - 1)];
    tbRecv = nextR ? String(nextR.tb) : null;
  }
  const tbCurBy = tbCur != null && String(tbCur) !== String(tbRecv) ? st.tbCurBy || 'auto' : '';
  const del = { ...(st.tbDeleted || {}) };
  gone.forEach((id) => (del[id] = now));
  return {
    tbData: data,
    tbDeleted: del,
    tbDone: done,
    tbCur,
    tbRecv,
    tbCurBy,
    summary: { added: [], updated: [], kept: [], removed: [...gone] },
  };
}

/**
 * Đọc nhiều file dữ liệu (xlsx / csv / tsv / txt / json), áp luật “file luôn đúng” rồi gộp (applyItems(…, false)).
 * Không file nào đọc được → chỉ có {text, bad} (không ghi gì); có → thêm `write` để người gọi ghi storage.
 */
// gốc: panel.js:8035
export async function importFiles(
  files: Iterable<FileLike> | ArrayLike<FileLike>,
  st: DataState & { tbStage?: Record<string, StageRec> },
  now: number = Date.now()
): Promise<{ text: string; bad: boolean; write?: DataWrite & { summary: MergeSummary } }> {
  const list = [...((files || []) as Iterable<FileLike>)].filter(
    (f) => /\.json$/i.test(f.name) || /json/.test(f.type) || isSheetFile(f) || isXlsxFile(f)
  );
  if (!list.length) return { text: 'Không có file dữ liệu nào (nhận file Excel .xlsx, .csv hoặc .json).', bad: true };
  const all: any = [];
  const errs: string[] = [];
  const rowErrs: string[] = [];
  const fromXl = new Set<string>();
  for (const f of list) {
    try {
      const sheet = isSheetFile(f) || isXlsxFile(f);
      if (/\.xls$/i.test(f.name)) throw new Error(XLSX_NO);
      const items = sheet ? tbsFromSheet(isXlsxFile(f) ? await readSheetRows(f) : csvRows(await f.arrayBuffer())) : parseData(await f.text());
      if (sheet && !items.length) throw new Error('không có hàng dữ liệu TB nào');
      items.forEach((x) => {
        const k = all.findIndex((y: Tb) => y.tb === x.tb);
        if (k >= 0) all[k] = x;
        else all.push(x);
        if (sheet) fromXl.add(x.tb);
        else fromXl.delete(x.tb);
      });
      all.fixed = (all.fixed || 0) + items.fixed;
      all.bad = (all.bad || []).concat(items.bad);
      all.autofix = (all.autofix || []).concat(items.autofix.map((x) => `${f.name}: ${x}`));
      (items.errs || []).forEach((x) => rowErrs.push(`${f.name} ${x}`));
    } catch (e) {
      errs.push(`${f.name}: ${e.message}`);
    }
  }
  if (!all.length) return { text: 'Không đọc được file: ' + errs.join('; '), bad: true };
  all.fixed = all.fixed || 0;
  all.bad = all.bad || [];
  all.autofix = all.autofix || [];
  const latest: Tb[] = st.tbData || [];
  const stage = st.tbStage || {};
  const warn: string[] = [];
  all.forEach((x: Tb, k: number) => {
    if (!fromXl.has(x.tb)) return;
    const old = latest.find((y) => String(y.tb) === String(x.tb));
    if (!old) return;
    const keep: Record<string, unknown> = {};
    Object.keys(old).forEach((key) => {
      if (!XL_KNOWN.has(key) && !(key in x)) keep[key] = old[key];
    });
    all[k] = { ...x, ...keep };
    if (xlCanon(all[k]) === xlCanon(old)) {
      all[k] = old;
      return;
    }
    const gone = [!(x.chu || []).length && (old.chu || []).length && 'chủ', !(x.thua || []).length && (old.thua || []).length && 'thửa'].filter(Boolean);
    if (gone.length)
      warn.push(`TB ${x.tb}: file CSV không có hàng ${gone.join(' / ')} nào – TB này giờ không còn ${gone.join(' / ')} (thiếu hàng thì nạp lại đủ hàng của TB)`);
    const s0: StageRec = stage[String(x.tb)] || {};
    if ((s0.tn || s0.tnClick || s0.don || s0.ld) && (String(old.soBienNhan || '') !== String(x.soBienNhan || '') || !sameSet(tbPairs(old), tbPairs(x))))
      warn.push(`TB ${x.tb} đã tiếp nhận trên VBDLIS mà Excel đổi số biên nhận / thửa – kiểm tra hồ sơ đó trên VBDLIS`);
  });
  const r = applyItems(st, all, false, now);
  const nXl = all.filter((x: Tb) => fromXl.has(x.tb)).length;
  const cut = (a: string[]) => a.slice(0, 8).join('; ') + (a.length > 8 ? `; … (còn ${a.length - 8})` : '');
  const { text: rText, bad: rBad, ...write } = r;
  return {
    text:
      `${rText} (từ ${list.length - errs.length} file${nXl ? `; ${nXl} TB theo file CSV – file luôn đúng` : ''})` +
      (rowErrs.length ? ` ✗ Bỏ ${rowErrs.length} hàng lỗi: ${cut(rowErrs)}` : '') +
      (warn.length ? ` ⚠ ${cut(warn)}` : '') +
      (errs.length ? ` ✗ Lỗi: ${errs.join('; ')}` : ''),
    bad: rBad || errs.length > 0 || rowErrs.length > 0 || warn.length > 0,
    write,
  };
}

/**
 * Đồng bộ ba chiều với data/du-lieu.json (chữ `text` bộ chạy nền đọc được). `st.tbData === undefined` = lần đầu (lấy hết).
 * Trả `set` = các khóa cần ghi (tbFile, có thể kèm tbData).
 */
// gốc: panel.js:8106 (phần sau khi đã có chữ của file)
export function syncFromFolder(
  text: string,
  st: { tbData?: Tb[]; tbFile?: Record<string, string>; tbDeleted?: Record<string, number> }
): { err: string } | { added: string[]; updated: string[]; kept: string[]; data: Tb[]; set: { tbFile: Record<string, string>; tbData?: Tb[] } } {
  let file: TbList;
  try {
    file = parseData(text);
  } catch (e) {
    return { err: 'File data/du-lieu.json bị lỗi – ' + e.message };
  }
  const first = st.tbData === undefined;
  const arr = clone(st.tbData || []).slice();
  const snap = { ...(st.tbFile || {}) };
  const del = st.tbDeleted || {};
  const res = { added: [] as string[], updated: [] as string[], kept: [] as string[] };
  for (const x of file) {
    const id = String(x.tb);
    const js = JSON.stringify(x);
    if (!first && snap[id] === js) continue;
    const k = arr.findIndex((y) => String(y.tb) === id);
    if (k < 0) {
      if (!del[id]) {
        arr.push(x);
        res.added.push(id);
      }
    } else {
      const mine = JSON.stringify(arr[k]);
      if (mine !== js) {
        if (snap[id] !== undefined && mine === snap[id]) {
          arr[k] = x;
          res.updated.push(id);
        } else res.kept.push(id);
      }
    }
    snap[id] = js;
  }
  const set: { tbFile: Record<string, string>; tbData?: Tb[] } = { tbFile: snap };
  if (first || res.added.length || res.updated.length) {
    arr.sort(byTb);
    set.tbData = arr;
  }
  return { ...res, data: arr, set };
}
