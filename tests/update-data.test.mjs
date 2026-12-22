import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {
  NHL_TEAMS,
  extractData,
  replaceData,
  isDue,
  formatStamp,
  parseMagnusPost,
  parseHfResults,
  parseMagnusNext,
  nhlDivisions,
  updateNhlData,
  runUpdate
} from '../scripts/update-data.mjs';

function baseData() {
  return {
    rouen: {
      next: {
        comp: 'Ligue Magnus · J22',
        home: 'Rouen',
        homeSub: 'Dragons',
        away: 'Briançon',
        awaySub: 'Diables Rouges',
        iso: '2026-12-18T20:00:00+01:00',
        place: 'Patinoire Île Lacroix, Rouen',
        watch: [{ label: 'Regarder sur Magnus.TV', url: 'https://www.magnus.tv', primary: true }]
      },
      games: [],
      table: [
        ['Rouen', 24, 56, 94, 47], ['Grenoble', 22, 55, 103, 44], ['Marseille', 23, 39, 72, 69],
        ['Angers', 24, 38, 72, 69], ['Chamonix', 23, 37, 73, 83], ['Bordeaux', 21, 35, 76, 69],
        ['Nice', 22, 34, 66, 66], ['Cergy-Pontoise', 22, 26, 67, 78], ['Amiens', 22, 25, 59, 83],
        ['Gap', 22, 24, 54, 77], ['Briançon', 22, 22, 44, 61], ['Anglet', 21, 11, 51, 85]
      ]
    },
    mtl: {
      next: {
        comp: 'LNH',
        home: 'Sabres',
        homeSub: 'Buffalo',
        away: 'Montréal',
        awaySub: 'Canadiens',
        iso: '2026-12-19T01:30:00+01:00',
        place: 'KeyBank Center, Buffalo',
        watch: [{ label: 'Regarder sur DAZN', url: 'https://www.dazn.com/fr-FR/home', primary: true }]
      },
      games: [],
      upcoming: []
    },
    divisions: nhlDivisions(standingsFixture())
  };
}

function htmlForData(data) {
  return `<html><body><p class="stamp">Ancienne date</p><ul class="games" id="rouen-games"></ul><p class="note">Ancienne note</p><script>\nconst DATA = ${JSON.stringify(data, null, 2)};\n</script></body></html>`;
}

const MAGNUS_RESULT_HTML = `
<h5>Ligue Magnus (FRA) – Saison régulière</h5>
<p><strong>Rouen</strong> – <strong>Briançon</strong>: 4-3<br>Angers – <strong>Grenoble</strong>: 2-8</p>
<h5>Classement</h5>
<p>1 Rouen 24/56 (94-47)<br>
2 Grenoble 22/55 (103-44)<br>
3 Marseille 23/39 (72-69)<br>
4 Angers 24/38 (72-69)<br>
5 Chamonix Mont-Blanc 23/37 (73-83)<br>
6 Bordeaux 21/35 (76-69)<br>
7 Nice 22/34 (66-66)<br>
8 Cergy-Pontoise 22/26 (67-78)<br>
9 Amiens 22/25 (59-83)<br>
10 Gap 22/24 (54-77)<br>
11 Briançon 22/22 (44-61)<br>
12 Anglet 21/11 (51-85)</p>`;

function magnusNextHtml() {
  const events = [
    {
      '@type': 'SportsEvent',
      '@id': 'https://hockeyfactory.fr/#match-rouen-cergy',
      name: 'Dragons de Rouen – Jokers de Cergy-Pontoise',
      startDate: '2026-12-20T18:00:00+01:00',
      homeTeam: { name: 'Dragons de Rouen' },
      awayTeam: { name: 'Jokers de Cergy-Pontoise' },
      location: { name: 'Patinoire Île Lacroix', address: { addressLocality: 'Rouen' } }
    },
    {
      '@type': 'SportsEvent',
      '@id': 'https://hockeyfactory.fr/#match-bordeaux-rouen',
      name: 'Boxers de Bordeaux – Dragons de Rouen',
      startDate: '2026-12-22T20:15:00+01:00',
      homeTeam: { name: 'Boxers de Bordeaux' },
      awayTeam: { name: 'Dragons de Rouen' },
      location: { name: 'Patinoire Mériadeck', address: { addressLocality: 'Bordeaux' } }
    }
  ];
  return `<html><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': events })}</script></html>`;
}

