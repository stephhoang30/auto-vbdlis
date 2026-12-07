// Máy chủ VBDLIS giả cho demo nhiều tab (07/12). Chạy trên máy, Chromium thử nghiệm trỏ bgi.mplis.gov.vn + authen.mplis.gov.vn về đây
// (--host-rules), không đụng máy chủ thật.
//
// Bắt chước những gì liên quan tới phiên của VBDLIS thật:
//  - đăng nhập một lần ở authen (cookie idsrv), quay về bgi qua /dc/signin-oidc; bước đầu bgi trả Location http:// như máy thật;
//  - cookie đăng nhập .AspNet.ApplicationCookie đổi giá trị định kỳ (gia hạn trượt), ASP.NET_SessionId cấp khi thiếu;
//  - mã chống giả mạo trong trang phải khớp phiên (sai thì {"success":false,"Error":"Invalid Token"} như máy thật);
//  - trang Danh sách hồ sơ thụ lý cache cấu hình người dùng ở localStorage 'xuLyCongViecConfig' 10 phút (đúng mã VBDLIS), ghi
//    'bienNhanVuaTiepNhan' sau mỗi lần tiếp nhận; chuông thông báo; kết nối WebSocket kiểu SignalR; khung con; worker; cửa sổ in.
// Trang tự báo những gì nó thấy vào window.__st để kịch bản (run.mjs) đối chiếu với tài khoản đúng của tab.
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const USERS = {
  'bgi.damlv_lucnam': { ten: 'Đàm Văn L', vai: 'Chuyên viên', perm: ['TIEP_NHAN', 'CHUYEN_TIEP'], hoSo: 37, chuong: 12 },
  'bgi.ducvc_lucnam': { ten: 'Vũ Công Đ', vai: 'Lãnh đạo', perm: ['KY_DUYET'], hoSo: 5, chuong: 444 },
};
// cookie đăng nhập kiểu OWIN (VBDLIS là ASP.NET MVC): vé tự chứa, hết hạn sau TTL_MS; quá nửa hạn thì MỖI phản hồi trả một vé mới (gia hạn
// trượt), vé cũ vẫn dùng được tới hạn của nó. Máy thật hạn dài hơn; demo cho ngắn để thử kho cookie.
const ROTATE_MS = 15000;
const TTL_MS = 2 * ROTATE_MS;

const rid = (n = 9) => randomBytes(n).toString('hex');
function parseCookies(h) {
  const out = {};
  for (const p of String(h || '').split(';')) {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  }
  return out;
}

