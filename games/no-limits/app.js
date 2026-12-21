(() => {
  'use strict';

  const STORAGE_KEY = 'no_limits_party_v1';
  const HOLD_DURATION_MS = 2000;
  const MAX_REROLL_LIVES = 3;
  const MAX_UNDO_STEPS = 50;
  const MAX_HISTORY_ITEMS = 100;

  const DIFFICULTY_CYCLE = [
    { key: 'easy', label: 'Lehký', short: 'L', shots: 0.5, halves: 1, shortBadge: '½' },
    { key: 'easy', label: 'Lehký', short: 'L', shots: 0.5, halves: 1, shortBadge: '½' },
    { key: 'medium', label: 'Střední', short: 'S', shots: 1, halves: 2, shortBadge: '1' },
    { key: 'medium', label: 'Střední', short: 'S', shots: 1, halves: 2, shortBadge: '1' },
    { key: 'hard', label: 'Těžký', short: 'T', shots: 2, halves: 4, shortBadge: '2' }
  ];

  const PLAYER_COLORS = [
    { hex: '#38bdf8', label: 'Modrá' },
    { hex: '#fb7185', label: 'Korálová' },
    { hex: '#4ade80', label: 'Zelená' },
    { hex: '#facc15', label: 'Žlutá' },
    { hex: '#c084fc', label: 'Fialová' },
    { hex: '#fb923c', label: 'Oranžová' },
    { hex: '#2dd4bf', label: 'Tyrkysová' },
    { hex: '#f472b6', label: 'Růžová' },
    { hex: '#a3e635', label: 'Limetková' },
    { hex: '#818cf8', label: 'Indigo' },
    { hex: '#e879f9', label: 'Orchideová' },
    { hex: '#f87171', label: 'Červená' }
  ];

  function hslToHex(h, s, l) {
    const sat = s / 100;
    const lig = l / 100;
    const c = (1 - Math.abs(2 * lig - 1)) * sat;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = lig - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
      return `rgba(56, 189, 248, ${alpha})`;
    }
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getColorLabel(hex) {
    const found = PLAYER_COLORS.find((c) => c.hex.toLowerCase() === String(hex || '').toLowerCase());
    return found ? found.label : '';
  }

  function pickDistinctColor(usedColors = [], fallbackIndex = 0) {
    const usedSet = new Set(usedColors.map((c) => String(c || '').toLowerCase()));
    for (const entry of PLAYER_COLORS) {
      if (!usedSet.has(entry.hex.toLowerCase())) {
        return entry.hex;
      }
    }
    // Golden-angle fallback for 13+ players so colors stay distinct
    let idx = fallbackIndex;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const hue = Math.round(((idx + attempt) * 137.508) % 360);
      const candidate = hslToHex(hue, 82, 64);
      if (!usedSet.has(candidate.toLowerCase())) {
        return candidate;
      }
    }
    return PLAYER_COLORS[fallbackIndex % PLAYER_COLORS.length].hex;
  }

  function applyActivePlayerTheme(currentColor, nextColor) {
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--player-color', currentColor);
    rootStyle.setProperty('--player-tint', hexToRgba(currentColor, 0.14));
    rootStyle.setProperty('--player-glow', hexToRgba(currentColor, 0.32));
    rootStyle.setProperty('--player-border', hexToRgba(currentColor, 0.56));
    rootStyle.setProperty('--next-player-color', nextColor || currentColor);
  }

  function applyRowColorVars(el, color, tintAlpha = 0.08, borderAlpha = 0.28) {
    el.style.setProperty('--row-color', color);
    el.style.setProperty('--row-tint', hexToRgba(color, tintAlpha));
    el.style.setProperty('--row-border', hexToRgba(color, borderAlpha));
    el.style.setProperty('--row-glow', hexToRgba(color, 0.25));
  }

  const FALLBACK_TASKS = {
    easy: ['Pověz něco hezkého hráči po své pravici.'],
    medium: ['Udělej 10 dřepů nebo vymysli krátký přípitek pro všechny.'],
    hard: ['Předveď 15sekundovou scénku podle zadání ostatních.']
  };

  function getTaskPool(key) {
    const source = window.NO_LIMITS_TASKS && Array.isArray(window.NO_LIMITS_TASKS[key]) && window.NO_LIMITS_TASKS[key].length > 0
      ? window.NO_LIMITS_TASKS[key]
      : FALLBACK_TASKS[key];
    return source;
  }

  function pluralize(count, one, few, many) {
    const n = Math.abs(Number(count) || 0);
    if (n === 1) return `${n} ${one}`;
    if (n >= 2 && n <= 4) return `${n} ${few}`;
    return `${n} ${many}`;
  }

  function formatShots(n) {
    const num = Number(n) || 0;
    const isHalf = Math.abs((num % 1) - 0.5) < 0.001;
    if (isHalf) {
      return `${num.toFixed(1).replace('.', ',')} panáku`;
    }
    return pluralize(Math.round(num), 'panák', 'panáky', 'panáků');
  }

  function getTotalHalves(player) {
    return (Number(player.shots) || 0) * 2 + (Number(player.halfShots) || 0);
  }

  function getTotalShotsValue(player) {
    return getTotalHalves(player) / 2;
  }

  function formatShotsValueShort(player) {
    const total = getTotalShotsValue(player);
    return Number.isInteger(total) ? String(total) : total.toFixed(1).replace('.', ',');
  }

  function formatTasks(n) {
    return pluralize(n, 'úkol', 'úkoly', 'úkolů');
  }

  function formatTurns(n) {
    return pluralize(n, 'tah', 'tahy', 'tahů');
  }

  function formatPlayers(n) {
    return pluralize(n, 'hráč', 'hráči', 'hráčů');
  }

  function formatDateTime(iso) {
    try {
      const date = new Date(iso);
      return date.toLocaleString('cs-CZ', {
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

  function getInitial(name) {
    const trimmed = String(name || '').trim();
    return trimmed ? trimmed.charAt(0).toUpperCase() : '?';
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function createId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function getCycleInfo(turnIndex, playerCount = 1) {
    const safeCount = Math.max(1, Number(playerCount) || 1);
    const roundIndex = Math.floor(Math.max(0, turnIndex) / safeCount);
    const turnInRound = (Math.max(0, turnIndex) % safeCount) + 1;
    const stepIndex = ((roundIndex % DIFFICULTY_CYCLE.length) + DIFFICULTY_CYCLE.length) % DIFFICULTY_CYCLE.length;
    return {
      roundIndex,
      roundNumber: roundIndex + 1,
      turnInRound,
      playerCount: safeCount,
      stepIndex,
      stepNumber: stepIndex + 1,
      ...DIFFICULTY_CYCLE[stepIndex]
    };
  }

  function sortPlayersByRank(players) {
    return [...players].sort((a, b) => {
      if (b.completed !== a.completed) return b.completed - a.completed;
      const halvesDiff = getTotalHalves(a) - getTotalHalves(b);
      if (halvesDiff !== 0) return halvesDiff;
      if (a.lifeUsed !== b.lifeUsed) return a.lifeUsed ? 1 : -1;
      return a.name.localeCompare(b.name, 'cs');
    });
  }

  function getWinners(players) {
    if (!players.length) return [];
    const ranked = sortPlayersByRank(players);
    const best = ranked[0];
    const bestHalves = getTotalHalves(best);
    return ranked.filter(
      (p) => p.completed === best.completed && getTotalHalves(p) === bestHalves
    );
  }

  function drawTask(difficultyKey, usedTasks, excludeIndex = -1) {
    const pool = getTaskPool(difficultyKey);
    if (!Array.isArray(usedTasks[difficultyKey])) {
      usedTasks[difficultyKey] = [];
    }

    let available = [];
    for (let i = 0; i < pool.length; i += 1) {
      if (!usedTasks[difficultyKey].includes(i) && i !== excludeIndex) {
        available.push(i);
      }
    }

    if (available.length === 0) {
      usedTasks[difficultyKey] = [];
      for (let i = 0; i < pool.length; i += 1) {
        if (pool.length === 1 || i !== excludeIndex) {
          available.push(i);
        }
      }
    }

    const pickedIndex = available[Math.floor(Math.random() * available.length)];
    usedTasks[difficultyKey].push(pickedIndex);

    return {
      key: difficultyKey,
      index: pickedIndex,
      text: pool[pickedIndex]
    };
  }

  function isValidActiveGame(game) {
    return Boolean(
      game &&
      typeof game === 'object' &&
      Array.isArray(game.players) &&
      game.players.length >= 2 &&
      typeof game.turnIndex === 'number' &&
      typeof game.currentPlayerIndex === 'number' &&
      game.currentPlayerIndex >= 0 &&
      game.currentPlayerIndex < game.players.length &&
      game.currentTask &&
      typeof game.currentTask.text === 'string' &&
      game.usedTasks &&
      typeof game.usedTasks === 'object'
    );
  }

  function normalizePlayer(player) {
    const rawRerolls = Number(player.rerollsLeft);
    const rawShots = Number(player.shots) || 0;
    const rawHalves = Number(player.halfShots) || 0;
    const totalHalves = Math.max(0, Math.round(rawShots * 2) + Math.round(rawHalves));

    return {
      ...player,
      completed: Number(player.completed) || 0,
      shots: Math.floor(totalHalves / 2),
      halfShots: totalHalves % 2,
      lifeUsed: Boolean(player.lifeUsed),
      rerollsLeft: Number.isFinite(rawRerolls)
        ? Math.max(0, Math.min(MAX_REROLL_LIVES, rawRerolls))
        : MAX_REROLL_LIVES
    };
  }

  function normalizeDraftPlayers(rawList) {
    if (!Array.isArray(rawList)) return [];
    const result = [];
    const usedColors = [];

    for (const item of rawList.slice(0, 30)) {
      let name = '';
      let color = '';
      if (typeof item === 'string') {
        name = item.trim();
      } else if (item && typeof item === 'object' && typeof item.name === 'string') {
        name = item.name.trim();
        if (typeof item.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.color)) {
          color = item.color;
        }
      }
      if (!name) continue;

      const isAlreadyUsed = color && usedColors.includes(color.toLowerCase());
      const finalColor = (!color || isAlreadyUsed)
        ? pickDistinctColor(usedColors, result.length)
        : color;
      usedColors.push(finalColor.toLowerCase());
      result.push({ name, color: finalColor });
    }
    return result;
  }

  function normalizePlayerListWithDistinctColors(players) {
    const usedColors = [];
    return players.map((raw, idx) => {
      const p = normalizePlayer(raw);
      const validHex = typeof p.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.color);
      const lower = validHex ? p.color.toLowerCase() : '';
      const color = (!validHex || usedColors.includes(lower))
        ? pickDistinctColor(usedColors, idx)
        : p.color;
      usedColors.push(color.toLowerCase());
      return { ...p, color };
    });
  }

  function loadStorage() {
    const defaults = {
      draftPlayers: [],
      activeGame: null,
      history: []
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const sharedOnly = window.PartyPlayers ? window.PartyPlayers.load() : [];
        return {
          ...defaults,
          draftPlayers: normalizeDraftPlayers(sharedOnly)
        };
      }
      const parsed = JSON.parse(raw);
      const localDraft = normalizeDraftPlayers(parsed.draftPlayers);
      const sharedDraft = window.PartyPlayers ? window.PartyPlayers.load() : [];
      const draftPlayers = sharedDraft.length > 0 ? normalizeDraftPlayers(sharedDraft) : localDraft;
      return {
        draftPlayers,
        activeGame: isValidActiveGame(parsed.activeGame)
          ? {
              ...parsed.activeGame,
              players: normalizePlayerListWithDistinctColors(parsed.activeGame.players),
              undoStack: Array.isArray(parsed.activeGame.undoStack)
                ? parsed.activeGame.undoStack.map((snap) => ({
                    ...snap,
                    players: Array.isArray(snap.players)
                      ? normalizePlayerListWithDistinctColors(snap.players)
                      : []
                  }))
                : []
            }
          : null,
        history: Array.isArray(parsed.history)
          ? parsed.history
              .filter((g) => g && Array.isArray(g.players) && g.endedAt)
              .map((g) => ({
                ...g,
                players: g.players.map(normalizePlayer)
              }))
          : []
      };
    } catch {
      return defaults;
    }
  }

  // Application state
  const state = {
    ...loadStorage(),
    currentView: 'setup',
    previousViewBeforeSubpage: 'setup',
    taskFilter: 'all',
    scoreSort: 'order',
    lastFinishedGame: null,
    openHistoryIds: new Set()
  };

  let toastTimer = null;

  function saveStorage() {
    try {
      if (window.PartyPlayers) {
        window.PartyPlayers.savePreservingAbstinent(state.draftPlayers);
      }
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          draftPlayers: state.draftPlayers,
          activeGame: state.activeGame,
          history: state.history
        })
      );
      return true;
    } catch {
      showToast('Nepodařilo se uložit do localStorage');
      return false;
    }
  }

  // DOM references
  const els = {
    views: {
      setup: document.getElementById('view-setup'),
      game: document.getElementById('view-game'),
      finished: document.getElementById('view-finished'),
      history: document.getElementById('view-history'),
      rules: document.getElementById('view-rules'),
      tasks: document.getElementById('view-tasks')
    },
    btnSetupDropdown: document.getElementById('btn-setup-dropdown'),
    setupDropdownPanel: document.getElementById('setup-dropdown-panel'),
    playerForm: document.getElementById('player-form'),
    playerNameInput: document.getElementById('player-name-input'),
    setupError: document.getElementById('setup-error'),
    setupPlayerCount: document.getElementById('setup-player-count'),
    setupPlayerList: document.getElementById('setup-player-list'),
    setupEmptyHint: document.getElementById('setup-empty-hint'),
    btnClearDraft: document.getElementById('btn-clear-draft'),
    btnStartGame: document.getElementById('btn-start-game'),
    btnOpenHistorySetup: document.getElementById('btn-open-history-setup'),
    btnOpenRulesSetup: document.getElementById('btn-open-rules-setup'),
    btnOpenTasksSetup: document.getElementById('btn-open-tasks-setup'),
    setupHistoryBadge: document.getElementById('setup-history-badge'),
    setupTasksBadge: document.getElementById('setup-tasks-badge'),

    gameTurnPill: document.getElementById('game-turn-pill'),
    btnUndo: document.getElementById('btn-undo'),
    btnOpenScores: document.getElementById('btn-open-scores'),
    btnOpenMenu: document.getElementById('btn-open-menu'),
    cycleStepLabel: document.getElementById('cycle-step-label'),
    cycleSteps: document.getElementById('cycle-steps'),
    currentAvatar: document.getElementById('current-avatar'),
    currentPlayerName: document.getElementById('current-player-name'),
    nextPlayerName: document.getElementById('next-player-name'),
    statCompleted: document.getElementById('stat-completed'),
    statShotsPill: document.getElementById('stat-shots-pill'),
    statShots: document.getElementById('stat-shots'),
    statShotsLabel: document.getElementById('stat-shots-label'),
    statLifePill: document.getElementById('stat-life-pill'),
    statLife: document.getElementById('stat-life'),
    statLifeLabel: document.getElementById('stat-life-label'),
    statRerollPill: document.getElementById('stat-reroll-pill'),
    statReroll: document.getElementById('stat-reroll'),
    statRerollLabel: document.getElementById('stat-reroll-label'),
    taskCard: document.getElementById('task-card'),
    taskLevelBadge: document.getElementById('task-level-badge'),
    taskPenaltyBadge: document.getElementById('task-penalty-badge'),
    taskText: document.getElementById('task-text'),
    btnRerollTask: document.getElementById('btn-reroll-task'),
    btnRerollSub: document.getElementById('btn-reroll-sub'),
    btnComplete: document.getElementById('btn-complete'),
    btnRefuse: document.getElementById('btn-refuse'),
    btnRefuseSub: document.getElementById('btn-refuse-sub'),
    btnSkip: document.getElementById('btn-skip'),
    btnSkipSub: document.getElementById('btn-skip-sub'),

    finishedWinnerNames: document.getElementById('finished-winner-names'),
    finishedMeta: document.getElementById('finished-meta'),
    finishedScoreboard: document.getElementById('finished-scoreboard'),
    btnPlayAgainSame: document.getElementById('btn-play-again-same'),
    btnBackToSetup: document.getElementById('btn-back-to-setup'),
    btnOpenHistoryFinished: document.getElementById('btn-open-history-finished'),

    historyList: document.getElementById('history-list'),
    historyEmpty: document.getElementById('history-empty'),
    historyDangerZone: document.getElementById('history-danger-zone'),
    btnCloseHistory: document.getElementById('btn-close-history'),

    btnCloseRules: document.getElementById('btn-close-rules'),
    btnCloseTasks: document.getElementById('btn-close-tasks'),
    tasksCatalog: document.getElementById('tasks-catalog'),

    modalScores: document.getElementById('modal-scores'),
    scoresList: document.getElementById('scores-list'),
    modalMenu: document.getElementById('modal-menu'),
    btnFinishGame: document.getElementById('btn-finish-game'),
    btnOpenHistoryMenu: document.getElementById('btn-open-history-menu'),
    btnOpenRulesMenu: document.getElementById('btn-open-rules-menu'),
    btnOpenTasksMenu: document.getElementById('btn-open-tasks-menu'),
    menuHistoryBadge: document.getElementById('menu-history-badge'),

    modalShotAlert: document.getElementById('modal-shot-alert'),
    shotAlertPlayer: document.getElementById('shot-alert-player'),
    shotAlertAvatar: document.getElementById('shot-alert-avatar'),
    shotAlertName: document.getElementById('shot-alert-name'),
    shotAlertText: document.getElementById('shot-alert-text'),

    toast: document.getElementById('toast')
  };

  function showToast(message) {
    if (toastTimer) clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('is-visible');
    }, 2400);
  }

  function setSetupDropdownOpen(isOpen) {
    els.setupDropdownPanel.hidden = !isOpen;
    els.btnSetupDropdown.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  function showView(viewName) {
    setSetupDropdownOpen(false);
    state.currentView = viewName;
    document.body.dataset.view = viewName;
    Object.entries(els.views).forEach(([key, section]) => {
      section.hidden = key !== viewName;
    });

    if (viewName === 'game' && state.activeGame) {
      const cycle = getCycleInfo(state.activeGame.turnIndex, state.activeGame.players.length);
      document.body.dataset.level = cycle.key;
      const cur = state.activeGame.players[state.activeGame.currentPlayerIndex];
      const nxt = state.activeGame.players[(state.activeGame.currentPlayerIndex + 1) % state.activeGame.players.length];
      applyActivePlayerTheme(cur.color, nxt.color);
    } else {
      document.body.dataset.level = 'easy';
    }

    if (viewName === 'setup') renderSetup();
    if (viewName === 'game') renderGame();
    if (viewName === 'finished') renderFinished();
    if (viewName === 'history') renderHistory();
    if (viewName === 'tasks') renderTasksCatalog();
    window.scrollTo(0, 0);
  }

  function openModal(modalEl) {
    modalEl.hidden = false;
  }

  function closeModal(modalEl) {
    modalEl.hidden = true;
    cancelAllHolds();
  }

  function updateHistoryBadges() {
    const count = String(state.history.length);
    els.setupHistoryBadge.textContent = count;
    els.menuHistoryBadge.textContent = count;
    const totalTasks = ['easy', 'medium', 'hard'].reduce((sum, key) => sum + getTaskPool(key).length, 0);
    els.setupTasksBadge.textContent = String(totalTasks);
  }

  // Setup rendering & handlers
  function setSetupError(msg) {
    if (!msg) {
      els.setupError.hidden = true;
      els.setupError.textContent = '';
    } else {
      els.setupError.hidden = false;
      els.setupError.textContent = msg;
    }
  }

  function renderSetup() {
    updateHistoryBadges();
    const players = state.draftPlayers;
    els.setupPlayerCount.textContent = formatPlayers(players.length);
    els.setupEmptyHint.hidden = players.length > 0;
    els.btnClearDraft.hidden = players.length === 0;
    els.btnStartGame.disabled = players.length < 2;

    els.setupPlayerList.innerHTML = '';
    players.forEach((player, index) => {
      const li = document.createElement('li');
      li.className = 'player-chip-row';
      applyRowColorVars(li, player.color, 0.11, 0.42);
      const colorLabel = getColorLabel(player.color);

      li.innerHTML = `
        <span class="avatar" style="background:${player.color}">${escapeHtml(getInitial(player.name))}</span>
        <span class="player-chip-name">${escapeHtml(player.name)}</span>
        ${colorLabel ? `<span class="player-color-tag">${escapeHtml(colorLabel)}</span>` : ''}
        <span class="player-chip-order">#${index + 1}</span>
        <button type="button" class="icon-remove" data-remove-index="${index}" aria-label="Odebrat hráče ${escapeHtml(player.name)}">×</button>
      `;
      els.setupPlayerList.appendChild(li);
    });
  }

  function addPlayerName(rawName) {
    const name = rawName.trim().replace(/\s+/g, ' ');
    if (!name) {
      setSetupError('Zadej jméno hráče.');
      return false;
    }
    if (state.draftPlayers.some((p) => p.name.toLocaleLowerCase('cs') === name.toLocaleLowerCase('cs'))) {
      setSetupError(`Hráč „${name}“ už je v seznamu.`);
      return false;
    }
    if (state.draftPlayers.length >= 20) {
      setSetupError('Maximální počet hráčů je 20.');
      return false;
    }

    const color = pickDistinctColor(
      state.draftPlayers.map((p) => p.color),
      state.draftPlayers.length
    );
    state.draftPlayers.push({ name, color });
    setSetupError('');
    saveStorage();
    renderSetup();
    return true;
  }

  function startNewGame(playerEntries) {
    const cleanEntries = normalizeDraftPlayers(playerEntries);
    if (cleanEntries.length < 2) {
      showToast('Přidej aspoň 2 hráče');
      return;
    }

    const usedTasks = { easy: [], medium: [], hard: [] };
    const firstCycle = getCycleInfo(0, cleanEntries.length);
    const firstTask = drawTask(firstCycle.key, usedTasks);

    state.draftPlayers = cleanEntries.map((p) => ({ ...p }));
    state.activeGame = {
      id: createId(),
      startedAt: new Date().toISOString(),
      turnIndex: 0,
      currentPlayerIndex: 0,
      currentTask: firstTask,
      usedTasks,
      players: cleanEntries.map((entry) => ({
        id: createId(),
        name: entry.name,
        color: entry.color,
        completed: 0,
        shots: 0,
        halfShots: 0,
        lifeUsed: false,
        rerollsLeft: MAX_REROLL_LIVES
      })),
      undoStack: []
    };

    saveStorage();
    showView('game');
    triggerCardSwapAnimation();
    showToast(`Hra spuštěna (${formatPlayers(cleanEntries.length)})`);
  }

  // Game rendering & logic
  function triggerCardSwapAnimation() {
    els.taskCard.classList.remove('is-swap');
    void els.taskCard.offsetWidth;
    els.taskCard.classList.add('is-swap');
  }

  function renderGame() {
    const game = state.activeGame;
    if (!game) {
      showView('setup');
      return;
    }

    updateHistoryBadges();
    const cycle = getCycleInfo(game.turnIndex, game.players.length);
    const player = game.players[game.currentPlayerIndex];
    const nextPlayer = game.players[(game.currentPlayerIndex + 1) % game.players.length];

    document.body.dataset.level = cycle.key;
    applyActivePlayerTheme(player.color, nextPlayer.color);
    els.gameTurnPill.textContent = `Kolo ${cycle.roundNumber} · ${cycle.turnInRound}/${cycle.playerCount}`;
    els.btnUndo.disabled = game.undoStack.length === 0;

    // Cycle indicator (advances after every full round of all players)
    els.cycleStepLabel.textContent = `Kolo ${cycle.stepNumber}/5 · ${cycle.label} (${formatShots(cycle.shots)})`;
    els.cycleSteps.innerHTML = '';
    DIFFICULTY_CYCLE.forEach((step, idx) => {
      const div = document.createElement('div');
      let cls = `cycle-step ${step.key}`;
      if (idx === cycle.stepIndex) cls += ' is-active';
      else if (idx < cycle.stepIndex) cls += ' is-past';
      div.className = cls;
      div.textContent = `${step.short} · ${step.shortBadge}`;
      div.title = `${step.label} (${formatShots(step.shots)})`;
      els.cycleSteps.appendChild(div);
    });

    // Current player spotlight
    els.currentAvatar.style.background = player.color;
    els.currentAvatar.textContent = getInitial(player.name);
    els.currentPlayerName.textContent = player.name;
    els.nextPlayerName.textContent = nextPlayer.name;

    els.statCompleted.textContent = String(player.completed);
    els.statShots.textContent = formatShotsValueShort(player);
    if (player.halfShots > 0) {
      els.statShotsPill.className = 'stat-pill is-shots has-half';
      els.statShotsLabel.textContent = 'Půlka 1/2';
    } else {
      els.statShotsPill.className = 'stat-pill is-shots';
      els.statShotsLabel.textContent = 'Panáky';
    }

    if (player.lifeUsed) {
      els.statLifePill.className = 'stat-pill is-life-off';
      els.statLife.textContent = '♡ 0';
      els.statLifeLabel.textContent = 'Přeskočeno';
    } else {
      els.statLifePill.className = 'stat-pill is-life-on';
      els.statLife.textContent = '♥ 1';
      els.statLifeLabel.textContent = 'Přeskočení';
    }

    if (player.rerollsLeft > 0) {
      els.statRerollPill.className = 'stat-pill is-reroll-on';
      els.statReroll.textContent = `↻ ${player.rerollsLeft}`;
      els.statRerollLabel.textContent = 'Protočení';
    } else {
      els.statRerollPill.className = 'stat-pill is-reroll-off';
      els.statReroll.textContent = '↻ 0';
      els.statRerollLabel.textContent = 'Vyčerpáno';
    }

    // Task card
    els.taskLevelBadge.textContent = cycle.label;
    els.taskPenaltyBadge.textContent = `Odmítnutí: ${formatShots(cycle.shots)}`;
    els.taskText.textContent = game.currentTask.text;

    if (player.rerollsLeft > 0) {
      els.btnRerollTask.disabled = false;
      els.btnRerollSub.textContent = `${player.rerollsLeft}/${MAX_REROLL_LIVES}`;
    } else {
      els.btnRerollTask.disabled = true;
      els.btnRerollSub.textContent = `0/${MAX_REROLL_LIVES}`;
    }

    // Action buttons
    els.btnRefuseSub.textContent = `+${formatShots(cycle.shots)}`;
    if (player.lifeUsed) {
      els.btnSkip.disabled = true;
      els.btnSkipSub.textContent = 'Život vyčerpán';
    } else if (cycle.key === 'hard') {
      els.btnSkip.disabled = true;
      els.btnSkipSub.textContent = 'Nelze u těžkého';
    } else {
      els.btnSkip.disabled = false;
      els.btnSkipSub.textContent = 'Použít život';
    }
  }

  function pushUndoSnapshot(actionLabel) {
    const game = state.activeGame;
    const snapshot = {
      turnIndex: game.turnIndex,
      currentPlayerIndex: game.currentPlayerIndex,
      currentTask: deepClone(game.currentTask),
      usedTasks: deepClone(game.usedTasks),
      players: deepClone(game.players),
      actionLabel
    };

    game.undoStack.push(snapshot);
    if (game.undoStack.length > MAX_UNDO_STEPS) {
      game.undoStack.shift();
    }
  }

  function resolveTurn(outcome) {
    const game = state.activeGame;
    if (!game) return;

    const player = game.players[game.currentPlayerIndex];
    const cycle = getCycleInfo(game.turnIndex, game.players.length);

    if (outcome === 'skip' && player.lifeUsed) {
      showToast(`${player.name} už život použil/a`);
      return;
    }

    if (outcome === 'skip' && cycle.key === 'hard') {
      showToast('U těžkého úkolu nelze použít přeskočení!');
      return;
    }

    let actionLabel = '';
    let shotAlertPlayer = null;

    if (outcome === 'complete') {
      actionLabel = `${player.name} (splněno)`;
      pushUndoSnapshot(actionLabel);
      player.completed += 1;
      showToast(`${player.name}: úkol splněn`);
    } else if (outcome === 'refuse') {
      actionLabel = `${player.name} (+${formatShots(cycle.shots)})`;
      pushUndoSnapshot(actionLabel);
      if (cycle.halves === 1) {
        player.halfShots = (player.halfShots || 0) + 1;
        if (player.halfShots >= 2) {
          player.halfShots -= 2;
          player.shots += 1;
          shotAlertPlayer = { name: player.name, color: player.color };
        } else {
          showToast(`${player.name}: +0,5 panáku (1/2 půlky)`);
        }
      } else {
        player.shots += cycle.shots;
        showToast(`${player.name}: +${formatShots(cycle.shots)}`);
      }
    } else if (outcome === 'skip') {
      actionLabel = `${player.name} (život)`;
      pushUndoSnapshot(actionLabel);
      player.lifeUsed = true;
      showToast(`${player.name}: použit život na přeskočení`);
    }

    game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length;
    game.turnIndex += 1;

    const nextCycle = getCycleInfo(game.turnIndex, game.players.length);
    game.currentTask = drawTask(nextCycle.key, game.usedTasks);

    saveStorage();
    renderGame();
    triggerCardSwapAnimation();

    if (nextCycle.roundNumber > cycle.roundNumber && !shotAlertPlayer) {
      showToast(`Začíná ${nextCycle.roundNumber}. kolo: ${nextCycle.label} (${formatShots(nextCycle.shots)})`);
    }

    if (shotAlertPlayer) {
      els.shotAlertPlayer.hidden = false;
      els.shotAlertPlayer.style.setProperty('--row-color', shotAlertPlayer.color);
      els.shotAlertAvatar.style.background = shotAlertPlayer.color;
      els.shotAlertAvatar.textContent = getInitial(shotAlertPlayer.name);
      els.shotAlertName.textContent = shotAlertPlayer.name;
      els.shotAlertText.textContent = `${shotAlertPlayer.name} má 2 půlky — dáváš 1 celý panák.`;
      openModal(els.modalShotAlert);
      if (navigator.vibrate) {
        try { navigator.vibrate([45, 50, 45]); } catch {}
      }
    }
  }

  function undoLastTurn() {
    const game = state.activeGame;
    if (!game || game.undoStack.length === 0) return;

    const prev = game.undoStack.pop();
    game.turnIndex = prev.turnIndex;
    game.currentPlayerIndex = prev.currentPlayerIndex;
    game.currentTask = prev.currentTask;
    game.usedTasks = prev.usedTasks;
    game.players = prev.players;

    saveStorage();
    renderGame();
    triggerCardSwapAnimation();
    showToast(`Vráceno: ${prev.actionLabel}`);
  }

  function rerollTask() {
    const game = state.activeGame;
    if (!game) return;
    const player = game.players[game.currentPlayerIndex];
    if (player.rerollsLeft <= 0) {
      showToast(`${player.name} už nemá žádný život na protočení`);
      return;
    }

    const cycle = getCycleInfo(game.turnIndex, game.players.length);
    pushUndoSnapshot(`${player.name} (protočení)`);
    player.rerollsLeft -= 1;
    game.currentTask = drawTask(cycle.key, game.usedTasks, game.currentTask.index);
    saveStorage();
    renderGame();
    triggerCardSwapAnimation();
    showToast(`${player.name}: nová otázka (zbývá ${player.rerollsLeft}/${MAX_REROLL_LIVES})`);
  }

  // Scoreboard rendering
  function createScoreRowElement(player, { rank = null, isCurrent = false, isLeader = false }) {
    const row = document.createElement('div');
    let cls = 'score-row';
    if (isCurrent) cls += ' is-current';
    if (isLeader) cls += ' is-leader';
    row.className = cls;
    applyRowColorVars(row, player.color, isCurrent ? 0.16 : 0.08, isCurrent ? 0.55 : 0.25);

    const lifeText = player.lifeUsed ? '♡ Přeskočení 0/1' : '♥ Přeskočení 1/1';
    const lifeClass = player.lifeUsed ? 'metric-life-off' : 'metric-life-on';
    const rerollLeft = typeof player.rerollsLeft === 'number' ? player.rerollsLeft : MAX_REROLL_LIVES;
    const rerollText = `↻ Protočení ${rerollLeft}/${MAX_REROLL_LIVES}`;
    const rerollClass = rerollLeft > 0 ? 'metric-reroll-on' : 'metric-reroll-off';
    const halfNote = player.halfShots > 0 ? ' (1/2 půlky)' : '';

    row.innerHTML = `
      ${rank !== null ? `<span class="score-rank">${rank}.</span>` : ''}
      <span class="avatar" style="background:${player.color}">${escapeHtml(getInitial(player.name))}</span>
      <div class="score-info">
        <div class="score-name-line">
          <span class="score-name">${escapeHtml(player.name)}</span>
          ${isCurrent ? '<span class="turn-tag">Na tahu</span>' : ''}
        </div>
        <div class="score-metrics">
          <span class="metric-done">✓ ${formatTasks(player.completed)}</span>
          <span class="metric-shots">🥃 ${formatShots(getTotalShotsValue(player))}${halfNote}</span>
          <span class="${lifeClass}">${lifeText}</span>
          <span class="${rerollClass}">${rerollText}</span>
        </div>
      </div>
    `;
    return row;
  }

  function renderScoresModal() {
    const game = state.activeGame;
    if (!game) return;

    const currentPlayerId = game.players[game.currentPlayerIndex].id;
    const list = state.scoreSort === 'rank'
      ? sortPlayersByRank(game.players)
      : game.players;

    els.scoresList.innerHTML = '';
    list.forEach((player, idx) => {
      const row = createScoreRowElement(player, {
        rank: state.scoreSort === 'rank' ? idx + 1 : null,
        isCurrent: player.id === currentPlayerId,
        isLeader: state.scoreSort === 'rank' && idx === 0 && player.completed > 0
      });
      els.scoresList.appendChild(row);
    });
  }

  // Finish game & summary
  function finishCurrentGame() {
    const game = state.activeGame;
    if (!game) return;

    closeModal(els.modalMenu);

    if (game.turnIndex === 0) {
      state.activeGame = null;
      saveStorage();
      showView('setup');
      showToast('Žádný odehraný tah — hra nebyla uložena');
      return;
    }

    const finishedRecord = {
      id: game.id,
      startedAt: game.startedAt,
      endedAt: new Date().toISOString(),
      totalTurns: game.turnIndex,
      players: game.players.map((p) => ({
        name: p.name,
        color: p.color,
        completed: p.completed,
        shots: p.shots,
        halfShots: p.halfShots || 0,
        lifeUsed: p.lifeUsed,
        rerollsLeft: p.rerollsLeft
      }))
    };

    state.history.unshift(finishedRecord);
    if (state.history.length > MAX_HISTORY_ITEMS) {
      state.history = state.history.slice(0, MAX_HISTORY_ITEMS);
    }
    state.lastFinishedGame = finishedRecord;
    state.activeGame = null;
    saveStorage();
    showView('finished');
    showToast('Hra uložena do historie');
  }

  function renderFinished() {
    const record = state.lastFinishedGame;
    if (!record) {
      showView('setup');
      return;
    }

    const winners = getWinners(record.players);
    els.finishedWinnerNames.textContent = winners.map((w) => w.name).join(' & ');
    els.finishedMeta.textContent = `${formatTurns(record.totalTurns)} · ${formatPlayers(record.players.length)} · ${formatDateTime(record.endedAt)}`;

    const ranked = sortPlayersByRank(record.players);
    els.finishedScoreboard.innerHTML = '';
    ranked.forEach((player, idx) => {
      els.finishedScoreboard.appendChild(
        createScoreRowElement(player, {
          rank: idx + 1,
          isLeader: idx === 0
        })
      );
    });
  }

  // Subpage navigation helpers
  function openSubpage(viewName, fromView) {
    state.previousViewBeforeSubpage = fromView;
    showView(viewName);
  }

  function openHistory(fromView) {
    openSubpage('history', fromView);
  }

  function renderTasksCatalog() {
    const groups = [
      { key: 'easy', title: 'Lehké úkoly', sub: 'Odmítnutí: 0,5 panáku · Přeskočení povoleno' },
      { key: 'medium', title: 'Střední úkoly', sub: 'Odmítnutí: 1 panák · Přeskočení povoleno' },
      { key: 'hard', title: 'Těžké úkoly', sub: 'Odmítnutí: 2 panáky · Přeskočení zakázáno' }
    ];

    const visibleGroups = state.taskFilter === 'all'
      ? groups
      : groups.filter((g) => g.key === state.taskFilter);

    els.tasksCatalog.innerHTML = '';

    visibleGroups.forEach((group) => {
      const pool = getTaskPool(group.key);
      const card = document.createElement('div');
      card.className = `task-group-card ${group.key}`;

      const head = document.createElement('div');
      head.className = 'task-group-head';
      head.innerHTML = `
        <div>
          <h2 class="task-group-title">${escapeHtml(group.title)}</h2>
          <div class="task-group-sub">${escapeHtml(group.sub)}</div>
        </div>
        <span class="count-badge">${pool.length}</span>
      `;

      const list = document.createElement('ol');
      list.className = 'task-catalog-list';
      pool.forEach((text, index) => {
        const li = document.createElement('li');
        li.className = 'task-catalog-item';
        const num = document.createElement('span');
        num.className = 'task-catalog-num';
        num.textContent = `${index + 1}.`;
        const content = document.createElement('span');
        content.textContent = text;
        li.appendChild(num);
        li.appendChild(content);
        list.appendChild(li);
      });

      card.appendChild(head);
      card.appendChild(list);
      els.tasksCatalog.appendChild(card);
    });
  }

  function renderHistory() {
    updateHistoryBadges();
    const items = state.history;
    els.historyList.innerHTML = '';
    els.historyEmpty.hidden = items.length > 0;
    els.historyDangerZone.hidden = items.length === 0;

    items.forEach((record) => {
      const card = document.createElement('div');
      card.className = 'history-item';
      if (state.openHistoryIds.has(record.id)) {
        card.classList.add('is-open');
      }

      const winners = getWinners(record.players);
      const winnerLabel = winners.length > 1
        ? `Remíza: ${winners.map((w) => w.name).join(', ')}`
        : `Vítěz: ${winners[0] ? winners[0].name : '—'}`;
      const totalHalves = record.players.reduce((sum, p) => sum + getTotalHalves(p), 0);
      const totalShots = totalHalves / 2;

      const summaryBtn = document.createElement('button');
      summaryBtn.type = 'button';
      summaryBtn.className = 'history-summary';
      summaryBtn.innerHTML = `
        <div class="history-meta">
          <div class="history-date">${escapeHtml(formatDateTime(record.endedAt))}</div>
          <div class="history-winner">${escapeHtml(winnerLabel)}</div>
          <div class="history-sub">${formatPlayers(record.players.length)} · ${formatTurns(record.totalTurns)} · ${formatShots(totalShots)} celkem</div>
        </div>
        <span class="history-chevron">▼</span>
      `;
      summaryBtn.addEventListener('click', () => {
        if (state.openHistoryIds.has(record.id)) {
          state.openHistoryIds.delete(record.id);
          card.classList.remove('is-open');
        } else {
          state.openHistoryIds.add(record.id);
          card.classList.add('is-open');
        }
      });

      const details = document.createElement('div');
      details.className = 'history-details';
      const ranked = sortPlayersByRank(record.players);
      ranked.forEach((player, idx) => {
        details.appendChild(
          createScoreRowElement(player, {
            rank: idx + 1,
            isLeader: idx === 0
          })
        );
      });

      const actions = document.createElement('div');
      actions.className = 'history-actions';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-delete-mini';
      delBtn.textContent = 'Smazat záznam';
      delBtn.addEventListener('click', () => {
        state.history = state.history.filter((h) => h.id !== record.id);
        state.openHistoryIds.delete(record.id);
        saveStorage();
        renderHistory();
        showToast('Záznam odstraněn');
      });
      actions.appendChild(delBtn);
      details.appendChild(actions);

      card.appendChild(summaryBtn);
      card.appendChild(details);
      els.historyList.appendChild(card);
    });
  }

  // Hold-to-confirm logic (reset & clear history)
  const activeHolds = new Set();

  function cancelAllHolds() {
    activeHolds.forEach((cancelFn) => cancelFn());
    activeHolds.clear();
  }

  function bindHoldButton(button, defaultLabel, onConfirm) {
    if (!button) return;
    const fill = button.querySelector('.hold-fill');
    const label = button.querySelector('.hold-label');

    let rafId = null;
    let startTime = 0;
    let holding = false;

    const resetVisual = () => {
      holding = false;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      button.classList.remove('is-holding');
      if (fill) {
        fill.style.transition = 'width 180ms ease';
        fill.style.width = '0%';
      }
      if (label) label.textContent = defaultLabel;
      activeHolds.delete(resetVisual);
    };

    const tick = (now) => {
      if (!holding) return;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / HOLD_DURATION_MS);
      if (fill) {
        fill.style.transition = 'none';
        fill.style.width = `${progress * 100}%`;
      }
      const remaining = Math.max(0, (HOLD_DURATION_MS - elapsed) / 1000);
      if (label) {
        label.textContent = progress < 1
          ? `Drž ještě ${remaining.toFixed(1).replace('.', ',')} s…`
          : 'Hotovo!';
      }

      if (progress >= 1) {
        resetVisual();
        if (navigator.vibrate) {
          try { navigator.vibrate(45); } catch {}
        }
        onConfirm();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const startHold = (event) => {
      if (event.type === 'pointerdown' && event.button !== 0) return;
      if (holding) return;
      holding = true;
      startTime = performance.now();
      button.classList.add('is-holding');
      activeHolds.add(resetVisual);
      if (event.pointerId !== undefined && button.setPointerCapture) {
        try { button.setPointerCapture(event.pointerId); } catch {}
      }
      rafId = requestAnimationFrame(tick);
    };

    const stopHold = () => {
      if (holding) resetVisual();
    };

    button.addEventListener('pointerdown', startHold);
    button.addEventListener('pointerup', stopHold);
    button.addEventListener('pointercancel', stopHold);
    button.addEventListener('pointerleave', stopHold);
    button.addEventListener('contextmenu', (e) => e.preventDefault());

    button.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
        e.preventDefault();
        startHold(e);
      }
    });
    button.addEventListener('keyup', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        stopHold();
      }
    });
  }

  // Setup dropdown menu events
  els.btnSetupDropdown.addEventListener('click', (e) => {
    e.stopPropagation();
    const isCurrentlyOpen = !els.setupDropdownPanel.hidden;
    setSetupDropdownOpen(!isCurrentlyOpen);
  });

  document.addEventListener('click', (e) => {
    if (!els.setupDropdownPanel.hidden && !e.target.closest('.dropdown-wrap')) {
      setSetupDropdownOpen(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.setupDropdownPanel.hidden) setSetupDropdownOpen(false);
      if (!els.modalShotAlert.hidden) closeModal(els.modalShotAlert);
    }
  });

  // Event bindings
  els.playerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (addPlayerName(els.playerNameInput.value)) {
      els.playerNameInput.value = '';
      els.playerNameInput.focus();
    }
  });

  els.playerNameInput.addEventListener('input', () => {
    if (!els.setupError.hidden) setSetupError('');
  });

  els.setupPlayerList.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('[data-remove-index]');
    if (!removeBtn) return;
    const index = Number(removeBtn.dataset.removeIndex);
    if (!Number.isNaN(index)) {
      state.draftPlayers.splice(index, 1);
      saveStorage();
      renderSetup();
    }
  });

  els.btnClearDraft.addEventListener('click', () => {
    state.draftPlayers = [];
    setSetupError('');
    saveStorage();
    renderSetup();
  });

  els.btnStartGame.addEventListener('click', () => {
    startNewGame(state.draftPlayers);
  });

  els.btnOpenHistorySetup.addEventListener('click', () => openHistory('setup'));
  els.btnOpenRulesSetup.addEventListener('click', () => openSubpage('rules', 'setup'));
  els.btnOpenTasksSetup.addEventListener('click', () => openSubpage('tasks', 'setup'));

  els.btnOpenHistoryMenu.addEventListener('click', () => {
    closeModal(els.modalMenu);
    openHistory('game');
  });
  els.btnOpenRulesMenu.addEventListener('click', () => {
    closeModal(els.modalMenu);
    openSubpage('rules', 'game');
  });
  els.btnOpenTasksMenu.addEventListener('click', () => {
    closeModal(els.modalMenu);
    openSubpage('tasks', 'game');
  });

  els.btnOpenHistoryFinished.addEventListener('click', () => openHistory('finished'));

  const goBackFromSubpage = () => {
    showView(state.previousViewBeforeSubpage || 'setup');
  };
  els.btnCloseHistory.addEventListener('click', goBackFromSubpage);
  els.btnCloseRules.addEventListener('click', goBackFromSubpage);
  els.btnCloseTasks.addEventListener('click', goBackFromSubpage);

  document.querySelectorAll('.task-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.taskFilter = btn.dataset.taskFilter || 'all';
      document.querySelectorAll('.task-filter-btn').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
      });
      renderTasksCatalog();
    });
  });

  // Game action buttons
  els.btnComplete.addEventListener('click', () => resolveTurn('complete'));
  els.btnRefuse.addEventListener('click', () => resolveTurn('refuse'));
  els.btnSkip.addEventListener('click', () => resolveTurn('skip'));
  els.btnUndo.addEventListener('click', undoLastTurn);
  els.btnRerollTask.addEventListener('click', rerollTask);

  // Modals
  els.btnOpenScores.addEventListener('click', () => {
    renderScoresModal();
    openModal(els.modalScores);
  });

  els.btnOpenMenu.addEventListener('click', () => {
    updateHistoryBadges();
    openModal(els.modalMenu);
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.closeModal);
      if (target) closeModal(target);
    });
  });

  [els.modalScores, els.modalMenu, els.modalShotAlert].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });

  document.querySelectorAll('.sort-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.scoreSort = btn.dataset.sort === 'rank' ? 'rank' : 'order';
      document.querySelectorAll('.sort-btn').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
      });
      renderScoresModal();
    });
  });

  els.btnFinishGame.addEventListener('click', finishCurrentGame);

  // Finished view buttons
  els.btnPlayAgainSame.addEventListener('click', () => {
    if (state.lastFinishedGame) {
      startNewGame(state.lastFinishedGame.players.map((p) => ({ name: p.name, color: p.color })));
    } else {
      startNewGame(state.draftPlayers);
    }
  });

  els.btnBackToSetup.addEventListener('click', () => {
    showView('setup');
  });

  // Hold-to-confirm bindings
  bindHoldButton(
    document.getElementById('btn-hold-reset'),
    'Podrž 2 s pro reset / novou hru',
    () => {
      closeModal(els.modalMenu);
      if (state.activeGame) {
        state.draftPlayers = state.activeGame.players.map((p) => ({ name: p.name, color: p.color }));
      }
      state.activeGame = null;
      saveStorage();
      showView('setup');
      showToast('Rozehraná hra byla resetována');
    }
  );

  bindHoldButton(
    document.getElementById('btn-hold-clear-history'),
    'Podrž 2 s pro smazání celé historie',
    () => {
      state.history = [];
      state.openHistoryIds.clear();
      saveStorage();
      renderHistory();
      showToast('Historie her smazána');
    }
  );

  // Initial boot: auto-resume active game if found in localStorage
  if (state.activeGame) {
    showView('game');
    showToast('Rozehraná hra obnovena');
  } else {
    showView('setup');
  }
})();
