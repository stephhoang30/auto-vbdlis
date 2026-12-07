# panel.js map — region 2 (lines 2655–7449)

File: `/Users/stephhoang/Documents/jobs/cdsbn/Bo-cong-cu-Luc-Nam/vbdlis-dien-nhanh-luc-nam-1.0.3/panel.js`

Main finding: the "phiếu đối chiếu" header at 2779 is misleading. Lines 2779–2955 hold the sheet plus small helpers. **Lines 2958–7448 are one function, `async function runAll(fromAuto)`** (about 4,490 lines). It holds about 60 inner closures and is the whole automation engine: Tiếp nhận, Nhập đơn, Quy trình/forward, Kết ISO, Trả hồ sơ, list sweep/bulk/check, cvGoBack and the Lãnh đạo role. It also has a dispatcher body (6447–7311), plus catch (7312–7382) and finally (7383–7447). All inner closures share mutable locals of runAll (`tb`, `cur`, `log`, `title`, `tail*`, `stage3`, `tbKnown`, `donCertain`, `donGuess`, `sheet`, `actHtml`, …).

Category legend: **a** pure logic/data · **b** panel UI rendering/events · **c** VBDLIS page DOM automation (directly or via `act`/`send` to filler) · **d** storage · **e** messaging to service worker (`send()` = `chrome.runtime.sendMessage`, l.523).

---

## 1. Sub-section outline

| Lines | Sub-section | Description |
|---|---|---|
| 2655–2658 | `FWD_DIALOGS` (tail of previous section) | Dialog rules used for forwarding. Defined in the previous region and used heavily here. |
| 2659–2665 | `tplMsg` | Wraps a section fill in the "tab Trường" templates for that kind. |
| 2667–2777 | Đọc cây Chủ SD / Thửa đất of "Nhập đơn đăng ký" | Parses the owner/parcel tree text (`donRead` result), name folding, and scoring/matching the open đơn against TBs. |
| 2779–2862 | Phiếu đối chiếu | `buildSheet` compares page tree values with TB data cell by cell. `sheetHtml` renders it as an HTML table. |
| 2864–2892 | Page-action wrappers | `act` (vbdlis-ln-act), `readTable`, `readTableFull`, `readField`, `fillSec` (vbdlis-ln-fill). |
| 2893–2940 | Data validation and summaries | `mustFill`, `checkData`, `thuaGaps`, `chuGaps`, `quickLine`. |
| 2942–2955 | Run-button UI | `updateRunBtn`, `applyRunLock`: disable panel controls while running. |
| 2958–3104 | runAll: preamble and shared locals | TB selection, `show`/`step` logger, `stopIf`, `autoDlg`, `waitDialogs`, `unsureNote`, `setTb`. |
| 3105–3216 | `identifyDon` | Works out which TB the open đơn belongs to (Mã đơn → tree match → known/tie rules). |
| 3218–3239 | `gateTb` | Pre-write gate: tạm hoãn, ghi chú, data gaps, duplicate-parcel notes. |
| 3241–3302 | Đơn helpers | `topNow`, `donHas`, `qtCtx` (context passed to external runQuyTrinh/runScan), `closeDonBack`. |
| 3303–3861 | `runDon`: Nhập đơn đăng ký flow | Điều kiện cấp giấy / ĐK lần đầu; Mã đơn re-check; Hộ gia đình (Lục Nam, np-lib `B_addHGD`). Then a per-item loop over chủ/thửa: Thêm → fill → auto-Lưu or wait → wait for close → verify in đơn. Then cross-check, the phiếu đối chiếu, and in AUTO mode pressing Lưu thông tin đăng ký + Hoàn tất → `closeDonBack`. |
| 3863–3996 | Parcel-exists / biến-động dialogs | `thuaTonTai` answers the "thửa đã tồn tại" box. `tonHoan` handles the question version ("tồn tại trong lịch sử…?" → Không + tạm hoãn). `bdGuard` handles the "Chọn GCN thực hiện biến động" window (→ tạm hoãn). |
| 3997–4051 | Dialog/dossier helpers | `dlgNow`, `alive`, `dossierTb` (Số biên nhận → TB, plus a người nộp check), `pending`, redo/tra/ld buttons. |
| 4052–4164 | Hồ sơ screen → Quy trình | `runHoso`, `openQt` (click "Xử lý hồ sơ", interpret the dialog or Quy trình), `runQt` (dispatch by variant tn/cv/kq/tra). |
| 4165–4211 | Quy trình utilities | `tickQt` (tick "Đã xử lý"), `qtLeave` (AUTO: close Quy trình and go to list). |
| 4212–4286 | `runKq`: 5-task Quy trình | Lãnh đạo returned it. Tasks 2–3 via external `runQuyTrinh`, then Kết ISO, then forward to Trả kết quả. |
| 4287–4417 | `runIso`: Kết ISO automation | Thực hiện → Đồng ý, with the LK3 warning, taught dialogs, then tick. |
| 4418–4560 | Forwarding (Chuyển tiếp) | `FWD`/`STEP_OF`/`WHO_OF` tables, accounts, `checkMe`, `runForward` (cv: opens Nhập đăng ký → identifyDon → runDon; ticks; Chuyển tiếp). |
| 4561–4689 | Chọn người (chooser) | `waitThucThi`, `runChooser` (verify step "(Tiếp theo)", pick account, Thực thi). |
| 4690–4789 | `reopenAfterFwd` | After Thực thi, return to the hồ sơ via the list or the dossier screen, up to 45 s, with diagnostics. |
| 4790–4944 | Clicking rows in Danh sách hồ sơ thụ lý | `pickListRow` (slow, verified row click), `openFromList` (with the "maybe already trả" recheck), `openFromList0`. |
| 4945–5026 | `runGoList` | ▶ for a TB that is already received: search the list by SBN and rotate through ◐ TBs, up to 30 min. |
| 5027–5137 | `runChk` | Re-check a ✓ Xong TB: is the hồ sơ still in the list? If so, revert it to ◐ or warn. |
| 5138–5233 | Bulk sweep ⚡ | `runBulk` (read every list page and reconcile all ◐/✓ TBs), `bulkOrWait`. |
| 5234–5355 | `runSweep` | Main list-page handler: filtered row, round-robin search, ✓ check, bulk. |
| 5356–5419 | `verifyLd` | Confirm a forward to lãnh đạo when no toast appeared. |
| 5420–5664 | `runTra`: Trả hồ sơ automation | Opens Trả hồ sơ, Thực hiện → Đồng ý, handles the 1.0.3 "error toast but actually returned" rule, then moves to the next TB/list. |
| 5665–5680 | `goAndWait`, `recvDone` | Navigate by link and wait up to 15 s for the page change. |
| 5681–5766 | `cvGoBack` | AUTO: close the windows of a paused TB one by one (no save), then go to list/Tiếp nhận. |
| 5767–5872 | After-LD and next TB | `ldPending`, `runAfterLd`, `goNext` (next unreceived TB, or the list sweep). |
| 5874–6445 | Vai trò Lãnh đạo (👔) | `dlgPeek`, `ldBlockErr`, `ldPre`, `ldDoneErr`, `ldRedoBtn`, `ldVerify`, `runLdChooser`, `runLdQt`, `ldOpenQt`, `ldOpen`, `runLdList`, `ldRefresh`, `ldNextPage`, `ldGoList`, `runLeader` (sig dispatch plus per-hồ-sơ error accounting). |
| 6447–6462 | Dispatcher: template run | `tpl:`/`ptpl:` sig → `tplFill` (external). |
| 6463–6467 | Dispatcher: Lãnh đạo | `isLd()` → `runLeader`. |
| 6468–6550 | Dispatcher: auto-sig routes | `sweep:`, `resume:`, `cvback:`, `golist:`, `xlcv:`, `cvnav:`, `recv:`. |
| 6551–6608 | Dispatcher: by top modal | DON_MODAL → identifyDon+runDon; CHOOSER → runChooser; Quy trình → runQt; stray Kết ISO/Trả hồ sơ window → close; chủ/thửa window → error; scanScreen → runQuyTrinh/runScan. |
| 6609–6678 | Dispatcher: list, LD-pending, received-TB, hồ sơ screen | `runSweep`, `runAfterLd`, go to "Xử lý công việc" for a received TB (tbGoList), `runHoso`. |
| 6679–6694 | Dispatcher guards | Template window hint, no data, Quy trình open, non-`tn:` auto sig → return. |
| 6695–7311 | **Tiếp nhận hồ sơ flow** (inline in the try) | Checks; steps 1 Phường/Xã, 2 Quy trình, 3 Số biên nhận, 4 Thửa (Thêm thửa đất loop, auto-Lưu, exists/biến động), 5 Người nộp, 5a template extras, 5b re-read fields, 6 table cross-check, 6b Giấy tờ đính kèm, 7 Lưu hồ sơ (AUTO: click, SBN_USED branch, → runHoso; manual: highlight). |
| 7312–7382 | catch | Classifies errors (`xongSkip`, `hoanSkip`, `ns` auto tạm hoãn, NS_MAX circuit breaker that turns 🤖 off), `actHtml`, `noFail`, `noRetry`. |
| 7383–7447 | finally | Resets the running flags; autoFail/hold (`setHold`); restores the recv pointer; tail hints; `needYou`; `adoptData` of pending data. |

