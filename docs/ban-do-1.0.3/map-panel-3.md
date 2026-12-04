# panel.js map — region 3: lines 7450–10063

File: `/Users/stephhoang/Documents/jobs/cdsbn/Bo-cong-cu-Luc-Nam/vbdlis-dien-nhanh-luc-nam-1.0.3/panel.js` (v1.0.3)

Categories: **a** = pure logic/data · **b** = panel UI render/events · **c** = automation that reads/clicks the VBDLIS page DOM · **d** = storage · **e** = messaging to the service worker.

Context from lines 77–240 (outside region, used everywhere): `norm` (strip accents, đ→d, lowercase), `esc`, `debounce`, `getPath`/`setPath` (dotted path, numeric part → array), `byTb` (sort by numeric tb), `store = chrome.storage.local`, `INCOG`, `kOpts()` → `'tbOpts'|'tbOptsAn'`, `kAuto()` → `'tbAutoTab'|'tbAutoTabAn'`, `kOptsOther()`, `ACC_KEYS=['ctCV','ctLD','ctB4']`, `accFill(other, prev)`, `S` (state object, l.129), `safeSet`, `safeRemove`, `dirtyTbs`, `deletedTbs`, `saveData` (debounced 300 ms, merges per-TB into `tbData`), `markDirty`, `doneBase`/`saveDone` (per-key merge into `tbDone`), `saveUi()` (writes `tbCur, tbRecv, tbCurBy, tbTab` + saveDone), `curTB()`, `recvTB()`, `setPtr(id)`, `viewTb(x)`, `isDone`, `clearDone(id)` (keeps `…|pending` keys).

---

## 1. Function / const inventory

### 1.1 "dữ liệu" (7450–7739)

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `explainJsonError(e, src)` | 7453–7488 | a | Turns a JSON.parse error into a Vietnamese message with line/column and the text of the line | — |
| `parseJsonLoose(txt)` | 7489–7517 | a | Strips BOM, parses JSON; on failure applies auto-fixes and retries; returns `{j, fixes}` | explainJsonError |
| `parseData(txt)` | 7518–7542 | a | JSON → TB array (unwraps wrappers), checks `tb`, normalizes areas; attaches `.fixed`, `.bad`, `.autofix` | parseJsonLoose, normArea (2153) |
| `adoptData(nv)` | 7543–7548 | a+b | Replace `S.data` with data written by another tab, then re-render | npData (2233), render, setStatus |
| `chrome.storage.onChanged` listener | 7550–7652 | d+b | Cross-tab sync of opts, autoTab, tbTpl, tbStage, scanQ, tbDone, tbData | AUTO, accFill, tplFix, tplAdopt, qn, render, renderTop, renderScanQ, hasScanFor, tbPairs, saveSweepSeen, stagePending, doneChanged |
| root `focusout` listener | 7653–7663 | b | 400 ms after blur: apply pending data, apply deferred `viewWant` | adoptData, viewTb |
| `removeTbs(ids)` | 7665–7694 | a+d+b | Delete given TBs (`null` = all); fix `S.cur`/`S.recv`; record `tbDeleted`; save | npData, saveUi, setResult, render |
| `applyItems(items, replace)` | 7697–7739 | a+d+b | Merge or replace TB list into stored `tbData`; clear ✓ marks of changed TBs; un-delete; builds the result sentence | clearDone, setPtr, npData, saveUi, render |

### 1.2 "dữ liệu TB bằng Excel" (7740–8000)

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `XL_COLS` | 7745–7752 | a | Ordered [key, header] list for the sheet (see §2.2) | — |
| `XL_OPT` | 7753 | a | Columns exported only if some TB uses them | — |
| `XL_TB` | 7754 | a | TB-level cells | — |
| `XL_CHU` | 7755 | a | Owner (chủ) cells | — |
| `XL_THUA` | 7756 | a | Parcel (thửa) cells | — |
| `XL_NOP` | 7757 | a | Applicant (người nộp) cells | — |
| `XL_KNOWN` | 7758 | a | Keys the sheet controls (other keys of an old record are kept on import) | — |
| `xlCanon(o)` | 7760–7765 | a | Canonical JSON (sorted keys, no empties, numbers→string) for equality | — |
| `XL_ALIAS` | 7767–7772 | a | Extra header aliases (normalized) → key | — |
| `xlNorm(s)` | 7773 | a | `norm` then non-alnum→space | norm |
| `xlKeyOf(h)` | 7774–7779 | a | Header text → key | XL_COLS, XL_ALIAS |
| `xlText(v)` | 7780 | a | NBSP→space, collapse spaces, trim | — |
| `xlNum(v)` | 7781 | a | `1890.0` → `1890` | xlText |
| `xlId(v, loai, who, notes, bad)` | 7783–7797 | a | Normalize ID number (remove spaces/dots/dashes, restore lost leading 0, detect scientific notation) | norm |
| `cccdLech(p)` | 7799–7812 | a | Cross-check 12-digit CCCD against birth year and gender | digitsOf (2670), CCCD_THAY (39), norm |
| `tbsFromSheet(rows)` | 7814–7938 | a | Sheet rows → TB array + report (`fixed, bad, autofix, errs, xl`) | csvUnwrap, xlKeyOf, xlNorm, xlText, xlNum, xlId, normArea |
| `xlChecks(x)` | 7940–7976 | a | "Cần xem" warnings per TB/applicant/owner/parcel (warn only) | khPairs, uniq, sameSet, thuaKey (2746), dupMap, chuGaps, digitsOf, cccdLech, thuaErrors, thuaMdsd, isDatO, thuaNguonGoc, thuaThoiHan (all outside) |
| `dataSheetRows(list)` | 7978–8000 | a | Build export rows `{rows, cols, warn}` | XL_*, xlChecks |

### 1.3 "ghi file CSV dữ liệu TB" (8001–8288)

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `csvCell(v)` | 8004–8011 | a | Encode one cell (see §2.3) | — |
| `csvUnwrap(v)` | 8013–8016 | a | Decode `="…"` cells on import | — |
| `exportDataCsv()` | 8018–8022 | a+b | Download `du-lieu-tb-<stamp>.csv` (UTF-16LE TSV) | dataSheetRows, saveFile (13412), utf16Tsv (13655), stamp (13420) |
| `isSheetFile(f)` | 8026 | a | `.csv/.tsv/.txt`, or non-.json with csv/tab-separated MIME | — |
| `isXlsxFile(f)` | 8027 | a | `.xlsx/.xlsm/.xlsb` (not `.xls`) | — |
| `XLSX_NO` | 8028 | a | Error text for legacy `.xls` | — |
| `csvRows(f)` | 8029–8034 | a | Read a text sheet; reject ZIP/OLE magic | decodeText (13496), parseDelimited (13511) |
| `importFiles(files)` | 8035–8102 | a+d | Read many files (xlsx/csv/json), merge, apply "file luôn đúng" rules, call applyItems; returns `{text, bad}` | tbsFromSheet, readSheetRows (13622), csvRows, parseData, xlCanon, tbPairs, sameSet, applyItems |
| `syncFromFolder()` | 8106–8150 | e+d+a | Three-way sync from bundled `data/du-lieu.json` via SW (snapshot in `tbFile`) | send('vbdlis-ln-sample'), parseData, friendly |
| `openData()` | 8152–8288 | b (+d via helpers) | Builds and wires the "Dữ liệu TB" dialog | importFiles, parseData, applyItems, exportDataCsv, removeTbs, recorder, copyText, send, coverPanel (13488), isAlive, DEAD_MSG, friendly, curTB |
| ↳ `guard` | 8176–8178 | b | Document-level dragover/drop preventDefault while the dialog is open (keeps the browser from opening a dropped file) | — |
| ↳ `closeDlg` | 8181–8187 | b | Remove dialog, un-inert panel, remove guards | coverPanel |
| ↳ `msg(t,bad)` | 8210–8214 | b | Write `#dlgMsg` | — |

