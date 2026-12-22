/* Společný katalog všech párty her v hubu.
 * Pole `modes` může mít hodnotu 'solo', 'team' nebo 'both'
 * (helper zároveň bezpečně podporuje i pole např. ['team']).
 *
 * Název týmové hry na popisování slov lze snadno změnit tady
 * i v souboru games/slovni-stafeta/words.js (WORD_RELAY_CONFIG.title).
 */
window.PARTY_GAMES_CATALOG = [
  {
    id: 'no-limits',
    title: 'NO LIMITS',
    icon: '🔥',
    href: 'games/no-limits/index.html',
    storageKey: 'no_limits_party_v1',
    modes: 'solo',
    cardClass: 'game-card-nolimits',
    ctaClass: '',
    description:
      'Úkoly po celých kolech v cyklu 2× lehký, 2× střední a 1× těžký. Každý hráč má svou barvu, půlpanáky, život na přeskočení i 3 protočení.',
    tags: ['2–20 hráčů', '½ / 1 / 2 panáky', 'Historie her'],
    defaultStatus: 'Připraveno',
    defaultCta: 'Otevřít hru',
    resumeCta: 'Pokračovat ve hře'
  },
  {
    id: 'impostor',
    title: 'IMPOSTOR',
    icon: '🕵️',
    href: 'games/impostor/index.html',
    storageKey: 'impostor_party_v1',
    modes: 'solo',
    cardClass: 'game-card-impostor',
    ctaClass: 'game-cta-impostor',
    description:
      'Tajné předání mobilu, jedno slovo z tématu (hospoda, dovolená, škola, filmy) a hledání impostora. Sdílení hráči včetně režimu abstinenta.',
    tags: ['3–20 hráčů', 'Pass & play', 'Alkohol / Abstinent'],
    defaultStatus: 'Připraveno',
    defaultCta: 'Otevřít hru',
    resumeCta: 'Pokračovat v kole'
  },
  {
    id: 'assassin',
    title: 'ASSASSIN',
    icon: '🎯',
    href: 'games/assassin/index.html',
    storageKey: 'assassin_party_v1',
    modes: 'solo',
    cardClass: 'game-card-assassin',
    ctaClass: 'game-cta-assassin',
    description:
      'Tajný lov na celý večer nebo den. Běží na pozadí, zatímco hrajete ostatní hry — každý má 1 tajný cíl a skrytý úkol k splnění.',
    tags: ['3–20 hráčů', 'Běží na pozadí', 'Řetěz / Vyřazování'],
    defaultStatus: 'Připraveno',
    defaultCta: 'Začít lov',
    resumeCta: 'Otevřít aktivní lov'
  },
  {
    id: 'slovni-stafeta',
    title: 'SLOVNÍ ŠTAFETA',
    icon: '🗣️',
    href: 'games/slovni-stafeta/index.html',
    storageKey: 'slovni_stafeta_party_v1',
    modes: 'team',
    cardClass: 'game-card-relay',
    ctaClass: 'game-cta-relay',
    description:
      'Týmová hra na popisování slov s velkým časovačem. Rozdělení do 2+ týmů, náhodné rozlosování, střídání rolí, fauly, přeskočení i tresty.',
    tags: ['4–24 hráčů', '2+ týmy', 'Velký časovač'],
    defaultStatus: 'Připraveno',
    defaultCta: 'Otevřít hru',
    resumeCta: 'Pokračovat v zápase'
  }
];

window.PARTY_CATALOG_HELPERS = (() => {
  'use strict';

  const MODE_LABELS = {
    solo: 'Sólo',
    team: 'Týmy',
    both: 'Sólo & Týmy'
  };

  function normalizeModes(modes) {
    if (Array.isArray(modes)) {
      const cleaned = modes.map((m) => String(m || '').toLowerCase()).filter(Boolean);
      const hasSolo = cleaned.includes('solo') || cleaned.includes('both');
      const hasTeam = cleaned.includes('team') || cleaned.includes('both');
      if (hasSolo && hasTeam) return 'both';
      if (hasTeam) return 'team';
      return 'solo';
    }
    const val = String(modes || 'solo').toLowerCase();
    if (val === 'team' || val === 'both' || val === 'solo') return val;
    return 'solo';
  }

  function matchesFilter(game, filter) {
    const normalizedFilter = String(filter || 'all').toLowerCase();
    if (normalizedFilter === 'all') return true;
    const gameMode = normalizeModes(game && game.modes);
    if (gameMode === 'both') return true;
    return gameMode === normalizedFilter;
  }

  function getModeLabel(modes) {
    return MODE_LABELS[normalizeModes(modes)] || MODE_LABELS.solo;
  }

  function getModeClass(modes) {
    const m = normalizeModes(modes);
    if (m === 'team') return 'is-team';
    if (m === 'both') return 'is-both';
    return 'is-solo';
  }

  return {
    normalizeModes,
    matchesFilter,
    getModeLabel,
    getModeClass
  };
})();
