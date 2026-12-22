/* Konfigurace a české balíčky slov pro týmovou hru Slovní štafeta.
 * Název hry můžeš snadno změnit úpravou WORD_RELAY_CONFIG.title
 * (a případně v games/shared/catalog.js).
 */
window.WORD_RELAY_CONFIG = {
  title: 'SLOVNÍ ŠTAFETA',
  subtitle: 'Týmová hra na popisování slov s velkým časovačem. Rozdělte se do týmů a střídejte role!',
  modes: ['team'],
  storageKey: 'slovni_stafeta_party_v1'
};

window.WORD_RELAY_PACKS = {
  hospoda: {
    label: 'Hospoda & párty',
    icon: '🍺',
    cards: [
      { word: 'Pivo', forbidden: ['Pěna', 'Půllitr', 'Chmel'] },
      { word: 'Kocovina', forbidden: ['Ráno', 'Hlava', 'Opilý'] },
      { word: 'Karaoke', forbidden: ['Zpívat', 'Mikrofon', 'Písnička'] },
      { word: 'Výčep', forbidden: ['Pípa', 'Bar', 'Hospoda'] },
      { word: 'Šipky', forbidden: ['Terč', 'Házet', 'Body'] },
      { word: 'Utopenec', forbidden: ['Špekáček', 'Cibule', 'Octový'] },
      { word: 'Hermelín', forbidden: ['Sýr', 'Nakládaný', 'Česnek'] },
      { word: 'Kulečník', forbidden: ['Tágo', 'Koule', 'Stůl'] },
      { word: 'Afterparty', forbidden: ['Ráno', 'Klub', 'Domů'] },
      { word: 'Přípitek', forbidden: ['Na zdraví', 'Ťuknout', 'Sklenka'] },
      { word: 'Vyhazovač', forbidden: ['Dveře', 'Klub', 'Svaly'] },
      { word: 'Jukebox', forbidden: ['Hudba', 'Mince', 'Písnička'] },
      { word: 'Zahrádka', forbidden: ['Venku', 'Léto', 'Slunečník'] },
      { word: 'Účtenka', forbidden: ['Zaplatit', 'Číšník', 'Částka'] }
    ]
  },
  popkultura: {
    label: 'Filmy & popkultura',
    icon: '🎬',
    cards: [
      { word: 'Popcorn', forbidden: ['Kino', 'Kukuřice', 'Slaný'] },
      { word: 'Titanic', forbidden: ['Loď', 'Ledovec', 'Potopit'] },
      { word: 'Harry Potter', forbidden: ['Kouzla', 'Hůlka', 'Bradavice'] },
      { word: 'Režisér', forbidden: ['Kamera', 'Natáčet', 'Film'] },
      { word: 'Oscar', forbidden: ['Soška', 'Zlatý', 'Hollywood'] },
      { word: 'Trailer', forbidden: ['Ukázka', 'Upoutávka', 'Film'] },
      { word: 'Záporák', forbidden: ['Zlý', 'Hrdina', 'Padouch'] },
      { word: 'Dabing', forbidden: ['Hlas', 'Překlad', 'Herec'] },
      { word: 'Seriál', forbidden: ['Díl', 'Netflix', 'Série'] },
      { word: 'Kaskadér', forbidden: ['Nebezpečný', 'Pád', 'Skok'] },
      { word: 'Koncert', forbidden: ['Pódium', 'Kapela', 'Zpívat'] },
      { word: 'Playlist', forbidden: ['Spotify', 'Hudba', 'Písničky'] }
    ]
  },
  jidlo: {
    label: 'Jídlo & pití',
    icon: '🍕',
    cards: [
      { word: 'Svíčková', forbidden: ['Knedlík', 'Omáčka', 'Brusinky'] },
      { word: 'Pizza', forbidden: ['Itálie', 'Sýr', 'Kruh'] },
      { word: 'Guláš', forbidden: ['Maso', 'Cibule', 'Chleba'] },
      { word: 'Řízek', forbidden: ['Strouhanka', 'Smažit', 'Maso'] },
      { word: 'Palačinka', forbidden: ['Pánev', 'Marmeláda', 'Tenká'] },
      { word: 'Sushi', forbidden: ['Japonsko', 'Rýže', 'Ryba'] },
      { word: 'Zmrzlina', forbidden: ['Studená', 'Kornout', 'Kopeček'] },
      { word: 'Káva', forbidden: ['Kofein', 'Espresso', 'Hrnek'] },
      { word: 'Čokoláda', forbidden: ['Kakao', 'Sladká', 'Tabulka'] },
      { word: 'Snídaně', forbidden: ['Ráno', 'Vejce', 'Jíst'] },
      { word: 'Hamburger', forbidden: ['Houska', 'Maso', 'Fastfood'] },
      { word: 'Bramborák', forbidden: ['Česnek', 'Smažit', 'Pánev'] }
    ]
  },
  cestovani: {
    label: 'Cestování & léto',
    icon: '🧳',
    cards: [
      { word: 'Letiště', forbidden: ['Letadlo', 'Kufr', 'Odlet'] },
      { word: 'Pláž', forbidden: ['Písek', 'Moře', 'Slunce'] },
      { word: 'Stan', forbidden: ['Kemp', 'Spacák', 'Příroda'] },
      { word: 'Lanovka', forbidden: ['Hory', 'Lano', 'Nahoru'] },
      { word: 'Maják', forbidden: ['Moře', 'Světlo', 'Loď'] },
      { word: 'Pasová kontrola', forbidden: ['Doklad', 'Hranice', 'Letiště'] },
      { word: 'Karavan', forbidden: ['Auto', 'Kemp', 'Obytný'] },
      { word: 'Šnorchl', forbidden: ['Moře', 'Potápět', 'Brýle'] },
      { word: 'Batoh', forbidden: ['Záda', 'Výlet', 'Taška'] },
      { word: 'Suvenýr', forbidden: ['Památka', 'Magnetka', 'Dovolená'] },
      { word: 'Táborák', forbidden: ['Oheň', 'Buřty', 'Kytara'] },
      { word: 'Horská chata', forbidden: ['Krkonoše', 'Sníh', 'Pivo'] }
    ]
  },
  kazdodenni: {
    label: 'Každodenní věci',
    icon: '💡',
    cards: [
      { word: 'Výtah', forbidden: ['Patro', 'Tlačítko', 'Nahoru'] },
      { word: 'Zrcadlo', forbidden: ['Odraz', 'Koupelna', 'Sklo'] },
      { word: 'Sluchátka', forbidden: ['Uši', 'Hudba', 'Zvuk'] },
      { word: 'Lednice', forbidden: ['Chlad', 'Jídlo', 'Kuchyně'] },
      { word: 'Nabíječka', forbidden: ['Mobil', 'Baterie', 'Kabel'] },
      { word: 'Deštník', forbidden: ['Déšť', 'Mokrý', 'Otevřít'] },
      { word: 'Budík', forbidden: ['Ráno', 'Zvonit', 'Vstávat'] },
      { word: 'Knihovna', forbidden: ['Knihy', 'Půjčit', 'Ticho'] },
      { word: 'Klíče', forbidden: ['Dveře', 'Odemknout', 'Zámek'] },
      { word: 'Postel', forbidden: ['Spát', 'Polštář', 'Peřina'] },
      { word: 'Pračka', forbidden: ['Prádlo', 'Mýdlo', 'Točit'] },
      { word: 'Koloběžka', forbidden: ['Dvě kola', 'Řídítka', 'Odrážet'] }
    ]
  }
};