const DIVISIONS = {
  Atlantic: ['OTT', 'FLA', 'TBL', 'MTL', 'BOS', 'BUF', 'TOR', 'DET'],
  Metropolitan: ['CAR', 'NJD', 'NYI', 'NYR', 'WSH', 'PHI', 'PIT', 'CBJ'],
  Central: ['MIN', 'COL', 'UTA', 'NSH', 'DAL', 'STL', 'WPG', 'CHI'],
  Pacific: ['EDM', 'VGK', 'ANA', 'SJS', 'SEA', 'CGY', 'LAK', 'VAN']
};

function standingsFixture() {
  return Object.entries(DIVISIONS).flatMap(([divisionName, abbreviations]) => abbreviations.map((abbreviation, index) => ({
    teamAbbrev: { default: abbreviation },
    divisionName,
    divisionSequence: index + 1,
    wins: 10 + index,
    losses: 5,
    pointPctg: 0.666666
  })));
}

function scheduleFixture() {
  return {
    games: [
      {
        id: 1,
        gameType: 2,
        gameDate: '2026-12-18',
        startTimeUTC: '2026-12-19T00:30:00Z',
        gameState: 'OFF',
        awayTeam: { abbrev: 'MTL', score: 3 },
        homeTeam: { abbrev: 'BUF', score: 4 },
        gameOutcome: { lastPeriodType: 'OT' },
        venue: { default: 'KeyBank Center' }
      },
      {
        id: 2,
        gameType: 2,
        gameDate: '2026-12-15',
        startTimeUTC: '2026-12-16T01:00:00Z',
        gameState: 'FINAL',
        awayTeam: { abbrev: 'EDM', score: 1 },
        homeTeam: { abbrev: 'MTL', score: 4 },
        gameOutcome: { lastPeriodType: 'REG' },
        venue: { default: 'Centre Bell' }
      },
      {
        id: 3,
        gameType: 2,
        gameDate: '2026-12-19',
        startTimeUTC: '2026-12-20T00:00:00Z',
        gameState: 'FUT',
        awayTeam: { abbrev: 'MTL' },
        homeTeam: { abbrev: 'MIN' },
        venue: { default: 'Grand Casino Arena' }
      },
      {
        id: 4,
        gameType: 2,
        gameDate: '2026-12-22',
        startTimeUTC: '2026-12-23T00:00:00Z',
        gameState: 'FUT',
        awayTeam: { abbrev: 'MTL' },
        homeTeam: { abbrev: 'CBJ' },
        venue: { default: 'Nationwide Arena' }
      },
      {
        id: 5,
        gameType: 2,
        gameDate: '2026-12-26',
        startTimeUTC: '2026-12-27T00:00:00Z',
        gameState: 'FUT',
        awayTeam: { abbrev: 'TOR' },
        homeTeam: { abbrev: 'MTL' },
        venue: { default: 'Centre Bell' }
      },
      {
        id: 6,
        gameType: 2,
        gameDate: '2026-12-27',
        startTimeUTC: '2026-12-28T00:00:00Z',
        gameState: 'FUT',
        awayTeam: { abbrev: 'DAL' },
        homeTeam: { abbrev: 'MTL' },
        venue: { default: 'Centre Bell' }
      },
      {
        id: 7,
        gameType: 2,
        gameDate: '2026-12-29',
        startTimeUTC: '2026-12-30T00:00:00Z',
        gameState: 'FUT',
        awayTeam: { abbrev: 'CBJ' },
        homeTeam: { abbrev: 'MTL' },
        venue: { default: 'Centre Bell' }
      }
    ]
  };
}