### 1.4 "ghi thao tác" (8290–8326)

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `recorder()` | 8292–8295 | e | Ensure `window.__vbdlisClRec` exists (asks the SW to inject recorder.js) | send('vbdlis-ln-rec-inject') |
| `updateRecBtn(on)` | 8296–8303 | b | Toggle `#rec` class/title | $ |
| `toggleRec()` | 8304–8325 | b+e | Start recording, or stop and export the recording file | recorder, setResult, setStatus |
| `document` `vbdlis-ln-rec` listener | 8326 | b | Recorder state → button | updateRecBtn |

### 1.5 "🤖 Tự động hết: bật / tắt" (8328–8413)

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `toggleAuto(fromMini)` | 8330–8413 | b+d+e+a | Turn auto mode on (confirm on the first enable per role; reset many engine flags; claim tab; kick `autoTick`) or off | AUTO, isLd, ldRecv, ldWaitMs, LD_MAX, ldSave, userStopSet, dropHold, saveSweepSeen, roundReset, setSweepPause, audioReady, autoTick, send('vbdlis-ln-claim'), safeSet, render, renderTop |

### 1.6 "sự kiện" (8415–9258)

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `deadGuard()` | 8417–8421 | b | If the extension was reloaded, print DEAD_MSG and return true | isAlive, setResult |
| root `input` | 8422–8453 | b+d | Template idx/order/value typing; `data-path` edits → `setPath(curTB)` + markDirty | tplDead, tplAutoSave, markDirty |
| root `change` | 8455–8747 | b+d | All selects/checkboxes/file inputs (see §4.2) | many |
| root `click` | 8749–9229 | b (+c via callees) | All buttons (see §4.3) | many |
| `panelMin(on)` | 9232–9237 | b | Toggle `.min`, button text, re-apply dock | dockApply |
| host `vbdlis-ln-min` listener | 9238 | b | External toggle-minimize event | panelMin |
| `.hd` mousedown drag | 9240–9258 | b | Drag floating panel; saves box | saveBox |

### 1.7 Resize / dock / splitter / drop (9260–9587)

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `let BOX` | 9262 | b | Cached `tbBox` | — |
| `applyBox(b)` | 9263–9282 | b | Apply saved size/position/log height/dock | dockSet |
| `saveBox()` | 9283–9306 | b+d | Persist `tbBox` | safeSet |
| `DOCK` | 9313 | b | `{on, w:420, timer}` | — |
| `DOCK_CSS_ID`, `DOCK_ATTR`, `DOCK_OVERLAY`, `DOCK_TOAST` | 9314–9317 | b+c | Ids/selectors for squeezing the VBDLIS page | — |
| `dockCss(w)` | 9318–9325 | b+c | CSS injected into the VBDLIS page (margin-right on html, overlays and toasts shifted) | — |
| `dockFix(w, scan)` | 9327–9347 | c | Find fixed full-width bars touching the right edge and shrink them (saves old inline values in attr) | HOST_ID |
| `dockUnfix()` | 9348–9360 | c | Restore those bars | — |
| `dockApply(scan)` | 9362–9392 | b+c | Position host; add/remove page CSS class + style | dockCss, dockFix, dockUnfix |
| `dockSet(on, initial)` | 9393–9426 | b+d | Toggle dock; 2 s interval re-apply (scan every 3rd tick = 6 s) | dockApply, saveBox |
| MutationObserver on host style | 9428–9438 | b | Re-apply dock 50 ms after the host is hidden or shown | dockApply |
| window `resize` | 9439 | b | Re-apply dock | — |
| `.dz` mousedown/dblclick | 9441–9474 | b | Resize docked width (300…70 % of viewport; dblclick → 420) | dockApply, saveBox |
| `#split` mousedown/dblclick | 9476–9509 | b | Resize the log area (`--rh`, min 40) | saveBox |
| `.rz` grips mousedown/dblclick | 9510–9546 | b | Resize the floating panel (min 300×200; class `l` = left grip) | saveBox |
| `hasFiles(e)` | 9549 | b | DataTransfer has Files | — |
| pn `dragover`/`dragleave`/`drop` | 9550–9587 | b+d | Drop files/folders: scans → queue, else import data | filesFromEntries (13139), isScanFile, queueScanFiles, importFiles |

### 1.8 "đính kèm file quét: hàng chờ" (9589–9726)

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `isScanFile(f)` | 9594 | a | `.pdf/.jpg/.jpeg/.png/.tif/.tiff` or pdf/image MIME | — |
| `shownEl(el)` | 9595 | c | Connected, has client rects, not visibility:hidden | — |
| `SCAN_KIND` | 9596 | a+c | `{don:'Đơn đăng ký', tbxn:'Thông báo xác nhận kết quả đăng ký'}` (VBDLIS file-type labels) | — |
| `scanKindOf(s)` | 9597–9602 | a | Name/label → `'don'|'tbxn'|''` | norm |
| `khPairs(s)` | 9604–9613 | a | Receipt number → `['tờ|thửa', …]` or `null` | idNorm (2476) |
| `openDossierNumbers()` | 9617–9647 | c | Read the receipt number(s) of the dossier open on the page | norm, shownEl, HOST_ID |
| `hsqTable()` | 9649–9655 | c | Find the visible "Danh sách tập tin" table | shownEl |
| `scanRows()` | 9657–9678 | c | Parse rows of that table: `{tr,input,id,kind,label,upBtn,uploaded()}` | hsqTable, scanKindOf |
| `let capRingTimer` | 9679 | c | Timer handle (used elsewhere) | — |
| `ringScan(el,on)` | 9680–9682 | c | Yellow box-shadow on a page element | — |
| `ringFor(el,ms)` | 9684–9689 | c | Highlight for ms | ringScan |
| `waitUntil(cond, ms, alive)` | 9691–9701 | a/c | Poll every 250 ms; timeout `ms*slowK()` | slowK (2472) |
| `clickPage(el)` | 9703–9714 | c | Click a page element; suppress navigation of `<a href="">` for that click | — |
| `visIn(sel, scope)` | 9715 | c | First visible match outside the panel | shownEl |
| `uniq(a)` | 9716 | a | Dedupe | — |
| `sameSet(a,b)` | 9717–9721 | a | Set equality | uniq |
| `tbPairs(x)` | 9723–9726 | a | TB's parcel set: from `soBienNhan`, else from `thua[]` | khPairs, thuaKey |

### 1.9 "HÀNG CHỜ file quét" (9728–10061)

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `SCANF = 'scanF:'` | 9730 | d | Key prefix of file contents | — |
| `S.scanQ = []` | 9731 | d | Queue cache | — |
| `let scanQChain` | 9732 | d | Serializes queue edits within the tab | — |
| `loadScanQ()` | 9733–9739 | d | Read `scanQ` into `S.scanQ` | — |
| `editScanQ(fn)` | 9741–9755 | d+b | Read-modify-write `scanQ` under `navigator.locks` `'vbdlis-ln-scanQ'`; then renderScanQ | renderScanQ |
| `readB64(file)` | 9756–9762 | a | File → base64 (FileReader dataURL, header stripped) | — |
| `newScanId()` | 9763 | a | `'f' + Date.now().toString(36) + 5 random base36 chars` | — |
| `SHORT83` | 9765 | a | Windows 8.3 short name regex | — |
| `LONG_PATH` | 9766 | a | Message text | — |
| `fileGone(err)` | 9768 | a | NotFoundError detection | — |
| `queueScanFiles(files)` | 9770–9921 | a+d+b | Validate, match to TB, store contents, update queue, report HTML | khPairs, scanKindOf, tbPairs, isNP, loadScanQ, readB64, editScanQ, scanGroups, setStatus, setResult, friendly |
| `unqueueScan(ids)` | 9922–9929 | d | Remove items + their contents | editScanQ |
| `storeKeys()` | 9930 | d | `store.getKeys()` or keys of `get(null)` | — |
| `clearScanQ()` | 9931–9937 | d | Remove all `scanF:*` and empty the queue | editScanQ, storeKeys |
| `sweepScanOrphans()` | 9939–9950 | d | Remove `scanF:*` not in queue and older than 10 min (time decoded from id) | loadScanQ, storeKeys |
| `scanFileOf(item)` | 9952–9960 | d+a | Stored base64 → `File` | — |
| `hasScanFor(pairs)` | 9965–9968 | a | Queue has both DDK and TBXN for the set, no conflict | scanPick |
| `scanReady(x)` | 9971 | a | hasScanFor, or `stage.quet` set by the extension (not `'tay'`) | hasScanFor, tbPairs |
| `scanPick(pairs, q)` | 9972–10006 | a | Choose files per kind (exact / split-name subsets / partial / conflict) | uniq, sameSet |
| `scanGroups()` | 10008–10021 | a | Group the queue by TB for display | tbPairs |
| `scanQHtml()` | 10022–10038 | b | Chips HTML per group | scanGroups, esc |
| `scanCardHtml()` | 10040–10048 | b | "📎 Hồ sơ quét" card for the Giấy tờ tab | scanQHtml |
| `renderScanQ()` | 10049–10059 | b | Update `#scanQBtn`, `#scanQList`, `#scanQCount` | scanQHtml |
| `dropScanStash()` | 10061 | b/c | Remove temporary `input[data-vbdlis-ln-for]` (file stash used by the upload hook) from the panel root | — |

