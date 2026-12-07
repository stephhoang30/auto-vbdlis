# panel.js map, part 5: lines 12572–15276 (end of file)

File: `/Users/stephhoang/Documents/jobs/cdsbn/Bo-cong-cu-Luc-Nam/vbdlis-dien-nhanh-luc-nam-1.0.3/panel.js` (v `LN-1.0.3`).
Categories: **a** pure logic/data · **b** panel UI · **c** VBDLIS page DOM (read/click) · **d** storage · **e** messaging to SW.
"ext:" = defined outside this region (name only; line given where looked up).

Context from 77–240 and lookups: `S` (129) is the single mutable state; `store = chrome.storage.local` (102); `INCOG`/`kOpts()`/`kAuto()`/`kOptsOther()` (106–109) pick `tbOptsAn`/`tbAutoTabAn` for incognito; `AUTO()` (2495) = `S.opts.tuDong===true && S.tabId!==undefined && (S.tabId===null || String(S.autoTab)===String(S.tabId))`; `LM()` (2470) = `S.opts.lienMach !== false` ("⚡ Liền mạch", default ON); `LMt(n,f)` = LM ? f : n; `act(action)` (2864) = `send({type:'vbdlis-ln-act', action})` returning per-frame results; `send` (523) = `chrome.runtime.sendMessage({...msg, speed})`; `USER` (11464) `{at, btn, btnAt, btnStep, btnSo, viewAt}` = last user action on the page; `runAll(sig)` (2958) is the executor that dispatches on the signature (see §2.4).

---

## 1. Function / const inventory

### 1.1 Vai trò Lãnh đạo (12572–13136)

| name | lines | cat | purpose | key deps |
|---|---|---|---|---|
| `isLd` | 12578 | a | `S.opts.vaiTro === 'ld'` | S.opts |
| `LD_BUOC_DEF` | 12579 | a | default text the next step must contain: `'Chuyên viên hoàn tất'` | – |
| `LD_MAX` | 12580 | a | 3 tries per dossier, then skip | – |
| `LD_KEY` | 12581 | d | sessionStorage key `'vbdlis-ln-dien-nhanh-ld'` | – |
| `LD_STEP` | 12582 | a | `/lanh dao/`: a row whose step contains this is waiting for the leader | – |
| `ldRecv` | 12583 | a | step-4 recipient = `S.opts.ctB4 \|\| S.opts.ctCV`, whitespace removed | S.opts |
| `ldBuocN` | 12584 | a | normalised `S.opts.ldBuoc \|\| LD_BUOC_DEF` | norm |
| `ldWaitMs` | 12585 | a | `max(15, ldWait\|\|60)` seconds → ms | S.opts.ldWait |
| `LD_ST` | 12586 | a | status labels cho/lam/ok/loi/bo | – |
| `ldLoad` | 12587–12594 | d | loads S.ld from sessionStorage LD_KEY; sets `refAt`/`loadAt = now` | sessionStorage |
| `ldFresh(t,min)` | 12596 | a | the list was reloaded after t (refAt > t+max(5s,min) or loadAt > t+max(1s,min)) | S.ld |
| `ldPreOk` | 12598–12605 | c/a | logged-in user equals ctLD, a recipient exists, and the recipient is neither me nor the leader | ext: loginName, accNorm |
| `ldSave` | 12606–12610 | d | writes S.ld {items,cur,idleAt,block,tt,pages} to sessionStorage | – |
| `ldReload` | 12614–12649 | c | F5 the page after the current run and stageChain finish; aborts if the user acted, a modal or dialog is open, or 🤖 is off | ext: act('modalState'/'dialogState'), stageChain, USER, setStatus; callers 5940, 6037, 6282 |
| `ldSet(key,patch)` | 12651–12662 | d+b | upserts a dossier mark (cap 300, LRU), ldSave, renderLd | – |
| `ldOk(key,so,msg)` | 12664–12676 | a+d | marks a dossier ok; if exactly one TB matches the so → `markStage(id,'ld','suy')` (unless already ld) + `setMark(id,'kd',now)` | ext: tbOfSo, markStage, setMark |
| `rowStepText` / `rowStep` | 12678–12685 | c | "Bước XL: …" text of a list row | ext: khText |
| `ldPageRows` | 12687–12700 | c | list rows grouped by soKey → {tr,so,key,step,stepText,dup} | ext: listDataRows, rowSo, soKey, groupSame |
| `listEmptyShown` | 12702–12707 | c | the table shows "Không có dữ liệu / Không tìm thấy" | ext: listBox, shownEl |
| `ldPager` | 12709–12736 | c | DataTables pager → {next, cur, prevAny, prev, first} | listBox |
| `bulkRows` | 12738–12748 | c | visible data rows (skips loading/empty/nested rows) | – |
| `lenSelect` | 12752–12779 | c | page-length select {sel, best, size} | HOST_ID |
| `listTotal` | 12782–12803 | c | total count from the `_info` / "Hiển thị … trong tổng số N" line | – |
| `bulkRead(alive,note)` | 12808–12967 | c | reads the whole "Danh sách hồ sơ thụ lý": clears the search, max page size, back to page 1, every page → {full, why, keys, pages, rows} | ext: accBad, listTabState, sbnSearch, pageDialog, toastsSince, listBusy, pageWorking, clickPage, typeInto, pressEnter, slowK, BULK_MAX_PAGES(=80, 12387); caller 5155 (⚡ bulk sweep) |
| `ldCand(r)` | 12969–12976 | a | the row should be worked: at the leader step, not a duplicate, not wait, st cho, or loi with n<3 and retryAt passed | S.ld.items |
| `ldFull(rows)` | 12980–12985 | c | the shown list is complete (loaded, empty search, no next page, page 1) | – |
| `ldScanPage` | 12986–13047 | c+a+d | reconciles S.ld.items with the visible list (rules in §2.6) and adds new `cho` items | ldOk, ldSet, chooserModal, USER, toastsSince |
| `ldCardHtml` | 13049–13066 | b | HTML of the Lãnh đạo card | esc |
| `ldListHtml` | 13067–13094 | b | table of the latest 40 items plus counts | fmtTime |
| `renderLd` | 13096–13123 | b | shows/hides #ldBox, hides TB rows in ld mode, syncs #optVaiTro/#optXa | $, isNP |
| `ldTailHint` | 13124–13129 | b | hint text under results (🤖 on/off) | AUTO |
| `ERR_TOAST` | 13132 | a | error regex for toasts | – |
| `toastsSince(t0)` | 13134 | a | toasts (only `toast:true`) since t0 | S.toasts |
| `toastOk` / `toastBad` | 13135–13136 | a | classify a toast | ERR_TOAST |
| `filesFromEntries` | 13139–13163 | a (File API) | walks a dropped folder (depth ≤6) and tags `f.__path` | caller 9574 (drop zone, outside) |
| `onScanSaved` | 13166–13205 | c+a+b | after "Cập nhật thành công" with S.armedScan → checks the Lưu kho window (same dossier + don and tbxn files) → markStage 'quet', clicks "Đóng", tickTask('LuuKhoHoSoQuet') | ext: luuKhoInfo, dosPairs, sameSet, tickTask, markStage, setEvt, stopNeed, ARM_MS |

### 1.2 Tự ghi nhận tiến độ: toasts (13207–13350)

| name | lines | cat | purpose | deps |
|---|---|---|---|---|
| `MSG_SEL`, `MSG_BOX` | 13210–13212 | a/c | toast selectors | – |
| `SAVE_EVENTS` | 13214–13223 | a | toast regex → stage (§2.7) | – |
| `textOf(el)` | 13225–13230 | c | text nodes joined with spaces | – |
| `lastEvt` | 13231 | a | per-stage de-dupe timestamps | – |
| `onSaved(ev)` | 13233–13316 | c+a+b | ev tn/don: checks the armed TB (S.armed), reads the page (readField 'Số biên nhận' / act('donRead') + parseDon + matchTb), markStage or offers a manual button | ext: readField, normVal, act, parseDon, matchTb, markStage, actBtn, nextTodo, setEvt, stopNeed, isAlive, DEAD_MSG |
| `onPageMessage(text,cls)` | 13317–13334 | a | pushes to S.toasts (max 30), matches SAVE_EVENTS (4 s de-dupe), sets S.lastMsg / S.lastPl, dispatches | – |
| `msgObserver` | 13335–13350 | c | MutationObserver on documentElement (childList, subtree) → onPageMessage. Started at injection. | host |

### 1.3 Bảng tiến độ tất cả TB (13352–13492)