function jsonResponse(value) {
  return { ok: true, json: async () => value };
}

function textResponse(value) {
  return { ok: true, text: async () => value };
}

test('extractData et replaceData conservent un bloc DATA valide', () => {
  const html = htmlForData(baseData());
  const { data } = extractData(html);
  assert.equal(data.rouen.next.home, 'Rouen');
  data.rouen.next.home = 'Test';
  const output = replaceData(html, data);
  assert.equal(extractData(output).data.rouen.next.home, 'Test');
  assert(output.includes('<p class="stamp">Ancienne date</p>'));
});

test('le délai de douze heures est inclusif et précis', () => {
  const start = '2026-12-18T20:00:00+01:00';
  assert.equal(isDue(start, new Date('2026-12-19T06:59:59Z')), false);
  assert.equal(isDue(start, new Date('2026-12-19T07:00:00Z')), true);
});

test('formatStamp utilise la date et l’heure de Paris', () => {
  assert.equal(formatStamp('2026-12-19T09:28:00Z'), 'Données au 19 décembre 2026, 10h28 · Heure de Paris');
});

test('parseMagnusPost lit le score et les douze lignes du classement', () => {
  const data = baseData();
  const result = parseMagnusPost(MAGNUS_RESULT_HTML, data.rouen.next);
  assert.deepEqual(result.game, { d: '18 déc.', comp: 'Magnus', m: 'Rouen – Briançon', s: '4-3', r: 'w' });
  assert.equal(result.table.length, 12);
  assert.deepEqual(result.table[0], ['Rouen', 24, 56, 94, 47]);
  assert.equal(result.table[4][0], 'Chamonix');
});

test('parseMagnusPost refuse un résultat qui ne correspond pas au match attendu', () => {
  const data = baseData();
  data.rouen.next.away = 'Cergy-Pontoise';
  assert.throws(() => parseMagnusPost(MAGNUS_RESULT_HTML, data.rouen.next), /ne correspond pas/);
});

test('parseMagnusNext choisit le prochain match de Rouen et son lieu', () => {
  const data = baseData();
  const next = parseMagnusNext(magnusNextHtml(), data.rouen.next, new Date('2026-12-19T09:00:00Z'));
  assert.equal(next.home, 'Rouen');
  assert.equal(next.homeSub, 'Dragons');
  assert.equal(next.away, 'Cergy-Pontoise');
  assert.equal(next.awaySub, 'Jokers');
  assert.equal(next.iso, '2026-12-20T18:00:00+01:00');
  assert.equal(next.place, 'Patinoire Île Lacroix, Rouen');
});

test('nhlDivisions produit huit équipes par division avec les noms complets', () => {
  const divisions = nhlDivisions(standingsFixture());
  assert.equal(Object.keys(NHL_TEAMS).length, 32);
  for (const rows of Object.values(divisions)) assert.equal(rows.length, 8);
  assert.deepEqual(divisions.Atlantique[3], ['Montréal Canadiens', 13, 5, 0.667]);
});

test('updateNhlData met à jour les résultats, le prochain match et les divisions', () => {
  const data = baseData();
  const result = updateNhlData(data, scheduleFixture(), { standings: standingsFixture() }, new Date('2026-12-19T06:30:00Z'));
  assert.equal(result.updated, true);
  assert.deepEqual(data.mtl.games[0], { d: '18 déc.', m: 'Sabres – Canadiens', s: '4-3 prol.', r: 'l' });
  assert.equal(data.mtl.next.home, 'Wild');
  assert.equal(data.mtl.next.away, 'Montréal');
  assert.equal(data.mtl.next.iso, '2026-12-20T00:00:00Z');
  assert.deepEqual(data.mtl.upcoming[0], ['23 déc. 1h00', 'Blue Jackets – Canadiens']);
  assert.equal(data.divisions.Atlantique[3][0], 'Montréal Canadiens');
});

