# panel.js map, part 4: lines 10063–12572

File: `/Users/stephhoang/Documents/jobs/cdsbn/Bo-cong-cu-Luc-Nam/vbdlis-dien-nhanh-luc-nam-1.0.3/panel.js` (v1.0.3)

Category key: **a** pure logic/data · **b** panel-UI · **c** VBDLIS page DOM automation/reading · **d** storage · **e** messaging to the service worker.
Many functions mix categories; the main one is listed first.

How the region is laid out:
- 10063–10650: the "Lưu kho hồ sơ quét" windows, the attachment upload on the Tiếp nhận screen, and `runScan`.
- 10651–10876: generic page-dialog helpers, plus the hold (⏸) handlers for two errors: "Không thể cập nhật dữ liệu pháp lý" and "chưa được ký số".
- 10877–11072: the task "Cập nhật dữ liệu pháp lý" (`runTask2`) and `runQuyTrinh`.
- 11073–11692: the "Chuyển tiếp" section. It holds only **helpers**: modal detection, the Quy trình reader, account chooser/picker, user-action tracking and dossier-number readers. The forwarding flow itself, `runForward`, is at **4436, outside this region**. Its callers of these helpers are `pickAccount` (4631, 5989), `waitGoBtn` (4641, 5999) and `chooserFinalClick` (4666, 6022).
- 11693–12377: Danh sách hồ sơ thụ lý: list-page detection, `searchList`, navigation links, sweep (◐ re-check) bookkeeping, `traGone`, and the lượt kiểm ✓ list.
- 12378–12572: ⚡ Soát hàng loạt bookkeeping only. **`bulkRead` is at 12808 and `runBulk` at 5139, both outside this region.** The section ends with `loginName`. The "Vai trò Lãnh đạo" consts start at 12572.

---

## 1. Function / const inventory

### 1.1 Lưu kho hồ sơ quét windows (10063–10174)
| name | lines | cat | purpose | key deps |
|---|---|---|---|---|
| `qtTaskLink(code,name)` | 10065–10075 | c | Finds the "Xử lý tác vụ" link of a task in Quy trình. It tries `data-actioncode` first, then a `tr` whose cell text equals the name. | visIn, shownEl, norm, HOST_ID |
| `qtTaskCheck(code)` | 10076 | c | The "Đã xử lý" checkbox of a task, found by `data-actioncode`. | visIn |
| `luuKhoPlus()` | 10078 | c | The visible "+" button `#btnAddHoSoQuet` of the Lưu kho window. | shownEl |
| `scanScreen()` | 10081–10088 | c | Classifies the current window as `'tthsq'`, `'hsq'`, `'luukho'`, `'cndlpl'`, `'quytrinh'` or `''`. | visIn, luuKhoPlus, qtTaskLink |
| `luuKhoInfo(hidden)` | 10091–10124 | c+a | Reads the Lưu kho window: Mã đơn, the parcels on the tree, existing scan records and their kinds, and whether loading has finished. | idNorm, khPairs, scanKindOf, uniq |
| `luuKhoSig(info)` | 10125 | a | Signature string of a loaded Lưu kho window. | — |
| `luuKhoSettled(ms,alive,oldSig)` | 10128–10140 | c | Polls every 500 ms until two equal signatures are read. The old signature is accepted only after 3 s. | luuKhoInfo, sleep |
| `dosPairs(info)` | 10142 | a | Parcel pairs of the dossier: maPairs, falling back to treePairs. | — |
| `setNative(el,v)` | 10143–10148 | c | Sets the value through the native setter, then fires input and change. | — |
| `fillTthsq(kind)` | 10150–10169 | c | Fills the "Thông tin hồ sơ quét" window: Loại giấy tờ select, then moTa and tenGiayTo set to the kind label. Returns an error string, or '' on success. | SCAN_KIND, visIn, setNative |
| `tthsqSave()` | 10170–10174 | c | The `#btnLuuHoSoQuet` button inside the tthsq modal. | visIn |

### 1.2 Attachments on the Tiếp nhận screen and single-row upload (10175–10340)
| name | lines | cat | purpose | key deps |
|---|---|---|---|---|
| `tnGtRows()` | 10178–10192 | c | Rows of `#tbGiayToDinhKem`: `{tr, kind, input[type=file], uploaded()}`. | scanKindOf |
| `ganGiayToTN(tb,c,stopIf)` | 10193–10274 | c+d(read scan queue)+b(c.wait) | Adds the Đơn and TBXN rows, then uploads both files in parallel. A row that is not done after 60 s is retried singly (up to 120 s each). Returns `{text, thieu}`. Called from 7202. | loadScanQ, scanPick, tbPairs, scanFileOf, waitUntil, kySoDlg, clickPage |
| `uploadScanRow(row,file,c,stopIf)` | 10277–10340 | c+b+e(indirect) | Creates a hidden stash `<input type=file data-vbdlis-ln-for=key>` in the panel shadow root (`pn`). It then clicks the row's "Tải lên", and page-setter.js swaps in the file. Waits 5 s; under 🤖 clicks once more and waits 8 s×slowK; otherwise rings the button and waits for the user up to WAIT_MAX_MS. It then waits up to 120 s for the upload to finish. | scanRows, clickPage, ringScan, needYou, stopNeed, kySoDlg, AUTO, slowK, pn, root |

### 1.3 runScan (10342–10650)
| name | lines | cat | purpose | key deps |
|---|---|---|---|---|
| `runScan(scr0,ctx)` | 10346–10650 | c+d+b | The full "Lưu kho hồ sơ quét" task flow (see §2.1). Called by `runQuyTrinh` and by runAll at 6605. | many, listed below |
| ↳ `kySoBox(d,kind0)` (inner) | 10412–10432 | c+d | Handles the "chưa ký số" dialog. When the TB is certain and the dialog is a pure notice, calls `kySoHoan` and drops the queued file; otherwise throws `ask`. | plSole, kySoHoan, unqueueScan, needYou |
| ↳ `closeAndTick(box)` (inner) | 10444–10449 | c | Clicks "Đóng" in the Lưu kho window, then `tickTask('LuuKhoHoSoQuet')`. Needs `optOn('tuQT')`. | tickTask |
| ↳ `rowsNow`, `kindDone(k)` (inner) | 10451–10455 | c | Scan file rows; whether every row of a kind is uploaded. | scanRows |

### 1.4 Page dialogs, tickTask, pháp lý / ký số holds (10651–10876)
| name | lines | cat | purpose | key deps |
|---|---|---|---|---|
| `pageDialog()` | 10652–10660 | c | The last visible jconfirm, bootbox or swal2 box: `{box,title,text,buttons}`. | shownEl |
| `dlgBody(pd)` | 10662–10666 | c+a | Normalised body text of a dialog. | norm |
| `dlgShow(pd)` | 10668–10673 | c+a | "Title: body", sliced to 120 chars, for display. | — |
| `dlgIsErr(pd)` | 10675 | a | True when the dialog text matches `ERR_TOAST` (defined at 13132). | ERR_TOAST |
| `tickTask(code,alive)` | 10677–10695 | c | Ticks a task's "Đã xử lý". Waits 15 s for the checkbox, then 900 ms; rings it if tuQT is off; otherwise clicks and waits 1200 ms. Returns a status string. Also called at 4404 and 13198. | qtTaskCheck, ringScan, optOn, pageDialog |
| `PL_HOAN` | 10697 | a | `/khong the cap nhat du lieu phap ly\|chua dap ung nhom \d/` | — |
| `plWhy(d)` | 10699–10708 | a+c | Builds a generic reason (group number, "không có mã định danh cá nhân") without copying personal data. | dlgBody |
| `plSole(d)` | 10711–10718 | a+c | True when the box is a pure notice: exactly one button labelled Đồng ý, OK or Đóng, and no question text. | — |
| `plHoan(d,ctx,x,c)` | 10726–10812 | c+d+b | ⏸ holds the TB, clicks Đồng ý, closes the Cập nhật dữ liệu pháp lý window and Quy trình, then throws `hoanSkip` or `ask`. | markStage, stageChain, setEvt, act('modalState'/'closeTop'), qtModal, titleOf |
| `KY_SO` | 10816 | a | `/chua duoc ky so\|ky so tap tin/` | — |
| `kySoDlg()` | 10817–10820 | c | The page dialog, if it matches KY_SO. | pageDialog |
| `kySoHoan(d,ctx,x,c,after,kind0)` | 10821–10876 | c+d+b | ⏸ holds the TB, runs `after` (unqueue), clicks Đồng ý, then closes the Hồ sơ quét window through closeTop or a single Thoát/Đóng button. Sets `S.cvLeave`. Throws `hoanSkip` or `ask`. | markStage, act, btnText, setEvt, AUTO |

### 1.5 runTask2 and runQuyTrinh (10877–11072)
| name | lines | cat | purpose | key deps |
|---|---|---|---|---|
| `runTask2(ctx)` | 10880–11028 | c+d | The task "Cập nhật dữ liệu pháp lý" (§2.2). Returns tbx. | qtTaskLink, scanScreen, pageDialog, plBox/plHoan, tickTask, dossierSo, soKey, openDossierNumbers, act |
| ↳ `maOf`, `plBox`, `picked`, `plSeen` (inner) | 10926, 10949, 10960, 10987 | a/c | Mã đơn of a tree node; pháp lý dialog handler; tree node selected; the success toast has been seen. | — |
| `runQuyTrinh(scr0,ctx)` | 11031–11072 | c | Driven from the Quy trình window: runs task 2, then task 3 (`runScan`) (§2.3). Called at 4250 and 6605. | qtTaskCheck, runTask2, loadScanQ, scanReady, runScan |

