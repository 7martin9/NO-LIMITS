/* Český balíček karet pro hru Zakázaná slova (Tabu).
 * Každá karta má: { word: 'Cílový pojem', forbidden: ['slovo1', 'slovo2', 'slovo3', 'slovo4'] }
 */
window.TABU_PACKS = {
  hospoda: {
    label: 'Hospoda & párty',
    icon: '🍺',
    cards: [
      { word: 'Pivo', forbidden: ['Pěna', 'Půllitr', 'Chmel', 'Točené'] },
      { word: 'Panák', forbidden: ['Sklenička', 'Alkohol', 'Vypít', 'Rum'] },
      { word: 'Kocovina', forbidden: ['Ráno', 'Hlava', 'Voda', 'Opilý'] },
      { word: 'Výčep', forbidden: ['Pípa', 'Bar', 'Hospoda', 'Točit'] },
      { word: 'Číšník', forbidden: ['Obsluha', 'Účet', 'Objednávka', 'Spropitné'] },
      { word: 'Karaoke', forbidden: ['Zpívat', 'Mikrofon', 'Písnička', 'Text'] },
      { word: 'Utopenec', forbidden: ['Špekáček', 'Cibule', 'Sklenice', 'Octový'] },
      { word: 'Hermelín', forbidden: ['Sýr', 'Nakládaný', 'Plíseň', 'Česnek'] },
      { word: 'Šipky', forbidden: ['Terč', 'Házet', 'Zeď', 'Body'] },
      { word: 'Kulečník', forbidden: ['Táglo', 'Koule', 'Stůl', 'Díra'] },
      { word: 'Zahrádka', forbidden: ['Venku', 'Léto', 'Slunečník', 'Stůl'] },
      { word: 'Afterparty', forbidden: ['Ráno', 'Dál', 'Domů', 'Klub'] },
      { word: 'Přípitek', forbidden: ['Na zdraví', 'Ťuknout', 'Sklenka', 'Proslov'] },
      { word: 'Vyhazovač', forbidden: ['Dveře', 'Klub', 'Svaly', 'Bezpečnost'] }
    ]
  },
  filmy: {
    label: 'Filmy & popkultura',
    icon: '🎬',
    cards: [
      { word: 'Kino', forbidden: ['Plátno', 'Popcorn', 'Sedačka', 'Film'] },
      { word: 'Popcorn', forbidden: ['Kukuřice', 'Slaný', 'Kino', 'Krabice'] },
      { word: 'Režisér', forbidden: ['Kamera', 'Natáčet', 'Akce', 'Šéf'] },
      { word: 'Trailer', forbidden: ['Ukázka', 'Upoutávka', 'Premiéra', 'Video'] },
      { word: 'Dabing', forbidden: ['Hlas', 'Překlad', 'Herec', 'Mluvit'] },
      { word: 'Záporák', forbidden: ['Zlý', 'Hrdina', 'Protivník', 'Padouch'] },
      { word: 'Oscar', forbidden: ['Soška', 'Cena', 'Zlatý', 'Hollywood'] },
      { word: 'Titanic', forbidden: ['Loď', 'Ledovec', 'Potopit', 'Jack'] },
      { word: 'Harry Potter', forbidden: ['Kouzla', 'Hůlka', 'Jizva', 'Bradavice'] },
      { word: 'Seriál', forbidden: ['Díl', 'Série', 'Netflix', 'Pokračování'] },
      { word: 'Komedie', forbidden: ['Smát se', 'Vtip', 'Zábava', 'Žánr'] },
      { word: 'Kaskadér', forbidden: ['Nebezpečný', 'Pád', 'Dublér', 'Skok'] }
    ]
  },
  jidlo: {
    label: 'Jídlo & pití',
    icon: '🍕',
    cards: [
      { word: 'Pizza', forbidden: ['Itálie', 'Sýr', 'Kruh', 'Rajče'] },
      { word: 'Svíčková', forbidden: ['Omáčka', 'Knedlík', 'Brusinky', 'Šlehačka'] },
      { word: 'Guláš', forbidden: ['Maso', 'Cibule', 'Paprika', 'Chleba'] },
      { word: 'Hamburger', forbidden: ['Houska', 'Maso', 'Fastfood', 'McDonald'] },
      { word: 'Palačinka', forbidden: ['Pánev', 'Marmeláda', 'Tenká', 'Sladká'] },
      { word: 'Káva', forbidden: ['Kofein', 'Ráno', 'Espresso', 'Hrnek'] },
      { word: 'Zmrzlina', forbidden: ['Studená', 'Kornout', 'Léto', 'Kopeček'] },
      { word: 'Řízek', forbidden: ['Strouhanka', 'Smažit', 'Brambor', 'Maso'] },
      { word: 'Sushi', forbidden: ['Japonsko', 'Rýže', 'Ryba', 'Hůlky'] },
      { word: 'Čokoláda', forbidden: ['Kakao', 'Sladká', 'Tabulka', 'Mléčná'] },
      { word: 'Snídaně', forbidden: ['Ráno', 'Jíst', 'Vejce', 'Káva'] },
      { word: 'Polévka', forbidden: ['Lžíce', 'Talíř', 'Vývar', 'Teplá'] }
    ]
  },
  mista: {
    label: 'Místa & věci',
    icon: '🧭',
    cards: [
      { word: 'Letiště', forbidden: ['Letadlo', 'Kufr', 'Terminál', 'Odlet'] },
      { word: 'Pláž', forbidden: ['Písek', 'Moře', 'Slunce', 'Ručník'] },
      { word: 'Výtah', forbidden: ['Patro', 'Tlačítko', 'Nahoru', 'Dole'] },
      { word: 'Mobil', forbidden: ['Displej', 'Volat', 'Aplikace', 'Nabíječka'] },
      { word: 'Sluchátka', forbidden: ['Uši', 'Hudba', 'Zvuk', 'Bluetooth'] },
      { word: 'Stan', forbidden: ['Kemp', 'Spacák', 'Příroda', 'Kolík'] },
      { word: 'Lednice', forbidden: ['Chlad', 'Jídlo', 'Kuchyně', 'Dveře'] },
      { word: 'Postel', forbidden: ['Spát', 'Peřina', 'Polštář', 'Matrace'] },
      { word: 'Zrcadlo', forbidden: ['Odraz', 'Koupelna', 'Sklo', 'Vidět'] },
      { word: 'Fotka', forbidden: ['Fotoaparát', 'Obrázek', 'Památka', 'Selfie'] },
      { word: 'Auto', forbidden: ['Volant', 'Kola', 'Řídit', 'Benzín'] },
      { word: 'Bazén', forbidden: ['Voda', 'Plavat', 'Chlor', 'Plavky'] }
    ]
  }
};