| name | lines | cat | purpose | deps |
|---|---|---|---|---|
| `progressInfo(x)` | 13353–13387 | a | {st: showStage(x), s, warn[]} warning list (§3) | ext: dupMap, dupText, FWD_LONG, traPhase, showStage, fmtTime |
| `dayKey` | 13389–13392 | a | YYYY-MM-DD | pad2 |
| `dailyStats` | 13393–13410 | a | per-day counts of tn/don/xong (7 latest days) | S.stage |
| `saveFile(name,blob)` | 13412–13419 | b (download) | `<a download>` + objectURL (not attached to the page) | – |
| `stamp` | 13420–13423 | a | `YYYYMMDD-HHMM` | – |
| `backupStage` | 13425–13433 | a+d+b | JSON backup download; sets `tbBakAt` | ext: tplForBackup |
| `restoreStage(file)` | 13435–13486 | a+d | merges a JSON backup into `tbStage` (rules §3.3) | ext: tplRestore, renderTop |
| `coverPanel(on)` | 13488–13492 | b | `inert` on .bd / #result while a dialog is open | – |

### 1.4 Nạp tiến độ bằng Excel (13493–13668)

| name | lines | cat | purpose |
|---|---|---|---|
| `decodeText(buf)` | 13496–13509 | a | BOM sniff: UTF-16LE/BE, UTF-8 BOM, strict UTF-8, then windows-1258, then windows-1252 |
| `parseDelimited(text)` | 13511–13554 | a | CSV/TSV parser; delimiter guessed from the first non-empty line (tab > `;` > `,`); quoted cells |
| `xlsxRows(buf)` | 13556–13620 | a | minimal zip/xlsx reader (EOCD scan, deflate-raw via DecompressionStream, first sheet via workbook rels, sharedStrings, inlineStr) |
| `readSheetRows(file)` | 13622–13628 | a | "PK" → xlsx; `D0 CF` → error (old .xls); otherwise delimited (also used at 8046) |
| `stageFromText(v)` | 13631–13645 | a | status cell → 'chua'/'tn'/'xong'/'hoan'; '' means no change; null means not understood |
| `progressTsv` | 13646–13653 | a | progress export text |
| `utf16Tsv(text)` | 13655–13665 | a | UTF-16LE + BOM Blob, type text/csv |
| `downloadTsv` | 13666–13668 | b | `tien-do-vbdlis-ln-<stamp>.csv` |

### 1.5 TB LỖI (13669–14140)

| name | lines | cat | purpose |
|---|---|---|---|
| `errInfo(x)` | 13672–13687 | a | {s, errs[]} (§3) using S.autoHold |
| `errRows` | 13688–13690 | a | TBs with errs |
| `errTsv(rows)` | 13691–13695 | a | export text |
| `downloadErrTsv(rows)` | 13696–13698 | b | `tb-loi-vbdlis-ln-<stamp>.csv` |
| `ERR_KEY` | 13701 | d | sessionStorage `'vbdlis-ln-dien-nhanh-errexport'` {sig, at} |
| `autoErrExport` | 13702–13722 | a+b+d | auto download if the signature changed and ≥10 min have passed; called from autoScreen (14504) |
| `selectTb(id)` | 13723–13734 | a+b | setPtr + saveUi + render (refuses while S.running) |
| `openProgress` | 13735–14140 | b (+d) | the whole Tiến độ dialog; inner closures listed below |
| ↳ `draw` | 13758–13822 | b | renders the dialog |
| ↳ `closeDlg`, `msg` | 13832–13842 | b | – |
| ↳ `pickRange(txt)` | 13855–13882 | a | "1640-1660, 1665" → sel |
| ↳ `applyStageTo(id,v,o)` | 13883–13900 | a+d | manual stage change (rules §3.2) |
| ↳ `stageLatest(s)` | 13903–13904 | a | latest timestamp in a stage record |
| ↳ `excelPlan(rows,name,fileAt)` | 13905–13959 | a | import preview {change, same, miss, bad, newer} |
| ↳ `impApply` | 13960–13973 | a+b | applies the preview |
| ↳ `bulkApply(v)` | 13974–14018 | a+b | bulk change with confirm/prompt |
| ↳ change/click listeners | 14019–14139 | b | handlers (§4) |

### 1.6 Tự động hết (14142–14715)

| name | lines | cat | purpose |
|---|---|---|---|
| `autoTicking` | 14145 | a | re-entrancy flag |
| `chooserTplGo` | 14148–14152 | a | a saved template of the "Chọn người xử lý" modal has the button "thuc thi" ticked |
| `CHAIN_WIN` | 14155 | a | windows the chain handles itself: DON_MODAL, CHU_MODAL, THUA_MODAL, CHOOSER_MODAL, `/^quy trinh xu ly\b/`, `/^tra ho so\b/` |
| `CV_LEAVE_WIN` | 14157 | a | CHAIN_WIN + `/^ket iso\b/`, `/^cap nhat du lieu phap ly\b/`, `/^luu kho ho so quet\b/`, `/^(thong tin )?ho so quet\b/` |
| `BOX_WIN` | 14161 | a | button-only windows that do not count as real dialogs |
| `realDlgIdx` / `realDlgOpen` | 14162–14168 | c/a | filter a dialogState result |
| `autoTplFor(k)` | 14171–14177 | a | the saved template for the top window (only non-chain windows, only when scanScreen is none or 'quytrinh') |
| `ldScreen(top)` | 14181–14327 | c+a | leader-role screen → signature |
| `autoScreen` | 14328–14598 | c+a | CV-role screen → signature (null = wait) |
| `autoBlank` | 14602 | a | count of consecutive blank ticks |
| `autoTick` | 14603–14696 | driver | one watchdog tick |
| `tickAt`, `autoTimer` | 14698–14703 | driver | `setInterval(…,1250)`; without LM, runs only when ≥2400 ms have passed |
| `autoKick` | 14705–14715 | driver | LM only: tick 500 ms after a run (called at 7415) |

### 1.7 🤖 tự làm tiếp (14716–15102)

| name | lines | cat | purpose |
|---|---|---|---|
| `RESUME_MS`=30000, `RESUME_MAX`=2, `RESUME_WIN_MS`=15 min, `HOLD_RETRY_MS`=45000 | 14723–14726 | a | – |
| `userQuiet(ms)` | 14727–14732 | a | no user action on the page (USER.at; with LM off also USER.viewAt) or in the panel (S.panelAt) for ms; LM caps ms ≤20 s to 6 s (panel 5 s) |
| `resumeN(id)` | 14733–14736 | a | resume counter inside the 15-min window |
| `stuckWhere` | 14739–14765 | c | where 🤖 stands → {kind, x(TB), key, userWork} / {dead:1} / null |
| `leaveCap(key)` | 14767–14778 | a | at most 2 leave attempts per 15 min per screen |
| `noWorkHere(st)` | 14780 | a | hoan, tra, xong, or ld outside the trả phase |
| `autoResume(sig)` | 14781–14885 | driver | the stuck-screen resume (§2.3) |
| `holdRetry` | 14892–14946 | driver | auto re-run of 'err' holds (§2.3) |
| `nsBump(id)` | 14948–14961 | a+d+b | NS_MAX(5) consecutive auto-holds → turns 🤖 OFF (writes kOpts) |
| `USTOP_KEY`, `userStopSet(on)` | 14963–14970 | d | sessionStorage `'vbdlis-ln-dien-nhanh-ustop'`; set from ■ Dừng (8756), cleared at 8381, 8408, 8769 |
| `DEAD_KEY`, `deadPageReload`, `deadPageOk` | 14973–15006 | c+d | dead-page reload with backoff |
| `log0(t)` | 15008–15013 | b | setStatus + console.info |
| `userTraTimer` | 15016–15059 | c+a | 1 s interval: after the user presses Trả hồ sơ, decides success → markStage 'tra' |
| `userLdTimer` | 15062–15102 | c+a | 1 s interval: after the user presses Thực thi to forward to the leader → markStage 'ld' (auto/suy) |

### 1.8 Khởi động (15104–15276)

An async IIFE; §2.8 has the steps.

---

## 2. Automation driver state machine

### 2.1 Tick loop

- `autoTimer = setInterval(…, 1250)` (14699). Without LM it skips unless 2400 ms have passed since tickAt, so the effective period is 2.5 s; with LM it is 1.25 s. `autoKick()` (14705) adds a tick 500 ms after a run, LM only.
- **Guards** in `autoTick` (14603–14613), in order:
  1. `!host.isConnected` → clearInterval.
  2. Every 10 s, when `onListPage()`, call `noteListUrl()`. This runs even with 🤖 off.
  3. Return if `!AUTO() || S.running || S.busy || autoTicking || host.style.display==='none' || !isAlive()`. **Hiding the panel (×) stops automation.**
  4. Return if `S.autoCool && now < S.autoCool`. The cooldown is set by ldReload (+25 s), deadPageReload (+8 s) and hold release (+4 s).
  5. Return if `S.goListPending`.
