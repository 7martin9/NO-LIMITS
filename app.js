(() => {
  'use strict';

  const STORAGE_KEY = 'no_limits_party_v1';
  const HOLD_DURATION_MS = 1500;
  const MAX_UNDO_STEPS = 50;
  const MAX_HISTORY_ITEMS = 100;

  const DIFFICULTY_CYCLE = [
    { key: 'easy', label: 'Lehký', short: 'L', shots: 1 },
    { key: 'easy', label: 'Lehký', short: 'L', shots: 1 },
    { key: 'medium', label: 'Střední', short: 'S', shots: 2 },
    { key: 'medium', label: 'Střední', short: 'S', shots: 2 },
    { key: 'hard', label: 'Těžký', short: 'T', shots: 3 }
  ];

  const PLAYER_COLORS = [
    '#6ee7b7',
    '#93c5fd',
    '#fcd34d',
    '#f9a8d4',
    '#c4b5fd',
    '#fdba74',
    '#67e8f9',
    '#fca5a5',
    '#bef264',
    '#f0abfc'
  ];

  const DEMO_PLAYERS = ['Adam', 'Bára', 'Filip', 'Jana', 'Kuba', 'Lucie', 'Marek'];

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
    return pluralize(n, 'panák', 'panáky', 'panáků');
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

  function getCycleInfo(turnIndex) {
    const stepIndex = ((turnIndex % DIFFICULTY_CYCLE.length) + DIFFICULTY_CYCLE.length) % DIFFICULTY_CYCLE.length;
    return {
      stepIndex,
      stepNumber: stepIndex + 1,
      ...DIFFICULTY_CYCLE[stepIndex]
    };
  }

  function sortPlayersByRank(players) {
    return [...players].sort((a, b) => {
      if (b.completed !== a.completed) return b.completed - a.completed;
      if (a.shots !== b.shots) return a.shots - b.shots;
      if (a.lifeUsed !== b.lifeUsed) return a.lifeUsed ? 1 : -1;
      return a.name.localeCompare(b.name, 'cs');
    });
  }

  function getWinners(players) {
    if (!players.length) return [];
    const ranked = sortPlayersByRank(players);
    const best = ranked[0];
    return ranked.filter(
      (p) => p.completed === best.completed && p.shots === best.shots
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

  function loadStorage() {
    const defaults = {
      draftPlayers: [],
      activeGame: null,
      history: []
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        draftPlayers: Array.isArray(parsed.draftPlayers)
          ? parsed.draftPlayers.filter((n) => typeof n === 'string' && n.trim()).slice(0, 30)
          : [],
        activeGame: isValidActiveGame(parsed.activeGame)
          ? {
              ...parsed.activeGame,
              undoStack: Array.isArray(parsed.activeGame.undoStack) ? parsed.activeGame.undoStack : []
            }
          : null,
        history: Array.isArray(parsed.history)
          ? parsed.history.filter((g) => g && Array.isArray(g.players) && g.endedAt)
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
    previousViewBeforeHistory: 'setup',
    scoreSort: 'order',
    lastFinishedGame: null,
    openHistoryIds: new Set()
  };

  let toastTimer = null;

  function saveStorage() {
    try {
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
      history: document.getElementById('view-history')
    },
    playerForm: document.getElementById('player-form'),
    playerNameInput: document.getElementById('player-name-input'),
    setupError: document.getElementById('setup-error'),
    setupPlayerCount: document.getElementById('setup-player-count'),
    setupPlayerList: document.getElementById('setup-player-list'),
    setupEmptyHint: document.getElementById('setup-empty-hint'),
    btnFillDemo: document.getElementById('btn-fill-demo'),
    btnClearDraft: document.getElementById('btn-clear-draft'),
    btnStartGame: document.getElementById('btn-start-game'),
    btnOpenHistorySetup: document.getElementById('btn-open-history-setup'),
    setupHistoryBadge: document.getElementById('setup-history-badge'),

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
    statShots: document.getElementById('stat-shots'),
    statLifePill: document.getElementById('stat-life-pill'),
    statLife: document.getElementById('stat-life'),
    statLifeLabel: document.getElementById('stat-life-label'),
    taskCard: document.getElementById('task-card'),
    taskLevelBadge: document.getElementById('task-level-badge'),
    taskPenaltyBadge: document.getElementById('task-penalty-badge'),
    taskText: document.getElementById('task-text'),
    btnRerollTask: document.getElementById('btn-reroll-task'),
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

    modalScores: document.getElementById('modal-scores'),
    scoresList: document.getElementById('scores-list'),
    modalMenu: document.getElementById('modal-menu'),
    btnFinishGame: document.getElementById('btn-finish-game'),
    btnOpenHistoryMenu: document.getElementById('btn-open-history-menu'),
    menuHistoryBadge: document.getElementById('menu-history-badge'),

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

  function showView(viewName) {
    state.currentView = viewName;
    Object.entries(els.views).forEach(([key, section]) => {
      section.hidden = key !== viewName;
    });

    if (viewName === 'game' && state.activeGame) {
      const cycle = getCycleInfo(state.activeGame.turnIndex);
      document.body.dataset.level = cycle.key;
    } else {
      document.body.dataset.level = 'easy';
    }

    if (viewName === 'setup') renderSetup();
    if (viewName === 'game') renderGame();
    if (viewName === 'finished') renderFinished();
    if (viewName === 'history') renderHistory();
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
    players.forEach((name, index) => {
      const li = document.createElement('li');
      li.className = 'player-chip-row';

      const color = PLAYER_COLORS[index % PLAYER_COLORS.length];
      li.innerHTML = `
        <span class="avatar" style="background:${color}">${escapeHtml(getInitial(name))}</span>
        <span class="player-chip-name">${escapeHtml(name)}</span>
        <span class="player-chip-order">#${index + 1}</span>
        <button type="button" class="icon-remove" data-remove-index="${index}" aria-label="Odebrat hráče ${escapeHtml(name)}">×</button>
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
    if (state.draftPlayers.some((p) => p.toLocaleLowerCase('cs') === name.toLocaleLowerCase('cs'))) {
      setSetupError(`Hráč „${name}“ už je v seznamu.`);
      return false;
    }
    if (state.draftPlayers.length >= 20) {
      setSetupError('Maximální počet hráčů je 20.');
      return false;
    }

    state.draftPlayers.push(name);
    setSetupError('');
    saveStorage();
    renderSetup();
    return true;
  }

  function startNewGame(playerNames) {
    const cleanNames = playerNames.map((n) => n.trim()).filter(Boolean);
    if (cleanNames.length < 2) {
      showToast('Přidej aspoň 2 hráče');
      return;
    }

    const usedTasks = { easy: [], medium: [], hard: [] };
    const firstCycle = getCycleInfo(0);
    const firstTask = drawTask(firstCycle.key, usedTasks);

    state.draftPlayers = [...cleanNames];
    state.activeGame = {
      id: createId(),
      startedAt: new Date().toISOString(),
      turnIndex: 0,
      currentPlayerIndex: 0,
      currentTask: firstTask,
      usedTasks,
      players: cleanNames.map((name, idx) => ({
        id: createId(),
        name,
        color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
        completed: 0,
        shots: 0,
        lifeUsed: false
      })),
      undoStack: []
    };

    saveStorage();
    showView('game');
    triggerCardSwapAnimation();
    showToast(`Hra spuštěna (${formatPlayers(cleanNames.length)})`);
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
    const cycle = getCycleInfo(game.turnIndex);
    const player = game.players[game.currentPlayerIndex];
    const nextPlayer = game.players[(game.currentPlayerIndex + 1) % game.players.length];

    document.body.dataset.level = cycle.key;
    els.gameTurnPill.textContent = `Tah ${game.turnIndex + 1}`;
    els.btnUndo.disabled = game.undoStack.length === 0;

    // Cycle indicator
    els.cycleStepLabel.textContent = `${cycle.stepNumber}/5 · ${cycle.label} (${formatShots(cycle.shots)})`;
    els.cycleSteps.innerHTML = '';
    DIFFICULTY_CYCLE.forEach((step, idx) => {
      const div = document.createElement('div');
      let cls = `cycle-step ${step.key}`;
      if (idx === cycle.stepIndex) cls += ' is-active';
      else if (idx < cycle.stepIndex) cls += ' is-past';
      div.className = cls;
      div.textContent = `${step.short} · ${step.shots}`;
      div.title = `${step.label} (${formatShots(step.shots)})`;
      els.cycleSteps.appendChild(div);
    });

    // Current player spotlight
    els.currentAvatar.style.background = player.color;
    els.currentAvatar.textContent = getInitial(player.name);
    els.currentPlayerName.textContent = player.name;
    els.nextPlayerName.textContent = nextPlayer.name;

    els.statCompleted.textContent = String(player.completed);
    els.statShots.textContent = String(player.shots);

    if (player.lifeUsed) {
      els.statLifePill.className = 'stat-pill is-life-off';
      els.statLife.textContent = '♡ 0';
      els.statLifeLabel.textContent = 'Život použitý';
    } else {
      els.statLifePill.className = 'stat-pill is-life-on';
      els.statLife.textContent = '♥ 1';
      els.statLifeLabel.textContent = 'Život aktivní';
    }

    // Task card
    els.taskLevelBadge.textContent = cycle.label;
    els.taskPenaltyBadge.textContent = `Odmítnutí: ${formatShots(cycle.shots)}`;
    els.taskText.textContent = game.currentTask.text;

    // Action buttons
    els.btnRefuseSub.textContent = `+${formatShots(cycle.shots)}`;
    if (player.lifeUsed) {
      els.btnSkip.disabled = true;
      els.btnSkipSub.textContent = 'Život vyčerpán';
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
    const cycle = getCycleInfo(game.turnIndex);

    if (outcome === 'skip' && player.lifeUsed) {
      showToast(`${player.name} už život použil/a`);
      return;
    }

    let actionLabel = '';
    if (outcome === 'complete') {
      actionLabel = `${player.name} (splněno)`;
      pushUndoSnapshot(actionLabel);
      player.completed += 1;
      showToast(`${player.name}: úkol splněn`);
    } else if (outcome === 'refuse') {
      actionLabel = `${player.name} (+${formatShots(cycle.shots)})`;
      pushUndoSnapshot(actionLabel);
      player.shots += cycle.shots;
      showToast(`${player.name}: +${formatShots(cycle.shots)}`);
    } else if (outcome === 'skip') {
      actionLabel = `${player.name} (život)`;
      pushUndoSnapshot(actionLabel);
      player.lifeUsed = true;
      showToast(`${player.name}: použit život na přeskočení`);
    }

    game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length;
    game.turnIndex += 1;

    const nextCycle = getCycleInfo(game.turnIndex);
    game.currentTask = drawTask(nextCycle.key, game.usedTasks);

    saveStorage();
    renderGame();
    triggerCardSwapAnimation();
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
    const cycle = getCycleInfo(game.turnIndex);
    game.currentTask = drawTask(cycle.key, game.usedTasks, game.currentTask.index);
    saveStorage();
    renderGame();
    triggerCardSwapAnimation();
  }

  // Scoreboard rendering
  function createScoreRowElement(player, { rank = null, isCurrent = false, isLeader = false }) {
    const row = document.createElement('div');
    let cls = 'score-row';
    if (isCurrent) cls += ' is-current';
    if (isLeader) cls += ' is-leader';
    row.className = cls;

    const lifeText = player.lifeUsed ? '♡ Život použitý' : '♥ Život aktivní';
    const lifeClass = player.lifeUsed ? 'metric-life-off' : 'metric-life-on';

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
          <span class="metric-shots">🥃 ${formatShots(player.shots)}</span>
          <span class="${lifeClass}">${lifeText}</span>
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
        lifeUsed: p.lifeUsed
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

  // History view
  function openHistory(fromView) {
    state.previousViewBeforeHistory = fromView;
    showView('history');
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
      const totalShots = record.players.reduce((sum, p) => sum + (p.shots || 0), 0);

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

  els.btnFillDemo.addEventListener('click', () => {
    const existingLower = new Set(state.draftPlayers.map((n) => n.toLocaleLowerCase('cs')));
    let added = 0;
    for (const demoName of DEMO_PLAYERS) {
      if (state.draftPlayers.length >= 7 && added > 0) break;
      if (!existingLower.has(demoName.toLocaleLowerCase('cs'))) {
        state.draftPlayers.push(demoName);
        existingLower.add(demoName.toLocaleLowerCase('cs'));
        added += 1;
      }
    }
    if (added === 0) {
      state.draftPlayers = [...DEMO_PLAYERS];
    }
    setSetupError('');
    saveStorage();
    renderSetup();
    showToast('Ukázkoví hráči doplněni');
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
  els.btnOpenHistoryMenu.addEventListener('click', () => {
    closeModal(els.modalMenu);
    openHistory('game');
  });
  els.btnOpenHistoryFinished.addEventListener('click', () => openHistory('finished'));
  els.btnCloseHistory.addEventListener('click', () => {
    showView(state.previousViewBeforeHistory || 'setup');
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

  [els.modalScores, els.modalMenu].forEach((backdrop) => {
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
      startNewGame(state.lastFinishedGame.players.map((p) => p.name));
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
    'Podrž pro reset rozehrané hry',
    () => {
      closeModal(els.modalMenu);
      if (state.activeGame) {
        state.draftPlayers = state.activeGame.players.map((p) => p.name);
      }
      state.activeGame = null;
      saveStorage();
      showView('setup');
      showToast('Rozehraná hra byla resetována');
    }
  );

  bindHoldButton(
    document.getElementById('btn-hold-clear-history'),
    'Podrž pro smazání celé historie',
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