(10063+ `qtTaskLink` belongs to the next region; it starts with selector `a.btnXuLyTacVu[data-actioncode="${code}"]`.)

---

## 2. Data formats

### 2.1 TB JSON (paste box, `.json` files, `data/du-lieu.json`, `tbData`)

- Input wrapper (7521): a top-level array; or `{tb:[…]}`; or `{data:[…]}`; or a single object → `[obj]`.
- Each item must have `tb` (non-empty), else the error `Mục thứ N thiếu trường "tb" (số thông báo)` (7525). `tb` is converted to a string (7526).
- Record shape (as implied by the XL_* lists and usage):
  - TB level: `tb`, `soBienNhan`, `diaChiTaiSan`, `giayTo` (string[]), `ghiChu`, `phuongXa`, `quyTrinh`, `dieuKienCapGiay`, `dangKyLanDau`.
  - `nguoiNop`: `{hoTen, soGiayTo, diaChi}`.
  - `chu[]`: `{hoTen, ngaySinh (dd/mm/yyyy), namSinh, gioiTinh ('Nam'|'Nữ'), loaiGiayTo, soGiayTo, noiCap, diaChi, loaiDoiTuong, danToc, quocTich}`.
  - `thua[]`: `{soThua, soTo, dienTich, dienTichPL, mdsd, diaChi, thoiHan, nguonGoc}` (7756: "thứ tự ô như dữ liệu JSON").
  - Unknown extra keys are allowed and preserved through a CSV import (7074–7078).
- Area normalization (`dienTich`, `dienTichPL`) uses `normArea` (2153, outside): strips `="…"`, spaces, trailing `m²/m2`; `56,5`→`56.5`; `1.712,6`→`1712.6`. Ambiguous `1.225` and `1,225` give errors. Error message: `TB <tb> thửa <soThua>/<soTo>: <err>` (7534).
- Loose-JSON auto-fixes, applied in order (7504–7510):
  1. `/,(\s*[}\]])/g` → `$1`: "bỏ dấu phẩy thừa trước } ]"
  2. `/("\s*:\s*)(\d+),(\d{1,3})(?=\s*[,}\r\n])/g` → `$1"$2.$3"`: decimal comma becomes a quoted string
  3. `/("|\d|true|false|null|[}\]])([ \t]*\r?\n\s*)(?=["{\[])/g` → `$1,$2`: add a missing comma at end of line
  4. (only if still failing) `/[“”„‟]/g` → `"`
- Error text (7478, 7484–7486): `JSON bị cụt ở cuối (dòng N) …`; or `JSON sai ở dòng L, cột C: «…» (dòng trước: «…») – thường do thiếu dấu phẩy …`; or `JSON sai: <msg>`. Location is parsed from Chrome's messages: `line (\d+) column (\d+)`, `position (\d+)`, the `…"snippet"…` excerpt, `"…" is not valid JSON`, `end of JSON input`.
- Copy-out (`dlgCopy`, 8228): `JSON.stringify(S.data, null, 2)`.

### 2.2 Sheet (xlsx / csv / tsv / txt) → TB (`tbsFromSheet`, 7814)

- **Columns `XL_COLS` (7745–7752), in export order (key → header):**
  `tb` TB · `dong` Dòng · `hoTen` Họ tên · `ngaySinh` Ngày sinh · `namSinh` Năm sinh · `gioiTinh` Giới tính · `loaiGiayTo` Loại giấy tờ · `soGiayTo` Số giấy tờ · `noiCap` Nơi cấp · `soTo` Số tờ · `soThua` Số thửa · `dienTich` Diện tích · `dienTichPL` Diện tích PL · `mdsd` MĐSD · `nguonGoc` Nguồn gốc · `thoiHan` Thời hạn · `diaChi` Địa chỉ · `soBienNhan` Số biên nhận · `diaChiTaiSan` Địa chỉ tài sản · `giayTo` Giấy tờ · `ghiChu` Ghi chú · `phuongXa` Phường/Xã · `quyTrinh` Quy trình · `dieuKienCapGiay` Điều kiện cấp giấy · `dangKyLanDau` Đăng ký lần đầu · `loaiDoiTuong` Loại đối tượng · `danToc` Dân tộc · `quocTich` Quốc tịch · `canXem` Cần xem
- Optional on export (`XL_OPT`, 7753): ngaySinh, dienTichPL, phuongXa, quyTrinh, dieuKienCapGiay, dangKyLanDau, loaiDoiTuong, danToc, quocTich. They are exported only if some TB, owner or parcel has a value (7979–7981).
- Header matching (7773–7779): `xlNorm` = `norm()` then `/[^a-z0-9]+/g`→space. A header matches if it equals xlNorm(label), else via `XL_ALIAS` (7768–7771): `so tb`,`tb so`,`so thong bao`→tb; `loai dong`→dong; `ho va ten`,`ten`→hoTen; `so cccd`,`cccd`,`so dinh danh`→soGiayTo; `to`,`to ban do`,`so to ban do`→soTo; `thua`,`thua so`→soThua; `dien tich m2`→dienTich; `muc dich`,`muc dich su dung`,`loai dat`,`mdsd cap giay`→mdsd; `so bn`→soBienNhan; `dia chi thua`→diaChi; `thoi han sd`→thoiHan; `nguon goc dat`→nguonGoc.
- Header row: the first of the first 15 rows that contains both `tb` and `dong` keys (7818–7825). If none: when the first 10 rows contain `trang thai`, the error is `đây là file tiến độ – nạp ở ☰ Tiến độ → “⬆ Nạp tiến độ…”`; else `không thấy hàng tiêu đề có cột “TB” và cột “Dòng” – dùng file mẫu (nút “⬇ Xuất CSV”)` (7828–7829).
- Every cell first passes `csvUnwrap` (7815). Column `canXem` is ignored on import. When a key repeats across columns, the first non-empty value wins (7839).
- Row kind from `xlNorm(Dòng)` (7849): `^nguoi nop`→nop; `^chu\b`→chu; `^thua\b`→thua; `^(tb|ho so|chung)?$` (incl. empty)→tb-only row; anything else → row error `hàng N (TB x): cột Dòng ghi “…” – không hiểu (ghi Người nộp / Chủ / Thửa), bỏ hàng`.
- TB number: `xlNum(v.tb)` minus a leading `tb\s*` prefix (7843). Missing → `hàng N: thiếu số TB – bỏ hàng`. Fully empty rows are skipped.
- TB-level cells (`XL_TB`) may sit on any row; the first non-empty value wins; differing values add the note `TB x: ô “<label>” ghi khác nhau ở nhiều hàng – lấy hàng đầu` (7856–7860).
- `giayTo` is split on `/\s*[;\n]\s*/` (7872).
- Rows are grouped by TB in file order. Owners and parcels keep row order; `Chủ 1/2`, `Thửa 1` numbering is not used for ordering.
- Owner normalization (7874–7907):
  - `soGiayTo` → `xlId`: `^\d+(\.\d+)?e\+?\d+$` → bad `…bị Excel đổi thành số mũ…`; strip `[\s.\-]`, or `\.0+$`; if 11 digits and (`loaiGiayTo` empty or contains `can cuoc`) → prefix `0` with a note.
  - `ngaySinh`: a 4–5-digit Excel serial converts via 1899-12-30 epoch; `d/m/yyyy` (separators `/ . -`) or `yyyy-mm-dd` → `dd/mm/yyyy`; fills `namSinh` if missing; otherwise bad `ngày sinh “…” không đọc được (ghi dd/mm/yyyy)`.
  - `namSinh`: last 4 digits, else bad `năm sinh “…” không phải 4 chữ số`.
  - `gioiTinh`: `nam`→`Nam`, `nu`→`Nữ`.
