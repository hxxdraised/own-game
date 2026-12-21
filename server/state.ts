import crypto from "node:crypto";
import type {
  AuctionState,
  BoardData,
  CellRef,
  ControllerAuction,
  ControllerState,
  GameContent,
  GameState,
  HostState,
  Phase,
  Team,
} from "../src/types/game";

export const MAX_TEAMS = 6;
export const MIN_TEAMS = 2;
export const MAX_TEAM_NAME_LENGTH = 30;
export const MAX_AUCTION_ANSWER_LENGTH = 200;

export type Result = { ok: true } | { ok: false; error: string };
export type JoinResult =
  { ok: true; team: Team } | { ok: false; error: string };

export const cellKey = (cell: CellRef): string =>
  `${cell.round}-${cell.theme}-${cell.question}`;

function buildBoard(content: GameContent): BoardData {
  return {
    rounds: content.rounds.map((round) => ({
      name: round.name,
      type: round.type,
      themes: round.themes.map((theme) => ({
        name: theme.name,
        prices: theme.questions.map((question) => question.price),
      })),
      question: round.question,
      answer: round.answer,
    })),
  };
}

function freshAuction(): AuctionState {
  return { bets: {}, answers: {}, correctTeamIds: [], revealIndex: 0 };
}

/**
 * Игровая сессия — единственный источник истины.
 * Команды, счёт, фаза игры, базз, аукцион и отыгранные ячейки живут здесь.
 */
export class GameSession {
  /** Контент игры; обновляется после сохранения из редактора */
  content: GameContent;
  private board: BoardData;
  readonly token: string;
  readonly lanIp: string | null;

  private state: GameState;

  constructor(content: GameContent, lanIp: string | null) {
    this.content = content;
    this.lanIp = lanIp;
    this.token = crypto.randomBytes(16).toString("hex");
    this.board = buildBoard(content);
    this.state = this.freshState();
  }

  get phase(): Phase {
    return this.state.phase;
  }

  /** Заменить контент (сохранение из редактора). Только до начала игры */
  reloadContent(content: GameContent): Result {
    if (this.state.phase !== "lobby") {
      return {
        ok: false,
        error: "Менять вопросы можно только до начала игры",
      };
    }
    this.content = content;
    this.board = buildBoard(content);
    return { ok: true };
  }

  private freshState(): GameState {
    return {
      phase: "lobby",
      teams: [],
      currentRound: 0,
      usedCells: [],
      current: null,
      lastDelta: null,
      auction: null,
    };
  }

  hostView(): HostState {
    return {
      ...this.state,
      board: this.board,
      token: this.token,
      lanIp: this.lanIp,
    };
  }

  controllerView(teamId: string | null): ControllerState {
    const auction = this.state.auction;
    let controllerAuction: ControllerAuction | null = null;
    if (auction) {
      const stage: ControllerAuction["stage"] =
        this.state.phase === "auctionBet"
          ? "bet"
          : this.state.phase === "auctionAnswer"
            ? "answer"
            : "results";
      const auctionRound = this.content.rounds[this.state.currentRound];
      const showQuestion =
        this.state.phase === "auctionAnswer" ||
        this.state.phase === "auctionResults";
      controllerAuction = {
        stage,
        question: showQuestion ? (auctionRound?.question ?? null) : null,
        myBet: teamId ? (auction.bets[teamId] ?? null) : null,
        myAnswer: teamId ? (auction.answers[teamId] ?? null) : null,
        statuses: this.state.teams.map((team) => ({
          teamId: team.id,
          placed:
            stage === "bet"
              ? team.id in auction.bets
              : stage === "answer"
                ? team.id in auction.answers
                : true,
        })),
        results:
          this.state.phase === "auctionResults"
            ? [...this.state.teams]
                .sort((a, b) => a.score - b.score)
                .map((team, index) => ({
                  teamId: team.id,
                  name: team.name,
                  bet: auction.bets[team.id] ?? 0,
                  answer: auction.answers[team.id] ?? "",
                  revealed: index < auction.revealIndex,
                }))
            : null,
      };
    }

    return {
      phase: this.state.phase,
      teams: this.state.teams.map((team) => ({
        id: team.id,
        name: team.name,
        score: team.score,
        online: team.online,
      })),
      current: this.state.current
        ? {
            kind: this.state.current.kind,
            stage: this.state.current.stage,
            buzzWinnerId: this.state.current.buzzWinnerId,
            answeringTeamId: this.state.current.answeringTeamId,
            bet: this.state.current.bet,
            themeName: this.state.current.themeName,
            price: this.state.current.price,
            lockedTeamIds: [...this.state.current.lockedTeamIds],
          }
        : null,
      auction: controllerAuction,
    };
  }

