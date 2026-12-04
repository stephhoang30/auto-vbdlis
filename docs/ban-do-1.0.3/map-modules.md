# VBDLIS Điền Nhanh – Lục Nam 1.0.3: map of injected modules

Source folder: `/Users/stephhoang/Documents/jobs/cdsbn/Bo-cong-cu-Luc-Nam/vbdlis-dien-nhanh-luc-nam-1.0.3/`
All line refs are `file:line` in that folder. Read-only survey; nothing modified.

Call graph (who calls whom):

```
panel.js (isolated world, injected by SW into top frame; shadow host #vbdlis-ln-dien-nhanh-host)
  └─ chrome.runtime.sendMessage({type:'vbdlis-ln-*'})  →  background.js (SW router)
        ├─ fill / scan / act  → executeScript(files:filler.js, allFrames) → window.__vbdlisCl.run(msg) in every frame
        │     └─ fill result has .retry → executeScript(world:MAIN, func:vbdlisPageSetter) → __vbdlisCl.verify(token, methods)
        ├─ select2            → act markSelect (filler) → executeScript(MAIN, vbdlisFireSelect2)
        ├─ arm-file           → executeScript(MAIN, vbdlisArmFile) (hooks HTMLInputElement.prototype.click/showPicker)
        ├─ np-lib             → executeScript(MAIN, files:np-lib.js) → window.__vbd.run(step, args)  (top frame only)
        ├─ rec-inject         → executeScript(files:recorder.js) (also a declared content script)
        └─ beep               → chrome.offscreen (offscreen.html/js, AudioContext)
panel.js ⇄ recorder.js: direct calls to window.__vbdlisClRec (same isolated world), panel.js:8291-8294
filler.js → recorder.js: DOM event 'vbdlis-ln-fill-end' + window.__vbdlisClActive (same isolated world)
```

Only ONE np-lib step is used by panel.js in 1.0.3: `B_addHGD` (panel.js:3413, 3428). Every other np-lib step is dead code from the old Lục Nam / Việt Yên tools.

---

## 1. filler.js command API (VERSION 37, filler.js:9)

Guard: re-injection is a no-op if `window.__vbdlisCl.v === VERSION` (filler.js:19). Exposes (filler.js:2364-2369):

```js
window.__vbdlisCl = { v: 37, run(msg), verify(token, methods), _t: {…internal helpers for tests…} }
```

### 1.1 `run(msg)` dispatch (filler.js:2323-2349)

Common: `msg.speed` (number) → `SPEEDK = clamp(1..4)`; every `sleep(ms)` is multiplied by SPEEDK (filler.js:208-209, 2325).

| msg.type | Handler | Returns |
|---|---|---|
| `vbdlis-ln-scan` | `scan()` (sync) | scan object (§1.8) |
| `vbdlis-ln-fill` | `fill(msg.section, msg.values||{})`, serialised through a promise `chain` (no overlapping fills); sets `window.__vbdlisClActive = Date.now()` before, calls `fillEnd()` after unless `retry` non-empty | fill object (§1.6) |
| `vbdlis-ln-act` | `act(msg)` | per-action object (§1.2) or `null` |
| other | – | `null` |

Background wraps per-frame results: `{ ok:true, frames:[result,…] }` with null/undefined frames dropped (background.js:202, 284). Every result carries `frame: location.href`.

### 1.2 `act(msg)` actions (filler.js:983-1345)

All return `{frame, …}`. "topModal" = topmost visible modal with a usable control (§1.4). Panel call counts in brackets.

| action | Params | Does | Returns | Side effects |
|---|---|---|---|---|
| `modalState` [18] | – | `openSweep()`, inspects topModal | `{open, name, title, key:titleKey(title), oid}` | none |
| `readThuaTable` [2] | – | finds first visible non-modal table whose thead has Số thửa + Số tờ columns | `{found, hasArea, rows:[{soThua,soTo,dienTich}]}` | none |
| `bdRead` [1] | – | topModal title must match `/^chon giay chung nhan\b.*bien dong/`; reads tables with "Số phát hành" column | `{ok, rows:[{soPhatHanh,soVaoSo,ngayVaoSo,soHoSoGoc}]}` | none |
| `donHas` [1] | `kind:'chu'|'thua'`, `values` | topModal must be "nhap don dang ky"; runs `SECTIONS[kind].menu.dup` | `{ok, tree:bool, has:bool}` | none |
| `donRead` [6] | – | topModal "nhap don dang ky"; reads `#treeChuSuDung`, `#treeTaiSan` (jstree nodes with depth), loading flag, "Mã đơn" | `{ok, loading, maDon, chu:[{text,level}]|null, thua:[…]|null}` | none |
| `dialogState` [23] | – | button-only dialogs (modal w/o CTRL, has visible button, text < 1500 chars), outermost | `{open, titles[], keys[] (dlgKey), oids[], errs[] (DLG_ERR), texts[] (≤160)}` | `openSweep()` |
| `readField` [1] | `label` | page-scope text control by label | `{ok, value}` | none |
| `tplCheck` [1] | `section` (template obj with `tpl:true`), `values` | re-reads required fields the template skipped | `{ok, skip:[fieldName]}` | none |
| `readSel` [1] | `label`, `want?`, `exact?` | page-scope select by label | `{ok, value:selectedText, same:bool}` | none |
| `hasCellText` [1] | `text` | any visible non-modal `td` containing norm(text) | `{ok}` | none |
| `selectHasOption` [1] | `label`, `text` | page select has option text containing / value equal | `{ok}` | none |
| `qtRows` [1] | – | `#tblDanhSachQuyTrinh tbody tr` with >2 cells, not "vui long" | `{ok, n, text (≤300)}` | none |
| `markSelect` [via SW] | `label` | page select by label → sets `data-vbdlis-ln-id=<TOKEN>-<seq>` | `{ok, id}` | DOM attribute |
| `probe` [1] | – | "Kiểm tra trang": locates every SECTIONS field on current screen (§1.7) | `{screen, known, items:[{name, ok, optional, why}]}` | none |
| `focusSave` [2] | `texts?` (default `['Lưu']`) | focus the unique-first "Lưu" button in topModal; refuses if user typed/clicked < 3 s ago or focus is in select2 | `{ok}` / `{ok:false, busy:true}` | focus + amber ring 15 s |
| `markSave` [2] | `win:'chu'|'thua'` | topModal title must match CHU_WIN / THUA_WIN and not `^tim`; exactly 1 "Lưu"; re-reads last-filled controls of that modal; refuses if template skip list non-empty or page changed a value | `{ok, id}` / `{ok:false, why}` | sets `data-vbdlis-ln-save` (clears others) |
| `clickMark` [2] | `id` | clicks element with matching `data-vbdlis-ln-save` (one-shot; attr removed everywhere) | `{ok}` | **click** |
| `clickBtn` [3] | `texts[]`, `inModal?`, `win?` (regex string), | filters texts through NEVER_BTN; inModal → topModal title must match `new RegExp(win)`; else no modal may be open and real links excluded; exactly 1 match | `{ok}` / `{ok:false, none?, why}` | `noNav` + **click** |
| `closeTop` [11] | `win?` | topModal title must match `win`; unique "Hủy bỏ/Hủy/Đóng/Thoát", else `.close, [data-dismiss="modal"], [data-bs-dismiss="modal"], [aria-label="Close"], [aria-label="Đóng"], [title="Đóng"]` | `{ok, btn}` | **click** (noNav unless `javascript:` href) |
| `tplClick` [2] | dry run: `dry:true, token, scope:'modal'|'page', titleKey, base?, btn:{text,key,nth,id,tip,row,rnth,ctx}`; real run: `token` | 2-phase: dry finds exactly one button (by row / id+key / key+nth / fallback by exact text) in the template's window and tags it `data-vbdlis-ln-tplbtn=token`; real run clicks the tagged element. **NEVER_BTN not applied** | dry: `{found, ok?, text?, why?}`; real: `null` (other frame) or `{ok, link}` | **click** (links allowed to navigate) |
| `answerDialog` [18] | `rules:[{re, btn|[btn], btnRe?, sole?}]`, `learned:[{key, btn:{id,key,nth}}]`, `skip?` | topmost button-only dialog; rule matched on `norm(text)`; else learned dialog by `dlgKey`; button must be unique and not NEVER_BTN; `sole` requires single dialog, not a question (`?`, `co muon|co chac|ban muon|that su muon|hay khong|xac nhan`), exactly one text button | `{ok, open, title, text, btn?, learned?, key?, err?, own?}` | **click** |
| `highlight` [3] | `texts[]`, `inModal?`, `color?` | first matching button | `{ok}` | scrollIntoView + ring 10 s |

`fill` and `scan` are separate message types (not actions).

### 1.3 Safety rules (filler.js)

- `NEVER_BTN = /^(ket iso|chuyen tiep|thuc thi|tra ho so|xoa|xoa ho so|huy ho so)$/` on `normBtn(text)` (filler.js:14). Enforced in `clickBtn` (1182, 1195) and `answerDialog` (1309, 1312). **Not** enforced in `tplClick` (comment 15-18: user asked 22/11 "no button forbidden"), nor in `clickMark`, `closeTop`.
- Header promise (filler.js:3-7): filler only clicks openers ("+ Thêm thửa đất", "Thêm → Cá nhân / Thửa đất"), "Lưu" of chủ/thửa windows via markSave→clickMark, and clickBtn buttons (Lưu hồ sơ, Lưu thông tin đăng ký, Hoàn tất, Đóng) when auto mode is on.
- Unique-target rule: every click requires exactly 1 candidate (openers, menu button/item, clickBtn, markSave, closeTop, tplClick, answerDialog).
- Link guard: `realLink()` (filler.js:694-699) = `<a>` with href not `#`/`javascript:` and not modal toggle; openers/clickBtn exclude them; `noNav()` (912-915) adds one-shot `preventDefault` on `<a href>` before clicking.
- Dup guard before opening a chủ/thửa window: `menu.dup()` checks the jstree text (filler.js:113-127, 152-163).
- User-activity guard: `lastUserAct` from trusted keydown / mousedown on inputs (25-37); `focusSave` declines < 3 s.
- `DLG_ERR = /(vui long|khong the|khong duoc|that bai|khong thanh cong|(co|bi|gap|xay ra) loi|^loi\b|\berror\b)/` marks error dialogs (382); learned answers still click them but return `err:true` (1289-1297).
- `markSave` refuses when template-skipped required fields are empty/different (`tplSkip`) or page altered filled values (1157-1162).
- `NOT_USED = new Set(['ngaySinh'])` — never filled/probed via SECTIONS (1556).

