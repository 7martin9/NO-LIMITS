(() => {
  'use strict';

  const STORAGE_KEY = 'assassin_party_v1';
  const HOLD_DURATION_MS = 2000;
  const MAX_HISTORY_ITEMS = 100;
  const MAX_UNDO_STEPS = 50;

  const ABSTINENT_PENALTIES = {
    nealko: {
      1: '½ nealko panáku',
      2: 'Nealko panák',
      4: '2 nealko panáky',
      icon: '🥤'
    },
    sharp: {
      1: '½ ostrého shotu',
      2: 'Ostrý shot',
      4: '2 ostré shoty',
      icon: '🌶️'
    },
    curse: {
      1: 'Malé prokletí / úkol',
      2: 'Prokletí / úkol',
      4: 'Velké prokletí (2× úkol)',
      icon: '🎭'
    }
  };

  const Packs = window.ASSASSIN_PACKS || {};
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

  function formatPenaltyText(abstinent, penaltyKey, halves) {
    const h = Number(halves) || 2;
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

  function formatTimeOnly(iso) {
    try {
      return new Date(iso).toLocaleTimeString('cs-CZ', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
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

  function getPackList() {
    const items = [{ key: 'mix', label: 'Mix', icon: '🎲' }];
    Object.entries(Packs).forEach(([key, pack]) => {
      items.push({ key, label: pack.label, icon: pack.icon || '🎯' });
    });
    return items;
  }

  function drawMission(packKey, usedTasks = []) {
    const candidates = [];
    const keys = packKey === 'mix' ? Object.keys(Packs) : [packKey];
    keys.forEach((pk) => {
      const pack = Packs[pk];
      if (!pack || !Array.isArray(pack.tasks)) return;
      pack.tasks.forEach((text) => {
        candidates.push({ text, packKey: pk });
      });
    });

    if (!candidates.length) {
      return 'Přiměj svůj cíl, aby ti dobrovolně podal/a libovolný předmět ze stolu.';
    }

    let available = candidates.filter((c) => !usedTasks.includes(`${c.packKey}:${c.text}`));
    if (!available.length) {
      usedTasks.length = 0;
      available = candidates;
    }

    const picked = available[Math.floor(Math.random() * available.length)];
    usedTasks.push(`${picked.packKey}:${picked.text}`);
    return picked.text;
  }

  function loadStorage() {
    const defaults = {
      settings: {
        mode: 'chain',
        pack: 'mix',
        penaltyHalves: 2,
        abstinentPenalty: 'nealko'
      },
      activeHunt: null,
      lastResult: null,
      undoStack: [],
      usedTasks: [],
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
        activeHunt:
          parsed.activeHunt && Array.isArray(parsed.activeHunt.players) && parsed.activeHunt.players.length >= 3
            ? parsed.activeHunt
            : null,
        lastResult: parsed.lastResult && parsed.lastResult.id ? parsed.lastResult : null,
        undoStack: Array.isArray(parsed.undoStack) ? parsed.undoStack : [],
        usedTasks: Array.isArray(parsed.usedTasks) ? parsed.usedTasks : [],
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
    revealQueue: [],
    revealQueueIndex: 0,
    revealSingleMode: false,
    revealShown: false,
    pendingAction: null,
    openHistoryIds: new Set()
  };

  let toastTimer = null;

  function saveStorage() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          settings: state.settings,
          activeHunt: state.activeHunt,
          lastResult: state.lastResult,
          undoStack: state.undoStack.slice(-MAX_UNDO_STEPS),
          usedTasks: state.usedTasks.slice(-200),
          stats: state.stats,
          history: state.history.slice(0, MAX_HISTORY_ITEMS)
        })
      );
    } catch {
      // ignorovat chybu plného localStorage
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

  /* Hold-to-confirm pojistka */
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
      const elapsed = ts - startTs;
      const pct = Math.min(100, (elapsed / HOLD_DURATION_MS) * 100);
      if (fill) fill.style.width = `${pct}%`;
      if (elapsed >= HOLD_DURATION_MS) {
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

  /* ---------- Setup view ---------- */
  function renderSetupSettings() {
    const modeHint = document.getElementById('mode-hint');
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === state.settings.mode);
    });
    if (modeHint) {
      modeHint.textContent =
        state.settings.mode === 'elimination'
          ? 'Splněním úkolu vyřadíš cíl (dostane trest) a zdědíš jeho další cíl. Vyhrává poslední přeživší.'
          : 'Nikdo nevypadává předčasně — každý má za večer svůj tajný kontrakt na jiného hráče.';
    }

    const packPills = document.getElementById('pack-pills');
    if (packPills) {
      packPills.innerHTML = '';
      getPackList().forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `topic-pill${state.settings.pack === item.key ? ' is-active' : ''}`;
        btn.innerHTML = `<span aria-hidden="true">${item.icon}</span><span>${escapeHtml(item.label)}</span>`;
        btn.addEventListener('click', () => {
          state.settings.pack = item.key;
          saveStorage();
          renderSetupSettings();
        });
        packPills.appendChild(btn);
      });
    }

    document.querySelectorAll('[data-penalty-halves]').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.penaltyHalves) === Number(state.settings.penaltyHalves));
    });

    document.querySelectorAll('[data-abstinent-penalty]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.abstinentPenalty === state.settings.abstinentPenalty);
    });
  }

  function renderSetupPlayers() {
    const list = document.getElementById('setup-player-list');
    const countBadge = document.getElementById('setup-player-count');
    const emptyHint = document.getElementById('setup-empty-hint');
    const startBtn = document.getElementById('btn-start-hunt');
    if (!list || !countBadge || !emptyHint || !startBtn) return;

    list.innerHTML = '';
    countBadge.textContent = formatPlayers(state.players.length);
    emptyHint.hidden = state.players.length >= 3;
    startBtn.disabled = state.players.length < 3;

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

      const absBtn = document.createElement('button');
      absBtn.type = 'button';
      absBtn.className = `abstinent-toggle${player.abstinent ? ' is-abstinent' : ''}`;
      absBtn.textContent = player.abstinent ? '🥤 Abstinent' : '🥃 Alkohol';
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
        renderSetupPlayers();
      });

      li.append(avatar, nameEl, absBtn, removeBtn);
      list.appendChild(li);
    });
  }

  /* ---------- Start / ring generation ---------- */
  function startNewHunt() {
    if (state.players.length < 3) {
      showToast('Přidej aspoň 3 hráče.');
      return;
    }

    const shuffled = shuffleArray(state.players);
    const hunters = shuffled.map((p) => ({
      id: createId(),
      name: p.name,
      color: p.color,
      abstinent: Boolean(p.abstinent),
      targetId: null,
      initialTargetId: null,
      mission: '',
      initialMission: '',
      status: 'active', // 'active' | 'completed' | 'eliminated' | 'failed'
      hits: 0,
      penaltiesHalves: 0,
      penaltyEvents: [],
      log: []
    }));

    // Uzavřený okruh (Hamiltonovský cyklus): každý má přesně 1 jiný cíl, nikdo sám sebe
    for (let i = 0; i < hunters.length; i += 1) {
      const next = hunters[(i + 1) % hunters.length];
      const mission = drawMission(state.settings.pack, state.usedTasks);
      hunters[i].targetId = next.id;
      hunters[i].initialTargetId = next.id;
      hunters[i].mission = mission;
      hunters[i].initialMission = mission;
    }

    state.activeHunt = {
      id: createId(),
      startedAt: new Date().toISOString(),
      mode: state.settings.mode,
      pack: state.settings.pack,
      penaltyHalves: Number(state.settings.penaltyHalves) || 2,
      abstinentPenalty: state.settings.abstinentPenalty,
      initialDistributionDone: false,
      players: hunters,
      events: []
    };
    state.lastResult = null;
    state.undoStack = [];
    saveStorage();

    startRevealSequence(hunters.map((h) => h.id), false);
  }

  /* ---------- Pass-and-play Reveal ---------- */
  function startRevealSequence(playerIds, singleMode) {
    state.revealQueue = playerIds.slice();
    state.revealQueueIndex = 0;
    state.revealSingleMode = Boolean(singleMode);
    state.revealShown = false;
    renderRevealView();
    showView('reveal');
  }

  function findHunter(id) {
    if (!state.activeHunt) return null;
    return state.activeHunt.players.find((p) => p.id === id) || null;
  }

  function renderRevealView() {
    if (!state.activeHunt || !state.revealQueue.length) {
      showView('board');
      renderBoardView();
      return;
    }

    const hunterId = state.revealQueue[state.revealQueueIndex];
    const hunter = findHunter(hunterId);
    if (!hunter) {
      showView('board');
      renderBoardView();
      return;
    }

    applyActivePlayerTheme(hunter.color);

    const progressPill = document.getElementById('reveal-progress-pill');
    const cancelSingleBtn = document.getElementById('btn-cancel-single-reveal');
    if (progressPill) {
      progressPill.textContent = state.revealSingleMode
        ? 'Připomenutí kontraktu'
        : `Předávání · ${state.revealQueueIndex + 1}/${state.revealQueue.length}`;
    }
    if (cancelSingleBtn) {
      cancelSingleBtn.hidden = !state.revealSingleMode;
    }

    const avatar = document.getElementById('reveal-avatar');
    const nameEl = document.getElementById('reveal-player-name');
    const absBadge = document.getElementById('reveal-abstinent-badge');
    if (avatar) {
      avatar.textContent = getInitial(hunter.name);
      avatar.style.background = hunter.color;
    }
    if (nameEl) nameEl.textContent = hunter.name;
    if (absBadge) absBadge.hidden = !hunter.abstinent;

    const hiddenCard = document.getElementById('reveal-hidden-card');
    const shownCard = document.getElementById('reveal-shown-card');
    const showBtn = document.getElementById('btn-show-contract');
    const hideBtn = document.getElementById('btn-hide-next');
    const handoverText = document.getElementById('reveal-handover-text');

    if (handoverText) {
      handoverText.textContent = `Předej mobil hráči ${hunter.name} a zkontroluj, že se nikdo jiný nedívá na displej.`;
    }
    if (showBtn) {
      showBtn.textContent = `Ukázat pro ${hunter.name}`;
    }

    if (!state.revealShown) {
      if (hiddenCard) hiddenCard.hidden = false;
      if (shownCard) shownCard.hidden = true;
      if (showBtn) showBtn.hidden = false;
      if (hideBtn) hideBtn.hidden = true;
      return;
    }

    const target = findHunter(hunter.targetId);
    const badge = document.getElementById('reveal-contract-badge');
    const targetBox = document.getElementById('reveal-target-box');
    const targetAvatar = document.getElementById('reveal-target-avatar');
    const targetName = document.getElementById('reveal-target-name');
    const missionText = document.getElementById('reveal-mission-text');
    const tipText = document.getElementById('reveal-tip-text');

    if (badge) {
      if (hunter.status === 'completed') badge.textContent = '✓ Úkol už splněn';
      else if (hunter.status === 'eliminated' || hunter.status === 'failed') badge.textContent = 'Mimo hru';
      else badge.textContent = state.activeHunt.mode === 'elimination' ? 'Lov · Vyřazování' : 'Lov · Tajný řetěz';
    }

    if (target && hunter.status === 'active') {
      if (targetBox) {
        targetBox.hidden = false;
        targetBox.style.setProperty('--target-tint', Shared.hexToRgba(target.color, 0.14));
        targetBox.style.setProperty('--target-border', Shared.hexToRgba(target.color, 0.55));
      }
      if (targetAvatar) {
        targetAvatar.style.background = target.color;
        targetAvatar.textContent = getInitial(target.name);
      }
      if (targetName) targetName.textContent = target.name;
      if (missionText) missionText.textContent = hunter.mission;
      if (tipText) {
        tipText.textContent =
          state.activeHunt.mode === 'elimination'
            ? 'Když úkol splníš, vyřadíš cíl a dostaneš jeho další kontrakt.'
            : 'Splň úkol nenápadně během večera a pak ho potvrď v přehledu lovu.';
      }
    } else if (hunter.status === 'completed') {
      if (targetBox) targetBox.hidden = true;
      if (missionText) missionText.textContent = 'Skvělá práce! Svůj kontrakt jsi už splnil/a — jsi v bezpečí před trestem.';
      if (tipText) tipText.textContent = 'Teď si můžeš jen užívat večer a ostatní hry.';
    } else {
      if (targetBox) targetBox.hidden = true;
      if (missionText) missionText.textContent = 'Tvůj lov v tomto kole už skončil.';
      if (tipText) tipText.textContent = 'Počkej na závěrečné vyhodnocení celého večera.';
    }

    if (hiddenCard) hiddenCard.hidden = true;
    if (shownCard) shownCard.hidden = false;
    if (showBtn) showBtn.hidden = true;
    if (hideBtn) {
      hideBtn.hidden = false;
      if (state.revealSingleMode) {
        hideBtn.textContent = 'Skrýt a vrátit se na přehled';
      } else if (state.revealQueueIndex >= state.revealQueue.length - 1) {
        hideBtn.textContent = 'Skrýt a spustit přehled lovu';
      } else {
        hideBtn.textContent = 'Skrýt a předat dál';
      }
    }
  }

  /* ---------- Undo helper ---------- */
  function pushUndoSnapshot() {
    state.undoStack.push({
      activeHunt: deepClone(state.activeHunt),
      lastResult: deepClone(state.lastResult),
      stats: deepClone(state.stats),
      history: deepClone(state.history),
      view: state.currentView
    });
    if (state.undoStack.length > MAX_UNDO_STEPS) {
      state.undoStack.shift();
    }
  }

  function performUndo() {
    if (!state.undoStack.length) return;
    const snap = state.undoStack.pop();
    state.activeHunt = snap.activeHunt;
    state.lastResult = snap.lastResult;
    state.stats = snap.stats;
    state.history = snap.history;
    saveStorage();
    updateHistoryBadges();
    showToast('Poslední krok vrácen zpět.');
    if (state.activeHunt) {
      renderBoardView();
      showView('board');
    } else if (state.lastResult) {
      renderResultView();
      showView('result');
    } else {
      renderSetupPlayers();
      renderSetupSettings();
      showView('setup');
    }
  }

  /* ---------- Active Board ---------- */
  function addPenaltyToHunter(hunter, reason) {
    const halves = Number(state.activeHunt.penaltyHalves) || 2;
    hunter.penaltiesHalves = (hunter.penaltiesHalves || 0) + halves;
    hunter.penaltyEvents.push({ reason, halves });
  }

  function getActiveHunters() {
    if (!state.activeHunt) return [];
    return state.activeHunt.players.filter((p) => p.status === 'active');
  }

  function renderBoardView() {
    if (!state.activeHunt) {
      showView('setup');
      renderSetupSettings();
      renderSetupPlayers();
      return;
    }

    const modePill = document.getElementById('board-mode-pill');
    const startedBadge = document.getElementById('board-started-badge');
    const undoBtn = document.getElementById('btn-board-undo');
    if (modePill) {
      modePill.textContent =
        state.activeHunt.mode === 'elimination' ? '● Lov · Vyřazování' : '● Lov · Řetěz';
    }
    if (startedBadge) {
      startedBadge.textContent = `Od ${formatTimeOnly(state.activeHunt.startedAt) || 'teď'}`;
    }
    if (undoBtn) {
      undoBtn.disabled = state.undoStack.length === 0;
    }

    const players = state.activeHunt.players;
    const activeCount = players.filter((p) => p.status === 'active').length;
    const hitsCount = players.reduce((sum, p) => sum + (Number(p.hits) || 0), 0);
    const failCount = players.filter((p) => p.status === 'eliminated' || p.status === 'failed').length;

    const statActive = document.getElementById('board-stat-active');
    const statHits = document.getElementById('board-stat-hits');
    const statFails = document.getElementById('board-stat-fails');
    if (statActive) statActive.textContent = String(activeCount);
    if (statHits) statHits.textContent = String(hitsCount);
    if (statFails) statFails.textContent = String(failCount);

    const finishBtn = document.getElementById('btn-finish-hunt');
    if (finishBtn) {
      if (state.activeHunt.mode === 'elimination' && activeCount <= 1) {
        finishBtn.textContent = '🏆 Dokončit a vyhlásit vítěze';
      } else {
        finishBtn.textContent = 'Vyhodnotit konec večera';
      }
    }

    const listEl = document.getElementById('board-hunter-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    players.forEach((hunter) => {
      const card = document.createElement('div');
      const isOut = hunter.status === 'eliminated' || hunter.status === 'failed';
      card.className = `hunter-card${isOut ? ' is-out' : ''}`;
      applyRowColorVars(card, hunter.color);

      const top = document.createElement('div');
      top.className = 'hunter-top';

      const avatar = document.createElement('div');
      avatar.className = 'avatar';
      avatar.style.background = hunter.color;
      avatar.textContent = getInitial(hunter.name);

      const info = document.createElement('div');
      info.className = 'hunter-info';

      const nameRow = document.createElement('div');
      nameRow.className = 'hunter-name-row';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'hunter-name';
      nameSpan.textContent = hunter.name;
      nameRow.appendChild(nameSpan);
      if (hunter.abstinent) {
        const ab = document.createElement('span');
        ab.className = 'mode-badge';
        ab.textContent = '🥤';
        nameRow.appendChild(ab);
      }

      const meta = document.createElement('div');
      meta.className = 'hunter-meta';
      const parts = [];
      if (hunter.hits > 0) parts.push(`Splněno: ${hunter.hits}×`);
      if (hunter.penaltiesHalves > 0) {
        parts.push(`Trest: ${formatPenaltyText(hunter.abstinent, state.activeHunt.abstinentPenalty, hunter.penaltiesHalves)}`);
      }
      if (!parts.length) {
        parts.push(hunter.status === 'active' ? 'Cíl je tajný' : 'Bez trestu');
      }
      meta.textContent = parts.join(' · ');

      info.append(nameRow, meta);

      const statusChip = document.createElement('span');
      if (hunter.status === 'active') {
        statusChip.className = 'status-chip is-active';
        statusChip.textContent = 'Aktivní';
      } else if (hunter.status === 'completed') {
        statusChip.className = 'status-chip is-done';
        statusChip.textContent = '✓ Splnil';
      } else if (hunter.status === 'eliminated') {
        statusChip.className = 'status-chip is-out';
        statusChip.textContent = 'Vyřazen';
      } else {
        statusChip.className = 'status-chip is-out';
        statusChip.textContent = 'Neúspěch';
      }

      top.append(avatar, info, statusChip);

      const actions = document.createElement('div');
      actions.className = 'hunter-actions';

      const peekBtn = document.createElement('button');
      peekBtn.type = 'button';
      peekBtn.className = 'hunter-action-btn is-peek';
      peekBtn.textContent = '👁 Kontrakt';
      peekBtn.addEventListener('click', () => {
        startRevealSequence([hunter.id], true);
      });

      const hitBtn = document.createElement('button');
      hitBtn.type = 'button';
      hitBtn.className = 'hunter-action-btn is-hit';
      hitBtn.textContent = '✓ Splnil';
      hitBtn.disabled = hunter.status !== 'active';
      hitBtn.addEventListener('click', () => promptHunterAction(hunter.id, 'hit'));

      const failBtn = document.createElement('button');
      failBtn.type = 'button';
      failBtn.className = 'hunter-action-btn is-fail';
      failBtn.textContent = '✕ Neúspěch';
      failBtn.disabled = hunter.status !== 'active';
      failBtn.addEventListener('click', () => promptHunterAction(hunter.id, 'fail'));

      actions.append(peekBtn, hitBtn, failBtn);
      card.append(top, actions);
      listEl.appendChild(card);
    });
  }

  function promptHunterAction(hunterId, type) {
    const hunter = findHunter(hunterId);
    if (!hunter || hunter.status !== 'active') return;

    const titleEl = document.getElementById('confirm-action-title');
    const descEl = document.getElementById('confirm-action-desc');
    const yesBtn = document.getElementById('btn-confirm-action-yes');
    if (!titleEl || !descEl || !yesBtn) return;

    state.pendingAction = { hunterId, type };

    const penText = formatPenaltyText(
      hunter.abstinent,
      state.activeHunt.abstinentPenalty,
      state.activeHunt.penaltyHalves
    );

    if (type === 'hit') {
      if (state.activeHunt.mode === 'elimination') {
        titleEl.textContent = `✓ ${hunter.name} splnil/a kontrakt?`;
        descEl.textContent =
          'Jeho/její tajný cíl bude vyřazen (dostane trest) a lovec převezme další cíl s novým úkolem. Cíl neprozrazujeme před potvrzením.';
        yesBtn.className = 'btn btn-done-lg';
        yesBtn.textContent = 'Potvrdit splnění a vyřadit cíl';
      } else {
        titleEl.textContent = `✓ ${hunter.name} splnil/a svůj úkol?`;
        descEl.textContent = 'Zaznamenáme splněný kontrakt a hráč bude chráněný před závěrečným trestem.';
        yesBtn.className = 'btn btn-done-lg';
        yesBtn.textContent = 'Potvrdit splnění';
      }
    } else {
      titleEl.textContent = `✕ ${hunter.name} — neúspěch / odhalení?`;
      descEl.textContent =
        state.activeHunt.mode === 'elimination'
          ? `Hráč vypadává z lovu a dostane trest (${penText}). Jeho lovec automaticky dostane jeho další cíl.`
          : `Hráč nesplnil úkol (nebo byl odhalen) a připíše se mu trest (${penText}).`;
      yesBtn.className = 'btn btn-danger-lg';
      yesBtn.textContent = `Potvrdit neúspěch (${penText})`;
    }

    openModal('modal-confirm-action');
  }

  function applyPendingAction() {
    if (!state.pendingAction || !state.activeHunt) return;
    const { hunterId, type } = state.pendingAction;
    state.pendingAction = null;
    closeModal('modal-confirm-action');

    const hunter = findHunter(hunterId);
    if (!hunter || hunter.status !== 'active') return;

    pushUndoSnapshot();

    if (type === 'hit') {
      if (state.activeHunt.mode === 'elimination') {
        const target = findHunter(hunter.targetId);
        hunter.hits += 1;
        if (target && target.id !== hunter.id && target.status === 'active') {
          target.status = 'eliminated';
          addPenaltyToHunter(target, `Vyřazen/a hráčem ${hunter.name}`);
          hunter.log.push(`Splnil/a kontrakt na ${target.name}`);
          const nextTargetId = target.targetId;
          if (nextTargetId && nextTargetId !== hunter.id) {
            hunter.targetId = nextTargetId;
            hunter.mission = drawMission(state.activeHunt.pack, state.usedTasks);
            showToast(`${hunter.name} splnil/a! ${target.name} je vyřazen/a.`);
          } else {
            hunter.targetId = hunter.id;
            showToast(`${hunter.name} splnil/a poslední kontrakt!`);
          }
        } else {
          hunter.status = 'completed';
          showToast(`${hunter.name} splnil/a kontrakt!`);
        }

        const remaining = getActiveHunters();
        if (remaining.length <= 1) {
          saveStorage();
          finalizeHunt(true);
          return;
        }
      } else {
        hunter.hits += 1;
        hunter.status = 'completed';
        hunter.log.push('Splnil/a svůj tajný kontrakt');
        showToast(`${hunter.name} má kontrakt splněný!`);
      }
    } else if (type === 'fail') {
      hunter.status = 'failed';
      addPenaltyToHunter(hunter, 'Neúspěch / odhalení kontraktu');
      if (state.activeHunt.mode === 'elimination') {
        // Přesměrujeme každého aktivního lovce, který měl tohoto hráče jako cíl
        state.activeHunt.players.forEach((other) => {
          if (other.id !== hunter.id && other.status === 'active' && other.targetId === hunter.id) {
            other.targetId = hunter.targetId;
            other.mission = drawMission(state.activeHunt.pack, state.usedTasks);
          }
        });
        const remaining = getActiveHunters();
        if (remaining.length <= 1) {
          saveStorage();
          finalizeHunt(true);
          return;
        }
      }
      showToast(`${hunter.name} — zapsán neúspěch a trest.`);
    }

    saveStorage();
    renderBoardView();
  }

  /* ---------- Final evaluation, stats & history ---------- */
  function updatePlayerStatsFromHunt(result) {
    result.players.forEach((p) => {
      const key = p.name.toLocaleLowerCase('cs');
      if (!state.stats[key]) {
        state.stats[key] = {
          name: p.name,
          color: p.color,
          abstinent: p.abstinent,
          games: 0,
          wins: 0,
          hits: 0,
          alcHalves: 0,
          absHalves: 0
        };
      }
      const st = state.stats[key];
      st.name = p.name;
      st.color = p.color;
      st.abstinent = p.abstinent;
      st.games += 1;
      st.hits += p.hits || 0;
      if (result.winners.includes(p.name)) st.wins += 1;
      if (p.abstinent) st.absHalves += p.penaltiesHalves || 0;
      else st.alcHalves += p.penaltiesHalves || 0;
    });
  }

  function finalizeHunt(alreadySnapshotted = false) {
    if (!state.activeHunt) return;
    if (!alreadySnapshotted) {
      pushUndoSnapshot();
    }

    const hunt = state.activeHunt;
    const players = hunt.players.map((p) => deepClone(p));

    if (hunt.mode === 'chain') {
      // Kdo do konce večera nesplnil, dostává trest
      players.forEach((p) => {
        if (p.status === 'active') {
          p.status = 'failed';
          const h = Number(hunt.penaltyHalves) || 2;
          p.penaltiesHalves = (p.penaltiesHalves || 0) + h;
          p.penaltyEvents.push({ reason: 'Nesplněný kontrakt do konce večera', halves: h });
        }
      });
    } else {
      // Vyřazování: pokud zbývá víc přeživších a večer končí ručně, nevyhlásíme zbytečný trest těm co přežili
      const alive = players.filter((p) => p.status === 'active');
      if (alive.length === 1) {
        alive[0].status = 'completed';
      }
    }

    let winners = [];
    if (hunt.mode === 'elimination') {
      const survivors = players.filter((p) => p.status === 'completed' || p.status === 'active');
      if (survivors.length) {
        const maxHits = Math.max(...survivors.map((s) => s.hits || 0));
        winners = survivors
          .filter((s) => (survivors.length === 1 ? true : (s.hits || 0) === maxHits))
          .map((s) => s.name);
      }
    } else {
      winners = players.filter((p) => p.status === 'completed').map((p) => p.name);
    }

    const playerNameById = new Map(players.map((p) => [p.id, p.name]));

    const result = {
      id: createId(),
      finishedAt: new Date().toISOString(),
      mode: hunt.mode,
      penaltyHalves: hunt.penaltyHalves,
      abstinentPenalty: hunt.abstinentPenalty,
      winners,
      players: players.map((p) => ({
        name: p.name,
        color: p.color,
        abstinent: p.abstinent,
        status: p.status,
        hits: p.hits || 0,
        penaltiesHalves: p.penaltiesHalves || 0,
        initialTargetName: playerNameById.get(p.initialTargetId) || '—',
        initialMission: p.initialMission || p.mission || ''
      }))
    };

    state.lastResult = result;
    state.activeHunt = null;
    state.history.unshift(result);
    if (state.history.length > MAX_HISTORY_ITEMS) {
      state.history = state.history.slice(0, MAX_HISTORY_ITEMS);
    }
    updatePlayerStatsFromHunt(result);
    saveStorage();
    updateHistoryBadges();

    renderResultView();
    showView('result');
  }

  function renderResultView() {
    const res = state.lastResult;
    if (!res) {
      showView('setup');
      return;
    }

    const icon = document.getElementById('result-icon');
    const headline = document.getElementById('result-headline');
    const sub = document.getElementById('result-sub');
    if (icon) icon.textContent = res.winners.length ? '🏆' : '🕵️';
    if (headline) {
      headline.textContent = res.winners.length ? res.winners.join(', ') : 'Nikdo nesplnil kontrakt';
    }
    if (sub) {
      const modeText = res.mode === 'elimination' ? 'Režim: Vyřazování' : 'Režim: Řetěz';
      sub.textContent = `${modeText} · ${formatPlayers(res.players.length)}`;
    }

    const recapList = document.getElementById('result-recap-list');
    if (recapList) {
      recapList.innerHTML = '';
      res.players.forEach((p) => {
        const row = document.createElement('div');
        row.className = 'score-row';
        applyRowColorVars(row, p.color);

        const avatar = document.createElement('div');
        avatar.className = 'avatar';
        avatar.style.background = p.color;
        avatar.textContent = getInitial(p.name);

        const info = document.createElement('div');
        info.className = 'score-info';

        const statusTxt =
          p.status === 'completed'
            ? '✓ Splnil'
            : p.status === 'active'
              ? 'Přežil'
              : p.status === 'eliminated'
                ? 'Vyřazen'
                : 'Neúspěch';

        info.innerHTML = `
          <div class="score-name-line">
            <span class="score-name">${escapeHtml(p.name)}</span>
            <span class="status-chip ${p.status === 'completed' || p.status === 'active' ? 'is-done' : 'is-out'}">${escapeHtml(statusTxt)}</span>
          </div>
          <div class="score-metrics">
            <span>Cíl: <strong>${escapeHtml(p.initialTargetName)}</strong></span>
            ${p.hits > 0 ? `<span class="metric-win">Splněno: ${p.hits}×</span>` : ''}
          </div>
          <div class="score-mission-recap">„${escapeHtml(p.initialMission)}“</div>
        `;
        row.append(avatar, info);
        recapList.appendChild(row);
      });
    }

    const penList = document.getElementById('result-penalties-list');
    if (penList) {
      penList.innerHTML = '';
      const penalized = res.players.filter((p) => p.penaltiesHalves > 0);
      if (!penalized.length) {
        penList.innerHTML = '<div class="empty-hint" style="margin:0;">Bez trestů — všichni splnili své úkoly!</div>';
      } else {
        penalized.forEach((p) => {
          const row = document.createElement('div');
          row.className = 'score-row';
          applyRowColorVars(row, p.color);

          const avatar = document.createElement('div');
          avatar.className = 'avatar';
          avatar.style.background = p.color;
          avatar.textContent = getInitial(p.name);

          const info = document.createElement('div');
          info.className = 'score-info';
          const penText = formatPenaltyText(p.abstinent, res.abstinentPenalty, p.penaltiesHalves);
          info.innerHTML = `
            <div class="score-name-line">
              <span class="score-name">${escapeHtml(p.name)}</span>
              ${p.abstinent ? '<span class="mode-badge">🥤 Abstinent</span>' : ''}
            </div>
            <div class="score-metrics">
              <span class="${p.abstinent ? 'metric-penalty-abs' : 'metric-penalty-alc'}">${escapeHtml(penText)}</span>
            </div>
          `;
          row.append(avatar, info);
          penList.appendChild(row);
        });
      }
    }

    const undoBtn = document.getElementById('btn-undo-eval');
    if (undoBtn) undoBtn.hidden = state.undoStack.length === 0;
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
    const back = state.previousViewBeforeSubpage || (state.activeHunt ? 'board' : 'setup');
    if (back === 'board') renderBoardView();
    if (back === 'setup') {
      renderSetupSettings();
      renderSetupPlayers();
    }
    if (back === 'reveal') renderRevealView();
    if (back === 'result') renderResultView();
    showView(back);
  }

  function renderStatsView() {
    const listEl = document.getElementById('stats-list');
    const emptyEl = document.getElementById('stats-empty');
    if (!listEl || !emptyEl) return;

    const entries = Object.values(state.stats).sort((a, b) => (b.wins - a.wins) || (b.hits - a.hits));
    listEl.innerHTML = '';
    emptyEl.hidden = entries.length > 0;

    entries.forEach((st) => {
      const row = document.createElement('div');
      row.className = 'score-row';
      applyRowColorVars(row, st.color || '#a855f7');

      const avatar = document.createElement('div');
      avatar.className = 'avatar';
      avatar.style.background = st.color || '#a855f7';
      avatar.textContent = getInitial(st.name);

      const info = document.createElement('div');
      info.className = 'score-info';
      const alcText = st.alcHalves > 0 ? `🥃 ${formatShotsValue(st.alcHalves)}` : '';
      const absText = st.absHalves > 0 ? `🥤 ${formatShotsValue(st.absHalves)} (nealko/alt)` : '';
      info.innerHTML = `
        <div class="score-name-line">
          <span class="score-name">${escapeHtml(st.name)}</span>
          ${st.abstinent ? '<span class="mode-badge">🥤 Abstinent</span>' : ''}
        </div>
        <div class="score-metrics">
          <span>Lovů: ${st.games}</span>
          <span class="metric-win">Výhry: ${st.wins}</span>
          <span>Splněno: ${st.hits}×</span>
          ${alcText ? `<span class="metric-penalty-alc">${escapeHtml(alcText)}</span>` : ''}
          ${absText ? `<span class="metric-penalty-abs">${escapeHtml(absText)}</span>` : ''}
        </div>
      `;
      row.append(avatar, info);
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
      const winnerLabel = item.winners && item.winners.length ? item.winners.join(', ') : 'Nikdo nesplnil';
      const modeLabel = item.mode === 'elimination' ? 'Vyřazování' : 'Řetěz';
      summary.innerHTML = `
        <div>
          <div class="history-date">${escapeHtml(formatDateTime(item.finishedAt))} · ${escapeHtml(modeLabel)}</div>
          <div class="history-winner">🏆 ${escapeHtml(winnerLabel)}</div>
          <div class="history-sub">${escapeHtml(formatPlayers(item.players.length))}</div>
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
      item.players.forEach((p) => {
        const line = document.createElement('div');
        line.className = 'score-metrics';
        const pen = p.penaltiesHalves > 0 ? formatPenaltyText(p.abstinent, item.abstinentPenalty, p.penaltiesHalves) : 'bez trestu';
        line.innerHTML = `
          <strong style="color:${escapeHtml(p.color)}">${escapeHtml(p.name)}</strong>
          <span>→ ${escapeHtml(p.initialTargetName)}</span>
          <span class="${p.penaltiesHalves > 0 ? (p.abstinent ? 'metric-penalty-abs' : 'metric-penalty-alc') : 'metric-win'}">${escapeHtml(pen)}</span>
        `;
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

  /* ---------- Event wiring ---------- */
  function bindEvents() {
    // Setup dropdown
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

    // Settings buttons
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.settings.mode = btn.dataset.mode;
        saveStorage();
        renderSetupSettings();
      });
    });

    document.querySelectorAll('[data-penalty-halves]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.settings.penaltyHalves = Number(btn.dataset.penaltyHalves);
        saveStorage();
        renderSetupSettings();
      });
    });

    document.querySelectorAll('[data-abstinent-penalty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.settings.abstinentPenalty = btn.dataset.abstinentPenalty;
        saveStorage();
        renderSetupSettings();
      });
    });

    // Player form
    const form = document.getElementById('player-form');
    const input = document.getElementById('player-name-input');
    const errorEl = document.getElementById('setup-error');
    if (form && input) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = input.value.trim().replace(/\s+/g, ' ');
        if (!name) return;
        const exists = state.players.some(
          (p) => p.name.toLocaleLowerCase('cs') === name.toLocaleLowerCase('cs')
        );
        if (exists) {
          if (errorEl) {
            errorEl.textContent = 'Tento hráč už v seznamu je.';
            errorEl.hidden = false;
          }
          return;
        }
        if (errorEl) errorEl.hidden = true;
        const color = Shared.pickDistinctColor(
          state.players.map((p) => p.color),
          state.players.length
        );
        state.players.push({ name, color, abstinent: false });
        state.players = Shared.save(state.players);
        input.value = '';
        renderSetupPlayers();
      });
    }

    // Start hunt
    const startBtn = document.getElementById('btn-start-hunt');
    if (startBtn) startBtn.addEventListener('click', startNewHunt);

    // Reveal controls
    const showContractBtn = document.getElementById('btn-show-contract');
    if (showContractBtn) {
      showContractBtn.addEventListener('click', () => {
        state.revealShown = true;
        renderRevealView();
      });
    }

    const hideNextBtn = document.getElementById('btn-hide-next');
    if (hideNextBtn) {
      hideNextBtn.addEventListener('click', () => {
        state.revealShown = false;
        if (state.revealSingleMode) {
          renderBoardView();
          showView('board');
          return;
        }
        if (state.revealQueueIndex >= state.revealQueue.length - 1) {
          if (state.activeHunt) {
            state.activeHunt.initialDistributionDone = true;
            saveStorage();
          }
          renderBoardView();
          showView('board');
          showToast('Lov běží! Můžeš přepínat mezi hrami.');
          return;
        }
        state.revealQueueIndex += 1;
        renderRevealView();
      });
    }

    const cancelSingleBtn = document.getElementById('btn-cancel-single-reveal');
    if (cancelSingleBtn) {
      cancelSingleBtn.addEventListener('click', () => {
        renderBoardView();
        showView('board');
      });
    }

    // Board controls
    const boardUndoBtn = document.getElementById('btn-board-undo');
    if (boardUndoBtn) boardUndoBtn.addEventListener('click', performUndo);

    const finishBtn = document.getElementById('btn-finish-hunt');
    if (finishBtn) finishBtn.addEventListener('click', () => finalizeHunt(false));

    const remindAllBtn = document.getElementById('btn-remind-all');
    if (remindAllBtn) {
      remindAllBtn.addEventListener('click', () => {
        if (!state.activeHunt) return;
        const ids = state.activeHunt.players.filter((p) => p.status === 'active').map((p) => p.id);
        if (!ids.length) {
          showToast('Žádní aktivní lovci.');
          return;
        }
        startRevealSequence(ids, false);
      });
    }

    // Result controls
    const newHuntBtn = document.getElementById('btn-new-hunt');
    if (newHuntBtn) newHuntBtn.addEventListener('click', startNewHunt);

    const undoEvalBtn = document.getElementById('btn-undo-eval');
    if (undoEvalBtn) undoEvalBtn.addEventListener('click', performUndo);

    const resultSetupBtn = document.getElementById('btn-result-setup');
    if (resultSetupBtn) {
      resultSetupBtn.addEventListener('click', () => {
        state.players = Shared.load();
        renderSetupSettings();
        renderSetupPlayers();
        showView('setup');
      });
    }

    // Confirm modal
    const confirmYes = document.getElementById('btn-confirm-action-yes');
    if (confirmYes) confirmYes.addEventListener('click', applyPendingAction);

    // Modals close
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.hidden = true;
      });
    });

    // Menus
    ['btn-open-menu-reveal', 'btn-open-menu-board'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', () => openModal('modal-game-menu'));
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

    // Hold buttons
    attachHoldButton('btn-hold-abort-hunt', () => {
      closeModal('modal-game-menu');
      state.activeHunt = null;
      state.undoStack = [];
      saveStorage();
      state.players = Shared.load();
      renderSetupSettings();
      renderSetupPlayers();
      showView('setup');
      showToast('Aktuální lov byl ukončen bez uložení.');
    });

    attachHoldButton('btn-hold-clear-history', () => {
      state.history = [];
      state.stats = {};
      saveStorage();
      updateHistoryBadges();
      renderHistoryView();
      showToast('Historie i statistiky lovů smazány.');
    });
  }

  /* ---------- Init ---------- */
  function init() {
    updateHistoryBadges();
    bindEvents();

    if (state.activeHunt) {
      if (!state.activeHunt.initialDistributionDone) {
        startRevealSequence(
          state.activeHunt.players.map((p) => p.id),
          false
        );
      } else {
        renderBoardView();
        showView('board');
      }
      return;
    }

    if (state.lastResult) {
      renderResultView();
      showView('result');
      return;
    }

    renderSetupSettings();
    renderSetupPlayers();
    showView('setup');
  }

  init();
})();