---

## 2. Function / const inventory

### 2a. Top-level (closure scope) items

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `FWD_DIALOGS` | 2655–2658 | a,c | Dialog rules for forward-confirm boxes (`AUTO_DIALOGS` + "chuyển tiếp / thực thi / đã xử lý / hoàn thành / chuyển hồ sơ" → Đồng ý/Có/OK/Xác nhận) | AUTO_DIALOGS (2614) |
| `tplMsg(kind, values)` | 2661–2665 | a | Builds the fill message for a section from templates `S.tpl` whose `base===kind` | S.tpl, tplMsgOf (1393) |
| `digitsOf` | 2670 | a | Keep digits only | — |
| `nameFold` | 2673 | a | NFC, collapse spaces, lowercase('vi') | — |
| `TONE_MARKS` | 2674 | a | `/[̣̀́̃̉]/g` combining tone marks | — |
| `toneFold` | 2675–2680 | a | Name compare that keeps diacritics but ignores tone-mark placement | nameFold |
| `CHU_GROUP` | 2684 | a | Strips a "Cá nhân -1795…_:" group prefix | — |
| `THUA_GROUP` | 2685 | a | Strips a "Thửa đất lịch sử -1795…_" prefix | — |
| `parseDon(f)` | 2686–2740 | a | Parses `f.chu[]`/`f.thua[]` tree node texts into `{chu:[{text,name,namSinh,nsLabel,gender,id,idLabel,diaChi}], thua:[{text,level,soThua,soTo,key,area,diaChi,purposes:[{code,area,thoiHan}]}]}` | norm, idNorm (2476) |
| `chuMatch(node,p)` | 2741–2745 | a | Owner matches by ID (≥9 digits), else by normalized name + birth year | digitsOf, norm |
| `thuaKey(t)` | 2746 | a | `idNorm(soTo)|idNorm(soThua)` | idNorm |
| `scoreTb(tb,page)` | 2748–2756 | a | Match score: parcel hits ×2 + owner hits − foreign items | chuMatch, thuaKey |
| `pageDesc(page)` | 2757–2760 | a | Short text describing the open đơn | — |
| `matchTb(page,tbSel)` | 2765–2777 | a | Best TB for the open đơn: `{tb,s,switched?}` / `{tie}` / `{err}` | S.data, scoreTb |
| `buildSheet(tb,page,chuList,thuaList)` | 2781–2848 | a | Phiếu đối chiếu rows `{item,field,pv,dv,res:ok/bad/gap/na}` + counts. Compares Họ tên, Năm sinh, Giới tính, Số giấy tờ, Diện tích, Mục đích, Thời hạn, duplicates, and extras not in TB | toneFold, normArea (2153), pageNum (2166), thuaMdsd (2263), thuaThoiHan (2285) |
| `sheetHtml(sh)` | 2849–2862 | b | Renders the sheet: summary, table of odd rows, `<details>` with all rows (classes `sum`, `ok`/`bad`, `sh`) | esc |
| `act(action,extra)` | 2864–2872 | e,c | `send({type:'vbdlis-ln-act', action,…})`; adds `learned` for answerDialog when AUTO; throws on !ok; returns `frames[]` | send (523), AUTO, learnedDialogs (1709), friendly |
| `anyOk` | 2873 | a | Any frame ok | — |
| `readTable()` | 2874–2877 | c,e | `readThuaTable` → rows of the found frame | act |
| `readTableFull()` | 2878–2880 | c,e | `readThuaTable` → whole frame (`rows`, `hasArea`) | act |
| `readField(label)` | 2881–2884 | c,e | `readField` → value | act |
| `fillSec(section,values,plain)` | 2885–2892 | c,e | `send({type:'vbdlis-ln-fill', …})`, plain or via tplMsg; `pickFrame` | send, tplMsg, pickFrame (2316) |
| `mustFill(f)` | 2894–2898 | a | Throws if any `results[].ok` is false | — |
| `checkData(tb,thuaCan)` | 2901–2911 | a | Required: soBienNhan, nguoiNop.hoTen/diaChi, ≥1 thửa, thuaErrors | thuaErrors (2301) |
| `thuaGaps(t,tb)` | 2913–2919 | a | Missing diện tích / mục đích / địa chỉ | normArea |
| `chuGaps(p)` | 2922–2929 | a | Missing số giấy tờ / giới tính / năm sinh / địa chỉ | digitsOf |
| `quickLine(kind,v,results)` | 2931–2940 | a | One-line summary of filled fields | — |
| `updateRunBtn()` | 2942–2949 | b | `#runAll` text "■ Dừng" / "▶ Chạy cả TB", class `stop`; disables `#tbSel,#prev,#next,#scan,#dataBtn,#resetDone,#tbStage,#nextTodo` | $, root, S.running, applyRunLock |
| `applyRunLock()` | 2951–2955 | b | Disables `#content input, select, [data-fill], #dcApply, #gtAdd` while running | root |
| `runAll(fromAuto)` | 2958–7448 | a,b,c,d,e | Whole engine (see 2b) | everything |

### 2b. Locals and closures inside `runAll` (end lines are just before the next declaration)

