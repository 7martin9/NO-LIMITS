(() => {
  'use strict';

  const Config = window.WORD_RELAY_CONFIG || {
    title: 'SLOVNÍ ŠTAFETA',
    subtitle: 'Týmová hra na popisování slov s velkým časovačem.',
    modes: ['team'],
    storageKey: 'slovni_stafeta_party_v1'
  };

  const STORAGE_KEY = Config.storageKey || 'slovni_stafeta_party_v1';
  const HOLD_DURATION_MS = 2000;
  const MAX_HISTORY_ITEMS = 100;
  const MAX_TEAMS = 6;

  const TEAM_PALETTE = [
    { color: '#38bdf8', defaultName: 'Tým Modří' },
    { color: '#fb923c', defaultName: 'Tým Oranžoví' },
    { color: '#22d3a6', defaultName: 'Tým Zelení' },
    { color: '#c084fc', defaultName: 'Tým Fialoví' },
    { color: '#fb7185', defaultName: 'Tým Koráloví' },
    { color: '#facc15', defaultName: 'Tým Žlutí' }
  ];

  const ABSTINENT_PENALTIES = {
    nealko: { 1: '½ nealko panáku', 2: 'Nealko panák', icon: '🥤' },
    sharp: { 1: '½ ostrého shotu', 2: 'Ostrý shot', icon: '🌶️' },
    curse: { 1: 'Malé prokletí / úkol', 2: 'Prokletí / úkol', icon: '🎭' }
  };

  const Packs = window.WORD_RELAY_PACKS || {};
  const Shared = window.PartyPlayers;

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitial(name) {
    const trimmed = String(name || '').trim();
    return trimmed ? trimmed.charAt(0).toUpperCase() : '?';
  }

  function createId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function deepClone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function pluralize(count, one, few, many) {
    const n = Math.abs(Number(count) || 0);
    if (n === 1) return `${n} ${one}`;
    if (n >= 2 && n <= 4) return `${n} ${few}`;
    return `${n} ${many}`;
  }

  function formatPlayers(n) {
    return pluralize(n, 'hráč', 'hráči', 'hráčů');
  }

  function formatTeams(n) {
    return pluralize(n, 'tým', 'týmy', 'týmů');
  }

  function formatPoints(n) {
    return pluralize(n, 'bod', 'body', 'bodů');
  }

  function formatShotsValue(halves) {
    const val = (Number(halves) || 0) / 2;
    if (Math.abs((val % 1) - 0.5) < 0.001) {
      return `${val.toFixed(1).replace('.', ',')} panáku`;
    }
    return pluralize(Math.round(val), 'panák', 'panáky', 'panáků');
  }

  function formatPenaltyText(abstinent, penaltyKey, halves) {
    const h = Number(halves) || 1;
    if (!abstinent) {
      return `🥃 ${formatShotsValue(h)}`;
    }
    const meta = ABSTINENT_PENALTIES[penaltyKey] || ABSTINENT_PENALTIES.nealko;
    const text = meta[h] || `${formatShotsValue(h)} (nealko)`;
    return `${meta.icon} ${text}`;
  }

  function formatDateTime(iso) {
    try {
      return new Date(iso).toLocaleString('cs-CZ', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  }

  function applyRowColorVars(el, color, tintAlpha = 0.09, borderAlpha = 0.34) {
    el.style.setProperty('--row-color', color);
    el.style.setProperty('--row-tint', Shared.hexToRgba(color, tintAlpha));
    el.style.setProperty('--row-border', Shared.hexToRgba(color, borderAlpha));
  }

  function applyActiveTeamTheme(color) {
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--team-color', color);
    rootStyle.setProperty('--team-tint', Shared.hexToRgba(color, 0.14));
    rootStyle.setProperty('--team-glow', Shared.hexToRgba(color, 0.32));
    rootStyle.setProperty('--team-border', Shared.hexToRgba(color, 0.52));
  }

  function getTopicList() {
    const items = [{ key: 'mix', label: 'Mix', icon: '🎲' }];
    Object.entries(Packs).forEach(([key, pack]) => {
      items.push({ key, label: pack.label, icon: pack.icon || '🎯' });
    });
    return items;
  }

  function getTopicLabel(key) {
    if (key === 'mix') return 'Mix';
    return Packs[key] ? Packs[key].label : 'Mix';
  }

  function buildDeck(topicKey) {
    const keys = topicKey === 'mix' ? Object.keys(Packs) : [topicKey];
    const cards = [];
    keys.forEach((pk) => {
      const pack = Packs[pk];
      if (!pack || !Array.isArray(pack.cards)) return;
      pack.cards.forEach((c) => {
        cards.push({
          word: c.word,
          forbidden: Array.isArray(c.forbidden) ? c.forbidden : [],
          topicLabel: pack.label,
          topicIcon: pack.icon || '🎯'
        });
      });
    });
    return shuffleArray(cards);
  }

  function createDefaultTeams() {
    return [
      { id: 'team-0', name: TEAM_PALETTE[0].defaultName, color: TEAM_PALETTE[0].color },
      { id: 'team-1', name: TEAM_PALETTE[1].defaultName, color: TEAM_PALETTE[1].color }
    ];
  }

  function loadStorage() {
    const defaults = {
      settings: {
        topic: 'mix',
        duration: 45,
        describeMode: 'forbidden',
        roundsPerTeam: 3,
        foulMode: 'continue',
        penaltyHalves: 1,
        abstinentPenalty: 'nealko',
        sound: true
      },
      draftTeams: createDefaultTeams(),
      draftAssignments: {}, // lowercase player name -> teamId
      activeMatch: null,
      lastResult: null,
      undoMatchSnapshot: null,
      stats: {},
      history: []
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      const draftTeams =
        Array.isArray(parsed.draftTeams) && parsed.draftTeams.length >= 2
          ? parsed.draftTeams
          : defaults.draftTeams;
      return {
        settings: {
          ...defaults.settings,
          ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {})
        },
        draftTeams,
        draftAssignments:
          parsed.draftAssignments && typeof parsed.draftAssignments === 'object'
            ? parsed.draftAssignments
            : {},
        activeMatch:
          parsed.activeMatch && Array.isArray(parsed.activeMatch.teams) && parsed.activeMatch.teams.length >= 2
            ? parsed.activeMatch
            : null,
        lastResult: parsed.lastResult && parsed.lastResult.id ? parsed.lastResult : null,
        undoMatchSnapshot: parsed.undoMatchSnapshot || null,
        stats: parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {},
        history: Array.isArray(parsed.history) ? parsed.history : []
      };
    } catch {
      return defaults;
    }
  }

  const state = {
    players: Shared.load(),
    ...loadStorage(),
    currentView: 'setup',
    previousViewBeforeSubpage: 'setup',
    openHistoryIds: new Set(),
    // Runtime timer
    timerRafId: null,
    turnEndTs: 0,
    secondsLeft: 45,
    lastBeepSec: null,
    paused: false,
    // Card-level undo during current turn
    turnCardUndo: []
  };

  let audioCtx = null;
  let toastTimer = null;

  function playBeep(freq = 660, durationMs = 90, gainLevel = 0.08) {
    if (!state.settings.sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.value = gainLevel;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      setTimeout(() => {
        osc.stop();
        osc.disconnect();
        gain.disconnect();
      }, durationMs);
    } catch {
      // ignorovat chybu audia
    }
  }

  function buzz(pattern) {
    if (!state.settings.sound) return;
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {
      // ignorovat
    }
  }

  function saveStorage() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          settings: state.settings,
          draftTeams: state.draftTeams,
          draftAssignments: state.draftAssignments,
          activeMatch: state.activeMatch,
          lastResult: state.lastResult,
          undoMatchSnapshot: state.undoMatchSnapshot,
          stats: state.stats,
          history: state.history.slice(0, MAX_HISTORY_ITEMS)
        })
      );
    } catch {
      // ignorovat plné localStorage
    }
  }

  function showToast(msg) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2400);
  }

  function showView(viewName) {
    state.currentView = viewName;
    document.body.dataset.view = viewName;
    document.querySelectorAll('.view').forEach((sec) => {
      sec.hidden = sec.id !== `view-${viewName}`;
    });
    closeDropdown();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }

  function closeDropdown() {
    const trigger = document.getElementById('btn-setup-dropdown');
    const panel = document.getElementById('setup-dropdown-panel');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
    if (panel) panel.hidden = true;
  }

  function updateHistoryBadges() {
    const count = state.history.length;
    const b1 = document.getElementById('setup-history-badge');
    const b2 = document.getElementById('menu-history-badge');
    if (b1) b1.textContent = String(count);
    if (b2) b2.textContent = String(count);
  }

  function attachHoldButton(btnId, onComplete) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const fill = btn.querySelector('.hold-fill');
    let rafId = null;
    let startTs = 0;
    let active = false;

    function reset() {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      btn.classList.remove('is-holding');
      if (fill) fill.style.width = '0%';
    }

    function step(ts) {
      if (!active) return;
      const pct = Math.min(100, ((ts - startTs) / HOLD_DURATION_MS) * 100);
      if (fill) fill.style.width = `${pct}%`;
      if (pct >= 100) {
        reset();
        onComplete();
        return;
      }
      rafId = requestAnimationFrame(step);
    }

    function start(ev) {
      if (ev.button && ev.button !== 0) return;
      reset();
      active = true;
      startTs = performance.now();
      btn.classList.add('is-holding');
      rafId = requestAnimationFrame(step);
    }

    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', reset);
    btn.addEventListener('pointerleave', reset);
    btn.addEventListener('pointercancel', reset);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* ---------- Team assignment helpers ---------- */
  function ensurePlayerAssignments() {
    const validIds = new Set(state.draftTeams.map((t) => t.id));
    state.players.forEach((p, idx) => {
      const key = p.name.toLocaleLowerCase('cs');
      if (!state.draftAssignments[key] || !validIds.has(state.draftAssignments[key])) {
        const team = state.draftTeams[idx % state.draftTeams.length];
        state.draftAssignments[key] = team.id;
      }
    });
  }

  function getTeamMembersDraft(teamId) {
    return state.players.filter(
      (p) => state.draftAssignments[p.name.toLocaleLowerCase('cs')] === teamId
    );
  }

  function shuffleDraftTeams() {
    if (!state.players.length) {
      showToast('Nejdřív přidej hráče.');
      return;
    }
    const shuffled = shuffleArray(state.players);
    shuffled.forEach((p, idx) => {
      const team = state.draftTeams[idx % state.draftTeams.length];
      state.draftAssignments[p.name.toLocaleLowerCase('cs')] = team.id;
    });
    saveStorage();
    renderSetupTeams();
    renderSetupPlayers();
    showToast('Týmy byly náhodně rozlosovány!');
  }

  function canStartMatch() {
    ensurePlayerAssignments();
    if (state.draftTeams.length < 2) return false;
    return state.draftTeams.every((t) => getTeamMembersDraft(t.id).length >= 2);
  }

  /* ---------- Setup view ---------- */
  function renderBranding() {
    const titleEl = document.getElementById('brand-title');
    const subEl = document.getElementById('brand-subtitle');
    if (titleEl && Config.title) titleEl.textContent = Config.title;
    if (subEl && Config.subtitle) subEl.textContent = Config.subtitle;
    if (Config.title) document.title = `${Config.title} — Týmová párty hra`;
  }

  function renderSetupSettings() {
    const topicPills = document.getElementById('topic-pills');
    if (topicPills) {
      topicPills.innerHTML = '';
      getTopicList().forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `topic-pill${state.settings.topic === item.key ? ' is-active' : ''}`;
        btn.innerHTML = `<span aria-hidden="true">${item.icon}</span><span>${escapeHtml(item.label)}</span>`;
        btn.addEventListener('click', () => {
          state.settings.topic = item.key;
          saveStorage();
          renderSetupSettings();
        });
        topicPills.appendChild(btn);
      });
    }

    document.querySelectorAll('[data-duration]').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.duration) === Number(state.settings.duration));
    });
    document.querySelectorAll('[data-describe-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.describeMode === state.settings.describeMode);
    });
    document.querySelectorAll('[data-rounds]').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.rounds) === Number(state.settings.roundsPerTeam));
    });
    document.querySelectorAll('[data-foul-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.foulMode === state.settings.foulMode);
    });
    document.querySelectorAll('[data-penalty-halves]').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.penaltyHalves) === Number(state.settings.penaltyHalves));
    });
    document.querySelectorAll('[data-abstinent-penalty]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.abstinentPenalty === state.settings.abstinentPenalty);
    });

    const soundBtn = document.getElementById('btn-toggle-sound');
    if (soundBtn) {
      soundBtn.classList.toggle('is-on', Boolean(state.settings.sound));
      soundBtn.setAttribute('aria-pressed', String(Boolean(state.settings.sound)));
      soundBtn.textContent = state.settings.sound ? 'Zapnuto' : 'Vypnuto';
    }
  }

  function renderSetupTeams() {
    ensurePlayerAssignments();
    const listEl = document.getElementById('setup-teams-list');
    const countEl = document.getElementById('setup-team-count');
    const addBtn = document.getElementById('btn-add-team');
    if (!listEl || !countEl) return;

    countEl.textContent = formatTeams(state.draftTeams.length);
    if (addBtn) addBtn.disabled = state.draftTeams.length >= MAX_TEAMS;
    listEl.innerHTML = '';

    state.draftTeams.forEach((team, idx) => {
      const row = document.createElement('div');
      row.className = 'team-config-row';
      applyRowColorVars(row, team.color);

      const dot = document.createElement('span');
      dot.className = 'team-dot';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'team-name-input';
      input.maxLength = 20;
      input.value = team.name;
      input.setAttribute('aria-label', `Název týmu ${idx + 1}`);
      input.addEventListener('change', () => {
        const cleaned = input.value.trim();
        team.name = cleaned || TEAM_PALETTE[idx % TEAM_PALETTE.length].defaultName;
        input.value = team.name;
        saveStorage();
        renderSetupPlayers();
      });

      const countPill = document.createElement('span');
      countPill.className = 'team-count-pill';
      countPill.textContent = formatPlayers(getTeamMembersDraft(team.id).length);

      row.append(dot, input, countPill);

      if (state.draftTeams.length > 2) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'icon-remove';
        rm.setAttribute('aria-label', `Odebrat ${team.name}`);
        rm.textContent = '×';
        rm.addEventListener('click', () => {
          state.draftTeams.splice(idx, 1);
          ensurePlayerAssignments();
          saveStorage();
          renderSetupTeams();
          renderSetupPlayers();
        });
        row.appendChild(rm);
      }

      listEl.appendChild(row);
    });
  }

  function renderSetupPlayers() {
    ensurePlayerAssignments();
    const list = document.getElementById('setup-player-list');
    const countBadge = document.getElementById('setup-player-count');
    const emptyHint = document.getElementById('setup-empty-hint');
    const startBtn = document.getElementById('btn-start-game');
    if (!list || !countBadge || !emptyHint || !startBtn) return;

    list.innerHTML = '';
    countBadge.textContent = formatPlayers(state.players.length);

    const ready = canStartMatch();
    emptyHint.hidden = ready;
    if (!ready) {
      emptyHint.textContent =
        state.players.length < 4
          ? 'Přidej aspoň 4 hráče (minimálně 2 v každém týmu, aby jeden popisoval a spoluhráč hádal).'
          : 'Každý tým musí mít aspoň 2 hráče. Klepni na název týmu nebo dej „Náhodně rozlosovat“.';
    }
    startBtn.disabled = !ready;

    state.players.forEach((player, idx) => {
      const li = document.createElement('li');
      li.className = 'player-chip-row';
      applyRowColorVars(li, player.color);

      const avatar = document.createElement('div');
      avatar.className = 'avatar';
      avatar.style.background = player.color;
      avatar.textContent = getInitial(player.name);

      const nameEl = document.createElement('span');
      nameEl.className = 'player-chip-name';
      nameEl.textContent = player.name;

      const key = player.name.toLocaleLowerCase('cs');
      let currentTeamIdx = state.draftTeams.findIndex((t) => t.id === state.draftAssignments[key]);
      if (currentTeamIdx < 0) currentTeamIdx = 0;
      const team = state.draftTeams[currentTeamIdx];

      const teamBtn = document.createElement('button');
      teamBtn.type = 'button';
      teamBtn.className = 'team-toggle';
      teamBtn.style.setProperty('--chip-tint', Shared.hexToRgba(team.color, 0.16));
      teamBtn.style.setProperty('--chip-border', Shared.hexToRgba(team.color, 0.5));
      teamBtn.textContent = team.name;
      teamBtn.title = 'Klepni pro přesun do dalšího týmu';
      teamBtn.addEventListener('click', () => {
        const nextIdx = (currentTeamIdx + 1) % state.draftTeams.length;
        state.draftAssignments[key] = state.draftTeams[nextIdx].id;
        saveStorage();
        renderSetupTeams();
        renderSetupPlayers();
      });

      const absBtn = document.createElement('button');
      absBtn.type = 'button';
      absBtn.className = `abstinent-toggle${player.abstinent ? ' is-abstinent' : ''}`;
      absBtn.textContent = player.abstinent ? '🥤 Abs' : '🥃 Alk';
      absBtn.title = player.abstinent ? 'Abstinent' : 'Alkohol';
      absBtn.addEventListener('click', () => {
        state.players[idx].abstinent = !state.players[idx].abstinent;
        state.players = Shared.save(state.players);
        renderSetupPlayers();
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'icon-remove';
      removeBtn.setAttribute('aria-label', `Odebrat ${player.name}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        state.players.splice(idx, 1);
        state.players = Shared.save(state.players);
        renderSetupTeams();
        renderSetupPlayers();
      });

      li.append(avatar, nameEl, teamBtn, absBtn, removeBtn);
      list.appendChild(li);
    });
  }

  /* ---------- Start match & role rotation ---------- */
  function startNewMatch() {
    if (!canStartMatch()) {
      showToast('Každý tým potřebuje aspoň 2 hráče.');
      return;
    }

    const teams = state.draftTeams.map((t) => {
      const members = getTeamMembersDraft(t.id).map((p) => ({
        name: p.name,
        color: p.color,
        abstinent: Boolean(p.abstinent),
        guessed: 0,
        fouls: 0,
        skips: 0,
        penaltiesHalves: 0
      }));
      return {
        id: t.id,
        name: t.name,
        color: t.color,
        score: 0,
        turnCount: 0,
        members
      };
    });

    const deck = buildDeck(state.settings.topic);

    state.activeMatch = {
      id: createId(),
      startedAt: new Date().toISOString(),
      settings: deepClone(state.settings),
      teams,
      deck,
      deckIndex: 0,
      turnIndex: 0, // celkový počet dokončených tahů
      phase: 'ready', // 'ready' | 'summary'
      currentTurn: null,
      lastTurnSummary: null,
      undoSummarySnapshot: null
    };
    state.lastResult = null;
    state.undoMatchSnapshot = null;
    prepareNextTurn();
    saveStorage();
    renderReadyView();
    showView('ready');
  }

  function drawNextCard(match) {
    if (!match.deck.length) {
      match.deck = buildDeck(match.settings.topic);
      match.deckIndex = 0;
    }
    if (match.deckIndex >= match.deck.length) {
      match.deck = buildDeck(match.settings.topic);
      match.deckIndex = 0;
    }
    const card = match.deck[match.deckIndex];
    match.deckIndex += 1;
    return card;
  }

  function getActiveTurnRoles(match) {
    const teamIdx = match.turnIndex % match.teams.length;
    const team = match.teams[teamIdx];
    const mCount = team.members.length;
    // Střídání rolí uvnitř týmu každé kolo
    const describerIdx = team.turnCount % mCount;
    const guesserIdx = (describerIdx + 1) % mCount;
    return {
      teamIdx,
      team,
      describerIdx,
      guesserIdx,
      describer: team.members[describerIdx],
      guesser: team.members[guesserIdx]
    };
  }

  function prepareNextTurn() {
    const match = state.activeMatch;
    if (!match) return;
    const roles = getActiveTurnRoles(match);
    match.phase = 'ready';
    match.currentTurn = {
      teamIdx: roles.teamIdx,
      describerIdx: roles.describerIdx,
      guesserIdx: roles.guesserIdx,
      events: [],
      guessed: 0,
      skips: 0,
      fouls: 0,
      activeCard: null,
      endedReason: ''
    };
    state.turnCardUndo = [];
  }

  function renderTeamScorebar(containerId, match) {
    const el = document.getElementById(containerId);
    if (!el || !match) return;
    el.innerHTML = '';
    const activeTeamIdx = match.turnIndex % match.teams.length;
    match.teams.forEach((team, idx) => {
      const chip = document.createElement('div');
      chip.className = `team-score-chip${idx === activeTeamIdx && match.phase === 'ready' ? ' is-active' : ''}`;
      chip.style.setProperty('--chip-color', team.color);
      chip.style.setProperty('--chip-tint', Shared.hexToRgba(team.color, 0.14));
      chip.style.setProperty('--chip-border', Shared.hexToRgba(team.color, 0.48));
      chip.innerHTML = `<span>${escapeHtml(team.name)}</span><strong>${team.score}</strong>`;
      el.appendChild(chip);
    });
  }

  /* ---------- Ready view ---------- */
  function renderReadyView() {
    const match = state.activeMatch;
    if (!match) {
      showView('setup');
      return;
    }

    const roles = getActiveTurnRoles(match);
    applyActiveTeamTheme(roles.team.color);

    const roundNum = Math.floor(match.turnIndex / match.teams.length) + 1;
    const turnInRound = (match.turnIndex % match.teams.length) + 1;
    const totalRounds = Number(match.settings.roundsPerTeam) || 0;

    const pill = document.getElementById('ready-round-pill');
    if (pill) {
      pill.textContent = totalRounds > 0
        ? `Kolo ${roundNum}/${totalRounds} · Tah ${turnInRound}/${match.teams.length}`
        : `Kolo ${roundNum} · Tah ${turnInRound}/${match.teams.length}`;
    }

    renderTeamScorebar('ready-team-scorebar', match);

    const avatar = document.getElementById('ready-avatar');
    const nameEl = document.getElementById('ready-player-name');
    const teamBadge = document.getElementById('ready-team-badge');
    const guesserChip = document.getElementById('ready-guesser-chip');
    const modeBadge = document.getElementById('ready-mode-badge');

    if (avatar) {
      avatar.style.background = roles.describer.color;
      avatar.textContent = getInitial(roles.describer.name);
    }
    if (nameEl) nameEl.textContent = roles.describer.name;
    if (teamBadge) teamBadge.textContent = roles.team.name;
    if (guesserChip) {
      guesserChip.textContent =
        roles.team.members.length > 2
          ? `🎯 Hádá: ${roles.guesser.name} (+ tým)`
          : `🎯 Hádá: ${roles.guesser.name}`;
    }
    if (modeBadge) {
      modeBadge.className = `mode-badge${roles.describer.abstinent ? ' is-abstinent' : ''}`;
      modeBadge.textContent = roles.describer.abstinent ? '🥤 Abstinent' : '🥃 Alkohol';
    }

    const pTime = document.getElementById('ready-pill-time');
    const pTopic = document.getElementById('ready-pill-topic');
    const pMode = document.getElementById('ready-pill-mode');
    if (pTime) pTime.textContent = `⏱ ${match.settings.duration} s`;
    if (pTopic) pTopic.textContent = `🎲 ${getTopicLabel(match.settings.topic)}`;
    if (pMode) {
      pMode.textContent =
        match.settings.describeMode === 'free' ? 'Volný popis' : 'Se zakázanými slovy';
    }
  }

  /* ---------- Active play view & timer ---------- */
  function stopTimer() {
    if (state.timerRafId) {
      cancelAnimationFrame(state.timerRafId);
      state.timerRafId = null;
    }
  }

  function updateTimerUi(secondsLeft, totalSeconds) {
    const disp = document.getElementById('play-timer-display');
    const fill = document.getElementById('timer-top-fill');
    const rounded = Math.max(0, Math.ceil(secondsLeft));
    if (disp) {
      disp.textContent = String(rounded);
      disp.classList.toggle('is-warn', rounded <= 10 && rounded > 5);
      disp.classList.toggle('is-low', rounded <= 5);
    }
    if (fill) {
      const pct = totalSeconds > 0 ? Math.max(0, Math.min(100, (secondsLeft / totalSeconds) * 100)) : 0;
      fill.style.width = `${pct}%`;
      fill.classList.toggle('is-warn', rounded <= 10 && rounded > 5);
      fill.classList.toggle('is-low', rounded <= 5);
    }
  }

  function timerTick() {
    const match = state.activeMatch;
    if (!match || state.currentView !== 'play' || state.paused) return;

    const total = Number(match.settings.duration) || 45;
    const msLeft = state.turnEndTs - Date.now();
    const secLeft = Math.max(0, msLeft / 1000);
    state.secondsLeft = secLeft;
    updateTimerUi(secLeft, total);

    const ceilSec = Math.ceil(secLeft);
    if (ceilSec <= 5 && ceilSec >= 1 && ceilSec !== state.lastBeepSec) {
      state.lastBeepSec = ceilSec;
      playBeep(ceilSec === 1 ? 880 : 620, 80, 0.07);
      buzz(40);
    }

    if (msLeft <= 0) {
      stopTimer();
      playBeep(440, 260, 0.11);
      buzz([120, 60, 120]);
      finishCurrentTurn('Vypršel čas');
      return;
    }

    state.timerRafId = requestAnimationFrame(timerTick);
  }

  function startPlayTurn() {
    const match = state.activeMatch;
    if (!match || !match.currentTurn) return;

    match.currentTurn.activeCard = drawNextCard(match);
    state.turnCardUndo = [];
    state.paused = false;
    state.lastBeepSec = null;

    const total = Number(match.settings.duration) || 45;
    state.secondsLeft = total;
    state.turnEndTs = Date.now() + total * 1000;

    renderPlayView();
    showView('play');
    updateTimerUi(total, total);
    playBeep(740, 100, 0.07);
    stopTimer();
    state.timerRafId = requestAnimationFrame(timerTick);
  }

  function renderPlayView() {
    const match = state.activeMatch;
    if (!match || !match.currentTurn) return;
    const team = match.teams[match.currentTurn.teamIdx];
    const describer = team.members[match.currentTurn.describerIdx];
    const guesser = team.members[match.currentTurn.guesserIdx];
    applyActiveTeamTheme(team.color);

    const pName = document.getElementById('play-player-name');
    const pGuesser = document.getElementById('play-guesser-label');
    if (pName) pName.textContent = describer.name;
    if (pGuesser) pGuesser.textContent = `→ ${guesser.name}`;

    const tG = document.getElementById('tally-guessed');
    const tS = document.getElementById('tally-skips');
    const tF = document.getElementById('tally-fouls');
    if (tG) tG.textContent = String(match.currentTurn.guessed);
    if (tS) tS.textContent = String(match.currentTurn.skips);
    if (tF) tF.textContent = String(match.currentTurn.fouls);

    const undoBtn = document.getElementById('btn-play-undo');
    if (undoBtn) undoBtn.disabled = state.turnCardUndo.length === 0;

    const pauseBtn = document.getElementById('btn-play-pause');
    const pausedBanner = document.getElementById('paused-banner');
    if (pauseBtn) pauseBtn.textContent = state.paused ? '▶' : '⏸';
    if (pausedBanner) pausedBanner.hidden = !state.paused;

    const foulSub = document.getElementById('btn-foul-sub');
    if (foulSub) {
      foulSub.textContent =
        match.settings.foulMode === 'end-turn'
          ? 'Konec tahu + trest'
          : `+${formatShotsValue(match.settings.penaltyHalves)}`;
    }

    const card = match.currentTurn.activeCard;
    const topicBadge = document.getElementById('card-topic-badge');
    const wordEl = document.getElementById('card-target-word');
    const forbBox = document.getElementById('card-forbidden-box');
    const forbList = document.getElementById('card-forbidden-list');

    if (card) {
      if (topicBadge) topicBadge.textContent = `${card.topicIcon} ${card.topicLabel}`;
      if (wordEl) wordEl.textContent = card.word;
      const showForbidden = match.settings.describeMode !== 'free' && card.forbidden.length > 0;
      if (forbBox) forbBox.hidden = !showForbidden;
      if (forbList && showForbidden) {
        forbList.innerHTML = card.forbidden.map((w) => `<li>${escapeHtml(w)}</li>`).join('');
      }
    }
  }

  function recordCardAction(type) {
    const match = state.activeMatch;
    if (!match || !match.currentTurn || !match.currentTurn.activeCard) return;

    state.turnCardUndo.push(deepClone(match.currentTurn));
    const card = match.currentTurn.activeCard;

    if (type === 'hit') {
      match.currentTurn.guessed += 1;
      match.currentTurn.events.push({ word: card.word, type: 'hit' });
      playBeep(820, 65, 0.06);
    } else if (type === 'skip') {
      match.currentTurn.skips += 1;
      match.currentTurn.events.push({ word: card.word, type: 'skip' });
      playBeep(500, 55, 0.04);
    } else if (type === 'foul') {
      match.currentTurn.fouls += 1;
      match.currentTurn.events.push({ word: card.word, type: 'foul' });
      playBeep(260, 180, 0.09);
      buzz(90);
      if (match.settings.foulMode === 'end-turn') {
        stopTimer();
        finishCurrentTurn('Konec tahu po faulu');
        return;
      }
    }

    match.currentTurn.activeCard = drawNextCard(match);
    renderPlayView();
  }

  function undoLastCardAction() {
    const match = state.activeMatch;
    if (!match || !state.turnCardUndo.length) return;
    match.currentTurn = state.turnCardUndo.pop();
    renderPlayView();
    showToast('Poslední karta vrácena.');
  }

  function togglePauseTimer() {
    if (state.currentView !== 'play') return;
    if (state.paused) {
      state.paused = false;
      state.turnEndTs = Date.now() + state.secondsLeft * 1000;
      renderPlayView();
      state.timerRafId = requestAnimationFrame(timerTick);
    } else {
      state.paused = true;
      stopTimer();
      renderPlayView();
    }
  }

  /* ---------- Finish turn & summary ---------- */
  function finishCurrentTurn(reason) {
    stopTimer();
    const match = state.activeMatch;
    if (!match || !match.currentTurn) return;

    const snapshotBeforeSummary = deepClone({
      teams: match.teams,
      turnIndex: match.turnIndex,
      currentTurn: match.currentTurn,
      lastTurnSummary: match.lastTurnSummary,
      phase: match.phase
    });
    match.undoSummarySnapshot = snapshotBeforeSummary;

    const turn = match.currentTurn;
    const team = match.teams[turn.teamIdx];
    const describer = team.members[turn.describerIdx];
    const guesser = team.members[turn.guesserIdx];

    team.score += turn.guessed;
    team.turnCount += 1;
    describer.guessed += turn.guessed;
    describer.fouls += turn.fouls;
    describer.skips += turn.skips;

    // Trest: za každý faul + případně za prázdný tah (0 uhodnutých a 0 faulů)
    const unitHalves = Number(match.settings.penaltyHalves) || 1;
    let penaltyHalves = turn.fouls * unitHalves;
    let penaltyReason = '';
    if (turn.fouls > 0) {
      penaltyReason = pluralize(turn.fouls, 'faul', 'fauly', 'faulů');
    } else if (turn.guessed === 0) {
      penaltyHalves = unitHalves;
      penaltyReason = 'žádné uhodnuté slovo';
    }
    if (penaltyHalves > 0) {
      describer.penaltiesHalves += penaltyHalves;
    }

    match.lastTurnSummary = {
      teamName: team.name,
      teamColor: team.color,
      describerName: describer.name,
      describerAbstinent: describer.abstinent,
      guesserName: guesser.name,
      guessed: turn.guessed,
      skips: turn.skips,
      fouls: turn.fouls,
      penaltyHalves,
      penaltyReason,
      reason,
      events: deepClone(turn.events)
    };
    match.turnIndex += 1;
    match.phase = 'summary';
    match.currentTurn = null;
    saveStorage();

    renderSummaryView();
    showView('summary');
  }

  function undoTurnSummary() {
    const match = state.activeMatch;
    if (!match || !match.undoSummarySnapshot) return;
    const snap = match.undoSummarySnapshot;
    match.teams = snap.teams;
    match.turnIndex = snap.turnIndex;
    match.currentTurn = snap.currentTurn;
    match.lastTurnSummary = snap.lastTurnSummary;
    match.phase = 'ready';
    match.undoSummarySnapshot = null;
    saveStorage();
    renderReadyView();
    showView('ready');
    showToast('Souhrn kola vrácen — tým může jít znovu.');
  }

  function renderSummaryView() {
    const match = state.activeMatch;
    if (!match || !match.lastTurnSummary) {
      renderReadyView();
      showView('ready');
      return;
    }
    const s = match.lastTurnSummary;
    applyActiveTeamTheme(s.teamColor);

    const icon = document.getElementById('summary-icon');
    const headline = document.getElementById('summary-headline');
    const sub = document.getElementById('summary-sub');
    if (icon) icon.textContent = s.guessed > 0 ? '🎯' : '⏰';
    if (headline) headline.textContent = `${s.teamName} (+${formatPoints(s.guessed)})`;
    if (sub) sub.textContent = `${s.describerName} → ${s.guesserName} · ${s.reason}`;

    renderTeamScorebar('summary-team-scorebar', match);

    const sumG = document.getElementById('sum-guessed');
    const sumS = document.getElementById('sum-skips');
    const sumF = document.getElementById('sum-fouls');
    if (sumG) sumG.textContent = String(s.guessed);
    if (sumS) sumS.textContent = String(s.skips);
    if (sumF) sumF.textContent = String(s.fouls);

    const penBox = document.getElementById('summary-penalty-box');
    if (penBox) {
      if (s.penaltyHalves > 0) {
        const penText = formatPenaltyText(
          s.describerAbstinent,
          match.settings.abstinentPenalty,
          s.penaltyHalves
        );
        penBox.textContent = `${s.describerName}: ${penText} (${s.penaltyReason})`;
      } else {
        penBox.textContent = 'Bez trestu! Čistý tah bez faulu.';
      }
    }

    const evList = document.getElementById('summary-events-list');
    if (evList) {
      evList.innerHTML = '';
      if (!s.events.length) {
        evList.innerHTML = '<div class="empty-hint" style="margin:0;">Žádná odehraná karta.</div>';
      } else {
        s.events.forEach((ev) => {
          const row = document.createElement('div');
          row.className = `event-row is-${ev.type}`;
          const mark = ev.type === 'hit' ? '✓ Uhádnuto' : ev.type === 'foul' ? '✕ Faul' : '↷ Přeskočeno';
          row.innerHTML = `<span>${escapeHtml(ev.word)}</span><span>${mark}</span>`;
          evList.appendChild(row);
        });
      }
    }

    const totalRounds = Number(match.settings.roundsPerTeam) || 0;
    const matchComplete =
      totalRounds > 0 && match.teams.every((t) => t.turnCount >= totalRounds);

    const nextBtn = document.getElementById('btn-next-turn');
    const finishBtn = document.getElementById('btn-finish-match');
    if (nextBtn) {
      if (matchComplete) {
        nextBtn.textContent = '🏆 Vyhodnotit konečný výsledek';
      } else {
        const nextTeam = match.teams[match.turnIndex % match.teams.length];
        nextBtn.textContent = `Další tah: ${nextTeam.name} →`;
      }
    }
    if (finishBtn) finishBtn.hidden = matchComplete;

    const undoBtn = document.getElementById('btn-summary-undo');
    if (undoBtn) undoBtn.hidden = !match.undoSummarySnapshot;
  }

  /* ---------- Final result, stats & history ---------- */
  function updateStatsFromMatch(result) {
    result.teams.forEach((team) => {
      const isWinner = result.winnerTeamNames.includes(team.name);
      team.members.forEach((m) => {
        const key = m.name.toLocaleLowerCase('cs');
        if (!state.stats[key]) {
          state.stats[key] = {
            name: m.name,
            color: m.color,
            abstinent: m.abstinent,
            games: 0,
            wins: 0,
            guessed: 0,
            fouls: 0,
            alcHalves: 0,
            absHalves: 0
          };
        }
        const st = state.stats[key];
        st.name = m.name;
        st.color = m.color;
        st.abstinent = m.abstinent;
        st.games += 1;
        if (isWinner) st.wins += 1;
        st.guessed += m.guessed || 0;
        st.fouls += m.fouls || 0;
        if (m.abstinent) st.absHalves += m.penaltiesHalves || 0;
        else st.alcHalves += m.penaltiesHalves || 0;
      });
    });
  }

  function finishMatch() {
    const match = state.activeMatch;
    if (!match) return;

    state.undoMatchSnapshot = deepClone({
      activeMatch: match,
      lastResult: state.lastResult,
      stats: state.stats,
      history: state.history
    });

    const sortedTeams = deepClone(match.teams).sort((a, b) => b.score - a.score);
    const maxScore = sortedTeams[0] ? sortedTeams[0].score : 0;
    const winnerTeams = sortedTeams.filter((t) => t.score === maxScore);

    const result = {
      id: createId(),
      finishedAt: new Date().toISOString(),
      gameTitle: Config.title,
      abstinentPenalty: match.settings.abstinentPenalty,
      winnerTeamNames: winnerTeams.map((t) => t.name),
      isTie: winnerTeams.length > 1,
      teams: sortedTeams
    };

    state.lastResult = result;
    state.activeMatch = null;
    state.history.unshift(result);
    if (state.history.length > MAX_HISTORY_ITEMS) {
      state.history = state.history.slice(0, MAX_HISTORY_ITEMS);
    }
    updateStatsFromMatch(result);
    saveStorage();
    updateHistoryBadges();

    renderResultView();
    showView('result');
  }

  function undoFinishMatch() {
    if (!state.undoMatchSnapshot) return;
    const snap = state.undoMatchSnapshot;
    state.activeMatch = snap.activeMatch;
    state.lastResult = snap.lastResult;
    state.stats = snap.stats;
    state.history = snap.history;
    state.undoMatchSnapshot = null;
    saveStorage();
    updateHistoryBadges();
    renderSummaryView();
    showView('summary');
    showToast('Ukončení zápasu vráceno zpět.');
  }

  function renderResultView() {
    const res = state.lastResult;
    if (!res) {
      showView('setup');
      return;
    }

    const headline = document.getElementById('result-headline');
    const sub = document.getElementById('result-sub');
    if (headline) {
      headline.textContent = res.isTie
        ? `Remíza: ${res.winnerTeamNames.join(' & ')}`
        : res.winnerTeamNames.join(', ');
    }
    if (sub) {
      const topScore = res.teams[0] ? res.teams[0].score : 0;
      sub.textContent = `Vítězné skóre: ${formatPoints(topScore)} · ${formatTeams(res.teams.length)}`;
    }

    const standingsEl = document.getElementById('result-standings-list');
    if (standingsEl) {
      standingsEl.innerHTML = '';
      res.teams.forEach((team, idx) => {
        const row = document.createElement('div');
        row.className = 'score-row';
        applyRowColorVars(row, team.color);
        const memberNames = team.members.map((m) => m.name).join(', ');
        row.innerHTML = `
          <div class="avatar" style="background:${escapeHtml(team.color)}">${idx + 1}</div>
          <div class="score-info">
            <div class="score-name-line">
              <span class="score-name">${escapeHtml(team.name)}</span>
              <span class="count-badge">${formatPoints(team.score)}</span>
            </div>
            <div class="score-metrics"><span>${escapeHtml(memberNames)}</span></div>
          </div>
        `;
        standingsEl.appendChild(row);
      });
    }

    const penEl = document.getElementById('result-penalties-list');
    if (penEl) {
      penEl.innerHTML = '';
      const allMembers = [];
      res.teams.forEach((t) => t.members.forEach((m) => allMembers.push(m)));
      const penalized = allMembers.filter((m) => m.penaltiesHalves > 0);
      if (!penalized.length) {
        penEl.innerHTML = '<div class="empty-hint" style="margin:0;">Čistá hra bez trestů!</div>';
      } else {
        penalized.forEach((m) => {
          const row = document.createElement('div');
          row.className = 'score-row';
          applyRowColorVars(row, m.color);
          const penText = formatPenaltyText(m.abstinent, res.abstinentPenalty, m.penaltiesHalves);
          row.innerHTML = `
            <div class="avatar" style="background:${escapeHtml(m.color)}">${escapeHtml(getInitial(m.name))}</div>
            <div class="score-info">
              <div class="score-name-line">
                <span class="score-name">${escapeHtml(m.name)}</span>
                ${m.abstinent ? '<span class="mode-badge is-abstinent">🥤 Abstinent</span>' : ''}
              </div>
              <div class="score-metrics">
                <span class="${m.abstinent ? 'metric-penalty-abs' : 'metric-penalty-alc'}">${escapeHtml(penText)}</span>
                <span>Uhádnuto: ${m.guessed}</span>
                ${m.fouls > 0 ? `<span>Fauly: ${m.fouls}</span>` : ''}
              </div>
            </div>
          `;
          penEl.appendChild(row);
        });
      }
    }

    const undoBtn = document.getElementById('btn-undo-match');
    if (undoBtn) undoBtn.hidden = !state.undoMatchSnapshot;
  }

  /* ---------- Subpages: Stats & History ---------- */
  function openSubpage(name) {
    if (!['stats', 'history', 'rules'].includes(state.currentView)) {
      state.previousViewBeforeSubpage = state.currentView;
    }
    if (name === 'stats') renderStatsView();
    if (name === 'history') renderHistoryView();
    showView(name);
  }

  function closeSubpage() {
    const back = state.previousViewBeforeSubpage || 'setup';
    if (back === 'ready') renderReadyView();
    if (back === 'summary') renderSummaryView();
    if (back === 'result') renderResultView();
    if (back === 'setup') {
      renderSetupSettings();
      renderSetupTeams();
      renderSetupPlayers();
    }
    showView(back);
  }

  function renderStatsView() {
    const listEl = document.getElementById('stats-list');
    const emptyEl = document.getElementById('stats-empty');
    if (!listEl || !emptyEl) return;

    const entries = Object.values(state.stats).sort(
      (a, b) => b.guessed - a.guessed || b.wins - a.wins
    );
    listEl.innerHTML = '';
    emptyEl.hidden = entries.length > 0;

    entries.forEach((st) => {
      const row = document.createElement('div');
      row.className = 'score-row';
      applyRowColorVars(row, st.color || '#38bdf8');
      const alcText = st.alcHalves > 0 ? `🥃 ${formatShotsValue(st.alcHalves)}` : '';
      const absText = st.absHalves > 0 ? `🥤 ${formatShotsValue(st.absHalves)}` : '';
      row.innerHTML = `
        <div class="avatar" style="background:${escapeHtml(st.color || '#38bdf8')}">${escapeHtml(getInitial(st.name))}</div>
        <div class="score-info">
          <div class="score-name-line">
            <span class="score-name">${escapeHtml(st.name)}</span>
            ${st.abstinent ? '<span class="mode-badge is-abstinent">🥤 Abstinent</span>' : ''}
          </div>
          <div class="score-metrics">
            <span>Zápasů: ${st.games}</span>
            <span class="metric-win">Výhry: ${st.wins}</span>
            <span>Uhádnuto: ${st.guessed}</span>
            <span>Fauly: ${st.fouls}</span>
            ${alcText ? `<span class="metric-penalty-alc">${escapeHtml(alcText)}</span>` : ''}
            ${absText ? `<span class="metric-penalty-abs">${escapeHtml(absText)}</span>` : ''}
          </div>
        </div>
      `;
      listEl.appendChild(row);
    });
  }

  function renderHistoryView() {
    const listEl = document.getElementById('history-list');
    const emptyEl = document.getElementById('history-empty');
    const dangerZone = document.getElementById('history-danger-zone');
    if (!listEl || !emptyEl || !dangerZone) return;

    listEl.innerHTML = '';
    emptyEl.hidden = state.history.length > 0;
    dangerZone.hidden = state.history.length === 0;

    state.history.forEach((item) => {
      const wrap = document.createElement('div');
      const isOpen = state.openHistoryIds.has(item.id);
      wrap.className = `history-item${isOpen ? ' is-open' : ''}`;

      const summary = document.createElement('button');
      summary.type = 'button';
      summary.className = 'history-summary';
      const winnerLabel = item.isTie
        ? `Remíza: ${item.winnerTeamNames.join(' & ')}`
        : item.winnerTeamNames.join(', ');
      summary.innerHTML = `
        <div>
          <div class="history-date">${escapeHtml(formatDateTime(item.finishedAt))}</div>
          <div class="history-winner">🏆 ${escapeHtml(winnerLabel)}</div>
          <div class="history-sub">${escapeHtml(formatTeams(item.teams.length))}</div>
        </div>
        <span class="history-chevron" aria-hidden="true">▾</span>
      `;
      summary.addEventListener('click', () => {
        if (state.openHistoryIds.has(item.id)) state.openHistoryIds.delete(item.id);
        else state.openHistoryIds.add(item.id);
        renderHistoryView();
      });

      const details = document.createElement('div');
      details.className = 'history-details';
      item.teams.forEach((t) => {
        const line = document.createElement('div');
        line.className = 'score-metrics';
        line.innerHTML = `<strong style="color:${escapeHtml(t.color)}">${escapeHtml(t.name)}</strong><span>${formatPoints(t.score)}</span><span>(${escapeHtml(t.members.map((m) => m.name).join(', '))})</span>`;
        details.appendChild(line);
      });

      const actions = document.createElement('div');
      actions.className = 'history-actions';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-delete-mini';
      delBtn.textContent = 'Smazat záznam';
      delBtn.addEventListener('click', () => {
        state.history = state.history.filter((h) => h.id !== item.id);
        saveStorage();
        updateHistoryBadges();
        renderHistoryView();
      });
      actions.appendChild(delBtn);
      details.appendChild(actions);

      wrap.append(summary, details);
      listEl.appendChild(wrap);
    });
  }

  /* ---------- Event bindings ---------- */
  function bindEvents() {
    const trigger = document.getElementById('btn-setup-dropdown');
    const panel = document.getElementById('setup-dropdown-panel');
    if (trigger && panel) {
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const expanded = trigger.getAttribute('aria-expanded') === 'true';
        trigger.setAttribute('aria-expanded', String(!expanded));
        panel.hidden = expanded;
      });
      document.addEventListener('click', () => closeDropdown());
      panel.addEventListener('click', (e) => e.stopPropagation());
    }

    document.querySelectorAll('[data-duration]').forEach((b) => {
      b.addEventListener('click', () => {
        state.settings.duration = Number(b.dataset.duration);
        saveStorage();
        renderSetupSettings();
      });
    });
    document.querySelectorAll('[data-describe-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        state.settings.describeMode = b.dataset.describeMode;
        saveStorage();
        renderSetupSettings();
      });
    });
    document.querySelectorAll('[data-rounds]').forEach((b) => {
      b.addEventListener('click', () => {
        state.settings.roundsPerTeam = Number(b.dataset.rounds);
        saveStorage();
        renderSetupSettings();
      });
    });
    document.querySelectorAll('[data-foul-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        state.settings.foulMode = b.dataset.foulMode;
        saveStorage();
        renderSetupSettings();
      });
    });
    document.querySelectorAll('[data-penalty-halves]').forEach((b) => {
      b.addEventListener('click', () => {
        state.settings.penaltyHalves = Number(b.dataset.penaltyHalves);
        saveStorage();
        renderSetupSettings();
      });
    });
    document.querySelectorAll('[data-abstinent-penalty]').forEach((b) => {
      b.addEventListener('click', () => {
        state.settings.abstinentPenalty = b.dataset.abstinentPenalty;
        saveStorage();
        renderSetupSettings();
      });
    });

    document.getElementById('btn-toggle-sound')?.addEventListener('click', () => {
      state.settings.sound = !state.settings.sound;
      saveStorage();
      renderSetupSettings();
    });

    document.getElementById('btn-shuffle-teams')?.addEventListener('click', shuffleDraftTeams);

    document.getElementById('btn-add-team')?.addEventListener('click', () => {
      if (state.draftTeams.length >= MAX_TEAMS) return;
      const idx = state.draftTeams.length;
      const pal = TEAM_PALETTE[idx % TEAM_PALETTE.length];
      state.draftTeams.push({
        id: `team-${Date.now().toString(36)}-${idx}`,
        name: pal.defaultName,
        color: pal.color
      });
      saveStorage();
      renderSetupTeams();
      renderSetupPlayers();
    });

    // Add player form
    const form = document.getElementById('player-form');
    const input = document.getElementById('player-name-input');
    const errEl = document.getElementById('setup-error');
    if (form && input) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = input.value.trim().replace(/\s+/g, ' ');
        if (!name) return;
        const exists = state.players.some(
          (p) => p.name.toLocaleLowerCase('cs') === name.toLocaleLowerCase('cs')
        );
        if (exists) {
          if (errEl) {
            errEl.textContent = 'Tento hráč už v seznamu je.';
            errEl.hidden = false;
          }
          return;
        }
        if (errEl) errEl.hidden = true;
        const color = Shared.pickDistinctColor(
          state.players.map((p) => p.color),
          state.players.length
        );
        state.players.push({ name, color, abstinent: false });
        state.players = Shared.save(state.players);
        // Přiřaď do týmu s nejmenším počtem hráčů
        let smallestTeam = state.draftTeams[0];
        let minLen = Infinity;
        state.draftTeams.forEach((t) => {
          const len = getTeamMembersDraft(t.id).length;
          if (len < minLen) {
            minLen = len;
            smallestTeam = t;
          }
        });
        state.draftAssignments[name.toLocaleLowerCase('cs')] = smallestTeam.id;
        saveStorage();
        input.value = '';
        renderSetupTeams();
        renderSetupPlayers();
      });
    }

    document.getElementById('btn-start-game')?.addEventListener('click', startNewMatch);
    document.getElementById('btn-start-turn')?.addEventListener('click', startPlayTurn);

    document.getElementById('btn-action-guessed')?.addEventListener('click', () => recordCardAction('hit'));
    document.getElementById('btn-action-skip')?.addEventListener('click', () => recordCardAction('skip'));
    document.getElementById('btn-action-foul')?.addEventListener('click', () => recordCardAction('foul'));
    document.getElementById('btn-play-undo')?.addEventListener('click', undoLastCardAction);
    document.getElementById('btn-play-pause')?.addEventListener('click', togglePauseTimer);
    document.getElementById('btn-end-turn-early')?.addEventListener('click', () => {
      finishCurrentTurn('Ukončeno ručně');
    });

    document.getElementById('btn-next-turn')?.addEventListener('click', () => {
      const match = state.activeMatch;
      if (!match) return;
      const totalRounds = Number(match.settings.roundsPerTeam) || 0;
      const matchComplete =
        totalRounds > 0 && match.teams.every((t) => t.turnCount >= totalRounds);
      if (matchComplete) {
        finishMatch();
        return;
      }
      prepareNextTurn();
      saveStorage();
      renderReadyView();
      showView('ready');
    });

    document.getElementById('btn-finish-match')?.addEventListener('click', finishMatch);
    document.getElementById('btn-summary-undo')?.addEventListener('click', undoTurnSummary);

    document.getElementById('btn-new-match')?.addEventListener('click', startNewMatch);
    document.getElementById('btn-undo-match')?.addEventListener('click', undoFinishMatch);
    document.getElementById('btn-result-setup')?.addEventListener('click', () => {
      state.players = Shared.load();
      renderSetupSettings();
      renderSetupTeams();
      renderSetupPlayers();
      showView('setup');
    });

    // Menus & subpages
    ['btn-open-menu-ready', 'btn-open-menu-summary'].forEach((id) => {
      document.getElementById(id)?.addEventListener('click', () => openModal('modal-game-menu'));
    });
    document.querySelectorAll('[data-close-modal]').forEach((b) => {
      b.addEventListener('click', () => closeModal(b.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.hidden = true;
      });
    });

    document.getElementById('btn-open-history-setup')?.addEventListener('click', () => openSubpage('history'));
    document.getElementById('btn-open-stats-setup')?.addEventListener('click', () => openSubpage('stats'));
    document.getElementById('btn-open-rules-setup')?.addEventListener('click', () => openSubpage('rules'));

    document.getElementById('btn-open-history-menu')?.addEventListener('click', () => {
      closeModal('modal-game-menu');
      openSubpage('history');
    });
    document.getElementById('btn-open-stats-menu')?.addEventListener('click', () => {
      closeModal('modal-game-menu');
      openSubpage('stats');
    });
    document.getElementById('btn-open-rules-menu')?.addEventListener('click', () => {
      closeModal('modal-game-menu');
      openSubpage('rules');
    });

    document.getElementById('btn-close-stats')?.addEventListener('click', closeSubpage);
    document.getElementById('btn-close-history')?.addEventListener('click', closeSubpage);
    document.getElementById('btn-close-rules')?.addEventListener('click', closeSubpage);

    attachHoldButton('btn-hold-reset-game', () => {
      stopTimer();
      closeModal('modal-game-menu');
      state.activeMatch = null;
      saveStorage();
      state.players = Shared.load();
      renderSetupSettings();
      renderSetupTeams();
      renderSetupPlayers();
      showView('setup');
      showToast('Rozehraná hra byla resetována.');
    });

    attachHoldButton('btn-hold-clear-history', () => {
      state.history = [];
      state.stats = {};
      saveStorage();
      updateHistoryBadges();
      renderHistoryView();
      showToast('Historie i statistiky smazány.');
    });
  }

  function init() {
    renderBranding();
    updateHistoryBadges();
    bindEvents();

    if (state.activeMatch) {
      if (state.activeMatch.phase === 'summary' && state.activeMatch.lastTurnSummary) {
        renderSummaryView();
        showView('summary');
      } else {
        if (!state.activeMatch.currentTurn) prepareNextTurn();
        renderReadyView();
        showView('ready');
      }
      return;
    }

    if (state.lastResult) {
      renderResultView();
      showView('result');
      return;
    }

    renderSetupSettings();
    renderSetupTeams();
    renderSetupPlayers();
    showView('setup');
  }

  init();
})();