- **Body** (14618–14687):
  1. For each `S.autoHold` entry with kind `'tt'`: if `USER.btnAt > hh.at && holdFree()` → dropHold, autoSig='', autoCool +4 s, return.
  2. `await holdRetry()`.
  3. `sig = await autoScreen()`.
  4. `sig === null` → `S.stk=null`, return. This means an untaught dialog is open or the user is editing a template.
  5. `sig === ''` → `autoBlank++`. At 2 consecutive blanks `S.autoSig=''`, so a screen must be absent for 2 ticks before it counts as left. Then `autoPend=''` and `autoResume('')`.
  6. Else `autoBlank=0`. If the user acted in the last 3 s and sig is not `sweep:` → return.
  7. Hold gate: `htb = sigTb(sig)`; if `S.autoHold` has htb → if holdFree, drop and cool 4 s; else setStatus once per hold (holdNote) and `autoResume(sig)`; return.
  8. If `sig === S.autoSig || S.autoFail.has(sig) || running/busy` → `autoResume(sig)`, return. A screen already run is not re-run.
  9. Two-tick confirmation: sigs starting `tn:`, `ldx:`, `xlcv:`, or matching `/^ld(r|p|v|nav|back):/` must be seen on 2 consecutive ticks (`S.autoPend`).
  10. `S.autoSig = sig`. For `tpl:`/`ptpl:` → add `${key}|${oid}` to `S.tplRan` (cap 200→100) and `saveTplLast()` before running.
  11. `setStatus('🤖 Tự động hết: bắt đầu chạy…')`, `S.stk=null`, `runAll(sig)`.
  12. Exceptions → `console.warn('[VBDLIS Điền Nhanh] autoTick', e)`.

### 2.2 Screen detection → signature (`autoScreen`, 14328–14598, Chuyên viên role)

| # | detection | signature | lines |
|---|---|---|---|
| 0 | `act('modalState')` → top open modal; `act('dialogState')` → the first with a real dialog (excluding BOX_WIN unless `pageDialog()`) | a taught dialog (S.tpl[key].btns has on) → `tplSigOf(tpl, oid, 'tpl')`; untaught → **null** (wait for the user) | 14329–14340 |
| 1 | `isLd()` | → `ldScreen(top)` (§2.5) | 14342 |
| 2 | `S.cvLeave` (<15 min old), set after an auto-hold | `cvback:<tb>:<at>` after 20 s (LM 5 s) of no page/panel action; cleared if the user un-held the TB, acted >1.5 s after, or we are on the list page with no modal | 14345–14359 |
| 3 | top modal `DON_MODAL` (`/^nhap don dang ky\b/`) | `act('donRead')` → maDon → exactly one TB, isWorkTb, not hoan → `don:<tb>:<maDon>` | 14361–14368 |
| 4 | top `CHOOSER_MODAL` (`/^chon nguoi xu ly\b/`, 11233) | only if `chooserTplGo()`; chooserInfo loaded with rows; TB from dossierSo not hoan; if the user is editing this modal's template on tab 'tr' → null; → `cho:<tb>:<norm(step)>` | 14376–14391 |
| 5 | top `/^quy trinh xu ly\b/`, `qtVariant(rows)` tn/cv | not filtered (`qtFilterText`), curDossierTb ok → `qt:<v>:<tb>:<checkbits>` | 14392–14402 |
| 5b | variant `tra` | ISO and Trả both checked → `tra:<tb>:done` (if userQuiet 20 s); else (ISO checked or isoAuto) and Trả unchecked and not st.tra → `tra:<tb>` | 14412–14421 |
| 5c | variant `kq` | Nhập row checked; need2 = pl unchecked; need3 = lk unchecked && scanReady(x); all checked; needIso → `kq:<tb>:<qtSig>:<scanQ.length>` | 14422–14430 |
| 5d | other Quy trình, `scanScreen()==='quytrinh'` | qtTaskCheck('NhapDangKy') checked, need CapNhatDuLieuPhapLy / LuuKhoHoSoQuet (with scanQ) → `qt:<need2>:<k3>:<scanQ>:<openDossierNumbers>` | 14432–14444 |
| 6 | any other top modal | `autoTplFor(k)` → `tpl:`. A Kết ISO opened by the chain <60 s ago is marked ran and gives '' | 14446–14458 |
| 7 | no modal; S.recv / chainTb has `fwd.k==='ld'`, not bad, not ld, <10 min; `!btnXuLyHoSo() && linkVeTiepNhan()` | `ldx:<tb>` (record the forward to the leader) | 14460–14469 |
| 8 | `onListPage()` (Danh sách hồ sơ thụ lý) | see the list below | 14472–14518 |
| 9 | `btnXuLyHoSo()` (dossier screen) | traPhase → `hs:<tb>:tra:<trk><fwd.k>`; not a work TB → justOn; `s.ld` → `next:<tb>` if ldRecent (≤15 min) else justOn; else `hs:<tb>:<tn,cv,don,ld bits>`. justOn = `goListSig()` (`xlcv:<nSweep>:<nChk>`) within 15 s of 🤖 being turned on | 14522–14535 |
| 10 | not Tiếp nhận / hồ sơ / list; page template `S.tpl['w:'+pageTplKey()]` scope 'page' | `ptpl:` (once per pageVisitId) | 14538–14541 |
| 11 | `readTable()` non-null (Tiếp nhận screen) | filled (rows or Số biên nhận): resume only if 🤖, Lưu hồ sơ button present, sessionStorage `recvrun` = recvTB within 30 min, no tnClick/tn/hoan/hold, matching SBN, userQuiet 20 s → `tn:<tb>:r` | 14543–14559 |
| 11b | empty Tiếp nhận (Lưu hồ sơ present, Xử lý hồ sơ absent) | `noteRecvUrl()`. If tnClick && !tn → **auto ⏸ hoan** (lyDo "đã bấm Lưu hồ sơ, chưa thấy …") + setEvt; if still tnClick → hold note and ''. If stage≠chua → `nextTodo(true)`; none → goListSig (after a 20 s quiet and !recvTyped); else **setPtr(nx)+saveUi+render** (writes panel state). → `tn:<tb>` | 14560–14597 |

**List page sub-dispatch** (8):
- `S.sweepPause` → '' (one status note).
- Quiet rule: `USER.at` age ≥15 s (LM 5 s), or ≥60 s if the search box holds text the user typed (≠S.sweepTyped). The panel must be untouched for 20 s (LM 5 s).
- A redo TB (`S.redo`, needsList, not held, redoN<3), when `now ≥ S.sweepNext` → `golist:<tb>`.
- `roundNext(ps)` → `sweep:<floor(now/5000 or LM 2500)>`. Returns '' while now < S.sweepNext.
- `chkList()` non-empty and `listTabState()!=='other'` → sweep. If the tab is 'other' → status note "bấm Tất cả".
- End of round → `autoErrExport()` and `roundReset(true)`.
- `recvNext()` (unless `S.opts.tuSangTB===false`) and `navTiepNhan()` → `recv:<tb>`, unless sessionStorage `'vbdlis-ln-dien-nhanh-recv'` shows the same TB tried <10 min ago.
- Else sweep if `ps.length`, otherwise ''.

**How the next TB is chosen:** `recvTB()` (197, the receive pointer S.recv) for Tiếp nhận; `nextTodo(true)` / `recvNext()` (ext) when the current one is done. On the list: `S.redo` first, then `sweepList()` (TBs ◐ needing the list, round-robin via roundNext/S.sweepRound), then `chkList()` (✓ TBs to re-check), then `recvNext()` → `recv:`. Dossier/modal screens take the TB from the page (`dossierSo()` → `tbOfSo`) and require `isWorkTb`.

### 2.3 Holds, resume, retry, kill switch

- **`S.autoHold: Map<tb, {kind, at, k, btn, st, stop, hard, noted, user, nav, glob, dlg, why}>`** (doc 2518–2522, persisted to sessionStorage HOLD_KEY `'vbdlis-ln-dien-nhanh-hold'`):
  - `'err'`: the run stopped on an error.
  - `'tt'`: Chạy thử, waiting for the user to click Thực thi / Thực hiện.
  - `'don'`: stopped before Lưu thông tin đăng ký.
  - `holdFree` (2586): `tt` is freed only when USER clicked the right button for the same TB after h.at (and records stage or fwd). `don` is freed when `S.lastMsg.don` or `S.lastMsg.lt` is later than h.at.
  - At boot (15162–15177): a `tt` hold becomes `setMark(id,'fwd',{k,at:now,tt:true})` and is not restored. A `don` hold becomes `{kind:'err', stop:1}`.