- Parcels: `soTo`, `soThua` → `xlNum`; areas → `normArea` (count goes to `fixed`).
- `nguoiNop`: from the Người nộp row (`XL_NOP` = hoTen, soGiayTo, diaChi; soGiayTo via xlId). If missing → copied from `chu[0]` with the note `không có hàng Người nộp – lấy chủ thứ nhất`.
- Return value: an array with props `fixed, bad, autofix(notes), errs(row errors), xl=true`.
- **xlsx reader** (outside region, 13556–13628; called via `readSheetRows`): hand-written ZIP reader. It finds EOCD `0x06054b50` in the last 65557 bytes, walks central directory `0x02014b50`, and supports method 0 (stored) or 8 (deflate via `DecompressionStream('deflate-raw')`); other methods raise an error. The first `<sheet>` of `xl/workbook.xml` is resolved via `xl/_rels/workbook.xml.rels` (default `xl/worksheets/sheet1.xml`). It uses `xl/sharedStrings.xml` (`<si>` concat of `<t>`), and cell types `s`, `inlineStr`, else `<v>` raw (so dates arrive as serials and numbers as `1890.0` style text). Columns come from the `r` ref letters. The `PK` magic selects the xlsx path; `D0 CF` gives the legacy-.xls error.
- `isXlsxFile` accepts `.xlsb` (8027), but the reader cannot parse binary sheets. It fails with `không thấy trang tính trong file .xlsx`.

### 2.3 CSV / TSV writer and reader

- **Export** `exportDataCsv` (8018): file name `du-lieu-tb-<YYYYMMDD-HHMM>.csv`. Content: **UTF-16LE with BOM FF FE**, **TAB**-delimited, rows joined with **CRLF** (`utf16Tsv`, 13655; MIME `text/csv`). Downloaded through an `<a download>` (`saveFile`).
- Row layout (`dataSheetRows`, 7978): header row of labels; then for each TB one `Người nộp` row (TB-level cells + applicant hoTen/soGiayTo/diaChi; `giayTo` joined by `'; '`), then `Chủ i` rows (namSinh derived from ngaySinh if missing), then `Thửa i` rows. Column `Cần xem` = `xlChecks` messages joined by `'; '`. `warn` counts rows with notes.
- **Cell encoding `csvCell`** (8004–8011): tabs/CR/LF → space. "Numeric-like" = `^\d[\d.,\/\-]*$` AND (leading `0\d`, or contains `. , / -`, or length ≥ 12). Numeric-like or formula-like (`^[=+\-@]`) cells of length ≤ 250 → `="…"` (inner `"` doubled). Formula-like cells over 250 chars → leading space. Otherwise wrap in `"…"` only if the cell contains `"`.
- **Import** (`csvRows`, 8029 → `decodeText` 13496 → `parseDelimited` 13511):
  - Encoding by BOM: FF FE → utf-16le; FE FF → utf-16be; EF BB BF → utf-8; otherwise strict utf-8, else windows-1258, else windows-1252.
  - Delimiter guessed from the first non-blank line: TAB if present; else `;` if more `;` than `,`; else `,`.
  - Quotes: `"` only opens a quoted cell at cell start; `""` escapes inside quotes; CR, LF or CRLF ends a row.
  - Files whose first bytes are `50 4B` or `D0 CF` (Excel renamed to .csv) are rejected with `XLSX_NO`. The message talks about `.xls` even for a renamed `.xlsx` (8032).
- **Accepted inputs** `importFiles` (8036): `.json` / `json` MIME / `isSheetFile` / `isXlsxFile`. `.xls` → `file Excel đời cũ (.xls) – mở bằng Excel, “Lưu thành” Excel Workbook (.xlsx) rồi nạp lại`. A sheet with no TB rows → `không có hàng dữ liệu TB nào`. No files → `Không có file dữ liệu nào (nhận file Excel .xlsx, .csv hoặc .json).`
- **"File luôn đúng" merge rules** (8067–8090):
  - A TB coming from a sheet replaces the stored TB wholesale, but keys outside `XL_KNOWN` that the sheet doesn't have are kept.
  - If `xlCanon(new) === xlCanon(old)`, the old object is kept so ✓ marks survive.
  - Warning when the sheet has no owner or parcel rows for a TB that had them.
  - Warning when a TB already received on VBDLIS (`stage.tn|tnClick|don|ld`) changes `soBienNhan` or parcels.
  - Merge goes through `applyItems(all,false)`. Result text is truncated to 8 items per list (`cut`).