### 1.4 Modal / scope detection

- `MODAL_SEL = '.modal, [role="dialog"], .ui-dialog, .k-window, .bootbox, .swal2-popup, .layui-layer'` (222).
- `openModals()` (292-297): visible, not inside panel host, not phantom, contains a usable CTRL; keep outermost.
- `modalPhantom(m)` (283-291): `.modal.fade` without `.in`/`.show`, or cumulative opacity < 0.1.
- `topModal()` (321-336): if several, prefer the single one `exposed()` (elementFromPoint at 7 points: centre, quarters, top-8%, left-10%; panel and recorder badge ignored, 305-319); else sort by own z-index, max ancestor z-index, then DOM order; take last.
- `tplWins()/tplTop()` (341-365): same but also accepts modals with only buttons (dialogs). `isDlgWin(m)` = no usable CTRL (367).
- `modalTitle(m)` (429-447): first text ≤ 80 chars (buttons/inputs stripped) from `.modal-title, .ui-dialog-title, .k-window-title, .swal2-title` → `.modal-header h1..h5, strong` → `.modal-header, [class*="title"], [class*="header"], h1..h5`.
- `titleKey(s) = norm(s).replace(/^[^a-z0-9]+/, '')` (448).
- `getScope('modal'|'page')` (454-460): modal → `{root: topModal, exclude: []}`; page → `{root: document.body, exclude: openModals()}`.
- `scopeMatches(sec, scope)` (1534-1538): `sec.expect.test(titleKey(title))`; untitled modal → any of `sec.keyLabels` found.
- Open-instance tracking `OPEN` (387-426): each modal/dialog gets id `${TOKEN}.${n}`; a window that hides and reappears within 3 s after a child closed keeps its id; gone entries purged after 10 min. Driven by a debounced (150 ms) `MutationObserver` on `documentElement` (subtree, childList, attributes class/style/aria-hidden) (2352-2362).
- Window/dialog keys: `winKey()` (848-857) replaces receipt numbers (`kh\s*\d+(?:\s*[.\-]\s*\d+)+`), dotted/dated number groups, 4+ digit numbers with `#`, drops `(n)`; `dlgKey(m) = 'd:' + winKey(titleKey(title)) + '|' + first 12 words of winKey(norm(dlgText))` (377-380); `pageHeadingKey() = 'path:' + lower(pathname + hash-before-?)` (860).

### 1.5 Field finding algorithm

- `norm(s)` (196-204): NFD, strip U+0300–U+036F, đ/Đ→d, lowercase, `[*:：?]`→space, collapse spaces. `normVal` (206) keeps diacritics: NFC, collapse spaces, lowercase — used for value comparison only. `textKey = norm().replace(/[^a-z0-9]+/g,' ')` (512).
- `CTRL = 'input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]):not([type=image]):not([type=file]), select, textarea'` (219-220).
- `LABEL_SEL = 'label, span, div, td, th, b, strong, p, legend, dt, font, i, em'` (221).
- `findLabels(scope, text)` (463-481): elements in LABEL_SEL with textContent ≤ 80 chars and `norm(text)` exactly equal; not in panel, not in excluded modals, visible; keep deepest; prefer `<label>`; else drop `<th>` unless only `<th>`.
- `usable(c)` (495-496): visible, or select/checkbox/radio whose parent is visible (select2 / styled boxes).
- `fits(c, kind)` (483-492): checkbox/radio exact; `select`→SELECT; `text`→INPUT|TEXTAREA (not checkbox/radio); `any`→any non-checkbox/radio.
- `findControl(lab, kind, scope)` (533-573):
  1. `labelElOf` → enclosing `<label>` if label text is inside span/b.
  2. `for=` → unique matching CTRL id in same modal & scope.
  3. CTRL inside the label.
  4. If the label belongs to a radio → `null` (unless kind=radio).
  5. Walk next siblings of label, then of up to 4 ancestors: skip panel host; skip `BTN_LIKE='a, button, .btn, [role="button"]'` siblings; a sibling with "real text" (not unit `/^(m|m2|m 2|ha|vnd|dong)$/`) and no control → `null`; first control found → must `fits` and not be preceded by foreign label text inside that sibling (`foreignTextBefore`, 515-523), else `null`.
  6. Stop climbing at `HARD_STOP = 'fieldset, form, table, .modal-body, .modal-content, .modal-dialog'`, scope root, or `STOP_SEL = '.row, .form-group, .panel-body, .card-body'` that already contains a control.
- Checkbox by adjacent text: `findCheckByText(lab, text)` (576-594) — checkbox after label within 3 ancestor levels whose `nearText()` equals text, exactly one. `checkByOwnText(scope, text)` (498-505) — the unique checkbox whose own text equals.
- `nearText(c, fieldLab)` (597-617): `label[for]`, wrapping label, else nearest text sibling (prev, then next), stopping at field label or another control.
- Fallbacks: `findByPlaceholder(scope, text, kind, nth)` (1348-1360) by placeholder / aria-label / title; template-only: `locCtrl` (table column + row by `data-actioncode` / task-column text / index, 1492-1512), `idxCtrls` (nth control of kind, 1514-1518), `ctlFind` (unique id or name, 1520-1531), `radioFind` (by name or label, 1452-1462).

### 1.6 `fill(sectionKey, values)` (filler.js:1748-1992)

`sectionKey` = SECTIONS key string, or template object `{tpl:true, base, per:[{titleKey, rows:[{key,label,nth,use:'tb'|'fix'|'off',vang}], extra:[{key,label,nth,kind,by,loc,ctl,vang}]}], scope, titleKey, strict}` (1610-1616).

Steps:
1. Resolve section (template → `tplSection`, 1652-1708).
2. Scope. If section has `menu` and current modal is "Nhập đơn đăng ký" (`menu.inside`) but not the target → `openViaMenu` (916-939): find menu button by id (`btnThemChuSuDung`/`btnThemTaiSan`) or `title`, find unique dropdown item ("Cá nhân"/"Thửa đất"), run `dup()` (returns `{dup}` → fill aborts), click button, sleep 150, click item, poll 100×150 ms (~15 s) for a new matching modal, then sleep 600.
3. No scope and section has `opener` → `findOpener(['Thêm thửa đất'])` (881-894; unique non-link button, or the one in the same box as the parcel table), click, poll ~15 s, sleep 600.
4. Still no scope → `fallback` section (giayTo→giayToPage) or `{noScope:true, opened, openerErr?, dup?}`. Wrong modal → `{wrongScope}`.
5. Order fields: select/radio first, then others (1801-1802); after a select changed, sleep 600 once before text fields.
6. Per field: skip empty value; `numeric` requires `/^\d+(\.\d+)?$/` else ✗ "diện tích không hợp lệ (cần dạng 56.5)"; radio → `setRadio`; else find label(s) (`all:true` → every matching label, e.g. 3 "Diện tích" boxes), fallback placeholder / own-text checkbox / ctl. Each control used once per fill ("trùng ô với trường khác").
7. Kind-specific setters:
   - **text** `setText` (672-688): refuse disabled; refuse readOnly unless `force`; equal (`sameValue`, numeric-aware via `pageNum` that accepts "1,225 m²"/"56.5 m²") → `same`; else focus, native value setter, `InputEvent('input', insertText)`, `change`, blur.
   - **masked inputs** (`MASKED = '.number, .area, .datepicker, .hasDatepicker, [data-inputmask], [im-insert]'`, 229) when `directOK` (date `^\d{1,2}/\d{1,2}/\d{4}$` for datepickers, canonical number otherwise): not typed at all; queued to `viaPage` → step 2 (page-setter).
   - **select** `setSelect` (1404-1416) with `pickOption` (1377-1402): exact folded text (multiple distinct values → error), then exact value, then (non-exact only) unique prefix match `^<v>\s*[(.\-:]` or `(<v>)`; sets value, `input`+`change`+`chosen:updated`. If the select is empty / missing option and something changed earlier → retry 10×300 ms (dependent lists, e.g. Quy trình after Phường/Xã).
   - **checkbox** `setCheck` (1418-1428): click, then force `checked` + `change` if click didn't take.
   - **radio** `setRadio` (1463-1476): option whose own text equals value, unique.
   - There is no separate "select2" or "date" kind: select2 is a hidden `<select>` (usable via parent) + optional `vbdlis-ln-select2` re-fire; dates are text fields with `widget:true` handled in step 2.
   - Template values (`tplVal`) already equal → ✓ without touching (1902-1906).
8. Re-check after 700 ms (1938-1954): if page cleared a text value, re-set with `force`.
9. `tplSkip`: required fields the template doesn't fill are re-read; empty/different → names returned.
10. Build `retry[]` (1967-1989): controls that still don't hold the value, plus `widget` fields (ngaySinh, dienTich, dienTichPL) even if they look right ("soft"), plus `viaPage`. Each gets `data-vbdlis-ln-id=<TOKEN>-<seq>`. Items: `{id, value, soft, numeric, idx (into results), date}`; dates sorted first.
11. Store `lastFill` and return:

```
{ frame, token:`${TOKEN}:${n}`, scopeName, opened, results:[{key,name,value,ok,msg,el,changed}], retry, notes[], tplSkip[], off[] }
or { frame, noScope:true, opened?, openerErr?, dup?, results:[] } | { frame, wrongScope, results:[] } | { frame, scopeName, wrongWin:true, results:[…] }
```