| Name | Lines | Cat | Purpose | Key deps |
|---|---|---|---|---|
| `tb` (let) | 2961 | a | Current TB: `recvTB()` if fromAuto or `S.curBy==='auto'`, else `curTB()` | recvTB, curTB |
| `tplSig` | 2962 | a | `/^p?tpl:/` sig → template-only run | — |
| `keepPrev` | 2970 | b | Keeps the previous `#result` HTML when it has `data-act=`/`data-ldredo=` | $('#result') |
| `log,title,tail,tailOk,tailNeed,sheet,actHtml,failMsg,dlgAtFail,noFail,noRetry,recvAtStart,stage3,tbKnown,prog0` | 2977–3004 | a/b | Run state; `stage3` means old hồ sơ (do not move the recv pointer); `tbKnown` means the TB is known for sure | — |
| `show()` | 3005–3013 | b | `setResult(keepPrev + title + log lines + actHtml + sheet + tail)` | setResult (2119) |
| `step(text)` | 3014–3025 | b | Adds a log line with ⏳; returns `{l, ok, bad, skip, wait}` | show |
| `stopIf()` | 3026–3029 | b,a | Stops if the panel host is hidden/disconnected or `S.stopReq`; throws "Đã dừng theo yêu cầu" | host, S.stopReq |
| `autoDlg()` | 3032–3044 | c,e | AUTO: `answerDialog` with AUTO_DIALOGS; returns 'answered'/'unknown'/null; a taught error box → taughtErr | act, AUTO_DIALOGS, taughtErr |
| `waitDialogs(c)` | 3046–3065 | c,b | Waits while a page dialog is open (auto-answers if AUTO), needYou, up to WAIT_MAX_MS (20 min), polls every 800 ms | act('dialogState'), needYou, stopNeed |
| `qt, thua, allMode, cur, donCertain, donGuess` | 3066–3088 | a | `allMode = S.opts.thuaTN==='tatca'` | XD() |
| `unsureNote(kind)` | 3073–3086 | b | Warn line "chưa chắc chắn hồ sơ…" ('muc'/'don'), once per run | log, show |
| `setTb(x)` | 3090–3103 | a,b,d | Switch TB: `setPtr`+`saveUi`+`render` (or `viewTb` if stage3), retitle | setPtr, saveUi, render, viewTb |
| `identifyDon(known)` | 3110–3216 | c,a,b | Reads the đơn (up to 10 or 30 tries × 500 ms); resolves the TB via Mã đơn (`khPairs`, `tbPairs`, `sameSet`), else the tree (`matchTb`); `sure()` sets `donCertain` + `markStage tn`; may throw `ask` with `confirmDon` | act('donRead'), parseDon, matchTb, consume('confirmDon'), actBtn, markStage, stageOf |
| `gateTb()` | 3221–3239 | a,b | Throws `ask(unHoan)` if `S.stage.hoan`; otherwise one note line (ghiChu, gaps, dupMap) | S.stage, thuaGaps, dupMap (473), dupText (496) |
| `topNow()` | 3244 | c,e | Topmost open modal via `modalState` | act |
| `donHas(it)` | 3245–3248 | c,e | `donHas` action: is the item already in the đơn (null if đơn not on top) | act |
| `qtCtx` | 3250–3270 | a,b | Context object for external `runQuyTrinh`/`runScan` (`step`, `stopIf`, `setTitle`, `setTail`, `curTb`, `known`, `setTb`) | — |
| `closeDonBack(chained)` | 3272–3302 | c | Clicks "Đóng" of the đơn window (DON_WIN_SRC); waits ≤40×500 ms for Quy trình xử lý on top; then `runQt` unless chained | act('clickBtn'), qtModal, modalKey, runQt |
| `runDon(chained)` | 3304–3861 | c,a,b,d,e | Full Nhập đơn flow (see outline). Sub-locals: `chuList, noId, gapNote, items, skip, skippedNow, hgdIt, finish, tryAutoSave, pressDon, lastSheet` | buildValues (2172), fillSec, act(donRead/donHas/dialogState/markSave/clickMark/focusSave/clickBtn/tplCheck/highlight), send np-lib `B_addHGD`, tplChainExtras (1747), skipMap (456), setStageList (428), markStage, setMark (298), setHold (2541), saveStage, renderTop, buildSheet, sheetHtml, S.lastMsg, USER, pageWorking, slowK |
| ↳ `finish(msg,skip)` | 3439–3449 | d,b | Marks `S.done[tb|key]`, saveUi, stage lists nhap/boQua | — |
| ↳ `tryAutoSave()` | 3518–3537 | c | Checks no dialog and the chủ/thửa window on top → tplChainExtras(decide ['luu']) → `markSave{win}` → `clickMark{id}` | act |
| ↳ `pressDon(label,stage,okSay,mark)` | 3776–3808 | c,d | Clicks a đơn button, waits for `S.lastMsg[stage] > t0` (90 s, or WAIT_MAX if asked) | act('clickBtn'), setMark, autoDlg |
| `thuaTonTai(winRe)` | 3871–3896 | c | "Thửa đã tồn tại" box: tries "bỏ qua" button → Đóng/OK/Đã hiểu/Thoát (not a question) → sole "Đồng ý"; then closes the thửa window. Returns null / `{text,stuck,hoi}` / `{text,btn,closed,how}` | THUA_EXISTS (2508), THUA_DONG_Y (2517), act(answerDialog/closeTop) |
| `tonHoan(tbx,tk,pendKey,c,winRe,text)` | 3900–3948 | c,d,b | Question variant: markStage hoan (lyDo), lists tonTai+boQua, clicks "Không", closes the thửa window, `S.cvLeave`, setEvt; throws `hoanSkip` | markStage, setStageList, stageChain, act |
| `bdGuard(tbx,tk,pendKey,c)` | 3951–3996 | c,d,b | BD_WIN open → `bdRead` GCN rows → hoan lyDo, lists bienDong+boQua, closes BD_WIN and the thửa window, throws `hoanSkip` | BD_WIN (2512), THUA_ANY_WIN (2513), act('bdRead') |
| `dlgNow(rules,noLearn)` | 3998–4010 | c,e,b | `answerDialog` with rules (AUTO only; `[]` otherwise); logs; returns `{answered,learned,title,text}` / `{answered:false,…}` / null | act |
| `alive()` | 4011–4014 | a | stopIf + true (callback for external waits) | — |
| `dossierTb(sure)` | 4017–4044 | c,a | `dossierSo()` → `tbOfSo` must give exactly 1 TB; checks "Người nộp hồ sơ" matches; sets tbKnown | dossierSo (11638), noteQtSo, tbOfSo (11661), readField, listDiag |
| `pending(s,k)` | 4046 | a | `s.fwd.k===k` within 30 min | — |
| `redoBtn(k)`, `redoTra()`, `traBtns()`, `ldDoneBtn()` | 4047–4051 | b | actBtn HTML: clearFwd / markTra / markLd | actBtn (509) |
| `runHoso(sure)` | 4053–4075 | c,d | Hồ sơ screen → TB → skip if tra / openQt / goNext if ldRecent | dossierTb, traPhase, ldRecent, markStage |
| `openQt(wantSo)` | 4077–4153 | c,d | bdGuard; no other modal/dialog; click `btnXuLyHoSo()`; 60×400 ms waiting for Quy trình or dialog; LD_MOVED → ld 'suy'; TRA_DONE → tra 'suy'; toastBad → `e.chonHoSo` | btnXuLyHoSo (11127), clickPage, qtModal, qtRows, toastsSince/toastBad, dlgNow, LD_MOVED, TRA_DONE, soKey |
| `runQt()` | 4155–4164 | c | `qtSettled`; filter text must be empty; v tn/cv → runForward, kq → runKq, tra → runTra | qtSettled (11218), qtFilterText |
| `tickQt(r0)` | 4166–4190 | c | Re-reads the row, clicks `r.chk`, 25×300 ms waiting for checked; FWD_DIALOGS; toastBad → ask | qtRows, dlgNow, toastsSince |
| `qtLeave(x,why)` | 4194–4211 | c,d | AUTO only: close Quy trình, `S.sweepSeen[tb]={snap,at,wait:1,why:'scan'|'iso'}`, go to list | act('closeTop'), saveSweepSeen, goAndWait, navXuLyCongViec, listUrlLink |
| `runKq(q)` | 4213–4286 | c,d | 5-task Quy trình; setMark kq; loadScanQ/scanReady; external `runQuyTrinh('quytrinh',qtCtx)`; `runIso` if isoAuto; else hints; → runForward | qtKindOf ('pl','lk','iso','nhap','tra'), loadScanQ, scanReady, runQuyTrinh (11031), isoAuto |
| `runIso(q)` | 4290–4417 | c,d | Kết ISO: `S.opts.thuThucThi` → highlight + setHold tt; else click iso.link (`S.isoClickAt`), wait for isoModal ≤50×400 ms, tplChainExtras(['thuc hien']), click "Thực hiện" (setFwd 'iso' before), loop: toastBad / ISO_DONE_DIALOGS / LK3_DIALOGS once / ISO_DIALOGS (≤15 s) / taught; 60 s limit; `tickTask` | isoModal (11266), setFwd (307), pageDialog, USER.at, toastOk, tickTask (10677) |
| `FWD` | 4419–4423 | a | `{tn:{k:'cv',who:'chuyên viên',acc:ctCV}, cv:{k:'ld',…ctLD}, kq:{k:'trk',…ctCV}}` | S.opts |
| `STEP_OF` | 4424 | a | `{cv:/chuyen vien/, ld:/lanh dao/, trk:/tra ket qua/}` | — |
| `WHO_OF` | 4425 | a | Labels | — |
| `accOf(k)` / `noAccMsg(k)` | 4426–4428 | a | Account from S.opts.ctLD/ctCV; message pointing to tab Biên nhận | S.opts |
| `checkMe(k,acc)` | 4430–4434 | c | `loginName()` must equal the ctCV account (not checked for ld) | loginName (12563), accNorm |
| `runForward(q)` | 4436–4560 | c,d | dossierTb; donGuess guard; pending/stage guards; markStage tn/cv/kq/ld; (cv) open "Nhập đăng ký" → identifyDon(true) → gateTb → runDon(true); non-AUTO: ringScan highlight 60 s; AUTO: tickQt all, click "Chuyển tiếp", wait 60×400 ms for chooserModal → runChooser | chooserModal (11234), ringScan, clickPage, USER.at |
| `waitThucThi(m,t0)` | 4563–4583 | c | After Thực thi: `{ok,sure,say}` or `{ok:false,kind:'err'|'dlg'|'user'|'slow',why}`; 60 s × slowK | toastsSince, dlgNow(FWD_DIALOGS), USER.at |
| `runChooser(k0,byTpl)` | 4586–4689 | c,d,b | Step text must match `STEP_OF[k]` + "(tiep theo)", not "tra ve" / "(truoc)"; dossierTb; pending guard; account; pre-marked-row guard; tplChainExtras(['thuc thi']); `pickAccount`; `waitGoBtn`; manual/thuThucThi → ringFor + setHold tt; else setFwd → `chooserFinalClick` → waitThucThi → markStage → verifyLd/goNext/reopenAfterFwd | chooserSettled (11400), markedRows, pickAccount (11415), waitGoBtn, chooserFinalClick (11598), ringFor |
| `reopenAfterFwd()` | 4692–4789 | c | ≤45 s × slowK: wait for modals to close (3 ghost passes), list page → exactRows / `searchList` (4.5 s between tries) → openFromList; hồ sơ screen → openQt; diag at 12 s | listDiag, modalDiag, listLoading, listDataRows, rowSo, exactRows, sbnSearch, searchList (12000), S.listRun |
| `pickListRow(x,row0)` | 4796–4869 | c | Scroll the row into view, wait 700 ms; already selected → done; else click 'plain'→'first'→'row' (3.5 s / 2.5 s × slowK), detect via row computed style or the right panel "Thông tin hồ sơ" SBN; `e.repick` on mismatch; sets `S.listPick` | labelDossierNumbers, rowSelected, clickRowCell, waitUntil, getComputedStyle |
| `openFromList(x,row)` | 4876–4909 | c,d | Wraps openFromList0; on failure in the trả phase recheck ×3 (4 s × slowK) via searchList + traGone → `xongSkip`; sets `e.listPick` | traGone (12488), roundXongEvt |
| `openFromList0(x,row)` | 4910–4944 | c | 2 tries: pickListRow → wait 1.2 s → openQt(soBienNhan); retry on `e.repick` / `e.chonHoSo` | — |
| `runGoList(x0)` | 4948–5026 | c,d | Search SBN of x0, else rotate through `sweepList()` TBs; dup → hoan/setHold; 5 s between rounds; 30 min limit; sets sweepSeen, setChainTb | searchList, roundAdd, traGone, sweepList, needsList, markStage, setHold |
| `runChk(x)` | 5032–5137 | c,d,b | Re-check a ✓ TB in the list. Found and owned by exactly this TB and not newer → revert to ◐ (unXong, sot, step-derived kq/ld/trk); else `warnKeep` (sot+chk, setEvt with `unSot` button). Not found → chk / chkN / chkTry (3 tries, 2 h) | unXong (327), rowStepText, goneWhy, CHK_MIN_MS, LDUNK_DAYS_MS, BY_TEXT, saveStage |
| ↳ `warnKeep(why,mark)` | 5052–5063 | d,b | setMark sot/chk, setEvt, `S.sweepNext=+60s` | — |
| `runBulk()` | 5139–5220 | c,d,b | `bulkRead` every list page; reconcile ◐ TBs (traGone with a synthetic "sure not found" R) and ✓ TBs (chk); setEvt summary; bulkSave | bulkRead (12808), bulkSave, roundBulk, chkAllOn, S.chkAll |
| `bulkOrWait(manual)` | 5222–5233 | a,d | Enforces BULK_GAP_MS between bulk reads | bulkLoad |
| `runSweep(manual)` | 5234–5355 | c,d | List-page logic (see outline) | sbnSearch, groupSame, sweepList, roundNext/roundReset/roundDone, chkList, listTabState, bulkOn/bulkCovered, LMt |
| `verifyLd()` | 5358–5419 | c,d | Wait for the hồ sơ screen; "gone" = no Xử lý hồ sơ + linkVeTiepNhan twice (1.2 s apart) → ld 'suy'; else re-click Xử lý hồ sơ: LD_MOVED → ld; Quy trình still cv → fwd.bad='old' + ask | linkVeTiepNhan, pageWorking |
| `runTra(q)` | 5421–5664 | c,d,b | Trả hồ sơ (see outline). Notable: `badSeen` rule (1.0.3) waits 8 s × slowK; `S.traCloseAt`; busy up to 5 min; then next TB | traModal (11262), TRA_DONE_DIALOGS, LK3_DIALOGS, TRA_DIALOGS, TAUGHT_BAD, ERR_TOAST, sweepList, nextTodo, setSweepPause, navTiepNhan, store.set |
| `goAndWait(el,what,done,alt)` | 5667–5679 | c | `goLink`; waits 15 s for `S.leaving`/href change/done(); tries alt; else navDiag + error | goLink (12106), waitUntil, navDiag |
| `recvDone()` | 5680 | c | `btnLuuHoSo() && !btnXuLyHoSo()` | — |
| `cvGoBack()` | 5684–5766 | c,d | Close chain windows of the paused TB (≤10, only those matching CV_LEAVE_WIN), answer AUTO_DIALOGS; `pageWorking` → retry in 20 s (pw<3); then navigate or `location.reload()` | openDossierTbs (1426), CV_LEAVE_WIN (14157), realDlgOpen, S.cvLeave |
| `ldPending(s)` | 5768 | a | Pending ld, not bad, <10 min | — |
| `runAfterLd()` | 5769–5779 | c,d | After a reload, hồ sơ without "Xử lý hồ sơ" → ld 'suy' → goNext | — |
| `goNext(fromView)` | 5782–5872 | c,d | Next step after an ld forward: list sweep if the round is unfinished; else next unreceived TB (`nextTodo`) via "Về trang tiếp nhận hồ sơ"; else list/check; respects `S.opts.tuSangTB` | nextTodo (2081), sweepList, chkList, setPtr, store.set, S.autoSig |
| `dlgPeek()` | 5876–5880 | c | Look at the dialog without answering | act |
| `ldBlockErr(msg)` | 5882–5888 | b,d | `S.ld.block=msg`, ldSave, renderLd, needYou | renderLd (13096), ldSave |
| `ldPre()` | 5890–5902 | c,a | Login must equal ctLD; recipient `ldRecv()` must exist and differ from the leader | loginName, ldRecv |
| `ldDoneErr`, `ldRedoBtn(key,so)` | 5904–5909 | b | Error flagged `ldDone`; button `data-ldredo` | — |
| `ldVerify(key,so,sure)` | 5914–5943 | c,d | Wait 20 s for the list; row gone / step ≠ LD_STEP → ldOk; else `ldReload()` (F5) | ldPageRows, ldFull, ldOk, ldReload, LD_STEP |
| `runLdChooser(ours,adopt)` | 5946–6048 | c,d | Leader chooser: step must include `ldBuocN()` + "(tiep theo)"; account guards; tplChainExtras; pickAccount; manual → ringFor + `S.ld.tt` + ldSet wait; AUTO → ldSet lam → chooserFinalClick → waitThucThi → ldVerify / ldReload / ldSet bo | ldBuocN, LD_BUOC_DEF, LD_MAX, ldSet |
| `runLdQt(r)` | 6050–6129 | c,d | Quy trình must be 'kd' (Ký duyệt hồ sơ); manual → highlight; AUTO → tickQt, Chuyển tiếp → runLdChooser(true) | qtSettled, tickQt |
| `ldOpenQt(r)` | 6131–6205 | c,d | Click "Xử lý hồ sơ"; taught dialogs ≤3; LD_MOVED dialog → ldOk / ldSet bo | dlgPeek, dlgNow |
| `ldOpen(r)` | 6207–6241 | c | 2× pickListRow → ldOpenQt | pickListRow |
| `runLdList()` | 6243–6272 | c,d | `ldScanPage()` → first `ldCand` → ldOpen | ldScanPage, ldCand, ldPager, ldWaitMs, S.opts.ldLoop |
| `ldRefresh()` | 6275–6294 | c,d | On the list → ldReload (F5); else go to "Xử lý công việc" | — |
| `ldNextPage()` | 6296–6329 | c,d | Click pager next; wait 15 s for rows to change; else `S.ld.pages=20` | ldPager |
| `ldGoList(afterErr)` | 6331–6342 | c | Navigate to the list | — |
| `runLeader(fromAuto)` | 6343–6445 | c,d,b | Sig dispatch (`ldc:…:adopt:`, `ldr:`, `ldp:`, `ldv:`, `ldback:`, `ldnav:`, `ldc:`, `ldq:`), modal dispatch, adoption of an open chooser (3.1.6), per-hồ-sơ error accounting (`soft` vs `loi`/`bo`, LD_MAX, retryAt) | userTTHere, CHOOSER_MODAL, setSweepPause, S.autoCool |
| (try body) dispatcher + Tiếp nhận | 6447–7311 | c,d,b,e | See outline. Tiếp nhận sub-locals: `skip, usable, errs, thieuGT, rows0, foreign, rp, qtR, qtHas, oneOnly, runList, skippedNow, added, tryAutoSaveT, v, nv, offR, …` | recepPlan (1722), RECEP_REQ (1720), sameThua (2480), thuaOk, ganGiayToTN (10193), LHS_DIALOGS, SBN_USED, normVal |
| catch | 7312–7382 | a,d,b | Error classification (see outline); NS_MAX → `S.opts.tuDong=false` + `safeSet({[kOpts()]:S.opts})` | NS_USER/NS_GLOBAL (2565–2567), nsReason (2576), safeRemove |
| finally | 7383–7447 | a,b,d | Clears flags; autoFail; `setHold(kind:'err', stop/hard/user/dlg/nav/glob/why)`; `autoKick`; restores the recv pointer; `dropScanStash`; tail hint HTML; needYou; `adoptData(S.pendingData)` | NS_STOP/NS_HARD, DEAD_MSG, autoKick (14705), ldTailHint, adoptData (7543) |

