// Every word a person can see or hear, in both languages side by side.
//
// A text with a number in it has a form for one and a form for the rest, chosen by `n`.
// French counts 0 as one ("0 joueur"), English does not ("0 players").
// \u00a0 is the non-breaking space that French puts before a colon.

export const LANGUAGES = { fr: 'Français', en: 'English' };
export const LOCALES = { fr: 'fr-CA', en: 'en-CA' };

export const TEXT = {
  // Shared
  doubles: { en: 'Doubles', fr: 'Double' },
  singles: { en: 'Singles', fr: 'Simple' },
  courts: { en: 'Courts', fr: 'Terrains' },
  players: { en: 'Players', fr: 'Joueurs' },
  playerNumber: { en: 'Player {number}', fr: 'Joueur {number}' },
  roundNumber: { en: 'Round {round}', fr: 'Ronde {round}' },
  courtNumber: { en: 'Court {court}', fr: 'Terrain {court}' },
  playerCount: { en: { one: '{n} player', other: '{n} players' }, fr: { one: '{n} joueur', other: '{n} joueurs' } },
  roundCount: { en: { one: '{n} round', other: '{n} rounds' }, fr: { one: '{n} ronde', other: '{n} rondes' } },
  nameCount: { en: { one: '{n} name', other: '{n} names' }, fr: { one: '{n} nom', other: '{n} noms' } },
  gameCount: { en: { one: '{n} game', other: '{n} games' }, fr: { one: '{n} partie', other: '{n} parties' } },
  pairCount: { en: { one: '{n} fixed pair', other: '{n} fixed pairs' }, fr: { one: '{n} duo fixe', other: '{n} duos fixes' } },
  with: { en: 'with {name}', fr: 'avec {name}' },
  against: { en: 'against {name}', fr: 'contre {name}' },
  two: { en: '{a} and {b}', fr: '{a} et {b}' },
  back: { en: 'Back', fr: 'Retour' },
  done: { en: 'Done', fr: 'Terminé' },
  cancel: { en: 'Cancel', fr: 'Annuler' },
  undo: { en: 'Undo', fr: 'Défaire' },
  add: { en: 'Add', fr: 'Ajouter' },
  organise: { en: 'Organise', fr: 'Organiser' },
  newSession: { en: 'New session', fr: 'Nouvelle séance' },
  pastSessions: { en: 'Past sessions', fr: 'Séances passées' },
  justToday: { en: 'Just today', fr: "Aujourd'hui seulement" },
  keepInGroup: { en: 'Keep in group', fr: 'Garder dans le groupe' },
  whoIsHere: { en: 'Who is here', fr: 'Qui est là' },

  // The page itself
  notSaving: { en: 'This browser is not saving. Keep this tab open.', fr: "Ce navigateur n'enregistre rien. Gardez cet onglet ouvert." },
  fileLabel: { en: 'File with names', fr: 'Fichier de noms' },
  description: { en: 'Fair pickleball pairings for a group, in seconds.', fr: 'Des équipes de pickleball équitables pour un groupe, en quelques secondes.' },

  // Setup
  gameType: { en: 'Game type', fr: 'Type de jeu' },
  fewerCourts: { en: 'Fewer courts', fr: 'Moins de terrains' },
  moreCourts: { en: 'More courts', fr: 'Plus de terrains' },
  fewerPlayers: { en: 'Fewer players', fr: 'Moins de joueurs' },
  morePlayers: { en: 'More players', fr: 'Plus de joueurs' },
  needMore: { en: { one: '{n} more player needed', other: '{n} more players needed' }, fr: { one: 'Il faut {n} joueur de plus', other: 'Il faut {n} joueurs de plus' } },
  allPlay: { en: 'All {n} play', fr: 'Les {n} jouent' },
  allPlayEach: { en: 'All {n} play each round', fr: 'Les {n} jouent à chaque ronde' },
  somePlay: { en: { one: '{playing} play, {n} rests', other: '{playing} play, {n} rest' }, fr: '{playing} jouent, {n} au repos' },
  somePlayEach: { en: { one: '{playing} play, {n} rests each round', other: '{playing} play, {n} rest each round' }, fr: '{playing} jouent, {n} au repos à chaque ronde' },
  courtsFilled: { en: 'Enough players for {n} of {courts} courts.', fr: { one: 'Assez de joueurs pour {n} terrain sur {courts}.', other: 'Assez de joueurs pour {n} terrains sur {courts}.' } },
  startRound: { en: 'Start round 1', fr: 'Commencer la ronde 1' },
  backToRound: { en: 'Back to round {round}', fr: 'Retour à la ronde {round}' },
  samePeople: { en: 'Same people most weeks?', fr: 'Souvent les mêmes personnes?' },
  saveOnce: { en: 'Save their names once. Each week, untick who is missing.', fr: 'Enregistrez leurs noms une seule fois. Chaque semaine, décochez les absents.' },
  pasteList: { en: 'Paste a list', fr: 'Coller une liste' },
  chooseFile: { en: 'Choose a file', fr: 'Choisir un fichier' },
  typeNames: { en: 'Type names', fr: 'Taper les noms' },
  here: { en: '{shown} here', fr: { one: '{shown} présent', other: '{shown} présents' } },
  missing: { en: '{n} missing. {sums}', fr: { one: '{n} absent. {sums}', other: '{n} absents. {sums}' } },
  tickAll: { en: 'Tick all', fr: 'Tout cocher' },
  untickAll: { en: 'Untick all', fr: 'Tout décocher' },
  addPlayer: { en: 'Add player', fr: 'Ajouter un joueur' },
  today: { en: 'today', fr: "aujourd'hui" },

  // Past sessions
  deleteAll: { en: 'Delete all sessions and names', fr: 'Supprimer toutes les séances et tous les noms' },
  noSessions: { en: 'Sessions you start will be listed here.', fr: "Les séances commencées s'afficheront ici." },
  confirmDeleteAll: { en: 'Delete all sessions and saved names? This cannot be undone.', fr: 'Supprimer toutes les séances et tous les noms enregistrés? Cette action est irréversible.' },

  // The board
  rest: { en: 'Rest', fr: 'Repos' },
  next: { en: 'Next', fr: 'À venir' },
  sayWith: { en: '{name}, court {court}, with {other}', fr: '{name}, terrain {court}, avec {other}' },
  sayAgainst: { en: '{name}, court {court}, against {other}', fr: '{name}, terrain {court}, contre {other}' },
  sayResting: { en: '{name}, resting this round', fr: '{name}, au repos cette ronde' },
  sayNext: { en: '{name}, playing from the next round', fr: '{name}, joue dès la prochaine ronde' },
  finished: { en: 'Finished', fr: 'Terminée' },
  rounds: { en: 'Rounds', fr: 'Rondes' },
  previousRound: { en: 'Previous round', fr: 'Ronde précédente' },
  nextRound: { en: 'Next round', fr: 'Ronde suivante' },
  newRound: { en: 'New round', fr: 'Nouvelle ronde' },
  goToRound: { en: 'Go to round {round}', fr: 'Aller à la ronde {round}' },
  byCourt: { en: 'By court', fr: 'Par terrain' },
  byName: { en: 'By name', fr: 'Par nom' },
  playersNeeded: { en: '{n} players needed for a new round', fr: 'Il faut {n} joueurs pour une nouvelle ronde' },
  swapFirst: { en: 'Tap the first player to swap', fr: 'Touchez le premier joueur à échanger' },
  swapWith: { en: 'Tap who swaps with {name}', fr: 'Touchez la personne à échanger avec {name}' },
  undoRound: { en: 'Undo round {round}', fr: 'Défaire la ronde {round}' },
  undoReshuffle: { en: 'Undo reshuffle', fr: 'Défaire le mélange' },
  undoSwap: { en: 'Undo swap', fr: "Défaire l'échange" },

  // One player's sign
  signCourt: { en: '{name}, court {court}', fr: '{name}, terrain {court}' },
  signRest: { en: '{name}, rest', fr: '{name}, repos' },
  signNext: { en: '{name}, next round', fr: '{name}, prochaine ronde' },
  court: { en: 'Court', fr: 'Terrain' },
  comingRound: { en: 'Next round', fr: 'Prochaine ronde' },
  withLabel: { en: 'with', fr: 'avec' },
  againstLabel: { en: 'against', fr: 'contre' },
  alsoResting: { en: 'also resting', fr: 'aussi au repos' },
  youJoin: { en: 'You join when the next round starts.', fr: 'Vous jouez dès la prochaine ronde.' },
  allCourts: { en: 'All courts', fr: 'Tous les terrains' },
  allNames: { en: 'All names', fr: 'Tous les noms' },
  swap: { en: 'Swap', fr: 'Échanger' },

  // Organise
  yourGroup: { en: 'Your group', fr: 'Votre groupe' },
  editGroup: { en: 'Edit group', fr: 'Modifier le groupe' },
  importNames: { en: 'Import names', fr: 'Importer des noms' },
  backUp: { en: 'Move or back up', fr: 'Transférer ou sauvegarder' },
  copyList: { en: 'Copy the list', fr: 'Copier la liste' },
  saveFile: { en: 'Save as a file', fr: 'Enregistrer en fichier' },
  staysHere: { en: 'Names stay on this device. Keep a copy in case the browser clears them.', fr: 'Les noms restent sur cet appareil. Gardez une copie au cas où le navigateur les effacerait.' },
  display: { en: 'Display', fr: 'Affichage' },
  language: { en: 'Language', fr: 'Langue' },
  textSize: { en: 'Text size', fr: 'Taille du texte' },
  textNormal: { en: 'Normal', fr: 'Normal' },
  textLarge: { en: 'Large', fr: 'Grand' },
  textXl: { en: 'Extra large', fr: 'Très grand' },
  sessions: { en: 'Sessions', fr: 'Séances' },
  hereCount: { en: '{n} here', fr: { one: '{n} présent', other: '{n} présents' } },
  awayCount: { en: '{n} away', fr: { one: '{n} absent', other: '{n} absents' } },
  changesLater: { en: 'Players and courts change from the next round.', fr: 'Les joueurs et les terrains changent à la prochaine ronde.' },
  changesNow: { en: 'Players and courts change from the next round. To use them now, reshuffle.', fr: 'Les joueurs et les terrains changent à la prochaine ronde. Pour les appliquer maintenant, touchez Mélanger.' },
  swapTwo: { en: 'Swap two players', fr: 'Échanger deux joueurs' },
  reshuffle: { en: 'Reshuffle', fr: 'Mélanger' },
  readAloud: { en: 'Read aloud', fr: 'Lire à voix haute' },
  screenOn: { en: 'Keep the screen on', fr: "Garder l'écran allumé" },
  autoRead: { en: 'Read new rounds aloud', fr: 'Lire les nouvelles rondes à voix haute' },

  // Names: add, import, edit
  name: { en: 'Name', fr: 'Nom' },
  keepHint: { en: 'Keep them in the group if they will be back.', fr: 'Gardez la personne dans le groupe si elle doit revenir.' },
  saveYourGroup: { en: 'Save your group', fr: 'Enregistrer votre groupe' },
  orPaste: { en: 'Or paste names, one per line.', fr: 'Ou collez les noms, un par ligne.' },
  addToGroup: { en: 'Add to group', fr: 'Ajouter au groupe' },
  saveGroup: { en: 'Save group', fr: 'Enregistrer le groupe' },
  replaceGroup: { en: 'Replace group', fr: 'Remplacer le groupe' },
  fileHint: { en: 'A text or CSV file works. In a table, the first column is used.', fr: 'Un fichier texte ou CSV convient. Dans un tableau, la première colonne est utilisée.' },
  found: { en: { one: '{n} name.', other: '{n} names.' }, fr: { one: '{n} nom.', other: '{n} noms.' } },
  foundKnown: { en: '{n} repeated or already in the group.', fr: '{n} en double ou déjà dans le groupe.' },
  noNames: { en: 'No names found in that file. It should have one name per line.', fr: 'Aucun nom trouvé dans ce fichier. Il doit contenir un nom par ligne.' },
  fixedPairs: { en: 'Fixed pairs', fr: 'Duos fixes' },
  fixedPairsCount: { en: 'Fixed pairs ({n})', fr: { one: 'Duo fixe ({n})', other: 'Duos fixes ({n})' } },
  pairsToday: { en: 'These two always play on the same team.', fr: 'Ces deux personnes jouent toujours dans la même équipe.' },
  pairsWeekly: { en: 'These two always play on the same team, every week.', fr: 'Ces deux personnes jouent toujours dans la même équipe, chaque semaine.' },
  separate: { en: 'Separate {a} and {b}', fr: 'Séparer {a} et {b}' },
  firstPlayer: { en: 'First player', fr: 'Premier joueur' },
  secondPlayer: { en: 'Second player', fr: 'Deuxième joueur' },
  player: { en: 'Player', fr: 'Joueur' },
  partner: { en: 'Partner', fr: 'Partenaire' },
  pair: { en: 'Pair', fr: 'Jumeler' },
  sameName: { en: 'Two players are called {name}.', fr: "Deux joueurs s'appellent {name}." },
  sameNameHint: { en: 'Add an initial so they can tell which is theirs.', fr: 'Ajoutez une initiale pour que chacun se reconnaisse.' },
  addName: { en: 'Add a name', fr: 'Ajouter un nom' },
  newName: { en: 'New name', fr: 'Nouveau nom' },
  savedForNext: { en: 'Everyone you add is saved for next time.', fr: 'Les personnes ajoutées sont enregistrées pour la prochaine fois.' },
  nameFor: { en: 'Name for {name}', fr: 'Nom pour {name}' },
  remove: { en: 'Remove {name}', fr: 'Retirer {name}' },
  deleteGroup: { en: 'Delete this group', fr: 'Supprimer ce groupe' },
  confirmDeleteGroup: { en: 'Delete the saved group? Past sessions are kept. This cannot be undone.', fr: 'Supprimer le groupe enregistré? Les séances passées sont conservées. Cette action est irréversible.' },

  // Who is here, during a session
  lateArrival: { en: 'Late arrival', fr: 'Retardataire' },
  newPlayerName: { en: 'New player name', fr: 'Nom du nouveau joueur' },
  keepNames: { en: 'Save these names as your group', fr: 'Enregistrer ces noms comme groupe' },
  keepNamesHint: { en: 'Next time, just untick who is missing.', fr: 'La prochaine fois, décochez simplement les absents.' },
  tickHint: { en: 'Tick anyone who turns up late. Untick anyone who leaves. Changes start next round.', fr: "Cochez les retardataires. Décochez les personnes qui partent. Les changements s'appliquent à la prochaine ronde." },
  isHere: { en: '{name} is here', fr: '{name} est là' },

  // Results, errors and announcements
  added: { en: '{n} added', fr: { one: '{n} nom ajouté', other: '{n} noms ajoutés' } },
  addedKnown: { en: '{n} added, {known} already there', fr: { one: '{n} nom ajouté, {known} déjà là', other: '{n} noms ajoutés, {known} déjà là' } },
  noRoom: { en: '{result}. No room for {over} more', fr: '{result}. Pas de place pour {over} de plus' },
  groupReplaced: { en: 'Group replaced', fr: 'Groupe remplacé' },
  removed: { en: '{name} removed', fr: 'Nom retiré\u00a0: {name}' },
  undone: { en: 'Undone', fr: 'Changement défait' },
  groupSaved: { en: 'Group saved', fr: 'Groupe enregistré' },
  copied: { en: { one: 'Copied {n} name. Paste them into a message or note.', other: 'Copied {n} names. Paste them into a message or note.' }, fr: { one: '{n} nom copié. Collez-le dans un message ou une note.', other: '{n} noms copiés. Collez-les dans un message ou une note.' } },
  copyBlocked: { en: 'Copying was blocked. Save as a file instead.', fr: 'La copie a été bloquée. Enregistrez plutôt un fichier.' },
  fileName: { en: 'picklematcher-group.txt', fr: 'picklematcher-groupe.txt' },
  fileSaved: { en: 'Saved as {file}. Import it on another phone.', fr: 'Fichier enregistré\u00a0: {file}. Importez-le sur un autre téléphone.' },
  fillIn: { en: 'Please fill out this field.', fr: 'Remplissez ce champ.' },
  chooseOne: { en: 'Please select an item in the list.', fr: 'Choisissez un nom dans la liste.' },
  typeFirst: { en: 'Type a name first.', fr: "Tapez d'abord un nom." },
  alreadyHere: { en: '{name} is already here. Add an initial to tell them apart.', fr: '{name} est déjà là. Ajoutez une initiale pour éviter la confusion.' },
  listFull: { en: 'The list is full at {max} players.', fr: 'La liste est pleine\u00a0: {max} joueurs au maximum.' },
  listFullNotice: { en: 'The list is full at {max} players', fr: 'La liste est pleine\u00a0: {max} joueurs au maximum' },
  alreadyInGroup: { en: '{name} is already in the group', fr: '{name} est déjà dans le groupe' },
  personAdded: { en: '{name} added', fr: 'Nom ajouté\u00a0: {name}' },
  roundReady: { en: 'Round {round} is ready', fr: 'La ronde {round} est prête' },
  reshuffled: { en: 'Round reshuffled', fr: 'Ronde mélangée' },
  swapped: { en: 'Swapped {a} and {b}', fr: 'Échange fait entre {a} et {b}' },
  cannotSwap: { en: 'They join next round, so they cannot be swapped yet', fr: "Cette personne joue dès la prochaine ronde. Impossible de l'échanger pour l'instant" },

  // Read aloud
  spokenDoubles: { en: 'Court {court}. {a} and {b}, versus {c} and {d}.', fr: 'Terrain {court}. {a} et {b}, contre {c} et {d}.' },
  spokenSingles: { en: 'Court {court}. {a}, versus {b}.', fr: 'Terrain {court}. {a}, contre {b}.' },
  spokenResting: { en: 'Resting: {names}.', fr: 'Au repos\u00a0: {names}.' },
};

/** The device's language until the person chooses one. */
export const detect = (language = '') => (/^fr(?![a-z])/i.test(language) ? 'fr' : 'en');

const plurals = { fr: new Intl.PluralRules('fr-CA'), en: new Intl.PluralRules('en-CA') };
let lang = 'en';
export const setLang = (next) => { lang = next in LANGUAGES ? next : 'en'; };
export const getLang = () => lang;
export const locale = () => LOCALES[lang];

/** One text in the current language. Values go in as they are: escape names before using this in HTML. */
export const t = (key, values) => translate(lang, key, values);
export function translate(language, key, values = {}) {
  const entry = TEXT[key][language];
  const text = typeof entry === 'string' ? entry : entry[plurals[language].select(values.n)] ?? entry.other;
  return text.replace(/\{(\w+)\}/g, (_, k) => values[k]);
}

/** The best voice on this device for French: Quebec first, then France, then any other. English keeps the browser's own. */
export function frenchVoice(voices) {
  const tag = (v) => v.lang.replace('_', '-').toLowerCase();
  return voices.find((v) => tag(v) === 'fr-ca') ?? voices.find((v) => tag(v) === 'fr-fr') ?? voices.find((v) => tag(v).startsWith('fr'));
}