Visual side effects: `flash(el, ok)` 2 px green/red outline for 2.5 s (635-644).

### 1.7 Verify + retry protocol (filler ↔ page-setter, background.js:169-203)

1. SW receives fill frames; for each frame result with non-empty `retry`: run `vbdlisPageSetter(retry)` in MAIN world of that frameId.
2. Then run `__vbdlisCl.verify(token, methods)` in the same frame (isolated world).
3. `verify` (1995-2050): ignores stale token; sleep 400; for each retry item find exactly one `[data-vbdlis-ln-id]` (attr removed), compare value; soft item with no method → keep result unless value changed; non-soft → ok iff value kept ("điền qua <method>" / "trang vẫn chưa nhận … – gõ tay giúp"). Then re-check all earlier ok text fields and re-set if the page changed them. Calls `fillEnd()`; returns same shape as fill (without retry).
4. If step 2 throws, SW marks all retry rows `ok:false, msg:'chưa kiểm tra được (…)'` (background.js:189-198).

### 1.8 `scan()` (tab "Trường", filler.js:2060-2321)

Reads topmost window/dialog (tplTop) or page. Returns:

```
{ frame, scopeName, title, titleKey, winKey, heading, dlg:bool, dlgText, secKey ('bienNhan'|'donDK'|'chu'|'thua'|'giayTo'|''),
  scope:'modal'|'page',
  items:[{label, nth, by:''|'hint'|'ctl'|'idx', loc|null, ctl:{id,name,tag,type}, amb, control, value, kind, full, locked, opts?, multi, key, kname}],
  buttons:[{text, key, nth, id, tip, row, rnth, ctx, pos, lock:'link'|'', off}],
  cutItems, cutBtns }      // MAXN = 600 items / buttons
```

Binding order: (1) known SECTIONS fields as at fill time; (2) other labels bottom-up (excluding `NOT_LABEL` = `.modal-header, .modal-title, .modal-footer, .select2-container, .ui-dialog-titlebar, .k-window-titlebar, .jconfirm-title-c, header, nav, .navbar, .main-header, .user-info, .breadcrumb, .dropdown-menu`, LONG_NUM, < 2 letters); (3) checkboxes by trailing text; (4) radio groups (one row per name); (5) table cells → `"<col> – <task>"` / `"<col> (dòng N)"`; (6) placeholder / id-name / positional. Select options up to 1000 (`optList`). Values include the page's current data (personal data → panel storage).

Buttons (`tplButtons`, 739-839): key = normalised text with trailing `(n)` counts dropped and long numbers → `#` (`numKey`, 733), else `title:` tooltip, `icon:` fa/glyphicon class, `sym:close` / `sym:<char>`, img alt; jstree anchors excluded; row buttons get `row` = `ac:<data-actioncode>` or `tv:<task text>`.

### 1.9 `SECTIONS` table (filler.js:56-192), verbatim

Flags: `optional` (missing field not an error), `exact` (select must match exactly), `numeric` (canonical `56.5`), `force` (write even if readOnly), `widget` (always re-apply via page library in step 2), `all` (fill every matching label), `checkText` (checkbox located by adjacent text).

| Section | scope | expect (on titleKey) | keyLabels | other |
|---|---|---|---|---|
| `donVi` | page | – | – | – |
| `quyTrinh` | page | – | – | – |
| `soBN` | page | – | – | – |
| `nguoiNop` | page | – | – | – |
| `bienNhan` | page | – | – | – |
| `chu` | modal | `/^((thong tin\|them\|moi\|cap nhat\|sua\|chi tiet) )*(ca nhan\|chu su dung\|nguoi su dung\|chu so huu)\b/` | `['Họ tên chủ','Họ và tên']` | menu `{inside:/^nhap don dang ky\b/, ids:['btnThemChuSuDung'], title:'Thêm chủ sử dụng', item:'Cá nhân', label:'Thêm → Cá nhân', dup: #treeChuSuDung contains CCCD (≥9 digits, bounded) or norm(hoTen)+"nam sinh <namSinh>"}` |
| `thua` | modal | `/^((them\|moi\|thong tin\|chi tiet\|cap nhat\|sua) )*thua dat\b/` | `['Số thửa','Số thứ tự thửa']` | `opener:['Thêm thửa đất']`; menu `{inside:/^nhap don dang ky\b/, ids:['btnThemTaiSan'], title:'Thêm tài sản', item:'Thửa đất', label:'Thêm → Thửa đất', dup: #treeTaiSan matches /(^\|[^\d])0*<thua>\s*\(\s*0*<to>\s*\)/}` |
| `donDK` | modal | `/^nhap don dang ky\b/` | `['Điều kiện cấp giấy']` | – |
| `giayTo` | modal | `/^((thong tin\|them\|cap nhat\|sua) )*(ho so quet\|giay to dinh kem\|tai lieu dinh kem)\b/` | `['Tên giấy tờ']` | `fallback:'giayToPage'` |
| `giayToPage` | page | – | – | – |

Fields:

| Section | key | name | labels | kind | flags |
|---|---|---|---|---|---|
| donVi | phuongXa | Phường/Xã | Phường/Xã; Phường/Xã/Thị trấn | select | exact |
| quyTrinh | quyTrinh | Quy trình/Thủ tục | Quy trình/Thủ tục; Quy trình | select | – |
| soBN | soBienNhan | Số biên nhận | Số biên nhận | text | – |
| nguoiNop | diaChiTaiSan | Địa chỉ tài sản | Địa chỉ tài sản | text | optional |
| nguoiNop | nguoiNop | Người nộp hồ sơ | Người nộp hồ sơ | text | – |
| nguoiNop | soGiayTo | Số giấy tờ | Số giấy tờ | text | – |
| nguoiNop | diaChi | Địa chỉ | Địa chỉ | text | – |
| bienNhan | soBienNhan | Số biên nhận | Số biên nhận | text | – |
| bienNhan | diaChiTaiSan | Địa chỉ tài sản | Địa chỉ tài sản | text | optional |
| bienNhan | nguoiNop | Người nộp hồ sơ | Người nộp hồ sơ | text | – |
| bienNhan | soGiayTo | Số giấy tờ | Số giấy tờ | text | – |
| bienNhan | diaChi | Địa chỉ | Địa chỉ | text | – |
| chu | loaiDoiTuong | Loại đối tượng | Loại đối tượng | select | optional, exact |
| chu | danToc | Dân tộc | Dân tộc | select | optional, exact |
| chu | quocTich | Quốc tịch 1 | Quốc tịch 1; Quốc tịch | select | optional, exact |
| chu | loaiGiayTo | Loại giấy tờ | Loại giấy tờ | select | exact |
| chu | hoTen | Họ tên chủ | Họ tên chủ; Họ tên; Họ và tên | text | – |
| chu | ngaySinh | Ngày sinh | Ngày sinh | text | force, widget (but in NOT_USED) |
| chu | namSinh | Năm sinh | Năm sinh | text | force |
| chu | gioiTinhNam | Giới tính (ô Nam) | Giới tính | checkbox | checkText:'nam' |
| chu | soGiayTo | Số giấy tờ | Số giấy tờ | text | – |
| chu | noiCap | Nơi cấp | Nơi cấp | any | exact |
| chu | diaChi | Địa chỉ chi tiết | Địa chỉ chi tiết; Địa chỉ | text | – |
| thua | mdsd | MĐSD cấp giấy | MĐSD cấp giấy; Mục đích sử dụng | select | optional |
| thua | soThua | Số thửa | Số thửa; Số thứ tự thửa; Thửa đất số | text | – |
| thua | soTo | Số tờ | Số tờ; Số hiệu tờ bản đồ; Tờ bản đồ số; Tờ bản đồ | text | – |
| thua | dienTich | Diện tích | Diện tích | text | all, widget, numeric |
| thua | dienTichPL | Diện tích PL | Diện tích PL; Diện tích pháp lý | text | optional, widget, numeric |
| thua | nguonGoc | Nguồn gốc đất | Nguồn gốc đất; Nguồn gốc sử dụng đất | select | optional, exact |
| thua | thoiHan | Thời hạn SD | Thời hạn SD; Thời hạn sử dụng | any | optional, force, exact |
| thua | diaChi | Địa chỉ | Địa chỉ chi tiết; Địa chỉ | text | – |
| donDK | dieuKienCapGiay | Điều kiện cấp giấy | Điều kiện cấp giấy | select | exact |
| donDK | dangKyLanDau | Đăng ký lần đầu | Đăng ký lần đầu | checkbox | – |
| giayTo | loai | Loại giấy tờ | Loại giấy tờ | select | exact |
| giayTo | moTa | Mô tả | Mô tả | text | – |
| giayTo | ten | Tên giấy tờ | Tên giấy tờ | text | – |
| giayToPage | ten | Tên tài liệu muốn thêm | Tên tài liệu muốn thêm; Tên tài liệu | text | – |

Template base `bienNhan` expands to donVi + quyTrinh + bienNhan fields (1673).

### 1.10 Internal outline (filler.js)

