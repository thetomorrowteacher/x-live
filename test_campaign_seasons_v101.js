// PATCH X-LIVE v1.01 -- the campaign follows the two-season template.
// Run: node test_campaign_seasons_v101.js   (set SHOTS=dir for pictures, ART=dir to serve prototypeflx.com/public from disk)
'use strict';
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs'), cp = require('child_process');
const file = path.join(__dirname, 'index.html'), SHOTS = process.env.SHOTS, ART = process.env.ART;
// every quest id a player could have finished before v1.01, in the old order
const OLD = 'a0-brief a1-traits a1-forge a1-profile a1-board a1-mint a2-brief a2-pick a2-issue a2-interview a2-cprofile a2-empathy a2-cp3 a3-r1 a3-r2 a3-r3 a3-merge a3-cp4 a4-start a4-log a4-build a5-course a5-give a5-take a6-design a6-pitch a6-show a6-eval a6-locator'.split(' ');
const TEMPLATE = 'alter-ego.t1 alter-ego.t2 digital-citizen.t1 digital-citizen.t2 digital-citizen.t3 brandbuilder-1.t1 sparklab.t1 sparklab.t2 pitch-stage.t1 pitch-stage.t2 developers-workshop-1.t1 developers-workshop-1.t2 developers-workshop-1.t3 feedforward.t1 developers-workshop-2.t1 developers-workshop-2.t2 developers-workshop-2.t3 creators-showdown.t1 creators-showdown.t2 creators-showdown.t3 final-reload.t1';
const ok = (c, m, x) => { assert.ok(c, m + (x === undefined ? '' : ' -> ' + JSON.stringify(x))); console.log('PASS', m); };
(async () => {
  ok(cp.spawnSync('node', ['scripts/sync_campaign.js', 'index.html', '--check'], { cwd: __dirname }).status === 0, 'the host panel, bridge and season spec copies match PFLX_STORY');
  const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await ctx.route(/^https?:/, r => { const m = ART && r.request().url().match(/prototypeflx\.com\/public\/([^?]+)/), f = m && path.join(ART, m[1]); return f && fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort(); });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await pg.goto('file://' + file); await pg.waitForFunction(() => window.xlChain && typeof L !== 'undefined' && L.cfg, { polling: 100 });
  const D = await pg.evaluate(() => JSON.parse(JSON.stringify(PFLX_STORY, (k, v) => k === 'act' ? undefined : v)));
  const all = D.acts.flatMap(a => a.quests), ids = all.map(q => q.id), letters = D.seasons.flatMap(s => s.letters), order = letters.map(w => w.g.toLowerCase());
  ok(D.seasons.length === 4 && D.seasons.every(s => s.letters.length === 5) && letters.every((w, i) => w.cp === 's' + (Math.floor(i / 5) + 1) + '-c' + (i % 5 + 1)), 'four seasons of five letters, one checkpoint a letter');
  const seasonOf = k => Math.floor(order.indexOf(k) / 5) + 1;
  ok(D.acts.every(a => a.quests.every(q => seasonOf(q.letter) === a.season)), 'no level crosses a season');
  ok(letters.flatMap(w => w.turnins.map(t => t.id)).join(' ') === TEMPLATE, 'turn-in ids are the template’s, in order');
  ok(OLD.every(id => ids.includes(id)) && new Set(ids).size === ids.length, 'every older quest id is still there, once');
  const seq = all.map(q => order.indexOf(q.letter)); ok(seq.every((n, i) => n >= 0 && (!i || n >= seq[i - 1])), 'quests run in letter order');
  ok(order.every(k => all.some(q => q.letter === k)), 'every letter has at least one quest');
  ok(all.every((q, i) => (q.needs || []).every(n => ids.indexOf(n) >= 0 && ids.indexOf(n) < i)), 'no quest waits on one that comes later');
  ok(!OLD.some(id => (all.find(q => q.id === id).needs || []).some(n => !OLD.includes(n))), 'no older quest is newly locked behind a new one');
  ok(!/Google Classroom|ASBGV/.test(JSON.stringify(D)), 'no school-only wording in the campaign');

  // saved progress from before v1.01
  const open = st => pg.evaluate(async st => { const me = L.roster[0]; L.me = { id: me.id, brand: me.brand }; L.isHost = false; window.__saved = null; window.__aw = [];
    window.kvSave = async (k, v) => { window.__saved = JSON.parse(JSON.stringify(v)); return true; }; window.xlStoryLoad = async () => {};
    xlStoryClose(); L.story.byId = {}; L.story.byId[me.id] = st; PFLX_STORY_HOST.award = (xc, xp, why) => window.__aw.push([xc, why]); xlStoryOpen(); await new Promise(r => setTimeout(r, 60)); pflxStoryGo('home'); }, st);
  const save = n => { const done = {}; OLD.slice(0, n).forEach(k => { done[k] = '2026-12-01'; }); return { v: 2, done, xc: 4000, xp: 2000, client: 'aiko', hero: { name: 'Nova' }, pitch: { problem: 'kept words' }, log: [{ state: 's' }] }; };
  const text = () => pg.evaluate(() => document.getElementById('sm-root').innerText);
  await open(save(20)); // stopped in the old Developer's Workshop
  ok(/Season 3 · (Nu|Pi|Omicron)/i.test(await text()), 'a player in the Workshop stays in Season 3, not sent back to Digital Citizen', (await text()).slice(0, 300));
  ok(await pg.evaluate(() => { const g = xlStoryStage(L.story.byId[L.me.id]); return g.act.id === 'act4' && g.next.id === 'ws-story' && g.pct === Math.round(2000 / 46); }), 'the host panel reads the same place, and percent counts all 46');
  await pg.evaluate(() => pflxStoryGo('quest', 'a6-pitch'));
  await open(save(29));
  ok(await pg.evaluate(() => { const g = xlStoryStage(L.story.byId[L.me.id]); return !g.complete && g.next.id === 'ws-story'; }), 'a player who finished the old campaign is offered the new missions');
  await pg.evaluate(() => pflxStoryGo('quest', 'a6-pitch'));
  ok(await pg.evaluate(() => document.querySelector('[data-k="pitch.problem"]').value === 'kept words'), 'saved answers are still in their boxes');
  ok(await pg.evaluate(() => window.__aw.length === 0), 'opening old progress pays nothing');

  // a new player: chapter page, level page, a new mission
  await open({ v: 2, done: {} });
  ok(/Season 1 · Alpha/i.test(await text()), 'a new player starts in Season 1, Alpha');
  await open(save(6)); if (SHOTS) await pg.waitForTimeout(500);
  await pg.evaluate(() => pflxStoryGo('chapter'));
  const ch = await text();
  ok(await pg.evaluate(() => [...document.querySelectorAll('.cm-lv.lock .cm-lvbody>b')].map(b => b.textContent).join('|')) === "SparkLab|Pitch Stage|Developer's Workshop 1|FeedForward|Developer's Workshop 2 · Plan|Developer's Workshop 2 · Exhibit|Creator's Showdown|Final Reload", 'SparkLab and everything after it stay closed until the work before them is done');
  ok(['Season 1', 'Season 2', 'Season 3', 'Season 4', 'Alpha to Epsilon', 'Zeta to Lambda', 'Nu to Sigma', 'Tau to Omega'].every(x => ch.includes(x)), 'the Chapter page shows four seasons');
  ok(await pg.evaluate(() => [...document.querySelectorAll('.cm-lvbody>b')].map(b => b.textContent).join('|')) === "Arrival|The Alter Ego|The Digital Citizen|BrandBuilder · Phase One|SparkLab|Pitch Stage|Developer's Workshop 1|FeedForward|Developer's Workshop 2 · Plan|Developer's Workshop 2 · Exhibit|Creator's Showdown|Final Reload|The Locator Key", 'twelve levels in template order, then the key');
  const shot = async (n, full) => { if (!SHOTS) return; await pg.waitForTimeout(600); await pg.evaluate(f => { const r = document.getElementById('xl-cm'); if (r) { r.scrollTop = 0; if (f) { r.style.position = 'absolute'; r.style.height = 'auto'; r.style.overflow = 'visible'; } } }, full); await pg.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: !!full });
    if (full) await pg.evaluate(() => { document.getElementById('xl-cm').removeAttribute('style'); }); };
  await shot('1-four-seasons', true);
  await pg.evaluate(() => pflxStoryGo('level', 'act-digital')); const lv = await text();
  ok(/Gamma/.test(lv) && /Delta/.test(lv) && /Checkpoint 3 of 5 · Weeks 5 and 6/i.test(lv) && /My Code/i.test(lv) && /Prompts and AI Promise/i.test(lv), 'a level groups its missions by week, each with its turn-in');
  await shot('2-level-digital-citizen', true);
  await pg.evaluate(() => pflxStoryGo('level', 'act-showdown')); const sd = await text();
  ok(/Launch Day/.test(sd) && !/Final Submission/i.test(sd), 'Omega’s two turn-ins are split: Launch Day here');
  await pg.evaluate(() => pflxStoryGo('level', 'act-reload')); ok(/Final Submission/i.test(await text()), 'and the Final Submission in Final Reload');
  await pg.evaluate(() => pflxStoryGo('quest', 'dc-footprint')); await shot('3-mission', true);
  await pg.click('[data-done="dc-footprint"]');
  ok(await pg.evaluate(() => !L.story.byId[L.me.id].done['dc-footprint'] && !window.__aw.length), 'an empty mission cannot be completed');
  await pg.fill('[data-k="work.dc-footprint.proud"]', 'My art page'); await pg.fill('[data-k="work.dc-footprint.change"]', 'Old photos'); await pg.click('[data-done="dc-footprint"]');
  ok(await pg.evaluate(() => window.__saved.done['dc-footprint'] && window.__saved.work['dc-footprint'].proud === 'My art page' && window.__aw.length === 1 && window.__aw[0][0] === 150), 'a finished mission saves its answers and pays once');
  await pg.evaluate(() => pflxStoryGo('quest', 'dc-footprint')); await pg.click('[data-done="dc-footprint"]');
  ok(await pg.evaluate(() => window.__aw.length === 1), 'saving it again pays nothing');
  const built = await pg.evaluate(() => { const bad = []; PFLX_STORY.acts.forEach(a => a.quests.forEach(q => { L.story.byId[L.me.id].done = Object.fromEntries(PFLX_STORY.acts.flatMap(x => x.quests).map(x => [x.id, 1])); pflxStoryGo('quest', q.id); const t = document.getElementById('sm-root').innerText; if (/being built|undefined|NaN/.test(t)) bad.push(q.id); })); return bad; });
  ok(!built.length, 'every quest page draws', built);
  await pg.setViewportSize({ width: 390, height: 800 }); await open(save(6)); await pg.evaluate(() => pflxStoryGo('level', 'act-digital'));
  ok(await pg.evaluate(() => { const r = document.getElementById('xl-cm'); return r.scrollWidth <= r.clientWidth + 1; }), 'the level page fits a phone');
  await shot('4-phone-level'); await pg.evaluate(() => xlStoryClose()); await pg.setViewportSize({ width: 1280, height: 900 });

  // Mission Control matching
  const M = await pg.evaluate(async () => { const k = xlChain.cpKeysFromRecord, out = {};
    out.item = k({ name: 'Anything', templateItem: 's2-c1' }); out.two = k({ name: 'Checkpoint Theta + Iota' }); out.one = k({ name: 'Checkpoint Zeta' }); out.none = k({ name: 'Spring pilot' }); out.eta = k({ name: 'Checkpoint Eta' });
    const db = { pflx_mc_checkpoints: { items: [
      { id: 'a1', name: 'Checkpoint Alpha', templateItem: 's1-c1', status: 'active', startDate: '2027-01-25', endDate: '2027-02-07' },
      { id: 'new1', name: 'Checkpoint Gamma', templateItem: 's1-c3', status: 'active', startDate: '2027-02-22', endDate: '2027-03-07' },
      { id: 'vision', name: 'Checkpoint Delta', status: 'active', startDate: '2027-03-01' },
      { id: 'old', name: 'Checkpoint Gamma', status: 'completed', startDate: '2027-06-01' }] } };
    window.kvLoad = async key => db[key] || null; const mc = await xlChain.loadMC(true); out.rec = [mc.alpha.id, mc.gamma.id, String(mc.delta)];
    const at = d => xlChain.activeKey(mc, d + 'T10:00:00'); out.days = [at('2027-01-24'), at('2027-02-07'), at('2027-02-21'), at('2027-02-22'), at('2027-04-01')]; return out; });
  ok(M.item.join() === 'zeta' && M.two.join() === 'theta,iota' && M.one.join() === 'zeta' && !M.none.length && !M.eta.length, 'records match by template key first, then by every letter in the name', M);
  ok(M.rec.join() === 'a1,new1,undefined', 'a running template checkpoint wins over older ones, whatever their names');
  ok(M.days.join() === 'alpha,alpha,alpha,gamma,gamma', 'with earlier checkpoints still open, today is the one that started last', M.days);
  // two cohorts at once: one in Season 1, one in Season 3; names are a group of two cohorts and a plain one
  const C = await pg.evaluate(async () => {
    const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), rec = (id, item, who, status) => ({ id, name: 'Checkpoint ' + id, templateItem: item, status, startDate: day(-3), endDate: day(10), assignedTo: who });
    window.__two = { cohortGroups: [{ id: 'cg-1', name: 'New Crew', cohorts: ['Lab A', 'Lab B'] }, { id: 'cg-2', name: 'Veterans', cohorts: [] }],
      pflx_mc_checkpoints: { items: [rec('open', 's1-c3', 'all', 'active'), rec('new', 's1-c1', ['New Crew'], 'active'), rec('vet', 's3-c1', ['cg-2'], 'active'), rec('vetold', 's1-c1', ['Veterans'], 'completed')] } };
    const was = window.kvLoad; window.kvLoad = async k => window.__two[k] ? JSON.parse(JSON.stringify(window.__two[k])) : null; window.saveSession = async s => s; window.__toast = []; window.toast = m => window.__toast.push(m);
    const X = xlChain, go = async o => { const s = X.buildSession({ cpMode: 'mc' }, null, null); Object.assign(s, { id: 'T' }, o); await X.followMC(s); return s.checkpoint || null; }, out = {};
    L.isHost = true; L.realIsHost = true; L.cfg.cohorts = [];
    out.a = await go({ allCohorts: false, cohorts: ['lab b'] }); out.v = await go({ allCohorts: false, cohorts: ['Veterans'] }); out.other = await go({ allCohorts: false, cohorts: ['Visitors'] });
    out.both = await go({ allCohorts: true, cohorts: [], checkpoint: 'zeta' }); out.warned = window.__toast.length;
    out.old = X.mcFor(X.state.recs, ['Veterans']).alpha.id; out.runs = X.runningCohorts(X.state.recs, []).map(r => r.label + ':' + r.key);
    // the builder
    await X.open(); const sel = (id, v) => { const e = document.getElementById(id); e.value = v; e.onchange(); };
    out.before = !!document.getElementById('xcCoh'); sel('xcCp', 'mc'); out.opts = [...document.querySelectorAll('#xcCoh option')].map(o => o.textContent);
    out.blocked = await X.create(); sel('xcCoh', 'New Crew'); return out; });
  ok(C.a === 'alpha' && C.v === 'nu' && C.other === 'gamma', 'each cohort follows its own checkpoint, through its cohort group; others get the one open to everyone', C);
  ok(C.both === 'zeta' && C.warned === 1, 'a session for cohorts on different letters keeps its checkpoint and says so', C);
  ok(C.old === 'vetold' && C.runs.join() === 'New Crew:alpha,Veterans:nu', 'a finished season stays with its cohort', C);
  ok(!C.before && C.opts.join('|') === 'Choose a cohort|New Crew · Season 1 · Alpha|Veterans · Season 3 · Nu' && C.blocked === null, 'the builder asks which cohort, and waits for the answer', C);
  await shot('6-host-two-cohorts');
  const B = await pg.evaluate(async () => { const s = await xlChain.create(); const same = xlChain.runningCohorts([{ status: 'active', who: ['a'], cohorts: ['a'], label: 'a', letters: ['alpha'] }, { status: 'active', who: ['b'], cohorts: ['b'], label: 'b', letters: ['alpha'] }], []); L.liveEditingSession = null;
    window.kvLoad = async k => k === 'pflx_mc_checkpoints' ? { items: [{ id: 'new1', name: 'Checkpoint Gamma', templateItem: 's1-c3', status: 'active', startDate: '2027-02-08', endDate: '2027-02-21' }] } : null; await xlChain.loadMC(true);
    return { cp: s.checkpoint, all: s.allCohorts, who: s.cohorts, same: same.length }; });
  ok(B.cp === 'alpha' && B.all === false && B.who.join() === 'Lab A,Lab B', 'the session is made for the chosen cohort', B);
  ok(B.same === 0, 'no question when both cohorts are on the same letter');
  await pg.evaluate(() => { L.isHost = true; L.realIsHost = true; L.screen = 'live'; render(); return xlChain.openSetups('gamma'); }); await pg.waitForSelector('#xsLt');
  ok(await pg.evaluate(() => document.querySelectorAll('.xc-tab').length === 20), 'Checkpoint Setups has the twenty letters');
  await shot('5-host-checkpoint-setups');
  ok(!errs.length, 'no page errors', errs); await br.close(); process.exit(0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
