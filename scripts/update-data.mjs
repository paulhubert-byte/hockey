import fs from 'node:fs';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

const UPDATE_DELAY_MS = 12 * 60 * 60 * 1000;
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DIVISION_NAMES = { Atlantic: 'Atlantique', Metropolitan: 'Métropolitaine', Central: 'Centrale', Pacific: 'Pacifique' };

export const NHL_TEAMS = {
  ANA: { city: 'Anaheim', name: 'Ducks', full: 'Anaheim Ducks' },
  BOS: { city: 'Boston', name: 'Bruins', full: 'Boston Bruins' },
  BUF: { city: 'Buffalo', name: 'Sabres', full: 'Buffalo Sabres' },
  CAR: { city: 'Caroline', name: 'Hurricanes', full: 'Caroline Hurricanes' },
  CBJ: { city: 'Columbus', name: 'Blue Jackets', full: 'Columbus Blue Jackets' },
  CGY: { city: 'Calgary', name: 'Flames', full: 'Calgary Flames' },
  CHI: { city: 'Chicago', name: 'Blackhawks', full: 'Chicago Blackhawks' },
  COL: { city: 'Colorado', name: 'Avalanche', full: 'Colorado Avalanche' },
  DAL: { city: 'Dallas', name: 'Stars', full: 'Dallas Stars' },
  DET: { city: 'Détroit', name: 'Red Wings', full: 'Détroit Red Wings' },
  EDM: { city: 'Edmonton', name: 'Oilers', full: 'Edmonton Oilers' },
  FLA: { city: 'Floride', name: 'Panthers', full: 'Floride Panthers' },
  LAK: { city: 'Los Angeles', name: 'Kings', full: 'Los Angeles Kings' },
  MIN: { city: 'Minnesota', name: 'Wild', full: 'Minnesota Wild' },
  MTL: { city: 'Montréal', name: 'Canadiens', full: 'Montréal Canadiens' },
  NJD: { city: 'New Jersey', name: 'Devils', full: 'New Jersey Devils' },
  NSH: { city: 'Nashville', name: 'Predators', full: 'Nashville Predators' },
  NYI: { city: 'New York', name: 'Islanders', full: 'New York Islanders' },
  NYR: { city: 'New York', name: 'Rangers', full: 'New York Rangers' },
  OTT: { city: 'Ottawa', name: 'Sénateurs', full: 'Ottawa Sénateurs' },
  PHI: { city: 'Philadelphie', name: 'Flyers', full: 'Philadelphie Flyers' },
  PIT: { city: 'Pittsburgh', name: 'Penguins', full: 'Pittsburgh Penguins' },
  SEA: { city: 'Seattle', name: 'Kraken', full: 'Seattle Kraken' },
  SJS: { city: 'San Jose', name: 'Sharks', full: 'San Jose Sharks' },
  STL: { city: 'St. Louis', name: 'Blues', full: 'St. Louis Blues' },
  TBL: { city: 'Tampa Bay', name: 'Lightning', full: 'Tampa Bay Lightning' },
  TOR: { city: 'Toronto', name: 'Maple Leafs', full: 'Toronto Maple Leafs' },
  UTA: { city: 'Utah', name: 'Mammoth', full: 'Utah Mammoth' },
  VAN: { city: 'Vancouver', name: 'Canucks', full: 'Vancouver Canucks' },
  VGK: { city: 'Vegas', name: 'Golden Knights', full: 'Vegas Golden Knights' },
  WPG: { city: 'Winnipeg', name: 'Jets', full: 'Winnipeg Jets' },
  WSH: { city: 'Washington', name: 'Capitals', full: 'Washington Capitals' }
};