| Lines | Content |
|---|---|
| 1-47 | header, VERSION, CHU_WIN/THUA_WIN/NEVER_BTN, TOKEN, user-activity listeners, `ring()` |
| 49-192 | SECTIONS |
| 194-271 | norm/normVal, SPEEDK sleep, selector constants, directOK, treeText, treeNodes |
| 273-337 | zIndexOf, modalPhantom, openModals, exposed, topModal, modalOf |
| 339-426 | tplWins/tplTop, isDlgWin, dlgText, dlgKey, DLG_ERR, OPEN/openSweep/openIdOf |
| 428-460 | modalTitle, titleKey, scopeName, getScope |
| 462-617 | findLabels, fits, usable, checkByOwnText, textKey, foreignTextBefore, labelElOf, findControl, findCheckByText, nearText |
| 619-688 | describe, valOf, flash, fire, nativeSet, pageNum, sameValue, setText |
| 690-879 | button keys, buttonsByText, rowIdent, numKey, tplButtons, winKey, tplWinMatch, pageHeadingKey/Name, isReception |
| 880-939 | findOpener, menuButton, menuItem, noNav, openViaMenu |
| 941-980 | tableCols, thuaTableEl, readThuaTable, pageControl |
| 982-1345 | `act()` |
| 1347-1531 | findByPlaceholder, pickOption, setSelect, setCheck, radio helpers, cellInfo, locCtrl, idxCtrls, ctlFind |
| 1533-1607 | scopeMatches, locate, NOT_USED, probe |
| 1609-1746 | template support: tplField, tplPick, tplSection, sameNow, readNow |
| 1748-1992 | `fill()` |
| 1994-2058 | `verify()`, `fillEnd()` |
| 2060-2321 | `scan()` |
| 2323-2370 | `run()`, MutationObserver, export |

---

## 2. np-lib.js step API (VERSION 35, np-lib.js:7)

Injected by SW into the **top frame, MAIN world** each call (background.js:291), then `window.__vbd.run(step, {...args, __delay:1500})`.

### 2.1 `run(step, args)` wrapper (np-lib.js:1333-1366)

- `DELAY = args.__delay` (default 2000; SW sends 1500) — used as settle time after dialogs / navigation.
- Overrides `window.alert` during the step (collects messages), restored in `finally` (116-123).
- Pre-check `dupSoBN(0)`: if a jconfirm containing "đã được sử dụng" is open → click OK, fail with `TRÙNG: …`.
- Non-READONLY steps (`READONLY = ping, whoAmI, HT_ticks, notices, LD_list, B_treeState, B_checkChu, B_checkTree, A_checkThua`): wait until the user has been idle 3 s (trusted mousedown/keydown/wheel/touchstart tracked in `window.__vbdUserAt`, 10-13), max 2 min; then, except for `A_addThua, A_save, A_fill`, refuse if any jconfirm is already open.
- After step: `dupSoBN(800 ms for A_* steps, else 0)`.
- Return: `{ok:true, data, log:[string]}` or `{ok:false, error, log, notices:[{title,text,…}]}`. `waitFor` throws `'TRÙNG_DLG'` as soon as a "đã được sử dụng" dialog appears (28-36).

### 2.2 Steps (np-lib.js:527-1331)

Args are plain objects. "jc" = jQuery-confirm dialog (`.jconfirm.jconfirm-open`). Timeouts in ms.

| Step | Args | What it does | Returns `data` | Dialogs answered |
|---|---|---|---|---|
| `ping` | – | defined twice (528 then 641); the second wins | `true` | – |
| `A_fill` | `xaId, quyTrinh, soBN, hoTen, giayChungMinh?, diaChiNguoiNop?` | wait form 25 s; select2 xaId; select quytrinh until `#tblDanhSachQuyTrinh` has a row (must be exactly 1); tick `input.chkIsStartFirst`; fill soBienNhan, người nộp, giấy CM, địa chỉ; poll 3 s for dup dialog; verify | `{henTra}` | dup dialog → OK + throw |
| `A_addThua` | `thua, to, dienTich, diaChi?` | skip if row in `#tbThuaDat`; open `#btnOpenFormAddThuaDat`; fill `#frmAddThuaDat`; click `#btnAddThuaDat`; 20 s loop | `{skipped}` / `{dupParcel, notice}` / `{added}` | "Thửa … đã tồn tại" → OK + cancel form; DUP_RE → throw; error → throw; any other jc → OK (e.g. "Cập nhật địa chỉ tài sản") |
| `whoAmI` | – | leaf text near top (< 90 px) matching `/^[a-z]{2,6}\.[a-z0-9_.]+$/i` | `{user}` | – |
| `A_taiSanAddr` | `diaChi` | label "Địa chỉ tài sản" | `{}` / `{skipped}` | – |
| `A_checkThua` | `parcels:[{thua,to}]` | foreign/duplicate rows in `#tbThuaDat` → throw | `{count}` | – |
| `A_save` | – | click `#btnSaveDKHoSo`; expect jc title `/THÊM MỚI/` | jc info | OK on "THÊM MỚI"; DUP → throw |
| `A_openWorkflow` | – | click `#btnXuLyHoSo` (wait 20 s); ensureTicks(['TiepNhan']) | task rows `"<name> [x]"` | – |
| `W_chuyenTiep` | `username, expectActivity?` | click `button.btnWorkflowCommand` "Chuyển tiếp"; wait `[id^="modalSelectUser-"]`; wait list stable (700 ms, ≤ 15 s); exactly 1 row with cell == username; click; verify single `tr.selectUser` | `{activity, user}` | jc instead of modal → throw |
| `W_execute` | – | `#btnExecuteCommand` via actAndSettle (40 s, allow `/chuyển\|thực thi\|xử lý\|tiếp theo/i`) | `{notices}` | allowed / "thành công" → OK |
| `L_search` | `soBN` | type into `#txtTraCuuHoSoTiepNhan`, click `#btnTraCuuHoSoTiepNhan`, wait 25 s; exact-receipt match (`hasSoBN`, no trailing digit/dot) | `{found, buocXL, text}` | – |
| `L_openWorkflow` | `soBN, waitCode?` | select row, `#btnXuly`, wait QT checkboxes 20 s | `{tasks}` | – |
| `LD_list` | `prefix, state?, states?, titleRe?` | page DataTables API (`$(t).DataTable()`), clears filter, iterates pages (≤ 50), reads row data `soBienNhan, StateName, state.State, state.Title` | `{total, list:[soBN], others}` | – |
| `B_openTask` | `code, soBN?` | click `a.btnXuLyTacVu[data-actioncode=code]` in QT; NhapDangKy → wait `#mdlRemoteForm` + `#btnThemTaiSan` + `input[name=maDon]` (30 s), Mã đơn filled (60 s), compare with soBN; else wait `#txtFileName` + `#btnNewFile` | `{maDon}` / `{}` | – |
| `B_donInfo` | `dieuKienCapGiay` | select2 `dieuKienCapGiay`; tick `#chkdangKyLanDau` | `{chu:text, thua:[nodes]}` | – |
| **`B_addHGD`** (used) | `loaiChu:'2', thon, diaChiHGD, hoTen, ngaySinh, namSinh, gioiTinhNam, cccd` (panel.js:3402-3411) | skip if CCCD in chủ tree; resume an open Hộ gia đình window (`[id^="mdlChiTietChuSuDung-"]` with `[id^="btnSaveHoGiaDinh-"]`) else click `#btnThemChuSuDung` → `.dropdown-menu a[data-value="2"]` → wait 20 s; `sel2Search(toDanPhoId, thon)`; open "+ Chủ hộ" (green button near text "Chủ hộ") → `[id^="mdlCaNhanChiTiet-"]`; `fillCaNhan`; `saveCaNhan`; wait CCCD in window 20 s; overwrite Địa chỉ chi tiết with diaChiHGD; save Hộ gia đình (`actAndSettle`, 25 s); wait CCCD in tree 20 s | `{skipped}` / `{added}` | "Giấy tờ tùy thân đã tồn tại" → **Đồng ý**, up to 4 times, waiting up to 90 s (+30 s after each OK); "thêm tổ dân phố <tên>" confirm → Đồng ý; save HGD: non-error jc → OK |
| `B_addCoOwner` | `hoTen, cccd, ngaySinh?, namSinh?, onlyNamSinh?, gioiTinhNam, thon?, diaChiChiTiet?` | skip if CCCD in tree; "Thêm chủ sử dụng" → unique "Cá nhân"; fill only | `{skipped}` / `{filled}` | – |
| `B_saveCoOwner` | `hoTen, cccd` | saveCaNhan; wait CCCD in tree | `{added}` | as saveCaNhan |
| `B_checkChu` | `people:[{hoTen,cccd,namSinh,gioiTinhNam}]` | count CCCD in tree, check name / năm sinh / Ông-Bà | `{ok, problems, nameWarn}` | – |
| `B_addParcel` | `thua, to, dienTich, loaiDat, mdsdMap?, nhomDat:{nongNghiep[],datO[]}, quyTac:{nongNghiep:{thoiHan,nguonGoc}, datO:{…}}, thon, dismiss?` | skip if in tree; "Thêm tài sản" → `a[data-value="6"]`; fill `[id^="mdlChiTietTaiSan-"]`: soThuTuThua, soHieuToBanDo, dienTich×3, dienTichPhapLy, MĐSD (`resolveMdsd`), thoiHanSuDung, nguồn gốc, TDP; verify all; click "Lưu"; wait 25 s | `{skipped}` / `{added, code}` / `{duplicate, notice, dismissed}` | "đã tồn tại\|trùng\|đã được sử dụng" during fill/save → if `dismiss`, OK + close window |
| `B_treeState` | – | | `{nodes, parsed:[{thua,to,dienTich}]}` | – |
| `B_checkTree` | `parcels, ignore?` | missing / duplicate / wrong area / extra | `{ok, problems, count}` | – |
| `B_finishDK` | – | `#btnLuuDangKyThongTinDangKy` (30 s, quiet 5 s) then `#btnLuuDangKyThongTinDangKyx` "Hoàn tất" (40 s) → ensureTicks NhapDangKy | `{notices, ticks}` | non-error jc → OK |
| `B_giayTo` | `docs:[{name, b64, fileName, mime?, motCua}]` | per doc: add row via `#txtFileName` + `#btnNewFile`; put file into row `input[type=file]` via DataTransfer; wait `input[name=tepDinhKem]` (120 s); set `dongBoLenMotCua`; select all; `#btnUpdateAttactFile`; close; ensureTicks GiayToDinhKem | `{notices, ticks}` | upload jc: non-error → OK |
| `HT_openTask` | `code` (CapNhatDuLieuPhapLy / LuuKhoHoSoQuet / KetISO / TraHoSo) | open task, wait marker button 30 s | `{}` | – |
| `HT_phapLy` | `soBN` | tab `#paneGiayChungNhanSBD` must show "Đơn đăng ký" + soBN; `#btnCapNhatDuLieuPhapLy` (allow `/pháp lý/i`) | `{ticks}` | allowed → OK |
| `HT_luuKho` | `soBN, docs:[{moTa, loai, tenGiayTo, file?, b64?, fileName?}], upload?` | select đơn, require parcel, `#btnAddHoSoQuet`, add file rows, upload (`pickFileVia`) or select existing file, `#btnCapNhatHoSoQuet`, close | `{ticks}` / `{noParcel}` | non-error → OK |
| `HT_ketISO` | – | radio `trangThai=0`, untick "Bỏ qua kiểm tra", `#btnLuuKetISO` (allow `/kết iso\|\biso\b/i`) | `{ticks}` | allowed → OK |
| `HT_traHoSo` | – | `#btnLuuTraHoSo`; loop 5 min | `{}` | only `/trả hồ sơ\|thành công/i` → OK; else throw |
| `HT_ticks` | – | | `{[actioncode]: checked}` | – |
| `B_ensureTicks` | `codes[]` | | `{ticks}` | – |
| `notices` | – | collectNotices | `[…]` | – |

