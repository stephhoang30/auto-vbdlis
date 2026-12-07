# panel.js map, part 1: lines 1–2780

File: `/Users/stephhoang/Documents/jobs/cdsbn/Bo-cong-cu-Luc-Nam/vbdlis-dien-nhanh-luc-nam-1.0.3/panel.js` (LN-1.0.3)

Categories: **a** pure logic/data · **b** panel UI render/events · **c** VBDLIS page automation (direct DOM, or via `act()`/`send()` to the filler in page frames) · **d** storage · **e** messaging to the service worker (SW).

Notes on the whole region:
- Everything sits inside one IIFE `(() => { … })` that starts at line 2. All state is closure-scoped. `S` is declared at line 129.
- Almost no event **wiring** happens in this region. Clicks, changes and inputs on panel ids are bound later, mostly at lines ~8500–9200 (for example `optXa` 8558, `optCtCV` 8545, `tplScan` 8962/9025, `cfgExp` 9003, `autoBtn` 8822, `bulkBtn` 8805, `raChk` 8787, `progList` 9156, `copyScan` 9179, `dcApply` 9185, `gtAdd` 9198). This region defines the markup, the renderers and the actions those handlers call.
- Page automation in this region never touches the VBDLIS DOM directly. It goes through `send({type:'vbdlis-ln-fill'|'vbdlis-ln-scan'|'vbdlis-ln-act'})` → SW → the filler script in every frame, or through `act(action, extra)` (defined at **2864**, outside this region). The only direct DOM work on the host page is `document.title`, `location` reads, `sessionStorage`, `document.body.appendChild(host)` and clipboard/`execCommand`.

---

## 1. Function / const inventory

### Prologue (1–76)

| name | lines | cat | purpose | key deps |
|---|---|---|---|---|
| `HOST_ID` | 3 | a/b | `'vbdlis-ln-dien-nhanh-host'`: id of the shadow host div | — |
| `isAlive` | 4–10 | e | true if `chrome.runtime.id` still exists (the extension was not reloaded) | chrome.runtime |
| `XA_DEF` | 13–38 | a | per-commune defaults. `vy` = Phường Việt Yên, `np` = Xã Lục Nam (fields: ten, thoiHan, phuong, quyTrinh, nguonGoc, datONguonGoc, datOThoiHan, dieuKien). **np holds `<select>` VALUES** ('7444', '3', '2'), not labels | — |
| `CCCD_THAY` | 39 | a | `let []`, loaded from `cau-hinh.local.json` key `"cccdThay"` (loaded elsewhere) | — |
| `isNP` | 40–46 | a | **always returns true** (the Lục Nam build always runs the Nghĩa Phương flow) | — |
| `XD` | 47 | a | `XA_DEF[isNP()?'np':'vy']`, so in practice always `np` | isNP |
| `KHONG_DOI` | 48 | a | `'(không đổi)'`: sentinel meaning "leave this field alone" | — |
| `DEAD_MSG` | 49 | a | user message shown when the extension context is invalidated | — |
| `PANEL_VERSION` | 50 | a | `'LN-1.0.3'`. A host with a different `data-ver` gets replaced | — |
| `noteShown` | 52–57 | e | tells the SW whether the panel is visible | msg `vbdlis-ln-shown` |
| re-inject logic | 58–75 | b/e | if a host already exists: ping it via `vbdlis-ln-ping`. If it is alive, the same version and 🤖 is on, dispatch `vbdlis-ln-min` (minimise only). If alive and same version otherwise, toggle `display`. If stale, remove it | host attrs `data-alive`, `data-ver`, `data-auto` |

### `// ---------- tiện ích ----------` (77–100)

| name | lines | cat | purpose |
|---|---|---|---|
| `norm` | 78–79 | a | strips diacritics, đ→d, lowercases, collapses whitespace. Every regex below runs on this form |
| `esc` | 80–81 | a | HTML escape |
| `debounce` | 82–88 | a | |
| `getPath`/`setPath` | 89–98 | a | dotted-path get/set (`chu.0.hoTen`). setPath creates arrays for numeric keys |
| `byTb` | 99 | a | sort comparator on TB number |

### `// ---------- trạng thái ----------` (101–240)

| name | lines | cat | purpose | deps |
|---|---|---|---|---|
| `store` | 102 | d | `chrome.storage.local` | |
| `INCOG` | 106 | a/d | `let`; incognito flag. Set from `chrome.extension.inIncognitoContext` at first, otherwise asked from the SW at startup (code elsewhere) | |
| `kOpts`/`kAuto`/`kOptsOther` | 107–109 | d | storage key names chosen by incognito: `tbOpts`/`tbOptsAn`, `tbAutoTab`/`tbAutoTabAn` | INCOG |
| `ACC_KEYS` | 113 | a | `['ctCV','ctLD','ctB4']` | |
| `accFill(other, prev)` | 114–125 | a/d | copies account fields from the other window's opts when this side's field is empty. Skips a field the other side did not just change (`prev`). Mutates `S.opts` | S.opts |
| `S` | 129 | — | the main state object (see §2) | |
| `safeSet`/`safeRemove` | 130–141 | d | storage set/remove that swallows errors | |
| `dirtyTbs`, `deletedTbs` | 143–144 | d | Sets of TB ids waiting to be saved, and TB ids just deleted | |
| `saveData` | 145–163 | d | debounced 300 ms. Read-modify-write of `tbData`: replaces only the dirty TBs, drops deleted ones, sorts with byTb | S.data |
| `markDirty(tb)` | 164–167 | d | | |
| `doneBase`, `doneChain` | 170–171 | d | last-seen copy of `tbDone`; promise chain that serialises writes | |
| `doneChanged` | 172–173 | a | keys that differ between `S.done` and `doneBase` | |
| `saveDone` | 174–188 | d | merges only the changed keys into `tbDone` | |
| `saveUi` | 189–192 | d | writes `tbCur`, `tbRecv`, `tbCurBy`, `tbTab`, then calls saveDone | |
| `curTB` | 194 | a | TB shown on top (`S.cur`), falls back to `S.data[0]` | |
| `recvTB` | 197 | a | "reception pointer" TB (`S.recv`) | |
| `setPtr(id)` | 199–204 | a | user picks a TB: sets cur and recv, clears curBy and viewWant | |
| `viewTb(x)` | 207–231 | **a+b** | automation makes the top TB follow the current run. If the user is typing in the panel (`root.activeElement`), it defers via `S.viewWant`. Then calls saveUi and render | root.activeElement, ids `tbSel`, `tbStage` |
| `isDone(tb,key)` | 232 | a | reads `S.done["<tb>|<key>"]` | |
| `clearDone(id)` | 235–239 | a | removes ✓ marks except those ending in `|pending` | |

### `// ---------- tiến độ từng TB … ----------` (241–423)

| name | lines | cat | purpose | deps |
|---|---|---|---|---|
| `stageChain`, `stagePending` | 244–245 | d | write serialisation, plus a pending counter per TB (an onChanged listener elsewhere must not overwrite these) | |
| `saveStage(id)` | 246–262 | d | merges one TB into `tbStage`. With `id==null` it writes the whole object | |
| `stageOf(tb)` | 264–267 | a | internal state: `'xong'|'hoan'|'tn'|'chua'` (tn = has tn or don) | S.stage |
| `STAGE_ICON` | 268 | a | `{chua:'○',tn:'◐',xong:'✓',hoan:'⏸'}` | |
| `STAGE_TEXT` | 272 | a | display labels for the 4 levels | |
| `showStage(tb)` | 273–282 | a | **display** state. Shows ◐ only once the TB is past the lãnh đạo hand-off (ld/daDung/kd/kq/trk/sot or an fwd in progress). Otherwise 'chua' | |
| `BY_TEXT` | 283–291 | a | labels for `*By` values: auto, tay, don, suy, ds, qt, kq | |
| `FWD_TEXT`/`FWD_LONG` | 293–294 | a | labels for `fwd.k`: cv, ld, trk, tra, iso, oth | |
| `setMark(id,k,v)` | 298–306 | a/d | sets or deletes one auxiliary flag on the stage record, then saveStage | |
| `setFwd(id,k)` | 307–311 | a/d | `fwd={k,at}`. Clears `traMiss` first | |
| `pad2`,`fmtTime`,`fmtIso` | 312–322 | a | date formatting `dd/mm HH:MM` and `yyyy-mm-dd HH:MM` | |
| `unXong`/`unXongTay` | 327–338 | a | strip the xong/tra flags. The `Tay` (manual) variant also sets `dsNo` when the ✓ had been inferred from the list (`ds`) | |
| `markStage(id,stage,by,extra)` | 339–423 | **a+d+b** | the central state-machine transition (rules are in the code comments). Side effects: `S.nsRun=0`, `S.progN++`, `S.resumeN` reset, `redoSet()`*, `S.armed`/`S.armedScan` cleared, `setChainTb(null)`*, `saveStage`, **`renderTop()`** | *redoSet 12297, setChainTb 12206 |