test('updateNhlData attend un score final avant de modifier les données', () => {
  const data = baseData();
  const schedule = scheduleFixture();
  schedule.games[0].gameState = 'FUT';
  delete schedule.games[0].awayTeam.score;
  delete schedule.games[0].homeTeam.score;
  const before = structuredClone(data.mtl.next);
  const result = updateNhlData(data, schedule, { standings: standingsFixture() }, new Date('2026-12-19T06:30:00Z'));
  assert.equal(result.updated, false);
  assert.deepEqual(data.mtl.next, before);
});

test('runUpdate ne fait aucun appel réseau avant le délai de douze heures', async () => {
  const data = baseData();
  data.rouen.next.iso = '2026-12-25T18:00:00+01:00';
  data.mtl.next.iso = '2026-12-25T01:30:00+01:00';
  let calls = 0;
  const result = await runUpdate(htmlForData(data), '2026-12-19T00:00:00Z', async () => {
    calls += 1;
    throw new Error('Appel inattendu');
  });
  assert.equal(result.changed, false);
  assert.equal(calls, 0);
});

test('runUpdate produit une page LNH complète après échéance', async () => {
  const data = baseData();
  data.rouen.next.iso = '2026-12-25T18:00:00+01:00';
  const fetchMock = async url => {
    if (url.includes('club-schedule-season')) return jsonResponse(scheduleFixture());
    if (url.includes('standings/now')) return jsonResponse({ standings: standingsFixture() });
    throw new Error(`URL inattendue : ${url}`);
  };
  const result = await runUpdate(htmlForData(data), '2026-12-19T12:30:00Z', fetchMock);
  assert.equal(result.changed, true);
  assert.equal(result.updates.length, 1);
  assert(result.html.includes('Données au 19 décembre 2026, 13h30 · Heure de Paris'));
  assert(result.html.includes('Montréal Canadiens'));
  assert.equal(extractData(result.html).data.mtl.next.home, 'Wild');
});

test('runUpdate produit une page Rouen complète après échéance', async () => {
  const data = baseData();
  data.mtl.next.iso = '2026-12-25T01:30:00+01:00';
  const posts = [{
    id: 1,
    date: '2026-12-18T23:37:00',
    link: 'https://planetehockey.com/exemple',
    content: { rendered: MAGNUS_RESULT_HTML }
  }];
  const fetchMock = async url => {
    if (url.includes('planetehockey.com/wp-json')) return jsonResponse(posts);
    if (url.includes('hockeyfactory.fr/ligue-magnus')) return textResponse(magnusNextHtml());
    throw new Error(`URL inattendue : ${url}`);
  };
  const result = await runUpdate(htmlForData(data), '2026-12-19T07:00:00Z', fetchMock);
  assert.equal(result.changed, true);
  assert.equal(result.updates.length, 1);
  const updated = extractData(result.html).data;
  assert.equal(updated.rouen.games[0].s, '4-3');
  assert.equal(updated.rouen.table.length, 12);
  assert.equal(updated.rouen.next.away, 'Cergy-Pontoise');
  assert(result.html.includes('Dernier match : Rouen – Briançon 4-3'));
});

test('updateNhlData refuse les playoffs sans modifier les données', () => {
  const data = baseData();
  const schedule = scheduleFixture();
  schedule.games[0].gameType = 3;
  const before = structuredClone(data);
  const result = updateNhlData(data, schedule, { standings: standingsFixture() }, new Date('2026-12-19T06:30:00Z'));
  assert.equal(result.updated, false);
  assert.match(result.reason, /saison régulière/);
  assert.deepEqual(data, before);
});

test('runUpdate ignore les coupes sans appel réseau', async () => {
  const data = baseData();
  data.rouen.next.comp = 'Coupe de France';
  data.mtl.next.iso = '2026-12-25T01:30:00+01:00';
  let calls = 0;
  const result = await runUpdate(htmlForData(data), '2026-12-19T07:00:00Z', async () => {
    calls += 1;
    throw new Error('Appel inattendu');
  });
  assert.equal(result.changed, false);
  assert.equal(calls, 0);
  assert.match(result.pending[0], /Ligue Magnus/);
});