### 2.3 Key helpers

- `fill(el, v, {numeric,label})` (71-100): method 1 = `el.inputmask.setValue` or `jQuery(el).val()` or native setter, `change`, verify; method 2 = clear then per-char keydown/input/keyup at 40 ms; throws if still wrong. `readNum` parses mixed `,`/`.` (60-68).
- `sel2(el, want, {verify})` (283-306): wait ≤ 20 s for option (value, exact text, or text prefix); open via select2 UI (`$el.select2('open')`, click `li` via mouseenter/mouseup), fallback `.val().trigger('change')` + synthetic `select2:select`; verify 6 s.
- `sel2Search(el, text, log)` (401-461): scored suggestion pick (strip `thôn|tổ dân phố|tdp|tổ|xóm|khu phố|khu|làng|ấp|bản`; 4 exact / 2 prefix / 1 contains); waits 3 s before accepting partial; clicks "+ Thêm tổ dân phố "<tên>"" button (regex 407) and answers its confirm (433); fallback best-scored `<option>`.
- `actAndSettle(btn, doneFn, label, notices, {timeout=30000, quietMs, allow})` (220-237): click; loop: error jc → OK + throw (+ `errHint`); jc not matching `allow` and not "thành công" → throw "hộp lạ"; else OK; done when `doneFn()`.
- `isErrorNotice` (198-199): red jc not phrased as question, or `ERR_RE` (195) on folded title/text.
- `jcClick(j,'ok')` (138-150): `button.btn-orange` → button text `/đồng ý|ok|có|xác nhận|đóng/i` → first button; waits close 8 s, then `sleep(DELAY)`.
- `pickFileVia(trigger, file, fallbackInput)` (367-387): temporarily replaces `HTMLInputElement.prototype.click/showPicker` so any file input clicked receives `file`; restored in `finally`.
- `ensureTicks(codes)` (516-524): wait `#modalQuyTrinhXuLy` 15 s, sleep DELAY, tick `input[type=checkbox][data-actioncode=<code>]`.

### 2.4 Internal outline (np-lib.js)

| Lines | Content |
|---|---|
| 6-14 | VERSION, user-activity hook, re-inject guard |
| 16-56 | sleep, vis, norm, low, q, qa, J, waitFor, must, click, setVal |
| 59-100 | readNum, sameVal, fill |
| 103-126 | busy, waitIdle, alert hook, topModal(prefix), byText |
| 128-237 | jconfirm helpers, DUP_RE, dupSoBN, inputByLabel, ERR_RE, isErrorNotice, errHint, collectNotices, actAndSettle |
| 239-306 | select2: s2Items, typeInto, s2AddBtn, sel2UI, sel2 |
| 308-363 | caNhanModal, fillCaNhan, saveCaNhan |
| 365-388 | pickFileVia, b64File |
| 390-477 | findOpt, isOpt, sel2Search, resolveMdsd |
| 479-512 | jstree: panelTree, taiSanNodes, hasSoBN, cccdCount, parcelKey, nodeHas, parseNode, numCands, sameArea |
| 514-524 | QT constant, ensureTicks |
| 526-1331 | STEPS |
| 1333-1367 | `window.__vbd` |

---

## 3. page-setter.js (runs in MAIN world via `func:`; also `importScripts`'d by SW, background.js:7)

| Function | Args | Behaviour | Return |
|---|---|---|---|
| `vbdlisPageSetter(items)` (6-102) | `[{id, value, soft, numeric, idx, date}]` | per item: element `[data-vbdlis-ln-id=id]` must be unique (else `method:''`). Try in order: (1) numeric & `/^\d+(\.\d+)?$/` → `AutoNumeric.getAutoNumericElement(el).set` / `$(el).autoNumeric('set')` / `kendoNumericTextBox.value()+trigger('change')`; (2) date `d/m/yyyy` → on el/parent/`.input-group`/`.date`: `kendoDatePicker`, `DateTimePicker.date(v)`, `daterangepicker.setStart/EndDate`, `datepicker('setDate')`; then `el._flatpickr.setDate`; (3) `el.inputmask.setValue`; (4) non-soft: `$(el).val(v)` or native setter + `input`. If any used → `change` (jQuery or native). 120 ms between items | `[{id, method:'A+B'|''|'lỗi …'}]` |
| `vbdlisFireSelect2(id)` (106-116) | marker id from `markSelect` | removes marker, requires jQuery; `$(el).trigger({type:'select2:select', params:{data:{id, text, element}}})` | `{ok}` / `{ok:false, why}` |
| `vbdlisArmFile()` (122-184) | – | Installs (version `V=2`, stored in `window.__vbdlisClFileHook`; originals kept in `window.__vbdlisClOrig`) overrides of `HTMLInputElement.prototype.click` and `.showPicker`. Capture-phase document click listener records last `[data-id]` clicked (`window.__vbdlisClLastClick`). When a file input is clicked: row id = input `data-id` / `tr[data-id]` / `data-vbdlis-ln-armed` / last click < 3 s; looks in `#vbdlis-ln-dien-nhanh-host.shadowRoot` for `input[data-vbdlis-ln-for=<id>]` with files; copies files via `DataTransfer` into the page input, removes the stash, dispatches `input`+`change`, suppresses the picker. Otherwise calls original | `{ok}` / `{ok, already}` |

---

## 4. recorder.js (V = 3)

- Loaded as manifest content script on `https://bgi.mplis.gov.vn/*` at `document_idle` (manifest.json:41-51) and re-injectable via `vbdlis-ln-rec-inject`. Top frame only (14). Inert unless `recState.on`.
- API `window.__vbdlisClRec = {v, start, stop, stopAndExport, exportFile, build, info, clear, note, retire}` (861). Panel calls it directly (panel.js:8291-8320: `info`, `start`, `stopAndExport`).

**Recorded** (event `type`): `start`, `resume`, `stop`, `note`, `click` (buttons, links, checkbox/radio, `[onclick]`), `value` (`how:'change'|'poll'`, poll every 800 ms skips focused non-select), `pick` (select2/chosen options or dropdown-menu items, with owning list/toggle), `open-list`, `focus`, `key` (Enter only), `submit`, `modal-open` / `modal-close`, `message` (toasts/validation text from `MSG_SEL`, 36-37), `page` (pathname change), `snapshot`. Each event: `t` (ms since start), context `{el: describe(), label, modal}`, `by:'tiện ích'` if untrusted while `window.__vbdlisClActive` < 20 s, `auto:'trang tự bấm'` for untrusted clicks.
**Snapshots** (297-331): modal 900 ms after open, page 1200 ms after URL change: fields (≤ 250, label/el/value/options ≤ 40), buttons (≤ 80), tables (≤ 10, heads + 6 rows), sanitised `outerHTML` (≤ 250 000 chars each).

**Privacy masking** (literal):
- `hideMid = (d) => d.slice(0, 3) + d.slice(3, -2).replace(/\d/g, '•') + d.slice(-2)` (55)
- `mask`: `.replace(/\d{9,}/g, hideMid)` then `.replace(/\b0\d{2,3}(?:[ .-]\d{3,4}){2,3}\b/g, …≥9 digits → hideMid)` (56-59)
- `deepMask` applies `mask` to every string except key `userAgent` at export (61, 726).
- `PASS_RE = /current-password|new-password|one-time-code/i` (38); `isSecret` = `type=password` or autocomplete match → value `'(mật khẩu – không ghi)'` (78-82, 182).
- `sanitizeHtml` (193-208): remove `<script…</script>`, `<style…</style>`, `<svg…</svg>`→`<svg/>`, comments; strip `value=` from password inputs; `data:` URIs ≥ 60 chars → `data:…`; attribute values > 200 chars truncated; collapse whitespace; then `mask`.
- `NOISE_MSG = /(đã nhận được \d+ yêu cầu xử lý|da nhan duoc \d+ yeu cau xu ly)/i` not recorded (35). Disabled controls not polled.
- Names, addresses, dates are NOT masked (export note says so, 716).

**Storage** (`chrome.storage.local`):
- `recState` = `{on, id, start, ver, ua, stopped?, exported?}` (18).
- `recEv:<recId>:<tabInst>:<seq 5-digit>` = `{ev:[…], sn:[…]}` — append-only chunks (19, 277).
- `recLost:<recId>:<tabInst>` = count of unsaved items (20).
- legacy `recEvents`, `recSnaps` (21).
- Flush: immediately for `click|key|submit|pick|stop|note|start|resume`, else 1.5 s debounce; on `pagehide` / `visibilitychange:hidden`.