### `// ---------- thửa bỏ qua ----------` (424–501)

| name | lines | cat | purpose |
|---|---|---|---|
| `stageList(id,k)` | 427 | a | array field of the stage record (`nhap`, `boQua`, `tonTai`, `bienDong`) |
| `setStageList(id,k,key,on)` | 428–440 | a/d | add or remove a parcel key in that list, then saveStage |
| `thuaOk(t)` | 441 | a | parcel has both soThua and soTo |
| `enteredElsewhere(tb,key)` | 443–454 | a | TB number in which this parcel was already entered (uses `nhap`/`don`/`xong`/`tn`) |
| `skipMap(tb)` | 456–470 | a | index → `{why, kind:'list'|'other'|'boQua'}` for parcels to skip |
| `dupMap()` | 473–495 | a | TB → list of other TBs sharing a parcel |
| `dupText(list)` | 496–500 | a | text for the duplicate list |

### `// ---------- hỏi bạn trước khi làm tiếp … ----------` (502–531)

| name | lines | cat | purpose |
|---|---|---|---|
| `ask(msg,html)` | 504–508 | a/b | Error object carrying `actHtml` (a button HTML shown in the log so the user can confirm) |
| `actBtn(act,tb,label,extra)` | 509–510 | b | `<button class="btn pri" data-act=… data-tb=…>`. Delegated handler is elsewhere |
| `consume(key,tb)` | 512–516 | a | one-shot confirmation token `S[key]={tb,at}`, valid for 120 000 ms and the same TB only |
| `friendly(e)` | 518–521 | a | turns `invalidated|receiving end` errors into DEAD_MSG |
| `send(msg)` | 523–530 | **e** | `chrome.runtime.sendMessage({...msg, speed: SPEEDS[S.opts.tocDo]||1})`. Returns `{ok:false,error}` on failure |

### `// ---------- giao diện ----------` (532–787)

| name | lines | cat | purpose |
|---|---|---|---|
| `CSS` | 533–628 | b | shadow-DOM stylesheet. Layout modes: `.pn.min`, `.pn.dock`, `.dlgopen`, `.drop` |
| `host` | 630–634 | b | fixed div `top:72px; right:16px; z-index:2147483647`, `data-ver` |
| ping listener | 636–638 | b | sets `data-alive="1"` |
| `root` | 639 | b | open shadow root. Panel skeleton HTML at 640–662 (ids in §3) |
| `$`, `pn` | 663–664 | b | shadow querySelector and the `.pn` element |
| event isolation | 667–669 | b | stopPropagation for keydown/keyup/keypress/focusin/focusout/input/change/paste/copy/cut inside the shadow root, so VBDLIS cannot steal focus |
| `fld(label,path,tb,opts)` | 671–677 | b | input or select bound to `data-path`, plus a copy button `data-copy` |
| `TABS` | 679–786 | b | renderers for the tabs `bn` (Biên nhận + all settings cards), `chu`, `thua`, `tr` (→tplTabHtml), `gt` (→`scanCardHtml()` at 10040) |

### `// ---------- tab “Trường” … ----------` (788–2007)