const MAGNUS_CLUBS = [
  { city: 'Rouen', nickname: 'Dragons', club: 'Dragons de Rouen', aliases: ['Rouen'] },
  { city: 'Cergy-Pontoise', nickname: 'Jokers', club: 'Jokers de Cergy-Pontoise', aliases: ['Cergy', 'Cergy-Pontoise'] },
  { city: 'Briançon', nickname: 'Diables Rouges', club: 'Diables Rouges de Briançon', aliases: ['Briançon'] },
  { city: 'Grenoble', nickname: 'Brûleurs de Loups', club: 'Brûleurs de Loups de Grenoble', aliases: ['Grenoble'] },
  { city: 'Angers', nickname: 'Ducs', club: 'Ducs d’Angers', aliases: ['Angers', 'Ducs d\'Angers'] },
  { city: 'Amiens', nickname: 'Gothiques', club: 'Gothiques d’Amiens', aliases: ['Amiens', 'Gothiques d\'Amiens'] },
  { city: 'Anglet', nickname: 'Hormadi', club: 'Hormadi d’Anglet', aliases: ['Anglet', 'Hormadi'] },
  { city: 'Bordeaux', nickname: 'Boxers', club: 'Boxers de Bordeaux', aliases: ['Bordeaux'] },
  { city: 'Chamonix', nickname: 'Pionniers', club: 'Pionniers de Chamonix', aliases: ['Chamonix', 'Chamonix Mont-Blanc'] },
  { city: 'Gap', nickname: 'Rapaces', club: 'Rapaces de Gap', aliases: ['Gap'] },
  { city: 'Marseille', nickname: 'Spartiates', club: 'Spartiates de Marseille', aliases: ['Marseille'] },
  { city: 'Nice', nickname: 'Aigles', club: 'Aigles de Nice', aliases: ['Nice'] },
  { city: 'Français Volants', nickname: 'Français Volants', club: 'Français Volants Paris', aliases: ['Français Volants', 'Français Volants Paris'] }
];

function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function canonicalMagnusTeam(value) {
  const target = normalize(value);
  const club = MAGNUS_CLUBS.find(item => [item.city, item.club, ...item.aliases].some(alias => normalize(alias) === target));
  return club?.city || null;
}

function magnusClub(city) {
  const club = MAGNUS_CLUBS.find(item => item.city === city);
  if (!club) throw new Error(`Club Magnus inconnu : ${city}`);
  return club;
}

function nhlTeam(abbreviation) {
  const team = NHL_TEAMS[abbreviation];
  if (!team) throw new Error(`Équipe LNH inconnue : ${abbreviation}`);
  return team;
}

function decodeHtml(value) {
  const named = { nbsp: ' ', amp: '&', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };
  return String(value)
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (entity, name) => named[name.toLowerCase()] ?? entity);
}

function htmlLines(value) {
  return decodeHtml(
    String(value)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|h[1-6]|div|li|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]);
}

function parisParts(value) {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date(value));
  return Object.fromEntries(parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
}

export function formatShortDate(value) {
  const parts = parisParts(value);
  const day = Number(parts.day);
  return `${day === 1 ? '1er' : day} ${MONTHS_SHORT[Number(parts.month) - 1]}`;
}

export function formatDateTime(value) {
  const parts = parisParts(value);
  return `${Number(parts.day)} ${MONTHS_LONG[Number(parts.month) - 1]} ${parts.year}, ${Number(parts.hour)}h${parts.minute}`;
}

export function formatStamp(value) {
  const parts = parisParts(value);
  return `Données au ${Number(parts.day)} ${MONTHS_LONG[Number(parts.month) - 1]} ${parts.year}, ${Number(parts.hour)}h${parts.minute} · Heure de Paris`;
}

function upcomingLabel(value) {
  const parts = parisParts(value);
  return `${formatShortDate(value)} ${Number(parts.hour)}h${parts.minute}`;
}

export function extractData(html) {
  const match = html.match(/const DATA = (\{[\s\S]*?\n\});/);
  if (!match) throw new Error('Bloc DATA introuvable dans index.html');
  const data = vm.runInNewContext(`(${match[1]})`, Object.create(null), { timeout: 1000 });
  return { data, match };
}