**Limits** (22-25): `MAX_EVENTS = 4000` per tab, `MAX_HTML = 250000` per snapshot, `MAX_HTML_TOTAL = 3000000` per tab, `MAX_BYTES = 4500000` per tab (then a note "đã đủ … bước" and stop recording on that tab).

**Start/stop protocol**: `start()` joins an existing `recState.on` (multi-tab shared recording) or wipes old keys and writes a new state; other tabs follow through `chrome.storage.onChanged` on `recState` (872-882); page reload resumes (885-890). `stop()` writes `{on:false, stopped}`; any tab can stop all. Extension reload → `onDead()` shows warning badge; a new instance dispatches `vbdlis-ln-rec-new` so stale instances `retire()` (864-869). Badge: shadow host `#vbdlis-ln-rec-host`, fixed bottom-left, buttons "+ Ghi chú" (uses `prompt`) and "■ Dừng & xuất file" (uses `alert`).

**Export format** (`build()`, 670-723; file `vbdlis-ln-ghi-thao-tac-YYYYMMDD-HHMM.json`, `JSON.stringify(obj, null, 1)`, downloaded via detached `<a download>` + blob URL, 724-740):

```
{ tool:'VBDLIS Điền Nhanh – ghi thao tác', recorderVersion:3, panelVersion (host data-ver), started, stopped (ISO),
  site, userAgent, note, tabs?:[inst], lostSteps?, timeline:['mm:ss [tab x] <Vietnamese line>'], events:[…], snapshots:[…] }
```

---

## 5. background.js (service worker)

### 5.1 Message router (`chrome.runtime.onMessage`, 232-327; only types starting `vbdlis-ln-`; async `sendResponse`)

| type | Handler | Response |
|---|---|---|
| `vbdlis-ln-shown` | `tbShownTabs[sender.tab.id] = !!msg.on` | `{ok}` |
| `vbdlis-ln-whoami` | – | `{ok, tabId, incognito}` |
| `vbdlis-ln-claim` | set `tbAutoTab` (or `tbAutoTabAn` if incognito) = sender tab id | `{ok, tabId}` |
| `vbdlis-ln-beep` | `beepOffscreen(msg.kind)` | `{ok}` / `{ok:false, error}` |
| `vbdlis-ln-badge` | `setBadgeBackgroundColor('#dc2626')`, `setBadgeText(msg.text.slice(0,3))` for sender tab | `{ok}` |
| `vbdlis-ln-config` | `loadConfig()` (`cau-hinh.local.json`, e.g. `{ctCV, ctLD}`; BOM stripped; missing → `{}`) | `{ok, config}` |
| `vbdlis-ln-sample` | `loadDataText()` (`data/du-lieu.json` raw text, BOM stripped, missing → `'[]'`) | `{ok, text}` |
| `vbdlis-ln-fill` / `-scan` / `-act` | `runInFrames(tabId, msg)` = inject filler.js all frames (fallback top frame), run `__vbdlisCl.run`; fill → step 2 page-setter + verify | `{ok, frames:[…]}` |
| `vbdlis-ln-np-lib` | inject np-lib.js MAIN top frame, run `__vbd.run(step, {...args, __delay:1500})` | np-lib result or `{ok:false, error:'không nhận được kết quả (trang vừa chuyển?)'}` |
| `vbdlis-ln-rec-inject` | inject recorder.js top frame | `{ok}` |
| `vbdlis-ln-select2` | `fireSelect2(tabId, label)`: act markSelect in all frames, require exactly one hit, then `vbdlisFireSelect2` in that frame (MAIN) | `{ok, frames:[{ok,why?}]}` |
| `vbdlis-ln-arm-file` | `vbdlisArmFile` in sender frame (MAIN) | `{ok, result}` |
| other | – | `{ok:false, error:'Lệnh không hợp lệ'}` |
| (thrown) | `friendlyError(e)` (126-133) | `{ok:false, error}` |

Offscreen document listens to `vbdlis-ln-offscreen-beep` (`kind:'bad'` → 523+392 Hz, else 880+1175 Hz) (offscreen.js:5-29).

### 5.2 Tab lifecycle

- `chrome.runtime.onInstalled` (25-34): if `tbData` undefined → seed from `data/du-lieu.json` (only `.gitkeep` ships in 1.0.3 → `[]`).
- Action click / `_execute_action` (Alt+R in manifest; comments and HUONG-DAN still say Alt+Q) (36-72): VBDLIS tab → inject `panel.js` (toggle); else focus the first `https://bgi.mplis.gov.vn/*` tab and inject panel only if `#vbdlis-ln-dien-nhanh-host` absent; else open `https://bgi.mplis.gov.vn/dc/` and inject on `complete`. Failure → badge "!" + title hint.
- Auto-reopen (`tabs.onUpdated`, 92-113): on `status==='complete'` for `^https://bgi\.mplis\.gov\.vn/`; keys chosen by `tab.incognito` (`tbOptsAn`/`tbAutoTabAn` vs `tbOpts`/`tbAutoTab`); reopen panel when `(opts.tuDong === true && autoTab === tabId)` OR `tbGoList = {tabId, at}` for this tab within 2 min; never if `tbShownTabs[tabId] === false` or host already exists. `reopening` Set prevents double injection.
- `tabs.onRemoved` (114-123): drop tab from `tbShownTabs`.
- Storage keys touched by SW: `tbData`, `tbOpts`, `tbOptsAn`, `tbShownTabs`, `tbAutoTab`, `tbAutoTabAn`, `tbGoList`.

### 5.3 Offscreen beep (205-230)

`chrome.offscreen.createDocument({url:'offscreen.html', reasons:['AUDIO_PLAYBACK'], justification:'Kêu “ting” khi tiện ích dừng chờ bạn'})`, tolerate "single offscreen|already|only one", send message, retry once after recreating.

---

## 6. VBDLIS page knowledge (literal)

### 6.1 Site / URLs
- Host: `https://bgi.mplis.gov.vn/*` (manifest.json:39, 44); home `https://bgi.mplis.gov.vn/dc/` (background.js:38); regex `/^https:\/\/bgi\.mplis\.gov\.vn\//i` (background.js:39, 93).
- Receipt number pattern `KH 2959.<5 digits>.…`: `/KH\s*2959\.\d{5}\.\d/i` (filler.js:1039), `/^KH\s*2959\.\d{5}\.\d/i` (1042). Quy trình code in comment `BNI_XA_KH2959_DK_KCG` (filler.js:1114).
- Username format: `/^[a-z]{2,6}\.[a-z0-9_.]+$/i` in top 90 px (np-lib.js:614-615).

### 6.2 Window titles (titleKey, accent-free, lowercase)
| Regex | Where |
|---|---|
| `CHU_WIN = /^((thong tin\|them\|moi\|cap nhat\|sua\|chi tiet) )*(ca nhan\|chu su dung\|nguoi su dung\|chu so huu)\b/` | filler.js:11, 91 |
| `THUA_WIN = /^((them\|moi\|thong tin\|chi tiet\|cap nhat\|sua) )*thua dat\b/` | filler.js:12, 134 |
| `/^nhap don dang ky\b/` | filler.js:108, 147, 169, 1020, 1029, 1589 |
| `/^((thong tin\|them\|cap nhat\|sua) )*(ho so quet\|giay to dinh kem\|tai lieu dinh kem)\b/` | filler.js:180 |
| `/^chon giay chung nhan\b.*bien dong/` | filler.js:997 |
| `/^tim\b/` (excluded: "Tìm thửa đất") | filler.js:1152, 2087 |
| page headings `/^(danh sach ho so thu ly\|tiep nhan ho so\|xu ly cong viec)$/` | filler.js:863 |
| reception = label "Người nộp hồ sơ" visible | filler.js:875 |
| jc title `/THÊM MỚI/i` (save receipt) | np-lib.js:648 |

### 6.3 Element ids / selectors

Reception (Tiếp nhận hồ sơ):
- `select[name="xaId"]`, `select[name="quytrinh"]`, `#hoTenNguoiNopHoSo` (np-lib.js:532)
- `#tblDanhSachQuyTrinh tbody tr`, `#tblDanhSachQuyTrinh input.chkIsStartFirst` (np-lib.js:536, 543; filler.js:1116)
- `input[name="soBienNhan"]`, `input[name="giayChungMinh"]`, `input[name="diachi"]`, `input[name="ngayhenTra"]` (np-lib.js:545-554)
- `#tbThuaDat` (cols STT | Số thửa | Số tờ | Diện tích | Địa chỉ | Xóa), `#btnOpenFormAddThuaDat`, `#modalAddThuaDat`, `#frmAddThuaDat`, `input[name=soThua|soTo|dienTich|diaChi]`, `#btnAddThuaDat`, `#btnCancelAddThuaDat` (np-lib.js:559-587)
- `#btnSaveDKHoSo` (Lưu hồ sơ), `#btnXuLyHoSo` (np-lib.js:644, 657)
- Labels used by filler: "Phường/Xã", "Phường/Xã/Thị trấn", "Quy trình/Thủ tục", "Số biên nhận", "Địa chỉ tài sản", "Người nộp hồ sơ", "Số giấy tờ", "Địa chỉ", "Tên tài liệu muốn thêm"; button "Thêm thửa đất", "Lưu hồ sơ".
- Parcel table header regexes: Số thửa `/^(so thua|thua so|so thu tu thua|thua dat so)$/`, Số tờ `/^(so to|to so|so to ban do|to ban do|to ban do so|so hieu to ban do)$/`, Diện tích `'dien tich'` or `/^dien tich( m2| m)?$/` (filler.js:944-947); placeholder row "Vui lòng chọn ít nhất một thửa đất" (970).