| name | lines | cat | purpose |
|---|---|---|---|
| `TPL_BAN` | 790 | a | `/^(ngay sinh|ngay cap|ngay het han)\b/`: fields that are never filled |
| `banNorm`/`tplBan` | 791–792 | a | label normalisation and the "banned field" test |
| `TPL_NAME` | 793 | a | display names for secKeys chu/thua/donDK/bienNhan/giayTo |
| `winKey(k)` | 795–804 | a | window key: replaces dossier numbers (`kh 2959.…`), dotted dates and ≥4-digit numbers with `#` |
| `tplStem` | 806–810 | a | legacy (<1.20) key: the part before the first digit |
| `tplMatch(k,t)` | 812–817 | a | 2 = 1.20 key match, 1 = legacy match, 0 = no match |
| `tplKeyOf(fr)` | 820–827 | a | template key: dialogs use `d:…` (titleKey); otherwise `secKey`, `secKey|winKey`, or `w:<winKey or titleKey or 'trang'>` |
| `cleanTitle`/`qn` | 829–836 | a | display title with numbers removed; quote helper |
| `tplNameOf(fr)` | 837–843 | a | display name of a template |
| `T_CHO`,`T_QT`,`T_TRA`,`T_ISO` | 845–848 | a | `/^chon nguoi xu ly\b/`, `/^quy trinh xu ly\b/`, `/^tra ho so\b/`, `/^ket iso\b/` |
| `tplUse(t)` | 849–864 | a | text explaining how a template is used |
| `tplLabel`,`tplBtnName` | 866–876 | a | row and button display names |
| `tplRows(d,editable)` | 877–913 | b | table rows for fields (`data-tpl-on/src/val/rm`) |
| `tplBtnRows(d)` | 915–925 | b | button rows (`data-tplb-on/ord/rm`) |
| `tplIdxOf(key)` | 927 | a | which owner/parcel/document number to fill (`S.tplIdx`) |
| `tplTabHtml()` | 928–979 | b | the whole Trường tab |
| `tplMergeItems(old,scan)` | 981–1041 | a | re-matches fields (by ctl id/name+loc, label+nth, loc, normalised label, Giới tính legacy); keeps ticks/values; keeps missing old rows with `vang:true` |
| `tplMergeBtns(old,scan)` | 1043–1078 | a | same for buttons (row, id, nth, legacy text); ticked buttons not seen keep `vang` |
| `tplScan()` | 1080–1124 | **c/e** | `send('vbdlis-ln-scan')`, picks the best frame (dialog or modal first, then most items), finds the old template incl. legacy keys, builds `S.tplDraft` |
| `numKeyP`,`legacyBtnKey` | 1126–1142 | a | legacy button-key detection |
| `tplFix(t)` | 1145–1167 | a | re-applies the ban flags; old Giới tính checkbox → key `gioiTinhNam` |
| `tplMigrateAll(all)` | 1169–1211 | a | migrates keys to the 1.20 scheme and merges collisions |
| `tplRec(d)` | 1212–1214 | a | stored template record (shape in §2) |
| `tplSaveDraft()` | 1217–1233 | d | writes `tbTpl`, sets `S.tplWrote` |
| `tplDead()` | 1235–1242 | b | shows an error if the extension is dead |
| `tplFlush`/`tplAutoSave(now)` | 1244–1268 | d/b | save now on tick, or 500 ms after typing; then setStatus + render (skipped while typing) |
| `tplOrd(b)` | 1270 | a | click order (no number → 1e9) |
| `tplFill(t,idx,o)` | 1274–1293 | **c** | fills ticked fields, then clicks ticked buttons, then watches for a trailing dialog. o:{auto,only,noTail}. Reads `S.stopReq`, `host.style.display` |
| `tplTailDialog` | 1295–1319 | **c** | polls `act('answerDialog')` for 3000 ms (1200 if no click) × slowK |
| `tplClicks(t,o)` | 1322–1390 | **c** | per button: up to 4 rounds of answerDialog; `act('tplClick',{dry:true,token,…})` must find exactly one, then `act('tplClick',{token})`; sleep 1000 |
| `tplMsgOf(ts,kind,values,o)` | 1393–1424 | a | builds the filler message `{section:{tpl:true,base,per[],scope,titleKey,strict},values}` |
| `openDossierTbs()` | 1426–1437 | c | which TB the open dossier belongs to (`dossierSo()`* 11638, else `act('donRead').maDon`) → `tbOfSo()`* 11661 |
| `tplFillFields(t,idx,o)` | 1438–1468 | c/e | refuses if the dossier belongs to another TB; builds values; `send('vbdlis-ln-fill')`; pickFrame; computes `missing`/`empty` |
| `tplForWin(k,base)` | 1471–1483 | a | best modal template for a window key |
| `tplOn(t)` | 1484 | a | template has anything ticked |
| `PII_LAB`, `TAI_KHOAN` | 1488–1489 | a | PII label regex; account regex `/\b[a-z]{2,8}\.[a-z0-9_]{3,}\b/i` |
| `tplForBackup(all)` | 1490–1587 | a | strips PII (names from S.data, accounts, ≥9 digits, `bgi.`) from templates for export |
| `tplRestore(inc)` | 1589–1613 | d | adds only templates this machine does not have; respects the `tbTplDel` tombstone time |
| `tplExport()` | 1616–1621 | a/b | JSON `{loai:'vbdlis-ln-cau-hinh-truong',phienBan,luc,soMau,mauTruong}` → `saveFile()`* 13412 with `stamp()`* 13420 |
| `tplParseImport(j)` | 1623–1634 | a | accepts `loai` `vbdlis-ln-cau-hinh-truong` or `vbdlis-ln-tien-do`; key whitelist `/^(w:|d:|chu|thua|donDK|giayTo|bienNhan)/`; proto-pollution guard |
| `tplImportFile(file)` | 1635–1658 | b | parse, set `S.cfgImp`, show the preview with buttons `cfgAdd`/`cfgAll`/`cfgCancel` in #result |
| `tplImportApply(all)` | 1659–1677 | d/b | merge, close an affected draft, write `tbTpl`, setResult |
| `tplNoteHtml(f)` | 1679–1687 | b | log lines for off / tplSkip / notes |
| `tplLogInto(log,f)` | 1689–1707 | b | pushes `{icon,cls,html}` log entries |
| `learnedDialogs()` | 1709–1717 | a | taught dialogs `[{key, btn:{key,nth,id}}]` |
| `RECEP_REQ`, `RECEP_NAME` | 1720–1721 | a | required reception fields and their labels |
| `recepPlan()` | 1722–1737 | a | per reception field: `{use:'tb'|'fix'|'off', value?, label?}` |
| `CLOSE_KEY`, `isCloseKey` | 1744–1746 | a | close/cancel button keys, never clicked by the chain |
| `tplChainExtras(o)` | 1747–1798 | **c** | 🤖: runs the user-ticked extras of the template before the deciding button. `act('modalState')`, tplFill, then 3×400 ms `act('dialogState')`. Returns '' or a reason string |
| `tplRunId(t)` | 1800–1809 | c | run id: pageVisitId or the modal `oid` |
| `tplMarkRan(t,rid)` | 1811–1815 | a/d | `S.tplRan`, `S.tplLast` → saveTplLast (sessionStorage) |
| `pageTplKey`,`pageVisitId` | 1817–1823 | a | `'path:'+pathname+hash`; djb2 hash of href + `performance.timeOrigin` |
| `tplSigKey`,`tplSigOf(t,id,kind)` | 1825–1853 | a/b | 🤖 template-run signature with loop guard (20 s; `USER.at`*). Calls setStatus and needYou |
| `autoWaitNote(t,text)` | 1855–1864 | b | `S.autoWaitNote`, setStatus, render |
| `tplAdopt(d,t)` | 1867–1882 | a | copies ticks from a version another tab saved |
| `whoOf(x)` | 1884 | a | TB display name |
| `renderTop()` | 1886–2000 | **b** | renders `#tbSel`, `#progTxt`, `#tbStage`, `#stageInfo` (text + title), `#autoBtn`, `#bulkBtn`, `#miniAuto`, `#note`; sets host `data-auto` |
| `setEvt(html,warn)` | 2002–2007 | b | `#evt` banner |

### `// ---------- báo khi tiện ích cần bạn … ----------` (2008–2150)

| name | lines | cat | purpose |
|---|---|---|---|
| `ATT` | 2009 | a | `{ctx,timer,title,badge}` attention state |
| `audioReady()` | 2011–2017 | b | creates/resumes the AudioContext (needs a user gesture) |
| `beep(kind)` | 2018–2042 | b/e | 2-tone sine (`bad`: 523/392 Hz, else 880/1175). If the context is not running, uses msg `vbdlis-ln-beep` |
| `stopFlash`/`stopNeed` | 2044–2059 | b/e | restores `document.title` (only if it still starts with `⏸ `); clears the badge via `vbdlis-ln-badge` |
| `needYou(text,kind)` | 2061–2078 | b/e | badge `'!'`, beep, flashes `document.title` every 1 s for at most 30 min until the tab is visible and focused |
| `nextTodo(noWrap,fromIdx)` | 2081–2090 | a | next TB that is 'chua', has no tnClick, and is not on hold |
| `render()` | 2092–2117 | b | full re-render: renderTop, `renderLd()`* 13096, tab buttons, `#content`; keeps scroll; `applyRunLock()`* 2951 |
| `setResult(html)` | 2119–2122 | b | `#result` log; shows/hides `#split` |
| `setStatus(text,bad)` | 2125–2131 | b | `#status`, auto-clears after 5000 ms |
| `copyText(t)` | 2133–2149 | b | clipboard with an execCommand fallback |

### `// ---------- điền ----------` (2151–2460)

| name | lines | cat | purpose |
|---|---|---|---|
| `normArea(s)` | 2153–2164 | a | area normalisation (56,5→56.5; 1.712,6→1712.6; ambiguous 1.225 / 1,225 → err; strips `="…"` CSV wrap and m²) |
| `pageNum(s)` | 2166–2170 | a | parses page numbers like `1,225 m²` |
| `buildValues(section,tb,i)` | 2172–2229 | a | values per section (bienNhan/chu/thua/donDK/giayTo). Defaults: loaiDoiTuong `'Cá nhân trong nước'`, danToc `'Kinh'`, quocTich `'Việt Nam'`, loaiGiayTo `'Căn cước công dân'`. ngaySinh only when isNP and `dd/mm/yyyy`. Bad area → `'✗'+raw` |
| `npData(arr)` | 2233–2252 | a | rewrites soBienNhan to `KH2959.07444.<tờ>.<thửa>` of the first parcel (skips other communes) |
| `norm0Thon(a)` | 2254–2260 | a | village name from an address |
| `thuaMdsd(t)` | 2263–2268 | a | ONT / ONT+CLN → ODT (**not for NP**, which keeps ONT) |
| `isDatO(t)` | 2270–2273 | a | residential-land test |
| `npVyDefault(v)` | 2278 | a | Việt Yên default strings count as empty under NP |
| `thuaNguonGoc`/`thuaThoiHan` | 2279–2291 | a | origin / term with the residential-land overrides |
| `TITLES` | 2293–2299 | a | section → window description used in errors |
| `thuaErrors(t,tb,who)` | 2301–2313 | a | parcel validation |
| `pickFrame(resp,section,tplName)` | 2316–2338 | a | picks the best filler frame result, or an error (dup / late 15 s / wrongScope / openerErr / not found) |
| `doFill(section,i,doneKey)` | 2340–2398 | **c/e/b** | manual "Điền" button. For `chu` inside the Nhập đơn window it first fills donDK. Writes `#result`, `S.done`, saveUi, render. Guarded by S.busy |
| `doScan()` | 2402–2459 | **c/e/b** | "Kiểm tra trang": `act probe` + `vbdlis-ln-scan` → table in #result, `S.lastScan`, `#copyScan` |