  // ---------- вспомогательные ----------

  private findTeam(teamId: string): Team | null {
    return this.state.teams.find((team) => team.id === teamId) ?? null;
  }

  private currentRoundPrices(): { min: number; max: number } | null {
    const round = this.board.rounds[this.state.currentRound];
    if (!round || round.type !== "regular") {
      return null;
    }
    const prices = round.themes.flatMap((theme) => theme.prices);
    if (prices.length === 0) {
      return null;
    }
    return { min: Math.min(...prices), max: Math.max(...prices) };
  }

  /** Закрыть текущий вопрос: показать ответ/событие, пометить ячейку отыгранной */
  private closeCurrent(): void {
    const current = this.state.current;
    if (!current) return;
    current.stage = "answered";
    this.state.usedCells.push(cellKey(current.cell));
    this.state.phase = "reveal";
  }

  /** Закрыть ячейку без показа (никто не нажал на модификатор/кота) */
  private discardCurrent(): void {
    const current = this.state.current;
    if (!current) return;
    this.state.usedCells.push(cellKey(current.cell));
    this.state.current = null;
    this.state.lastDelta = null;
    this.state.phase = "round";
  }

  // ---------- команды ----------

  joinTeam(rawName: string): JoinResult {
    const name = rawName.trim().replace(/\s+/g, " ");
    if (name.length === 0) {
      return { ok: false, error: "Введите название команды" };
    }
    if (name.length > MAX_TEAM_NAME_LENGTH) {
      return {
        ok: false,
        error: `Название не длиннее ${MAX_TEAM_NAME_LENGTH} символов`,
      };
    }

    // Существующее имя = переподключение пульта (в любой фазе)
    const existing = this.state.teams.find(
      (team) => team.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      return { ok: true, team: existing };
    }

    if (this.state.phase !== "lobby") {
      return {
        ok: false,
        error: "Игра уже идёт — можно вернуться только к существующей команде",
      };
    }
    if (this.state.teams.length >= MAX_TEAMS) {
      return { ok: false, error: `Максимум ${MAX_TEAMS} команд` };
    }

    const team: Team = {
      id: crypto.randomUUID(),
      name,
      score: 0,
      online: false,
    };
    this.state.teams.push(team);
    return { ok: true, team };
  }

  setOnline(teamId: string, online: boolean): void {
    const team = this.findTeam(teamId);
    if (team) {
      team.online = online;
    }
  }

  removeTeam(teamId: string): Result {
    if (this.state.phase !== "lobby") {
      return { ok: false, error: "Удалять команды можно только до старта" };
    }
    const index = this.state.teams.findIndex((team) => team.id === teamId);
    if (index === -1) {
      return { ok: false, error: "Команда не найдена" };
    }
    this.state.teams.splice(index, 1);
    return { ok: true };
  }

  // ---------- ход игры ----------

  start(): Result {
    if (this.state.phase !== "lobby") {
      return { ok: false, error: "Игра уже началась" };
    }
    if (this.state.teams.length < MIN_TEAMS) {
      return { ok: false, error: `Нужно минимум ${MIN_TEAMS} команды` };
    }
    this.state = {
      ...this.freshState(),
      phase: "round",
      teams: this.state.teams,
    };
    return { ok: true };
  }