Externals referenced but defined elsewhere, with line numbers: send 523, ask 504, actBtn 509, consume 512, needYou 2061, stopNeed 2053, setEvt 2002, setResult 2119, pickFrame 2316, AUTO 2495, isoAuto 2499, isLd 12578, isNP 40, XD 47, slowK 2472, LMt 2471, sleep 2473, normVal 2474, modalKey 2485, markStage 339, setMark 298, setFwd 307, unXong 327, setHold 2541, stageOf 264, showStage 273, skipMap 456, setStageList 428, stageList 427, saveStage 246, stageChain 244, renderTop 1886, render 2092, tplChainExtras 1747, tplFill 1274, tplLogInto 1689, tplSigKey 1825, buildValues 2172, sigTb 2557, chainTbId 12202, setChainTb 12206, nextTodo 2081, whoOf 1884, fmtTime 313, runQuyTrinh 11031, runScan 10346, scanScreen 10081, USER 11464, toastsSince 13134, toastBad 13136, toastOk 13135, autoTplFor 14171, chooserTplGo 14148.

---

## 3. State and storage

### 3a. `S.*` read or written in this region

| Field | Shape | Meaning / use here |
|---|---|---|
| `S.running` | bool | Set true at the start of runAll, false in finally; drives updateRunBtn |
| `S.busy` | bool | Read: do not start if busy |
| `S.stopReq` | bool | ■ Dừng request; reset at start; checked by stopIf |
| `S.viewWant` | id/null | Cleared at start |
| `S.cvLeave` | `{tb,at,now?,pw?,box?,done?}`/null | AUTO "leave paused TB" plan; set by tonHoan/bdGuard/catch; consumed by cvGoBack |
| `S.scanQ` | array | Read: runAll can start with no TB when the scan queue is non-empty |
| `S.armed` | `{tb,stage:'tn'|'don',at,lech?}`/null | Waiting for the page's success toast to auto-mark the stage |
| `S.cur`, `S.recv`, `S.curBy` | string | TB shown / receive pointer / 'auto'; restored in finally if stage3 |
| `S.progN` | number | Step counter (written externally); compared to reset `S.nsRun` |
| `S.data` | TB[] | Data rows: `tb, soBienNhan, quyTrinh, phuongXa, ghiChu, diaChiTaiSan, nguoiNop{hoTen,diaChi,soGiayTo}, chu[{hoTen,namSinh,ngaySinh,gioiTinh,soGiayTo,diaChi,thon}], thua[{soThua,soTo,dienTich,mdsd,diaChi,…}]` |
| `S.stage[tb]` | object | Progress per TB. Keys used here: `hoan{lyDo,ask?}`, `tn,tnBy,tnClick`, `don,lech,htClick`, `cv`, `ld,ldBy`, `kq`, `trk,trkBy`, `tra`, `xong,xongBy`, `fwd{k:'cv'|'ld'|'trk'|'iso'|'tra'|'oth',at,bad?:'old'|'err'|…,tt?}`, `sot{at,khac?,lai?,dup?}`, `sotN`, `chk`, `chkN`, `chkTry`, `dsNo`, `ldUnk`, `kd`, `daDung`; lists (via setStageList) `nhap`, `boQua`, `tonTai`, `bienDong` of keys "tờ|thửa" |
| `S.done` | `{ "<tb>|<key>": true|'confirm' }` | Per-item ticks: `tb|chuN`, `tb|thuaN`, `tb|don-chuN|pending`, `tb|don-thuaN|pending`, `tb|thuaN|pending` (tiếp nhận), `tb|tnN`, `tb|bn` |
| `S.opts.*` | — | `thuaTN` ('tatca' = all parcels at Tiếp nhận), `tuLuuChu` (auto-save owner window), `enterLuu` (focus Lưu), `thuThucThi` ("Chạy thử": highlight only), `ctCV`, `ctLD` (accounts), `tuSangTB` (move to next TB), `ldBuoc` (leader step name), `ldLoop` (leader continuous), `tuDong` (🤖; set false by the NS_MAX breaker), `tocDo` (via send) |
| `S.lastMsg` | `{lt,don,tn: timestamp}` | Success toasts recorded elsewhere; pressDon / Lưu hồ sơ wait on them |
| `S.tpl` | `{[key]: template}` | Templates; `S.tpl.bienNhan` items `{on,ban,key,src}` |
| `S.isoClickAt` | ts | Kết ISO window opened by the chain (watcher skips templates) |
| `S.sweepSeen` | `{[tb]:{snap,at,wait?,why?:'scan'|'iso'}}` | Opened-TB memory; saveSweepSeen |
| `S.listRun` | bool | Searching the list (■ pauses the search) |
| `S.listPick` | `{so,at}` | Last list row picked |
| `S.sweepNext` | ts | Next sweep time |
| `S.bulkNow` | ts | ⚡ just enabled → bulk now |
| `S.chkAll` | 0/1 | 🔎 Rà ✓ mode; reset when done |
| `S.sweepRound` | `{xong[],prev[]}` | Round results for messages |
| `S.autoHold` | Map | Held TBs (skip in bulk) |
| `S.ld` | `{items:{[key]:{so,step,st:'cho'|'lam'|'loi'|'bo'|'ok',n,msg,retryAt,failAt,fwdAt,vN,wait}},cur:{key,so,at,phase:'open'|'qt'|'ct'|'ch'|'kt'},block,tt:{key,so,at},idleAt,pages,refAt}` | Leader-role state; ldSave/ldSet |
| `S.autoSig` | string | Cleared to allow a re-run of the same screen |
| `S.autoCool` | ts | Leader: cool-down after user input (15 s / 6 s) |
| `S.traCloseAt` | ts | Set elsewhere when the user closes the Trả hồ sơ window |
| `S.leaving` | ts | Page unload marker (goAndWait) |
| `S.busySince` | ts | Reset in ldNextPage |
| `S.confirmTn`, `S.confirmDon` | `{tb,at}` | One-shot confirmations (consume; 2 min) |
| `S.redoN` | `{[tb]:n}` | golist retry count |
| `S.sweepPause` | bool | Read in golist; set via setSweepPause |
| `S.goListPending` | bool | Cleared after a golist navigation |
| `S.nsRun` | n | Consecutive auto-paused TBs (breaker at NS_MAX=5) |
| `S.autoFail` (Set), `S.autoFailAt` | — | Sigs that failed (watcher will not re-run) |
| `S.stk`, `S.ldStk`, `S.runEndAt` | — | Cleared/set in finally |
| `S.pendingData` | — | Data loaded during the run, adopted in finally |
| `S.tabId` | — | Stored in tbGoList |