export function replaceData(html, data) {
  const { match } = extractData(html);
  return html.slice(0, match.index) + `const DATA = ${JSON.stringify(data, null, 2)};` + html.slice(match.index + match[0].length);
}

export function isDue(value, now) {
  const start = Date.parse(value);
  if (!Number.isFinite(start)) throw new Error(`Date de match invalide : ${value}`);
  return now.getTime() >= start + UPDATE_DELAY_MS;
}

function dueSections(data, now) {
  return ['rouen', 'mtl']
    .filter(key => isDue(data[key].next.iso, now))
    .map(key => ({ key, match: data[key].next }));
}

async function fetchChecked(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: { 'user-agent': 'hockey-data-update/1.0' },
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} pour ${url}`);
  return response;
}

async function fetchJson(url, fetchImpl) {
  const response = await fetchChecked(url, fetchImpl);
  return response.json();
}

async function fetchText(url, fetchImpl) {
  const response = await fetchChecked(url, fetchImpl);
  return response.text();
}

function nhlSeason(value) {
  const date = new Date(value);
  const year = date.getUTCFullYear();
  const endYear = date.getUTCMonth() + 1 >= 7 ? year + 1 : year;
  return `${endYear - 1}${endYear}`;
}

function isFinal(game) {
  return ['FINAL', 'OFF'].includes(game.gameState);
}

function hasScore(game) {
  return Number.isInteger(game.homeTeam?.score) && Number.isInteger(game.awayTeam?.score);
}

function nhlDecision(game) {
  const period = game.gameOutcome?.lastPeriodType;
  if (period === 'OT') return ' prol.';
  if (period === 'SO') return ' tab';
  return '';
}

export function nhlGame(game) {
  const home = nhlTeam(game.homeTeam.abbrev);
  const away = nhlTeam(game.awayTeam.abbrev);
  const montrealHome = game.homeTeam.abbrev === 'MTL';
  const montrealScore = montrealHome ? game.homeTeam.score : game.awayTeam.score;
  const opponentScore = montrealHome ? game.awayTeam.score : game.homeTeam.score;
  return {
    d: formatShortDate(`${game.gameDate}T12:00:00Z`),
    m: `${home.name} – ${away.name}`,
    s: `${game.homeTeam.score}-${game.awayTeam.score}${nhlDecision(game)}`,
    r: montrealScore > opponentScore ? 'w' : 'l'
  };
}

function nhlNext(game, watch) {
  const home = nhlTeam(game.homeTeam.abbrev);
  const away = nhlTeam(game.awayTeam.abbrev);
  return {
    comp: 'LNH',
    home: home.name,
    homeSub: home.city,
    away: away.city,
    awaySub: away.name,
    iso: new Date(game.startTimeUTC).toISOString().replace('.000Z', 'Z'),
    place: game.venue?.default || 'Lieu à confirmer',
    watch
  };
}

export function nhlDivisions(standings) {
  const rows = { Atlantique: [], Métropolitaine: [], Centrale: [], Pacifique: [] };
  for (const team of standings) {
    const division = DIVISION_NAMES[team.divisionName];
    if (!division) continue;
    rows[division].push({
      sequence: team.divisionSequence,
      row: [nhlTeam(team.teamAbbrev.default).full, team.wins, team.losses, Number(team.pointPctg.toFixed(3))]
    });
  }
  for (const [division, teams] of Object.entries(rows)) {
    if (teams.length !== 8) throw new Error(`Classement ${division} incomplet : ${teams.length} équipes`);
    teams.sort((a, b) => a.sequence - b.sequence);
    rows[division] = teams.map(team => team.row);
  }
  return rows;
}

export function updateNhlData(data, schedule, standings, now) {
  const current = data.mtl.next;
  const start = Date.parse(current.iso);
  const dueGame = schedule.games.find(game => Date.parse(game.startTimeUTC) === start);
  if (!dueGame) throw new Error(`Match LNH introuvable pour ${current.iso}`);
  if (dueGame.gameType !== 2) {
    return { updated: false, reason: 'Seule la saison régulière LNH est automatisée' };
  }
  if (!isFinal(dueGame) || !hasScore(dueGame)) {
    return { updated: false, reason: `Le match LNH du ${current.iso} n’est pas encore final dans l’API` };
  }
  const finished = schedule.games
    .filter(game => isFinal(game) && hasScore(game) && Date.parse(game.startTimeUTC) <= now.getTime())
    .sort((a, b) => Date.parse(b.startTimeUTC) - Date.parse(a.startTimeUTC));
  const future = schedule.games
    .filter(game => !isFinal(game) && Date.parse(game.startTimeUTC) > now.getTime())
    .sort((a, b) => Date.parse(a.startTimeUTC) - Date.parse(b.startTimeUTC));
  if (!future.length) throw new Error('Aucun prochain match LNH à venir dans le calendrier');
  data.mtl.games = finished.slice(0, 5).map(nhlGame);
  data.mtl.next = nhlNext(future[0], current.watch);
  data.mtl.upcoming = future.slice(1, 5).map(game => {
    const home = nhlTeam(game.homeTeam.abbrev);
    const away = nhlTeam(game.awayTeam.abbrev);
    return [upcomingLabel(game.startTimeUTC), `${home.name} – ${away.name}`];
  });
  data.divisions = nhlDivisions(standings.standings);
  return { updated: true, label: `LNH : ${nhlGame(dueGame).m} ${nhlGame(dueGame).s}` };
}

async function updateNhl(data, now, fetchImpl) {
  const season = nhlSeason(data.mtl.next.iso);
  const scheduleUrl = `https://api-web.nhle.com/v1/club-schedule-season/MTL/${season}`;
  const standingsUrl = 'https://api-web.nhle.com/v1/standings/now';
  const [schedule, standings] = await Promise.all([
    fetchJson(scheduleUrl, fetchImpl),
    fetchJson(standingsUrl, fetchImpl)
  ]);
  const result = updateNhlData(data, schedule, standings, now);
  return { ...result, sources: [scheduleUrl, standingsUrl] };
}