- **holdRetry** (14892): skipped if !AUTO, isLd, sweepPause or userStopAt.
  - (i) If userQuiet 20 s: autoFail sigs without a TB and older than 5 min are cleared (≤2 times per sig, `S.autoFailN`).
  - (ii) Due `err` holds (not stop/hard/noted):
    - `user`: ≥5 s and quiet 20 s.
    - `nav`/`glob`: ≥30 s (LM 10 s) and quiet 20 s.
    - `dlg`: ≥3 s and quiet 5 s.
    - otherwise: ≥45 s (LM 10 s) and quiet 20 s.
  - No re-run while `pageDialog()` or a real dialog is open.
  - nav/glob: counter `glob:<id>` up to 4 tries, then `noted:1` and needYou "Trang VBDLIS / mạng có vấn đề – bạn xem".
  - Others: resumeN ≥ RESUME_MAX(2) → markStage hoan (lyDo h.why), nsBump, `S.cvLeave`. Else count, dropHold, clear autoFail for the TB, `autoSig=''`.
- **autoResume(sig)** (14781): skipped if !AUTO, isLd, sweepPause, cvLeave or running.
  - `S.userStopAt` (■ Dừng) → note and stop.
  - `stuckWhere()` → dead → deadPageReload; list page → deadPageOk.
  - Stuck timer `S.stk {key, at}`: must stay on the same key ≥30 s (LM 8 s).
  - Quiet threshold: 90 s if userWork (only Kết ISO left); 180 s (LM 6 s) if the user touched after S.runEndAt; else 20 s. Also ≥15 s (LM 4 s) since runEndAt, not pageWorking, no dialog.
  - Hold of kind ≠ err, or stop/hard/noted → wait.
  - Branches:
    - "màn hình hồ sơ đã chuyển" → cvLeave or `cvnav:<floor(now/120000)>`.
    - other / unknown dossier → `cvnav:`.
    - No TB → note.
    - `noWorkHere` → cvLeave. Data-entry windows (`/^(nhap don dang ky|.*(ca nhan|chu su dung|thua dat))/`) are not closed.
    - resumeN ≥2 → hoan + nsBump + cvLeave.
    - Else count+1, drop hold and autoFail; if the sig already names this TB, let the next tick run it; else `runAll('resume:<id>:<n>')`.
- **leaveCap**: ≤2 leaves per screen key per 15 min, then a status note.
- **nsBump** (14948): `S.nsRun` ≥ NS_MAX(5) consecutive auto-holds → `S.opts.tuDong=false`, `safeSet({[kOpts()]: S.opts})`, status, needYou "🤖 đã tắt – xem bảng điền". **This is the automation writing the user's settings.**
- **■ Dừng** → `userStopSet(true)` (sessionStorage `ustop`, survives reload). It blocks autoResume and holdRetry but not autoTick itself. `S.sweepPause` (sessionStorage `'vbdlis-ln-dien-nhanh-sweeppause'`) blocks list/leader work.
- **Dead page** (`deadPageReload`, 14974): runs when there is no "Xử lý công việc" nav and the screen is not list, Tiếp nhận or dossier.
  - Needs AUTO, userQuiet 20 s and no `input[type="password"]`.
  - State `{seen, n, next}` in sessionStorage `'vbdlis-ln-dien-nhanh-dead'`; reset if seen >15 min ago. The first sighting schedules next = now+60 s.
  - Then n++ and next = now + `[60,120,300,600][min(3,n)]` s. In effect waits are 60 s, then 300, 600, 600… The index starts at 1 after the first increment, so the 120 s step is skipped. **Probable off-by-one versus the "1, 2, 5, 10 phút" comment.**
  - `autoCool = now+8000`, `location.reload()` after 1.5 s. `deadPageOk` clears the key.

### 2.4 Signature → action (executor `runAll`, ext 2958; dispatch seen at 6343–6620)

`sigTb` (2557) extracts the TB from `tn|don|kq|tra|ldx|next|hs|dsl|cho|resume|qt:(tn|cv)`.

Leader (`runLeader`, 6343):
- `ldr:` → ldRefresh
- `ldp:` → ldNextPage
- `ldv:` → ldVerify
- `ldback:` / `ldnav:` → ldGoList
- `ldc:…:adopt:` → adopt the chooser
- `lds:` / `ldq:` / `ldc:` → the main chain

CV:
- `sweep:` → search the list
- `resume:`
- `cvback:` → cvGoBack
- `golist:` → runGoList
- `xlcv:` / `cvnav:` → click "Xử lý công việc"
- `recv:` → navTiepNhan + setPtr
- `ldx:`
- `tn` / `don` / `qt` / `kq` / `tra` / `hs` / `next` / `cho` → the TB chain
- `tpl:` / `ptpl:` → template run

### 2.5 Leader-role flow (`ldScreen`, 14181–14327; chain in runLeader ext ~5880–6440)

`ldScreen(top)` steps:
1. Drop `ld*` autoFail entries older than 3 min.
2. `S.ld.block` set → if `ldPreOk()`, clear and resume; else note and return ''.
3. `S.sweepPause` → ''.
4. `c = S.ld.cur` if <10 min old. `backSig()` gives `ldback:<key>:<n>` when the current item is loi/bo, ≥20 s (LM 6 s) since failAt, and the user has been quiet that long.
5. `leaveSig(why, ms)`: the same `${k}|${why}` for ≥30 s (LM 10 s) or `ms`, plus userQuiet 20 s and not pageWorking → `ldback:<why>:<minute>`. Suppressed when the user touched after runEndAt and `ms` is given.
6. Chooser modal open:
   - backSig if any.
   - `c.phase==='ct'` and the item is not loi/bo/lam → `ldc:<key>:<c.at>` once rows load.
   - Else if Chạy thử (`S.opts.thuThucThi`), `S.ld.tt` targets this dossier, or the item has `wait` → '' (wait for the user).
   - Adopt: AUTO, rows loaded, userQuiet 20 s, not working, user did not click Thực thi here (`userTTHere`), no other account marked (`markedRows`), item cho or retryable → `ldc:<key>:adopt:<minute>`.
   - Else `leaveSig('cho')`.
7. Quy trình modal: if `qtVariant !== 'kd'` or filtered → leaveSig('qt', 90 s / LM 30 s). Item wait/ok/bo/lam or not yet retryable → leaveSig. `ldq:<key>:<checkbits>` unless in autoFail.
8. Other modal: a template → `tpl:`, else leaveSig('w', 90/30 s).
9. List page: noteListUrl, deadPageOk; quiet rule as for CV.
   - `rows = ldScanPage()`.
   - First `ldCand` → `lds:<key>:<n>`.
   - Stale ok (row still at the leader step, list not reloaded since okAt+120 s) → `ldr:<minute>`.
   - Stale lam (>10 s, not fresh) → `ldr:<minute>`.
   - lam item missing from rows and refAt ≤ fwdAt → `ldv:<key>:<fwdAt>:<minute>`.
   - Next page and `S.ld.pages<20` → `ldp:<cur>:<keys80>`.
   - `ldLoop===false` → ''.
   - Else idle timer `S.ld.idleAt`: status "tải lại danh sách sau N giây" until `ldWaitMs` passes, then `ldr:<idleAt>`.
10. Elsewhere: user quiet 20 s (LM 6 s) unless just switched on. If on Tiếp nhận with typed text → ''. No nav → deadPageReload. → `ldnav:<minute>`.

**Business flow** (comments 12573–12577, card hint 13064): on the list, a KH 2959… dossier at step "… Lãnh đạo …" → click it → Xử lý hồ sơ → Quy trình with only "Ký duyệt hồ sơ" → tick Đã xử lý → Chuyển tiếp → step "4. Chuyên viên hoàn tất hồ sơ (Tiếp theo)" (must contain `ldBuoc`) → account `ldRecv()` → Thực thi → verify the dossier left the leader step. Failures: ting, try another dossier, retry after ldWait, max 3, then ⊘. There is no digital signing.

**Item states** `S.ld.items[soKey]`: `{so, st:'cho'|'lam'|'ok'|'loi'|'bo', at, okAt, fwdAt, n, retryAt, failAt, msg, wait, vN}`. `S.ld.tt = {key, so, at}` means the extension preselected the person and is waiting for the user's Thực thi. `S.ld.cur = {key, so, at, phase:'ct'|'kt'…}`.

### 2.6 `ldScanPage` reconciliation rules (12986–13047)