### 3b. `chrome.storage.local` keys (`store` = chrome.storage.local)

| Key | Lines | Value | Purpose |
|---|---|---|---|
| `tbCur`, `tbRecv`, `tbCurBy` | 5652, 5859, 6540, 7246 (+ `saveUi()` everywhere: also `tbTab`, `tbDone`) | strings | Persist the pointer before page navigation |
| `tbGoList` | set 6656; removed 6661, 7357, 7393 | `{tb, at, tabId}` | After reload, continue the list search for that TB |
| `kOpts()` = `tbOpts` / `tbOptsAn` | 7362 | S.opts | NS_MAX breaker turns `tuDong` off |
| (indirect) `tbStage`/stage store, `tbDone`, sweepSeen, bulk, ld | via markStage/setMark/saveStage/saveUi/saveSweepSeen/bulkSave/ldSave/ldSet | — | Defined outside this region |

### 3c. `sessionStorage` (page) keys

| Key | Line | Value |
|---|---|---|
| `vbdlis-ln-dien-nhanh-xlcv` | 6500 | `{at}` |
| `vbdlis-ln-dien-nhanh-recv` | 6544 | `{tb, at}` |
| `vbdlis-ln-dien-nhanh-recvrun` | 6701 | `{tb, at}` (AUTO receiving this TB; 30 min) |

---

## 4. User-facing features (UI elements in this region)

| Element | Label | What / handler |
|---|---|---|
| `#runAll` (2943) | "▶ Chạy cả TB" / "■ Dừng" (class `stop`) | Text and state set by updateRunBtn; the click handler is outside (calls `runAll()`, l.8781/8802/8867/8959) |
| `#tbSel, #prev, #next, #scan, #dataBtn, #resetDone, #tbStage, #nextTodo` (2947) | TB selector, ‹ ›, scan, Dữ liệu, reset, stage select, → next todo | Disabled while running |
| `#content input/select/[data-fill]/#dcApply/#gtAdd` (2953) | Data editors / per-field Điền buttons | Disabled while running (run lock) |
| `#result` (setResult / 2970) | Run log | Title `.sum`, lines `.ln {ok/bad/muted/warn}` with icons ⏳✓✗•⏸⚠, action row, phiếu, tail `.hint` |
| Phiếu đối chiếu (2849–2862) | "Phiếu đối chiếu (đơn trên VBDLIS ↔ dữ liệu TB)" | Summary (✓ khớp / ✗ lệch / ⚠ thiếu / • không đọc được), table `.sh` of bad/gap rows with columns Mục, Ô, Trên trang, Dữ liệu, icon; `<details>` "Xem đủ N ô" |
| `data-act="confirmDon"` (3124) | "Đúng là hồ sơ của TB X – làm tiếp" | Sets `S.confirmDon` (handler 8948); identifyDon consumes it |
| `data-act="unHoan"` (3226, 4059, 4247, 4297, 4448, 4912, 5348, 5428) | "Bỏ tạm hoãn, chạy TB X" | Handler 8949 |
| `data-act="clearFwd"` (4047, 4049; `data-k`) | "Chưa chuyển – làm lại TB X" / "Chưa trả – làm lại TB X" | Clears the fwd mark (handler 8909) |
| `data-act="markTra"` (4050, 5492) | "Đã trả – ✓ Xong TB X" | Handler 8886 |
| `data-act="markLd"` (4051) | "Đã chuyển lãnh đạo – sang TB sau" | Handler 8904 |
| `data-act="markDon"` (3814) | "Đơn TB X đã xong – làm tiếp" | Handler 8878 |
| `data-act="unSot"` (5056) | "Đã xem – bỏ cảnh báo" | In setEvt; handler 8892 |
| `data-act="confirmTn"` (6635, 6756, 6761) | "Vẫn tiếp nhận TB X" / "Chưa có – vẫn tiếp nhận TB X" | Sets `S.confirmTn` |
| `data-act="hoanDup"` + `data-ly` (6711) | "⏸ Tạm hoãn TB X" | Handler 8898 |
| `data-act="unskip"` (6712, 7076, 7430) | "Mở lại thửa đã bỏ qua" / "Mở lại để thêm" | Handler 8929 |
| `data-ldredo="<key>"` (5909) | "Chưa chuyển – làm lại hồ sơ <so>" | Handler 8856 |
| Event line `setEvt(html, warn)` | ✓ / ⏸ / ⚠ / ⚡ per-TB events | Status line outside the log |
| `needYou(text, kind)` / `stopNeed()` | Attention: beep, flashing tab title, badge "!" | Texts include "Trang đang hỏi – bạn trả lời", "Bấm Lưu – …", "Thửa đã tồn tại – bạn xem", "Đóng cửa sổ thửa", "Xem cửa sổ – …", "Kết ISO – bạn xem", "Chọn người nhận – bạn xem", "Chưa bấm Thực thi – bạn xem", "Chuyển tiếp chưa xong – bạn xem", "Trả hồ sơ – bạn kiểm tra", "Lãnh đạo – sửa cài đặt", "Bấm “X” mà trang không chuyển", "Tiện ích dừng – xem bảng điền", default "Xong – tới lượt bạn bấm Lưu" |
| `renderTop()`, `render()`, `renderLd()` | Top bar, panel, leader table | Called after stage changes |
| Tail hints (`.hint`) | Many: AUTO on/off summary (7438–7441), boQua reminder (7430), leader hint `ldTailHint()` | — |
| Page highlights | `act('highlight')` (yellow) on "Lưu thông tin đăng ký" / "Lưu hồ sơ"; `ringFor(el,60000)`, `ringScan(el,true/false)` on page checkboxes and buttons | Visual guidance on the VBDLIS page |
| Option references (UI elsewhere) | 🤖 Tự động hết, Tự Kết ISO, Chạy thử (`thuThucThi`), Tự sang TB sau, tuLuuChu, enterLuu, thuaTN, ctCV/ctLD/ctB4 ("tab Biên nhận"), "Người nhận bước 4", "Chạy liên tục" (ldLoop) on the bảng Lãnh đạo, ⚡ Soát loạt, 🔎 Rà ✓, Vai trò select | Read here and referenced in messages |