- Dialog file input `accept` (8165): `.xlsx,.xlsm,.csv,.tsv,.txt,.json,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- Outside region, same family: progress TSV (13646) has headers `TB, Trạng thái, Người nộp, Số thửa, Tiếp nhận lúc, Nhập đơn xong lúc, Chuyển lãnh đạo lúc, Xong lúc, Cần xem`. Progress backup JSON (13425) is `{loai:'vbdlis-ln-tien-do', phienBan, luc, soTB, tienDo: S.stage, soMau, mauTruong}`, file `tien-do-vbdlis-ln-<stamp>.json`. Restore at 13435. This region only triggers it indirectly (`progList` → openProgress).

### 2.4 Bundled data folder sync (`syncFromFolder`, 8106)

- SW reads the extension file `data/du-lieu.json` (background `loadDataText`, returns `'[]'` if missing) and returns `{ok:true, text}`.
- `tbFile` = `{ "<tb>": JSON.stringify(record as last read from file) }`.
- Rules:
  - First run (`tbData === undefined`): take everything.
  - File record unchanged since last snapshot → skip.
  - New TB not in `tbDeleted` → added.
  - Existing TB whose stored copy equals the last snapshot (user didn't edit) → updated.
  - Otherwise → kept (`res.kept`).
- Writes `tbFile`, plus `tbData` when something changed. Returns `{added, updated, kept, data}` or `{err}`. Called from outside the region.

### 2.5 Scanned-file queue

- **Storage:** `chrome.storage.local` (manifest has `unlimitedStorage`), not IndexedDB.
  - `scanQ` = array of `{id, name, size, type, kind:'don'|'tbxn', pairs:['<tờ>|<thửa>',…], at}` (9729, 9885).
  - Contents live in a separate key per file: `'scanF:' + id` = `{t: mime, b: base64}` (9852). No chunking; the whole file is one base64 string.
  - Max file size 80 MB (9801). Message: `file quá lớn (N MB)`.
  - Queue validity filter on read: `x && x.id && Array.isArray(x.pairs)`.
- **Id** = `'f' + Date.now().toString(36) + 5 base36 chars`. `sweepScanOrphans` recovers the time with `parseInt(k.slice(7, -5), 36)` and deletes unreferenced contents older than 10 minutes.
- **Kind from file name** (`scanKindOf`, 9597): name normalized and padded with spaces; matches ` ddk ` or ` don dang ky ` → don; ` tbxn ` or ` thong bao xac nhan ` → tbxn. Example `KH 2959.07777.254.13.DDK.pdf` → tokens `… 13 ddk pdf` → don.
- **Parcels from name / receipt** (`khPairs`, 9604): regex `/kh\s*2959\.\d{5}\.([\d.\-]+)/i`. Strip trailing `.`/`-`, split on `-`, each part split on `.` into exactly `[tờ, thửa]` → `idNorm(tờ)|idNorm(thửa)` (leading zeros dropped). Example: `KH 2959.07777.254.10-254.11` → `["254|10","254|11"]`. The no-space form `KH2959.07444.<tờ>.<thửa>.DDK.pdf` also matches (`\s*`).
- **Folder rule:** a path segment matching `/^\s*tb\s*0*(\d+)\b/i` gives `dirTb`; the last such segment wins. Path comes from `f.__path` (drag-drop) or `webkitRelativePath` (folder picker).
- **Acceptance logic** (9781–9832):
  1. Name is Windows 8.3 short (`/^[^\s.~]{1,6}~\d{1,6}(\.[^.\s]{1,3})?$/i`) and has no kind → reject (long-path explanation).
  2. No kind → reject `tên file không có chữ DDK hoặc TBXN …`.
  3. Size > 80 MB → reject.
  4. `isNP()` (Lục Nam) and more than one pair → keep only the first pair (9790).
  5. `dirTb` not in data: needs pairs in the name, else reject.
  6. `dirTb` in data: name pairs must all be in `tbPairs(TB)`, else reject `… KHÔNG khớp số biên nhận của TB …`. A name without pairs takes the TB's pairs (TB must have some).
  7. No folder and no pairs → reject `tên phải có số biên nhận (KH 2959.07777.tờ.thửa…) hoặc nằm trong thư mục “TB <số>”, vd. “TB 1846/KH 2959.07777.254.13.DDK.pdf”`.
- **Dedup key** `qKey = lower(name)|sorted pairs`:
  - same key and same size → skip ("đã có sẵn");
  - same key, different size → replaces the old item (old contents removed after the write).
- **Folder report:** a TB folder missing DDK or TBXN → `TB x: thiếu file DDK|TBXN` warning (the files are still queued).
- **Matching a dossier** (`scanPick`, 9972), per kind:
  - Candidates are files whose pairs are all inside the wanted set.
  - Exact set matches: if their sizes differ → `conflict` (no guess); else take the newest by `at`, others → `extra`.
  - Otherwise try subsets (≥ 2 files, from the first 12 candidates, all the same size, disjoint pairs, union = wanted set; smallest subset wins). This handles long names split per rule "quy định 25.10". Pick the part containing `want[0]`; the rest → `extra`.
  - Else everything goes to `partial`.
- `hasScanFor` needs don + tbxn and no conflict. `scanReady(x)` = hasScanFor(tbPairs(x)) or `stage[tb].quet` set with `quetBy !== 'tay'`.
- **Group display** (`scanGroups`): key `TB <tb>` if a TB's pairs contain all the file's pairs, else the file name minus `/\.(ddk|tbxn)\.[a-z0-9]+$/i`. Known TBs come first, sorted by number.
- **Back to File** (`scanFileOf`): `atob` → Uint8Array → `new File([u8], item.name, {type})`.

---

## 3. State and storage

### 3.1 `S.*` read or written in this region
- Data and pointers: `data, cur, recv, curBy, viewWant, pendingData, tab, done, stage`.
- Run state: `running, stopReq, busy, recBusy`.
- Opts and auto: `opts, autoTab, tabId, autoSig, autoFail(Set), resumeN, stk, cvLeave, autoOnAt, holdNote`.
- Templates: `tpl, tplDraft, tplSaveT, tplWrote, tplIdx, cfgImp`.
- Queue and sweep: `scanQ, sweepSeen, sweepNext, listRun, goListPending, chkAll, bulkNow, chainTb`.
- Confirmations: `confirmTn, confirmDon` (also written dynamically as `S[a]`, 8948).
- Other: `lastScan`.
- Leader state: `ld.{block, idleAt, pages, items[k].{so,st,at,wait}}`.

### 3.2 `S.opts.*` fields (stored under `kOpts()`)

| Field | Written at | Meaning |
|---|---|---|
| `tuDong` | 8370/8406/8569/8584 | Auto mode on |
| `autoAck`, `autoAckLd` | 8370 | First-enable confirm already shown (CV / LĐ) |
| `ldLoop` | 8615 | LĐ keeps reloading the list (default treated as true, `!== false`) |
| `tuISO` | 8648 | Auto "Kết ISO" |
| `ctCV`, `ctLD`, `ctB4` | 8550/8607 | Account names (whitespace removed) |
| `thuaTN` | 8535 | `'tatca'` = add all parcels at reception |
| `xa` | 8569 | `'np'` (Lục Nam) or `'vy'` |
| `vaiTro` | 8584 | `'cv'` or `'ld'` |
| `ldBuoc` | 8611 | Required step text; `''` = default `LD_BUOC_DEF` |
| `ldWait` | 8620 | Seconds, min 15, default 60 |
| `tocDo` | 8630 | Speed key (`SPEEDS` 2466: `nhanh 0.6, vua 1, cham 1.8, ratcham 3`), sent with every message |
| `lienMach` | 8636 | Short waits |
| `thuThucThi` | 8642 | Dry run: stop at Thực thi / Trả hồ sơ |
| `tuSangTB` | 8671 | Go to next TB when done |
| `tuLuuChu`, `tuHsq`, `tuQT` | 8678 | Auto-save owner / scanned docs / workflow |
| `amBao`, `enterLuu` | 8693 | Sound alerts; focus the Save button |
| `sotLoat` | 8808 | Bulk check mode |

### 3.3 `chrome.storage.local` keys touched here

| Key | Shape | Writers (here) | Readers (here) | Notes |
|---|---|---|---|---|
| `tbData` | TB[] sorted byTb | removeTbs 7690, applyItems 7728, syncFromFolder 8148 (+saveData 145) | onChanged 7646, removeTbs 7677, applyItems 7700, importFiles 8068, syncFromFolder 8116 | Shared by normal and incognito windows |
| `tbDeleted` | `{tb: ms}` | removeTbs, applyItems | applyItems, syncFromFolder | Tombstones to stop the folder sync from re-adding |
| `tbFile` | `{tb: jsonString}` | syncFromFolder | syncFromFolder | Snapshot of `data/du-lieu.json` |
| `tbDone` | `{"<tb>|<key>": truthy}` | saveUi→saveDone | onChanged 7633 | Per-item ✓ marks |
| `tbCur`, `tbRecv`, `tbCurBy`, `tbTab` | scalars | saveUi | (startup, outside) | UI pointers |
| `tbOpts` / `tbOptsAn` | S.opts | many `safeSet({[kOpts()]:S.opts})` | onChanged 7553/7564 | Separate per incognito |
| `tbAutoTab` / `tbAutoTabAn` | tabId | SW on `vbdlis-ln-claim` | onChanged 7556 | |
| `tbTpl` | `{key: template}` | 9112 (delete) | onChanged 7566 | |
| `tbTplDel` | `{key: ms}` | 9115–9117 | 9115 | Tombstones for templates |
| `tbStage` | `{tb: stage}` | (saveStage/markStage outside) | onChanged 7598 | |
| `tbGoList` | — | `safeRemove` 8762 | — | |
| `tbBox` | `{left, top, w, h, rh, dock, dw}` | saveBox 9305 | (startup → applyBox) | |
| `scanQ` | queue array | editScanQ 9746 | loadScanQ, editScanQ, onChanged 7611 | Lock `navigator.locks 'vbdlis-ln-scanQ'` |
| `scanF:<id>` | `{t, b(base64)}` | queueScanFiles 9852 | scanFileOf 9954 | Removed by unqueueScan / clearScanQ / sweepScanOrphans / replacement; ≤ 80 MB per file before base64 |

No IndexedDB anywhere in this region.

---

## 4. User-facing features

### 4.1 "Dữ liệu TB" dialog (`openData`, 8152; opened by `#dataBtn`)