  openCell(cell: CellRef): Result {
    if (this.state.phase !== "round") {
      return { ok: false, error: "Открывать вопрос можно только с доски" };
    }
    if (this.state.usedCells.includes(cellKey(cell))) {
      return { ok: false, error: "Вопрос уже отыгран" };
    }
    const round = this.content.rounds[cell.round];
    const theme = round?.themes[cell.theme];
    const question = theme?.questions[cell.question];
    if (!round || !theme || !question) {
      return { ok: false, error: "Вопрос не найден" };
    }

    this.state.current = {
      cell,
      kind: question.kind,
      themeName: theme.name,
      price: question.price,
      question: question.question,
      answer: question.answer,
      description: question.description,
      bonus: question.bonus,
      stage: "buzz",
      buzzWinnerId: null,
      answeringTeamId: null,
      bet: null,
      lockedTeamIds: [],
    };
    this.state.phase = "question";
    return { ok: true };
  }

  buzz(teamId: string): Result {
    const current = this.state.current;
    if (this.state.phase !== "question" || !current) {
      return { ok: false, error: "Сейчас нельзя отвечать" };
    }
    if (current.stage !== "buzz") {
      return { ok: false, error: "Кто-то уже нажал первым" };
    }
    const team = this.findTeam(teamId);
    if (!team) {
      return { ok: false, error: "Команда не найдена" };
    }
    if (!team.online) {
      return { ok: false, error: "Команда не в сети" };
    }

    // Атомарно: первый вызов фиксирует победителя базза
    switch (current.kind) {
      case "question": {
        if (current.lockedTeamIds.includes(teamId)) {
          return { ok: false, error: "Команда уже ответила неверно" };
        }
        current.buzzWinnerId = teamId;
        current.stage = "judging";
        return { ok: true };
      }
      case "modifier": {
        const bonus = current.bonus ?? 0;
        team.score += bonus;
        this.state.lastDelta = { teamId: team.id, delta: bonus };
        current.buzzWinnerId = teamId;
        this.closeCurrent();
        return { ok: true };
      }
      case "cat": {
        current.buzzWinnerId = teamId;
        current.stage = "transfer";
        return { ok: true };
      }
    }
  }

  selectAnsweringTeam(teamId: string): Result {
    const current = this.state.current;
    if (
      this.state.phase !== "question" ||
      !current ||
      current.kind !== "cat" ||
      current.stage !== "transfer"
    ) {
      return { ok: false, error: "Сейчас не идёт выбор команды" };
    }
    const team = this.findTeam(teamId);
    if (!team) {
      return { ok: false, error: "Команда не найдена" };
    }
    if (team.id === current.buzzWinnerId) {
      return { ok: false, error: "Кота нельзя передать себе" };
    }
    current.answeringTeamId = team.id;
    current.stage = "bet";
    return { ok: true };
  }

  selectCatBet(option: "min" | "max"): Result {
    const current = this.state.current;
    if (
      this.state.phase !== "question" ||
      !current ||
      current.kind !== "cat" ||
      current.stage !== "bet"
    ) {
      return { ok: false, error: "Сейчас не идёт выбор ставки" };
    }
    if (!current.answeringTeamId) {
      return { ok: false, error: "Сначала выберите команду" };
    }
    const prices = this.currentRoundPrices();
    if (!prices) {
      return { ok: false, error: "Не удалось определить цены раунда" };
    }
    current.bet = option === "min" ? prices.min : prices.max;
    current.stage = "judging";
    return { ok: true };
  }