- "Walk": from page 1 since the last load, collect keys. `goneAll` = full list, or walked from page 1 to the last page without the key and t < walk start.
- `lam` or tt/wait items:
  - row present with a non-leader step → `ldOk` ("danh sách ghi bước …").
  - row absent and goneAll → `ldOk` ("hồ sơ đã rời danh sách").
  - `lam` and still at the leader step >120 s after a fresh reload → `loi` (n+1; `bo` at 3), retryAt = now + ldWait.
- `ok` but still at the leader step after a reload ≥120 s after okAt → `nR = max(n+1, LD_MAX-1)`, so exactly one redo, then `bo`.
- cho/loi/bo items absent from a full list, or present with a non-leader step → deleted (someone else handled them).
- tt (user-confirm wait): if the chooser is closed and the user clicked 'thuc thi' after tt.at for the same so, and a toastOk followed → ldOk. Else after 8 s → `S.ld.tt=null`.
- New rows at the leader step, not duplicated → `{st:'cho'}`.

### 2.7 Progress inference from page toasts

`msgObserver` watches every added node matching `MSG_SEL` (13210), takes `textOf(closest(MSG_BOX))` and `className`, then `onPageMessage`:
- Pushes `{t, text: norm, raw, cls, toast: /toast|swal|noty|jq-toast|pnotify|notifyjs/.test(cls)}` to `S.toasts`, keeping 30.
- First matching SAVE_EVENT wins; 4 s de-dupe per stage; sets `S.lastMsg[stage]=now`.

| regex (normalised text) | stage | action |
|---|---|---|
| `/luu ho so thanh cong/` | tn | onSaved: armed TB (S.armed, ≤ARM_MS = 1 h, 2487) with the same stage; `readField('Số biên nhận')` must equal x.soBienNhan → if stageOf==='chua', `markStage(tb,'tn','auto')`; else offer button `markTn` |
| `/luu don dang ky thanh cong/` | don | onSaved: `act('donRead')` → parseDon → matchTb: ok → `markStage(tb,'don','auto',{lech})`; other / tie / unknown → message plus `markDon` button |
| `/cap nhat don dang ky thanh cong/` | lt | only lastMsg (frees `don` holds) |
| `/cap nhat thanh cong/` | quet | onScanSaved (needs S.armedScan) → `markStage(tb,'quet','auto')`, clicks "Đóng", tickTask |
| `/cap nhat du lieu phap ly thanh cong/` | pl | `S.lastPl = now` |

Order matters: `quet` comes after `lt`, so "cap nhat don dang ky thanh cong" is caught first. However "cap nhat du lieu phap ly thanh cong" does **not** contain "cap nhat thanh cong" contiguously, so pl is safe.

Other classifiers:
- `ERR_TOAST` (13132): `/(khong thanh cong|that bai|^loi\b|\b(co|bi|gap|xay ra) loi\b|vui long|chua chon|khong the|khong duoc|khong co quyen|\berror\b)/`.
- `toastOk`: not ERR, and (cls `toast-success|swal2-success` or text `thanh cong`).
- `toastBad`: ERR or cls `toast-error|toast-warning|swal2-error`.
- `userLdTimer` ok: `toastOk && /chuyen tiep|chuyen ho so|thuc thi|thanh cong/`, or a dialog with `thanh cong` and `chuyen`.
- `userTraTimer` ok: toastOk, or a dialog body matching `TRA_DONE_RE` (ext).
- holdFree okRe: tra `/tra ho so/`, iso `/ket iso/`, else `/chuyen tiep|chuyen ho so|thuc thi/`.

**User-action watchers** (run with 🤖 off too; they skip while S.running):
- `userTraTimer` (1 s): `S.userTra {so, at, id}` is set at 11472 when the user clicks Trả hồ sơ.
  - bad toast or `dlgIsErr` → `userTraEnd('bad')`.
  - Close/No/Cancel within 1.5 s of the last open → cancel.
  - ok, or window gone (not working for 2 s and 2.5 s after the click, no odd dialog) → `markStage(id,'tra','auto')`, which becomes ✓ Xong.
  - Odd dialog then gone → message only.
  - Expires 2 min after last open/busy, or 10 min max.
- `userLdTimer` (1 s): `S.userLd {id, at}` (11491). Same structure; `FWD_Q_RE` for question dialogs; → `markStage(id,'ld', ok ? 'auto' : 'suy')`. On expiry with the chooser still open → cancel.

### 2.8 Boot sequence and re-injection

At file top (outside the region, for completeness):
- 58–74: when `#vbdlis-ln-dien-nhanh-host` exists → remove `data-alive`, dispatch document `vbdlis-ln-ping`. If the old host answers `data-alive=1` and `data-ver===PANEL_VERSION`:
  - with `data-auto==='1'` and visible → dispatch `vbdlis-ln-min` on it (minimise; 🤖 keeps running).
  - otherwise toggle display and `noteShown`.
  - In both cases return.
- Otherwise the old host is removed (version mismatch or dead context).
- 75: `noteShown(true)` → message `vbdlis-ln-shown`.
- 632: `host.setAttribute('data-ver', PANEL_VERSION)`. 636: ping listener sets `data-alive=1`. 1953: `data-auto` attribute kept in sync with AUTO().

Started at injection inside this region:
- `msgObserver.observe` (13349)
- `autoTimer` (14699)
- `userTraTimer` (15016)
- `userLdTimer` (15062)

Each self-clears when `!host.isConnected`.

Boot IIFE (15105–15275):
1. If `chrome.extension.inIncognitoContext` is unavailable → `send({type:'vbdlis-ln-whoami'})` → `INCOG = w0.incognito`.
2. `store.get([...])` keys: tbData, tbDone, tbCur, tbRecv, tbCurBy, tbTab, tbOpts, tbBox, tbStage, tbTpl, tbAutoTab, tbRecvUrl, tbListUrl, tbGoList, kOpts(), kAuto(), kOptsOther().
3. `S.tpl = tbTpl`; `tplMigrateAll` → resave.
4. Incognito first run (no tbOptsAn) → copy tbOpts with `tuDong:false` and save; else `S.opts = r[kOpts()]`.
5. `accFill(r[kOptsOther()])` → save if accounts were filled.
6. `S.autoTab = r[kAuto()]`, `S.recvUrl`, `S.listUrl`. If `tbGoList` <2 min old → `S.goListPending = true`.
7. `S.tabId` via `vbdlis-ln-whoami` (3 tries, 400 ms apart). `S.tabId` stays `undefined` until this completes, so AUTO() is false.
8. `send({type:'vbdlis-ln-config'})` → `cfg.cccdThay` → `CCCD_THAY`; `cfg.ctCV` / `cfg.ctLD` seeded only if the option is `undefined` → save.
9. `applyBox(tbBox)`; `S.data = npData(sorted tbData)`; S.done / doneBase; S.stage; S.cur; S.recv (fallback to tbCur); S.curBy.
10. sessionStorage HOLD_KEY → autoHold (tt → fwd mark; don → err+stop), `saveHold`.
11. `ldLoad()`; TPLLAST_KEY → S.tplLast and S.userAtSaved; SWEEP_KEY → S.sweepSeen; `ustop` → S.userStopAt; REDO_KEY → S.redo; ROUND_KEY → S.sweepRound; `'vbdlis-ln-dien-nhanh-chain'` → S.chainTb; `'vbdlis-ln-dien-nhanh-sweeppause'` → S.sweepPause.
12. `S.tab = TABS[tbTab] ? tbTab : 'bn'`.
13. `syncFromFolder()` (data folder du-lieu.json) → replaces S.data; clearDone for updated TBs.
14. Fix the cur/recv pointers. `loadScanQ`, `render`, `renderScanQ`, `sweepScanOrphans`. Sync result to #result.
15. `window.__vbdlisClRec.info()` → `updateRecBtn`.
16. `tbGoList` <GOLIST_MS (2 min) and owned by this tab (tabId match) and !sweepPause → poll every 1 s up to 20 tries. When on the list page with no modal → `safeRemove('tbGoList')`, `runAll('golist:'+tb)`. Abort on running/sweepPause. On timeout show `listDiag()`.

---

## 3. State and storage

### 3.1 S.* touched in this region

