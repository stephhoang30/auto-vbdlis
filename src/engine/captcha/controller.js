/* Bộ điều khiển CAPTCHA thanh trượt của VBDLIS, chạy trong khung chính.
 * Dựa trên CART3R Slider CAPTCHA 1.1.1 (bộ giải 1.3.1) do người dùng cung cấp.
 * Ảnh chỉ được phân tích cục bộ trong trang; không gửi ảnh hay dữ liệu ra ngoài.
 * Bật/tắt do lớp nối của máy điền quyết định theo tùy chọn `tuCaptcha` của từng tab. */
(() => {
  "use strict";
  const VERSION = "1.1.1";
  if (globalThis.C4CaptchaExtension) return; // Never create a second watcher.
  const solver = globalThis.CaptchaSlider;
  const snapshots = globalThis.CaptchaSnapshot;
  const core = globalThis.CaptchaMatchCore;
  if (!solver || !snapshots || !core) throw new Error("Thiếu bộ xử lý CAPTCHA.");

  const SELECTOR = "#vbd-ajax-recaptcha";
  const CONFIG = Object.freeze({
    pollMs: 1000, backgroundPollMs: 3000, stableReads: 3, stableMs: 900,
    dismissalMs: 2500, minIntervalMs: 15000, maxBurst: 3,
    burstCooldownMs: 300000, maxHistory: 8, maxGestureMs: 5000
  });
  const originPattern = /^https?:$/.test(location.protocol)
    ? location.protocol + "//" + location.hostname + "/*" : null;
  const isMainFrame = window.top === window;
  const readers = new WeakMap();
  const state = {
    phase: "idle", message: "Đang chờ máy điền bật tự giải CAPTCHA.",
    autoEnabled: false, autoPersisted: false, widgetCount: 0,
    lastResult: null, lastAction: null, lastAttempt: null, attemptHistory: [], diagnostic: null,
    attempts: 0, lastAttemptAt: null, nextAttemptAt: null
  };
  let timer = null, suspended = false, epoch = 0;
  let actionBusy = false, pollBusy = false, actionAbort = null, actionKind = null;
  let candidate = null, absenceSince = null, burstAttempts = 0, cooldownUntil = 0;
  let localNextAt = 0, userHoldUntil = 0, lastAnalysis = null, uncertainSnapshot = null;
  const history = [];
  const events = [];

  function coded(code, message) { return Object.assign(new Error(message), {code}); }
  function errorInfo(error) {
    return {code: typeof error?.code === "string" ? error.code : "CAPTCHA_ERROR",
      message: String(error?.message || "Không thể xử lý CAPTCHA này.").slice(0, 1500)};
  }
  function copyReport(value) {
    if (value === undefined || value === null) return null;
    try { return JSON.parse(JSON.stringify(value)); }
    catch (_) { return {message: "Không thể tuần tự hóa chi tiết chẩn đoán này."}; }
  }
  function captureDiagnostic(extra = {}) {
    state.diagnostic = {...extra, lastAttempt: copyReport(state.lastAttempt),
      attemptHistory: copyReport(state.attemptHistory), events: [...events]};
  }
  function beginAttempt(automatic) {
    if (state.lastAttempt) {
      state.attemptHistory.unshift(copyReport(state.lastAttempt));
      state.attemptHistory.length = Math.min(state.attemptHistory.length, 3);
    }
    state.lastAttempt = {at: new Date().toISOString(), mode: automatic ? "auto" : "manual",
      stage: "analyzing", analysis: null, action: null, error: null, details: null};
    state.lastAction = null;
    captureDiagnostic();
  }
  function actionMessage(action) {
    const outcome = action?.siteOutcome;
    if (outcome?.status === "accepted") return "Trang báo xác thực thành công.";
    if (outcome?.status === "rejected") return "Trang báo thử lại sau khi kéo. "
      + (outcome.message || "Lượt này chưa được chấp nhận.");
    if (outcome?.status === "dismissed") return "Hộp CAPTCHA đã đóng; chưa có tín hiệu xác nhận thành công rõ ràng.";
    return action?.eventsSent
      ? "Đã thử kéo và kiểm tra phản hồi; chưa có xác nhận được website chấp nhận."
      : "Không gửi thao tác kéo. Cần kiểm tra vị trí và phản hồi của trang.";
  }
  function log(kind, message) {
    events.push({at: new Date().toISOString(), kind, message});
    if (events.length > 16) events.shift();
  }
  function setPhase(phase, message) { state.phase = phase; state.message = message; }
  function visibleRoots() {
    return Array.from(document.querySelectorAll(SELECTOR)).filter(node => {
      const rect = node.getBoundingClientRect(), style = getComputedStyle(node);
      return node.isConnected && rect.width > 0 && rect.height > 0
        && style.display !== "none" && style.visibility !== "hidden"
        && style.visibility !== "collapse" && Number(style.opacity || 1) !== 0;
    });
  }
  function status() {
    try { state.widgetCount = visibleRoots().length; } catch (_) { state.widgetCount = 0; }
    return {...state, originPattern, mainFrame: isMainFrame,
      backgroundTab: document.hidden === true,
      lastResult: state.lastResult ? {...state.lastResult} : null,
      lastAction: copyReport(state.lastAction), lastAttempt: copyReport(state.lastAttempt),
      attemptHistory: copyReport(state.attemptHistory), diagnostic: copyReport(state.diagnostic)};
  }
  function summarizeResult(result) {
    return Object.fromEntries(["status", "targetX", "targetY", "pieceDeltaCSS", "score", "margin", "reason"]
      .filter(key => result[key] !== undefined).map(key => [key, result[key]]));
  }
  function pixels(canvas) {
    if (!canvas?.isConnected || canvas.width < 5 || canvas.height < 5)
      throw coded("CANVAS_NOT_READY", "Ảnh CAPTCHA chưa vẽ xong.");
    if (canvas.width * canvas.height > 2000000)
      throw coded("CANVAS_TOO_LARGE", "Canvas này quá lớn để xử lý như CAPTCHA.");
    let reader = readers.get(canvas);
    if (!reader || reader.canvas.width !== canvas.width || reader.canvas.height !== canvas.height) {
      const copy = document.createElement("canvas");
      copy.width = canvas.width; copy.height = canvas.height;
      const context = copy.getContext("2d", {willReadFrequently: true});
      if (!context) throw coded("CANVAS_CONTEXT", "Không tạo được bộ đọc canvas.");
      reader = {canvas: copy, context}; readers.set(canvas, reader);
    }
    try {
      reader.context.clearRect(0, 0, canvas.width, canvas.height);
      reader.context.drawImage(canvas, 0, 0);
      return reader.context.getImageData(0, 0, canvas.width, canvas.height);
    } catch (error) {
      if (error.name === "SecurityError")
        throw coded("CANVAS_ACCESS_DENIED", "Trình duyệt không cho đọc pixel canvas này (CORS). Không thể tự xử lý ảnh này.");
      throw error;
    }
  }
  function sample(root) {
    const background = root.querySelector("canvas:not(.block)"), piece = root.querySelector("canvas.block");
    const track = root.querySelector(".sliderContainer"), handle = root.querySelector(".sliderContainer .slider");
    if (!background || !piece || !track || !handle)
      throw coded("WIDGET_UNSUPPORTED", "Chưa thấy đủ canvas và thanh kéo của loại CAPTCHA được hỗ trợ.");
    const bg = pixels(background), part = pixels(piece), alpha = core.alphaBounds(part);
    if (!alpha || alpha.width < 3 || alpha.height < 3 || alpha.fillRatio > 0.98)
      throw coded("PIECE_NOT_READY", "Mảnh ghép chưa có vùng trong suốt hợp lệ hoặc chưa vẽ xong.");
    const visibleGeometry = node => {
      if (!node?.isConnected) return null;
      const r = node.getBoundingClientRect(), style = getComputedStyle(node);
      const values = [r.left, r.top, r.width, r.height];
      return values.every(Number.isFinite) && r.width > 0 && r.height > 0
        && style.display !== "none" && style.visibility !== "hidden" ? values : null;
    };
    // Active/fail CSS can collapse the container while its positioned rail stays visible.
    const trackGeometry = visibleGeometry(track.querySelector?.(".sliderbg")) || visibleGeometry(track);
    const parts = [visibleGeometry(background), visibleGeometry(piece), trackGeometry, visibleGeometry(handle)];
    if (parts.some(part => !part)) throw coded("WIDGET_HIDDEN", "Thanh kéo hoặc ảnh đang bị ẩn.");
    return {bg, part, alpha, geometry: parts.flat()};
  }
  function baseline(current) {
    return {bg: snapshots.capture(current.bg), part: snapshots.capture(current.part),
      alpha: {...current.alpha}, geometry: [...current.geometry]};
  }
  function comparison(base, current) {
    const bg = snapshots.compare(base.bg, current.bg, {role: "background"});
    const part = snapshots.compare(base.part, current.part, {role: "piece"});
    const alphaSame = ["x", "y", "width", "height"].every(k => base.alpha[k] === current.alpha[k]);
    return {same: bg.ok && part.ok && alphaSame, bg, part};
  }
  function geometrySame(base, current) {
    return base.geometry.every((value, i) => Math.abs(value - current.geometry[i]) <= 0.75);
  }
  function newScene(check) {
    if (check.same) return false;
    // A failed equality check alone is NOT proof of a new challenge.
    const b = check.bg.whole, p = check.part.whole;
    return !!b && ((b.meanMaxChannelDiff > 6 && b.fractionOver8 > 0.08)
      || (!!p && p.alphaIoU < 0.85 && b.fractionOver8 > 0.01));
  }
  function stopTimer() { clearTimeout(timer); timer = null; }
  function schedule(delay) {
    stopTimer();
    if (!state.autoEnabled || suspended) return;
    timer = setTimeout(async () => {
      timer = null;
      try { await tick(); }
      catch (error) {
        const info = errorInfo(error);
        setPhase("blocked", info.message);
        captureDiagnostic({error: info, details: copyReport(error?.details)});
        localNextAt = Math.max(localNextAt, Date.now() + CONFIG.minIntervalMs);
        state.nextAttemptAt = Math.max(localNextAt, cooldownUntil);
        if (/context invalidated|extension context/i.test(info.message)) {
          state.autoEnabled = false;
          setPhase("error", "Tiện ích vừa được cập nhật. Hãy tải lại tab để tiếp tục tự động.");
        }
      } finally { schedule(); }
    }, delay ?? (document.hidden ? CONFIG.backgroundPollMs : CONFIG.pollMs));
  }
  function enable(enabled, persisted = enabled) {
    state.autoPersisted = persisted;
    if (enabled && !isMainFrame)
      throw coded("AUTO_MAIN_FRAME_ONLY", "Chế độ liên tục hỗ trợ CAPTCHA trong khung chính. Với iframe, dùng nút Giải CAPTCHA.");
    if (state.autoEnabled === enabled) { if (enabled && !timer && !pollBusy) schedule(); return; }
    state.autoEnabled = enabled; epoch++; candidate = null; uncertainSnapshot = null;
    stopTimer();
    if (!enabled && actionKind === "auto") actionAbort?.abort();
    if (!actionBusy) setPhase(enabled ? "waiting" : "idle", enabled
      ? "Đang theo dõi CAPTCHA; sẽ tự giải khi hộp hiện ổn định."
      : "Đã tắt tự giải CAPTCHA. Bạn vẫn có thể bấm Giải CAPTCHA trong bảng bên.");
    else if (!enabled) state.message = "Đang dừng tự động và kết thúc thao tác đang chạy…";
    log(enabled ? "auto_on" : "auto_off", state.message);
    if (enabled) schedule(300);
  }
  // Lớp nối của máy điền gọi hàm này mỗi khi tùy chọn `tuCaptcha` của tab đổi.
  function setEnabled(enabled) {
    enable(!!enabled && isMainFrame, !!enabled);
    return status();
  }
  function consume(current, analysis) {
    const now = Date.now();
    const entry = {snapshot: baseline(current), result: analysis ? summarizeResult(analysis) : null, at: now};
    history.push(entry);
    if (history.length > CONFIG.maxHistory) history.shift();
    state.attempts++; state.lastAttemptAt = now; burstAttempts++;
    localNextAt = now + (burstAttempts === 2 ? 30000 : CONFIG.minIntervalMs);
    if (burstAttempts >= CONFIG.maxBurst) cooldownUntil = now + CONFIG.burstCooldownMs;
    state.nextAttemptAt = Math.max(localNextAt, cooldownUntil) || null;
    uncertainSnapshot = null;
    log("attempt", `Lần ${state.attempts}; chưa có xác nhận được website chấp nhận.`);
  }
  async function attempt(automatic, expectedCandidate = null) {
    if (actionBusy) throw coded("BUSY", "Đang có một thao tác. Chờ thao tác kết thúc.");
    actionBusy = true; actionKind = automatic ? "auto" : "manual";
    actionAbort = new AbortController();
    const currentEpoch = epoch;
    let recordStarted = false;
    stopTimer(); candidate = null;
    try {
      if (automatic) {
        setPhase("analyzing", "Đang kiểm tra nhịp xử lý tự động…");
        // Nhịp nghỉ giữa các lượt do chính bộ điều khiển giữ (15 giây/lượt, tối đa 3 lượt
        // liên tiếp rồi nghỉ 5 phút); auto-vbdlis không cần hỏi quyền ở bộ chạy nền.
        if (currentEpoch !== epoch || !state.autoEnabled || suspended) return;
      }
      const roots = visibleRoots();
      if (roots.length !== 1) throw coded("WIDGET_COUNT", "Cần đúng một CAPTCHA đang hiển thị để xử lý.");
      const current = sample(roots[0]);
      if (automatic && expectedCandidate
          && (!comparison(expectedCandidate, current).same || !geometrySame(expectedCandidate, current))) {
        setPhase("waiting", "Ảnh vừa thay đổi trong lúc kiểm tra. Đang chờ ảnh ổn định trở lại.");
        return;
      }
      setPhase("analyzing", "Đang tìm vị trí mảnh ghép trên ảnh hiện tại…");
      beginAttempt(automatic); recordStarted = true;
      // Fresh analysis and its snapshot are in the same synchronous task.
      lastAnalysis = solver.analyze({preview: false});
      state.lastResult = summarizeResult(lastAnalysis);
      state.lastAttempt.analysis = {...state.lastResult};
      consume(current, lastAnalysis); // An exception/failed gesture never grants an immediate retry.
      if (lastAnalysis.status !== "ok")
        throw coded("MATCH_AMBIGUOUS", lastAnalysis.reason || "Vị trí chưa đủ rõ ràng; chờ ảnh khác hoặc kiểm tra thủ công.");
      if (actionAbort.signal.aborted) throw coded("CAPTCHA_CANCELLED", "Đã dừng thao tác tự động.");
      setPhase("dragging", "Đang kéo mảnh ghép theo vị trí vừa phân tích…");
      state.lastAttempt.stage = "dragging";
      const action = await solver.drag(lastAnalysis, {signal: actionAbort.signal, maxGestureMs: CONFIG.maxGestureMs});
      state.lastAction = copyReport(action);
      Object.assign(state.lastAttempt, {stage: action.stage || "completed", action: copyReport(action),
        completedAt: new Date().toISOString()});
      const rejected = action.siteOutcome?.status === "rejected";
      setPhase(rejected ? "blocked" : "attempted", actionMessage(action));
      if (rejected) {
        log("site_rejected", action.siteOutcome.message || "Trang báo thử lại sau khi thả chuột.");
      }
      captureDiagnostic();
      return action;
    } catch (error) {
      const info = errorInfo(error);
      if (recordStarted) {
        const action = error?.details?.action;
        if (action && typeof action === "object") state.lastAction = copyReport(action);
        Object.assign(state.lastAttempt, {stage: action?.stage || state.lastAttempt.stage,
          action: copyReport(action), error: info, details: copyReport(error?.details),
          completedAt: new Date().toISOString()});
      }
      setPhase(info.code === "CAPTCHA_CANCELLED" ? "idle" : "blocked", info.message);
      log("error", info.message);
      captureDiagnostic({error: info, details: copyReport(error?.details)});
      // Read errors may precede consume(); still back off rather than hammering the canvas.
      localNextAt = Math.max(localNextAt, Date.now() + CONFIG.minIntervalMs);
      if (["CAPTCHA_NO_MOVEMENT", "CAPTCHA_GESTURE_TIMEOUT"].includes(info.code)) {
        cooldownUntil = Math.max(cooldownUntil, Date.now() + CONFIG.burstCooldownMs);
      }
      state.nextAttemptAt = Math.max(localNextAt, cooldownUntil);
      throw error;
    } finally {
      actionBusy = false; actionAbort = null; actionKind = null;
      if (automatic && !state.autoEnabled) setPhase("idle", "Đã dừng tự động. Không bắt đầu lần kéo mới.");
      if (!pollBusy) schedule();
    }
  }
  async function tick() {
    if (pollBusy || actionBusy || suspended || !state.autoEnabled) return;
    pollBusy = true;
    try {
      const now = Date.now(), roots = visibleRoots();
      state.widgetCount = roots.length;
      if (!roots.length) {
        candidate = null;
        if (absenceSince === null) absenceSince = now;
        if (now - absenceSince >= CONFIG.dismissalMs) {
          history.length = 0; burstAttempts = 0; cooldownUntil = 0; uncertainSnapshot = null;
        }
        setPhase("waiting", "Đang theo dõi liên tục; chưa có CAPTCHA đang hiển thị.");
        return;
      }
      absenceSince = null;
      if (roots.length !== 1) {
        candidate = null;
        setPhase("blocked", "Có nhiều CAPTCHA đang mở. Đang chờ chỉ còn một hộp để xử lý.");
        return;
      }
      if (now < userHoldUntil) {
        candidate = null;
        setPhase("waiting", "Đang nhường thao tác cho bạn; tự động tiếp tục sau ít giây.");
        return;
      }
      if (cooldownUntil && now >= cooldownUntil) { burstAttempts = 0; cooldownUntil = 0; }
      const nextAt = Math.max(localNextAt, cooldownUntil);
      if (now < nextAt) {
        state.nextAttemptAt = nextAt;
        setPhase("waiting", `Đang nghỉ ${Math.ceil((nextAt - now) / 1000)} giây; chỉ thử lại khi có ảnh khác ổn định.`);
        return;
      }
      state.nextAttemptAt = null;
      const current = sample(roots[0]);
      if (history.some(entry => comparison(entry.snapshot, current).same)) {
        candidate = null;
        setPhase("waiting", "Ảnh này đã được thử. Đang chờ hộp đóng hoặc có CAPTCHA mới; không kéo lặp ảnh cũ.");
        return;
      }
      if (!candidate || !comparison(candidate.snapshot, current).same || !geometrySame(candidate.snapshot, current)) {
        candidate = {snapshot: baseline(current), reads: 1, since: now};
        setPhase("waiting", "Đã thấy CAPTCHA; đang chờ ảnh và thanh kéo ổn định…");
        return;
      }
      candidate.reads++;
      if (candidate.reads < CONFIG.stableReads || now - candidate.since < CONFIG.stableMs) return;
      if (history.length) {
        const previous = history[history.length - 1];
        if (!newScene(comparison(previous.snapshot, current))) {
          // Small animation differences must not create an endless retry loop.
          if (uncertainSnapshot && comparison(uncertainSnapshot, current).same) {
            setPhase("waiting", "Ảnh có thay đổi nhỏ nhưng chưa xác định được CAPTCHA mới. Đang chờ.");
            return;
          }
          const fresh = solver.analyze({preview: false});
          lastAnalysis = fresh; state.lastResult = summarizeResult(fresh);
          const sameResolution = previous.snapshot.bg.width === current.bg.width
            && previous.snapshot.bg.height === current.bg.height;
          const targetMoved = sameResolution && fresh.status === "ok" && previous.result?.status === "ok"
            && (Math.abs(fresh.targetX - previous.result.targetX) >= 3 || Math.abs(fresh.targetY - previous.result.targetY) >= 3);
          if (!targetMoved) {
            uncertainSnapshot = baseline(current);
            setPhase("waiting", "Chưa xác nhận được ảnh mới hoặc vị trí mới. Không thử lại chỉ vì nhiễu pixel.");
            return;
          }
        }
      }
      await attempt(true, candidate.snapshot);
    } finally { pollBusy = false; }
  }
  async function handle(request) {
    try {
      switch (request?.command) {
        case "status": return {ok: true, state: status()};
        case "solve": await attempt(false); break;
        case "clear": solver.clearPreview(); break;
        case "analyze":
        case "diagnose": {
          if (actionBusy) throw coded("BUSY", "Chờ thao tác đang chạy kết thúc.");
          userHoldUntil = Date.now() + 15000; candidate = null;
          if (request.command === "analyze" || !lastAnalysis) {
            lastAnalysis = solver.analyze({preview: request.command === "analyze"});
            state.lastResult = summarizeResult(lastAnalysis);
          }
          if (request.command === "diagnose") {
            // Current pixels may already belong to a refreshed challenge. Keep the completed
            // gesture's frozen diagnostic separately instead of overwriting its cause.
            let canvas, canvasError;
            try { canvas = solver.diagnose(lastAnalysis); }
            catch (error) { canvasError = {error: errorInfo(error), details: copyReport(error?.details)}; }
            captureDiagnostic({...(canvas ? {canvas} : {}), ...(canvasError ? {canvasError} : {}),
              inspectedAt: new Date().toISOString(),
              auto: {enabled: state.autoEnabled, burstAttempts, nextAt: Math.max(localNextAt, cooldownUntil), config: CONFIG}});
          }
          setPhase(lastAnalysis.status === "ok" ? "ready" : "blocked", request.command === "analyze"
            ? "Đã đánh dấu vị trí dự đoán. Chưa gửi thao tác kéo."
            : "Đã lấy chẩn đoán. Chưa gửi thêm thao tác kéo.");
          break;
        }
        default: throw coded("UNKNOWN_COMMAND", "Lệnh không được hỗ trợ.");
      }
      return {ok: true, state: status()};
    } catch (error) {
      const info = errorInfo(error);
      return {ok: false, state: status(), error: info};
    }
  }

  globalThis.C4CaptchaExtension = Object.freeze({version: VERSION, status, handle, setEnabled});
  for (const name of ["pointerdown", "mousedown", "keydown"]) {
    document.addEventListener(name, event => {
      if (event.isTrusted) {
        userHoldUntil = Date.now() + 5000; candidate = null;
        if (actionKind === "auto") actionAbort?.abort();
      }
    }, {capture: true, passive: true});
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state.autoEnabled && !actionBusy && !pollBusy) schedule(250);
  });
  window.addEventListener("pagehide", () => {
    suspended = true; epoch++; stopTimer(); actionAbort?.abort(); candidate = null;
  });
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    suspended = false;
    schedule(300);
  });
})();
