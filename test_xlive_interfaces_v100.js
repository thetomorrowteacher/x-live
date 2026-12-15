// PATCH X-LIVE v1.00 -- Interface Drop + collecting Reality Warp Interfaces. Run: node test_xlive_interfaces_v100.js [path/to/index.html]
const { chromium } = require('playwright'); const assert = require('assert'); const path = require('path');
(async () => {
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } }); await ctx.route(/^https?:/, r => r.abort());
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('PASS', m); };
  await pg.goto('file://' + path.resolve(process.argv[2] || path.join(__dirname, 'index.html')));
  await pg.waitForFunction(() => window.xlInterfaces && window.xlSev && window.PflxMarket && typeof L !== 'undefined' && L.cfg, { polling: 100 });
  const ev = (d) => pg.evaluate(d => window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(d), origin: 'https://www.prototypeflx.com' })), d);
  const XI = await pg.evaluate(() => { const c = xlInterfaces.CAT; const r = {}; c.forEach(x => r[x[4]] = (r[x[4]] || 0) + 1); return { n: c.length, r, def: c.some(x => x[0] === 'default') }; });
  ok(XI.n === 61 && !XI.def, 'catalog has the 61 Reality Warp Interfaces (default is free, not sold)');
  ok(XI.r.L === 6 && XI.r.E === 13 && XI.r.R === 21 && XI.r.C === 21, 'rarities: 6 Legendary, 13 Epic, 21 Rare, 21 Common');
  const ap = await pg.evaluate(() => [xlInterfaces.autoPick('sess-42'), xlInterfaces.autoPick('sess-42'), xlInterfaces.autoPick('sess-43')].map(a => a.map(id => id + ':' + xlInterfaces.BY[id].r)));
  ok(ap[0].length === 3 && JSON.stringify(ap[0]) === JSON.stringify(ap[1]), 'auto-pick: 3 Interfaces, the same for the same session');
  ok(/:(E|L)$/.test(ap[0][0]) && /:R$/.test(ap[0][1]) && /:C$/.test(ap[0][2]), 'auto-pick mixes one Epic/Legendary, one Rare, one Common');
  ok(await pg.evaluate(() => xlInterfaces.priceOf('codefall', { prices: { codefall: 10 } }) === 450 && xlInterfaces.priceOf('codefall', null) === 900 && xlInterfaces.priceOf('allblack', { prices: { allblack: 300 } }) === 300), 'prices: rarity default, host price kept, never under half the rarity price');
  // player shop, no drop yet
  await pg.evaluate(() => {
    window.kvLoad = async k => null;
    const me = L.roster[0]; me.xc = 2000; L.me = { id: me.id, brand: me.brand }; L.isHost = false; L.realIsHost = false; window.liteLog = async () => {};
    window.__sent = []; Object.defineProperty(window, 'parent', { value: { postMessage: m => window.__sent.push(JSON.parse(m)) }, configurable: true });
    L.screen = 'shop'; render();
  });
  await pg.waitForTimeout(300);
  ok((await pg.evaluate(() => document.getElementById('xi-drop').innerText)).includes('No Interface Drop yet'), 'no drop yet: the card says Interfaces appear when the host goes live');
  ok(await pg.evaluate(() => window.__sent.some(m => m.type === 'pflx_skin_collection_request')), 'X-Live asks the Console for this player\'s collection');
  // a drop arrives
  await pg.evaluate(() => { xlInterfaces.state.drop = { sessionId: 'S9', title: 'Friday Quiz Bowl', ids: ['afrofuturistic', 'cyberpunk', 'allblack'], prices: { cyberpunk: 400 } }; render(); });
  await pg.waitForTimeout(200);
  const t = await pg.evaluate(() => document.getElementById('xi-drop').innerText);
  ok(t.includes('Friday Quiz Bowl') && (t.match(/COLLECT ·/g) || []).length === 3, 'the Interface Drop shows the session and 3 collectable Interfaces');
  ok(t.includes('1,500 XC') && t.includes('400 XC') && t.includes('250 XC'), 'drop prices shown (Legendary 1,500, host-set 400, Common 250)');
  ok(!/\bskin\b/i.test(t) && t.includes('Reality Warp Interface'), 'player copy says Reality Warp Interface, never skin');
  ok(await pg.evaluate(() => document.querySelectorAll('#xm-root .pm-tab').length === 5), 'the shared Marketplace still has its five tabs under the drop');
  // collect
  await pg.evaluate(() => document.querySelectorAll('#xi-drop .bigbtn.gold')[1].click());
  ok((await pg.evaluate(() => document.getElementById('modalBox').textContent)).includes('Collect 🔫 Cyberpunk Neon?'), 'Collect opens a confirmation with the price');
  await pg.evaluate(() => document.querySelector('#modalBox .bigbtn.gold').click());
  const buyMsg = await pg.evaluate(() => window.__sent.filter(m => m.type === 'pflx_skin_buy').pop());
  ok(buyMsg && buyMsg.skinId === 'cyberpunk' && buyMsg.price === 400 && buyMsg.sessionId === 'S9' && buyMsg.playerId && buyMsg.ackId, 'confirm asks the Console to charge (pflx_skin_buy with player, Interface, price, session)');
  ok(await pg.evaluate(() => !window.__sent.some(m => m.type === 'pflx_award_proposed')), 'X-Live never charges XC itself');
  ok((await pg.evaluate(() => document.getElementById('xi-drop').innerText)).includes('COLLECTING'), 'button shows COLLECTING while the Console answers');
  await ev({ type: 'pflx_skin_result', ok: true, skinId: 'cyberpunk', playerId: buyMsg.playerId, xc: 1600, cost: 400, owned: ['cyberpunk'], ackId: buyMsg.ackId });
  await pg.waitForTimeout(150);
  const t2 = await pg.evaluate(() => document.getElementById('xi-drop').innerText);
  ok(t2.includes('OWNED') && t2.includes('EQUIP') && (t2.match(/COLLECT ·/g) || []).length === 2, 'after the Console confirms: OWNED + EQUIP, the other two still collectable');
  ok(await pg.evaluate(() => myRecord().xc === 1600), 'balance updates to what the Console charged');
  await pg.evaluate(() => [...document.querySelectorAll('#xi-drop .bigbtn')].find(b => b.textContent === 'EQUIP').click());
  ok(await pg.evaluate(() => { const m = window.__sent.filter(m => m.type === 'pflx_skin_equip').pop(); return m && m.skinId === 'cyberpunk'; }), 'EQUIP asks the Console to equip it');
  await ev({ type: 'pflx_skin_result', ok: false, error: 'funds', message: 'Not enough XC. You need 1,500 XC.', skinId: 'afrofuturistic', playerId: buyMsg.playerId });
  await pg.waitForTimeout(100);
  ok((await pg.evaluate(() => document.body.innerText)).includes('Not enough XC. You need 1,500 XC.'), 'a refusal from the Console is shown to the player');
  await pg.screenshot({ path: path.join(__dirname, 'shot_xi_player.png') });
  // not inside PFLX
  // host: editor picker + publish on GO LIVE
  await pg.evaluate(() => { L.isHost = true; L.realIsHost = true; L.hostCapabilities = { editRewards: true }; window.__kv = []; window.kvSave = async (k, v) => { window.__kv.push([k, v]); return true; };
    L.liveEditingSession = { id: 'S10', title: 'Studio Sprint', allCohorts: true, cohorts: [], slides: [{ id: 'a', type: 'poll' }], rewards: {}, createdAt: 1, updatedAt: 1 }; L.screen = 'live'; });
  const ed = await pg.evaluate(() => rLiveBuilder());
  ok(ed.includes('⚡ Interface Drop') && ed.includes('Auto-pick:') && ed.indexOf('Interface Drop') < ed.indexOf('SAVE SESSION'), 'session editor has an Interface Drop picker (auto-pick shown when empty)');
  await pg.evaluate(() => { xlInterfaces.add('repulsor'); xlInterfaces.add('splatoon'); xlInterfaces.setPrice('repulsor', 100); xlInterfaces.add('nope'); });
  ok(await pg.evaluate(() => JSON.stringify(L.liveEditingSession.skinDrop.ids) === '["repulsor","splatoon"]' && L.liveEditingSession.skinDrop.prices.repulsor === 750), 'host picks Interfaces; a price under half is raised to the floor; unknown ids ignored');
  await pg.evaluate(() => { for (const id of ['cyberpunk', 'allblack', 'vaporwave']) xlInterfaces.add(id); });
  ok(await pg.evaluate(() => L.liveEditingSession.skinDrop.ids.length === 4), 'a drop holds at most 4 Interfaces');
  await pg.evaluate(() => pflxActivateSession(L.liveEditingSession));
  await pg.waitForTimeout(100);
  const kv = await pg.evaluate(() => window.__kv.filter(x => x[0] === 'pflx_skin_drop').pop());
  ok(kv && kv[1].sessionId === 'S10' && kv[1].title === 'Studio Sprint' && kv[1].ids.length === 4 && kv[1].prices.repulsor === 750 && kv[1].prices.splatoon === 900, 'GO LIVE publishes the session\'s Interface Drop to app_data pflx_skin_drop');
  await pg.evaluate(() => pflxActivateSession({ id: 'S11', title: 'Auto', slides: [] }));
  const kv2 = await pg.evaluate(() => window.__kv.filter(x => x[0] === 'pflx_skin_drop').pop()[1]);
  ok(kv2.auto === true && kv2.ids.length === 3, 'a session with no picks publishes the 3 auto-picked Interfaces');
  await pg.evaluate(() => { L.screen = 'shop'; render(); });
  await pg.waitForTimeout(150);
  ok((await pg.evaluate(() => document.getElementById('xi-drop').innerText)).includes('PLAYERS ONLY') && await pg.evaluate(() => !document.querySelector('#xi-drop .bigbtn.gold')), 'hosts see the drop but cannot collect');
  console.log(n + ' passed; errors:', errs.length ? errs : 'none'); await br.close(); if (errs.length) process.exit(2);
})().catch(e => { console.error('XI FAIL', e.message); process.exit(1); });
