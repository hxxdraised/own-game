#!/usr/bin/env node
// Сквозной тест API редактора вопросов (GET/POST /api/content).
// Запуск: поднимите сервер (npm start), затем: npm run smoke:content
import fs from "node:fs";
import yaml from "js-yaml";
import WebSocket from "ws";

const PORT = Number(process.argv[2] ?? process.env.PORT ?? 8080);
const BASE = `http://localhost:${PORT}`;
const QUESTIONS_FILE = new URL("../public/questions.yml", import.meta.url);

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

const getJson = async (path) =>
  (await (await fetch(`${BASE}${path}`)).json());

const postJson = async (path, body) => {
  const response = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
};

function connect(role, token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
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

async function main() {
  console.log(`Smoke-тест контента: сервер ${BASE}`);
  const originalFile = fs.readFileSync(QUESTIONS_FILE, "utf-8");

  // 1. GET /api/content
  const content = await getJson("/api/content");
  if (!Array.isArray(content.rounds) || content.rounds.length === 0) {
    fail("GET /api/content не вернул раунды");
  }
  ok(`GET /api/content: ${content.rounds.length} раунда(ов)`);

  // 2. POST без изменений (round-trip)
  let result = await postJson("/api/content", content);
  if (result.status !== 200 || result.body.ok !== true) {
    fail(`POST без изменений: ${result.status} ${JSON.stringify(result.body)}`);
  }
  ok("POST /api/content (без изменений): 200");

  const savedContent = await getJson("/api/content");
  if (JSON.stringify(savedContent) !== JSON.stringify(content)) {
    fail("данные после сохранения изменились");
  }
  ok("данные после сохранения идентичны");

  // 3. файл перезаписан и читается как валидный YAML с теми же данными
  const fileRaw = fs.readFileSync(QUESTIONS_FILE, "utf-8");
  const fromFile = yaml.load(fileRaw);
  if (JSON.stringify(fromFile) !== JSON.stringify(content)) {
    fail("questions.yml после сохранения не совпадает с контентом");
  }
  ok("questions.yml перезаписан валидным YAML с теми же данными");

  // 4. board в состоянии игры обновился
  const state = await getJson("/api/state");
  if (state.board.rounds.length !== content.rounds.length) {
    fail("board в /api/state не соответствует контенту");
  }
  ok("board в состоянии игры соответствует контенту");

  // 5. невалидный контент → 400
  const broken = JSON.parse(JSON.stringify(content));
  broken.rounds[0].themes[0].questions[0].answer = "   ";
  result = await postJson("/api/content", broken);
  if (result.status !== 400) {
    fail(`невалидный контент: ожидался 400, получен ${result.status}`);
  }
  ok(`невалидный контент отклонён: «${result.body.error}»`);

  // 5а. модификатор без бонуса → 400
  const brokenModifier = JSON.parse(JSON.stringify(content));
  const modifierCell = brokenModifier.rounds
    .flatMap((round) => round.type === "regular" ? round.themes : [])
    .flatMap((theme) => theme.questions)
    .find((question) => question.kind === "modifier");
  if (modifierCell) {
    modifierCell.bonus = null;
    result = await postJson("/api/content", brokenModifier);
    if (result.status !== 400) {
      fail(`модификатор без бонуса: ожидался 400, получен ${result.status}`);
    }
    ok("модификатор без бонуса отклонён (400)");
  }

  // 6. во время игры сохранение блокируется (409)
  const { token } = await getJson("/api/health");
  const host = await connect("host");
  const c1 = await connect("controller", token);
  const c2 = await connect("controller", token);
  send(host, { type: "action", action: { type: "reset" } });
  await sleep(200);
  send(c1, { type: "join", teamName: "Смелые" });
  send(c2, { type: "join", teamName: "Быстрые" });
  await sleep(300);
  send(host, { type: "action", action: { type: "start" } });
  await sleep(200);

  result = await postJson("/api/content", content);
  if (result.status !== 409) {
    fail(`сохранение во время игры: ожидался 409, получен ${result.status}`);
  }
  ok(`сохранение во время игры заблокировано: «${result.body.error}»`);

  // 7. после сброса сохранение снова доступно
  send(host, { type: "action", action: { type: "reset" } });
  await sleep(200);
  result = await postJson("/api/content", content);
  if (result.status !== 200) {
    fail(`сохранение после сброса: ${result.status} ${JSON.stringify(result.body)}`);
  }
  ok("после сброса игры сохранение снова доступно");

  host.close();
  c1.close();
  c2.close();

  // восстанавливаем исходный файл (с комментариями)
  fs.writeFileSync(QUESTIONS_FILE, originalFile, "utf-8");
  ok("исходный questions.yml восстановлен");

  console.log(`\nГотово: ${passed.length} проверок пройдено`);
}

main().catch((error) => {
  fail(error?.message ?? String(error));
});