### 1.6 Chuyển tiếp helpers (11073–11692)
| name | lines | cat | purpose | key deps |
|---|---|---|---|---|
| `btnText(b)` | 11078 | a | Normalised button text, keeping only a–z, 0–9 and spaces. | norm |
| `titleOf(m)` | 11079–11092 | c | Modal title from a title element in priority order; falls back to the header with close buttons stripped. | — |
| `modalPhantom(m)` | 11094–11102 | c | True for a Bootstrap modal that is fading out or has cumulative opacity below 0.1. | — |
| `shownModals()` | 11103–11104 | c | Visible `.modal, [role=dialog], .ui-dialog` that are not phantoms. | — |
| `realModals()` | 11106–11111 | c | Outermost visible modals of a wider selector set that contain a visible input. Used outside the region at 4085, 4736 and 6134. | outer |
| `modalDiag()` | 11113–11124 | c | Diagnostic string of up to 5 modals. | titleOf |
| `outer(ms)` | 11125 | a | Drops modals nested inside another in the list. | — |
| `btnXuLyHoSo()` | 11127–11133 | c | The "Xử lý hồ sơ" button outside modals: `#btnXuLyHoSo`, or exactly one button with that text. | btnText |
| `btnLuuHoSo()` | 11135–11141 | c | The "Lưu hồ sơ" button. | — |
| `linkVeTiepNhan()` | 11143–11148 | c | The single "Về trang tiếp nhận hồ sơ" link. | — |
| `qtModal()` | 11150–11155 | c | The Quy trình xử lý modal, by title or by `#bindQuyTrinhXuLy`. | titleOf, shownModals |
| `qtRows(m)` | 11158–11175 | c | All task rows: `{tr,name,key,code,link,chk,shown}`. | btnText |
| `qtFilterText(m)` | 11177–11180 | c | Text in the "tác vụ" filter input. | — |
| `QT_KIND` | 11182–11191 | a | Task kinds: tn, nhap, gt, pl, lk, iso, tra, kd, with name and code regexes. | — |
| `qtKindOf(r)` | 11192–11196 | a | Kind of a task row. | QT_KIND |
| `qtVariant(rows)` | 11204–11215 | a | Quy trình variant: 'tn', 'cv', 'kq', 'tra', 'kd', 'la' or ''. | qtKindOf |
| `qtSig(rows)` | 11216 | a | Signature of the rows. | — |
| `qtSettled(alive,ms=20000)` | 11218–11231 | c | Polls every 700 ms until two equal reads; returns `{m,rows,v}`. | qtModal, slowK |
| `CHOOSER_MODAL` | 11233 | a | `/^chon nguoi xu ly\b/` | — |
| `chooserModal()` | 11234–11239 | c | The "Chọn người xử lý" modal. Also updates `CH_SEEN`. | — |
| `CH_SEEN` (var) + `setInterval` 500 ms | 11242–11247 | c | Records when the chooser element appeared. The interval polls forever. | chooserModal |
| `chooserOpenedAt(m)` | 11248 | a | Timestamp from CH_SEEN. | — |
| `userTTHere(m)` | 11249 | a | True when the user clicked "Thực thi" in this chooser within 60 s. Used at 6383 and 14248. | USER |
| `waitGoBtn(m)` | 11251–11260 | c | Waits up to 20×300 ms for `#btnExecuteCommand` or a "thuc thi" button. | — |
| `traModal()` / `isoModal()` | 11262–11268 | c | `taskWin(/^tra ho so\b/)`, `taskWin(/^ket iso\b/)` | taskWin |
| `taskWin(re)` | 11270–11287 | c | Modal matched by title; fallback is the smallest block holding a "Thực hiện" button, a textarea and a matching heading. | — |
| `traDiag()` | 11289–11299 | c | Diagnostic for "Thực hiện" buttons. | — |
| `accNorm(s)` | 11301–11306 | a | Account normaliser: NFC, strips zero-width characters and whitespace, lower-case. | — |
| `chooserInfo(m)` | 11308–11332 | c | Chooser contents: `{sel, step (selected option text), rows[{tr,acc,name,unit,accCell}], loading}`. | — |
| `visEl(el)`, `visText(el)` | 11336–11350 | c | Visibility according to computed CSS; visible text only. | — |
| `sttIcon(tr)` | 11351–11354 | c | The STT cell shows an icon instead of a number. Appears unused here. | — |
| `CHECK_CLS` | 11362 | a | regex for check classes | — |
| `sttCell`, `greenBg` | 11363–11373 | c | First td of a row; whether a background is green. | — |
| `rowMarkTier(tr)` | 11374–11391 | c | Selection tier 0–3 (see §6). | — |
| `markedRows(rows)` | 11393–11397 | a | Rows at the highest tier present. | rowMarkTier |
| `chooserSig(info)` | 11398 | a | Signature of the chooser contents. | — |
| `chooserSettled(m,alive,ms=15000)` | 11400–11412 | c | Polls every 700 ms until two equal reads. | chooserInfo, slowK |
| `pickAccount(m,acc,alive)` | 11415–11462 | c | Selects exactly one row whose account equals `acc` (§2.4). | chooserSettled, markedRows |
| `USER` | 11464 | a(state) | `{at, btn, btnAt, btnStep}`. Later also gets `btnSo` and `viewAt`. | — |
| `OVERLAY_CLS` | 11466 | a | Overlay class names. | — |
| `userTraStart(so)` / `userTraEnd(how)` | 11469–11484 | d | Mark when the user clicks Trả hồ sơ themselves: `S.userTra`, and `setMark(id,'fwd',{k:'tra',user:1})`. | tbOfSo, setMark |
| `userLdStart(so)` / `userLdEnd(how)` | 11486–11493, 11504–11511 | d | Same for a user forwarding to the lãnh đạo: `fwd {k:'ld'}`. | — |
| `userOthStart(so)` | 11496–11503 | d | `fwd {k:'oth'}`: the user moved a returned dossier to some other step. | traPhase |
| `noteUserAct(e)` | 11512–11575 | c(listener)+d | Global capture listener for pointerdown and keydown on `document` (11576–11577). Tracks the user's clicks, close actions, Thực thi/Thực hiện/Đồng ý and dossier numbers. | many |
| `noteUserView(e)` | 11579–11586 | c | wheel and mousemove listener; sets `USER.viewAt`. | — |
| root pointerdown → stopNeed | 11587 | b | Clicking the panel clears the "!" badge. | ATT, stopNeed |
| `notePanelAct(e)` | 11589–11595 | b | Sets `S.panelAt` on panel input, except on `#runAll, #autoBtn, #miniAuto`. | root |
| `chooserFinalClick(m,acc,st)` | 11598–11614 | c | Synchronous final checks, then clicks "Thực thi" (§2.4). | chooserInfo, markedRows, pageDialog, USER |
| `labelDossierNumbers()` | 11617–11636 | c | Reads KH numbers next to "Số biên nhận" labels. | khNorm |
| `dossierSo()` | 11638–11659 | c+e | Số biên nhận of the open dossier: `readField('Số biên nhận')` (messaging), then labels, then a single list row or `S.listPick`. | readField, onListPage, listDataRows |
| `tbOfSo(so)` | 11661–11664 | a | `{pairs, list}`: the TBs whose parcel set equals the number's parcels. | khPairs, tbPairs, sameSet |
| `khText(el)`, `khNorm(s)` | 11667–11677 | a | Normalise text containing a KH number. | — |
| `listRowsOf(x)` | 11678–11684 | c | List rows whose KH parcel set equals the TB's. | listDataRows |
| `traListTb()` | 11686–11692 | c+a | The only TB in traPhase that is not held and has exactly one row. Not called anywhere else. | — |