function decisionMagnus(value) {
  if (!value) return '';
  if (/tab|tir/i.test(value)) return ' tab';
  if (/prol|overtime|\bot\b/i.test(value)) return ' prol.';
  return ` ${value}`;
}

function decisionHf(value) {
  const text = String(value || '');
  if (/tir|tab/i.test(text)) return ' tab';
  if (/prolongation|prol/i.test(text)) return ' prol.';
  return '';
}

export function parseHfResults(payload, currentNext) {
  const html = String(payload?.html ?? '');
  const expectedHome = canonicalMagnusTeam(currentNext.home);
  const expectedAway = canonicalMagnusTeam(currentNext.away);
  if (!expectedHome || !expectedAway) throw new Error('Équipes Magnus inconnues : ' + currentNext.home + ' – ' + currentNext.away);
  const expected = parisParts(currentNext.iso);
  for (const match of html.matchAll(/<div class="hfg-lm hfg-lm--res">([\s\S]*?)<\/div>/g)) {
    const block = match[1];
    const teams = [...block.matchAll(/<span>([^<]+)<\/span>(?:<abbr[^>]*title="([^"]*)"[^>]*>[^<]*<\/abbr>)?<b class="hfg-mono">(\d+)<\/b>/g)];
    if (teams.length !== 2) continue;
    const home = canonicalMagnusTeam(teams[0][1]);
    const away = canonicalMagnusTeam(teams[1][1]);
    if (home !== expectedHome || away !== expectedAway) continue;
    const date = block.match(/<b class="hfg-lm__date">(\d+)\/(\d+)<\/b>/);
    if (!date) throw new Error('Date du match Hockey Factory illisible');
    if (Number(date[1]) !== Number(expected.day) || Number(date[2]) !== Number(expected.month)) continue;
    const homeScore = Number(teams[0][3]);
    const awayScore = Number(teams[1][3]);
    if (!Number.isInteger(homeScore) || !Number.isInteger(awayScore)) throw new Error('Score Magnus illisible sur Hockey Factory');
    const decision = decisionHf(teams[0][2] || teams[1][2] || '');
    const rouenHome = home === 'Rouen';
    const rouenScore = rouenHome ? homeScore : awayScore;
    const opponentScore = rouenHome ? awayScore : homeScore;
    const link = block.match(/href="([^"]+)"/);
    return {
      game: {
        d: formatShortDate(currentNext.iso),
        comp: currentNext.comp.toLowerCase().includes('coupe') ? 'Coupe de France' : 'Magnus',
        m: home + ' – ' + away,
        s: homeScore + '-' + awayScore + decision,
        r: rouenScore > opponentScore ? 'w' : 'l'
      },
      url: link ? decodeHtml(link[1]) : 'https://hockeyfactory.fr/ligue-magnus/'
    };
  }
  return null;
}