### `// ---------- Chạy cả TB ----------` (2461–2488)

| name | lines | cat | purpose |
|---|---|---|---|
| `SPEEDS` | 2466 | a | `{nhanh:0.6, vua:1, cham:1.8, ratcham:3}` |
| `speedK`,`slowK` | 2467,2472 | a | speed factor; slowK = max(1,speedK) (waits only get longer) |
| `LM`,`LMt(n,f)` | 2470–2471 | a | ⚡ Liền mạch (default on): pick the short wait f instead of n |
| `sleep(ms)` | 2473 | a | **scaled** by speedK |
| `normVal`, `idNorm`, `sameThua` | 2474–2480 | a | value/ID normalisation ("05"="5") |
| `THUA_MODAL`,`THUA_ADD`,`DON_MODAL`,`CHU_MODAL` | 2481–2484 | a | window-title regexes (§5) |
| `modalKey(x)` | 2485 | a | `x.key` or norm(title) without the leading symbol |
| `WAIT_MAX_MS`,`ARM_MS` | 2486–2487 | a | 20 min wait for the user's Lưu; 1 h armed waiting for the "Lưu … thành công" toast |

### `// ---------- “🤖 Tự động hết” … ----------` (2489–2560)

| name | lines | cat | purpose |
|---|---|---|---|
| `AUTO()` | 2495 | a | `S.opts.tuDong===true && S.tabId!==undefined && (S.tabId===null || autoTab==tabId)` |
| `optOn(k)` | 2497 | a | AUTO() or `S.opts[k]!==false` |
| `isoAuto()` | 2499 | a | AUTO() && `tuISO===true` |
| `ldRecent(s)` | 2501 | a | handed to lãnh đạo within 15 min (not inferred from kq) |
| `traPhase(s)` | 2503 | a | in the final stage (kq/trk/fwd trk|tra) and not yet returned |
| `LD_MOVED`,`TRA_DONE`,`THUA_EXISTS`,`BD_WIN`,`THUA_ANY_WIN`,`THUA_DONG_Y` | 2505–2517 | a | page text patterns (§5) |
| `HOLD_KEY`,`TPLLAST_KEY` | 2523,2525 | d | sessionStorage keys |
| `saveTplLast` | 2526–2533 | d | sessionStorage `{last (<60 s), user}` |
| `saveHold`/`setHold`/`dropHold` | 2534–2555 | d/b | `S.autoHold` ↔ sessionStorage, then renderTop |
| `sigTb(sig)` | 2557–2560 | a | TB number from a watcher signature |

### `// ---------- 🤖 chạy liên tục … ----------` (2561–2666)

| name | lines | cat | purpose |
|---|---|---|---|
| `NS_GLOBAL`,`NS_USER`,`NS_HARD`,`NS_STOP` | 2565–2571 | a | classify stop reasons: global / user / hard / user-stop |
| `TAUGHT_BAD` | 2573 | a | taught-dialog text meaning failure |
| `NS_MAX` | 2574 | a | 5 consecutive held TBs → turn 🤖 off |
| `nsReason(c)` | 2576–2582 | a | generic hold reason (step name only, PII stripped) |
| `taughtErr(hit)` | 2584 | a | Error for a taught error dialog |
| `holdFree(id,h)` | 2586–2609 | a/d | has the user done the step this hold waits for (USER.btn* + toasts)? May call `markStage` / `setMark` |
| `LK3_DIALOGS`,`AUTO_DIALOGS`,`DON_WIN_SRC`,`LHS_DIALOGS`,`SBN_USED`,`TRA_DIALOGS`,`TRA_DONE_DIALOGS`,`TRA_DONE_RE`,`TRA_Q_RE`,`FWD_Q_RE`,`ISO_DIALOGS`,`ISO_DONE_DIALOGS`,`FWD_DIALOGS` | 2612–2658 | a | dialog auto-answer rule tables (§5) |
| `tplMsg(kind,values)` | 2661–2665 | a | wraps values with all templates of that base |

### `// ---------- đọc cây Chủ sử dụng / Thửa đất … ----------` (2667–2778)

| name | lines | cat | purpose |
|---|---|---|---|
| `digitsOf` | 2670 | a | |
| `nameFold`,`TONE_MARKS`,`toneFold` | 2673–2680 | a | name comparison that keeps diacritics but ignores tone-mark placement |
| `CHU_GROUP`,`THUA_GROUP` | 2684–2685 | a | strip group prefixes in the tree text |
| `parseDon(f)` | 2686–2740 | a | parses tree text into `{chu:[{text,name,namSinh,nsLabel,gender,id,idLabel,diaChi}], thua:[{text,level,soThua,soTo,key,area,diaChi,purposes:[{code,area,thoiHan}]}]}` |
| `chuMatch(node,p)` | 2741–2745 | a | by ID (≥9 digits) or name + birth year |
| `thuaKey(t)` | 2746 | a | `idNorm(soTo)|idNorm(soThua)` |
| `scoreTb`,`pageDesc`,`matchTb(page,tbSel)` | 2748–2777 | a | which TB matches the open đơn: `{tb,s,switched?|tie?}` or `{err}` |
| `buildSheet` (starts 2781) | — | a | belongs to the next region |

---

## 2. State model

### `S` (line 129, plus fields added dynamically in this region)

| field | type / default | meaning |
|---|---|---|
| data | `TB[]` / [] | all TB records (storage `tbData`) |
| cur | string\|null | TB shown on top |
| recv | string\|null (dynamic) | reception pointer (`tbRecv`) |
| curBy | ''\|'auto' (dynamic) | 'auto' = top TB follows the run, not the user |
| viewWant | string\|null | deferred viewTb while the user is typing |
| tab | 'bn' | active tab: bn/chu/thua/gt/tr |
| done | `{ "<tb>|<key>": true }` | per-item ✓ marks. Keys: bn, chu<i>, thua<i>, gt<i>, `…|pending` |
| stage | `{ "<tb>": StageRec }` | progress (`tbStage`) |
| armed | `{tb,…}`\|null | waiting for the "Lưu … thành công" toast |
| armedScan | (dynamic) | the same for the stored scan |
| lastScan | '' | text of the last Kiểm tra trang (for copying) |
| busy | false | manual fill / scan in progress |
| running | false | a Chạy cả TB run is active (locks the UI) |
| pendingData | null | (used elsewhere) |
| opts | {} | options (below) |
| tpl | {} | templates (`tbTpl`) |
| tplDraft | null | open tick editor: `{key,oldKey,name,secKey,scope,titleKey,dlg,items,btns,cut,merged}` |
| autoSig | '' | last watcher signature (elsewhere) |
| lastMsg | {} | last success times: `don`, `lt` (used in holdFree) |
| toasts | [] | captured page toasts `{t,text,cls,toast}` |
| autoFail | Set | (elsewhere) |
| autoPend | '' | (elsewhere) |
| autoHold | Map tb→`{kind:'err'|'tt'|'don', at, k?, st?, btn?, stop?, hard?, noted?, dlg?}` | TBs the automation must not touch (sessionStorage HOLD_KEY) |
| holdNote | '' | de-duplicates hold notices (`'loop|'+ran`) |
| tabId | undefined | undefined = still asking the SW; null = unknown (treated as this tab) |
| autoTab | null | tab id where 🤖 is enabled (`tbAutoTab[An]`) |
| tplRan | Set of `"<tplKey>|<oid or visitId>"` | templates already run for this open |
| tplLast | `{tplKey:{at}}` | last automatic template run (sessionStorage) |
| tplIdx | `{tplKey: n}` | owner/parcel/document index per template |
| resumeN | `{tb:n}` | auto-resume counter |
| stk | null | (elsewhere) |
| ld | `{items:{},cur:null,idleAt:0,block:'',tt:null,pages:0,refAt:0}` | lãnh đạo role state (elsewhere) |
| nsRun, progN | number (dynamic) | continuous-run counters (NS_MAX breaker; steps recorded) |
| chainTb | (dynamic) | TB the 🤖 resumed from the list (setChainTb) |
| stopReq | bool (dynamic) | ■ Dừng requested |
| tplSaveT | timer | template autosave timer |
| tplWrote | `{key,at}` | own write (to ignore our own onChanged event) |
| cfgImp | `{map,add[],repl[]}`\|null | pending config import |
| autoWaitNote | `{key,text}` | |
| userAtSaved | number | last user activity restored from sessionStorage |
| userStopAt | number | user stop time (read in renderTop) |

