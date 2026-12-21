import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { exec } from "node:child_process";
import express from "express";
import { getLanIp } from "./lan";
import { loadContent, serializeContent, validateContent } from "./content";
import { GameSession } from "./state";
import { attachSockets } from "./ws";
import type { GameContent } from "../src/types/game";

/**
 * Директория запущенного файла сервера.
 * Работает одинаково в dev (tsx: argv[1] = server/index.ts)
 * и в CJS-бандле (argv[1] = server-dist/index.cjs).
 */
function serverDirname(): string {
  const entry = process.argv[1];
  return entry ? path.dirname(path.resolve(entry)) : process.cwd();
}

const ROOT = path.resolve(serverDirname(), "..");
const DIST = path.join(ROOT, "dist");

/**
 * Путь к вопросам: public/questions.yml (разработка и полный проект),
 * с fallback на dist/questions.yml — для минимальной переносимой копии
 * (dist + server-dist + runtime + START.bat).
 */
function resolveQuestionsPath(): string {
  const candidates = [
    path.join(ROOT, "public", "questions.yml"),
    path.join(DIST, "questions.yml"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0];
}

const QUESTIONS_PATH = resolveQuestionsPath();
const PORT = Number(process.env.PORT ?? 8080);

function openBrowser(url: string): void {
  const command =
    process.platform === "win32"
      ? `start "" "${url}"`
      : process.platform === "darwin"
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(command, (error) => {
    if (error) {
      console.error("Не удалось открыть браузер:", error.message);
    }
  });
}

function main(): void {
  const content = loadContent(QUESTIONS_PATH);
  const game = new GameSession(content, getLanIp());

  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      port: PORT,
      token: game.token,
      controllerPath: `/controller?t=${game.token}`,
    });
  });

  app.get("/api/state", (_req, res) => {
    res.json(game.hostView());
  });

  // Контент для редактора вопросов
  app.get("/api/content", (_req, res) => {
    res.json(game.content);
  });

  app.post("/api/content", (req, res) => {
    let newContent: GameContent;
    try {
      newContent = validateContent(req.body);
    } catch (error) {
      res.status(400).json({ ok: false, error: (error as Error).message });
      return;
    }

    if (game.phase !== "lobby") {
      res.status(409).json({
        ok: false,
        error:
          "Менять вопросы можно только до начала игры — сбросьте игру на экране финала",
      });
      return;
    }

    try {
      fs.writeFileSync(QUESTIONS_PATH, serializeContent(newContent), "utf-8");
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: `Не удалось записать questions.yml: ${(error as Error).message}`,
      });
      return;
    }

    game.reloadContent(newContent);
    sockets.broadcast();
    console.log(
      `✓ Вопросы сохранены в public/questions.yml: ${newContent.rounds.length} раунд(ов), ` +
        `${newContent.rounds.reduce((sum, round) => sum + round.themes.length, 0)} тем`,
    );
    res.json({ ok: true });
  });

  if (fs.existsSync(DIST)) {
    app.use(express.static(DIST));
    // SPA fallback: любой GET-путь, не являющийся файлом, отдаёт index.html
    app.use((req, res, next) => {
      if (req.method === "GET" && !req.path.startsWith("/api")) {
        res.sendFile(path.join(DIST, "index.html"));
        return;
      }
      next();
    });
  } else {
    console.warn(
      "⚠ dist не найден — раздаётся только API (сборка клиента: npm run build)",
    );
  }

  // Ошибки разбора JSON-тела — отвечаем JSON, а не HTML-страницей
  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if ((error as { status?: number }).status === 400) {
        res
          .status(400)
          .json({ ok: false, error: "Некорректный JSON в теле запроса" });
        return;
      }
      next(error);
    },
  );

  const server = http.createServer(app);
  const sockets = attachSockets(server, game);

  server.listen(PORT, "0.0.0.0", () => {
    console.log("================================================");
    console.log("  Своя игра — локальный сервер");
    console.log("================================================");
    console.log(`  Экран ведущего: http://localhost:${PORT}`);
    if (game.lanIp) {
      console.log(
        `  Пульты (QR):    http://${game.lanIp}:${PORT}/controller?t=${game.token}`,
      );
    } else {
      console.log("  LAN IP не определён — QR-код будет недоступен");
    }
    console.log("  Остановка: Ctrl+C");
    if (process.argv.includes("--open")) {
      openBrowser(`http://localhost:${PORT}`);
    }
  });
}

try {
  main();
} catch (error) {
  console.error(`✗ ${(error as Error).message}`);
  process.exit(1);
}
