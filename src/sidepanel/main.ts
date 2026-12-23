// Bảng bên (Side Panel): xem máy điền đang ở bước nào, điều khiển, nạp / xuất dữ liệu.
// Máy điền chạy trong trang VBDLIS (không cần mở bảng này); bảng đọc chrome.storage và gửi lệnh `vdn-cmd`.
import {
  DOT_DS,
  SCANF,
  baoCaoCount,
  batDauDotMoi,
  baoCaoFile,
  buildBackup,
  bytesToB64,
  dotKey,
  dsDot,
  exportDataCsv,
  importFiles,
  intakeScanFiles,
  pdfSigned,
  isQueued,
  isScanFile,
  mergeScanQ,
  mergeStage,
  mergeTplRestore,
  newScanId,
  parseBackup,
  progressCsvFile,
  queueEntryFor,
  removeTbs,
  scanFileValue,
  scanPick,
  tbPairs,
  tenDotGoiY,
  tomTatDot,
  validScanQ,
  whoOf,
} from '../data';
import type { DotMeta, DotSnap } from '../data';
import type { Cmd, CmdReply, Live, LiveAsk, LiveLine } from '../shared/protocol';
import { liveKey } from '../shared/protocol';
import { ldInFilter, ldMatch, ldView } from '../shared/ld';
import { panelIncog } from '../shared/window';
import type { GhimTt } from '../shared/ghim';
import { liveBan, type CapNhat } from '../shared/cap-nhat';
import { K_PHANH, K_PHU_LOI, K_SOTAB, NHIEU_TAB_BAT, maxTabChay, type Phanh, type SoTab } from '../shared/lease';
import { K_PHU, type Phu } from '../shared/phu';
import type { LdAsk, LdFilter, LdRow, LdView } from '../shared/ld';
import { chuDone, hasError, stepIndex, stepsDone, stepsOf, thuaDone, STEP_KEYS, STEP_LABEL } from '../shared/steps';
import { fmtClock, fmtDur, speedOf, stepMs } from '../shared/timing';
import { hienLyDo, khongDau, NHOM_HOAN, nhomHoan, type NhomHoan } from '../shared/ly-do';
import { dongMay, nutMay, thongBaoHoan } from '../shared/thong-bao';
import type { TimeMap } from '../shared/timing';
import type { Opts, ScanQEntry, StageRec, Tb } from '../shared/types';

type View = 'hoso' | 'ds' | 'tep' | 'caidat';
type Filter = 'all' | 'dang' | 'xong' | 'hoan' | 'loi';

interface Sheet {
  title: string;
  text?: string;
  kv?: [string, string][];
  input?: { value: string; placeholder?: string; type?: 'text' | 'date'; label?: string };
  /** nút xếp dọc (nhiều lựa chọn) hay ngang (Hủy / Đồng ý) */
  col?: boolean;
  btns: { label: string; pri?: boolean; bad?: boolean; run?: (input: string) => void | Promise<void> }[];
}