test('runUpdate publie Montréal même si Rouen est en attente', async () => {
  const data = baseData();
  const rouenBefore = structuredClone(data.rouen.next);
  const mtlBefore = data.mtl.next.iso;
  const fetchMock = async url => {
    if (url.includes('club-schedule-season')) return jsonResponse(scheduleFixture());
    if (url.includes('standings/now')) return jsonResponse({ standings: standingsFixture() });
    if (url.includes('planetehockey.com/wp-json')) return jsonResponse([]);
    if (url.includes('hockeyfactory.fr/ligue-magnus')) return textResponse(magnusNextHtml());
    throw new Error(`URL inattendue : ${url}`);
  };
  const result = await runUpdate(htmlForData(data), '2026-12-19T12:30:00Z', fetchMock);
  assert.equal(result.changed, true);
  assert.deepEqual(result.updates.map(update => update.section), ['mtl']);
  assert.equal(result.pending.length, 1);
  const updated = extractData(result.html).data;
  assert.notEqual(updated.mtl.next.iso, mtlBefore);
  assert.deepEqual(JSON.parse(JSON.stringify(updated.rouen.next)), rouenBefore);
});

test('runUpdate publie Rouen même si Montréal est en attente', async () => {
  const data = baseData();
  const mtlBefore = structuredClone(data.mtl.next);
  const posts = [{
    id: 1,
    date: '2026-12-18T23:37:00',
    link: 'https://planetehockey.com/exemple',
    content: { rendered: MAGNUS_RESULT_HTML }
  }];
  const fetchMock = async url => {
    if (url.includes('club-schedule-season')) throw new Error('LNH indisponible');
    if (url.includes('standings/now')) return jsonResponse({ standings: standingsFixture() });
    if (url.includes('planetehockey.com/wp-json')) return jsonResponse(posts);
    if (url.includes('hockeyfactory.fr/ligue-magnus')) return textResponse(magnusNextHtml());
    throw new Error(`URL inattendue : ${url}`);
  };
  const result = await runUpdate(htmlForData(data), '2026-12-19T12:30:00Z', fetchMock);
  assert.equal(result.changed, true);
  assert.deepEqual(result.updates.map(update => update.section), ['rouen']);
  assert.equal(result.pending.length, 1);
  assert.match(result.pending[0], /^mtl/);
  const updated = extractData(result.html).data;
  assert.equal(updated.rouen.next.away, 'Cergy-Pontoise');
  assert.deepEqual(JSON.parse(JSON.stringify(updated.mtl.next)), mtlBefore);
});

test('index.html et ses données sont valides', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/);
  assert(script, 'Script de la page introuvable');
  new vm.Script(script[1]);
  const { data } = extractData(html);
  assert.equal(data.rouen.table.length, 12);
  for (const rows of Object.values(data.divisions)) assert.equal(rows.length, 8);
});

test('le workflow reteste, pousse sur main sans écraser puis vérifie Pages', () => {
  const workflow = fs.readFileSync(new URL('../.github/workflows/update-data.yml', import.meta.url), 'utf8');
  const testsAfter = workflow.indexOf('Tests après mise à jour');
  const publish = workflow.indexOf('Publier directement sur main');
  const push = workflow.indexOf('git push origin HEAD:main');
  const pages = workflow.indexOf('Vérifier la publication Pages');
  assert(testsAfter > 0, 'Tests après génération absents');
  assert(publish > testsAfter, 'Publication avant les tests après génération');
  assert(push > publish, 'Push direct absent');
  assert(pages > push, 'Vérification Pages absente ou antérieure au push');
  assert(workflow.includes("cron: '*/5 * * * *'"));
  assert(workflow.includes('if [ "$remote_sha" != "$base_sha" ]'));
  assert(workflow.includes('nouvelle tentative au prochain contrôle."\n            exit 0'));
  assert(workflow.includes('pages: write'));
  assert(workflow.includes('repos/$GH_REPO/pages/builds/latest'));
  assert(workflow.includes('--method POST "repos/$GH_REPO/pages/builds"'));
  assert(!workflow.includes('gh pr create'));
  assert(!workflow.includes('gh pr merge'));
  assert(!workflow.includes('pull-requests: write'));
  assert(workflow.includes('group: hockey-data-update-${{ github.event_name }}-${{ github.ref }}'));
  assert(workflow.includes("if: github.event_name != 'pull_request'"));
});


