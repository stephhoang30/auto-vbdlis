/* CART3R Slider CAPTCHA extension: locally bundled solver v1.3.1. */
/* Canvas alpha-outline matching. No DOM, network, input simulation, or dependencies.
 * targetX/Y refer to the UNPADDED alpha-bounds top-left in background bitmap pixels.
 * sourceX/Y use those same coordinates; scaleX/Y map piece pixels to background pixels.
 * direction 'any' and 'both' are aliases. A unique unchallenged candidate stays ambiguous.
 * Scores measure image similarity, not CAPTCHA acceptance or success probability.
 */
(function (scope) {
  'use strict';
  function validate(image, label) {
    if (!image || !Number.isSafeInteger(image.width) || !Number.isSafeInteger(image.height) ||
        image.width < 1 || image.height < 1 || image.width * image.height > 16777216 ||
        !image.data || image.data.length !== image.width * image.height * 4)
      throw new TypeError(label + ': expected a nonempty RGBA ImageData-like buffer (at most 16M pixels).');
  }
  function alphaBounds(image, threshold = 64) {
    validate(image, 'piece');
    if (!Number.isFinite(threshold) || threshold < 1 || threshold > 255)
      throw new RangeError('alpha threshold must be between 1 and 255.');
    let left = image.width, top = image.height, right = -1, bottom = -1, count = 0;
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
      if (image.data[(y * image.width + x) * 4 + 3] < threshold) continue;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y); count++;
    }
    return count ? { x: left, y: top, width: right - left + 1, height: bottom - top + 1,
      opaquePixels: count, fillRatio: count / ((right - left + 1) * (bottom - top + 1)) } : null;
  }
  function blur(input, width, height) {
    const tmp = new Float32Array(input.length), out = new Float32Array(input.length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const k = y * width + x;
      tmp[k] = (input[y * width + Math.max(0, x - 1)] + 2 * input[k] +
        input[y * width + Math.min(width - 1, x + 1)]) * 0.25;
    }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const k = y * width + x;
      out[k] = (tmp[Math.max(0, y - 1) * width + x] + 2 * tmp[k] +
        tmp[Math.min(height - 1, y + 1) * width + x]) * 0.25;
    }
    return out;
  }
  function gradients(input, width, height) {
    const gx = new Float32Array(input.length), gy = new Float32Array(input.length);
    const magnitude = new Float32Array(input.length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const l = Math.max(0, x - 1), r = Math.min(width - 1, x + 1);
      const u = Math.max(0, y - 1) * width, d = Math.min(height - 1, y + 1) * width;
      const row = y * width, k = row + x;
      gx[k] = input[u + r] + 2 * input[row + r] + input[d + r] - input[u + l] - 2 * input[row + l] - input[d + l];
      gy[k] = input[d + l] + 2 * input[d + x] + input[d + r] - input[u + l] - 2 * input[u + x] - input[u + r];
      magnitude[k] = Math.hypot(gx[k], gy[k]);
    }
    return { gx, gy, magnitude };
  }
  function integral(values, width, height, squared) {
    const stride = width + 1, result = new Float64Array(stride * (height + 1));
    for (let y = 0; y < height; y++) {
      let sum = 0;
      for (let x = 0; x < width; x++) {
        const v = values[y * width + x]; sum += squared ? v * v : v;
        result[(y + 1) * stride + x + 1] = result[y * stride + x + 1] + sum;
      }
    }
    return result;
  }
  function regionSum(integralImage, stride, x, y, width, height) {
    return integralImage[(y + height) * stride + x + width] - integralImage[y * stride + x + width] -
      integralImage[(y + height) * stride + x] + integralImage[y * stride + x];
  }
  function solve(background, piece, options = {}) {
    validate(background, 'background'); validate(piece, 'piece');
    const opt = Object.assign({ scaleX: 1, scaleY: 1, sourceX: 0, sourceY: 0,
      verticalTolerance: 5, direction: 'right', minScore: 0.18, minMargin: 0.03 }, options);
    for (const key of ['scaleX', 'scaleY', 'sourceX', 'sourceY', 'verticalTolerance', 'minScore', 'minMargin'])
      if (!Number.isFinite(opt[key])) throw new TypeError(key + ' must be a finite number.');
    if (opt.scaleX <= 0 || opt.scaleY <= 0 || opt.verticalTolerance < 0 ||
        opt.minScore < 0 || opt.minScore > 1 || opt.minMargin < 0 || opt.minMargin > 1 ||
        !['right', 'left', 'both', 'any'].includes(opt.direction)) throw new RangeError('Invalid matcher options.');
    const bounds = alphaBounds(piece), width = bounds ? Math.max(1, Math.round(bounds.width * opt.scaleX)) : 0;
    const height = bounds ? Math.max(1, Math.round(bounds.height * opt.scaleY)) : 0;
    const result = { targetX: null, targetY: null, width, height, sourceX: opt.sourceX, sourceY: opt.sourceY,
      dx: null, dy: null, score: 0, margin: null, status: 'unsupported', alternatives: [], alphaBounds: bounds };
    if (!bounds || bounds.opaquePixels < 16 || bounds.width < 4 || bounds.height < 4) {
      result.reason = 'No sufficiently large opaque silhouette was found.'; return result;
    }
    if (bounds.fillRatio >= 0.985) {
      result.reason = 'The alpha mask is an opaque rectangle; it does not expose a useful puzzle outline.'; return result;
    }
    const W = background.width, H = background.height;
    let x0 = 0, x1 = W - width;
    if (opt.direction === 'right') x0 = Math.max(0, Math.ceil(opt.sourceX));
    if (opt.direction === 'left') x1 = Math.min(x1, Math.floor(opt.sourceX));
    const y0 = Math.max(0, Math.ceil(opt.sourceY - opt.verticalTolerance));
    const y1 = Math.min(H - height, Math.floor(opt.sourceY + opt.verticalTolerance));
    if (width > W || height > H || x0 > x1 || y0 > y1) {
      result.status = 'no-candidates'; result.reason = 'No placements fit the image and search constraints.'; return result;
    }
    // Zero-padding precedes mask differentiation, preserving contours touching its crop boundary.
    const pad = 3, tw = width + 2 * pad, th = height + 2 * pad;
    const mask = new Float32Array(tw * th);
    const alphaAt = (x, y) => piece.data[((bounds.y + Math.max(0, Math.min(bounds.height - 1, y))) * piece.width +
      bounds.x + Math.max(0, Math.min(bounds.width - 1, x))) * 4 + 3] >= 64 ? 1 : 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const sx = (x + 0.5) * bounds.width / width - 0.5, sy = (y + 0.5) * bounds.height / height - 0.5;
      const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
      mask[(y + pad) * tw + x + pad] = (1 - fy) * ((1 - fx) * alphaAt(ix, iy) + fx * alphaAt(ix + 1, iy)) +
        fy * ((1 - fx) * alphaAt(ix, iy + 1) + fx * alphaAt(ix + 1, iy + 1));
    }
    const template = gradients(blur(mask, tw, th), tw, th), gray = new Float32Array(W * H);
    for (let i = 0; i < gray.length; i++) gray[i] = (0.2126 * background.data[4 * i] +
      0.7152 * background.data[4 * i + 1] + 0.0722 * background.data[4 * i + 2]) / 255;
    const bg = gradients(blur(gray, W, H), W, H), bw = W + 2 * pad, bh = H + 2 * pad;
    const mag = new Float32Array(bw * bh), gx = new Float32Array(bw * bh), gy = new Float32Array(bw * bh);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, j = (y + pad) * bw + x + pad;
      mag[j] = bg.magnitude[i]; gx[j] = bg.gx[i]; gy[j] = bg.gy[i];
    }
    const sums = integral(mag, bw, bh, false), squares = integral(mag, bw, bh, true);
    const samples = [], n = tw * th;
    let maxMagnitude = 0, sumT = 0, sumT2 = 0;
    for (const v of template.magnitude) maxMagnitude = Math.max(maxMagnitude, v);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      const i = y * tw + x, value = template.magnitude[i];
      if (value < maxMagnitude * 0.06 || value === 0) continue;
      samples.push({ offset: y * bw + x, value, gx: template.gx[i], gy: template.gy[i] });
      sumT += value; sumT2 += value * value;
    }
    const varianceT = sumT2 - sumT * sumT / n;
    if (samples.length < 12 || varianceT <= 1e-12) {
      result.reason = 'The silhouette has insufficient edge variation.'; return result;
    }
    const candidates = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const sumB = regionSum(sums, bw + 1, x, y, tw, th);
      const varianceB = regionSum(squares, bw + 1, x, y, tw, th) - sumB * sumB / n;
      if (varianceB <= 1e-12) continue;
      let dot = 0, aligned = 0; const origin = y * bw + x;
      for (const sample of samples) {
        const i = origin + sample.offset;
        dot += sample.value * mag[i];
        aligned += Math.abs(sample.gx * gx[i] + sample.gy * gy[i]);
      }
      const ncc = (dot - sumT * sumB / n) / Math.sqrt(varianceT * varianceB);
      const orientation = dot > 1e-12 ? Math.min(1, aligned / dot) : 0;
      const score = Math.max(0, Math.min(1, ncc)) * (0.5 + 0.5 * orientation);
      if (Number.isFinite(score)) candidates.push({ x, y, score });
    }
    if (!candidates.length) {
      result.status = 'no-candidates'; result.reason = 'The search area has no finite edge-contrast candidates.'; return result;
    }
    candidates.sort((a, b) => b.score - a.score || Math.abs(a.y - opt.sourceY) - Math.abs(b.y - opt.sourceY) || a.x - b.x);
    const best = candidates[0], peaks = [best], radius = Math.max(3, Math.round(Math.min(width, height) * 0.28));
    for (const candidate of candidates) {
      if (peaks.every(p => Math.hypot(p.x - candidate.x, p.y - candidate.y) >= radius)) peaks.push(candidate);
      if (peaks.length === 4) break;
    }
    result.targetX = best.x; result.targetY = best.y; result.dx = best.x - opt.sourceX; result.dy = best.y - opt.sourceY;
    result.score = best.score; result.margin = peaks[1] ? best.score - peaks[1].score : null;
    result.alternatives = peaks.slice(1).map(p => ({ targetX: p.x, targetY: p.y, score: p.score }));
    result.status = result.margin !== null && result.score >= opt.minScore && result.margin >= opt.minMargin ? 'ok' : 'ambiguous';
    if (result.status !== 'ok') result.reason = result.margin === null ? 'Insufficient separated alternatives to assess match uniqueness.' :
      result.score < opt.minScore ? 'Outline match is too weak.' : 'Competing outline matches are insufficiently separated.';
    return result;
  }
  const api = { solve, alphaBounds };
  scope.CaptchaMatchCore = api;
  if (typeof module !== 'undefined' && module.exports && typeof document === 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* Fixed-baseline visual comparison for canvas readbacks. No DOM or network access.
 * Channel differences are in 0..255 units, with RGB premultiplied by alpha.
 * Snapshot storage is private; compare() never advances the baseline.
 */
(function (scope) {
  'use strict';
  const stored = new WeakMap();
  const TILE = 8;
  const LIMITS = Object.freeze({ mean: 1.5, fractionOver8: 0.002, tileMean: 3, alphaIoU: 0.995 });

  function validate(image, label) {
    const kind = image && Object.prototype.toString.call(image.data);
    if (!image || !Number.isSafeInteger(image.width) || !Number.isSafeInteger(image.height) ||
        image.width < 1 || image.height < 1 || image.width * image.height > 16777216 ||
        !['[object Uint8Array]', '[object Uint8ClampedArray]'].includes(kind) ||
        image.data.length !== image.width * image.height * 4) {
      throw new TypeError(label + ': expected an RGBA ImageData-like byte buffer, at most 16M pixels.');
    }
  }

  function hash(bytes) {
    let value = 2166136261;
    for (let i = 0; i < bytes.length; i++) value = Math.imul(value ^ bytes[i], 16777619);
    return value >>> 0;
  }

  function capture(image) {
    validate(image, 'capture');
    const data = new Uint8ClampedArray(image.data);
    // Return immutable metadata. The cloned pixels stay private, preventing baseline drift.
    const snapshot = Object.freeze({ width: image.width, height: image.height, hash: hash(data) });
    stored.set(snapshot, { width: image.width, height: image.height, data, hash: snapshot.hash });
    return snapshot;
  }

  function sameBytes(a, b) {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function regionBox(region, width, height) {
    if (!region || !['x', 'y', 'width', 'height'].every(key => Number.isFinite(region[key])) ||
        region.width <= 0 || region.height <= 0) throw new RangeError('Invalid comparison region.');
    const x = Math.max(0, Math.floor(region.x)), y = Math.max(0, Math.floor(region.y));
    const right = Math.min(width, Math.ceil(region.x + region.width));
    const bottom = Math.min(height, Math.ceil(region.y + region.height));
    if (right <= x || bottom <= y) throw new RangeError('Comparison region does not intersect the image.');
    return { x, y, width: right - x, height: bottom - y };
  }

  function metrics(before, after, box, exact) {
    const tilesWide = Math.ceil(box.width / TILE), tilesHigh = Math.ceil(box.height / TILE);
    const tileCount = new Uint32Array(tilesWide * tilesHigh);
    const tileRGB = new Float64Array(tileCount.length), tileAlpha = new Float64Array(tileCount.length);
    let visible = 0, changed = 0, over8 = 0, alphaOver8 = 0;
    let rgbSum = 0, alphaSum = 0, maxRGB = 0, maxAlpha = 0;
    let maskIntersection = 0, maskUnion = 0;
    for (let y = 0; y < box.height; y++) for (let x = 0; x < box.width; x++) {
      const index = ((y + box.y) * before.width + x + box.x) * 4;
      const aa = before.data[index + 3], ba = after.data[index + 3];
      const ma = aa >= 64, mb = ba >= 64;
      if (ma || mb) maskUnion++;
      if (ma && mb) maskIntersection++;
      // RGB under alpha=0 is invisible and can vary without changing the rendered canvas.
      if (aa === 0 && ba === 0) continue;
      visible++;
      const tile = Math.floor(y / TILE) * tilesWide + Math.floor(x / TILE);
      tileCount[tile]++;
      if (exact) continue;
      let difference = 0;
      for (let channel = 0; channel < 3; channel++) {
        difference = Math.max(difference,
          Math.abs(before.data[index + channel] * aa - after.data[index + channel] * ba) / 255);
      }
      const alphaDifference = Math.abs(aa - ba);
      rgbSum += difference; alphaSum += alphaDifference;
      maxRGB = Math.max(maxRGB, difference); maxAlpha = Math.max(maxAlpha, alphaDifference);
      if (difference > 0) changed++;
      if (difference > 8) over8++;
      if (alphaDifference > 8) alphaOver8++;
      tileRGB[tile] += difference; tileAlpha[tile] += alphaDifference;
    }
    let maxTileMean = 0, maxAlphaTileMean = 0;
    for (let i = 0; i < tileCount.length; i++) {
      if (!tileCount[i]) continue;
      maxTileMean = Math.max(maxTileMean, tileRGB[i] / tileCount[i]);
      maxAlphaTileMean = Math.max(maxAlphaTileMean, tileAlpha[i] / tileCount[i]);
    }
    const round = value => Math.round(value * 1e9) / 1e9;
    return { ...box, pixels: box.width * box.height, visiblePixels: visible,
      changedVisiblePixels: changed, meanMaxChannelDiff: round(visible ? rgbSum / visible : 0),
      maxChannelDiff: round(maxRGB), fractionOver8: round(visible ? over8 / visible : 0),
      maxTileMean: round(maxTileMean), alphaMeanDiff: round(visible ? alphaSum / visible : 0),
      alphaMaxDiff: maxAlpha, alphaFractionOver8: round(visible ? alphaOver8 / visible : 0),
      alphaMaxTileMean: round(maxAlphaTileMean),
      alphaIoU: round(maskUnion ? maskIntersection / maskUnion : 1),
      alphaMaskIntersection: maskIntersection, alphaMaskUnion: maskUnion,
      tileSize: TILE };
  }

  function rejection(stats) {
    if (stats.alphaIoU < LIMITS.alphaIoU || stats.alphaMeanDiff > LIMITS.mean ||
        stats.alphaFractionOver8 > LIMITS.fractionOver8 || stats.alphaMaxTileMean > LIMITS.tileMean) {
      return 'alpha_changed';
    }
    if (stats.maxTileMean > LIMITS.tileMean) return 'localized_visual_change';
    if (stats.meanMaxChannelDiff > LIMITS.mean || stats.fractionOver8 > LIMITS.fractionOver8) {
      return 'visible_pixels_changed';
    }
    return null;
  }

  function compare(snapshot, current, options = {}) {
    const baseline = snapshot && stored.get(snapshot);
    if (!baseline) throw new TypeError('snapshot must be the unchanged object returned by capture().');
    validate(current, 'current');
    if (!options || !['background', 'piece'].includes(options.role || 'background')) {
      throw new RangeError("role must be 'background' or 'piece'.");
    }
    if (baseline.width !== current.width || baseline.height !== current.height) {
      return { ok: false, exact: false, reason: 'dimensions_changed',
        whole: { beforeWidth: baseline.width, beforeHeight: baseline.height,
          currentWidth: current.width, currentHeight: current.height }, regions: [] };
    }
    const requested = options.regions === undefined ? [] : options.regions;
    if (!Array.isArray(requested)) throw new TypeError('regions must be an array.');
    const boxes = requested.map(region => regionBox(region, baseline.width, baseline.height));
    const exact = baseline.hash === hash(current.data) && sameBytes(baseline.data, current.data);
    const whole = metrics(baseline, current, { x: 0, y: 0, width: baseline.width, height: baseline.height }, exact);
    const regions = boxes.map(box => metrics(baseline, current, box, exact));
    const wholeReason = rejection(whole);
    const regionIndex = regions.findIndex(stats => rejection(stats) !== null);
    const reason = wholeReason || (regionIndex >= 0 ? 'region_' + regionIndex + '_' + rejection(regions[regionIndex]) :
      exact ? 'identical' : 'within_visual_tolerance');
    return { ok: !wholeReason && regionIndex < 0, exact, reason, whole, regions };
  }

  const api = Object.freeze({ capture, compare });
  scope.CaptchaSnapshot = api;
  if (typeof module !== 'undefined' && module.exports && typeof document === 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* Browser adapter. Bundled after canvas_match_core.js and canvas_snapshot.js. */
(() => {
  "use strict";
  const core = globalThis.CaptchaMatchCore;
  if (!core) throw new Error("Thiếu canvas_match_core.js.");
  const snapshots = globalThis.CaptchaSnapshot;
  if (!snapshots) throw new Error("Thiếu canvas_snapshot.js.");
  const analyses = new WeakMap();
  const readers = new WeakMap();
  const markers = [];
  let busy = false;
  let lastResult = null;
  let lastAction = null;

  function clearPreview() {
    for (const marker of markers.splice(0)) marker.remove();
  }

  function railMeasurement(track) {
    // The label can be the container's only in-flow child. Hiding it on
    // activation may collapse the container while this absolute rail stays put.
    const candidate = track.querySelector?.(".sliderbg");
    if (candidate?.isConnected) {
      const rect = candidate.getBoundingClientRect();
      const css = getComputedStyle(candidate);
      if (["left","top","width","height"].every(key => Number.isFinite(rect[key]))
          && rect.width > 0 && rect.height > 0 && css.display !== "none" && css.visibility !== "hidden") {
        return {rail:candidate,railSource:".sliderbg"};
      }
    }
    return {rail:track,railSource:".sliderContainer"};
  }

  function railUnchanged(record) {
    return record.rail.isConnected && (record.rail === record.track
      || record.track.querySelector?.(".sliderbg") === record.rail);
  }

  function rectValues(rect) {
    return Object.fromEntries(["left","top","width","height"].map(key => [key,rect[key]]));
  }

  function rectDifference(before, after) {
    return {before:rectValues(before),after:rectValues(after),
      delta:Object.fromEntries(["left","top","width","height"].map(key => [key,after[key]-before[key]]))};
  }

  function elements(selector) {
    if (typeof document === "undefined") throw new Error("Chạy analyze() trong Console của trang có CAPTCHA.");
    const visible = Array.from(document.querySelectorAll(selector)).filter(node => {
      const r = node.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(node).visibility !== "hidden";
    });
    if (visible.length !== 1) throw new Error(`Cần đúng một CAPTCHA đang hiển thị; tìm thấy ${visible.length} với ${selector}.`);
    const root = visible[0];
    const background = root.querySelector("canvas:not(.block)");
    const piece = root.querySelector("canvas.block");
    const track = root.querySelector(".sliderContainer");
    const handle = root.querySelector(".sliderContainer .slider");
    if (!background || !piece || !track || !handle) {
      throw new Error("Thiếu canvas nền, canvas.block, .sliderContainer hoặc .slider.");
    }
    return {root, background, piece, track, handle, ...railMeasurement(track)};
  }

  function readPixels(canvas) {
    if (!canvas.isConnected || canvas.width < 5 || canvas.height < 5) throw new Error("Canvas chưa sẵn sàng hoặc đã bị thay thế.");
    if (canvas.width * canvas.height > 2_000_000) throw new Error("Canvas quá lớn; chỉ chọn canvas của CAPTCHA.");
    let reader=readers.get(canvas);
    if(!reader || reader.canvas.width!==canvas.width || reader.canvas.height!==canvas.height) {
      const copy=document.createElement("canvas");
      copy.width=canvas.width;copy.height=canvas.height;
      const context=copy.getContext("2d",{willReadFrequently:true});
      if(!context)throw new Error("Không tạo được canvas 2D để đọc ảnh.");
      reader={canvas:copy,context};readers.set(canvas,reader);
    }
    try {
      // Read a private, frequently-read canvas; never reset or replace the site's canvas.
      // Drawing a tainted canvas still taints the copy; normal browser security applies.
      reader.context.clearRect(0,0,canvas.width,canvas.height);
      reader.context.drawImage(canvas,0,0);
      return reader.context.getImageData(0,0,canvas.width,canvas.height);
    } catch (error) {
      if (error.name === "SecurityError") {
        throw new Error("Trình duyệt không cho đọc pixel của canvas này (SecurityError/CORS). Có thể dùng bản Python với ảnh chụp.");
      }
      throw error;
    }
  }

  function inspectSnapshot(record, semantic=true) {
    const {root,background,piece,track,handle}=record;
    const connected=[root,background,piece,track,handle].every(node=>node.isConnected)
      &&root.querySelector("canvas:not(.block)")===background&&root.querySelector("canvas.block")===piece
      &&root.querySelector(".sliderContainer")===track&&root.querySelector(".sliderContainer .slider")===handle;
    if(!connected)return {ok:false,reason:"Phần tử CAPTCHA bị thay thế.",connected:false};
    if(!railUnchanged(record))return {ok:false,reason:"Phần thanh trượt dùng để đo đã bị thay thế.",connected:false,
      geometry:{measurementSource:record.railSource,reason:"rail_replaced"}};
    const bgNow=readPixels(background),pieceNow=readPixels(piece);
    const target=record.matchedTarget;
    const regions=Number.isFinite(target.x)&&Number.isFinite(target.y)
      ?[{x:target.x-3,y:target.y-3,width:record.result.width+6,height:record.result.height+6}]:[];
    const bgCheck=snapshots.compare(record.backgroundSnapshot,bgNow,{role:"background",regions});
    const pieceCheck=snapshots.compare(record.pieceSnapshot,pieceNow,{role:"piece"});
    const alphaNow=core.alphaBounds(pieceNow);
    const alphaSame=!!alphaNow&&["x","y","width","height"].every(key=>alphaNow[key]===record.alpha[key]);
    const report={ok:bgCheck.ok&&pieceCheck.ok&&alphaSame,connected:true,
      background:bgCheck,piece:pieceCheck,alphaBoundsUnchanged:alphaSame,
      alphaBefore:record.alpha,alphaNow,semantic:{checked:false}};
    if(!report.ok) {
      report.reason=!bgCheck.ok?"Nội dung ảnh nền thay đổi vượt dung sai.":!pieceCheck.ok?
        "Nội dung mảnh ghép thay đổi vượt dung sai.":"Biên alpha của mảnh ghép đã đổi.";
      return report;
    }
    const bg=geometry(background),block=geometry(piece);
    const sameScale=Math.abs(block.sx/bg.sx-record.templateScaleX)<=0.01
      &&Math.abs(block.sy/bg.sy-record.templateScaleY)<=0.01;
    if(!sameScale)return {...report,ok:false,reason:"Tỉ lệ hiển thị của mảnh ghép đã đổi."};
    if(semantic&&(!bgCheck.exact||!pieceCheck.exact)) {
      const fresh=core.solve(bgNow,pieceNow,record.matchOptions);
      const dx=Number.isFinite(fresh.targetX)?fresh.targetX-target.x:null;
      const dy=Number.isFinite(fresh.targetY)?fresh.targetY-target.y:null;
      const agrees=fresh.status==="ok"&&dx!==null&&dy!==null&&Math.abs(dx)<=1&&Math.abs(dy)<=1;
      report.semantic={checked:true,status:fresh.status,targetX:fresh.targetX,targetY:fresh.targetY,
        score:fresh.score,margin:fresh.margin,dx,dy,agrees};
      if(!agrees){report.ok=false;report.reason="Phân tích mới không xác nhận vị trí cũ trong dung sai 1 pixel.";}
    }
    if(report.ok)report.reason=bgCheck.exact&&pieceCheck.exact?"Ảnh không đổi.":"Sai khác pixel nhỏ; các kiểm tra đã đạt.";
    return report;
  }

  function showSnapshotReport(report) {
    const rows=["background","piece"].filter(key=>report[key]).map(key=>({
      canvas:key,exact:report[key].exact,accepted:report[key].ok,reason:report[key].reason,
      mean_diff:report[key].whole?.meanMaxChannelDiff,
      max_local_diff:report[key].whole?.maxTileMean,
      alpha_overlap:report[key].whole?.alphaIoU,
      target_mean_diff:report[key].regions?.[0]?.meanMaxChannelDiff
    }));
    if(rows.length)console.table(rows);
    console.info("Chẩn đoán ảnh:",report);
  }

  function assertSnapshotMatch(record,semantic,phase) {
    const report=inspectSnapshot(record,semantic);
    if(!report.ok) {
      showSnapshotReport(report);
      const error=new Error(`${phase}: ${report.reason} Chạy CaptchaSlider.diagnose() để xem chi tiết.`);
      error.code=report.geometry?.reason==="rail_replaced"?"CAPTCHA_GEOMETRY_CHANGED":"CAPTCHA_SNAPSHOT_CHANGED";
      error.details=report;throw error;
    }
    return report;
  }

  function diagnose(result=lastResult) {
    if(busy)throw new Error("Chờ thao tác kéo kết thúc trước khi chẩn đoán.");
    const record=result&&analyses.get(result);
    if(!record)throw new Error("Chạy CaptchaSlider.analyze() trước khi chẩn đoán.");
    try {
      const report=inspectSnapshot(record,true);showSnapshotReport(report);
      return {...report,lastAction:lastAction?{...lastAction}:null};
    } catch(error) {
      error.details={...(error.details&&typeof error.details==="object"?error.details:{}),
        lastAction:lastAction?{...lastAction}:null};
      throw error;
    }
  }

  function geometry(canvas) {
    const rect = canvas.getBoundingClientRect();
    const css = getComputedStyle(canvas);
    const number = key => Number.parseFloat(css[key]) || 0;
    const borderX = number("borderLeftWidth") + number("borderRightWidth");
    const borderY = number("borderTopWidth") + number("borderBottomWidth");
    const paddingX = number("paddingLeft") + number("paddingRight");
    const paddingY = number("paddingTop") + number("paddingBottom");
    const measuredWidth = number("width") || canvas.clientWidth;
    const measuredHeight = number("height") || canvas.clientHeight;
    const borderBoxWidth = css.boxSizing === "border-box" ? measuredWidth : measuredWidth + paddingX + borderX;
    const borderBoxHeight = css.boxSizing === "border-box" ? measuredHeight : measuredHeight + paddingY + borderY;
    const contentWidth = borderBoxWidth - paddingX - borderX;
    const contentHeight = borderBoxHeight - paddingY - borderY;
    if (rect.width <= 0 || rect.height <= 0 || contentWidth <= 0 || contentHeight <= 0) throw new Error("Canvas đang bị ẩn hoặc có kích thước không hợp lệ.");
    const transformX = rect.width / borderBoxWidth;
    const transformY = rect.height / borderBoxHeight;
    return {
      left: rect.left + (number("borderLeftWidth") + number("paddingLeft")) * transformX,
      top: rect.top + (number("borderTopWidth") + number("paddingTop")) * transformY,
      width: contentWidth * transformX,
      height: contentHeight * transformY,
      sx: contentWidth * transformX / canvas.width,
      sy: contentHeight * transformY / canvas.height,
    };
  }

  function marker(left, top, width, height, color, label) {
    const node = document.createElement("div");
    node.setAttribute("data-captcha-slider-preview", "");
    node.setAttribute("aria-hidden", "true");
    Object.assign(node.style, {
      position:"fixed", left:`${left}px`, top:`${top}px`, width:`${width}px`, height:`${height}px`,
      boxSizing:"border-box", border:`2px solid ${color}`, pointerEvents:"none", zIndex:"2147483646"
    });
    const caption = document.createElement("span");
    caption.textContent = label;
    Object.assign(caption.style, {
      position:"absolute", left:"-2px", top:"-23px", background:"#111827", color,
      font:"12px/18px monospace", padding:"1px 4px", whiteSpace:"nowrap"
    });
    node.append(caption);
    document.body.append(node);
    markers.push(node);
  }

  function preview(result) {
    const record = analyses.get(result);
    if (!record) throw new Error("Hãy dùng kết quả do CaptchaSlider.analyze() trả về.");
    clearPreview();
    if (!Number.isFinite(result.targetX)) return;
    const bg = geometry(record.background);
    const block = geometry(record.piece);
    const a = record.alpha;
    marker(block.left + a.x * block.sx, block.top + a.y * block.sy,
           a.width * block.sx, a.height * block.sy, "#00d9ff", "Mảnh ghép");
    marker(bg.left + result.targetX * bg.sx, bg.top + result.targetY * bg.sy,
           result.width * bg.sx, result.height * bg.sy, "#ffbf40", "Vị trí dự đoán");
  }

  function analyze(options = {}) {
    if (busy) throw new Error("Đang có một thao tác kéo; chờ thao tác kết thúc.");
    clearPreview();
    const widget = elements(options.selector || "#vbd-ajax-recaptcha");
    const backgroundPixels = readPixels(widget.background);
    const piecePixels = readPixels(widget.piece);
    const alpha = core.alphaBounds(piecePixels);
    if (!alpha || !alpha.width || !alpha.height) throw new Error("Canvas mảnh ghép trống hoặc chưa vẽ xong.");
    const bg = geometry(widget.background);
    const block = geometry(widget.piece);
    const sourceX = (block.left + alpha.x * block.sx - bg.left) / bg.sx;
    const sourceY = (block.top + alpha.y * block.sy - bg.top) / bg.sy;
    const matchOptions={
      scaleX:block.sx/bg.sx, scaleY:block.sy/bg.sy, sourceX, sourceY,
      verticalTolerance:options.verticalTolerance ?? 3,
      direction:options.direction ?? "right",
      minScore:options.minScore ?? 0.18,
      minMargin:options.minMargin ?? 0.03,
    };
    const matched=core.solve(backgroundPixels,piecePixels,matchOptions);
    const result = Object.freeze({...matched,
      backgroundSize:{width:widget.background.width,height:widget.background.height},
      pieceCanvasSize:{width:widget.piece.width,height:widget.piece.height},
      pieceDeltaCSS:Number.isFinite(matched.targetX) ? (matched.targetX-sourceX)*bg.sx : null,
      verticalDeltaCSS:Number.isFinite(matched.targetY) ? (matched.targetY-sourceY)*bg.sy : null,
      verification:"not_performed",
    });
    analyses.set(result, {...widget,alpha,result,matchOptions,
      matchedTarget:{x:matched.targetX,y:matched.targetY},
      backgroundSnapshot:snapshots.capture(backgroundPixels),pieceSnapshot:snapshots.capture(piecePixels),
      templateScaleX:block.sx/bg.sx,templateScaleY:block.sy/bg.sy});
    lastResult = result;
    console.table([{
      status:result.status,targetX:result.targetX,targetY:result.targetY,
      piece_dx_css:result.pieceDeltaCSS,score:result.score,margin:result.margin
    }]);
    if (options.preview !== false && Number.isFinite(result.targetX)) preview(result);
    if (result.status !== "ok") console.warn("Chưa đủ căn cứ để kéo:",result.reason || result.status);
    return result;
  }

  function controlError(code,message) {
    const error=new Error(message);error.code=code;return error;
  }

  function checkSignal(signal) {
    if(signal!=null && (typeof signal.aborted!=="boolean" || typeof signal.addEventListener!=="function"
        || typeof signal.removeEventListener!=="function")) throw new TypeError("signal phải là AbortSignal.");
    if(signal?.aborted) throw controlError("CAPTCHA_CANCELLED","Đã hủy thao tác CAPTCHA.");
  }

  function widgetSignals(record) {
    const classes=String(record.track.className||record.track.getAttribute?.("class")||"").split(/\s+/);
    const label=record.root.querySelector(".sliderText");
    const text=String(label?.textContent||"").trim().slice(0,180);
    const lower=text.toLocaleLowerCase();
    let visible=false;
    if(record.root.isConnected) {
      const rect=record.root.getBoundingClientRect();
      const style=getComputedStyle(record.root);
      visible=rect.width>0&&rect.height>0&&style.display!=="none"&&style.visibility!=="hidden";
    }
    return {visible,text,
      failClass:classes.includes("sliderContainer_fail"),
      successClass:classes.includes("sliderContainer_success"),
      failText:/^(thử lại|try again|failed|thất bại|không chính xác|không khớp)[.!…\s]*$/i.test(lower),
      successText:/^(xác thực thành công|thành công|verification successful|success|verified)[.!…\s]*$/i.test(lower)};
  }

  function outcomeObserver(record) {
    const initial=widgetSignals(record);
    const keys=["failClass","successClass","failText","successText"];
    const cleared=Object.fromEntries(keys.map(key=>[key,!initial[key]]));
    return {
      sample(afterRelease=false) {
        const now=widgetSignals(record);
        const fresh=key=>now[key]&&cleared[key];
        let outcome=null;
        if(afterRelease) {
          const failed=fresh("failClass")||fresh("failText");
          const passed=fresh("successClass")||fresh("successText");
          if(failed&&passed)outcome={status:"unverified",message:"Trang hiển thị tín hiệu thành công và thất bại không thống nhất."};
          else if(failed)outcome={status:"rejected",message:"Trang báo thử lại sau khi thả chuột.",evidence:now.text||"sliderContainer_fail"};
          else if(passed)outcome={status:"accepted",message:"Trang báo xác thực thành công.",evidence:now.text||"sliderContainer_success",scope:"widget_ui"};
          else if(!now.visible)outcome={status:"dismissed",message:"Hộp CAPTCHA đã đóng; chưa có tín hiệu xác nhận thành công riêng."};
        }
        for(const key of keys)if(!now[key])cleared[key]=true;
        return outcome;
      }
    };
  }

  async function drag(result = lastResult, options = {}) {
    const alreadyBusy=busy,startedAt=Date.now();
    const action={stage:"preflight",inputKind:options.inputType??"mouse",eventsSent:false,
      releaseSent:false,observedPieceDxCSS:null,pointerDxCSS:0,residualCSS:null,
      siteOutcome:{status:"unverified",message:"Chưa có phản hồi xác thực từ trang."}};
    try {
      const report=await dragInternal(result,options,action);
      report.elapsedMs=Date.now()-startedAt;
      if(!alreadyBusy)lastAction={...report};
      return report;
    } catch(error) {
      action.elapsedMs=Date.now()-startedAt;
      if(!alreadyBusy)lastAction={...action};
      error.details={...(error.details&&typeof error.details==="object"?error.details:{}),action:{...action}};
      throw error;
    }
  }

  async function dragInternal(result, options, action) {
    const signal=options.signal;
    checkSignal(signal);
    if (busy) throw new Error("Đang kéo; không chạy đồng thời hai lần.");
    const inputType=options.inputType??"mouse";
    if(!["mouse","pointer"].includes(inputType))throw new TypeError("inputType phải là mouse hoặc pointer.");
    if(inputType==="pointer"&&typeof PointerEvent!=="function")throw new Error("Trình duyệt không hỗ trợ PointerEvent.");
    const outcomeWaitMs=options.outcomeWaitMs??600;
    if(!Number.isFinite(outcomeWaitMs)||outcomeWaitMs<0||outcomeWaitMs>2000)
      throw new RangeError("outcomeWaitMs phải trong khoảng 0–2000 ms.");
    const record = result && analyses.get(result);
    if (!record) throw new Error("Chạy const r = CaptchaSlider.analyze() trước.");
    if (result.status !== "ok") throw new Error("Kết quả chưa rõ ràng; không thực hiện kéo.");
    const {root,background,piece,track,handle,rail,railSource,alpha} = record;
    action.railSource=railSource;
    if (![root,background,piece,track,handle].every(node=>node.isConnected)) throw new Error("CAPTCHA đã thay đổi. Hãy analyze() lại.");
    assertSnapshotMatch(record,true,"Dừng trước khi kéo");
    const bg = geometry(background), block = geometry(piece);
    if (Math.abs(block.sx/bg.sx-record.templateScaleX)>0.01 || Math.abs(block.sy/bg.sy-record.templateScaleY)>0.01) {
      throw new Error("Tỉ lệ hiển thị đã đổi. Hãy analyze() lại.");
    }
    const desiredLeft = bg.left + result.targetX * bg.sx;
    const desiredTop = bg.top + result.targetY * bg.sy;
    const initialLeft = block.left + alpha.x * block.sx;
    const requiredBlockDx = desiredLeft - initialLeft;
    const tolerance = Math.max(1.5, bg.sx * 1.5);
    if (Math.abs(desiredTop - (block.top+alpha.y*block.sy)) > tolerance) throw new Error("Vị trí dự đoán lệch dọc quá nhiều cho thanh kéo ngang.");
    if (Math.abs(requiredBlockDx) <= tolerance) return {...action,stage:"already_aligned",reason:"Mảnh ghép đã gần vị trí dự đoán.",verification:"not_performed"};
    const h0 = handle.getBoundingClientRect(), bounds = rail.getBoundingClientRect();
    const containerBounds = track.getBoundingClientRect();
    if (h0.width <= 0 || h0.height <= 0 || bounds.width <= h0.width)
      throw new Error("Nút hoặc thanh kéo không hợp lệ.");
    const startX = h0.left+h0.width/2, startY=h0.top+h0.height/2;
    let pointerX=startX,pointerY=startY,pressed=false,ratio=null,totalDx=0,residual=null;
    const observer=outcomeObserver(record);
    const duration = options.duration ?? 500;
    if (!Number.isFinite(duration) || duration < 200 || duration > 3000) throw new Error("duration phải trong khoảng 200–3000 ms.");
    const maxGestureMs=options.maxGestureMs??5000;
    if(!Number.isFinite(maxGestureMs)||maxGestureMs<1000||maxGestureMs>15000) {
      throw new RangeError("maxGestureMs phải trong khoảng 1000–15000 ms.");
    }
    let deadline=null;
    const checkControl=()=>{
      checkSignal(signal);
      if(deadline!==null && Date.now()>=deadline) {
        throw controlError("CAPTCHA_GESTURE_TIMEOUT","Thao tác kéo quá thời gian cho phép; đã dừng và thả chuột.");
      }
    };
    // Abort rejects a pending wait immediately. If a frozen tab delays timers,
    // the wall-clock deadline is checked before any further movement on resume.
    const wait=milliseconds=>{
      checkControl();
      return new Promise((resolve,reject)=>{
        let timer,settled=false;
        const finish=error=>{
          if(settled)return;settled=true;
          if(timer!==undefined)clearTimeout(timer);
          signal?.removeEventListener("abort",onAbort);
          error?reject(error):resolve();
        };
        const onAbort=()=>finish(controlError("CAPTCHA_CANCELLED","Đã hủy thao tác CAPTCHA."));
        signal?.addEventListener("abort",onAbort,{once:true});
        if(signal?.aborted){onAbort();return;}
        const remaining=deadline===null?milliseconds:Math.max(0,deadline-Date.now());
        timer=setTimeout(()=>{
          if(settled)return;
          try{checkControl();finish();}catch(error){finish(error);}
        },Math.min(milliseconds,remaining));
      });
    };
    const emit = (phase, x, y, buttons,cleanup=false) => {
      if(!cleanup)checkControl();
      const type=(inputType==="pointer"?"pointer":"mouse")+phase;
      const init={
        bubbles:true,cancelable:true,composed:true,view:window,
        clientX:x,clientY:y,button:phase==="move"&&inputType==="pointer"?-1:0,buttons,
        movementX:x-pointerX,movementY:y-pointerY
      };
      if(inputType==="pointer")Object.assign(init,{pointerId:1,pointerType:"mouse",isPrimary:true,
        width:1,height:1,pressure:buttons?0.5:0});
      const event=inputType==="pointer"?new PointerEvent(type,init):new MouseEvent(type,init);
      // One dispatch per event. Bubbling reaches both widget and document
      // listeners. A detached handle needs document release for global listeners.
      const target=phase!=="down"&&!handle.isConnected?document:handle;
      if(phase==="down")pressed=true;
      if(phase==="up"){pressed=false;action.releaseSent=true;}
      pointerX=x;pointerY=y;action.pointerDxCSS=x-startX;action.eventsSent=true;
      target.dispatchEvent(event);
      if(phase!=="up")observer.sample(false);
    };
    const currentLeft = () => {
      if (!piece.isConnected) throw new Error("CAPTCHA bị thay thế trong lúc kéo.");
      const g=geometry(piece);
      const left=g.left+alpha.x*g.sx;
      action.observedPieceDxCSS=left-initialLeft;
      return left;
    };
    const assertSnapshot = (checkPixels=false,semantic=false) => {
      if (![root,background,piece,track,handle].every(node=>node.isConnected)
          || root.querySelector("canvas:not(.block)") !== background
          || root.querySelector("canvas.block") !== piece
          || root.querySelector(".sliderContainer") !== track
          || root.querySelector(".sliderContainer .slider") !== handle) {
        throw new Error("CAPTCHA bị thay thế trong lúc kéo; hãy phân tích lại.");
      }
      if(!railUnchanged(record)) {
        const error=controlError("CAPTCHA_GEOMETRY_CHANGED","Phần thanh trượt dùng để đo bị thay thế trong lúc kéo; dừng thao tác.");
        error.details={geometry:{measurementSource:railSource,reason:"rail_replaced",toleranceCSS:0.75,
          rail:{before:rectValues(bounds),after:null,delta:null}}};
        throw error;
      }
      if(checkPixels)assertSnapshotMatch(record,semantic,"Dừng trong lúc kéo");
      const currentBg=geometry(background),currentBlock=geometry(piece),currentRail=rail.getBoundingClientRect();
      action.observedPieceDxCSS=currentBlock.left+alpha.x*currentBlock.sx-initialLeft;
      const changedFields = [
        ["background",bg,currentBg,["left","top","width","height"]],
        ["piece",block,currentBlock,["width","height"]],
        ["rail",bounds,currentRail,["left","top","width","height"]]
      ].flatMap(([name,before,after,keys])=>keys.filter(key=>Math.abs(after[key]-before[key])>0.75)
        .map(key=>`${name}.${key}`));
      if (changedFields.length) {
        const error=controlError("CAPTCHA_GEOMETRY_CHANGED","Vị trí hoặc kích thước CAPTCHA đổi trong lúc kéo; dừng thao tác.");
        error.details={geometry:{measurementSource:railSource,reason:"bounds_changed",toleranceCSS:0.75,changedFields,
          background:rectDifference(bg,currentBg),piece:rectDifference(block,currentBlock),
          rail:rectDifference(bounds,currentRail),container:rectDifference(containerBounds,track.getBoundingClientRect())}};
        throw error;
      }
    };
    busy=true;
    clearPreview();
    try {
      deadline=Date.now()+maxGestureMs;
      action.stage="press";
      emit("down",startX,startY,1);
      const probe=Math.sign(requiredBlockDx)*Math.min(10,Math.max(3,Math.abs(requiredBlockDx)/3));
      action.stage="probe";
      emit("move",startX+probe,startY,1);
      await wait(60);
      checkControl();
      assertSnapshot(true,true);
      const moved=currentLeft()-initialLeft;
      if (Math.abs(moved)<0.25) throw controlError("CAPTCHA_NO_MOVEMENT",`Mảnh ghép không phản hồi ${inputType==="pointer"?"PointerEvent":"MouseEvent"}. Đã nhấn thử nhưng không đo được chuyển động; chưa giải được CAPTCHA.`);
      ratio=moved/probe;
      action.measuredPiecePerPointerRatio=ratio;
      if (!Number.isFinite(ratio)||ratio<=0||ratio>10) throw new Error("Không đo được tỉ lệ kéo hợp lệ.");
      totalDx=requiredBlockDx/ratio;
      const handleRatio=(handle.getBoundingClientRect().left-h0.left)/probe;
      if (handleRatio>0) {
        const finalHandleLeft=h0.left+totalDx*handleRatio;
        if(finalHandleLeft<bounds.left-3 || finalHandleLeft+h0.width>bounds.right+3) throw new Error("Khoảng kéo dự đoán nằm ngoài thanh trượt.");
      }
      const steps=20;
      action.stage="move";
      for(let i=1;i<=steps;i++) {
        checkControl();
        assertSnapshot(i===1||i%5===0,false);
        const t=i/steps,eased=t*t*(3-2*t);
        // A small bounded 2D path. The horizontal endpoint remains calibrated;
        // clientY/movementY describe the actual generated path rather than zeros.
        const y=startY+2*Math.sin(Math.PI*t);
        emit("move",startX+probe+(totalDx-probe)*eased,y,1);
        await wait(duration/steps);
        checkControl();
      }
      residual=desiredLeft-currentLeft();
      if(Math.abs(residual)>tolerance) {
        action.stage="correction";
        const correction=residual/ratio;
        if(Math.abs(correction)>Math.max(12,Math.abs(totalDx)*0.15)) throw new Error("Quan hệ chuyển động không ổn định; dừng để kiểm tra lại.");
        totalDx+=correction;
        emit("move",startX+totalDx,startY,1);
        await wait(60);
        checkControl();
        residual=desiredLeft-currentLeft();
      }
      if(Math.abs(residual)>tolerance) throw new Error("Mảnh ghép chưa thẳng hàng với vị trí dự đoán.");
      action.residualCSS=residual;
      action.stage="before_release";
      assertSnapshot(true,true);
      observer.sample(false);
      action.stage="release";
      emit("up",pointerX,pointerY,0);
      deadline=null; // The gesture has ended. Never compare the old canvas after release.
      action.stage="after_release";
      const outcomeDeadline=Date.now()+outcomeWaitMs;
      let outcome=observer.sample(true);
      while(!outcome&&Date.now()<outcomeDeadline) {
        await wait(Math.min(50,outcomeDeadline-Date.now()));
        outcome=observer.sample(true);
      }
      action.siteOutcome=outcome||{status:"unverified",message:"Đã thả chuột; chưa thấy tín hiệu xác thực rõ ràng từ trang."};
      const report={...action,pointerDxCSS:totalDx,measuredPiecePerPointerRatio:ratio,
        residualCSS:residual,maxGestureMs,
        verification:action.siteOutcome.status==="accepted"?"widget_reported_success; server_response_not_independently_verified":
          action.siteOutcome.status==="rejected"?"widget_reported_rejection":"not_checked; inspect the page response"};
      console.table([report]);
      return report;
    } finally {
      try {
        if(pressed) emit("up",pointerX,pointerY,0,true);
      } finally {
        busy=false;
      }
    }
  }

  async function run(options={}) {
    // Fresh analysis and one guarded attempt. Never refresh or retry the challenge.
    checkSignal(options.signal);
    const result=analyze({...options,preview:options.preview??false});
    if(result.status!=="ok") {
      const error=new Error("Chưa tìm được vị trí đủ rõ; xem kết quả phân tích.");
      error.code="CAPTCHA_AMBIGUOUS";error.analysis=result;throw error;
    }
    return {analysis:result,action:await drag(result,{duration:options.duration??500,
      maxGestureMs:options.maxGestureMs??5000,signal:options.signal,
      inputType:options.inputType??"mouse",outcomeWaitMs:options.outcomeWaitMs??600})};
  }

  const api=Object.freeze({version:"1.3.1",analyze,drag,run,diagnose,preview,clearPreview,core});
  if(typeof window!=="undefined") {
    if(window.CaptchaSlider&&typeof window.CaptchaSlider.clearPreview==="function")window.CaptchaSlider.clearPreview();
    window.CaptchaSlider=api;
    console.info("CART3R.JAILBREAK : Đã nạp v1.3.1. Phân tích và thử kéo một lần: await CaptchaSlider.run()");
  }
  if(typeof module!=="undefined"&&module.exports&&typeof document==="undefined")module.exports=api;
})();