| Element | Label | Action |
|---|---|---|
| `#dlgClose` / Esc | ✕ Đóng | closeDlg |
| `#dlgTxt` | textarea | JSON paste box (focused on open) |
| `#dlgMerge` | Gộp vào | parseData(txt) → applyItems(false) |
| `#dlgReplace` | Thay toàn bộ | confirm → applyItems(true) |
| `#dlgCopy` | Sao chép hiện có | copy `S.data` JSON |
| `#dlgOpen` → `#dlgFile` | Mở file… | multi-file picker → importFiles |
| `#dlgXls` | ⬇ Xuất CSV | exportDataCsv |
| `#dlgSample` | Lấy từ thư mục data | SW `vbdlis-ln-sample` → pretty JSON into the textarea |
| `#dlgRec` | Xuất bản ghi | recorder `exportFile()` |
| `#dlgDelOne` | TB đang chọn | confirm → removeTbs([cur]) |
| `#dlgDelAll` | Tất cả TB | confirm → removeTbs(null) |
| `#dlgDelRec` | Bản ghi thao tác | recorder `info()`/`clear()` (blocked while recording) |
| `#dlgMsg` | status line | `.hint ok|bad` |

Guards:
- While `S.running`: Merge, Replace, DelOne, DelAll and file import are refused.
- Without `isAlive()`: Merge, Replace, Sample, DelOne, DelAll, DelRec are refused.
- An already-open dialog with `#dlgTxt` is just focused; a Progress dialog (`#pgClose`) is closed first.
- While open, the panel is inerted (`coverPanel`) and document-level drop guards are active.

### 4.2 root `change` handler (8455–8747)

| Target | Effect |
|---|---|
| `#cfgFile` | `tplImportFile(file)` (config import, tab Trường) |
| inside `.dlg` | ignored (dialog handles it) |
| `data-tplb-on` / `data-tplb-ord` (draft btns) | Toggle a button and assign the next order number; `tplAutoSave(true)` |
| `data-tpl-on` / `data-tpl-src` / `data-tpl-val` | Item tick / source (`'tb'` auto-ticks) / value; `tplAutoSave(true)` |
| `data-path` ending in `.dienTich` or `.dienTichPL` | normArea on change; setPath + markDirty |
| `#scanDir` (webkitdirectory) / `#scanFile` | queueScanFiles(files.filter(isScanFile)) |
| `#optThuaTN` | `opts.thuaTN` |
| `#tbSel` | selectTb (ignored while running) |
| `#optCtCV`, `#optCtLD` | Account names; clear `ld.block`; renderLd |
| `#optXa` | `'np'`/`'vy'`; confirm if other xã receipts exist; turns 🤖 off when changed; npData |
| `#optVaiTro` | `'cv'`/`'ld'`; turns 🤖 off on change; resets ld state |
| `#optCtB4`, `#optLdBuoc`, `#optLdLoop`, `#optLdWait` | Leader options |
| `#optTocDo` | Speed |
| `#optLienMach` | ⚡ Liền mạch |
| `#optThuTT` | Chạy thử (stop at Thực thi) |
| `#optTuISO` | Tự Kết ISO; on enable, lifts `sweepSeen[*].why==='iso'` |
| `#optSangTB` | Auto next TB |
| `#optTuChu`, `#optTuHsq`, `#optTuQT` | tuLuuChu / tuHsq / tuQT |
| `#optAmBao`, `#optEnter` | Sound (plays a test beep) / enterLuu |
| `#tbStage` (select) | Manual stage: `hoan` (prompt for reason) / `tn` (→ mark `ld`) / `chua` (two-step confirm, see §7) / other → `markStage(v,'tay')` |

### 4.3 root `click` handler (8749–9229)

Buttons inside `.dlg` are ignored here. Many buttons ignore the second click of a double click (`e.detail > 1`).

| Element | Label / meaning | Action |
|---|---|---|
| `#runAll` | ▶ Chạy cả TB / ■ Dừng | When running: set stopReq; userStopSet if AUTO; setSweepPause if `S.listRun` or LĐ; remove `tbGoList`. Else: reset flags and `runAll()` |
| `#raChk` | 🔎 Rà ✓ | CV only, list page only, idle; sets `S.chkAll`, `S.bulkNow`; runAll |
| `#bulkBtn` | ⚡ Soát hàng loạt | Toggle `opts.sotLoat`; bulkSave(null); runAll if on list page and idle |
| `#autoBtn`, `#miniAuto` | 🤖 | toggleAuto(fromMini) |
| `#ldScanBtn` | Quét danh sách | ldScanPage + ldPager (read-only), status |
| `#ldClearBtn` | Xóa dấu lỗi | ld items `loi`/`bo` → `cho` |
| `[data-ldredo]` | Chưa chuyển – làm lại hồ sơ | Item → `cho`; runAll |
| `[data-act]` + `data-tb` | inline buttons in log lines | see the next table |
| `#tplScan`, `#tplAll`, `#tplNone`, `#tplSave`, `#tplFillNow`, `#tplCancel` | Template tab (Trường) | scan fields / tick all / untick / save / fill now / cancel |
| `#cfgExp`, `#cfgImpBtn`, `#cfgAdd`, `#cfgAll`, `#cfgCancel` | Config export/import | tplExport / click `#cfgFile` / tplImportApply(false or true) / cancel |
| `[data-tplfill]`, `[data-tpledit]`, `[data-tpldel]`, `[data-tpl-rm]`, `[data-tplb-rm]` | Per-template buttons | fill / edit (builds `S.tplDraft`) / delete (confirm + `tbTplDel`) / remove item / remove button |
| `[data-tab]` | tab buttons | `S.tab=…`; saveUi; render |
| `[data-fill]` (+`data-i`) | Điền | `doFill(section, i, prefix)`; map `bienNhan→bn, chu→chu, thua→thua, gt→giayTo/gt` |
| `[data-copy]` | ⧉ | copy `getPath(curTB, path)` |
| `#prev`, `#next` | ‹ › | selectTb neighbour |
| `#nextTodo` | → TB chưa làm | recv pointer if still `chua`, else `nextTodo()` |
| `#goNext` (+`data-tb`) | go to TB | selectTb |
| `#progList` | ☰ Tiến độ | openProgress |
| `#scanPick` / `#scanDirPick` | Thêm file quét… / Chọn thư mục… | click hidden `#scanFile` / `#scanDir` |
| `#scanQBtn` | 📎 N | switch to tab `gt` |
| `#scanClear` | Xóa hàng chờ | confirm → clearScanQ |
| `[data-scanrm]` | ✕ on chip | unqueueScan([id]) |
| `#scan` | Quét | doScan |
| `#copyScan` | copy scan result | copy `S.lastScan` |
| `#dataBtn` | Dữ liệu | openData |
| `#resetDone` | reset ✓ marks of current TB | — |
| `#dcApply` | Apply common values | reads `#dcChung`, `#thChung`, `#ngChung` → all parcels' `diaChi`/`thoiHan`/`nguonGoc` |
| `#gtAdd` | + giấy tờ | push `''` |
| `#rec` | ● | toggleRec (button disabled while busy) |
| `#min` | – / + | panelMin |
| `#dock` | 📌 | dockSet(!DOCK.on) |
| `#close` | × | If AUTO: minimize only. Else: stopReq if running, hide host, `noteShown(false)` |

`data-act` values (8871–8960):

| Action | Effect |
|---|---|
| `markTn`, `markDon` (`data-lech`), `markXong` | markStage manually; return (no run) |
| `markTra` | Stage `tra` (→ ✓ Xong); return |
| `unSot` | `setMark(id,'sot',null)`; return |
| `hoanDup` (`data-ly`) | Stage `hoan` with reason; return |
| `markLd` | Stage `ld`; then run |
| `clearFwd` (`data-k`) | Remove `fwd`, `traMiss`, and the step mark unless manual; for `k==='tra'`, also remove an automatic `xong`; then run |
| `unskip` | Delete `boQua`; then run |
| `confirmTn`, `confirmDon` | `S[a]={tb,at}`; then run |
| `unHoan` | Delete `hoan`; then run |