| field | R/W | meaning |
|---|---|---|
| `S.ld` {items, cur, idleAt, block, tt, pages, refAt, loadAt, walk} | RW | leader state (sessionStorage LD_KEY except refAt/loadAt/walk) |
| `S.opts.vaiTro` ('ld'\|'cv'), `ctCV`, `ctLD`, `ctB4`, `ldBuoc`, `ldLoop` (≠false = on), `ldWait` (s, min 15, default 60), `thuThucThi` (Chạy thử), `tuDong` (🤖), `lienMach`, `tuSangTB`, `tuISO` (via isoAuto) | R; `tuDong` W in nsBump; accounts W at boot | settings |
| `S.autoCool`, `S.autoSig`, `S.autoPend`, `S.autoFail` (Set), `S.autoFailAt`, `S.autoFailN`, `S.autoHold` (Map), `S.holdNote`, `S.stk`, `S.ldStk`, `S.resumeN`, `S.nsRun`, `S.cvLeave` {tb, at, now, done, box}, `S.userStopAt`, `S.sweepPause`, `S.goListPending`, `S.autoOnAt`, `S.runEndAt`, `S.panelAt`, `S.busySince`, `S.sweepTyped`, `S.sweepNext`, `S.redo`, `S.redoN`, `S.isoClickAt`, `S.tplRan`, `S.tplLast`, `S.tplDraft`, `S.tab` | RW | driver state |
| `S.running`, `S.busy`, `S.stopReq` | R | executor flags |
| `S.toasts` (≤30), `S.lastMsg`, `S.lastPl` | W | toast log |
| `S.armed` {tb, stage, at, lech}, `S.armedScan` {tb, pairs, at} | RW | set by the executor (ext), consumed here |
| `S.stage`, `S.data`, `S.cur`, `S.recv`, `S.curBy`, `S.viewWant`, `S.confirmTn`, `S.confirmDon`, `S.chainTb`, `S.bakTpl`, `S.scanQ` | RW | data |
| `S.userTra`, `S.userLd` | RW | user-action watchers |
| `S.tabId`, `S.autoTab`, `S.recvUrl`, `S.listUrl`, `S.tpl`, `S.done`, `S.sweepSeen`, `S.sweepRound`, `S.userAtSaved`, `S.listUrlAt` | W at boot | – |

### 3.2 chrome.storage.local keys (this region)

| key | shape | written here | read here |
|---|---|---|---|
| `tbStage` | `{ "<tb>": stageRecord }` | restoreStage (13482) | restoreStage, boot |
| `tbBakAt` | ms | backupStage (13431) | openProgress (13748) |
| `tbOpts` / `tbOptsAn` (kOpts) | options object | nsBump (14954), boot (15119, 15121, 15148) | boot |
| `tbAutoTab` / `tbAutoTabAn` (kAuto) | tab id | – | boot → S.autoTab |
| `tbGoList` | {tb, at, tabId} | safeRemove (15253, 15260) | boot |
| `tbTpl` | templates | boot (migration) | boot |
| `tbData`, `tbDone`, `tbCur`, `tbRecv`, `tbCurBy`, `tbTab`, `tbBox`, `tbRecvUrl`, `tbListUrl` | – | – | boot |

sessionStorage (per tab; survives reload): `vbdlis-ln-dien-nhanh-ld`, `-errexport`, `-ustop`, `-dead` {seen, n, next}, `-recv` {tb, at}, `-recvrun` {tb, at}, `-xlcv`, `-hold`, `-tpllast`, `-sweep`, `-redo`, `-sweepround`, `-chain`, `-sweeppause`.

**stageRecord fields seen here:**
- tn, tnBy, tnClick, don, donBy, htClick, lech, quet, quetBy
- cv, cvBy, ld, ldBy ('auto'|'suy'|'tay'|'kq'), kq, trk, trkBy, tra, traBy
- xong, xongBy ('auto'|'ds'|…), hoan {at, lyDo}, ack, boQua[ "thua\|to" ], nhap[]
- daDung, kd, fwd {k:'cv'|'ld'|'trk'|'tra'|'iso'|'oth', at, bad, tt, user}
- sot {at, dup, khac, lai}, dsNo, sotN, chk, chkTry, chkN, ldUnk, traMiss

Shown status = `showStage(x)` (ext) ∈ chua ○ / tn ◐ / xong ✓ / hoan ⏸ (STAGE_ICON 268, STAGE_TEXT 272: 'Chưa xong', 'Đã nhập nhưng chưa xong', 'Xong', 'Tạm hoãn'). ◐ begins at `ld` (forwarded to the leader); ✓ only after `tra`. Comment 13817 documents this rule for the user.

**applyStageTo (manual change):**
- hoan → `markStage(id,'hoan','tay',{lyDo})`.
- tn → unXongTay if xong/tra, then `markStage(id,'ld','tay')`.
- chua on a received TB, without wipe → deletes ld…ldUnk (21 keys at 13893), keeps tn/don; clears chainTb; `redoSet(id,true)`; saveStage.
- else `markStage(id,v,'tay')`.

**restoreStage merge** (13435–13486):
- File `j.loai==='vbdlis-ln-tien-do'`, `j.tienDo`. New TBs are added.
- Existing TBs: fill only null keys from the 23-key list.
- Do not bring back xong/tra older than `noX` (sot.at or dsNo), nor kq/trk/kd older than sot.at.
- Drop fwd if its step is done; union `nhap`.
- Drop hoan older than the latest of tn/don/quet/xong. If xong and hoan both exist, keep the newer.
- tra without xong → `xong = tra`, `xongBy = 'auto'`.
- Then `tplRestore(j.mauTruong)`.

### 3.3 Export / import formats

