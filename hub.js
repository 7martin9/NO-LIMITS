(() => {
  'use strict';

  const NO_LIMITS_STORAGE_KEY = 'no_limits_party_v1';
  const IMPOSTOR_STORAGE_KEY = 'impostor_party_v1';

  function pluralize(count, one, few, many) {
    const n = Math.abs(Number(count) || 0);
    if (n === 1) return `${n} ${one}`;
    if (n >= 2 && n <= 4) return `${n} ${few}`;
    return `${n} ${many}`;
  }

  function updateNoLimitsCard() {
    const badge = document.getElementById('status-no-limits');
    const cta = document.getElementById('cta-no-limits');
    if (!badge || !cta) return;

    try {
      const raw = localStorage.getItem(NO_LIMITS_STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);

      if (data && data.activeGame && Array.isArray(data.activeGame.players) && data.activeGame.players.length >= 2) {
        const playerCount = data.activeGame.players.length;
        const turnIndex = Number(data.activeGame.turnIndex) || 0;
        const roundNumber = Math.floor(turnIndex / playerCount) + 1;

        badge.textContent = `● Rozehraná · Kolo ${roundNumber}`;
        badge.classList.add('is-active');
        cta.classList.add('is-resume');
        cta.innerHTML = '<span>Pokračovat ve hře</span><span class="game-cta-arrow" aria-hidden="true">→</span>';
        return;
      }

      const historyCount = Array.isArray(data && data.history) ? data.history.length : 0;
      if (historyCount > 0) {
        badge.textContent = pluralize(historyCount, 'dohraný večer', 'dohrané večery', 'dohraných večerů');
      }
    } catch {
      // Pokud je localStorage nedostupné, ponecháme výchozí popisek.
    }
  }

  function updateImpostorCard() {
    const badge = document.getElementById('status-impostor');
    const cta = document.getElementById('cta-impostor');
    if (!badge || !cta) return;

    try {
      const raw = localStorage.getItem(IMPOSTOR_STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);

      if (data && data.activeRound && Array.isArray(data.activeRound.players) && data.activeRound.players.length >= 3) {
        const phaseLabels = { reveal: 'Předávání', discuss: 'Diskuze', vote: 'Hlasování' };
        const phaseText = phaseLabels[data.activeRound.phase] || 'Rozehráno';
        badge.textContent = `● ${phaseText}`;
        badge.classList.add('is-active');
        cta.classList.add('is-resume');
        cta.innerHTML = '<span>Pokračovat v kole</span><span class="game-cta-arrow" aria-hidden="true">→</span>';
        return;
      }

      const historyCount = Array.isArray(data && data.history) ? data.history.length : 0;
      if (historyCount > 0) {
        badge.textContent = pluralize(historyCount, 'odehrané kolo', 'odehraná kola', 'odehraných kol');
      }
    } catch {
      // ignorovat chybu čtení
    }
  }

  updateNoLimitsCard();
  updateImpostorCard();
})();