export function startServer({ httpsPort = 8443, httpPort = 8080 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'vbdlis-gia-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k.pem'), '-out', join(dir, 'c.pem'), '-days', '2', '-subj', '/CN=bgi.mplis.gov.vn'], { stdio: 'ignore' });

  const sso = new Map(); // idsrv → tài khoản
  const codes = new Map(); // mã một lần → tài khoản
  const states = new Map(); // state → địa chỉ quay về
  const toks = new Map(); // .AspNet.ApplicationCookie → { u, at }
  const sess = new Map(); // ASP.NET_SessionId → { u, rv }
  const log = []; // sự việc bất thường
  const reqs = []; // yêu cầu XHR có số tab (trang gắn X-Demo-Tab): số tab → tài khoản máy chủ thấy
  const dem = { req: 0, dangNhap: 0, xoay: 0 };
  const note = (k, d) => {
    log.push({ t: Date.now(), k, ...d });
    if (log.length > 2000) log.shift();
  };

  function authOf(c) {
    const t = toks.get(c['.AspNet.ApplicationCookie'] || '');
    if (!t || Date.now() - t.at > TTL_MS) return null;
    return t;
  }

  const pageHtml = (u, rv) => `<!doctype html><meta charset="utf-8"><title>VBDLIS | Danh sách hồ sơ thụ lý</title>
<style>body{font:14px system-ui;margin:16px}pre{background:#f4f4f4;padding:8px}</style>
<h3>Danh sách hồ sơ thụ lý</h3><div>Tài khoản: <b id="me">${u}</b> (${USERS[u].vai})</div>
<input type="hidden" name="__RequestVerificationToken" value="${rv}">
<button id="btnIn">In</button> <button id="btnTn">Tiếp nhận</button>
<iframe id="fr" src="/dc/frame" style="width:300px;height:40px;border:1px solid #ccc"></iframe>
<pre id="st"></pre>
<script>
const ME=${JSON.stringify(u)};
const st=window.__st={page:ME,at:Date.now(),n:0};
const tok=()=>document.querySelector('input[name="__RequestVerificationToken"]').value;
const show=()=>{document.getElementById('st').textContent=JSON.stringify(st,null,1)};
function ajax(m,url,data,cb){const x=new XMLHttpRequest();x.open(m,url);x.setRequestHeader('X-Requested-With','XMLHttpRequest');x.setRequestHeader('__RequestVerificationToken',tok());x.setRequestHeader('Content-Type','application/json');x.setRequestHeader('X-Demo-Tab',String(window.__tabId||''));x.onload=()=>{let j=null;try{j=JSON.parse(x.responseText)}catch(e){};cb(j,x.status)};x.onerror=()=>cb(null,0);x.send(data?JSON.stringify(data):null)}
// đúng cách VBDLIS GetXuLyCongViecConfig: cache 10 phút ở localStorage, không theo tài khoản
function cfg(cb){if(localStorage){let t=localStorage.getItem('xuLyCongViecConfig'),n=t?JSON.parse(t):null;if(n){let{lastedUpdateTime:t}=n;t&&(t=new Date(t));let a=new Date;if(t&&a-t<6e5)return void cb(n)}}
 ajax('POST','/dc/DangKyAjax/GetXuLyCongViecConfig',{isQuanLyDieuHanh:false},(t=>{t&&t.value&&(t.lastedUpdateTime=new Date,localStorage.setItem('xuLyCongViecConfig',JSON.stringify(t))),cb(t)}))}
function vong(){st.n++;
 ajax('GET','/dc/api/whoami',null,(j,s)=>{st.whoami=j?j.u:'HTTP '+s;show()});
 ajax('GET','/dc/api/chuong',null,(j,s)=>{st.chuong=j?j.u+':'+j.n:'HTTP '+s;show()});
 cfg(c=>{st.cfg=c&&c.value?c.value.owner:'?';ajax('POST','/dc/DangKyAjax/DanhSach',{perm:c&&c.value?c.value.listPermission:[]},(j,s)=>{st.ds=j?(j.success===false?j.Error:j.n):'HTTP '+s;show()})});
 const bn=localStorage.getItem('bienNhanVuaTiepNhan');st.bn=bn?JSON.parse(bn).u:'-';
 show()}
document.getElementById('btnTn').onclick=()=>{localStorage.setItem('bienNhanVuaTiepNhan',JSON.stringify({u:ME,soBienNhan:'BN'+Date.now()}));vong()};
document.getElementById('btnIn').onclick=()=>{const w=window.open('/dc/print','_blank','width=400,height=300');st.inMo=!!w;show()};
try{const ws=new WebSocket('wss://'+location.host+'/dc/signalr/connect');ws.onmessage=e=>{st.ws=JSON.parse(e.data).u;show();ws.close()};ws.onerror=()=>{ajax('GET','/dc/signalr/poll',null,(j,s)=>{st.ws=j?'poll:'+j.u:'lỗi '+s;show()})}}catch(e){st.ws='lỗi'}
try{const w=new Worker('/dc/worker.js');w.onmessage=e=>{st.worker=e.data;show()}}catch(e){st.worker='lỗi'}
window.addEventListener('message',e=>{if(e.data&&e.data.fr)st.khung=e.data.fr;if(e.data&&e.data.inn)st.in=e.data.inn;show()});
vong();setInterval(vong,2000);
</script>`;

  function bgi(req, res, url, c) {
    const send = (code, body, headers = {}) => {
      res.writeHead(code, { 'cache-control': 'no-store', ...headers });
      res.end(body);
    };
    const json = (o, cookies = []) => send(200, JSON.stringify(o), { 'content-type': 'application/json; charset=utf-8', ...(cookies.length ? { 'set-cookie': cookies } : {}) });
    const p = url.pathname;
    if (p === '/dc/Account/Login') {
      const s = rid();
      states.set(s, url.searchParams.get('ReturnUrl') || '/dc/Home/XuLyCongViec');
      const back = encodeURIComponent('https://bgi.mplis.gov.vn/dc/signin-oidc');
      return send(302, '', { location: `https://authen.mplis.gov.vn/connect/authorize?client_id=vbdlis&redirect_uri=${back}&state=${s}`, 'set-cookie': [`OpenIdConnect.nonce.${s}=1; path=/dc; secure; httponly`] });
    }
    if (p === '/dc/signin-oidc') {
      const u = codes.get(url.searchParams.get('code') || '');
      const back = states.get(url.searchParams.get('state') || '');
      codes.delete(url.searchParams.get('code') || '');
      if (!u || !back) return send(400, 'mã đăng nhập không hợp lệ');
      const t = rid();
      toks.set(t, { u, at: Date.now() });
      const sid = rid(12);
      sess.set(sid, { u, rv: rid() });
      dem.dangNhap++;
      return send(302, '', {
        location: back,
        'set-cookie': [`.AspNet.ApplicationCookie=${t}; path=/; secure; httponly`, `ASP.NET_SessionId=${sid}; path=/; httponly`, `__RequestVerificationToken=${rid()}; path=/; httponly`],
      });
    }
    const a = authOf(c);
    const xhr = req.headers['x-requested-with'] === 'XMLHttpRequest' || p.startsWith('/dc/api/') || p.startsWith('/dc/signalr/');
    if (!a) {
      const tab = Number(req.headers['x-demo-tab'] || 0);
      if (tab) reqs.push({ t: Date.now(), tab, path: p, u: null, au: null });
      if (xhr) return send(401, JSON.stringify({ u: 'CHƯA ĐĂNG NHẬP' }), { 'content-type': 'application/json' });
      return send(302, '', { location: `http://bgi.mplis.gov.vn/dc/Account/Login?ReturnUrl=${encodeURIComponent(p + url.search)}` });
    }
    const set = [];
    // gia hạn trượt: quá nửa hạn thì trả vé mới
    if (Date.now() - a.at > ROTATE_MS) {
      const t2 = rid();
      toks.set(t2, { u: a.u, at: Date.now() });
      set.push(`.AspNet.ApplicationCookie=${t2}; path=/; secure; httponly`);
      dem.xoay++;
    }
    let s = sess.get(c['ASP.NET_SessionId'] || '');
    if (!s) {
      const sid = rid(12);
      s = { u: a.u, rv: rid() };
      sess.set(sid, s);
      set.push(`ASP.NET_SessionId=${sid}; path=/; httponly`);
    } else if (s.u !== a.u) note('lan-phien', { auth: a.u, phien: s.u, path: p }); // ASP.NET giữ dữ liệu phiên theo mã phiên, không theo người đăng nhập
    const u = s.u; // dữ liệu lấy theo phiên như máy thật (lẫn phiên → lộ dữ liệu người kia)
    const tab = Number(req.headers['x-demo-tab'] || 0);
    if (tab) {
      reqs.push({ t: Date.now(), tab, path: p, u, au: a.u });
      if (reqs.length > 50000) reqs.shift();
    }
    if (p === '/dc/Home/XuLyCongViec' || p === '/dc/' || p === '/dc') return send(200, pageHtml(a.u, s.rv), { 'content-type': 'text/html; charset=utf-8', ...(set.length ? { 'set-cookie': set } : {}) });
    if (req.method === 'POST' && p.startsWith('/dc/DangKyAjax/') && req.headers['__requestverificationtoken'] !== s.rv) {
      note('invalid-token', { u: a.u, path: p });
      return json({ success: false, Error: 'Invalid Token' }, set);
    }
    if (p === '/dc/DangKyAjax/GetXuLyCongViecConfig') return json({ success: true, value: { owner: u, listPermission: USERS[u].perm, nguoiTiepNhans: { [u]: USERS[u].ten } } }, set);
    if (p === '/dc/DangKyAjax/DanhSach') {
      let b = '';
      req.on('data', (d) => (b += d));
      req.on('end', () => {
        let perm = [];
        try {
          perm = JSON.parse(b).perm || [];
        } catch (e) {}
        const ok = perm.length && perm.every((x) => USERS[u].perm.includes(x));
        json({ success: true, n: ok ? USERS[u].hoSo : 0 }, set);
      });
      return;
    }
    if (p === '/dc/api/whoami' || p === '/dc/signalr/poll') return json({ u }, set);
    if (p === '/dc/api/chuong') return json({ u, n: USERS[u].chuong }, set);
    if (p === '/dc/frame') return send(200, `<meta charset="utf-8"><body style="margin:2px;font:12px system-ui">khung: ${u}<script>parent.postMessage({fr:${JSON.stringify(u)}},'*')</script>`, { 'content-type': 'text/html; charset=utf-8', ...(set.length ? { 'set-cookie': set } : {}) });
    if (p === '/dc/print') return send(200, `<meta charset="utf-8"><title>In</title><body>In: ${u}<script>opener&&opener.postMessage({inn:${JSON.stringify(u)}},'*');setTimeout(()=>close(),1500)</script>`, { 'content-type': 'text/html; charset=utf-8', ...(set.length ? { 'set-cookie': set } : {}) });
    if (p === '/dc/worker.js') return send(200, `fetch('/dc/api/whoami',{credentials:'include'}).then(r=>r.json()).then(j=>postMessage(j.u)).catch(()=>postMessage('lỗi'))`, { 'content-type': 'text/javascript' });
    return send(404, 'không có');
  }

  function authen(req, res, url, c) {
    const send = (code, body, headers = {}) => {
      res.writeHead(code, { 'cache-control': 'no-store', ...headers });
      res.end(body);
    };
    const p = url.pathname;
    if (p === '/connect/authorize') {
      const u = sso.get(c['idsrv.session'] || '');
      if (!u) return send(302, '', { location: `/Account/Login?ReturnUrl=${encodeURIComponent(p + url.search)}` });
      const code = rid();
      codes.set(code, u);
      return send(302, '', { location: `${url.searchParams.get('redirect_uri')}?code=${code}&state=${url.searchParams.get('state')}` });
    }
    if (p === '/Account/Login' && req.method === 'GET') {
      const back = url.searchParams.get('ReturnUrl') || '/';
      const btn = Object.keys(USERS)
        .map((u) => `<form method="post"><input type="hidden" name="u" value="${u}"><input type="hidden" name="back" value="${back.replace(/"/g, '&quot;')}"><button id="dn-${u.split('.')[1].split('_')[0]}">${u} (${USERS[u].vai})</button></form>`)
        .join('');
      return send(200, `<!doctype html><meta charset="utf-8"><title>Đăng nhập</title><h3>Đăng nhập một lần (giả)</h3>${btn}`, { 'content-type': 'text/html; charset=utf-8' });
    }
    if (p === '/Account/Login' && req.method === 'POST') {
      let b = '';
      req.on('data', (d) => (b += d));
      req.on('end', () => {
        const f = new URLSearchParams(b);
        const u = f.get('u');
        if (!USERS[u]) return send(400, 'sai tài khoản');
        const s = rid();
        sso.set(s, u);
        send(302, '', {
          location: f.get('back') || '/',
          'set-cookie': [`idsrv.session=${s}; path=/; secure; httponly`, `.AspNetCore.Identity.Application=${rid()}; path=/; secure; httponly`, `mplis.sso=${s}; domain=mplis.gov.vn; path=/; secure; httponly`],
        });
      });
      return;
    }
    return send(404, 'không có');
  }

  const srv = https.createServer({ key: readFileSync(join(dir, 'k.pem')), cert: readFileSync(join(dir, 'c.pem')) }, (req, res) => {
    dem.req++;
    const host = String(req.headers.host || '').split(':')[0];
    const url = new URL(req.url, `https://${host}`);
    const c = parseCookies(req.headers.cookie);
    if (host === 'bgi.mplis.gov.vn') return bgi(req, res, url, c);
    if (host === 'authen.mplis.gov.vn') return authen(req, res, url, c);
    res.writeHead(404);
    res.end();
  });
  // WebSocket kiểu SignalR: nhận ra người dùng theo cookie lúc bắt tay, gửi một tin rồi thôi
  srv.on('upgrade', (req, socket) => {
    const c = parseCookies(req.headers.cookie);
    const a = authOf(c);
    const s = sess.get(c['ASP.NET_SessionId'] || '');
    const u = s ? s.u : a ? a.u : 'CHƯA ĐĂNG NHẬP';
    const key = req.headers['sec-websocket-key'];
    const acc = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acc}\r\n\r\n`);
    const body = Buffer.from(JSON.stringify({ u }));
    socket.write(Buffer.concat([Buffer.from([0x81, body.length]), body]));
    socket.on('error', () => {});
    setTimeout(() => socket.destroy(), 3000);
  });
  srv.listen(httpsPort, '127.0.0.1');
  // cổng 80 của máy thật chỉ chuyển sang https cùng địa chỉ
  const plain = http
    .createServer((req, res) => {
      res.writeHead(301, { location: `https://${String(req.headers.host || '').split(':')[0]}${req.url}` });
      res.end();
    })
    .listen(httpPort, '127.0.0.1');

  return {
    log,
    reqs,
    dem,
    /** cookie đăng nhập này của ai (đọc kho cookie chung của trình duyệt) */
    whose: (tok) => (toks.get(tok) || {}).u || null,
    sessOf: (sid) => (sess.get(sid) || {}).u || null,
    close: () => {
      srv.close();
      plain.close();
    },
  };
}