For `clearFwd`, `confirmTn`, `confirmDon` and `unskip`: if `stage.hoan.ask` is set, the hold is removed too. Then selectTb if needed, setSweepPause(false), runAll.

Guards before the generic buttons:
- While running: `tplfill`, `tplScan`, `tplFillNow`, `fill`, `prev`, `next`, `scan`, `dataBtn`, `resetDone`, `dcApply`, `gtAdd`, `nextTodo`, `goNext`, `scanPick`, `scanDirPick`, `scanClear`, `scanrm` are blocked.
- While `S.busy`: `fill` and `scan` are blocked.
- Without `isAlive()`: everything except `min`, `close`, `dock` is blocked.

### 4.4 Other interactions
- `input` handler: `data-tplidx` (template index number, ≥ 1), `data-tplb-ord`, `data-tpl-val`, `data-path` (live edit of the current TB).
- Drag the panel by `.hd` (not while docked). `.rz` / `.rz.l` resize grips; double click resets. `#split` log splitter; double click resets. `.dz` docked-width handle (300 px … 70 % of viewport); double click → 420.
- **Drop target**: the whole panel `pn` (class `drop` while hovering).
  - Folders are walked via `webkitGetAsEntry`.
  - Scan files (pdf/image) → queue.
  - A folder without scans and without `.json/.csv/.tsv` → error `Thư mục không có file quét nào…`.
  - Otherwise → importFiles.
- Keyboard: Esc closes the Data dialog (8203). Alt+Q is mentioned in messages (8306); handled elsewhere.
- Status indicators:
  - `#rec.on` (blinking) via updateRecBtn.
  - `#scanQBtn` shows `📎 N`, hidden when 0.
  - `#scanQCount`, `#scanQList`.
  - `#dock.on`; `pn.min`, `pn.dock`, `pn.dlgopen`, `pn.drop`.
  - `#min` text `–`/`+`.
  - `#runAll` text `… đang dừng`.
- Scan card (`scanCardHtml`): `#scanFile` (accept `.pdf,application/pdf,image/*`, multiple), `#scanDir` (webkitdirectory), buttons `#scanPick`, `#scanDirPick`, `#scanClear`.

---

## 5. Message protocol

| Direction | Type / event | Payload | Response | Purpose |
|---|---|---|---|---|
| panel→SW `chrome.runtime.sendMessage` via `send()` (523, adds `speed: SPEEDS[opts.tocDo]`; when not alive returns `{ok:false,error:DEAD_MSG}`) | `vbdlis-ln-sample` (8107, 8270) | — | `{ok:true, text}` (text of `data/du-lieu.json`, `'[]'` if missing) | Load bundled TB data |
| " | `vbdlis-ln-rec-inject` (8293) | — | `{ok:true}`; SW runs `executeScript files:['recorder.js']` in the tab | Inject the action recorder |
| " | `vbdlis-ln-claim` (8394) | — | `{ok:true, tabId}`; SW writes `tbAutoTab` or `tbAutoTabAn` (by `sender.tab.incognito`) | Make this tab the 🤖 tab |
| recorder→panel DOM event | `document` `'vbdlis-ln-rec'` (8326) | `detail.on` | — | Recording state |
| (someone)→panel DOM event | `host` `'vbdlis-ln-min'` (9238) | — | — | Toggle minimize (probably the action-icon path) |
| same-world global | `window.__vbdlisClRec` | `info()`→`{on,has,exported}`; `start()`; `stopAndExport()`→`{name,events,snapshots,lost}`; `exportFile()`→`{name,events}`; `clear()` | — | Recorder API (recorder.js) |
| storage-as-bus | `chrome.storage.onChanged` (7551) | keys in §3.3 | — | Cross-tab and cross-window sync |
| Web Locks | `navigator.locks.request('vbdlis-ln-scanQ')` (9752) | — | — | Serialize queue edits across tabs |

---

## 6. VBDLIS page knowledge (literal)

- 9618 dossier-number skip zones: `'.modal, [role="dialog"], .toast, #toast-container, .notifyjs-corner, .notifyjs-container, .jconfirm, #' + HOST_ID`
- 9619 / 9643 receipt regex: `/KH\s*2959\.\d{5}\.[\d.\-]+/i` (global variant at 9643). Pre-filter `/2959\.\d{5}/` (9640).
- 9623–9624 label search: elements `'label, span, div, td, th, b, strong, p, dt'` with ≤ 1 child whose normalized text (trailing `:` removed) is exactly `so bien nhan`. The value is in one of the next 3 siblings or the parent.
- 9628, 9642 exclude the "previous receipt" link: `#btnBindInfoLastBienNhan`, and `a, button` with text `lay lai thong tin bien nhan` ("Lấy lại thông tin biên nhận: …").
- 9651–9652 scanned-files table: `#tbDanhSachFile`, or any visible `table` with `tbody tr input[type="file"]`.
- 9664–9674 row parsing:
  - kind from cell index 2, else cell 0;
  - id from `input[data-id]` or `tr[data-id]`;
  - upload button: id `btnUploadFile` or text `tai len`;
  - "uploaded" when visible: id `^btnReviewFile` / text `xem tap tin`, or id `^btnDeleteFile` / text `xoa tap tin`.
- 9596 file-type labels in VBDLIS: `Đơn đăng ký`, `Thông báo xác nhận kết quả đăng ký`.
- 9703 `clickPage`: VBDLIS uses `<a href="">` buttons that may navigate. preventDefault is applied for that click only.
- 9691 `waitUntil` polls every 250 ms; the timeout is scaled by `slowK()`.
- 10066 (boundary) task link selector: `a.btnXuLyTacVu[data-actioncode="${code}"], .btnXuLyTacVu[data-actioncode="${code}"]`.
- 9316 overlay classes the page or its libraries use: `.modal, .modal-backdrop, .jconfirm, .swal2-container, .ui-widget-overlay, .k-overlay, .layui-layer-shade, .bootbox`. 9317 toast containers: `#toast-container, .notifyjs-corner, .jq-toast-wrap, .ui-pnotify`.
- 8563 xã detection: `/2959\s*\.\s*\d{5}/`. Lục Nam code: `/2959\s*\.\s*07444\b/`.
- 8336–8344 and 8350–8366 (confirm texts) list the VBDLIS workflow and button names. Leader path: "Danh sách hồ sơ thụ lý", "Xử lý hồ sơ", "Đã xử lý", "Ký duyệt hồ sơ", "Chuyển tiếp", step "4. Chuyên viên hoàn tất hồ sơ (Tiếp theo)", "Thực thi". Specialist path:
  - Screens: "Tiếp nhận hồ sơ", "Nhập đơn đăng ký", "Quy trình xử lý".
  - Dialogs: "Cập nhật địa chỉ tài sản", "Xác nhận thêm mới hồ sơ", "Giấy tờ tùy thân đã tồn tại".
  - Buttons: "Lưu thông tin đăng ký", "Hoàn tất", "Đóng".
  - Ticks: "Tiếp nhận hồ sơ", "Nhập đăng ký", "Giấy tờ đính kèm".
  - "Quy trình 5 tác vụ": tác vụ 2 (Thực hiện, Đồng ý), 3 (Lưu kho hồ sơ quét, Cập nhật), Kết ISO, "Trả kết quả", "Trả hồ sơ".
- 8790 the list page is reached via "Xử lý công việc" (Danh sách hồ sơ thụ lý), filter "Tất cả".
- Timeouts and limits in region: focusout apply 400 ms (7662); autoTick kick 300 ms (8403); dock re-apply every 2 s, bar rescan every 6 s (9408–9411); MutationObserver debounce 50 ms; orphan TTL 10 min (9946); scan file max 80 MB; `ldWait` ≥ 15 s (default 60); Windows path limit 260 chars (messages).