Workflow (Quy trình xử lý):
- `#modalQuyTrinhXuLy` (np-lib.js:515); `input[type="checkbox"][data-actioncode="<code>"]`; `a.btnXuLyTacVu[data-actioncode="<code>"]` (789, 1151); action codes `TiepNhan, NhapDangKy, GiayToDinhKem, CapNhatDuLieuPhapLy, LuuKhoHoSoQuet, KetISO, TraHoSo`.
- `button.btnWorkflowCommand` text "Chuyển tiếp" (same class as "Chuyển lại") (666).
- Select user: `[id^="modalSelectUser-"]`, `#frmChuyenTiepHoSo_tbUsers tbody tr`, selected = `tr.selectUser`, `#cbbActivity`, `#btnExecuteCommand` (668-696).
- Task column header `/^(cong viec|tac vu|ten tac vu|ten cong viec)\b/` (filler.js:715).

List (Danh sách hồ sơ thụ lý):
- `#txtTraCuuHoSoTiepNhan`, `#btnTraCuuHoSoTiepNhan`, `#tblTraCuuHoSoTiepNhan tbody tr` (DataTables; row data `soBienNhan`, `StateName`, `state.State`, `state.Title`), `.dataTables_processing`, `tr.selected`, `#btnXuly` (np-lib.js:704-762); text `/Bước XL:\s*(.+?)\s*CB chuyển/`, `/Không tìm thấy|Không có dữ liệu/`.

Remote task form:
- `#mdlRemoteForm` (np-lib.js:790); markers `#btnCapNhatDuLieuPhapLy`, `#btnAddHoSoQuet`, `#btnLuuKetISO`, `#btnLuuTraHoSo` (1153).

Nhập đơn đăng ký:
- `input[name="maDon"]` (label "Mã đơn"), `select[name="dieuKienCapGiay"]`, `#chkdangKyLanDau`, `#btnThemChuSuDung`, `#btnThemTaiSan`, trees `#treeChuSuDung`, `#treeTaiSan` (jstree, `li.jstree-node[aria-level="1"]`, loading `.jstree-loading`, empty "Không có dữ liệu"), `#btnLuuDangKyThongTinDangKy` (Lưu thông tin đăng ký), `#btnLuuDangKyThongTinDangKyx` (Hoàn tất) (np-lib.js:792-1072; filler.js:1031).
- Menu items: `.dropdown-menu a[data-value="2"]` = Hộ gia đình (panel `loaiChu:'2'`), `a[data-value="6"]` = Thửa đất (np-lib.js:832, 963); filler finds "Cá nhân" / "Thửa đất" by text.
- Tree node formats: parcel `/(\S+)\s+\((\S+)\)\s*-\s*Diện tích:\s*([\d.,]+)/` (np-lib.js:501); owner `^(Ông\/Bà|Ông|Bà)\s*:`, `Năm sinh\s*:\s*(\d{0,4})` (948-950); "Cá nhân …: Ông|Bà" in HGD (876).

Cá nhân / Hộ gia đình:
- `[id^="mdlChiTietChuSuDung-"]` + `[id^="btnSaveHoGiaDinh-"]` (HGD), `[id^="mdlCaNhanChiTiet-"]` (Lục Nam person), Việt Yên person = `[id^="mdlChiTietChuSuDung-"]` with `[id^="btnSaveCaNhan-"]` and `[id^="vModuleCaNhanChiTiet"]` (np-lib.js:313-314, 826).
- Inputs `hoTen, ngaySinh, namSinh, soGiayTo, maSoDinhDanh, diaChiChiTiet`, `input[type="checkbox"][name="gioiTinh"]`, `select[name="toDanPhoId"]` (318-339); "+ Chủ hộ" = `.btn-green, .btn-success` near own text "Chủ hộ", not `^btnSave` (863-867).

Thửa đất (đơn): `[id^="mdlChiTietTaiSan-"]`, `soThuTuThua`, `soHieuToBanDo`, `dienTich` (×3), `dienTichPhapLy`, `select[name="loaiMucDichSuDungId"]`, `thoiHanSuDung`, `select[name="loaiNguonGocSuDungDatId"]`, `toDanPhoId`, button text "Lưu" (np-lib.js:965-1005).

Giấy tờ đính kèm: `#txtFileName`, `#btnNewFile`, `input[name="tepDinhKem"]`, row `input[type="file"]`, `input[name="dongBoLenMotCua"]`, `thead input[name="selectAll"]`, `#btnUpdateAttactFile`, row text "Nhập thông tin", button "Đóng" (np-lib.js:1088-1140). Upload hook uses `[data-id]` rows (page-setter.js:136-151).

Cập nhật dữ liệu pháp lý: `a[href="#paneGiayChungNhanSBD"]`, `#paneGiayChungNhanSBD`, `input[name="ngayGioCapNhatDuLieuPhapLy"]` (np-lib.js:1163-1171).

Lưu kho hồ sơ quét: `#vModuleHoSoQuetChon span.value.green`, `#lstDonDangKy .dondangky-item`, `#treeThongTinDangKy li.jstree-node` (text `^Thửa đất\s`), `[id^="mdlAddHoSoQuet-"]`, `#tbDanhSachFile tbody tr`, `a[id="btnReviewFileHoSoQuet"]`, `#btnAddFileHoSoQuet`, `[id^="mdlChiTietHoSoQuet-"]`, `select[name="loaiHoSoQuet"]`, `input[name="moTa"]`, `input[name="tenGiayTo"]`, `#btnLuuHoSoQuet`, `[id="btnUploadFile"]`, `a[id="btnSelectFile"]`, `[id^="mdlChonFileHoSoQuet-"]`, `#btnChonFileHoSoQuet`, `#btnCapNhatHoSoQuet` (np-lib.js:1182-1265).

Kết ISO: `input[type="radio"][name="trangThai"][value="0"]`, checkbox near "Bỏ qua kiểm tra", `#btnLuuKetISO` (np-lib.js:1281-1286). Trả hồ sơ: `#btnLuuTraHoSo`; busy overlay text `/^(Đang xử lý|Đang tải|Loading)/i` with fixed/absolute position (1296-1298).

Dialog / widget libraries:
- jQuery-confirm: `.jconfirm.jconfirm-open`, `.jconfirm-title`, `.jconfirm-content`, `.jconfirm-buttons button`, red = `jconfirm-type-red` / `button.btn-red`, OK = `button.btn-orange`, cancel = `button.btn-default` (np-lib.js:129-145).
- Toasts/validation: `.jq-toast-single, .toast, .noty_bar, .growl, .bootbox, .swal2-popup`, `label.error, .field-validation-error` (np-lib.js:211-214).
- Busy: `.dataTables_processing, .blockUI, .loading, .spinner, .loader, [class*="processing"]` width > 20, or leaf text `^Đang xử lý` (np-lib.js:105-107).
- select2: `.select2-container--open .select2-results__option` (not `.select2-results__message`, `.loading-results`, `aria-disabled="true"`), `.select2-search__field`, `.select2-selection__rendered`; option data via `$(li).data('data')` (np-lib.js:240-280, 429).
- Libraries probed by page-setter: `window.AutoNumeric`, `$.fn.autoNumeric`, `kendoNumericTextBox`, `kendoDatePicker`, `DateTimePicker`, `daterangepicker`, `datepicker`, `_flatpickr`, `inputmask` (page-setter.js:27-78).

### 6.4 Dialog texts handled
| Text / regex | Handling | Ref |
|---|---|---|
| `/đã được sử dụng/i` ("Số biên nhận … đã được sử dụng cho hồ sơ khác") | OK, fail step with `TRÙNG:` | np-lib.js:27, 175 |
| `DUP_RE = /đã tồn tại\|trùng\|đã có\|đã được sử dụng/i` | OK + throw TRÙNG | np-lib.js:152 |
| "Thửa đất đã tồn tại" (`/thửa/` + `/đã tồn tại\|trùng\|đã có/`, not "số biên nhận") | OK, cancel add-parcel form, `dupParcel` | np-lib.js:584-590 |
| `/đã tồn tại/i` on save Cá nhân ("Giấy tờ tùy thân đã tồn tại") | Đồng ý ≤ 4 times, 90 s window | np-lib.js:357-361 |
| "Xác nhận – Bạn có thật sự muốn thêm tổ dân phố <tên> …" (`/thêm tổ dân phố/i` + name) | Đồng ý | np-lib.js:431-438 |
| "XÁC NHẬN THÊM MỚI HỒ SƠ" (`/THÊM MỚI/i`) | Đồng ý | np-lib.js:648-652 |
| "Cập nhật địa chỉ tài sản" | OK (generic) | np-lib.js:594 |
| `/trả hồ sơ\|thành công/i` | only accepted dialog in Trả hồ sơ | np-lib.js:1306 |
| `ERR_RE = /(khong the\|khong duoc\|that bai\|khong thanh cong\|(co\|bi\|gap\|xay ra) loi\|^loi\b\|\bloi:\|vui long\|chua chon\|chua dap ung\|khong co quyen\|khong co ma dinh danh\|\berror\b\|exception)/` | error → stop | np-lib.js:195 |
| hints: `/ma dinh danh/`, `/chua dap ung nhom/` | appended GỢI Ý | np-lib.js:203-204 |
| filler `DLG_ERR` | marks error dialog | filler.js:382 |
| question words `/co muon\|co chac\|ban muon\|that su muon\|hay khong\|xac nhan/` or `?` | `sole` rule refuses | filler.js:1321 |

### 6.5 Extension DOM markers / globals / events
- Hosts: `#vbdlis-ln-dien-nhanh-host` (panel, open shadow root, attr `data-ver`), `#vbdlis-ln-rec-host` (recorder badge).
- Attributes: `data-vbdlis-ln-id`, `data-vbdlis-ln-save`, `data-vbdlis-ln-tplbtn`, `data-vbdlis-ring`, `data-vbdlis-ln-for`, `data-vbdlis-ln-armed`.
- Globals (isolated): `__vbdlisCl`, `__vbdlisClActive`, `__vbdlisClRec`. Globals (MAIN): `__vbd`, `__vbdUserHook`, `__vbdUserAt`, `__vbdlisClFileHook`, `__vbdlisClOrig`, `__vbdlisClLastClick`.
- DOM events: `vbdlis-ln-fill-end`, `vbdlis-ln-rec`, `vbdlis-ln-rec-new`.