const HF_PAGE_RESULTATS = {
  html: [
    '<div class="hfg-lm hfg-lm--res"><a class="hfg-lm__voir" href="https://hockeyfactory.fr/app/match/snc-1/" aria-label="Voir le match : Aigles de Nice 2, Hormadi d’Anglet 3"></a>',
    '<span class="hfg-lm__quand" aria-hidden="true"><b class="hfg-lm__date">20/12</b><small>J23</small></span>',
    '<span class="hfg-lm__eqs" aria-hidden="true"><span class="hfg-lm__eq is-perdant"><img src="https://hockeyfactory.fr/nice.webp" alt="" width="24" height="24" loading="lazy" decoding="async"><span>Nice</span><b class="hfg-mono">2</b></span>',
    '<span class="hfg-lm__eq"><img src="https://hockeyfactory.fr/anglet.webp" alt="" width="24" height="24" loading="lazy" decoding="async"><span>Anglet</span><abbr class="hfg-lm__prec" title="après prolongation">a.p.</abbr><b class="hfg-mono">3</b></span></span></div>',
    '<div class="hfg-lm hfg-lm--res"><a class="hfg-lm__voir" href="https://hockeyfactory.fr/app/match/snc-2/" aria-label="Voir le match : Dragons de Rouen 6, Jokers de Cergy-Pontoise 2"></a>',
    '<span class="hfg-lm__quand" aria-hidden="true"><b class="hfg-lm__date">20/12</b><small>J23</small></span>',
    '<span class="hfg-lm__eqs" aria-hidden="true"><span class="hfg-lm__eq"><img src="https://hockeyfactory.fr/rouen.webp" alt="" width="24" height="24" loading="lazy" decoding="async"><span>Rouen</span><b class="hfg-mono">6</b></span>',
    '<span class="hfg-lm__eq is-perdant"><img src="https://hockeyfactory.fr/cergy.webp" alt="" width="24" height="24" loading="lazy" decoding="async"><span>Cergy</span><b class="hfg-mono">2</b></span></span></div>'
  ].join('')
};

function rouenCergyNext() {
  return {
    comp: 'Ligue Magnus · J23',
    home: 'Rouen',
    homeSub: 'Dragons',
    away: 'Cergy-Pontoise',
    awaySub: 'Jokers',
    iso: '2026-12-20T18:00:00+01:00',
    place: 'Patinoire Île Lacroix, Rouen',
    watch: [{ label: 'Regarder sur Magnus.TV', url: 'https://www.magnus.tv', primary: true }]
  };
}

test('parseHfResults lit le score, la décision et le lien du repli Hockey Factory', () => {
  const result = parseHfResults(HF_PAGE_RESULTATS, rouenCergyNext());
  assert.deepEqual(result.game, { d: '20 déc.', comp: 'Magnus', m: 'Rouen – Cergy-Pontoise', s: '6-2', r: 'w' });
  assert.equal(result.url, 'https://hockeyfactory.fr/app/match/snc-2/');
});