- **Progress CSV** `tien-do-vbdlis-ln-YYYYMMDD-HHMM.csv`: UTF-16LE with BOM, TAB separators, CRLF; tabs/newlines inside cells replaced by spaces. Header (13647): `TB | Trạng thái | Người nộp | Số thửa | Tiếp nhận lúc | Nhập đơn xong lúc | Chuyển lãnh đạo lúc | Xong lúc | Cần xem`. Trạng thái = STAGE_TEXT; times via fmtIso; Cần xem = warn joined with "; ". Also copied to the clipboard by #pgCopy.
- **Error CSV** `tb-loi-vbdlis-ln-<stamp>.csv`, same encoding. Header (13692): `TB | Số biên nhận | Người nộp | Trạng thái | Lỗi / tình trạng | Tạm hoãn lúc`.
- **JSON backup** `tien-do-vbdlis-ln-<stamp>.json`: `{loai:'vbdlis-ln-tien-do', phienBan: PANEL_VERSION, luc: ISO, soTB, tienDo: S.stage, soMau, mauTruong}` (pretty-printed with 1-space indent).
- **Import** (#pgFile accept `.json,.csv,.txt,.tsv,.xlsx,…`): `.json` → restoreStage; else readSheetRows → excelPlan.
  - Header within the first 10 rows: TB column `/^(tb|so tb|tb so|so thong bao|thong bao)$/`; status `/^(trang thai|tinh trang)$/`; optional note `/^can xem$/`.
  - TB value: exact match, or `\d+(\.0+)?` → parseInt.
  - stageFromText: ◐→tn, ⏸→hoan, ✓/✔→xong, ○→chua; text `ho.n th.nh`→xong, `t.m ho.n|^ho.n$`→hoan, `(^| ).a nh.p|nh.p nh.ng|chuy.n l.nh`→tn, `ch.a|ti.p nh.n`→chua, `^(da )?xong$|^xong |^x$`→xong; empty → no change; else bad.
  - lyDo from the note `/t[ạa]m ho[ãa]n:\s*([^;]*)/i` (unless "không ghi lý do") else `'theo file Excel'`.
  - **Staleness guard**: if `stageLatest(stage) > file.lastModified` → "newer", kept.
  - Preview shows at most 300 changes.

### 3.4 Warn list (progressInfo 13356–13384) and errs (errInfo 13676–13684)

These are literal user-visible strings; reproduce them in the new UI. Conditions: hoan, boQua, duplicate parcel, lech, tnClick&&!tn, htClick&&!don, fwd unconfirmed, ld by 'suy' without kq, cv without ld, daDung, traPhase without fwd, xong by 'ds' (ldUnk variant), sot (dup/khac/lai/reverted), chkN≥3, x.ghiChu. errInfo adds `🤖 dừng ở TB này` (hold err) and only counts fwd with `bad`.

---

## 4. User-facing features (this region)

**Lãnh đạo card** (#ldBox, created at 652; rendered by renderLd):
| id | label | behaviour / handler |
|---|---|---|
| `#ldCount` | "✓ N hôm nay · ○ N chờ · ✗ N lỗi" | ldListHtml |
| `#optCtB4` | "Người nhận bước 4"; placeholder "trống = <ctCV> (ô Chuyên viên, tab Biên nhận)" or "tài khoản chuyên viên, vd. bgi.abc123_vy" | change handler ext 8602–8625 |
| `#optLdBuoc` | "Bước nhận phải có" (default "Chuyên viên hoàn tất") | ext 8609 |
| `#optLdLoop` | checkbox "Chạy liên tục": reload the list after N seconds | ext 8614 |
| `#optLdWait` | number, min 15, step 5 (seconds; also the retry delay) | ext 8602 |
| `#ldScanBtn` | "Quét danh sách" (read-only scan) | ext 8829 → ldScanPage, ldPager |
| `#ldClearBtn` | "Xóa dấu lỗi" | ext 8841 |
| `#ldBlock` | "⛔ 🤖 dừng: <block> – sửa xong bấm “▶ Chạy cả TB”." | renderLd |
| `#ldList` | table `.ldt`: so, status (LD_ST, or "⏸ chờ bạn bấm Thực thi (đã chọn sẵn người) – bấm ▶ để làm lại"), time, retry, msg; latest 40 | ldListHtml |
| hint | long instructions (13062–13064) | – |
| `#optVaiTro`, `#optXa` | value synced by renderLd; ld mode hides `#tbRow #stageRow #progRow #resetDone` | – |
| ldTailHint | 🤖 on/off hint (used at 7436) | – |

**Progress dialog** (`openProgress`, opened by `#progList`, ext 9156; `.dlg` appended to `pn` with class `dlgopen`, coverPanel). If an existing data dialog has unmerged text in `#dlgTxt` → refuse with a status message. Contents:
- Header "Tiến độ – N TB", `#pgClose` "✕ Đóng" (Esc also closes).
- Daily stats line ("Hôm nay: … TB tiếp nhận · … nhập đơn · … xong" plus up to 7 days).
- Import preview card `.pgimp` with table (TB / Đang là / Theo Excel), `#pgImpGo` "Đổi N TB theo Excel", `#pgImpNo` "Hủy"/"Đóng", hint.
- Filters `data-f`: all "Tất cả", chua "○ Chưa xong", tn "◐ Đã nhập chưa xong", xong "✓ Xong", hoan "⏸ Tạm hoãn" (only if any), warn "⚠ Cần xem", each with a count.
- Bulk selection: "Đã chọn N TB (n đang ẩn)", `#pgRange` (placeholder "vd. 1640-1660, 1665"; Enter clicks Chọn), `#pgRangeBtn` "Chọn".
- `#pgBulkSt` select ("Đổi trạng thái các TB đã chọn sang…" / ○ / ◐ / ✓ / ⏸), `#pgBulkGo` "Đổi", `#pgSelNone` "Bỏ chọn".
- Table `.sh`: `#pgSelAll`, per-row `data-pgsel` checkbox (Shift-click range; clicking the cell toggles), icon, TB, Người nộp, Thửa count, Tiếp nhận, Nhập đơn, Xong, Cần xem. `data-unsot` "Bỏ cảnh báo" → `setMark(tb,'sot',null)`. Row classes: cur / bad (lech) / gap (hoan).
- Row click → selectTb and close (refused while running).
- `#pgCopy` "⧉ Sao chép bảng" (copyText(progressTsv)), `#pgCsv` "⬇ Tải file Excel", `#pgErr` "⬇ TB lỗi (Excel)".
- `#pgBak` "⬇ Sao lưu tiến độ", `#pgRes` "⬆ Nạp tiến độ…" → hidden `#pgFile`; "Sao lưu gần nhất: <time>" or "Chưa sao lưu lần nào".
- Hint 13817; `#pgMsg` status line.

**Other notices from this region:**
- setEvt messages in onSaved, onScanSaved, autoErrExport, the auto-hoan for an unconfirmed Lưu hồ sơ (14567), the resume hoan (14872), userTra/userLd results.
- The `#goNext` button in the onSaved success message ("Chọn"), handled ext 9154.
- `actBtn('markTn'|'markDon', …)` manual mark buttons (ext).
- Status lines from ldReload, ldScreen, autoScreen (sweepPause, chkTab, tn hold), autoTick hold notes, autoResume notes, leaveCap, nsBump, deadPageReload, log0.

---

## 5. Message protocol (this region)

| message | payload | response | where |
|---|---|---|---|
| `vbdlis-ln-whoami` | {} (+speed) | `{ok, tabId, incognito}` | boot 15108 (incognito fallback), 15130 (tabId, 3 tries) |
| `vbdlis-ln-config` | {} | `{ok, config:{cccdThay[], ctCV, ctLD}}` (cau-hinh.local.json) | boot 15140 |
| `vbdlis-ln-act` action `modalState` | – | frames[] `{open, name, …}` (used: open, modalKey(top), top.oid, top.name) | 12628, 14329, 14740, 15258 |
| `vbdlis-ln-act` action `dialogState` | – | frames[] `{open, titles[], keys[], oids[]}` | 12628, 14330, 14813, 14912 |
| `vbdlis-ln-act` action `donRead` | – | frames[] `{ok, maDon, …tree}` | 13283, 14363 |
| `vbdlis-ln-act` `readThuaTable` / `readField {label:'Số biên nhận'}` | – | `{found, rows}` / `{ok, value}` | via readTable / readField (13261, 14543, 14545) |
| `vbdlis-ln-shown`, `vbdlis-ln-beep`, `vbdlis-ln-badge` | – | – | ext (needYou / setStatus use them) |

Custom DOM events (file top): document `vbdlis-ln-ping`; host `vbdlis-ln-min`; attributes `data-alive`, `data-ver`, `data-auto`. `window.__vbdlisClRec.info()` is a recorder object (15237).

---

## 6. VBDLIS page knowledge (literal)

- List rows: "Bước XL" regex 12680 `/Bước\s*XL\s*:?\s*(.+?)\s*(?:CB\s*chuyển|Vào\s*lúc|Ghi\s*chú|Người\s*nộp|Thửa\s*đất|$)/i` (normalised fallback 12682). Leader step `/lanh dao/`. Dossier number pattern `/2959\s*\.\s*\d{5}/` (12940).
- Empty list row: one cell matching `/^(khong co du lieu|khong tim thay)/` (12705). Loading rows `/^(dang tai|dang xu ly|loading|khong co du lieu|khong tim thay)/` (12746).
- Pager: `#<table>_paginate`, `.dataTables_wrapper .dataTables_paginate, .pagination`.
  - next: `.next, .paginate_button.next, li.next > a, a[rel="next"]` or text `/^(›|»|>|sau|tiep|trang sau|next)$/`.
  - prev: `.previous, .paginate_button.previous, li.prev > a, li.previous > a, a[rel="prev"]` or `/^(‹|«|<|truoc|trang truoc|prev|previous)$/`.
  - first: `.first, .paginate_button.first, li.first > a` or text "1".
  - current: `.current, .active, [aria-current="page"]`.
  - disabled: `disabled` property, `.disabled` on the element or its parent, `aria-disabled="true"` (12709–12736).
- Length select: `#<id>_length select`, `.dataTables_length select`, or a nearby select whose label matches `/(hien thi|dong|ban ghi|muc|entries|show|so luong|\/ ?trang|moi trang)/`; options ≤1000 or "-1"/"tat ca|all".
- Total: `#<id>_info`, `.dataTables_info` with `/(?:cua|of|trong tong so|tong so|tong|\/)\s*:?\s*([\d.,]+)/`; or `/^hien thi (?:tu )?[\d.,]+ (?:den|-) [\d.,]+ (?:trong tong so|tren tong so|cua|tren|\/) ?([\d.,]+)(?!\d)/`.
- bulkRead timings: settle loop 15 s × slowK, poll 0.8 s, two identical reads; sleeps 300/1200/700 ms; ≤80 pages.
- Failure reasons (literal):
  - "đang đăng nhập tài khoản khác tài khoản Chuyên viên trong cài đặt"
  - "thanh lọc đang ở mục khác “Tất cả” – bạn bấm “Tất cả”"
  - "không thấy ô tìm “Số biên nhận”"
  - "bạn vừa thao tác trên trang", "trang báo lỗi", "trang hiện hộp báo / hỏi"
  - "danh sách tải quá lâu / bấm mà danh sách không đổi"
  - "không về được trang 1 của danh sách"
  - "bấm “trang sau” mà danh sách không đổi"
  - "đọc được X dòng mà trang ghi tổng số Y"
  - "ô tìm có chữ (bạn vừa gõ?)", "thanh lọc đã đổi khỏi “Tất cả”"
- Toast selectors: `MSG_SEL` 13210–13211, `MSG_BOX` 13212. Toast regexes are in §2.7.
- Window title keys (normalised modalKey):
  - `/^nhap don dang ky\b/`, `/^chon nguoi xu ly\b/`, `/^quy trinh xu ly\b/`, `/^tra ho so\b/`, `/^ket iso\b/`
  - `/^cap nhat du lieu phap ly\b/`, `/^luu kho ho so quet\b/`, `/^(thong tin )?ho so quet\b/`
  - CHU_MODAL / THUA_MODAL (ext)
  - data-entry windows protected from auto-close: `/^(nhap don dang ky|.*(ca nhan|chu su dung|thua dat))/` (14851)
- Quy trình task keys: 'NhapDangKy', 'CapNhatDuLieuPhapLy', 'LuuKhoHoSoQuet'; kinds 'nhap', 'pl', 'lk', 'iso', 'tra'; variants tn/cv/kq/tra/kd.
- Lưu kho window: button with text "dong" (Đóng); file kinds 'don', 'tbxn'; 24 × 250 ms wait (13176).
- Login page detection: `input[type="password"]` (14975).
- User close buttons: `/^(dong|khong|huy|thoat|bo qua|close|cancel|x|)$/` (15032, 15080).
- Timers:
  - autoTick 1.25 / 2.5 s
  - user quiet: 3 s, 15 s / LM 5 s (list), 60 s (search typed), panel 20 s / 5 s, 20 s / 6 s
  - resume 30 s / LM 8 s; touched 180 s / 6 s; userWork 90 s
  - hold retry 45 s / LM 10 s; nav/glob 30 s / 10 s; dlg 3 s; user 5 s
  - autoFail retry after 5 min (≤2); ld autoFail expiry 3 min
  - ld leave 30 s / 10 s; foreign window 90 s / 30 s; ldback 20 s / 6 s
  - ld lam→loi 120 s; ok-stale 120 s; lamStale 10 s; tt 8 s
  - ld idle `ldWait` (default 60 s); ldReload waits up to 15 s for a run, fires after 1.5 s, cool 25 s
  - dead reload 60, 300, 600 s; window 15 min; cool 8 s
  - cvLeave 15 min window, 20 s / 5 s
  - recv retry guard 10 min; recvrun 30 min; S.ld.cur 10 min
  - errExport ≥10 min; tbGoList 2 min, 20 × 1 s
  - userTra / userLd: 2 s busy, 2.5 s after click, 1.5 s cancel window, 2 / 10 min expiry
- Retry limits: LD_MAX 3; RESUME_MAX 2 per 15 min; leaveCap 2 per 15 min; glob 4; NS_MAX 5 → 🤖 off; redoN < 3; ld pages < 20.

---

## 7. Blocking dialogs

| line | call | text |
|---|---|---|
| 13980 | `confirm` | "Đổi N TB sang “<STAGE_TEXT>” (đánh dấu tay)?\nTB: …" |
| 13983 | `prompt` | "Lý do tạm hoãn N TB (vd. chưa rõ chủ, chờ hỏi lại…) – lý do được lưu cả trong file sao lưu tiến độ, đừng ghi tên hay số CCCD:" |
| 13995 | `confirm` | "N TB trong số này đã tiếp nhận. Đổi về “Chưa xong”: … GIỮ dấu đã tiếp nhận … Đồng ý?" |
| 14001 | `confirm` | "Xóa HẾT dấu của N TB đã tiếp nhận, kể cả dấu đã tiếp nhận? … dễ tạo hồ sơ TRÙNG …" |

There are no `alert()` calls in this region.

---

## 8. Rules from the user (comments)

- 12572: 23/11 wants a leader role like extension 0.9.3.
- 12575–12577: 23/11 step-4 recipient = Chuyên viên account (with an override field "Người nhận bước 4"). Failing dossier: ting, do another, retry later, max 3 then skip. Ký duyệt = only tick "Đã xử lý" then Chuyển tiếp (no digital signing). No dossiers left → reload the list after N s (Chạy liên tục).
- 12611: 24/11 leader role reloads the page like F5.
- 126/127 (state): Xong only after Trả hồ sơ (23/11). Comments 13299, 13471, 13817 repeat ○ → ◐ (chuyển lãnh đạo) → ✓ (Trả hồ sơ).
- 13493: 23/11 "nạp tiến độ bằng exel nữa": the import edits the Trạng thái column of the exported file.
- 13753: 23/11 bulk-select TBs to change status in bulk.
- 13669: 24/11 after a run and one error sweep, export an Excel of failed TBs with their error state.
- 14332–14333: 24/11 taught error dialogs: follow the procedure; untaught dialogs: wait.
- 14245–14246: 24/11 "xem nó đang ở đâu thì làm tiếp" (continue from where it stands), for the chooser too.
- 14489: 24/11 un-held TB is redone without waiting for ▶.
- 14495: 24/11 after the ◐ sweep, check ✓ TBs.
- 14503: 24/11 export the error TBs at the end of a round.
- 14537: 23/11 page templates run once per visit.
- 14565: 24/11 continuous run: a TB with an unconfirmed Lưu hồ sơ → ⏸, not re-received.
- 14716–14717: 24/11 "phải xem nó đang ở đâu … không được có thời gian chờ chết" (no dead waiting).
- 14626, 14886: 24/11 auto re-run held TBs without ▶.
- 15014–15015: 23/11 a user's own Trả hồ sơ marks ✓ Xong even with 🤖 off.
- 15060–15061: 23/11 a user's own Thực thi to the leader marks ◐.
- 13164: closing the Lưu kho window is allowed ("bạn cho phép"); the "Đã xử lý" box is highlighted, not ticked.
- 14532: 1.0.3: with "Tự sang TB sau" off, still go to Xử lý công việc for ◐ TBs.
- 103–104: 04/12 incognito = leader, normal window = specialist, separate opts/🤖; TB data, progress and file queue are shared.
- 110–112: 1.0.3 the three account fields are shared between windows when empty.
- 14417: 3.1.6 ISO and Trả both ticked → record ✓, close, move on.

---

## 9. Coupling hot spots (automation ↔ panel)

- **renderLd** is called from `ldSet` (12660) and `ldScanPage` (13044), so every data mutation re-renders DOM. It also writes `#optVaiTro` / `#optXa` values and hides `#tbRow #stageRow #progRow #resetDone` (13100–13107). It skips re-rendering the card when `root.activeElement` is inside (13115).
- **autoScreen writes panel state**: `setPtr(nx.tb); saveUi(); render()` at 14592–14594, inside screen detection.
- **autoScreen reads panel UI state**: `S.tab==='tr' && !pn.classList.contains('min')` and `S.tplDraft` (14386). `S.panelAt` (panel interaction time) gates automation at 12625, 12633, 12638, 14285, 14356, 14485 and in userQuiet (14731).
- **`host.style.display === 'none'` stops automation** (14611). `host.isConnected` kills all timers (13336, 14604, 15017, 15063).
- `viewTb` (207, ext) checks `root.activeElement` to defer TB switching.
- `nsBump` writes `S.opts.tuDong=false` and persists it, then `renderTop()` (14953–14958). `ldScreen` mutates S.ld.block and calls renderLd (14186–14188).
- `setStatus` / `setEvt` / `needYou` / `log0` (panel status line) are called throughout the driver, with `S.holdNote` used for "say once" de-duping. The driver needs an event channel replacing these.
- `onSaved` builds HTML with buttons (`actBtn`, `#goNext`) inside automation logic (13266, 13275, 13293).
- Progress dialog business logic (`applyStageTo`, `excelPlan`, `bulkApply`, `impApply`) is in UI closures. `bulkApply` uses `confirm` / `prompt`. It reads S.running and deadGuard.
- `onScanSaved` clicks a page button and calls tickTask, then writes the event line.
- `saveFile` creates an `<a download>` in the content-script document; in a side panel it must use chrome.downloads or the panel's own document.
- `restoreStage` calls `renderTop()` and writes `tbStage` directly, bypassing saveStage / stageChain. It does a get-then-set with no lock, so it can race with markStage writes from other tabs.
- `autoErrExport` triggers a file download from inside autoScreen (screen detection has a download side effect).
- `selectTb` / `openProgress` row click change the pointer used by the engine (S.cur/S.recv).
- Boot: `render()`, `renderScanQ()`, `setResult()`, `updateRecBtn()` are interleaved with engine init (15222–15237). The golist poller calls `setResult` with HTML.

---

## Surprises / probable bugs

1. Dead-page backoff `[60,120,300,600][min(3, n)]` after `n++` (14988–14989) gives 60 s, then 300, 600, 600; the 2-minute step is unreachable. The comment says 1, 2, 5, 10 minutes.
2. Hiding the panel (×) disables 🤖 (14611). Re-injection with 🤖 on minimises instead of hiding to avoid this (65–67).
3. `autoScreen` has side effects: auto-⏸ (14566), setPtr/render (14592), file download (14504), noteRecvUrl / noteListUrl / deadPageOk.
4. Two-tick confirmation and `autoBlank≥2` make the effective reaction time 2.5–5 s (LM) / 5–7.5 s.
5. Leader-mode dossier marks live in sessionStorage (per tab), not chrome.storage.
6. `restoreStage` writes tbStage without the stageChain lock.
