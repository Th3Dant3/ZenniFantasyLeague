const API_URL =
  'https://script.google.com/a/macros/zennioptical.com/s/AKfycbzKMV9Vy3fq2UQlT8Z5Ll67gsEieLE1EhrFQ13hnENcNzp2FOX-2lBv402tSvivKeriOg/exec';

const R10C_BROWSER_SEASON = 2026; // Intentionally pinned until activation migration.
const R10C_BROWSER_SCOPE = `1310132533:${R10C_BROWSER_SEASON}:`;

const FantasyPerf = (() => {
  const navStart = performance.timeOrigin || Date.now();
  let seq = 0;

  function nowFromNav() {
    return performance.now();
  }

  function log(message, data = {}) {
    console.log(`[FantasyPerf] ${message}`, data);
  }

  function start(label, data = {}) {
    const id = ++seq;
    const started = performance.now();

    log(`▶ ${label} #${id}`, data);

    return {
      id,
      end(extra = {}) {
        const durationMs = performance.now() - started;
        log(`✓ ${label} #${id}: ${durationMs.toFixed(1)} ms`, {
          durationMs: Number(durationMs.toFixed(1)),
          ...extra
        });
        return durationMs;
      },
      fail(error, extra = {}) {
        const durationMs = performance.now() - started;
        log(`✗ ${label} #${id}: ${durationMs.toFixed(1)} ms`, {
          durationMs: Number(durationMs.toFixed(1)),
          error: error && error.message ? error.message : String(error),
          ...extra
        });
        return durationMs;
      }
    };
  }

  return {
    log,
    start,
    nowFromNav
  };
})();

FantasyPerf.log(
  `JS executing at ${FantasyPerf.nowFromNav().toFixed(1)} ms after navigation start`
);

document.addEventListener('DOMContentLoaded', () => {
  FantasyPerf.log(
    `DOMContentLoaded fired at ${FantasyPerf.nowFromNav().toFixed(1)} ms after navigation start`
  );
}, { once: true });

window.addEventListener('load', () => {
  FantasyPerf.log(
    `window.load at ${FantasyPerf.nowFromNav().toFixed(1)} ms after navigation start`
  );
}, { once: true });

const CUSTOM_TEAM_ICONS = Object.freeze({
  1: 'assets/teams/main-event-dante.png',
  2: 'assets/teams/iambad2.png',
  3: 'assets/teams/brittanys-brilliant-team.png',
  4: 'assets/teams/cheetahs-and-cleats.png',
  5: 'assets/teams/baby-back-gibbs.png',
  6: 'assets/teams/devins-dawg-pound.png',
  7: 'assets/teams/caleb-days-dynasty.png',
  8: 'assets/teams/here-comes-the-boom.png',
  9: 'assets/teams/go-birds.png',
  10: 'assets/teams/canadian-football-league.png',
  11: 'assets/teams/740-bad-dads-club.png',
  12: 'assets/teams/jeremys-scary-team.png'
});

// Short labels for the win-chance line under each matchup row.
const CUSTOM_TEAM_SHORT_NAMES = Object.freeze({
  1: 'Dante',
  2: 'iambad2',
  3: "Brittany's",
  4: 'Cheetahs',
  5: 'Baby Back',
  6: "Devin's",
  7: "Day's",
  8: 'Boom',
  9: 'GO BIRDS',
  10: 'Canadian',
  11: '740',
  12: "Jeremy's"
});

/*
 * Manual storylines.
 *
 * Key format:
 *   "week:lowerTeamId-higherTeamId"
 *
 * This is intentionally manual so "Match of the Week" means something.
 * Add future rivalries, rematches, playoff revenge games, etc. here.
 */

const LOADER_MINIMUM_MS = 0; // No artificial minimum after data is ready.
const LEAGUE_BROWSER_CACHE_KEY = R10C_BROWSER_SCOPE + 'ZENNI_FANTASY_LEAGUE_LAST_GOOD_V3_RULES';
const LEAGUE_BROWSER_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const LEAGUE_RETRY_DELAYS_MS = [1200, 2800];

const loaderState = {
  startedAt: Date.now(),
  minimumMs: LOADER_MINIMUM_MS,
  disabled: false,
  note: null,
  progress: 0,
  target: 8,
  timer: null,
  stages: [
    { at: 8,  text: 'Initializing Zenni League', message: 'Preparing the championship stage...' },
    { at: 24, text: 'Connecting to ESPN', message: 'Connecting to ESPN Fantasy...' },
    { at: 44, text: 'Loading teams', message: 'Loading all 12 teams...' },
    { at: 62, text: 'Syncing matchups', message: 'Syncing weekly matchups...' },
    { at: 78, text: 'Preparing Battle Center', message: 'Preparing the Battle Center...' },
    { at: 90, text: 'Finalizing league', message: 'The road to the championship is ready...' }
  ]
};

const MATCHUP_STORYLINES = Object.freeze({
  '1:1-6': {
    featured: true,
    eyebrow: '2025 Zenni Cup Championship Rematch',
    title: 'THE REMATCH',
    subtitle: 'Main Event Dante vs Devin’s Dawg Pound',
    reason: 'The 2026 season opens with a rematch of last year’s championship matchup. Dante enters as the defending champion; Devin gets the first shot at revenge.',
    tag: 'Championship Rematch'
  }
});

const battleAnimationState = {
  timer: null,
  sequenceTimer: null,
  activeStage: null,
  cycle: 0
};

const state = {
  league: null,
  teams: [],
  teamMap: new Map(),
  standings: [],
  currentMatchups: [],
  selectedWeek: 1,
  weekCache: new Map(),
  playerPerformanceCache: new Map(),
  weekRosterCache: new Map(),
  weekPerformanceCache: new Map(),
  awardsRequestToken: 0,
  teamGradeCache: new Map(),
  performerRequestToken: 0,
  topPerformerPosition: 'ALL',
  awardsWeek: 1,
  gradesWeek: 1,
  gradesViewMode: 'board',
  gradesSelectedTeamId: null,
  gradesReports: [],
  gradesWeekComplete: false,
  awardsPerformerPosition: 'ALL',
  allTimePerformerPosition: 'ALL',
  allTimePerformanceCache: null,
  allTimeRequestToken: 0,
  allTimeMissingWeeks: [],
  teamGradeRequestToken: 0,
  activeView: 'overview',
  draft: null,
  draftCountdownTimer: null,
  draftRound: 1,
  draftSelectedTeamId: null,
  battleCastCache: new Map(),
  battleCastTimer: null,
  battleCastLoading: false,
  battleCastSelectedKey: null,
  battleCastOpen: true,
  battleCastRequestSeq: 0,
  battleCastMq: null,
  battleBoard: new Map(),
  battleBoardLoading: false,
  battleBoardTimer: null,
  battleBenchOpen: false,
  battleKickoffAsked: false,
  tdMemory: new Map(),
  tdFresh: new Map(),
  tdFreshTeams: new Map(),
  tdFlashPlayers: new Set(),
  tdFlashTeams: new Set(),
  tdApiWarned: false,
  tdQueue: [],
  tdShowing: false,
  scoreSyncTimer: null,

  // Resilience layer
  draftLoadState: 'idle',
  pollingEnabled: false,
  lastScoreRefreshAt: 0,
  scoresStale: false,
  leagueDegraded: false,
  revalidateAttempts: 0,
  visibilityBound: false,
  seasonBoardKey: null,
  seasonBoardTimer: null,

  // Weekly recap
  recap: null,
  recapToken: 0,
  recapForced: false,
  recapAnimatedWeek: null,
  recapCountdownTimer: null,
  matchupsResolved: false,
  kickoffMs: null,
  kickoffFetchedAt: 0,

  // Live motion + freshness
  scoreMemory: new Map(),
  castMemory: new Map(),
  castPlayerMemory: new Map(),
  toastQueue: [],
  toastShowing: false,
  motionQuietUntil: 0,
  lastSyncAt: 0,
  freshnessTimer: null,

  // My team + sharing
  myWeekRecap: null,
  myWeekLoading: null,
  myWeekTimer: null,
  shareUrl: null,
  shareFile: null
};

/* =========================================================
   WEEKLY RECAP
   Shown on the Overview from the moment a week is final until the next
   week's first game starts. Everything is computed from numbers the site
   already trusts (resolved matchups + weekly starters). No generated text.
   ========================================================= */

const RECAP_CACHE_PREFIX = R10C_BROWSER_SCOPE + 'ZENNI_FANTASY_RECAP_V3_';   // bumped: recap data gained bench + high/low
const RECAP_LATEST_TTL_MS = 2 * 60 * 60 * 1000;
const RECAP_OLD_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RECAP_KICKOFF_REFRESH_MS = 10 * 60 * 1000;

function recapOrdinal_(n) {
  const suffix = ['th', 'st', 'nd', 'rd'];
  const v = Number(n) % 100;
  return Number(n) + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
}

function recapJoinNames_(names) {
  const list = (names || []).filter(Boolean);
  if (list.length <= 1) return list.join('');
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

function recapTeamName_(id) {
  const team = state.teamMap.get(Number(id));
  return team ? team.name : `Team ${id}`;
}

function recapRecordText_(team) {
  if (!team) return '';
  const ties = Number(team.ties || 0);
  return `${Number(team.wins || 0)}-${Number(team.losses || 0)}${ties ? `-${ties}` : ''}`;
}

/**
 * Which week should the recap describe, and should it be showing?
 *   recap : the week is over and the next one has not started
 *   live  : a newer week is already under way
 *   none  : nothing has finished yet (Week 1)
 */
function getRecapContext_() {
  if (!state.league) return null;

  const current = Number(state.league.currentWeek || 1);
  const statuses = (Array.isArray(state.currentMatchups) ? state.currentMatchups : [])
    .map(match => String(match && match.status || '').toUpperCase());

  const allFinal = statuses.length > 0 && statuses.every(status => status === 'FINAL');
  const allScheduled = statuses.length > 0 && statuses.every(status => status === 'SCHEDULED');

  // ESPN has not rolled to the next week yet, but every game is final.
  if (allFinal) return { week: current, mode: 'recap', current };

  if (current > 1) {
    return { week: current - 1, mode: allScheduled ? 'recap' : 'live', current };
  }

  return { week: null, mode: 'none', current };
}

/**
 * PURE: builds every recap fact from matchups + weekly rosters.
 * No DOM, no state reads, safe to cache as JSON.
 */
function buildWeekRecap_(input) {
  const week = Number(input.week);
  const games = (Array.isArray(input.matchups) ? input.matchups : [])
    .filter(match => match && match.homeTeamId && match.awayTeamId);
  const snapshots = Array.isArray(input.snapshots) ? input.snapshots : [];

  const rosterByTeam = new Map(
    snapshots.map(snapshot => [Number(snapshot.team.id), Array.isArray(snapshot.roster) ? snapshot.roster : []])
  );

  const complete = games.length > 0 &&
    games.every(match => String(match.status || '').toUpperCase() === 'FINAL');

  const rows = [];
  const pairs = [];

  games.forEach(match => {
    const homeScore = Number(match.homeScore || 0);
    const awayScore = Number(match.awayScore || 0);
    const margin = Math.abs(homeScore - awayScore);
    const tie = homeScore === awayScore;
    const homeWins = homeScore >= awayScore;

    rows.push({
      teamId: Number(match.homeTeamId), opponentId: Number(match.awayTeamId),
      matchupId: Number(match.matchupId || 0), score: homeScore, opponentScore: awayScore,
      result: tie ? 'T' : homeScore > awayScore ? 'W' : 'L', margin
    });
    rows.push({
      teamId: Number(match.awayTeamId), opponentId: Number(match.homeTeamId),
      matchupId: Number(match.matchupId || 0), score: awayScore, opponentScore: homeScore,
      result: tie ? 'T' : awayScore > homeScore ? 'W' : 'L', margin
    });

    pairs.push({
      matchupId: Number(match.matchupId || 0),
      homeTeamId: Number(match.homeTeamId), awayTeamId: Number(match.awayTeamId),
      homeScore, awayScore, tie, margin, combined: homeScore + awayScore,
      winnerId: Number(homeWins ? match.homeTeamId : match.awayTeamId),
      loserId: Number(homeWins ? match.awayTeamId : match.homeTeamId),
      winnerScore: homeWins ? homeScore : awayScore,
      loserScore: homeWins ? awayScore : homeScore
    });
  });

  // League-wide scoring rank for the week (same tie-break as the Grades tab).
  rows.slice()
    .sort((a, b) => b.score - a.score || a.teamId - b.teamId)
    .forEach((row, index) => { row.rank = index + 1; });

  rows.forEach(row => {
    row.efficiency = null;
    row.projectionRatio = null;
    row.optimal = null;
    row.benchGap = 0;
    row.couldHaveWon = false;

    const roster = rosterByTeam.get(row.teamId);
    if (!roster || !roster.length) return;

    const optimal = calculateOptimalLineupScore_(roster);

    if (optimal > 0) {
      row.efficiency = Math.min(100, (row.score / optimal) * 100);
      row.optimal = Math.round(optimal * 100) / 100;
      row.benchGap = Math.max(0, Math.round((optimal - row.score) * 100) / 100);
      row.couldHaveWon = row.result === 'L' && optimal > row.opponentScore;
    }

    const projection = rosterProjectionTotal_(normalizeBattleLineup_(roster).starters.filter(Boolean));
    if (projection > 0) row.projectionRatio = row.score / projection;
  });

  const byRank = rows.slice().sort((a, b) => a.rank - b.rank);
  const decided = pairs.filter(pair => !pair.tie);

  const starters = pooledStartersForWeek_(snapshots, week)
    .sort((a, b) => b.points - a.points || String(a.name).localeCompare(String(b.name)));

  const topPlayer = starters[0];
  const playerOfWeek = topPlayer && topPlayer.points > 0
    ? {
        name: topPlayer.name, position: topPlayer.position, nflTeam: topPlayer.nflTeam || '',
        points: topPlayer.points, teamId: topPlayer.fantasyTeamId
      }
    : null;

  const nailBiter = decided.length
    ? decided.slice().sort((a, b) => a.margin - b.margin || a.matchupId - b.matchupId)[0]
    : null;

  const blowout = decided.length
    ? decided.slice().sort((a, b) => b.margin - a.margin || a.matchupId - b.matchupId)[0]
    : null;

  const shootout = pairs.length
    ? pairs.slice().sort((a, b) => b.combined - a.combined || a.matchupId - b.matchupId)[0]
    : null;

  // Best score among the losers. It only counts as "unlucky" when that score
  // sat in the top half of the league; otherwise it was simply a bad week.
  const bestLoser = rows
    .filter(row => row.result === 'L')
    .sort((a, b) => b.score - a.score || a.margin - b.margin)[0] || null;

  const unluckiest = bestLoser && bestLoser.rank <= Math.ceil(rows.length / 2)
    ? { ...bestLoser, perfect: bestLoser.efficiency != null && bestLoser.efficiency >= 99.9 }
    : null;

  // Who left the most points on their own bench? A loser whose bench would have
  // WON them the game always ranks first; below 5 points it is not worth a story.
  const benchLeader = rows
    .filter(row => row.benchGap >= 5)
    .sort((a, b) =>
      Number(b.couldHaveWon) - Number(a.couldHaveWon) ||
      b.benchGap - a.benchGap ||
      a.teamId - b.teamId
    )[0] || null;

  const results = pairs
    .slice()
    .sort((a, b) => b.winnerScore - a.winnerScore || a.matchupId - b.matchupId);

  const average = rows.length
    ? rows.reduce((sum, row) => sum + row.score, 0) / rows.length
    : 0;

  return {
    week,
    complete,
    hasRosters: snapshots.length > 0,
    builtAt: Date.now(),
    teamCount: rows.length,
    teamOfWeek: byRank[0] || null,
    playerOfWeek,
    nailBiter,
    blowout,
    shootout,
    unluckiest,
    benchLeader,
    average,
    high: byRank[0] ? byRank[0].score : 0,
    low: byRank.length ? byRank[byRank.length - 1].score : 0,
    results,
    rows
  };
}

/* ---------- cache ---------- */

function loadRecapCache_(week) {
  try {
    const raw = localStorage.getItem(RECAP_CACHE_PREFIX + Number(week));
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    const savedAt = Number(parsed.savedAt || 0);
    const current = Number(state.league && state.league.currentWeek || 0);

    // The latest finished week gets a short life so late ESPN stat
    // corrections still reach the page.
    const maxAge = Number(week) >= current - 1 ? RECAP_LATEST_TTL_MS : RECAP_OLD_TTL_MS;

    if (!savedAt || !parsed.recap || (Date.now() - savedAt) > maxAge) return null;
    return parsed.recap;
  } catch (error) {
    return null;
  }
}

function saveRecapCache_(recap) {
  try {
    localStorage.setItem(
      RECAP_CACHE_PREFIX + Number(recap.week),
      JSON.stringify({ savedAt: Date.now(), recap })
    );
  } catch (error) {
    console.warn('Unable to save recap cache:', error);
  }
}

/* ---------- show / hide ---------- */

function syncRecapState_() {
  const section = document.getElementById('weekRecap');
  if (!section) return;

  const hero = document.getElementById('overviewHero');
  const openButton = document.getElementById('recapOpen');
  const weekLabel = document.getElementById('thisWeekLabel');
  const context = getRecapContext_();

  const hasWeek = Boolean(context && context.week && context.week >= 1);
  const auto = Boolean(hasWeek && context.mode === 'recap' && state.matchupsResolved);
  const show = hasWeek && (auto || state.recapForced);

  if (openButton) {
    openButton.hidden = !(hasWeek && !show && state.matchupsResolved);
    const label = openButton.querySelector('span');
    if (label && hasWeek) label.textContent = `Week ${context.week} recap`;
  }

  if (!show) {
    stopRecapCountdown_();
    section.hidden = true;
    if (hero) hero.hidden = false;
    if (weekLabel) weekLabel.hidden = true;
    return;
  }

  section.hidden = false;
  // Overview V3: recap is a secondary section, never a replacement for the hero.
  if (hero) hero.hidden = false;

  // Two clearly labelled halves: last week's recap, then this week's board.
  if (weekLabel) {
    weekLabel.hidden = !(context.current > context.week);
    const text = weekLabel.querySelector('span');
    if (text) text.textContent = `This week · Week ${context.current}`;
  }

  const rendered = state.recap && Number(state.recap.week) === Number(context.week) && section.childElementCount > 0 &&
    section.dataset.forced === (state.recapForced ? '1' : '0');

  if (rendered) {
    updateRecapCountdown_();
    return;
  }

  loadWeekRecap_(context.week);
}

/**
 * Recap data only (no DOM). Shared by the recap panel and the My Team strip.
 */
async function getRecapData_(week, force = false) {
  if (!force) {
    const cached = loadRecapCache_(week);
    if (cached) return cached;
  }

  const [matchups, snapshots] = await Promise.all([
    getWeekMatchups(week),
    getWeekRosterSnapshots_(week).catch(error => {
      console.warn('Recap: weekly rosters unavailable, building a lighter recap.', error);
      return null;
    })
  ]);

  if (!Array.isArray(matchups) || !matchups.length) {
    throw new Error(`No Week ${week} matchup data is available yet.`);
  }

  const recap = buildWeekRecap_({ week, matchups, snapshots: snapshots || [] });

  // Only cache a complete picture, so a failed roster request is retried next time.
  if (recap.complete && recap.hasRosters) saveRecapCache_(recap);

  return recap;
}

async function loadWeekRecap_(week, force = false) {
  const section = document.getElementById('weekRecap');
  if (!section) return;

  const token = ++state.recapToken;

  if (!force) {
    const cached = loadRecapCache_(week);

    if (cached) {
      state.recap = cached;
      renderWeekRecap_();
      loadRecapKickoff_();
      return;
    }
  }

  section.innerHTML = `
    <div class="recap-loading" aria-hidden="true">
      <div class="recap-skel recap-skel-hero"></div>
      <div class="recap-skel-row"><i></i><i></i><i></i><i></i><i></i></div>
    </div>`;

  try {
    const recap = await getRecapData_(week, true);
    if (token !== state.recapToken) return;

    state.recap = recap;
    renderWeekRecap_();
    loadRecapKickoff_();

  } catch (error) {
    if (token !== state.recapToken) return;

    section.innerHTML = `
      <div class="error-panel recap-error">
        The Week ${escapeHtml(String(week))} recap could not be built. ${escapeHtml(error && error.message ? error.message : String(error))}
        <button type="button" class="performer-tab" data-recap-retry>Retry</button>
      </div>`;

    const retry = section.querySelector('[data-recap-retry]');
    if (retry) retry.addEventListener('click', () => loadWeekRecap_(week, true));
  }
}

/* ---------- kickoff countdown ---------- */

const KICKOFF_CACHE_KEY = R10C_BROWSER_SCOPE + 'ZENNI_FANTASY_KICKOFF_V1';

function saveKickoffCache_(ms) {
  try {
    localStorage.setItem(KICKOFF_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), ms }));
  } catch (error) { /* ignore */ }
}

function loadKickoffCache_() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KICKOFF_CACHE_KEY) || 'null');
    return parsed && Number.isFinite(Number(parsed.ms)) ? Number(parsed.ms) : null;
  } catch (error) {
    return null;
  }
}

/**
 * Cached matchup statuses can be hours old. "Everything is scheduled" is the
 * one state that silently stops being true (the moment a game kicks off), so
 * it is only trusted while the next known kickoff is still in the future.
 * FINAL and LIVE never move backwards, so they are always trusted.
 */
function cachedMatchupsTrusted_(cached) {
  if (!cached || !Array.isArray(cached.matchups) || !cached.matchups.length) return false;
  if (Number(cached.ageMs) < 10 * 60 * 1000) return true;

  const allScheduled = cached.matchups.every(match => String(match && match.status || '').toUpperCase() === 'SCHEDULED');
  if (!allScheduled) return true;

  const kickoff = loadKickoffCache_();
  return Boolean(kickoff && kickoff > Date.now());
}

async function loadRecapKickoff_() {
  if (Date.now() - state.kickoffFetchedAt < RECAP_KICKOFF_REFRESH_MS) {
    updateRecapCountdown_();
    return;
  }

  // Throttle even on failure (an older API deployment has no schedule mode).
  state.kickoffFetchedAt = Date.now();

  try {
    const data = await api_('schedule');
    state.kickoffMs = data && Number.isFinite(Number(data.nextKickoffMs)) ? Number(data.nextKickoffMs) : null;
    if (state.kickoffMs) saveKickoffCache_(state.kickoffMs);
    if (state.standingsModel && typeof renderStandingsTimeline_ === 'function') renderStandingsTimeline_(state.standingsModel);
  } catch (error) {
    state.kickoffMs = null;
  }

  updateRecapCountdown_();
}

function stopRecapCountdown_() {
  if (state.recapCountdownTimer) {
    window.clearInterval(state.recapCountdownTimer);
    state.recapCountdownTimer = null;
  }
}

function updateRecapCountdown_() {
  const box = document.querySelector('[data-recap-countdown]');
  if (!box) {
    stopRecapCountdown_();
    return;
  }

  const diff = state.kickoffMs ? state.kickoffMs - Date.now() : 0;

  if (!(diff > 0)) {
    box.hidden = true;
    stopRecapCountdown_();
    return;
  }

  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);

  const set = (key, value) => {
    const element = box.querySelector(`[data-cd="${key}"]`);
    if (element) element.textContent = String(value).padStart(2, '0');
  };

  set('d', days);
  set('h', hours);
  set('m', minutes);
  box.hidden = false;

  if (!state.recapCountdownTimer) {
    state.recapCountdownTimer = window.setInterval(updateRecapCountdown_, 30000);
  }
}

/* ---------- motion ---------- */

function recapPrefersReducedMotion_() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function animateRecapNumber_(element, target, duration = 900) {
  if (!element) return;

  element.textContent = number2(target);
  if (recapPrefersReducedMotion_() || document.hidden) return;

  const start = performance.now();

  const step = now => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    element.textContent = number2(target * eased);

    if (t < 1) {
      window.requestAnimationFrame(step);
    } else {
      element.textContent = number2(target);
    }
  };

  window.requestAnimationFrame(step);
}

/* ---------- render ---------- */

function recapLogo_(team, className = 'recap-logo') {
  return `<img class="${className} ${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="" ${teamIconFallbackAttr(team)}>`;
}

function renderWeekRecap_() {
  const section = document.getElementById('weekRecap');
  const recap = state.recap;
  if (!section || !recap || !recap.teamOfWeek) return;

  const week = Number(recap.week);
  const top = recap.teamOfWeek;
  const topTeam = state.teamMap.get(Number(top.teamId));
  const topOpponent = state.teamMap.get(Number(top.opponentId));
  const animate = state.recapAnimatedWeek !== week && !recapPrefersReducedMotion_();
  const nextWeek = Math.max(Number(state.league && state.league.currentWeek || 0), week + 1);

  const closest = recap.nailBiter;
  const biggest = recap.blowout;

  const intro = [
    `${recap.results.length} games in the books.`,
    biggest ? `The biggest margin was ${number2(biggest.margin)} points` : '',
    closest ? `and the closest was ${number2(closest.margin)}.` : '',
    recap.complete ? `Final until Week ${nextWeek} kicks off.` : 'Some scores are still being confirmed.'
  ].filter(Boolean).join(' ').replace(/ and the closest/, ', and the closest');

  const pills = [`<span class="recap-pill is-good">#1 of ${recap.teamCount} scorers</span>`];
  if (top.efficiency != null) pills.push(`<span class="recap-pill">${Math.round(top.efficiency)}% lineup efficiency</span>`);
  if (top.projectionRatio != null) {
    const delta = Math.round((top.projectionRatio - 1) * 100);
    pills.push(`<span class="recap-pill">${delta >= 0 ? '+' : ''}${delta}% vs projection</span>`);
  }

  /* ---- story cards ---- */
  const stories = [];

  if (recap.playerOfWeek) {
    const player = recap.playerOfWeek;
    stories.push({
      icon: '🌟', label: 'Player of the Week', title: escapeHtml(player.name),
      body: `<b class="recap-big">${number2(player.points)} pts</b>${escapeHtml(player.position === 'DST' ? 'D/ST' : player.position)}${player.nflTeam ? ` · ${escapeHtml(player.nflTeam)}` : ''} · started for ${escapeHtml(recapTeamName_(player.teamId))}`
    });
  }

  if (closest) {
    stories.push({
      icon: '⚡', label: 'Nail-biter',
      title: `${escapeHtml(recapTeamName_(closest.winnerId))} edge ${escapeHtml(recapTeamName_(closest.loserId))} by ${number2(closest.margin)}`,
      body: `${number2(closest.winnerScore)} to ${number2(closest.loserScore)}, the closest game of the week.`
    });
  }

  if (recap.unluckiest) {
    const unlucky = recap.unluckiest;
    const lineup = unlucky.perfect
      ? 'with a <b>perfect lineup</b>'
      : unlucky.efficiency != null ? `with a <b>${Math.round(unlucky.efficiency)}% efficient</b> lineup` : '';

    stories.push({
      icon: '💔', label: 'Unluckiest loss', tone: 'bad', title: escapeHtml(recapTeamName_(unlucky.teamId)),
      body: `${number2(unlucky.score)} was the <b>${recapOrdinal_(unlucky.rank)}-best score</b> of the week${lineup ? `, ${lineup}` : ''}. Still lost by ${number2(unlucky.margin)}.`
    });
  } else if (biggest) {
    stories.push({
      icon: '🔥', label: 'Biggest blowout', title: `${escapeHtml(recapTeamName_(biggest.winnerId))} by ${number2(biggest.margin)}`,
      body: `${number2(biggest.winnerScore)} to ${number2(biggest.loserScore)} over ${escapeHtml(recapTeamName_(biggest.loserId))}.`
    });
  }

  // Bench story beats the Shootout: Jeremy's vs Boom is already told by
  // Team of the Week, the Unluckiest Loss and the results list.
  if (recap.benchLeader) {
    const bench = recap.benchLeader;

    stories.push({
      icon: '💺', label: 'Left on the bench', tone: bench.couldHaveWon ? 'bad' : '',
      title: `${number2(bench.benchGap)} points`,
      body: `<b>${escapeHtml(recapTeamName_(bench.teamId))}</b> scored ${number2(bench.score)}, but its best lineup was worth ${number2(bench.optimal)}${bench.couldHaveWon ? `, enough to beat ${escapeHtml(recapTeamName_(bench.opponentId))} (${number2(bench.opponentScore)})` : ''}.`
    });
  } else if (recap.shootout) {
    const shoot = recap.shootout;

    stories.push({
      icon: '💥', label: 'Shootout', title: `${number2(shoot.combined)} combined`,
      body: `${escapeHtml(recapTeamName_(shoot.homeTeamId))} ${number2(shoot.homeScore)} vs ${escapeHtml(recapTeamName_(shoot.awayTeamId))} ${number2(shoot.awayScore)}, the most points in one game.`
    });
  }

  // The unbeaten/winless race lives in Race Snapshot, right below. Not repeated here.
  stories.push({
    icon: '📊', label: 'Week in numbers', title: `${number2(recap.average)} average`,
    body: `Top score ${number2(top.score)}, lowest ${number2(recap.low != null ? recap.low : 0)}. ${recap.teamCount} teams, ${recap.results.length} games.`
  });

  const myStory = recapMyStory_(recap);
  if (myStory) stories.unshift(myStory);
  const storyCount = Math.min(stories.length, myStory ? 6 : 5);

  const storyHtml = stories.slice(0, storyCount).map((story, index) => `
    <article class="recap-card recap-story ${story.tone === 'bad' ? 'is-bad' : ''} ${story.tone === 'win' ? 'is-win' : ''} ${story.mine ? 'is-mine-story' : ''}" style="--i:${index + 3}" data-story-index="${index}">
      <span class="recap-story-icon">${story.icon}</span>
      <span class="recap-story-label">${story.label}</span>
      <h3>${story.title}</h3>
      <p>${story.body}</p>
    </article>`).join('');

  /* ---- all results ---- */
  const resultsHtml = recap.results.map(pair => {
    const winner = state.teamMap.get(Number(pair.winnerId));
    const loser = state.teamMap.get(Number(pair.loserId));
    return `
      <div class="recap-result ${pair.tie ? 'is-tie' : ''}" data-team-ids="${pair.winnerId},${pair.loserId}">
        <div class="recap-result-team">${recapLogo_(winner)}<span>${escapeHtml(winner ? winner.name : 'Team')}</span></div>
        <strong class="recap-score ${pair.tie ? '' : 'is-win'}">${number2(pair.winnerScore)}</strong>
        <em>${pair.tie ? 'TIE' : 'VS'}</em>
        <strong class="recap-score is-lose">${number2(pair.loserScore)}</strong>
        <div class="recap-result-team is-right"><span>${escapeHtml(loser ? loser.name : 'Team')}</span>${recapLogo_(loser)}</div>
      </div>`;
  }).join('');

  const closeButton = state.recapForced
    ? '<button type="button" class="recap-close" data-recap-close>← Back to overview</button>'
    : '';

  section.className = `week-recap ${animate ? 'is-entering' : ''}`;
  section.dataset.forced = state.recapForced ? '1' : '0';
  section.innerHTML = `
    <div class="recap-hero">
      <article class="recap-card recap-intro" style="--i:0">
        ${closeButton}
        <span class="recap-lock ${recap.complete ? '' : 'is-pending'}">${recap.complete ? '✓' : '●'} WEEK ${week} · ${recap.complete ? 'FINAL · LOCKED' : 'PROVISIONAL'}</span>
        <h2>THE WEEK<br><span>THAT WAS</span></h2>
        <p>${escapeHtml(intro)}</p>
        <div class="recap-intro-footer">
        <div class="recap-countdown" data-recap-countdown hidden>
          <span class="section-kicker">Week ${nextWeek} kicks off in</span>
          <div class="recap-cd">
            <div><b data-cd="d">00</b><small>Days</small></div>
            <div><b data-cd="h">00</b><small>Hrs</small></div>
            <div><b data-cd="m">00</b><small>Min</small></div>
          </div>
        </div>
        ${recapShareActionsHtml_()}
        </div>
      </article>

      <article class="recap-card recap-totw" style="--i:1">
        <div>
          <span class="section-kicker">🏆 Team of the Week</span>
          <h3>${escapeHtml(topTeam ? topTeam.name : 'Team')}</h3>
          <p>${escapeHtml(topTeam ? ownerText(topTeam) : '')}${topOpponent ? ` · ${top.result === 'L' ? 'lost to' : top.result === 'T' ? 'tied' : 'beat'} ${escapeHtml(topOpponent.name)}${top.result === 'T' ? '' : ` by ${number2(top.margin)}`}` : ''}</p>
        </div>
        <div class="recap-totw-score" data-recap-score>${number2(top.score)}</div>
        <div class="recap-pills">${pills.join('')}</div>
      </article>
    </div>

    <div class="recap-progress" aria-hidden="true">${Array.from({ length: storyCount }, (_, index) => `<i class="${index === 0 ? 'is-on' : ''}"></i>`).join('')}</div>
    <div class="recap-stories" data-recap-stories>${storyHtml}</div>
    <p class="recap-swipe-hint">Tap a story or swipe for the next one</p>

    <details class="recap-results-disclosure">
      <summary><span>All Week ${week} results</span><span>${recap.results.length} games · ${recap.complete ? 'Final' : 'Provisional'} <span aria-hidden="true">⌄</span></span></summary>
      <article class="recap-card recap-results" style="--i:8">
        <div class="recap-results-head"><span class="section-kicker">All results</span><span>Week ${week} · ${recap.complete ? 'Final' : 'Provisional'}</span></div>
        <div class="recap-results-grid">${resultsHtml}</div>
      </article>
    </details>`;

  const close = section.querySelector('[data-recap-close]');
  if (close) {
    close.addEventListener('click', () => {
      state.recapForced = false;
      syncRecapState_();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  const battle = section.querySelector('[data-recap-battle]');
  if (battle) battle.addEventListener('click', () => switchView('battle'));

  if (animate) {
    state.recapAnimatedWeek = week;
    animateRecapNumber_(section.querySelector('[data-recap-score]'), top.score);
  }

  section.querySelectorAll('[data-share-kind]').forEach(button => {
    button.addEventListener('click', () => openShareDialog_(button.dataset.shareKind));
  });

  const linkButton = section.querySelector('[data-share-link]');
  if (linkButton) linkButton.addEventListener('click', () => copyPageLink_(linkButton));

  bindRecapStories_(section);
  applyMyTeamHighlights_();
  updateRecapCountdown_();
}

/* =========================================================
   LIVE MOTION
   Rules: nothing animates on page load, nothing animates after a long
   absence, and every effect says something happened:
     score changed  -> number rolls up + "+x.xx" chip
     lead flipped   -> card pulses + LEAD CHANGE pill
     game finished  -> winner gold sweep, loser dims (and stays that way)
     player scored  -> one toast at a time
     win chance     -> bar eases to the new value
   ========================================================= */

const SCORE_MEMORY_MAX_AGE_MS = 10 * 60 * 1000;
const MOTION_QUIET_AFTER_WARM_MS = 12000;
const TOAST_VISIBLE_MS = 2600;
const TOAST_MAX_INDIVIDUAL = 3;

const MOTION_SURFACES = Object.freeze([
  { host: '.overview-matchup-card[data-matchup-key]', home: '.overview-matchup-home', away: '.overview-matchup-away', score: '.matchup-score' },
  { host: '.bc-row[data-matchup-key]', home: '.bc-tl-home', away: '.bc-tl-away', score: '.sc' },
  { host: '.motw-stage[data-matchup-key]', home: '.battle-fighter-left', away: '.battle-fighter-right', score: '.fighter-score' },
  { host: '#featuredMatchup[data-matchup-key]', home: '.featured-team-left', away: '.featured-team-right', score: '.featured-score' },
  { host: '.mystrip-card[data-matchup-key]', home: '.mystrip-team[data-side="home"]', away: '.mystrip-team[data-side="away"]', score: '.mystrip-score' }
]);

function motionReduced_() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function setScoreText_(element, value) {
  const text = number2(value);

  if (element.firstChild && element.firstChild.nodeType === 3) {
    element.firstChild.nodeValue = text;
  } else {
    element.insertBefore(document.createTextNode(text), element.firstChild);
  }
}

function rollNumber_(element, from, to, duration = 650) {
  if (!element) return;

  // A newer roll, or an in-place score patch, on the same element supersedes this one.
  const rollToken = (element._rollToken = (element._rollToken || 0) + 1);

  if (motionReduced_() || document.hidden) {
    setScoreText_(element, to);
    return;
  }

  const start = performance.now();
  setScoreText_(element, from);

  const step = now => {
    if (element._rollToken !== rollToken) return;

    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    setScoreText_(element, from + (to - from) * eased);

    if (t < 1) {
      window.requestAnimationFrame(step);
    } else {
      setScoreText_(element, to);
    }
  };

  window.requestAnimationFrame(step);
}

function timedClass_(element, className, ms) {
  if (!element) return;
  element.classList.add(className);
  window.setTimeout(() => element.classList.remove(className), ms);
}

function scoreGain_(element, from, to) {
  if (!element) return;

  rollNumber_(element, from, to);
  timedClass_(element, 'score-bump', 1500);

  const chip = document.createElement('span');
  chip.className = 'score-chip';
  chip.textContent = `+${number2(to - from)}`;
  element.appendChild(chip);
  window.setTimeout(() => chip.remove(), 2400);
}

function collectMotionHosts_() {
  const byKey = new Map();

  MOTION_SURFACES.forEach(surface => {
    document.querySelectorAll(surface.host).forEach(host => {
      const key = host.dataset.matchupKey;
      if (!key) return;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push({ surface, host });
    });
  });

  return byKey;
}

function applyMatchupMotion_(matchups, week) {
  if(p4IsPost_(week)) { if(!p4Motion_()) return; matchups=(matchups||[]).filter(m=>p4Score_(m.homeScore)&&p4Score_(m.awayScore)&&(['LIVE','IN_PROGRESS'].includes(effectiveMatchupStatus_(m))||p4Final_(m))); }
  const list = Array.isArray(matchups) ? matchups : [];
  if (!list.length) return;

  const isCurrentWeek = Number(week) === Number(state.league && state.league.currentWeek);
  const animateLive = isCurrentWeek && state.matchupsResolved;
  const hostsByKey = collectMotionHosts_();
  const now = Date.now();
  const quiet = now < Number(state.motionQuietUntil || 0);

  list.forEach(match => {
    const key = battleMatchupKey_(match, week);
    const targets = hostsByKey.get(key) || [];

    const homeScore = Number(match.homeScore || 0);
    const awayScore = Number(match.awayScore || 0);
    const status = String(match.status || '').toUpperCase();
    const isFinal = status === 'FINAL';
    const decided = isFinal && homeScore !== awayScore;

    // Finished games look finished everywhere, for every week.
    targets.forEach(({ surface, host }) => {
      const homeSide = host.querySelector(surface.home);
      const awaySide = host.querySelector(surface.away);

      [[homeSide, homeScore > awayScore], [awaySide, awayScore > homeScore]].forEach(([side, wins]) => {
        if (!side) return;
        side.classList.toggle('motion-win', decided && wins);
        side.classList.toggle('motion-lose', decided && !wins);
      });
    });

    if (!animateLive) return;

    const previous = state.scoreMemory.get(key);
    state.scoreMemory.set(key, { home: homeScore, away: awayScore, status, at: now });

    // First sighting, a quiet window, or a stale baseline: remember, never animate.
    if (!previous || quiet || (now - previous.at) > SCORE_MEMORY_MAX_AGE_MS) return;

    const homeGain = homeScore - previous.home;
    const awayGain = awayScore - previous.away;

    const leaderBefore = Math.sign(previous.home - previous.away);
    const leaderAfter = Math.sign(homeScore - awayScore);
    const leadChanged = leaderBefore !== 0 && leaderAfter !== 0 && leaderBefore !== leaderAfter;
    const justFinished = previous.status !== 'FINAL' && isFinal;

    targets.forEach(({ surface, host }) => {
      const homeEl = host.querySelector(`${surface.home} ${surface.score}`);
      const awayEl = host.querySelector(`${surface.away} ${surface.score}`);

      if (homeGain > 0.004) scoreGain_(homeEl, previous.home, homeScore);
      if (awayGain > 0.004) scoreGain_(awayEl, previous.away, awayScore);

      if (leadChanged && !isFinal) {
        timedClass_(host, 'is-lead-change', 1900);

        if (!host.querySelector('.lead-pill')) {
          const pill = document.createElement('span');
          pill.className = 'lead-pill';
          pill.textContent = '⚡ Lead change';
          host.appendChild(pill);
          window.setTimeout(() => pill.remove(), 4000);
        }
      }

      if (justFinished && decided) timedClass_(host, 'just-finalized', 2600);
    });
  });
}

/* ---------- FantasyCast: win chance + team score ---------- */

function applyCastMotion_(container, match, week, snapshot) {
  if(p4IsPost_(week)&&(!p4Motion_()||Number(week)!==Number(state.league?.currentWeek)))return;
  const key = battleMatchupKey_(match, week);
  const now = Date.now();
  const previous = state.castMemory.get(key);

  state.castMemory.set(key, {
    home: snapshot.homeScore, away: snapshot.awayScore, chanceHome: snapshot.chance.home, at: now
  });

  if (!previous || (now - previous.at) > SCORE_MEMORY_MAX_AGE_MS) return;

  const homeEl = container.querySelector('.fantasycast-team-left .fantasycast-score');
  const awayEl = container.querySelector('.fantasycast-team-right .fantasycast-score');

  if (snapshot.homeScore - previous.home > 0.004) scoreGain_(homeEl, previous.home, snapshot.homeScore);
  if (snapshot.awayScore - previous.away > 0.004) scoreGain_(awayEl, previous.away, snapshot.awayScore);

  const shift = snapshot.chance.home - previous.chanceHome;
  const bar = container.querySelector('.fantasycast-winbar > span');

  if (bar && shift !== 0 && !motionReduced_()) {
    // The panel is rebuilt on every refresh. Start the bar where it WAS and
    // let the CSS transition carry it to where it IS.
    bar.style.transition = 'none';
    bar.style.width = `${previous.chanceHome}%`;
    void bar.offsetWidth;
    bar.style.transition = '';
    window.requestAnimationFrame(() => { bar.style.width = `${snapshot.chance.home}%`; });
  }

  if (Math.abs(shift) >= 2) {
    const homeName = snapshot.home ? snapshot.home.name : 'Home';
    const note = document.createElement('div');
    note.className = 'winbar-shift';
    note.textContent = `⚡ Win chance moved: ${homeName} ${previous.chanceHome}% → ${snapshot.chance.home}%`;

    const barWrap = container.querySelector('.fantasycast-winbar');
    if (barWrap && barWrap.parentNode) barWrap.parentNode.insertBefore(note, barWrap.nextSibling);
    window.setTimeout(() => note.remove(), 4400);
  }
}

/* ---------- FantasyCast: scoring toasts (one at a time) ---------- */

function detectCastPlays_(week, match, homeRoster, awayRoster) {
  if(p4IsPost_(week)&&(!p4Motion_()||Number(week)!==Number(state.league?.currentWeek)))return;
  const now = Date.now();
  const events = [];

  [[match.homeTeamId, homeRoster], [match.awayTeamId, awayRoster]].forEach(([teamId, roster]) => {
    normalizeBattleLineup_(roster).starters.filter(Boolean).forEach(player => {
      const points = battlePlayerActualPoints_(player);
      if (points == null || !player.playerId) return;

      const key = `${Number(week)}:${Number(teamId)}:${player.playerId}`;
      const previous = state.castPlayerMemory.get(key);
      state.castPlayerMemory.set(key, { points, at: now });

      if (!previous || (now - previous.at) > SCORE_MEMORY_MAX_AGE_MS) return;

      const gain = points - previous.points;
      if (gain >= 0.1 && !battleTdIsFresh_(player.playerId)) {
        events.push({ name: player.name || 'A starter', gain, teamId: Number(teamId) });
      }
    });
  });

  if (!events.length) return;

  // A pile of updates after a gap becomes ONE summary, not a slot machine.
  if (events.length > TOAST_MAX_INDIVIDUAL) {
    const total = events.reduce((sum, event) => sum + event.gain, 0);
    enqueueLiveToast_({ title: `${events.length} scoring updates`, detail: `+${number2(total)} pts across both lineups` });
    return;
  }

  events.sort((a, b) => b.gain - a.gain).forEach(event => {
    const team = state.teamMap.get(event.teamId);
    enqueueLiveToast_({
      title: event.name,
      detail: `+${number2(event.gain)} pts · ${team ? team.name : 'Team'}`
    });
  });
}

function ensureToastHost_() {
  let host = document.getElementById('liveToasts');

  if (!host) {
    host = document.createElement('div');
    host.id = 'liveToasts';
    host.className = 'live-toasts';
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }

  return host;
}

function enqueueLiveToast_(toast) {
  if (state.toastQueue.length >= 6) return;
  state.toastQueue.push(toast);
  pumpLiveToasts_();
}

function pumpLiveToasts_() {
  if (state.toastShowing || !state.toastQueue.length) return;

  const toast = state.toastQueue.shift();
  const host = ensureToastHost_();

  state.toastShowing = true;

  const element = document.createElement('div');
  element.className = 'live-toast';
  element.innerHTML = `
    <span class="live-toast-icon">🏈</span>
    <div><strong>${escapeHtml(toast.title)}</strong><small>${escapeHtml(toast.detail)}</small></div>`;
  host.appendChild(element);

  window.setTimeout(() => {
    element.classList.add('is-leaving');

    window.setTimeout(() => {
      element.remove();
      state.toastShowing = false;
      pumpLiveToasts_();
    }, motionReduced_() ? 0 : 280);
  }, TOAST_VISIBLE_MS);
}

/* ---------- freshness: "updated 3m ago" + slow-ESPN banner ---------- */

function formatAgo_(ms) {
  const seconds = Math.max(0, Math.floor(Number(ms) / 1000));
  if (seconds < 90) return 'just now';

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  return `${Math.round(hours / 24)}d ago`;
}

function renderApiFreshness_() {
  const ageElement = document.getElementById('apiAge');
  const banner = document.getElementById('staleBanner');
  const age = state.lastSyncAt ? Date.now() - state.lastSyncAt : null;

  if (ageElement) {
    if (age != null && age >= 90000) {
      ageElement.textContent = `updated ${formatAgo_(age)}`;
      ageElement.hidden = false;
    } else {
      ageElement.hidden = true;
    }
  }

  if (!banner) return;

  // leagueDegraded is only set AFTER a refresh has failed, so a normal slow
  // load never flashes this. Delayed scores wait 2 minutes before speaking up.
  const show = state.leagueDegraded || (state.scoresStale && age != null && age >= 120000);

  if (!show) {
    banner.hidden = true;
    return;
  }

  const text = banner.querySelector('[data-stale-text]');
  const when = age != null ? formatAgo_(age) : 'earlier';

  if (text) {
    text.textContent = state.leagueDegraded
      ? `ESPN is slow to respond. Showing saved scores from ${when}. Retrying…`
      : `Live scores are delayed. Last update ${when}. Retrying…`;
  }

  banner.hidden = false;
}

/* =========================================================
   MY TEAM
   Follow one team. Saved on this device only (no login). The page then
   opens on your matchup, marks your team everywhere, and tells you how
   your week went.
   ========================================================= */

const MY_TEAM_KEY = R10C_BROWSER_SCOPE + 'ZENNI_FANTASY_MY_TEAM_V1';
const MY_TEAM_PROMPT_KEY = R10C_BROWSER_SCOPE + 'ZENNI_FANTASY_MY_TEAM_PROMPT_V1';
const MY_TEAM_PROMPT_SNOOZE_MS = 45 * 24 * 60 * 60 * 1000;

function getMyTeamId_() {
  try {
    const id = Number(localStorage.getItem(MY_TEAM_KEY));
    if (id && state.teamMap && state.teamMap.has(id)) return id;
  } catch (error) { /* ignore */ }

  return null;
}

function setMyTeamId_(teamId) {
  try {
    if (teamId) {
      localStorage.setItem(MY_TEAM_KEY, String(Number(teamId)));
    } else {
      localStorage.removeItem(MY_TEAM_KEY);
    }
  } catch (error) {
    console.warn('Unable to save My Team:', error);
  }

  refreshMyTeamUi_();
}

function myTeamPromptSnoozed_() {
  try {
    const at = Number(localStorage.getItem(MY_TEAM_PROMPT_KEY) || 0);
    return Boolean(at && (Date.now() - at) < MY_TEAM_PROMPT_SNOOZE_MS);
  } catch (error) {
    return false;
  }
}

function snoozeMyTeamPrompt_() {
  try { localStorage.setItem(MY_TEAM_PROMPT_KEY, String(Date.now())); } catch (error) { /* ignore */ }
  renderMyTeamStrip_();
}

function refreshMyTeamUi_() {
  renderMyTeamStrip_();
  applyMyTeamHighlights_();

  const section = document.getElementById('weekRecap');
  if (section && !section.hidden && state.recap) renderWeekRecap_();
}

function keyTeamIds_(key) {
  const part = String(key || '').split(':')[1] || '';
  return part.split('-').map(Number).filter(Boolean);
}

function myMatchupKeyIn_(matchups, week) {
  const myId = getMyTeamId_();
  if (!myId) return null;

  const match = (matchups || []).find(item =>
    Number(item.homeTeamId) === myId || Number(item.awayTeamId) === myId
  );

  return match ? battleMatchupKey_(match, week) : null;
}

/** This team's result for the most recent finished week, or null. */
function getMyWeekSummary_() {
  const myId = getMyTeamId_();
  if (!myId) return null;

  const context = getRecapContext_();
  const recap = state.recap && Array.isArray(state.recap.rows) ? state.recap : state.myWeekRecap;

  if (!recap || !Array.isArray(recap.rows)) return null;
  if (context && context.week && Number(recap.week) !== Number(context.week) && !state.recapForced) return null;

  const row = recap.rows.find(item => Number(item.teamId) === myId);
  return row ? { ...row, week: recap.week, teamCount: recap.teamCount } : null;
}

async function ensureMyWeekData_() {
  const context = getRecapContext_();
  if (!context || !context.week || !getMyTeamId_()) return;
  if (state.recap && Number(state.recap.week) === Number(context.week)) return;
  if (state.myWeekRecap && Number(state.myWeekRecap.week) === Number(context.week)) return;
  if (state.myWeekLoading === context.week) return;

  state.myWeekLoading = context.week;

  try {
    state.myWeekRecap = await getRecapData_(context.week);
  } catch (error) {
    console.warn('My Team: last week data unavailable.', error);
  } finally {
    state.myWeekLoading = null;
  }

  renderMyTeamStrip_();
}

function myResultText_(summary) {
  const verdict = summary.result === 'W' ? 'WIN' : summary.result === 'L' ? 'LOSS' : 'TIE';
  if (summary.result === 'T') return verdict;
  return `${verdict} ${summary.result === 'W' ? '+' : '−'}${number2(summary.margin)}`;
}

function renderMyTeamStrip_() {
  const wrap = document.getElementById('myTeamStrip');
  if (!wrap || !state.league) return;

  const myId = getMyTeamId_();
  const current = Number(state.league.currentWeek || 1);

  // Not following yet: one polite question, easy to dismiss, never repeated.
  if (!myId) {
    if (myTeamPromptSnoozed_() || !state.teams.length) {
      wrap.hidden = true;
      wrap.innerHTML = '';
      return;
    }

    wrap.hidden = false;
    wrap.className = 'my-strip is-prompt';
    wrap.innerHTML = `
      <span class="my-strip-ask">★ <b>Which team is yours?</b> Pick once and this page opens on your matchup.</span>
      <div class="my-strip-actions">
        <button type="button" class="my-strip-primary" data-mine-pick>Pick my team</button>
        <button type="button" class="my-strip-ghost" data-mine-snooze>Not now</button>
      </div>`;

    wrap.querySelector('[data-mine-pick]').addEventListener('click', openTeamPicker_);
    wrap.querySelector('[data-mine-snooze]').addEventListener('click', snoozeMyTeamPrompt_);
    return;
  }

  const team = state.teamMap.get(myId);
  const matches = Array.isArray(state.currentMatchups) ? state.currentMatchups : [];
  const match = matches.find(item => Number(item.homeTeamId) === myId || Number(item.awayTeamId) === myId);

  wrap.hidden = false;
  wrap.className = 'my-strip';

  if (!match) {
    wrap.innerHTML = `
      <div class="mystrip-card">
        <span class="mystrip-star">★</span>
        <div class="mystrip-team is-me">${recapLogo_(team, 'mystrip-logo')}<div class="mystrip-name"><strong>${escapeHtml(team ? team.name : 'My team')}</strong><span>No Week ${current} matchup found</span></div></div>
        <div class="mystrip-meta"><button type="button" class="my-strip-ghost" data-mine-pick>Change</button></div>
      </div>`;
    wrap.querySelector('[data-mine-pick]').addEventListener('click', openTeamPicker_);
    return;
  }

  const iAmHome = Number(match.homeTeamId) === myId;
  const opponent = state.teamMap.get(Number(iAmHome ? match.awayTeamId : match.homeTeamId));
  const myScore = Number(iAmHome ? match.homeScore : match.awayScore || 0);
  const theirScore = Number(iAmHome ? match.awayScore : match.homeScore || 0);
  const status = effectiveMatchupStatus_(match) || 'SCHEDULED';
  const summary = getMyWeekSummary_();

  const statusHtml = status === 'LIVE'
    ? '<span class="mystrip-status is-live">● LIVE</span>'
    : status === 'FINAL'
      ? '<span class="mystrip-status">FINAL</span>'
      : status === 'IN_PROGRESS'
        ? '<span class="mystrip-status">In progress</span>'
        : '<span class="mystrip-status">Not started</span>';

  const lastWeekHtml = summary
    ? `<span class="mystrip-last ${summary.result === 'W' ? 'is-win' : summary.result === 'L' ? 'is-loss' : ''}">Your Week ${summary.week}: ${escapeHtml(myResultText_(summary))} · #${summary.rank} of ${summary.teamCount}</span>`
    : '';

  wrap.innerHTML = `
    <div class="mystrip-card" data-matchup-key="${escapeAttr(battleMatchupKey_(match, current))}">
      <span class="mystrip-star">★</span>
      <div class="mystrip-team is-me" data-side="${iAmHome ? 'home' : 'away'}">
        ${recapLogo_(team, 'mystrip-logo')}
        <div class="mystrip-name"><strong>${escapeHtml(team ? team.name : 'My team')}</strong><span>My team · Week ${current}</span></div>
        <b class="mystrip-score">${overviewScoreLabel_(iAmHome ? match.homeScore : match.awayScore, status)}</b>
      </div>
      <span class="mystrip-vs">VS</span>
      <div class="mystrip-team is-opp" data-side="${iAmHome ? 'away' : 'home'}">
        <b class="mystrip-score">${overviewScoreLabel_(iAmHome ? match.awayScore : match.homeScore, status)}</b>
        <div class="mystrip-name is-right"><strong>${escapeHtml(opponent ? opponent.name : 'Opponent')}</strong><span>${escapeHtml(recapRecordText_(opponent))}</span></div>
        ${recapLogo_(opponent, 'mystrip-logo')}
      </div>
      <div class="mystrip-meta">${statusHtml}${lastWeekHtml}<button type="button" class="my-strip-ghost" data-mine-pick>Change</button></div>
    </div>`;

  wrap.querySelector('[data-mine-pick]').addEventListener('click', openTeamPicker_);

  // Quietly fetch last week's result (cached) once the first screen is done.
  if (!summary && !state.myWeekTimer) {
    state.myWeekTimer = window.setTimeout(() => {
      state.myWeekTimer = null;
      ensureMyWeekData_();
    }, 1200);
  }
}

function applyMyTeamHighlights_() {
  const myId = getMyTeamId_();
  const toggle = (element, on) => element.classList.toggle('is-mine', Boolean(on));

  document
    .querySelectorAll('.overview-matchup-card[data-matchup-key], .bc-row[data-matchup-key], .motw-stage[data-matchup-key]')
    .forEach(element => toggle(element, myId && keyTeamIds_(element.dataset.matchupKey).includes(myId)));

  document.querySelectorAll('tr[data-team-id]').forEach(row => toggle(row, myId && Number(row.dataset.teamId) === myId));
  document.querySelectorAll('.team-card[data-team-id]').forEach(card => toggle(card, myId && Number(card.dataset.teamId) === myId));
  document.querySelectorAll('.recap-result[data-team-ids]').forEach(row => {
    toggle(row, myId && row.dataset.teamIds.split(',').map(Number).includes(myId));
  });
}

function openTeamPicker_() {
  const dialog = document.getElementById('teamPicker');
  if (!dialog || !state.teams.length) return;

  const myId = getMyTeamId_();

  dialog.innerHTML = `
    <button class="modal-close" type="button" data-picker-close aria-label="Close">×</button>
    <div class="picker-head">
      <span class="section-kicker">★ My team</span>
      <h2>Which team is yours?</h2>
      <p>Saved on this device only. No login, nothing is sent anywhere.</p>
    </div>
    <div class="picker-grid">
      ${state.teams.map(team => `
        <button type="button" class="picker-team ${team.id === myId ? 'is-selected' : ''}" data-picker-team="${team.id}">
          ${recapLogo_(team, 'picker-logo')}
          <span><strong>${escapeHtml(team.name)}</strong><small>${escapeHtml(ownerText(team))}</small></span>
        </button>`).join('')}
    </div>
    ${myId ? '<div class="picker-foot"><button type="button" class="picker-clear" data-picker-clear>Stop following</button></div>' : ''}`;

  dialog.querySelector('[data-picker-close]').addEventListener('click', () => dialog.close());

  dialog.querySelectorAll('[data-picker-team]').forEach(button => {
    button.addEventListener('click', () => {
      setMyTeamId_(Number(button.dataset.pickerTeam));
      dialog.close();
    });
  });

  const clear = dialog.querySelector('[data-picker-clear]');
  if (clear) clear.addEventListener('click', () => { setMyTeamId_(null); dialog.close(); });

  dialog.showModal();
}

function recapMyStory_(recap) {
  const myId = getMyTeamId_();
  if (!myId || !recap || !Array.isArray(recap.rows)) return null;

  const row = recap.rows.find(item => Number(item.teamId) === myId);
  if (!row) return null;

  const team = state.teamMap.get(myId);
  const opponent = state.teamMap.get(Number(row.opponentId));

  const bits = [`${number2(row.score)} was ${recapOrdinal_(row.rank)} of ${recap.teamCount} scorers`];
  if (row.efficiency != null) bits.push(`${Math.round(row.efficiency)}% lineup efficiency`);

  if (row.projectionRatio != null) {
    const delta = Math.round((row.projectionRatio - 1) * 100);
    bits.push(`${delta >= 0 ? '+' : ''}${delta}% vs projection`);
  }

  return {
    mine: true,
    tone: row.result === 'L' ? 'bad' : 'win',
    icon: '★',
    label: 'Your week',
    title: escapeHtml(myResultText_(row)),
    body: `${escapeHtml(team ? team.name : 'Your team')} vs ${escapeHtml(opponent ? opponent.name : 'your opponent')}. ${escapeHtml(bits.join(' · '))}.`
  };
}

/* ---------- phone: story progress + tap to advance ---------- */

function bindRecapStories_(section) {
  const row = section.querySelector('[data-recap-stories]');
  const segments = Array.from(section.querySelectorAll('.recap-progress i'));
  if (!row || !segments.length) return;

  const cards = Array.from(row.children);

  const update = () => {
    const center = row.scrollLeft + row.clientWidth / 2;
    let best = 0;
    let bestDistance = Infinity;

    cards.forEach((card, index) => {
      const distance = Math.abs(card.offsetLeft + card.offsetWidth / 2 - center);
      if (distance < bestDistance) { bestDistance = distance; best = index; }
    });

    segments.forEach((segment, index) => segment.classList.toggle('is-on', index <= best));
    row.dataset.activeStory = String(best);
  };

  let frame = 0;
  row.addEventListener('scroll', () => {
    if (frame) return;
    frame = window.requestAnimationFrame(() => { frame = 0; update(); });
  }, { passive: true });

  // On a phone the stories are a swipe row: a tap moves to the next one.
  cards.forEach((card, index) => {
    card.addEventListener('click', () => {
      if (!window.matchMedia || !window.matchMedia('(max-width: 700px)').matches) return;

      const next = cards[(index + 1) % cards.length];
      row.scrollTo({
        left: next.offsetLeft - (row.clientWidth - next.offsetWidth) / 2,
        behavior: motionReduced_() ? 'auto' : 'smooth'
      });
    });
  });

  update();
}

/* =========================================================
   SHARE IMAGE
   Draws a 1080x1080 picture straight onto a canvas (no libraries, no
   server) and hands it to the phone's share sheet, or downloads it.
   ========================================================= */

const SHARE_SIZE = 1080;
const SHARE_HEAD = '"Barlow Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const SHARE_BODY = 'Inter, "Helvetica Neue", Arial, sans-serif';

function recapShareActionsHtml_() {
  const mine = getMyWeekSummary_();

  return `
    <div class="recap-share-actions" aria-label="Share">
      <button type="button" class="recap-share-btn is-primary" data-share-kind="recap">📤 Share recap</button>
      ${mine ? '<button type="button" class="recap-share-btn" data-share-kind="myweek">★ Share my week</button>' : ''}
      <button type="button" class="recap-share-btn" data-share-link>🔗 Copy link</button>
    </div>`;
}

function shareRoundRect_(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shareFont_(ctx, size, weight, family) {
  ctx.font = `${weight} ${size}px ${family}`;
}

function shareFit_(ctx, text, maxWidth, size, minSize, weight, family) {
  let current = size;
  shareFont_(ctx, current, weight, family);

  while (ctx.measureText(text).width > maxWidth && current > minSize) {
    current -= 2;
    shareFont_(ctx, current, weight, family);
  }

  return current;
}

function shareWrap_(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';

  words.forEach(word => {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width <= maxWidth || !line) {
      line = trial;
    } else {
      lines.push(line);
      line = word;
    }
  });

  if (line) lines.push(line);

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].replace(/\s+\S*$/, '')}…`;
    return kept;
  }

  return lines;
}

function shareInitials_(name) {
  return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();
}

function loadShareImage_(source) {
  return new Promise(resolve => {
    if (!source) { resolve(null); return; }

    const image = new Image();
    const timer = window.setTimeout(() => resolve(null), 1800);

    // 'anonymous' keeps the canvas exportable: a logo that cannot be read
    // safely simply falls back to the monogram instead of breaking sharing.
    image.crossOrigin = 'anonymous';
    image.onload = () => { window.clearTimeout(timer); resolve(image); };
    image.onerror = () => { window.clearTimeout(timer); resolve(null); };
    image.src = source;
  });
}

async function shareEnsureFonts_() {
  try {
    if (!document.fonts || !document.fonts.load) return;

    await Promise.race([
      Promise.all([document.fonts.load('800 80px "Barlow Condensed"'), document.fonts.load('700 30px Inter')]),
      wait(1500)
    ]);
  } catch (error) { /* system fonts are fine */ }
}

function shareLogo_(ctx, image, team, x, y, size) {
  ctx.save();
  shareRoundRect_(ctx, x, y, size, size, size * 0.22);
  ctx.clip();

  if (image) {
    ctx.drawImage(image, x, y, size, size);
  } else {
    ctx.fillStyle = '#f5b728';
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = '#07111f';
    ctx.textAlign = 'center';
    shareFont_(ctx, size * 0.42, 900, SHARE_HEAD);
    ctx.fillText(shareInitials_(team ? team.name : ''), x + size / 2, y + size * 0.66);
    ctx.textAlign = 'left';
  }

  ctx.restore();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,.22)';
  shareRoundRect_(ctx, x, y, size, size, size * 0.22);
  ctx.stroke();
}

function shareBackground_(ctx, footerLeft, footerRight) {
  const gradient = ctx.createLinearGradient(0, 0, 0, SHARE_SIZE);
  gradient.addColorStop(0, '#112641');
  gradient.addColorStop(1, '#07111f');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SHARE_SIZE, SHARE_SIZE);

  const glow = ctx.createRadialGradient(930, 90, 10, 930, 90, 560);
  glow.addColorStop(0, 'rgba(245,183,40,.30)');
  glow.addColorStop(1, 'rgba(245,183,40,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SHARE_SIZE, SHARE_SIZE);

  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(245,183,40,.38)';
  shareRoundRect_(ctx, 28, 28, SHARE_SIZE - 56, SHARE_SIZE - 56, 40);
  ctx.stroke();

  ctx.fillStyle = '#7f93ad';
  shareFont_(ctx, 26, 700, SHARE_BODY);
  ctx.textAlign = 'left';
  ctx.fillText(footerLeft, 72, 1010);
  ctx.textAlign = 'right';
  ctx.fillText(footerRight, SHARE_SIZE - 72, 1010);
  ctx.textAlign = 'left';
}

function shareKicker_(ctx, text) {
  ctx.fillStyle = '#f5b728';
  shareFont_(ctx, 28, 800, SHARE_BODY);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
  ctx.fillText(text, 72, 98);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function shareHookRows_(recap) {
  const name = id => recapTeamName_(id);
  const rows = [];

  if (recap.playerOfWeek) {
    rows.push(['PLAYER OF THE WEEK', `${recap.playerOfWeek.name} · ${number2(recap.playerOfWeek.points)} pts`]);
  }

  if (recap.nailBiter) {
    rows.push(['NAIL-BITER', `${name(recap.nailBiter.winnerId)} by ${number2(recap.nailBiter.margin)}`]);
  }

  if (recap.unluckiest) {
    rows.push(['UNLUCKIEST LOSS', `${name(recap.unluckiest.teamId)} · ${number2(recap.unluckiest.score)} (${recapOrdinal_(recap.unluckiest.rank)} best)`]);
  } else if (recap.blowout) {
    rows.push(['BIGGEST BLOWOUT', `${name(recap.blowout.winnerId)} by ${number2(recap.blowout.margin)}`]);
  }

  return rows.slice(0, 3);
}

async function buildShareCanvas_(kind) {
  const recap = state.recap && state.recap.teamOfWeek ? state.recap : state.myWeekRecap;
  if (!recap || !recap.teamOfWeek) throw new Error('The recap is not ready yet.');

  await shareEnsureFonts_();

  const canvas = document.createElement('canvas');
  canvas.width = SHARE_SIZE;
  canvas.height = SHARE_SIZE;
  const ctx = canvas.getContext('2d');

  const week = Number(recap.week);

  if (kind === 'myweek') {
    const summary = getMyWeekSummary_();
    const myId = getMyTeamId_();
    if (!summary || !myId) throw new Error('Pick your team first.');

    const team = state.teamMap.get(myId);
    const opponent = state.teamMap.get(Number(summary.opponentId));
    const logo = await loadShareImage_(team ? getTeamIcon(team) : '');
    const win = summary.result === 'W';
    const loss = summary.result === 'L';

    shareBackground_(ctx, `Zenni League ${R10C_BROWSER_SEASON}`, recap.complete ? 'FINAL · LOCKED' : 'PROVISIONAL');
    shareKicker_(ctx, `ZENNI LEAGUE · MY WEEK ${week}`);
    shareLogo_(ctx, logo, team, 72, 140, 170);

    ctx.fillStyle = '#ffffff';
    const size = shareFit_(ctx, team ? team.name : 'My team', 700, 92, 54, 800, SHARE_HEAD);
    const lines = shareWrap_(ctx, team ? team.name : 'My team', 700, 2);
    const block = size * 0.98 * lines.length;
    const firstBaseline = 140 + (170 - block) / 2 + size * 0.82;
    lines.forEach((line, index) => ctx.fillText(line, 272, firstBaseline + index * size * 0.98));

    // verdict chip
    ctx.fillStyle = win ? '#4bd384' : loss ? '#ff5a6f' : '#f5b728';
    shareRoundRect_(ctx, 72, 360, 560, 120, 28);
    ctx.fill();
    ctx.fillStyle = '#07111f';
    shareFont_(ctx, 84, 800, SHARE_HEAD);
    ctx.fillText(myResultText_(summary), 108, 448);

    ctx.fillStyle = '#ffd978';
    shareFont_(ctx, 250, 800, SHARE_HEAD);
    ctx.fillText(number2(summary.score), 66, 720);

    ctx.fillStyle = '#c9d6e6';
    shareFont_(ctx, 38, 600, SHARE_BODY);
    ctx.fillText(`vs ${opponent ? opponent.name : 'opponent'}  ${number2(summary.opponentScore)}`, 72, 782);

    const stats = [['WEEK RANK', `#${summary.rank} of ${summary.teamCount}`]];
    if (summary.efficiency != null) stats.push(['LINEUP EFFICIENCY', `${Math.round(summary.efficiency)}%`]);
    if (summary.projectionRatio != null) {
      const delta = Math.round((summary.projectionRatio - 1) * 100);
      stats.push(['VS PROJECTION', `${delta >= 0 ? '+' : '−'}${Math.abs(delta)}%`]);
    }

    const boxWidth = (SHARE_SIZE - 144 - 24 * (stats.length - 1)) / stats.length;
    stats.forEach(([label, value], index) => {
      const x = 72 + index * (boxWidth + 24);
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      shareRoundRect_(ctx, x, 830, boxWidth, 130, 22);
      ctx.fill();
      ctx.fillStyle = '#93a6bd';
      shareFont_(ctx, 20, 800, SHARE_BODY);
      ctx.fillText(label, x + 24, 872);
      ctx.fillStyle = '#ffffff';
      shareFont_(ctx, 62, 800, SHARE_HEAD);
      ctx.fillText(value, x + 24, 936);
    });

    return canvas;
  }

  // ---- league recap card ----
  const top = recap.teamOfWeek;
  const topTeam = state.teamMap.get(Number(top.teamId));
  const logo = await loadShareImage_(topTeam ? getTeamIcon(topTeam) : '');

  shareBackground_(ctx, `Zenni League ${R10C_BROWSER_SEASON}`, recap.complete ? 'FINAL · LOCKED' : 'PROVISIONAL');
  shareKicker_(ctx, `ZENNI LEAGUE · WEEK ${week} RECAP`);
  shareLogo_(ctx, logo, topTeam, 72, 140, 180);

  ctx.fillStyle = '#f5b728';
  shareFont_(ctx, 26, 800, SHARE_BODY);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
  ctx.fillText('TEAM OF THE WEEK', 282, 182);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  ctx.fillStyle = '#ffffff';
  const nameSize = shareFit_(ctx, topTeam ? topTeam.name : 'Team', 700, 92, 54, 800, SHARE_HEAD);
  shareWrap_(ctx, topTeam ? topTeam.name : 'Team', 700, 2).forEach((line, index) => {
    ctx.fillText(line, 282, 262 + index * nameSize * 0.98);
  });

  ctx.fillStyle = '#ffd978';
  shareFont_(ctx, 250, 800, SHARE_HEAD);
  ctx.fillText(number2(top.score), 66, 560);

  const facts = [];
  if (top.result !== 'T') facts.push(`${top.result === 'W' ? 'Won' : 'Lost'} by ${number2(top.margin)}`);
  facts.push(`#1 of ${recap.teamCount} scorers`);
  if (top.efficiency != null) facts.push(`${Math.round(top.efficiency)}% lineup efficiency`);

  ctx.fillStyle = '#c9d6e6';
  shareFit_(ctx, facts.join('  ·  '), 936, 32, 22, 600, SHARE_BODY);
  ctx.fillText(facts.join('  ·  '), 72, 616);

  ctx.fillStyle = 'rgba(255,255,255,.12)';
  ctx.fillRect(72, 658, SHARE_SIZE - 144, 2);

  shareHookRows_(recap).forEach(([label, text], index) => {
    const y = 712 + index * 98;
    ctx.fillStyle = '#f5b728';
    shareFont_(ctx, 22, 800, SHARE_BODY);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.fillText(label, 72, y);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

    ctx.fillStyle = '#ffffff';
    shareFit_(ctx, text, 936, 44, 26, 700, SHARE_BODY);
    ctx.fillText(text, 72, y + 46);
  });

  return canvas;
}

function releaseShareUrl_() {
  if (state.shareUrl) {
    URL.revokeObjectURL(state.shareUrl);
    state.shareUrl = null;
  }
  state.shareFile = null;
}

function canNativeShare_(file) {
  try {
    return Boolean(navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
  } catch (error) {
    return false;
  }
}

function shareStatus_(dialog, text) {
  const status = dialog.querySelector('[data-share-status]');
  if (!status) return;
  status.textContent = text;
  window.clearTimeout(shareStatus_.timer);
  if (text) shareStatus_.timer = window.setTimeout(() => { status.textContent = ''; }, 3000);
}

async function copyPageLink_(button) {
  const url = `${window.location.origin}${window.location.pathname}`;

  try {
    await navigator.clipboard.writeText(url);
    if (button) {
      const original = button.textContent;
      button.textContent = '✓ Link copied';
      window.setTimeout(() => { button.textContent = original; }, 1800);
    }
  } catch (error) {
    window.prompt('Copy this link:', url);
  }
}

async function openShareDialog_(kind) {
  const dialog = document.getElementById('shareModal');
  if (!dialog) return;

  releaseShareUrl_();

  const preview = dialog.querySelector('[data-share-preview]');
  const title = dialog.querySelector('[data-share-title]');
  const actions = dialog.querySelector('[data-share-actions]');

  title.textContent = kind === 'myweek' ? 'Share my week' : 'Share the recap';
  preview.removeAttribute('src');
  preview.hidden = true;
  actions.hidden = true;
  dialog.querySelector('[data-share-loading]').hidden = false;
  shareStatus_(dialog, '');

  if (!dialog.open) dialog.showModal();

  try {
    const canvas = await buildShareCanvas_(kind);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(result => (result ? resolve(result) : reject(new Error('The image could not be created.'))), 'image/png');
    });

    const week = state.recap && state.recap.week ? state.recap.week : (state.myWeekRecap ? state.myWeekRecap.week : '');
    const filename = `zenni-week-${week}-${kind === 'myweek' ? 'my-week' : 'recap'}.png`;
    const file = new File([blob], filename, { type: 'image/png' });

    state.shareFile = file;
    state.shareUrl = URL.createObjectURL(blob);

    preview.src = state.shareUrl;
    preview.hidden = false;
    dialog.querySelector('[data-share-loading]').hidden = true;
    actions.hidden = false;

    const nativeButton = dialog.querySelector('[data-share-native]');
    const downloadLink = dialog.querySelector('[data-share-download]');
    const copyImage = dialog.querySelector('[data-share-copy-image]');
    const copyLink = dialog.querySelector('[data-share-copy-link]');

    nativeButton.hidden = !canNativeShare_(file);
    nativeButton.onclick = async () => {
      try {
        await navigator.share({ files: [file], title: `Zenni League · Week ${week}` });
      } catch (error) {
        if (error && error.name !== 'AbortError') shareStatus_(dialog, 'Sharing was not possible here. Use Download instead.');
      }
    };

    downloadLink.href = state.shareUrl;
    downloadLink.download = filename;

    copyImage.hidden = !(navigator.clipboard && window.ClipboardItem);
    copyImage.onclick = async () => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        shareStatus_(dialog, '✓ Image copied. Paste it into your chat.');
      } catch (error) {
        shareStatus_(dialog, 'Copying images is not allowed here. Use Download instead.');
      }
    };

    copyLink.onclick = async () => {
      await copyPageLink_(null);
      shareStatus_(dialog, '✓ Link copied');
    };

  } catch (error) {
    dialog.querySelector('[data-share-loading]').hidden = false;
    dialog.querySelector('[data-share-loading]').textContent = error && error.message ? error.message : 'The image could not be created.';
  }
}

/* =========================================================
   ZENNI RESILIENCE LAYER
   Startup, retries, browser caches, adaptive polling.
   ========================================================= */

// Per-mode timeouts. Cold Apps Script starts regularly run past 15 seconds,
// so a short timeout turned a slow-but-successful first call into a failure.
const API_TIMEOUT_MS = Object.freeze({
  legacy: 30000,
  league: 20000,
  matchups: 20000,
  performance: 25000,
  draftboard: 30000,
  roster: 20000,
  _default: 20000
});

// Retry schedule per mode (delay before each retry).
const API_RETRY_DELAYS_MS = Object.freeze({
  league: [1200, 2800],
  matchups: [1200, 2800],
  performance: [2000],
  draftboard: [3000],
  roster: [1500],
  _default: []
});

const MATCHUPS_BROWSER_CACHE_PREFIX = R10C_BROWSER_SCOPE + 'ZENNI_FANTASY_MATCHUPS_V2_';
const MATCHUPS_BROWSER_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const DRAFT_BROWSER_CACHE_KEY = R10C_BROWSER_SCOPE + 'ZENNI_FANTASY_DRAFT_V1';
const DRAFT_BROWSER_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const SEASON_POOL_CACHE_KEY = R10C_BROWSER_SCOPE + 'ZENNI_FANTASY_SEASON_POOL_V1';
const LOADER_SEEN_KEY = 'ZENNI_LOADER_SEEN_V1';

const MATCHUPS_GRACE_MS = 750; // Phase 6: reveal league shell while scores arrive.
const SEASON_BOARD_DELAY_MS = 800;
const SEASON_BOARD_CONCURRENCY = 2;

const POLL_LIVE_MS = 60 * 1000;
const POLL_GAMEDAY_MS = 2 * 60 * 1000;
const POLL_IDLE_MS = 5 * 60 * 1000;
const POLL_STALE_RETRY_MS = 20 * 1000;
const REVALIDATE_RETRY_DELAYS_MS = [15000, 45000, 120000];

const apiInflight_ = new Map();
// Phase 6 diagnostics are local to this page visit; no new network endpoint.
const p6Perf_ = { requests:0, shared:0, successes:0, failures:0, active:0, lastMs:null, totalMs:0, readyMs:null, skipped:0, lastLeagueAt:0, leagueBusy:null, scoreBusy:null, pollBusy:false, lastRenderMs:null, galleryDirty:true };
const p1021ModePerf_=new Map();
const P6_LEAGUE_REFRESH_MS = 300000;
function p6RenderDiagnostics_() {
  const el=document.getElementById('p6-metrics'); if(!el)return;
  const ms=v=>v==null?'—':`${Math.round(v).toLocaleString()} ms`;
  const items=[['Time to ready',ms(p6Perf_.readyMs)],['Last score render',ms(p6Perf_.lastRenderMs)],['API requests',String(p6Perf_.requests)],['Shared requests',String(p6Perf_.shared)],['Successful requests',String(p6Perf_.successes)],['Failed requests',String(p6Perf_.failures)],['In flight',String(p6Perf_.active)],['Mean successful request',ms(p6Perf_.successes?p6Perf_.totalMs/p6Perf_.successes:null)],['Unchanged redraws avoided',String(p6Perf_.skipped)],['League last refreshed',p6Perf_.lastLeagueAt?new Date(p6Perf_.lastLeagueAt).toLocaleTimeString():'Not yet verified'],['Score state',state.scoresStale?'Delayed':state.matchupsResolved?'Resolved':'Awaiting verification']];
  for(const [mode,m] of p1021ModePerf_)items.push([`API ${mode}`,`${m.ok}/${m.ok+m.fail} OK · ${ms(m.ok?m.total/m.ok:null)} avg`]);
  el.replaceChildren(...items.map(([label,value])=>{const row=document.createElement('div'),a=document.createElement('span'),b=document.createElement('strong');a.textContent=label;b.textContent=value;row.append(a,b);return row;}));
}
function p6SameMatchups_(a,b) {return Array.isArray(a)&&Array.isArray(b)&&a.length>0&&a.length===b.length&&JSON.stringify(a)===JSON.stringify(b);}
function p6CanSkipScoreRender_(old,next,wasResolved,wasStale,view) {
  return wasResolved&&!wasStale&&!['battle','grades','playoffs'].includes(view)&&p6SameMatchups_(old,next)&&next.every(m=>['FINAL','SCHEDULED'].includes(effectiveMatchupStatus_(m)));
}
function p6RefreshDiagnostics_(){if(document.getElementById('p6-diagnostics')?.open)p6RenderDiagnostics_();}


function setLoaderNote_(text) {
  loaderState.note = text;
  const message = document.getElementById('loaderMessage');
  if (message) message.textContent = text;
}

function safeSessionGet_(key) {
  try { return window.sessionStorage.getItem(key); } catch (_) { return null; }
}

function safeSessionSet_(key, value) {
  try { window.sessionStorage.setItem(key, value); } catch (_) { /* ignore */ }
}

function apiRequestKey_(mode, params) {
  const clean = {};
  Object.keys(params || {}).sort().forEach(key => {
    if (key !== '_ts') clean[key] = params[key];
  });
  return `${mode}?${JSON.stringify(clean)}`;
}

/**
 * Every network call goes through here.
 *  - per-mode timeout (see jsonp)
 *  - per-mode retries; a server {ok:false} is retried like a network failure
 *  - identical requests already in flight are shared, not duplicated
 */
function api_(mode, params = {}) {
  params = {...params, runtimeSeason:R10C_BROWSER_SEASON};
  const key = apiRequestKey_(mode, params);
  if (apiInflight_.has(key)) {p6Perf_.shared++;p6RefreshDiagnostics_();return apiInflight_.get(key);}
  const started=performance.now();const stat=p1021ModePerf_.get(mode)||{ok:0,fail:0,total:0};p1021ModePerf_.set(mode,stat);p6Perf_.requests++;p6Perf_.active++;p6RefreshDiagnostics_();

  const delays = API_RETRY_DELAYS_MS[mode] || API_RETRY_DELAYS_MS._default;
  const promise = jsonpWithRetry_(mode, params, delays)
    .then(data=>{p6Perf_.successes++;p6Perf_.lastMs=performance.now()-started;p6Perf_.totalMs+=p6Perf_.lastMs;stat.ok++;stat.total+=p6Perf_.lastMs;return data;},error=>{p6Perf_.failures++;stat.fail++;throw error;})
    .finally(() => {apiInflight_.delete(key);p6Perf_.active--;p6RefreshDiagnostics_();});

  apiInflight_.set(key, promise);
  return promise;
}

/* ---------- matchups browser cache ---------- */

function saveMatchupsBrowserCache_(week, matchups) {
  try {
    localStorage.setItem(
      MATCHUPS_BROWSER_CACHE_PREFIX + Number(week),
      JSON.stringify({ savedAt: Date.now(), matchups })
    );
  } catch (error) {
    console.warn('Unable to save matchups browser cache:', error);
  }
}

function loadMatchupsBrowserCache_(week) {
  try {
    const raw = localStorage.getItem(MATCHUPS_BROWSER_CACHE_PREFIX + Number(week));
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    const savedAt = Number(parsed.savedAt || 0);
    const ageMs = Math.max(0, Date.now() - savedAt);

    if (!savedAt || !Array.isArray(parsed.matchups) || ageMs > MATCHUPS_BROWSER_CACHE_MAX_AGE_MS) {
      return null;
    }

    return { matchups: parsed.matchups, savedAt, ageMs };
  } catch (error) {
    return null;
  }
}

/**
 * Adopt a resolved-matchups payload ONLY when it belongs to the week the
 * league currently reports. Returns true when state was updated.
 */
function applyMatchupsPayload_(payload) {
  if (!payload || payload.ok === false || !Array.isArray(payload.matchups) || !payload.matchups.length) {
    return false;
  }

  const week = Number(payload.week || 0);
  const current = Number(state.league && state.league.currentWeek || 0);
  if (!week || week !== current) return false;

  state.currentMatchups = payload.matchups;
  state.weekCache.set(week, payload.matchups);
  state.lastScoreRefreshAt = Date.now();
  state.lastSyncAt = Date.now();
  state.scoresStale = false;
  state.matchupsResolved = true;
  saveMatchupsBrowserCache_(week, payload.matchups);
  return true;
}

/* ---------- draft browser cache (only a COMPLETE draft is cached) ---------- */

function saveDraftBrowserCache_(data) {
  try {
    if (!data || !data.ok || !data.draft || data.draft.status !== 'COMPLETE') return;
    localStorage.setItem(DRAFT_BROWSER_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
  } catch (error) {
    console.warn('Unable to save draft browser cache:', error);
  }
}

function loadDraftBrowserCache_() {
  try {
    const raw = localStorage.getItem(DRAFT_BROWSER_CACHE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    const savedAt = Number(parsed.savedAt || 0);
    if (!savedAt || !parsed.data || (Date.now() - savedAt) > DRAFT_BROWSER_CACHE_MAX_AGE_MS) return null;

    return parsed.data;
  } catch (error) {
    return null;
  }
}

/* ---------- season record board cache (finished weeks never change) ---------- */

function loadSeasonPoolCache_() {
  try {
    const raw = localStorage.getItem(SEASON_POOL_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    return {};
  }
}

function saveSeasonPoolCache_(cache) {
  try {
    localStorage.setItem(SEASON_POOL_CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    console.warn('Unable to save season pool cache:', error);
  }
}

// A week is cacheable only once it is behind the current week. The most
// recent finished week gets a short life so late ESPN stat corrections show up.
function seasonPoolFresh_(entry, week, currentWeek) {
  if (!entry || !Array.isArray(entry.pool)) return false;
  if (Number(week) >= Number(currentWeek)) return false;

  const age = Date.now() - Number(entry.savedAt || 0);
  const maxAge = Number(week) === Number(currentWeek) - 1
    ? 6 * 60 * 60 * 1000
    : 7 * 24 * 60 * 60 * 1000;

  return age >= 0 && age < maxAge;
}

/* ---------- adaptive, visibility-aware score polling ---------- */

function isLikelyGameDay_(date = new Date()) {
  const weekday = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'America/New_York'
  }).format(date);

  return ['Thu', 'Sat', 'Sun', 'Mon'].includes(weekday);
}

function currentPollDelayMs_() {
  if (state.scoresStale) return POLL_STALE_RETRY_MS;

  const statuses = (Array.isArray(state.currentMatchups) ? state.currentMatchups : [])
    .map(match => String(match && match.status || '').toUpperCase());

  if (statuses.some(status => status === 'LIVE')) return POLL_LIVE_MS;
  if (statuses.length && statuses.every(status => status === 'FINAL')) return POLL_IDLE_MS;

  return isLikelyGameDay_() ? POLL_GAMEDAY_MS : POLL_IDLE_MS;
}

function startCurrentWeekScorePolling_() {
  stopCurrentWeekScorePolling_();
  state.pollingEnabled = true;

  if (!state.visibilityBound) {
    document.addEventListener('visibilitychange', onVisibilityChange_);
    state.visibilityBound = true;
  }

  scheduleNextScorePoll_();
}

function stopCurrentWeekScorePolling_() {
  state.pollingEnabled = false;

  if (state.scoreSyncTimer) {
    window.clearTimeout(state.scoreSyncTimer);
    state.scoreSyncTimer = null;
  }
}

function scheduleNextScorePoll_() {
  if (state.scoreSyncTimer) {
    window.clearTimeout(state.scoreSyncTimer);
    state.scoreSyncTimer = null;
  }

  // A hidden tab never polls. It catches up when it becomes visible again.
  if (!state.pollingEnabled || document.hidden) return;

  state.scoreSyncTimer = window.setTimeout(runScorePoll_, currentPollDelayMs_());
}

async function runScorePoll_() {
  state.scoreSyncTimer = null;
  if (!state.pollingEnabled || document.hidden) return;

  if(p6Perf_.pollBusy)return;
  p6Perf_.pollBusy=true;
  try {
    if(Date.now()-Math.max(p6Perf_.lastLeagueAt,p6Perf_.lastLeagueAttemptAt||0)>=P6_LEAGUE_REFRESH_MS) {
      await refreshLeagueInBackground_();
    } else await refreshCurrentWeekMatchups_(true);
    if (!document.hidden && state.activeView === 'battle' && state.battleCastOpen) loadBattleFantasyCast_(true);
  } finally {p6Perf_.pollBusy=false;scheduleNextScorePoll_();}
}

function onVisibilityChange_() {
  if (document.hidden) {
    stopBattleFightLoop_();
    if (state.scoreSyncTimer) {
      window.clearTimeout(state.scoreSyncTimer);
      state.scoreSyncTimer = null;
    }
    return;
  }

  if(state.activeView==='battle')startBattleFightLoop_();
  if (state.leagueDegraded) {
    refreshLeagueInBackground_().finally(scheduleNextScorePoll_);
    return;
  }

  if (!state.pollingEnabled) return;

  const age = Date.now() - Number(state.lastScoreRefreshAt || 0);

  if (age > POLL_LIVE_MS) {
    runScorePoll_();
  } else {
    scheduleNextScorePoll_();
  }
}

/* =========================================================
   STARTUP
   ========================================================= */

document.addEventListener('DOMContentLoaded', init);

async function init() {
  const audit = FantasyPerf.start('INITIAL init');

  bindUi();

  const cached = loadLeagueBrowserCache_();
  const warm = Boolean(
    cached &&
    cached.data &&
    cached.data.ok &&
    cached.data.league &&
    Array.isArray(cached.data.teams)
  );

  startLeagueLoader({ warm });

  try {
    if (warm) {
      await initFromBrowserCache_(cached);
    } else {
      await initFromNetwork_();
    }

    p6Perf_.readyMs=FantasyPerf.nowFromNav();p6RefreshDiagnostics_();
    audit.end({
      success: true,
      teams: state.teams.length,
      currentWeek: state.selectedWeek,
      source: warm ? 'browser-cache' : 'live'
    });

    FantasyPerf.log(
      `MAIN FANTASY PAGE TIME TO READY: ${FantasyPerf.nowFromNav().toFixed(1)} ms (${(FantasyPerf.nowFromNav() / 1000).toFixed(2)} sec)`,
      { source: warm ? 'browser-cache' : 'live' }
    );

  } catch (error) {
    console.error(error);

    setApiStatus(false, 'API Error');
    renderFatalError(error);

    const loaderAudit = FantasyPerf.start('Finish loader error');
    await finishLeagueLoader(false);
    loaderAudit.end();

    audit.fail(error, { success: false });

    FantasyPerf.log(
      `FANTASY PAGE FAILED AFTER: ${FantasyPerf.nowFromNav().toFixed(1)} ms (${(FantasyPerf.nowFromNav() / 1000).toFixed(2)} sec)`
    );
  }
}

/**
 * WARM START: paint immediately from the last good data, then refresh in the
 * background. The page is usable even if ESPN / Apps Script is down.
 */
async function initFromBrowserCache_(cached) {
  const audit = FantasyPerf.start('Startup from browser cache', { cacheAgeMs: cached.ageMs });

  hydrateState(cached.data, { source: 'browser-cache' });

  // Saved scores can be hours old. Do not "animate" the catch-up to fresh data.
  state.motionQuietUntil = Date.now() + MOTION_QUIET_AFTER_WARM_MS;
  state.lastSyncAt = Number(cached.savedAt || 0);

  const week = Number(state.league.currentWeek || 1);
  const cachedMatchups = loadMatchupsBrowserCache_(week);

  if (cachedMatchups && cachedMatchups.matchups.length) {
    state.currentMatchups = cachedMatchups.matchups;
    state.matchupsResolved = cachedMatchupsTrusted_(cachedMatchups);
    state.weekCache.set(week, cachedMatchups.matchups);
  }

  renderAll();
  setApiStatus(false, 'Cached Data · Updating');
  startCurrentWeekScorePolling_();

  audit.end({
    teams: state.teams.length,
    currentMatchups: state.currentMatchups.length,
    matchupsFromCache: Boolean(cachedMatchups)
  });

  // Intentionally NOT awaited.
  refreshLeagueInBackground_();
}

/**
 * COLD START: league and matchups load in PARALLEL. The page renders as soon
 * as the league arrives (matchups get a short grace period, then fill in).
 */
async function initFromNetwork_() {
  setLoaderTarget(22);

  const audit = FantasyPerf.start('Startup league + matchups (parallel)');

  const leaguePromise = api_('league');
  const matchupsPromise = api_('matchups').catch(error => {
    console.warn('Startup matchups request failed:', error);
    return null;
  });

  const data = await leaguePromise;

  if (!data || !data.ok) {
    throw new Error(data && data.error ? data.error : 'League API did not return data.');
  }

  saveLeagueBrowserCache_(data);
  p6Perf_.lastLeagueAt=Date.now();
  state.lastSyncAt = Date.now();
  setLoaderTarget(58);

  hydrateState(data, { source: 'live' });

  const early = await Promise.race([
    matchupsPromise,
    wait(MATCHUPS_GRACE_MS).then(() => null)
  ]);

  const appliedEarly = applyMatchupsPayload_(early);
  state.scoresStale = !appliedEarly;

  setLoaderTarget(78);

  renderAll();
  startCurrentWeekScorePolling_();

  setLoaderTarget(94);

  setApiStatus(true, appliedEarly ? 'ESPN Connected' : 'Connected · Scores updating');

  audit.end({
    leagueOk: true,
    matchupsWithinGrace: appliedEarly,
    teams: state.teams.length
  });

  await finishLeagueLoader(true);

  const p6LateBaseline=state.lastScoreRefreshAt;
  matchupsPromise.then(late => {
    if (!late || late === early || state.lastScoreRefreshAt!==p6LateBaseline) return;

    if (applyMatchupsPayload_(late)) {
      setApiStatus(true, 'ESPN Connected');
      if (Number(state.selectedWeek) === Number(state.league.currentWeek)) {
        renderWeek(state.currentMatchups, state.selectedWeek);
      }
    }
  });
}

async function jsonpWithRetry_(mode, params = {}, retryDelays = []) {
  let lastError = null;
  const delays = Array.isArray(retryDelays) ? retryDelays : [];

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      FantasyPerf.log(`JSONP ${mode} attempt ${attempt + 1}`, {
        attempt: attempt + 1,
        maxAttempts: delays.length + 1,
        params
      });

      const data = await jsonp(mode, params);

      // A server-side error ({ ok:false }) is retried exactly like a
      // network failure, and its real message is what finally surfaces.
      if (data && data.ok === false) {
        throw new Error(data.error || `The ${mode} request failed.`);
      }

      return data;

    } catch (error) {
      lastError = error;

      FantasyPerf.log(`JSONP ${mode} attempt ${attempt + 1} failed`, {
        attempt: attempt + 1,
        error: error && error.message ? error.message : String(error)
      });

      if (attempt >= delays.length) {
        break;
      }

      if (loaderState.timer && (mode === 'league' || mode === 'matchups')) {
        setLoaderNote_('ESPN is slow to respond — retrying...');
      }

      const delayMs = Number(delays[attempt] || 0);
      if (delayMs > 0) await wait(delayMs);
    }
  }

  throw lastError || new Error(`Unable to load ${mode}.`);
}

function saveLeagueBrowserCache_(data) {
  try {
    localStorage.setItem(
      LEAGUE_BROWSER_CACHE_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        data
      })
    );

    FantasyPerf.log('Saved last-good league browser cache', {
      teams: Array.isArray(data && data.teams) ? data.teams.length : 0,
      currentWeek: data && data.league ? data.league.currentWeek : null
    });

  } catch (error) {
    console.warn('Unable to save Fantasy league browser cache:', error);
  }
}

function loadLeagueBrowserCache_() {
  try {
    const raw = localStorage.getItem(LEAGUE_BROWSER_CACHE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    const savedAt = Number(parsed.savedAt || 0);
    const ageMs = Math.max(0, Date.now() - savedAt);

    if (
      !savedAt ||
      !parsed.data ||
      ageMs > LEAGUE_BROWSER_CACHE_MAX_AGE_MS
    ) {
      return null;
    }

    return {
      data: parsed.data,
      savedAt,
      ageMs
    };

  } catch (error) {
    console.warn('Unable to read Fantasy league browser cache:', error);
    return null;
  }
}


/**
 * Background revalidation after a warm start (or after a failed one).
 * League + matchups load in parallel; failures keep the cached page.
 */
function refreshLeagueInBackground_() {
  if(p6Perf_.leagueBusy)return p6Perf_.leagueBusy;
  // Avoid overlapping score and league hydration operations.
  const pending=p6Perf_.scoreBusy;
  p6Perf_.leagueBusy=(async()=>{if(pending)await pending;return p6RefreshLeagueImpl_();})().finally(()=>{p6Perf_.leagueBusy=null;p6RefreshDiagnostics_();});
  return p6Perf_.leagueBusy;
}
async function p6RefreshLeagueImpl_() {
  p6Perf_.lastLeagueAttemptAt=Date.now();
  const audit = FantasyPerf.start('BACKGROUND league revalidate');

  try {
    const previousMatchups = state.currentMatchups;
    const previousResolved = state.matchupsResolved;
    const previousWeek = Number(state.league && state.league.currentWeek || 0);

    const leaguePromise = api_('league');
    const matchupsPromise = api_('matchups').catch(() => null);

    const fresh = await leaguePromise;

    if (!fresh || !fresh.ok) {
      throw new Error(
        fresh && fresh.error
          ? fresh.error
          : 'League refresh did not return data.'
      );
    }

    saveLeagueBrowserCache_(fresh);
    p6Perf_.lastLeagueAt=Date.now();
    state.lastSyncAt = Date.now();
    const selectedBefore=Number(state.selectedWeek), oldCurrent=Number(state.league?.currentWeek||0);
    const keepSelected=selectedBefore!==oldCurrent&&state.weekCache.has(selectedBefore)&&state.weekCache.get(selectedBefore).length;
    hydrateState(fresh, { source: 'live' });
    if(keepSelected)state.selectedWeek=selectedBefore;

    const early = await Promise.race([
      matchupsPromise,
      wait(MATCHUPS_GRACE_MS).then(() => null)
    ]);

    let applied = applyMatchupsPayload_(early);

    // hydrateState swaps in ESPN's lightweight schedule values. If the
    // resolved matchups are not back yet, keep the better cached ones.
    if (!applied && Number(state.league.currentWeek) === previousWeek && previousMatchups && previousMatchups.length) {
      state.currentMatchups = previousMatchups;
      state.matchupsResolved = previousResolved;
      state.weekCache.set(previousWeek, previousMatchups);
    }

    state.scoresStale = !applied;
    state.leagueDegraded = false;
    state.revalidateAttempts = 0;

    renderAll({ preserveSelections: true });

    setApiStatus(true, applied ? 'ESPN Connected' : 'Connected · Scores updating');

    const p6LateBaseline=state.lastScoreRefreshAt;
    matchupsPromise.then(late => {
      if (!late || late === early || state.lastScoreRefreshAt!==p6LateBaseline) return;

      if (applyMatchupsPayload_(late)) {
        setApiStatus(true, 'ESPN Connected');
        if (Number(state.selectedWeek) === Number(state.league.currentWeek)) {
          renderWeek(state.currentMatchups, state.selectedWeek);
        }
      }
    });

    audit.end({ success: true, refreshedUi: true, matchupsApplied: applied });

  } catch (error) {
    audit.fail(error, { success: false, cachedPageStillUsable: true });

    state.leagueDegraded = true;
    setApiStatus(false, 'Cached Data · Reconnecting');

    const delay = REVALIDATE_RETRY_DELAYS_MS[state.revalidateAttempts];
    state.revalidateAttempts += 1;

    if (delay != null) {
      window.setTimeout(() => {
        if (state.leagueDegraded && !document.hidden) refreshLeagueInBackground_();
      }, delay);
    }
  }
}

/**
 * The draft is only fetched when someone opens the Draft tab. A COMPLETE
 * draft is cached in the browser, so repeat visits are instant.
 */
async function ensureDraftLoaded_(force = false) {
  if (!force && (state.draft || state.draftLoadState === 'loading')) return;

  state.draftLoadState = 'loading';

  if (!force) {
    const cachedDraft = loadDraftBrowserCache_();

    if (cachedDraft) {
      hydrateDraftState(cachedDraft);

      if (state.draft) {
        state.draftLoadState = 'ready';
        return;
      }
    }
  }

  if (!state.draft) renderDraftDay();

  const audit = FantasyPerf.start('LAZY draftboard');

  try {
    const draftData = await api_('draftboard');

    hydrateDraftState(draftData);
    state.draftLoadState = state.draft ? 'ready' : 'error';
    saveDraftBrowserCache_(draftData);

    audit.end({
      success: Boolean(draftData && draftData.ok),
      picks: Number(draftData && draftData.draft && Array.isArray(draftData.draft.picks) ? draftData.draft.picks.length : 0)
    });

  } catch (error) {
    audit.fail(error, { success: false });
    console.warn('Draftboard load failed:', error);

    state.draftLoadState = state.draft ? 'ready' : 'error';
    if (!state.draft) renderDraftDay();
  }
}

function startLeagueLoader(options = {}) {
  const loader = document.getElementById('leagueLoader');
  if (!loader) return;

  // WARM START: cached data exists, so the belt animation would only delay a
  // page that is already ready. Remove it before it can flash.
  if (options.warm) {
    loaderState.disabled = true;
    document.documentElement.classList.remove('has-warm-cache');
    loader.remove();
    document.body.classList.remove('is-loading');
    return;
  }

  // COLD START: the head script may have hidden the loader for a cache we
  // then rejected (expired / corrupt). Make sure it is visible again.
  document.documentElement.classList.remove('has-warm-cache');

  // Already saw the full animation this session -> do not make people wait.
  loaderState.minimumMs = safeSessionGet_(LOADER_SEEN_KEY) ? 0 : LOADER_MINIMUM_MS;

  document.body.classList.add('is-loading');

  updateLoaderUi(4);
  loaderState.target = 16;

  loaderState.timer = window.setInterval(() => {
    // While waiting on a slow ESPN response, creep the bar forward so the
    // loader never looks frozen (it stops well before the next stage).
    if (loaderState.progress >= loaderState.target) {
      if (loaderState.target < 40) {
        loaderState.target += 0.05;
      } else {
        return;
      }
    }

    const remaining = loaderState.target - loaderState.progress;
    const step = Math.max(.35, Math.min(1.8, remaining * .08));
    updateLoaderUi(Math.min(loaderState.target, loaderState.progress + step));
  }, 55);
}

function setLoaderTarget(value) {
  loaderState.target = Math.max(loaderState.target, Math.min(96, Number(value) || 0));
}

function updateLoaderUi(value) {
  loaderState.progress = Math.max(0, Math.min(100, value));

  const percent = document.getElementById('loaderPercent');
  const bar = document.getElementById('loaderProgressBar');
  const stage = document.getElementById('loaderStage');
  const message = document.getElementById('loaderMessage');

  if (percent) percent.textContent = `${Math.round(loaderState.progress)}%`;
  if (bar) bar.style.width = `${loaderState.progress}%`;

  const currentStage = loaderState.stages
    .slice()
    .reverse()
    .find(item => loaderState.progress >= item.at);

  if (currentStage) {
    if (stage) stage.textContent = currentStage.text;
    if (message) message.textContent = loaderState.note || currentStage.message;
  }
}

async function finishLeagueLoader(success) {
  const loader = document.getElementById('leagueLoader');
  if (!loader || loaderState.disabled) return;

  loaderState.note = null;

  if (loaderState.timer) {
    window.clearInterval(loaderState.timer);
    loaderState.timer = null;
  }

  const headline = document.getElementById('loaderHeadline');
  const message = document.getElementById('loaderMessage');
  const stage = document.getElementById('loaderStage');

  if (success) {
    if (headline) headline.textContent = 'WELCOME TO ZENNI LEAGUE';
    safeSessionSet_(LOADER_SEEN_KEY, '1');
    if (message) message.textContent = 'The championship race begins now.';
    if (stage) stage.textContent = 'Ready';
  } else {
    if (headline) headline.textContent = 'ZENNI LEAGUE';
    if (message) message.textContent = 'ESPN connection issue — opening the league shell.';
    if (stage) stage.textContent = 'Limited data mode';
  }

  loaderState.target = 100;

  const instant = Number(loaderState.minimumMs) === 0;

  if (instant) {
    updateLoaderUi(100);
  } else {
    while (loaderState.progress < 100) {
      updateLoaderUi(Math.min(100, loaderState.progress + 3.4));
      await wait(18);
    }
  }

  const elapsed = Date.now() - loaderState.startedAt;
  if (elapsed < loaderState.minimumMs) {
    await wait(loaderState.minimumMs - elapsed);
  }

  loader.classList.add(success ? 'is-ready' : 'is-error');

  await wait(instant ? 120 : 420);

  loader.classList.add('is-hidden');
  document.body.classList.remove('is-loading');

  window.setTimeout(() => {
    loader.remove();
  }, 900);
}

function wait(ms) {
  return new Promise(resolve => window.setTimeout(resolve, ms));
}

function bindUi() {
  document.querySelectorAll('[data-tab]').forEach(button => {
    button.addEventListener('click', () => switchView(button.dataset.tab));
  });

  document.querySelectorAll('[data-tab-open]').forEach(button => {
    button.addEventListener('click', () => switchView(button.dataset.tabOpen));
  });

  document.querySelectorAll('[data-tab-target]').forEach(link => {
    link.addEventListener('click', event => {
      event.preventDefault();
      switchView(link.dataset.tabTarget);
    });
  });

  document.querySelectorAll('[data-mine-pick]').forEach(button => button.addEventListener('click', openTeamPicker_));

  const picker = document.getElementById('teamPicker');
  if (picker) picker.addEventListener('click', event => { if (event.target === picker) picker.close(); });

  const shareModal = document.getElementById('shareModal');
  if (shareModal) {
    shareModal.addEventListener('click', event => { if (event.target === shareModal) shareModal.close(); });
    shareModal.addEventListener('close', releaseShareUrl_);
  }

  const staleRetry = document.querySelector('[data-stale-retry]');
  if (staleRetry) {
    staleRetry.addEventListener('click', () => {
      if (state.leagueDegraded) {
        refreshLeagueInBackground_();
      } else {
        refreshCurrentWeekMatchups_(true);
      }
    });
  }

  if (!state.freshnessTimer) {
    state.freshnessTimer = window.setInterval(()=>{if(!document.hidden){renderApiFreshness_();p6RefreshDiagnostics_();}}, 30000);
  }

  const recapOpen = document.getElementById('recapOpen');
  if (recapOpen) {
    recapOpen.addEventListener('click', () => {
      state.recapForced = true;
      syncRecapState_();
      const section = document.getElementById('weekRecap');
      if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  document.getElementById('prevWeek').addEventListener('click', () => changeWeek(-1));
  document.getElementById('nextWeek').addEventListener('click', () => changeWeek(1));
  document.getElementById('battlePrevWeek').addEventListener('click', () => changeWeek(-1));
  document.getElementById('battleNextWeek').addEventListener('click', () => changeWeek(1));

  document.getElementById('awardsPrevWeek')?.addEventListener('click', () => changeAwardsWeek_(-1));
  document.getElementById('awardsNextWeek')?.addEventListener('click', () => changeAwardsWeek_(1));
  document.getElementById('awardsSectionTabs')?.addEventListener('click', event => {
    const button = event.target.closest('[data-awards-section]');
    if (button) setAwardsSection_(button.dataset.awardsSection);
  });
  // Keyboard: arrows/Home/End move focus between the three tabs; Enter or Space opens the focused tab.
  // (Manual activation on purpose: Season Records is a heavy load and should not fire while arrowing past it.)
  document.getElementById('awardsSectionTabs')?.addEventListener('keydown', event => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll('[data-awards-section]'));
    let index = tabs.indexOf(document.activeElement);
    if (index < 0) index = tabs.findIndex(tab => tab.classList.contains('is-active'));
    if (event.key === 'ArrowRight') index = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') index = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') index = 0;
    else index = tabs.length - 1;
    event.preventDefault();
    tabs[index].focus();
  });
  document.querySelector('.wa-shell')?.addEventListener('click', event => {
    if (event.target.closest('[data-awards-retry]')) renderWeeklyAwards_(state.awardsWeek || getDefaultAwardsWeek_());
    const pill = event.target.closest('[data-awards-week]');
    if (pill) {
      const picked = Number(pill.dataset.awardsWeek);
      if (picked >= 1 && picked !== Number(state.awardsWeek)) renderWeeklyAwards_(picked);
    }
  });
  bindStandings_();

  document.getElementById('gradesWeekTabs')?.addEventListener('click', event => {
    const button = event.target.closest('[data-grades-week]');
    if (!button || button.disabled) return;
    changeGradesWeek_(Number(button.dataset.gradesWeek || 1));
  });

  document.getElementById('gradesViewControls')?.addEventListener('click', event => {
    const button = event.target.closest('[data-grade-mode]');
    if (!button) return;
    const mode = button.dataset.gradeMode;
    if (!['board', 'list', 'cards'].includes(mode)) return;
    state.gradesViewMode = mode;
    renderGradesPresentation_();
  });
  document.getElementById('weeklyTeamGrades')?.addEventListener('click', event => {
    const button = event.target.closest('[data-grade-team]');
    if (!button) return;
    state.gradesSelectedTeamId = Number(button.dataset.gradeTeam);
    renderGradesPresentation_();
    const detail = document.getElementById('gradesDetail');
    if (detail && window.matchMedia('(max-width: 760px)').matches) {
      detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  const modal = document.getElementById('teamModal');
  document.getElementById('modalClose').addEventListener('click', () => modal.close());

  modal.addEventListener('click', event => {
    if (event.target === modal) modal.close();
  });
}

function switchView(view) {
  const nextView = ['overview', 'battle', 'grades', 'awards', 'standings', 'teams', 'draft', 'playoffs', 'legacy'].includes(view)
    ? view
    : 'overview';

  state.activeView = nextView;

  document.querySelectorAll('.view-panel').forEach(panel => {
    panel.classList.toggle('is-active', panel.dataset.view === nextView);
  });

  document.querySelectorAll('[data-tab]').forEach(button => {
    const active = button.dataset.tab === nextView;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-current', active ? 'page' : 'false');
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });

  if(nextView==='teams'&&p6Perf_.galleryDirty){renderTeamGallery();p6Perf_.galleryDirty=false;applyMyTeamHighlights_();}
  if (nextView === 'awards') {
    setAwardsSection_(state.awardsSection || 'players');
    renderWeeklyAwards_(state.awardsWeek || getDefaultAwardsWeek_());
  }

  if (nextView === 'legacy') p8Load_();

  if (nextView === 'playoffs') { renderPlayoffCentral_(); pcLoadRound_(); p4SyncAll_(); p5MaybeSync_(); }

  if (nextView === 'standings') {
    onStandingsShown_();
  }

  if (nextView === 'grades') {
    changeGradesWeek_(state.gradesWeek || Number(state.league && state.league.currentWeek || 1), true);
  }

  if (nextView === 'battle') {
    animateBattleEntrance();

    window.setTimeout(() => {
      if(state.activeView!=='battle'||document.hidden)return;
      startBattleFightLoop_();
      loadBattleFantasyCast_();
    }, 850);

    battleScheduleBoardLoad_();
    p4MaybeIntro_();
  } else {
    p4CloseIntro_();
    stopBattleFightLoop_();
    stopBattleFantasyCastPolling_();
  }

  if (nextView === 'draft') {
    ensureDraftLoaded_();
    if (state.draft) renderDraftDay();
  }
}

function hydrateState(data, options = {}) {
  state.league = data.league;
  state.teams = Array.isArray(data.teams) ? data.teams : [];
  state.teamMap = new Map(state.teams.map(team => [Number(team.id), team]));
  state.standings = Array.isArray(data.standings) ? data.standings : [];
  state.currentMatchups = Array.isArray(data.currentMatchups) ? data.currentMatchups : [];
  state.matchupsResolved = false;
  state.selectedWeek = Number(data.league.currentWeek || 1);
  state.weekCache.set(state.selectedWeek, state.currentMatchups);

  document.getElementById('heroWeek').textContent = state.league.currentWeek;
  document.getElementById('heroTeams').textContent = state.league.teamCount;
  document.getElementById('heroPlayoffs').textContent = state.league.playoffTeams;
  updateOverviewWeekStatus_();

  const generated = data.generatedAt ? new Date(data.generatedAt) : new Date();
  document.getElementById('lastUpdated').textContent =
    `Last ESPN sync: ${generated.toLocaleString()}${options.source === 'browser-cache' ? ' (cached)' : ''}`;

  const preseason = Number(state.league.latestScoringPeriod || 0) < 1;
  const standingsDone = getLastCompletedWeek_();
  document.getElementById('standingsNote').textContent = standingsDone < 1
    ? 'Preseason — rankings begin after Week 1'
    : `Through Week ${standingsDone}`;

  document.getElementById('heroSubtext').textContent = preseason
    ? 'The field is set. Twelve teams. One championship belt.'
    : `Live through Week ${state.league.latestScoringPeriod}.`;
}

function updateOverviewWeekStatus_() {
  // Status is a description of the current fantasy matchup period only.
  const weekStatus = document.getElementById('heroWeekStatus');
  if (!weekStatus) return;
  const matches = Array.isArray(state.currentMatchups) ? state.currentMatchups : [];
  const statuses = matches.map(match => effectiveMatchupStatus_(match));
  weekStatus.textContent = !statuses.length ? 'Awaiting matchup data' :
    statuses.every(value => value === 'FINAL') ? 'All matchups final' :
    statuses.some(value => value === 'LIVE' || value === 'IN_PROGRESS') ? 'Matchups in progress' :
    statuses.every(value => value === 'SCHEDULED') ? 'Upcoming matchups' : 'Matchup week active';
}

function hydrateDraftState(data) {
  if (!data || !data.ok) {
    state.draft = null;
    return;
  }

  // API may return either {draft:{...}} or the normalized draft object directly.
  state.draft = data.draft && data.draft.order ? data.draft : data;
  state.draftRanking = data.ranking || null;

  const source = document.getElementById('draftRankingSource');
  if (source) {
    source.textContent = state.draftRanking && state.draftRanking.rankType
      ? `ESPN ${state.draftRanking.rankType} ADP ranking`
      : 'ESPN ADP ranking';
  }

  renderDraftDay();
}

function renderDraftDay() {
  const grid = document.getElementById('draftOrderGrid');
  if (!grid) return;

  const draft = state.draft;
  if (!draft) {
    if (state.draftLoadState === 'error') {
      grid.classList.remove('skeleton-block');
      grid.innerHTML = '<div class="draft-error">The draft board could not be loaded. <button type="button" class="performer-tab" data-draft-retry>Retry</button></div>';
      const retry = grid.querySelector('[data-draft-retry]');
      if (retry) retry.addEventListener('click', () => ensureDraftLoaded_(true));
    } else {
      grid.classList.add('skeleton-block');
      grid.innerHTML = '<div class="draft-error">Loading the draft board…</div>';
    }
    return;
  }

  const order = Array.isArray(draft.order) ? draft.order : [];
  const picks = Array.isArray(draft.picks) ? draft.picks : [];
  const date = draft.dateIso ? new Date(draft.dateIso) : null;

  const dateLabel = document.getElementById('draftDateLabel');
  if (dateLabel) dateLabel.textContent = draft.dateLocal || (date ? date.toLocaleString() : 'Draft schedule pending');

  setText('draftType', draft.type || 'SNAKE');
  setText('draftTeamCount', draft.teamCount || order.length || 12);
  setText('draftPickTimer', draft.secondsPerPick ? `${draft.secondsPerPick} sec` : '—');
  setText('draftSlots', draft.totalPickSlots || picks.length || '—');

  const rounds = draft.rounds || ((draft.totalPickSlots && draft.teamCount) ? Math.ceil(draft.totalPickSlots / draft.teamCount) : null);
  setText('draftRounds', rounds || '—');
  setText('draftLockLabel', draft.orderLocked ? 'Order Locked' : 'Order Pending');

  updateDraftStatus(draft.status || 'PRE_DRAFT');
  startDraftCountdown(date, draft.status || 'PRE_DRAFT');

  grid.classList.remove('skeleton-block');
  grid.innerHTML = order.map(entry => {
    const team = state.teamMap.get(Number(entry.teamId));
    const displayTeam = team || { id: entry.teamId, name: entry.teamName, owners: entry.owners || [], logo: '' };
    const isChampion = !!(team && team.defendingChampion);
    return `
      <article class="draft-order-card ${isChampion ? 'is-champion' : ''}">
        <div class="draft-pick-number"><small>Pick</small><strong>${entry.pick}</strong></div>
        <img loading="lazy" decoding="async" class="draft-team-art ${teamIconClass(displayTeam)}" src="${escapeAttr(getTeamIcon(displayTeam))}" alt="${escapeAttr(displayTeam.name)} mascot" ${teamIconFallbackAttr(displayTeam)}>
        <div class="draft-team-copy">
          <span>${isChampion ? 'Defending Champion' : `${Number(state.league?.season||R10C_BROWSER_SEASON)} Draft Position`}</span>
          <h3>${escapeHtml(displayTeam.name || entry.teamName)}</h3>
          <p>${escapeHtml(ownerText(displayTeam))}</p>
        </div>
      </article>`;
  }).join('');

  renderDraftBoard(picks, rounds || 1);
}

function renderDraftBoard(picks, rounds) {
  const tabs = document.getElementById('draftRoundTabs');
  const board = document.getElementById('draftPickBoard');
  if (!tabs || !board) return;

  const maxRound = Math.max(1, Math.min(Number(rounds || 1), 17));
  state.draftRound = Math.max(1, Math.min(state.draftRound || 1, maxRound));

  tabs.innerHTML = Array.from({ length: maxRound }, (_, index) => {
    const round = index + 1;
    return `<button type="button" class="draft-round-button ${round === state.draftRound ? 'is-active' : ''}" data-draft-round="${round}">R${round}</button>`;
  }).join('');

  tabs.querySelectorAll('[data-draft-round]').forEach(button => {
    button.addEventListener('click', () => {
      state.draftRound = Number(button.dataset.draftRound);
      renderDraftBoard(picks, maxRound);
    });
  });

  const roundPicks = picks.filter(pick => Number(pick.round) === Number(state.draftRound));

  board.innerHTML = roundPicks.map(pick => {
    const team = state.teamMap.get(Number(pick.teamId));
    const displayTeam = team || { id: pick.teamId, name: pick.teamName, owners: [], logo: '' };

    if (!pick.completed) {
      return `
        <article class="draft-slot">
          <div class="draft-slot-pick">${pick.overallPick}</div>
          <img src="${escapeAttr(getTeamIcon(displayTeam))}" alt="" ${teamIconFallbackAttr(displayTeam)}>
          <div class="draft-slot-team">
            <strong>${escapeHtml(displayTeam.name || pick.teamName)}</strong>
            <span>Waiting for draft</span>
          </div>
        </article>`;
    }

    const player = pick.player || {};
    const resolvedRank = pick.resolvedDraftRank != null ? Number(pick.resolvedDraftRank) : null;
    const positionRank = pick.positionRank != null ? Number(pick.positionRank) : null;
    const adp = pick.espnAdp != null ? Number(pick.espnAdp) : null;
    const value = pick.valueVsEspnRank != null ? Number(pick.valueVsEspnRank) : null;

    return `
      <article class="draft-slot is-complete">
        <div class="draft-slot-pick">${pick.overallPick}</div>

        <img src="${escapeAttr(getTeamIcon(displayTeam))}" alt="" ${teamIconFallbackAttr(displayTeam)}>

        <div class="draft-slot-team">
          <strong>${escapeHtml(displayTeam.name || pick.teamName)}</strong>
          <span>${escapeHtml(pick.playerName || player.name || 'Selected')}</span>
        </div>

        <div class="draft-player-details">
          <div class="draft-player-main">
            <strong>${escapeHtml(pick.playerName || player.name || 'Selected')}</strong>
            <span>
              ${escapeHtml(pick.position || player.position || '')}
              ${positionRank != null ? ` • ${escapeHtml((pick.position || player.position || 'POS') + positionRank)}` : ''}
            </span>
          </div>

          <div class="draft-player-metrics">
            <span>
              <small>ESPN ADP</small>
              <strong>${adp != null ? adp.toFixed(2) : '—'}</strong>
            </span>
            <span>
              <small>ADP Rank</small>
              <strong>${resolvedRank != null ? '#' + resolvedRank : '—'}</strong>
            </span>
            <span>
              <small>Drafted</small>
              <strong>#${pick.overallPick}</strong>
            </span>
          </div>

          <div class="draft-value-badge ${draftValueClass(pick.valueLabel)}">
            ${escapeHtml(pick.valueLabel || 'PICKED')}
            ${value != null ? `<b>${value > 0 ? '+' : ''}${value}</b>` : ''}
          </div>
        </div>
      </article>`;
  }).join('') || '<div class="draft-error">ESPN has not returned pick slots for this round.</div>';

  renderDraftTeamSelector(picks);
  renderDraftTeamRecap(picks);
}

function draftValueClass(label) {
  const value = String(label || '').toUpperCase();
  if (value.includes('STEAL')) return 'is-steal';
  if (value.includes('REACH')) return 'is-reach';
  if (value.includes('VALUE')) return 'is-value';
  return '';
}

function renderDraftTeamSelector(picks) {
  const container = document.getElementById('draftTeamSelector');
  if (!container) return;

  if (!state.draftSelectedTeamId && state.draft && Array.isArray(state.draft.order) && state.draft.order.length) {
    state.draftSelectedTeamId = Number(state.draft.order[0].teamId);
  }

  container.innerHTML = (state.draft.order || []).map(entry => {
    const team = state.teamMap.get(Number(entry.teamId));
    const displayTeam = team || { id: entry.teamId, name: entry.teamName, owners: entry.owners || [], logo: '' };
    const active = Number(state.draftSelectedTeamId) === Number(entry.teamId);

    return `
      <button type="button" class="draft-team-chip ${active ? 'is-active' : ''}" data-draft-team="${entry.teamId}">
        <img src="${escapeAttr(getTeamIcon(displayTeam))}" alt="" ${teamIconFallbackAttr(displayTeam)}>
        <span>${escapeHtml(displayTeam.name || entry.teamName)}</span>
      </button>`;
  }).join('');

  container.querySelectorAll('[data-draft-team]').forEach(button => {
    button.addEventListener('click', () => {
      state.draftSelectedTeamId = Number(button.dataset.draftTeam);
      renderDraftTeamSelector(picks);
      renderDraftTeamRecap(picks);
    });
  });
}

function renderDraftTeamRecap(picks) {
  const container = document.getElementById('draftTeamRecap');
  if (!container) return;

  const teamId = Number(state.draftSelectedTeamId || 0);
  if (!teamId) {
    container.innerHTML = '<div class="draft-error">Select a team to view its draft.</div>';
    return;
  }

  const team = state.teamMap.get(teamId);
  const orderEntry = (state.draft.order || []).find(entry => Number(entry.teamId) === teamId);
  const displayTeam = team || {
    id: teamId,
    name: orderEntry ? orderEntry.teamName : `Team ${teamId}`,
    owners: orderEntry ? orderEntry.owners || [] : [],
    logo: ''
  };

  const teamPicks = (picks || []).filter(pick => Number(pick.teamId) === teamId);

  container.innerHTML = `
    <div class="draft-recap-header">
      <img src="${escapeAttr(getTeamIcon(displayTeam))}" alt="${escapeAttr(displayTeam.name)}" ${teamIconFallbackAttr(displayTeam)}>
      <div>
        <span class="section-kicker">${Number(state.league?.season||R10C_BROWSER_SEASON)} Draft Recap</span>
        <h3>${escapeHtml(displayTeam.name)}</h3>
        <p>${escapeHtml(ownerText(displayTeam))}</p>
      </div>
    </div>

    <div class="draft-recap-table">
      <div class="draft-recap-row draft-recap-head">
        <span>Round</span>
        <span>Pick</span>
        <span>Player</span>
        <span>Pos</span>
        <span>ESPN ADP</span>
        <span>ADP Rank</span>
        <span>Value</span>
      </div>

      ${teamPicks.map(pick => `
        <div class="draft-recap-row ${pick.completed ? 'is-complete' : ''}">
          <span>${pick.round}</span>
          <span>#${pick.overallPick}</span>
          <span class="recap-player">${pick.completed ? escapeHtml(pick.playerName || (pick.player && pick.player.name) || 'Selected') : 'Waiting'}</span>
          <span>${pick.completed ? escapeHtml(pick.position || (pick.player && pick.player.position) || '—') : '—'}</span>
          <span>${pick.completed && pick.espnAdp != null ? Number(pick.espnAdp).toFixed(2) : '—'}</span>
          <span>${pick.completed && pick.resolvedDraftRank != null ? '#' + pick.resolvedDraftRank : '—'}</span>
          <span class="${pick.completed ? draftValueClass(pick.valueLabel) : ''}">
            ${pick.completed ? escapeHtml(pick.valueLabel || 'PICKED') : '—'}
          </span>
        </div>
      `).join('')}
    </div>`;
}

function startDraftCountdown(date, status) {
  if (state.draftCountdownTimer) {
    window.clearInterval(state.draftCountdownTimer);
    state.draftCountdownTimer = null;
  }

  const tick = () => {
    if (!date || Number.isNaN(date.getTime())) return;
    const diff = date.getTime() - Date.now();

    if (diff <= 0) {
      setText('draftDays', '00');
      setText('draftHours', '00');
      setText('draftMinutes', '00');
      setText('draftSeconds', '00');
      updateDraftStatus(status === 'COMPLETE' ? 'COMPLETE' : status === 'LIVE' ? 'LIVE' : 'STARTING');

      // Nothing left to count down: stop ticking every second forever.
      if (state.draftCountdownTimer) {
        window.clearInterval(state.draftCountdownTimer);
        state.draftCountdownTimer = null;
      }
      return;
    }

    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);

    setText('draftDays', String(days).padStart(2, '0'));
    setText('draftHours', String(hours).padStart(2, '0'));
    setText('draftMinutes', String(minutes).padStart(2, '0'));
    setText('draftSeconds', String(seconds).padStart(2, '0'));
  };

  tick();
  state.draftCountdownTimer = window.setInterval(tick, 1000);
}

function updateDraftStatus(status) {
  const pill = document.getElementById('draftStatusPill');
  if (!pill) return;
  const normalized = String(status || 'PRE_DRAFT').toUpperCase();
  pill.className = `draft-status-pill status-${normalized.toLowerCase().replaceAll('_', '-')}`;
  pill.textContent = normalized === 'PRE_DRAFT' ? 'PRE-DRAFT' : normalized.replaceAll('_', ' ');
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function renderAll(options = {}) {
  renderChampionSpotlight();
  renderStandings();
  if (state.activeView === 'playoffs') renderPlayoffCentral_();
  renderStandingsPreview();
  p6Perf_.galleryDirty=true;
  if(state.activeView==='teams'){renderTeamGallery();p6Perf_.galleryDirty=false;}
  renderGlanceRibbon();

  // A background refresh must not yank the user back to a different week.
  if (!options.preserveSelections) {
    state.awardsWeek = getDefaultAwardsWeek_();
    state.gradesWeek = Number(state.league && state.league.currentWeek || state.selectedWeek || 1);
  }

  renderGradesWeekTabs_();

  // The season record book lives in the Weekly Awards tab now, so it only
  // loads when someone is actually looking at it.
  if (state.activeView === 'awards') scheduleSeasonBoard_();

  const selected=Number(state.selectedWeek), current=Number(state.league?.currentWeek);
  renderWeek(selected===current?state.currentMatchups:(state.weekCache.get(selected)||[]),selected);
  if(selected!==current)renderMyTeamStrip_();
}

function renderWeek(matchups, week) {
  const p6RenderStart=performance.now();
  state.selectedWeek = Number(week);
  syncWeekLabels(week);
  if (Number(week) === Number(state.league && state.league.currentWeek)) updateOverviewWeekStatus_();
  renderOverviewMatchups(matchups, week);
  renderFeaturedMatchup(matchups, week);
  renderBattleCenter(matchups, week);

  // The strip is drawn BEFORE the motion pass so its scores can animate too.
  if (Number(week) === Number(state.league && state.league.currentWeek)) renderMyTeamStrip_();

  applyMatchupMotion_(matchups, week);
  applyMyTeamHighlights_();

  // Grades are expensive (a full-roster request). Only build them while the
  // Grades tab is actually open; opening the tab loads them on demand.
  if (state.activeView === 'grades' && Number(state.gradesWeek || week) === Number(week)) {
    renderWeeklyTeamGrades(matchups, week);
  }

  // The recap decides for itself whether it should be on screen.
  if (Number(week) === Number(state.league && state.league.currentWeek)) {
    syncRecapState_();
  }
  p6Perf_.lastRenderMs=performance.now()-p6RenderStart;p6RefreshDiagnostics_();
}

function syncWeekLabels(week) {
  document.getElementById('featuredWeek').textContent = `Week ${week}`;
  document.getElementById('overviewWeekLabel').textContent = `Week ${week}`;
  document.getElementById('battleWeekLabel').textContent = `Week ${week}`;
  document.getElementById('battleCardWeek').textContent = week;
}

function renderChampionSpotlight() {
  const champion = state.teams.find(team => team.defendingChampion);
  const container = document.getElementById('championSpotlight');

  if (!container) return;

  if (!champion) {
    container.innerHTML = '<div class="error-panel">No defending champion was found.</div>';
    return;
  }

  const icon = getTeamIcon(champion);
  container.innerHTML = `
    <div class="spotlight-header">
      <span class="section-kicker">Champion Spotlight</span>
    </div>
    <div class="spotlight-art-wrap">
      <img class="spotlight-art ${teamIconClass(champion)}" src="${escapeAttr(icon)}" alt="${escapeAttr(champion.name)} mascot" ${teamIconFallbackAttr(champion)}>
    </div>
    <div class="spotlight-identity">
      <div class="spotlight-mini-badge">
        <img class="spotlight-badge-icon ${teamIconClass(champion)}" src="${escapeAttr(icon)}" alt="" ${teamIconFallbackAttr(champion)}>
      </div>
      <div>
        <h3>${escapeHtml(champion.name)}</h3>
        <p>${escapeHtml(ownerText(champion))}</p>
      </div>
    </div>
    <div class="spotlight-meta">${escapeHtml(String(Number(state.league?.season ?? R10C_BROWSER_SEASON)-1))} Zenni League Champion</div>
    <div class="spotlight-footer">
      <span class="section-kicker">Defending Champion</span>
      <div class="spotlight-titlecount">
        <strong>${escapeHtml(String(champion.championships || 1))}×</strong>
        <small>Champion</small>
      </div>
    </div>
  `;
}


function getDefaultAwardsWeek_() {
  // Last week whose games are all in the books, from ESPN's own W-L-T records.
  // (latestScoringPeriod flips to the NEXT week before kickoff, so it is not used here.)
  const done = getLastCompletedWeek_();
  const current = Number(state.league && state.league.currentWeek || 1);
  return Math.max(1, done || Math.max(1, current - 1));
}

function currentWeekHasPoints_() {
  return (Array.isArray(state.currentMatchups) ? state.currentMatchups : [])
    .some(match => effectiveMatchupStatus_(match) !== 'SCHEDULED');
}

function scheduleSeasonBoard_() {
  const currentWeek = Number(state.league && state.league.currentWeek || 1);
  const latest = Number(state.league && state.league.latestScoringPeriod || 0);
  const key = `${currentWeek}|${latest}|${currentWeekHasPoints_() ? 1 : 0}`;

  // Already built for exactly this league state.
  if (state.seasonBoardKey === key && state.allTimePerformanceCache) return;

  state.seasonBoardKey = key;

  if (state.seasonBoardTimer) window.clearTimeout(state.seasonBoardTimer);

  // Everything cached -> paint right now, no network involved. Only a board
  // that must ask Apps Script for historical weeks waits for the first
  // screen to finish loading.
  const delay = seasonBoardNeedsNetwork_() ? SEASON_BOARD_DELAY_MS : 0;

  state.seasonBoardTimer = window.setTimeout(() => {
    state.seasonBoardTimer = null;
    renderAllTimeTopStats_();
  }, delay);
}

function seasonBoardNeedsNetwork_() {
  const currentWeek = Math.max(1, Number(state.league && state.league.currentWeek || 1));
  const lastWeek = currentWeekHasPoints_() ? currentWeek : Math.max(1, currentWeek - 1);
  const poolCache = loadSeasonPoolCache_();

  for (let week = 1; week <= lastWeek; week += 1) {
    if (!seasonPoolFresh_(poolCache[String(week)], week, currentWeek)) return true;
  }

  return false;
}

function pooledStartersForWeek_(snapshots, week) {
  const pool = [];

  snapshots.forEach(snapshot => {
    const { team, roster } = snapshot;

    roster.forEach(player => {
      if (player.isStarter !== true) return;

      const points = getWeeklyPlayerPoints(player, week);
      const position = normalizeFantasyPosition(player.position || player.lineupSlot);
      const lineupSlot = normalizeTopPerformerSlot_(player.lineupSlot || player.slot);

      if (!position || points == null) return;

      pool.push({
        playerId: Number(player.playerId || player.id || 0),
        name: player.name || 'Unknown Player',
        position,
        lineupSlot,
        points,
        week,
        nflTeam: getPlayerNflTeam(player),
        fantasyTeamId: Number(team.id)
      });
    });
  });

  return pool;
}

async function renderAllTimeTopStats_() {
  const container = document.getElementById('overviewTopStats');
  if (!container) return;
  const requestToken = ++state.allTimeRequestToken;

  const currentWeek = Math.max(1, Number(state.league && state.league.currentWeek || 1));

  // A week that has not kicked off has no points to rank yet.
  const lastWeek = currentWeekHasPoints_() ? currentWeek : Math.max(1, currentWeek - 1);

  const poolCache = loadSeasonPoolCache_();
  const poolsByWeek = new Map();
  const weeksToLoad = [];
  const missingWeeks = [];

  for (let week = 1; week <= lastWeek; week += 1) {
    const entry = poolCache[String(week)];

    if (seasonPoolFresh_(entry, week, currentWeek)) {
      poolsByWeek.set(week, entry.pool);
    } else {
      weeksToLoad.push(week);
    }
  }

  const teamName = id => {
    const team = state.teamMap.get(Number(id));
    return team ? team.name : `Team ${id}`;
  };

  const paint = () => {
    const seasonPool = [];

    Array.from(poolsByWeek.keys()).sort((a, b) => a - b).forEach(week => {
      poolsByWeek.get(week).forEach(item => {
        seasonPool.push({ ...item, fantasyTeam: teamName(item.fantasyTeamId) });
      });
    });

    state.allTimeMissingWeeks = missingWeeks.slice().sort((a, b) => a - b);
    state.allTimePerformanceCache = seasonPool;

    container.classList.remove('skeleton-block');
    renderAllTimePerformerLeaderboard_(container, seasonPool);
  };

  if (poolsByWeek.size) {
    paint();
  } else {
    container.classList.add('skeleton-block');
    state.awardsRecordSpot = { mode: 'loading' };
    renderAwardsHero_();
    container.innerHTML = `
      <div class="performers-loading">
        <strong>Building ${Number(state.league?.season||R10C_BROWSER_SEASON)} season record board...</strong>
        <span>ALL · QB · RB · WR · TE · FLEX · K · D/ST</span>
      </div>
    `;
  }

  let nextIndex = 0;

  const worker = async () => {
    while (nextIndex < weeksToLoad.length) {
      const week = weeksToLoad[nextIndex];
      nextIndex += 1;

      try {
        const snapshots = await getWeekRosterSnapshots_(week);
        if (requestToken !== state.allTimeRequestToken) return;

        const pool = pooledStartersForWeek_(snapshots, week);
        poolsByWeek.set(week, pool);

        // Only finished weeks are stored. The live week is never cached.
        if (week < currentWeek) {
          poolCache[String(week)] = { savedAt: Date.now(), pool };
        }
      } catch (error) {
        if (requestToken !== state.allTimeRequestToken) return;
        missingWeeks.push(week);
      }

      if (requestToken !== state.allTimeRequestToken) return;
      paint();
    }
  };

  const workers = [];
  for (let n = 0; n < Math.min(SEASON_BOARD_CONCURRENCY, weeksToLoad.length); n += 1) {
    workers.push(worker());
  }

  await Promise.all(workers);

  if (requestToken !== state.allTimeRequestToken) return;

  saveSeasonPoolCache_(poolCache);

  if (!poolsByWeek.size) {
    container.classList.remove('skeleton-block');
    state.awardsRecordSpot = { mode: 'error', message: 'Season records are not available right now. Try again in a moment.' };
    renderAwardsHero_();
    container.innerHTML = `<div class="performers-empty"><strong>Unable to load season records.</strong><span>Weekly scoring data is temporarily unavailable. Please retry.</span><button type="button" class="performer-tab" data-retry-season>Retry</button></div>`;
    container.querySelector('[data-retry-season]').addEventListener('click', () => renderAllTimeTopStats_());
    return;
  }

  paint();
}

function renderAllTimePerformerLeaderboard_(container, playerPool, userAction) {
  const categories = awardsPositions_();
  const prevScroll = container.querySelector('.performer-tabs')?.scrollLeft || 0;
  let active = String(state.allTimePerformerPosition || 'ALL').toUpperCase();
  if (!categories.includes(active)) active = 'ALL';
  state.allTimePerformerPosition = active;

  updateAwardsRecordSpot_(playerPool);

  const leaders = topPerformerCandidates_(playerPool, active)
    .sort((a, b) => b.points - a.points || a.week - b.week || a.name.localeCompare(b.name))
    .slice(0, 5);
  const tabLabel = value => value === 'DST' ? 'D/ST' : value;
  const max = leaders.length ? Number(leaders[0].points) : 0;

  const missingWeeks = state.allTimeMissingWeeks || [];
  container.innerHTML = `
    ${missingWeeks.length ? `<div class="performers-empty compact" role="status"><strong>Showing available weekly records.</strong><span>Week ${missingWeeks.join(', ')} data is unavailable. Rankings may change when those weeks load.</span><button type="button" class="performer-tab" data-retry-season>Retry missing weeks</button></div>` : ''}
    <div class="performer-tabs" role="group" aria-label="Filter by position">
      ${categories.map(category => `<button class="performer-tab ${category === active ? 'is-active' : ''}" type="button" aria-pressed="${category === active ? 'true' : 'false'}" data-alltime-position="${category}">${tabLabel(category)}</button>`).join('')}
    </div>
    <div class="performer-leaderboard-head"><span>${active === 'ALL' ? 'Top 5 Single-Game Performances' : `Top 5 ${tabLabel(active)} Performances`}</span><small>${Number(state.league?.season||R10C_BROWSER_SEASON)} season · starters only</small></div>
    <div class="performer-leaderboard">
      ${leaders.length ? leaders.map((leader, index) => awardsRowHtml_(leader, index, max, { kind: 'season', badge: index === 0 ? 'Season Record' : '' })).join('') : `<div class="performers-empty compact"><strong>No qualifying records yet.</strong><span>Records appear after starter points are posted.</span></div>`}
    </div>`;

  const retry = container.querySelector('[data-retry-season]');
  if (retry) retry.addEventListener('click', () => renderAllTimeTopStats_());

  container.querySelectorAll('[data-alltime-position]').forEach(button => {
    button.addEventListener('click', () => {
      state.allTimePerformerPosition = String(button.dataset.alltimePosition || 'ALL').toUpperCase();
      renderAllTimePerformerLeaderboard_(container, playerPool, true);
    });
  });
  restoreChipStrip_(container, prevScroll, userAction);
}

function awardsLastRecordWeek_() {
  const currentWeek = Math.max(1, Number(state.league && state.league.currentWeek || 1));
  return currentWeekHasPoints_() ? currentWeek : Math.max(1, currentWeek - 1);
}

function setAwardsSection_(requested) {
  const allowed = ['players', 'honors', 'records', 'season'];
  const section = allowed.includes(requested) ? requested : 'players';
  state.awardsSection = section;
  document.querySelectorAll('[data-awards-section]').forEach(button => {
    const selected = button.dataset.awardsSection === section;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  document.querySelectorAll('[data-awards-panel]').forEach(panel => {
    panel.hidden = panel.dataset.awardsPanel !== section;
  });

  // Season Records are season-wide, so the week controls give way to a season note.
  const records = section === 'records' || section === 'season';
  const setHidden = (id, hidden) => { const el = document.getElementById(id); if (el) el.hidden = hidden; };
  setHidden('awardsWeekStrip', records);
  setHidden('awardsWeekStatus', records);
  setHidden('awardsSeasonNote', !records);
  setHidden('awardsSeasonChip', !records);
  const noteWeek = document.getElementById('awardsSeasonNoteWeek');
  if (noteWeek) noteWeek.textContent = `through Week ${awardsLastRecordWeek_()}`;

  if (records) {
    if (state.allTimePerformanceCache) updateAwardsRecordSpot_(state.allTimePerformanceCache);
    else if (!state.awardsRecordSpot) state.awardsRecordSpot = { mode: 'loading' };
  }
  renderAwardsHero_();
  if (section === "season") loadSeasonHonors_();
  else if (records) scheduleSeasonBoard_();
}

/* ---------- Weekly Awards V4 helpers ---------- */
function awardsPositions_() { return ['ALL', 'QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DST']; }

// ONE ordering drives the hero, the #1 row and the badge, so they can never disagree on a tie.
function sortAwardsPool_(pool) {
  return (Array.isArray(pool) ? pool : [])
    .filter(player => Number.isFinite(Number(player.points)))
    .slice()
    .sort((a, b) => Number(b.points) - Number(a.points) ||
      String(a.name).localeCompare(String(b.name)) ||
      Number(a.playerId || 0) - Number(b.playerId || 0));
}

// final = week is in the books; live = some starters have scored; pending = nobody has scored yet.
function awardsWeekPhase_(week, pool, data) {
  const hasPoints = pool.some(player => Number(player.points) > 0);
  const final = isWeekFinal_(week, data);
  if (!hasPoints) return final ? 'empty' : 'pending';
  return final ? 'final' : 'live';
}

function awardsPhaseLabel_(phase) {
  return { final: 'FINAL RESULTS', live: 'IN PROGRESS', pending: 'NOT STARTED', empty: 'NO DATA' }[phase] || 'CURRENT / UPCOMING';
}

// Re-rendering rebuilds the chip strip. Keep its scroll position, keep the chosen chip in view,
// and hand keyboard focus back to the chosen chip.
function restoreChipStrip_(container, previousScroll, refocus) {
  const strip = container.querySelector('.performer-tabs');
  if (!strip) return;
  strip.scrollLeft = previousScroll || 0;
  keepActiveInView_(strip, strip.querySelector('.is-active'));
  if (refocus) {
    const active = strip.querySelector('.is-active');
    if (active) active.focus({ preventScroll: true });
  }
}

function keepActiveInView_(strip, active) {
  if (!strip || !active) return;
  const s = strip.getBoundingClientRect();
  const a = active.getBoundingClientRect();
  if (a.left < s.left) strip.scrollLeft -= (s.left - a.left) + 8;
  else if (a.right > s.right) strip.scrollLeft += (a.right - s.right) + 8;
}

function friendlyAwardsError_(error, week) {
  console.warn('Weekly Awards load failed (Week ' + week + '):', error);
  return "ESPN results aren't available right now. Check your connection and try again.";
}

function awardsRetryButton_() {
  return '<button type="button" class="performer-tab" data-awards-retry>Try again</button>';
}

/* Custom line icons (consistent across Windows / iOS / Android, unlike emoji). */
function awardsIcon_(key) {
  const paths = {
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 6H5a1 1 0 0 0-1 1c0 2.2 1.6 4 4 4M16 6h3a1 1 0 0 1 1 1c0 2.2-1.6 4-4 4"/><path d="M12 13v4M8.5 20h7M10 17h4"/>',
    flame: '<path d="M12 3s5 3.5 5 9a5 5 0 0 1-10 0c0-2 1-3.4 2-4.4.2 1.4.9 2.2 1.8 2.4C10.2 8.2 10.5 5.4 12 3z"/>',
    watch: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M9.5 3h5M12 3v3M18.5 7l1.2-1.2"/>',
    board: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M8 10v4M12 9v6M16 11v3"/>'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[key] || paths.board}</svg>`;
}

function awardsLogoHtml_(team, sizeClass) {
  const name = team && team.name ? String(team.name) : '';
  const initials = name.split(/\s+/).filter(Boolean).map(word => word[0]).join('').slice(0, 2).toUpperCase() || '?';
  const icon = team ? getTeamIcon(team) : '';
  const img = icon
    ? `<img class="${teamIconClass(team)}" src="${escapeAttr(icon)}" alt="" loading="lazy" onload="this.parentNode.classList.add('has-img')" ${teamIconFallbackAttr(team)}>`
    : '';
  return `<span class="wa-logo ${sizeClass || ''}" aria-hidden="true"><b>${escapeHtml(initials)}</b>${img}</span>`;
}

function awardsPosTagHtml_(position) {
  const key = position === 'DST' ? 'DST' : String(position || '').toUpperCase();
  const label = key === 'DST' ? 'D/ST' : key;
  return `<span class="wa-pos wa-pos-${escapeAttr(key)}">${escapeHtml(label)}</span>`;
}

function awardsRowHtml_(player, index, max, ctx) {
  const team = state.teamMap.get(Number(player.fantasyTeamId));
  const teamName = player.fantasyTeam || (team && team.name) || '';
  const pct = max > 0 ? Math.max(0, Math.min(100, Number(player.points) / max * 100)) : 0;
  const gap = Number(max) - Number(player.points);
  const delta = index === 0
    ? ctx.deltaLead || 'PTS · LEADER'
    : gap < 0.005 ? 'TIED #1' : `−${gap.toFixed(2)}<span class="wa-vs1"> vs #1</span>`;
  const meta = ctx.kind === 'season'
    ? `${awardsPosTagHtml_(player.position)}<span class="ell">${escapeHtml(teamName)}</span><span class="dot">·</span><span class="fx">Week ${Number(player.week)}</span>`
    : `${awardsPosTagHtml_(player.position)}<span class="fx">${escapeHtml(player.nflTeam)}</span><span class="dot">·</span><span class="ell">${escapeHtml(teamName)}</span>`;
  return `
        <div class="performer-row ${index === 0 ? 'is-player-week' : ''}">
          <div class="performer-rank">#${index + 1}</div>
          ${awardsLogoHtml_(team, 'wa-logo-row')}
          <div class="performer-copy">
            <div class="performer-name-line"><strong>${escapeHtml(player.name)}</strong>${ctx.badge && index === 0 ? `<span class="player-week-badge">${escapeHtml(ctx.badge)}</span>` : ''}</div>
            <span class="performer-meta">${meta}</span>
          </div>
          <div class="performer-bar" aria-hidden="true"><i style="width:${pct.toFixed(1)}%"></i></div>
          <div class="performer-points"><strong>${number2(player.points)}</strong><small>${delta}</small></div>
        </div>`;
}

function awardsHonorHtml_(item) {
  const teams = Array.isArray(item.teams) ? item.teams : [];
  const teamHtml = teams.map(entry => `<span class="wa-honor-team">${awardsLogoHtml_(entry.team, 'wa-logo-honor')}<span>${escapeHtml(entry.name)}</span></span>`)
    .join('<span class="wa-honor-vs">VS</span>');
  return `
    <div class="pulse-item weekly-spotlight-item wa-honor">
      <div class="wa-honor-icon">${awardsIcon_(item.iconKey)}</div>
      <div class="weekly-spotlight-copy">
        <small>${escapeHtml(item.label)}</small>
        <strong class="wa-honor-teams">${teamHtml}</strong>
        <span>${escapeHtml(item.detail)}</span>
      </div>
    </div>`;
}

/* ---- hero: follows the active tab ---- */
function updateAwardsRecordSpot_(seasonPool) {
  const top = topPerformerCandidates_(seasonPool || [], 'ALL')
    .slice()
    .sort((a, b) => b.points - a.points || a.week - b.week || a.name.localeCompare(b.name))[0];
  state.awardsRecordSpot = top ? { mode: 'record', leader: top } : { mode: 'none' };
  renderAwardsHero_();
}

function renderAwardsHero_() {
  const box = document.getElementById('awardsPlayerSpotlight');
  if (!box) return;
  const records = state.awardsSection === 'records';
  const s = records
    ? (state.awardsRecordSpot || { mode: 'loading' })
    : (state.awardsSpot || { mode: 'loading', week: state.awardsWeek || 1 });
  const kicker = text => `<span class="wa-spotlight-kicker">${escapeHtml(text)}</span>`;
  const plain = (head, title, sub) => {
    box.className = 'wa-spotlight is-plain';
    box.innerHTML = `<div class="wa-spot-copy">${kicker(head)}<strong>${escapeHtml(title)}</strong>${sub ? `<span class="wa-spot-sub">${escapeHtml(sub)}</span>` : ''}</div>`;
  };

  if ((s.mode === 'player' || s.mode === 'record') && s.leader) {
    const p = s.leader;
    const team = state.teamMap.get(Number(p.fantasyTeamId));
    const teamName = p.fantasyTeam || (team && team.name) || '';
    const live = s.phase === 'live';
    const head = records ? '★ SEASON RECORD HOLDER'
      : live ? `★ LEADING WEEK ${s.week} · IN PROGRESS`
      : `★ PLAYER OF THE WEEK · WEEK ${s.week}`;
    const unit = records ? 'SINGLE-GAME RECORD' : live ? 'POINTS SO FAR' : 'FANTASY POINTS';
    const meta = records
      ? `${awardsPosTagHtml_(p.position)}<span>${escapeHtml(teamName)}</span><span class="dot">·</span><span>Week ${Number(p.week)}</span>`
      : `${awardsPosTagHtml_(p.position)}<span>${escapeHtml(p.nflTeam)}</span><span class="dot">·</span><span>${escapeHtml(teamName)}</span>`;
    box.className = 'wa-spotlight';
    box.innerHTML = `
      <span class="wa-spot-logo">${awardsLogoHtml_(team, 'wa-logo-hero')}</span>
      <div class="wa-spot-copy">${kicker(head)}<strong>${escapeHtml(p.name)}</strong><span class="wa-spot-meta">${meta}</span></div>
      <div class="wa-spotlight-points"><b>${number2(p.points)}</b><small>${unit}</small></div>`;
    return;
  }
  if (s.mode === 'pending') return plain(`★ WEEK ${s.week} · NOT STARTED`, 'Waiting for kickoff', "The week's top player appears once starters score points.");
  if (s.mode === 'empty') return plain(`★ WEEK ${s.week} · NO DATA`, 'No scoring recorded', 'ESPN returned no starter points for this week.');
  if (s.mode === 'error') return plain(records ? '★ SEASON RECORDS' : `★ WEEK ${s.week}`, 'Results unavailable', s.message || '');
  if (s.mode === 'none') return plain('★ SEASON RECORDS', 'No records yet', 'Records appear after starter points are posted.');
  if (records) return plain('★ SEASON RECORDS', 'Loading season records…', `Building the ${Number(state.league?.season||R10C_BROWSER_SEASON)} record book from every week played.`);
  return plain(`★ WEEK ${s.week || state.awardsWeek || 1}`, 'Loading weekly leader…', 'Waiting for ESPN starter data');
}

function renderAwardsWeekStrip_() {
  const pills = document.getElementById('awardsWeekPills');
  if (!pills) return;
  const maxWeek = Math.max(1, Number(state.league && state.league.currentWeek || 1));
  const latest = getLastCompletedWeek_();
  const selected = Number(state.awardsWeek || 1);
  pills.innerHTML = Array.from({ length: maxWeek }, (_, index) => {
    const week = index + 1;
    const upcoming = week > latest;
    return `<button type="button" class="wa-pill ${week === selected ? 'is-active' : ''} ${upcoming ? 'is-upcoming' : ''}" data-awards-week="${week}" aria-pressed="${week === selected ? 'true' : 'false'}" aria-label="Week ${week}${upcoming ? ' (not final)' : ''}">${week}</button>`;
  }).join('');
  keepActiveInView_(pills, pills.querySelector('.is-active'));
}

// Kept as a thin wrapper: stores the weekly spotlight state and repaints the hero.
function renderAwardsPlayerSpotlight_(week, playerPool, phase) {
  const leader = sortAwardsPool_(playerPool)[0];
  state.awardsSpot = (phase === 'pending' || phase === 'empty' || !leader)
    ? { mode: phase === 'pending' ? 'pending' : 'empty', week, phase }
    : { mode: 'player', week, phase, leader };
  renderAwardsHero_();
}

function renderAwardsLeaderboard_(container, week, pool, phase, userAction) {
  const prevScroll = container.querySelector('.performer-tabs')?.scrollLeft || 0;
  container.classList.remove('skeleton-block');

  if (phase === 'pending') {
    container.innerHTML = `<div class="performers-empty"><strong>Week ${week} hasn't started.</strong><span>Top performers appear once starters score points.</span></div>`;
    return;
  }
  if (phase === 'empty') {
    container.innerHTML = `<div class="performers-empty"><strong>No starter points for Week ${week}.</strong><span>ESPN returned no scoring for this week. Try again or pick another week.</span>${awardsRetryButton_()}</div>`;
    return;
  }

  const categories = awardsPositions_();
  let active = String(state.awardsPerformerPosition || 'ALL').toUpperCase();
  if (!categories.includes(active)) active = 'ALL';
  state.awardsPerformerPosition = active;

  const live = phase === 'live';
  const sorted = sortAwardsPool_(pool);
  const leader = sorted[0] || null;
  // In a live week a 0.00 means "has not played yet", not "scored zero".
  const eligible = live ? sorted.filter(player => Number(player.points) > 0) : sorted;
  const leaders = topPerformerCandidates_(eligible, active).slice(0, 5);
  const tabLabel = value => value === 'DST' ? 'D/ST' : value;
  const max = leaders.length ? Number(leaders[0].points) : 0;

  container.innerHTML = `
    <div class="performer-tabs" role="group" aria-label="Filter by position">
      ${categories.map(category => `<button class="performer-tab ${category === active ? 'is-active' : ''}" type="button" aria-pressed="${category === active ? 'true' : 'false'}" data-performer-position="${category}">${tabLabel(category)}</button>`).join('')}
    </div>
    <div class="performer-leaderboard-head">
      <span>${active === 'ALL' ? 'Top 5 Starters Overall' : `Top 5 ${tabLabel(active)}`}</span>
      <small>Week ${week} · ${live ? 'in progress · ' : ''}starters only</small>
    </div>
    <div class="performer-leaderboard">
      ${leaders.length ? leaders.map((player, index) => awardsRowHtml_(player, index, max, {
        kind: 'week',
        badge: player === leader ? (live ? 'Leading' : 'Player of Week') : ''
      })).join('') : `<div class="performers-empty compact"><strong>${live ? `No ${escapeHtml(tabLabel(active))} starters have scored yet.` : `No qualifying ${escapeHtml(tabLabel(active))} starters.`}</strong><span>Only players started in this category during Week ${week} are ranked.</span></div>`}
    </div>`;

  container.querySelectorAll('[data-performer-position]').forEach(button => {
    button.addEventListener('click', () => {
      state.awardsPerformerPosition = String(button.dataset.performerPosition || 'ALL').toUpperCase();
      renderAwardsLeaderboard_(container, week, pool, phase, true);
    });
  });
  restoreChipStrip_(container, prevScroll, userAction);
}

async function renderWeeklyAwards_(week) {
  const safeWeek = Math.max(1, Number(week || 1));
  state.awardsWeek = safeWeek;
  const requestToken = ++state.awardsRequestToken;
  const label = document.getElementById('awardsWeekLabel');
  if (label) label.textContent = String(safeWeek);
  const weekStatus = document.getElementById('awardsWeekStatus');
  if (weekStatus) weekStatus.textContent = safeWeek <= getLastCompletedWeek_() ? 'FINAL RESULTS' : 'CURRENT / UPCOMING';
  renderAwardsWeekStrip_();
  state.awardsSpot = { mode: 'loading', week: safeWeek };
  renderAwardsHero_();

  const performerContainer = document.getElementById('awardsTopStats');
  if (performerContainer) {
    performerContainer.classList.add('skeleton-block');
    performerContainer.innerHTML = `<div class="performers-loading"><strong>Loading Week ${safeWeek} leaders...</strong><span>Top 5 starters by position</span></div>`;
  }

  const pulse = document.getElementById('awardsLeaguePulse');
  if (pulse) pulse.innerHTML = `<div class="performers-loading">Loading Week ${safeWeek} team performance...</div>`;
  try {
    const data = await getWeekPerformance_(safeWeek);
    if (requestToken !== state.awardsRequestToken) return;
    const snapshots = performanceSnapshots_(data);
    renderLeaguePulse(data.matchups, safeWeek, 'awardsLeaguePulse', { awards: true });

    const pool = [];
    snapshots.forEach(snapshot => {
      const { team, roster } = snapshot;
      roster.forEach(player => {
        if (player.isStarter !== true) return;
        const points = getWeeklyPlayerPoints(player, safeWeek);
        const position = normalizeFantasyPosition(player.position || player.lineupSlot);
        const lineupSlot = normalizeTopPerformerSlot_(player.lineupSlot || player.slot);
        if (!position || points == null) return;
        pool.push({ playerId:Number(player.playerId || player.id || 0), name:player.name || 'Unknown Player', position, lineupSlot, points, nflTeam:getPlayerNflTeam(player), fantasyTeam:team.name, fantasyTeamId:Number(team.id) });
      });
    });

    const phase = awardsWeekPhase_(safeWeek, pool, data);
    if (weekStatus) weekStatus.textContent = awardsPhaseLabel_(phase);
    renderAwardsPlayerSpotlight_(safeWeek, pool, phase);
    if (performerContainer) renderAwardsLeaderboard_(performerContainer, safeWeek, pool, phase, false);
  } catch (error) {
    if (requestToken !== state.awardsRequestToken) return;
    const message = friendlyAwardsError_(error, safeWeek);
    if (weekStatus) weekStatus.textContent = 'UNAVAILABLE';
    state.awardsSpot = { mode: 'error', week: safeWeek, message };
    renderAwardsHero_();
    if (pulse) pulse.innerHTML = `<div class="performers-empty"><strong>Team honors unavailable.</strong><span>${escapeHtml(message)}</span>${awardsRetryButton_()}</div>`;
    if (performerContainer) {
      performerContainer.classList.remove('skeleton-block');
      performerContainer.innerHTML = `<div class="performers-empty"><strong>Unable to load Week ${safeWeek} awards.</strong><span>${escapeHtml(message)}</span>${awardsRetryButton_()}</div>`;
    }
  }
}

async function changeAwardsWeek_(delta) {
  const max = Math.max(1, Number(state.league && state.league.currentWeek || 1));
  const next = Math.min(max, Math.max(1, Number(state.awardsWeek || 1) + Number(delta || 0)));
  if (next === Number(state.awardsWeek || 1)) return;
  await renderWeeklyAwards_(next);
}

function renderOverviewTopStats(week = state.selectedWeek) {
  const container = document.getElementById('overviewTopStats');
  const weekLabel = document.getElementById('performersWeekLabel');

  if (!container) return;
  if (weekLabel) weekLabel.textContent = `Week ${week}`;

  container.classList.add('skeleton-block');
  container.innerHTML = `
    <div class="performers-loading">
      <strong>Loading weekly player leaders...</strong>
      <span>ALL · QB · RB · WR · TE · FLEX · K · D/ST</span>
    </div>
  `;

  loadTopPerformers(Number(week));
}

async function getWeekPerformance_(week) {
  const key = Number(week);
  if (!Number.isInteger(key) || key < 1) throw new Error('Invalid awards week');
  const cached = state.weekPerformanceCache.get(key);
  if (cached && (cached.pending || cached.expiresAt > Date.now())) return cached.promise;
  const record = { pending: true, expiresAt: 0, promise: null };
  record.promise = api_('performance', { week: key }).then(data => {
    if (!data || data.ok === false || Number(data.scoringPeriodId) !== key ||
        data.source !== 'weekly-boxscore-v10' || !Array.isArray(data.teams) ||
        !Array.isArray(data.matchups)) {
      throw new Error('Weekly data is unavailable or outdated. Deploy the v10 API and retry.');
    }
    if (!data.complete || !data.teams.length) {
      throw new Error('ESPN has not returned all weekly starting lineups yet. Please retry shortly.');
    }
    record.pending = false;
    // Expire even historical results so ESPN stat corrections can be picked up.
    record.expiresAt = Date.now() + 30000;
    return data;
  }).catch(error => {
    if (state.weekPerformanceCache.get(key) === record) state.weekPerformanceCache.delete(key);
    throw error;
  });
  state.weekPerformanceCache.set(key, record);
  return record.promise;
}

function performanceSnapshots_(data) {
  const teamById = new Map((state.teams || []).map(team => [Number(team.id), team]));
  return data.teams.map(result => ({
    team: teamById.get(Number(result.teamId)) || { id: Number(result.teamId), name: 'Team ' + result.teamId },
    data: result,
    roster: Array.isArray(result.roster) ? result.roster : []
  }));
}

async function getWeekRosterSnapshots_(week) {
  return performanceSnapshots_(await getWeekPerformance_(week));
}

async function loadTopPerformers(week) {
  const container = document.getElementById('overviewTopStats');
  if (!container) return;

  const requestToken = ++state.performerRequestToken;

  try {
    if (!state.playerPerformanceCache.has(week)) {
      const rosterSnapshots = await getWeekRosterSnapshots_(week);
      const playerPool = [];

      rosterSnapshots.forEach(snapshot => {
        const { team, roster } = snapshot;

        roster.forEach(player => {
          // Weekly Top Performers is a STARTER leaderboard. Bench and IR
          // performances do not qualify for Player of the Week.
          if (player.isStarter !== true) return;

          const points = getWeeklyPlayerPoints(player, week);
          const position = normalizeFantasyPosition(player.position || player.lineupSlot);
          const lineupSlot = normalizeTopPerformerSlot_(player.lineupSlot || player.slot);

          if (!position || points == null) return;

          playerPool.push({
            playerId: Number(player.playerId || player.id || 0),
            name: player.name || 'Unknown Player',
            position,
            lineupSlot,
            points,
            nflTeam: getPlayerNflTeam(player),
            fantasyTeam: team.name,
            fantasyTeamId: Number(team.id)
          });
        });
      });

      state.playerPerformanceCache.set(week, playerPool);
    }

    if (requestToken !== state.performerRequestToken || Number(state.selectedWeek) !== Number(week)) return;

    const playerPool = state.playerPerformanceCache.get(week) || [];
    container.classList.remove('skeleton-block');

    if (!playerPool.length) {
      container.innerHTML = `
        <div class="performers-empty">
          <strong>Player scoring is waiting on the API.</strong>
          <span>The leaderboard will populate when ESPN returns weekly starter points.</span>
        </div>
      `;
      return;
    }

    renderTopPerformerLeaderboard_(container, week, playerPool);
  } catch (error) {
    if (requestToken !== state.performerRequestToken) return;

    container.classList.remove('skeleton-block');
    container.innerHTML = `
      <div class="performers-empty">
        <strong>Unable to load player leaders.</strong>
        <span>${escapeHtml(error.message || String(error))}</span>
      </div>
    `;
  }
}

function normalizeTopPerformerSlot_(value) {
  const raw = String(value || '').trim().toUpperCase().replace(/\s+/g, '');
  if (['FLEX', 'RB/WR/TE', 'WR/RB/TE', 'OP'].includes(raw)) return 'FLEX';
  if (['D/ST', 'DST', 'DEF'].includes(raw)) return 'DST';
  return raw;
}

function topPerformerCandidates_(playerPool, category) {
  if (category === 'ALL') return playerPool.slice();
  if (category === 'FLEX') return playerPool.filter(player => player.lineupSlot === 'FLEX');
  return playerPool.filter(player => player.position === category);
}

function renderTopPerformerLeaderboard_(container, week, playerPool) {
  const categories = ['ALL', 'QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'DST'];
  let active = String(state.topPerformerPosition || 'ALL').toUpperCase();
  if (!categories.includes(active)) active = 'ALL';
  state.topPerformerPosition = active;

  const overallLeader = playerPool.slice().sort((a, b) => b.points - a.points)[0] || null;
  const leaders = topPerformerCandidates_(playerPool, active)
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
    .slice(0, 5);

  const tabLabel = value => value === 'DST' ? 'D/ST' : value;

  container.innerHTML = `
    <div class="performer-tabs" role="tablist" aria-label="Top performer position">
      ${categories.map(category => `
        <button
          class="performer-tab ${category === active ? 'is-active' : ''}"
          type="button"
          role="tab"
          aria-selected="${category === active ? 'true' : 'false'}"
          data-performer-position="${category}"
        >${tabLabel(category)}</button>
      `).join('')}
    </div>

    <div class="performer-leaderboard-head">
      <span>${active === 'ALL' ? 'Top 5 Starters Overall' : `Top 5 ${tabLabel(active)}`}</span>
      <small>Week ${week} · starters only</small>
    </div>

    <div class="performer-leaderboard">
      ${leaders.length ? leaders.map((leader, index) => {
        const isPlayerOfWeek = overallLeader &&
          leader.name === overallLeader.name &&
          Number(leader.points) === Number(overallLeader.points);

        return `
          <div class="performer-row ${isPlayerOfWeek ? 'is-player-week' : ''}">
            <div class="performer-rank">#${index + 1}</div>
            <div class="performer-copy">
              <div class="performer-name-line">
                <strong>${escapeHtml(leader.name)}</strong>
                ${isPlayerOfWeek ? '<span class="player-week-badge">Player of Week</span>' : ''}
              </div>
              <span>${escapeHtml(leader.position === 'DST' ? 'D/ST' : leader.position)} · ${escapeHtml(leader.nflTeam)} · ${escapeHtml(leader.fantasyTeam)}</span>
            </div>
            <div class="performer-points">
              <strong>${number2(leader.points)}</strong>
              <small>PTS</small>
            </div>
          </div>
        `;
      }).join('') : `
        <div class="performers-empty compact">
          <strong>No qualifying ${escapeHtml(tabLabel(active))} starters.</strong>
          <span>Only players started in this category during Week ${week} are ranked.</span>
        </div>
      `}
    </div>
  `;

  container.querySelectorAll('[data-performer-position]').forEach(button => {
    button.addEventListener('click', () => {
      state.topPerformerPosition = String(button.dataset.performerPosition || 'ALL').toUpperCase();
      renderTopPerformerLeaderboard_(container, week, playerPool);
    });
  });
}

function getWeeklyPlayerPoints(player, week) {
  if (!player || typeof player !== 'object') return null;
  if (player.scoringPeriodId != null && Number(player.scoringPeriodId) !== Number(week)) return null;

  const directCandidates = [
    player.weekPoints,
    player.weeklyPoints,
    player.fantasyPoints,
    player.points,
    player.appliedStatTotal,
    player.score,
    player.actualPoints,
    player.scoringPeriodPoints
  ];

  for (const value of directCandidates) {
    const parsed = parseFiniteNumber(value);
    if (parsed != null) return parsed;
  }

  const weekKeys = [String(week), `week${week}`, `W${week}`];
  const containers = [
    player.pointsByWeek,
    player.weeklyScores,
    player.scoringPeriods,
    player.statsByWeek
  ];

  for (const source of containers) {
    if (!source || typeof source !== 'object') continue;

    for (const key of weekKeys) {
      const entry = source[key];
      if (entry == null) continue;

      if (typeof entry === 'number' || typeof entry === 'string') {
        const parsed = parseFiniteNumber(entry);
        if (parsed != null) return parsed;
      }

      if (typeof entry === 'object') {
        for (const nested of [
          entry.points,
          entry.fantasyPoints,
          entry.appliedStatTotal,
          entry.score
        ]) {
          const parsed = parseFiniteNumber(nested);
          if (parsed != null) return parsed;
        }
      }
    }
  }

  return null;
}

function parseFiniteNumber(value) {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeFantasyPosition(value) {
  const raw = String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');

  if (raw === 'D/ST' || raw === 'DEF' || raw === 'DST') return 'DST';
  if (raw === 'QB') return 'QB';
  if (raw === 'RB' || raw === 'HB' || raw === 'FB') return 'RB';
  if (raw === 'WR') return 'WR';
  if (raw === 'TE') return 'TE';
  if (raw === 'K' || raw === 'PK') return 'K';
  return '';
}

function getPlayerNflTeam(player) {
  const value =
    player.proTeamAbbrev ||
    player.proTeam ||
    player.nflTeam ||
    player.nflTeamAbbrev ||
    player.teamAbbrev ||
    player.team ||
    '';

  return String(value || 'NFL');
}

function renderFeaturedMatchup(matchups, week) {
  const container = document.getElementById('featuredMatchup');

  if (!matchups.length) {
    container.innerHTML = '<div class="error-panel">No matchup data is available for this week yet.</div>';
    return;
  }

  const featured = chooseFeaturedMatchup(matchups, week);
  const home = state.teamMap.get(Number(featured.homeTeamId));
  const away = state.teamMap.get(Number(featured.awayTeamId));
  const story = getMatchupStory(featured, week);

  document.getElementById('featuredStoryTitle').textContent =
    story.featured ? story.title : 'Game of the Week';

  document.getElementById('featuredStorySubtitle').textContent =
    story.featured ? story.eyebrow : story.tag;

  document.getElementById('featuredStoryReason').innerHTML = `
    <span>Why it matters</span>
    <p>${escapeHtml(story.reason)}</p>
  `;

  container.innerHTML = `
    ${featuredTeamMarkup(home, featured.homeScore, 'left', effectiveMatchupStatus_(featured))}
    <div class="vs-mark">VS</div>
    ${featuredTeamMarkup(away, featured.awayScore, 'right', effectiveMatchupStatus_(featured))}
  `;

  container.dataset.matchupKey = battleMatchupKey_(featured, week);
  container.dataset.gameStatus = effectiveMatchupStatus_(featured) || 'SCHEDULED';
}

function chooseFeaturedMatchup(matchups, week) {
  if (!Array.isArray(matchups) || !matchups.length) {
    return null;
  }

  // Manual storyline always wins. This preserves special events such as
  // Week 1's championship rematch.
  const explicit = matchups.find(match =>
    getMatchupStory(match, week).featured
  );

  if (explicit) {
    console.log('[MatchOfWeek] Manual featured matchup selected', {
      week,
      homeTeamId: explicit.homeTeamId,
      awayTeamId: explicit.awayTeamId
    });

    return explicit;
  }

  /*
   * WEEK 2+ SMART MATCH OF THE WEEK
   *
   * Rank each matchup by how meaningful / entertaining it is:
   * - high-ranked teams
   * - close records
   * - same-conference implications
   * - playoff-position importance
   * - high-scoring teams
   * - close live/final score
   * - defending champion presence (bonus only, never automatic)
   */
  const ranked = matchups
    .map(match => ({
      match,
      ...scoreMatchOfWeek_(match, week)
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;

      // Stable deterministic tiebreakers.
      if (b.combinedPoints !== a.combinedPoints) {
        return b.combinedPoints - a.combinedPoints;
      }

      return Number(a.match.matchupId || 0) -
        Number(b.match.matchupId || 0);
    });

  const winner = ranked[0];

  console.log('[MatchOfWeek] Auto featured matchup selected', {
    week,
    score: winner.score,
    reasons: winner.reasons,
    homeTeamId: winner.match.homeTeamId,
    awayTeamId: winner.match.awayTeamId,
    candidates: ranked.map(item => ({
      homeTeamId: item.match.homeTeamId,
      awayTeamId: item.match.awayTeamId,
      score: item.score,
      reasons: item.reasons
    }))
  });

  return winner.match;
}

function scoreMatchOfWeek_(match, week) {
  const home = state.teamMap.get(Number(match.homeTeamId));
  const away = state.teamMap.get(Number(match.awayTeamId));

  const homeStanding = getStandingForTeam_(match.homeTeamId);
  const awayStanding = getStandingForTeam_(match.awayTeamId);

  let score = 0;
  const reasons = [];

  const homeRank = safeRank_(homeStanding);
  const awayRank = safeRank_(awayStanding);

  const homeWins = Number(
    homeStanding && homeStanding.wins != null
      ? homeStanding.wins
      : home && home.wins || 0
  );

  const awayWins = Number(
    awayStanding && awayStanding.wins != null
      ? awayStanding.wins
      : away && away.wins || 0
  );

  const homeLosses = Number(
    homeStanding && homeStanding.losses != null
      ? homeStanding.losses
      : home && home.losses || 0
  );

  const awayLosses = Number(
    awayStanding && awayStanding.losses != null
      ? awayStanding.losses
      : away && away.losses || 0
  );

  const homePF = Number(
    homeStanding && homeStanding.pointsFor != null
      ? homeStanding.pointsFor
      : home && home.pointsFor || 0
  );

  const awayPF = Number(
    awayStanding && awayStanding.pointsFor != null
      ? awayStanding.pointsFor
      : away && away.pointsFor || 0
  );

  const sameConference =
    home &&
    away &&
    Number.isFinite(Number(home.divisionId)) &&
    Number(home.divisionId) === Number(away.divisionId);

  // 1) Top-team showdown.
  if (homeRank <= 4 && awayRank <= 4) {
    score += 34;
    reasons.push('Top 4 showdown');
  } else if (homeRank <= 6 && awayRank <= 6) {
    score += 22;
    reasons.push('Top-half matchup');
  } else if (homeRank <= 4 || awayRank <= 4) {
    score += 12;
    reasons.push('Top contender involved');
  }

  // 2) Close records create stronger stakes.
  const winDiff = Math.abs(homeWins - awayWins);
  const lossDiff = Math.abs(homeLosses - awayLosses);

  if (winDiff === 0 && lossDiff === 0) {
    score += 18;
    reasons.push('Identical records');
  } else if (winDiff <= 1 && lossDiff <= 1) {
    score += 12;
    reasons.push('Closely matched records');
  }

  // 3) Conference / division implications.
  if (sameConference) {
    score += 14;
    reasons.push('Conference race');
  }

  // 4) Playoff-position significance.
  const playoffSpots = Number(
    state.league && state.league.playoffTeams || 0
  );

  if (playoffSpots > 0) {
    const homeNearCut =
      homeRank <= playoffSpots + 2;
    const awayNearCut =
      awayRank <= playoffSpots + 2;

    if (homeNearCut && awayNearCut) {
      score += 18;
      reasons.push('Playoff-position battle');
    }
  }

  // 5) Reward strong offenses.
  const combinedPF = homePF + awayPF;

  if (combinedPF > 0) {
    const leaguePf = state.standings
      .map(row => Number(row.pointsFor || 0))
      .filter(value => value > 0);

    const avgPF = leaguePf.length
      ? leaguePf.reduce((sum, value) => sum + value, 0) / leaguePf.length
      : 0;

    if (avgPF > 0 && homePF >= avgPF && awayPF >= avgPF) {
      score += 14;
      reasons.push('Two high-scoring teams');
    } else if (avgPF > 0 && (homePF >= avgPF || awayPF >= avgPF)) {
      score += 7;
      reasons.push('High-scoring contender');
    }
  }

  // 6) During/after games, close contests and scoring explosions matter.
  const homeScore = Number(match.homeScore || 0);
  const awayScore = Number(match.awayScore || 0);
  const combinedPoints = homeScore + awayScore;
  const scoreDiff = Math.abs(homeScore - awayScore);

  if (combinedPoints > 0) {
    if (scoreDiff <= 5) {
      score += 20;
      reasons.push('Nail-biter');
    } else if (scoreDiff <= 12) {
      score += 10;
      reasons.push('Close game');
    }

    if (combinedPoints >= 250) {
      score += 14;
      reasons.push('High-scoring battle');
    } else if (combinedPoints >= 200) {
      score += 8;
      reasons.push('Strong scoring matchup');
    }
  }

  // 7) Defending champion gets a meaningful bonus, but never an automatic win.
  const championInvolved =
    Boolean(home && home.defendingChampion) ||
    Boolean(away && away.defendingChampion);

  if (championInvolved) {
    score += 7;
    reasons.push('Defending champion');
  }

  // 8) Later weeks should naturally prioritize meaningful contenders.
  if (Number(week) >= 8) {
    if (homeRank <= 8 && awayRank <= 8) {
      score += 10;
      reasons.push('Late-season playoff implications');
    }
  }

  if (Number(week) >= 12) {
    if (homeRank <= 6 && awayRank <= 6) {
      score += 12;
      reasons.push('Late-season contender showdown');
    }
  }

  return {
    score,
    reasons,
    combinedPoints
  };
}

function getStandingForTeam_(teamId) {
  return (state.standings || []).find(row =>
    Number(row.teamId) === Number(teamId)
  ) || null;
}

function safeRank_(standing) {
  const rank = Number(
    standing && standing.overallRank
  );

  return Number.isFinite(rank) && rank > 0
    ? rank
    : 999;
}

function featuredTeamMarkup(team, score, side, status) {
  if (!team) return '<div class="featured-team"><h3>Unknown Team</h3></div>';

  return `
    <div class="featured-team featured-team-${side}">
      <img class="featured-mascot ${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="${escapeAttr(team.name)} mascot" ${teamIconFallbackAttr(team)}>
      <h3>${escapeHtml(team.name)}</h3>
      <p>${escapeHtml(ownerText(team))}</p>
      <div class="featured-score">${overviewScoreLabel_(score, status)}</div>
    </div>
  `;
}

function renderLeaguePulse(matchups = state.currentMatchups, week = state.selectedWeek, containerId = 'leaguePulse', opts = {}) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const games = Array.isArray(matchups) ? matchups : [];
  const scoredGames = games.filter(match =>
    Number(match.homeScore || 0) > 0 ||
    Number(match.awayScore || 0) > 0
  );

  const weekIsComplete = opts.awards ? isWeekFinal_(week, { matchups: games }) : Number(state.league.latestScoringPeriod || 0) >= Number(week);
  const hasMeaningfulScores = scoredGames.length > 0;

  container.classList.remove('skeleton-block');

  if (!hasMeaningfulScores) {
    const scheduledCount = games.length;
    container.innerHTML = `
      <div class="weekly-spotlight-waiting">
        <div class="spotlight-wait-icon">${opts.awards ? awardsIcon_('board') : '🏈'}</div>
        <div>
          <strong>Week ${escapeHtml(String(week))} spotlight is waiting for kickoff.</strong>
          <span>${escapeHtml(String(scheduledCount))} matchups are scheduled. High score, biggest win, closest battle and the week's shootout will appear here as points come in.</span>
        </div>
      </div>
    `;
    return;
  }

  const teamScores = [];

  scoredGames.forEach(match => {
    const home = state.teamMap.get(Number(match.homeTeamId));
    const away = state.teamMap.get(Number(match.awayTeamId));

    if (home) {
      teamScores.push({
        team: home,
        score: Number(match.homeScore || 0),
        opponent: away,
        opponentScore: Number(match.awayScore || 0)
      });
    }

    if (away) {
      teamScores.push({
        team: away,
        score: Number(match.awayScore || 0),
        opponent: home,
        opponentScore: Number(match.homeScore || 0)
      });
    }
  });

  const highScore = teamScores.slice().sort((a, b) => b.score - a.score)[0];

  const decidedGames = scoredGames.filter(match =>
    Number(match.homeScore || 0) !== Number(match.awayScore || 0)
  );

  const biggestWinMatch = decidedGames.slice().sort((a, b) => {
    const marginA = Math.abs(Number(a.homeScore || 0) - Number(a.awayScore || 0));
    const marginB = Math.abs(Number(b.homeScore || 0) - Number(b.awayScore || 0));
    return marginB - marginA;
  })[0];

  const closestMatch = decidedGames.slice().sort((a, b) => {
    const marginA = Math.abs(Number(a.homeScore || 0) - Number(a.awayScore || 0));
    const marginB = Math.abs(Number(b.homeScore || 0) - Number(b.awayScore || 0));
    return marginA - marginB;
  })[0];

  const shootoutMatch = scoredGames.slice().sort((a, b) =>
    (Number(b.homeScore || 0) + Number(b.awayScore || 0)) -
    (Number(a.homeScore || 0) + Number(a.awayScore || 0))
  )[0];

  const items = [];

  if (highScore) {
    items.push({
      icon: '🏆', iconKey: 'trophy', teams: [{ team: highScore.team, name: highScore.team.name }],
      label: weekIsComplete ? 'Team of the Week' : 'High Score Right Now',
      title: highScore.team.name,
      detail: `${number2(highScore.score)} points${highScore.opponent ? ` vs ${highScore.opponent.name}` : ''}.`
    });
  }

  if (biggestWinMatch) {
    const homeScore = Number(biggestWinMatch.homeScore || 0);
    const awayScore = Number(biggestWinMatch.awayScore || 0);
    const winnerId = homeScore > awayScore ? biggestWinMatch.homeTeamId : biggestWinMatch.awayTeamId;
    const winner = state.teamMap.get(Number(winnerId));
    const margin = Math.abs(homeScore - awayScore);

    items.push({
      icon: '🔥', iconKey: 'flame', teams: [{ team: winner, name: winner ? winner.name : 'Weekly leader' }],
      label: 'Biggest Win',
      title: winner ? winner.name : 'Weekly leader',
      detail: `${number2(margin)}-point margin.`
    });
  }

  if (closestMatch) {
    const home = state.teamMap.get(Number(closestMatch.homeTeamId));
    const away = state.teamMap.get(Number(closestMatch.awayTeamId));
    const margin = Math.abs(Number(closestMatch.homeScore || 0) - Number(closestMatch.awayScore || 0));

    items.push({
      icon: '⚡', iconKey: 'watch', teams: [{ team: home, name: home ? home.name : 'Home' }, { team: away, name: away ? away.name : 'Away' }],
      label: 'Closest Battle',
      title: `${home ? home.name : 'Home'} vs ${away ? away.name : 'Away'}`,
      detail: `${number2(margin)} points separate them.`
    });
  }

  if (shootoutMatch) {
    const home = state.teamMap.get(Number(shootoutMatch.homeTeamId));
    const away = state.teamMap.get(Number(shootoutMatch.awayTeamId));
    const total = Number(shootoutMatch.homeScore || 0) + Number(shootoutMatch.awayScore || 0);

    items.push({
      icon: '💥', iconKey: 'board', teams: [{ team: home, name: home ? home.name : 'Home' }, { team: away, name: away ? away.name : 'Away' }],
      label: 'Weekly Shootout',
      title: `${home ? home.name : 'Home'} vs ${away ? away.name : 'Away'}`,
      detail: `${number2(total)} combined points.`
    });
  }

  if (opts.awards) {
    container.innerHTML = items.slice(0, 4).map(awardsHonorHtml_).join('');
    return;
  }

  container.innerHTML = items.slice(0, 4).map(item => `
    <div class="pulse-item weekly-spotlight-item">
      <div class="weekly-spotlight-icon">${item.icon}</div>
      <div class="weekly-spotlight-copy">
        <small>${escapeHtml(item.label)}</small>
        <strong>${escapeHtml(item.title)}</strong>
        <span>${escapeHtml(item.detail)}</span>
      </div>
    </div>
  `).join('');
}



function renderGradesWeekTabs_() {
  const container = document.getElementById('gradesWeekTabs');
  if (!container) return;

  const currentWeek = Math.max(1, Number(state.league && state.league.currentWeek || 1));
  const selected = Math.min(currentWeek, Math.max(1, Number(state.gradesWeek || currentWeek)));
  state.gradesWeek = selected;

  container.innerHTML = Array.from({ length: currentWeek }, (_, index) => {
    const week = index + 1;
    return `<button type="button" class="grades-week-tab ${week === selected ? 'is-active' : ''}" data-grades-week="${week}" aria-pressed="${week === selected ? 'true' : 'false'}">Week ${week}</button>`;
  }).join('');
}

async function changeGradesWeek_(week, force = false) {
  const currentWeek = Math.max(1, Number(state.league && state.league.currentWeek || 1));
  const targetWeek = Math.min(currentWeek, Math.max(1, Number(week || currentWeek)));
  if (!force && targetWeek === Number(state.gradesWeek || 0)) return;

  state.gradesWeek = targetWeek;
  state.gradesReports = [];
  const summary = document.getElementById('gradesSummary');
  const detail = document.getElementById('gradesDetail');
  if (summary) summary.innerHTML = '';
  if (detail) detail.innerHTML = '';
  renderGradesWeekTabs_();

  const label = document.getElementById('teamGradesWeekLabel');
  if (label) label.textContent = `Week ${targetWeek}`;

  const container = document.getElementById('weeklyTeamGrades');
  if (container) {
    container.classList.add('skeleton-block');
    container.innerHTML = `<div class="team-grades-loading"><strong>Loading Week ${targetWeek} grades...</strong><span>Retrieving the saved matchup and starter results.</span></div>`;
  }

  try {
    const matchups = await getWeekMatchups(targetWeek);
    if (Number(state.gradesWeek) !== targetWeek) return;
    await renderWeeklyTeamGrades(matchups, targetWeek);
  } catch (error) {
    if (Number(state.gradesWeek) !== targetWeek || !container) return;
    container.classList.remove('skeleton-block');
    container.innerHTML = `<div class="team-grades-loading is-error"><strong>Unable to load Week ${targetWeek} grades.</strong><span>${escapeHtml(error.message || String(error))}</span></div>`;
  }
}

async function renderWeeklyTeamGrades(matchups = state.currentMatchups, week = state.selectedWeek) {
  const container = document.getElementById('weeklyTeamGrades');
  const weekLabel = document.getElementById('teamGradesWeekLabel');
  if (!container) return;

  const requestToken = ++state.teamGradeRequestToken;
  const safeWeek = Number(week || 1);
  state.gradesWeek = safeWeek;
  renderGradesWeekTabs_();
  if (weekLabel) weekLabel.textContent = `Week ${safeWeek}`;

  container.classList.add('skeleton-block');
  container.innerHTML = `
    <div class="team-grades-loading">
      <strong>Building Week ${escapeHtml(String(safeWeek))} report cards...</strong>
      <span>Score vs projection · league rank · matchup result · lineup efficiency</span>
    </div>
  `;

  try {
    const rosterSnapshots = await getWeekRosterSnapshots_(safeWeek);
    if (requestToken !== state.teamGradeRequestToken || Number(state.gradesWeek) !== safeWeek) return;

    const rosterByTeam = new Map(
      rosterSnapshots.map(snapshot => [Number(snapshot.team.id), snapshot])
    );

    const games = Array.isArray(matchups) ? matchups : [];
    const allScores = [];

    games.forEach(match => {
      allScores.push({ teamId: Number(match.homeTeamId), score: Number(match.homeScore || 0) });
      allScores.push({ teamId: Number(match.awayTeamId), score: Number(match.awayScore || 0) });
    });

    const rankedScores = allScores
      .slice()
      .sort((a, b) => b.score - a.score || a.teamId - b.teamId);

    const weeklyRank = new Map();
    rankedScores.forEach((row, index) => weeklyRank.set(row.teamId, index + 1));

    const reports = [];
    let completeCount = 0;

    games.forEach(match => {
      const homeId = Number(match.homeTeamId);
      const awayId = Number(match.awayTeamId);
      const homeSnapshot = rosterByTeam.get(homeId);
      const awaySnapshot = rosterByTeam.get(awayId);
      const starterSummary = homeSnapshot && awaySnapshot
        ? battleStarterStatusSummary_(homeSnapshot.roster, awaySnapshot.roster)
        : { complete: String(match.status || '').toUpperCase() === 'COMPLETED' };

      const isComplete = String(match.status || '').toUpperCase() === 'FINAL' && !(Number(match.homeScore) === 0 && Number(match.awayScore) === 0) && match.homeScore != null && match.awayScore != null;
      if (isComplete) completeCount += 1;

      reports.push(buildTeamGradeReport_(match, 'home', homeSnapshot, awaySnapshot, isComplete, weeklyRank, allScores.length));
      reports.push(buildTeamGradeReport_(match, 'away', awaySnapshot, homeSnapshot, isComplete, weeklyRank, allScores.length));
    });

    const weekComplete = games.length > 0 && completeCount === games.length;

    reports.sort((a, b) => {
      if (a.pending !== b.pending) return a.pending ? 1 : -1;
      if (!a.pending && !b.pending && b.gradeScore !== a.gradeScore) return b.gradeScore - a.gradeScore;
      return a.rank - b.rank;
    });

    state.gradesReports = reports;
    state.gradesWeekComplete = weekComplete;
    if (!reports.some(report => report.teamId === Number(state.gradesSelectedTeamId))) {
      const myId = typeof getMyTeamId_ === 'function' ? Number(getMyTeamId_() || 0) : 0;
      state.gradesSelectedTeamId = reports.some(report => report.teamId === myId)
        ? myId : (reports.find(report => !report.pending) || reports[0] || {}).teamId;
    }
    container.classList.remove('skeleton-block');
    renderGradesPresentation_();
  } catch (error) {
    if (requestToken !== state.teamGradeRequestToken) return;
    container.classList.remove('skeleton-block');
    container.innerHTML = `
      <div class="team-grades-loading is-error">
        <strong>Unable to build weekly grades.</strong>
        <span>${escapeHtml(error.message || String(error))}</span>
      </div>
    `;
  }
}

function buildTeamGradeReport_(match, side, snapshot, opponentSnapshot, isComplete, weeklyRank, teamCount) {
  const isHome = side === 'home';
  const teamId = Number(isHome ? match.homeTeamId : match.awayTeamId);
  const opponentId = Number(isHome ? match.awayTeamId : match.homeTeamId);
  const team = state.teamMap.get(teamId) || (snapshot && snapshot.team) || null;
  const opponent = state.teamMap.get(opponentId) || (opponentSnapshot && opponentSnapshot.team) || null;
  const score = Number(isHome ? match.homeScore || 0 : match.awayScore || 0);
  const opponentScore = Number(isHome ? match.awayScore || 0 : match.homeScore || 0);
  const rank = Number(weeklyRank.get(teamId) || teamCount || 12);
  const roster = snapshot && Array.isArray(snapshot.roster) ? snapshot.roster : [];
  const lineup = normalizeBattleLineup_(roster);
  const starters = lineup.starters.filter(Boolean);
  const projection = rosterProjectionTotal_(starters);
  const optimal = calculateOptimalLineupScore_(roster);
  const efficiency = optimal > 0 ? Math.min(100, (score / optimal) * 100) : 100;
  const ratio = projection > 0 ? score / projection : 1;
  const margin = Math.abs(score - opponentScore);
  const result = score > opponentScore ? 'W' : score < opponentScore ? 'L' : 'T';

  if (!isComplete) {
    return {
      pending: true,
      teamId,
      team,
      opponent,
      score,
      projection,
      ratio,
      rank,
      result,
      margin,
      efficiency,
      grade: '—',
      gradeScore: -1,
      reason: 'Matchup still in progress or waiting for kickoff.'
    };
  }

  const projectionComponent = clampGrade_(75 + ((ratio - 1) * 125), 0, 100);
  const rankComponent = teamCount > 1
    ? clampGrade_(100 - (((rank - 1) / (teamCount - 1)) * 100), 0, 100)
    : 100;

  let resultComponent = 62;
  if (result === 'W') resultComponent = clampGrade_(78 + (margin * 0.55), 78, 100);
  if (result === 'L') resultComponent = clampGrade_(62 - (margin * 0.30), 45, 62);

  const efficiencyComponent = clampGrade_(efficiency, 0, 100);
  const gradeScore =
    (projectionComponent * 0.45) +
    (rankComponent * 0.30) +
    (resultComponent * 0.15) +
    (efficiencyComponent * 0.10);

  const grade = gradeLetter_(gradeScore);
  const reason = buildGradeReason_({
    score,
    projection,
    ratio,
    rank,
    result,
    margin,
    efficiency,
    opponent
  });

  return {
    pending: false,
    teamId,
    team,
    opponent,
    score,
    projection,
    ratio,
    rank,
    result,
    margin,
    efficiency,
    grade,
    gradeScore,
    reason,
    components: {
      projection: projectionComponent * 0.45,
      rank: rankComponent * 0.30,
      result: resultComponent * 0.15,
      efficiency: efficiencyComponent * 0.10
    }
  };
}

function calculateOptimalLineupScore_(roster) {
  const players = (Array.isArray(roster) ? roster : [])
    .filter(player => !isBattleIrPlayer_(player))
    .map(player => ({
      player,
      position: normalizeFantasyPosition(player.position || player.lineupSlot),
      points: battlePlayerActualPoints_(player) || 0
    }));

  const pickTop = (position, count) => players
    .filter(item => item.position === position)
    .sort((a, b) => b.points - a.points)
    .slice(0, count);

  const selected = [];
  const fixedGroups = [
    ['QB', 1], ['RB', 2], ['WR', 2], ['TE', 1], ['K', 1], ['DST', 1]
  ];

  fixedGroups.forEach(([position, count]) => {
    pickTop(position, count).forEach(item => selected.push(item));
  });

  const selectedPlayers = new Set(selected.map(item => item.player));
  const flex = players
    .filter(item => ['RB', 'WR', 'TE'].includes(item.position) && !selectedPlayers.has(item.player))
    .sort((a, b) => b.points - a.points)
    .slice(0, 2);

  selected.push(...flex);
  return selected.reduce((sum, item) => sum + Number(item.points || 0), 0);
}

function clampGrade_(value, min, max) {
  return Math.min(max, Math.max(min, Number(value || 0)));
}

function gradeLetter_(score) {
  const value = Number(score || 0);
  if (value >= 95) return 'A+';
  if (value >= 90) return 'A';
  if (value >= 87) return 'A-';
  if (value >= 84) return 'B+';
  if (value >= 80) return 'B';
  if (value >= 76) return 'B-';
  if (value >= 72) return 'C+';
  if (value >= 68) return 'C';
  if (value >= 64) return 'C-';
  if (value >= 60) return 'D+';
  if (value >= 55) return 'D';
  if (value >= 50) return 'D-';
  return 'F';
}

function buildGradeReason_(report) {
  const pieces = [];
  const pct = (report.ratio - 1) * 100;

  if (pct >= 20) pieces.push(`Crushed projection by ${Math.abs(pct).toFixed(0)}%`);
  else if (pct >= 5) pieces.push(`Beat projection by ${Math.abs(pct).toFixed(0)}%`);
  else if (pct <= -20) pieces.push(`Finished ${Math.abs(pct).toFixed(0)}% below projection`);
  else if (pct <= -5) pieces.push(`Missed projection by ${Math.abs(pct).toFixed(0)}%`);
  else pieces.push('Finished close to projection');

  if (report.rank <= 3) pieces.push(`#${report.rank} scoring team`);
  else if (report.rank >= 10) pieces.push(`#${report.rank} in weekly scoring`);

  if (report.result === 'W') pieces.push(`won by ${number2(report.margin)}`);
  if (report.result === 'L') pieces.push(`lost by ${number2(report.margin)}`);

  if (report.efficiency >= 95) pieces.push('excellent lineup efficiency');
  else if (report.efficiency < 80) pieces.push('left meaningful points on the bench');

  return pieces.slice(0, 3).join(' · ') + '.';
}

function teamGradeCard_(report, weekComplete) {
  const team = report.team;
  const icon = team ? getTeamIcon(team) : '';
  const projectionDelta = report.projection > 0 ? ((report.score / report.projection) - 1) * 100 : 0;
  const resultText = report.result === 'W'
    ? `WIN +${number2(report.margin)}`
    : report.result === 'L'
      ? `LOSS -${number2(report.margin)}`
      : 'TIE';

  return `
    <article class="team-grade-card ${report.pending ? 'is-pending' : `grade-${String(report.grade).replace('+', 'plus').replace('-', 'minus')}`}" data-team-grade="${escapeAttr(String(report.teamId))}">
      <div class="team-grade-top">
        <div class="team-grade-team">
          ${team ? `<img class="${teamIconClass(team)}" src="${escapeAttr(icon)}" alt="" ${teamIconFallbackAttr(team)}>` : ''}
          <div>
            <strong>${escapeHtml(team ? team.name : 'Unknown Team')}</strong>
            <span>${escapeHtml(team ? ownerText(team) : '')}</span>
          </div>
        </div>
        <div class="team-grade-letter">${escapeHtml(report.grade)}</div>
      </div>

      <div class="team-grade-metrics">
        <div><small>SCORE</small><strong>${number2(report.score)}</strong></div>
        <div><small>VS PROJ</small><strong class="${projectionDelta >= 0 ? 'is-positive' : 'is-negative'}">${report.projection > 0 ? `${projectionDelta >= 0 ? '+' : ''}${projectionDelta.toFixed(0)}%` : '—'}</strong></div>
        <div><small>RESULT</small><strong>${report.pending ? 'PENDING' : resultText}</strong></div>
        <div><small>${weekComplete ? 'WEEK RANK' : 'CURRENT RANK'}</small><strong>#${escapeHtml(String(report.rank))}</strong></div>
      </div>

      <div class="team-grade-efficiency">
        <div><span>Lineup efficiency</span><strong>${report.pending ? '—' : `${report.efficiency.toFixed(0)}%`}</strong></div>
        <div class="team-grade-bar"><i style="width:${report.pending ? 0 : Math.min(100, report.efficiency).toFixed(0)}%"></i></div>
      </div>

      <p class="team-grade-reason">${escapeHtml(report.reason)}</p>
    </article>
  `;
}


/* GRADES COMMAND CENTER V1 — presentation only; grade math remains in buildTeamGradeReport_. */
function gradeBand_(report) {
  return report.pending ? 'PENDING' : String(report.grade || 'F').charAt(0);
}
function gradeTeamName_(report) {
  return report.team ? report.team.name : 'Unknown Team';
}
function gradeTeamLogo_(report) {
  return report.team ? `<img src="${escapeAttr(getTeamIcon(report.team))}" alt="" ${teamIconFallbackAttr(report.team)}>` : '';
}
function gradeTeamRow_(report, mode) {
  const selected = Number(state.gradesSelectedTeamId) === Number(report.teamId);
  const delta = report.projection > 0 ? (report.ratio - 1) * 100 : null;
  const result = report.pending ? 'PENDING' : report.result === 'W' ? `WIN +${number2(report.margin)}` : report.result === 'L' ? `LOSS −${number2(report.margin)}` : 'TIE';
  return `<button type="button" class="zg-team-row ${selected ? 'is-selected' : ''}" data-grade-team="${escapeAttr(String(report.teamId))}" aria-pressed="${selected}" aria-label="Show grade breakdown for ${escapeAttr(gradeTeamName_(report))}">
    ${gradeTeamLogo_(report)}
    <span class="zg-team-info"><strong>${escapeHtml(gradeTeamName_(report))}</strong><small>${report.pending ? 'Awaiting final results' : `${number2(report.score)} pts · ${delta === null ? 'No projection' : `${delta >= 0 ? '+' : ''}${delta.toFixed(0)}% vs projection`}`}</small></span>
    ${mode === 'list' ? `<span class="zg-team-result">${escapeHtml(result)}</span>` : ''}
    <span class="zg-team-grade">${escapeHtml(report.grade)}<small>${report.pending ? '' : report.gradeScore.toFixed(1)}</small></span>
  </button>`;
}
function gradeSummaryHtml_(reports) {
  const graded = reports.filter(report => !report.pending && Number.isFinite(report.gradeScore));
  const bands = ['A', 'B', 'C', 'D', 'F'];
  const average = graded.length ? graded.reduce((sum, report) => sum + report.gradeScore, 0) / graded.length : null;
  return `<div class="zg-band-stats">${bands.map(band => {
    const count = graded.filter(report => gradeBand_(report) === band).length;
    return `<div class="zg-stat zg-band-${band}"><span class="zg-letter">${band}</span><strong>${count}</strong><small>${count === 1 ? 'team' : 'teams'}</small></div>`;
  }).join('')}</div><div class="zg-average"><span>LEAGUE AVERAGE</span><strong>${average === null ? '—' : escapeHtml(gradeLetter_(average))}</strong><b>${average === null ? 'Pending' : average.toFixed(1) + ' / 100'}</b><small>Mean grade score · ${graded.length} graded</small></div>`;
}
function gradeDetailHtml_(report) {
  if (!report) return '';
  if (report.pending) return `<div class="zg-detail-pending">${gradeTeamLogo_(report)}<div><strong>${escapeHtml(gradeTeamName_(report))}</strong><p>Grade pending until this matchup finishes. No provisional score is presented as final.</p></div></div>`;
  const components = report.components || {};
  const metrics = [
    ['Beat projection', 45, components.projection, `${report.projection > 0 ? ((report.ratio - 1) * 100).toFixed(0) + '% vs projection' : 'Projection unavailable'}`],
    ['Scoring rank', 30, components.rank, `#${report.rank} in weekly scoring`],
    ['Matchup result', 15, components.result, `${report.result === 'W' ? 'Win' : report.result === 'L' ? 'Loss' : 'Tie'} · ${number2(report.margin)}-point margin`],
    ['Lineup efficiency', 10, components.efficiency, `${report.efficiency.toFixed(0)}% lineup efficiency`]
  ];
  return `<div class="zg-detail-title"><span>GRADE BREAKDOWN · WEEK ${escapeHtml(String(state.gradesWeek))}</span><strong>WHY THIS GRADE?</strong></div><div class="zg-detail-grid">
    <div class="zg-detail-team">${gradeTeamLogo_(report)}<div><strong>${escapeHtml(gradeTeamName_(report))}</strong><small>${escapeHtml(report.grade)} · ${report.gradeScore.toFixed(1)} / 100</small></div><span class="zg-detail-letter">${escapeHtml(report.grade)}</span></div>
    <div class="zg-detail-metrics">${metrics.map(([label,max,value,context]) => `<div class="zg-detail-metric"><div><strong>${label}</strong><small>${escapeHtml(context)}</small></div><div class="zg-meter" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${Math.max(0,Number(value || 0)).toFixed(1)}"><i style="width:${Math.min(100,Math.max(0,Number(value || 0)) / max * 100).toFixed(1)}%"></i></div><b>${Number(value || 0).toFixed(1)} <small>/ ${max}</small></b></div>`).join('')}</div>
    <div class="zg-detail-reason"><strong>PERFORMANCE NOTES</strong><p>${escapeHtml(report.reason)}</p><p>Final score: ${number2(report.score)} · Projection: ${report.projection > 0 ? number2(report.projection) : 'Unavailable'} · Week rank: #${report.rank}</p><small>Scores and lineup data: ESPN via the Zenni API. Grade formula: Zenni League.</small></div>
  </div>`;
}
function renderGradesPresentation_() {
  const reports = Array.isArray(state.gradesReports) ? state.gradesReports : [];
  const container = document.getElementById('weeklyTeamGrades');
  const summary = document.getElementById('gradesSummary');
  const detail = document.getElementById('gradesDetail');
  if (!container) return;
  const mode = ['board','list','cards'].includes(state.gradesViewMode) ? state.gradesViewMode : 'board';
  document.querySelectorAll('[data-grade-mode]').forEach(button => {
    const active = button.dataset.gradeMode === mode;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  if (summary) summary.innerHTML = gradeSummaryHtml_(reports);
  const note = `<div class="zg-status ${state.gradesWeekComplete ? 'is-final' : 'is-pending'}">${state.gradesWeekComplete ? '✓ FINAL · WEEK ' + state.gradesWeek + ' · LOCKED' : '● WEEK ' + state.gradesWeek + ' · IN PROGRESS / PENDING'}</div>`;
  const bands = ['A','B','C','D','F'];
  const mobileBoard = window.matchMedia('(max-width: 760px)').matches;
  if (mode === 'board') {
    container.innerHTML = note + `<div class="zg-board">${bands.map((band,index) => {
      const members = reports.filter(report => gradeBand_(report) === band);
      return `<details class="zg-lane zg-lane-${band}" ${!mobileBoard || index === 0 || members.some(report => Number(report.teamId) === Number(state.gradesSelectedTeamId)) ? 'open' : ''}>
        <summary><span class="zg-lane-letter">${band}</span><span class="zg-lane-title">${band === 'A' ? 'Excellent' : band === 'B' ? 'Strong' : band === 'C' ? 'Solid' : band === 'D' ? 'Below average' : 'Tough week'}</span><span class="zg-lane-count">${members.length} ${members.length === 1 ? 'team' : 'teams'}</span></summary>
        <div class="zg-lane-rows">${members.length ? members.map(report => gradeTeamRow_(report,'board')).join('') : '<p class="zg-empty">No teams in this grade.</p>'}</div>
      </details>`;
    }).join('')}</div>` + (reports.some(report => report.pending) ? `<div class="zg-pending-list"><strong>AWAITING FINAL RESULTS</strong>${reports.filter(report => report.pending).map(report => gradeTeamRow_(report,'list')).join('')}</div>` : '');
  } else if (mode === 'list') {
    container.innerHTML = note + `<div class="zg-list">${reports.map(report => gradeTeamRow_(report,'list')).join('')}</div>`;
  } else {
    container.innerHTML = note + `<div class="team-grades-grid">${reports.map(report => teamGradeCard_(report, state.gradesWeekComplete)).join('')}</div>`;
  }
  const selected = reports.find(report => Number(report.teamId) === Number(state.gradesSelectedTeamId));
  if (detail) detail.innerHTML = gradeDetailHtml_(selected);
}

async function changeWeek(delta) {
  const min = 1;
  const max = Math.max(Number(state.league.regularSeasonWeeks || 14), Number(state.league.currentWeek || 1), ...p4Periods_());
  const next = Math.min(max, Math.max(min, state.selectedWeek + delta));

  if (next === state.selectedWeek) return;

  const audit = FantasyPerf.start('changeWeek', {
    fromWeek: state.selectedWeek,
    toWeek: next
  });

  setWeekLoading(next);

  try {
    const matchups = await getWeekMatchups(next);
    renderWeek(matchups, next);

    audit.end({
      success: true,
      matchups: matchups.length,
      cacheHit: state.weekCache.has(Number(next))
    });
  } catch (error) {
    renderWeekError(error, next);
    audit.fail(error, { success: false });
  }
}

async function getWeekMatchups(week) {
  const targetWeek = Number(week);
  const currentWeek = Number(state.league && state.league.currentWeek || state.selectedWeek || 1);

  if (targetWeek < currentWeek && state.weekCache.has(targetWeek) && state.weekCache.get(targetWeek).length && state.weekCache.get(targetWeek).every(m=>m.status==='FINAL')) {
    return state.weekCache.get(targetWeek);
  }

  const data = await api_('matchups', { week: targetWeek });
  const matchups = Array.isArray(data.matchups) ? data.matchups : [];
  state.weekCache.set(targetWeek, matchups);

  if (targetWeek === currentWeek) {
    state.currentMatchups = matchups;
  }

  return matchups;
}

function refreshCurrentWeekMatchups_(render = true) {
  if(p6Perf_.leagueBusy)return p6Perf_.leagueBusy.then(()=>refreshCurrentWeekMatchups_(render));
  if(p6Perf_.scoreBusy)return p6Perf_.scoreBusy;
  p6Perf_.scoreBusy=p6RefreshScoresImpl_(render).finally(()=>{p6Perf_.scoreBusy=null;p6RefreshDiagnostics_();});
  return p6Perf_.scoreBusy;
}
async function p6RefreshScoresImpl_(render = true) {
  const currentWeek = Number(state.league && state.league.currentWeek || state.selectedWeek || 1);

  try {
    const data = await api_('matchups', { week: currentWeek });
    const matchups = Array.isArray(data.matchups) ? data.matchups : [];
    if(Number(state.league?.currentWeek)!==currentWeek)return state.currentMatchups||[];
    if(!matchups.length||Number(data.week)!==currentWeek)throw Error('Current matchup response is empty or for another week');
    const skip=p6CanSkipScoreRender_(state.currentMatchups,matchups,state.matchupsResolved,state.scoresStale,state.activeView);
    state.lastScoreRefreshAt = Date.now();
    state.lastSyncAt = Date.now();

    if (matchups.length) {
      state.currentMatchups = matchups;
      updateOverviewWeekStatus_();
      state.matchupsResolved = true;
      state.weekCache.set(currentWeek, matchups);
      saveMatchupsBrowserCache_(currentWeek, matchups);

      state.scoresStale = false;
      if (!state.leagueDegraded) setApiStatus(true, 'ESPN Connected');
      else renderApiFreshness_();

      if (render && Number(state.selectedWeek) === currentWeek) {
        if(skip){p6Perf_.skipped++;syncRecapState_();}else renderWeek(matchups,currentWeek);
      }
    }

    return matchups;
  } catch (error) {
    console.warn('Current-week score refresh failed:', error);

    // Keep showing the last known scores, but say so.
    state.scoresStale = true;
    setApiStatus(false, 'Scores delayed · retrying');

    return state.currentMatchups || [];
  }
}

function setWeekLoading(week) {
  battleParkCast_();
  syncWeekLabels(week);
  document.getElementById('overviewMatchups').innerHTML = '<div class="skeleton-block"></div>';
  document.getElementById('battleGrid').innerHTML = '<div class="skeleton-block"></div>';
  document.getElementById('battleFeatured').innerHTML = '<div class="arena-loading skeleton-block"></div>';
}

function renderWeekError(error, week) {
  battleParkCast_();
  const message = escapeHtml(error.message || String(error));
  document.getElementById('overviewMatchups').innerHTML = `<div class="error-panel">${message}</div>`;
  document.getElementById('battleGrid').innerHTML = `<div class="error-panel">${message}</div>`;
  document.getElementById('battleFeatured').innerHTML = `<div class="error-panel">${message}</div>`;
  syncWeekLabels(week);
}

// Overview display only. Scheduled scores remain untouched in ESPN state.
// Code.gs marks a current-week matchup LIVE or FINAL only when ALL of its starters' NFL games agree.
// After Thursday night (some games final, the rest not started) it stays "SCHEDULED" even though real points
// are on the board, which used to hide those scores on the Overview. Points on the board = in progress.
function effectiveMatchupStatus_(match) {
  const raw = String(match && match.status || '').toUpperCase();
  const notStarted = raw === '' || raw === 'SCHEDULED' || raw === 'PRE' || raw === 'UPCOMING' || raw === 'NOT_STARTED';
  const hasPoints = Number(match && match.homeScore || 0) > 0 || Number(match && match.awayScore || 0) > 0;
  return notStarted && hasPoints ? 'IN_PROGRESS' : raw;
}

function matchupStatusLabel_(match) {
  return effectiveMatchupStatus_(match) === 'IN_PROGRESS' ? 'In progress' : ((match && match.status) || 'Scheduled');
}

function overviewScoreLabel_(score, status) {
  const normalized = String(status || '').toUpperCase();
  if (normalized === 'PENDING' || normalized === 'SCHEDULED' || normalized === 'PRE' || normalized === 'UPCOMING' || normalized === 'NOT_STARTED') {
    return '—';
  }
  return number2(score);
}

function renderOverviewMatchups(matchups, week) {
  const grid = document.getElementById('overviewMatchups');

  if (!grid) return;

  if (!matchups.length) {
    grid.innerHTML = '<div class="error-panel">No matchups returned for this week.</div>';
    return;
  }

  grid.innerHTML = matchups.map(match => {
    const home = state.teamMap.get(Number(match.homeTeamId));
    const away = state.teamMap.get(Number(match.awayTeamId));
    const story = getMatchupStory(match, week);
    const featured = story.featured ? 'is-highlight' : '';

    return `
      <article
        class="overview-matchup-card ${featured}"
        data-matchup-key="${escapeAttr(battleMatchupKey_(match, week))}"
        role="button"
        tabindex="0"
        aria-label="Open FantasyCast for ${escapeAttr(home ? home.name : 'Home')} versus ${escapeAttr(away ? away.name : 'Away')}"
      >
        <div class="overview-matchup-teams">
          ${overviewMatchupTeamMarkup(home, match.homeScore, 'home', effectiveMatchupStatus_(match))}
          <div class="overview-versus">VS</div>
          ${overviewMatchupTeamMarkup(away, match.awayScore, 'away', effectiveMatchupStatus_(match))}
        </div>
        <div class="overview-matchup-footer">
          <span>${escapeHtml(story.tag)}</span>
          <span>${escapeHtml(matchupStatusLabel_(match))}</span>
        </div>
      </article>
    `;
  }).join('');

  bindOverviewFantasyCastCards_(grid);
}

function overviewMatchupTeamMarkup(team, score, side, status) {
  return `
    <div class="overview-matchup-team overview-matchup-${side}">
      <img class="matchup-mascot ${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="" ${teamIconFallbackAttr(team)}>
      <div class="overview-team-text">
        <div class="matchup-team-name">${escapeHtml(team ? team.name : 'Unknown Team')}</div>
        <div class="matchup-owner">${escapeHtml(team ? ownerText(team) : '')}</div>
      </div>
      <div class="matchup-score">${overviewScoreLabel_(score, status)}</div>
    </div>
  `;
}

function matchupRowMarkup(team, score) {
  return `
    <div class="matchup-row">
      <img class="matchup-mascot ${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="" ${teamIconFallbackAttr(team)}>
      <div>
        <div class="matchup-team-name">${escapeHtml(team ? team.name : 'Unknown Team')}</div>
        <div class="matchup-owner">${escapeHtml(team ? ownerText(team) : '')}</div>
      </div>
      <div class="matchup-score">${number2(score)}</div>
    </div>
  `;
}

function renderBattleCenter(matchups, week) {
  p4Observe_(matchups, week);
  if(Number(week)===p5Periods_(state.league).at(-1)&&matchups.some(m=>p4Tier_(m)==='championship'&&p4Winner_(m))) p5MaybeSync_();
  const featuredContainer = document.getElementById('battleFeatured');
  const grid = document.getElementById('battleGrid');

  // The FantasyCast panel can be parked inside the grid on phones. Every
  // grid rewrite below would destroy it, so it always goes home first.
  battleParkCast_();

  document.getElementById('battleCount').textContent =
    `${matchups.length} ${matchups.length === 1 ? 'battle' : 'battles'}`;

  if (!matchups.length) {
    featuredContainer.innerHTML = '<div class="error-panel">No battle card is available for this week.</div>';
    grid.innerHTML = '';
    const cast = document.getElementById('battleFantasyCast');
    if (cast) cast.innerHTML = '';
    updateBattleHero_(matchups, week);
    return;
  }

  const championship = p4IsPost_(week) ? matchups.filter(m=>p4Tier_(m)==="championship") : [];
  const featured = chooseFeaturedMatchup(championship.length ? championship : matchups, week);
  const validKeys = new Set(matchups.map(match => battleMatchupKey_(match, week)));
  const featuredKey = battleMatchupKey_(featured, week);

  // New week or stale selection: start with Match of the Week open.
  let selectionReset = false;
  if (!state.battleCastSelectedKey || !validKeys.has(state.battleCastSelectedKey)) {
    // Followers land on their own matchup; everyone else on Match of the Week.
    state.battleCastSelectedKey = myMatchupKeyIn_(matchups, week) || featuredKey;
    state.battleCastOpen = true;
    selectionReset = true;
  }

  // The list shows every matchup, Match of the Week first.
  const ordered = [featured].concat(matchups.filter(match => match !== featured));
  const featuredStory = p4Story_(featured, week) || getMatchupStory(featured, week);

  // A score poll calls this every 1-5 minutes with the same teams and only new
  // numbers. Rebuilding the DOM for that destroys the stage, kills the fight
  // loop mid-swing and replays the entrance. When nothing structural changed,
  // patch scores, tags, win chance and status text in place instead.
  const featuredSig = battleStructureHash_([
    week,
    featuredKey,
    battleMatchupSignature_(featured, featuredStory)
  ]);

  const gridSig = battleStructureHash_([
    week,
    ordered.map(match => [
      battleMatchupKey_(match, match.week || state.selectedWeek),
      match.week || state.selectedWeek,
      battleMatchupSignature_(match, null)
    ])
  ]);

  updateBattleHero_(matchups, week);
  battleEnsureCastPlacement_();

  if (!selectionReset &&
      battleCanPatchInPlace_(featuredContainer, grid, featuredSig, gridSig, ordered.length)) {
    battleSyncAll_(featuredContainer, grid, matchups, featuredKey, week);
    updateBattleCastSelectionUi_();
    battleScheduleBoardLoad_();
    return;
  }

  featuredContainer.innerHTML = battleFeaturedMarkup(featured, featuredStory, week);

  const featuredStage = featuredContainer.querySelector('.motw-stage');
  if (featuredStage) {
    featuredStage.dataset.matchupKey = featuredKey;
    featuredStage.dataset.battleSig = featuredSig;
  }

  grid.innerHTML = ordered.map(match => battleRowMarkup_(match)).join('');

  grid.querySelectorAll('.bc-row').forEach(row => {
    row.dataset.battleSig = gridSig;
  });

  battleSyncAll_(featuredContainer, grid, matchups, featuredKey, week);
  bindBattleFantasyCastCards_(featuredContainer, grid);
  updateBattleCastSelectionUi_();

  requestAnimationFrame(() => {
    animateBattleEntrance();

    if (state.activeView === 'battle') {
      window.setTimeout(() => {
        startBattleFightLoop_();

        if (state.battleCastOpen) {
          loadBattleFantasyCast_();
        } else {
          hideBattleFantasyCast_(false);
        }
      }, 850);
    }
  });

  battleScheduleBoardLoad_();
}

// ---------------------------------------------------------------------------
// Battle Center in-place refresh
// What the Battle markup depends on, apart from scores and status text, is
// fingerprinted so a score poll can patch numbers instead of rebuilding the DOM.
// ---------------------------------------------------------------------------
function battleStructureHash_(value) {
  const text = JSON.stringify(value);
  let hash = 5381;

  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  }

  return `${text.length.toString(36)}-${(hash >>> 0).toString(36)}`;
}

function battleTeamSignature_(team) {
  if (!team) return null;

  return [
    Number(team.id),
    String(team.name || ''),
    ownerText(team),
    battleTeamRecord_(team),
    getTeamIcon(team),
    Boolean(team.defendingChampion),
    Boolean(team.logo)
  ];
}

function battleStorySignature_(story) {
  if (!story) return null;
  return [story.eyebrow, story.title, story.reason, story.tag];
}

function battleMatchupSignature_(match, story) {
  return [
    Number(match.homeTeamId || 0),
    Number(match.awayTeamId || 0),
    battleTeamSignature_(state.teamMap.get(Number(match.homeTeamId))),
    battleTeamSignature_(state.teamMap.get(Number(match.awayTeamId))),
    battleStorySignature_(story)
  ];
}

// True only when the stage and every row in the DOM were built from the same
// structure. A skeleton, an error panel, a new week or a changed team all fail
// this check and fall through to the normal full rebuild.
function battleCanPatchInPlace_(featuredContainer, grid, featuredSig, gridSig, rowCount) {
  const stage = featuredContainer.querySelector('.motw-stage');
  if (!stage || stage.dataset.battleSig !== featuredSig) return false;

  const rows = grid.querySelectorAll('.bc-row');
  if (rows.length !== rowCount) return false;

  return Array.from(rows).every(row => row.dataset.battleSig === gridSig);
}

// Writes a score into an element and cancels any score roll still running on it.
function battleSetScore_(root, selector, value) {
  const element = root && root.querySelector(selector);
  if (!element) return;

  element._rollToken = (element._rollToken || 0) + 1;
  setScoreText_(element, value);
}

function battleLeaderSide_(match) {
  const home = Number(match.homeScore || 0);
  const away = Number(match.awayScore || 0);
  return home > away ? 'home' : away > home ? 'away' : '';
}

function battleMatchStatusText_(match) {
  const status = effectiveMatchupStatus_(match);
  if (status === 'PENDING' || (p4IsPost_(match.week) && status === 'FINAL' && !p4Final_(match))) return 'PENDING VERIFICATION';
  if (status === 'FINAL') return 'FINAL';
  if (status === 'LIVE' || status === 'IN_PROGRESS') return 'IN PROGRESS';
  return 'SCHEDULED';
}

// Everything that changes with live data and nothing that changes the structure:
// scores, trailing dim, tags, win chance, players left and status text.
function battleSyncAll_(featuredContainer, grid, matchups, featuredKey, week) {
  const list = Array.isArray(matchups) ? matchups : [];
  const byKey = new Map(list.map(match => [battleMatchupKey_(match, match.week || state.selectedWeek), match]));

  const stage = featuredContainer && featuredContainer.querySelector('.motw-stage');
  const featured = list.find(match => battleMatchupKey_(match, week) === featuredKey);
  if (stage && featured) { battleSyncSpotlight_(stage, featured); p4Decorate_(stage,featured,week); }

  const tags = battleRowTags_(list, week, featuredKey);

  grid.querySelectorAll('.bc-row').forEach(row => {
    const match = byKey.get(row.dataset.matchupKey);
    if (!match) return;
    battleSyncRow_(row, match, tags.get(row.dataset.matchupKey) || []); p4Decorate_(row,match,week);
  });
}

function battleSyncSpotlight_(stage, match) {
  const leader = battleLeaderSide_(match);

  battleSetScore_(stage, '.battle-fighter-left .fighter-score', match.homeScore);
  battleSetScore_(stage, '.battle-fighter-right .fighter-score', match.awayScore);

  const homeScore = stage.querySelector('.battle-fighter-left .fighter-score');
  const awayScore = stage.querySelector('.battle-fighter-right .fighter-score');
  if (homeScore) homeScore.classList.toggle('is-trailing', leader === 'away');
  if (awayScore) awayScore.classList.toggle('is-trailing', leader === 'home');

  const weekLabel = stage.querySelector('[data-motw-week]');
  if (weekLabel) {
    weekLabel.textContent = `WEEK ${match.week || state.selectedWeek} · ${battleMatchStatusText_(match)}`;
  }

  const box = stage.querySelector('[data-motw-chance]');
  if (!box) return;

  const insight = effectiveMatchupStatus_(match) === 'FINAL' ? null : battleBoardInsight_(match);

  if (!insight) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }

  const homeTeam = state.teamMap.get(Number(match.homeTeamId));
  const awayTeam = state.teamMap.get(Number(match.awayTeamId));

  box.hidden = false;
  box.innerHTML = `
    <div class="row">
      <span><b>${insight.chance.home}%</b> ${escapeHtml(battleShortName_(homeTeam))}</span>
      <span>estimated win chance</span>
      <span><b>${insight.chance.away}%</b> ${escapeHtml(battleShortName_(awayTeam))}</span>
    </div>
    <div class="bc-wb"><i class="a" style="width:${insight.chance.home}%"></i><i class="b" style="width:${insight.chance.away}%"></i></div>
  `;
}

function battleSyncRow_(row, match, tags) {
  const homeTeam = state.teamMap.get(Number(match.homeTeamId));
  const awayTeam = state.teamMap.get(Number(match.awayTeamId));
  const leader = battleLeaderSide_(match);

  battleSetScore_(row, '.bc-tl-home .sc', match.homeScore);
  battleSetScore_(row, '.bc-tl-away .sc', match.awayScore);

  const homeLine = row.querySelector('.bc-tl-home');
  const awayLine = row.querySelector('.bc-tl-away');
  if (homeLine) homeLine.classList.toggle('is-trailing', leader === 'away');
  if (awayLine) awayLine.classList.toggle('is-trailing', leader === 'home');

  const tagBox = row.querySelector('.bc-tags');
  if (tagBox) {
    const html = tags.map(tag => `<span class="bc-tag ${tag.cls}">${escapeHtml(tag.text)}</span>`).join('');
    if (tagBox.dataset.sig !== html) {
      tagBox.innerHTML = html;
      tagBox.dataset.sig = html;
    }
  }

  const status = effectiveMatchupStatus_(match);
  const isFinal = status === 'FINAL';
  const isLive = status === 'LIVE' || status === 'IN_PROGRESS';
  const insight = isFinal ? null : battleBoardInsight_(match);

  const bar = row.querySelector('[data-bc-bar]');
  const homeEl = row.querySelector('[data-bc-home]');
  const awayEl = row.querySelector('[data-bc-away]');
  const mid = row.querySelector('[data-bc-mid]');

  let midHtml = escapeHtml(matchupStatusLabel_(match));

  if (insight) {
    if (bar) {
      bar.hidden = false;
      const a = bar.querySelector('.a');
      const b = bar.querySelector('.b');
      if (a) a.style.width = `${insight.chance.home}%`;
      if (b) b.style.width = `${insight.chance.away}%`;
    }
    if (homeEl) homeEl.innerHTML = `<b>${insight.chance.home}%</b> ${escapeHtml(battleShortName_(homeTeam))}`;
    if (awayEl) awayEl.innerHTML = `<b>${insight.chance.away}%</b> ${escapeHtml(battleShortName_(awayTeam))}`;
    if (isLive) midHtml += ` · <b>${insight.homeLeft}</b> / <b>${insight.awayLeft}</b> left`;
  } else {
    if (bar) bar.hidden = true;
    if (homeEl) homeEl.textContent = '';
    if (awayEl) awayEl.textContent = '';
  }

  if (mid) mid.innerHTML = midHtml;
}

// Row tags come from real data only: your own team, Match of the Week, and the
// closest / biggest-lead games among matchups that actually have points.
function battleRowTags_(matchups, week, featuredKey) {
  const tags = new Map();
  const rowKey = match => battleMatchupKey_(match, match.week || state.selectedWeek);
  const add = (match, cls, text) => {
    const key = rowKey(match);
    if (!tags.has(key)) tags.set(key, []);
    tags.get(key).push({ cls, text });
  };

  const myKey = myMatchupKeyIn_(matchups, week);
  const withPoints = matchups.filter(match =>
    Number(match.homeScore || 0) + Number(match.awayScore || 0) > 0
  );

  let closest = null;
  let biggest = null;

  if (withPoints.length >= 2) {
    withPoints.forEach(match => {
      const margin = Math.abs(Number(match.homeScore || 0) - Number(match.awayScore || 0));
      if (!closest || margin < closest.margin) closest = { match, margin };
      if (!biggest || margin > biggest.margin) biggest = { match, margin };
    });

    if (closest.match === biggest.match) biggest = null;
  }

  matchups.forEach(match => {
    if(p4IsPost_(week)) { const tier=p4Tier_(match); add(match,tier==='championship'?'gold':'blue',tier==='championship'?'Championship bracket':tier==='consolation'?'Consolation':'Bracket unconfirmed'); if(p4Final_(match)&&tier==='championship') add(match,'gold','ESPN result confirmed'); }
    if (battleMatchupKey_(match, week) === featuredKey) add(match, 'gold', '★ Match of the Week');
    if (myKey && battleMatchupKey_(match, week) === myKey) add(match, 'gold', 'Your matchup');
    if (closest && closest.match === match) add(match, 'blue', 'Closest game');
    if (biggest && biggest.match === match) add(match, '', 'Biggest lead');
  });

  return tags;
}

// ---------------------------------------------------------------------------
// Battle Center board data
// Win chance and "players left" for every row need each team's roster. The
// FantasyCast already loads two of them, so those are free; the rest are
// fetched two at a time, only while the Battle tab is visible, and reused for
// BATTLE_BOARD_TTL_MS. Set BATTLE_BOARD_ENABLED to false to stop the extra
// requests: rows then simply show scores and status without win chance.
// ---------------------------------------------------------------------------
const BATTLE_BOARD_ENABLED = true;
const BATTLE_BOARD_TTL_MS = 2 * 60 * 1000;

function battleBoardWeek_() {
  return Number(state.league && state.league.currentWeek || state.selectedWeek || 1);
}

function battleBoardEntryFromRoster_(data) {
  const roster = Array.isArray(data && data.roster) ? data.roster : [];
  const starters = normalizeBattleLineup_(roster).starters.filter(Boolean);

  // Same projection rule the FantasyCast uses, so a row and its panel agree.
  const projection = Number.isFinite(Number(data && data.teamProjectedPoints))
    ? Number(data.teamProjectedPoints)
    : rosterProjectionTotal_(starters);

  return {
    projection,
    left: battleStartersLeft_(starters),
    remaining: battleRemainingProjection_(starters),
    week: battleBoardWeek_(),
    at: Date.now()
  };
}

function battleRosterHasTouchdownData_(roster) {
  return (roster || []).some(player => player && (
    Object.prototype.hasOwnProperty.call(player, 'touchdowns') ||
    Object.prototype.hasOwnProperty.call(player, 'statMap')
  ));
}

function battleRememberTeam_(teamId, data) {
  state.battleBoard.set(Number(teamId), battleBoardEntryFromRoster_(data));

  const roster = Array.isArray(data && data.roster) ? data.roster : [];

  if (roster.length && !state.tdApiWarned && !battleRosterHasTouchdownData_(roster)) {
    state.tdApiWarned = true;
    console.warn(
      '[Battle Center] The roster API sent no "touchdowns" or "statMap" fields, so touchdown ' +
      'counts, stat lines and the touchdown effect are off. Add the two fields from ' +
      'Code_touchdown_patch.gs to getTeamRoster_ in Code.gs and deploy a New version. ' +
      'Run battleDebugRoster() to see exactly what the API sends.'
    );
  }
}

// Console helper: battleDebugRoster(). Lists every player the FantasyCast has
// loaded and whether the API sent the touchdown fields for him.
function battleDebugRoster() {
  const rows = [];

  state.battleCastCache.forEach((entry, key) => {
    [['home', entry.homeData], ['away', entry.awayData]].forEach(([side, data]) => {
      (data && Array.isArray(data.roster) ? data.roster : []).forEach(player => {
        rows.push({
          matchup: key,
          side,
          liveSource: data.liveRosterSource,
          liveEntries: data.liveRosterEntryCount,
          player: player.name,
          slot: player.lineupSlot,
          status: player.gameStatus,
          points: player.fantasyPoints,
          touchdowns: 'touchdowns' in player ? player.touchdowns : '(field missing)',
          statMap: 'statMap' in player
            ? (player.statMap ? JSON.stringify(player.statMap) : 'null')
            : '(field missing)'
        });
      });
    });
  });

  if (!rows.length) {
    console.log('No FantasyCast roster is loaded yet. Open a matchup on the Battle tab first.');
    return null;
  }

  console.table(rows);

  const summary = {
    players: rows.length,
    withTouchdownsField: rows.filter(row => row.touchdowns !== '(field missing)').length,
    withStatMapField: rows.filter(row => row.statMap !== '(field missing)').length,
    rostersFromLiveBoxscore: rows.filter(row => row.liveSource === 'rosterForCurrentScoringPeriod').length,
    rostersFromFallback: rows.filter(row => row.liveSource === 'baseRosterFallback').length
  };

  if (summary.rostersFromFallback) {
    console.warn(
      summary.rostersFromFallback + ' of ' + rows.length + ' players came from "baseRosterFallback": the roster API ' +
      'found no live boxscore entries, so points, stat lines and touchdown counts are missing. ' +
      'Apply STEP 2A (the week filter in getTeamRoster_) from Code_touchdown_patch.gs.'
    );
  }

  console.log(
    summary.withTouchdownsField || summary.withStatMapField
      ? 'The API IS sending the fields: ' + JSON.stringify(summary)
      : 'The API is NOT sending the fields (0 of ' + summary.players + ' players). ' +
        'The Code.gs change is not in the deployed version.'
  );

  return summary;
}

function battleBoardEntry_(teamId) {
  const entry = state.battleBoard.get(Number(teamId));
  return entry && entry.week === battleBoardWeek_() ? entry : null;
}

// Only the current week has live rosters. Anything else returns null.
function battleBoardInsight_(match) {
  if (Number(match.week || state.selectedWeek) !== battleBoardWeek_()) return null;

  const home = battleBoardEntry_(match.homeTeamId);
  const away = battleBoardEntry_(match.awayTeamId);
  if (!home || !away) return null;

  return {
    chance: battleWinChance_(
      Number(match.homeScore || 0),
      Number(match.awayScore || 0),
      home.projection,
      away.projection
    ),
    homeLeft: home.left,
    awayLeft: away.left
  };
}

function battleStartersLeft_(starters) {
  return starters.filter(player => {
    const status = battlePlayerGameStatus_(player);
    return status !== 'FINAL' && status !== 'POST';
  }).length;
}

// Projected points still to come: nothing for finished players, projection
// minus points so far for live players (never below zero), full projection for
// players who have not kicked off.
function battleRemainingProjection_(starters) {
  return starters.reduce((sum, player) => {
    const status = battlePlayerGameStatus_(player);
    if (status === 'FINAL' || status === 'POST') return sum;

    const projection = battlePlayerProjection_(player) || 0;

    if (status === 'LIVE' || status === 'IN_PROGRESS') {
      return sum + Math.max(0, projection - (battlePlayerActualPoints_(player) || 0));
    }

    return sum + projection;
  }, 0);
}

function battleRefreshBoardUi_() {
  const featuredContainer = document.getElementById('battleFeatured');
  const grid = document.getElementById('battleGrid');
  const stage = featuredContainer && featuredContainer.querySelector('.motw-stage');
  if (!grid || !stage) return;

  const week = Number(state.selectedWeek || 1);
  const matchups = state.weekCache.get(week) || state.currentMatchups || [];
  if (!matchups.length) return;

  battleSyncAll_(featuredContainer, grid, matchups, stage.dataset.matchupKey, week);
}

function battleScheduleBoardLoad_() {
  if (!BATTLE_BOARD_ENABLED) return;

  if (state.battleBoardTimer) window.clearTimeout(state.battleBoardTimer);

  // Give the FantasyCast a head start so its two rosters are not fetched twice.
  state.battleBoardTimer = window.setTimeout(() => {
    state.battleBoardTimer = null;
    loadBattleBoardData_();
  }, 1200);
}

async function loadBattleBoardData_() {
  if (!BATTLE_BOARD_ENABLED || state.battleBoardLoading) return;
  if (state.activeView !== 'battle' || document.hidden) return;

  const week = Number(state.selectedWeek || 1);
  if (week !== battleBoardWeek_()) return;

  const matchups = state.weekCache.get(week) || state.currentMatchups || [];
  const ids = [];
  matchups.forEach(match => {
    ids.push(Number(match.homeTeamId), Number(match.awayTeamId));
  });

  const stale = Array.from(new Set(ids)).filter(id => {
    const entry = battleBoardEntry_(id);
    return !entry || (Date.now() - entry.at) > BATTLE_BOARD_TTL_MS;
  });

  if (!stale.length) return;

  state.battleBoardLoading = true;

  try {
    for (let i = 0; i < stale.length; i += 2) {
      if (state.activeView !== 'battle' || document.hidden || Number(state.selectedWeek || 1) !== week) break;

      await Promise.all(stale.slice(i, i + 2).map(async teamId => {
        try {
          const data = await api_('roster', { teamId });
          battleDetectTouchdowns_(week, teamId, Array.isArray(data && data.roster) ? data.roster : [], data && data.liveRosterSource);
          battleRememberTeam_(teamId, data);
        } catch (error) {
          // A team that fails to load just shows no win chance.
        }
      }));

      battleRefreshBoardUi_();
    }
  } finally {
    state.battleBoardLoading = false;
  }
}

// ---------------------------------------------------------------------------
// Battle Center hero text
// ---------------------------------------------------------------------------
function battleKickoffText_(ms) {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';

  const text = date.toLocaleString('en-US', {
    weekday: 'long',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York'
  });

  return `${text.replace(',', '')} ET`;
}

function updateBattleHero_(matchups, week) {
  const sub = document.getElementById('battleHeroSub');
  const chip = document.getElementById('battleStatusChip');
  const statuses = (Array.isArray(matchups) ? matchups : []).map(match => effectiveMatchupStatus_(match));

  let sentence;
  let chipText = '';
  let live = false;

  if (!statuses.length) {
    sentence = `Week ${week}: waiting for matchup data.`;
  } else if (statuses.every(value => value === 'FINAL')) {
    sentence = `Week ${week} is final.`;
    chipText = 'FINAL';
  } else if (statuses.every(value => value === 'SCHEDULED')) {
    sentence = `Week ${week} has not kicked off yet.`;
    chipText = 'SCHEDULED';
  } else {
    sentence = `Week ${week} is in progress.`;
    chipText = 'IN PROGRESS';
    live = true;
  }

  const isCurrent = Number(week) === Number(state.league && state.league.currentWeek);
  if (isCurrent && state.kickoffMs && state.kickoffMs > Date.now()) {
    sentence += ` Next kickoff ${battleKickoffText_(state.kickoffMs)}.`;
  }

  if (sub) sub.textContent = sentence;

  if (chip) {
    chip.hidden = !chipText;
    const label = chip.querySelector('b');
    if (label) label.textContent = chipText;
    chip.classList.toggle('is-live', live);
  }

  // Throttled inside loadRecapKickoff_; refresh the sentence once the time is known.
  if (isCurrent && typeof loadRecapKickoff_ === 'function' && !state.battleKickoffAsked) {
    state.battleKickoffAsked = true;
    Promise.resolve(loadRecapKickoff_())
      .then(() => updateBattleHero_(matchups, week))
      .catch(() => {})
      .finally(() => { state.battleKickoffAsked = false; });
  }
}

// ---------------------------------------------------------------------------
// Touchdown celebration
// A touchdown is announced when a starter's `touchdowns` count goes UP between
// two refreshes. The roster API has to supply that count: the page otherwise
// only sees fantasy points, and a point jump cannot prove a touchdown (a 65-yard
// run is +6.5 with no score; a D/ST interception plus a bonus swing is
// ambiguous). First sightings and stale baselines never celebrate, so opening
// the page mid-game does not replay old scores.
// ---------------------------------------------------------------------------
const BATTLE_TOUCHDOWN = {
  enabled: true,
  // OFF: only a real `touchdowns` increase is announced.
  // ON: when a player carries NO touchdown data, one refresh that adds
  // inferMinGain or more points is announced as a PROBABLE touchdown. A long
  // run or a defensive bonus can trip that, which is why it is off by default.
  inferFromPoints: false,
  inferMinGain: 6,
  // Used only when the API sends the raw stat map (statMap) but no ready-made
  // `touchdowns` count. Same ESPN stat ids the backend counts.
  includePassing: true,
  statIds: { passing: [4], other: [25, 43, 63, 93, 101, 102, 103, 104] },
  bannerMs: 3200,
  flashMs: 2400,
  freshMs: 9000,
  maxQueue: 4
};

function battleTouchdownsFromStatMap_(map) {
  const ids = (BATTLE_TOUCHDOWN.includePassing ? BATTLE_TOUCHDOWN.statIds.passing : [])
    .concat(BATTLE_TOUCHDOWN.statIds.other);

  return ids.reduce((sum, id) => {
    const value = Number(map[String(id)]);
    return Number.isFinite(value) && value > 0 ? sum + value : sum;
  }, 0);
}

function battlePlayerTouchdowns_(player) {
  if (!player) return null;

  const sources = [player, player.stats && typeof player.stats === 'object' ? player.stats : null];

  for (const source of sources) {
    if (!source) continue;

    for (const key of ['touchdowns', 'totalTouchdowns', 'tds']) {
      const value = source[key];
      if (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))) {
        return Math.max(0, Number(value));
      }
    }
  }

  // No ready-made count: derive it from the raw stats the API sent.
  if (player.statMap && typeof player.statMap === 'object') {
    return battleTouchdownsFromStatMap_(player.statMap);
  }

  return null;
}

// ESPN stat ids for the stat line under a player. These come from ESPN's public
// stat-id map; run "Test Touchdown Field" in Apps Script and compare its
// statMap output with ESPN's own lines to confirm them for this league.
const BATTLE_STAT = Object.freeze({
  passYds: 3, passTd: 4, intThrown: 20,
  rushYds: 24, rushTd: 25, recYds: 42,
  fgMade: 83, fgAtt: 84, xpMade: 86, xpAtt: 87,
  dstInt: 95, dstFumRec: 96, dstSack: 99,
  dstPa: 120, dstPaZero: 89
});

// "232 YDS, 1 PASS TD" for a QB, "165 YDS, 2 TOT TD" for a runner or receiver,
// "0/0 FG, 1/1 XP" for a kicker. Empty until the player's game has started and
// the API has sent his stats, so nothing is ever guessed.
function battleStatLine_(player) {
  const map = player && player.statMap;
  if (!map || typeof map !== 'object' || !Object.keys(map).length) return '';

  const status = battlePlayerGameStatus_(player);
  if (!['LIVE', 'IN_PROGRESS', 'FINAL', 'POST'].includes(status)) return '';

  const n = id => Number(map[String(id)]) || 0;
  const position = String(player.position || '').toUpperCase();
  const parts = [];

  if (position === 'QB') {
    parts.push(`${Math.round(n(BATTLE_STAT.passYds))} YDS`);
    if (n(BATTLE_STAT.passTd)) parts.push(`${n(BATTLE_STAT.passTd)} PASS TD`);
    if (n(BATTLE_STAT.rushTd)) parts.push(`${n(BATTLE_STAT.rushTd)} RUSH TD`);
    if (n(BATTLE_STAT.intThrown)) parts.push(`${n(BATTLE_STAT.intThrown)} INT`);
  } else if (['RB', 'WR', 'TE'].includes(position)) {
    // ESPN shows ONE yardage number. Bucky Irving had 165 rushing and 10 receiving
    // yards and ESPN showed "165 YDS" (not 175), so it is not the sum. The larger
    // of the two is used: the runner's rushing yards, the receiver's receiving yards.
    parts.push(`${Math.round(Math.max(n(BATTLE_STAT.rushYds), n(BATTLE_STAT.recYds)))} YDS`);
    const touchdowns = battleTouchdownsFromStatMap_(map);
    if (touchdowns) parts.push(`${touchdowns} TOT TD`);
  } else if (position === 'K') {
    parts.push(`${n(BATTLE_STAT.fgMade)}/${n(BATTLE_STAT.fgAtt)} FG`);
    parts.push(`${n(BATTLE_STAT.xpMade)}/${n(BATTLE_STAT.xpAtt)} XP`);
  } else if (position === 'D/ST' || position === 'DST') {
    // Points allowed: stat 120 when it is non-zero, or the "0 points allowed" tier
    // (stat 89) when the defense has not given up a point. Zero values are dropped
    // from the stat map, so a missing 120 alone does not mean "unknown".
    const pointsAllowed = n(BATTLE_STAT.dstPa) || (n(BATTLE_STAT.dstPaZero) ? 0 : null);
    if (pointsAllowed != null) parts.push(`${pointsAllowed} PA`);
    if (n(BATTLE_STAT.dstSack)) parts.push(`${n(BATTLE_STAT.dstSack)} SACK`);
    if (n(BATTLE_STAT.dstInt)) parts.push(`${n(BATTLE_STAT.dstInt)} INT`);
    if (n(BATTLE_STAT.dstFumRec)) parts.push(`${n(BATTLE_STAT.dstFumRec)} FR`);
    const touchdowns = battleTouchdownsFromStatMap_(map);
    if (touchdowns) parts.push(`${touchdowns} TD`);
  }

  return parts.join(', ');
}

function battleTdIsFresh_(playerId) {
  return (state.tdFresh.get(String(playerId)) || 0) > Date.now();
}

function battleTdTeamIsFresh_(teamId) {
  return (state.tdFreshTeams.get(Number(teamId)) || 0) > Date.now();
}

// The FantasyCast panel is rebuilt on every refresh. The flash should play once,
// on the render that follows the detection, not again on a later refresh.
function battleTdTakePlayerFlash_(playerId) {
  const id = String(playerId);
  if (!state.tdFlashPlayers.has(id)) return false;
  state.tdFlashPlayers.delete(id);
  return battleTdIsFresh_(id);
}

function battleTdTakeTeamFlash_(teamId) {
  const id = Number(teamId);
  if (!state.tdFlashTeams.has(id)) return false;
  state.tdFlashTeams.delete(id);
  return battleTdTeamIsFresh_(id);
}

function battleDetectTouchdowns_(week, teamId, roster, rosterSource) {
  if (!BATTLE_TOUCHDOWN.enabled) return;
  if (p4IsPost_(week) && (!p4Motion_() || Number(week)!==Number(state.league?.currentWeek))) return;

  // A roster built without the live boxscore carries no stats at all. Treating it
  // as "nothing scored" would make the next good payload look like fresh touchdowns.
  if (String(rosterSource || '') === 'baseRosterFallback') return;

  const now = Date.now();

  normalizeBattleLineup_(roster).starters.filter(Boolean).forEach(player => {
    if (player.playerId == null || player.playerId === '') return;

    const key = `${Number(week)}:${Number(teamId)}:${player.playerId}`;
    const count = battlePlayerTouchdowns_(player);
    const points = battlePlayerActualPoints_(player);
    const started = ['LIVE', 'IN_PROGRESS', 'FINAL', 'POST'].includes(battlePlayerGameStatus_(player));
    const previous = state.tdMemory.get(key);

    // A count we already know is never replaced by "unknown" (a payload that lost
    // its stats for one refresh). Keep the last known value and wait for the next.
    if (count == null && previous && previous.count != null) return;

    state.tdMemory.set(key, { count, points, started, at: now });

    // First sighting, or a baseline too old to trust: remember, never celebrate.
    if (!previous || (now - previous.at) > SCORE_MEMORY_MAX_AGE_MS) return;

    // A player who had not kicked off has no points yet; that baseline is zero.
    // A player who HAD started but reported none is unknown, not zero.
    let gain = null;
    if (points != null) {
      if (previous.points != null) gain = points - previous.points;
      else if (!previous.started) gain = points;
    }

    let touchdowns = 0;
    let inferred = false;

    // No count before means "nothing recorded yet" while the starter had not kicked
    // off or had no points (ESPN adds a stat row with his first stat, which can
    // already be a touchdown). With points but no count it is unknown, so an old
    // touchdown is never replayed.
    const baseline = previous.count != null
      ? previous.count
      : (!previous.started || !(previous.points > 0) ? 0 : null);

    if (count != null && baseline != null) {
      touchdowns = count - baseline;
    } else if (
      BATTLE_TOUCHDOWN.inferFromPoints &&
      count == null &&
      gain != null &&
      gain >= BATTLE_TOUCHDOWN.inferMinGain
    ) {
      touchdowns = 1;
      inferred = true;
    }

    if (!(touchdowns > 0)) return;

    battleCelebrateTouchdown_({
      playerId: player.playerId,
      name: player.name || 'A starter',
      teamId: Number(teamId),
      defense: battleSlotMatches_(player, 'D/ST'),
      touchdowns,
      gain,
      inferred
    });
  });
}

function battleCelebrateTouchdown_(event) {
  const now = Date.now();

  // Used by the FantasyCast re-render that follows a refresh, and to keep the
  // generic "+6.3 pts" toast from repeating what the banner already says.
  state.tdFresh.set(String(event.playerId), now + BATTLE_TOUCHDOWN.freshMs);
  state.tdFreshTeams.set(Number(event.teamId), now + BATTLE_TOUCHDOWN.freshMs);
  state.tdFlashPlayers.add(String(event.playerId));
  state.tdFlashTeams.add(Number(event.teamId));

  battleTdFlashTeam_(event.teamId);

  if (document.hidden) return;
  if (state.tdQueue.length >= BATTLE_TOUCHDOWN.maxQueue) return;

  state.tdQueue.push(event);
  pumpTouchdownBanners_();
}

function battleTdFlashTeam_(teamId) {
  const id = Number(teamId);
  const ms = BATTLE_TOUCHDOWN.flashMs;

  const add = element => {
    if (!element) return;
    element.classList.add('is-td');
    window.setTimeout(() => element.classList.remove('is-td'), ms);
  };

  const sideOf = key => {
    const match = /:(\d+)-(\d+)$/.exec(String(key || ''));
    if (!match) return '';
    return Number(match[1]) === id ? 'home' : Number(match[2]) === id ? 'away' : '';
  };

  document.querySelectorAll('#battleGrid .bc-row').forEach(row => {
    const side = sideOf(row.dataset.matchupKey);
    if (side) add(row.querySelector(`.bc-tl-${side}`));
  });

  const stage = document.querySelector('#battleFeatured .motw-stage');
  if (stage) {
    const side = sideOf(stage.dataset.matchupKey);
    if (side) add(stage.querySelector(side === 'home' ? '.battle-fighter-left' : '.battle-fighter-right'));
  }
}

function ensureTouchdownHost_() {
  let host = document.getElementById('tdHost');

  if (!host) {
    host = document.createElement('div');
    host.id = 'tdHost';
    host.className = 'td-host';
    document.body.appendChild(host);
  }

  return host;
}

function pumpTouchdownBanners_() {
  if (state.tdShowing || !state.tdQueue.length) return;

  const event = state.tdQueue.shift();
  const team = state.teamMap.get(Number(event.teamId));
  const reduced = motionReduced_();

  state.tdShowing = true;

  const title = event.inferred
    ? 'PROBABLE TOUCHDOWN'
    : event.defense
      ? 'DEFENSIVE TOUCHDOWN!'
      : event.touchdowns > 1
        ? `${event.touchdowns} TOUCHDOWNS!`
        : 'TOUCHDOWN!';

  const detail = [
    team ? team.name : '',
    event.gain != null && event.gain > 0 ? `+${number2(event.gain)} pts` : ''
  ].filter(Boolean).join(' · ');

  const element = document.createElement('div');
  element.className = `td-banner${event.inferred ? ' is-inferred' : ''}${event.defense ? ' is-defense' : ''}`;
  element.setAttribute('role', 'status');
  element.innerHTML = `
    <span class="td-burst" aria-hidden="true"></span>
    ${team ? `<span class="td-avatar"><img class="${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="" ${teamIconFallbackAttr(team)}></span>` : ''}
    <div class="td-copy">
      <strong class="td-title">${escapeHtml(title)}</strong>
      <span class="td-who">${escapeHtml(event.name)}</span>
      <small class="td-team">${escapeHtml(detail)}${event.inferred ? `${detail ? ' · ' : ''}estimated from the points jump` : ''}</small>
    </div>
    <span class="td-ball" aria-hidden="true">🏈</span>
  `;

  ensureTouchdownHost_().appendChild(element);

  if (!reduced) battleTdBurst_(element.querySelector('.td-burst'));

  window.requestAnimationFrame(() => element.classList.add('is-in'));
  window.setTimeout(() => element.classList.add('is-out'), BATTLE_TOUCHDOWN.bannerMs - 450);

  window.setTimeout(() => {
    element.remove();
    state.tdShowing = false;
    window.setTimeout(pumpTouchdownBanners_, 150);
  }, BATTLE_TOUCHDOWN.bannerMs);
}

function battleTdBurst_(host) {
  if (!host) return;

  const colors = ['#ffd15b', '#f5b728', '#ffffff', '#4bb5ff', '#ff6b7e'];
  const count = 22;

  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement('i');
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const distance = 70 + Math.random() * 90;

    piece.style.setProperty('--dx', `${Math.round(Math.cos(angle) * distance)}px`);
    piece.style.setProperty('--dy', `${Math.round(Math.sin(angle) * distance * 0.7 - 20)}px`);
    piece.style.setProperty('--rot', `${Math.round(Math.random() * 540 - 270)}deg`);
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = `${Math.round(Math.random() * 90)}ms`;
    host.appendChild(piece);
  }
}

// Console helper: battleTouchdownPreview() or battleTouchdownPreview('defense')
function battleTouchdownPreview(kind) {
  const stage = document.querySelector('#battleFeatured .motw-stage');
  const match = stage ? getBattleMatchupByKey_(stage.dataset.matchupKey) : null;
  const teamId = match ? Number(match.homeTeamId) : Number((state.teams[0] || {}).id);
  const defense = kind === 'defense';

  battleCelebrateTouchdown_({
    playerId: `preview-${Date.now()}`,
    name: defense ? 'Preview D/ST' : 'Preview Player',
    teamId,
    defense,
    touchdowns: 1,
    gain: 6.4,
    inferred: false
  });
}

// ---------------------------------------------------------------------------
// FantasyCast placement: right-hand column on wide screens, directly under the
// selected row on phones.
// ---------------------------------------------------------------------------
const BATTLE_PHONE_QUERY = '(max-width: 760px)';

function battleParkCast_() {
  const cast = document.getElementById('battleFantasyCast');
  const board = document.getElementById('battleBoard');
  if (cast && board && cast.parentElement !== board) board.appendChild(cast);
}

function placeBattleCast_() {
  const cast = document.getElementById('battleFantasyCast');
  const board = document.getElementById('battleBoard');
  const grid = document.getElementById('battleGrid');
  if (!cast || !board || !grid) return;

  const phone = Boolean(window.matchMedia && window.matchMedia(BATTLE_PHONE_QUERY).matches);

  if (phone && state.battleCastOpen) {
    const row = Array.from(grid.querySelectorAll('.bc-row'))
      .find(item => item.dataset.matchupKey === state.battleCastSelectedKey);

    if (row) {
      if (row.nextElementSibling !== cast) row.after(cast);
      return;
    }
  }

  if (cast.parentElement !== board) board.appendChild(cast);
}

function battleEnsureCastPlacement_() {
  if (state.battleCastMq || !window.matchMedia) return;

  state.battleCastMq = window.matchMedia(BATTLE_PHONE_QUERY);

  if (state.battleCastMq.addEventListener) {
    state.battleCastMq.addEventListener('change', placeBattleCast_);
  } else if (state.battleCastMq.addListener) {
    state.battleCastMq.addListener(placeBattleCast_);
  }
}

function battleOpenCast_(key) {
  if (!key || !getBattleMatchupByKey_(key)) return;

  const same = state.battleCastSelectedKey === key && state.battleCastOpen;

  state.battleCastSelectedKey = key;
  state.battleCastOpen = true;

  if (!same) {
    const container = document.getElementById('battleFantasyCast');
    if (container) {
      container.innerHTML = '';
      container.classList.remove('is-open');
    }
  }

  updateBattleCastSelectionUi_();
  loadBattleFantasyCast_(true);

  window.setTimeout(scrollBattleFantasyCastIntoView_, 80);
}

// ---------------------------------------------------------------------------
// Battle Center markup
// ---------------------------------------------------------------------------
function battleTeamRecord_(team) {
  const standing = team ? getStandingForTeam_(team.id) : null;
  if (!standing) return '';

  const wins = Number(standing.wins || 0);
  const losses = Number(standing.losses || 0);
  const ties = Number(standing.ties || 0);

  return ties ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`;
}

function battleShortName_(team) {
  if (!team) return '';
  return (Number(state.league?.season??R10C_BROWSER_SEASON)===2026 ? CUSTOM_TEAM_SHORT_NAMES[Number(team.id)] : '') || team.name || '';
}

function battleFeaturedMarkup(match, story, week) {
  const home = state.teamMap.get(Number(match.homeTeamId));
  const away = state.teamMap.get(Number(match.awayTeamId));
  const leader = battleLeaderSide_(match);

  return `
    <div class="motw-stage">
      <div class="motw-topline">
        <span class="motw-label">★ MATCH OF THE WEEK</span>
        <span class="motw-week" data-motw-week>WEEK ${week} · ${battleMatchStatusText_(match)}</span>
      </div>

      <div class="motw-fight">
        ${battleFighterMarkup(home, match.homeScore, 'left', leader === 'away')}
        <div class="motw-center">
          <span class="motw-kicker">${escapeHtml(story.eyebrow)}</span>
          <div class="battle-impact" aria-hidden="true">
            <span class="impact-ring"></span>
            <strong>VS</strong>
          </div>
          <span class="motw-tag">${escapeHtml(story.tag)}</span>
          <div class="motw-chance" data-motw-chance hidden></div>
          <p class="motw-reason">${escapeHtml(story.reason)}</p>
          <button type="button" class="motw-open" data-motw-open>Open lineups</button>
        </div>
        ${battleFighterMarkup(away, match.awayScore, 'right', leader === 'home')}
      </div>
    </div>
  `;
}

function battleRowMarkup_(match) {
  const home = state.teamMap.get(Number(match.homeTeamId));
  const away = state.teamMap.get(Number(match.awayTeamId));
  const leader = battleLeaderSide_(match);

  return `
    <article
      class="bc-row"
      data-matchup-key="${escapeAttr(battleMatchupKey_(match, match.week || state.selectedWeek))}"
      role="button"
      tabindex="0"
      aria-label="Open FantasyCast for ${escapeAttr(home ? home.name : 'Home')} versus ${escapeAttr(away ? away.name : 'Away')}"
    >
      <div class="bc-tags"></div>
      ${battleRowTeamMarkup_(home, match.homeScore, 'home', leader === 'away')}
      ${battleRowTeamMarkup_(away, match.awayScore, 'away', leader === 'home')}
      <div class="bc-wb" data-bc-bar hidden><i class="a"></i><i class="b"></i></div>
      <div class="bc-foot">
        <span class="bc-foot-home" data-bc-home></span>
        <span class="mid" data-bc-mid>${escapeHtml(matchupStatusLabel_(match))}</span>
        <span class="bc-foot-away" data-bc-away></span>
      </div>
    </article>
  `;
}

function battleRowTeamMarkup_(team, score, side, trailing) {
  if (!team) return `<div class="bc-tl bc-tl-${side}"></div>`;

  return `
    <div class="bc-tl bc-tl-${side}${trailing ? ' is-trailing' : ''}">
      <span class="bc-lg"><img class="${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="" ${teamIconFallbackAttr(team)}></span>
      <div class="nm">
        <strong>${escapeHtml(team.name)}</strong>
        <small>${escapeHtml(battleTeamRecord_(team))}</small>
      </div>
      <span class="sc">${number2(score)}</span>
    </div>
  `;
}

function battleFighterMarkup(team, score, side, trailing) {
  if (!team) return '<div class="battle-fighter"></div>';

  const record = battleTeamRecord_(team);

  return `
    <div class="battle-fighter battle-fighter-${side} ${team.defendingChampion ? 'is-champion' : ''}">
      <div class="fighter-aura"></div>
      <img class="battle-mascot ${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="${escapeAttr(team.name)} mascot" ${teamIconFallbackAttr(team)}>
      ${team.defendingChampion ? '<span class="fighter-champion">DEFENDING CHAMPION</span>' : ''}
      <h3>${escapeHtml(team.name)}</h3>
      <p>${escapeHtml(ownerText(team))}${record ? ` · ${escapeHtml(record)}` : ''}</p>
      <div class="fighter-score${trailing ? ' is-trailing' : ''}">${number2(score)}</div>
    </div>
  `;
}

function battleMatchupKey_(match, week) {
  if (!match) return '';
  return `${Number(week || match.week || state.selectedWeek || 1)}:${Number(match.homeTeamId || 0)}-${Number(match.awayTeamId || 0)}`;
}

function getBattleMatchupByKey_(key) {
  const week = Number(state.selectedWeek || 1);
  const matchups = state.weekCache.get(week) || state.currentMatchups || [];
  return matchups.find(match => battleMatchupKey_(match, week) === String(key || '')) || null;
}

function bindBattleFantasyCastCards_(featuredContainer, grid) {
  const rows = grid ? grid.querySelectorAll('.bc-row[data-matchup-key]') : [];

  rows.forEach(element => {
    const activate = () => toggleBattleFantasyCast_(element.dataset.matchupKey);

    element.addEventListener('click', event => {
      if (event.target.closest('button, a')) return;
      activate();
    });

    element.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      activate();
    });
  });

  const stage = featuredContainer ? featuredContainer.querySelector('.motw-stage[data-matchup-key]') : null;
  const open = featuredContainer ? featuredContainer.querySelector('[data-motw-open]') : null;

  if (stage && open) {
    open.addEventListener('click', event => {
      event.stopPropagation();
      battleOpenCast_(stage.dataset.matchupKey);
    });
  }
}

function bindOverviewFantasyCastCards_(grid) {
  if (!grid) return;

  grid.querySelectorAll('[data-matchup-key]').forEach(card => {
    const activate = () => openBattleCastFromMatchup_(card.dataset.matchupKey);

    card.addEventListener('click', activate);
    card.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      activate();
    });
  });
}

function openBattleCastFromMatchup_(key) {
  if (!getBattleMatchupByKey_(key)) return;

  state.battleCastSelectedKey = key;
  state.battleCastOpen = true;

  switchView('battle');

  window.setTimeout(() => {
    updateBattleCastSelectionUi_();
    loadBattleFantasyCast_(true);
    scrollBattleFantasyCastIntoView_();
  }, 120);
}

function toggleBattleFantasyCast_(key) {
  if (!key || !getBattleMatchupByKey_(key)) return;

  const sameMatchup = state.battleCastSelectedKey === key;

  if (sameMatchup && state.battleCastOpen) {
    hideBattleFantasyCast_();
    return;
  }

  state.battleCastSelectedKey = key;
  state.battleCastOpen = true;

  // Do not leave the previous matchup's lineups on screen while this one loads.
  if (!sameMatchup) {
    const container = document.getElementById('battleFantasyCast');
    if (container) {
      container.innerHTML = '';
      container.classList.remove('is-open');
    }
  }

  updateBattleCastSelectionUi_();
  loadBattleFantasyCast_(true);

  window.setTimeout(scrollBattleFantasyCastIntoView_, 80);
}

function hideBattleFantasyCast_(scroll = false) {
  state.battleCastOpen = false;
  state.battleCastRequestSeq += 1;
  stopBattleFantasyCastPolling_();

  const container = document.getElementById('battleFantasyCast');
  if (container) {
    container.classList.remove('is-open');
    container.innerHTML = '';
  }

  updateBattleCastSelectionUi_();

  if (scroll) {
    const grid = document.getElementById('battleGrid');
    if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function updateBattleCastSelectionUi_() {
  const selectedKey = state.battleCastOpen ? state.battleCastSelectedKey : '';

  document.querySelectorAll('#battleFeatured [data-matchup-key], #battleGrid [data-matchup-key]').forEach(element => {
    const selected = element.dataset.matchupKey === selectedKey;
    element.classList.toggle('is-cast-selected', selected);

    const hint = element.querySelector('.battle-cast-hint');
    if (hint) {
      const label = hint.querySelector('span');
      const icon = hint.querySelector('strong');
      if (label) label.textContent = selected ? 'Hide FantasyCast' : 'View FantasyCast';
      if (icon) icon.textContent = selected ? '−' : '+';
    }
  });

  placeBattleCast_();
}

function scrollBattleFantasyCastIntoView_() {
  const container = document.getElementById('battleFantasyCast');
  if (!container || !container.innerHTML.trim()) return;

  container.scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

const BATTLE_CAST_REFRESH_MS = 60000;
const BATTLE_STARTER_SLOT_ORDER = Object.freeze([
  'QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'FLEX', 'FLEX', 'D/ST', 'K'
]);

// The roster endpoint can return a FINAL/LIVE player with no points while the matchup and Awards (performance) data
// have them. For STARTED players only, borrow that player's real points from the performance data so the panel
// never disagrees with the cards. Players who have not kicked off stay blank.
async function fillMissingCastPoints_(week, sides) {
  const started = player => ['LIVE', 'IN_PROGRESS', 'FINAL', 'POST'].includes(battlePlayerGameStatus_(player));
  const needs = sides.some(side => side.roster.some(player => started(player) && battlePlayerActualPoints_(player) == null));
  if (!needs) return;
  try {
    const performance = await getWeekPerformance_(week);
    const byTeam = new Map(performanceSnapshots_(performance).map(snapshot => [Number(snapshot.team.id), snapshot.roster || []]));
    sides.forEach(side => {
      const source = new Map((byTeam.get(Number(side.teamId)) || []).map(player => [Number(player.playerId), getWeeklyPlayerPoints(player, week)]));
      side.roster.forEach(player => {
        if (!started(player) || battlePlayerActualPoints_(player) != null) return;
        const value = source.get(Number(player.playerId));
        if (value != null && Number.isFinite(Number(value))) { player.fantasyPoints = Number(value); player.pointsSource = 'performance'; }
      });
      const total = normalizeBattleLineup_(side.roster).starters.filter(Boolean).reduce((sum, player) => sum + (battlePlayerActualPoints_(player) || 0), 0);
      if (side.data && (!Number.isFinite(Number(side.data.teamFantasyPoints)) || total > Number(side.data.teamFantasyPoints))) side.data.teamFantasyPoints = Math.round(total * 100) / 100;
    });
  } catch (error) {
    console.warn('FantasyCast could not borrow player points from the performance data:', error);
  }
}

async function loadBattleFantasyCast_(force = false) {
  if (state.activeView !== 'battle' || state.battleCastLoading || !state.battleCastOpen) return;

  const week = Number(state.selectedWeek || 1);
  const currentWeek = Number(state.league && state.league.currentWeek || 1);
  const matchups = state.weekCache.get(week) || state.currentMatchups || [];
  if (!matchups.length) {
    stopBattleFantasyCastPolling_();
    return;
  }

  // The roster API represents the current lineup. Keep FantasyCast on current week.
  if (week !== currentWeek) {
    const container = document.getElementById('battleFantasyCast');
    if (container && state.battleCastOpen) {
      container.innerHTML = `
        <div class="fantasycast-unavailable">
          <strong>FantasyCast is available for the current week.</strong>
          <span>Return to Week ${currentWeek} to view the live ESPN lineup.</span>
          <button type="button" data-fantasycast-close>Hide</button>
        </div>
      `;
      const close = container.querySelector('[data-fantasycast-close]');
      if (close) close.addEventListener('click', () => hideBattleFantasyCast_());
    }
    stopBattleFantasyCastPolling_();
    return;
  }

  let selected = getBattleMatchupByKey_(state.battleCastSelectedKey);

  if (!selected) {
    selected = chooseFeaturedMatchup(matchups, week);
    state.battleCastSelectedKey = battleMatchupKey_(selected, week);
  }

  if (!selected) return;

  const selectionKey = battleMatchupKey_(selected, week);
  const homeId = Number(selected.homeTeamId);
  const awayId = Number(selected.awayTeamId);
  const cacheKey = `${week}:${homeId}-${awayId}`;
  const cached = state.battleCastCache.get(cacheKey);

  if (!force && cached && (Date.now() - cached.savedAt) < 15000) {
    if (state.battleCastOpen && state.battleCastSelectedKey === selectionKey) {
      renderBattleFantasyCast_(selected, cached.homeRoster, cached.awayRoster, week, cached.homeData, cached.awayData);
    }

    if (shouldShowFantasyCast_(selected, cached.homeRoster, cached.awayRoster)) {
      startBattleFantasyCastPolling_();
    } else {
      stopBattleFantasyCastPolling_();
    }
    return;
  }

  state.battleCastLoading = true;
  const requestSeq = ++state.battleCastRequestSeq;

  const container = document.getElementById('battleFantasyCast');
  const keepPanel = Boolean(force && container && container.querySelector('.fantasycast-shell'));
  if (container && state.battleCastOpen && !keepPanel) {
    container.classList.add('is-open');
    container.innerHTML = `
      <div class="fantasycast-loading">
        <span class="fantasycast-live-dot"></span>
        <strong>Loading FantasyCast...</strong>
        <small>Syncing both ESPN rosters</small>
      </div>
    `;
  }

  try {
    const [homeData, awayData] = await Promise.all([
      api_('roster', { teamId: homeId }),
      api_('roster', { teamId: awayId })
    ]);

    // User may have clicked another matchup while these requests were loading.
    if (
      requestSeq !== state.battleCastRequestSeq ||
      !state.battleCastOpen ||
      state.battleCastSelectedKey !== selectionKey
    ) {
      return;
    }

    const homeRoster = Array.isArray(homeData && homeData.roster) ? homeData.roster : [];
    const awayRoster = Array.isArray(awayData && awayData.roster) ? awayData.roster : [];

    await fillMissingCastPoints_(week, [
      { teamId: homeId, roster: homeRoster, data: homeData },
      { teamId: awayId, roster: awayRoster, data: awayData }
    ]);
    if (
      requestSeq !== state.battleCastRequestSeq ||
      !state.battleCastOpen ||
      state.battleCastSelectedKey !== selectionKey
    ) {
      return;
    }

    battleDetectTouchdowns_(week, homeId, homeRoster, homeData && homeData.liveRosterSource);
    battleDetectTouchdowns_(week, awayId, awayRoster, awayData && awayData.liveRosterSource);
    detectCastPlays_(week, selected, homeRoster, awayRoster);

    battleRememberTeam_(homeId, homeData);
    battleRememberTeam_(awayId, awayData);

    state.battleCastCache.set(cacheKey, {
      savedAt: Date.now(),
      homeRoster,
      awayRoster,
      homeData,
      awayData
    });

    renderBattleFantasyCast_(selected, homeRoster, awayRoster, week, homeData, awayData);
    battleRefreshBoardUi_();

    if (shouldShowFantasyCast_(selected, homeRoster, awayRoster)) {
      startBattleFantasyCastPolling_();
    } else {
      stopBattleFantasyCastPolling_();
    }
  } catch (error) {
    console.warn('Battle FantasyCast roster load failed:', error);

    if (
      requestSeq === state.battleCastRequestSeq &&
      state.battleCastOpen &&
      state.battleCastSelectedKey === selectionKey &&
      container
    ) {
      container.innerHTML = `
        <div class="fantasycast-unavailable">
          <strong>FantasyCast could not load this matchup.</strong>
          <span>${escapeHtml(error && error.message ? error.message : String(error))}</span>
          <button type="button" data-fantasycast-close>Hide</button>
        </div>
      `;
      const close = container.querySelector('[data-fantasycast-close]');
      if (close) close.addEventListener('click', () => hideBattleFantasyCast_());
    }
  } finally {
    state.battleCastLoading = false;
  }
}
function startBattleFantasyCastPolling_() {
  if (state.battleCastTimer) return;

  state.battleCastTimer = window.setInterval(() => {
    if (state.activeView !== 'battle') {
      stopBattleFantasyCastPolling_();
      return;
    }
    if (document.hidden) return;
    if (state.battleCastOpen) {
      loadBattleFantasyCast_(true);
    }
  }, BATTLE_CAST_REFRESH_MS);
}

function stopBattleFantasyCastPolling_() {
  if (!state.battleCastTimer) return;
  window.clearInterval(state.battleCastTimer);
  state.battleCastTimer = null;
}

function battleStarterPlayers_(homeRoster, awayRoster) {
  const home = normalizeBattleLineup_(homeRoster).starters.filter(Boolean);
  const away = normalizeBattleLineup_(awayRoster).starters.filter(Boolean);
  return home.concat(away);
}

function battleStarterStatusSummary_(homeRoster, awayRoster) {
  const starters = battleStarterPlayers_(homeRoster, awayRoster);
  const statuses = starters.map(battlePlayerGameStatus_).filter(Boolean);
  const hasLive = statuses.some(status => status === 'LIVE' || status === 'IN_PROGRESS');
  const hasUpcoming = statuses.some(status => status === 'PRE' || status === 'SCHEDULED' || status === 'UPCOMING' || !status);
  const complete = statuses.length > 0 && statuses.every(status => status === 'FINAL' || status === 'POST');
  // Some starters finished and others have not kicked off (e.g. after Thursday night): the matchup IS under way.
  const anyStarted = statuses.some(status => ['LIVE', 'IN_PROGRESS', 'FINAL', 'POST'].includes(status));
  return { starters, statuses, hasLive, hasUpcoming, complete, anyStarted };
}

function shouldShowFantasyCast_(match, homeRoster, awayRoster) {
  if (!state.battleCastOpen) return false;
  if (Number(state.selectedWeek || 1) !== Number(state.league && state.league.currentWeek || 1)) return false;

  // Bench/IR do NOT control the matchup clock. Once every starter on both
  // teams is FINAL, the fantasy matchup is complete and automatic polling stops.
  const summary = battleStarterStatusSummary_(homeRoster, awayRoster);
  return !summary.complete;
}

function battleFantasyCastModeLabel_(homeRoster, awayRoster) {
  const summary = battleStarterStatusSummary_(homeRoster, awayRoster);
  if (summary.hasLive) return 'LIVE FANTASYCAST';
  if (summary.complete) return 'COMPLETED FANTASYCAST';
  if (summary.anyStarted) return 'FANTASYCAST';
  return 'FANTASYCAST PREVIEW';
}

function renderBattleFantasyCast_(match, homeRoster, awayRoster, week, homeData = null, awayData = null) {
  const container = document.getElementById('battleFantasyCast');
  if (!container) return;

  const home = state.teamMap.get(Number(match.homeTeamId));
  const away = state.teamMap.get(Number(match.awayTeamId));
  const homeLineup = normalizeBattleLineup_(homeRoster);
  const awayLineup = normalizeBattleLineup_(awayRoster);

  const homeProjection = Number.isFinite(Number(homeData && homeData.teamProjectedPoints))
    ? Number(homeData.teamProjectedPoints)
    : rosterProjectionTotal_(homeLineup.starters);
  const awayProjection = Number.isFinite(Number(awayData && awayData.teamProjectedPoints))
    ? Number(awayData.teamProjectedPoints)
    : rosterProjectionTotal_(awayLineup.starters);
  // The roster total can miss players the matchup endpoint already counted (it showed 0.00 next to a 38.25 card).
  // Both are ESPN values, so show the larger and let the two views agree.
  const homeScore = Math.max(Number.isFinite(Number(homeData && homeData.teamFantasyPoints)) ? Number(homeData.teamFantasyPoints) : 0, Number(match.homeScore || 0));
  const awayScore = Math.max(Number.isFinite(Number(awayData && awayData.teamFantasyPoints)) ? Number(awayData.teamFantasyPoints) : 0, Number(match.awayScore || 0));
  const chance = battleWinChance_(homeScore, awayScore, homeProjection, awayProjection);
  const starterStatus = battleStarterStatusSummary_(homeRoster, awayRoster);
  const hasLive = starterStatus.hasLive;
  const isComplete = starterStatus.complete;
  const anyStarted = starterStatus.anyStarted;

  const homeStarters = homeLineup.starters.filter(Boolean);
  const awayStarters = awayLineup.starters.filter(Boolean);
  const homeRemaining = battleRemainingProjection_(homeStarters);
  const awayRemaining = battleRemainingProjection_(awayStarters);
  const benchCount = Math.max(homeLineup.bench.length, awayLineup.bench.length);
  const statusWord = isComplete ? 'COMPLETED' : anyStarted ? 'IN PROGRESS' : 'SCHEDULED';

  // Bench stays collapsed until opened, and is omitted when nobody is benched.
  const benchMarkup = benchCount
    ? `
      <button type="button" class="fantasycast-bench-toggle" data-fantasycast-bench aria-expanded="${state.battleBenchOpen ? 'true' : 'false'}">
        <span>BENCH · ${benchCount} PLAYER${benchCount === 1 ? '' : 'S'}</span>
        <strong>${state.battleBenchOpen ? 'Hide ▴' : 'Show ▾'}</strong>
      </button>
      <div class="fantasycast-lineups fantasycast-bench"${state.battleBenchOpen ? '' : ' hidden'}>
        ${Array.from({ length: benchCount }, (_, index) =>
          fantasyCastMatchupRow_(
            homeLineup.bench[index] || null,
            awayLineup.bench[index] || null,
            'BENCH'
          )
        ).join('')}
      </div>
    `
    : '';

  container.innerHTML = `
    <div class="fantasycast-shell">
      <div class="fantasycast-topbar">
        <div>
          <span class="fantasycast-live-dot"></span>
          <strong>${battleFantasyCastModeLabel_(homeRoster, awayRoster)} · WEEK ${week} · ${statusWord}</strong>
        </div>

        <div class="fantasycast-topbar-actions">
          ${isComplete ? '' : '<span>Auto refresh 60 sec</span>'}
          <button type="button" class="fantasycast-refresh-button" data-fantasycast-refresh aria-label="Refresh FantasyCast now">
            <span>Refresh</span>
            <strong>↻</strong>
          </button>
          <button type="button" class="fantasycast-hide-button" data-fantasycast-close aria-label="Hide FantasyCast">
            <span>Hide</span>
            <strong>×</strong>
          </button>
        </div>
      </div>

      <div class="fantasycast-scoreboard">
        ${fantasyCastTeamHeader_(home, homeScore, homeProjection, 'left', castTeamPerformance_(homeLineup.starters, homeScore), homeScore + homeRemaining)}
        <div class="fantasycast-center">
          <span>${isComplete ? 'FINAL' : 'CHANCE TO WIN'}</span>
          <strong>${isComplete ? `${number2(homeScore)} <em>VS</em> ${number2(awayScore)}` : `${chance.home}% <em>VS</em> ${chance.away}%`}</strong>
          ${isComplete ? '' : `<div class="fantasycast-winbar" aria-label="Chance to win"><span style="width:${chance.home}%"></span></div>`}
        </div>
        ${fantasyCastTeamHeader_(away, awayScore, awayProjection, 'right', castTeamPerformance_(awayLineup.starters, awayScore), awayScore + awayRemaining)}
      </div>

      <div class="fantasycast-summary">
        ${fantasyCastSummary_(homeScore, battleStartersLeft_(homeStarters), homeRemaining, 'left', battleTeamTouchdowns_(homeStarters))}
        ${fantasyCastSummary_(awayScore, battleStartersLeft_(awayStarters), awayRemaining, 'right', battleTeamTouchdowns_(awayStarters))}
      </div>

      <div class="fantasycast-lineup-head">
        <span>${escapeHtml(home ? home.name : 'Home')}</span>
        <strong>STARTERS</strong>
        <span>${escapeHtml(away ? away.name : 'Away')}</span>
      </div>

      <div class="fantasycast-lineups">
        ${BATTLE_STARTER_SLOT_ORDER.map((slot, index) =>
          fantasyCastMatchupRow_(
            homeLineup.starters[index] || null,
            awayLineup.starters[index] || null,
            slot
          )
        ).join('')}
      </div>

      ${benchMarkup}
    </div>
  `;

  container.classList.add('is-open');

  applyCastMotion_(container, match, week, { homeScore, awayScore, chance, home, away });

  const closeButton = container.querySelector('[data-fantasycast-close]');
  if (closeButton) {
    closeButton.addEventListener('click', () => hideBattleFantasyCast_());
  }

  const benchToggle = container.querySelector('[data-fantasycast-bench]');
  if (benchToggle) {
    benchToggle.addEventListener('click', () => {
      state.battleBenchOpen = !state.battleBenchOpen;

      const bench = container.querySelector('.fantasycast-bench');
      if (bench) bench.hidden = !state.battleBenchOpen;

      benchToggle.setAttribute('aria-expanded', state.battleBenchOpen ? 'true' : 'false');
      const label = benchToggle.querySelector('strong');
      if (label) label.textContent = state.battleBenchOpen ? 'Hide ▴' : 'Show ▾';
    });
  }

  const refreshButton = container.querySelector('[data-fantasycast-refresh]');
  if (refreshButton) {
    refreshButton.addEventListener('click', () => {
      state.battleCastCache.clear();
      loadBattleFantasyCast_(true);
    });
  }

  updateBattleCastSelectionUi_();
}

// Touchdowns across a team's starters. null when the API sent no count for any
// of them, which the panel shows as "TD n/a" instead of a misleading 0.
function battleTeamTouchdowns_(starters) {
  let known = false;
  let total = 0;

  starters.forEach(player => {
    const count = battlePlayerTouchdowns_(player);
    if (count == null) return;
    known = true;
    total += count;
  });

  return known ? total : null;
}

function fantasyCastSummary_(score, left, remaining, side, touchdowns) {
  // The dot travels with the count so a narrow box never strands it on the previous line.
  const td = touchdowns == null
    ? ' <span class="fantasycast-td-part">· <span class="fantasycast-td-na" title="The roster API did not send touchdown counts. Run battleDebugRoster() in the console.">TD n/a</span></span>'
    : ` <span class="fantasycast-td-part">· <b>${touchdowns}</b> TD</span>`;

  return `<div class="fantasycast-summary-${side}"><b>${number2(score)}</b> in the bank · <b>${left}</b> player${left === 1 ? '' : 's'} yet to play · <b>${remaining.toFixed(1)}</b> projected left${td}</div>`;
}

function fantasyCastTeamHeader_(team, score, projection, side, perf, projFinal) {
  return `
    <div class="fantasycast-team fantasycast-team-${side}${team && battleTdTakeTeamFlash_(team.id) ? ' is-td' : ''}">
      <img class="${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="" ${teamIconFallbackAttr(team)}>
      <div>
        <strong>${escapeHtml(team ? team.name : 'Unknown Team')}</strong>
        <span>${escapeHtml(team ? ownerText(team) : '')}</span>
        <div class="fantasycast-score${perf ? ` perf-${perf.tier}` : ''}"${perf ? ` title="${escapeAttr(`${perf.delta >= 0 ? '+' : '−'}${Math.abs(perf.delta).toFixed(1)} vs about ${perf.expected.toFixed(1)} projected by now`)}"` : ''}>${number2(score)}</div>${perf ? `<span class="fc-sr">team ${castPerfWords_(perf, true)}</span>` : ''}
        <small>${projection > 0 ? `PROJ ${projection.toFixed(1)}` : 'PROJECTION PENDING'}${projection > 0 && projFinal != null ? ` <em>· proj final ${projFinal.toFixed(1)}</em>` : ''}</small>
      </div>
    </div>
  `;
}

function normalizeBattleLineup_(roster) {
  const players = Array.isArray(roster) ? roster.slice() : [];
  const starters = players.filter(player => !isBattleBenchPlayer_(player));
  const bench = players.filter(player => isBattleBenchPlayer_(player) && !isBattleIrPlayer_(player));

  const used = new Set();
  const orderedStarters = BATTLE_STARTER_SLOT_ORDER.map(slot => {
    const index = starters.findIndex((player, i) => !used.has(i) && battleSlotMatches_(player, slot));
    if (index < 0) return null;
    used.add(index);
    return starters[index];
  });

  // If ESPN uses an unfamiliar slot label, do not lose the player.
  starters.forEach((player, index) => {
    if (used.has(index)) return;
    const empty = orderedStarters.findIndex(value => value == null);
    if (empty >= 0) orderedStarters[empty] = player;
  });

  return { starters: orderedStarters, bench };
}

function battleSlotMatches_(player, expected) {
  const slot = String(player && (player.lineupSlot || player.slot || '') || '').toUpperCase();
  const pos = String(player && player.position || '').toUpperCase();

  if (expected === 'FLEX') {
    return ['FLEX', 'RB/WR/TE', 'WR/RB/TE', 'OP'].includes(slot);
  }
  if (expected === 'D/ST') {
    return ['D/ST', 'DST', 'DEF'].includes(slot) || ['D/ST', 'DST', 'DEF'].includes(pos);
  }
  return slot === expected || (!slot && pos === expected);
}

function isBattleBenchPlayer_(player) {
  const slot = String(player && (player.lineupSlot || player.slot || '') || '').toUpperCase();
  return ['BE', 'BENCH', 'IR', 'RES', 'RESERVE'].includes(slot);
}

function isBattleIrPlayer_(player) {
  const slot = String(player && (player.lineupSlot || player.slot || '') || '').toUpperCase();
  return ['IR', 'RES', 'RESERVE'].includes(slot);
}

function fantasyCastMatchupRow_(left, right, slot) {
  return `
    <div class="fantasycast-row">
      ${fantasyCastPlayer_(left, 'left')}
      <div class="fantasycast-slot">${escapeHtml(slot)}</div>
      ${fantasyCastPlayer_(right, 'right')}
    </div>
  `;
}

function fantasyCastPlayer_(player, side) {
  if (!player) {
    return `<div class="fantasycast-player fantasycast-player-${side} is-empty"><span>Empty</span></div>`;
  }

  const actual = battlePlayerActualPoints_(player);
  const projection = battlePlayerProjection_(player);
  const perf = castPlayerPerformance_(player);
  const isLiveGame = perf && perf.progress != null && perf.progress < 1;
  const status = battlePlayerStatusLabel_(player);
  const opponent = battlePlayerOpponent_(player);
  const injury = String(player.injuryStatus || '').toUpperCase();
  const touchdowns = battlePlayerTouchdowns_(player);
  const tdBadge = touchdowns > 0
    ? `<b class="fantasycast-td" title="${escapeAttr(`${touchdowns} touchdown${touchdowns === 1 ? '' : 's'}`)}">${touchdowns} TD</b>`
    : '';
  const tdFresh = battleTdTakePlayerFlash_(player.playerId) ? ' is-td-fresh' : '';
  const statLine = battleStatLine_(player);

  const injuryShort = { QUESTIONABLE: 'Q', DOUBTFUL: 'D', INJURY_RESERVE: 'IR', SUSPENSION: 'SUSP' };
  const injuryBadge = injury && !['ACTIVE', 'NORMAL', 'HEALTHY'].includes(injury)
    ? `<b class="fantasycast-injury${injury === 'OUT' ? ' is-out' : ''}" title="${escapeAttr(injury)}">${escapeHtml(injuryShort[injury] || injury)}</b>`
    : '';

  return `
    <div class="fantasycast-player fantasycast-player-${side}${tdFresh}">
      <div class="fantasycast-player-main">
        <strong>${escapeHtml(player.name || 'Unknown Player')}</strong>
        ${tdBadge}${injuryBadge}
        <span>${escapeHtml(player.proTeam || player.proTeamAbbrev || '')}${opponent ? ` · ${escapeHtml(opponent)}` : ''}</span>
        ${statLine ? `<em class="fantasycast-statline">${escapeHtml(statLine)}</em>` : ''}
        <small class="${status.className}">${escapeHtml(status.text)}</small>
      </div>
      <div class="fantasycast-player-score">
        <strong${perf ? ` class="perf-${perf.tier}" title="${escapeAttr(castPerfTitle_(perf, projection, actual))}"` : (actual == null && ['LIVE', 'IN_PROGRESS', 'FINAL', 'POST'].includes(battlePlayerGameStatus_(player)) ? ' title="ESPN has not reported this player\'s points yet"' : '')}>${actual == null ? '--' : actual.toFixed(1)}</strong>
        <span>${projection == null ? 'PROJ --' : `PROJ ${projection.toFixed(1)}`}</span>${perf ? `<span class="fc-sr">${castPerfWords_(perf, isLiveGame)}</span>` : ''}
      </div>
    </div>
  `;
}

function battlePlayerActualPoints_(player) {
  const candidates = [
    player.fantasyPoints, player.points, player.actualPoints,
    player.currentPoints, player.score, player.totalPoints
  ];
  for (const value of candidates) {
    if (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

function battlePlayerProjection_(player) {
  const candidates = [
    player.projectedPoints, player.projection, player.projectedScore,
    player.projectedFantasyPoints, player.seasonProjectedPoints
  ];
  for (const value of candidates) {
    if (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

/* ---------- FantasyCast: performance vs projection (green above / neutral on track / red below) ---------- */
// "On track" is a BAND around the projection, not a single number: the larger of 2 points or 15% of the projection.
const CAST_TOLERANCE_MIN = 2;
const CAST_TOLERANCE_PCT = 0.15;
function castTolerance_(projection) { return Math.max(CAST_TOLERANCE_MIN, Math.abs(projection) * CAST_TOLERANCE_PCT); }

// Share of a game that has been played (0..1), from the live quarter and clock. null = in progress but unknown.
function castGameProgress_(player) {
  const status = battlePlayerGameStatus_(player);
  if (status === 'FINAL' || status === 'POST') return 1;
  if (status !== 'LIVE' && status !== 'IN_PROGRESS') return 0;
  const period = Number(player.period || player.quarter || 0);
  if (!(period >= 1)) return null;
  if (period >= 5) return 1;                                  // overtime: regulation is complete
  const clock = String(player.gameClock || player.clock || '').split(':');
  const left = clock.length === 2 ? Number(clock[0]) * 60 + Number(clock[1]) : Number(clock[0]);
  if (!Number.isFinite(left)) return null;
  const elapsed = (period - 1) * 900 + (900 - Math.min(900, Math.max(0, left)));
  return Math.min(1, Math.max(0, elapsed / 3600));
}

// Dynamic: the bar a live player is measured against rises as the game goes on (projection x share played).
function castPerformance_(actual, projection, progress) {
  if (actual == null || projection == null || !(projection > 0)) return null;
  const tolerance = castTolerance_(projection);
  if (progress == null) {
    // In progress but no clock: only celebrate a player who has ALREADY beaten the whole projection; never show red.
    const delta = actual - projection;
    return { tier: delta >= tolerance ? 'above' : 'even', delta, expected: projection, progress: null, tolerance };
  }
  if (!(progress > 0)) return null;                           // not started
  const expected = projection * progress;
  const delta = actual - expected;
  return { tier: delta > tolerance ? 'above' : delta < -tolerance ? 'below' : 'even', delta, expected, progress, tolerance };
}

function castPlayerPerformance_(player) {
  return castPerformance_(battlePlayerActualPoints_(player), battlePlayerProjection_(player), castGameProgress_(player));
}

// Same idea for the whole team: total so far vs what its started starters were projected to have by now.
function castTeamPerformance_(starters, score) {
  let expected = 0;
  (starters || []).filter(Boolean).forEach(player => {
    const projection = battlePlayerProjection_(player);
    if (projection == null || !(projection > 0)) return;
    const progress = castGameProgress_(player);
    if (progress === 0) return;                               // has not kicked off: nothing expected yet
    if (progress == null) { expected += battlePlayerActualPoints_(player) || 0; return; }   // unknown pace: neutral
    expected += projection * progress;
  });
  if (!(expected > 0)) return null;
  const tolerance = Math.max(5, expected * 0.10);
  const delta = Number(score) - expected;
  return { tier: delta > tolerance ? 'above' : delta < -tolerance ? 'below' : 'even', delta, expected, tolerance };
}

function castPerfWords_(perf, live) {
  if (!perf) return '';
  const phrases = live
    ? { above: 'ahead of pace', below: 'behind pace', even: 'on pace' }
    : { above: 'above projection', below: 'below projection', even: 'near projection' };
  return phrases[perf.tier];
}
function castPerfTitle_(perf, projection, actual) {
  if (!perf) return '';
  const sign = perf.delta >= 0 ? '+' : '−';
  if (perf.progress == null) return perf.tier === 'above' ? `Already above the full projection of ${projection.toFixed(1)}` : `In progress. Projection ${projection.toFixed(1)}`;
  if (perf.progress >= 1) return `${sign}${Math.abs(perf.delta).toFixed(1)} vs projection of ${projection.toFixed(1)}`;
  return `${actual.toFixed(1)} so far vs about ${perf.expected.toFixed(1)} expected by now (${sign}${Math.abs(perf.delta).toFixed(1)}). Projection ${projection.toFixed(1)}`;
}

function rosterProjectionTotal_(starters) {
  return starters.reduce((sum, player) => sum + (battlePlayerProjection_(player) || 0), 0);
}

function battlePlayerGameStatus_(player) {
  return String(
    player.gameStatus || player.proGameStatus || player.status || player.gameState || ''
  ).toUpperCase();
}

function battleHasLivePlayers_(players) {
  return players.some(player => ['LIVE', 'IN_PROGRESS'].includes(battlePlayerGameStatus_(player)));
}

function battlePlayerStatusLabel_(player) {
  const status = battlePlayerGameStatus_(player);
  const clock = player.gameClock || player.clock || '';
  const period = player.period || player.quarter || '';

  if (status === 'LIVE' || status === 'IN_PROGRESS') {
    return { text: `LIVE${period ? ` · Q${period}` : ''}${clock ? ` ${clock}` : ''}`, className: 'is-live' };
  }
  if (status === 'FINAL' || status === 'POST') {
    return { text: 'Completed', className: 'is-final' };
  }

  const kickoff = player.kickoff || player.gameTime || player.startTime || '';
  if (kickoff) {
    const date = new Date(kickoff);
    if (!Number.isNaN(date.getTime())) {
      const day = date.toLocaleDateString('en-US', { weekday: 'short' });
      const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      return { text: `${day} ${time}`, className: 'is-upcoming' };
    }
  }

  return { text: 'Upcoming', className: 'is-upcoming' };
}

function battlePlayerOpponent_(player) {
  const opponent = player.opponent || player.opponentAbbrev || player.proOpponent || '';
  if (!opponent) return '';
  const away = player.isAway === true || String(player.homeAway || '').toUpperCase() === 'AWAY';
  return `${away ? '@' : 'vs'} ${opponent}`;
}

function battleWinChance_(homeScore, awayScore, homeProjection, awayProjection) {
  const homeBase = Math.max(0, Number(homeScore || 0)) + Math.max(0, Number(homeProjection || 0));
  const awayBase = Math.max(0, Number(awayScore || 0)) + Math.max(0, Number(awayProjection || 0));
  const total = homeBase + awayBase;

  if (total <= 0) return { home: 50, away: 50 };

  const home = Math.max(5, Math.min(95, Math.round((homeBase / total) * 100)));
  return { home, away: 100 - home };
}

function getMatchupStory(match, week) {
  const key = storylineKey(week, match.homeTeamId, match.awayTeamId);
  const manual = MATCHUP_STORYLINES[key];

  if (manual) return manual;

  const home = state.teamMap.get(Number(match.homeTeamId));
  const away = state.teamMap.get(Number(match.awayTeamId));

  return buildDefaultStory(home, away, week);
}

function buildDefaultStory(home, away, week) {
  const homeDivision = Number(home && home.divisionId);
  const awayDivision = Number(away && away.divisionId);

  const sameConference =
    Number.isFinite(homeDivision) &&
    Number.isFinite(awayDivision) &&
    homeDivision === awayDivision;

  const title =
    `${home ? home.name : 'Team'} vs ${away ? away.name : 'Team'}`;

  const homeStanding =
    getStandingForTeam_(home && home.id);

  const awayStanding =
    getStandingForTeam_(away && away.id);

  const homeRank = safeRank_(homeStanding);
  const awayRank = safeRank_(awayStanding);

  const homeRecord =
    homeStanding
      ? `${Number(homeStanding.wins || 0)}-${Number(homeStanding.losses || 0)}`
      : '';

  const awayRecord =
    awayStanding
      ? `${Number(awayStanding.wins || 0)}-${Number(awayStanding.losses || 0)}`
      : '';

  let eyebrow = `Week ${week} Battle`;
  let tag =
    sameConference
      ? 'Conference Clash'
      : 'Cross-Conference Battle';

  let reason;

  if (homeRank <= 4 && awayRank <= 4) {
    eyebrow = 'Contender Showdown';
    tag = 'Top Teams Collide';
    reason =
      `${home ? home.name : 'Team'} (${homeRecord}) and ` +
      `${away ? away.name : 'Team'} (${awayRecord}) enter Week ${week} ` +
      `as two of the league's top contenders.`;
  } else if (sameConference) {
    eyebrow = 'Conference Race';
    tag = 'Conference Clash';
    reason =
      `A Week ${week} conference matchup with direct positioning and ` +
      `bragging rights in the ${home && home.division ? home.division : 'conference'} race.`;
  } else if (
    (home && home.defendingChampion) ||
    (away && away.defendingChampion)
  ) {
    eyebrow = 'Champion Watch';
    tag = 'Defending Champion';
    reason =
      `The defending champion is back in the spotlight for Week ${week}, ` +
      `but this matchup earned its place based on the overall weekly matchup ranking.`;
  } else {
    reason =
      `A Week ${week} matchup selected automatically from standings, ` +
      `records, scoring strength, and weekly stakes in the Zenni Cup race.`;
  }

  return {
    featured: false,
    eyebrow,
    title,
    subtitle: title,
    reason,
    tag
  };
}

function storylineKey(week, firstTeamId, secondTeamId) {
  const ids = [Number(firstTeamId), Number(secondTeamId)].sort((a, b) => a - b);
  return `${Number(week)}:${ids[0]}-${ids[1]}`;
}

function animateBattleEntrance() {
  if(document.hidden || (p4IsPost_(state.selectedWeek) && !p4Motion_())) return;
  document.querySelectorAll('.battle-fighter').forEach(element => {
    element.classList.remove('battle-entered');
  });

  requestAnimationFrame(() => {
    document.querySelectorAll('.battle-fighter').forEach(element => {
      element.classList.add('battle-entered');
    });
  });
}

function startBattleFightLoop_() {
  stopBattleFightLoop_();
  if(p4IsPost_(state.selectedWeek) && !p4Motion_()) return;

  if (window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const stage = document.querySelector('#battleFeatured .motw-stage');

  if (!stage || state.activeView !== 'battle') {
    return;
  }

  battleAnimationState.activeStage = stage;
  battleAnimationState.cycle += 1;

  // First fight happens quickly after the entrance settles.
  runBattleFightSequence_(stage);

  // Then let the arena breathe before repeating.
  battleAnimationState.timer = window.setInterval(() => {
    if (
      state.activeView !== 'battle' ||
      !stage.isConnected ||
      battleAnimationState.activeStage !== stage
    ) {
      stopBattleFightLoop_();
      return;
    }

    runBattleFightSequence_(stage);
  }, 7600);
}

function stopBattleFightLoop_() {
  if (battleAnimationState.timer) {
    window.clearInterval(battleAnimationState.timer);
    battleAnimationState.timer = null;
  }

  if (battleAnimationState.sequenceTimer) {
    window.clearTimeout(battleAnimationState.sequenceTimer);
    battleAnimationState.sequenceTimer = null;
  }

  const stage = battleAnimationState.activeStage;

  if (stage && stage.isConnected) {
    clearBattleFightClasses_(stage);
  }

  battleAnimationState.activeStage = null;
}

function clearBattleFightClasses_(stage) {
  if (!stage) return;

  stage.classList.remove(
    'fight-staredown',
    'fight-charge',
    'fight-impact',
    'fight-recoil',
    'fight-reset'
  );
}

function runBattleFightSequence_(stage) {
  if (
    !stage ||
    !stage.isConnected ||
    state.activeView !== 'battle'
  ) {
    return;
  }

  if (battleAnimationState.sequenceTimer) {
    window.clearTimeout(battleAnimationState.sequenceTimer);
    battleAnimationState.sequenceTimer = null;
  }

  clearBattleFightClasses_(stage);

  const phase = (className, delay, next) => {
    battleAnimationState.sequenceTimer = window.setTimeout(() => {
      if (
        !stage.isConnected ||
        state.activeView !== 'battle' ||
        battleAnimationState.activeStage !== stage
      ) {
        return;
      }

      clearBattleFightClasses_(stage);

      if (className) {
        stage.classList.add(className);
      }

      if (typeof next === 'function') {
        next();
      }
    }, delay);
  };

  stage.classList.add('fight-staredown');

  phase('fight-charge', 850, () => {
    phase('fight-impact', 520, () => {
      triggerBattleImpactParticles_(stage);

      phase('fight-recoil', 320, () => {
        phase('fight-reset', 560, () => {
          phase('', 650);
        });
      });
    });
  });
}

function triggerBattleImpactParticles_(stage) {
  const impact = stage.querySelector('.battle-impact');
  if (!impact) return;

  impact.classList.remove('impact-burst');

  // Force reflow so each fight can replay the burst animation.
  void impact.offsetWidth;

  impact.classList.add('impact-burst');

  window.setTimeout(() => {
    impact.classList.remove('impact-burst');
  }, 900);
}

function renderStandingsPreview() {
  const container = document.getElementById('standingsPreview');
  if (!container) return;

  const rows = state.standings.slice().sort((a, b) => {
    const rankA = a.overallRank == null ? 999 : Number(a.overallRank);
    const rankB = b.overallRank == null ? 999 : Number(b.overallRank);
    return rankA - rankB;
  });

  const previewRows = rows.length >= 4 ? [rows[0], rows[1], rows[2], rows[rows.length - 1]] : rows;

  if (!previewRows.length) {
    container.innerHTML = '<div class="error-panel">Standings preview is not available yet.</div>';
    return;
  }

  container.innerHTML = `
    <div class="standings-preview-head">
      <span>Team</span>
      <span>W-L</span>
      <span>PF</span>
    </div>
    ${previewRows.map((row, index) => {
      const team = state.teamMap.get(Number(row.teamId));
      const rankLabel = row.overallRank == null ? (index === previewRows.length - 1 && previewRows.length > 3 ? state.teams.length : '--') : row.overallRank;
      return `
        <div class="standings-preview-row ${index === 0 ? 'is-top' : ''}">
          <div class="standings-preview-teamwrap">
            <div class="standings-preview-rank">${escapeHtml(String(rankLabel))}</div>
            <img loading="lazy" decoding="async" class="standing-logo custom-team-icon ${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="" ${teamIconFallbackAttr(team)}>
            <div class="standing-name">
              <strong>${escapeHtml(row.teamName)}</strong>
              <span>${escapeHtml(team ? ownerText(team) : '')}</span>
            </div>
          </div>
          <div class="standings-mini-record">${row.wins}-${row.losses}</div>
          <div class="standings-mini-pf">${number2(row.pointsFor)}</div>
        </div>
      `;
    }).join('')}
  `;
}

/* =========================================================
   STANDINGS V5: hero timeline, live insights, ESPN seeds, bracket, motion
   ========================================================= */
const STANDINGS_BASELINE_KEY = R10C_BROWSER_SCOPE + 'ZENNI_FANTASY_STANDINGS_BASELINE_V1';

// What is actually finished? Observed from ESPN's own W-L-T records, not assumed.
// (ESPN's latestScoringPeriod flips to the NEXT week before kickoff, so it cannot be used for this.)
function getLastCompletedWeek_() {
  const rows = Array.isArray(state.standings) ? state.standings : [];
  const played = rows.map(row => Number(row.wins || 0) + Number(row.losses || 0) + Number(row.ties || 0));
  return played.length ? Math.max(0, ...played) : 0;
}

// A week is final if every team has played it, or ESPN has already named a winner in every matchup.
function isWeekFinal_(week, data) {
  const matchups = data && Array.isArray(data.matchups) ? data.matchups : [];
  return matchups.length > 0 && matchups.every(match => String(match && match.status || '').toUpperCase() === 'FINAL');
}

function stGames_(row) { return Number(row.wins || 0) + Number(row.losses || 0) + Number(row.ties || 0); }
function stPct_(row) { const g = stGames_(row); return g ? (Number(row.wins || 0) + Number(row.ties || 0) / 2) / g : 0; }
function stCompare_(a, b) {
  return (stPct_(b) - stPct_(a)) || (Number(b.pointsFor || 0) - Number(a.pointsFor || 0)) || String(a.teamName || '').localeCompare(String(b.teamName || ''));
}
function stStreak_(row) {
  const m = /^([WLT])(\d+)$/i.exec(String(row.streak || ''));
  return m ? { type: m[1].toUpperCase(), len: Number(m[2]) } : { type: '', len: 0 };
}
function stRecord_(row) { return `${Number(row.wins || 0)}-${Number(row.losses || 0)}-${Number(row.ties || 0)}`; }
// Teams that skip round 1: everyone beyond the largest power of two plays in.
function stByes_(n) { const full = Math.pow(2, Math.floor(Math.log2(Math.max(1, n)))); return n - (n - full) * 2; }

function buildStandingsModel_() {
  const rows = (Array.isArray(state.standings) ? state.standings : []).map(row => Object.assign({}, row));
  const league = state.league || {};
  const playoffTeams = Number(league.playoffTeams || 0);
  const through = getLastCompletedWeek_();

  rows.forEach(row => { row.team = state.teamMap.get(Number(row.teamId)); row.seed = null; });

  // Conference rank: ESPN-derived divisionRank when complete, otherwise computed.
  [0, 1].forEach(conf => {
    const group = rows.filter(row => Number(row.divisionId) === conf);
    const useBackend = group.length > 0 && group.every(row => row.divisionRank != null && Number.isFinite(Number(row.divisionRank)));
    const sorted = group.slice().sort(useBackend
      ? (a, b) => Number(a.divisionRank) - Number(b.divisionRank)
      : (through > 0 ? stCompare_ : (a, b) => Number(a.teamId) - Number(b.teamId)));
    sorted.forEach((row, index) => { row.crank = index + 1; });
  });

  // Seeds: ESPN's own playoffSeed when it is a clean 1..N, else a rule that reproduces ESPN's bracket:
  // conference leaders take seeds 1-2, everyone else by record then points, top N make the field.
  let seedSource = 'none';
  if (through > 0 && playoffTeams > 0) {
    const espn = rows.filter(row => Number(row.playoffSeed) >= 1 && Number(row.playoffSeed) <= playoffTeams);
    const unique = new Set(espn.map(row => Number(row.playoffSeed)));
    if (espn.length === playoffTeams && unique.size === playoffTeams) {
      espn.forEach(row => { row.seed = Number(row.playoffSeed); });
      seedSource = 'espn';
    } else {
      const leaders = [0, 1]
        .map(conf => rows.filter(row => Number(row.divisionId) === conf).sort(stCompare_)[0])
        .filter(Boolean).sort(stCompare_);
      const rest = rows.filter(row => !leaders.includes(row)).sort(stCompare_);
      leaders.forEach((row, index) => { if (index < playoffTeams) row.seed = index + 1; });
      rest.slice(0, Math.max(0, playoffTeams - leaders.length)).forEach((row, index) => { row.seed = leaders.length + index + 1; });
      seedSource = 'derived';
    }
  }

  const bySeed = new Map();
  rows.forEach(row => { if (row.seed != null) bySeed.set(row.seed, row); });
  const out = rows.filter(row => row.seed == null).sort(stCompare_);
  return {
    rows, through, playoffTeams, seedSource, bySeed,
    pfMax: Math.max(0, ...rows.map(row => Number(row.pointsFor || 0))),
    firstOut: out[0] || null,
    byConf: { 0: rows.filter(r => Number(r.divisionId) === 0).sort((a, b) => a.crank - b.crank), 1: rows.filter(r => Number(r.divisionId) === 1).sort((a, b) => a.crank - b.crank) }
  };
}

/* ---------- Playoff odds: schedule-based Monte Carlo estimate (NOT ESPN official) ---------- */
const ST_ODDS_TRIALS = 6000;
const stOddsState_ = { key: '', result: null, loading: false, error: '', token: 0 };

function stOddsSignature_(model) {
  if (!model || model.playoffTeams !== 8 || model.rows.length !== 12) return '';
  return [model.through, Number(state.league && state.league.regularSeasonWeeks || 14),
    ...model.rows.slice().sort((a,b) => Number(a.teamId)-Number(b.teamId))
      .map(r => [r.teamId, r.divisionId, r.seed, r.wins, r.losses, r.ties, Number(r.pointsFor || 0).toFixed(2)].join(':'))
  ].join('|');
}

// Reproducible RNG: refreshing the same standings and schedule never makes odds jump.
function stOddsRandom_(seed) {
  let x = seed >>> 0;
  return () => {
    x += 0x6D2B79F5;
    let t = x;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function stOddsNormal_(random) {
  return Math.sqrt(-2 * Math.log(Math.max(1e-10, random()))) * Math.cos(2 * Math.PI * random());
}

function stOddsSimulate_(model, weeks) {
  const teams = model.rows.slice();
  const ids = teams.map(r => Number(r.teamId));
  const idSet = new Set(ids);
  const remaining = Math.max(0, Number(state.league && state.league.regularSeasonWeeks || 14) - model.through);
  if (idSet.size !== 12 || weeks.length !== remaining) throw new Error('Incomplete season schedule.');
  const schedule = [];
  weeks.forEach((item, offset) => {
    const matches = item.matchups || [];
    const seen = new Set();
    const pairs = [];
    matches.forEach(m => {
      const home = Number(m.homeTeamId), away = Number(m.awayTeamId);
      if (!idSet.has(home) || !idSet.has(away) || home === away || seen.has(home) || seen.has(away)) return;
      seen.add(home); seen.add(away); pairs.push([ids.indexOf(home), ids.indexOf(away)]);
    });
    if (pairs.length !== 6 || seen.size !== 12) {
      throw new Error(`ESPN Week ${model.through + offset + 1} has an incomplete schedule. Cannot calculate reliable odds.`);
    }
    schedule.push(pairs);
  });
  const games = teams.map(stGames_);
  const leagueAvg = teams.reduce((total,r,i) => total + Number(r.pointsFor || 0),0) /
    Math.max(1, games.reduce((a,b) => a+b,0));
  // Shrink observed points per game toward the league average, particularly early in the season.
  const means = teams.map((r,i) => {
    const played = games[i];
    const observed = played ? Number(r.pointsFor || 0) / played : leagueAvg;
    return Math.max(55, Math.min(230, (observed * played + leagueAvg * 3) / (played + 3)));
  });
  // 30-point weekly standard deviation is a transparent modelling assumption, not an ESPN metric.
  const std = 30;
  const seedString = stOddsSignature_(model) + '|' + schedule.map(w => w.map(p=>p.join('-')).join(',')).join('|');
  let hash = 2166136261;
  for (let i = 0; i < seedString.length; i++) hash = Math.imul(hash ^ seedString.charCodeAt(i), 16777619);
  const random = stOddsRandom_(hash);
  const counts = new Array(teams.length).fill(0);
  if (!remaining) {
    teams.forEach((r,i) => { counts[i] = r.seed != null && r.seed <= 8 ? 1 : 0; });
    return { through:model.through, remaining:0, trials:1,
      percentages:Object.fromEntries(teams.map((r,i)=>[Number(r.teamId),counts[i]*100])) };
  }
  const sims = ST_ODDS_TRIALS;
  for (let trial = 0; trial < sims; trial++) {
    const wins = teams.map(r => Number(r.wins || 0));
    const losses = teams.map(r => Number(r.losses || 0));
    const ties = teams.map(r => Number(r.ties || 0));
    const pf = teams.map(r => Number(r.pointsFor || 0));
    schedule.forEach(pairs => pairs.forEach(([a,b]) => {
      const sa = Math.max(0, means[a] + std * stOddsNormal_(random));
      const sb = Math.max(0, means[b] + std * stOddsNormal_(random));
      pf[a] += sa; pf[b] += sb;
      if (Math.abs(sa - sb) < 0.005) { ties[a]++; ties[b]++; }
      else if (sa > sb) { wins[a]++; losses[b]++; }
      else { wins[b]++; losses[a]++; }
    }));
    const rank = (a,b) => {
      const ga = wins[a]+losses[a]+ties[a], gb = wins[b]+losses[b]+ties[b];
      const pa = ga ? (wins[a]+ties[a]/2)/ga : 0;
      const pb = gb ? (wins[b]+ties[b]/2)/gb : 0;
      return pb-pa || pf[b]-pf[a] || ids[a]-ids[b];
    };
    // Follow the same projected field rule as the existing bracket: two division
    // winners, followed by the best remaining teams. This is not ESPN's official odds.
    const divisions = [...new Set(teams.map(r => Number(r.divisionId)))];
    if (divisions.length !== 2) throw new Error('Expected two Zenni League divisions.');
    const leaders = divisions.map(div => teams.map((r,i) => Number(r.divisionId) === div ? i : -1)
      .filter(i => i >= 0).sort(rank)[0]).sort(rank);
    const selected = leaders.concat(teams.map((r,i)=>i).filter(i => !leaders.includes(i)).sort(rank))
      .slice(0, 8);
    selected.forEach(i => counts[i]++);
  }
  return { through: model.through, remaining, trials: sims,
    percentages: Object.fromEntries(teams.map((r,i) => [Number(r.teamId), counts[i] / sims * 100])) };
}

function stSplitRecord_(row, name) {
  // Splits are optional: the current Zenni standings API may not expose them.
  // Never substitute overall record or derive a fictitious split.
  const direct = row[name + 'Record'];
  if (typeof direct === 'string' && /^\d+-\d+(?:-\d+)?$/.test(direct.trim())) return direct.trim();
  const object = direct && typeof direct === 'object' ? direct : null;
  const record = object || (row.records && row.records[name]) || null;
  if (record && typeof record === 'object' && Number.isFinite(Number(record.wins)) && Number.isFinite(Number(record.losses))) {
    return Number(record.wins) + '-' + Number(record.losses) + (Number(record.ties || 0) ? '-' + Number(record.ties) : '');
  }
  if (Number.isFinite(Number(row[name + 'Wins'])) && row[name + 'Wins'] != null &&
      Number.isFinite(Number(row[name + 'Losses'])) && row[name + 'Losses'] != null) {
    return Number(row[name + 'Wins']) + '-' + Number(row[name + 'Losses']) +
      (Number(row[name + 'Ties'] || 0) ? '-' + Number(row[name + 'Ties']) : '');
  }
  return '—';
}

function stCertainStatus_(model, row) {
  const last = Number(state.league?.regularSeasonWeeks || 14);
  const rows = model.rows;
  if (rows.length !== 12 || model.playoffTeams !== 8 || new Set(rows.map(r => Number(r.divisionId))).size !== 2 || !rows.every(r => stGames_(r) === model.through) || model.through >= last) return '';
  const remaining = last - model.through;
  const low = r => Number(r.wins || 0) + Number(r.ties || 0)/2;
  const high = r => low(r) + remaining;
  const others = rows.filter(r => Number(r.teamId) !== Number(row.teamId));
  const cannotWinDivision = others.some(r => Number(r.divisionId) === Number(row.divisionId) && low(r) > high(row));
  if (cannotWinDivision && others.filter(r => low(r) > high(row)).length >= model.playoffTeams) return 'Eliminated';
  if (others.filter(r => high(r) >= low(row)).length <= model.playoffTeams - 3) return 'Clinched';
  return '';
}

function stOddsHtml_(model) {
  const result = stOddsState_.key === stOddsSignature_(model) ? stOddsState_.result : null;
  const status = stOddsState_.loading ? 'Reading remaining ESPN matchups and simulating playoff outcomes…'
    : stOddsState_.error ? escapeHtml(stOddsState_.error)
    : 'Playoff probability estimates load when you open Standings.';
  const total = model.rows.length;
  const sorted = model.rows.slice().sort((a, b) => {
    if (a.seed != null && b.seed != null) return Number(a.seed) - Number(b.seed);
    if (a.seed != null) return -1;
    if (b.seed != null) return 1;
    return stCompare_(a, b);
  });
  const last = Number(state.league && state.league.regularSeasonWeeks || 14);
  const header = `<div class="st-odds-heading st-unified-heading"><div><span class="st-kicker">The playoff race</span><h3>Season Stats &amp; Playoff Chances</h3><p>ESPN season results and independent playoff estimates in one table</p></div><span class="st-odds-method">Top ${model.playoffTeams || 8} of ${total || 12} qualify</span></div>`;
  if (!total) return `${header}<div class="st-odds-status" role="status">Waiting for ESPN standings. No season results are available yet.</div>`;
  const splitsMissing = sorted.some(row => ['division', 'home', 'away'].some(name => stSplitRecord_(row, name) === '—'));
  const myTeam = getMyTeamId_();
  const rows = sorted.map((row, index) => {
    const id = Number(row.teamId);
    const certainty = stCertainStatus_(model,row);
    const raw = certainty ? (certainty === 'Clinched' ? 100 : 0) : result && result.percentages ? Number(result.percentages[id]) : null;
    const valid = raw != null && Number.isFinite(raw);
    const pct = certainty ? raw + '%' : !valid ? '—' : result.remaining
      ? (raw === 0 ? '<0.1%' : raw === 100 ? '>99.9%' : raw.toFixed(1) + '%') : raw.toFixed(0) + '%';
    const cls = !valid ? 'is-pending' : raw >= 75 ? 'is-high' : raw >= 40 ? 'is-mid' : 'is-low';
    const rank = row.seed != null ? Number(row.seed) : index + 1;
    const seedType = model.seedSource === 'espn' ? 'ESPN seed' : 'Projected rank';
    const team = row.team;
    const espnName = String(row.teamName || (team && team.name) || ('Team ' + id)).trim();
    // Historic identity is explicitly labeled; never claim it is ESPN's current name.
    const historicalAlias = id === 12 && /^Team\s*12$/i.test(espnName)
      ? "Jeremy's Scary Team" : '';
    const name = escapeHtml(historicalAlias || espnName);
    const teamSubtext = historicalAlias
      ? 'Historical name · ESPN currently: ' + espnName
      : (team ? ownerText(team) : 'Owner unavailable');
    const streak = stStreak_(row);
    const cut = index === model.playoffTeams ? `<tr class="st-u-cut"><td colspan="10"><span>Playoff cutline · Top ${model.playoffTeams} qualify</span></td></tr>` : '';
    return `${cut}<tr class="st-u-row ${cls} ${row.defendingChampion ? 'is-champ' : ''} ${id === myTeam ? 'is-mine' : ''}" data-team-id="${id}">
      <td class="st-u-rank" data-label="Rank"><span title="${seedType}: ${rank}">${rank}</span></td>
      <td class="st-u-team"><div class="st-u-team-inner">${awardsLogoHtml_(team, 'st-logo')}<div class="st-u-team-copy"><button type="button" class="st-teambtn" data-st-odds-team="${id}">${name}</button><small>${escapeHtml(teamSubtext)}${id === myTeam ? ' · ★ YOU' : ''}</small></div></div></td>
      <td class="st-u-rec" data-label="W-L-T">${stRecord_(row)}</td>
      <td class="st-u-pf" data-label="PF">${number2(Number(row.pointsFor || 0))}</td>
      <td class="st-u-pa" data-label="PA">${number2(Number(row.pointsAgainst || 0))}</td>
      <td class="st-u-div" data-label="DIV">${stSplitRecord_(row, 'division')}</td>
      <td class="st-u-home" data-label="HOME">${stSplitRecord_(row, 'home')}</td>
      <td class="st-u-away" data-label="AWAY">${stSplitRecord_(row, 'away')}</td>
      <td class="st-u-strk" data-label="STRK">${escapeHtml(streak.type ? String(row.streak) : '—')}</td>
      <td class="st-u-chance" data-label="Make playoffs"><div class="st-u-chance-top"><strong>${escapeHtml(pct)}</strong><span class="st-u-chance-label">${certainty || (valid ? 'Estimated' : 'Awaiting model')}</span></div><div class="st-odds-track" aria-hidden="true"><i style="width:${valid ? Math.max(0, Math.min(100, raw)).toFixed(2) : 0}%"></i></div></td>
    </tr>`;
  }).join('');
  const notice = result ? (result.remaining
    ? `${result.trials.toLocaleString()} simulations through Week ${model.through}, using remaining ESPN matchups, current records and points per game. Assumes 30-point weekly scoring variation; does not account for injuries, trades or all ESPN tiebreakers.`
    : 'Regular season complete. Percentages reflect the projected playoff field from available standings, not an official ESPN bracket.')
    : status;
  const retry = stOddsState_.error ? ' <button type="button" data-st-odds-retry="1">Retry simulation</button>' : '';
  return `${header}<div class="st-u-scroll"><table class="st-unified-table"><caption class="st-sr">Season standings and estimated chance of making the playoffs</caption><thead><tr><th scope="col">RK</th><th scope="col">TEAM</th><th scope="col">W-L-T</th><th scope="col">PF</th><th scope="col">PA</th><th scope="col">DIV</th><th scope="col">HOME</th><th scope="col">AWAY</th><th scope="col">STRK</th><th scope="col">MAKE PLAYOFFS %</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="st-u-foot"><span><strong>ESPN data:</strong> Season records, PF, PA, and streak. ${splitsMissing ? 'A dash (—) means the API did not provide that split.' : ''}</span><span><strong>MODEL ESTIMATE:</strong> ${notice}${retry}</span></div>`;
}
function stOddsRender_(model) {
  const box = document.getElementById('stOdds');
  if (!box || !model) return;
  box.innerHTML = stOddsHtml_(model);
}

async function stOddsEnsure_(force = false) {
  const model = state.standingsModel;
  if (!model || model.rows.length !== 12 || model.playoffTeams !== 8) return;
  const key = stOddsSignature_(model);
  if (!key || (stOddsState_.loading && stOddsState_.key === key && !force) || (!force && stOddsState_.key === key && stOddsState_.result)) return;
  const token = ++stOddsState_.token;
  stOddsState_.loading = true; stOddsState_.error = ''; stOddsState_.result = null; stOddsState_.key = key;
  stOddsRender_(model);
  try {
    const last = Number(state.league && state.league.regularSeasonWeeks || 14);
    const weeks = [];
    const pending = [];
    for (let w = model.through + 1; w <= last; w++) pending.push(w);
    // Limit concurrent Apps Script calls so this doesn't slow the live scoreboard.
    let cursor = 0;
    async function worker() {
      while (cursor < pending.length) {
        const week = pending[cursor++];
        const cached = state.weekCache.get(week);
        const data = cached && cached.length === 6 ? {matchups:cached} : await api_('matchups', {week});
        weeks[week - model.through - 1] = {matchups: Array.isArray(data.matchups) ? data.matchups : []};
      }
    }
    await Promise.all([worker(), worker()]);
    if (token !== stOddsState_.token) return;
    const result = stOddsSimulate_(model, weeks);
    stOddsState_.result = result;
    stOddsState_.loading = false;
    stOddsRender_(state.standingsModel || model);
  } catch (error) {
    if (token !== stOddsState_.token) return;
    stOddsState_.loading = false;
    stOddsState_.error = (error && error.message) || 'Could not load the remaining ESPN schedule.';
    stOddsRender_(state.standingsModel || model);
  }
}

/* ---------- snapshots: what changed since the last render / the last visit ---------- */
function stSnapshot_(model) {
  const rows = {};
  model.rows.forEach(row => {
    rows[row.teamId] = { crank: row.crank, seed: row.seed, rec: stRecord_(row), pf: Number(row.pointsFor || 0), pa: Number(row.pointsAgainst || 0), sk: String(row.streak || '') };
  });
  return { through: model.through, rows };
}

function stDiff_(prev, cur) {
  const moves = {}, flash = new Set();
  Object.keys(cur.rows).forEach(id => {
    const p = prev.rows[id], c = cur.rows[id];
    if (!p) return;
    moves[id] = { dRank: p.crank - c.crank };
    if (p.seed !== c.seed) flash.add(id + ':seed');
    if (p.rec !== c.rec) flash.add(id + ':rec');
    if (Math.abs(p.pf - c.pf) > 0.001) { flash.add(id + ':pf'); flash.add(id + ':diff'); }
    if (Math.abs(p.pa - c.pa) > 0.001) { flash.add(id + ':pa'); flash.add(id + ':diff'); }
    if (p.sk !== c.sk) flash.add(id + ':sk');
  });
  const moved = Object.values(moves).some(m => m.dRank !== 0);
  return { moves, flash, changed: moved || flash.size > 0 };
}

function stLoadBaseline_() {
  try {
    const raw = JSON.parse(localStorage.getItem(STANDINGS_BASELINE_KEY) || 'null');
    return raw && raw.rows && Number.isFinite(Number(raw.through)) ? raw : null;
  } catch (error) { return null; }
}
function stSaveBaseline_() {
  try { if (state.standingsPrev && Object.keys(state.standingsPrev.rows).length) localStorage.setItem(STANDINGS_BASELINE_KEY, JSON.stringify(state.standingsPrev)); } catch (error) { /* ignore */ }
}

function stFlash_(id, field) {
  return state.standingsFlash && state.standingsFlash.has(id + ':' + field) && !recapPrefersReducedMotion_() ? ' st-fl' : '';
}
function stIsVisible_() { return state.activeView === 'standings'; }

/* ---------- render ---------- */
const ST_CONF = [{ id: 0, name: 'AFC', color: '#ff7043' }, { id: 1, name: 'NFC', color: '#4bb5ff' }];

function stCrownSvg_() {
  return '<svg class="st-crown" viewBox="0 0 24 24" role="img" aria-label="Defending champion"><path d="M3 19h18l-1.6-11-4.6 4.2L12 5 9.2 12.2 4.6 8z"/></svg>';
}
function stSeedChipHtml_(model, row, extra) {
  if (model.seedSource === 'none') return `<span class="st-seedchip is-none ${extra || ''}">–</span>`;
  if (row.seed == null) return `<span class="st-seedchip is-out ${extra || ''}" title="Outside the playoff field">–</span>`;
  const bye = row.seed <= stByes_(model.playoffTeams);
  return `<span class="st-seedchip ${bye ? 'is-bye' : 'is-play'} ${extra || ''}" title="Seed ${row.seed}">${row.seed}</span>`;
}
function stMoveChipHtml_(id) {
  const move = state.standingsMoves && state.standingsMoves[id];
  if (!move || !move.dRank) return '';
  const up = move.dRank > 0;
  return `<span class="st-mv ${up ? 'is-up' : 'is-down'}" title="Conference rank change"><span aria-hidden="true">${up ? '▲' : '▼'}</span>${Math.abs(move.dRank)}<span class="st-sr"> places ${up ? 'up' : 'down'}</span></span>`;
}

function stRowHtml_(model, row, index) {
  const id = Number(row.teamId), team = row.team;
  const pf = Number(row.pointsFor || 0), pa = Number(row.pointsAgainst || 0), diff = pf - pa;
  const out = model.seedSource !== 'none' && row.seed == null;
  const streak = stStreak_(row);
  const streakClass = streak.type === 'W' ? 'is-w' : streak.type === 'L' ? 'is-l' : 'is-t';
  const owner = team ? ownerText(team) : '';
  const width = model.pfMax > 0 ? (pf / model.pfMax * 100).toFixed(1) : '0';
  const name = escapeHtml(row.teamName || (team && team.name) || 'Team ' + id);
  return `
    <div class="st-row ${row.defendingChampion ? 'is-champ' : ''} ${out ? 'is-out' : ''}" role="row" data-team-id="${id}" style="--n:${index}">
      <div class="st-cell st-seed" role="cell">${stSeedChipHtml_(model, row, stFlash_(id, 'seed'))}</div>
      <div class="st-cell st-team" role="cell">
        ${awardsLogoHtml_(team, 'st-logo')}
        <div class="st-teamtext">
          <span class="st-nameline"><button type="button" class="st-teambtn" data-open-team="${id}">${name}</button>${row.defendingChampion ? stCrownSvg_() : ''}${stMoveChipHtml_(id)}</span>
          <span class="st-owner">${escapeHtml(owner)}</span>
        </div>
      </div>
      <div class="st-cell st-rec" role="cell"><span class="${stFlash_(id, 'rec').trim()}">${stRecord_(row)}</span></div>
      <div class="st-cell st-pf" role="cell" data-label="Points for"><b class="${stFlash_(id, 'pf').trim()}" data-count="${pf.toFixed(2)}">${number2(pf)}</b><div class="st-bar" aria-hidden="true"><i style="width:${width}%"></i></div></div>
      <div class="st-cell st-pa" role="cell" data-label="Against"><span class="${stFlash_(id, 'pa').trim()}">${number2(pa)}</span></div>
      <div class="st-cell st-diff ${diff >= 0 ? 'is-pos' : 'is-neg'}" role="cell" data-label="Diff"><span class="${stFlash_(id, 'diff').trim()}">${diff >= 0 ? '+' : '−'}${number2(Math.abs(diff))}</span></div>
      <div class="st-cell st-strk" role="cell" data-label="Streak"><i class="st-streak ${streakClass} ${stFlash_(id, 'sk').trim()}">${escapeHtml(streak.type ? row.streak : '–')}</i></div>
      <div class="st-cell st-go" aria-hidden="true">›</div>
    </div>`;
}

function stConfCardHtml_(model, conf) {
  const rows = model.byConf[conf.id] || [];
  const inField = rows.filter(row => row.seed != null).length;
  let cutDone = false, body = '';
  rows.forEach((row, index) => {
    if (model.seedSource !== 'none' && row.seed == null && !cutDone && inField > 0) {
      cutDone = true;
      body += '<div class="st-cut" role="presentation">Outside the playoff field</div>';
    }
    body += stRowHtml_(model, row, index);
  });
  const count = model.seedSource === 'none' ? `${rows.length} teams` : `${inField} of ${rows.length} in the playoff field`;
  return `
    <article class="st-card" data-conf="${conf.id}" aria-label="${conf.name} standings">
      <div class="st-card-h"><i style="background:${conf.color}"></i><h3>${conf.name}</h3><span class="st-count">${count}</span></div>
      <div class="st-table" role="table" aria-label="${conf.name} standings table">
        <div class="st-head" role="row">
          <div role="columnheader">Seed</div><div role="columnheader">Team</div><div role="columnheader">W-L-T</div><div role="columnheader">Points for</div><div role="columnheader">Against</div><div role="columnheader">Diff</div><div role="columnheader">Streak</div><div aria-hidden="true"></div>
        </div>
        ${body}
      </div>
    </article>`;
}

function stFmtKickoff_(ms) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).formatToParts(new Date(ms));
    const get = type => (parts.find(p => p.type === type) || {}).value || '';
    return `${get('weekday')} ${get('hour')}:${get('minute')} ${get('dayPeriod')} ET`;
  } catch (error) { return ''; }
}

function renderStandingsTimeline_(model) {
  const box = document.getElementById('stTimeline');
  if (!box) return;
  model = model || state.standingsModel;
  if (!model) return;
  const league = state.league || {};
  const regular = Math.max(1, Number(league.regularSeasonWeeks || 14));
  const playoffCount = Number(league.playoffTeams || 0);
  const playoffRounds = playoffCount === 8 ? 3 : playoffCount === 10 ? 4 : 0;
  const hasPlayoffs = playoffRounds > 0;
  const finalWeek = regular + playoffRounds;
  const through = model.through, upcoming = through + 1;
  const head = through < 1 ? 'Preseason' : through >= finalWeek ? 'Season complete' : `Through week ${through}`;
  let kick = '';
  if (through < finalWeek && state.kickoffMs && state.kickoffMs > Date.now()) kick = `Week ${upcoming} kicks off ${stFmtKickoff_(state.kickoffMs)}`;
  else if (through < 1) kick = 'Rankings begin after week 1';

  let blocks = '';
  for (let w = 1; w <= regular; w++) {
    const cls = [w <= through ? 'is-done' : '', w === upcoming ? 'is-now' : '', state.standingsFreshWeek === w ? 'is-fresh' : ''].join(' ');
    blocks += `<i class="st-block ${cls}" style="--i:${w - 1}" ${w === upcoming ? 'aria-label="Next week"' : ''}>${w}</i>`;
  }
  if (hasPlayoffs) {
    blocks += '<i class="st-block is-gap" aria-hidden="true"></i>';
    for (let w = regular + 1; w <= finalWeek; w++) blocks += `<i class="st-block ${w === finalWeek ? 'is-fin' : 'is-po'} ${w <= through ? 'is-done' : ''}">${w}</i>`;
  }
  box.innerHTML = `
    <div class="st-tl-top"><b class="${state.standingsFreshWeek && !recapPrefersReducedMotion_() ? 'st-fl' : ''}">${head}</b><span>${escapeHtml(kick)}</span></div>
    <div class="st-tl-bar" role="img" aria-label="${escapeAttr(head)} of ${finalWeek} weeks">${blocks}</div>
    <div class="st-tl-lab"><span>Regular season, ${regular} weeks</span>${hasPlayoffs ? `<span><b>Playoffs</b> weeks ${regular + 1} to ${finalWeek}, champion crowned week ${finalWeek}</span>` : ''}</div>`;
  const sub = document.getElementById('stSub');
  if (sub) sub.textContent = hasPlayoffs ? `Where every team stands, and who is on track for the week ${finalWeek} championship.` : 'Where every team stands.';
}

function renderStandingsLegend_(model) {
  const box = document.getElementById('stLegend');
  if (!box) return;
  if (model.seedSource === 'none') { box.innerHTML = ''; return; }
  const regular = Number(state.league && state.league.regularSeasonWeeks || 14);
  const byes = stByes_(model.playoffTeams);
  const note = model.seedSource === 'espn'
    ? `Seeds are ESPN's projection and move until week ${regular}.`
    : `Projected seeds from record, then points. They move until week ${regular}.`;
  box.innerHTML = `
    ${byes ? `<span><span class="st-seedchip is-bye">1</span><span class="st-long">Round 1 bye, seeds 1 to ${byes}</span><span class="st-short">Bye, 1 to ${byes}</span></span>` : ''}
    <span><span class="st-seedchip is-play">${byes ? byes + 1 : 1}</span><span class="st-long">Plays in week ${regular + 1}, seeds ${byes + 1} to ${model.playoffTeams}</span><span class="st-short">Week ${regular + 1}, ${byes + 1} to ${model.playoffTeams}</span></span>
    <span><span class="st-seedchip is-out">–</span><span class="st-long">Outside the field</span><span class="st-short">Out</span></span>
    <span class="st-note">${note}</span>`;
}

function stInsightCell_(label, row, text) {
  if (!row) return '';
  return `<div class="st-ins-cell"><div class="st-ins-l">${label}</div><div class="st-ins-m">${awardsLogoHtml_(row.team, 'st-logo-in')}<strong>${escapeHtml(row.teamName || '')}</strong></div><div class="st-ins-s">${text}</div></div>`;
}

// Replaces the old static "At a Glance" ribbon with facts computed from the live standings.
function renderGlanceRibbon() {
  const container = document.getElementById('glanceRibbon');
  if (!container || !state.league) return;
  const model = state.standingsModel || buildStandingsModel_();
  if (model.through < 1 || !model.rows.length) { container.innerHTML = ''; container.hidden = true; return; }
  container.hidden = false;

  const byPf = model.rows.slice().sort((a, b) => Number(b.pointsFor || 0) - Number(a.pointsFor || 0));
  const pfRank = row => byPf.findIndex(item => item.teamId === row.teamId) + 1;
  const ordinal = n => n === 1 ? 'Most points in the league' : ({ 2: 'Second most points', 3: 'Third most points' }[n] || `${n}th most points`);
  const leader = model.rows.slice().sort(stCompare_)[0];
  const unlucky = model.rows.filter(row => Number(row.wins) < Number(row.losses)).sort((a, b) => Number(b.pointsFor) - Number(a.pointsFor))[0];
  const lastIn = model.bySeed.get(model.playoffTeams);
  const skid = model.rows.filter(row => stStreak_(row).type === 'L' && stStreak_(row).len >= 2).sort((a, b) => stStreak_(b).len - stStreak_(a).len)[0];

  const cells = [
    stInsightCell_('Best record', leader, `${stRecord_(leader)}${pfRank(leader) === 1 ? ` with the most points for (${number2(leader.pointsFor)}).` : ` and ${number2(leader.pointsFor)} points for.`}`),
    stInsightCell_('Most unlucky', unlucky, unlucky ? `${ordinal(pfRank(unlucky))} (${number2(unlucky.pointsFor)}) but only ${stRecord_(unlucky)}.` : ''),
    model.seedSource !== 'none' && lastIn && model.firstOut
      ? stInsightCell_('On the bubble', lastIn, `Last team in at seed ${model.playoffTeams}, ${number2(Number(lastIn.pointsFor) - Number(model.firstOut.pointsFor))} points ahead of ${escapeHtml(model.firstOut.teamName)}, the first team out.`) : '',
    stInsightCell_('Longest skid', skid, skid ? `${escapeHtml(skid.streak)} and ${stRecord_(skid)}${model.seedSource !== 'none' ? (skid.seed == null ? ', outside the playoff field.' : ', still in the playoff field.') : '.'}` : '')
  ].filter(Boolean);
  container.innerHTML = cells.join('');
  container.style.setProperty('--cells', String(Math.max(1, cells.length)));
}

function stCaptureTops_() {
  const tops = {};
  document.querySelectorAll('[data-view="standings"] .st-row').forEach(row => { tops[row.dataset.teamId] = row.getBoundingClientRect().top; });
  return tops;
}
function stFlip_(tops) {
  if (!tops || recapPrefersReducedMotion_()) return;
  document.querySelectorAll('[data-view="standings"] .st-row').forEach(row => {
    const old = tops[row.dataset.teamId];
    if (old == null) return;
    const dy = old - row.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) return;
    row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}
function stSlideFrom_(baseline) {
  if (!baseline || recapPrefersReducedMotion_()) return;
  document.querySelectorAll('[data-view="standings"] .st-card').forEach(card => {
    const rows = Array.from(card.querySelectorAll('.st-row'));
    const height = rows[0] ? rows[0].getBoundingClientRect().height : 66;
    rows.forEach((row, index) => {
      const before = baseline.rows[row.dataset.teamId];
      if (!before) return;
      const dy = (before.crank - 1 - index) * height;
      if (Math.abs(dy) < 1) return;
      row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  });
}
function stScheduleFlashClear_() {
  window.clearTimeout(state.standingsFlashTimer);
  state.standingsFlashTimer = window.setTimeout(() => {
    state.standingsFlash = new Set();
    state.standingsFreshWeek = null;
    // Remove one-shot classes so a later show/hide of the tab can never replay them.
    document.querySelectorAll('[data-view="standings"] .st-fl, [data-view="standings"] .is-fresh').forEach(el => el.classList.remove('st-fl', 'is-fresh'));
  }, 1500);
}

function renderStandings() {
  const grid = document.getElementById('stConfGrid');
  if (!grid) return;
  const visible = stIsVisible_();
  const focusedTeam = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.openTeam : null;
  const tops = visible && state.standingsPrev ? stCaptureTops_() : null;

  const model = buildStandingsModel_();
  state.standingsModel = model;
  const cur = stSnapshot_(model);
  const prev = state.standingsPrev && Object.keys(state.standingsPrev.rows).length ? state.standingsPrev : null;

  if (prev) {
    const diff = stDiff_(prev, cur);
    if (diff.changed) {
      state.standingsMoves = diff.moves;
      state.standingsFlash = diff.flash;
      if (cur.through > prev.through) state.standingsFreshWeek = cur.through;
      if (!visible) state.standingsSlide = state.standingsSlide || prev;
    }
  } else if (!state.standingsInitialised) {
    // First render of this visit: compare with the standings the person last SAW.
    const baseline = stLoadBaseline_();
    if (baseline && baseline.through < cur.through) {
      const diff = stDiff_(baseline, cur);
      if (diff.changed) {
        state.standingsMoves = diff.moves;
        state.standingsFlash = diff.flash;
        state.standingsFreshWeek = cur.through;
        state.standingsSlide = baseline;
      }
    }
  }
  if (cur.through > 0) state.standingsInitialised = true;

  // The unified season table is rendered inside the existing stOdds section.
  // Do not render the old AFC/NFC cards here: they would duplicate the same standings.
  renderStandingsTimeline_(model);
  renderStandingsLegend_(model);
  stOddsRender_(model);
  renderStandingsBracket_(model);
  if (visible) stOddsEnsure_();
  state.standingsPrev = cur;

  if (focusedTeam) { const again = grid.querySelector(`[data-open-team="${focusedTeam}"]`); if (again) again.focus({ preventScroll: true }); }
  if (visible) { stFlip_(tops); stScheduleFlashClear_(); stSaveBaseline_(); }
}

/* ---------- once-per-visit intro + "since your last visit" ---------- */
function stCountUp_(el, target, duration, delay) {
  const start = performance.now() + delay;
  const step = now => {
    const p = Math.min(1, Math.max(0, (now - start) / duration));
    el.textContent = (target * (1 - Math.pow(1 - p, 3))).toFixed(2);
    if (p < 1) requestAnimationFrame(step); else el.textContent = target.toFixed(2);
  };
  el.textContent = (0).toFixed(2);
  requestAnimationFrame(step);
}

function onStandingsShown_() {
  const shell = document.querySelector('[data-view="standings"] .st-shell');
  if (!shell) return;
  const reduced = recapPrefersReducedMotion_();
  if (!state.standingsIntroPlayed) {
    state.standingsIntroPlayed = true;
    if (!reduced) {
      shell.classList.remove('is-intro');
      void shell.offsetWidth;
      shell.classList.add('is-intro');
      shell.querySelectorAll('[data-count]').forEach((el, i) => stCountUp_(el, parseFloat(el.dataset.count), 600, (i % 6) * 35));
      window.setTimeout(() => shell.classList.remove('is-intro'), 1500);
    }
  }
  if (state.standingsSlide) { stSlideFrom_(state.standingsSlide); state.standingsSlide = null; }
  stScheduleFlashClear_();
  stSaveBaseline_();
  if ((state.stSection || 'standings') === 'bracket') onBracketShown_();
  stOddsEnsure_();
}

/* ---------- bracket: 8-team championship + both consolation ladders ---------- */
// The championship has three rounds (weeks 15-17) and no byes.
// Pairings are projected from the current ESPN seeds; future-round opponents are
// deliberately labelled as winners/losers until ESPN's results are available.
const ST_R1 = [[1, 8], [4, 5], [3, 6], [2, 7]];

function stBracketOk_(model) {
  return !!model && model.playoffTeams === 8 && model.seedSource !== 'none' &&
    Array.from({ length: 8 }, (_, i) => i + 1).every(seed => model.bySeed.has(seed));
}

function stPathSteps_(model, row) {
  if (!row || row.seed == null || row.seed > 8) return null;
  const idx = ST_R1.findIndex(pair => pair.includes(row.seed));
  if (idx < 0) return null;
  const pair = ST_R1[idx];
  const other = pair.find(seed => seed !== row.seed);
  const oppositePair = ST_R1[idx ^ 1];
  const oppositeHalf = ST_R1.slice(idx < 2 ? 2 : 0, idx < 2 ? 4 : 2).flat();
  const name = seed => escapeHtml(model.bySeed.get(seed).teamName);
  const week = Number(state.league && state.league.regularSeasonWeeks || 14);
  return [
    { wk: `Week ${week + 1}`, txt: `Quarterfinal vs ${name(other)} (seed ${other})` },
    { wk: `Week ${week + 2}`, txt: `If you advance, semifinal vs winner of ${oppositePair.map(name).join(' / ')}` },
    { wk: `Week ${week + 3}`, txt: `If you advance, championship vs winner from ${oppositeHalf.map(name).join(', ')}` }
  ];
}

function stPathBarHtml_(model) {
  const row = model.rows.find(r => Number(r.teamId) === Number(state.stPickId));
  const steps = row && stPathSteps_(model, row);
  if (!steps) return '<div class="st-hint">Tap a playoff team to trace its projected path to the championship.</div>';
  return `<div class="st-pathbar" aria-live="polite"><div class="st-ph"><b>${escapeHtml(row.teamName)}</b><span>seed ${row.seed}, projected path to the title</span><button type="button" class="st-clear" data-st-clear="1">Clear</button></div><ol>${steps.map(s => `<li><span>${s.wk}</span>${s.txt}</li>`).join('')}</ol></div>`;
}

function stBkTeam_(model, seed) {
  const row = model.bySeed.get(seed);
  if (!row) return stBkGhost_('Seed ' + seed + ' TBD');
  return `<button type="button" class="st-bk-t" data-st-pick="${row.teamId}" aria-label="Trace ${escapeAttr(row.teamName)}'s path">${stSeedChipHtml_(model, row, 'st-sm')}${awardsLogoHtml_(row.team, 'st-logo-bk')}<span class="st-bk-nm"><strong>${escapeHtml(row.teamName)}</strong><small>${stRecord_(row)}</small></span></button>`;
}
function stBkGhost_(text) {
  return `<div class="st-bk-t is-ghost"><span class="st-seedchip is-ghost st-sm"></span><span class="wa-logo st-logo-bk is-ghost"></span><span class="st-bk-nm"><strong>${escapeHtml(text)}</strong></span></div>`;
}

function stBracketColumn_(name, week, body) {
  return `<div class="st-rd"><h4><b>${name}</b><span>NFL Week ${week}</span></h4><div class="st-slots">${body}</div></div>`;
}
function stMatchCard_(id, body, row, span, from, extra) {
  return `<div class="st-mc ${extra || ''}" data-id="${id}" ${from ? `data-from="${from}"` : ''} style="grid-row:${row} / span ${span}">${body}</div>`;
}
function stPhoneCard_(body, note, extra) {
  return `<div class="st-pm ${extra || ''}">${body}${note ? `<div class="st-pm-note">${note}</div>` : ''}</div>`;
}
function stConsolationTeam_(row, seed) {
  if (!row) return stBkGhost_('Seed ' + seed + ' TBD');
  return `<button type="button" class="st-bk-t" data-st-open-team="${row.teamId}" aria-label="Open ${escapeAttr(row.teamName)} team profile"><span class="st-seedchip is-out st-sm">${seed}</span>${awardsLogoHtml_(row.team, 'st-logo-bk')}<span class="st-bk-nm"><strong>${escapeHtml(row.teamName)}</strong><small>${stRecord_(row)}</small></span></button>`;
}

function stConsolationLadders_(model, week) {
  const outside = model.rows.filter(row => row.seed == null).sort(stCompare_);
  // ESPN's ranking may include seeds 9..12 even though they are outside the playoff field.
  const rank = outside.slice(0, 4);
  const label = (i, seed) => stConsolationTeam_(rank[i], seed);
  const ghost = stBkGhost_;
  // Winner's consolation: the four championship quarterfinal LOSERS enter in week 16.
  // No team is assigned before the corresponding championship quarterfinal is final.
  const wc1 = [
    stMatchCard_('wc0', ghost('Loser: 1 / 8') + ghost('Loser: 4 / 5'), 1, 2),
    stMatchCard_('wc1', ghost('Loser: 3 / 6') + ghost('Loser: 2 / 7'), 3, 2)
  ].join('');
  const wc2 = [
    stMatchCard_('wc2', ghost('Winner of WC1') + ghost('Winner of WC2'), 1, 2, 'wc0,wc1'),
    stMatchCard_('wc3', ghost('Loser of WC1') + ghost('Loser of WC2'), 3, 2, 'wc0,wc1')
  ].join('');
  const cc1 = [
    stMatchCard_('cc0', label(1, 10) + label(0, 9), 1, 2),
    stMatchCard_('cc1', label(3, 12) + label(2, 11), 3, 2)
  ].join('');
  const cc2 = [
    stMatchCard_('cc2', ghost('Winner of C1') + ghost('Winner of C2'), 1, 2, 'cc0,cc1'),
    stMatchCard_('cc3', ghost('Loser of C1') + ghost('Loser of C2'), 3, 2, 'cc0,cc1')
  ].join('');
  const cc3 = [
    stMatchCard_('cc4', ghost('Winner of C3') + ghost('Winner of C4'), 1, 2, 'cc2,cc3'),
    stMatchCard_('cc5', ghost('Loser of C3') + ghost('Loser of C4'), 3, 2, 'cc2,cc3')
  ].join('');
  // The user's ESPN screenshot has round 2 / 3 placeholders. This is a projected
  // ladder, not a claim that ESPN has already scheduled or finalized those games.
  const section = (title, subtitle, cols, phone) => `
    <section class="st-cons-section" aria-label="${escapeAttr(title)}">
      <div class="st-bk-title"><h3>${title}</h3><span>${subtitle}</span></div>
      <div class="st-bk st-cons-pc">${cols}</div>
      <div class="st-cons-phone">${phone}</div>
    </section>`;
  const winner = section(
    "Winner's Consolation Ladder",
    `Projected · Quarterfinal losers play in NFL weeks ${week + 1}–${week + 2}`,
    stBracketColumn_('Round 2', week + 1, wc1) + stBracketColumn_('Round 3', week + 2, wc2),
    `<h4>Week ${week + 1}</h4>${stPhoneCard_(ghost('Loser: 1 / 8') + ghost('Loser: 4 / 5'))}${stPhoneCard_(ghost('Loser: 3 / 6') + ghost('Loser: 2 / 7'))}<h4>Week ${week + 2}</h4>${stPhoneCard_(ghost('5th-place finalists'))}${stPhoneCard_(ghost('7th-place finalists'))}`
  );
  const consolation = section(
    'Consolation Ladder',
    `Projected · Seeds 9–12 begin in NFL week ${week}`,
    stBracketColumn_('Round 1', week, cc1) + stBracketColumn_('Round 2', week + 1, cc2) + stBracketColumn_('Round 3', week + 2, cc3),
    `<h4>Week ${week}</h4>${stPhoneCard_(label(1, 10) + label(0, 9))}${stPhoneCard_(label(3, 12) + label(2, 11))}<h4>Week ${week + 1}</h4>${stPhoneCard_(ghost('Winners: 9th-place game'))}${stPhoneCard_(ghost('Losers: 11th-place game'))}<h4>Week ${week + 2}</h4>${stPhoneCard_(ghost('Winner of C3') + ghost('Winner of C4')) + stPhoneCard_(ghost('Loser of C3') + ghost('Loser of C4'))}`
  );
  return `<div class="st-cons-wrap">${winner}${consolation}</div>`;
}

function renderStandingsBracket_(model) {
  const box = document.getElementById('stBracket');
  if (!box) return;
  model = model || state.standingsModel;
  if (!stBracketOk_(model)) {
    const reason = !model || model.through < 1
      ? 'Projected seeds appear after Week 1.'
      : `The bracket is waiting for eight valid playoff seeds (ESPN reports ${model.playoffTeams} playoff teams).`;
    box.innerHTML = `<div class="st-empty"><strong>Playoff picture unavailable</strong><span>${escapeHtml(reason)}</span></div>`;
    return;
  }
  const regular = Number(state.league && state.league.regularSeasonWeeks || 14);
  const w1 = regular + 1, finalWeek = regular + 3;
  const champ = model.rows.find(row => row.defendingChampion);
  const t = seed => stBkTeam_(model, seed), ghost = stBkGhost_;
  const first = ST_R1.map((pair, i) => stMatchCard_('a' + i, t(pair[0]) + t(pair[1]), i * 2 + 1, 2)).join('');
  const semiDefs = [['Winner of 1 / 8', 'Winner of 4 / 5'], ['Winner of 3 / 6', 'Winner of 2 / 7']];
  const semis = semiDefs.map((pair, i) => stMatchCard_('b' + i, ghost(pair[0]) + ghost(pair[1]), i * 4 + 1, 4, `a${i * 2},a${i * 2 + 1}`)).join('');
  const final = stMatchCard_('c0', `<div class="st-final-h"><span aria-hidden="true">♛</span><span>Zenni League championship belt</span></div>${ghost('Winner of semifinal 1')}${ghost('Winner of semifinal 2')}`, 1, 8, 'b0,b1', 'is-final');
  const R = Math.min(3, Math.max(1, Number(state.stRound || 1)));
  state.stRound = R;
  const pills = [[1, 'Quarterfinals', w1], [2, 'Semifinals', w1 + 1], [3, 'Final', finalWeek]]
    .map(p => `<button type="button" class="st-pill ${R === p[0] ? 'is-active' : ''}" data-st-round="${p[0]}" aria-pressed="${R === p[0]}">${p[1]}<small>Week ${p[2]}</small></button>`).join('');
  const phone = R === 1 ? ST_R1.map(pair => stPhoneCard_(t(pair[0]) + t(pair[1]))).join('')
    : R === 2 ? semiDefs.map(pair => stPhoneCard_(ghost(pair[0]) + ghost(pair[1]))).join('')
    : stPhoneCard_(`<div class="st-final-h"><span aria-hidden="true">♛</span><span>Championship belt</span></div>${ghost('Winner of semifinal 1')}${ghost('Winner of semifinal 2')}`, '', 'is-final');
  box.innerHTML = `
    <div class="st-bk-wrap">
      <div class="st-bk-title"><h3>Projected 8-team playoff bracket</h3><span>Seeds 1–8 · no first-round byes · NFL weeks ${w1}–${finalWeek}. ${model.seedSource === 'espn' ? 'ESPN playoff seeds.' : 'Seeds derived from current standings.'}</span></div>
      <div id="stPathBar">${stPathBarHtml_(model)}</div>
      <div class="st-bk st-bk-pc is-eight" id="stBk"><svg class="st-conn" id="stConn" aria-hidden="true"></svg>${stBracketColumn_('Quarterfinals', w1, first)}${stBracketColumn_('Semifinals', w1 + 1, semis)}${stBracketColumn_('Championship', finalWeek, final)}</div>
      <div class="st-bk-phone"><div class="st-pills">${pills}</div>${phone}</div>
      ${champ ? `<div class="st-champnote">${stCrownSvg_()} Defending champion: ${escapeHtml(champ.teamName)}${champ.seed ? `, currently seed ${champ.seed}` : ', currently outside the playoff field'}.</div>` : ''}
    </div>
    ${stConsolationLadders_(model, w1)}`;
  if (stIsVisible_() && state.stSection === 'bracket') requestAnimationFrame(() => requestAnimationFrame(() => { stDrawConnectors_(); stApplyTrace_(false); }));
}

function stDrawConnectors_() {
  const bk = document.getElementById('stBk'), svg = document.getElementById('stConn');
  if (!bk || !svg || bk.offsetWidth === 0) return;
  const pos = el => { let x = 0, y = 0; while (el && el !== bk) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; } return { x, y }; };
  const find = id => bk.querySelector(`[data-id="${id}"]`);
  svg.setAttribute('viewBox', `0 0 ${bk.offsetWidth} ${bk.offsetHeight}`);
  let paths = '';
  bk.querySelectorAll('[data-from]').forEach(target => {
    const tp = pos(target), ty = tp.y + target.offsetHeight / 2, tx = tp.x;
    target.dataset.from.split(',').forEach(fromId => {
      const from = find(fromId); if (!from) return;
      const fp = pos(from), fx = fp.x + from.offsetWidth, fy = fp.y + from.offsetHeight / 2, mx = fx + (tx - fx) / 2;
      paths += `<path class="st-base" data-f="${fromId}" data-t="${target.dataset.id}" d="M${fx} ${fy}H${mx}V${ty}H${tx}"/>`;
    });
  });
  svg.innerHTML = paths;
}

function stApplyTrace_(animate) {
  const bk = document.getElementById('stBk'), svg = document.getElementById('stConn');
  if (!bk || !svg) return;
  const model = state.standingsModel;
  bk.querySelectorAll('.st-mc.is-on').forEach(el => el.classList.remove('is-on'));
  document.querySelectorAll('#stBracket .st-bk-t.is-picked').forEach(el => el.classList.remove('is-picked'));
  svg.querySelectorAll('path.st-hl').forEach(path => path.remove());
  const row = model && model.rows.find(r => Number(r.teamId) === Number(state.stPickId));
  if (!row || row.seed == null || row.seed > 8) { bk.classList.remove('is-tracing'); return; }
  const idx = ST_R1.findIndex(pair => pair.includes(row.seed));
  if (idx < 0) { bk.classList.remove('is-tracing'); return; }
  bk.classList.add('is-tracing');
  const ids = ['a' + idx, 'b' + Math.floor(idx / 2), 'c0'];
  ids.forEach(id => { const el = bk.querySelector(`[data-id="${id}"]`); if (el) el.classList.add('is-on'); });
  document.querySelectorAll(`#stBracket .st-bk-t[data-st-pick="${row.teamId}"]`).forEach(el => el.classList.add('is-picked'));
  for (let i = 0; i < ids.length - 1; i++) {
    const base = Array.from(svg.querySelectorAll('path.st-base')).find(path => path.dataset.f === ids[i] && path.dataset.t === ids[i + 1]);
    if (!base) continue;
    const hl = base.cloneNode(); hl.setAttribute('class', 'st-hl'); svg.appendChild(hl);
    if (animate && !recapPrefersReducedMotion_()) {
      const len = hl.getTotalLength();
      hl.style.strokeDasharray = len;
      hl.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 520, delay: i * 170, easing: 'ease-out', fill: 'backwards' }).onfinish = () => { hl.style.strokeDasharray = 'none'; };
    }
  }
}

function stRefreshPathBar_() {
  const bar = document.getElementById('stPathBar');
  if (bar && state.standingsModel) bar.innerHTML = stPathBarHtml_(state.standingsModel);
}

function onBracketShown_() {
  const model = state.standingsModel;
  if (!model || !stBracketOk_(model)) return;
  const firstTime = !state.stBracketIntro;
  state.stBracketIntro = true;
  if (firstTime && state.stPickId == null) { const mine = getMyTeamId_(); if (mine) state.stPickId = mine; }
  stRefreshPathBar_();
  requestAnimationFrame(() => requestAnimationFrame(() => { stDrawConnectors_(); stApplyTrace_(firstTime); }));
}

function setStandingsSection_(section) {
  const next = section === 'bracket' ? 'bracket' : 'standings';
  state.stSection = next;
  document.querySelectorAll('[data-st-section]').forEach(tab => {
    const on = tab.dataset.stSection === next;
    tab.classList.toggle('is-active', on);
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
  document.querySelectorAll('[data-st-panel]').forEach(panel => { panel.hidden = panel.dataset.stPanel !== next; });
  if (next === 'bracket') onBracketShown_();
}

function bindStandings_() {
  const tabs = document.getElementById('stTabs');
  if (tabs) {
    tabs.addEventListener('click', event => { const tab = event.target.closest('[data-st-section]'); if (tab) setStandingsSection_(tab.dataset.stSection); });
    tabs.addEventListener('keydown', event => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
      const list = Array.from(tabs.querySelectorAll('[data-st-section]'));
      let i = list.indexOf(document.activeElement); if (i < 0) i = list.findIndex(t => t.classList.contains('is-active'));
      if (event.key === 'ArrowRight') i = (i + 1) % list.length; else if (event.key === 'ArrowLeft') i = (i - 1 + list.length) % list.length; else if (event.key === 'Home') i = 0; else i = list.length - 1;
      event.preventDefault(); list[i].focus();
    });
  }
  const grid = document.getElementById('stConfGrid');
  if (grid) grid.addEventListener('click', event => {
    const row = event.target.closest('.st-row');
    if (row) openTeamModal(Number(row.dataset.teamId));
  });
  const odds = document.getElementById('stOdds');
  if (odds) odds.addEventListener('click', event => {
    if (event.target.closest('[data-st-odds-retry]')) { stOddsEnsure_(true); return; }
    const row = event.target.closest('[data-st-odds-team]');
    if (row) openTeamModal(Number(row.dataset.stOddsTeam));
  });
  const bracket = document.getElementById('stBracket');
  if (bracket) bracket.addEventListener('click', event => {
    const consolationTeam = event.target.closest('[data-st-open-team]');
    if (consolationTeam) { openTeamModal(Number(consolationTeam.dataset.stOpenTeam)); return; }
    const pick = event.target.closest('[data-st-pick]');
    if (pick) { const id = Number(pick.dataset.stPick); state.stPickId = Number(state.stPickId) === id ? null : id; stRefreshPathBar_(); stApplyTrace_(true); return; }
    if (event.target.closest('[data-st-clear]')) { state.stPickId = null; stRefreshPathBar_(); stApplyTrace_(false); return; }
    const round = event.target.closest('[data-st-round]');
    if (round) { state.stRound = Number(round.dataset.stRound); renderStandingsBracket_(state.standingsModel); stRefreshPathBar_(); }
  });
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => { if (stIsVisible_() && state.stSection === 'bracket') { stDrawConnectors_(); stApplyTrace_(false); } }, 150);
  });
}


function renderTeamGallery() {
  const grid = document.getElementById('teamGrid');

  grid.innerHTML = state.teams.map(team => `
    <article class="team-card ${team.defendingChampion ? 'is-champion' : ''}" data-team-id="${team.id}" tabindex="0" role="button" aria-label="Open ${escapeAttr(team.name)}">
      <div class="team-card-top">
        <img loading="lazy" decoding="async" class="team-logo custom-team-icon ${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="${escapeAttr(team.name)} mascot" ${teamIconFallbackAttr(team)}>
        <div>
          <h3>${escapeHtml(team.name)} ${team.defendingChampion ? '👑' : ''}</h3>
          <p>${escapeHtml(ownerText(team))}</p>
        </div>
      </div>
      <div class="team-card-bottom">
        <span>${escapeHtml(team.division)}</span>
        <span>${team.wins}-${team.losses}-${team.ties}</span>
      </div>
    </article>
  `).join('');

  grid.querySelectorAll('.team-card').forEach(card => {
    const open = () => openTeamModal(Number(card.dataset.teamId));

    card.addEventListener('click', open);
    card.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
  });
}

async function openTeamModal(teamId) {
  const modal = document.getElementById('teamModal');
  const content = document.getElementById('teamModalContent');
  const team = state.teamMap.get(Number(teamId));

  content.innerHTML = `
    <div class="modal-head">
      <img class="modal-team-mascot ${teamIconClass(team)}" src="${escapeAttr(getTeamIcon(team))}" alt="${escapeAttr(team ? team.name : 'Team')} mascot" ${teamIconFallbackAttr(team)}>
      <div>
        <span class="section-kicker">${escapeHtml(team ? team.division : '')}</span>
        <h2>${escapeHtml(team ? team.name : 'Team')}</h2>
        <p>${escapeHtml(team ? ownerText(team) : '')}</p>
        <button type="button" class="follow-button" data-follow-toggle></button>
      </div>
    </div>
    <div class="roster-list">
      <div class="skeleton-block"></div>
    </div>
  `;

  modal.showModal();

  const followButton = content.querySelector('[data-follow-toggle]');
  if (followButton) {
    const syncFollow = () => {
      const mine = getMyTeamId_() === Number(teamId);
      followButton.textContent = mine ? '★ My team · tap to unfollow' : '☆ This is my team';
      followButton.classList.toggle('is-on', mine);
    };

    syncFollow();

    followButton.addEventListener('click', () => {
      setMyTeamId_(getMyTeamId_() === Number(teamId) ? null : Number(teamId));
      syncFollow();
    });
  }

  try {
    const data = await api_('roster', { teamId });
    const roster = Array.isArray(data.roster) ? data.roster : [];

    content.querySelector('.roster-list').innerHTML = roster.length
      ? roster.map(player => `
          <div class="roster-row">
            <div class="roster-slot">${escapeHtml(player.lineupSlot || player.position || '')}</div>
            <div class="roster-name">
              <strong>${escapeHtml(player.name)}</strong>
              <span>${escapeHtml(player.position || '')}</span>
            </div>
            <div class="injury">${player.injuryStatus && player.injuryStatus !== 'ACTIVE' ? escapeHtml(player.injuryStatus) : ''}</div>
          </div>
        `).join('')
      : '<div class="error-panel">Roster is not available yet.</div>';
  } catch (error) {
    content.querySelector('.roster-list').innerHTML =
      `<div class="error-panel">${escapeHtml(error.message)}</div>`;
  }
}

function renderFatalError(error) {
  const message = escapeHtml(error.message || String(error));

  ['featuredMatchup', 'leaguePulse', 'overviewTopStats', 'overviewMatchups', 'battleFeatured', 'battleGrid', 'standingsPreview', 'championSpotlight'].forEach(id => {
    const element = document.getElementById(id);
    if (element) {
      element.innerHTML = `<div class="error-panel">${message}<div class="fatal-actions"><button type="button" class="performer-tab" data-fatal-retry>Try again</button></div></div>`;
    }
  });

  document.querySelectorAll('[data-fatal-retry]').forEach(button => {
    button.addEventListener('click', () => window.location.reload());
  });
}

function setApiStatus(ok, text) {
  const pill = document.getElementById('apiStatus');
  pill.classList.remove('is-live', 'is-error', 'is-refreshing');
  pill.classList.add(ok ? 'is-live' : 'is-error');

  // "Updating" / "refreshing" = a request is in flight right now.
  if (/updating|refreshing|reconnecting/i.test(String(text))) pill.classList.add('is-refreshing');

  const label = pill.querySelector('.api-text') || pill.querySelector('span:last-child');
  label.textContent = text;

  renderApiFreshness_();
}

function getTeamIcon(team) {
  if (!team) return '';
  return (Number(state.league?.season??R10C_BROWSER_SEASON)===2026 ? CUSTOM_TEAM_ICONS[Number(team.id)] : '') || team.logo || '';
}

function teamIconClass(team) {
  if (!team) return 'team-icon-unknown';
  return `team-icon-${Number(team.id)}`;
}

function teamIconFallbackAttr(team) {
  if (!team || !team.logo) {
    return `onerror="this.style.visibility='hidden'"`;
  }

  const fallback = escapeAttr(team.logo);
  return `onerror="this.onerror=null;this.src='${fallback}'"`;
}

function ownerText(team) {
  if (!team || !Array.isArray(team.owners) || !team.owners.length) return 'Owner unavailable';
  return team.owners.join(' & ');
}

function number2(value) {
  return Number(value || 0).toFixed(2);
}

function jsonp(mode, params = {}) {
  return new Promise((resolve, reject) => {
    const timeoutMs = API_TIMEOUT_MS[mode] || API_TIMEOUT_MS._default;
    const audit = FantasyPerf.start(`JSONP ${mode}`, { params });
    const startedAt = performance.now();

    const callback =
      `zenniJsonp_${Date.now()}_${Math.random().toString(36).slice(2)}`;

    const query = new URLSearchParams({
      mode,
      callback,
      _: Date.now().toString(),
      ...Object.fromEntries(
        Object.entries(params).map(([key, value]) => [key, String(value)])
      )
    });

    const script = document.createElement('script');
    let settled = false;

    function installLateCallbackGuard_() {
      window[callback] = function lateJsonpNoop_() {
        FantasyPerf.log(`Late JSONP ${mode} response ignored safely`, {
          params
        });
      };

      window.setTimeout(() => {
        try {
          delete window[callback];
        } catch (_) {
          window[callback] = undefined;
        }
      }, 60000);
    }

    function cleanup(keepLateGuard) {
      clearTimeout(timeout);

      if (script.parentNode) {
        script.remove();
      }

      if (keepLateGuard) {
        installLateCallbackGuard_();
      } else {
        try {
          delete window[callback];
        } catch (_) {
          window[callback] = undefined;
        }
      }
    }

    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;

      const elapsedMs = performance.now() - startedAt;

      cleanup(true);

      FantasyPerf.log(`JSONP ${mode} TIMEOUT`, {
        elapsedMs: Number(elapsedMs.toFixed(1)),
        timeoutMs: timeoutMs,
        params
      });

      const error =
        new Error('The ESPN fantasy API took too long to respond.');

      audit.fail(error, {
        timeout: true,
        timeoutMs: timeoutMs,
        params
      });

      reject(error);
    }, timeoutMs);

    window[callback] = data => {
      if (settled) return;
      settled = true;

      const elapsedMs = performance.now() - startedAt;

      cleanup(false);

      audit.end({
        success: true,
        responseMs: Number(elapsedMs.toFixed(1)),
        ok: Boolean(data && data.ok),
        params
      });

      resolve(data);
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;

      const elapsedMs = performance.now() - startedAt;

      cleanup(true);

      const error =
        new Error('Unable to reach the Zenni Fantasy API.');

      audit.fail(error, {
        networkError: true,
        responseMs: Number(elapsedMs.toFixed(1)),
        params
      });

      reject(error);
    };

    script.src = `${API_URL}?${query.toString()}`;

    FantasyPerf.log(`JSONP ${mode} request appended`, {
      params,
      url: script.src.replace(callback, '<callback>')
    });

    document.body.appendChild(script);
  });
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeAttr(value) {
  return escapeHtml(value);
} 
function shRecordBadge_(label, value, type){
  return `<span class="sh-record-badge is-${type}"><span class="sh-record-key">${label}</span><span class="sh-record-value">${value}</span></span>`;
}

function shRecordLine_(wins, losses, ties, note=''){
  return `<span class="sh-record-line">${shRecordBadge_('W', wins, 'win')}${shRecordBadge_('L', losses, 'loss')}${shRecordBadge_('T', ties, 'tie')}${note ? `<span class="sh-record-note">${escapeHtml(note)}</span>` : ''}</span>`;
}

let shBusy=false;
// Phase 3: validate comparable evidence before presenting award results.
function shValidScores_(p, ids) {
 const rows=p.scores;
 return Array.isArray(rows)&&rows.length===ids.length&&new Set(rows.map(r=>Number(r.id))).size===ids.length&&ids.every(id=>rows.some(r=>Number(r.id)===id))&&rows.every(r=>r.score!==null&&r.score!==''&&Number.isFinite(Number(r.score))&&[0,.5,1].includes(r.win));
}
function shValidLineups_(p,ids){return shValidScores_(p,ids)&&Array.isArray(p.rows)&&p.rows.length===ids.length&&ids.every(id=>p.rows.filter(r=>Number(r.id)===id&&typeof r.eff==='number'&&Number.isFinite(r.eff)&&r.eff>=0&&r.eff<=100).length===1);}
function shAwardState_(ranked,seasonComplete,coverageVerified){
 if(!ranked.length)return 'No eligible candidates';
 if(!seasonComplete)return 'Provisional ranking';
 if(!ranked.every(t=>t.available===100))return 'Evidence incomplete';
 if(!coverageVerified)return 'Evidence review required';
 return ranked.length>1&&Math.abs(ranked[0].percent-ranked[1].percent)<0.005?'Tied leaders — review required':'Final calculated ranking';
}
async function loadSeasonHonors_(){
 if(shBusy||!state.league)return;shBusy=true;
 const status=document.getElementById('shStatus'),cards=document.getElementById('shCards'),refresh=document.getElementById('shRefresh');
 refresh.disabled=true;cards.setAttribute('aria-busy','true');
 cards.innerHTML='<div class="sh-progress"><strong>Verifying season evidence…</strong><progress id="shProgress" value="0" max="14"></progress><p>Checking completed scores, lineup evidence and management contributions.</p></div>';
 try{
 const end=Number(state.league.regularSeasonWeeks||14),limit=Math.min(end,Number(state.league.currentWeek||1)),scores=[],lineups=[],checks=[],payloads=[];let teams=[],playoffCount=Number(state.league.playoffTeams||8),current=Number(state.league.currentWeek||1);
 const ids=state.teams.map(t=>Number(t.id)).filter(id=>id!==12).sort((a,b)=>a-b);
 if(!ids.length)throw Error('League teams not loaded. Refresh league data first.');
 const progress=document.getElementById('shProgress');progress.max=limit;
 async function collectWeek(w,force=false){
 status.textContent=`Verifying Week ${w} of ${limit}…`;
 try{
 let p;for(let attempt=0;attempt<2;attempt++){try{p=await api_('seasonAwards',{week:w,...(force?{refresh:1}:{})});break;}catch(e){if(attempt===1)throw e;}}
 if(!p?.ok||p.version!==23||Number(p.week)!==w||Number(p.end)!==end||!Array.isArray(p.teams)||p.teams.length!==ids.length||!ids.every(id=>p.teams.filter(t=>Number(t.id)===id).length===1))throw Error('Invalid or incompatible awards response');
 const score=shValidScores_(p,ids),lineup=shValidLineups_(p,ids);
 p={...p,week:w,scores:score?p.scores.map(r=>({...r,score:Number(r.score)})):null,rows:lineup?p.rows:null};
 const previous=payloads.find(x=>x.week===w); if(previous?.scores&&!score&&!p.scoreConflict&&!p.issues?.some(i=>/conflict/i.test(i.reason)))return; if(previous?.rows&&!lineup&&score&&JSON.stringify(previous.scores)===JSON.stringify(p.scores))return;
 payloads.splice(0,payloads.length,...payloads.filter(x=>x.week!==w));scores.splice(0,scores.length,...scores.filter(x=>x.week!==w));lineups.splice(0,lineups.length,...lineups.filter(x=>x.week!==w));checks.splice(0,checks.length,...checks.filter(x=>x.w!==w));
 payloads.push(p);teams=p.teams;playoffCount=Number(p.playoffTeams||playoffCount);current=Number(p.current||current);if(score)scores.push(p);if(lineup)lineups.push(p);
 checks.push({w,score,lineup,issues:[...(!score?[{id:null,reason:"Score evidence failed frontend validation"}]:[]),...(!lineup?[{id:null,reason:"Lineup evidence incomplete or invalid"}]:[]),...(p.issues||[]),{id:null,reason:p.transactions?.ok?`Transactions: ${p.transactions.matching} matching; ${p.transactions.ambiguous} ambiguous; ${p.transactions.invalid} invalid`:(p.transactions?.reason||'Transactions unavailable')}]});
 }catch(e){if(!checks.some(c=>c.w===w))checks.push({w,error:e.message});}progress.value=Math.max(progress.value,w);
 }
 for(let w=1;w<=limit;w++)await collectWeek(w);
 for(const w of checks.filter(c=>c.w<current&&(!c.score||!c.lineup)).map(c=>c.w))await collectWeek(w,true);
 for(const arr of [scores,lineups,payloads])arr.sort((a,b)=>a.week-b.week);checks.sort((a,b)=>a.w-b.w);
 if(!scores.length)throw Error('No verified results. Confirm the updated Apps Script deployment and retry.');
 const avg=(a,f)=>a.length?a.reduce((s,x)=>s+f(x),0)/a.length:null,clamp=x=>Math.max(0,Math.min(100,x)),half=Math.floor(end/2),full=scores.length===end,official=full&&current>end;
 const pctRank=(value,values)=>value==null||!values.length?null:values.length===1?100:100*(values.filter(v=>v<value).length+(values.filter(v=>v===value).length-1)/2)/(values.length-1);
 const data=teams.map(t=>{const r=scores.map(w=>({...w.scores.find(x=>Number(x.id)===Number(t.id)),week:w.week,allPlay:avg(w.scores.filter(x=>Number(x.id)!==Number(t.id)),x=>{const own=w.scores.find(y=>Number(y.id)===Number(t.id)).score;return own>x.score?1:own===x.score?.5:0;})})),a=r.filter(x=>x.week<=half),b=r.filter(x=>x.week>half),lr=lineups.map(w=>w.rows.find(x=>Number(x.id)===Number(t.id)));let streak=0,maxStreak=0,prev=0;for(const x of a){streak=x.win===0?(x.week===prev+1?streak+1:1):0;maxStreak=Math.max(streak,maxStreak);prev=x.week;}const mean=avg(r,x=>x.score),cv=mean>0&&r.length>=2?Math.sqrt(avg(r,x=>(x.score-mean)**2))/mean:null;return {...t,a,b,wins:r.filter(x=>x.win===1).length,losses:r.filter(x=>x.win===0).length,ties:r.filter(x=>x.win===.5).length,win:avg(r,x=>x.win)*100,pf:r.reduce((s,x)=>s+x.score,0),eff:avg(lr,x=>x.eff),first:avg(a,x=>x.win),last:avg(b,x=>x.win),firstPF:a.reduce((n,x)=>n+x.score,0),lastPF:b.reduce((n,x)=>n+x.score,0),allPlay:avg(r,x=>x.allPlay)*100,cv,maxStreak};});
 const tx=shManagementEvidence_(payloads,teams,end),secondTx=shManagementEvidence_(payloads,teams,end,half);
 const maxPF=Math.max(...data.map(t=>t.pf)),qualified=t=>t.seed>0&&t.seed<=playoffCount;
 const midpoint=data.slice().sort((a,b)=>b.first-a.first||b.firstPF-a.firstPF),recent=data.slice().sort((a,b)=>b.win-a.win||b.pf-a.pf);
 const contiguous=scores.length>0&&scores.every((p,i)=>p.week===i+1),halfComplete=contiguous&&scores.length>=half;
 const rankAt=(list,t,winKey,pfKey)=>1+list.filter(x=>x[winKey]>t[winKey]||(x[winKey]===t[winKey]&&x[pfKey]>t[pfKey])).length;
 const draft=await shDraftValue_(payloads,teams,tx).catch(()=>new Map());
 const rank=(v,k)=>pctRank(v,data.map(t=>t[k]).filter(x=>x!=null));
 const defs=[['MVP of the Season','🏆',t=>true,t=>[['Total Points For',40,maxPF>0?clamp(t.pf/maxPF*100):null],['Regular-season winning percentage',30,t.win],['All-play winning percentage',20,t.allPlay],['Scoring consistency',10,t.cv==null?null:pctRank(-t.cv,data.filter(x=>x.cv!=null).map(x=>-x.cv))]]],['Manager of the Season','★',t=>t.active,t=>[['Starting lineup efficiency',35,t.eff],['Waiver and free-agent impact',25,tx.waiverReady?tx.waiverScore(t.id):null],['Draft value',15,draft.get(Number(t.id))??null],['Regular-season performance',15,t.win],['Trade impact',10,tx.tradeReady?tx.tradeScore(t.id):null]]],['Comeback Manager of the Season','↗',t=>t.active&&halfComplete&&t.a.length===half&&t.b.length&&t.first<.5&&t.last>.5&&(!official||qualified(t)),t=>[['Winning percentage improvement',40,t.a.length&&t.b.length?clamp((t.last-t.first)*100):null],['Standings improvement',30,halfComplete?clamp((rankAt(midpoint,t,'first','firstPF')-rankAt(recent,t,'win','pf'))/Math.max(1,teams.length-1)*100):null],['Second-half Points For ranking',20,t.b.length?rank(t.lastPF,'lastPF'):null],['Second-half roster acquisition impact',10,secondTx.waiverReady?secondTx.waiverScore(t.id):null]]]];


 const experimentalWeights=[[40,25,25,10],[40,30,15,10,5],[35,25,15,10,15]];
 const experiment=()=>`<details class="sh-card sh-integrity"><summary><b>Experimental formula comparison</b><span>Not official</span></summary><p>Same verified evidence as official rules. Partial estimates use only available metrics; incomplete midpoint data prevents eligibility confirmation. Comeback displays all 11 teams; eligibility remains unchanged. Missing metrics remain pending; partial scores are not final awards. Comeback experiment adds second-half scoring improvement using average points per verified game.</p>${defs.map(([name,icon,eligible,metrics],i)=>{
 const entries=data.filter(t=>i===2||eligible(t)).map(t=>{const parts=metrics(t);const candidate=parts.map((p,j)=>[p[0],experimentalWeights[i][j],p[2]]);if(i===2){const improvement=t.a.length&&t.b.length&&t.firstPF>0?clamp(50+50*((t.lastPF/t.b.length)/(t.firstPF/t.a.length)-1)):null;candidate.push(['Scoring improvement',15,Number.isFinite(improvement)?improvement:null]);}const calc=ps=>{const coverage=ps.reduce((n,p)=>n+(p[2]==null?0:p[1]),0);return {coverage,score:coverage?ps.reduce((n,p)=>n+(p[2]==null?0:p[1]*p[2]),0)/coverage:null};};return {name:t.name,eligible:eligible(t),old:calc(parts),next:calc(candidate)};});
 const fmt=x=>x.score==null?'Pending':x.score.toFixed(2)+'% ('+x.coverage+'% coverage)';
 return `<h3>${escapeHtml(name)}</h3><div class="sh-experiment-table"><table><thead><tr><th>Team</th><th>Official formula</th><th>Experimental</th></tr></thead><tbody>${entries.sort((a,b)=>(b.next.score??-1)-(a.next.score??-1)).map(t=>`<tr><td>${escapeHtml(t.name)}${i===2?`<small style="display:block;color:#aab8ca">${t.eligible?'Eligible':!halfComplete?'Eligibility pending':'Not currently eligible'}</small>`:''}</td><td>${fmt(t.old)}</td><td>${fmt(t.next)}</td></tr>`).join('')}</tbody></table></div>`;
 }).join('')}</details>`;
 const complete=official&&contiguous;
 status.textContent=`${scores.length}/${end} verified score weeks · ${lineups.length}/${end} verified lineup weeks · ${complete?'Regular season complete':'Provisional rankings'} · Season Honors Phase 3.5 · Team 12 excluded (BYE)`;
 const evidence=`<section class="sh-evidence-strip"><div><small>Score evidence</small><strong>${scores.length}/${end}</strong></div><div><small>Lineup evidence</small><strong>${lineups.length}/${end}</strong></div><div><small>Waiver evidence</small><strong>${tx.waiverReady?'Available':'Incomplete'}</strong></div><div><small>Trade evidence</small><strong>${tx.tradeReady?'Available':'Incomplete'}</strong></div></section>`;
 cards.innerHTML=evidence+experiment()+defs.map(([name,icon,eligible,metrics],index)=>{
 const ranked=data.filter(t=>index===2||eligible(t)).map(t=>{const parts=metrics(t),available=parts.reduce((s,p)=>s+(p[2]==null?0:p[1]),0),total=parts.reduce((s,p)=>s+(p[2]==null?0:p[1]*p[2]/100),0);return {...t,parts,available,total,percent:available?total/available*100:null};}).sort((a,b)=>(b.percent??-1)-(a.percent??-1)||b.pf-a.pf||a.id-b.id);
 const eligibleRanked=ranked.filter(eligible);
 const label=index===2&&!halfComplete?'Eligibility pending — missing midpoint evidence':shAwardState_(eligibleRanked,complete,index===0),leader=eligibleRanked[0],comparable=new Set(eligibleRanked.map(t=>t.parts.map(p=>p[2]!=null?'1':'0').join(''))).size<=1;
 const officialLeader=label==='Final calculated ranking'&&comparable;
 const nameFor=t=>escapeHtml(t.name);
 const logo=t=>{const team=state.teamMap.get(Number(t.id));return team?`<img loading="lazy" decoding="async" class="sh-team-logo" src="${escapeAttr(getTeamIcon(team))}" alt="" ${teamIconFallbackAttr(team)}>`:'';};
 return `<article class="sh-card sh-award-card"><span class="sh-icon">${icon}</span><h3>${name}</h3><div class="sh-award-state ${officialLeader?'is-ready':''}">${escapeHtml(label)}</div>${leader?`<div class="sh-leader">${logo(leader)}<div><small>${officialLeader?'Calculated leader':comparable?'Current leader':'Highest displayed estimate'}</small><strong>${nameFor(leader)}</strong><b>${leader.percent==null?'Pending':leader.percent.toFixed(2)+'%'}</b></div></div>`:''}<p class="sh-explain">${comparable?'Scores are normalized over available formula weights.':'Evidence differs between teams; rankings are not directly comparable.'} ${index?'Management evidence requires commissioner review.':''}${index===2?' All 11 teams are shown for comparison; only eligible teams can win. Missing weeks produce provisional partial estimates, not final rankings.':''}</p>${ranked.map((t,i)=>`<details><summary><div class="sh-rank-team"><b>${i+1}. ${nameFor(t)}</b><small>${shRecordLine_(t.wins,t.losses,t.ties,!contiguous?'verified games only':'')}</small>${index===2?`<small class="sh-comeback-eligibility ${eligible(t)?'is-eligible':'is-ineligible'}">${eligible(t)?'Eligible candidate':!halfComplete||!t.b.length?'Eligibility pending':!t.active?'Not eligible: inactive manager':t.first>=.5?'Not eligible: midpoint record not below .500':t.last<=.5?'Not eligible: second-half record not above .500':official&&!qualified(t)?'Not eligible: missed playoffs':'Not eligible'}</small><small>Midpoint: ${shRecordLine_(t.a.filter(x=>x.win===1).length,t.a.filter(x=>x.win===0).length,t.a.filter(x=>x.win===.5).length)} · Second half: ${shRecordLine_(t.b.filter(x=>x.win===1).length,t.b.filter(x=>x.win===0).length,t.b.filter(x=>x.win===.5).length)} · ${qualified(t)?'Current playoff position':'Outside current playoff position'}</small>`:''}</div><div class="sh-rank-score"><strong>${t.percent==null?'Pending':t.percent.toFixed(2)+'%'}</strong><small>${t.available}% formula coverage</small></div></summary><div class="sh-coverage"><span>Earned weight: ${t.total.toFixed(2)} / ${t.available}</span><progress max="100" value="${t.available}"></progress></div>${t.parts.map(([label,weight,value])=>`<div class="sh-metric"><span>${escapeHtml(label)} (${weight}%)</span><b>${value==null?'Pending data':(weight*value/100).toFixed(2)+' / '+weight}</b></div>`).join('')}</details>`).join('')||'<p>No eligible candidates yet.</p>'}</article>`;
 }).join('')+`<details class="sh-card sh-integrity"><summary><b>Data integrity & verification</b><span>Expand evidence</span></summary><p>Team 12 is excluded from comparisons; official wins against Team 12 remain counted. ${escapeHtml(tx.summary)} Rankings are calculated results, not commissioner-approved awards.</p>${checks.map(c=>`<details><summary>Week ${c.w} · ${c.score?'Scores verified':'Scores pending'} · ${c.lineup?'Lineups verified':'Lineups pending'}</summary>${escapeHtml(c.error||c.issues.map(i=>`Team ${i.id??'—'}: ${i.reason}`).join(' | ')||'No additional diagnostics')}</details>`).join('')}</details>`;
 }catch(e){status.textContent=e.message;cards.innerHTML='<div class="sh-progress">Unable to verify awards. Use Refresh rankings to retry.</div>';}finally{shBusy=false;refresh.disabled=false;cards.setAttribute('aria-busy','false');}
}
document.addEventListener('DOMContentLoaded',()=>document.getElementById('shRefresh')?.addEventListener('click',loadSeasonHonors_));

// Conservative evidence: start credit the week AFTER the move, never before.
// Weekly snapshots must reconcile to final scores. Ownership changes stop credit.
function shManagementEvidence_(payloads,teams,end,afterWeek=0){
 const stats=new Map(teams.map(t=>[Number(t.id),{waiver:0,trade:0}]));
 const byWeek=new Map(payloads.map(p=>[p.week,p]));
 const completed=payloads.filter(p=>p.scores).sort((a,b)=>a.week-b.week);
 const last=completed.length?completed[completed.length-1].week:0;
 const history=Array.from({length:last},(_,i)=>byWeek.get(i+1));
 const coverage=history.filter(p=>p?.transactions?.ok).length;
 const rosterComplete=history.every(p=>p?.scores&&teams.every(t=>p.snapshots?.some(s=>Number(s.id)===Number(t.id))));
 const ambiguous=history.reduce((n,p)=>n+(p?.transactions?.ambiguous||0),0);
 const invalid=history.reduce((n,p)=>n+(p?.transactions?.invalid||0),0);
 const seen=new Set(), acquisitions=new Map(), trades=[];let counts=0,tradeCount=0,ownershipIssues=0;
 const key=(team,player)=>`${team}:${player}`;
 for(const p of history){if(!p)continue;
 // Credit a player only while continuously held in verified weekly snapshots.
 const snap=new Map((p.snapshots||[]).flatMap(t=>t.players.map(x=>[key(t.id,x.id),x])));
 for(const [k,a] of acquisitions){const x=snap.get(k);if(!x){if(p.snapshots?.length===teams.length)acquisitions.delete(k);continue;}if(x.starter&&p.week>afterWeek)stats.get(a.team).waiver+=x.points;}
 for(const t of trades){if(!t.active)continue;const x=snap.get(key(t.to,t.player));if(!x){if(p.snapshots?.length===teams.length)t.active=false;continue;}if(x.starter){stats.get(t.to).trade+=x.points;stats.get(t.from).trade-=x.points;}}
 for(const t of p.transactions?.records||[]){if(seen.has(t.id))continue;seen.add(t.id);
 if(t.type==='WAIVER'||t.type==='FREEAGENT'){for(const x of t.items){if(x.type==='ADD'&&stats.has(x.to)){acquisitions.set(key(x.to,x.player),{team:x.to});counts++;}}}
 if(t.type==='TRADE_ACCEPT'){const moves=t.items.filter(x=>x.type==='TRADE'&&stats.has(x.from)&&stats.has(x.to)&&x.from!==x.to);if(t.items.some(x=>x.type==='TRADE'&&stats.has(x.from)!==stats.has(x.to)))ownershipIssues++;if(!moves.length){if(t.items.some(x=>x.type==='TRADE'&&(stats.has(x.from)||stats.has(x.to))))ownershipIssues++;continue;}tradeCount++;for(const x of moves){acquisitions.delete(key(x.from,x.player));trades.push({...x,active:true});}}
 // Invalidate prior ownership when a player leaves; ignore lineup-only changes.
 for(const x of t.items){if(x.type==='DROP'||x.type==='TRADE'){acquisitions.delete(key(x.from,x.player));for(const m of trades)if(m.to===x.from&&m.player===x.player)m.active=false;}}
 }
 }
 const waiverReady=last>0&&coverage===last&&rosterComplete&&invalid===0;
 const tradeReady=waiverReady&&ambiguous===0&&ownershipIssues===0;
 const vals=[...stats.values()],maxWaiver=Math.max(0,...vals.map(x=>x.waiver)),maxTrade=Math.max(0,...vals.map(x=>Math.abs(x.trade)));
 return {stats,waiverReady,tradeReady,waiverScore:id=>maxWaiver?Math.max(0,stats.get(id).waiver/maxWaiver*100):50,tradeScore:id=>maxTrade?50+50*stats.get(id).trade/maxTrade:50,summary:`Transaction retrieval: ${coverage}/${last} elapsed weeks; ${counts} acquired players; ${tradeCount} explicitly executed trades; ${ambiguous} ambiguous acceptances; ${invalid} invalid records; roster evidence ${rosterComplete?'complete':'incomplete'}. Contributions start the following week. Coverage is not independently reconciled; rankings remain provisional.`};
}

// Draft value proxy: compare retained drafted-player starter production with other picks in the same round.
// A player stops earning draft credit after leaving his original team; no reacquisition credit.
async function shDraftValue_(payloads,teams,tx){
 const completed=payloads.filter(p=>p.scores).sort((a,b)=>a.week-b.week);
 if(!tx.waiverReady||!completed.length)return new Map();
 const d=await api_('draft');const picks=d.draft?.picks;
 if(!Array.isArray(picks)||!picks.length||picks.some(x=>!x.completed||!x.round||!x.playerId||!x.teamId))return new Map();
 const eligible=new Set(teams.map(t=>Number(t.id)));
 const entries=picks.filter(x=>eligible.has(Number(x.teamId))).map(x=>({...x,points:0,retained:true}));
 if(new Set(entries.map(x=>Number(x.playerId))).size!==entries.length)return new Map();
 for(const p of completed){
  // Exclude acquisition-week ambiguity: verify ownership from weekly snapshots.
  const lookup=new Map(p.snapshots.flatMap(t=>t.players.map(x=>[`${t.id}:${x.id}`,x])));
  for(const e of entries){if(!e.retained)continue;const x=lookup.get(`${e.teamId}:${e.playerId}`);if(!x){e.retained=false;continue;}if(x.starter)e.points+=x.points;}
  for(const t of p.transactions.records)for(const x of t.items)if(x.type==='DROP'||x.type==='TRADE')for(const e of entries)if(Number(e.teamId)===x.from&&Number(e.playerId)===x.player)e.retained=false;
 }
 const output=new Map();for(const t of teams){const own=entries.filter(x=>Number(x.teamId)===Number(t.id));if(!own.length)return new Map();const values=own.map(e=>{const peers=entries.filter(x=>x.round===e.round);return peers.length>1?100*(peers.filter(x=>x.points<e.points).length+(peers.filter(x=>x.points===e.points).length-1)/2)/(peers.length-1):50;});output.set(Number(t.id),values.reduce((a,b)=>a+b,0)/values.length);}return output;
}

/* Phase 2 — Playoff Central: projections and official schedule deliberately separate. */
const pcState_ = { round: 0, token: 0, week: null, games: null, error: '', loading: false };
function pcTeam_(row) {
  if (!row) return '<div class="pc-team pc-muted">TBD</div>';
  const team = state.teamMap.get(Number(row.teamId));
  return `<div class="pc-team"><span class="pc-seed">${escapeHtml(String(row.seed ?? '–'))}</span>${team ? `<img src="${escapeAttr(getTeamIcon(team))}" alt="" ${teamIconFallbackAttr(team)}>` : ''}<strong>${escapeHtml(row.teamName || team?.name || 'Team')}</strong><small>${escapeHtml(stRecord_(row))}</small></div>`;
}
function pcMatch_(label, body) { return `<article class="pc-match"><small>${escapeHtml(label)}</small>${body}</article>`; }
function pcRoundWeek_() { return p4RoundPeriods_()[pcState_.round] || p4RoundPeriods_()[0]; }
function renderPlayoffCentral_() {
  const root = document.getElementById('pc-bracket'); if (!root || !state.league) return;
  const model = buildStandingsModel_(), regular = Number(state.league.regularSeasonWeeks || 14);
  const complete = model.rows.length === Number(state.league.teamCount) && model.rows.every(r => stGames_(r) >= regular);
  const ready = stBracketOk_(model);
  const confirmedSeeds = complete && ready && model.seedSource === 'espn';
  setText('pc-summary', `Regular season: ${Math.min(model.through,regular)} / ${regular} weeks recorded · ${confirmedSeeds ? 'ESPN seeds available' : 'Playoff picture provisional'}`);
  document.getElementById('pc-metrics').innerHTML = [[model.rows.length,'League teams'],[model.playoffTeams,'Playoff spots'],[Math.max(0,regular-model.through),'Regular weeks remaining'],[ready ? model.bySeed.size : '—','Available seeds']].map(([v,l])=>`<div><small>${escapeHtml(l)}</small><strong>${escapeHtml(String(v))}</strong></div>`).join('');
  setText('pc-seed-source', confirmedSeeds ? 'ESPN seeds · projected pairing order' : model.seedSource === 'espn' ? 'Current ESPN seeds · provisional' : 'Derived seeds · provisional');
  root.innerHTML = ready ? `<p class="pc-muted">Illustrative fixed eight-team bracket. Actual ESPN matchups are listed separately below; round length and reseeding are not verified.</p><div class="pc-bracket"><div class="pc-quarter"><h4>Quarterfinals</h4>${ST_R1.map((pair,i)=>pcMatch_('Match '+(i+1),pair.map(seed=>pcTeam_(model.bySeed.get(seed))).join(''))).join('')}</div><div class="pc-semi"><h4>Semifinals</h4>${[0,1].map(i=>pcMatch_('Semifinal '+(i+1),`<div class="pc-team pc-muted">Winner of Match ${i*2+1}</div><div class="pc-team pc-muted">Winner of Match ${i*2+2}</div>`)).join('')}</div><div class="pc-final"><h4>Championship</h4>${pcMatch_('Championship belt','<div class="pc-belt" aria-hidden="true"><span>★</span><b>CHAMPION</b><small>ZENNI CUP</small></div><div class="pc-team pc-muted">Winner of Semifinal 1</div><div class="pc-team pc-muted">Winner of Semifinal 2</div>')}</div></div>` : '<p class="pc-muted">Waiting for eight valid seeds. No bracket is inferred for other formats.</p>';
  const sorted = model.rows.slice().sort((a,b)=>(a.seed??999)-(b.seed??999)||stCompare_(a,b));
  const field = sorted.map(r => {
    const certain = stCertainStatus_(model,r);
    const inField = r.seed != null && Number(r.seed) >= 1 && Number(r.seed) <= model.playoffTeams;
    const label = confirmedSeeds ? (inField ? 'In ESPN field' : 'Outside ESPN field') : certain || (inField ? 'Currently in field' : 'Currently outside');
    const cls = label === 'Eliminated' || label === 'Outside ESPN field' ? 'out' : label === 'Clinched' || label === 'In ESPN field' ? 'in' : 'bubble';
    return {r,label,cls,inField};
  });
  const card = ({r,label,cls}) => `<article class="pc-field-card is-${cls}">${pcTeam_(r)}<div class="pc-field-meta"><span class="pc-status is-${cls}">${escapeHtml(label)}</span><span>${escapeHtml(number2(r.pointsFor))} PF</span></div></article>`;
  document.getElementById('pc-field').innerHTML = `<div class="pc-field-summary"><span>Clinched / confirmed <b>${field.filter(x=>x.cls==='in').length}</b></span><span>Unresolved <b>${field.filter(x=>x.cls==='bubble').length}</b></span><span>Eliminated / outside confirmed field <b>${field.filter(x=>x.cls==='out').length}</b></span></div>` + [true,false].map(inField=>`<h4 class="pc-field-title">${inField?'Current playoff field':'Outside current field'}</h4><div class="pc-field-grid">${field.filter(x=>x.inField===inField).map(card).join('')||'<p class="pc-muted">No teams in this group.</p>'}</div>`).join('');
  pcRenderGames_();
  p4RenderOfficial_();
}
function pcRenderGames_() {
  const rounds=document.getElementById('pc-rounds'), box=document.getElementById('pc-games'); if(!rounds||!box||!state.league)return;
  const regular=Number(state.league.regularSeasonWeeks||14), week=pcRoundWeek_();
  rounds.innerHTML=p4RoundPeriods_().map((period,i)=>`<button type="button" class="pc-button ${i===pcState_.round?'is-active':''}" data-pc-round="${i}" aria-pressed="${i===pcState_.round}">Week ${period}</button>`).join('');
  if(pcState_.loading){box.textContent='Loading ESPN matchups…';return;}
  if(pcState_.error){box.textContent=pcState_.error;return;}
  if(pcState_.week!==week||!pcState_.games?.length){box.innerHTML='<div class="pc-empty"><span aria-hidden="true">◷</span><strong>Awaiting ESPN postseason schedule</strong><p>No published matchups available for this week. Use Refresh when ESPN releases the pairings.</p></div>';return;}
  const score=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?'—':number2(v);
  box.innerHTML='<p class="pc-muted">All returned ESPN matchups, including possible consolation games. Championship membership is not inferred.</p><div class="pc-games">'+pcState_.games.map(m=>{const status=String(m.status||'SCHEDULED').toUpperCase();const winner=String(m.winner||'').toUpperCase();const final=status==='FINAL'&&['HOME','AWAY','TIE'].includes(winner)&&score(m.homeScore)!=='—'&&score(m.awayScore)!=='—'&&(Number(m.homeScore)!==0||Number(m.awayScore)!==0);const label=final?'FINAL':status==='FINAL'?'PENDING VERIFICATION':status;const side=(key)=>{const id=Number(m[key+'TeamId']),team=state.teamMap.get(id);return `<div class="pc-team ${final&&winner===key.toUpperCase()?'pc-in':''}">${team?`<img src="${escapeAttr(getTeamIcon(team))}" alt="" ${teamIconFallbackAttr(team)}>`:''}<strong>${escapeHtml(team?.name||m[key+'Team']||'TBD')}</strong><b>${escapeHtml((status==='FINAL'&&!final)||status==='SCHEDULED'||(status==='PENDING'&&Number(m.homeScore)===0&&Number(m.awayScore)===0)?'—':score(m[key+'Score']))}</b></div>`;};return pcMatch_(label,side('away')+side('home'));}).join('')+'</div>';
}
async function pcLoadRound_(){
  if(!state.league)return; const week=pcRoundWeek_(), token=++pcState_.token;
  pcState_.loading=true;pcState_.error='';pcState_.games=null;pcState_.week=week;pcRenderGames_();
  try{const data=await api_('matchups',{week});if(token!==pcState_.token)return;if(!Array.isArray(data?.matchups)||data.ok===false)throw Error(data?.error||'Invalid matchup response');pcState_.games=data.matchups.filter(m=>m&&Number(m.homeTeamId)>0&&Number(m.awayTeamId)>0);if(pcState_.games.length||!p4Post.games.has(week))p4Post.games.set(week,pcState_.games);p4RenderOfficial_();}
  catch(e){if(token!==pcState_.token)return;pcState_.error='Unable to retrieve ESPN matchups. Use Refresh to retry.';}
  finally{if(token===pcState_.token){pcState_.loading=false;pcRenderGames_();}}
}
document.addEventListener('click',e=>{const round=e.target.closest('[data-pc-round]');if(round){pcState_.round=Number(round.dataset.pcRound);pcLoadRound_();}else if(e.target.closest('#pc-refresh'))pcLoadRound_();});

/* Phase 4 — postseason presentation. No award or historical evidence mutation. */
const p4Post={games:new Map(),seen:new Map(),introSeen:new Set(),timer:0,eventTimer:0,audio:null,motion:true,sound:false};
try{p4Post.motion=localStorage.getItem('ZENNI_P4_MOTION')!=='off';p4Post.sound=false;}catch(e){}
function p4Periods_(){return (Array.isArray(state.league?.postseasonPeriods)?state.league.postseasonPeriods:[]).map(Number).filter(w=>Number.isInteger(w)&&w>Number(state.league?.regularSeasonWeeks||14)).sort((a,b)=>a-b);}
function p4RoundPeriods_(){const rules=r10c3bBrowserRules_(state.league);if(rules)return rules.roundWeeks.slice();const list=p4Periods_(),end=Number(state.league?.regularSeasonWeeks||14);return list.length?list:[end+1,end+2,end+3];}
function p4IsPost_(week){return !!state.league&&Number(week)>Number(state.league.regularSeasonWeeks||14);}
function p4Tier_(m){const t=String(m?.playoffTierType||'').toUpperCase();return t==='WINNERS_BRACKET'?'championship':['LOSERS_BRACKET','CONSOLATION','CONSOLATION_BRACKET'].includes(t)?'consolation':'unknown';}
function p4Round_(week){const end=Number(state.league?.regularSeasonWeeks||14),n=Number(week)-end;return Number(state.league?.playoffTeams)===8&&Number(state.league?.playoffMatchupPeriodLength)===1&&[1,2,3].includes(n)?['Quarterfinals','Semifinals','Championship'][n-1]:`Postseason · Week ${week}`;}
function p4Score_(v){return v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));}
function p4Final_(m){if(String(m?.status).toUpperCase()!=='FINAL'||m.winnerSource!=='ESPN'||!p4Score_(m.homeScore)||!p4Score_(m.awayScore)||(!Number(m.homeScore)&&!Number(m.awayScore))||!(Number(m.homeTeamId)>0&&Number(m.awayTeamId)>0&&Number(m.homeTeamId)!==Number(m.awayTeamId)))return false;const h=Number(m.homeScore),a=Number(m.awayScore);return String(m.winner).toUpperCase()===(h>a?'HOME':a>h?'AWAY':'TIE')||(h===a&&!m.scoreMismatch&&['HOME','AWAY'].includes(m.winner)&&m.tiebreakerDecision?.rule==='BENCH_POINTS'&&m.tiebreakerDecision?.source==='ESPN_SUMMARY_AND_BOXSCORE'&&m.tiebreakerDecision?.winner===m.winner&&['MATCHED','EQUAL','UNAVAILABLE'].includes(m.tiebreakerDecision?.benchStatus));}
function p4Winner_(m){return p4Final_(m)?String(m.winner).toUpperCase()==='HOME'?Number(m.homeTeamId):String(m.winner).toUpperCase()==='AWAY'?Number(m.awayTeamId):null:null;}
function p4Name_(id){return state.teamMap.get(Number(id))?.name||`Team ${id}`;}
function p4Motion_(){return p4Post.motion&&!motionReduced_();}
function p4Story_(m,week){if(!p4IsPost_(week))return null;const tier=p4Tier_(m),label=p4Round_(week);return {eyebrow:label,tag:tier==='championship'?(Number(state.league?.playoffMatchupPeriodLength)===1?'WIN OR GO HOME':'CHAMPIONSHIP BRACKET'):tier==='consolation'?'CONSOLATION':'BRACKET NOT VERIFIED',reason:tier==='championship'?'Official ESPN championship-bracket pairing. Advancement requires a verified final and published next-round pairing.':'Postseason matchup. Championship advancement is not inferred.',title:label,subtitle:''};}
function p4CloseIntro_(){clearTimeout(p4Post.timer);const d=document.getElementById('p4-intro');if(d?.open)d.close();}
function p4Intro_(preview=false){if(!p4Motion_()||(!preview&&(state.activeView!=='battle'||!p4IsPost_(state.selectedWeek))))return;const d=document.getElementById('p4-intro');if(!d||d.open)return;document.getElementById('p4-intro-round').textContent=preview?'CINEMATIC PREVIEW · NO LIVE RESULT':p4Round_(state.selectedWeek).toUpperCase();if(typeof d.showModal!=='function')return;d.showModal();clearTimeout(p4Post.timer);p4Post.timer=setTimeout(p4CloseIntro_,3000);}
function p4MaybeIntro_(){if(!p4IsPost_(state.selectedWeek)||state.activeView!=='battle'||!p4Motion_())return;const key=String(state.selectedWeek);if(p4Post.introSeen.has(key))return;p4Post.introSeen.add(key);p4Intro_();}
function p4Audio_(){if(!p4Post.sound||!p4Post.audio||p4Post.audio.state!=='running')return;try{const c=p4Post.audio,o=c.createOscillator(),g=c.createGain(),t=c.currentTime;o.type='sine';o.frequency.setValueAtTime(440,t);o.frequency.linearRampToValueAtTime(660,t+.17);g.gain.setValueAtTime(.04,t);g.gain.exponentialRampToValueAtTime(.001,t+.24);o.connect(g).connect(c.destination);o.start(t);o.stop(t+.25);}catch(e){}}
function p4Event_(message){const el=document.getElementById('p4-event');if(!el||state.activeView!=='battle'||document.hidden)return;el.textContent=message;el.classList.remove('p4-flash');if(p4Motion_()){void el.offsetWidth;el.classList.add('p4-flash');}clearTimeout(p4Post.eventTimer);p4Post.eventTimer=setTimeout(()=>el.classList.remove('p4-flash'),1200);p4Audio_();}
function p4Observe_(matches,week){const post=p4IsPost_(week),root=document.querySelector('[data-view="battle"]'),panel=document.getElementById('p4-console');if(!root||!panel)return;root.classList.toggle('p4-mode',post);root.classList.toggle('p4-no-motion',!p4Motion_());root.dataset.p4round=String(Number(week)-Number(state.league?.regularSeasonWeeks||14));panel.hidden=!post; if(!post){p4CloseIntro_();const title=root.querySelector('.battle-hero h1');if(title)title.innerHTML='BATTLE <em>CENTER</em>';return;} const label=p4Round_(week);document.getElementById('p4-round').textContent=label;document.getElementById('p4-stakes').textContent='Official ESPN results · championship and consolation tracked separately'+(r10c3bBrowserRules_(state.league)?.tiebreaker==='BENCH_POINTS'?' · Bench-points tiebreaker (commissioner confirmed)':'');const title=root.querySelector('.battle-hero h1');if(title)title.innerHTML='PLAYOFF <em>BATTLE CENTER</em>';const list=Array.isArray(matches)?matches:[];if(list.length||!p4Post.games.has(Number(week)))p4Post.games.set(Number(week),list);const live=Number(week)===Number(state.league?.currentWeek);for(const m of list){const key=`${week}:${m.matchupId}:${m.homeTeamId}:${m.awayTeamId}`,prev=p4Post.seen.get(key);const valid=p4Score_(m.homeScore)&&p4Score_(m.awayScore);const status=effectiveMatchupStatus_(m);const lead=valid?Math.sign(Number(m.homeScore)-Number(m.awayScore)):0;const winner=p4Winner_(m);if(live&&prev&&Date.now()-prev.at<600000&&state.activeView==='battle'&&!document.hidden){if(winner&&prev.live&&!prev.winner&&!prev.celebrated){p4Event_(`${p4Name_(winner)} · ESPN FINAL${p4Tier_(m)==='championship'?' · championship bracket':''}`);}else if(valid&&prev.live&&['LIVE','IN_PROGRESS'].includes(status)&&lead&&prev.lead&&lead!==prev.lead){p4Event_(`LEAD CHANGE · ${p4Name_(lead>0?m.homeTeamId:m.awayTeamId)}`);}}p4Post.seen.set(key,{lead,live:['LIVE','IN_PROGRESS'].includes(status),winner,celebrated:!!winner||!!prev?.celebrated,at:Date.now()});}p4RenderOfficial_();if(state.activeView==='battle')queueMicrotask(p4MaybeIntro_);}
function p4RenderOfficial_(){const host=document.getElementById('p4-official');if(!host||!state.league)return;const periods=p4RoundPeriods_();const groups=periods.map(w=>{const games=p4Post.games.get(w)||[];const render=m=>{const winner=p4Winner_(m),next=(p4Post.games.get(periods[periods.indexOf(w)+1])||[]).find(n=>p4Tier_(n)==='championship'&&winner&&[Number(n.homeTeamId),Number(n.awayTeamId)].includes(winner));return `<div class="p4-result ${winner?'p4-confirmed':''}"><strong>${escapeHtml(p4Name_(m.homeTeamId))} vs ${escapeHtml(p4Name_(m.awayTeamId))}</strong><span>${winner?escapeHtml(p4Name_(winner))+' · verified winner'+(m.tiebreakerDecision?' · ESPN tiebreak decision'+(m.tiebreakerDecision.benchStatus==='MATCHED'?' (bench points matched)':' (bench evidence not decisive)'):''):p4Final_(m)?'Verified tie · awaiting tiebreaker':'Awaiting verified final'}</span>${next&&p4Tier_(m)==='championship'?'<b>✓ Next-round ESPN pairing published</b>':''}</div>`;};return `<article><h4>${escapeHtml(p4Round_(w))}</h4>${['championship','consolation','unknown'].map(t=>{const selected=games.filter(m=>p4Tier_(m)===t);return selected.length?`<small>${t==='championship'?'Championship bracket':t==='consolation'?'Consolation':'Unclassified ESPN matchups'}</small>${selected.map(render).join('')}`:'';}).join('')||'<p class="pc-muted">Awaiting published matchups</p>'}</article>`;});host.innerHTML='<h3>Official postseason progress</h3><p class="pc-muted">Only ESPN bracket classifications and verified results appear here. Projected bracket above is not advanced by estimates.</p><div class="p4-round-grid">'+groups.join('')+'</div><button type="button" class="pc-button" id="p4-refresh-all">Sync postseason results ↻</button> <button type="button" class="pc-button" id="p4-preview">Preview playoff introduction</button><small id="p4-sync-note" role="status"></small>';}
let p4SyncBusy=false;
async function p4SyncAll_(){if(p4SyncBusy||!state.league)return;p4SyncBusy=true;const note=document.getElementById('p4-sync-note');if(note)note.textContent='Syncing ESPN rounds…';let errors=0;try{for(const week of p4RoundPeriods_()){try{const d=await api_('matchups',{week});if(d?.ok===false||!Array.isArray(d?.matchups))throw Error('Invalid');const games=d.matchups.filter(m=>Number(m.homeTeamId)>0&&Number(m.awayTeamId)>0);if(games.length||!p4Post.games.has(week))p4Post.games.set(week,games);}catch(e){errors++;}}p4RenderOfficial_();const n=document.getElementById('p4-sync-note');if(n)n.textContent=errors?`${errors} round(s) unavailable; retained previous results.`:'ESPN postseason sync complete.';}finally{p4SyncBusy=false;}}
function p4Buttons_(){const m=document.getElementById('p4-motion'),s=document.getElementById('p4-sound');if(m){m.textContent=p4Motion_()?'Animation on':'Animation off';m.setAttribute('aria-pressed',String(p4Motion_()));}if(s){s.textContent=p4Post.sound?'Sound on':'Sound off';s.setAttribute('aria-pressed',String(p4Post.sound));}}
document.addEventListener('click',async e=>{const id=e.target.closest('button')?.id;if(id==='p4-replay')p4Intro_();if(id==='p4-preview')p4Intro_(true);if(id==='p4-skip')p4CloseIntro_();if(id==='p4-motion'){p4Post.motion=!p4Post.motion;try{localStorage.setItem('ZENNI_P4_MOTION',p4Post.motion?'on':'off');}catch(e){}document.querySelector('[data-view="battle"]')?.classList.toggle('p4-no-motion',!p4Motion_());if(!p4Motion_()){p4CloseIntro_();stopBattleFightLoop_();}else startBattleFightLoop_();p4Buttons_();}if(id==='p4-sound'){p4Post.sound=!p4Post.sound;if(p4Post.sound){try{const A=window.AudioContext||window.webkitAudioContext;if(!A)throw Error('Unsupported');p4Post.audio=p4Post.audio||new A();await p4Post.audio.resume();}catch(e){p4Post.sound=false;}}p4Buttons_();}if(id==='p4-refresh-all')p4SyncAll_();});
p4Buttons_();

function p4Decorate_(root,m,week){if(!p4IsPost_(week))return;const winner=p4Winner_(m),tier=p4Tier_(m);const show=winner&&tier==='championship';const oneWeek=Number(state.league?.playoffMatchupPeriodLength)===1;const sides=[['.battle-fighter-left,.bc-tl-home',Number(m.homeTeamId),m.homeScore],['.battle-fighter-right,.bc-tl-away',Number(m.awayTeamId),m.awayScore]];for(const [selector,id,score] of sides){const el=root.querySelector(selector);if(!el)continue;el.classList.toggle('p4-winner',!!show&&winner===id);el.classList.toggle('p4-eliminated',!!show&&winner!==id&&oneWeek);const target=el.querySelector('.fighter-score,.sc');const status=effectiveMatchupStatus_(m);if(target&&(!p4Score_(score)||status==='PENDING'||status==='SCHEDULED'||(status==='FINAL'&&!p4Final_(m))))target.textContent='—';if(el.classList.contains('battle-fighter')){let tag=el.querySelector('.p4-result-tag');if(!tag){tag=document.createElement('span');tag.className='p4-result-tag';el.append(tag);}tag.textContent=show?(winner===id?'VERIFIED WINNER':'ROUND LOSS'):'';}}}

/* Phase 5: strict championship verification; preview never writes official state. */
const p5State={champion:null,busy:false,lastAttempt:0,shown:new Set()};
function p5Periods_(league){
 const rules=r10c3bBrowserRules_(league);if(rules){const official=(league.postseasonPeriods||[]).map(Number).sort((a,b)=>a-b);return JSON.stringify(official)===JSON.stringify(rules.roundWeeks)?official:[];}
 const end=Number(league?.regularSeasonWeeks), periods=(league?.postseasonPeriods||[]).map(Number).sort((a,b)=>a-b);
 return Number(league?.playoffTeams)===8&&Number(league?.playoffMatchupPeriodLength)===1&&Number.isInteger(end)&&periods.length===3&&periods.every((w,i)=>w===end+i+1)?periods:[];
}
function p5Verify_(league,rounds){
 const periods=p5Periods_(league);if(!periods.length||Number(league.currentWeek)<periods[2])return null;
 let previous=null;let final=null;const path=[];
 for(let i=0;i<3;i++){
  const w=periods[i],all=rounds.get(w);if(!Array.isArray(all))return null;
  const games=all.filter(m=>p4Tier_(m)==='championship');if(games.length!==[4,2,1][i])return null;
  const entrants=games.flatMap(m=>[Number(m.homeTeamId),Number(m.awayTeamId)]);
  if(new Set(entrants).size!==entrants.length||entrants.some(id=>!Number.isInteger(id)||id<=0))return null;
  if(previous&&(!entrants.every(id=>previous.includes(id))||entrants.length!==previous.length))return null;
  if(games.some(m=>Number(m.week)!==w||m.scoreMismatch||!p4Winner_(m)))return null;
  previous=games.map(p4Winner_);path.push(games);if(i===2)final=games[0];
 }
 const id=p4Winner_(final),home=id===Number(final.homeTeamId),runner=home?Number(final.awayTeamId):Number(final.homeTeamId);
 const score=Number(home?final.homeScore:final.awayScore),opponentScore=Number(home?final.awayScore:final.homeScore);
 return {id,runner,score,opponentScore,season:Number(league.season),leagueId:Number(league.id),week:periods[2],matchupId:final.matchupId,path:path.map(g=>g.find(m=>p4Winner_(m)===id)),key:`${league.id}:${league.season}:${final.matchupId}:${id}:${score}:${opponentScore}`};
}
function p5Render_(){
 const heading=document.getElementById('p5-heading'),banner=document.getElementById('p5-banner'),replay=document.getElementById('p5-replay');if(!heading||!banner||!replay)return;
 const c=p5State.champion;heading.textContent=c?`${c.season} ZENNI CUP CHAMPION`:'The crown awaits';replay.hidden=!c;
 if(!c){banner.textContent='No currently verified champion. Preview the ceremony without declaring a winner.';return;}
 const team=state.teamMap.get(c.id),logo=getTeamIcon(team);banner.innerHTML=`<div class="p5-winner-banner">${logo?`<img src="${escapeAttr(logo)}" alt="" ${teamIconFallbackAttr(team)}>`:''}<div><strong>${escapeHtml(p4Name_(c.id))}</strong><p>${c.score.toFixed(2)} – ${c.opponentScore.toFixed(2)} vs ${escapeHtml(p4Name_(c.runner))}</p><small>ESPN verified · 3 playoff wins · Final Week ${c.week}</small></div></div>`;
}
function p5Open_(preview=false){
 const c=preview?null:p5State.champion;if(!preview&&!c)return;const d=document.getElementById('p5-dialog');if(!d||d.open||typeof d.showModal!=='function')return;
 p4CloseIntro_();d.classList.toggle('p5-static',!p4Motion_());document.getElementById('p5-mode').textContent=preview?'SIMULATION · NOT AN OFFICIAL RESULT':`${c.season} · ESPN VERIFIED CHAMPION`;
 document.getElementById('p5-title').textContent=preview?`YOUR ${R10C_BROWSER_SEASON} CHAMPION`:p4Name_(c.id);
 document.getElementById('p5-score').textContent=preview?'Example final · 155.50 – 142.25':`${c.score.toFixed(2)} – ${c.opponentScore.toFixed(2)} vs ${p4Name_(c.runner)}`;
 document.getElementById('p5-achievements').textContent=preview?'Example achievement: 3 playoff victories · Championship belt':`3 verified playoff victories · Victory margin ${(c.score-c.opponentScore).toFixed(2)} · Championship belt`;
 const img=document.getElementById('p5-logo'),logo=c?getTeamIcon(state.teamMap.get(c.id)):'';img.hidden=!logo;img.onerror=()=>{img.hidden=true;};if(logo)img.src=logo;else img.removeAttribute('src');
 const fx=d.querySelector('.p5-fireworks');fx.replaceChildren();if(p4Motion_())for(let i=0;i<48;i++){const el=document.createElement('i');el.style.setProperty('--x',`${(i*37)%100}%`);el.style.setProperty('--delay',`${(i%12)*.19}s`);el.style.setProperty('--angle',`${i*137%360}deg`);el.style.setProperty('--hue',`${35+i%4*12}`);fx.append(el);}
 d.showModal();p4Audio_();
}
async function p5Sync_(manual=false){
 if(p5State.busy||!state.league)return;const note=document.getElementById('p5-note'),button=document.getElementById('p5-sync');const periods=p5Periods_(state.league);
 if(!periods.length||Number(state.league.currentWeek)<periods[2]){if(note)note.textContent='Championship not yet available; preview is ready. Requires ESPN eight-team, one-week rounds.';return;}
 p5State.busy=true;p5State.lastAttempt=Date.now();if(button)button.disabled=true;if(note)note.textContent='Verifying all three ESPN championship rounds…';
 try{const rounds=new Map();let league=null;for(const w of periods){const d=await api_('matchups',{week:w,refresh:1});if(!d?.ok||Number(d.week)!==w||!Array.isArray(d.matchups)||Number(d.league?.id)!==Number(state.league.id)||Number(d.league?.season)!==Number(state.league.season)||JSON.stringify(p5Periods_(d.league))!==JSON.stringify(periods))throw Error('Incomplete or incompatible ESPN response');league=d.league;rounds.set(w,d.matchups);}
 const c=p5Verify_(league,rounds);p5State.champion=c;p5Render_();if(note)note.textContent=c?'All three championship rounds verified against ESPN.':'Championship pending: missing, conflicting or unsupported bracket evidence.';
 if(c&&['playoffs','battle'].includes(state.activeView)&&!document.hidden&&p4Motion_()){let shown=p5State.shown.has(c.key);try{shown=shown||localStorage.getItem(R10C_BROWSER_SCOPE+'ZENNI_P5_CELEBRATED')===c.key;}catch(e){}if(!shown){p5State.shown.add(c.key);try{localStorage.setItem(R10C_BROWSER_SCOPE+'ZENNI_P5_CELEBRATED',c.key);}catch(e){}p5Open_();}}
 }catch(e){p5State.champion=null;p5Render_();if(note)note.textContent='Verification unavailable; no champion declared from stale data. Retry when ESPN is available.';}finally{p5State.busy=false;if(button)button.disabled=false;}
}
function p5MaybeSync_(){const p=p5Periods_(state.league);if(p.length&&Number(state.league.currentWeek)>=p[2]&&Date.now()-p5State.lastAttempt>120000)p5Sync_();}
document.addEventListener('click',e=>{const id=e.target.closest('button')?.id;if(id==='p5-preview')p5Open_(true);if(id==='p5-replay')p5Open_();if(id==='p5-sync')p5Sync_(true);if(id==='p5-close')document.getElementById('p5-dialog')?.close();});

// Phase 6 local diagnostic UI.
document.addEventListener('DOMContentLoaded',()=>{const el=document.getElementById('p6-diagnostics');el?.addEventListener('toggle',()=>{if(el.open)p6RenderDiagnostics_();});document.getElementById('p6-update')?.addEventListener('click',p6RenderDiagnostics_);});

/* Phase 7: isolated appearance controller; never touches league state or API. */
(()=>{const root=document.documentElement,key='ZENNI_FANTASY_APPEARANCE_V1',dialog=document.getElementById('p7-dialog'),open=document.getElementById('p7-open');if(!dialog||!open)return;const options=[...dialog.querySelectorAll('[data-p7-choice]')],status=document.getElementById('p7-status'),current=document.getElementById('p7-current');const valid=id=>options.some(b=>b.dataset.p7Choice===id);function apply(id,save=false){if(!valid(id))id='original';root.dataset.p7Theme=id;let name='Original Zenni';for(const b of options){const selected=b.dataset.p7Choice===id;b.setAttribute('aria-pressed',String(selected));if(selected)name=b.querySelector('strong').textContent;}current.textContent=name;const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=getComputedStyle(root).getPropertyValue('--bg').trim();if(save){try{localStorage.setItem(key,id);status.textContent=name+' saved';}catch(e){status.textContent=name+' applied for this visit';}}}apply(root.dataset.p7Theme);open.addEventListener('click',()=>{status.textContent='';if(!dialog.open)dialog.showModal();});for(const b of options)b.addEventListener('click',()=>apply(b.dataset.p7Choice,true));document.getElementById('p7-reset').addEventListener('click',()=>apply('original',true));for(const id of ['p7-close','p7-done'])document.getElementById(id).addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>open.focus());window.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue);});})();

/* Phase 8 — read-only Legacy Center, fetched only when opened. */
const p8UI={data:null,busy:false,at:0};
function p8Stats_(s){
 const eligible=(s?.teams||[]).filter(t=>t.eligible),map=new Map(eligible.map(t=>[t.id,{...t,w:0,l:0,t:0,pf:0,n:0,streak:0,best:0,last:0}]));
 let high=null,margin=null;const rival=new Map();
 for(const week of [...(s?.weeks||[])].sort((a,b)=>a.week-b.week))for(const g of week.games){
  for(const [id,score,side] of [[g.home,g.hs,'HOME'],[g.away,g.as,'AWAY']]){const r=map.get(id);if(!r||typeof score!=='number')continue;const win=g.win===side,tie=g.win==='TIE';r.n++;r.pf+=score;if(win){r.w++;r.streak=r.last===week.week-1?r.streak+1:1;r.best=Math.max(r.best,r.streak);}else{r.streak=0;tie?r.t++:r.l++;}r.last=week.week;if(!high||score>high.score)high={name:r.name,score,week:week.week};}
  if(!map.has(g.home)||!map.has(g.away)||typeof g.hs!=='number'||typeof g.as!=='number')continue;
  const a=Math.min(g.home,g.away),b=Math.max(g.home,g.away),key=`${a}:${b}`;let r=rival.get(key);if(!r){r={a,b,aw:0,bw:0,ties:0,n:0};rival.set(key,r);}r.n++;const winner=g.win==='HOME'?g.home:g.win==='AWAY'?g.away:null;if(winner===a)r.aw++;else if(winner===b)r.bw++;else r.ties++;
  const gap=Math.abs(g.hs-g.as);if(winner&&(!margin||gap>margin.score))margin={name:map.get(winner).name,score:gap,week:week.week};
 }
 const teams=[...map.values()].sort((a,b)=>b.w-a.w||b.pf-a.pf);const streak=teams.reduce((best,t)=>!best||t.best>best.best?t:best,null);return {teams,high,margin,streak:streak?.best?streak:null,rival:[...rival.values()].sort((a,b)=>b.n-a.n||a.a-b.a||a.b-b.b)};
}
function p8Career_(d){const rows=new Map();for(const m of d.managers||[]){const s=d.seasons.find(x=>x.season===m.season),c=d.champions.find(x=>x.season===m.season),t=p8Stats_(s).teams.find(x=>x.id===m.id);if(!t&&!c?.teams.some(x=>x.id===m.id&&x.eligible))continue;let r=rows.get(m.key);if(!r){r={name:m.name,w:0,l:0,t:0,n:0,seasons:0,champ:0,playoffs:0};rows.set(m.key,r);}r.seasons++;if(t){r.w+=t.w;r.l+=t.l;r.t+=t.t;r.n+=t.n;}if(c){if(c.id===m.id)r.champ++;if(c.rounds[0].some(g=>g.home===m.id||g.away===m.id))r.playoffs++;}}return [...rows.values()].sort((a,b)=>b.champ-a.champ||b.w-a.w);}
function p8AllRecords_(d){const all=d.seasons.map(s=>({year:s.season,...p8Stats_(s)}));const best=(key,value)=>all.reduce((r,s)=>{const x=s[key];return x&&(!r||value(x)>value(r))?{...x,year:s.year}:r;},null);return {high:best('high',x=>x.score),margin:best('margin',x=>x.score),streak:best('streak',x=>x.best)};}
function p8CareerRivals_(d){const mappings=new Map((d.managers||[]).map(m=>[`${m.season}:${m.id}`,m]));const out=new Map();for(const s of d.seasons){for(const r of p8Stats_(s).rival){const a=mappings.get(`${s.season}:${r.a}`),b=mappings.get(`${s.season}:${r.b}`);if(!a||!b||a.key===b.key)continue;const flip=a.key>b.key,x=flip?b:a,y=flip?a:b,key=JSON.stringify([x.key,y.key]);let v=out.get(key);if(!v){v={a:x.name,b:y.name,aw:0,bw:0,ties:0,n:0};out.set(key,v);}v.aw+=flip?r.bw:r.aw;v.bw+=flip?r.aw:r.bw;v.ties+=r.ties;v.n+=r.n;}}return [...out.values()].sort((a,b)=>b.n-a.n);}
function p8Logo_(t){const name=String(t?.name||'?'),url=String(t?.logo||'');return `<span class="p8-logo">${/^https?:\/\//i.test(url)?`<img src="${escapeHtml(url)}" alt="" loading="lazy">`:escapeHtml(name.split(/\s+/).map(w=>w[0]).join('').slice(0,2))}</span>`;}
/* V11 RC2A — archive-only awards presentation. No write operations. */
function v11AwardRows_(d,year){
 const season=(d.seasons||[]).find(s=>s.season===year),conflict=(d.championConflicts||[]).some(c=>c.season===year);
 const champions=(d.champions||[]).filter(c=>c.season===year),c=champions.length===1&&!conflict?champions[0]:null;
 const out=[];if(c){const t=(c.teams||[]).find(t=>t.id===c.id);out.push({award:'League Champion',winner:t?.name||`Team ${c.id}`,notes:`Championship final: ${Number(c.score).toFixed(2)} – ${Number(c.runnerScore).toFixed(2)}.`,source:'ESPN archived championship',teamId:c.id});}
 const manual=(d.manual||[]).filter(a=>a.season===year);
 for(const a of manual){if(a.award==='Champion'&&c)continue;const matches=(season?.teams||[]).filter(t=>t.name===a.winner&&t.eligible);out.push({award:a.award,winner:a.winner,notes:a.notes,source:'Commissioner-entered',teamId:matches.length===1?matches[0].id:null});}
 return out;
}
function v11CareerAwards_(d,key){
 const out=[];for(const year of new Set((d.seasons||[]).map(s=>s.season))){for(const a of v11AwardRows_(d,year)){if(a.teamId==null)continue;const matches=(d.managers||[]).filter(m=>m.season===year&&m.id===a.teamId);if(matches.length===1&&matches[0].key===key&&(d.managers||[]).filter(m=>m.season===year&&m.key===key).length===1)out.push({...a,year});}}
 return out.sort((a,b)=>b.year-a.year);
}
function v11AwardCards_(rows){const e=escapeHtml;return rows.length?`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:14px;min-width:0">${rows.map(a=>`<article style="min-width:0;padding:20px;border:1px solid #a8874c;border-radius:14px;background:linear-gradient(150deg,rgba(196,153,65,.13),transparent 65%);display:flex;flex-direction:column;gap:10px"><span aria-hidden="true" style="font-size:30px;color:#d4aa58">${a.award==='League Champion'||a.award==='Champion'?'🏆':a.award==='MVP'?'★':a.award==='Comeback Manager'?'↗':'✦'}</span><small style="color:#d4aa58;font-weight:700;letter-spacing:.06em">${e(a.award)}${a.year?' · '+e(String(a.year)):''}</small><strong style="font-size:1.25rem;overflow-wrap:anywhere">${e(a.winner)}</strong><small class="p8-muted">${e(a.source)}</small><p style="margin:0;white-space:normal;overflow-wrap:anywhere;line-height:1.55">${e(a.notes||'No additional notes recorded.')}</p></article>`).join('')}</div>`:'<p class="p8-muted">No archived awards available for this selection.</p>';}

function p81RenderBase_(){
 const d=p8UI.data,host=document.getElementById('p8-content'),select=document.getElementById('p8-season');if(!d||!host||!select)return;
 const year=Number(select.value)||d.currentSeason,s=d.seasons.find(x=>x.season===year),c=d.champions.find(x=>x.season===year),manual=d.manual.filter(x=>x.season===year),stats=p8Stats_(s),name=id=>s?.teams.find(t=>t.id===id)?.name||`Team ${id}`,ct=c?.teams.find(t=>t.id===c.id),rt=c?.teams.find(t=>t.id===c.runner),e=escapeHtml,fmt=n=>Number(n).toFixed(2),metric=(label,r,detail)=>`<article class="p8-record"><small>${e(label)}</small><strong>${r?e(detail(r)):'—'}</strong><span>${r?e(r.name):'Awaiting evidence'}</span>${r?.week?`<small>Week ${r.week}</small>`:''}${r?.year?`<small>Season ${r.year}</small>`:''}</article>`;
 const career=p8Career_(d),all=p8AllRecords_(d),careerRivals=p8CareerRivals_(d);
 const wall=[...d.champions.map(x=>({season:x.season,name:x.teams.find(t=>t.id===x.id)?.name||`Team ${x.id}`,team:x.teams.find(t=>t.id===x.id),detail:`${fmt(x.score)} – ${fmt(x.runnerScore)} · ${x.evidence?"ESPN summary / final ranks reconciled":"ESPN verified"}`})),...d.manual.filter(x=>x.award==='Champion').map(x=>({season:x.season,name:x.winner,detail:`Commissioner-entered · ${x.notes}`}))].sort((a,b)=>b.season-a.season);
 const panel=(title,body)=>`<section class="p8-panel"><h3>${title}</h3>${body}</section>`,table=(headers,rows)=>`<div class="p8-table-wrap"><table><thead><tr>${headers.map(h=>`<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${e(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 const empty='<p class="p8-muted">No verified records available yet.</p>';
 host.innerHTML=`<div class="p8-metrics"><article><small>Selected season</small><strong>${year}</strong></article><article><small>Verified regular weeks</small><strong>${s?`${s.weeks.length}/${s.end}`:'—'}</strong></article><article><small>Archived champions</small><strong>${d.champions.length}</strong></article><article><small>Archive</small><strong>${d.archiveReady?'Ready':'Setup needed'}</strong></article></div>${d.warning?`<p class="p8-warning">${e(d.warning)}</p>`:''}${(d.championConflicts||[]).map(x=>`<p class="p8-warning">${x.season}: ${e(x.reason)}</p>`).join('')}
 ${panel('Wall of Champions',wall.length?`<div class="p8-wall">${wall.map(x=>`<article>${p8Logo_(x.team||{name:x.name})}<small>${x.season} · ZENNI CUP</small><strong>${e(x.name)}</strong><span>${e(x.detail)}</span></article>`).join('')}</div>`:empty)}
 ${panel(`${year} Championship`,c?`<div class="p8-champion">${p8Logo_(ct)}<div><small>${c.evidence?"ESPN FINAL RANK CONFIRMED":"VERIFIED CHAMPION"}</small><h3>${e(ct?.name||'Champion')}</h3><strong>${fmt(c.score)} – ${fmt(c.runnerScore)}</strong><p>Runner-up: ${e(rt?.name||'Runner-up')} · Three playoff victories</p><p class="p8-muted">${e(c.source||'')}</p></div></div>`:'<p class="p8-muted">No ESPN-verified championship archived for this season.</p>')}
 ${panel('League Records · selected season',`<p class="p8-muted">Records are based only on verified regular-season weeks. Gaps break winning streaks. BYE scores are excluded from margins and rivalries.</p><div class="p8-records">${metric('Highest weekly score',stats.high,r=>fmt(r.score))}${metric('Biggest eligible-team victory',stats.margin,r=>fmt(r.score))}${metric('Longest verified win streak',stats.streak,r=>`${r.best} games`)}</div>`)}
 ${panel('All-time records · available evidence',`<p class="p8-muted">Across seasons with captured regular-season evidence, not necessarily the entire league history.</p><div class="p8-records">${metric('Highest weekly score',all.high,r=>fmt(r.score))}${metric('Biggest eligible-team victory',all.margin,r=>fmt(r.score))}${metric('Longest verified win streak',all.streak,r=>`${r.best} games`)}</div>`)}
 ${panel('Manager Legacy · mapped careers',career.length?`<p class="p8-muted">Only commissioner-mapped identities and available verified games. Playoff appearances and titles require an archived championship path.</p>`+table(['Manager','Mapped seasons','W','L','T','Verified games','Playoffs','Titles'],career.map(r=>[r.name,r.seasons,r.w,r.l,r.t,r.n,r.playoffs,r.champ])):'<p class="p8-muted">No manager identities mapped yet. Add stable manager keys in LEAGUE_LEGACY_MANAGERS_V1 to link seasons without guessing ownership.</p>')}
 ${panel('Team Legacy · regular season',stats.teams.length?table(['Team','W','L','T','PF','Verified games'],stats.teams.map(t=>[t.name,t.w,t.l,t.t,fmt(t.pf),t.n])):empty)}
 ${panel('ESPN standings snapshot',s?.standings?.length?`<p class="p8-muted">Captured ${e(s.capturedAt)} · ESPN snapshot, not a reconstructed final ranking.</p>`+table(['Rank','Team','W','L','T','PF'],s.standings.map(t=>[t.rank??'—',name(t.id),t.wins,t.losses,t.ties,fmt(t.pf)])):empty)}
 ${panel(`${year} Awards Hall of Fame`,v11AwardCards_(v11AwardRows_(d,year))+'<p class="p8-muted">Archived championship and commissioner-entered awards only. Provisional rankings are not official awards.</p>')}
 ${panel('Historic Rivalries · selected season',stats.rival.length?table(['Team A','Team B','A wins','B wins','Ties','Games'],stats.rival.map(r=>[name(r.a),name(r.b),r.aw,r.bw,r.ties,r.n])):empty)}
 ${panel('All-time mapped rivalries',careerRivals.length?table(['Manager A','Manager B','A wins','B wins','Ties','Verified games'],careerRivals.map(r=>[r.a,r.b,r.aw,r.bw,r.ties,r.n])):'<p class="p8-muted">Map both managers to stable identity keys to connect rivalries across seasons.</p>')}
 ${panel('Evidence & coverage',s?`<p class="p8-muted">${e(s.source)}. Missing regular weeks: ${s.missing.length?e(s.missing.join(', ')):'None'}. Team IDs are season-specific; cross-season manager totals are not inferred.</p><div class="p8-weeks">${Array.from({length:s.end},(_,i)=>i+1).map(w=>`<span class="${s.weeks.some(x=>x.week===w)?'p8-ok':''}">WK ${w} · ${s.weeks.some(x=>x.week===w)?'Verified':'Pending'}</span>`).join('')}</div>`:empty)}`;
}
async function p8Load_(force=false){if(p8UI.busy)return;if(!force&&p8UI.data&&Date.now()-p8UI.at<300000){p8Render_();return;}const status=document.getElementById('p8-status'),select=document.getElementById('p8-season'),button=document.getElementById('p8-refresh');if(!status||!select||!button)return;p8UI.busy=true;button.disabled=true;status.textContent='Loading league history…';try{const d=await api_('legacy',{archive:1,...(force?{refresh:1}:{})});if(!d?.ok||!Array.isArray(d.seasons)||!Array.isArray(d.champions)||!Array.isArray(d.manual)||!Number.isInteger(d.currentSeason))throw Error(d?.error||'Invalid legacy response');p8UI.data=d;p8UI.at=Date.now();const old=Number(select.value),years=[...new Set([d.currentSeason,...d.seasons.map(x=>x.season),...d.champions.map(x=>x.season),...d.manual.map(x=>x.season)])].sort((a,b)=>b-a);select.replaceChildren(...years.map(y=>{const o=document.createElement('option');o.value=y;o.textContent=y;return o;}));select.value=years.includes(old)?old:d.currentSeason;select.disabled=false;p8Render_();status.textContent=d.archiveOnly?'Saved history loaded · latest verified capture':'History loaded · read-only';}catch(e){status.textContent='History unavailable: '+e.message+(p8UI.data?' · showing last loaded history':'');}finally{p8UI.busy=false;button.disabled=false;}}
document.addEventListener('click',e=>{if(e.target.closest('#p8-refresh'))p8Load_(true);});document.addEventListener('change',e=>{if(e.target.id==='p8-season')p8Render_();});

/* Phase 8.1 — focused museum navigation and evidence-aware comparison. */
const p81UI={section:'Overview',a:0,b:0};
function p81ShowSection_(){const host=document.getElementById('p8-content');if(!host)return;for(const p of host.querySelectorAll('[data-p81-section]'))p.hidden=!p.dataset.p81Section.split('|').includes(p81UI.section);for(const b of host.querySelectorAll('[data-p81-tab]'))b.setAttribute('aria-pressed',String(b.dataset.p81Tab===p81UI.section));}
function p81Rival_(){const d=p8UI.data,s=d?.seasons.find(x=>x.season===Number(document.getElementById('p8-season')?.value)),a=document.getElementById('p81-a'),b=document.getElementById('p81-b'),out=document.getElementById('p81-rival-result');if(!s||!a||!b||!out)return;p81UI.a=Number(a.value);p81UI.b=Number(b.value);const ta=s.teams.find(t=>t.id===p81UI.a),tb=s.teams.find(t=>t.id===p81UI.b);if(!ta||!tb||ta.id===tb.id){out.textContent='Select two different teams.';return;}const stats=p8Stats_(s),r=stats.rival.find(x=>x.a===Math.min(ta.id,tb.id)&&x.b===Math.max(ta.id,tb.id));const aw=r?(r.a===ta.id?r.aw:r.bw):0,bw=r?(r.a===ta.id?r.bw:r.aw):0;out.innerHTML=`<div class="p81-duel"><div>${p8Logo_(ta)}<strong>${escapeHtml(ta.name)}</strong><b>${aw}</b></div><div><small>VERIFIED MEETINGS</small><b>${r?.n||0}</b><small>${r?.ties||0} ties</small></div><div>${p8Logo_(tb)}<strong>${escapeHtml(tb.name)}</strong><b>${bw}</b></div></div><p class="p8-muted">${s.weeks.length}/${s.end} regular weeks archived. Unverified meetings are not counted.</p>`;}
function p8Render_(){
 p81RenderBase_();const host=document.getElementById('p8-content'),d=p8UI.data;if(!host||!d)return;const s=d.seasons.find(x=>x.season===Number(document.getElementById('p8-season')?.value));
 const panels=[...host.querySelectorAll(':scope > .p8-panel')];const groups=['Champions','Champions','Records','Records','Team History','Team History','Team History','Awards','Rivalries','Rivalries','Overview'];panels.forEach((p,i)=>{p.dataset.p81Section=groups[i]||'Overview';if([4,5,6,8,9].includes(i)){const h=p.querySelector('h3');if(h){const det=document.createElement('details');det.open=i===5||i===8;const sum=document.createElement('summary');sum.textContent=h.textContent;h.remove();det.append(sum,...Array.from(p.childNodes));p.append(det);}}});
 const nav=document.createElement('nav');nav.className='p81-nav';nav.setAttribute('aria-label','Legacy sections');nav.innerHTML=['Overview','Champions','Team History','Records','Rivalries','Awards'].map(x=>`<button type="button" data-p81-tab="${x}" aria-pressed="false">${x}</button>`).join('');host.prepend(nav);
 if(s){const stats=p8Stats_(s),eligible=s.teams.filter(t=>t.eligible),official=(s.standings||[]).filter(t=>eligible.some(x=>x.id===t.id)),best=official.slice().sort((a,b)=>b.wins-a.wins||a.losses-b.losses||b.pf-a.pf)[0],pf=official.slice().sort((a,b)=>b.pf-a.pf)[0],team=id=>eligible.find(t=>t.id===id),expected=Math.max(0,...official.map(t=>Number(t.wins)+Number(t.losses)+Number(t.ties||0))),complete=expected>0&&s.weeks.length===expected&&official.length===eligible.length&&official.every(t=>{const v=stats.teams.find(x=>x.id===t.id);return v&&v.w===Number(t.wins)&&v.l===Number(t.losses)&&v.t===Number(t.ties||0)&&Math.abs(v.pf-Number(t.pf))<.011;});
 const overview=document.createElement('section');overview.className='p8-panel';overview.dataset.p81Section='Overview';const card=(label,r,val)=>r?`<article>${p8Logo_(team(r.id))}<small>${label}</small><strong>${escapeHtml(team(r.id)?.name||'Team')}</strong><b>${escapeHtml(val)}</b></article>`:'';overview.innerHTML=`<h3>Season leaders · ESPN snapshot</h3><div class="p81-leaders">${card('Best record',best,best?`${best.wins}–${best.losses}${best.ties?'–'+best.ties:''}`:'')}${card('Most points',pf,pf?Number(pf.pf).toFixed(2):'')}</div><h3>Historical reconciliation</h3><p class="p8-muted">${s.weeks.length}/${expected||s.end} games reflected in the ESPN snapshot archived per team (season target ${s.end}). ${complete?'All eligible records and points reconcile.':'Partial or unreconciled history — records and rivalries are provisional.'}</p><div class="p81-track"><i style="width:${Math.min(100,s.weeks.length/s.end*100)}%"></i></div><p class="p8-muted">Missing weeks: ${escapeHtml(s.missing.join(', ')||'None')}. ${s.season===d.currentSeason?'Run recoverLeagueLegacyMissingWeeks in Apps Script, then captureLeagueLegacy and refresh history.':'Historical import is read-only in this dashboard.'}</p>`;nav.after(overview);
 const rival=document.createElement('section');rival.className='p8-panel';rival.dataset.p81Section='Rivalries';const opts=eligible.map(t=>`<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('');rival.innerHTML=`<h3>Rivalry matchup</h3><div class="p81-selects"><label>Team A<select id="p81-a">${opts}</select></label><label>Team B<select id="p81-b">${opts}</select></label></div><div id="p81-rival-result"></div>`;host.insertBefore(rival,panels[8]||null);const a=rival.querySelector('#p81-a'),b=rival.querySelector('#p81-b');a.value=eligible.some(t=>t.id===p81UI.a)?p81UI.a:eligible[0]?.id;b.value=eligible.some(t=>t.id===p81UI.b)?p81UI.b:eligible[1]?.id;p81Rival_();
 const teamPanel=panels[5];if(teamPanel){const gallery=document.createElement('div');gallery.className='p81-leaders';gallery.innerHTML=stats.teams.map(t=>`<article>${p8Logo_(t)}<strong>${escapeHtml(t.name)}</strong><b>${t.w}–${t.l}${t.t?'–'+t.t:''}</b><small>${t.n} verified games · ${t.pf.toFixed(2)} PF</small></article>`).join('');teamPanel.prepend(gallery);}
 }p81ShowSection_();
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-p81-tab]');if(b){p81UI.section=b.dataset.p81Tab;p81ShowSection_();}});document.addEventListener('change',e=>{if(['p81-a','p81-b'].includes(e.target.id))p81Rival_();});

/* Phase 8.4B — show imported postseason and historical source coverage. */
const p84bRenderOriginal_=p8Render_;
p8Render_=function(){p84bRenderOriginal_();const host=document.getElementById('p8-content'),d=p8UI.data,s=d?.seasons.find(x=>x.season===Number(document.getElementById('p8-season')?.value));if(!host||!s?.evidence)return;const e=escapeHtml,team=id=>s.teams.find(t=>t.id===id),c=d.champions.find(x=>x.season===s.season);const panel=document.createElement('section');panel.className='p8-panel';panel.dataset.p81Section='Overview|Champions';panel.innerHTML=`<h3>Historical source verification</h3><p class="p8-muted">${e(s.source)}. Boxscore final coverage is ${s.evidence.boxscoreFinalMatches}/${s.evidence.boxscoreExpected}; aggregate reconciliation is not independent game-by-game verification.</p>`;host.append(panel);if(c){const path=document.createElement('section');path.className='p8-panel';path.dataset.p81Section='Champions';path.innerHTML='<h3>Championship journey</h3><div class="p81-leaders">'+c.rounds.map((r,i)=>{const g=r.find(x=>x.home===c.id||x.away===c.id);if(!g)return '';const h=g.home===c.id,opp=team(h?g.away:g.home);return `<article>${p8Logo_(opp)}<small>${['Quarterfinals','Semifinals','Championship'][i]} · Week ${g.week}</small><strong>${e(opp?.name||'Opponent')}</strong><b>${(h?g.hs:g.as).toFixed(2)} – ${(h?g.as:g.hs).toFixed(2)}</b></article>`;}).join('')+'</div>';host.append(path);}p81ShowSection_();};

/* Phase 8.4C — career profiles from explicit season/manager mappings. */
function p84cCareers_(d){
 const out=new Map(),slots=new Set(),keys=new Set();
 for(const m of d.managers||[]){const slot=`${m.season}:${m.id}`,key=`${m.season}:${m.key}`;if(slots.has(slot)||keys.has(key))throw Error('Duplicate manager mapping');slots.add(slot);keys.add(key);
 const s=d.seasons.find(x=>x.season===m.season),t=p8Stats_(s).teams.find(x=>x.id===m.id);if(!t)continue;
 const c=d.champions.find(x=>x.season===m.season),games=Array.isArray(s.postseason)?s.postseason.flatMap(w=>w.games||[]):(c?.rounds||[]).flat();
 const playoff=games.filter(g=>g.tier==='WINNERS_BRACKET'&&(g.home===m.id||g.away===m.id));const pw=playoff.filter(g=>g.win===(g.home===m.id?'HOME':'AWAY')).length,pt=playoff.filter(g=>g.win==='TIE').length;
 const v={year:s.season,team:t,w:t.w,l:t.l,t:t.t,pf:t.pf,n:t.n,end:s.end,pw,pl:playoff.length-pw-pt,pt,playoffKnown:!!c||Array.isArray(s.postseason),champ:c?.id===m.id,source:s.source||'Archived evidence'};
 let r=out.get(m.key);if(!r){r={key:m.key,name:m.name,history:[]};out.set(m.key,r);}r.history.push(v);
 }
 return [...out.values()].map(r=>{r.history.sort((a,b)=>b.year-a.year);r.name=(d.managers||[]).find(m=>m.key===r.key&&m.season===r.history[0].year)?.name||r.name;for(const k of ['w','l','t','pf','n','pw','pl','pt'])r[k]=r.history.reduce((a,s)=>a+s[k],0);r.champ=r.history.filter(s=>s.champ).length;r.appearances=r.history.filter(s=>s.pw+s.pl+s.pt>0).length;r.pct=r.n?(r.w+.5*r.t)/r.n:0;return r;}).sort((a,b)=>b.champ-a.champ||b.w-a.w||b.pf-a.pf||a.name.localeCompare(b.name));
}
const p84cUI={key:'',sort:'titles'};
function p84cProfile_(){const panel=document.getElementById('p84c-careers');if(!panel||!p8UI.data)return;const d=p8UI.data,e=escapeHtml,fmt=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});let rows;try{rows=p84cCareers_(d);}catch(err){panel.textContent=err.message;return;}const mapped=rows.reduce((n,r)=>n+r.history.length,0),eligible=d.seasons.reduce((n,s)=>n+s.teams.filter(t=>t.eligible).length,0);const order=p84cUI.sort==='pf'?(a,b)=>b.pf-a.pf:p84cUI.sort==='pct'?(a,b)=>b.pct-a.pct||b.n-a.n:p84cUI.sort==='wins'?(a,b)=>b.w-a.w:(a,b)=>b.champ-a.champ||b.w-a.w;rows.sort(order);const r=rows.find(x=>x.key===p84cUI.key)||rows[0];if(r)p84cUI.key=r.key;
 const rec=(w,l,t)=>`${w}–${l}${t?'–'+t:''}`;const cell=(a,b)=>`<article class="p8-record"><small>${e(a)}</small><strong>${e(b)}</strong></article>`;
 panel.innerHTML=`<h3>All-time Manager Legacy</h3><p class="p8-muted">${mapped}/${eligible} eligible season-team identities mapped. Regular-season statistics use archived games only; current season may be incomplete. Playoff totals count championship bracket games only, not consolation. Owner mapping assumes the recorded primary owner managed the season; commissioner review is required for transfers or co-owners.</p>${!r?'<p class="p8-muted">Run previewLeagueManagerLegacy and mapLeagueHistoricalManagers in Apps Script.</p>':`<div class="p81-selects"><label>Manager<select id="p84c-manager">${rows.map(x=>`<option value="${e(x.key)}" ${x.key===r.key?'selected':''}>${e(x.name)}</option>`).join('')}</select></label><label>Rank by<select id="p84c-sort">${[['titles','Championships'],['wins','Wins'],['pct','Win percentage'],['pf','Points for']].map(([k,v])=>`<option value="${k}" ${p84cUI.sort===k?'selected':''}>${v}</option>`).join('')}</select></label></div><div class="p8-champion">${p8Logo_(r.history[0].team)}<div><small>CAREER PROFILE</small><h3>${e(r.name)}</h3><p>${r.champ} championship${r.champ===1?'':'s'} · ${r.history.length} mapped season(s)</p></div></div><div class="p8-records">${cell('Career record',rec(r.w,r.l,r.t))}${cell('Win percentage',(r.pct*100).toFixed(2)+'%')}${cell('Regular-season PF',fmt(r.pf))}${cell('Championships',String(r.champ))}${cell('Archived playoff record',r.history.some(s=>s.playoffKnown)?rec(r.pw,r.pl,r.pt):'Pending')}${cell('Verified playoff appearances',String(r.appearances))}</div><h3>Career awards</h3>${v11AwardCards_(v11CareerAwards_(d,r.key))}<h3>Season history & achievements</h3><div class="p81-leaders">${r.history.map(s=>`<article>${p8Logo_(s.team)}<small>${s.year} · ${s.n}/${s.end} regular games</small><strong>${e(s.team.name)}</strong><b>${rec(s.w,s.l,s.t)}</b><span>${fmt(s.pf)} PF</span><small>${s.champ?'CHAMPION · ':''}${s.w>=10?'10+ WINS · ':''}${s.playoffKnown?'Playoffs '+rec(s.pw,s.pl,s.pt):'Playoff evidence pending'}</small><small>${e(s.source)}</small></article>`).join('')}</div><h3>Career leaderboard</h3><div class="p8-table-wrap"><table><thead><tr><th>Manager</th><th>W–L–T</th><th>Win %</th><th>PF</th><th>Titles</th><th>Seasons</th></tr></thead><tbody>${rows.map(x=>`<tr><td><button type="button" data-p84c-key="${e(x.key)}">${e(x.name)}</button></td><td>${rec(x.w,x.l,x.t)}</td><td>${(x.pct*100).toFixed(2)}%</td><td>${fmt(x.pf)}</td><td>${x.champ}</td><td>${x.history.length}</td></tr>`).join('')}</tbody></table></div>`}`;
}
const p84cRenderPrevious_=p8Render_;
p8Render_=function(){p84cRenderPrevious_();const host=document.getElementById('p8-content'),nav=host?.querySelector('.p81-nav');if(!nav)return;const btn=document.createElement('button');btn.type='button';btn.dataset.p81Tab='Managers';btn.textContent='Managers';nav.append(btn);const panel=document.createElement('section');panel.className='p8-panel';panel.id='p84c-careers';panel.dataset.p81Section='Managers';host.append(panel);p84cProfile_();p81ShowSection_();};
document.addEventListener('change',ev=>{if(ev.target.id==='p84c-manager'){p84cUI.key=ev.target.value;p84cProfile_();}if(ev.target.id==='p84c-sort'){p84cUI.sort=ev.target.value;p84cProfile_();}});
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-p84c-key]');if(b){p84cUI.key=b.dataset.p84cKey;p84cProfile_();}});
/* Phase 8.4D — archive-only cross-season rivalries. */
function p84dIndex_(d){
 const slots=new Map(), managers=new Map(), seasonKeys=new Set(), games=[], seen=new Map();
 for(const s of d.seasons||[]){if(seasonKeys.has(s.season))throw Error('Duplicate season archive');seasonKeys.add(s.season);}
 const used=new Set();
 for(const m of d.managers||[]){const s=d.seasons.find(s=>s.season===m.season),t=s?.teams.find(t=>t.id===m.id&&t.eligible);if(!t)continue;const slot=`${m.season}:${m.id}`,owner=JSON.stringify([m.season,m.key]);if(slots.has(slot)||used.has(owner))throw Error('Ambiguous manager identity');used.add(owner);slots.set(slot,m);if(!managers.has(m.key)||managers.get(m.key).year<m.season)managers.set(m.key,{key:m.key,name:m.name,team:t,year:m.season});}
 for(const s of d.seasons||[]){const c=(d.champions||[]).find(c=>c.season===s.season),post=Array.isArray(s.postseason)?s.postseason.flatMap(w=>w.games||[]):(c?.rounds||[]).flat();
 for(const [kind,rows] of [['regular',(s.weeks||[]).flatMap(w=>w.games||[])],['post',post]])for(const g of rows){
 const h=slots.get(`${s.season}:${g.home}`),a=slots.get(`${s.season}:${g.away}`);if(!h||!a)continue;if(h.key===a.key)throw Error('Self matchup in mapped archive');
 const equal=g.hs===g.as,decision=s.evidence?.equalScoreDecisions?.find(x=>x.id===g.id&&x.week===g.week&&x.winner===g.win&&x.homeScore===g.hs&&x.awayScore===g.as);
 if(!Number.isInteger(g.id)||!Number.isInteger(g.week)||!Number.isFinite(g.hs)||!Number.isFinite(g.as)||(!g.hs&&!g.as)||!['HOME','AWAY','TIE'].includes(g.win)||g.win!==(g.hs>g.as?'HOME':g.as>g.hs?'AWAY':'TIE')&&!(equal&&decision))throw Error(`Invalid archived matchup ${s.season}/${g.id}`);
 if((kind==='regular')!==(g.week<=s.end))throw Error('Archive period conflict');
 const k=`${s.season}:${g.id}`,signature=JSON.stringify([kind,g.week,g.home,g.away,g.hs,g.as,g.win,g.tier]);if(seen.has(k)){if(seen.get(k)!==signature)throw Error('Conflicting duplicate matchup');continue;}seen.set(k,signature);
 games.push({...g,year:s.season,kind:kind==='regular'?'regular':g.tier==='WINNERS_BRACKET'?'championship':'consolation',hk:h.key,ak:a.key,hn:s.teams.find(t=>t.id===g.home).name,an:s.teams.find(t=>t.id===g.away).name,decision,source:s.source||'Archived evidence'});
 }}return {managers:[...managers.values()].sort((a,b)=>a.name.localeCompare(b.name)),games};
}
function p84dFilter_(g,filter){return filter==='all'||filter===g.kind||filter==='post'&&g.kind!=='regular';}
function p84dSeries_(games,a,b,filter='all'){
 const rows=games.filter(g=>p84dFilter_(g,filter)&&((g.hk===a&&g.ak===b)||(g.hk===b&&g.ak===a))).sort((x,y)=>x.year-y.year||x.week-y.week||x.id-y.id).map(g=>{const h=g.hk===a;return {...g,ap:h?g.hs:g.as,bp:h?g.as:g.hs,aname:h?g.hn:g.an,bname:h?g.an:g.hn,result:g.win==='TIE'?'T':g.win===(h?'HOME':'AWAY')?'A':'B'};});
 const aw=rows.filter(g=>g.result==='A').length,bw=rows.filter(g=>g.result==='B').length,n=rows.length,last=rows[n-1];let streak=0;for(let i=n-1;i>=0&&rows[i].result===last?.result;i--)streak++;
 const biggest=rows.reduce((v,g)=>g.result!=='T'&&(!v||Math.abs(g.ap-g.bp)>Math.abs(v.ap-v.bp))?g:v,null);
 return {rows,aw,bw,t:n-aw-bw,n,avgA:n?rows.reduce((v,g)=>v+g.ap,0)/n:null,avgB:n?rows.reduce((v,g)=>v+g.bp,0)/n:null,avgMargin:n?rows.reduce((v,g)=>v+Math.abs(g.ap-g.bp),0)/n:null,biggest,last,streak,post:rows.filter(g=>g.kind!=='regular').length};
}
const p84dUI={a:'',b:'',filter:'all'};
function p84dRender_(){const host=document.getElementById('p84d-rivals');if(!host)return;const e=escapeHtml,fmt=x=>x==null?'—':x.toFixed(2);let idx;try{idx=p84dIndex_(p8UI.data);}catch(err){host.textContent='Rivalry archive validation: '+err.message;return;}const m=idx.managers;if(m.length<2){host.textContent='At least two mapped managers are required.';return;}const a=m.find(x=>x.key===p84dUI.a)||m.find(x=>x.name==='Main Event Dante')||m[0],b=m.find(x=>x.key===p84dUI.b&&x.key!==a.key)||m.find(x=>x.key!==a.key&&x.name.toLowerCase()==='iambad2')||m.find(x=>x.key!==a.key);p84dUI.a=a.key;p84dUI.b=b.key;const s=p84dSeries_(idx.games,a.key,b.key,p84dUI.filter),opts=(selected,other)=>m.map(x=>`<option value="${e(x.key)}" ${x.key===selected?'selected':''} ${x.key===other?'disabled':''}>${e(x.name)}</option>`).join(''),label=g=>g.kind==='regular'?'Regular season':g.kind==='championship'?'Championship bracket':'Consolation / other postseason',winner=g=>g.result==='A'?g.aname:g.result==='B'?g.bname:'Tie',metric=(k,v)=>`<article class="p8-record"><small>${e(k)}</small><strong>${e(String(v))}</strong></article>`;
 const pairs=[];for(let i=0;i<m.length;i++)for(let j=i+1;j<m.length;j++){const r=p84dSeries_(idx.games,m[i].key,m[j].key,p84dUI.filter);if(r.n>=2)pairs.push({a:m[i],b:m[j],r});}const closest=pairs.slice().sort((x,y)=>x.r.avgMargin-y.r.avgMargin||y.r.n-x.r.n).slice(0,5),dominant=pairs.slice().sort((x,y)=>Math.max(y.r.aw,y.r.bw)/y.r.n-Math.max(x.r.aw,x.r.bw)/x.r.n||y.r.n-x.r.n).slice(0,5);const ranks=(rows,mode)=>rows.length?rows.map(x=>`<button class="p84d-pair" type="button" data-p84d-a="${e(x.a.key)}" data-p84d-b="${e(x.b.key)}"><span>${e(x.a.name)} vs ${e(x.b.name)}</span><b>${mode==='close'?fmt(x.r.avgMargin)+' avg margin':x.r.aw+'–'+x.r.bw+' · '+(Math.max(x.r.aw,x.r.bw)/x.r.n*100).toFixed(0)+'% win share'}</b><small>${x.r.n} meetings</small></button>`).join(''):'<p class="p8-muted">No series with at least two archived meetings.</p>';
 host.innerHTML=`<header class="p84d-header"><small>ZENNI LEAGUE · ARCHIVED HISTORY</small><h3>All-Time Rivalry Center</h3><p>Every battle. Every season. Every victory.</p></header><p class="p8-muted">Across mapped managers and available archived games only. Season dropdown does not restrict this comparison. BYE and unmapped teams are excluded. ${e((p8UI.data.seasons||[]).map(x=>`${x.season}: ${x.weeks.length}/${x.end} regular weeks`).join(' · '))}. Postseason coverage: imported full seasons or archived championship paths only; missing meetings are not inferred.</p><div class="p81-selects"><label>Manager A<select id="p84d-a">${opts(a.key,b.key)}</select></label><label>Manager B<select id="p84d-b">${opts(b.key,a.key)}</select></label><label>Games<select id="p84d-filter">${[['all','All archived games'],['regular','Regular season'],['post','All postseason'],['championship','Championship bracket'],['consolation','Consolation / other postseason']].map(([k,v])=>`<option value="${k}" ${p84dUI.filter===k?'selected':''}>${v}</option>`).join('')}</select></label></div><div class="p81-duel p84d-duel"><div>${p8Logo_(a.team)}<strong>${e(a.name)}</strong><b>${s.aw}</b></div><div><small>ARCHIVED MEETINGS</small><b>${s.n}</b><small>${s.t} ties</small></div><div>${p8Logo_(b.team)}<strong>${e(b.name)}</strong><b>${s.bw}</b></div></div>${s.n?`<div class="p84d-bar" aria-label="Win distribution"><i style="flex:${s.aw}"></i><i style="flex:${s.t}"></i><i style="flex:${s.bw}"></i></div>`:''}<div class="p8-records">${metric('Average points · A',fmt(s.avgA))}${metric('Average points · B',fmt(s.avgB))}${metric('Average absolute margin',fmt(s.avgMargin))}${metric('Biggest victory',s.biggest?`${winner(s.biggest)} · ${fmt(Math.abs(s.biggest.ap-s.biggest.bp))}`:'—')}${metric('Current archived series streak',s.last?`${winner(s.last)} · ${s.streak} ${s.last.result==='T'?'ties':'wins'}`:'—')}${metric('Postseason meetings',s.post)}${metric('Last archived meeting',s.last?`${s.last.year} · Week ${s.last.week}`:'—')}</div><h3>Matchup timeline</h3>${s.n?`<div class="p8-table-wrap"><table><thead><tr><th>Season / week</th><th>Matchup</th><th>Score A – B</th><th>Official result</th><th>Evidence</th></tr></thead><tbody>${s.rows.slice().reverse().map(g=>`<tr><td>${g.year} / ${g.week}<br><small>${label(g)}</small></td><td>${e(g.aname)} vs ${e(g.bname)}</td><td>${fmt(g.ap)} – ${fmt(g.bp)}</td><td>${e(winner(g))}${g.decision?'<br><small>Bench-points decision · commissioner-confirmed rule</small>':''}</td><td><small>${e(g.decision?'Summary + scoped boxscore agree; bench totals '+(g.decision.benchVerified?'verified':'unavailable'):g.source)}</small></td></tr>`).join('')}</tbody></table></div>`:'<p class="p8-muted">No archived meetings for this selection. This does not establish that these managers never played.</p>'}<div class="p84d-ranks"><section><h3>Closest rivalries</h3><p class="p8-muted">Lowest average absolute margin · minimum 2 games</p>${ranks(closest,'close')}</section><section><h3>Most dominant rivalries</h3><p class="p8-muted">Highest one-sided win share · minimum 2 games</p>${ranks(dominant,'dominant')}</section></div>`;
}
const p84dPrevious_=p8Render_;
p8Render_=function(){p84dPrevious_();const host=document.getElementById('p8-content');if(!host?.querySelector('.p81-nav'))return;const panel=document.createElement('section');panel.className='p8-panel';panel.id='p84d-rivals';panel.dataset.p81Section='Rivalries';const first=host.querySelector('[data-p81-section="Rivalries"]');host.insertBefore(panel,first||null);p84dRender_();p81ShowSection_();};
document.addEventListener('change',e=>{if(e.target.id==='p84d-a')p84dUI.a=e.target.value;else if(e.target.id==='p84d-b')p84dUI.b=e.target.value;else if(e.target.id==='p84d-filter')p84dUI.filter=e.target.value;else return;p84dRender_();});
document.addEventListener('click',e=>{const b=e.target.closest('[data-p84d-a]');if(b){p84dUI.a=b.dataset.p84dA;p84dUI.b=b.dataset.p84dB;p84dRender_();document.getElementById('p84d-rivals')?.scrollIntoView({block:'start'});}});

/* Phase 9.3: read-only public announcements, independent of scoring startup. */
(()=>{let busy=false;let timer=null;async function refresh(){if(busy||document.hidden)return;busy=true;try{const d=await api_('announcements');if(!d?.ok||!Array.isArray(d.announcements))return;const host=document.getElementById('overviewHero');if(!host)return;let panel=document.getElementById('o93-announcements');if(!panel){panel=document.createElement('section');panel.id='o93-announcements';panel.className='p8-panel';panel.style.margin='12px 0';host.after(panel);}panel.replaceChildren();const now=Date.now(),active=d.announcements.filter(a=>Date.parse(a.startsAt)<=now&&now<Date.parse(a.endsAt));panel.hidden=!active.length;for(const a of active){const item=document.createElement('article'),h=document.createElement('h3'),p=document.createElement('p');h.textContent=a.title;p.textContent=a.message;p.style.whiteSpace='pre-wrap';item.dataset.expires=a.endsAt;item.append(h,p);panel.append(item);}}catch(e){/* Announcements must never block scores. */}finally{busy=false;}}function tick(){const p=document.getElementById('o93-announcements');if(p){for(const x of p.querySelectorAll('[data-expires]'))if(Date.parse(x.dataset.expires)<=Date.now())x.remove();p.hidden=!p.children.length;}}function boot(){setTimeout(refresh,1200);timer=setInterval(refresh,300000);setInterval(tick,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();refresh();}});}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();})();

/* Phase 9.4 — private portal launcher; authentication is enforced by Apps Script, not this link. */
(()=>{function mount(){const bar=document.querySelector('.p7-toolbar');if(!bar||document.getElementById('p94-commissioner'))return;const a=document.createElement('a');a.id='p94-commissioner';a.className='p7-open';a.textContent='Commissioner ↗';a.href='https://script.google.com/a/macros/zennioptical.com/s/AKfycbzy-OXLzEavAwWnsdz_AwSLftknr5tpG5W20k2lMuzTwZlQit4qUmmk1k9DNBjFD9nM/exec';a.target='_blank';a.rel='noopener noreferrer';a.style.textDecoration='none';a.setAttribute('aria-label','Open private Commissioner Center in a new tab');bar.append(a);}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();})();

function r10c3bBrowserRules_(league){
 const r=league?.seasonRules;if(!r||r.year!==R10C_BROWSER_SEASON||Number(league.season)!==r.year||r.regularWeeks!==Number(league.regularSeasonWeeks)||r.playoffTeams!==8||Number(league.playoffTeams)!==8||Number(league.playoffMatchupPeriodLength)!==1||!Array.isArray(r.roundWeeks)||JSON.stringify(r.roundWeeks)!==JSON.stringify([r.regularWeeks+1,r.regularWeeks+2,r.regularWeeks+3])||!['BENCH_POINTS','UNCONFIRMED'].includes(r.tiebreaker))return null;return r;
}
