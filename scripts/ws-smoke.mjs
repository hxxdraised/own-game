#!/usr/bin/env node
// Сквозной smoke-тест протокола «Своей игры».
// Запуск: поднимите сервер (npm start), затем: npm run smoke
import WebSocket from "ws";

const PORT = Number(process.argv[2] ?? process.env.PORT ?? 8080);
const BASE = `http://localhost:${PORT}`;

const passed = [];
const ok = (msg) => {
  console.log(`  ✓ ${msg}`);
  passed.push(msg);
};
const fail = (msg) => {
  console.error(`  ✗ ${msg}`);
  process.exit(1);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function connect(role, token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    ws.messages = [];
    ws.on("message", (data) => {
      ws.messages.push(JSON.parse(String(data)));
    });
    ws.on("open", () => {
      ws.send(
        JSON.stringify(
          role === "host"
            ? { type: "hello", role: "host" }
            : { type: "hello", role: "controller", token },
        ),
      );
      setTimeout(() => resolve(ws), 300);
    });
    ws.on("error", reject);
  });
}

const send = (ws, message) => ws.send(JSON.stringify(message));
const fetchState = async () =>
  (await (await fetch(`${BASE}/api/state`)).json());

const teamScore = (state, teamId) =>
  state.teams.find((team) => team.id === teamId)?.score;

