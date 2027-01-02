// The campaign lives once, in window.PFLX_STORY. The host panel (XL_STORY),
// the bridge's quest list (SMF_STORY) and the season spec (SMF_SEASON.acts)
// are copies of it. Run this after editing a level or a quest:
//   node scripts/sync_campaign.js index.html          rewrites the copies
//   node scripts/sync_campaign.js index.html --check  exits 1 if they differ
'use strict';
const fs = require('fs');
const file = process.argv.slice(2).find(a => a[0] !== '-') || 'index.html', check = process.argv.includes('--check');
const src = fs.readFileSync(file, 'utf8');
function story(text) {
  const i = text.indexOf('window.PFLX_STORY = {'), j = text.indexOf('</script>', i);
  const w = {}; new Function('window', text.slice(i, j))(w); return w.PFLX_STORY;
}
const D = story(src);
const GREEK = {}; D.seasons.forEach(s => s.letters.forEach(w => { GREEK[w.g.toLowerCase()] = w.g; }));
// strand, X-Gem, stats: what the Evo side reads for each level
const SPEC = {
  act0: ['CN', 'X-Bot', ['GUARD', 'LUCK']], act1: ['CN', 'CharacterForge', ['GUARD', 'LUCK']],
  'act-digital': ['RE', 'X-Bot', ['GUARD']], act2: ['CN', 'ClientCall', ['GUARD', 'LUCK']],
  act3: ['ID', 'ThinkTable', ['HACK']], 'act-pitch': ['PR', 'X-Bot', ['POWER', 'SPEED']],
  act4: ['CR', 'ProtoDev', ['POWER']], act5: ['RE', 'ProtoDev', ['GUARD']],
  act6: ['PR', 'ProtoDev', ['POWER', 'SPEED']], 'act-exhibit': ['PR', 'ProtoDev', ['POWER', 'SPEED']], 'act-showdown': ['CR', 'all four', ['POWER', 'SPEED']],
  'act-reload': ['PR', 'all four', ['POWER', 'SPEED']]
};
const total = D.acts.reduce((n, a) => n + a.quests.length, 0);
const XL = { total, acts: D.acts.map(a => Object.assign({ id: a.id, n: a.n, s: a.season, t: a.title }, a.added ? { added: true } : {}, { q: a.quests.map(q => [q.id, q.title]) })) };
const SMF = { version: '1.0', acts: D.acts.map(a => ({ id: a.id, n: a.n, title: a.title, sub: a.sub, accent: a.accent,
  quests: a.quests.map(q => Object.assign({ id: q.id, title: q.title, xc: q.xc }, q.needs ? { needs: q.needs } : {}, q.repeat ? { repeat: true } : {})) })) };
function seasonActs() {
  return D.acts.map(a => { const [strand, gem, stats] = SPEC[a.id], last = a.quests[a.quests.length - 1];
    return { id: a.id, n: a.n, title: a.title, sub: a.sub, accent: a.accent, season: a.season, project: a.title,
      checkpoint: [...new Set(a.quests.map(q => GREEK[q.letter]))].join(', '), strand, gem,
      quests: a.quests.map(q => ({ id: q.id, title: q.title, kind: q.kind, xc: q.xc, xp: q.xp, mins: q.mins, blurb: q.blurb, needs: q.needs || [], link: q.link || null,
        cp: q.cp || GREEK[q.letter], mc: 'job:' + q.id, node: '', strand, stats, syncXp: q.xp, orbs: Math.round(q.xp / 5), checkpointGate: q === last })) }; });
}
// keeps the spacing the season spec has always had ("a": 1, "b": 2), which tests match on
function spaced(v) {
  if (Array.isArray(v)) return '[' + v.map(spaced).join(', ') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).map(k => JSON.stringify(k) + ': ' + spaced(v[k])).join(', ') + '}';
  return JSON.stringify(v);
}
const out = src.split('\n').map(line => {
  if (line.startsWith('    const XL_STORY = {')) return '    const XL_STORY = ' + JSON.stringify(XL) + ';';
  if (line.startsWith('window.SMF_STORY = window.SMF_STORY || {')) return 'window.SMF_STORY = window.SMF_STORY || ' + JSON.stringify(SMF) + ';';
  if (line.startsWith('window.SMF_SEASON = {')) {
    const o = JSON.parse(line.slice('window.SMF_SEASON = '.length).replace(/;\s*$/, ''));
    o.acts = seasonActs(); o.checkpoints = D.seasons.flatMap(s => s.letters.map(w => w.g));
    return 'window.SMF_SEASON = ' + spaced(o) + ';';
  }
  return line;
}).join('\n');
if (check) { if (out !== src) { console.log('campaign copies are out of step: run node scripts/sync_campaign.js'); process.exit(1); } console.log('campaign copies match, ' + total + ' quests'); }
else { fs.writeFileSync(file, out); console.log('synced, ' + total + ' quests'); }