  judge(correct: boolean): Result {
    const current = this.state.current;
    if (this.state.phase !== "question" || !current) {
      return { ok: false, error: "Нет открытого вопроса" };
    }

    if (current.kind === "cat") {
      if (current.stage !== "judging" || !current.answeringTeamId) {
        return { ok: false, error: "Никто ещё не отвечает" };
      }
      const team = this.findTeam(current.answeringTeamId);
      if (!team) {
        return { ok: false, error: "Команда не найдена" };
      }
      const bet = current.bet ?? 0;
      const delta = correct ? bet : -bet;
      team.score += delta;
      this.state.lastDelta = { teamId: team.id, delta };
      this.closeCurrent();
      return { ok: true };
    }

    // Обычный вопрос
    if (current.stage !== "judging" || current.buzzWinnerId == null) {
      return { ok: false, error: "Никто ещё не нажал" };
    }
    const team = this.findTeam(current.buzzWinnerId);
    if (!team) {
      return { ok: false, error: "Команда не найдена" };
    }

    if (correct) {
      team.score += current.price;
      this.state.lastDelta = { teamId: team.id, delta: current.price };
      this.closeCurrent();
      return { ok: true };
    }

    team.score -= current.price;
    this.state.lastDelta = { teamId: team.id, delta: -current.price };
    current.lockedTeamIds.push(team.id);
    current.buzzWinnerId = null;

    // Все команды ошиблись — показываем ответ автоматически
    const allLocked = this.state.teams.every((team) =>
      current.lockedTeamIds.includes(team.id),
    );
    if (allLocked) {
      this.closeCurrent();
    } else {
      current.stage = "buzz";
    }
    return { ok: true };
  }

  skip(): Result {
    const current = this.state.current;
    if (
      this.state.phase !== "question" ||
      !current ||
      current.kind !== "question"
    ) {
      return { ok: false, error: "Показать ответ можно только у вопроса" };
    }
    this.state.lastDelta = null;
    this.closeCurrent();
    return { ok: true };
  }

  /** Закрыть модификатор/кота без эффекта (никто не нажал) */
  closeCell(): Result {
    const current = this.state.current;
    if (this.state.phase !== "question" || !current) {
      return { ok: false, error: "Нет открытой ячейки" };
    }
    if (current.stage === "judging" || current.stage === "answered") {
      return { ok: false, error: "Закрыть можно только до начала ответа" };
    }
    this.discardCurrent();
    return { ok: true };
  }

  backToBoard(): Result {
    if (this.state.phase !== "reveal") {
      return { ok: false, error: "Возврат на доску — после показа ответа" };
    }
    this.state.current = null;
    this.state.lastDelta = null;
    this.state.phase = "round";
    return { ok: true };
  }

  nextRound(): Result {
    if (this.state.phase !== "round") {
      return { ok: false, error: "Сменить раунд можно только с доски" };
    }
    // Текущий раунд — аукцион (например, единственный в игре): запускаем его
    if (this.content.rounds[this.state.currentRound]?.type === "auction") {
      this.state.auction = freshAuction();
      this.state.phase = "auctionBet";
      return { ok: true };
    }
    const next = this.state.currentRound + 1;
    if (next >= this.content.rounds.length) {
      this.state.phase = "final";
      return { ok: true };
    }
    this.state.currentRound = next;
    if (this.content.rounds[next].type === "auction") {
      this.state.auction = freshAuction();
      this.state.phase = "auctionBet";
    } else {
      this.state.phase = "round";
    }
    return { ok: true };
  }

  // ---------- аукцион ----------

  placeBet(teamId: string, amount: number): Result {
    if (this.state.phase !== "auctionBet" || !this.state.auction) {
      return { ok: false, error: "Сейчас нельзя делать ставку" };
    }
    const team = this.findTeam(teamId);
    if (!team) {
      return { ok: false, error: "Команда не найдена" };
    }
    if (!team.online) {
      return { ok: false, error: "Команда не в сети" };
    }
    if (!Number.isInteger(amount)) {
      return { ok: false, error: "Ставка должна быть целым числом" };
    }
    if (amount < 0 || amount > Math.max(0, team.score)) {
      return {
        ok: false,
        error: `Ставка — от 0 до ${Math.max(0, team.score)}`,
      };
    }

    this.state.auction.bets[teamId] = amount;

    // Все команды онлайн поставили — открываем вопрос автоматически
    const onlineTeams = this.state.teams.filter((team) => team.online);
    const allPlaced =
      onlineTeams.length > 0 &&
      onlineTeams.every((team) => team.id in this.state.auction!.bets);
    if (allPlaced) {
      this.transitionToAuctionAnswer();
    }
    return { ok: true };
  }