async function main() {
  console.log(`Smoke-тест: сервер ${BASE}`);

  const health = await (await fetch(`${BASE}/api/health`)).json();
  ok(`health: port=${health.port}, token=${health.token.slice(0, 8)}…`);
  const { token } = health;

  const host = await connect("host");
  const hostWelcome = host.messages.find((message) => message.type === "welcome");
  if (!hostWelcome || hostWelcome.state.board.rounds.length === 0) {
    fail("хост не получил board в welcome");
  }
  ok(
    `хост подключён: ${hostWelcome.state.board.rounds.length} раунда(ов) в контенте`,
  );

  const c1 = await connect("controller", token);
  const c2 = await connect("controller", token);
  ok("два пульта подключены");

  // сброс к лобби для повторяемости теста
  send(host, { type: "action", action: { type: "reset" } });
  await sleep(200);

  send(c1, { type: "join", teamName: "Смелые" });
  send(c2, { type: "join", teamName: "Быстрые" });
  await sleep(300);
  const joined1 = c1.messages.find((message) => message.type === "joined");
  const joined2 = c2.messages.find((message) => message.type === "joined");
  if (!joined1 || !joined2) fail("пульты не подключились к командам");
  ok(`команды: «${joined1.teamName}» и «${joined2.teamName}»`);

  let state = await fetchState();
  if (state.teams.length !== 2) {
    fail(`ожидалось 2 команды, получено ${state.teams.length}`);
  }
  if (!state.teams.every((team) => team.online)) {
    fail("команды должны быть online");
  }
  ok("обе команды online на сервере");

  // старт
  send(host, { type: "action", action: { type: "start" } });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "round") fail(`phase после start = ${state.phase}`);
  ok("start: фаза round");

  // ===== обычный вопрос: базз + верный ответ =====
  send(host, {
    type: "action",
    action: { type: "openCell", cell: { round: 0, theme: 0, question: 0 } },
  });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "question" || state.current?.stage !== "buzz") {
    fail("вопрос не открылся");
  }
  ok(`вопрос открыт: ${state.current.themeName} · ${state.current.price}`);

  send(c1, { type: "buzz" });
  await sleep(200);
  state = await fetchState();
  if (state.current.buzzWinnerId !== joined1.teamId) {
    fail("первый базз не зафиксирован");
  }
  ok("базз: первый пульт выиграл");

  send(c2, { type: "buzz" });
  await sleep(200);
  state = await fetchState();
  if (state.current.buzzWinnerId !== joined1.teamId) {
    fail("поздний базз сменил победителя");
  }
  ok("базз: второй пульт опоздал");

  send(host, { type: "action", action: { type: "judge", correct: true } });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "reveal") fail(`phase после judge = ${state.phase}`);
  if (teamScore(state, joined1.teamId) !== state.current.price) {
    fail(
      `счёт ${teamScore(state, joined1.teamId)}, ожидалось ${state.current.price}`,
    );
  }
  ok(`верный ответ: +${state.current.price} «Смелые»`);

  send(host, { type: "action", action: { type: "backToBoard" } });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "round" || state.current) {
    fail("не вернулись на доску");
  }
  ok("возврат на доску");

  // ===== обычный вопрос: неверный ответ, блокировка, авто-reveal =====
  send(host, {
    type: "action",
    action: { type: "openCell", cell: { round: 0, theme: 0, question: 1 } },
  });
  await sleep(200);
  send(c1, { type: "buzz" });
  await sleep(200);
  send(host, { type: "action", action: { type: "judge", correct: false } });
  await sleep(200);
  state = await fetchState();
  if (state.current.stage !== "buzz") {
    fail("после неверного ответа базз должен открыться снова");
  }
  if (!state.current.lockedTeamIds.includes(joined1.teamId)) {
    fail("команда не заблокирована после неверного ответа");
  }
  ok("неверный ответ: базз снова открыт, команда заблокирована");

  send(c1, { type: "buzz" });
  await sleep(200);
  state = await fetchState();
  if (state.current.buzzWinnerId) {
    fail("заблокированная команда смогла баззить");
  }
  ok("заблокированная команда не баззит");

  send(c2, { type: "buzz" });
  await sleep(200);
  send(host, { type: "action", action: { type: "judge", correct: false } });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "reveal") {
    fail(`все неверно → phase ${state.phase}, ожидался reveal`);
  }
  ok("все ответили неверно — ответ показан автоматически");

  send(host, { type: "action", action: { type: "backToBoard" } });
  await sleep(200);

  // ===== модификатор: первый нажавший получает бонус =====
  send(host, {
    type: "action",
    action: { type: "openCell", cell: { round: 0, theme: 0, question: 2 } },
  });
  await sleep(200);
  state = await fetchState();
  if (state.current?.kind !== "modifier" || state.current.stage !== "buzz") {
    fail("модификатор не открылся");
  }
  const bonus = state.current.bonus;
  const scoreBefore = teamScore(state, joined2.teamId);

  send(c2, { type: "buzz" });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "reveal") fail("модификатор: нет показа после нажатия");
  if (teamScore(state, joined2.teamId) !== scoreBefore + bonus) {
    fail(
      `модификатор: счёт ${teamScore(state, joined2.teamId)}, ожидалось ${scoreBefore + bonus}`,
    );
  }
  ok(`модификатор: «Быстрые» ${bonus > 0 ? "+" : ""}${bonus} очков, показ описания`);

  send(host, { type: "action", action: { type: "backToBoard" } });
  await sleep(200);

  // ===== кот в мешке: ловля → передача → ставка → верный ответ =====
  send(host, {
    type: "action",
    action: { type: "openCell", cell: { round: 0, theme: 0, question: 3 } },
  });
  await sleep(200);
  state = await fetchState();
  if (state.current?.kind !== "cat" || state.current.stage !== "buzz") {
    fail("кот не открылся");
  }
  ok("кот в мешке открыт: ожидание ловли");

  send(c1, { type: "buzz" });
  await sleep(200);
  state = await fetchState();
  if (state.current.stage !== "transfer" || state.current.buzzWinnerId !== joined1.teamId) {
    fail("кот: ловля не зафиксирована");
  }
  ok("кот: поймала «Смелые», стадия transfer");

  // передать себе нельзя
  send(host, {
    type: "action",
    action: { type: "selectAnsweringTeam", teamId: joined1.teamId },
  });
  await sleep(200);
  state = await fetchState();
  if (state.current.stage !== "transfer") {
    fail("кот удалось передать себе");
  }
  ok("кот: передача себе отклонена");

  send(host, {
    type: "action",
    action: { type: "selectAnsweringTeam", teamId: joined2.teamId },
  });
  await sleep(200);
  state = await fetchState();
  if (state.current.stage !== "bet" || state.current.answeringTeamId !== joined2.teamId) {
    fail("кот: получатель не выбран");
  }
  ok("кот: получатель «Быстрые», стадия bet");

  send(host, {
    type: "action",
    action: { type: "selectCatBet", option: "max" },
  });
  await sleep(200);
  state = await fetchState();
  if (state.current.stage !== "judging" || state.current.bet !== 500) {
    fail(`кот: ставка не выбрана (stage=${state.current.stage}, bet=${state.current.bet})`);
  }
  ok("кот: ставка max = 500, стадия judging");

  // чужой базз во время ответа не работает
  send(c1, { type: "buzz" });
  await sleep(200);
  state = await fetchState();
  if (state.current.stage !== "judging") {
    fail("базз сработал во время ответа по коту");
  }

  const catScoreBefore = teamScore(state, joined2.teamId);
  send(host, { type: "action", action: { type: "judge", correct: true } });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "reveal") fail("кот: нет показа после судейства");
  if (teamScore(state, joined2.teamId) !== catScoreBefore + 500) {
    fail("кот: счёт не изменился на ставку");
  }
  ok(`кот: верный ответ, «Быстрые» +500`);

  send(host, { type: "action", action: { type: "backToBoard" } });
  await sleep(200);

  // ===== кот в мешке: неверный ответ завершает вопрос =====
  send(host, {
    type: "action",
    action: { type: "openCell", cell: { round: 0, theme: 0, question: 4 } },
  });
  await sleep(200);
  send(c2, { type: "buzz" });
  await sleep(200);
  send(host, {
    type: "action",
    action: { type: "selectAnsweringTeam", teamId: joined1.teamId },
  });
  await sleep(200);
  send(host, {
    type: "action",
    action: { type: "selectCatBet", option: "min" },
  });
  await sleep(200);
  const cat2ScoreBefore = (await fetchState()).teams.find(
    (team) => team.id === joined1.teamId,
  ).score;
  send(host, { type: "action", action: { type: "judge", correct: false } });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "reveal") {
    fail("кот: неверный ответ должен завершить вопрос (reveal)");
  }
  if (teamScore(state, joined1.teamId) !== cat2ScoreBefore - 100) {
    fail("кот: неверный ответ не списал минимальную ставку");
  }
  ok("кот: неверный ответ завершает вопрос, −минимальная ставка");

  send(host, { type: "action", action: { type: "backToBoard" } });
  await sleep(200);

  // ===== разогрев: очки для осмысленной ставки в аукционе =====
  send(host, {
    type: "action",
    action: { type: "openCell", cell: { round: 1, theme: 0, question: 2 } },
  });
  await sleep(200);
  send(c1, { type: "buzz" });
  await sleep(200);
  send(host, { type: "action", action: { type: "judge", correct: true } });
  await sleep(200);
  send(host, { type: "action", action: { type: "backToBoard" } });
  await sleep(200);
  state = await fetchState();
  if (teamScore(state, joined1.teamId) !== 400) {
    fail(`разогрев: счёт ${teamScore(state, joined1.teamId)}, ожидался 400`);
  }
  ok("разогрев: «Смелые» +600, баланс 400");

  // ===== смена раунда =====
  send(host, { type: "action", action: { type: "nextRound" } });
  await sleep(200);
  state = await fetchState();
  if (state.currentRound !== 1) fail(`currentRound = ${state.currentRound}`);
  ok("переход ко 2-му раунду");

  // ===== аукцион =====
  send(host, { type: "action", action: { type: "nextRound" } });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "auctionBet" || !state.auction) {
    fail(`после последнего раунда phase = ${state.phase}, ожидался auctionBet`);
  }
  ok("переход к аукциону: фаза ставок");

  // ставка второй команды до первой — фаза не меняется
  send(c2, { type: "placeBet", amount: 150 });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "auctionBet") fail("фаза ставок сменилась досрочно");
  ok("аукцион: фаза не меняется, пока не все поставили");

  send(c1, { type: "placeBet", amount: 50 });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "auctionAnswer") {
    fail(`все поставили → phase ${state.phase}, ожидался auctionAnswer`);
  }
  if (state.auction.bets[joined2.teamId] !== 150) {
    fail("аукцион: ставка не сохранена");
  }
  ok("аукцион: обе ставки приняты, вопрос открыт");

  // ставка выше баланса отклоняется
  send(c1, { type: "placeBet", amount: 999999 });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "auctionAnswer") fail("ставка после закрытия фазы применилась");
  ok("аукцион: ставка после закрытия фазы отклонена");

  send(c1, { type: "submitAnswer", text: "352" });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "auctionAnswer") fail("фаза ответов сменилась досрочно");
  ok("аукцион: первый ответ не переключает фазу");

  send(c2, { type: "submitAnswer", text: "365" });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "auctionResults") {
    fail(`все ответили → phase ${state.phase}, ожидался auctionResults`);
  }
  ok("аукцион: итоги, фаза auctionResults");

  // подведение итогов до раскрытия всех карт — отклоняется
  send(host, {
    type: "action",
    action: { type: "finishAuction", correctTeamIds: [joined1.teamId] },
  });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "auctionResults") {
    fail("удалось подвести итоги до раскрытия карт");
  }
  ok("аукцион: итоги до раскрытия карт отклонены");

  send(host, { type: "action", action: { type: "revealNext" } });
  await sleep(200);
  send(host, { type: "action", action: { type: "revealNext" } });
  await sleep(200);
  state = await fetchState();
  if (state.auction.revealIndex !== 2) {
    fail(`revealIndex = ${state.auction.revealIndex}, ожидалось 2`);
  }
  ok("аукцион: обе карты раскрыты");

  const score1Before = teamScore(state, joined1.teamId);
  const score2Before = teamScore(state, joined2.teamId);
  send(host, {
    type: "action",
    action: { type: "finishAuction", correctTeamIds: [joined1.teamId] },
  });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "final") {
    fail(`finishAuction → phase ${state.phase}, ожидался final`);
  }
  if (teamScore(state, joined1.teamId) !== score1Before + 50) {
    fail("аукцион: верный ответ не добавил ставку");
  }
  if (teamScore(state, joined2.teamId) !== score2Before - 150) {
    fail("аукцион: неверный ответ не списал ставку");
  }
  ok("аукцион: итоги применены (+50/−150), финал");

  // ===== сброс =====
  send(host, { type: "action", action: { type: "reset" } });
  await sleep(200);
  state = await fetchState();
  if (state.phase !== "lobby" || state.teams.length !== 0) {
    fail("reset не вернул в лобби");
  }
  ok("reset в лобби");

  // пульт получает state без текстов вопросов и ответов
  const lastControllerState = [
    ...c1.messages.filter((message) => message.type === "state"),
  ].pop()?.state;
  const serialized = JSON.stringify(lastControllerState);
  if (serialized.includes("question") || serialized.includes("answer")) {
    fail("в state пульта утёк текст вопроса/ответа");
  }
  ok("пульт получает state без текстов вопросов и ответов");

  host.close();
  c1.close();
  c2.close();
  console.log(`\nГотово: ${passed.length} проверок пройдено`);
}

main().catch((error) => {
  fail(error?.message ?? String(error));
});
