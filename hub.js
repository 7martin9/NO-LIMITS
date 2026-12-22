(() => {
  'use strict';

  const FILTER_STORAGE_KEY = 'party_hub_mode_filter_v1';
  const catalog = Array.isArray(window.PARTY_GAMES_CATALOG) ? window.PARTY_GAMES_CATALOG : [];
  const helpers = window.PARTY_CATALOG_HELPERS;

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pluralize(count, one, few, many) {
    const n = Math.abs(Number(count) || 0);
    if (n === 1) return `${n} ${one}`;
    if (n >= 2 && n <= 4) return `${n} ${few}`;
    return `${n} ${many}`;
  }

  function readStorageJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function getGameStatus(game) {
    const data = readStorageJson(game.storageKey);
    const result = {
      badgeText: game.defaultStatus || 'Připraveno',
      isActive: false,
      ctaText: game.defaultCta || 'Otevřít hru',
      assassinBannerMeta: null
    };
    if (!data) return result;

    if (game.id === 'no-limits') {
      if (data.activeGame && Array.isArray(data.activeGame.players) && data.activeGame.players.length >= 2) {
        const playerCount = data.activeGame.players.length;
        const turnIndex = Number(data.activeGame.turnIndex) || 0;
        const roundNumber = Math.floor(turnIndex / playerCount) + 1;
        result.badgeText = `● Rozehraná · Kolo ${roundNumber}`;
        result.isActive = true;
        result.ctaText = game.resumeCta || 'Pokračovat ve hře';
        return result;
      }
      const historyCount = Array.isArray(data.history) ? data.history.length : 0;
      if (historyCount > 0) {
        result.badgeText = pluralize(historyCount, 'dohraný večer', 'dohrané večery', 'dohraných večerů');
      }
      return result;
    }

    if (game.id === 'impostor') {
      if (data.activeRound && Array.isArray(data.activeRound.players) && data.activeRound.players.length >= 3) {
        const phaseLabels = { reveal: 'Předávání', discuss: 'Diskuze', vote: 'Hlasování' };
        result.badgeText = `● ${phaseLabels[data.activeRound.phase] || 'Rozehráno'}`;
        result.isActive = true;
        result.ctaText = game.resumeCta || 'Pokračovat v kole';
        return result;
      }
      const historyCount = Array.isArray(data.history) ? data.history.length : 0;
      if (historyCount > 0) {
        result.badgeText = pluralize(historyCount, 'odehrané kolo', 'odehraná kola', 'odehraných kol');
      }
      return result;
    }

    if (game.id === 'assassin') {
      if (data.activeHunt && Array.isArray(data.activeHunt.players) && data.activeHunt.players.length >= 3) {
        const activeCount = data.activeHunt.players.filter((p) => p.status === 'active').length;
        const modeText = data.activeHunt.mode === 'elimination' ? 'Vyřazování' : 'Řetěz';
        result.badgeText = `● Lov běží · ${activeCount} aktiv.`;
        result.isActive = true;
        result.ctaText = game.resumeCta || 'Otevřít aktivní lov';
        result.assassinBannerMeta = `${modeText} · ${pluralize(activeCount, 'aktivní lovec', 'aktivní lovci', 'aktivních lovců')} — klepni pro vyhodnocení nebo připomenutí`;
        return result;
      }
      const historyCount = Array.isArray(data.history) ? data.history.length : 0;
      if (historyCount > 0) {
        result.badgeText = pluralize(historyCount, 'dokončený lov', 'dokončené lovy', 'dokončených lovů');
      }
      return result;
    }

    if (game.id === 'slovni-stafeta') {
      if (data.activeMatch && Array.isArray(data.activeMatch.teams) && data.activeMatch.teams.length >= 2) {
        const teamCount = data.activeMatch.teams.length;
        const turnIndex = Number(data.activeMatch.turnIndex) || 0;
        const roundNumber = Math.floor(turnIndex / teamCount) + 1;
        result.badgeText = `● Rozehraná · Kolo ${roundNumber}`;
        result.isActive = true;
        result.ctaText = game.resumeCta || 'Pokračovat v zápase';
        return result;
      }
      const historyCount = Array.isArray(data.history) ? data.history.length : 0;
      if (historyCount > 0) {
        result.badgeText = pluralize(historyCount, 'odehraný zápas', 'odehrané zápasy', 'odehraných zápasů');
      }
      return result;
    }

    return result;
  }

  function loadSavedFilter() {
    try {
      const saved = localStorage.getItem(FILTER_STORAGE_KEY);
      if (saved === 'all' || saved === 'solo' || saved === 'team') return saved;
    } catch {
      // ignorovat
    }
    return 'all';
  }

  function saveFilter(filter) {
    try {
      localStorage.setItem(FILTER_STORAGE_KEY, filter);
    } catch {
      // ignorovat
    }
  }

  let currentFilter = loadSavedFilter();

  function updateAssassinBanner() {
    const banner = document.getElementById('assassin-bg-banner');
    const meta = document.getElementById('assassin-live-meta');
    if (!banner) return;

    const assassinGame = catalog.find((g) => g.id === 'assassin');
    if (!assassinGame) {
      banner.hidden = true;
      return;
    }
    const status = getGameStatus(assassinGame);
    if (status.isActive && status.assassinBannerMeta) {
      if (meta) meta.textContent = status.assassinBannerMeta;
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  function renderFilterButtons() {
    document.querySelectorAll('[data-mode-filter]').forEach((btn) => {
      const active = btn.dataset.modeFilter === currentFilter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function renderCatalog() {
    const grid = document.getElementById('games-grid');
    const emptyEl = document.getElementById('games-empty');
    if (!grid) return;

    const filtered = catalog.filter((game) =>
      helpers ? helpers.matchesFilter(game, currentFilter) : true
    );

    grid.innerHTML = '';
    if (emptyEl) emptyEl.hidden = filtered.length > 0;

    filtered.forEach((game) => {
      const status = getGameStatus(game);
      const modeLabel = helpers ? helpers.getModeLabel(game.modes) : 'Sólo';
      const modeClass = helpers ? helpers.getModeClass(game.modes) : 'is-solo';

      const card = document.createElement('a');
      card.href = game.href;
      card.id = `card-${game.id}`;
      card.className = `game-card is-playable ${game.cardClass || ''}`.trim();
      card.dataset.modes = helpers ? helpers.normalizeModes(game.modes) : String(game.modes || 'solo');

      const tagsHtml = (Array.isArray(game.tags) ? game.tags : [])
        .map((t) => `<span class="game-tag">${escapeHtml(t)}</span>`)
        .join('');

      card.innerHTML = `
        <div class="game-card-top">
          <div class="game-icon" aria-hidden="true">${escapeHtml(game.icon || '🎮')}</div>
          <span class="game-status-badge${status.isActive ? ' is-active' : ''}" id="status-${escapeHtml(game.id)}">${escapeHtml(status.badgeText)}</span>
        </div>

        <div class="game-card-body">
          <span class="game-mode-badge ${modeClass}">${escapeHtml(modeLabel)}</span>
          <h2 class="game-title">${escapeHtml(game.title)}</h2>
          <p class="game-desc">${escapeHtml(game.description)}</p>
        </div>

        <div class="game-tags">${tagsHtml}</div>

        <div class="game-cta ${game.ctaClass || ''}${status.isActive ? ' is-resume' : ''}" id="cta-${escapeHtml(game.id)}">
          <span>${escapeHtml(status.ctaText)}</span>
          <span class="game-cta-arrow" aria-hidden="true">→</span>
        </div>
      `;

      grid.appendChild(card);
    });
  }

  function bindFilters() {
    document.querySelectorAll('[data-mode-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentFilter = btn.dataset.modeFilter || 'all';
        saveFilter(currentFilter);
        renderFilterButtons();
        renderCatalog();
      });
    });
  }

  // Obnovit stav karet i při návratu tlačítkem Zpět v prohlížeči (bfcache)
  window.addEventListener('pageshow', () => {
    updateAssassinBanner();
    renderCatalog();
  });

  bindFilters();
  renderFilterButtons();
  updateAssassinBanner();
  renderCatalog();
})();