### 1.7 Danh sách hồ sơ thụ lý (11693–12377)
| name | lines | cat | purpose | key deps |
|---|---|---|---|---|
| `inputHint(i)` | 11695 | c | Normalised placeholder, aria-label and title. | — |
| `searchBtnNear(input)` | 11697–11713 | c | A 🔍 button within 3 ancestor levels of the input. | — |
| `sbnSearch()` | 11716–11747 | c | The "Số biên nhận" search box `{input,btn}` (§6). | listBox |
| `hasNguoiNopLabel()` | 11749–11752 | c | A "Người nộp hồ sơ" label is shown, meaning a dossier screen. | — |
| `onListPage()` | 11755–11763 | c | Detects the list page. | sbnSearch, listBox, btnXuLyHoSo |
| `listBox()` / `findListBox()` | 11766–11797 | c | The list table; cached for 1.5 s in `S.listBoxCache`. | — |
| `isLabelRow(r)` | 11800–11805 | c | A "Số biên nhận" label row, not a dossier row. | — |
| `groupSame(ex)` | 11808–11814 | c | Collapses duplicate rendered rows of one dossier; keeps rows whose receive dates differ. | — |
| `exactRows(want)` | 11816 | c | Rows with exactly this number. Used at 4744, 4768 and 4798. | — |
| `listDataRows()` | 11819–11836 | c | Dossier rows containing a KH number. | listBox, khText, isLabelRow |
| `listDiag()` | 11838–11862 | c | Diagnostic string. | — |
| `rowSo(tr)` | 11863–11866 | c | The KH number in a row. | — |
| `typeInto(el,v)` | 11868–11877 | c | Focus, native set, then input, change and keyup(End). | — |
| `pressEnter(el)` | 11878–11881 | c | keydown, keypress and keyup Enter (keyCode 13). | — |
| `soKey(v)` | 11884 | a | Comparison key for a receipt number. | khNorm |
| `listLoading()` | 11886–11898 | c | The list is loading. | listBox |
| `listBusy()` | 11900–11907 | c+state | Loading, capped at 6 s through `S.busySince`. | — |
| `pageWorking()` | 11910–11946 | c+state | Loading indicator (capped at 20 s, `S.pwSince`) or a floating "Đang xử lý" text (capped at 60 s, `S.pwTextSince`). | listLoading, seenEl |
| `seenEl(el)` | 11948–11957 | c | Truly visible in the viewport. | — |
| `listTabState()` | 11960–11996 | c | Filter bar state: `'all'`, `'other'` or `'?'`. | — |
| `searchList(x,alive)` | 12000–12066 | c | Types a number and searches (§2.5). Returns `{row,many}`, `{none,fresh,emptyShown,typed}`, `{dup}`, `{failed}`, `{err}` or `{row:null}`. | sbnSearch, typeInto, clickPage, pressEnter, listBusy, pageWorking, toastsSince, toastBad, pageDialog, listEmptyShown |
| `clickRowCell(row,how)` | 12069–12089 | c | Synthetic pointerdown, mousedown, pointerup, mouseup, click on a row cell. Used at 4834. | — |
| beforeunload / pagehide / visibilitychange listeners | 12091–12101 | d | Set `S.leaving`, run `tplFlush()` and `saveTplLast()`. | tplFlush, saveTplLast |
| `goLink(el)` | 12106–12136 | c | Navigation: `el.byUrl`, then same-origin `location.assign`, then a synthetic click. | — |
| `navDiag(el,how)` | 12138–12147 | c | Diagnostic string. | — |
| `noteListUrl()` | 12149–12154 | d | `S.listUrl`, and `tbListUrl` in chrome.storage. | safeSet |
| `navTiepNhan()` | 12156–12172 | c | The sidebar "Tiếp nhận hồ sơ" link, or `{click,byUrl}` from `S.recvUrl`. | — |
| `navXuLyCongViec()` | 12174–12189 | c | The sidebar "Xử lý công việc" link, or listUrlLink. | — |
| `listUrlLink()` | 12191–12197 | a | `{click: location.assign(S.listUrl), byUrl:true}` | — |
| `chainTbId()` / `setChainTb(id)` | 12202–12212 | d | `S.chainTb` (30-minute TTL), and the sessionStorage key `-chain`. | — |
| `isWorkTb(id)` | 12214–12216 | a | The id is `S.recv` or the chain TB. | — |
| `setSweepPause(on)` | 12218–12224 | d | `S.sweepPause`, and sessionStorage `-sweeppause`. | — |
| `noteRecvUrl()` | 12226–12231 | d | `S.recvUrl`, and `tbRecvUrl` in chrome.storage. | — |
| `recvNext()` | 12233–12239 | a | The next TB still to be received ('chua'), not clicked and not held. | recvTB, stageOf |
| `recvTyped()` | 12242–12248 | c+e | Which Tiếp nhận field already has text (through readField). | readField |
| `goListSig()` | 12251–12261 | a+d(read sessionStorage) | Signature that lets 🤖 go to Xử lý công việc. | sweepList, chkList, recvNext, navXuLyCongViec |
| `soSync()` | 12264–12284 | c | Synchronous read of the selected dossier's number. | onListPage, listDataRows, rowSelected, labelDossierNumbers |
| `noteQtSo(so,force)` | 12286–12289 | a(state) | Sets `S.qtSeen = {so,at,el}`. | qtModal |
| `rowSelected(r)` | 12291–12293 | c | A list row is selected, by class or aria-selected. | — |
| `SWEEP_KEY`, `REDO_KEY` | 12294, 12296 | d | sessionStorage keys. | — |
| `redoSet(id,on)` | 12297–12306 | d | `S.redo`, and sessionStorage. | — |
| `stageSnap(id)` | 12307 | a | JSON of the TB's stage entry. | — |
| `waitsTra(st)` | 12309 | a | Forwarded to the lãnh đạo, not yet returned, and not marked Xong by hand. | — |
| `SWEEP_AGAIN_MS`=3 min, `SWEEP_WAIT_MS`=10 min | 12311–12312 | a | — | — |
| `sweepList()` | 12315–12327 | a | ◐ TBs to look up; traPhase TBs first. | showStage, traPhase, stageSnap |
| `ROUND_KEY`, `ROUND_MS`=30 min | 12332–12333 | a/d | — | — |
| `roundDone()`, `saveRound()`, `roundAdd(id,xong)` | 12334–12361 | d | Round bookkeeping in `S.sweepRound` and sessionStorage. | — |
| `roundXongEvt(x,text)` | 12363–12367 | b+d | `roundAdd` followed by `setEvt` for the ✓ notice. | setEvt, whoOf |
| `roundReset(keepPrev)` | 12369–12377 | d | Resets the round; when keepPrev is false also `bulkSave(null)`. | — |
| `needsList(x)` (moved here) | 12550–12554 | a | The TB must be looked up in the list. | stageOf, traPhase, waitsTra |
| `GOLIST_MS` | 12556 | a | 2 min. Comment mentions chrome.storage `tbGoList {tb, at, tabId}`. | — |
| `saveSweepSeen()` | 12557–12561 | d | `S.sweepSeen` to sessionStorage SWEEP_KEY. | — |
| `loginName()` | 12563–12571 | c | The logged-in account (`/^bgi\.[\w.]+$/i`) shown in the header. | accNorm |

### 1.8 ⚡ Soát hàng loạt and lượt kiểm ✓ (12378–12554)
| name | lines | cat | purpose | key deps |
|---|---|---|---|---|
| `bulkOn()` | 12383–12385 | a | `(S.opts.sotLoat===true \|\| chkAllOn()) && !isLd()` | — |
| `BULK_GAP_MS`=60 s, `BULK_MAX_PAGES`=80 | 12386–12387 | a | — | — |
| `bulkLoad()` / `bulkSave(v)` | 12389–12402 | d | sessionStorage `vbdlis-ln-dien-nhanh-bulk` `{at,n,pages,xong,co,bad}` | — |
| `roundCur()` | 12404–12407 | a | The current round, unless expired. | — |
| `bulkCovered(x)` | 12409–12412 | a | The TB was covered by this round's bulk read, or bulkFail is set. | — |
| `roundBulk(ids,fail)` | 12413–12423 | d | Adds bulkIds and sets or clears bulkFail. | saveRound |
| `roundNext(ps)` | 12425–12428 | a | The next ◐ TB not yet searched in this round. | — |
| `goneWhy(r,anyTab)` | 12432–12448 | a+c | Why a "not found" result is uncertain; '' means certain. | accBad, listTabState |
| `CHK_RETRY_MS`=2 h, `LDUNK_RECHK_MS`=30 min, `LDUNK_DAYS_MS`=10 days, `LD_FRESH_MS`=24 h, `CHK_MIN_MS`=15 min | 12452–12458 | a | — | — |
| `accBad()` | 12460–12464 | c | The logged-in account differs from `S.opts.ctCV`. | loginName, accNorm |
| `chkAllOn()` | 12467 | a | `S.chkAll` set within the last 3 h (the 🔎 Rà ✓ button). | — |
| `chkList()` | 12468–12482 | a | ✓ TBs due for a re-check. | accBad |
| `traGone(x,r)` | 12488–12547 | a+d | Decides ✓ Xong, wait, or keep ◐ after a search (§2.6). | setMark, markStage, goneWhy, traPhase, fmtTime |
| `needsList(x)` | 12550–12554 | a | see above | — |

---

## 2. Flows as state machines

Common conventions:
- `step(label)` returns `c`, which has `c.ok(text)`, `c.skip(text)` and `c.wait(text)`. These are panel step-log UI supplied by ctx from runAll (around 2958 and 3249).
- `throw new Error(msg)` stops the run with an error.
- `throw ask(msg, html)` stops and asks the human (⏸). `e.actHtml` carries a button.
- `e.hoanSkip = true` means: stop this TB without an error, and 🤖 moves to another TB.
- `e.noRetry = true` means: 🤖 must not click again.
- `alive()` wraps `stopIf()`, which throws on ■ Dừng.
- `optOn(k)` is `AUTO() || S.opts[k] !== false`.

### 2.1 `runScan(scr0, ctx)`: task "Lưu kho hồ sơ quét" (10346–10650)

**Precondition.** `scanScreen()` (10081) must return one of:
- `'quytrinh'`: Quy trình is open.
- `'luukho'`: the visible `#btnAddHoSoQuet`.
- `'hsq'`: `#btnAddFileHoSoQuet` or `#tbDanhSachFile`.

If it returns `'tthsq'` the flow throws immediately (10355).

The flow first calls `loadScanQ()` and `renderScanQ()` (panel UI; both outside the region).