  private transitionToAuctionAnswer(): void {
    const auction = this.state.auction;
    if (!auction) return;
    // Не успевшие поставить (офлайн) — ставка 0
    for (const team of this.state.teams) {
      if (!(team.id in auction.bets)) {
        auction.bets[team.id] = 0;
      }
    }
    this.state.phase = "auctionAnswer";
  }

  submitAnswer(teamId: string, text: string): Result {
    if (this.state.phase !== "auctionAnswer" || !this.state.auction) {
      return { ok: false, error: "Сейчас нельзя вводить ответ" };
    }
    const team = this.findTeam(teamId);
    if (!team) {
      return { ok: false, error: "Команда не найдена" };
    }
    if (!team.online) {
      return { ok: false, error: "Команда не в сети" };
    }
    const trimmed = text.trim();
    if (trimmed.length === 0) {
      return { ok: false, error: "Введите ответ" };
    }
    if (trimmed.length > MAX_AUCTION_ANSWER_LENGTH) {
      return {
        ok: false,
        error: `Ответ не длиннее ${MAX_AUCTION_ANSWER_LENGTH} символов`,
      };
    }

    this.state.auction.answers[teamId] = trimmed;

    // Все команды онлайн ответили — показываем итоги автоматически
    const onlineTeams = this.state.teams.filter((team) => team.online);
    const allAnswered =
      onlineTeams.length > 0 &&
      onlineTeams.every((team) => team.id in this.state.auction!.answers);
    if (allAnswered) {
      this.state.phase = "auctionResults";
      this.state.auction.revealIndex = 0;
    }
    return { ok: true };
  }

  /** Принудительный переход фазы аукциона (застрявшие офлайн-команды) */
  forceAuctionPhase(): Result {
    if (this.state.phase === "auctionBet") {
      this.transitionToAuctionAnswer();
      return { ok: true };
    }
    if (this.state.phase === "auctionAnswer") {
      this.state.phase = "auctionResults";
      if (this.state.auction) {
        this.state.auction.revealIndex = 0;
      }
      return { ok: true };
    }
    return { ok: false, error: "Аукцион сейчас не идёт" };
  }

  /** Раскрыть следующую карту итогов аукциона */
  revealNext(): Result {
    if (this.state.phase !== "auctionResults" || !this.state.auction) {
      return { ok: false, error: "Итоги аукциона не показываются" };
    }
    if (this.state.auction.revealIndex >= this.state.teams.length) {
      return { ok: false, error: "Все ответы уже раскрыты" };
    }
    this.state.auction.revealIndex += 1;
    return { ok: true };
  }

  finishAuction(correctTeamIds: string[]): Result {
    const auction = this.state.auction;
    if (this.state.phase !== "auctionResults" || !auction) {
      return { ok: false, error: "Итоги аукциона не показываются" };
    }
    if (auction.revealIndex < this.state.teams.length) {
      return { ok: false, error: "Сначала раскройте все ответы" };
    }

    auction.correctTeamIds = correctTeamIds.filter((teamId) =>
      this.findTeam(teamId),
    );
    for (const team of this.state.teams) {
      const bet = auction.bets[team.id] ?? 0;
      const delta = auction.correctTeamIds.includes(team.id) ? bet : -bet;
      team.score += delta;
    }
    this.state.phase = "final";
    return { ok: true };
  }

  reset(): Result {
    this.state = this.freshState();
    return { ok: true };
  }
}