async function fetchHfResult(currentNext, fetchImpl) {
  for (let page = 1; page <= 4; page++) {
    const url = 'https://hockeyfactory.fr/wp-json/hf/v1/calendrier?cat=ligue-magnus&type=resultats&page=' + page;
    const payload = await fetchJson(url, fetchImpl);
    const parsed = parseHfResults(payload, currentNext);
    if (parsed) return parsed;
  }
  throw new Error('Aucun résultat Magnus validé sur Hockey Factory pour ' + currentNext.home + ' – ' + currentNext.away);
}

export function parseMagnusPost(content, currentNext) {
  const lines = htmlLines(content);
  const resultLine = lines.find(line => /rouen/i.test(line) && line.includes('–') && /\d+\s*-\s*\d+/.test(line) && !/^\d+\s/.test(line));
  if (!resultLine) throw new Error('Résultat de Rouen absent de l’article');
  const match = resultLine.match(/^(.+?)\s+[–-]\s+(.+?)\s*:\s*(\d+)\s*-\s*(\d+)(?:\s*\(([^)]+)\))?$/);
  if (!match) throw new Error(`Score Magnus illisible : ${resultLine}`);
  const home = canonicalMagnusTeam(match[1]);
  const away = canonicalMagnusTeam(match[2]);
  if (!home || !away) throw new Error(`Équipes Magnus inconnues : ${match[1]} – ${match[2]}`);
  if (home !== canonicalMagnusTeam(currentNext.home) || away !== canonicalMagnusTeam(currentNext.away)) {
    throw new Error(`Le résultat ${home} – ${away} ne correspond pas au match attendu ${currentNext.home} – ${currentNext.away}`);
  }
  const homeScore = Number(match[3]);
  const awayScore = Number(match[4]);
  const rouenHome = home === 'Rouen';
  const rouenScore = rouenHome ? homeScore : awayScore;
  const opponentScore = rouenHome ? awayScore : homeScore;
  const game = {
    d: formatShortDate(currentNext.iso),
    comp: currentNext.comp.toLowerCase().includes('coupe') ? 'Coupe de France' : 'Magnus',
    m: `${home} – ${away}`,
    s: `${homeScore}-${awayScore}${decisionMagnus(match[5])}`,
    r: rouenScore > opponentScore ? 'w' : 'l'
  };
  const standingsAt = lines.findIndex(line => normalize(line) === 'classement');
  let table = null;
  if (standingsAt >= 0) {
    table = [];
    for (const line of lines.slice(standingsAt + 1)) {
      const row = line.match(/^(\d+)\s+(.+?)\s+(\d+)\/(\d+)\s+\((\d+)-(\d+)\)$/);
      if (!row) {
        if (table.length) break;
        continue;
      }
      const team = canonicalMagnusTeam(row[2]);
      if (!team) throw new Error(`Équipe du classement inconnue : ${row[2]}`);
      table.push([team, Number(row[3]), Number(row[4]), Number(row[5]), Number(row[6])]);
    }
    if (table.length !== 12) throw new Error(`Classement Magnus incomplet : ${table.length} équipes`);
  }
  return { game, table };
}