### 6.6 Timeouts (filler: × SPEEDK 1–4)
- filler: open window poll 100 × 150 ms (~15 s) then 600 ms; menu 150 ms between clicks; select-dependent retry 10 × 300 ms; 600 ms after a select changes; recheck 700 ms; verify 400 ms; focusSave idle 3 s; flash 2.5 s; ring 15 s/10 s; OPEN reuse 3 s, purge 10 min; observer debounce 150 ms.
- page-setter: 120 ms per item.
- np-lib: waitFor default 15 s/200 ms; user idle 3 s (≤ 2 min); A_fill form 25 s, dup poll 3 s; A_addThua 20 s; sel2 options 20 s, verify 6 s, dropdown 4 s, search box 3 s, suggestion 10 s, add-TDP 3.2 s/6 s/10 s; saveCaNhan 90 s (+30 s after OK, ≤ 4 OKs); HGD popup 20 s, save HGD 25 s, tree 20 s; Chuyển tiếp 20 s + stable list ≤ 15 s; Thực thi 40 s; L_search 25 s; LD_list 30 s + 20 s/page, ≤ 50 pages; B_openTask 30 s + Mã đơn 60 s; upload 120 s (+60 s); Trả hồ sơ 5 min; jcClick close 8 s then DELAY (1500 from SW); run post-check 800 ms for A_*.
- SW: tbGoList 2 min.

---

## 7. Chrome Web Store concerns

| Concern | Where | Note |
|---|---|---|
| `"key"` in manifest | manifest.json:5 | Web Store uploads must not contain `key` (it is only for unpacked builds); remove for store build. |
| MAIN-world injection of a large script | background.js:291-297 (np-lib.js), 159-164, 177-182, 313-317 | Runs extension code in the page's JS context with page jQuery/Select2/DataTables. Reviewers look closely; needs justification. |
| Overriding page/global prototypes | page-setter.js:173-182 (`HTMLInputElement.prototype.click`/`showPicker` permanently, until reload); np-lib.js:367-378 (temporary); np-lib.js:118-122 (`window.alert` replaced during each step) | Monkey-patching native APIs in page world. vbdlisArmFile also adds a global capture click listener (133-140). |
| Page reads extension shadow DOM | page-setter.js:155-157 | MAIN-world code reads `#vbdlis-ln-dien-nhanh-host.shadowRoot` → shadow root is `open`; any page script can read the panel (and staged files / personal data). |
| Reading page internals | np-lib.js:742-762 (DataTables row data), 272/414 (`$(li).data('data')`) | Reads app's in-memory data, not only DOM. |
| HTML snapshots stored locally | recorder.js:319-324 | `outerHTML` of page/modals (up to 3 MB per tab) incl. names/addresses saved to `chrome.storage.local`, exported as a download. Only ≥ 9-digit numbers and passwords masked. Needs privacy disclosure. |
| Always-on content script | manifest.json:41-51 | recorder.js on every VBDLIS page (inert unless recording). |
| `innerHTML` | np-lib.js:135 (read-only `.test`), recorder.js:814, 847 (static strings + numbers only) | No page data interpolated into innerHTML; filler/scan return data to panel (panel rendering not reviewed here). |
| Dynamic RegExp from messages | filler.js:1188, 1205, 1283, 1307; np-lib.js:770 | Regex sources come from panel, not page. No `eval` / `new Function` in these files. |
| Network | background.js:14, 79 | Only `fetch(chrome.runtime.getURL(...))` of packaged files (`data/du-lieu.json`, `cau-hinh.local.json`). No remote requests in these modules. Uploads happen through the site's own UI. |
| Auto-clicking consequential buttons | filler `clickBtn`, `clickMark`, `answerDialog`, `tplClick` (no NEVER_BTN); np-lib `W_execute`, `HT_ketISO`, `HT_traHoSo` | Automates a government land-registry system (submits forms, forwards dossiers). Store policy on automation/impersonation of user actions; single-purpose description needed. |
| Untrusted event synthesis | np-lib.js:89-95 (keydown/keyup), filler.js:681 | Simulated typing. |
| Broad matching | host_permissions only `https://bgi.mplis.gov.vn/*`; filler injected `allFrames:true` | Narrow host; frames on that host only (cross-origin frames silently skipped). |
| `unlimitedStorage`, `offscreen` (AUDIO_PLAYBACK) | manifest.json:11-12 | Justify: file queue + recordings; beep. |
| Embedded personal data at install | background.js:25-34 seeds from `data/du-lieu.json` | 1.0.3 ships only `.gitkeep`; a store build must never bundle TB data. |
| `prompt()` / `alert()` from content script | recorder.js:825, 832-837 | UX only. |
| Shortcut mismatch | manifest Alt+R vs background.js:2, 129, HUONG-DAN (4×), panel.js (5×) say Alt+Q | Cosmetic but user-facing. |

---

## 8. HUONG-DAN.md – documented features/workflows (in order)

1. Intro – tool fills VBDLIS from TBXN data; by default never clicks Lưu hồ sơ / Lưu thông tin đăng ký / Hoàn tất / Chuyển tiếp / Thực thi / Trả hồ sơ unless 🤖 is on.
2. 🤖 Tự động hết – full chain per TB: reception + 2 attached files, Xử lý hồ sơ → Chuyển tiếp to chuyên viên, Nhập đơn, Chuyển tiếp to lãnh đạo, search returned dossiers in Danh sách hồ sơ thụ lý, tác vụ 2/3, optional Kết ISO, Trả kết quả, Trả hồ sơ; settings (accounts, speed, Chạy thử), safety rules, auto-resume / ⏸ tạm hoãn, per-tab claim.
3. 👔 Vai trò Lãnh đạo – scan list, ký duyệt (tick Đã xử lý) → Chuyển tiếp bước 4 to configured account, Chạy liên tục with F5 reload, retry/skip table.
4. Lãnh đạo và chuyên viên cùng lúc trên một máy (1.0.2) – incognito window keeps its own Vai trò/🤖/options (`tbOptsAn`, `tbAutoTabAn`); TB data, progress, file queue shared; requires "Allow in incognito".
5. Bản 1.0.3 changes – "Tự sang TB sau" semantics, Chọn GCN biến động → ⏸ + Đóng, 90 s wait for "Giấy tờ tùy thân đã tồn tại", Trả hồ sơ warning handling, list-row retry.
6. Tab "Trường" – scan all fields/buttons/dialogs of the open window, tick fields (Dữ liệu TB / Giá trị mẫu), per-window templates, ordered button clicks, teach 🤖 to answer dialogs, export/import config (`cau-hinh-truong-vbdlis-….json`).
7. Chọn thư mục file quét (TB 18xx) – folder `TB <n>` with DDK/TBXN PDFs, receipt number must match, Windows 260-char path issue.
8. Cài đặt (một lần) – load unpacked, pin.
9. "▶ Chạy cả TB" – context-aware run on Tiếp nhận (Phường/Xã, quy trình, số biên nhận, first parcel, người nộp, parcel table check, highlight Lưu hồ sơ) and stop conditions.
10. Bước Nhập đơn đăng ký – identify dossier by Mã đơn/tree, Điều kiện cấp giấy + Đăng ký lần đầu, auto-add/save owners, add parcels, phiếu đối chiếu, partial per-tab filling.
11. Quy trình xử lý tự động (tác vụ 2 và 3) – drop scan files into queue; Cập nhật dữ liệu pháp lý; Lưu kho hồ sơ quét with DDK+TBXN matching rules.
12. Theo dõi tiến độ – 4 states (○ ◐ ✓ ⏸), per-step timestamps, "số biên nhận đã được dùng", ⚡ Soát loạt, ☰ Tiến độ, bulk state change, backup / CSV import of progress.
13. Thửa trùng – tự bỏ qua – duplicates within TB, across TBs, user-cancelled, "đã tồn tại" auto-close; "Mở lại để thêm".
14. Kiểm tra nhanh rồi Enter, tiếng báo – focus on Lưu, summary line, "ting" + blinking tab title.
15. Ghi thao tác – ● record, multi-tab, + Ghi chú, ■ Dừng & xuất file, what is / isn't recorded, masking.
16. Điền từng phần – per-tab manual fill (Biên nhận, Chủ SD, Thửa đất, Giấy tờ), ✓/✗ results, defaults (Thời hạn 50 năm, Nguồn gốc, ONT→ODT), masked numeric fields.
17. Nút "Kiểm tra trang" – probe that every field/button is still found.
18. Thêm dữ liệu TB mới – Cách 0 CSV (column "Dòng": Người nộp / Chủ n / Thửa n, `="…"` numbers, "Cần xem"), Cách 1 `data/du-lieu.json`, Cách 2 loose `.json` drag-drop, Cách 3 paste JSON (auto-fix); JSON schema example `{tb, soBienNhan, nguoiNop{hoTen,soGiayTo,diaChi}, chu[{hoTen,ngaySinh,namSinh,gioiTinh,loaiGiayTo,soGiayTo,ngayCap,ngayHetHan,noiCap,diaChi}], thua[{soThua,soTo,dienTich,mdsd,diaChi}], giayTo[], ghiChu}`.
19. Phóng to / thu nhỏ bảng điền – resize, drag, 📌 dock right, log splitter.
20. Xóa dữ liệu – TB đang chọn / Tất cả TB / Bản ghi thao tác; Xóa dấu ✓.
21. Lưu ý – data stays local, file queue auto-deleted after attach, reload instructions, `test/` folder.

(DOC-TRUOC.md adds: install via Load unpacked; Claude skill `du-lieu-tool-luc-nam` produces `du-lieu-…-Phan-k.xlsx` + `TB <số>` folders; Dữ liệu → Mở file…; one TB part per tab; check xã Lục Nam code 7444, Nghĩa Phương rules, NN term 2076; auto-⏸ for parcels with existing GCN / "đã tồn tại trong lịch sử".)