| # | state | action / check | wait | on failure |
|---|---|---|---|---|
| 1 | scr==='quytrinh' (10359) | step "Mở tác vụ “Lưu kho hồ sơ quét”". `act('modalState')` must report an open top modal whose `modalKey` matches `/^quy trinh xu ly\b/`; `pageDialog()` must be null; find `qtTaskLink('LuuKhoHoSoQuet','Lưu kho hồ sơ quét')`. Saves `oldSig=luuKhoSig(luuKhoInfo(true))`, then `clickPage(a)`. | until scanScreen ∈ {luukho,hsq}, 20000 ms | Error (10363, 10364, 10366, 10371) |
| 2 | step "Hồ sơ đang mở" (10376) | When luukho, `luuKhoSettled(30000, alive, oldSig)`; otherwise `luuKhoInfo(true)`. pairs = `dosPairs`. If hsq and no pairs, uses `openDossierNumbers()` when it returns exactly one number. | 30 s settle (poll 500 ms) | Error 10381. No pairs → Error 10393: "nhiều đơn – bấm chọn" or "không đọc được Mã đơn". |
| 2b | TB match | `tbs = S.data` filtered by `sameSet(tbPairs, pairs)`. `tbx` is the single match, or cur0 when cur0 is among them. **Safety**: if `ctx.known()` and tbx ≠ cur0, throw (10407). Otherwise `ctx.setTb(tbx)`. `hx` = the TB that is certain, the only one allowed to be held. | — | Error |
| 2c | UI | `ctx.setTitle(...)`; `c.ok(...)` with a warning if several TBs match, and `treeNote` if the tree parcels differ from the Mã đơn parcels. | — | — |
| 3 | step "File trong hàng chờ" (10456) | `pick=scanPick(pairs)`. If luukho and `info.recs>0`: when both kinds are present, `unqueueScan` + `markStage(tbx,'quet','auto')`, then `closeAndTick`, `setTail`, **return** (already stored). Otherwise throw 10474 (never adds a second scan record). `pick.conflict` → throw 10477. Missing don/tbxn in the queue → throw 10483. | — | Error |
| 4 | luukho → hsq (10489) | Re-reads `luuKhoInfo(false)`; it must be loaded, have no recs and the same pairs, else throw 10493. Clicks `luuKhoPlus()`. | until scanScreen==='hsq', 20000 | Error 10495, 10497 |
| 5 | add rows (10502–10531), for each kind in [don,tbxn] with no row | Requires `optOn('tuHsq')` (else throw 10507). Click `#btnAddFileHoSoQuet`; wait for tthsq (15000); sleep 300; `fillTthsq(kind)`; `tplChainExtras({base:'giayTo',decide:['luu'],fields:true,skipKeys:['loai','moTa','ten'],step})`. **Safety**: still tthsq and no pageDialog, else throw 10519. Click `tthsqSave()`. | until hsq and a row of that kind exists, 20000 | Error 10511, 10514, 10517, 10519, 10521, 10525 |
| 6 | upload (10536–10570), per kind | If `kindDone(kind)`: unqueue and skip. Otherwise, the first time, `send({type:'vbdlis-ln-arm-file'})`, which must return `ok && result.ok` (else throw 10552). Then `scanFileOf(item)` and `uploadScanRow` (§2.1a). A ký số dialog during upload goes to `kySoBox`. With tuQT on, ids are kept in `upIds` for a later unqueue; with it off they are unqueued now. | see 2.1a | Error / ask / hoanSkip |
| 7 | step "Nút “Cập nhật”" (10572) | Needs `#btnCapNhatHoSoQuet` (else throw 10574) and both kinds done (else throw 10575). | — | Error |
| 7a | tuQT on (10576–10630) | `tplChainExtras({base:'giayTo',decide:['cap nhat'],fields:true,step})`. **Safety re-check** (10581): still hsq, same button, both kinds done, no dialog. `S.armedScan=null`; `cap.click()`. Poll loop: a dialog means kySoBox if it is ký số; otherwise under AUTO `act('answerDialog',{rules:[]})` for a learned dialog (`taughtErr` if it is an error); otherwise `needYou` and throw ask with `noRetry`. Success is scanScreen==='luukho' with loaded info, the same pairs and both kinds. Poll every 500 ms. Then `unqueueScan(upIds)`, `markStage(tbx,'quet','auto')`, step "Đóng, tích “Đã xử lý”" → `closeAndTick(fin.box)`, `setTail` hint. | 90000 ms total (10613) | Error 10613; ask 10602 |
| 7b | tuQT off (10633–10649) | `ringScan(cap,true)`, auto-unring after 120000 ms through `capRingTimer`. If `S.opts.enterLuu!==false`, `cap.focus()`. Sets `S.armedScan={tb,pairs,ma,at}`. `setTail` hint asks the user to press Enter. `onScanSaved` (13166, outside the region) finishes once the page shows "Cập nhật thành công". | — | — |

**2.1a `uploadScanRow`** (10277–10340):
1. Creates the stash input with `data-vbdlis-ln-for=key`. The key is `row.id`, or a generated `'vb'+…` written as `data-vbdlis-ln-armed` on the row input. The stash goes in the panel (`pn`).
2. Clicks the row's `upBtn`.
3. Waits until the stash is consumed, the row is uploaded, or kySoDlg appears: 5000 ms.
4. If AUTO and not `S.opts.thuThucThi`: clicks again and waits 8000×slowK. If still not taken, throws (10316).
5. Otherwise rings the button, `c.wait(...)`, `needYou('Bấm “Tải lên”')`, waits WAIT_MAX_MS (20 min). Throws 10326 on timeout.
6. Waits for `uploaded()` for 120000 ms. Throws 10332 on timeout.
7. Finally removes the stash and un-rings.

**2.1b `ganGiayToTN(tb,c,stopIf)`** (10193–10274), on the Tiếp nhận screen. This is a separate flow, called from 7202.
1. For each kind: skip if already uploaded. If there is no queued item, set `thieu=true` and note it. If there is no row, `setNative(#txtFileName, label)`, click `#btnNewFile`, and wait 8000 for the row.
2. Puts every file in place with DataTransfer and fires `change` on all of them at once. Waits 60000 for all done or kySoDlg.
3. Retries each pending row singly for 120000.
4. Rows still pending → throws (the ký số message, or a generic one).

### 2.2 `runTask2(ctx)`: task "Cập nhật dữ liệu pháp lý" (10880–11028)
| # | state | action | wait | stop |
|---|---|---|---|---|
| 0 | dedupe (10887–10899) | If `S.plClick` exists, the screen is quytrinh, `soKey(dossierSo())===pc.so`, `S.lastPl>pc.at` with a gap under 120 s, and `pc.at` is under 15 min old: skip ("không bấm lại"), only `tickTask('CapNhatDuLieuPhapLy')`, return. | — | — |
| 1 | quytrinh → cndlpl (10900–10909) | Same top-modal and dialog checks as runScan. `qtTaskLink('CapNhatDuLieuPhapLy','Cập nhật dữ liệu pháp lý')`, click. | until cndlpl, 20000 | Error |
| 2 | tab | `a[href="#paneGiayChungNhanSBD"]` or a `.nav-tabs a` matching `/thong tin sau bien dong\|giay sbd/` (text plus the li title). clickPage. | — | Error 10916 |
| 3 | tree node | `donNodes()` = `#treeGiayChungNhanSBD a.jstree-anchor, #paneGiayChungNhanSBD a.jstree-anchor` matching `/^don dang ky\b/`. | until nodes exist and there is no `.jstree-loading`, 20000 | Error 10924 |
| 3b | pick node | With more than one node, choose the one whose Mã đơn parcels equal cur0's parcels; otherwise throw 10934. Compute tbx and hx as in runScan; **safety** throw at 10942. | — | Error |
| 3c | select | `picked()` = `.jstree-clicked` or li `aria-selected="true"`. Click, wait 3000; click again, wait 3000. | 2×3000 | Error 10964 |
| 4 | Thực hiện (10968) | `#btnCapNhatDuLieuPhapLy` or a button/`a.btn` reading "thuc hien". A dialog already showing → plBox if PL_HOAN, else throw. **Held TB → ask with the button `actBtn('unHoan',tb,'Bỏ tạm hoãn, chạy TB …')`** (10981). tuQT off → ring and ask (10984). Sets `S.plClick={pairs,so,at}`, then `go.click()`. | — | — |
| 5 | dialog loop (10991–11021) | Per dialog: `bad` = `/loi\|khong thanh cong\|that bai\|vui long\|chua chon\|khong the\|khong duoc\|khong co/`. If bad and PL_HOAN → `plBox`, which goes to `plHoan` when hx is set and `plSole`. When not yet answered, not bad, and the dialog has a "dong y" button and matches `/phap ly\|cap nhat/` or contains "?": click Đồng ý. Otherwise the learned-dialog path (AUTO) or needYou plus ask with noRetry. Exit when `plSeen()` (`S.lastPl>t0`, set by the toast handler at 13329), or when the screen is quytrinh after 1500 ms. Poll every 400 ms. | 90000 | Error 11019 |
| 6 | finish | Wait for quytrinh (20000), then `tickTask('CapNhatDuLieuPhapLy')`. Return tbx. | — | — |

**`plHoan`** (10726–10812):
1. `markStage(id,'hoan','auto',{lyDo})` **before any click**; await `stageChain`; `setEvt` ⏸.
2. Clicks Đồng ý/OK/Đóng (re-reading the dialog if it has detached); waits for the dialog to go, 5000.
3. If cndlpl: works out the window key (`^cap nhat du lieu phap ly`, or the escaped title of the modal that owns `#btnCapNhatDuLieuPhapLy`), then `act('closeTop',{win})`; waits 5000.
4. Waits for qtModal or a dialog, 15000; sleep 600; `closeTop {win:'^quy trinh xu ly'}`; waits 5000.
5. Anything left open → `ask` ("bạn đóng giúp"). Otherwise throws an Error with `hoanSkip`.
6. On ■ Dừng it re-throws after `setEvt`.

**`kySoHoan`** (10821–10876):
1. Marks the hold first, then runs `after()` (unqueue).
2. Clicks Đồng ý; waits for the dialog to go, 5000.
3. Takes the top modal through `act('modalState')`. When its key matches `/^(thong tin )?ho so quet\b/`, sends `closeTop`; waits 6000 for the screen to leave hsq/tthsq. Fallback: exactly one `thoat|dong` button inside the modal that owns `#btnCapNhatHoSoQuet|#tbDanhSachFile|#btnAddFileHoSoQuet`.
4. Not closed → ask. Under AUTO sets `S.cvLeave={tb,at,now:1}`. Throws `hoanSkip`.