---

## 5. Message protocol (all through `send()` → `chrome.runtime.sendMessage({...msg, speed})`, l.523)

| type | Payload | Response | Purpose / line |
|---|---|---|---|
| `vbdlis-ln-act` | `{action, ...extra}` (+ `learned` for answerDialog in AUTO) | `{ok, error?, frames:[...]}` | Generic page action, routed to filler frames (2864) |
| `vbdlis-ln-fill` | `{section, values}` (plain) or the `tplMsg` result (`section` may be a template object) | `{ok, error?, frames:[{results:[{key,name,value,ok,msg,changed}], tplSkip?, dup?, late?…}]}` → pickFrame `{f, err, dup, late}` | Fill a section; for `chu`/`thua` it also clicks "Thêm". Sections: `donDK`, `chu`, `thua`, `donVi`, `quyTrinh`, `soBN`, `nguoiNop`, `bienNhan` (2887, 3480, 3498, 6879, 6892, 7103) |
| `vbdlis-ln-np-lib` | `{step:'B_addHGD', args:{loaiChu:'2', thon, diaChiHGD, hoTen, ngaySinh, namSinh, gioiTinhNam, cccd}}` | `{ok, error?, data:{skipped}, log:[]}` | Lục Nam: Thêm → Hộ gia đình + Chủ hộ (3413, 3428); timeout error matches `/het thoi gian cho/` |
| `vbdlis-ln-select2` | `{label:'Quy trình/Thủ tục'}` | — | Fallback that forces a select2 change (6805) |
| (outside) `vbdlis-ln-badge` | `{text:'!'|''}` | — | needYou/stopNeed |

`act` action names used here (extra payload → used result fields):

| action | extra | result fields used |
|---|---|---|
| `answerDialog` | `rules:[{re, btn[]|btnRe, sole?}]`, `learned?:[]` | `ok, open, title, text, btn, learned, err` |
| `dialogState` | — | `open, titles[], texts[]` |
| `modalState` | — | `open, name, frame` (via modalKey) |
| `donRead` | — | `ok, loading, maDon, chu[{text}], thua[{text,level}]` |
| `donHas` | `kind, values` | `ok, has` |
| `clickBtn` | `texts[], inModal?, win?` | `ok, why, none` |
| `closeTop` | `win` (regex source) | `ok, btn` |
| `markSave` | `win:'chu'|'thua'` | `ok, id, why` |
| `clickMark` | `id` | `ok` |
| `focusSave` | `{}` | `ok` |
| `highlight` | `texts[], inModal?` | `ok` |
| `bdRead` | — | `ok, rows[{soPhatHanh,soVaoSo,ngayVaoSo}]` |
| `readThuaTable` | — | `found, rows[{soThua,soTo,dienTich}], hasArea` |
| `readField` | `label` | `ok, value` |
| `readSel` | `label, want, exact` | `ok, value, same` |
| `qtRows` | — | `ok` |
| `hasCellText` | `text` | `ok` |
| `selectHasOption` | `label, text` | `ok` |
| `tplCheck` | the tplMsg result | `ok, skip[]` |

Custom DOM events: none in this region. Direct page DOM work is done in the content script itself through helpers defined elsewhere (`clickPage`, `qtModal`, `chooserModal`, list helpers, `goLink`, `location.reload`).

`fromAuto` signature prefixes handled: `tpl:`/`ptpl:`, `resume:<tb>`, `sweep:`, `cvback:`, `golist:<tb>`, `xlcv:`, `cvnav:`, `recv:<tb>`, `ldx:<tb>`, `tn:` (only this one may start Tiếp nhận), `cho:` (chooser), and the leader sigs `ldr:`, `ldp:`, `ldv:<key>`, `ldback:`, `ldnav:`, `ldc:<key>[:adopt:]`, `ldq:`.

---

## 6. VBDLIS page knowledge (preserve verbatim)