### `S.opts` (fields read in this region; the ids that write them are bound elsewhere)

| key | type / default | element | meaning |
|---|---|---|---|
| xa | 'np' | `#optXa` | commune (only 'np' is offered; `isNP()` ignores it) |
| vaiTro | 'cv'\|'ld' | `#optVaiTro` | role (`isLd()` at 12578) |
| thuaTN | 'dau' (default) \| 'tatca' | `#optThuaTN` | which parcels to add at reception |
| amBao | true (≠false) | `#optAmBao` | ting + tab-title flash |
| enterLuu | true | `#optEnter` | focus the Lưu button when everything matches |
| tuLuuChu | true | `#optTuChu` | auto-save owner window |
| tuHsq | true | `#optTuHsq` | auto stored-scan (lưu kho HSQ) + upload |
| tuQT | true | `#optTuQT` | auto Quy trình xử lý tasks |
| ctCV / ctLD / ctB4 | string '' | `#optCtCV`, `#optCtLD`, (ctB4 has no input in this region) | target accounts (shared across incognito via accFill) |
| tocDo | 'vua' | `#optTocDo` | nhanh/vua/cham/ratcham |
| lienMach | true | `#optLienMach` | ⚡ Liền mạch |
| thuThucThi | false | `#optThuTT` | dry run: stop at Thực thi / Trả hồ sơ |
| tuISO | false | `#optTuISO` | auto Kết ISO |
| tuSangTB | true | `#optSangTB` | after LĐ hand-off, go on to the next TB |
| tuDong | false | `#autoBtn`, `#miniAuto` | 🤖 enabled (only on autoTab) |

### chrome.storage.local keys (seen in this region)

| key | shape | written here by | read here by |
|---|---|---|---|
| `tbData` | `TB[]` sorted by tb | saveData (145) | saveData (read-modify-write); load is elsewhere |
| `tbDone` | `{ "<tb>|<key>": true }` | saveDone (174) | saveDone |
| `tbStage` | `{ "<tb>": StageRec }` | saveStage (246) | saveStage |
| `tbCur`, `tbRecv`, `tbCurBy`, `tbTab` | string | saveUi (190) | elsewhere |
| `tbTpl` | `{ tplKey: TplRec }` | tplSaveDraft 1226, tplRestore 1610, tplImportApply 1673 | tplRestore 1591 |
| `tbTplDel` | `{ tplKey: deletedAt }` | elsewhere | tplRestore 1591 |
| `tbOpts` / `tbOptsAn` | S.opts | elsewhere (key chosen by kOpts) | elsewhere |
| `tbAutoTab` / `tbAutoTabAn` | tab id | elsewhere (kAuto) | elsewhere |

sessionStorage (host page origin, per tab): `vbdlis-ln-dien-nhanh-hold` = `[[tb,hold],…]` (2523, saveHold); `vbdlis-ln-dien-nhanh-tpllast` = `{last:{k:{at}}, user:number}` (2525, saveTplLast).

### TB record (from TABS/buildValues/npData/fld paths)
```
{ tb: "<số TB>", soBienNhan, phuongXa?, quyTrinh?, diaChiTaiSan?, ghiChu?,
  dieuKienCapGiay?, dangKyLanDau? ('Tích'|'(không đổi)'),
  nguoiNop: { hoTen, soGiayTo, diaChi },
  chu: [{ hoTen, namSinh, ngaySinh?, gioiTinh ('Nam'|'Nữ'), soGiayTo, noiCap, diaChi,
          loaiDoiTuong?, danToc?, quocTich?, loaiGiayTo?, tuyChon? (người dùng chung) }],
  thua: [{ soThua, soTo, dienTich, dienTichPL?, mdsd, diaChi, thoiHan, nguonGoc }],
  giayTo: [string] }
```

### StageRec (`S.stage[tb]`); every field is optional
- Timestamps (ms) plus a `*By` field (auto|tay|don|suy|ds|qt|kq): `tn/tnBy`, `cv/cvBy`, `don/donBy`, `ld/ldBy`, `trk/trkBy`, `tra/traBy`, `quet/quetBy`, `xong/xongBy`
- `lech` (count of mismatched fields), `hoan {at, lyDo, ask?}`, `fwd {k:'cv'|'ld'|'trk'|'tra'|'iso'|'oth', at, bad?, tt?, user?}`
- Flags/timestamps: `tnClick`, `htClick`, `kq`, `kd`, `daDung`, `traMiss`, `sot`, `sotN`, `chk`, `chkTry`, `chkN`, `dsNo`, `ldUnk`
- Lists of `"tờ|thửa"` keys: `nhap`, `boQua`, `tonTai`, `bienDong`
- markStage('chua') deletes the whole list at 347–348.

### Template record (tplRec 1213)
`{key, name, base, scope:'modal'|'page', titleKey, dlg, items:[{label,nth,kind,key,kname,opts,multi,locked,by,loc,ctl,amb,ban,on,src:'tb'|'fix',val,uv,lostTb,vang?}], btns:[{text,key,nth,id,tip,row,rnth,ctx,pos,lock,off,on,ord,vang?}], at, kv:2}`

---

## 3. User-facing features defined or rendered in this region

Panel skeleton (640–662):

| id / selector | label | does | handler |
|---|---|---|---|
| header `.hd` | "VBDLIS Điền Nhanh – Lục Nam vLN-1.0.3" | drag to move (cursor:move) | elsewhere |
| `#miniAuto` | 🤖 / 🤖 BẬT | toggles 🤖 (shown only while minimised); state set in renderTop 1970 | 8822 / 11591 |
| `#rec` | ● | records user actions on VBDLIS and exports them to a file | elsewhere (~8306) |
| `#dock` | 📌 | docks the panel to the right edge at full height | elsewhere |
| `#min` | – | minimise | elsewhere |
| `#close` | × | hide (Alt+Q reopens) | elsewhere |
| `#optXa` | Xã/Phường (only "Xã Lục Nam") | commune | 8558 |
| `#optVaiTro` | Vai trò: Chuyên viên / Lãnh đạo | role | 8578 |
| `#prev`/`#tbSel`/`#next` | ‹ TB list › (with ○◐✓⏸ icon, name, parcel count, ⚠ trùng thửa) | select TB | elsewhere (renderTop fills the list) |
| `#tbStage` | Trạng thái: ○ Chưa xong / ◐ Đã nhập nhưng chưa xong / ✓ Xong / ⏸ Tạm hoãn | manual stage override; disabled while running | 7598, 8504 |
| `#stageInfo` | text with timestamps + 🤖 hold info; title with ISO times | status indicator | renderTop |
| `#progTxt` | "✓ n xong · ◐ … · ⏸ … · ○ … (n đã tiếp nhận) · con trỏ tiếp nhận: TB x" | counters | renderTop |
| `#scanQBtn` | 📎 0 | scan-file queue (DDK, TBXN) | 9163 / 10050 |
| `#bulkBtn` | ⚡ Soát loạt / BẬT | bulk check against the Danh sách hồ sơ thụ lý (hidden for LĐ) | 8805 |
| `#raChk` | 🔎 Rà ✓ | re-check every ✓ TB against the list | 8787 |
| `#nextTodo` | → TB chưa làm | go to the next TB not yet received | elsewhere (uses nextTodo) |
| `#progList` | ☰ Tiến độ | progress table / Excel export | 9156 |
| `#evt` | event banner | setEvt | — |
| `#scan` | Kiểm tra trang | doScan | elsewhere |
| `#dataBtn` | Dữ liệu | data dialog (paste TB data) | 9180 |
| `#runAll` | ▶ Chạy cả TB (becomes stop, class `.run.stop`) | full run | 2943 / 8752 |
| `#autoBtn` | 🤖 Tự động: TẮT / BẬT / ở tab khác | toggle 🤖 | 8822 |
| `#resetDone` | Xóa dấu ✓ | clears this TB's ✓ marks | 9181 |
| `#note` | ⚠ ghiChu / duplicate-parcel warning | renderTop | — |
| `#ldBox` | lãnh đạo panel | renderLd (13096) | — |
| `.tabs button[data-tab]` | Biên nhận, Chủ SD, Thửa đất, Giấy tờ, Trường | switch tab | elsewhere |
| `#split` | ••• | drag to resize the log (double-click resets) | elsewhere |
| `#status` | one-line status (5 s) | setStatus | — |
| `#result` | log area | setResult | — |
| `.rz.l`/`.rz.r`/`.dz` | ◣ ◢ / edge | resize the panel (double-click resets) | elsewhere |
| drag/drop (`.pn.drop`) | — | file drop onto the panel | elsewhere |

