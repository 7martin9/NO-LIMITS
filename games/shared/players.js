/* Sdílený seznam hráčů napříč všemi hrami (uložený v localStorage).
 * Každý hráč má: { name, color, abstinent }
 */
window.PartyPlayers = (() => {
  'use strict';

  const SHARED_KEY = 'party_hub_players_v1';
  const NO_LIMITS_KEY = 'no_limits_party_v1';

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
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const hue = Math.round(((fallbackIndex + attempt) * 137.508) % 360);
      const candidate = hslToHex(hue, 82, 64);
      if (!usedSet.has(candidate.toLowerCase())) {
        return candidate;
      }
    }
    return PLAYER_COLORS[fallbackIndex % PLAYER_COLORS.length].hex;
  }

  function normalize(rawList) {
    if (!Array.isArray(rawList)) return [];
    const result = [];
    const usedColors = [];
    const usedNames = new Set();

    for (const item of rawList.slice(0, 30)) {
      let name = '';
      let color = '';
      let abstinent = false;

      if (typeof item === 'string') {
        name = item.trim().replace(/\s+/g, ' ');
      } else if (item && typeof item === 'object' && typeof item.name === 'string') {
        name = item.name.trim().replace(/\s+/g, ' ');
        if (typeof item.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.color)) {
          color = item.color;
        }
        abstinent = Boolean(item.abstinent);
      }

      if (!name) continue;
      const lowerName = name.toLocaleLowerCase('cs');
      if (usedNames.has(lowerName)) continue;
      usedNames.add(lowerName);

      const isAlreadyUsed = color && usedColors.includes(color.toLowerCase());
      const finalColor = (!color || isAlreadyUsed)
        ? pickDistinctColor(usedColors, result.length)
        : color;

      usedColors.push(finalColor.toLowerCase());
      result.push({ name, color: finalColor, abstinent });
    }
    return result;
  }

  function load() {
    try {
      const raw = localStorage.getItem(SHARED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return normalize(parsed);
        }
      }
    } catch {
      // fallback níže
    }

    // První migrace ze staršího seznamu hráčů hry NO LIMITS
    try {
      const nlRaw = localStorage.getItem(NO_LIMITS_KEY);
      if (nlRaw) {
        const nl = JSON.parse(nlRaw);
        if (nl && Array.isArray(nl.draftPlayers) && nl.draftPlayers.length > 0) {
          const migrated = normalize(nl.draftPlayers);
          save(migrated);
          return migrated;
        }
      }
    } catch {
      // ignorovat chybu čtení
    }

    return [];
  }

  function save(list) {
    const clean = normalize(list);
    try {
      localStorage.setItem(SHARED_KEY, JSON.stringify(clean));
    } catch {
      // ignorovat pokud je storage plné
    }
    return clean;
  }

  function savePreservingAbstinent(listWithoutFlags) {
    const existing = load();
    const abstinentMap = new Map(
      existing.map((p) => [p.name.toLocaleLowerCase('cs'), Boolean(p.abstinent)])
    );
    const merged = normalize(listWithoutFlags).map((p) => ({
      ...p,
      abstinent: typeof p.abstinent === 'boolean' && listWithoutFlags.some(
        (raw) => raw && typeof raw === 'object' && typeof raw.abstinent === 'boolean' &&
          raw.name.trim().toLocaleLowerCase('cs') === p.name.toLocaleLowerCase('cs')
      )
        ? p.abstinent
        : Boolean(abstinentMap.get(p.name.toLocaleLowerCase('cs')))
    }));
    return save(merged);
  }

  return {
    SHARED_KEY,
    PLAYER_COLORS,
    hexToRgba,
    getColorLabel,
    pickDistinctColor,
    normalize,
    load,
    save,
    savePreservingAbstinent
  };
})();
