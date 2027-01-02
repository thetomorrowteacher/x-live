/* PFLX signed-in database sessions. The same file ships in every PFLX app.
 *
 * After sign-in, data requests carry a short session (1 hour) that says who the player is.
 * - A page with its own sign-in pass gets the session from the sign-in server.
 * - An app opened inside PFLX asks the page around it, and never sees the 30-day pass.
 * - Safe to ship before the server side is switched on: the app carries on without a session.
 * Load this before any script that reads or saves data.
 * API: pflxDbPass.get() -> Promise<session or ''>, pflxDbPass.bind(supabaseClient) for live updates.
 */
(function (w) {
  'use strict';
  if (w.pflxDbPass) return;
  var BASE = 'https://hyxiagexyptzvetqjmnj.supabase.co', TK = 'pflx_auth_v1';
  var ASK = 'pflx_db_pass_request', GIVE = 'pflx_db_pass', EARLY = 90 * 1000, PARENT_WAIT = 2500;
  var HOSTS = ['pflx-battle-arena.vercel.app', 'pflx-darkcampus.vercel.app', 'pflx-pathway-portal.vercel.app', 'pflx-xcoin-app.vercel.app',
    'pflx-platform.vercel.app', 'thetomorrowteacher.github.io', 'prototypeflx.com'];
  var realFetch = w.fetch.bind(w);
  var cur = null;       // { token, exp, own }  own = the sign-in pass it came from ('' when it came from the page around us)
  var pending = null, quietUntil = 0, quietFor = '', clients = [], timer = 0, waiting = {}, seq = 0;

  function trusted(o) {
    if (o && o === w.location.origin) return true;
    var m = /^https:\/\/([a-z0-9.-]+)$/.exec(String(o || ''));
    return !!m && (HOSTS.indexOf(m[1]) >= 0 || /^[a-z0-9-]+\.prototypeflx\.com$/.test(m[1]) || /^[a-z0-9-]+\.prototypeflx\.workers\.dev$/.test(m[1]));
  }
  function signInPass() {
    try { var t = JSON.parse(w.localStorage.getItem(TK) || 'null'); if (t && t.token && t.exp > Date.now()) return t.token; } catch (e) {}
    return '';
  }
  function framed() { try { return w.parent && w.parent !== w; } catch (e) { return true; } }
  function good(c) { return !!c && c.exp - EARLY > Date.now(); }

  function fromParent() {
    return new Promise(function (done) {
      if (!framed()) return done(null);
      var id = 'p' + (++seq) + '-' + Math.random().toString(36).slice(2);
      var t = setTimeout(function () { delete waiting[id]; done(null); }, PARENT_WAIT);
      waiting[id] = function (r) { clearTimeout(t); delete waiting[id]; done(r); };
      // The question carries no secret, so any page may receive it. The answer is checked below.
      try { w.parent.postMessage({ type: ASK, id: id }, '*'); } catch (e) { waiting[id](null); }
    });
  }
  function fromServer(pass) {
    if (!pass) return Promise.resolve(null);
    var anon = w.PFLX_SUPABASE_ANON || api.anon;
    var h = { 'Content-Type': 'application/json' };
    if (anon) { h.apikey = anon; h.Authorization = 'Bearer ' + anon; }
    return realFetch(BASE + '/functions/v1/pflx-db-pass', { method: 'POST', headers: h, body: JSON.stringify({ token: pass }) })
      .then(function (r) { return r.json(); })
      .then(function (r) { return r && r.ok && r.dbToken ? { token: r.dbToken, exp: r.dbExp, own: pass } : null; }, function () { return null; });
  }
  function get() {
    var own = signInPass();
    // Someone else signed in, or signed out, on this page.
    if (cur && cur.own && cur.own !== own) { cur = null; tellClients(); }
    if (good(cur)) return Promise.resolve(cur.token);
    if (pending) return pending;
    if (quietUntil > Date.now() && quietFor === own) return Promise.resolve('');
    if (!own && !framed()) return Promise.resolve('');
    pending = fromParent().then(function (r) { return r || fromServer(own); }).then(function (r) {
      pending = null;
      cur = r && good(r) ? r : null;
      // Nothing available: don't slow every request down, ask again in a while.
      if (!cur) { quietUntil = Date.now() + (own ? 60000 : 5000); quietFor = own; }
      tellClients();
      return cur ? cur.token : '';
    }, function () { pending = null; return ''; });
    return pending;
  }
  function reset() { cur = null; quietUntil = 0; return get(); }

  // ---- live updates ----
  function tellClients() {
    clearTimeout(timer);
    clients.forEach(function (c) { try { c.realtime.setAuth(cur ? cur.token : c.__pflxAnon); } catch (e) {} });
    if (cur && clients.length) timer = setTimeout(get, Math.max(5000, cur.exp - EARLY - Date.now() + 500));
  }
  function bind(client) {
    if (!client || !client.realtime || clients.indexOf(client) >= 0) return client;
    client.__pflxAnon = client.supabaseKey;
    clients.push(client);
    // supabase-js asks this each time a live channel joins or reconnects.
    client.realtime.accessToken = function () { return get().then(function (t) { return t || client.__pflxAnon; }); };
    get().then(function (t) { if (t) { try { client.realtime.setAuth(t); } catch (e) {} } });
    return client;
  }

  // ---- data requests ----
  function isData(u) { return u.indexOf(BASE + '/rest/v1/') === 0 || u.indexOf(BASE + '/storage/v1/') === 0; }
  // Published portfolios and the shared look stay open to visitors, through a list that holds only those rows.
  var OPEN = /^(pflx_portfolio_pub_[^,]+|published_portfolio_[^,]+|pflx_active_skin_global|pflx_loading_gallery)$/;
  function openUrl(u, method) {
    if (u.indexOf(BASE + '/rest/v1/app_data?') !== 0 || !/^(GET|HEAD)$/i.test(method || 'GET')) return '';
    try { var k = new w.URL(u).searchParams.getAll('key'); } catch (e) { return ''; }
    if (k.length !== 1) return '';
    var m = /^eq\.(.+)$/.exec(k[0]) || /^in\.\((.+)\)$/.exec(k[0]); if (!m) return '';
    var ok = m[1].split(',').every(function (x) { return OPEN.test(x.replace(/^"|"$/g, '')); });
    return ok ? u.replace('/rest/v1/app_data?', '/rest/v1/app_data_public?') : '';
  }
  function signedOut(input, init, url) {
    var alt = openUrl(url, (init && init.method) || (typeof input === 'object' && input.method));
    if (!alt) return realFetch(input, init);
    var opt = init || (typeof w.Request === 'function' && input instanceof w.Request ? { headers: input.headers } : undefined);
    return realFetch(alt, opt).then(function (r) { return r.status === 404 ? realFetch(input, init) : r; });
  }
  // PFLX server routes: this app's own, and the two apps the others call.
  function appRoute(u) {
    try { var x = new w.URL(u, w.location.href); } catch (e) { return ''; }
    if (x.pathname.indexOf('/api/') !== 0) return '';
    if (x.origin === w.location.origin) return 'own';
    return /^https:\/\/(pflx-(xcoin-app|darkcampus)\.vercel\.app|(xcoin|darkcampus)\.prototypeflx\.com)$/.test(x.origin) ? 'other' : '';
  }
  function askRoute(input, init, kind) {
    return get().then(function (t) {
      var pass = !t && kind === 'own' ? signInPass() : '';
      if (!t && !pass) return realFetch(input, init);
      var isReq = typeof w.Request === 'function' && input instanceof w.Request;
      var h = new w.Headers((init && init.headers) || (isReq ? input.headers : undefined));
      if (t) h.set('x-pflx-session', t); else h.set('x-pflx-token', pass);
      return realFetch(input, Object.assign({}, init, { headers: h }));
    });
  }
  w.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && (input.url || input.href)) || '';
    var route = appRoute(url);
    if (route) return askRoute(input, init, route);
    if (!isData(url)) return realFetch(input, init);
    return get().then(function (t) {
      if (!t) return signedOut(input, init, url);
      var isReq = typeof w.Request === 'function' && input instanceof w.Request;
      var spare = isReq ? input.clone() : input;
      var h = new w.Headers((init && init.headers) || (isReq ? input.headers : undefined));
      h.set('Authorization', 'Bearer ' + t);
      return realFetch(input, Object.assign({}, init, { headers: h })).then(function (r) {
        if (r.status !== 401) return r;
        // Session not accepted: drop it and repeat the request once without it.
        if (cur && cur.token === t) { cur = null; quietUntil = Date.now() + 60000; quietFor = signInPass(); tellClients(); }
        return realFetch(spare, init);
      });
    });
  };

  // ---- between PFLX and the apps inside it ----
  w.addEventListener('message', function (e) {
    var m = e.data; if (!m || typeof m !== 'object') {
      if (typeof m === 'string' && m.indexOf('pflx_identity') >= 0 && framed() && e.source === w.parent && trusted(e.origin)) { try { m = JSON.parse(m); } catch (x) { return; } } else return;
    }
    if (m.type === GIVE) {
      if (!framed() || e.source !== w.parent || !trusted(e.origin) || !waiting[m.id]) return;
      waiting[m.id](m.token && m.exp ? { token: String(m.token), exp: Number(m.exp), own: '' } : null);
      return;
    }
    if (m.type === ASK) {
      if (!e.source || e.source === w || !trusted(e.origin)) return;
      var src = e.source, origin = e.origin, id = m.id;
      get().then(function (t) { try { src.postMessage({ type: GIVE, id: id, token: t, exp: t && cur ? cur.exp : 0 }, origin); } catch (x) {} });
      return;
    }
    // PFLX announced who is signed in: fetch a fresh session if ours came from PFLX and the person changed.
    if (/^pflx_identity/.test(String(m.type)) && framed() && e.source === w.parent && trusted(e.origin)) {
      var uid = String((m.user && m.user.id) || '');
      if (uid && uid !== api.lastUser) { api.lastUser = uid; if (!cur || !cur.own) reset(); }
    }
  });

  var api = w.pflxDbPass = { get: get, bind: bind, reset: reset, anon: '', lastUser: '', _trusted: trusted };
})(window);