const S = {
  view: 'hoso' as View,
  data: [] as Tb[],
  stage: {} as Record<string, StageRec>,
  done: {} as Record<string, unknown>,
  optsN: {} as Opts,
  optsAn: {} as Opts,
  scanQ: [] as ScanQEntry[],
  bakAt: 0,
  time: {} as TimeMap,
  err: {} as Record<string, { at: number; text: string }>,
  tbCur: null as string | null,
  lives: {} as Record<string, Live>,
  phu: [] as Phu[], // tab chạy thêm (mỗi tab một phiên riêng)
  phanh: null as Phanh | null, // đã về một tab vì TB tạm hoãn tăng
  phuLoi: null as { at: number; msg: string } | null, // lần mở tab chạy thêm gần nhất không vào được VBDLIS
  live: null as Live | null,
  winId: -1,
  winIncog: null as boolean | null, // cửa sổ chứa bảng là ẩn danh (null = chưa biết)
  ghim: null as GhimTt | null, // tab đang mang kho cookie riêng (ghim tài khoản vào tab)
  capNhat: null as CapNhat | null, // (06/12) bản tiện ích mới đã build, chưa nạp
  tuCapNhat: true, // tự cập nhật khi máy rảnh
  mauBat: false, // (23/12) đang ghi lệnh mẫu
  mauN: 0, // số lệnh mẫu đã ghi
  soTab: 1 as SoTab, // số tab chạy Tự động cùng lúc ('auto' = theo số TB còn lại)
  activeTab: -1,
  pin: null as string | null, // TB người dùng chọn xem (khác TB máy điền đang làm)
  pinCur: null as string | null,
  open: new Set<string>(),
  q: '',
  filter: 'all' as Filter,
  ldFilter: 'all' as LdFilter,
  pageErrAt: 0, // hộp báo lỗi của trang VBDLIS đã báo (toast) tới lúc này
  logOpen: false,
  sheet: null as Sheet | null,
  busy: '',
  pending: null as { cmd: Cmd; t0: number; answers: boolean[] } | null,
  dots: [] as DotMeta[],
  /** đang xem đợt cũ (chỉ xem, máy không chạy); `that` giữ đợt đang làm (storage đổi trong lúc xem thì ghi vào đây) */
  xem: null as DotMeta | null,
  that: null as null | { data: Tb[]; stage: Record<string, StageRec>; done: Record<string, unknown>; time: TimeMap; err: Record<string, { at: number; text: string }> },
};

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ic = (name: string): string => `<svg><use href="#i-${name}"/></svg>`;
const pad = (n: number) => String(n).padStart(2, '0');
/** câu lỗi thật của lần chạy làm TB này tạm hoãn (ghi cùng lúc với dấu hoãn, chậm nhất 2 phút trước đó) */
function loiMoi(id: string | null | undefined, r: StageRec): string {
  const e = id != null ? S.err[id] : null;
  return e && r && r.hoan && e.at >= r.hoan.at - 120000 ? e.text : '';
}
/** giờ:phút nếu trong ngày, không thì ngày/tháng */
function hm(ts: unknown): string {
  const n = Number(ts) || 0;
  if (!n) return '';
  const d = new Date(n);
  const now = new Date();
  return d.toDateString() === now.toDateString() ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const mb = (bytes: number): string => (bytes >= 1048576 ? `${Math.round(bytes / 104857.6) / 10} MB`.replace('.', ',') : `${Math.max(1, Math.round(bytes / 1024))} KB`);
/** chữ của máy điền: bỏ biểu tượng trang trí */
const plain = (s: unknown): string =>
  String(s ?? '')
    .replace(/[\p{Extended_Pictographic}️▶⏸⚡]/gu, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

const cache = new WeakMap<Element, string>();
function patch(el: Element | null, html: string) {
  if (!el || cache.get(el) === html) return;
  cache.set(el, html);
  el.innerHTML = html;
}

// ---------- trạng thái dùng chung ----------
const incog = (): boolean => panelIncog(S.winIncog, S.live ? !!S.live.incog : null, !!(chrome.extension && chrome.extension.inIncognitoContext), !!(S.live && S.live.ghim));
const kOpts = (): 'tbOpts' | 'tbOptsAn' => (incog() ? 'tbOptsAn' : 'tbOpts');
const opts = (): Opts => (incog() ? S.optsAn : S.optsN);
// (06/12) máy điền báo vai trò theo tài khoản đang đăng nhập ở tab (live.role) → tin cái đó trước tùy chọn chung của cửa sổ
const isLd = (): boolean => !S.xem && (S.live && S.live.role ? S.live.role === 'ld' : opts().vaiTro === 'ld');
const on = (k: keyof Opts, def: boolean): boolean => (def ? opts()[k] !== false : opts()[k] === true);

function pickLive() {
  const all = Object.values(S.lives).filter((l) => l && l.tabId != null && (S.winId < 0 || l.windowId === S.winId));
  const newest = (a: Live, b: Live) => (b.at || 0) - (a.at || 0);
  // không đứng ở tab VBDLIS nào: ưu tiên tab thường (Chuyên viên) trước tab đã ghim tài khoản (Lãnh đạo)
  const rank = (a: Live, b: Live) => Number(!!a.ghim) - Number(!!b.ghim) || newest(a, b);
  S.live = all.find((l) => l.tabId === S.activeTab) || all.filter((l) => l.autoOn).sort(rank)[0] || all.sort(rank)[0] || null;
}

const curId = (): string | null => {
  const has = (id: unknown) => id != null && S.data.some((x) => String(x.tb) === String(id));
  if (has(S.pin)) return String(S.pin);
  if (S.live && has(S.live.cur)) return String(S.live.cur);
  if (has(S.tbCur)) return String(S.tbCur);
  return S.data.length ? String(S.data[0].tb) : null;
};
const tbOf = (id: string | null): Tb | null => (id == null ? null : S.data.find((x) => String(x.tb) === id) || null);
const recOf = (id: string | null): StageRec => (id != null && S.stage[id]) || {};
const followsEngine = (id: string | null): boolean => !!S.live && id != null && String(S.live.cur) === id;

/** dòng của máy điền cần người dùng: báo lỗi / cảnh báo / có nút */
const askLines = (l: Live | null): LiveLine[] => (l ? [...l.evt, ...l.result].filter((x) => (x.acts && x.acts.length) || x.cls === 'bad' || x.cls === 'warn') : []);
// vai trò Lãnh đạo: số liệu / thẻ / danh sách từ dấu hồ sơ của máy điền (tính lại khi trạng thái hay dữ liệu đổi, ít nhất mỗi 30 giây)
// danh sách đủ cả đợt: TB máy lãnh đạo chưa thấy trong phiên thì lấy theo tiến độ chung (người dùng 05/12)
let ldMemo: { live: Live; data: Tb[]; stage: Record<string, StageRec>; t: number; v: LdView } | null = null;
function ldv(): LdView | null {
  const l = S.live;
  if (!l || !l.ldv || !isLd()) return null;
  const t = Math.floor(Date.now() / 30000);
  if (!ldMemo || ldMemo.live !== l || ldMemo.data !== S.data || ldMemo.stage !== S.stage || ldMemo.t !== t)
    ldMemo = { live: l, data: S.data, stage: S.stage, t, v: ldView(l.ldv, S.data, Date.now(), undefined, S.stage) };
  return ldMemo.v;
}

/** bảng Chuyên viên: máy Lãnh đạo đang chạy ở tab / cửa sổ khác (thường là cửa sổ ẩn danh) → một dòng trạng thái ở màn Hồ sơ,
 *  khỏi phải mở bảng bên kia (người dùng 05/12: mở hai cửa sổ hai bảng nhìn rối) */
let ldOtherMemo: { live: Live; data: Tb[]; stage: Record<string, StageRec>; t: number; v: LdView } | null = null;
function ldOther(): { l: Live; v: LdView | null; need: boolean } | null {
  if (isLd() || S.xem) return null;
  const mine = S.live ? S.live.tabId : null;
  const l = Object.values(S.lives)
    .filter((x) => x && x.tabId != null && x.tabId !== mine && x.role === 'ld')
    .sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  if (!l) return null;
  let v: LdView | null = null;
  if (l.ldv) {
    const t = Math.floor(Date.now() / 30000);
    const m = ldOtherMemo;
    if (!m || m.live !== l || m.data !== S.data || m.stage !== S.stage || m.t !== t) ldOtherMemo = { live: l, data: S.data, stage: S.stage, t, v: ldView(l.ldv, S.data, Date.now(), undefined, S.stage) };
    v = ldOtherMemo!.v;
  }
  return { l, v, need: !!(l.captcha || l.need || (v && v.ask)) };
}
function ldOtherHtml(): string {
  const o = ldOther();
  if (!o) return '';
  const { l, v } = o;
  const st = l.captcha
    ? l.captcha.auto && !l.captcha.help
      ? 'Đang giải CAPTCHA'
      : 'Chờ xác thực'
    : v && v.ask
      ? v.ask.kind === 'wait'
        ? 'Bấm Thực thi'
        : 'Dừng'
      : l.need
        ? 'Cần bạn'
        : !v && l.status && l.status.text
          ? plain(l.status.text).replace(/^Lãnh đạo:\s*/i, '')
          : '';
  const nums = v ? `<span class="ok">${ic('check')}${v.ok}</span><span>chờ ${v.cho}</span>${v.loi ? `<span class="bad">lỗi ${v.loi}</span>` : ''}` : '';
  const cls = o.need ? 'warn' : l.running ? 'run' : l.autoOn ? 'on' : 'off';
  return `<button class="ldrow ${cls}" data-a="goLd"><span class="dot"></span><span class="lb">Lãnh đạo</span>${st ? `<span class="stt">${esc(st)}</span>` : ''}<span class="nums">${nums}</span><span class="chev">${ic('right')}</span></button>`;
}

/** bảng Chuyên viên: các tab chạy thêm (mỗi tab một cửa sổ, một phiên đăng nhập riêng) – mỗi tab một dòng, bấm là tới cửa sổ đó */
function phuHtml(): string {
  if (isLd() || S.xem) return '';
  const an = !!(S.live && S.live.incog);
  const rows = S.phu
    .filter((p) => p.an === an)
    .sort((a, b) => a.slot - b.slot)
    .map((p) => {
      const l = S.lives[liveKey(p.tabId)];
      const cap = l && l.captcha;
      const st =
        p.st === 'dn'
          ? 'Đang đăng nhập'
          : p.st === 'cho'
            ? 'Cần đăng nhập'
            : p.st === 'loi'
              ? p.msg || 'Lỗi'
              : !l
                ? 'Đang mở'
                : cap
                  ? cap.auto && !cap.help
                    ? 'Đang giải CAPTCHA'
                    : 'Chờ xác thực'
                  : l.need
                    ? 'Cần bạn'
                    : l.tre
                      ? 'Chậm'
                      : '';
      const need = p.st === 'cho' || p.st === 'loi' || !!(l && (l.need || (cap && !(cap.auto && !cap.help))));
      const cls = need ? 'warn' : p.st !== 'ok' ? 'off' : l && l.running ? 'run' : l && l.auto ? 'on' : 'off';
      const tb = p.st === 'ok' && l && l.cur ? `<span>TB ${esc(String(l.cur))}</span>` : '';
      return `<button class="ldrow ${cls}" data-a="goPhu" data-tab="${p.tabId}"><span class="dot"></span><span class="lb">Tab ${p.slot + 1}</span>${st ? `<span class="stt">${esc(st)}</span>` : ''}<span class="nums">${tb}</span><span class="chev">${ic('right')}</span></button>`;
    });
  const dung = S.phanh && S.phanh.on ? 'TB tạm hoãn tăng · về một tab' : !rows.length && S.phuLoi && Date.now() - S.phuLoi.at < 5 * 60 * 1000 ? S.phuLoi.msg || 'Không mở được tab' : '';
  return rows.join('') + (dung ? `<div class="ldrow warn"><span class="dot"></span><span class="lb">Nhiều tab</span><span class="stt">${esc(dung)}</span></div>` : '');
}

const needsYou = (id: string | null): boolean => {
  const l = S.live;
  if (!l || !followsEngine(id)) return false;
  return l.need || l.holds.some((h) => h.tb === id);
};

// ---------- gửi lệnh cho máy điền ----------
let toastT: ReturnType<typeof setTimeout> | null = null;
function toast(text: string, bad = false) {
  const el = $('toast');
  el.textContent = text;
  el.className = 'toast' + (bad ? ' bad' : '');
  el.hidden = !text;
  if (toastT) clearTimeout(toastT);
  if (text) toastT = setTimeout(() => (el.hidden = true), bad ? 9000 : 4000);
}

async function send(cmd: Cmd, track = false): Promise<CmdReply> {
  const l = S.live;
  if (!l || l.tabId == null) {
    toast('Chưa mở VBDLIS', true);
    return { ok: false };
  }
  if (track) S.pending = { cmd, t0: Date.now() - 50, answers: ((cmd as any).confirm || []).slice() };
  try {
    const r: CmdReply = await chrome.tabs.sendMessage(l.tabId, { type: 'vdn-cmd', ...cmd });
    if (!r || !r.ok) toast((r && r.error) || 'Máy điền không trả lời', true);
    return r || { ok: false };
  } catch (e) {
    // trang vừa tải lại / tiện ích vừa cập nhật → trạng thái cũ không còn đúng
    await chrome.storage.session.remove(liveKey(l.tabId)).catch(() => {});
    toast('Tải lại trang VBDLIS', true);
    return { ok: false };
  }
}

/** máy điền vừa hỏi (confirm / prompt cũ) sau một lệnh của bảng → hỏi lại ở đây rồi gửi lại lệnh kèm câu trả lời */
function checkAsks() {
  const p = S.pending;
  const l = S.live;
  if (!p || !l || S.sheet) return;
  if (Date.now() - p.t0 > 8000) {
    S.pending = null;
    return;
  }
  const a: LiveAsk | undefined = l.asks.filter((x) => x.at >= p.t0).pop();
  if (!a) return;
  const again = (extra: Partial<{ confirm: boolean[]; prompt: string }>) => {
    const cmd = { ...(p.cmd as any), ...extra } as Cmd;
    void send(cmd, true);
  };
  S.sheet = {
    title: 'Xác nhận',
    text: plain(a.text),
    ...(a.kind === 'prompt' ? { input: { value: '' } } : {}),
    btns: [
      { label: 'Hủy', run: () => void send({ cmd: 'clearAsks' }) },
      {
        label: 'Đồng ý',
        pri: true,
        run: (input) => (a.kind === 'prompt' ? again({ confirm: p.answers, prompt: input.trim(), ...({ reason: input.trim() } as any) }) : again({ confirm: [...p.answers, true] })),
      },
    ],
  };
  S.pending = null;
}

async function setOpt(patchOpts: Partial<Opts>) {
  const k = kOpts();
  const cur = ((await chrome.storage.local.get(k)) as any)[k] || {};
  await chrome.storage.local.set({ [k]: { ...cur, ...patchOpts } });
}

// ---------- vẽ: phần chung ----------
function navHtml(): string {
  const l = S.live;
  const v = ldv();
  const lo = ldOther();
  const need = (l && (l.need || l.captcha || (v ? v.ask : isLd() ? 0 : l.holds.length))) || (lo && lo.need) ? 1 : 0;
  const b = (v: View, icon: string, label: string, badge = 0) =>
    `<button data-a="nav" data-v="${v}" class="${S.view === v ? 'on' : ''}" aria-label="${label}" title="${label}"><span class="ic">${ic(icon)}${badge ? `<span class="badge">${badge}</span>` : ''}</span></button>`;
  return b('hoso', 'doc', 'Hồ sơ', need) + b('ds', 'list', 'Danh sách') + (isLd() || S.xem ? '' : b('tep', 'folder', 'Tệp')) + b('caidat', 'gear', 'Cài đặt');
}

function linesHtml(lines: LiveLine[]): string {
  return lines
    .map((l) => {
      if (l.hr) return '<hr>';
      if (l.rows)
        return `<div class="ltab"><table>${l.rows
          .map((r) => `<tr>${r.cells.map((c) => (r.head ? `<th>${esc(plain(c))}</th>` : `<td>${esc(plain(c))}</td>`)).join('')}</tr>`)
          .join('')}</table></div>`;
      const acts = (l.acts || []).filter((a) => plain(a.label));
      const btns = acts.length
        ? `<div class="btns">${acts.map((a) => `<button class="btn${a.pri ? ' pri' : ''}" data-a="bid" data-bid="${esc(a.bid)}"${a.off ? ' disabled' : ''}>${esc(plain(a.label))}</button>`).join('')}</div>`
        : '';
      const text = plain(l.text);
      if (!text && !btns) return '';
      return `<div class="ln ${esc(l.cls || '')}">${esc(text)}${btns}</div>`;
    })
    .join('');
}

/** “Quét lại sau 1 phút” / “… 40 giây” */
function scanIn(at: number): string {
  const left = at - Date.now();
  if (left <= 0) return 'Đang quét';
  return `Quét lại sau ${left >= 60000 ? `${Math.ceil(left / 60000)} phút` : `${Math.ceil(left / 1000)} giây`}`;
}

/** nút của thanh việc chỉ có biểu tượng (người dùng 05/12); tên nút nằm ở aria-label / title */
const iconBtn = (a: string, icon: string, label: string, cls = '', off = false): string =>
  `<button class="icon-btn ${cls}" data-a="${a}" aria-label="${label}" title="${label}"${off ? ' disabled' : ''}>${ic(icon)}</button>`;
/** Tự động · Chạy / Dừng · Ghi thao tác (bộ ghi của máy điền; đang ghi thì trang hiện thêm dải Ghi chú / Dừng; dừng không tải file).
 *  Nằm cùng hàng với thanh thẻ nên màn nào cũng bấm được. */
function actHtml(): string {
  const l = S.live;
  if (!l || S.xem) return '';
  const run = l.running ? iconBtn('stop', 'stop', 'Dừng', 'stop') : iconBtn('run', 'play', 'Chạy', 'pri', !isLd() && !S.data.length);
  const rec = l.rec ? iconBtn('rec', 'stop', 'Dừng ghi', 'rec on') : iconBtn('rec', 'rec', 'Ghi thao tác', 'rec');
  return `<button class="sw${l.autoOn ? ' on' : ''}" data-a="auto" role="switch" aria-checked="${l.autoOn}" title="Tự động chạy liên tục"><i></i><span>Tự động</span></button>${run}${rec}`;
}
const OFF = `<div class="log"><span>Chưa mở VBDLIS</span></div>`;

function ldFootHtml(): string {
  const l = S.live;
  if (!l) return OFF;
  const v = ldv();
  const st = l.status;
  let text = st && st.text ? plain(st.text).replace(/^Lãnh đạo:\s*/i, '') : '';
  text = text.charAt(0).toUpperCase() + text.slice(1);
  if (v && v.idle && !l.running && v.scanAt && l.auto) text = scanIn(v.scanAt);
  const bad = !!(st && st.bad) || !!(v && v.ask);
  const log = S.view === 'hoso' && text ? `<button class="log${bad ? ' bad' : ''}" data-a="log"><time>${hm(l.at)}</time><span>${esc(text)}</span></button>` : '';
  return log;
}

function footHtml(): string {
  if (S.xem && (S.view === 'hoso' || S.view === 'ds'))
    return `<div class="log"><span>${esc(S.xem.ten)}</span></div><div class="tools"><button class="btn" data-a="xemThoat">${ic('left')}Thoát</button><button class="btn" data-a="exportP">${ic('dl')}Tiến độ</button><button class="btn" data-a="report">${ic('doc')}Báo cáo</button></div>`;
  if (isLd() && (S.view === 'hoso' || S.view === 'ds')) return ldFootHtml();
  if (S.view === 'ds')
    return `<div class="tools"><button class="btn" data-a="import">${ic('up')}Nạp Excel</button><button class="btn" data-a="exportP"${S.data.length ? '' : ' disabled'}>${ic('dl')}Tiến độ</button><button class="btn" data-a="report"${S.data.length ? '' : ' disabled'}>${ic('doc')}Báo cáo</button></div>`;
  if (S.view !== 'hoso') return '';
  const l = S.live;
  if (!l) return OFF;
  const st = l.status;
  const log = st && st.text ? `<button class="log${st.bad ? ' bad' : ''}" data-a="log"><time>${hm(l.at)}</time><span>${esc(plain(st.text))}</span></button>` : '';
  return log;
}

// ---------- vẽ: Hồ sơ ----------
function subHtml(tb: Tb, kind: 'chu' | 'thua', r: StageRec): string {
  const can = !!S.live && !S.live.running && followsEngine(String(tb.tb));
  const fillBtn = (i: number) => (can ? `<button data-a="fill" data-kind="${kind}" data-i="${i}" aria-label="Điền">${ic('play')}</button>` : '');
  if (kind === 'chu') {
    const d = chuDone(tb, S.done);
    return `<div class="sub"><table>${(tb.chu || [])
      .map((c, i) => `<tr><td class="l">${esc(c.hoTen || '')}</td><td>${esc(c.namSinh || c.ngaySinh || '')}</td><td class="c">${d[i] || r.don ? ic('check') : fillBtn(i)}</td></tr>`)
      .join('')}</table></div>`;
  }
  const d = thuaDone(tb, r, S.done);
  return `<div class="sub"><table><tr><th>Tờ</th><th>Thửa</th><th>m²</th><th class="l">Loại</th><th class="c"></th></tr>${(tb.thua || [])
    .map((t, i) => `<tr><td>${esc(t.soTo || '')}</td><td>${esc(t.soThua || '')}</td><td>${esc(t.dienTich || '')}</td><td class="l">${esc(t.mdsd || '')}</td><td class="c">${d[i] || r.don ? ic('check') : fillBtn(i)}</td></tr>`)
    .join('')}</table></div>`;
}

/** VBDLIS đang hiện hộp “Xác thực người dùng”: tự giải nếu bật, không xong thì nhờ người */
function capHtml(): string {
  const l = S.live;
  const c = l && l.captcha;
  if (!c) return '';
  const auto = !!c.auto && !c.help;
  const msg = c.msg ? `<div class="lines"><div class="ln">${esc(plain(c.msg))}</div></div>` : '';
  const btns = auto
    ? ''
    : `<div class="btns"><button class="btn" data-a="goTab">Tới tab VBDLIS</button><button class="btn pri" data-a="giaiCap">Giải CAPTCHA</button></div>`;
  return `<div class="ask-card cap"><div class="cap-main"><div class="h">${ic('hoi')}${auto ? 'Đang tự giải CAPTCHA' : 'Chờ xác thực'}</div>${msg}</div>${btns}</div>`;
}

// ---------- vẽ: Lãnh đạo ----------
function ldRowHtml(r: LdRow): string {
  const nm = `${esc(r.who || r.so)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}${r.msg ? `<span class="msg">${esc(plain(r.msg))}</span>` : ''}`;
  return `<div class="item ld${r.cur ? ' cur' : ''}"><span class="no">${esc(r.tb || '')}</span><span class="nm">${nm}</span><span class="st ${r.kind}">${esc(r.tag)}</span></div>`;
}

function ldAskHtml(a: LdAsk): string {
  // (11/12) cùng bố cục thẻ Tạm hoãn / Cần bạn: nhãn nhỏ, tiêu đề, một câu, nút
  const head = `<div class="h">${ic('hoi')}<span>Cần bạn xem</span></div>`;
  const btns = (lai: string) => `<div class="btns"><button class="btn pri" data-a="goTab">Mở tab</button><button class="btn" data-a="run">${lai}</button></div>`;
  if (a.kind === 'wait')
    return `<div class="ask-card in tbao">${head}<div class="tt">Bấm Thực thi</div>${a.text ? `<div class="tb-cau">Đã chọn sẵn ${esc(a.text)}.</div>` : ''}${btns('Làm lại')}</div>`;
  const t = dongMay(a.text);
  return `<div class="ask-card in tbao">${head}<div class="tt">Máy dừng ở hồ sơ này</div>${t ? `<div class="tb-cau">${esc(t)}</div>` : ''}${btns('Chạy lại')}</div>`;
}

function ldHosoHtml(): string {
  const l = S.live;
  const v = ldv();
  const log = () => (S.logOpen && l ? [...l.ld, ...l.evt, ...l.result] : []);
  const logCard = (lines: LiveLine[]) => (lines.length ? `<div class="card logcard"><div class="lines">${linesHtml(lines)}</div></div>` : '');
  if (!l) return `<div class="empty">${ic('doc')}</div>`;
  if (!v) {
    // máy điền bản cũ (chưa gửi dấu hồ sơ): hiện các dòng của bảng cũ
    const lines = [...l.ld, ...l.evt, ...l.result];
    return capHtml() + (lines.length ? logCard(lines) : capHtml() ? '' : `<div class="empty">${ic('doc')}</div>`);
  }
  const loi = v.rows.filter((r) => r.kind === 'loi');
  if (v.idle && !v.ask) {
    const errs = loi.length ? `<div class="card list"><div class="lh"><span>Lỗi</span>${loi.length}</div>${loi.map(ldRowHtml).join('')}</div>` : '';
    return capHtml() + `<div class="done-big"><div class="ring">${ic('check')}</div><b>${v.ok}</b><span>Đã duyệt hôm nay</span></div>` + errs + logCard(log());
  }
  const kpi = `<div class="card"><div class="kpi"><div class="ok"><b>${v.ok}</b><span>Đã duyệt</span></div><div><b>${v.cho}</b><span>Chờ</span></div><div class="bad"><b>${v.loi}</b><span>Lỗi</span></div></div><div class="bar"><i style="width:${v.pct}%"></i></div></div>`;
  let card = '';
  const c = v.cur;
  if (c) {
    const steps = `<ol class="steps s5">${c.steps
      .map((s, i) => `<li class="${s.state === 'todo' ? '' : s.state}"><span class="n">${s.state === 'done' ? ic('check') : s.state === 'ask' ? '!' : i + 1}</span>${s.label}</li>`)
      .join('')}</ol>`;
    const to4 = v.to4 && !(v.ask && v.ask.kind === 'wait') ? `<div class="to4">Bước 4<b>${esc(v.to4)}</b></div>` : '';
    card = `<div class="card tb"><div class="tb-id"><div class="no">${c.tb ? `TB ${esc(c.tb)}` : esc(c.so)}</div>${c.who ? `<div class="who">${esc(c.who)}</div>` : ''}${
      c.meta ? `<div class="meta">${esc(c.meta)}</div>` : ''
    }</div>${steps}${v.ask ? ldAskHtml(v.ask) : ''}${to4}</div>`;
  } else if (v.ask) card = `<div class="card tb">${ldAskHtml(v.ask)}</div>`;
  const queue = v.queue.length ? `<div class="card list"><div class="lh"><span>Hàng chờ</span>${v.queueN}</div>${v.queue.map(ldRowHtml).join('')}</div>` : '';
  return capHtml() + kpi + card + queue + logCard(log());
}

function ldChipsHtml(v: LdView): string {
  const defs: [LdFilter, string][] = [['all', 'Tất cả'], ['cho', 'Chờ'], ['ok', 'Đã duyệt'], ['loi', 'Lỗi']];
  return defs.map(([f, label]) => `<button class="chip${S.ldFilter === f ? ' on' : ''}" data-a="ldChip" data-f="${f}"><b>${v.rows.filter((r) => ldInFilter(r, f)).length}</b><span>${label}</span></button>`).join('');
}

function ldListHtml(v: LdView): string {
  const rows = v.rows.filter((r) => ldInFilter(r, S.ldFilter) && ldMatch(r, S.q));
  return rows.length ? `<div class="card list">${rows.map(ldRowHtml).join('')}</div>` : '';
}

/**
 * (11/12) thẻ Tạm hoãn / Cần bạn: nhãn trạng thái + giờ, tiêu đề (chuyện gì), một câu (vì sao), các dòng nhãn và giá trị (thửa, GCN, bước),
 * rồi câu hỏi và nút của máy điền (đã làm gọn). Lúc tạm hoãn, dòng báo lỗi của lần chạy không hiện lại (lý do đã nói), chỉ giữ dòng có nút.
 */
function thongBaoHtml(id: string, r: StageRec, hoan: boolean, lines: LiveLine[]): string {
  const tb = hoan && r.hoan ? thongBaoHoan(r.hoan.lyDo, loiMoi(id, r), r.hoan.by) : null;
  const da = tb ? khongDau([tb.tieuDe, tb.cau, ...tb.dong.map((d) => d.giaTri)].join(' ')) : '';
  let coBoHoan = false;
  let coTieuDe = false;
  const may = lines
    .filter((x) => !x.hr && !x.rows && (!hoan || (x.acts && x.acts.length)))
    .map((x) => {
      const acts = (x.acts || []).filter((a) => nutMay(a.label));
      if (acts.some((a) => /bo tam hoan|unhoan/i.test(khongDau(a.label) + ' ' + a.act))) coBoHoan = true;
      // lúc tạm hoãn, câu “TB … đang TẠM HOÃN (lý do) – …” của máy điền trùng với thẻ: chỉ giữ nút
      const text = hoan && /tam hoan/i.test(khongDau(x.text || '')) ? '' : dongMay(x.text || '');
      const lap = !!text && !!da && (da.includes(khongDau(text).replace(/\.$/, '')) || khongDau(text).includes(khongDau(tb!.cau).replace(/\.$/, '')));
      const btns = acts.length
        ? `<div class="btns">${acts.map((a) => `<button class="btn${a.pri ? ' pri' : ''}" data-a="bid" data-bid="${esc(a.bid)}"${a.off ? ' disabled' : ''}>${esc(nutMay(a.label))}</button>`).join('')}</div>`
        : '';
      if (!text || lap) return btns;
      // Cần bạn: câu đầu của dòng đầu làm tiêu đề, phần còn lại là câu (cùng bố cục với thẻ Tạm hoãn)
      if (!tb && !coTieuDe) {
        coTieuDe = true;
        const m = /^(.+?[^.\d])\. (.+)$/.exec(text);
        const tt = (m ? m[1] : text).replace(/\.$/, '');
        return `<div class="tt">${esc(tt)}</div>${m ? `<div class="tb-cau">${esc(m[2])}</div>` : ''}${btns}`;
      }
      return `<div class="tb-cau${x.cls === 'bad' ? ' bad' : ''}">${esc(text)}</div>${btns}`;
    })
    .join('');
  const at = hoan && r.hoan && r.hoan.at ? `<span class="at">${hm(r.hoan.at)}</span>` : '';
  const head = `<div class="h">${ic(hoan ? 'hoan' : 'hoi')}<span>${hoan ? 'Tạm hoãn' : 'Cần bạn xem'}</span>${at}</div>`;
  const body = tb
    ? `<div class="tt">${esc(tb.tieuDe)}</div>${tb.cau ? `<div class="tb-cau">${esc(tb.cau)}</div>` : ''}${
        tb.dong.length ? `<dl class="kv">${tb.dong.map((d) => `<dt>${esc(d.nhan)}</dt><dd>${esc(d.giaTri)}</dd>`).join('')}</dl>` : ''
      }`
    : '';
  const boHoan = hoan && !coBoHoan ? `<div class="btns"><button class="btn" data-a="unhoan1" data-tb="${esc(id)}">Bỏ hoãn</button></div>` : '';
  return `<div class="ask-card in tbao">${head}${body}${may}${boHoan}</div>`;
}

function hosoHtml(): string {
  const l = S.live;
  if (isLd()) return ldHosoHtml();
  if (!S.data.length) return ldOtherHtml() + phuHtml() + `<div class="empty">${ic('doc')}<button class="btn pri" data-a="import">${ic('up')}Nạp Excel</button></div>`;
  const id = curId();
  const tb = tbOf(id)!;
  const r = recOf(id);
  const ask = needsYou(id);
  const vm = stepsOf(tb, r, S.done, { ask });
  const total = S.data.length;
  const nDone = S.data.filter((x) => (S.stage[String(x.tb)] || {}).xong).length;
  const busy = !!l && l.running && followsEngine(id);

  const sp = speedOf(S.data, S.stage, S.time);
  const batch = `<div class="batch"><div class="row"><b>${nDone}</b><span class="of">/ ${total}</span>${sp.avg != null ? `<span class="spd">${fmtDur(sp.avg)} / hồ sơ${sp.left ? ` · còn ${fmtDur(sp.left)}` : ''}</span>` : ''}</div><div class="bar"><i style="width:${total ? (nDone / total) * 100 : 0}%"></i></div></div>`;

  const tms = stepMs(S.time[id!]);
  const steps = `<ol class="steps">${vm.steps
    .map((s, i) => `<li class="${s.state === 'todo' ? '' : s.state}"><span class="n">${s.state === 'done' ? ic('check') : i + 1}</span>${s.label}${tms[i] >= 1000 ? `<span class="tm">${fmtClock(tms[i])}</span>` : ''}</li>`)
    .join('')}</ol>`;

  let askCard = '';
  const lines = followsEngine(id) ? askLines(l) : [];
  if (vm.hoan || ask || lines.some((x) => x.acts && x.acts.length)) askCard = thongBaoHtml(id!, r, !!vm.hoan, lines);

  const tasks = vm.tasks.length
    ? `<div class="tasks">${vm.tasks
        .map((t) => {
          const opened = t.open && S.open.has(t.open);
          const row = `<span class="st">${t.state === 'done' ? ic('check') : t.state === 'ask' ? '!' : ''}</span><span class="lb">${t.label}</span>${t.value ? `<span class="v">${t.value}</span>` : ''}${
            t.open ? `<span class="chev">${ic(opened ? 'down' : 'right')}</span>` : ''
          }`;
          const cls = `task ${t.state === 'todo' ? '' : t.state}${t.state === 'now' && busy ? ' spin' : ''}`;
          return t.open ? `<button class="${cls}" data-a="open" data-k="${t.open}" aria-expanded="${!!opened}">${row}</button>${opened ? subHtml(tb, t.open, r) : ''}` : `<div class="${cls}">${row}</div>`;
        })
        .join('')}</div>`
    : '';

  const who = whoOf(tb);
  const nThua = (tb.thua || []).length;
  const meta = [tb.soBienNhan, nThua ? `${nThua} thửa` : '', vm.xong ? hm(r.xong) : ''].filter(Boolean).join(' · ');
  const card = `<div class="card tb"><div class="tb-head"><div class="tb-id"><div class="no">TB ${esc(tb.tb)}</div>${who ? `<div class="who">${esc(who)}</div>` : ''}${
    meta ? `<div class="meta">${esc(meta)}</div>` : ''
  }</div><button class="icon-btn" data-a="more" aria-label="Đánh dấu">${ic('more')}</button><button class="icon-btn" data-a="prev" aria-label="TB trước">${ic('left')}</button><button class="icon-btn" data-a="next" aria-label="TB sau">${ic('right')}</button></div>${steps}${askCard}${tasks}</div>`;

  const log = S.logOpen && l && l.result.length ? `<div class="card logcard"><div class="lines">${linesHtml(l.result)}</div></div>` : '';
  return capHtml() + batch + ldOtherHtml() + phuHtml() + card + log + queueHtml(id);
}

// ---------- vẽ: Danh sách ----------
const started = (r: StageRec): boolean => !!(r.tn || r.tnClick || r.cv || r.don || r.ld || stepIndex(r) > 0);
function inFilter(tb: Tb, f: Filter): boolean {
  const r = S.stage[String(tb.tb)] || {};
  if (f === 'xong') return !!r.xong;
  if (f === 'hoan') return !!r.hoan && !r.xong;
  if (f === 'loi') return hasError(r);
  if (f === 'dang') return started(r) && !r.xong && !r.hoan;
  return true;
}
function matchQ(tb: Tb, q: string): boolean {
  if (!q) return true;
  const fold = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const hay = fold([tb.tb, tb.soBienNhan, whoOf(tb), ...(tb.chu || []).map((c) => c.hoTen), ...(tb.thua || []).map((t) => `${t.soTo}.${t.soThua}`)].join(' '));
  return fold(q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}
function chipsHtml(): string {
  const defs: [Filter, string][] = [['all', 'Tất cả'], ['dang', 'Đang làm'], ['xong', 'Xong'], ['hoan', 'Hoãn'], ['loi', 'Lỗi']];
  return defs
    .map(([f, label]) => {
      const tbs = S.data.filter((x) => inFilter(x, f));
      // ô Xong ghi thêm số thửa của các TB đã xong (người dùng 05/12)
      const thua = f === 'xong' ? `<i>${tbs.reduce((n, x) => n + (x.thua || []).length, 0).toLocaleString('vi-VN')} thửa</i>` : '';
      return `<button class="chip${S.filter === f ? ' on' : ''}" data-a="chip" data-f="${f}"><b>${tbs.length}</b><span>${label}${thua}</span></button>`;
    })
    .join('');
}
/** một dòng hồ sơ: số TB, người nộp, số thửa + đang ở đâu, năm vạch bước */
/** dòng TB ở Danh sách: tiêu đề của thẻ Tạm hoãn; bạn tự hoãn có ghi lý do thì hiện lý do đó */
function hoanNgan(id: string, r: StageRec): string {
  const t = thongBaoHoan(r.hoan!.lyDo, loiMoi(id, r), r.hoan!.by);
  return r.hoan!.by === 'tay' && t.cau ? t.cau.replace(/\.$/, '') : t.tieuDe;
}

function rowHtml(tb: Tb, cur: string | null): string {
  const id = String(tb.tb);
  const r = S.stage[id] || {};
  const passed = stepsDone(r);
  const at = r.xong ? 5 : stepIndex(r);
  const err = hasError(r);
  const bars = STEP_KEYS.map((_, i) => {
    if (r.xong || passed[i] || i < at) return '<i class="d"></i>';
    if (i !== at) return '<i></i>';
    return r.hoan ? '<i class="a"></i>' : err ? '<i class="e"></i>' : started(r) ? '<i class="n"></i>' : '<i></i>';
  }).join('');
  const n = (tb.thua || []).length;
  const tail = r.xong ? hm(r.xong) : r.hoan ? hoanNgan(id, r) : started(r) && at < 5 ? STEP_LABEL[STEP_KEYS[at]] : '';
  const sub = [n ? `${n} thửa` : '', tail].filter(Boolean).join(' · ');
  return `<button class="item${id === cur ? ' cur' : ''}" data-a="tb" data-tb="${esc(id)}"><span class="no">${esc(id)}</span><span class="nm">${esc(whoOf(tb))}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="mini">${bars}</span></button>`;
}
function listHtml(): string {
  const cur = curId();
  const rows = S.data.filter((x) => inFilter(x, S.filter) && matchQ(x, S.q));
  if (!rows.length) return '';
  if (S.filter === 'hoan') return nhomHoanHtml(rows, cur);
  return `<div class="card list">${rows.map((tb) => rowHtml(tb, cur)).join('')}</div>`;
}
/** (11/12) TB tạm hoãn gom theo nhóm lý do; mỗi nhóm một nút Bỏ hoãn cả nhóm */
function nhomCua(rows: Tb[]): Map<NhomHoan, Tb[]> {
  const by = new Map<NhomHoan, Tb[]>();
  for (const tb of rows) {
    const id = String(tb.tb);
    const r = S.stage[id] || {};
    // theo đúng câu hiện ở dòng TB (lý do + câu lỗi thật của lần chạy)
    const k = nhomHoan(r.hoan && { ...r.hoan, lyDo: hienLyDo(r.hoan.lyDo, loiMoi(id, r)).text });
    by.set(k, [...(by.get(k) || []), tb]);
  }
  return by;
}
function nhomHoanHtml(rows: Tb[], cur: string | null): string {
  const by = nhomCua(rows);
  return NHOM_HOAN.filter((n) => by.has(n.k))
    .map((n) => {
      const l = by.get(n.k)!;
      return `<div class="card list"><div class="lh"><span>${n.label} · ${l.length}</span><button class="btn lh-btn" data-a="unhoanNhom" data-g="${n.k}">Bỏ hoãn</button></div>${l.map((tb) => rowHtml(tb, cur)).join('')}</div>`;
    })
    .join('');
}
/** màn Hồ sơ: các TB chưa xong kế tiếp TB đang xem (hết danh sách thì vòng lại đầu), để không phải sang Danh sách */
const QUEUE_MAX = 8;
function queueHtml(id: string | null): string {
  const i = S.data.findIndex((x) => String(x.tb) === id);
  const rest = [...S.data.slice(i + 1), ...S.data.slice(0, Math.max(i, 0))].filter((x) => String(x.tb) !== id && !(S.stage[String(x.tb)] || {}).xong);
  if (!rest.length) return '';
  return `<div class="card list"><div class="lh"><span>Hàng chờ</span>${rest.length}</div>${rest.slice(0, QUEUE_MAX).map((tb) => rowHtml(tb, null)).join('')}</div>`;
}

// ---------- vẽ: Tệp ----------
function tepHtml(): string {
  const used = new Set<string>();
  const rows = S.data
    .map((tb) => {
      const pairs = tbPairs(tb);
      if (!pairs.length) return '';
      const r = S.stage[String(tb.tb)] || {};
      const p = scanPick(pairs, S.scanQ);
      [p.don, p.tbxn, ...p.extra].forEach((x) => x && used.add(x.id));
      const sent = !!(r.quet || r.trk || r.tra || r.xong);
      if (!sent && !p.don && !p.tbxn && !S.scanQ.length) return '';
      const tag = (x: ScanQEntry | null, label: string) => `<span class="tag${sent ? ' sent' : x ? '' : ' miss'}">${label}</span>`;
      return `<div class="frow"><span class="no">${esc(tb.tb)}</span><span class="nm">${esc(whoOf(tb))}</span>${tag(p.don, 'DDK')}${tag(p.tbxn, 'TBXN')}</div>`;
    })
    .join('');
  const rest = S.scanQ.filter((x) => !used.has(x.id));
  const orphan = rest.length
    ? `<div class="card list">${rest
        .map((x) => `<div class="frow"><span class="no"></span><span class="nm">${esc(x.name)}</span><span class="tag miss">${x.kind === 'don' ? 'DDK' : 'TBXN'}</span><button class="icon-btn" data-a="delFile" data-id="${esc(x.id)}" aria-label="Bỏ tệp">${ic('x')}</button></div>`)
        .join('')}</div>`
    : '';
  const clear = S.scanQ.length ? `<div class="tools"><button class="btn" data-a="clearFiles">${ic('trash')}Xóa hàng chờ</button></div>` : '';
  return `<button class="drop" id="drop" data-a="pickDir">${ic('up')}<b>${S.busy ? esc(S.busy) : 'Thả thư mục PDF'}</b>${S.scanQ.length && !S.busy ? `<span>${S.scanQ.length} tệp · ${mb(S.scanQ.reduce((a, x) => a + (x.size || 0), 0))}</span>` : ''}</button>${rows ? `<div class="card list">${rows}</div>` : ''}${orphan}${clear}`;
}

// ---------- vẽ: Cài đặt ----------
function caidatHtml(): string {
  const o = opts();
  const text = (k: keyof Opts, label: string, ph = '') => `<label class="set"><span class="lb">${label}</span><input type="text" data-k="${k}" value="${esc(o[k] || '')}" placeholder="${esc(ph)}" spellcheck="false" autocomplete="off"></label>`;
  const tog = (k: keyof Opts, label: string, def: boolean) => `<button class="set" data-a="tog" data-k="${k}" data-def="${def ? 1 : 0}" role="switch" aria-checked="${on(k, def)}"><span class="lb">${label}</span><span class="sw${on(k, def) ? ' on' : ''}"><i></i></span></button>`;
  const seg = (k: keyof Opts, label: string, cur: string, items: [string, string][]) =>
    `<div class="set${items.length > 3 ? ' wide' : ''}"><span class="lb">${label}</span><span class="seg">${items.map(([v, t]) => `<button data-a="seg" data-k="${k}" data-v="${v}" class="${cur === v ? 'on' : ''}">${t}</button>`).join('')}</span></div>`;
  const row = (a: string, label: string, val = '') => `<button class="set" data-a="${a}"><span class="lb">${label}</span>${val ? `<span class="val">${esc(val)}</span>` : ''}<span class="chev">${ic('right')}</span></button>`;

  // (06/12) số tab VBDLIS chạy Tự động cùng lúc: Tự động = theo số TB còn lại, không quá mức máy chịu được
  const nav = navigator as Navigator & { deviceMemory?: number };
  const tabMax = maxTabChay(nav.deviceMemory, nav.hardwareConcurrency);
  const soCur = S.soTab === 'auto' ? 'auto' : String(Math.min(tabMax, Math.max(1, Number(S.soTab) || 1)));
  const soItems: [string, string][] = [['auto', 'Tự động'], ...Array.from({ length: tabMax }, (_, i): [string, string] => [String(i + 1), String(i + 1)])];
  const soTabRow = !NHIEU_TAB_BAT || tabMax < 2 ? '' : `<div class="set${soItems.length > 3 ? ' wide' : ''}"><span class="lb">Số tab chạy</span><span class="seg">${soItems.map(([v, t]) => `<button data-a="soTab" data-v="${v}" class="${soCur === v ? 'on' : ''}">${t}</button>`).join('')}</span></div>`;
  const acc = `<section class="grp"><h3>Tài khoản nhận</h3><div class="card rows">${text('ctCV', 'Chuyên viên')}${text('ctLD', 'Lãnh đạo')}${isLd() ? text('ctB4', 'Bước 4', String(o.ctCV || '')) : ''}</div></section>`;
  const auto = isLd()
    ? `<section class="grp"><h3>Tự động</h3><div class="card rows">${tog('ldLoop', 'Chạy liên tục', true)}<label class="set"><span class="lb">Chờ (giây)</span><input type="number" data-k="ldWait" min="15" step="5" value="${Math.max(15, Number(o.ldWait) || 60)}"></label>${text('ldBuoc', 'Bước nhận')}${tog('goiThang', 'Gọi thẳng API', true)}${tog('thuThucThi', 'Dừng trước Thực thi', false)}${tog('tuCaptcha', 'Tự giải CAPTCHA', true)}${tog('amBao', 'Tiếng báo', true)}</div></section>`
    : `<section class="grp"><h3>Tự động</h3><div class="card rows">${seg('tocDo', 'Tốc độ', String(o.tocDo || 'vua'), [['ratnhanh', 'Rất nhanh'], ['nhanh', 'Nhanh'], ['vua', 'Vừa'], ['cham', 'Chậm'], ['ratcham', 'Rất chậm']])}${soTabRow}${seg('thuaTN', 'Thửa lúc tiếp nhận', o.thuaTN === 'tatca' ? 'tatca' : 'dau', [['dau', 'Thửa đầu'], ['tatca', 'Tất cả']])}${tog('lienMach', 'Liền mạch', true)}${tog('tuSangTB', 'Tự sang TB sau', true)}${tog('tuLuuChu', 'Tự lưu chủ', true)}${tog('tuHsq', 'Tự tải hồ sơ quét', true)}${tog('tuQT', 'Tự làm Quy trình', true)}${tog('tuLaiHoan', 'Tự làm lại TB hoãn', true)}${tog('tuISO', 'Tự Kết ISO', true)}${tog('goiThang', 'Gọi thẳng API', true)}${tog('thuThucThi', 'Dừng trước Thực thi', false)}${tog('tuCaptcha', 'Tự giải CAPTCHA', true)}${tog('enterLuu', 'Enter để lưu', true)}${tog('amBao', 'Tiếng báo', true)}</div></section>`;
  const data = `<section class="grp"><h3>Dữ liệu</h3><div class="card rows">${row('import', 'Nạp Excel', S.data.length ? `${S.data.length} TB` : '')}${row('exportD', 'Xuất dữ liệu')}${row('report', 'Báo cáo bàn giao')}${row('backup', 'Sao lưu tiến độ', S.bakAt ? hm(S.bakAt) : '')}${row('restore', 'Khôi phục tiến độ')}${row('newDot', 'Đợt mới')}${row('dots', 'Đợt cũ', S.dots.length ? String(S.dots.length) : '')}${row('clearData', 'Xóa dữ liệu')}</div></section>`;
  const about = `<div class="card rows"><div class="set"><span class="lb">Phiên bản</span><span class="val">${esc(chrome.runtime.getManifest().version)}</span></div>${row('capNhat', 'Cập nhật', S.capNhat ? 'Bản mới' : '')}<button class="set" data-a="tuCapNhat" role="switch" aria-checked="${S.tuCapNhat}"><span class="lb">Tự cập nhật</span><span class="sw${S.tuCapNhat ? ' on' : ''}"><i></i></span></button><button class="set" data-a="mauBat" role="switch" aria-checked="${S.mauBat}"><span class="lb">Ghi lệnh mẫu</span><span class="sw${S.mauBat ? ' on' : ''}"><i></i></span></button>${S.mauN ? row('mauXuat', 'Xuất lệnh mẫu', String(S.mauN)) : ''}</div>`;
  const g = S.ghim;
  const pinTab = S.live && S.live.tabId != null ? S.live.tabId : null;
  const ghimRows = !g
    ? `<button class="set" data-a="ghim"${pinTab == null ? ' disabled' : ''}><span class="lb">Ghim tab này</span>${pinTab == null ? '<span class="val">Chưa mở VBDLIS</span>' : ''}<span class="chev">${ic('right')}</span></button>`
    : (g.tabId == null ? row('moGhim', 'Mở lại tab') : row('goGhim', 'Tab đã ghim', g.het ? 'Hết phiên' : hm(g.at))) + row('boGhim', 'Bỏ ghim');
  const pin = `<section class="grp"><h3>Ghim tài khoản</h3><div class="card rows">${ghimRows}</div></section>`;
  const role = `<div class="seg role"><button data-a="role" data-v="cv" class="${isLd() ? '' : 'on'}">Chuyên viên</button><button data-a="role" data-v="ld" class="${isLd() ? 'on' : ''}">Lãnh đạo</button></div>`;
  return role + acc + pin + auto + data + about;
}

// ---------- hộp hỏi ----------
function sheetHtml(s: Sheet): string {
  const kv = s.kv ? `<div class="kv">${s.kv.map(([k, v]) => `<span>${esc(k)}</span><b>${esc(v)}</b>`).join('')}</div>` : '';
  const box = s.input ? `<input type="${s.input.type || 'text'}" id="sheetIn" value="${esc(s.input.value)}" placeholder="${esc(s.input.placeholder || '')}" autocomplete="off">` : '';
  const input = s.input && s.input.label ? `<label class="fld"><span>${esc(s.input.label)}</span>${box}</label>` : box;
  const btns = s.btns.map((b, i) => `<button class="btn${b.pri ? ' pri' : ''}${b.bad ? ' bad' : ''}" data-a="sheet" data-i="${i}">${esc(b.label)}</button>`).join('');
  return `<div class="sheet" role="dialog" aria-modal="true"><h2>${esc(s.title)}</h2>${s.text ? `<div class="q">${esc(s.text)}</div>` : ''}${kv}${input}<div class="${s.col ? 'col' : 'btns'}">${btns}</div></div>`;
}

// ---------- vẽ tất cả ----------
let raf = 0;
function render() {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    pickLive();
    if (S.xem) S.live = null; // xem đợt cũ: không theo máy điền, không gửi lệnh
    if (S.pin != null && S.live && String(S.live.cur) !== String(S.pinCur)) S.pin = null; // máy điền sang TB khác → xem theo máy
    checkAsks();
    // trang VBDLIS vừa báo lỗi script (hộp “Nội dung lỗi” – tiện ích đã không cho hiện, máy điền chạy tiếp)
    const pe = S.live && S.live.pageErr;
    if (pe && pe.at > S.pageErrAt) {
      S.pageErrAt = pe.at;
      if (Date.now() - pe.at < 15000) toast('VBDLIS báo lỗi trang · đã tự đóng');
    }
    if ((isLd() || S.xem) && S.view === 'tep') S.view = 'hoso'; // Lãnh đạo / xem đợt cũ không có màn Tệp
    patch($('nav'), navHtml());
    patch($('foot'), footHtml());
    patch($('act'), actHtml());
    const body = $('body');
    if (body.dataset.view !== S.view) {
      body.dataset.view = S.view;
      cache.delete(body);
      $('scroll').scrollTop = 0;
    }
    const lv = S.view === 'ds' ? ldv() : null;
    if (S.view === 'ds' && isLd() && !lv) patch(body, `<div class="empty">${ic('list')}</div>`);
    else if (S.view === 'ds') {
      patch(body, `<label class="search">${ic('search')}<input id="q" type="search" placeholder="${lv ? 'TB, tên, tờ.thửa' : 'Số TB, tên, tờ.thửa'}" autocomplete="off"></label><div class="chips" id="chips"></div><div id="list"></div>`);
      const q = $('q') as HTMLInputElement;
      if (q && q.value !== S.q && document.activeElement !== q) q.value = S.q;
      patch($('chips'), lv ? ldChipsHtml(lv) : chipsHtml());
      patch($('list'), lv ? ldListHtml(lv) : listHtml());
    } else patch(body, S.view === 'hoso' ? hosoHtml() : S.view === 'tep' ? tepHtml() : caidatHtml());
    const scrim = $('scrim');
    scrim.hidden = !S.sheet;
    patch(scrim, S.sheet ? sheetHtml(S.sheet) : '');
    if (S.sheet && S.sheet.input && document.activeElement !== $('sheetIn')) ($('sheetIn') as HTMLInputElement | null)?.focus();
  });
}

// ---------- việc ----------
function download(name: string, data: string | Uint8Array, type: string) {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function doImport(files: File[]) {
  if (!files.length) return;
  const st = await chrome.storage.local.get(['tbData', 'tbDeleted', 'tbDone', 'tbCur', 'tbRecv', 'tbCurBy', 'tbStage']);
  const r = await importFiles(files as any, st as any);
  if (r.write) {
    const { summary, ...write } = r.write;
    await chrome.storage.local.set(write);
    toast(`+${summary.added.length} TB · sửa ${summary.updated.length} · giữ ${summary.kept.length}${r.bad ? '\n' + plain(r.text) : ''}`, r.bad);
  } else toast(plain(r.text), true);
}

async function doBackup() {
  const st = await chrome.storage.local.get(['tbStage', 'tbTpl', 'tbData', kOpts()]);
  const b = buildBackup({ stage: (st.tbStage as any) || {}, tpl: (st.tbTpl as any) || {}, data: (st.tbData as any) || [], opts: (st[kOpts()] as any) || {} });
  download(b.name, b.text, 'application/json');
  await chrome.storage.local.set({ tbBakAt: Date.now() });
}

async function doRestore(file: File | undefined) {
  if (!file) return;
  try {
    const bak = parseBackup(await file.text());
    const st = await chrome.storage.local.get(['tbStage', 'tbTpl', 'tbTplDel']);
    const m = mergeStage(st.tbStage as any, bak.tienDo);
    const t = mergeTplRestore(st.tbTpl as any, st.tbTplDel as any, bak.mauTruong);
    await chrome.storage.local.set({ tbStage: m.stage, ...(t.tplAdd ? { tbTpl: t.tpl } : {}) });
    toast(`+${m.add} TB · bổ sung ${m.upd}`);
  } catch (e: any) {
    toast(String((e && e.message) || e), true);
  }
}

async function addScan(files: File[]) {
  const pdfs = files.filter((f) => isScanFile(f));
  if (!pdfs.length) return toast('Không có tệp PDF', true);
  const { good, bad } = intakeScanFiles(pdfs as any[], S.data);
  let added = 0;
  let same = 0;
  let i = 0;
  const chuaKy: string[] = []; // file đơn (DDK) chưa ký số
  try {
    for (const g of good) {
      S.busy = `${++i} / ${good.length}`;
      render();
      const f = g.f as unknown as File;
      let q = validScanQ((await chrome.storage.local.get('scanQ')).scanQ);
      if (isQueued(q, f.name, g.pairs, f.size)) {
        same++;
        continue;
      }
      const id = newScanId();
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (g.kind === 'don' && !pdfSigned(bytes)) chuaKy.push(g.dirTb ? `TB ${g.dirTb}` : f.name);
      await chrome.storage.local.set({ [SCANF + id]: scanFileValue(f.type, bytesToB64(bytes)) });
      q = validScanQ((await chrome.storage.local.get('scanQ')).scanQ); // máy điền có thể vừa lấy bớt tệp
      const m = mergeScanQ(q, [queueEntryFor(g, f, id)]);
      await chrome.storage.local.set({ scanQ: m.queue });
      if (m.dropIds.length) await chrome.storage.local.remove(m.dropIds.map((x) => SCANF + x));
      added += m.added;
    }
  } catch (e: any) {
    toast(String((e && e.message) || e), true);
  }
  S.busy = '';
  render();
  const note = [`+${added} tệp`, same ? `đã có ${same}` : '', bad.length ? `bỏ ${bad.length}` : ''].filter(Boolean).join(' · ');
  const ky = chuaKy.length ? `${chuaKy.length} đơn chưa ký số, VBDLIS sẽ không cho Lưu kho: ${chuaKy.slice(0, 6).join(', ')}${chuaKy.length > 6 ? '…' : ''}` : '';
  const more = [...bad.slice(0, 4), ky].filter(Boolean);
  toast(more.length ? `${note}\n${more.join('\n')}` : note, more.length > 0);
}

async function removeScan(ids: string[] | null) {
  const q = validScanQ((await chrome.storage.local.get('scanQ')).scanQ);
  const gone = ids === null ? q : q.filter((x) => ids.includes(x.id));
  await chrome.storage.local.set({ scanQ: q.filter((x) => !gone.includes(x)) });
  if (gone.length) await chrome.storage.local.remove(gone.map((x) => SCANF + x.id));
}

/** thư mục kéo thả → mọi tệp bên trong (kèm đường dẫn để nhận thư mục “TB <số>”) */
async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  const out: File[] = [];
  const walk = async (entry: any, path: string): Promise<void> => {
    if (!entry) return;
    if (entry.isFile) {
      const f: File = await new Promise((res, rej) => entry.file(res, rej));
      (f as any).__path = path + f.name;
      out.push(f);
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      for (;;) {
        const batch: any[] = await new Promise((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const e of batch) await walk(e, path + entry.name + '/');
      }
    }
  };
  const entries = [...dt.items].map((it) => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null));
  if (entries.some(Boolean)) for (const e of entries) await walk(e, '');
  else out.push(...dt.files);
  return out;
}

function stageSheet(id: string) {
  const r = recOf(id);
  const go = (v: 'chua' | 'tn' | 'xong' | 'hoan', extra: Partial<{ confirm: boolean[]; reason: string }> = {}) => void send({ cmd: 'stage', tb: id, v, ...extra }, true);
  const btns: Sheet['btns'] = [];
  if (r.tn || r.don || r.tnClick) {
    btns.push({ label: 'Chưa xong · giữ dấu tiếp nhận', run: () => go('chua', { confirm: [true] }) });
    btns.push({ label: 'Chưa xong · xóa hết dấu', bad: true, run: () => go('chua', { confirm: [false, true] }) });
  } else btns.push({ label: 'Chưa xong', run: () => go('chua') });
  btns.push(
    { label: 'Đã chuyển lãnh đạo', run: () => go('tn') },
    { label: 'Xong', run: () => go('xong') },
    {
      label: 'Tạm hoãn',
      run: () => {
        S.sheet = { title: `Tạm hoãn TB ${id}`, input: { value: '', placeholder: 'Lý do' }, btns: [{ label: 'Hủy' }, { label: 'Tạm hoãn', pri: true, run: (input) => go('hoan', { reason: input.trim() }) }] };
      },
    },
    { label: 'Hủy' }
  );
  S.sheet = { title: `TB ${id}`, col: true, btns };
}

/** Báo cáo Bàn giao Kê khai đăng ký (.xlsx đúng mẫu nhập của hệ thống): chọn hồ sơ đã trả hay tất cả */
function reportSheet() {
  if (!S.data.length) return;
  const c = baoCaoCount(S.data, S.stage);
  const run = (chi: 'xong' | 'tatca') => (ngayTB: string) => {
    const f = baoCaoFile(S.data, S.stage, { chi, ngayTB, err: S.err });
    download(f.name, f.bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    toast(`${f.tb} hồ sơ · ${f.n} thửa${f.hoan ? ` · ${f.hoan} hoãn, lỗi` : ''}`);
  };
  const btns: Sheet['btns'] = [];
  if (c.xong.thua) btns.push({ label: `Đã trả · ${c.xong.tb} hồ sơ · ${c.xong.thua} thửa`, pri: true, run: run('xong') });
  btns.push({ label: `Tất cả · ${c.tatca.tb} hồ sơ · ${c.tatca.thua} thửa`, pri: !c.xong.thua, run: run('tatca') }, { label: 'Hủy' });
  S.sheet = { title: 'Báo cáo bàn giao', input: { value: '', type: 'date', label: 'Ngày thông báo' }, col: true, btns };
}

// ---------- đợt (người dùng 05/12: đợt mới làm sạch, đợt cũ vẫn mở xem lại được) ----------
function newDotSheet() {
  if (!S.data.length) return toast('Chưa có dữ liệu', true);
  if (S.live && S.live.running) return toast('Đang chạy', true);
  const t = tomTatDot(S.data, S.stage);
  const n = t.chuaXong.length;
  const btns: Sheet['btns'] = [];
  if (n) btns.push({ label: `Lưu, giữ ${n} TB chưa xong`, pri: true, run: (ten) => doNewDot(ten, true) });
  btns.push({ label: 'Lưu, làm sạch hết', pri: !n, bad: !!n, run: (ten) => doNewDot(ten, false) }, { label: 'Hủy' });
  S.sheet = {
    title: 'Đợt mới',
    kv: [
      ['Đợt đang làm', `${t.soTB} TB · ${t.soThua.toLocaleString('vi-VN')} thửa`],
      ['Xong', String(t.xong)],
      ['Chưa xong', String(n)],
    ],
    input: { value: tenDotGoiY(S.stage), label: 'Tên đợt cũ' },
    col: true,
    btns,
  };
}

async function doNewDot(ten: string, giu: boolean) {
  if (S.live && S.live.running) return toast('Đang chạy', true);
  const st = await chrome.storage.local.get(['tbData', 'tbStage', 'tbDone', 'tbCur', 'tbRecv', 'tbCurBy', 'tbDeleted', 'vdnErr', 'vdnTime', DOT_DS]);
  const r = batDauDotMoi(st as any, ten, giu);
  const k = dotKey(r.snap.meta.id);
  await chrome.storage.local.set({ [k]: r.snap, [DOT_DS]: [r.snap.meta, ...dsDot(st[DOT_DS])] });
  if (!(await chrome.storage.local.get(k))[k]) return toast('Không lưu được đợt cũ', true); // chưa lưu chắc thì không làm sạch
  await chrome.storage.local.set(r.write);
  if (!giu) await removeScan(null);
  S.pin = null;
  S.filter = 'all';
  toast(`Đã lưu ${r.snap.meta.ten} · còn ${r.giuLai.length} TB`);
}

function dotsSheet() {
  if (!S.dots.length) return toast('Chưa có đợt cũ');
  S.sheet = {
    title: 'Đợt cũ',
    col: true,
    btns: [...S.dots.map((d) => ({ label: `${d.ten} · ${d.soTB} TB · ${d.soThua.toLocaleString('vi-VN')} thửa`, run: () => dotSheet(d) })), { label: 'Hủy' }],
  };
}

function dotSheet(d: DotMeta) {
  S.sheet = {
    title: d.ten,
    kv: [
      ['Lưu lúc', hm(d.luc)],
      ['TB', `${d.soTB} · xong ${d.xong}`],
      ['Thửa', d.soThua.toLocaleString('vi-VN')],
    ],
    col: true,
    btns: [
      { label: 'Xem', pri: true, run: () => xemDot(d) },
      { label: 'Xóa', bad: true, run: () => void (S.sheet = { title: `Xóa ${d.ten}`, btns: [{ label: 'Hủy' }, { label: 'Xóa', bad: true, run: () => xoaDot(d) }] }) },
      { label: 'Hủy' },
    ],
  };
}

async function xemDot(d: DotMeta) {
  const k = dotKey(d.id);
  const snap = (await chrome.storage.local.get(k))[k] as DotSnap | undefined;
  if (!snap || !Array.isArray(snap.data)) return toast('Không đọc được đợt này', true);
  if (!S.xem) S.that = { data: S.data, stage: S.stage, done: S.done, time: S.time, err: S.err };
  S.xem = d;
  S.data = snap.data;
  S.stage = snap.stage || {};
  S.done = snap.done || {};
  S.time = snap.time || {};
  S.err = snap.err || {};
  S.pin = null;
  S.q = '';
  S.filter = 'all';
  S.view = 'ds';
}

function thoatXem() {
  const t = S.that;
  if (t) {
    S.data = t.data;
    S.stage = t.stage;
    S.done = t.done;
    S.time = t.time;
    S.err = t.err;
  }
  S.xem = null;
  S.that = null;
  S.pin = null;
  S.q = '';
  S.filter = 'all';
}

async function xoaDot(d: DotMeta) {
  if (S.xem && S.xem.id === d.id) thoatXem();
  const st = await chrome.storage.local.get(DOT_DS);
  await chrome.storage.local.set({ [DOT_DS]: dsDot(st[DOT_DS]).filter((x) => x.id !== d.id) });
  await chrome.storage.local.remove(dotKey(d.id));
  toast(`Đã xóa ${d.ten}`);
}

function autoSheet() {
  const o = opts();
  const kv: [string, string][] = isLd() ? [['Vai trò', 'Lãnh đạo'], ['Bước 4', String(o.ctB4 || o.ctCV || 'chưa đặt')]] : [['Vai trò', 'Chuyên viên'], ['Chuyên viên', String(o.ctCV || 'chưa đặt')], ['Lãnh đạo', String(o.ctLD || 'chưa đặt')]];
  S.sheet = { title: 'Bật Tự động', kv, btns: [{ label: 'Hủy' }, { label: 'Bật', pri: true, run: () => void send({ cmd: 'auto', on: true }) }] };
}

function selectTb(id: string) {
  const l = S.live;
  if (l && !l.running && !isLd()) void send({ cmd: 'tb', tb: id });
  else {
    S.pin = id;
    S.pinCur = l ? l.cur : null;
  }
}

// xem đợt cũ: không cho lệnh máy điền và việc sửa dữ liệu đợt đang làm
const XEM_CHAN = new Set(['auto', 'run', 'stop', 'rec', 'fill', 'bid', 'more', 'import', 'backup', 'restore', 'clearData', 'newDot', 'pickDir', 'delFile', 'clearFiles', 'role']);

/** đưa tab của máy điền (và cửa sổ chứa nó) ra trước */
/** ghim / bỏ ghim / mở lại tab mang kho cookie riêng (bộ chạy nền làm, xem src/background/ghim.ts) */
async function sendGhim(act: 'ghim' | 'bo' | 'mo', tabId?: number) {
  let r: { ok?: boolean; error?: string } | undefined;
  try {
    r = await chrome.runtime.sendMessage({ type: 'vdn-ghim', act, tabId });
  } catch (e) {
    r = { ok: false, error: String((e as Error).message || e) };
  }
  if (!r || !r.ok) toast((r && r.error) || 'Không ghim được', true);
}
async function focusTab(l: Live | null) {
  if (!l || l.tabId == null) return;
  try {
    const t = await chrome.tabs.update(l.tabId, { active: true });
    if (t && t.windowId != null) await chrome.windows.update(t.windowId, { focused: true });
  } catch (e) {}
}

async function onAct(a: string, el: HTMLElement) {
  const l = S.live;
  if (S.xem && XEM_CHAN.has(a)) {
    toast('Đang xem đợt cũ', true);
    return render();
  }
  switch (a) {
    case 'nav':
      S.view = el.dataset.v as View;
      break;
    case 'auto':
      if (!l) break;
      if (l.autoOn) await send({ cmd: 'auto', on: false });
      else if (isLd() ? opts().autoAckLd : opts().autoAck) await send({ cmd: 'auto', on: true });
      else autoSheet();
      break;
    case 'run':
      await send({ cmd: 'run' }, true);
      break;
    case 'stop':
      await send({ cmd: 'stop' });
      break;
    case 'rec':
      if (l) await send({ cmd: 'rec' });
      break;
    case 'prev':
    case 'next': {
      const i = S.data.findIndex((x) => String(x.tb) === curId());
      const t = S.data[i + (a === 'next' ? 1 : -1)];
      if (t) selectTb(String(t.tb));
      break;
    }
    case 'tb':
      selectTb(String(el.dataset.tb));
      S.view = 'hoso';
      break;
    case 'more': {
      const id = curId();
      if (!id) break;
      if (!l) toast('Chưa mở VBDLIS', true);
      else if (l.running) toast('Đang chạy', true);
      else stageSheet(id);
      break;
    }
    case 'open': {
      const k = String(el.dataset.k);
      if (S.open.has(k)) S.open.delete(k);
      else S.open.add(k);
      break;
    }
    case 'fill':
      await send({ cmd: 'fill', kind: el.dataset.kind as 'chu' | 'thua', i: Number(el.dataset.i) }, true);
      break;
    case 'bid':
      await send({ cmd: 'click', bid: String(el.dataset.bid) }, true);
      break;
    case 'log':
      S.logOpen = !S.logOpen;
      break;
    case 'chip':
      S.filter = el.dataset.f as Filter;
      break;
    case 'unhoan1': {
      const id = el.dataset.tb || curId();
      if (!id) break;
      const r = await send({ cmd: 'unhoan', tbs: [id] });
      if (r.ok) toast(r.n ? `Đã bỏ hoãn TB ${id}` : `TB ${id} đang chạy, chưa bỏ hoãn được`);
      break;
    }
    case 'unhoanNhom': {
      const k = String(el.dataset.g) as NhomHoan;
      const n = NHOM_HOAN.find((x) => x.k === k);
      const tbs = (nhomCua(S.data.filter((x) => inFilter(x, 'hoan') && matchQ(x, S.q))).get(k) || []).map((x) => String(x.tb));
      if (!n || !tbs.length) break;
      S.sheet = {
        title: `Bỏ hoãn ${tbs.length} TB · ${n.label}`,
        btns: [
          { label: 'Hủy' },
          {
            label: 'Bỏ hoãn',
            pri: true,
            run: async () => {
              const r = await send({ cmd: 'unhoan', tbs });
              if (r.ok) toast(r.n === tbs.length ? `Đã bỏ hoãn ${r.n} TB` : `Đã bỏ hoãn ${r.n || 0}/${tbs.length} TB`);
            },
          },
        ],
      };
      break;
    }
    case 'ldChip':
      S.ldFilter = el.dataset.f as LdFilter;
      break;
    case 'import':
      ($('pickData') as HTMLInputElement).click();
      break;
    case 'exportP': {
      const f = progressCsvFile(S.data, S.stage);
      download(f.name, f.bytes, 'text/csv');
      break;
    }
    case 'exportD': {
      const f = exportDataCsv(S.data);
      download(f.name, f.bytes, 'text/csv');
      break;
    }
    case 'report':
      reportSheet();
      break;
    case 'goTab':
      await focusTab(S.live);
      break;
    case 'giaiCap':
      await send({ cmd: 'giaiCap' });
      break;
    case 'goPhu':
      await focusTab({ tabId: Number(el.dataset.tab) } as Live);
      break;
    case 'goLd': {
      const o = ldOther();
      await focusTab(o && o.l);
      break;
    }
    case 'backup':
      await doBackup();
      break;
    case 'restore':
      ($('pickBackup') as HTMLInputElement).click();
      break;
    case 'clearData':
      if (!S.data.length) break;
      S.sheet = {
        title: `Xóa ${S.data.length} TB`,
        btns: [
          { label: 'Hủy' },
          {
            label: 'Xóa',
            bad: true,
            run: async () => {
              const st = await chrome.storage.local.get(['tbData', 'tbDeleted', 'tbDone', 'tbCur', 'tbRecv', 'tbCurBy']);
              const { summary, ...write } = removeTbs(st as any, null);
              await chrome.storage.local.set(write);
              await chrome.storage.local.remove(['vdnTime', 'vdnErr']);
              toast(`Đã xóa ${summary.removed.length} TB`);
            },
          },
        ],
      };
      break;
    case 'newDot':
      newDotSheet();
      break;
    case 'dots':
      dotsSheet();
      break;
    case 'xemThoat':
      thoatXem();
      break;
    case 'pickDir':
      ($('pickDir') as HTMLInputElement).click();
      break;
    case 'delFile':
      await removeScan([String(el.dataset.id)]);
      break;
    case 'clearFiles':
      S.sheet = { title: `Xóa ${S.scanQ.length} tệp khỏi hàng chờ`, btns: [{ label: 'Hủy' }, { label: 'Xóa', bad: true, run: () => removeScan(null) }] };
      break;
    case 'ghim': {
      const tabId = S.live && S.live.tabId != null ? S.live.tabId : null;
      if (tabId == null) break;
      S.sheet = { title: S.live && S.live.incog ? 'Chép phiên này sang tab thường' : 'Ghim tài khoản này vào tab', btns: [{ label: 'Hủy' }, { label: 'Ghim', pri: true, run: () => sendGhim('ghim', tabId) }] };
      break;
    }
    case 'boGhim':
      S.sheet = { title: 'Bỏ ghim', btns: [{ label: 'Hủy' }, { label: 'Bỏ ghim', bad: true, run: () => sendGhim('bo') }] };
      break;
    case 'moGhim':
      await sendGhim('mo');
      break;
    case 'capNhat': {
      // (06/12) tải lại tiện ích (bản trên đĩa); ghim tài khoản giữ nguyên. Máy đang làm dở ở tab nào thì hỏi trước
      const ban = Object.values(S.lives).some((l) => liveBan(l));
      const now = () => chrome.runtime.sendMessage({ type: 'vdn-capnhat', act: 'now' }).catch(() => {});
      if (ban) S.sheet = { title: 'Máy đang chạy', btns: [{ label: 'Hủy' }, { label: 'Cập nhật', pri: true, run: now }] };
      else await now();
      break;
    }
    case 'soTab': {
      const v = String(el.dataset.v || '1');
      S.soTab = v === 'auto' ? 'auto' : Math.max(1, Number(v) || 1);
      await chrome.storage.local.set({ [K_SOTAB]: S.soTab });
      await chrome.storage.session.remove([K_PHANH, K_PHU_LOI]); // chọn lại số tab = bỏ phanh, thử mở lại
      break;
    }
    case 'mauBat': {
      // bật = ghi lại từ đầu (xóa lệnh của lần ghi trước)
      if (!S.mauBat) {
        const cu = Object.keys(await docMau());
        if (cu.length) await chrome.storage.local.remove(cu);
      }
      S.mauBat = !S.mauBat;
      await chrome.storage.local.set({ mauBat: S.mauBat ? Date.now() : 0 });
      break;
    }
    case 'mauXuat': {
      const m = await docMau();
      const ds = Object.keys(m).map((k) => JSON.parse(String(m[k])));
      ds.sort((x, y) => x.at - y.at);
      download(`lenh-mau-vbdlis-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(ds, null, 1), 'application/json');
      break;
    }
    case 'tuCapNhat':
      S.tuCapNhat = !S.tuCapNhat;
      await chrome.storage.local.set({ tuCapNhat: S.tuCapNhat });
      break;
    case 'goGhim':
      if (S.ghim && S.ghim.tabId != null) await focusTab({ tabId: S.ghim.tabId } as Live);
      break;
    case 'role': {
      const v = el.dataset.v === 'ld' ? 'ld' : 'cv';
      if ((isLd() ? 'ld' : 'cv') !== v) await setOpt({ vaiTro: v, tuDong: false }); // đổi vai trò thì tắt Tự động, như bản cũ
      break;
    }
    case 'seg':
      await setOpt({ [String(el.dataset.k)]: el.dataset.v });
      break;
    case 'tog': {
      const k = String(el.dataset.k) as keyof Opts;
      await setOpt({ [k]: !on(k, el.dataset.def === '1') });
      break;
    }
    case 'sheet': {
      const s = S.sheet;
      const b = s && s.btns[Number(el.dataset.i)];
      const input = (($('sheetIn') as HTMLInputElement | null)?.value || '').trim();
      S.sheet = null;
      if (b && b.run) await b.run(input);
      break;
    }
  }
  render();
}

// (23/12) lệnh mẫu đã ghi: mỗi lệnh một khóa mauLenh:<lúc>-<thứ tự>
const K_MAU = 'mauLenh:';
async function docMau(): Promise<Record<string, unknown>> {
  const all: Record<string, unknown> = await (chrome.storage.local.get as any)(null);
  return Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(K_MAU)));
}

// ---------- khởi động ----------
async function load() {
  const st = await chrome.storage.local.get(['tbData', 'tbStage', 'tbDone', 'tbOpts', 'tbOptsAn', 'scanQ', 'tbBakAt', 'tbCur', 'vdnTime', 'vdnErr', DOT_DS]);
  S.dots = dsDot(st[DOT_DS]);
  S.time = (st.vdnTime as TimeMap) || {};
  S.err = (st.vdnErr as any) || {};
  S.data = (st.tbData as Tb[]) || [];
  S.stage = (st.tbStage as any) || {};
  S.done = (st.tbDone as any) || {};
  S.optsN = (st.tbOpts as Opts) || {};
  S.optsAn = (st.tbOptsAn as Opts) || {};
  S.scanQ = validScanQ(st.scanQ);
  S.bakAt = Number(st.tbBakAt) || 0;
  S.tbCur = st.tbCur == null ? null : String(st.tbCur);
  const ses: Record<string, unknown> = (await (chrome.storage.session.get as any)(null)) || {};
  for (const [k, v] of Object.entries(ses)) if (k.startsWith('live:') && v) S.lives[k] = v as Live;
  S.ghim = (ses.ghimTt as GhimTt) || null;
  S.capNhat = (ses.capNhat as CapNhat) || null;
  S.tuCapNhat = (await chrome.storage.local.get('tuCapNhat')).tuCapNhat !== false;
  S.mauBat = !!(await chrome.storage.local.get('mauBat')).mauBat;
  S.mauN = Object.keys(await docMau()).length;
  {
    const so = (await chrome.storage.local.get(K_SOTAB))[K_SOTAB];
    S.soTab = so === 'auto' ? 'auto' : Math.max(1, Number(so) || 1);
    S.phu = (((await chrome.storage.local.get(K_PHU))[K_PHU] as Phu[]) || []).filter(Boolean);
    S.phanh = (ses[K_PHANH] as Phanh) || null;
    S.phuLoi = (ses[K_PHU_LOI] as any) || null;
  }
  // bảng bên đang mở: hỏi bản mới mỗi 30 giây (bộ chạy nền tự tải lại khi máy rảnh nếu bật Tự cập nhật)
  const hoiCn = () => chrome.runtime.sendMessage({ type: 'vdn-capnhat', act: 'check' }).catch(() => {});
  void hoiCn();
  setInterval(hoiCn, 30000);
  try {
    const w = await chrome.windows.getCurrent();
    S.winId = w.id ?? -1;
    S.winIncog = !!w.incognito;
    const [t] = await chrome.tabs.query({ active: true, windowId: S.winId });
    S.activeTab = t && t.id != null ? t.id : -1;
  } catch (e) {}
  // trạng thái còn sót của trang đã tải lại / đóng → hỏi lại từng tab
  for (const l of Object.values(S.lives)) {
    if (l.tabId == null) continue;
    chrome.tabs.sendMessage(l.tabId, { type: 'vdn-cmd', cmd: 'ping' }).catch(() => chrome.storage.session.remove(liveKey(l.tabId!)));
  }
  noiTab();
  render();
}

/** tab VBDLIS mở sẵn từ trước khi nạp tiện ích chưa có máy điền → nhờ bộ chạy nền nạp vào, khỏi tải lại trang */
function noiTab() {
  try {
    void Promise.resolve(chrome.runtime.sendMessage({ type: 'vdn-noi' })).catch(() => {});
  } catch (e) {}
}

chrome.storage.onChanged.addListener((ch, area) => {
  if (area === 'session') {
    if (ch.ghimTt) S.ghim = (ch.ghimTt.newValue as GhimTt) || null;
    if (ch.capNhat) S.capNhat = (ch.capNhat.newValue as CapNhat) || null;
    if (ch[K_PHANH]) S.phanh = (ch[K_PHANH].newValue as Phanh) || null;
    if (ch[K_PHU_LOI]) S.phuLoi = (ch[K_PHU_LOI].newValue as any) || null;
    for (const [k, c] of Object.entries(ch)) {
      if (!k.startsWith('live:')) continue;
      if (c.newValue) S.lives[k] = c.newValue as Live;
      else delete S.lives[k];
    }
  } else if (area === 'local') {
    const d = S.xem && S.that ? S.that : S; // đang xem đợt cũ → đợt đang làm đổi thì giữ lại cho lúc thoát
    if (ch.mauBat) S.mauBat = !!ch.mauBat.newValue;
    for (const [k, c] of Object.entries(ch)) if (k.startsWith(K_MAU)) S.mauN += c.newValue === undefined ? -1 : c.oldValue === undefined ? 1 : 0;
    if (ch.tbData) d.data = (ch.tbData.newValue as Tb[]) || [];
    if (ch.tbStage) d.stage = (ch.tbStage.newValue as any) || {};
    if (ch.tbDone) d.done = (ch.tbDone.newValue as any) || {};
    if (ch[DOT_DS]) S.dots = dsDot(ch[DOT_DS].newValue);
    if (ch.tbOpts) S.optsN = (ch.tbOpts.newValue as Opts) || {};
    if (ch.tbOptsAn) S.optsAn = (ch.tbOptsAn.newValue as Opts) || {};
    if (ch.scanQ) S.scanQ = validScanQ(ch.scanQ.newValue);
    if (ch.tbBakAt) S.bakAt = Number(ch.tbBakAt.newValue) || 0;
    if (ch.vdnTime) d.time = (ch.vdnTime.newValue as TimeMap) || {};
    if (ch.vdnErr) d.err = (ch.vdnErr.newValue as any) || {};
    if (ch.tbCur) S.tbCur = ch.tbCur.newValue == null ? null : String(ch.tbCur.newValue);
    if (ch[K_PHU]) S.phu = ((ch[K_PHU].newValue as Phu[]) || []).filter(Boolean);
    if (ch[K_SOTAB]) S.soTab = ch[K_SOTAB].newValue === 'auto' ? 'auto' : Math.max(1, Number(ch[K_SOTAB].newValue) || 1);
  } else return;
  render();
});
chrome.tabs.onActivated.addListener((info) => {
  if (S.winId >= 0 && info.windowId !== S.winId) return;
  S.activeTab = info.tabId;
  if (!S.lives[liveKey(info.tabId)]) noiTab();
  render();
});

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.id === 'scrim') {
    S.sheet = null;
    return render();
  }
  const el = t.closest<HTMLElement>('[data-a]');
  if (!el || (el as HTMLButtonElement).disabled) return;
  void onAct(String(el.dataset.a), el);
});
document.addEventListener('keydown', (e) => {
  if (!S.sheet) return;
  if (e.key === 'Escape') {
    S.sheet = null;
    render();
  } else if (e.key === 'Enter' && (e.target as HTMLElement).id === 'sheetIn') {
    const i = S.sheet.btns.findIndex((b) => b.pri);
    const b = document.querySelector<HTMLElement>(`[data-a="sheet"][data-i="${i}"]`);
    if (b) b.click();
  }
});
document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id !== 'q') return;
  S.q = t.value;
  render();
});
document.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'pickData') {
    const files = [...(t.files || [])];
    t.value = '';
    void doImport(files);
  } else if (t.id === 'pickBackup') {
    const f = (t.files || [])[0];
    t.value = '';
    void doRestore(f);
  } else if (t.id === 'pickDir' || t.id === 'pickFiles') {
    const files = [...(t.files || [])];
    t.value = '';
    void addScan(files);
  } else if (t.dataset && t.dataset.k) {
    const k = t.dataset.k as keyof Opts;
    let v: unknown = t.value;
    if (k === 'ldWait') v = Math.max(15, parseInt(t.value, 10) || 60);
    else if (k === 'ldBuoc') v = t.value.replace(/\s+/g, ' ').trim();
    else v = t.value.replace(/\s+/g, ''); // tài khoản: không có khoảng trắng
    void setOpt({ [k]: v });
  }
});
// kéo thả: PDF → hàng chờ tệp quét; Excel / CSV / JSON → dữ liệu
document.addEventListener('dragover', (e) => {
  e.preventDefault();
  const d = document.getElementById('drop');
  if (d) d.classList.add('over');
});
document.addEventListener('dragleave', () => document.getElementById('drop')?.classList.remove('over'));
document.addEventListener('drop', async (e) => {
  e.preventDefault();
  document.getElementById('drop')?.classList.remove('over');
  if (!e.dataTransfer) return;
  if (S.xem) return toast('Đang xem đợt cũ', true);
  const files = await filesFromDrop(e.dataTransfer);
  const pdfs = files.filter((f) => isScanFile(f));
  if (pdfs.length) void addScan(pdfs);
  else void doImport(files);
});

void load();