Tab **bn** (680–731): `fld` inputs with `data-path` (phuongXa, quyTrinh, soBienNhan, diaChiTaiSan, nguoiNop.hoTen/soGiayTo/diaChi) + copy buttons `data-copy`; `button[data-fill="bienNhan"]` "Điền vào màn hình tiếp nhận"; `#optThuaTN`; `#optAmBao`; `#optEnter`; `#optTuChu`; `#optTuHsq`; `#optTuQT`; `#optCtCV`; `#optCtLD`; `#optTocDo`; `#optLienMach`; `#optThuTT`; `#optTuISO`; `#optSangTB`. With no TB loaded, it shows a hint that the Lãnh đạo role does not need data.

Tab **chu** (732–753): selects `dieuKienCapGiay` (options: XD().dieuKien, 'Đủ điều kiện cấp giấy', 'Không đủ điều kiện cấp giấy', 'Không có nhu cầu cấp giấy', '(không đổi)'), `dangKyLanDau` ('Tích','(không đổi)'); per owner: hoTen, namSinh, gioiTinh (Nam/Nữ), soGiayTo, noiCap, diaChi + `button[data-fill="chu"][data-i]` "Điền chủ N (tự bấm “Thêm → Cá nhân”)".

Tab **thua** (754–774): `#dcChung`, `#thChung`, `#ngChung`, `#dcApply` "Áp dụng" (write to all parcels); per parcel: soThua, soTo, dienTich, mdsd, diaChi, thoiHan, nguonGoc inputs + `button[data-fill="thua"][data-i]` "Điền"/"✓ Điền".

Tab **gt** (776–785): `scanCardHtml()` (10040, elsewhere), `giayTo.i` inputs + `button[data-fill="gt"]`, `#gtAdd` "+ Thêm giấy tờ".

