  // --- hẹn giờ không bị bóp khi tab bị che ---
  // Đoạn này được chèn lúc build vào đầu closure của panel.js, filler.js, np-lib.js và đầu hàm vbdlisPageSetter (xem patches.mjs).
  // Ý từ bản gốc 1.22.12 (ở đó chỉ dùng cho lượt quét). Ở đây dùng cho cả máy điền: hai tài khoản chạy hai tab trong một cửa sổ
  // thì luôn có một tab bị che. Tab bị che, Chrome dồn hẹn giờ của trang về 1 lần/giây, che quá 5 phút còn khoảng 1 lần/phút
  // → máy điền gần như đứng.
  // Mỗi hẹn giờ đặt ở trang như cũ VÀ ở một luồng phụ (Worker, không bị bóp); bên nào tới trước thì chạy, bên kia bỏ.
  // Worker không tạo được hoặc hỏng giữa chừng → còn nguyên hẹn giờ của trang, chạy như bản cũ.
  // Mã trả về là mã hẹn giờ của trang nên clearTimeout / clearInterval của trang vẫn huỷ được.
  const { setTimeout, clearTimeout, setInterval, clearInterval } = (() => {
    const G = globalThis;
    const KEY = '__vdnHenGio1'; // các tệp của máy điền trong cùng một thế giới script dùng chung một Worker
    if (G[KEY]) return G[KEY];
    const st = G.setTimeout.bind(G);
    const ct = G.clearTimeout.bind(G); // huỷ được cả hẹn lặp (chung một dãy mã)
    const si = G.setInterval.bind(G);
    const now = () => (G.performance && G.performance.now ? G.performance.now() : Date.now());
    // luồng phụ: ['t', mã, ms] hẹn một lần · ['i', mã, ms] hẹn lặp · ['c', mã] huỷ; tới giờ thì gửi lại mã
    const SRC =
      'var T={};onmessage=function(e){var d=e.data,k=d[1];' +
      "if(d[0]==='c'){clearTimeout(T[k]);delete T[k]}" +
      "else if(d[0]==='i')T[k]=setInterval(function(){postMessage(k)},d[2]);" +
      'else T[k]=setTimeout(function(){delete T[k];postMessage(k)},d[2])}';
    const live = new Map(); // mã hẹn giờ → { f, a } (một lần) | { f, a, iv, ms, last } (lặp)
    let w = null; // null chưa thử · false không dùng được · Worker
    const off = () => {
      const x = w;
      w = false;
      if (x)
        try {
          x.terminate();
        } catch (e) {}
    };
    const fire = (id, fromW) => {
      const t = live.get(id);
      if (!t) return;
      if (t.iv) {
        // hai bên cùng gõ nhịp: mỗi chu kỳ chỉ chạy một lần
        const n = now();
        if (n - t.last < t.ms / 2) return;
        t.last = n;
      } else {
        live.delete(id);
        if (fromW) ct(id);
        else post(['c', id]);
      }
      t.f.apply(G, t.a);
    };
    const worker = () => {
      if (w !== null) return w;
      try {
        w = new G.Worker(G.URL.createObjectURL(new G.Blob([SRC], { type: 'text/javascript' })));
        w.onmessage = (e) => fire(e.data, true);
        w.onerror = off;
      } catch (e) {
        w = false;
      }
      return w;
    };
    function post(m) {
      const x = worker();
      if (!x) return;
      try {
        x.postMessage(m);
      } catch (e) {
        off();
      }
    }
    const ms0 = (ms) => Math.max(0, +ms || 0);
    const clear = (id) => {
      ct(id);
      if (live.delete(id)) post(['c', id]);
    };
    const api = {
      setTimeout(f, ms, ...a) {
        if (typeof f !== 'function') return st(f, ms, ...a);
        const id = st(() => fire(id, false), ms);
        live.set(id, { f, a });
        post(['t', id, ms0(ms)]);
        return id;
      },
      setInterval(f, ms, ...a) {
        if (typeof f !== 'function') return si(f, ms, ...a);
        const id = si(() => fire(id, false), ms);
        live.set(id, { f, a, iv: true, ms: ms0(ms), last: now() });
        post(['i', id, ms0(ms)]);
        return id;
      },
      clearTimeout: clear,
      clearInterval: clear,
    };
    try {
      Object.defineProperty(G, KEY, { value: api });
    } catch (e) {}
    return api;
  })();
