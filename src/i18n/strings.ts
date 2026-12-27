import type { DeckChoice } from "../game/deck";

// All user-facing text lives here (Spanish). Code stays in English.
export const strings = {
  appTitle: "Smart10",
  tagline: "10 respuestas por carta. ¿Cuántas te animás a acertar?",

  // Crash screen
  errorTitle: "Algo salió mal",
  errorBody: "La partida se interrumpió por un error inesperado.",
  errorBack: "Volver al inicio",

  // Setup
  setupMode: "Modo",
  modeSolo: "Solitario",
  modeMulti: "Multijugador",
  setupSoloName: "Tu nombre",
  setupPlayers: "Jugadores",
  setupPlayerPlaceholder: (n: number) => `Jugador ${n}`,
  setupAddPlayer: "Agregar jugador",
  setupRemovePlayer: "Quitar",
  setupTargetScore: "Puntaje para ganar",
  setupDataset: "Temática",
  datasetOriginal: "Original",
  datasetArgentina: "Argentina",
  datasetAll: "Todas",
  setupBlitz: "Modo Blitz",
  blitzActive: "Activo (15s)",
  blitzInactive: "Inactivo",
  setupStart: "Empezar",
  setupMinPlayers: "Se necesitan al menos 2 jugadores.",

  // Landing
  resumeGame: "Continuar partida",
  resumeSummary: (scores: string, card: number) => `${scores} · carta ${card}`,
  replaceSavedConfirm: "Tenés una partida sin terminar. ¿Empezar otra y perderla?",
  replaceSavedYes: "Empezar otra",
  back: "Atrás",
  cancel: "Cancelar",

  // How to play
  howToTitle: "Cómo se juega",
  howToNext: "Siguiente",
  howToDone: "¡A jugar!",
  howToSkip: "Saltear",
  howToSteps: [
    {
      icon: "👆",
      title: "Elegí una respuesta",
      body: "Cada carta tiene una pregunta y 10 respuestas. En tu turno, tocá una y mirá si acertaste.",
    },
    {
      icon: "🖐️",
      title: "Seguí o plantate",
      body: "Cada acierto suma 1 punto, pero si fallás perdés todo lo de esa carta. Plantate a tiempo y te lo guardás.",
    },
    {
      icon: "🏆",
      title: "Llegá al puntaje",
      body: "La carta termina cuando nadie sigue jugando o no quedan respuestas. Gana quien llega primero al puntaje; si hay empate, va otra carta.",
    },
  ],

  // In-game menu
  menu: "Menú",
  menuResume: "Seguir jugando",
  soundOn: "🔊 Sonido activado",
  soundOff: "🔇 Sonido apagado",
  restart: "Empezar de nuevo",
  restartConfirm: "¿Empezar de nuevo? Se pierden los puntos de esta partida.",
  restartYes: "Sí, de nuevo",
  quit: "Salir",
  quitSaved: "La partida queda guardada para seguir después.",
  quitYes: "Sí, salir",
  onlineQuitWarning: "Si salís, no vas a poder volver a esta partida. Los demás siguen sin vos.",

  // Game
  turnOf: (name: string) => `Turno de ${name}`,
  cardNumber: (n: number) => `Carta ${n}`,
  thisRound: "esta ronda",
  pass: "¡Me planto!",
  passNoPointsConfirm: "¿Plantarte sin sumar puntos esta ronda?",
  passConfirmYes: "Sí, me planto",
  passConfirmNo: "Seguir jugando",
  scoreboard: "Tabla",
  points: "pts",
  correctSo: "¡Correcto!",
  wrongSo: "¡Fallaste!",
  timeUp: "¡Se acabó el tiempo!",

  // Self-judged (answer) cards
  judgePrompt: "¿La acertó?",
  judgeAnswerWas: "La respuesta era:",
  judgeCorrect: "Sí, ¡acertó!",
  judgeWrong: "No, falló",
  judgeSwipeRight: "Acertó",
  judgeSwipeLeft: "Falló",

  // Closed-label (choice) cards
  choiceSubjectWas: "Te tocó:",
  choicePrompt: "¿A cuál pertenece?",

  // Round status labels
  statusActive: "Jugando",
  statusPassed: "Se plantó",
  statusFailed: "Falló",

  // Turn transition
  turnNext: "Ahora juega:",

  // Round end
  roundEndTitle: "Fin de la ronda",
  roundEndAnswers: "Las respuestas",
  nextCard: "Siguiente carta",
  seeWinner: "Ver ganador",
  seeResult: "Ver resultado",
  tiebreak: "¡Desempate!",
  tiebreakNotice: (names: string) => `${names} empatan en la punta. ¡Va otra carta!`,

  // Results
  winnerTitle: (name: string) => `¡Ganó ${name}!`,
  soloResultEyebrow: "Modo solitario",
  soloResultTitle: "¡Lo lograste!",
  finalStandings: "Posiciones finales",
  playAgainSame: "Jugar de nuevo",
  playAgainNew: "Nuevos jugadores",

  // Results — stats & awards
  statsLine: (correct: number, misses: number, streak: number) =>
    `${correct}✓ ${misses}✗ · racha ${streak}`,
  awardStreak: "Racha de fuego",
  awardDaring: "Se la jugó",
  awardPlanted: "Rey de plantarse",
  soloStatsCorrect: "Aciertos",
  soloStatsWrong: "Errores",
  soloStatsBestStreak: "Mejor racha",
  soloStatsBestRound: "Mejor ronda",

  // Online Multiplayer
  modeOnline: "En línea",
  onlineCreateRoom: "Crear sala",
  onlineJoinRoom: "Unirme con código",
  onlineRoomCode: "Código de sala",
  onlineLobbyTitle: "Sala de espera",
  onlinePlayersCount: (n: number) => `Jugadores (${n}/8)`,
  onlineWaitingHost: "Esperando que el anfitrión empiece...",
  onlineStartGame: "Empezar partida",
  onlineHostDisconnected: "El anfitrión se desconectó",
  onlinePlayerDisconnected: "Desconectado",
  onlineSkipTurn: "Saltear turno",
  onlineLeaveRoom: "Salir de la sala",
  onlineInvalidCode: "Código de sala inexistente o cerrado.",
  onlineRoomFull: "La sala está llena (máximo 8 jugadores).",
  onlineCopiedCode: "¡Código copiado!",
  onlineSeedDb: "Inicializar cartas (Dev)",
  onlineSeeding: "Inicializando...",
  onlineSeedSuccess: "¡Cartas cargadas con éxito!",
  onlineSeedError: "Error al cargar cartas",
  onlineYourTurn: "¡Tu turno!",
  onlineWaitingTurnOf: (name: string) => `Esperando el turno de ${name}`,
  onlineWaitingHostNext: "Esperando que el anfitrión pase a la siguiente carta...",
  votePrompt: "¿Qué tal la carta?",
  onlineLikes: "Me gusta",
  onlineDislikes: "No me gusta",
};

// Deck picker labels, keyed by DeckChoice so a newly registered dataset fails
// the typecheck until it gets a label. Used by both the setup screen and the
// online lobby — keep this the single source.
export const DECK_LABELS: Record<DeckChoice, string> = {
  original: strings.datasetOriginal,
  argentina: strings.datasetArgentina,
  all: strings.datasetAll,
};

// The deck picker's options, in registry order. Derived once rather than
// rebuilt per render by each screen that shows the picker.
export const DECK_CHOICES = Object.keys(DECK_LABELS) as DeckChoice[];