Tab **tr** (928–979): `#tplScan` "Lấy tất cả các trường trên màn hình đang mở"; draft card: `#tplAll` Tích hết, `#tplNone` Bỏ hết, field table (`data-tpl-on`, `data-tpl-src`, `data-tpl-val`, `data-tpl-rm`), button table (`data-tplb-on`, `data-tplb-ord`, `data-tplb-rm`), `data-tplidx` number box, `#tplSave` Lưu mẫu, `#tplFillNow` Điền ngay, `#tplCancel` Đóng; saved list: `data-tplfill` Điền, `data-tpledit` Sửa, `data-tpldel` Xóa; config: `#cfgExp` ⬇ Xuất cấu hình, `#cfgImpBtn` ⬆ Nạp cấu hình…, hidden `#cfgFile`; import preview (in #result): `#cfgAdd`, `#cfgAll`, `#cfgCancel`.

Other rendered controls: `#copyScan` "Sao chép kết quả" (2454); `button[data-act][data-tb]` confirmation buttons (actBtn 509).

Keyboard: **Alt+Q** (named in titles/messages 49, 642, 1238; the shortcut itself is defined in manifest/SW) toggles the panel. Inside the panel, every key/focus/clipboard event is stopped from propagating (667).

Attention indicators: action badge `'!'` (msg), tab title flashing `⏸ <text>` every 1 s, two-tone "ting".

---

## 4. Message protocol (this region)

| type | payload | response | purpose |
|---|---|---|---|
| `vbdlis-ln-shown` (54) | `{on:bool}` | ignored | SW remembers whether the panel is visible (for reopening after a reload with 🤖) |
| `vbdlis-ln-scan` (1081, 2408) | `{speed}` | `{ok, frames:[{dlg, scope:'modal'|'page', secKey, titleKey, winKey, title, heading, dlgText, items:[{label,nth,kind,key,kname,opts,multi,locked,by,loc,ctl,amb,full, control,value}], buttons:[{text,key,nth,id,tip,row,rnth,ctx,pos,lock,off}], cutItems, cutBtns, scopeName, frame}], error}` | list all fields and buttons in all frames |
| `vbdlis-ln-fill` (1457, 2361, 2369) | `{section: string | {tpl:true,base,per:[{titleKey,rows:[{key,label,nth,use:'off'|'tb'|'fix',vang}],extra:[{key,label,nth,kind,by,loc,ctl,vang}]}],scope,titleKey,strict}, values:{…}, speed}` | `{ok, frames:[{results:[{name,ok,value,msg,changed}], noScope, wrongScope, dup, opened, openerErr, scopeName, off[], tplSkip[], notes[], wrongWin}], error}` | fill a section (the filler may click "Thêm…" to open the window) |
| `vbdlis-ln-act` (2357, 2407, and every `act()` call) | `{action, ...extra, speed}` | `{ok, frames:[…]}`; `act()` returns frames | page actions. Seen here: `modalState` → `[{open,key,title,oid}]`; `dialogState` → `[{open,titles[],errs[]}]`; `answerDialog {rules,skip}` → `[{ok,learned,err,title,btn,open,own,text}]`; `tplClick {dry,token,scope,titleKey,base,btn}` / `{token}` → `[{ok,found,why,link}]`; `donRead` → `[{ok,maDon,chu,thua}]`; `probe` → `{frames:[{screen,known,items:[{name,ok,optional,why}]}]}` |
| `vbdlis-ln-beep` (2022) | `{kind}` | — | play the ting from the offscreen page when the page AudioContext is blocked |
| `vbdlis-ln-badge` (2057, 2064) | `{text:'!'|''}` | — | action badge |

`speed` is added to every message by `send()` (526). `act()` itself is defined at 2864.

DOM CustomEvents: `vbdlis-ln-ping` (document; 62 dispatch, 636 listen) for the liveness handshake; `vbdlis-ln-min` (dispatched on the old host at 66; listener elsewhere) minimises when 🤖 is on. Host attributes used as the IPC channel: `data-alive`, `data-ver`, `data-auto`.

---

## 5. VBDLIS page knowledge (keep verbatim)

Window/title regexes (all applied to `norm()` text):
- 845 `T_CHO = /^chon nguoi xu ly\b/` · 846 `T_QT = /^quy trinh xu ly\b/` · 847 `T_TRA = /^tra ho so\b/` · 848 `T_ISO = /^ket iso\b/`
- 2481 `THUA_MODAL = /^((them|moi|thong tin|chi tiet|cap nhat|sua) )*thua dat\b/`
- 2482 `THUA_ADD = /^them( moi)? thua dat\b/`
- 2483 `DON_MODAL = /^nhap don dang ky\b/` · 2619 `DON_WIN_SRC = '^nhap don dang ky\\b'`
- 2484 `CHU_MODAL = /^((thong tin|them|moi|cap nhat|sua|chi tiet) )*(ca nhan|chu su dung|nguoi su dung|chu so huu)\b/`
- 2512 `BD_WIN = /^chon giay chung nhan\b.*bien dong/` (window "Chọn giấy chứng nhận thực hiện biến động": press **Đóng**, never **Chọn**; hold the TB)
- 2513 `THUA_ANY_WIN = /^(them( moi)? thua dat|thong tin thua dat)\b/`
- 2485 `modalKey`: `x.key || norm(x.title).replace(/^[^a-z0-9]+/, '')`

Page message patterns:
- 2505 `LD_MOVED = /khong (co quyen|phai (nguoi|can bo)|con quyen|con thuoc|thuoc)|nguoi khac|da (duoc )?chuyen|da duoc xu ly/`
- 2506 `TRA_DONE = /da (duoc )?tra (ho so|ket qua)/`
- 2508 `THUA_EXISTS = /da ton tai|da co trong (he thong|co so du lieu|csdl)/`
- 2517 `THUA_DONG_Y = '^(?!.*giay to tuy than)(?=.*thua( |$))(?=.*(da ton tai|da co trong (he thong|co so du lieu|csdl)))'` (jconfirm text is concatenated, e.g. "thong baothua dat…")
- 2624 `SBN_USED = /da (duoc )?su dung cho ho so khac/`
- 2641 `FWD_Q_RE = /(xac nhan|ban co|co chac|chac chan|that su|co muon).*(chuyen|thuc thi)/`
- 2573 `TAUGHT_BAD = /loi|that bai|khong thanh cong|chua thanh cong|khong the|khong duoc|chua duoc|vui long|de nghi|kiem tra lai|khong hop le|chua ky so/`
- 2591 holdFree okRe: tra `/tra ho so/`, iso `/ket iso/`, else `/chuyen tiep|chuyen ho so|thuc thi/`; user button `/^(thuc hien|dong y)$/` or `'thuc thi'`
- 1744 `CLOSE_KEY = /^(dong|dong lai|dong cua so|huy|huy bo|thoat|bo qua|close|cancel|x)$/`; 1746 `/^sym:[×✕✖✗╳⨯]$/`, `/^icon:(fa|glyphicon|icon)-(times|close|remove|xmark)\b/`
- 790 `TPL_BAN = /^(ngay sinh|ngay cap|ngay het han)\b/`

Dialog auto-answer tables (`{re, btn}`):
- 2612 `LK3_DIALOGS = [{ re: 'lien ket 3 khoi.*tiep tuc', btn: ['Đồng ý', 'Có', 'OK'] }]`
- 2614 `AUTO_DIALOGS = [{ re: 'cap nhat (lai )?dia chi tai san', btn: 'Đồng ý' }, { re: 'giay to tuy than da ton tai', btn: 'Đồng ý' }, ...LK3_DIALOGS]`
- 2622 `LHS_DIALOGS = [...AUTO_DIALOGS, { re: '(xac nhan them moi ho so|that su muon them moi ho so)', btn: ['Đồng ý'] }]` (after Lưu hồ sơ)
- 2629 `TRA_DIALOGS` re: `'^(?!.*(vui long|khong the|khong duoc|that bai|khong thanh cong|(co|bi|gap|xay ra) loi|chua nhap|chua chon|bat buoc|khong co quyen|xoa)).*(xac nhan|ban co|co chac|chac chan|that su|co muon).*(tra ho so|tra ket qua|thuc hien)'`, btn `['Đồng ý', 'Có', 'OK', 'Xác nhận']`
- 2636 `TRA_DONE_DIALOGS` re: `'^(?!.*(vui long|khong the|khong duoc|that bai|khong thanh cong|(co|bi|gap|xay ra) loi)).*(thanh cong|da (duoc )?tra (ho so|ket qua))'`, btn `['Đóng', 'OK', 'Đồng ý']`
- 2644 `ISO_DIALOGS`: same as TRA_DIALOGS but ending `.*(ket iso|thuc hien)`
- 2651 `ISO_DONE_DIALOGS` re: `'^(?!.*(vui long|khong the|khong duoc|that bai|khong thanh cong|(co|bi|gap|xay ra) loi)).*(thanh cong|da ket iso)'`, btn `['Đóng', 'OK', 'Đồng ý']`
- 2655 `FWD_DIALOGS = [...AUTO_DIALOGS, { re: '(ban co chac|co chac chan|xac nhan|co muon).*(chuyen tiep|thuc thi|da xu ly|xu ly xong|hoan thanh|chuyen ho so)', btn: ['Đồng ý', 'Có', 'OK', 'Xác nhận'] }]`

Continuous-run classifiers: 2565 `NS_GLOBAL`, 2567 `NS_USER`, 2569 `NS_HARD`, 2571 `NS_STOP` (copy them literally from the file).

Tree-text parsing (Nhập đơn đăng ký tree): 2684 `CHU_GROUP`, 2685 `THUA_GROUP`, 2693 `/^[^\p{L}]*(?:ông|bà)\s*\/\s*(?:ông|bà)\s*:\s*/iu` (gender unset), 2694 `/^[^\p{L}]*(ông|bà|anh|chị|cô|bác)\s*:\s*/iu`, 2695 `/năm sinh\s*:?\s*(\d{4})/i`, 2700–2703 ID patterns (`\d{9,12}`, fallback `\d{12}|\d{9}`), 2704 `/địa chỉ\s*:\s*(.*?)(?:\s+-\s+số\s|$)/i`, 2725 purpose row `/^([A-ZĐ]{2,5}(?:\s*[+,]\s*[A-ZĐ]{2,5})*)\s*:\s*-?\s*(.*)$/`, 2732 parcel `/^(?:thửa(?:\s+đất)?(?:\s+số)?\s*)?([0-9A-Za-z/.-]+)\s*\(\s*([0-9A-Za-z/.-]+)\s*\)\s*(?:-|$)/i` (format `số thửa (số tờ)`). Example lines are quoted at 2668–2669 and 2682.

Receipt number: 2238 `/2959\s*\.\s*07444\b/`, 2243 `/kh\s*2959\.\d{5}\.(\d+[A-Za-z]?)\.(\d+[A-Za-z]?)/i`, output `KH2959.07444.<tờ>.<thửa>` (2247). winKey 799 `/kh\s*\d+(?:\s*[.\-]\s*\d+)+[.\-]*/g`; cleanTitle 831 `/KH\s*2959[\d.\-\s]*/gi`.

Area: normArea 2158–2162; pageNum 2168 `/^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/` (the page uses `,` thousands and `.` decimal).

Commune values (XA_DEF.np, 28–37): phuong `'7444'`, quyTrinh `'BNI_XA_KH2959_DK_KCG'`, nguonGoc `'3'`, datONguonGoc `'2'`, dieuKien `'3'` (select values), thoiHan `'năm 2076'`, datOThoiHan `'Lâu dài'`. VY strings at 14–25.

Account format example: `bgi.abc123_vy`; regexes `/\bbgi\.[\w.]+/i` (1509) and TAI_KHOAN (1489).

Timings:
- consume 120000 ms (515)
- tplTailDialog 3000 / 1200 ms × slowK, poll 300 ms, 900 ms after an answer (1296–1316)
- tplClicks: 4 answerDialog rounds with 900 ms, 1000 ms after each click (1342, 1387)
- tplChainExtras: 3 × 400 ms dialog check (1782)
- tplAutoSave 500 ms debounce; saveData 300 ms
- tplSigOf loop guard 20000 ms (1842); saveTplLast keeps 60000 ms
- pickFrame message "sau 15 giây cửa sổ chưa hiện" (2330, the filler's timeout)
- doFill 800 ms after the donDK change (2366)
- needYou flash 1000 ms, max 30 min (2073); setStatus 5000 ms
- `ldRecent` 15 min (2501); `WAIT_MAX_MS` 20 min; `ARM_MS` 1 h; `NS_MAX` 5
- SPEEDS (2466); Liền mạch comment (2469): 20 s→6 s, 30 s→8 s, 45 s→10 s, 3 min→6 s

Buttons/labels the automation relies on (texts in hints/titles): "Thêm → Cá nhân", "Thêm → Thửa đất", "Thêm thửa đất", "Lưu", "Lưu hồ sơ", "Lưu thông tin đăng ký", "Hoàn tất", "Đóng", "Xử lý hồ sơ", "Chuyển tiếp", "Thực thi", "Thực hiện", "Đồng ý", "Cập nhật", "Tải lên", "Trả hồ sơ", "Kết ISO", "Xử lý tác vụ", "Về trang tiếp nhận hồ sơ", "Đã xử lý", "Tên tài liệu muốn thêm", "Thông tin hồ sơ quét", "Danh sách hồ sơ thụ lý". Step names: "2. Chuyên viên", "3. Lãnh đạo UBND xã" (718). Task names: "Cập nhật dữ liệu pháp lý", "Lưu kho hồ sơ quét", "Tiếp nhận hồ sơ", "Nhập đăng ký", "Giấy tờ đính kèm".

---

## 6. Blocking dialogs

There are **no** `confirm()`, `prompt()` or `alert()` calls in lines 1–2780. Confirmations are non-blocking: `ask()` Errors carry `actHtml` buttons (504), `consume()` tokens last 2 min (512), and the config-import preview buttons are `cfgAdd`/`cfgAll`/`cfgCancel` (1654).

---

## 7. Rules from the user (as recorded in comments)

| line | rule |
|---|---|
| 20 | Residential parcels (ONT/ODT, 23/11): origin "có thu tiền", term "Lâu dài" |
| 42 | Lục Nam build always uses the Nghĩa Phương flow (Hộ gia đình + Chủ hộ, receipt number from the first parcel) |
| 103–104 | (04/12) Incognito window = lãnh đạo, normal window = chuyên viên: opts and the 🤖 tab are stored separately; TB data, progress and the file queue are shared |
| 110–112 | (1.0.3, 04/12) Accounts ctCV/ctLD/ctB4 are shared across both windows; fill only empty fields; never refill a field the user cleared |
| 127, 324, 369 | (23/11) ✓ Xong only once Trả hồ sơ succeeded; nhập đơn and lưu kho only record timestamps |
| 269–272 | (23/11) Four display states: ○ Chưa xong, ◐ Đã nhập nhưng chưa xong (after the LĐ hand-off), ✓ Xong, ⏸ Tạm hoãn |
| 277–278 | (23/11) Final stage not yet returned stays ◐ |
| 280 | (24/11) A ✓ TB still in the Danh sách hồ sơ thụ lý goes back to ◐ (flag `sot`) |
| 380 | (22/11) Trả hồ sơ success → TB ✓ Xong |
| 414–415 | (24/11) Un-holding a TB that was received but not handed to LĐ → 🤖 redoes it from the list |
| 789 | Never fill Ngày sinh, Ngày cấp, Ngày hết hạn (template rule) |
| 914 | (22/11) Every button can be ticked in the Trường tab |
| 1614 | (23/11) Export/import Trường config so each office can reuse its setup |
| 1727 | (23/11) "chỉ nhập chỗ ý": if a reception template exists, fields not in it are not filled |
| 1738 | (23/11) 🤖 runs the user-ticked template extras before the deciding button |
| 1743 | (23/11) Đóng/× buttons are skipped in the chain |
| 2188 | Ngày sinh is not filled (only Năm sinh), except Lục Nam fills the full dd/mm/yyyy when available |
| 2196 | Ngày cấp and Ngày hết hạn are not filled |
| 2262 | (23/11) ONT, ONT+CLN → ODT (but NP keeps ONT, 2265) |
| 2489–2493 | (22/11) 🤖 Tự động hết: auto-press the save/complete/forward buttons; stop on mismatch, unknown dialog or error; only on the tab where it was enabled |
| 2492, 2498 | (23/11) Kết ISO only with "Tự Kết ISO" (default off) |
| 2507 | (23/11) Parcel "đã tồn tại": answer the dialog, close the parcel window, skip that parcel |
| 2509–2511 | (29/11) "Chọn giấy chứng nhận thực hiện biến động": auto-hold the TB, record parcel + GCN, press Đóng (not Chọn), close without saving, move to another TB |
| 2514–2516 | (23/11) Parcel-exists dialog → press "Đồng ý", not "bỏ qua" |
| 2561–2565 | (24/11) Continuous 🤖: never stop for one TB (hold it and move on); stop only for untaught error popups or global errors |
| 2610–2611 | (24/11) "Liên kết 3 khối" warning at Kết ISO → Đồng ý and continue |
| 2625 | "bấm thực hiện rồi đồng ý" for Trả hồ sơ (one time only; error dialogs stop) |
| 718 | Forward only to the exact account name; 0 or 2 matching rows, or a different step → stop and ting |
| 728 | Chạy thử: preselect the person and stop at Thực thi / Trả hồ sơ |

---

## 8. Coupling hot spots (seams to cut)

| line(s) | what |
|---|---|
| 58–75, 630–638 | panel lifecycle, liveness and 🤖 state all ride on host DOM attributes (`data-alive`, `data-ver`, `data-auto`) and on document CustomEvents |
| 207–231 `viewTb` | automation-driven TB switch reads `root.activeElement` (whether the user is typing in the panel), then calls `render()` |
| 339–423 `markStage` | the core state transition ends with `renderTop()`; it also calls redoSet/setChainTb (automation) |
| 1235–1242 `tplDead`, 1251–1268 `tplAutoSave` | the storage layer writes `#result`/`#status` and checks `root.activeElement` before `render()` |
| 1288, 1329 (`tplFill`, `tplClicks`) | automation reads `host.isConnected` and `host.style.display==='none'` (is the panel hidden?) to decide whether to click page buttons |
| 1835 `tplSigOf` | the automation decision reads `S.tab==='tr'` and `pn.classList.contains('min')` (the panel tick editor is open) |
| 1847–1848 | the automation decision calls `setStatus` + `needYou` |
| 1855–1864 `autoWaitNote` | writes status and re-renders from inside the automation |
| 1886–2000 `renderTop` | mixes derived-state computation (counts, hold text, bulk summary) with DOM writes; also sets host `data-auto` |
| 2073 `needYou` timer | stops when `!host.isConnected` |
| 2116 `render` | calls `applyRunLock()` (UI lock tied to S.running) |
| 2340–2398 `doFill` | fill automation writes HTML log lines directly to `#result` and calls render/saveUi |
| 2402–2459 `doScan` | same: the probe result is rendered straight into `#result`, and `S.lastScan` is set for the copy button |
| 1635–1677 `tplImportFile`/`tplImportApply` | import logic writes HTML (with action buttons) into `#result` |
| 2541–2555 `setHold`/`dropHold` | hold-state changes call `renderTop()` |
| 2018–2078 beep/needYou | attention UI (AudioContext, document.title on the VBDLIS tab) is triggered from the engine; in the side panel it needs an engine→panel event |
| 526 `send` | adds `speed` from `S.opts.tocDo`; opts live only in the panel closure |
| 1817–1823 | `location` / `performance.timeOrigin` are page-context reads: they must stay in the engine |
| 2526–2539 | sessionStorage of the VBDLIS origin (hold, tplLast): engine side, per tab |
| 704–730 | checkbox `checked` state is rendered from `S.opts` (good), but the write-back handlers live elsewhere (8534–8692) |
| UI state inside `S` | `S` itself mixes UI state (tab, tplDraft, viewWant, cfgImp, autoWaitNote) with engine state (stage, autoHold, tplRan, toasts, ld, stopReq). It should be split |