---

## 7. Blocking dialogs

| Line | Kind | Asks |
|---|---|---|
| 8232 | confirm | Delete all N TBs and replace them with M pasted ones? |
| 8252 | confirm | Delete TB x (– name) from the extension only? |
| 8257 | confirm | Delete ALL N TBs from the extension? |
| 8266 | confirm | Delete the action recording? / Recording NOT yet exported — delete anyway? |
| 8319 | confirm | An old unexported recording exists; a new recording deletes it — continue? |
| 8334 | confirm | Enable auto mode — LEADER role (lists automatic clicks, receiving account, loop/wait, LD_MAX retries) |
| 8348 | confirm | Enable auto mode — SPECIALIST role (long list of auto-clicks; accounts ctCV/ctLD; Kết ISO state) |
| 8564 | confirm | N/M TBs have receipt numbers of another xã — still choose Xã Lục Nam? |
| 8714 | prompt | Reason for holding TB x (no names or ID numbers; stored in the progress backup) |
| 8724 | confirm | Reset TB x to "Chưa xong" but KEEP the received/entered marks? |
| 8736 | confirm | (if the previous answer was No) Clear ALL marks including received — risk of a duplicate dossier? |
| 9102 | confirm | Delete template «name»? |
| 9171 | confirm | Remove N files from the scan queue (originals stay on disk)? |

No `alert()` in this region.

---

## 8. Rules from the user (comments)

- 7740 — 25/11: "nạp exel thay json … để dễ tiền kiểm soát": TB data can be loaded from Excel.
- 7743 — User chose "Excel luôn đúng": a TB present in the file is rebuilt exactly from the file; TBs not in the file are untouched.
- 7801 — Convention 25/11: replacement CCCD numbers for CMND-only owners live in `cau-hinh.local.json` `cccdThay`, never in source.
- 8001 / 8025 — 25/11: "csv cơ", "không dùng xlsx": export is CSV only and the user is told to save as CSV. The 1.0.3 code still *reads* .xlsx (8164 hint says "File Excel .xlsx (bản Lục Nam – trang tính đầu tiên …)").
- 7615 — 24/11: dropping the missing scan files for a TB that 🤖 skipped reopens it immediately (no 10-minute wait).
- 7656, 9147 — 25/11: the top TB follows the running TB; the reception pointer changes only on user choice.
- 7563 — 1.0.3 / 04/12: accounts (ctCV/ctLD/ctB4) are shared between the normal and incognito windows; only fill fields that are empty.
- 8651 — 24/11: enabling Tự Kết ISO reopens TBs waiting on ISO immediately.
- 8732 — 24/11: resetting to ◐ makes 🤖 search the list for that TB again (`redoSet`).
- 8756 — (soát 24/11): ■ Dừng while 🤖 is on → 🤖 stops self-continuing until ▶ or re-enable.
- 8785 — 25/11: ⚡ Soát hàng loạt: turning it on while on the list page and idle runs one pass immediately.
- 8937 — 24/11: answering an inline-question button removes the "ask" hold and continues.
- 9219 — 24/11: × with 🤖 on only minimizes ("không được có thời gian chờ chết").
- 9308 — 23/11: "dính thẳng bên cạnh phải": dock to the right edge, full height, page squeezed left.
- 9593 — Scan attach: the extension does NOT click "Cập nhật"; it highlights it and focuses the cursor for the user (the hint at 9919 says the user only clicks Cập nhật).
- 9764 — 25/11: Windows 8.3 short names (path > 260) are rejected, not guessed.
- 9963 — "quy định 25.10": long file names split into several files are matched as a union of parts.
- 9969 — soát 24/11: Lưu kho can proceed without files if the extension already recorded the scan page (`stage.quet` not manual).
- 8370 — The 3 auto checkboxes (tuLuuChu/tuHsq/tuQT) count as on whenever 🤖 is on (`optOn`, outside).
- 8329 — First enable asks for confirmation (per role); later enables via the mini button skip it.

---

## 9. Coupling hot spots

- **Storage listener drives rendering** (7550–7651): it calls `render`, `renderTop`, `renderScanQ`, `setStatus` and reads `root.activeElement` to decide (7559–7561, 7592, 7643, 7649). Engine and UI sync are mixed in one place.
- **Focus-dependent data adoption**: 7649 and 7653–7663 use `root.activeElement`; `viewTb` (207) defers on typing. In a side panel the engine can't see panel focus.
- **Logic returns or writes HTML**:
  - `queueScanFiles` builds result HTML via `setResult` (9909–9920) and `setStatus`.
  - `toggleRec` writes setResult HTML (8312, 8322).
  - `removeTbs` calls `setResult('')` and `render()` (7692–7693).
  - `applyItems` calls `render()` (7730).
  - `adoptData` → render + setStatus.
  - `editScanQ` calls `renderScanQ()` inside the storage job (9749).
- **Direct panel input reads**: `#dlgTxt` (8217, 8277, 8280); `#dcChung`, `#thChung`, `#ngChung` (9186–9188); `e.target.value` / `.checked` on options (8534–8705); `e.target.options[...]` (8632).
- **Blocking dialogs inside state transitions**: `toggleAuto` (confirm), `tbStage` (prompt, confirm), `optXa` (confirm) — these must move to the UI side with async answers.
- **Shared busy/running flags**: `S.running`, `S.busy`, `S.stopReq` gate UI actions (8190, 8218, 8962–8973, 9771–9772) and are set by the engine. `queueScanFiles` sets `S.busy` (9836).
- **toggleAuto** mixes UI confirm, many engine resets (`S.ld`, `autoFail`, `resumeN`, `sweepSeen`, `roundReset`, `setSweepPause`), SW claim, storage and `setTimeout(autoTick)` (8370–8403).
- **Data edits go straight from DOM to records**: `data-path` (8446–8452, 8508–8518) → setPath on `curTB()` and markDirty.
- **Dock code rewrites the VBDLIS page**: injected style, `html.vbdlis-ln-docked`, inline right/max-width on page bars (9318–9392), plus a 2 s interval. This is obsolete with a Chrome Side Panel and should be dropped.
- **File stash for uploads lives in the panel DOM**: `dropScanStash` removes `input[data-vbdlis-ln-for]` from `root` (10061). The upload path stores the File inside the shadow root, so the engine must keep its own hidden inputs.
- **Scan-file contents in storage**: the engine needs `scanFileOf` (storage → File) in the content script. Queue intake (FileReader, folder walk) happens on the UI side. In a side panel, drag-drop and pickers work there, but the files must go to storage (base64, unchanged) because a `File` cannot cross `runtime` messaging.
- **Document-level drop guards** for the dialog (8179–8180) protect the VBDLIS page from navigating on a missed drop. They are still needed in the content script if the page itself can receive drops.
- **Engine page-DOM helpers live in this "UI" region**: `openDossierNumbers`, `hsqTable`, `scanRows`, `clickPage`, `visIn`, `ringFor`, `waitUntil`, `shownEl` (9595–9715).

---

## Surprises / possible bugs
- `isXlsxFile` accepts `.xlsb`, but the reader can't parse binary workbooks (8027 vs 13556).
- `csvRows` rejects a renamed .xlsx with the legacy-`.xls` message (8032).
- Comments say "không dùng xlsx" (8001, 8025), yet 1.0.3 reads .xlsx and the dialog advertises it (8164). Export is CSV only.
- Lục Nam (`isNP`) truncates scan-file pairs to the first parcel (9790), while `tbPairs` of a TB uses all receipt pairs. Matching works only because Lục Nam receipts contain only the first parcel.
- `scanPick` subset search is exponential over up to 12 candidates (4095 masks per kind). Fine, but worth knowing.
- The `dlgDelAll` confirm mentions a “Nạp mẫu” button that does not exist in this dialog (8257, 8259).
- `uniq`, `sameSet`, `khPairs`, `tbPairs` are defined at 9604–9726 but used earlier (`xlChecks` 7944, onChanged 7621). This works only because they are called after closure init.