### Regexes and parsing
- 2674 `TONE_MARKS = /[̣̀́̃̉]/g`
- 2684 `CHU_GROUP = /^[^\p{L}]*(?:cá nhân|hộ gia đình|vợ chồng|tổ chức|cộng đồng(?: dân cư)?|nhóm người|người sử dụng)[^:\n]*?-\s*\d+\s*_?\s*:\s*/iu`
- 2685 `THUA_GROUP = /^[^\p{L}\d]*(?:thửa đất|tài sản|nhà|căn hộ|công trình)(?:\s+lịch sử)?\s*-\s*\d+\s*_?\s*:?\s*/iu`
- 2693 Ông/Bà unset: `/^[^\p{L}]*(?:ông|bà)\s*\/\s*(?:ông|bà)\s*:\s*/iu`; 2694 title `/^[^\p{L}]*(ông|bà|anh|chị|cô|bác)\s*:\s*/iu`
- 2695 `/năm sinh\s*:?\s*(\d{4})/i`; 2696 `/năm sinh\s*:/i`
- 2700 `ID_LABEL = /số\s*(?:cccd|cmnd|cc|căn cước(?:\s+công dân)?|giấy tờ(?:\s+tùy thân)?|định danh(?:\s+cá nhân)?|hộ chiếu)\s*:/i`; 2702 same with `:?\s*(\d{9,12})(?!\d)`; 2703 fallback `/(?:^|\D)(\d{12}|\d{9})(?!\d)/`
- 2704 `/địa chỉ\s*:\s*(.*?)(?:\s+-\s+số\s|$)/i`
- 2725 purpose line `/^([A-ZĐ]{2,5}(?:\s*[+,]\s*[A-ZĐ]{2,5})*)\s*:\s*-?\s*(.*)$/` (child if `level` is greater or `/số thứ tự|diện tích|thời hạn/i`)
- 2727 `/diện tích\s*:?\s*([\d.,]+)/i`; 2728 `/thời hạn[^:]*:\s*(.+?)(?:\s+-\s+|$)/i`
- 2732 parcel `/^(?:thửa(?:\s+đất)?(?:\s+số)?\s*)?([0-9A-Za-z/.-]+)\s*\(\s*([0-9A-Za-z/.-]+)\s*\)\s*(?:-|$)/i` (format "số thửa (số tờ)")
- 2823 comparable term `/^(\d+\s*năm|lâu dài)$/i`
- 3408 ngày sinh `/^\d{2}\/\d{2}\/\d{4}$/`
- 3417 np-lib timeout `/het thoi gian cho/`
- 3883 question box `/\?|co muon|co chac|ban muon|that su muon|hay khong|xac nhan/`; 3878 exclude `/giay to tuy than/`
- 3885 skip button `btnRe: '(^| )bo qua( |$)'`; 3886 notice buttons `['Đóng','OK','Đã hiểu','Thoát']`; 3888 sole `['Đồng ý']` with THUA_DONG_Y; 3925 tonHoan button `['Không']`
- 3904 parcel in dialog text `/th[ửu]a(?: đất)?\s*([0-9A-Za-z]+)\s*\(\s*([0-9A-Za-z]+)\s*\)/i`; 3907 `/lich su/`
- 4111, 6171 `e.chonHoSo = /chon ho so|chua chon/`
- 4129, 4136, 5391 answer `{ re: '.', btn: ['Đóng', 'OK'] }`
- 4198, 5452 `closeTop { win: '^quy trinh xu ly' }`; Quy trình top `/^quy trinh xu ly\b/` (3290, 4197, 4534, 6102, 6393, 6575)
- 4305/4307 iso hold `btn: '^(thuc hien|dong y)$'`; 4657 `'^thuc thi$'`
- 4379, 5566 success `/thanh cong/` and not `/(khong|chua) thanh cong/`
- 4405 tick result `/da tich|duoc tich/`
- 4594, 5963 chooser step `/\(tiep theo\)/` and not `/tra ve|\(truoc\)/`; `STEP_OF` 4424
- 5071 list row date `/tiep nhan:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/`; 5087 step number `/^\s*(\d)\s*\./`; 5088 `/hoan tat ho so/`; 5089 `/tra ket qua/`
- 5170 SBN prefix rule: list keys longer than 13 chars that are a prefix of the TB's key count as found
- 6184 question `/\?|co muon|co chac|xac nhan|ban co/`; 6187 not-yours `/khong (phai|thuoc|co quyen|con quyen)/` and not `/da (duoc )?chuyen|nguoi khac|da duoc xu ly/`
- 6410, 6423 user-busy `/ban vua bam|ban dang (thao tac|bam|go)/`
- 6585 stray windows `/^(ket iso|tra ho so)\b/`
- 7409 `/ma trang khong chuyen/`
- 4725 diagnostic odd chars `/[^\x20-\x7EÀ-ɏḀ-ỿ\s]/gu`
- 7232 SBN_USED box: the dialog digits contain the TB's SBN digits (≥8) → treat as already received
- External regex constants used (defined in region 1): `THUA_EXISTS /da ton tai|da co trong (he thong|co so du lieu|csdl)/` (2508), `THUA_DONG_Y` (2517), `DON_MODAL /^nhap don dang ky\b/` (2483), `CHU_MODAL` (2484), `THUA_MODAL` (2481), `THUA_ADD /^them( moi)? thua dat\b/` (2482), `BD_WIN /^chon giay chung nhan\b.*bien dong/` (2512), `THUA_ANY_WIN` (2513), `LD_MOVED` (2505), `TRA_DONE /da (duoc )?tra (ho so|ket qua)/` (2506), `SBN_USED /da (duoc )?su dung cho ho so khac/` (2624), `DON_WIN_SRC '^nhap don dang ky\\b'` (2619), `CHOOSER_MODAL /^chon nguoi xu ly\b/` (11233), `LD_STEP /lanh dao/` (12582), `CV_LEAVE_WIN` (14157), dialog rule sets `AUTO_DIALOGS, LK3_DIALOGS, LHS_DIALOGS, TRA_DIALOGS, TRA_DONE_DIALOGS, ISO_DIALOGS, ISO_DONE_DIALOGS` (2612–2651), `TAUGHT_BAD` (2573), `ERR_TOAST` (13132), `NS_*` (2565–2574).

### Button and label texts clicked or read
"Đóng" (đơn window, 3278); "Lưu thông tin đăng ký" → toast "Cập nhật đơn đăng ký thành công" (S.lastMsg.lt); "Hoàn tất" → "Lưu đơn đăng ký thành công" (S.lastMsg.don, mark `htClick`); "Lưu hồ sơ" → "Lưu hồ sơ thành công" (S.lastMsg.tn, mark `tnClick`); "Xử lý hồ sơ"; "Xử lý tác vụ" (row link) for "Nhập đăng ký", "Kết ISO", "Trả hồ sơ"; "Thực hiện" (`btnText==='thuc hien'`, 4334/5502); "Chuyển tiếp" (`'chuyen tiep'`); "Thực thi"; "Về trang tiếp nhận hồ sơ"; "Xử lý công việc"; "Tiếp nhận hồ sơ"; checkbox "Đã xử lý"; Quy trình filter box "Nhập tên tác vụ cần tìm…"; fields "Số biên nhận", "Người nộp hồ sơ", "Số giấy tờ", "Địa chỉ", "Địa chỉ tài sản", "Phường/Xã" / "Phường/Xã/Thị trấn", "Quy trình/Thủ tục"; right panel "Thông tin hồ sơ"; page element `document.getElementById('tbGiayToDinhKem')` (7199, Giấy tờ đính kèm table on Tiếp nhận); Hộ gia đình default address `` `TDP ${thon}, phường Lục Nam, thành phố Bắc Ninh` `` (3406); np-lib `loaiChu:'2'`.

Quy trình variants (`qtVariant`/`q.v`): `tn`, `cv`, `kq` (5 tasks), `tra`, `kd` (Ký duyệt hồ sơ). Task kinds (`qtKindOf`): `pl` (Cập nhật dữ liệu pháp lý), `lk` (Lưu kho), `iso`, `nhap`, `tra`.

### Timings, timeouts, retries
- identifyDon read: 10 tries (30 when known) × 500 ms; extra waiting only while `loading`.
- waitDialogs poll 800 ms, max `WAIT_MAX_MS` = 20 min.
- closeDonBack: Quy trình visible within 40 × 500 ms.
- After Điều kiện cấp giấy changed: 800 ms. After Phường/Xã changed: 1500 ms.
- Hộ gia đình timeout retry: wait ≤30 × 1 s for a dialog, then 1.5 s, re-run B_addHGD once; then 800 ms.
- Thêm window late: ≤30 × 1 s, then re-fill (do not click Thêm twice).
- Auto-save delay 600 ms before Lưu. Item save wait loop 1 s. "Stuck" after 8 s × slowK since the last page activity. AUTO give-up after 30 s × slowK. Max 20 min. Retry auto-save up to 3 times when a dialog intervened. User idle ≥2 s required (`USER.at`).
- Item in đơn check: 16 × 500 ms. Table check (Tiếp nhận): 16 × 500 ms. Post-close dialog check: 5 × 500 ms.
- pressDon: 90 s (WAIT_MAX if asked), poll 500 ms; 1.5 s after Hoàn tất.
- autoDlg/dlgNow: 900 ms after answering. thuaTonTai: 1.2 s, then closeTop 900 ms. tonHoan: wait for the dialog to close 10 × 500 ms.
- openQt / ldOpenQt: 60 × 400 ms. tickQt: 25 × 300 ms. qt/chooser/iso/tra modal open: 50–60 × 400 ms.
- Kết ISO: confirm dialog accepted only within 15 s × slowK; closed-window settle 2 s; limit 60 s × slowK.
- waitThucThi: 60 s × slowK; settle 2 s.
- reopenAfterFwd: 45 s × slowK; diag after 12 s; search retry 4.5 s; ghost modal 3 passes.
- pickListRow: 700 ms after scroll; per-click wait 3.5 s (plain) / 2.5 s × slowK; then 1.2 s before Xử lý hồ sơ; 2 attempts, 1 s apart.
- openFromList trả recheck: 3 × 4 s × slowK.
- runGoList: 5 s between rounds (10 × 500 ms), 30 min limit.
- runChk: next sweep `LMt(5000,2500)`; warn delay 60 s; chkTry 2 h; 3 tries; `CHK_MIN_MS` (15 min); `LDUNK_DAYS_MS`.
- Bulk: `BULK_GAP_MS` (≥1 min); sweepNext +1.5 s / +3 s.
- verifyLd: 40 × 500 ms; gone checked twice 1.2 s apart.
- Trả hồ sơ: badSeen wait 8 s × slowK; done when not busy ≥2 s; limit 60 s, or 5 min if "Đang xử lý…"; then 1.5 s → next.
- goAndWait: 15 s per link (link plus alt URL).
- cvGoBack: pageWorking retry up to 3 (20 s apart, set by the watcher); ≤10 windows; 1.2 s between closes; qtModal reappear 6 s; reload after 1.2 s.
- Pending windows: `pending()` 30 min; ldPending 10 min; leader `fwdAt` 10 min; `S.ld.cur` stale after 10 min.
- ldVerify 20 s × slowK + 1.5 s; ldNextPage 15 s × slowK; leader cool-down after user input `LMt(15000,6000)`.
- Chooser / Chuyển tiếp: user idle ≥2 s; Kết ISO / Trả: user idle ≥2 s, checked immediately before the click with no await in between (`chooserFinalClick`, 4339, 5513).
- SBN_USED: reload after 1.5 s. Lưu hồ sơ: 1.5 s, then wait for Xử lý hồ sơ 50 × 400 ms.
- 5a Ô theo mẫu, 5b re-read after 1200 ms.
- Breaker: `NS_MAX` = 5 consecutive auto-paused TBs → 🤖 off.
- Leader: `LD_MAX` failures → st 'bo'; retry after `ldWaitMs()`.

---

## 7. Blocking dialogs

None. There are no `confirm()`, `prompt()` or `alert()` calls in 2655–7449 (grep verified). Questions to the user go through `throw ask(msg, buttonHtml)`, which renders `data-act` buttons in `#result`, plus `needYou()`.