async function fetchMagnusResult(currentNext, now, fetchImpl) {
  const search = currentNext.comp.toLowerCase().includes('coupe') ? 'Coupe de France' : 'Ligue Magnus';
  const url = `https://planetehockey.com/wp-json/wp/v2/posts?search=${encodeURIComponent(search)}&per_page=20&_fields=id,date,link,title,content&orderby=date&order=desc`;
  const posts = await fetchJson(url, fetchImpl);
  const start = Date.parse(currentNext.iso);
  let lastError = null;
  for (const post of posts) {
    const published = Date.parse(`${post.date.replace(' ', 'T')}Z`);
    if (published < start - 24 * 60 * 60 * 1000 || published > now.getTime() + 2 * 60 * 60 * 1000) continue;
    try {
      const parsed = parseMagnusPost(post.content.rendered, currentNext);
      return { ...parsed, url: post.link };
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`Aucun résultat Magnus validé pour ${currentNext.home} – ${currentNext.away}${lastError ? ` (${lastError.message})` : ''}`);
}

function collectSportsEvents(value, events = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectSportsEvents(item, events);
    return events;
  }
  if (!value || typeof value !== 'object') return events;
  const type = value['@type'];
  if (type === 'SportsEvent' || (Array.isArray(type) && type.includes('SportsEvent'))) events.push(value);
  for (const child of Object.values(value)) collectSportsEvents(child, events);
  return events;
}

export function parseMagnusNext(html, currentNext, now) {
  const events = [];
  for (const match of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      collectSportsEvents(JSON.parse(match[1]), events);
    } catch {}
  }
  const unique = new Map();
  for (const event of events) {
    const home = canonicalMagnusTeam(event.homeTeam?.name);
    const away = canonicalMagnusTeam(event.awayTeam?.name);
    if (home !== 'Rouen' && away !== 'Rouen') continue;
    if (!Number.isFinite(Date.parse(event.startDate)) || Date.parse(event.startDate) <= now.getTime()) continue;
    unique.set(`${event['@id'] || event.name}-${event.startDate}`, { event, home, away });
  }
  const next = [...unique.values()].sort((a, b) => Date.parse(a.event.startDate) - Date.parse(b.event.startDate))[0];
  if (!next) throw new Error('Aucun prochain match de Rouen trouvé sur Hockey Factory');
  const home = magnusClub(next.home);
  const away = magnusClub(next.away);
  const location = next.event.location || {};
  const locality = location.address?.addressLocality;
  return {
    comp: currentNext.comp.toLowerCase().includes('coupe') ? 'Coupe de France' : 'Ligue Magnus',
    home: home.city,
    homeSub: home.nickname,
    away: away.city,
    awaySub: away.nickname,
    iso: next.event.startDate,
    place: `${location.name || 'Patinoire à confirmer'}${locality ? `, ${locality}` : ''}`,
    watch: currentNext.watch
  };
}

async function fetchMagnusNext(currentNext, now, fetchImpl) {
  const url = currentNext.comp.toLowerCase().includes('coupe')
    ? 'https://hockeyfactory.fr/coupe-de-france/'
    : 'https://hockeyfactory.fr/ligue-magnus/';
  const html = await fetchText(url, fetchImpl);
  return { next: parseMagnusNext(html, currentNext, now), url };
}

