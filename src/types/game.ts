// ===== Контент (public/questions.yml) =====

/** Тип ячейки на доске */
export type QuestionKind = "question" | "modifier" | "cat";
/** Тип раунда: обычный или финальный аукцион */
export type RoundType = "regular" | "auction";

export interface QuestionContent {
  kind: QuestionKind;
  /** Цена ячейки: у вопроса — номинал, у модификатора/кота — только для доски */
  price: number;
  /** Текст вопроса (question | cat; у modifier — пустой) */
  question: string;
  /** Правильный ответ (question | cat; у modifier — пустой) */
  answer: string;
  /** Описание события (modifier) */
  description: string;
  /** Бонус модификатора, может быть отрицательным (modifier; иначе null) */
  bonus: number | null;
}

export interface ThemeContent {
  name: string;
  questions: QuestionContent[];
}

export interface RoundContent {
  name: string;
  type: RoundType;
  /** Только для regular */
  themes: ThemeContent[];
  /** Только для auction */
  question: string;
  /** Только для auction */
  answer: string;
}

export interface GameContent {
  rounds: RoundContent[];
}

// ===== Игровое состояние =====

export type Phase =
  | "lobby"
  | "round"
  | "question"
  | "reveal"
  | "auctionBet"
  | "auctionAnswer"
  | "auctionResults"
  | "final";

export type QuestionStage =
  | "buzz" // вопрос/модификатор/кот: ждём нажатия
  | "transfer" // кот: выбор команды-получателя
  | "bet" // кот: выбор ставки (мин/макс раунда)
  | "judging" // вопрос/кот: судим ответ
  | "answered"; // ответ/событие показано (фаза reveal)

export interface Team {
  id: string;
  name: string;
  score: number;
  online: boolean;
}

export interface CellRef {
  round: number;
  theme: number;
  question: number;
}

export interface CurrentQuestion {
  cell: CellRef;
  kind: QuestionKind;
  themeName: string;
  /** Цена ячейки (отображение) */
  price: number;
  /** Текст вопроса — виден только хост-экрану */
  question: string;
  /** Правильный ответ — виден только хост-экрану */
  answer: string;
  /** Описание модификатора — виден только хост-экрану */
  description: string;
  /** Бонус модификатора — виден только хост-экрану */
  bonus: number | null;
  stage: QuestionStage;
  /** question: отвечающая; modifier: получатель; cat: поймавшая команда */
  buzzWinnerId: string | null;
  /** cat: команда, выбранная для ответа */
  answeringTeamId: string | null;
  /** cat: выбранная ставка */
  bet: number | null;
  lockedTeamIds: string[];
}

export interface AuctionState {
  /** Ставки команд (teamId → сумма); скрыты до фазы результатов */
  bets: Record<string, number>;
  /** Ответы команд (teamId → текст); скрыты до фазы результатов */
  answers: Record<string, string>;
  /** Отмеченные ведущим правильные ответы (после раскрытия) */
  correctTeamIds: string[];
  /** Сколько карт итогов раскрыто */
  revealIndex: number;
}

export interface GameState {
  phase: Phase;
  teams: Team[];
  currentRound: number;
  usedCells: string[];
  current: CurrentQuestion | null;
  lastDelta: { teamId: string; delta: number } | null;
  auction: AuctionState | null;
}

// ===== Отображения по ролям =====

export interface BoardTheme {
  name: string;
  prices: number[];
}

export interface BoardRound {
  name: string;
  type: RoundType;
  themes: BoardTheme[];
  /** Только auction */
  question: string;
  /** Только auction */
  answer: string;
}

export interface BoardData {
  rounds: BoardRound[];
}

/** Состояние для экрана ведущего: полные данные + доска */
export interface HostState extends GameState {
  board: BoardData;
  /** Токен сессии — нужен для ссылки пультов */
  token: string;
  /** LAN-адрес сервера (для QR-кода) */
  lanIp: string | null;
}

export interface ControllerTeam {
  id: string;
  name: string;
  score: number;
  online: boolean;
}

export interface ControllerCurrent {
  kind: QuestionKind;
  stage: QuestionStage;
  buzzWinnerId: string | null;
  answeringTeamId: string | null;
  bet: number | null;
  themeName: string;
  price: number;
  lockedTeamIds: string[];
}

export interface ControllerAuction {
  stage: "bet" | "answer" | "results";
  /** Текст вопроса — только на фазах answer/results */
  question: string | null;
  /** Ставка этой команды (если подтверждена) */
  myBet: number | null;
  /** Ответ этой команды (если отправлен) */
  myAnswer: string | null;
  /** Готовность команд */
  statuses: Array<{ teamId: string; placed: boolean }>;
  /** Итоги — только на фазе results, порядок раскрытия уже учтён */
  results: Array<{
    teamId: string;
    name: string;
    bet: number;
    answer: string;
    revealed: boolean;
  }> | null;
}

/** Состояние для пульта: без текстов вопросов/ответов (кроме аукциона) */
export interface ControllerState {
  phase: Phase;
  teams: ControllerTeam[];
  current: ControllerCurrent | null;
  auction: ControllerAuction | null;
}

// ===== Протокол WebSocket =====

export type HostAction =
  | { type: "start" }
  | { type: "openCell"; cell: CellRef }
  | { type: "judge"; correct: boolean }
  | { type: "skip" }
  | { type: "backToBoard" }
  | { type: "nextRound" }
  | { type: "removeTeam"; teamId: string }
  | { type: "reset" }
  // v2:
  | { type: "selectAnsweringTeam"; teamId: string }
  | { type: "selectCatBet"; option: "min" | "max" }
  | { type: "closeCell" }
  | { type: "revealNext" }
  | { type: "forceAuctionPhase" }
  | { type: "finishAuction"; correctTeamIds: string[] };

export type ClientMessage =
  | { type: "hello"; role: "host" }
  | { type: "hello"; role: "controller"; token: string }
  | { type: "join"; teamName: string }
  | { type: "buzz" }
  | { type: "placeBet"; amount: number }
  | { type: "submitAnswer"; text: string }
  | { type: "action"; action: HostAction };

export type ServerMessage =
  | { type: "welcome"; state: HostState | ControllerState }
  | { type: "state"; state: HostState | ControllerState }
  | { type: "joined"; teamId: string; teamName: string }
  | {
      type: "error";
      message: string;
      /** Фатальная ошибка — переподключаться бессмысленно */
      fatal?: boolean;
    };