---

## 8. Rules from the user (decisions recorded in comments)

| Line | Rule |
|---|---|
| 3071, 3080–3081, 3140, 3516, 3748 | 24/11: 🤖 saves (chủ/thửa, Lưu thông tin ĐK, Hoàn tất) even when not sure the hồ sơ is this TB's ("lưu hết cho tôi không cần phải dừng lại"), and logs a ⚠ line once per kind. |
| 3180 | When Mã đơn is unreadable and the tree is empty, follow the selected TB and do not stop to ask ("theo ý bạn"). |
| 3219–3220 | Notes, missing data and duplicate parcels only produce a reminder line; do not stop for "Đã xem" (run continuously). |
| 3510 | "nhập chủ tự động": auto-click Lưu on the owner window when every field matches. |
| 3750 | When TB data has gaps that the user filled by hand, still save: Lưu thông tin, Hoàn tất, Đóng. |
| 3832 | 23/11: extra buttons ticked in the đơn template are clicked before "Lưu thông tin đăng ký". |
| 3865–3868 | 23/11: on "thửa đã tồn tại", answer and close the parcel window without saving, then skip it. Answer "bỏ qua"; on a one-button notice "Đồng ý" is fine ("chỗ đất là đồng ý chứ không phải là bỏ qua"). |
| 3897–3899 | 29/11 (3.1.14): a jconfirm "Xác nhận tồn tại thửa … trong lịch sử … có thật sự muốn" → press **Không**, pause the TB, skip the parcel, never press Đồng ý. |
| 4079–4081 | 1.0.3, 04/12 TB 945: the "Chọn giấy chứng nhận thực hiện biến động" window → pause the TB, press Đóng (not Chọn). It does not reappear when reopened. |
| 4191–4193 | 24/11: hồ sơ waiting only on the user (Kết ISO with Tự Kết ISO off, no scan file) → close Quy trình, reopen it 10 min later, do another TB. |
| 4287 | 23/11: "Tự Kết ISO" option → automatic Kết ISO: Thực hiện → Đồng ý, once. |
| 4328, 4618, 5496 | 23/11: template extras ticked in the Kết ISO / chooser / Trả hồ sơ windows run before the decision button. |
| 4361, 5549 | 24/11: the "liên kết 3 khối" warning → Đồng ý once and continue. |
| 4741, 4691 | After forwarding, land on the list, then click the hồ sơ row, then press "Xử lý hồ sơ". |
| 4790 | 22/11: on Danh sách hồ sơ thụ lý search one pending TB at a time by SBN; no result → next TB 5 s later. |
| 4945–4947 | 22/11 and 23/11: ▶ on a received TB → search the list; "nếu không tìm thấy kết quả thì đổi số biên nhận khác"; up to 30 min. |
| 5027 | 24/11: after a round of ◐ TBs, re-check ✓ TBs for leftover hồ sơ. |
| 5236 | 25/11: turning ⚡ Soát loạt on → bulk sweep immediately. |
| 5420 | Trả hồ sơ: Xử lý tác vụ → Thực hiện → Đồng ý. |
| 5530–5533 | 1.0.3, 04/12 TB 942/943/946/947: an error toast after Thực hiện but the window closes → treat as returned; only a real error if the window stays open 8 s after the toast. |
| 5607–5608 | 23/11: "khi bấm thực hiện thì TB ý phải là trạng thái đã xong": window closed with no error → ✓ Xong. |
| 5627 | 22/11: after Trả hồ sơ continue with other TBs (list first, then unreceived TBs). |
| 5681 | 24/11: a paused TB → close its chain windows (no save) and go do another TB. |
| 5795–5796 | 1.0.3, 04/12 TB 942: "Tự sang TB sau" off only stops receiving new TBs; 🤖 still goes to "Xử lý công việc" for ◐ TBs. |
| 5798 | 24/11: finish all ◐ TBs before receiving new TBs. |
| 5874 | 23/11: Lãnh đạo role (as in 0.9.3): ký duyệt → forward to bước 4. |
| 5911 | 24/11: "Bỏ tìm, chỉ F5": after the leader's Thực thi, verify by reloading the list, not by searching. |
| 6273 | 24/11: leader refresh = page reload (F5), not 🔍. |
| 6375–6376 | 3.1.6: 🤖 adopts an open chooser window of its own hồ sơ (no highlight-and-wait). |
| 3.1.6 at 5449 | Both tasks ticked → close Quy trình and go back to the list. |
| 6571 | 24/11: 🤖 continues the remaining steps in an open chooser window. |
| 6623–6625 | 22/11: ▶ on a "◐ Đã tiếp nhận" TB → do not receive again; go to Xử lý công việc and search; "Vẫn tiếp nhận" overrides. |
| 6822–6824 | Tiếp nhận only needs 1 thửa by default; all parcels are entered in Nhập đơn. |
| 7197 | 04/12: Giấy tờ đính kèm: add "Đơn đăng ký" + "Thông báo xác nhận kết quả đăng ký" rows with the DDK/TBXN files from the queue (files stay queued). |
| 7228 | Lưu hồ sơ confirm box "XÁC NHẬN THÊM MỚI HỒ SƠ" → Đồng ý. |
| 7230–7231 | 23/11: "Số biên nhận … đã được sử dụng cho hồ sơ khác" with this TB's SBN → mark ◐, Đồng ý, reload, go to the next TB. |
| 7319, 7325, 7333–7334 | 24/11: an auto-run stuck on a known TB → pause the TB, no beep, do another TB after 20 s ("không được có thời gian chờ chết"); confirmation-needed errors are paused too, with buttons kept. |
| 7337–7338 | 1.0.3: a list-row click failure → hold and retry after 45 s, pause only after 2 failures. |
| 4881–4882 | 1.0.3, 04/12 TB 944/946: same rule for list clicks while the list refreshes. |
| 4872–4875 | 3.1.12, 27/11 TB 530: trả phase plus a failed row click → recheck the list; gone → ✓ instead of pausing. |
| 3414–3416 | 1.0.3, 04/12 TB 947: slow CCCD lookup → wait ≤30 s for the dialog, answer it, retry B_addHGD once. |

---

## 9. Coupling hot spots (automation ↔ panel DOM / UI)

- 2943–2954 `updateRunBtn`/`applyRunLock` toggle panel controls directly; called from runAll start (2976) and finally (7425).
- 2970 automation reads `$('#result').innerHTML` to decide whether to keep previous buttons (`data-act=` / `data-ldredo=`).
- 3005–3013 `show()` → `setResult()` rewrites `#result` on every step (each `step().ok/bad/...` re-renders all HTML).
- 3027 `stopIf` reads `host.isConnected` / `host.style.display==='none'`: hiding the panel stops the engine. This must become a message/flag in the rewrite.
- 3097–3099, 5654, 6542 `setPtr`/`saveUi`/`render()` called from inside automation (TB switching re-renders the panel).
- 3100, 4965, 5036, 5301, 6697 `viewTb()` (reads `root.activeElement` to avoid clobbering typing, l.214).
- 3124, 3226, 4047–4051, 5056, 5909, 6635, 6711–6712, 7076, 7430 automation builds button HTML (`actBtn`, `ldRedoBtn`) embedded in error objects (`e.actHtml`); answers come back via `S.confirmTn`/`S.confirmDon` from panel click handlers (`consume`).
- 3729 `renderTop()`; 5885 `renderLd()`; 7426 `render()`.
- 2849–2862 `sheetHtml` (HTML string) stored in the local `sheet` and mixed into the log.
- needYou/stopNeed (beep, tab-title flash, badge) are invoked from automation everywhere (about 40 sites).
- setEvt (status line HTML with `<b>` and buttons) is invoked from automation (3846, 3944, 3992, 4683, 5056, 5111, 5211, 5374, 5394, 5621, 5777, 7373).
- `tailOk`/`tail` hint HTML strings are composed in the engine (3294, 3770, 3858, 4271, 4278, 4408, 4510, 4658, 5060, 5625, 5833, 5852, 5869, 5921, 6012, 6085, 6254, 6285, 6511, 7252, 7311, 7432–7441). They mention panel UI ("tab Biên nhận", "tab Trường", "bảng Lãnh đạo", "☰ Tiến độ").
- 7361–7362 engine flips `S.opts.tuDong=false` and persists options (settings owned by the UI).
- 7446 `adoptData(S.pendingData)` (panel data adoption) in the engine's finally.
- 7415 `autoKick()` (watcher) in finally; tight coupling with the auto watcher outside the region.
- `S.opts` is read directly throughout (thuThucThi, ctCV/ctLD, tuSangTB, thuaTN, tuLuuChu, enterLuu, ldBuoc, ldLoop).
- Page highlights (`ringFor`, `ringScan`, `act('highlight')`) are UI on the VBDLIS page, mixed into the flow.
- `document.getElementById('tbGiayToDinhKem')` (7199) reads the page document from the panel script; `location.reload()` (5757, 7258) and `sessionStorage` writes (6500, 6544, 6701) happen in the engine.
