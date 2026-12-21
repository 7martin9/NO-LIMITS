(() => {
  'use strict';

  const STORAGE_KEY = 'impostor_party_v1';
  const HOLD_DURATION_MS = 2000;
  const MAX_HISTORY_ITEMS = 100;

  const ABSTINENT_PENALTIES = {
    nealko: { full: 'Nealko panák', half: '½ nealko panáku', icon: '🥤' },
    sharp: { full: 'Ostrý shot', half: '½ ostrého shotu', icon: '🌶️' },
    curse: { full: 'Prokletí / úkol', half: 'Malé prokletí', icon: '🎭' }
  };

  const Packs = window.IMPOSTOR_PACKS || {};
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

  function pluralize(count, one, few, many) {
    const n = Math.abs(Number(count) || 0);
    if (n === 1) return `${n} ${one}`;
    if (n >= 2 && n <= 4) return `${n} ${few}`;
    return `${n} ${many}`;
  }

  function formatPlayers(n) {
    return pluralize(n, 'hráč', 'hráči', 'hráčů');
  }

  function formatShotsValue(halves) {
    const val = (Number(halves) || 0) / 2;
    if (Math.abs((val % 1) - 0.5) < 0.001) {
      return `${val.toFixed(1).replace('.', ',')} panáku`;
    }
    return pluralize(Math.round(val), 'panák', 'panáky', 'panáků');
  }

  function formatPenaltyText(abstinent, penaltyKey, isHalf) {
    if (!abstinent) {
      return `🥃 ${isHalf ? '0,5 panáku' : '1 panák'}`;
    }
    const meta = ABSTINENT_PENALTIES[penaltyKey] || ABSTINENT_PENALTIES.nealko;
    return `${meta.icon} ${isHalf ? meta.half : meta.full}`;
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
    el.style.setProperty('--row-glow', Shared.hexToRgba(color, 0.28));
  }

  function applyActivePlayerTheme(color) {
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--player-color', color);
    rootStyle.setProperty('--player-tint', Shared.hexToRgba(color, 0.14));
    rootStyle.setProperty('--player-glow', Shared.hexToRgba(color, 0.32));
    rootStyle.setProperty('--player-border', Shared.hexToRgba(color, 0.56));
  }

  function getTopicList() {
    const items = [{ key: 'mix', label: 'Mix', icon: '🎲' }];
    Object.entries(Packs).forEach(([key, pack]) => {
      items.push({ key, label: pack.label, icon: pack.icon || '🎯' });
    });
    return items;
  }

  function drawSecretWord(topicKey, usedWords = []) {
    const candidates = [];
    const packKeys = topicKey === 'mix' ? Object.keys(Packs) : [topicKey];
    packKeys.forEach((pk) => {
      const pack = Packs[pk];
      if (!pack || !Array.isArray(pack.words)) return;
      pack.words.forEach((word) => {
        candidates.push({
          word,
          topicKey: pk,
          topicLabel: pack.label,
          topicIcon: pack.icon || '🎯'
        });
      });
    });

    if (!candidates.length) {
      return { word: 'Tajné místo', topicKey: 'mix', topicLabel: 'Mix', topicIcon: '🎲' };
    }

    let available = candidates.filter((c) => !usedWords.includes(`${c.topicKey}:${c.word}`));
    if (!available.length) {
      usedWords.length = 0;
      available = candidates;
    }

    const picked = available[Math.floor(Math.random() * available.length)];
    usedWords.push(`${picked.topicKey}:${picked.word}`);
    return picked;
  }

  function loadStorage() {
    const defaults = {
      settings: {
        topic: 'mix',
        impostorCount: 1,
        hintMode: 'theme',
        missMode: 'wrong-voters',
        abstinentPenalty: 'nealko'
      },
      activeRound: null,
      lastResult: null,
      undoEvalSnapshot: null,
      usedWords: [],
      stats: {},
      history: []
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        settings: {
          ...defaults.settings,
          ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {})
        },
        activeRound: parsed.activeRound && Array.isArray(parsed.activeRound.players)
          ? parsed.activeRound
          : null,
        lastResult: parsed.lastResult && parsed.lastResult.id ? parsed.lastResult : null,
        undoEvalSnapshot: parsed.undoEvalSnapshot || null,
        usedWords: Array.isArray(parsed.usedWords) ? parsed.usedWords : [],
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
    selectedSuspects: new Set(),
    selectedWrongVoters: new Set(),
    lastGuessRevealed: false,
    openHistoryIds: new Set(),
    timerSecondsLeft: 120,
    timerBaseSeconds: 120,
    timerInterval: null
  };

  let toastTimer = null;

  function saveStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        settings: state.settings,
        activeRound: state.activeRound,
        lastResult: state.lastResult,
        undoEvalSnapshot: state.undoEvalSnapshot,
        usedWords: state.usedWords,
        stats: state.stats,
        history: state.history
      }));
    } catch {
      showToast('Nepodařilo se uložit do localStorage');
    }
  }

  function saveSharedPlayers() {
    state.players = Shared.save(state.players);
  }

  // DOM references
  const els = {
    views: {
      setup: document.getElementById('view-setup'),
      reveal: document.getElementById('view-reveal'),
      discuss: document.getElementById('view-discuss'),
      vote: document.getElementById('view-vote'),
      result: document.getElementById('view-result'),
      stats: document.getElementById('view-stats'),
      history: document.getElementById('view-history'),
      rules: document.getElementById('view-rules')
    },

    btnSetupDropdown: document.getElementById('btn-setup-dropdown'),
    setupDropdownPanel: document.getElementById('setup-dropdown-panel'),
    setupHistoryBadge: document.getElementById('setup-history-badge'),
    menuHistoryBadge: document.getElementById('menu-history-badge'),

    topicPills: document.getElementById('topic-pills'),
    btnImpostor2: document.getElementById('btn-impostor-2'),
    playerForm: document.getElementById('player-form'),
    playerNameInput: document.getElementById('player-name-input'),
    setupError: document.getElementById('setup-error'),
    setupPlayerCount: document.getElementById('setup-player-count'),
    setupPlayerList: document.getElementById('setup-player-list'),
    setupEmptyHint: document.getElementById('setup-empty-hint'),
    btnStartRound: document.getElementById('btn-start-round'),

    revealProgressPill: document.getElementById('reveal-progress-pill'),
    revealAvatar: document.getElementById('reveal-avatar'),
    revealPlayerName: document.getElementById('reveal-player-name'),
    revealAbstinentBadge: document.getElementById('reveal-abstinent-badge'),
    revealHiddenCard: document.getElementById('reveal-hidden-card'),
    revealHandoverText: document.getElementById('reveal-handover-text'),
    revealShownCard: document.getElementById('reveal-shown-card'),
    roleBadge: document.getElementById('role-badge'),
    roleIcon: document.getElementById('role-icon'),
    roleMainText: document.getElementById('role-main-text'),
    roleSubText: document.getElementById('role-sub-text'),
    roleExtraPill: document.getElementById('role-extra-pill'),
    btnShowRole: document.getElementById('btn-show-role'),
    btnHideNext: document.getElementById('btn-hide-next'),

    discussStarterAvatar: document.getElementById('discuss-starter-avatar'),
    discussStarterName: document.getElementById('discuss-starter-name'),
    discussMetaText: document.getElementById('discuss-meta-text'),
    timerDisplay: document.getElementById('timer-display'),
    btnTimerToggle: document.getElementById('btn-timer-toggle'),
    btnTimerReset: document.getElementById('btn-timer-reset'),
    btnTimerAdd: document.getElementById('btn-timer-add'),
    btnGoVote: document.getElementById('btn-go-vote'),
    btnDirectReveal: document.getElementById('btn-direct-reveal'),

    voteStepPill: document.getElementById('vote-step-pill'),
    voteStepSuspect: document.getElementById('vote-step-suspect'),
    voteSuspectTitle: document.getElementById('vote-suspect-title'),
    voteSuspectSub: document.getElementById('vote-suspect-sub'),
    suspectList: document.getElementById('suspect-list'),
    btnConfirmSuspect: document.getElementById('btn-confirm-suspect'),
    btnRevealFromVote: document.getElementById('btn-reveal-from-vote'),

    voteStepLastGuess: document.getElementById('vote-step-last-guess'),
    caughtImpostorChips: document.getElementById('caught-impostor-chips'),
    guessSecretHidden: document.getElementById('guess-secret-hidden'),
    guessSecretWord: document.getElementById('guess-secret-word'),
    btnPeekSecret: document.getElementById('btn-peek-secret'),
    btnGuessHit: document.getElementById('btn-guess-hit'),
    btnGuessMiss: document.getElementById('btn-guess-miss'),

    voteStepWrongVoters: document.getElementById('vote-step-wrong-voters'),
    escapedImpostorChips: document.getElementById('escaped-impostor-chips'),
    wrongVotersList: document.getElementById('wrong-voters-list'),
    btnSelectAllNonImpostors: document.getElementById('btn-select-all-non-impostors'),
    btnConfirmWrongVoters: document.getElementById('btn-confirm-wrong-voters'),

    resultHero: document.getElementById('result-hero'),
    resultIcon: document.getElementById('result-icon'),
    resultEyebrow: document.getElementById('result-eyebrow'),
    resultHeadline: document.getElementById('result-headline'),
    resultSub: document.getElementById('result-sub'),
    resultSecretWord: document.getElementById('result-secret-word'),
    resultTopicBadge: document.getElementById('result-topic-badge'),
    resultImpostorList: document.getElementById('result-impostor-list'),
    resultPenaltiesList: document.getElementById('result-penalties-list'),
    btnNewRound: document.getElementById('btn-new-round'),
    btnUndoEval: document.getElementById('btn-undo-eval'),
    btnResultSetup: document.getElementById('btn-result-setup'),

    statsList: document.getElementById('stats-list'),
    statsEmpty: document.getElementById('stats-empty'),
    historyList: document.getElementById('history-list'),
    historyEmpty: document.getElementById('history-empty'),
    historyDangerZone: document.getElementById('history-danger-zone'),

    modalRoundMenu: document.getElementById('modal-round-menu'),
    toast: document.getElementById('toast')
  };

  function showToast(message) {
    if (toastTimer) clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 2500);
  }

  function setDropdownOpen(isOpen) {
    els.setupDropdownPanel.hidden = !isOpen;
    els.btnSetupDropdown.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    els.btnTimerToggle.textContent = 'Spustit časovač';
  }

  function updateBadges() {
    const count = String(state.history.length);
    els.setupHistoryBadge.textContent = count;
    els.menuHistoryBadge.textContent = count;
  }

  function showView(viewName) {
    setDropdownOpen(false);
    if (viewName !== 'discuss') stopTimer();
    state.currentView = viewName;
    document.body.dataset.view = viewName;

    Object.entries(els.views).forEach(([key, sec]) => {
      sec.hidden = key !== viewName;
    });

    updateBadges();
    if (viewName === 'setup') renderSetup();
    if (viewName === 'reveal') renderReveal();
    if (viewName === 'discuss') renderDiscuss();
    if (viewName === 'vote') renderVote();
    if (viewName === 'result') renderResult();
    if (viewName === 'stats') renderStats();
    if (viewName === 'history') renderHistory();
    window.scrollTo(0, 0);
  }

  function openSubpage(viewName, fromView) {
    state.previousViewBeforeSubpage = fromView;
    showView(viewName);
  }

  function createPlayerChip(player) {
    const chip = document.createElement('span');
    chip.className = 'player-tag-chip';
    applyRowColorVars(chip, player.color, 0.14, 0.5);
    chip.innerHTML = `
      <span class="avatar" style="background:${player.color}">${escapeHtml(getInitial(player.name))}</span>
      <span>${escapeHtml(player.name)}</span>
    `;
    return chip;
  }

  // SETUP
  function renderSetup() {
    state.players = Shared.load();
    if (state.players.length < 5 && state.settings.impostorCount === 2) {
      state.settings.impostorCount = 1;
      saveStorage();
    }

    // Topic pills
    els.topicPills.innerHTML = '';
    getTopicList().forEach((topic) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `topic-pill${state.settings.topic === topic.key ? ' is-active' : ''}`;
      btn.textContent = `${topic.icon} ${topic.label}`;
      btn.addEventListener('click', () => {
        state.settings.topic = topic.key;
        saveStorage();
        renderSetup();
      });
      els.topicPills.appendChild(btn);
    });

    // Segmented controls
    els.btnImpostor2.disabled = state.players.length < 5;
    document.querySelectorAll('[data-impostor-count]').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.impostorCount) === state.settings.impostorCount);
    });
    document.querySelectorAll('[data-hint-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.hintMode === state.settings.hintMode);
    });
    document.querySelectorAll('[data-miss-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.missMode === state.settings.missMode);
    });
    document.querySelectorAll('[data-abstinent-penalty]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.abstinentPenalty === state.settings.abstinentPenalty);
    });

    // Shared players list
    els.setupPlayerCount.textContent = formatPlayers(state.players.length);
    els.setupEmptyHint.hidden = state.players.length > 0;
    els.btnStartRound.disabled = state.players.length < 3;

    els.setupPlayerList.innerHTML = '';
    state.players.forEach((player, idx) => {
      const li = document.createElement('li');
      li.className = 'player-chip-row';
      applyRowColorVars(li, player.color, 0.1, 0.4);
      const isAbs = Boolean(player.abstinent);

      li.innerHTML = `
        <span class="avatar" style="background:${player.color}">${escapeHtml(getInitial(player.name))}</span>
        <span class="player-chip-name">${escapeHtml(player.name)}</span>
        <button type="button" class="abstinent-toggle${isAbs ? ' is-abstinent' : ''}" data-toggle-abs="${idx}" title="Přepnout režim trestu">
          ${isAbs ? '🥤 Abstinent' : '🥃 Alkohol'}
        </button>
        <button type="button" class="icon-remove" data-remove-idx="${idx}" aria-label="Odebrat ${escapeHtml(player.name)}">×</button>
      `;
      els.setupPlayerList.appendChild(li);
    });
  }

  function startNewRound() {
    state.players = Shared.load();
    if (state.players.length < 3) {
      showToast('Přidej aspoň 3 hráče');
      showView('setup');
      return;
    }

    const count = state.players.length;
    const impostorCount = state.settings.impostorCount === 2 && count >= 5 ? 2 : 1;

    // Pick unique random impostor indices
    const indices = state.players.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const impostorIndices = indices.slice(0, impostorCount);
    const wordData = drawSecretWord(state.settings.topic, state.usedWords);
    const starterIndex = Math.floor(Math.random() * count);

    state.activeRound = {
      id: createId(),
      startedAt: new Date().toISOString(),
      phase: 'reveal',
      revealIndex: 0,
      roleVisible: false,
      voteStep: 'suspect',
      impostorCount,
      hintMode: state.settings.hintMode,
      missMode: state.settings.missMode,
      abstinentPenalty: state.settings.abstinentPenalty,
      topicKey: wordData.topicKey,
      topicLabel: wordData.topicLabel,
      topicIcon: wordData.topicIcon,
      secretWord: wordData.word,
      starterIndex,
      players: state.players.map((p, idx) => ({
        id: createId(),
        name: p.name,
        color: p.color,
        abstinent: Boolean(p.abstinent),
        isImpostor: impostorIndices.includes(idx)
      }))
    };

    state.selectedSuspects.clear();
    state.selectedWrongVoters.clear();
    state.lastGuessRevealed = false;
    state.timerBaseSeconds = 120;
    state.timerSecondsLeft = 120;

    saveStorage();
    showView('reveal');
  }

  // PHASE 1: REVEAL
  function renderReveal() {
    const round = state.activeRound;
    if (!round) {
      showView('setup');
      return;
    }

    const total = round.players.length;
    const player = round.players[round.revealIndex];
    applyActivePlayerTheme(player.color);

    els.revealProgressPill.textContent = `Předávání · ${round.revealIndex + 1}/${total}`;
    els.revealAvatar.style.background = player.color;
    els.revealAvatar.textContent = getInitial(player.name);
    els.revealPlayerName.textContent = player.name;
    els.revealAbstinentBadge.hidden = !player.abstinent;

    if (!round.roleVisible) {
      els.revealHiddenCard.hidden = false;
      els.revealShownCard.hidden = true;
      els.revealHandoverText.textContent = `Předej mobil hráči ${player.name}. Zkontroluj, že se nikdo jiný nedívá.`;
      els.btnShowRole.hidden = false;
      els.btnShowRole.textContent = `Ukázat pro ${player.name}`;
      els.btnHideNext.hidden = true;
    } else {
      els.revealHiddenCard.hidden = true;
      els.revealShownCard.hidden = false;
      els.btnShowRole.hidden = true;
      els.btnHideNext.hidden = false;
      const isLast = round.revealIndex === total - 1;
      els.btnHideNext.textContent = isLast ? 'Skrýt a začít diskuzi' : 'Skrýt a předat dál';

      if (player.isImpostor) {
        els.revealShownCard.className = 'role-card is-impostor';
        els.roleBadge.textContent = 'Tajná role';
        els.roleIcon.textContent = '🕵️';
        els.roleMainText.textContent = 'JSI IMPOSTOR';
        els.roleSubText.textContent = round.hintMode === 'theme'
          ? `Nápověda – téma: ${round.topicIcon} ${round.topicLabel}`
          : 'Bez nápovědy! Zkus z otázek odhalit téma i slovo.';
        if (round.impostorCount > 1) {
          els.roleExtraPill.hidden = false;
          els.roleExtraPill.textContent = 'Ve hře jsou 2 impostorové';
        } else {
          els.roleExtraPill.hidden = true;
        }
      } else {
        els.revealShownCard.className = 'role-card is-civilian';
        els.roleBadge.textContent = 'Tajné slovo';
        els.roleIcon.textContent = round.topicIcon || '🎯';
        els.roleMainText.textContent = round.secretWord;
        els.roleSubText.textContent = 'Popiš ho tak, aby ostatní poznali, že ho znáš — ale impostor ne!';
        els.roleExtraPill.hidden = false;
        els.roleExtraPill.textContent = `Téma: ${round.topicLabel}`;
      }
    }
  }

  // PHASE 2: DISCUSS
  function renderTimer() {
    const secs = Math.max(0, state.timerSecondsLeft);
    const m = Math.floor(secs / 60);
    const s = String(secs % 60).padStart(2, '0');
    els.timerDisplay.textContent = `${m}:${s}`;
    els.timerDisplay.classList.toggle('is-low', secs <= 15 && secs > 0);
  }

  function renderDiscuss() {
    const round = state.activeRound;
    if (!round) {
      showView('setup');
      return;
    }

    const starter = round.players[round.starterIndex] || round.players[0];
    els.discussStarterAvatar.style.background = starter.color;
    els.discussStarterAvatar.textContent = getInitial(starter.name);
    els.discussStarterName.textContent = starter.name;
    const impText = round.impostorCount === 2 ? '2 impostorové' : '1 impostor';
    const topicText = round.hintMode === 'theme' ? ` · ${round.topicLabel}` : '';
    els.discussMetaText.textContent = `${impText} · ${formatPlayers(round.players.length)}${topicText}`;
    renderTimer();
  }

  // PHASE 3: VOTE & EVALUATION
  function renderVote() {
    const round = state.activeRound;
    if (!round) {
      showView('setup');
      return;
    }

    const step = round.voteStep || 'suspect';
    els.voteStepSuspect.hidden = step !== 'suspect';
    els.voteStepLastGuess.hidden = step !== 'last-guess';
    els.voteStepWrongVoters.hidden = step !== 'wrong-voters';

    if (step === 'suspect') {
      els.voteStepPill.textContent = 'Hlasování';
      els.voteSuspectTitle.textContent = round.impostorCount === 2
        ? 'Na koho padlo podezření? (max 2)'
        : 'Na koho padlo podezření?';
      els.voteSuspectSub.textContent = round.impostorCount === 2
        ? 'Vyber 1 až 2 podezřelé hráče a vyhodnoť kolo.'
        : 'Vyber hráče, kterého skupina podezírá jako impostora.';

      els.suspectList.innerHTML = '';
      round.players.forEach((player) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isSel = state.selectedSuspects.has(player.id);
        btn.className = `pick-row${isSel ? ' is-selected' : ''}`;
        applyRowColorVars(btn, player.color, isSel ? 0.16 : 0.08, isSel ? 0.6 : 0.25);
        btn.innerHTML = `
          <span class="avatar" style="background:${player.color}">${escapeHtml(getInitial(player.name))}</span>
          <span class="pick-name">${escapeHtml(player.name)}</span>
          <span class="pick-check">✓</span>
        `;
        btn.addEventListener('click', () => {
          if (state.selectedSuspects.has(player.id)) {
            state.selectedSuspects.delete(player.id);
          } else {
            if (round.impostorCount === 1) {
              state.selectedSuspects.clear();
            } else if (state.selectedSuspects.size >= 2) {
              showToast('Vybrat můžeš max 2 hráče');
              return;
            }
            state.selectedSuspects.add(player.id);
          }
          renderVote();
        });
        els.suspectList.appendChild(btn);
      });
      els.btnConfirmSuspect.disabled = state.selectedSuspects.size === 0;
    }

    if (step === 'last-guess') {
      els.voteStepPill.textContent = 'Poslední tip';
      els.caughtImpostorChips.innerHTML = '';
      round.players.filter((p) => p.isImpostor).forEach((p) => {
        els.caughtImpostorChips.appendChild(createPlayerChip(p));
      });

      els.guessSecretHidden.hidden = state.lastGuessRevealed;
      els.guessSecretWord.hidden = !state.lastGuessRevealed;
      els.guessSecretWord.textContent = round.secretWord;
      els.btnPeekSecret.hidden = state.lastGuessRevealed;
      els.btnGuessHit.disabled = !state.lastGuessRevealed;
      els.btnGuessMiss.disabled = !state.lastGuessRevealed;
    }

    if (step === 'wrong-voters') {
      els.voteStepPill.textContent = 'Špatné hlasy';
      els.escapedImpostorChips.innerHTML = '';
      round.players.filter((p) => p.isImpostor).forEach((p) => {
        els.escapedImpostorChips.appendChild(createPlayerChip(p));
      });

      els.wrongVotersList.innerHTML = '';
      round.players.filter((p) => !p.isImpostor).forEach((player) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isSel = state.selectedWrongVoters.has(player.id);
        btn.className = `pick-row${isSel ? ' is-selected' : ''}`;
        applyRowColorVars(btn, player.color, isSel ? 0.16 : 0.08, isSel ? 0.6 : 0.25);
        btn.innerHTML = `
          <span class="avatar" style="background:${player.color}">${escapeHtml(getInitial(player.name))}</span>
          <span class="pick-name">${escapeHtml(player.name)}</span>
          <span class="mode-badge" style="margin-right:4px;${player.abstinent ? '' : 'background:rgba(255,181,71,0.14);border-color:rgba(255,181,71,0.4);color:#ffd388;'}">
            ${player.abstinent ? '🥤' : '🥃'}
          </span>
          <span class="pick-check">✓</span>
        `;
        btn.addEventListener('click', () => {
          if (state.selectedWrongVoters.has(player.id)) state.selectedWrongVoters.delete(player.id);
          else state.selectedWrongVoters.add(player.id);
          renderVote();
        });
        els.wrongVotersList.appendChild(btn);
      });
      els.btnConfirmWrongVoters.disabled = state.selectedWrongVoters.size === 0;
    }
  }

  function ensurePlayerStat(name, color, abstinent) {
    const key = name.toLocaleLowerCase('cs');
    if (!state.stats[key]) {
      state.stats[key] = {
        name,
        color,
        abstinent: Boolean(abstinent),
        roundsPlayed: 0,
        winsTotal: 0,
        winsImpostor: 0,
        winsGroup: 0,
        penaltyHalvesAlc: 0,
        penaltyHalvesAbs: 0
      };
    } else {
      state.stats[key].name = name;
      state.stats[key].color = color;
      state.stats[key].abstinent = Boolean(abstinent);
    }
    return state.stats[key];
  }

  function finalizeRound({ winner, caught, lastGuessCorrect, penalizedIds }) {
    const round = state.activeRound;
    if (!round) return;

    // Save undo snapshot so user can revert last evaluation cleanly
    state.undoEvalSnapshot = {
      activeRound: deepClone(round),
      stats: deepClone(state.stats),
      historyLength: state.history.length
    };

    const penaltySet = new Set(penalizedIds);
    const isHalfPenalty = Boolean(caught && lastGuessCorrect);

    const playerResults = round.players.map((p) => {
      const gotPenalty = penaltySet.has(p.id);
      const isWinner = winner === 'group' ? !p.isImpostor : p.isImpostor;
      const stat = ensurePlayerStat(p.name, p.color, p.abstinent);
      stat.roundsPlayed += 1;
      if (isWinner) {
        stat.winsTotal += 1;
        if (p.isImpostor) stat.winsImpostor += 1;
        else stat.winsGroup += 1;
      }
      if (gotPenalty) {
        const halves = isHalfPenalty ? 1 : 2;
        if (p.abstinent) stat.penaltyHalvesAbs += halves;
        else stat.penaltyHalvesAlc += halves;
      }

      return {
        name: p.name,
        color: p.color,
        abstinent: p.abstinent,
        isImpostor: p.isImpostor,
        isWinner,
        gotPenalty,
        isHalfPenalty: gotPenalty && isHalfPenalty,
        penaltyLabel: gotPenalty
          ? formatPenaltyText(p.abstinent, round.abstinentPenalty, isHalfPenalty)
          : null
      };
    });

    const record = {
      id: round.id,
      endedAt: new Date().toISOString(),
      topicLabel: round.topicLabel,
      topicIcon: round.topicIcon,
      secretWord: round.secretWord,
      winner,
      caught,
      lastGuessCorrect: Boolean(lastGuessCorrect),
      abstinentPenalty: round.abstinentPenalty,
      players: playerResults
    };

    state.history.unshift(record);
    if (state.history.length > MAX_HISTORY_ITEMS) {
      state.history = state.history.slice(0, MAX_HISTORY_ITEMS);
    }
    state.lastResult = record;
    state.activeRound = null;
    saveStorage();
    showView('result');
  }

  function undoLastEvaluation() {
    const snap = state.undoEvalSnapshot;
    if (!snap || !snap.activeRound) return;

    state.stats = snap.stats;
    if (state.lastResult) {
      state.history = state.history.filter((h) => h.id !== state.lastResult.id);
    }
    state.activeRound = snap.activeRound;
    state.activeRound.phase = 'vote';
    state.activeRound.voteStep = 'suspect';
    state.lastResult = null;
    state.undoEvalSnapshot = null;
    state.selectedSuspects.clear();
    state.selectedWrongVoters.clear();
    state.lastGuessRevealed = false;
    saveStorage();
    showView('vote');
    showToast('Vyhodnocení kola vráceno');
  }

  // RESULT
  function renderResult() {
    const rec = state.lastResult;
    if (!rec) {
      showView('setup');
      return;
    }

    els.btnUndoEval.disabled = !state.undoEvalSnapshot;

    if (rec.winner === 'group') {
      els.resultHero.className = 'winner-hero is-group-win';
      els.resultIcon.textContent = '🎉';
      els.resultEyebrow.textContent = 'Impostor odhalen';
      els.resultHeadline.textContent = rec.lastGuessCorrect
        ? 'Skupina vyhrála (tip trefen!)'
        : 'Skupina vyhrála!';
      els.resultSub.textContent = rec.lastGuessCorrect
        ? 'Impostor uhodl tajné slovo — dostal poloviční trest.'
        : 'Impostor neuhodl slovo — bere plný trest.';
    } else {
      els.resultHero.className = 'winner-hero is-impostor-win';
      els.resultIcon.textContent = '🕵️';
      els.resultEyebrow.textContent = 'Impostor unikl';
      els.resultHeadline.textContent = 'Impostor vyhrál!';
      els.resultSub.textContent = 'Skupina ho netrefila — trest dostávají poražení.';
    }

    els.resultSecretWord.textContent = rec.secretWord;
    els.resultTopicBadge.textContent = `${rec.topicIcon || ''} ${rec.topicLabel}`.trim();

    els.resultImpostorList.innerHTML = '';
    rec.players.filter((p) => p.isImpostor).forEach((p) => {
      els.resultImpostorList.appendChild(createPlayerChip(p));
    });

    els.resultPenaltiesList.innerHTML = '';
    const penalized = rec.players.filter((p) => p.gotPenalty);
    if (!penalized.length) {
      els.resultPenaltiesList.innerHTML = '<p class="section-sub" style="text-align:center;">Žádné tresty v tomto kole.</p>';
      return;
    }

    penalized.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'score-row';
      applyRowColorVars(row, p.color, 0.1, 0.34);
      row.innerHTML = `
        <span class="avatar" style="background:${p.color}">${escapeHtml(getInitial(p.name))}</span>
        <div class="score-info">
          <div class="score-name-line">
            <span class="score-name">${escapeHtml(p.name)}</span>
            ${p.isImpostor ? '<span class="role-mini-tag">Impostor</span>' : ''}
          </div>
          <div class="score-metrics">
            <span class="${p.abstinent ? 'metric-penalty-abs' : 'metric-penalty-alc'}">${escapeHtml(p.penaltyLabel || '')}</span>
          </div>
        </div>
      `;
      els.resultPenaltiesList.appendChild(row);
    });
  }

  // STATS
  function renderStats() {
    const entries = Object.values(state.stats).sort((a, b) => {
      if (b.winsTotal !== a.winsTotal) return b.winsTotal - a.winsTotal;
      return (a.penaltyHalvesAlc + a.penaltyHalvesAbs) - (b.penaltyHalvesAlc + b.penaltyHalvesAbs);
    });

    els.statsList.innerHTML = '';
    els.statsEmpty.hidden = entries.length > 0;

    entries.forEach((s) => {
      const row = document.createElement('div');
      row.className = 'score-row';
      applyRowColorVars(row, s.color, 0.09, 0.3);
      const parts = [];
      if (s.penaltyHalvesAlc > 0) {
        parts.push(`<span class="metric-penalty-alc">🥃 ${formatShotsValue(s.penaltyHalvesAlc)}</span>`);
      }
      if (s.penaltyHalvesAbs > 0) {
        parts.push(`<span class="metric-penalty-abs">🥤 ${pluralize(Math.ceil(s.penaltyHalvesAbs / 2), 'alt. trest', 'alt. tresty', 'alt. trestů')} (${(s.penaltyHalvesAbs / 2).toFixed(s.penaltyHalvesAbs % 2 ? 1 : 0).replace('.', ',')})</span>`);
      }
      if (!parts.length) {
        parts.push('<span>Bez trestů</span>');
      }

      row.innerHTML = `
        <span class="avatar" style="background:${s.color}">${escapeHtml(getInitial(s.name))}</span>
        <div class="score-info">
          <div class="score-name-line">
            <span class="score-name">${escapeHtml(s.name)}</span>
            ${s.abstinent ? '<span class="mode-badge" style="font-size:0.65rem;padding:2px 7px;">🥤 Abstinent</span>' : ''}
          </div>
          <div class="score-metrics">
            <span class="metric-win">🏆 ${s.winsTotal} výher (${s.winsImpostor} imp / ${s.winsGroup} sk)</span>
            ${parts.join('')}
            <span>${s.roundsPlayed} kol</span>
          </div>
        </div>
      `;
      els.statsList.appendChild(row);
    });
  }

  // HISTORY
  function renderHistory() {
    updateBadges();
    const items = state.history;
    els.historyList.innerHTML = '';
    els.historyEmpty.hidden = items.length > 0;
    els.historyDangerZone.hidden = items.length === 0;

    items.forEach((rec) => {
      const card = document.createElement('div');
      card.className = `history-item${state.openHistoryIds.has(rec.id) ? ' is-open' : ''}`;
      const winText = rec.winner === 'group' ? 'Vyhrála skupina' : 'Vyhrál impostor';
      const impNames = rec.players.filter((p) => p.isImpostor).map((p) => p.name).join(', ');

      const summary = document.createElement('button');
      summary.type = 'button';
      summary.className = 'history-summary';
      summary.innerHTML = `
        <div>
          <div class="history-date">${escapeHtml(formatDateTime(rec.endedAt))} · ${escapeHtml(rec.topicLabel)}</div>
          <div class="history-winner">${escapeHtml(winText)} · Slovo: ${escapeHtml(rec.secretWord)}</div>
          <div class="history-sub">Impostor: ${escapeHtml(impNames)}</div>
        </div>
        <span class="history-chevron">▼</span>
      `;
      summary.addEventListener('click', () => {
        if (state.openHistoryIds.has(rec.id)) {
          state.openHistoryIds.delete(rec.id);
          card.classList.remove('is-open');
        } else {
          state.openHistoryIds.add(rec.id);
          card.classList.add('is-open');
        }
      });

      const details = document.createElement('div');
      details.className = 'history-details';
      rec.players.forEach((p) => {
        const row = document.createElement('div');
        row.className = 'score-row';
        applyRowColorVars(row, p.color, 0.08, 0.25);
        row.innerHTML = `
          <span class="avatar" style="background:${p.color}">${escapeHtml(getInitial(p.name))}</span>
          <div class="score-info">
            <div class="score-name-line">
              <span class="score-name">${escapeHtml(p.name)}</span>
              ${p.isImpostor ? '<span class="role-mini-tag">Impostor</span>' : ''}
            </div>
            <div class="score-metrics">
              ${p.isWinner ? '<span class="metric-win">🏆 Výhra</span>' : ''}
              ${p.gotPenalty ? `<span class="${p.abstinent ? 'metric-penalty-abs' : 'metric-penalty-alc'}">${escapeHtml(p.penaltyLabel || '')}</span>` : '<span>Bez trestu</span>'}
            </div>
          </div>
        `;
        details.appendChild(row);
      });

      const actions = document.createElement('div');
      actions.className = 'history-actions';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-delete-mini';
      delBtn.textContent = 'Smazat záznam';
      delBtn.addEventListener('click', () => {
        state.history = state.history.filter((h) => h.id !== rec.id);
        state.openHistoryIds.delete(rec.id);
        saveStorage();
        renderHistory();
        showToast('Záznam smazán');
      });
      actions.appendChild(delBtn);
      details.appendChild(actions);

      card.appendChild(summary);
      card.appendChild(details);
      els.historyList.appendChild(card);
    });
  }

  // Hold-to-confirm (2 s)
  const activeHolds = new Set();
  function cancelAllHolds() {
    activeHolds.forEach((fn) => fn());
    activeHolds.clear();
  }

  function bindHoldButton(button, defaultLabel, onConfirm) {
    if (!button) return;
    const fill = button.querySelector('.hold-fill');
    const label = button.querySelector('.hold-label');
    let rafId = null;
    let startTime = 0;
    let holding = false;

    const reset = () => {
      holding = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      button.classList.remove('is-holding');
      if (fill) { fill.style.transition = 'width 180ms ease'; fill.style.width = '0%'; }
      if (label) label.textContent = defaultLabel;
      activeHolds.delete(reset);
    };

    const tick = (now) => {
      if (!holding) return;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / HOLD_DURATION_MS);
      if (fill) { fill.style.transition = 'none'; fill.style.width = `${progress * 100}%`; }
      const rem = Math.max(0, (HOLD_DURATION_MS - elapsed) / 1000);
      if (label) label.textContent = progress < 1 ? `Drž ještě ${rem.toFixed(1).replace('.', ',')} s…` : 'Hotovo!';
      if (progress >= 1) {
        reset();
        if (navigator.vibrate) { try { navigator.vibrate(45); } catch {} }
        onConfirm();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const start = (e) => {
      if (e.type === 'pointerdown' && e.button !== 0) return;
      if (holding) return;
      holding = true;
      startTime = performance.now();
      button.classList.add('is-holding');
      activeHolds.add(reset);
      if (e.pointerId !== undefined && button.setPointerCapture) {
        try { button.setPointerCapture(e.pointerId); } catch {}
      }
      rafId = requestAnimationFrame(tick);
    };

    button.addEventListener('pointerdown', start);
    button.addEventListener('pointerup', () => holding && reset());
    button.addEventListener('pointercancel', () => holding && reset());
    button.addEventListener('pointerleave', () => holding && reset());
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // EVENT BINDINGS
  els.btnSetupDropdown.addEventListener('click', (e) => {
    e.stopPropagation();
    setDropdownOpen(els.setupDropdownPanel.hidden);
  });

  document.addEventListener('click', (e) => {
    if (!els.setupDropdownPanel.hidden && !e.target.closest('.dropdown-wrap')) {
      setDropdownOpen(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.setupDropdownPanel.hidden) {
      setDropdownOpen(false);
    }
  });

  // Settings pills
  document.querySelectorAll('[data-impostor-count]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.dataset.impostorCount);
      if (val === 2 && state.players.length < 5) return;
      state.settings.impostorCount = val;
      saveStorage();
      renderSetup();
    });
  });

  document.querySelectorAll('[data-hint-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.hintMode = btn.dataset.hintMode;
      saveStorage();
      renderSetup();
    });
  });

  document.querySelectorAll('[data-miss-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.missMode = btn.dataset.missMode;
      saveStorage();
      renderSetup();
    });
  });

  document.querySelectorAll('[data-abstinent-penalty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.abstinentPenalty = btn.dataset.abstinentPenalty;
      saveStorage();
      renderSetup();
    });
  });

  // Players form & list
  els.playerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = els.playerNameInput.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      els.setupError.hidden = false;
      els.setupError.textContent = 'Zadej jméno hráče.';
      return;
    }
    if (state.players.some((p) => p.name.toLocaleLowerCase('cs') === name.toLocaleLowerCase('cs'))) {
      els.setupError.hidden = false;
      els.setupError.textContent = `Hráč „${name}“ už je v seznamu.`;
      return;
    }
    const color = Shared.pickDistinctColor(state.players.map((p) => p.color), state.players.length);
    state.players.push({ name, color, abstinent: false });
    saveSharedPlayers();
    els.setupError.hidden = true;
    els.playerNameInput.value = '';
    renderSetup();
    els.playerNameInput.focus();
  });

  els.setupPlayerList.addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('[data-toggle-abs]');
    if (toggleBtn) {
      const idx = Number(toggleBtn.dataset.toggleAbs);
      if (state.players[idx]) {
        state.players[idx].abstinent = !state.players[idx].abstinent;
        saveSharedPlayers();
        renderSetup();
      }
      return;
    }
    const removeBtn = e.target.closest('[data-remove-idx]');
    if (removeBtn) {
      const idx = Number(removeBtn.dataset.removeIdx);
      if (!Number.isNaN(idx)) {
        state.players.splice(idx, 1);
        saveSharedPlayers();
        renderSetup();
      }
    }
  });

  els.btnStartRound.addEventListener('click', startNewRound);

  // Reveal controls
  els.btnShowRole.addEventListener('click', () => {
    if (!state.activeRound) return;
    state.activeRound.roleVisible = true;
    saveStorage();
    renderReveal();
  });

  els.btnHideNext.addEventListener('click', () => {
    const round = state.activeRound;
    if (!round) return;
    round.roleVisible = false;
    if (round.revealIndex < round.players.length - 1) {
      round.revealIndex += 1;
      saveStorage();
      renderReveal();
    } else {
      round.phase = 'discuss';
      saveStorage();
      showView('discuss');
    }
  });

  // Timer controls
  document.querySelectorAll('[data-timer-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopTimer();
      state.timerBaseSeconds = Number(btn.dataset.timerSet);
      state.timerSecondsLeft = state.timerBaseSeconds;
      document.querySelectorAll('[data-timer-set]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderTimer();
    });
  });

  els.btnTimerAdd.addEventListener('click', () => {
    state.timerSecondsLeft += 30;
    renderTimer();
  });

  els.btnTimerToggle.addEventListener('click', () => {
    if (state.timerInterval) {
      stopTimer();
      return;
    }
    if (state.timerSecondsLeft <= 0) state.timerSecondsLeft = state.timerBaseSeconds;
    els.btnTimerToggle.textContent = 'Pauza';
    state.timerInterval = setInterval(() => {
      state.timerSecondsLeft -= 1;
      renderTimer();
      if (state.timerSecondsLeft <= 0) {
        stopTimer();
        showToast('Čas vypršel! Jde se hlasovat.');
        if (navigator.vibrate) { try { navigator.vibrate([80, 50, 80]); } catch {} }
      }
    }, 1000);
  });

  els.btnTimerReset.addEventListener('click', () => {
    stopTimer();
    state.timerSecondsLeft = state.timerBaseSeconds;
    renderTimer();
  });

  // Discuss -> Vote
  els.btnGoVote.addEventListener('click', () => {
    if (!state.activeRound) return;
    state.activeRound.phase = 'vote';
    state.activeRound.voteStep = 'suspect';
    state.selectedSuspects.clear();
    saveStorage();
    showView('vote');
  });

  const openDirectReveal = () => {
    const round = state.activeRound;
    if (!round) return;
    // Direct reveal: treat as impostor caught for last-guess penalty flow
    round.phase = 'vote';
    round.voteStep = 'last-guess';
    state.lastGuessRevealed = false;
    saveStorage();
    showView('vote');
  };

  els.btnDirectReveal.addEventListener('click', openDirectReveal);
  els.btnRevealFromVote.addEventListener('click', openDirectReveal);

  document.getElementById('btn-back-to-discuss').addEventListener('click', () => {
    if (!state.activeRound) return;
    state.activeRound.phase = 'discuss';
    saveStorage();
    showView('discuss');
  });

  // Confirm suspect
  els.btnConfirmSuspect.addEventListener('click', () => {
    const round = state.activeRound;
    if (!round || state.selectedSuspects.size === 0) return;

    const hitImpostor = round.players.some(
      (p) => p.isImpostor && state.selectedSuspects.has(p.id)
    );

    if (hitImpostor) {
      round.voteStep = 'last-guess';
      state.lastGuessRevealed = false;
      saveStorage();
      renderVote();
      return;
    }

    // Group missed impostor
    if (round.missMode === 'whole-table') {
      const penalizedIds = round.players.filter((p) => !p.isImpostor).map((p) => p.id);
      finalizeRound({
        winner: 'impostor',
        caught: false,
        lastGuessCorrect: false,
        penalizedIds
      });
    } else {
      round.voteStep = 'wrong-voters';
      state.selectedWrongVoters.clear();
      saveStorage();
      renderVote();
    }
  });

  els.btnPeekSecret.addEventListener('click', () => {
    state.lastGuessRevealed = true;
    renderVote();
  });

  els.btnGuessHit.addEventListener('click', () => {
    const round = state.activeRound;
    if (!round) return;
    finalizeRound({
      winner: 'group',
      caught: true,
      lastGuessCorrect: true,
      penalizedIds: round.players.filter((p) => p.isImpostor).map((p) => p.id)
    });
  });

  els.btnGuessMiss.addEventListener('click', () => {
    const round = state.activeRound;
    if (!round) return;
    finalizeRound({
      winner: 'group',
      caught: true,
      lastGuessCorrect: false,
      penalizedIds: round.players.filter((p) => p.isImpostor).map((p) => p.id)
    });
  });

  els.btnSelectAllNonImpostors.addEventListener('click', () => {
    const round = state.activeRound;
    if (!round) return;
    round.players.filter((p) => !p.isImpostor).forEach((p) => state.selectedWrongVoters.add(p.id));
    renderVote();
  });

  els.btnConfirmWrongVoters.addEventListener('click', () => {
    finalizeRound({
      winner: 'impostor',
      caught: false,
      lastGuessCorrect: false,
      penalizedIds: Array.from(state.selectedWrongVoters)
    });
  });

  // Result buttons
  els.btnNewRound.addEventListener('click', startNewRound);
  els.btnUndoEval.addEventListener('click', undoLastEvaluation);
  els.btnResultSetup.addEventListener('click', () => {
    state.activeRound = null;
    saveStorage();
    showView('setup');
  });

  // Navigation subpages
  document.getElementById('btn-open-history-setup').addEventListener('click', () => openSubpage('history', 'setup'));
  document.getElementById('btn-open-stats-setup').addEventListener('click', () => openSubpage('stats', 'setup'));
  document.getElementById('btn-open-rules-setup').addEventListener('click', () => openSubpage('rules', 'setup'));

  const goBackFromSub = () => showView(state.previousViewBeforeSubpage || 'setup');
  document.getElementById('btn-close-history').addEventListener('click', goBackFromSub);
  document.getElementById('btn-close-stats').addEventListener('click', goBackFromSub);
  document.getElementById('btn-close-rules').addEventListener('click', goBackFromSub);

  // Round menu modal
  const openRoundMenu = () => {
    updateBadges();
    els.modalRoundMenu.hidden = false;
  };
  const closeRoundMenu = () => {
    els.modalRoundMenu.hidden = true;
    cancelAllHolds();
  };

  document.getElementById('btn-open-menu-reveal').addEventListener('click', openRoundMenu);
  document.getElementById('btn-open-menu-discuss').addEventListener('click', openRoundMenu);
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', closeRoundMenu);
  });
  els.modalRoundMenu.addEventListener('click', (e) => {
    if (e.target === els.modalRoundMenu) closeRoundMenu();
  });

  document.getElementById('btn-open-history-menu').addEventListener('click', () => {
    closeRoundMenu();
    openSubpage('history', state.currentView);
  });
  document.getElementById('btn-open-stats-menu').addEventListener('click', () => {
    closeRoundMenu();
    openSubpage('stats', state.currentView);
  });
  document.getElementById('btn-open-rules-menu').addEventListener('click', () => {
    closeRoundMenu();
    openSubpage('rules', state.currentView);
  });

  // Hold-to-confirm bindings (2 s)
  bindHoldButton(
    document.getElementById('btn-hold-abort-round'),
    'Podrž 2 s pro zrušení kola',
    () => {
      closeRoundMenu();
      state.activeRound = null;
      saveStorage();
      showView('setup');
      showToast('Kolo bylo zrušeno');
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
      showToast('Historie kol smazána');
    }
  );

  // Boot: resume active round if present
  if (state.activeRound) {
    const phase = state.activeRound.phase;
    if (phase === 'discuss') showView('discuss');
    else if (phase === 'vote') showView('vote');
    else showView('reveal');
    showToast('Rozehrané kolo obnoveno');
  } else {
    showView('setup');
  }
})();