async function updateRouen(data, now, fetchImpl) {
  const current = data.rouen.next;
  if (!current.comp.toLowerCase().includes('ligue magnus')) {
    return { updated: false, reason: 'Seule la Ligue Magnus est automatisée pour Rouen', sources: [] };
  }
  const nextPromise = fetchMagnusNext(current, now, fetchImpl);
  let result;
  try {
    result = await fetchMagnusResult(current, now, fetchImpl);
  } catch {
    result = await fetchHfResult(current, fetchImpl);
  }
  const next = await nextPromise;
  data.rouen.games = [result.game, ...data.rouen.games.filter(game => !(game.d === result.game.d && game.m === result.game.m))].slice(0, 5);
  if (result.table) data.rouen.table = result.table;
  data.rouen.next = next.next;
  return {
    updated: true,
    label: `Rouen : ${result.game.m} ${result.game.s}`,
    game: result.game,
    next: next.next,
    sources: [result.url, next.url]
  };
}

function replaceRouenNote(html, update) {
  const note = `Dernier match : ${update.game.m} ${update.game.s} (${update.game.d}). Prochain match : ${formatDateTime(update.next.iso)}, ${update.next.home} – ${update.next.away}.`;
  const pattern = /(<ul class="games" id="rouen-games"><\/ul>\s*<p class="note">)[\s\S]*?(<\/p>)/;
  if (!pattern.test(html)) throw new Error('Note Rouen introuvable');
  return html.replace(pattern, `$1${escapeHtml(note)}$2`);
}

export async function runUpdate(html, nowValue, fetchImpl = fetch) {
  const now = new Date(nowValue);
  if (!Number.isFinite(now.getTime())) throw new Error(`Horodatage invalide : ${nowValue}`);
  const { data } = extractData(html);
  const due = dueSections(data, now);
  const updates = [];
  const pending = [];
  for (const section of due) {
    try {
      const result = section.key === 'mtl'
        ? await updateNhl(data, now, fetchImpl)
        : await updateRouen(data, now, fetchImpl);
      if (result.updated) updates.push({ section: section.key, ...result });
      else pending.push(`${section.key} : ${result.reason}`);
    } catch (error) {
      pending.push(`${section.key} : ${error.message}`);
    }
  }
  if (!updates.length) return { html, changed: false, updates, pending, due };
  let output = replaceData(html, data);
  output = output.replace(/<p class="stamp">[\s\S]*?<\/p>/, `<p class="stamp">${escapeHtml(formatStamp(now))}</p>`);
  const rouen = updates.find(update => update.section === 'rouen');
  if (rouen) output = replaceRouenNote(output, rouen);
  const script = output.match(/<script>([\s\S]*?)<\/script>/);
  if (!script) throw new Error('Script de la page introuvable après la mise à jour');
  new vm.Script(script[1]);
  const validated = extractData(output).data;
  if (validated.rouen.table.length !== 12) throw new Error('Classement Magnus incomplet après la mise à jour');
  for (const rows of Object.values(validated.divisions)) {
    if (rows.length !== 8) throw new Error('Classement LNH incomplet après la mise à jour');
  }
  return { html: output, changed: true, updates, pending, due };
}

function writeOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

async function main() {
  const path = new URL('../index.html', import.meta.url);
  const html = fs.readFileSync(path, 'utf8');
  const now = process.env.NOW || new Date().toISOString();
  const result = await runUpdate(html, now);
  if (!result.changed) {
    writeOutput('changed', 'false');
    console.log(JSON.stringify({ changed: false, pending: result.pending }, null, 2));
    return;
  }
  fs.writeFileSync(path, result.html);
  const title = `Mise à jour automatique — ${result.updates.map(update => update.section === 'mtl' ? 'LNH' : 'Rouen').join(' + ')}`;
  writeOutput('changed', 'true');
  writeOutput('title', title);
  console.log(JSON.stringify({ changed: true, title, pending: result.pending }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