### 2.3 `runQuyTrinh(scr0, ctx)` (11031–11072)
1. `setTitle('Quy trình xử lý – tự động')`; step "Kiểm tra cửa sổ Quy trình xử lý".
2. If quytrinh: `qtTaskCheck('NhapDangKy')` must be checked. Under AUTO it waits up to 15000 for that. Unchecked → throw 11044.
3. Task 2: if scr0==='cndlpl' or `CapNhatDuLieuPhapLy` is unchecked → `runTask2`; else skip.
4. Task 3: `LuuKhoHoSoQuet` missing or checked → skip and `setTail` ("Kết ISO" hint), return.
5. `loadScanQ()`. With a known TB, requires `scanReady(ktb)`; otherwise requires the queue to be non-empty. Not met → skip with a hint, return. (Comment: does not open Lưu kho if the queue only has another dossier's files.)
6. `runScan('quytrinh', ctx)`.
7. Never does Kết ISO or Chuyển tiếp (comment 11029–11030).

### 2.4 Forwarding helpers (the flow itself is `runForward`, line 4436, outside this region)
The comment at 11074–11077 describes the outline: Lưu hồ sơ → Xử lý hồ sơ → Quy trình 'tn' → tick → Chuyển tiếp → the **exact CV account** → Thực thi → … → 'cv' → nhập đơn → tick both → Chuyển tiếp → the **exact LD account** → Thực thi. A Quy trình with 5 tasks is never forwarded automatically.

What this region contributes:
- **`qtSettled`**: the Quy trình must read the same twice, 700 ms apart; timeout 20000×slowK.
- **`qtVariant`**: exact task-set matching. Any unknown task, or a row without a checkbox, gives `'la'`, and the tool does not forward.
- **`pickAccount(m, acc, alive)`**:
  1. `chooserSettled` (15000×slowK, 700 ms poll; no "Đang tải" and two equal reads). Failure → `{ok:false,why}`.
  2. Exactly **one** row with `accNorm(acc)` equal (otherwise 0 or ≥2 → fail).
  3. The row must be visible (a filtered search box → fail).
  4. Scrolls it into view. If `onlyMine()` is already true, does not click, because clicking may deselect.
  5. Otherwise clicks `accCell` and waits ≤5000 for `onlyMine`; then sleep 500 and re-check.
  6. Fail → `{ok:false, why, diag}`, where diag holds the class plus the STT cell outerHTML, cut to 300 characters. Success → `{ok:true,row,step}`.
  7. Never types in the search box (comment 11413).
- **`waitGoBtn(m)`**: up to 20×300 ms for "Thực thi".
- **`chooserFinalClick(m, acc, st)`**: synchronous, with no await between the checks and the click. Checks in order:
  1. Still the same chooser.
  2. Step is still `st`.
  3. Exactly one marked row, and it is `acc`.
  4. No pageDialog.
  5. The user has not acted in the last 2000 ms.
  6. The user did not click "Thực thi" at this same step within 60 s after this chooser opened.
  7. A go button exists.

  Then `clickPage(go)`. Returns '' on a click, or the reason it did not click.

### 2.5 `searchList(x, alive)`: find a dossier by Số biên nhận (12000–12066)
1. Precondition: `sbnSearch()` finds the search box (else `{err}`), and `x.soBienNhan` is non-empty (else `{err}`).
2. `typeInto(input, want)`; `S.sweepTyped = input.value`; sleep 500.
3. Attaches a MutationObserver on `listBox()` (childList, subtree, characterData), which sets `moved`. Records `d0 = pageDialog()` and `clickAt`.
4. Clicks the 🔍 button, or `pressEnter`. Sets `S.busySince=0`; sleep 1500.
5. Loop for up to `12000*slowK()` ms, every 800 ms:
   - `!alive()` → `{row:null}`.
   - Error toast since clickAt (`toastsSince(clickAt).some(toastBad)`) or a **new** dialog → `{row:null, failed:true}`.
   - `exact = groupSame(rows where soKey(rowSo)===soKey(want))`. Exactly one row, and the same element as on the previous read → `{row, many: rows.length>1}`.
   - `none` counter: (moved or sawBusy) and not loading, not working and no rows. At 3 → `{row:null, none:true, fresh:moved, emptyShown:listEmptyShown(), typed: soKey(input.value)===soKey(want)}`.
   - `dupN`: more than one exact row twice in a row → `{row:null, dup:n}`.
6. Timeout → `{row:null}`. Always disconnects the observer.

Callers (outside the region): 4759, 4892, 4966, 5037, 5302.

### 2.6 `traGone(x, r)`: concluding "hồ sơ đã rời danh sách" (12488–12547)
- `s.traMiss` set → clear it (a legacy mark).
- `r.row` found → clear `dsNo`, and clear `fwd` when `fwd.k==='oth'`. Return `{k:''}`.
- `back = traPhase(s) || (s.kd && !s.tra && (!ctB4 || ctB4==ctCV))`.
- **Not back:**
  - Search not `none && fresh` → `''` ("lần tìm chưa xong").
  - Forwarded to the lãnh đạo, or to another step, under 24 h ago (`LD_FRESH_MS`) → `''`, keep ◐.
  - `goneWhy(r)` non-empty → `'wait'`.
  - Otherwise `markStage(id,'tra','ds')`, `setMark(id,'ldUnk',now)` → `'xong'`.
- **Back:**
  - fwd 'oth' under 24 h → `''`.
  - Step changed under 2 min ago (`trk`, `kq`, `kd`, or `fwd.k==='trk'`) → `'wait'`.
  - goneWhy non-empty → `'wait'`.
  - Otherwise `markStage(id,'tra','ds')`; if `unsure` (oth, or dsNo newer than the last step) also set ldUnk. → `'xong'`.
- **`goneWhy` certainty conditions:**
  1. `accBad()` is false.
  2. r exists and is not `failed`.
  3. `none && fresh`.
  4. `emptyShown`.
  5. `typed`.
  6. listTabState is `'all'` (or not `'other'` when `anyTab` is set).

### 2.7 ⚡ Soát hàng loạt (this region only holds its bookkeeping)
- The comment at 12379–12382 describes the behaviour: with ⚡ on, each round clears the search box, selects the "Tất cả" filter, sets the largest page size, walks every page (≤ `BULK_MAX_PAGES`=80), collects all receipt numbers, and compares them all at once.
- A ◐ TB that is absent is treated as a certain not-found (`traGone`). A ✓ TB that is absent is recorded as checked. A TB that is present gets a normal search.
- A partial read means no conclusions are drawn, and the round falls back to searching each TB.
- Bulk reads must be at least `BULK_GAP_MS`=60 s apart.
- Actual code: `bulkRead` at 12808 and `runBulk` at 5139.

---

## 3. State and storage

### S.* fields read or written in this region
| field | shape | meaning | where |
|---|---|---|---|
| `S.data` | TB[] (`tb, soBienNhan, …`) | TB list | r: 10403, 10939, 11663, 11687, 12237, 12325, 12471 |
| `S.stage[id]` | `{tn,don,ld,ldBy,kq,trk,kd,tra,xong,xongBy,hoan:{lyDo},quet,quetBy,fwd:{k:'tra'\|'ld'\|'oth'\|'trk',at,user,bad},dsNo,traMiss,ldUnk,chk,chkTry,tnClick}` | per-TB progress | r/w (through markStage/setMark) |
| `S.opts.thuThucThi` | bool | test mode: no second automatic upload click | r 10310 |
| `S.opts.enterLuu` | bool (default true) | focus the Cập nhật button so Enter saves | r 10637 |
| `S.opts.tuSangTB` | bool (default true) | "Tự sang TB sau" | r 12254 |
| `S.opts.sotLoat` | bool | ⚡ Soát loạt | r 12384 |
| `S.opts.ctCV`, `S.opts.ctB4` | string | CV account; account that receives step 4 | r 12462, 12500 |
| `S.opts.vaiTro` | 'ld' \| … | role | r 12578 |
| `S.opts.tuQT`, `tuHsq` (through optOn) | bool | "Quy trình tự động", "Lưu kho hồ sơ quét tự động" | r 10445, 10506, 10563, 10576, 10684, 10982 |
| `S.opts.tocDo` (through slowK) | string | speed | r |
| `S.armedScan` | `{tb,pairs,ma,at}` \| null | waiting for the user to press Cập nhật | w 10585, 10643 |
| `S.plClick` | `{pairs,so,at}` | Thực hiện already clicked for the pháp lý task | r 10890, w 10989 |
| `S.lastPl` | ts | time of the pháp lý success toast (set at 13329) | r 10892, 10987 |
| `S.stopReq` | bool | ■ Dừng | r 10792, 10866 |
| `S.cvLeave` | `{tb,at,now}` | 🤖 leaves the windows | w 10871 |
| `S.running` | bool | — | r 11474, 11568, 11571 |
| `S.userTra` | `{so,at,id}` | user's own Trả hồ sơ | w 11472, 11479 |
| `S.userLd` | `{id,at}` | user's own forward to the lãnh đạo | w 11491, 11506 |
| `S.traCloseAt` | ts | user closed a window | w 11522, 11530, 11540 |
| `S.qtSeen` | `{so,at,el}` | Quy trình dossier last read | r 11551, 11564; w 12288 |
| `S.panelAt` | ts | user interacted with the panel | w 11592 |
| `S.listPick` | `{so,at}` | row the tool just clicked | r 11652 |
| `S.listBoxCache` | `{at,el}` | cache | w 11770 |
| `S.busySince`, `S.pwSince`, `S.pwTextSince` | ts | loading-indicator timers | w |
| `S.sweepTyped` | string | text the tool typed in the search box | w 12006 |
| `S.leaving` | ts | page unload started | w 12092 |
| `S.listUrl`, `S.recvUrl` | url | remembered page URLs | w 12152, 12229 |
| `S.chainTb` | `{tb,at}` | TB 🤖 opened from the list | w 12207 |
| `S.recv` | id | receive pointer | r 12215 |
| `S.sweepPause` | bool | sweep paused | r/w |
| `S.redo` | id[] | TBs to redo | w 12301 |
| `S.sweepSeen` | `{id:{snap,at,wait}}` | TBs opened recently | r 12316 |
| `S.sweepRound` | `{ids[],xong[],prev[],at,bulkIds?,bulkFail?}` | current sweep round | r/w |
| `S.chkAll` | ts | "🔎 Rà ✓" start time | r 12467 |
| `S.autoHold` | Map | TBs held back by 🤖 | r |
| `S.scanQ` | (through scanPick default) | file queue | r |
| `USER` (module const) | `{at,btn,btnAt,btnStep,btnSo,viewAt}` | user activity | w 11516–11573, 11583 |
| `CH_SEEN` (var) | `{el,at}` | when the chooser opened | w 11237 |
| `capRingTimer` | timer id | — | w 10634 |

### chrome.storage.local keys
- `tbListUrl`: written by `noteListUrl` (12153), through safeSet.
- `tbRecvUrl`: written by `noteRecvUrl` (12230).
- `tbGoList {tb,at,tabId}`: only mentioned in the comment at 12555; written elsewhere.
- Stage writes go through `markStage` and `setMark` (outside the region; they persist stage).
- Scan-queue writes go through `unqueueScan` (outside the region).

### sessionStorage keys (per tab)
- `vbdlis-ln-dien-nhanh-chain`: 12209
- `vbdlis-ln-dien-nhanh-sweeppause`: 12221
- `vbdlis-ln-dien-nhanh-xlcv`: read at 12257; written elsewhere
- `vbdlis-ln-dien-nhanh-sweep` (SWEEP_KEY): 12559
- `vbdlis-ln-dien-nhanh-redo` (REDO_KEY): 12303
- `vbdlis-ln-dien-nhanh-sweepround` (ROUND_KEY): 12340
- `vbdlis-ln-dien-nhanh-bulk`: 12391, 12399
- `vbdlis-ln-dien-nhanh-ld` (LD_KEY): 12581; only the const is in this region

---

## 4. User-facing features (emitted from this region)
There are no panel buttons or checkboxes defined here. The UI output comes through:
- **Step log** (`step()`, `c.ok`, `c.skip`, `c.wait`). Step labels:
  - "Mở tác vụ “Lưu kho hồ sơ quét”"
  - "Hồ sơ đang mở"
  - "File trong hàng chờ"
  - "Bấm “+” thêm hồ sơ quét"
  - "Thêm dòng “<kind>”"
  - "Tải lên <name>" / "Tải lên “<kind>”"
  - "Nút “Cập nhật”"
  - "Đóng, tích “Đã xử lý” – Lưu kho hồ sơ quét"
  - "Tác vụ “Cập nhật dữ liệu pháp lý”"
  - "Tích “Đã xử lý” – Cập nhật dữ liệu pháp lý"
  - "Bấm “Thực hiện”, “Đồng ý”"
  - "Kiểm tra cửa sổ Quy trình xử lý"
  - "Tác vụ “Lưu kho hồ sơ quét”"
- **`ctx.setTitle`** (10433, 11033) and **`ctx.setTail(html, label)`** hints (10471, 10626, 10644, 11059, 11068). These pass HTML strings, which is UI coupling.
- **`setEvt(html, warn)`** event banner: 10736, 10794, 10805, 10808, 10872, 12366.
- **`needYou(text, kind)`** attention badge and sound:
  - 10322 'Bấm “Tải lên”'
  - 10427 'Trang báo – bạn xem','bad'
  - 10601 and 11013 'Trang đang hỏi – bạn xem','bad'
- **`stopNeed()`**: 10324, 11517, 11587.
- **`ask(msg, html)`** with an action button: 10981 `actBtn('unHoan', hx.tb, 'Bỏ tạm hoãn, chạy TB <tb>')` (data-act="unHoan").
- **Page highlighting** with `ringScan(el,on)` (yellow ring on a VBDLIS element):
  - the upload button: 10320
  - the Cập nhật button: 10633 (120 s)
  - the Đã xử lý checkbox: 10685 (60 s)
  - the Thực hiện button: 10983
- **Focus**: `cap.focus()` at 10639.
- **Stash `<input type=file>`** appended to the panel shadow root (`pn`) at 10295.
- `renderScanQ()` at 10354 (panel render of the file queue).
- Panel listeners:
  - `root` pointerdown → stopNeed (11587).
  - `notePanelAct` on root pointerdown and keydown (11594–11595); ignores `#runAll`, `#autoBtn`, `#miniAuto`.

---

## 5. Message protocol
| call | line | payload | response | purpose |
|---|---|---|---|---|
| `send({type:'vbdlis-ln-arm-file'})` | 10550 | `{type, speed}` (send adds speed) | `{ok, result:{ok}, error}` | background.js:311 runs `vbdlisArmFile` in the MAIN world, so the page's "Tải lên" takes the file from the stash `input[data-vbdlis-ln-for]` (page-setter.js:118–157). |
| `act('modalState')` | 10361, 10760, 10850, 10901 | `{type:'vbdlis-ln-act', action:'modalState', speed}` | frames[] of `{open, name, key/title}` | filler.js:986; lists the page modals, topmost open first. |
| `act('closeTop',{win})` | 10772, 10784, 10852 | win = regex string `'^cap nhat du lieu phap ly'`, `'^quy trinh xu ly'`, or `'^'+escaped key` | frames[] of `{ok}` | filler.js:1200; closes the top modal whose title matches. |
| `act('answerDialog',{rules:[]})` | 10595, 11007 | under AUTO, `act()` adds `learned: learnedDialogs()` | frames[] of `{ok, learned, err, title, btn}` | filler.js:1270; answers dialogs the user taught. |
| `readField('Số biên nhận')` and other labels | 11641, 12244 | through act (2881) | value | reads a form field by its label |
| custom DOM events | — | none here. Synthetic `input`, `change`, `keyup`, `keydown`, `keypress`, `pointer*`, `mouse*` and `click` are dispatched on page elements (10146–10147, 10159, 10253, 11874–11880, 12081–12088, 12127–12134). | — | — |
| page attributes as a protocol | 10287, 10293 | `data-vbdlis-ln-armed=<key>` on the page input; `data-vbdlis-ln-for=<key>` on the stash in the shadow root | — | read by page-setter.js |

---

## 6. VBDLIS page knowledge (literal)

### Selectors and IDs
- `a.btnXuLyTacVu[data-actioncode="${code}"], .btnXuLyTacVu[data-actioncode="${code}"]` (10066). Fallback: a `tr` with a cell equal to the name, and an `a, button` with text 'xu ly tac vu' (10071).
- `input[type="checkbox"][data-actioncode="${code}"]` (10076)
- Action codes: `LuuKhoHoSoQuet`, `CapNhatDuLieuPhapLy`, `NhapDangKy` (11036). QT_KIND codes (11183–11190): `/^tiepnhan/i`, `/^nhapdangky$/i`, `/^giaytodinhkem$/i`, `/^capnhatdulieuphaply$/i`, `/^luukhohosoquet$/i`, `/^ketiso$/i`, `/^tra/i`, `/^kyduyet/i`. Special case: `/^kyduyethoso$/i` with name `/^ky duyet\b/` (11194).
- `#btnAddHoSoQuet` (Lưu kho "+") 10078
- tthsq detection: `select[name="loaiHoSoQuet"]` + `#btnLuuHoSoQuet` 10082
- hsq detection: `#btnAddFileHoSoQuet` or `#tbDanhSachFile` 10083
- cndlpl detection: `#btnCapNhatDuLieuPhapLy` or `a[href="#paneGiayChungNhanSBD"]` 10085
- Lưu kho box: `.modal, [role="dialog"]` or `[vmodule-name="luukhohosoquetv2"]` 10094
- `.dondangky-item` (`.selected`), `li .name` with `/^ma don/`, `.value` 10095–10101
- `#treeThongTinDangKy`, `.jstree-loading`, `a` 10103, 10112, 10122
- `.hosoquet-item`, `.filehosoquet`, `#lstHoSoQuet` with `.empty, .hosoquet-item` 10117–10122
- Mã đơn regex: `/KH\s*2959\.\d{5}\.[\d.\-]+/i` (10105, 10927, 11619, 11681, 11864); trailing `[.\-]+$` is stripped
- Tree parcel regex (normalised): `/(?:^|\s)(\d+)\s*\((\d+)\)\s*-\s*dien tich/` means thửa (tờ) (10113), as in "Thửa đất 3765471_0 13 (254) - Diện tích"
- tthsq fields: `input[name="moTa"], textarea[name="moTa"]`, `tenGiayTo` (10162); option matched by `norm(o.text)===norm(label)`
- `SCAN_KIND` (9596): don → 'Đơn đăng ký', tbxn → 'Thông báo xác nhận kết quả đăng ký'
- Tiếp nhận attachments: `#tbGiayToDinhKem tbody tr`, `input[type="file"]`. Uploaded when `#btnReview, a[type="delete"]` exists or `input[name="tepDinhKem"]` has a value. Also `#txtFileName` and `#btnNewFile` (10179–10219).
- `#btnCapNhatHoSoQuet` (Cập nhật) 10573
- Dialogs: `.jconfirm-box, .bootbox .modal-content, .swal2-popup`. Titles: `.jconfirm-title, .modal-title, .swal2-title`. Bodies: `.jconfirm-content, .bootbox-body, .modal-body, .swal2-html-container, .swal2-content`. Buttons: `button, .btn` (10653–10664).
- Pháp lý: `.nav-tabs a` matching `/thong tin sau bien dong|giay sbd/` (10914); `#treeGiayChungNhanSBD a.jstree-anchor, #paneGiayChungNhanSBD a.jstree-anchor` with `/^don dang ky\b/` (10920); `.jstree-clicked`, li `aria-selected="true"` (10960); `#btnCapNhatDuLieuPhapLy` or `button, a.btn` with text 'thuc hien' (10969)
- Modal title elements, in priority order: `.modal-title, .ui-dialog-title, .jconfirm-title, .k-window-title, .modal-header h4, .modal-header h3, .panel-heading .panel-title`. Fallback `.modal-header, .panel-heading` with `button, .close, .sr-only, [aria-hidden="true"]` removed (11082–11090).
- Phantom modal: `.modal.fade` without `.in` or `.show`, or opacity product below 0.1 (11095–11101)
- shownModals: `.modal, [role="dialog"], .ui-dialog`. realModals adds `.k-window, .bootbox, .swal2-popup, .layui-layer`.
- `#btnXuLyHoSo`, or text 'xu ly ho so' (11129); 'luu ho so' (11138); 've trang tiep nhan ho so' (11145)
- Quy trình: title `/^quy trinh xu ly\b/`, `#bindQuyTrinhXuLy` (11151–11153). Columns: header `/^cong viec\b/` (default index 1). Rows `:scope > tr`; rows matching `/^(khong co du lieu|dang tai|loading)/` are ignored. Filter input placeholder `/tac vu/`.
- Chooser: title `/^chon nguoi xu ly\b/` (11233). Step = text of the selected option of the first visible `select`. Loading = a colspan td with `/dang tai|loading/`, or `.dataTables_processing`. Columns `/^ten tai khoan\b/`, `/^ho (& |va )?ten\b/`, `/^don vi\b/`. Go button `#btnExecuteCommand` or 'thuc thi'.
- Row selection tiers (11359–11390):
  - **3**: the STT cell has no digit and shows a check icon (CHECK_CLS `/(^|[\s_-])(check|checked|ok|tick)([\s_-]|$)|fa-check|glyphicon-ok|check-circle|checkmark/`) or ✓✔☑.
  - **2**: `.fa-check, .fa-check-circle, .fa-check-circle-o, .fa-check-square, .fa-check-square-o, .glyphicon-ok, .glyphicon-check` visible, a checked radio or checkbox, `aria-selected=true`, or a green background (g≥120, g≥r+10, g≥b+10, alpha≥0.2) on the row or STT cell.
  - **1**: a class matching `selected|selectuser|select-user|is-selected|selected-row|row-selected|active|success|highlight|chosen`, or no number plus an icon.
- Trả / ISO windows: title `/^tra ho so\b/`, `/^ket iso\b/`. Fallback: the smallest ancestor (≤10 levels) of a 'thuc hien' button that contains a `textarea` and a heading matching the regex.
- Overlay classes: `modal, modal-backdrop, ui-widget-overlay, k-overlay, swal2-container, layui-layer-shade` (11466)
- User close detection: `.close, [data-dismiss], [data-bs-dismiss], [aria-label*="close" i], [aria-label*="đóng" i], .fa-times, .fa-close, .jconfirm-closeIcon` (11529). Close button texts `/^(dong|khong|huy|thoat|bo qua|close|cancel|x|)$/` (11540). In-Trả confirm buttons `/^(thuc hien|dong y|co|ok|xac nhan)$/` (11528).
- Lãnh đạo step detection on a user Thực thi: `/lanh dao/`, `/tiep theo/`, and not `/truoc|tra ve/` (11568); "trả kết quả" `/tra ket qua/` (11571)
- Số biên nhận label: `/^so bien nhan$/` on `label, span, div, td, th, b, strong, p, dt`, checking up to 3 next siblings. Remove `#btnBindInfoLastBienNhan` or links with `/lay lai thong tin bien nhan/`. SKIP: `.modal, [role="dialog"], .toast, #toast-container, .notifyjs-corner, .notifyjs-container, .jconfirm, .dropdown-menu` (11618–11624). Validity check `/KH\s*2959\.\d{5}\.\d/i` (11643).
- Search box: input type text, search or empty; hint `/so bien nhan/`; not in a modal. 🔍 button = `.fa-search, .glyphicon-search, .icon-search, [class*="fa-search"]`, or text/title `/^tim( kiem)?$/`, searched within 3 ancestors among `button, a, .btn, [role="button"], input[type="button"], input[type="submit"], .input-group-addon, .input-group-text`. Fallback: an input with a 🔍 above the list table that is not in `header, nav, .navbar, .main-header, aside, .sidebar, .main-sidebar, .left-side, [class*="sidebar"]`.
- Dossier screen marker: a label `/^nguoi nop ho so\b/`. List page headers `/^(thong tin ho so|danh sach ho so thu ly)$/`.
- List table: `#tblTraCuuHoSoTiepNhan` (11775). Fallback: a header `/^thong tin ho so$/` in a row containing `/thong tin (bien nhan|luan chuyen)/`; DataTables `.dataTables_scrollHead` → `.dataTables_scrollBody table`.
- Label row `/^so bien nhan\s*:?$/` (11803). Receive date `/tiep nhan:?\s*(\d{1,2}\/\d{1,2}\/\d{4}(\s+\d{1,2}:\d{2})?)/` (11810).
- Loading: `.dataTables_processing, .blockUI, .blockOverlay, .loading-mask, .k-loading-mask`; `.loading, .loader, .spinner`; a one-cell row `/^(dang tai|dang xu ly|loading)/`.
- pageWorking XPath text starts with 'Đang xử lý', 'ĐANG XỬ LÝ' or 'đang xử lý', length ≤30, inside a fixed or absolute ancestor (≤8 levels), excluding `td, th, tr, select, option, label, a, button, [role="tab"], .nav, .nav-tabs` (11922–11933).
- Filter bar: an element whose text is `/^tat ca$/` (counts "(n)" stripped) with ≥3 siblings. Active when the class matches `active|selected|current|checked`, or via `aria-selected`/`aria-current`, or a unique computed-style signature (11960–11995).
- Sidebar: "Tiếp nhận hồ sơ" `a` with text `/^tiep nhan ho so$/` and href `/^(https?:|\/)/` (12161–12162). "Xử lý công việc" `/^xu ly cong viec( \(?\d+\)?)?$/` on `a, li, [role="menuitem"], [role="link"]`, preferring `nav, aside, .sidebar, .main-sidebar, .sidebar-menu, .page-sidebar, .left-side, [class*="sidebar"], [class*="menu"]`.
- Selected list row: class `/(selected|row-selected|active|highlight|chosen)/` or aria-selected (12292).
- Login name: elements in `header *, nav *, .navbar *, .main-header *, .page-header *, .top-menu *, .user-info *, .dropdown-user *` with text `/^bgi\.[\w.]+$/i` (12565–12568).
- Tiếp nhận fields checked by recvTyped: 'Người nộp hồ sơ', 'Số giấy tờ', 'Số điện thoại', 'Email', 'Nội dung hồ sơ' (12243).

### Dialog text regexes
- `PL_HOAN = /khong the cap nhat du lieu phap ly|chua dap ung nhom \d/` (10697)
- plWhy: `/chua dap ung nhom\s*(\d+?)(?=\d\.|\D|$)/`, `/khong co ma dinh danh ca nhan/`
- plSole: exactly one button matching `/^(dong y|ok|dong)$/` (× ignored), and the text does not match `/\?|co muon|co chac|ban muon|that su muon|hay khong|xac nhan/`
- `KY_SO = /chua duoc ky so|ky so tap tin/` (10816); file kind `/\.ddk\b/` → don, `/tbxn/` → tbxn
- runTask2 bad: `/loi|khong thanh cong|that bai|vui long|chua chon|khong the|khong duoc|khong co/` (10998); confirm when `/phap ly|cap nhat/` or the text contains '?'
- Success markers: Lưu kho reopens with both kinds; pháp lý uses `S.lastPl` from the toast "Cập nhật dữ liệu pháp lý thành công" (13329); tickTask result `/da tich|duoc tich/`
- `ERR_TOAST` (13132, outside the region) is used by dlgIsErr

### Wait times and retries (ms)
| what | value | line |
|---|---|---|
| luuKhoSettled poll / old signature accepted after | 500 / 3000 | 10138, 10135 |
| fillTthsq after select / after texts | 300 / 250 | 10161, 10164 |
| Tiếp nhận row appears after + | 8000 | 10223 |
| parallel upload / per-file retry | 60000 / 120000 | 10258, 10264 |
| uploadScanRow first wait / 🤖 second click / user wait / upload completion | 5000 / 8000×slowK / WAIT_MAX_MS=20 min / 120000 | 10308, 10314, 10323, 10329 |
| runScan Quy trình→Lưu kho / settle / + → hsq / Thêm tập tin → tthsq / Lưu → row | 20000 / 30000 / 20000 / 15000 (+300) / 20000 | 10370, 10379, 10497, 10511, 10524 |
| after Cập nhật: total / poll / after a learned dialog | 90000 / 500 / 900 | 10613, 10614, 10598 |
| ring Cập nhật | 120000 | 10635 |
| tickTask: checkbox wait / settle / after click / ring | 15000 / 900 / 1200 / 60000 | 10679–10690 |
| plHoan: dialog gone / close cndlpl / Quy trình reopen / settle / close Quy trình | 5000 / 5000 / 15000 / 600 / 5000 | 10758–10785 |
| kySoHoan: dialog gone / leave hsq | 5000 / 6000 | 10848, 10853, 10861 |
| runTask2: dedupe window / tab tree / node pick / dialog loop / Quy trình after | 120000 & 15 min / 20000 / 3000×2 / 90000 total, 400 poll, 1500 min / 20000 | 10892, 10923, 10962, 11019, 11022 |
| runQuyTrinh NhapDangKy auto wait | 15000 | 11039 |
| qtSettled | 20000×slowK, poll 700 | 11218–11229 |
| chooser poll interval | 500 (setInterval, never cleared) | 11243 |
| userTTHere / chooserFinalClick user-thucthi window / user-act guard | 60000 / 60000 / 2000 | 11249, 11608, 11605 |
| waitGoBtn | 20×300 | 11253 |
| chooserSettled | 15000×slowK, poll 700 | 11400–11410 |
| pickAccount: select wait / re-check | 5000 / 500 | 11439, 11441 |
| listBox cache | 1500 | 11768 |
| listBusy cap / pageWorking indicator cap / text cap | 6000 / 20000 / 60000 | 11906, 11918, 11939 |
| searchList: after typing / after click / loop / poll / none×3 / dup×2 | 500 / 1500 / 12000×slowK / 800 / 3 reads / 2 reads | 12007–12058 |
| S.listPick validity | 3 min | 11652 |
| S.qtSeen validity | 30 min | 11564 |
| chainTb TTL | 30 min | 12204 |
| goListSig xlcv debounce | 2 min | 12259 |
| SWEEP_AGAIN / SWEEP_WAIT | 3 min / 10 min | 12311–12312 |
| ROUND_MS (old round kept up to 2×) | 30 min | 12333 |
| BULK_GAP_MS / BULK_MAX_PAGES | 60 s / 80 | 12386–12387 |
| CHK_RETRY / LDUNK_RECHK / LDUNK_DAYS / LD_FRESH / CHK_MIN | 2 h / 30 min / 10 d / 24 h / 15 min | 12452–12458 |
| chkAll validity | 3 h | 12467 |
| traGone step-changed grace | 2 min | 12535 |
| GOLIST_MS | 2 min | 12556 |
| LD_MAX retries | 3 | 12580 |

---

## 7. Blocking dialogs
There are **no** `confirm()`, `prompt()` or `alert()` calls in 10063–12572. All human stops go through `throw ask(...)`, `needYou`, `setEvt` and `ringScan`.

---

## 8. Rules from the user (dated comments)
- 10175–10177 (trang thật 04/12): Tiếp nhận "Giấy tờ đính kèm" structure: #txtFileName + #btnNewFile; uploading turns "Tải lên" into "Xóa tệp".
- 10233 (04/12): upload both files at once (each takes 10–15 s); fall back to one at a time after 60 s.
- 10311 (soát 24/11): 🤖 clicks "Tải lên" one more time and waits 8 s. Still nothing → stop this TB; never wait 20 min for the user.
- 10343–10344: the Lưu kho flow follows the user's recording. Clicking "Cập nhật" is allowed by the user. With "Quy trình tự động" off, stop at Cập nhật.
- 10411 (24/11): ký số dialog: a pure notice plus a known TB → Đồng ý, Thoát, ⏸. Otherwise stop and do not copy the dialog text.
- 10414 (soát 24/11): drop only the file the dialog names from the queue, **after** recording the hold.
- 10443: closing the Lưu kho window is allowed by the user.
- 10501: the small "Lưu" in Thông tin hồ sơ quét may be clicked automatically (user allowed).
- 10676: ticking "Đã xử lý" is allowed by the user.
- 10696 (24/11): the pháp lý error dialog → hold the TB and move to another.
- 10698: the reason recorded must be generic; never copy names or ID numbers from the dialog.
- 10709–10710: click only pure notices. Clicking Đồng ý on a question means agreeing to something the user has not authorised.
- 10721: hold **before** any click.
- 10813–10815 (24/11): ký số flow: Đồng ý → Thoát (no save) → ⏸ → 🤖 closes the remaining windows and moves to another TB.
- 10877–10879 (22/11): pháp lý procedure: tab 3 → Đơn đăng ký row → Thực hiện → Đồng ý (user allowed) → tick.
- 10888 (soát 24/11): never click Thực hiện again if success was already toasted.
- 10999 (24/11): "nhóm 1 … không có mã định danh" → Đồng ý, close, ⏸, move to another TB.
- 11029–11030: runQuyTrinh does no Kết ISO and no Chuyển tiếp.
- 11073–11077 (6 photos, 22/11): forward only to the EXACT CV account, then the EXACT LD account. Never auto-forward a 5-task Quy trình.
- 11240–11241 (3.1.6): the chooser modal is reused across dossiers; a user's Thực thi must match this chooser instance.
- 11355–11361 (23/11, 24/11): selected-row detection tiers (the 0.9.3 `selectUser` class, the green row, the ✓ STT).
- 11413–11414: never type into the chooser search box (Enter may run a command).
- 11485 (rà lại 1.21.4): track the user's own forward to the lãnh đạo even with 🤖 off.
- 11494–11495 (24/11): moving a returned dossier to a different step means it was NOT returned (fwd 'oth').
- 11578 (soát 24/11): scroll or mouse movement counts as viewing, not as clicking.
- 11606–11607 (photo 14): the user opening Chuyển tiếp themselves still lets the tool click Thực thi.
- 11799 (trang thật 23/11): label row "Số biên nhậnKH 2959…" stuck together.
- 11997–11999: search slowly; act only on exactly one row with the exact number, read twice the same.
- 12102–12104 (trang thật 22/11): navigate with `location.assign`, because a click without a real user is blocked.
- 12198 (22/11): TBs still to process on VBDLIS (◐ not done, and the final stage).
- 12249–12250 (22/11): 🤖 goes to Xử lý công việc by itself; no re-click within 2 min.
- 12253 (1.0.3): with "Tự sang TB sau" off, do not receive new TBs but still work the ◐ ones.
- 12313–12314 (23/11): the Xử lý công việc sweep covers only "◐ đã nhập nhưng chưa xong".
- 12328–12331 (24/11): each ◐ is searched once per round; the round survives reloads; expires after 30 min.
- 12378–12382 (25/11): ⚡ Soát hàng loạt button, off by default.
- 12449–12451 (24/11): re-check ✓ TBs once each; an uncertain check is retried after 2 h.
- 12453 (25/11): ldUnk → re-check every 30 min for 10 days.
- 12465–12466 (3.1.15, 29/11): 🔎 Rà ✓ re-checks every ✓ TB in bulk; valid 3 h.
- 12483–12487 (24/11): not found means Xong, but only for TBs the lãnh đạo returned.
- 12502–12508 (25/11, twice): if the dossier is gone, mark ✓ except a TB forwarded less than 1 day ago.
- 12526–12527 (25/11): forwarded to another step more than 1 day ago → ✓ with ldUnk.
- 12548 (22/11): ▶ on a selected TB searches the list.
- 12573–12577 (23/11): Lãnh đạo role, like 0.9.3. Step-4 receiver = the CV account. Max 3 tries. Ký duyệt = tick and forward, with no digital signature.

---

## 9. Coupling hot spots (automation ↔ panel)
- **10295 `pn.appendChild(stash)`; 10289 `root.querySelectorAll('input[data-vbdlis-ln-for]')`**: the file handoff to the page's MAIN world (page-setter.js:156 reads `host.shadowRoot`) depends on the file input living **inside the panel's shadow DOM**. Moving the UI to a Side Panel breaks this. The engine must own a hidden host element.
- 10354 `renderScanQ()`: the automation calls panel rendering directly.
- 10433, 11033 `ctx.setTitle`; 10471, 10626, 10644, 11059, 11068 `ctx.setTail(html)`: automation emits **HTML** for the panel.
- `step()`, `c.ok`, `c.skip`, `c.wait` everywhere: the step-log UI is threaded through all automation. It should become an event stream.
- `setEvt(html)` at 10736, 10794, 10805, 10808, 10872, 12366: HTML banners built inside the automation, with `esc()` calls.
- `needYou`, `stopNeed` (10322, 10324, 10427, 10601, 11013, 11517, 11587): badge and sound side effects from automation.
- `ask(msg, actBtn(...))` at 10981: automation produces a panel button HTML string (`data-act="unHoan"`).
- 11587, 11589–11595: listeners on the panel `root` set `S.panelAt`, which gates 🤖 timing elsewhere (14285, 14356, 14485, 14731, 12625). Panel activity must become a message.
- 11591: `#runAll`, `#autoBtn`, `#miniAuto` panel IDs are hard-coded in the engine-side logic.
- 11512–11577: `noteUserAct` (document capture listener) mixes page observation with stage writes (`setMark`) and audio (`audioReady`).
- 11515, 11582: `host` / `HOST_ID` exclusion everywhere (`!el.closest('#'+HOST_ID)`): every page query excludes the panel host. Once the panel leaves the page this can go, but an engine stash host would still need it.
- 12093, 12096, 12100: page unload listeners call `tplFlush` and `saveTplLast`, which persist panel (tab Trường) state.
- 10310 `S.opts.thuThucThi`, 10637 `S.opts.enterLuu`, 12254 `S.opts.tuSangTB`, 12384 `S.opts.sotLoat`, 12462 `S.opts.ctCV`, 12500 `S.opts.ctB4`, and `optOn('tuQT'/'tuHsq')`: options are read straight from `S.opts`, which the panel inputs maintain. This works if `S.opts` is synced through storage.
- 10403, 10939, 11663: `S.data` and `ctx.curTb`/`ctx.setTb` (the TB currently shown in the panel): automation changes the panel selection (`viewTb`).
- `ringScan` and `cap.focus()` act on the page, not the panel. This is fine for the engine.
- 11242–11247: a `setInterval(500)` polls chooserModal forever in every frame and tab.

### Other notes
- `sttIcon` (11351) and `traListTb` (11686) are not referenced anywhere. `listRowsOf` is used only by `traListTb`. `waitsTra` is used only by `needsList` (in the region).
- `uniq` is shadowed locally inside `listTabState` (11993) and `act` inside `listTabState` (11973). This is harmless but confusing.
- The region boundary 12572 cuts into the Lãnh đạo section. The consts `isLd`, `LD_BUOC_DEF`='Chuyên viên hoàn tất', `LD_MAX`=3, `LD_KEY`, and `LD_STEP=/lanh dao/` (12578–12582) belong to the next agent.