test('parseHfResults gère prolongation et tirs au but, et ignore une autre date', () => {
  const prolongation = parseHfResults(
    { html: '<div class="hfg-lm hfg-lm--res"><a class="hfg-lm__voir" href="https://hockeyfactory.fr/app/match/snc-3/"></a><span class="hfg-lm__quand"><b class="hfg-lm__date">20/12</b><small>J23</small></span><span class="hfg-lm__eq"><span>Grenoble</span><abbr title="après prolongation">a.p.</abbr><b class="hfg-mono">3</b></span><span class="hfg-lm__eq is-perdant"><span>Rouen</span><b class="hfg-mono">2</b></span></div>' },
    { ...rouenCergyNext(), home: 'Grenoble', away: 'Rouen' }
  );
  assert.deepEqual(prolongation.game, { d: '20 déc.', comp: 'Magnus', m: 'Grenoble – Rouen', s: '3-2 prol.', r: 'l' });
  const tirsAuBut = parseHfResults(
    { html: '<div class="hfg-lm hfg-lm--res"><a class="hfg-lm__voir" href="https://hockeyfactory.fr/app/match/snc-4/"></a><span class="hfg-lm__quand"><b class="hfg-lm__date">20/12</b><small>J23</small></span><span class="hfg-lm__eq"><span>Rouen</span><b class="hfg-mono">4</b></span><span class="hfg-lm__eq is-perdant"><span>Grenoble</span><abbr title="après tirs au but">t.a.b.</abbr><b class="hfg-mono">5</b></span></div>' },
    { ...rouenCergyNext(), away: 'Grenoble' }
  );
  assert.deepEqual(tirsAuBut.game, { d: '20 déc.', comp: 'Magnus', m: 'Rouen – Grenoble', s: '4-5 tab', r: 'l' });
  assert.equal(parseHfResults({ html: HF_PAGE_RESULTATS.html.replace(/20\/12/g, '13/12') }, rouenCergyNext()), null);
});

test('runUpdate publie Rouen par repli Hockey Factory sans toucher au classement', async () => {
  const data = baseData();
  data.mtl.next.iso = '2026-12-25T01:30:00+01:00';
  data.rouen.next = rouenCergyNext();
  const tableBefore = structuredClone(data.rouen.table);
  let appelsCalendrier = 0;
  const fetchMock = async url => {
    if (url.includes('planetehockey.com/wp-json')) return jsonResponse([]);
    if (url.includes('hf/v1/calendrier')) {
      appelsCalendrier += 1;
      assert.match(url, /page=1$/);
      return jsonResponse(HF_PAGE_RESULTATS);
    }
    if (url.includes('hockeyfactory.fr/ligue-magnus')) return textResponse(magnusNextHtml());
    throw new Error('URL inattendue : ' + url);
  };
  const result = await runUpdate(htmlForData(data), '2026-12-21T05:00:00Z', fetchMock);
  assert.equal(result.changed, true);
  assert.deepEqual(result.updates.map(update => update.section), ['rouen']);
  assert.equal(appelsCalendrier, 1);
  const updated = extractData(result.html).data;
  assert.equal(updated.rouen.games[0].s, '6-2');
  assert.deepEqual(JSON.parse(JSON.stringify(updated.rouen.table)), tableBefore);
  assert.match(result.html, /Rouen – Cergy-Pontoise 6-2/);
});

test('runUpdate reste en attente si Planète Hockey et le repli échouent tous les deux', async () => {
  const data = baseData();
  data.mtl.next.iso = '2026-12-25T01:30:00+01:00';
  data.rouen.next = rouenCergyNext();
  const fetchMock = async url => {
    if (url.includes('planetehockey.com/wp-json')) return jsonResponse([]);
    if (url.includes('hf/v1/calendrier')) throw new Error('Hockey Factory indisponible');
    if (url.includes('hockeyfactory.fr/ligue-magnus')) return textResponse(magnusNextHtml());
    throw new Error('URL inattendue : ' + url);
  };
  const result = await runUpdate(htmlForData(data), '2026-12-21T05:00:00Z', fetchMock);
  assert.equal(result.changed, false);
  assert.equal(result.pending.length, 1);
  assert.match(result.pending[0], /^rouen/);
});
