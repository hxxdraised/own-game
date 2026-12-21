import { WebSocketServer, WebSocket } from "ws";
import type { Server as HttpServer } from "node:http";
import { GameSession } from "./state";
import type { ClientMessage, HostAction } from "../src/types/game";

interface ClientConnection {
  ws: WebSocket;
  role: "host" | "controller" | null;
  teamId: string | null;
}

function applyAction(
  game: GameSession,
  action: HostAction,
): { ok: boolean; error?: string } {
  switch (action.type) {
    case "start":
      return game.start();
    case "openCell":
      return game.openCell(action.cell);
    case "judge":
      return game.judge(action.correct);
    case "skip":
      return game.skip();
    case "backToBoard":
      return game.backToBoard();
    case "nextRound":
      return game.nextRound();
    case "removeTeam":
      return game.removeTeam(action.teamId);
    case "reset":
      return game.reset();
    case "selectAnsweringTeam":
      return game.selectAnsweringTeam(action.teamId);
    case "selectCatBet":
      return game.selectCatBet(action.option);
    case "closeCell":
      return game.closeCell();
    case "revealNext":
      return game.revealNext();
    case "forceAuctionPhase":
      return game.forceAuctionPhase();
    case "finishAuction":
      return game.finishAuction(action.correctTeamIds);
  }
}

export interface GameSockets {
  wss: WebSocketServer;
  broadcast: () => void;
}

export function attachSockets(
  server: HttpServer,
  game: GameSession,
): GameSockets {
  const wss = new WebSocketServer({ server, path: "/ws" });
  const clients = new Set<ClientConnection>();
  const teamConnections = new Map<string, Set<ClientConnection>>();

  const sendTo = (client: ClientConnection, message: unknown): void => {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify(message));
    }
  };

  const sendStateTo = (client: ClientConnection): void => {
    const state =
      client.role === "host"
        ? game.hostView()
        : game.controllerView(client.teamId);
    sendTo(client, { type: "state", state });
  };

  const broadcast = (): void => {
    for (const client of clients) {
      sendStateTo(client);
    }
  };

  const unbindTeam = (client: ClientConnection): void => {
    const teamId = client.teamId;
    if (!teamId) return;
    client.teamId = null;
    const connections = teamConnections.get(teamId);
    if (connections) {
      connections.delete(client);
      if (connections.size === 0) {
        teamConnections.delete(teamId);
        game.setOnline(teamId, false);
      }
    }
  };

  const bindTeam = (client: ClientConnection, teamId: string): void => {
    if (client.teamId === teamId) return;
    unbindTeam(client);
    client.teamId = teamId;
    let connections = teamConnections.get(teamId);
    if (!connections) {
      connections = new Set();
      teamConnections.set(teamId, connections);
    }
    connections.add(client);
    game.setOnline(teamId, true);
  };

  const unbindTeamClients = (teamId: string): void => {
    for (const client of clients) {
      if (client.teamId === teamId) {
        client.teamId = null;
      }
    }
    teamConnections.delete(teamId);
  };

  wss.on("connection", (ws: WebSocket) => {
    const client: ClientConnection = { ws, role: null, teamId: null };
    clients.add(client);

    ws.on("error", () => {
      // обрыв соединения — не роняем сервер
    });

    ws.on("message", (raw: unknown) => {
      let message: ClientMessage;
      try {
        message = JSON.parse(String(raw)) as ClientMessage;
      } catch {
        sendTo(client, { type: "error", message: "Некорректное сообщение" });
        return;
      }

      switch (message.type) {
        case "hello": {
          if (message.role === "host") {
            client.role = "host";
            sendTo(client, { type: "welcome", state: game.hostView() });
          } else {
            if (message.token !== game.token) {
              sendTo(client, {
                type: "error",
                message: "Неверный токен — переоткройте QR-код",
                fatal: true,
              });
              ws.close();
              return;
            }
            client.role = "controller";
            sendTo(client, {
              type: "welcome",
              state: game.controllerView(client.teamId),
            });
          }
          return;
        }

        case "join": {
          if (client.role !== "controller") {
            sendTo(client, {
              type: "error",
              message: "Пульт не подтверждён",
            });
            return;
          }
          const result = game.joinTeam(message.teamName);
          if (!result.ok) {
            sendTo(client, { type: "error", message: result.error });
            return;
          }
          bindTeam(client, result.team.id);
          sendTo(client, {
            type: "joined",
            teamId: result.team.id,
            teamName: result.team.name,
          });
          broadcast();
          return;
        }

        case "buzz": {
          if (client.role !== "controller" || !client.teamId) {
            sendTo(client, {
              type: "error",
              message: "Сначала подключитесь к команде",
            });
            return;
          }
          const result = game.buzz(client.teamId);
          if (!result.ok) {
            sendTo(client, { type: "error", message: result.error });
            return;
          }
          broadcast();
          return;
        }

        case "placeBet": {
          if (client.role !== "controller" || !client.teamId) {
            sendTo(client, {
              type: "error",
              message: "Сначала подключитесь к команде",
            });
            return;
          }
          const result = game.placeBet(client.teamId, message.amount);
          if (!result.ok) {
            sendTo(client, { type: "error", message: result.error });
            return;
          }
          broadcast();
          return;
        }

        case "submitAnswer": {
          if (client.role !== "controller" || !client.teamId) {
            sendTo(client, {
              type: "error",
              message: "Сначала подключитесь к команде",
            });
            return;
          }
          const result = game.submitAnswer(client.teamId, message.text);
          if (!result.ok) {
            sendTo(client, { type: "error", message: result.error });
            return;
          }
          broadcast();
          return;
        }

        case "action": {
          if (client.role !== "host") {
            sendTo(client, {
              type: "error",
              message: "Действия доступны только ведущему",
            });
            return;
          }
          const result = applyAction(game, message.action);
          if (!result.ok) {
            sendTo(client, { type: "error", message: result.error });
            return;
          }
          if (message.action.type === "removeTeam") {
            unbindTeamClients(message.action.teamId);
          } else if (message.action.type === "reset") {
            for (const c of clients) {
              c.teamId = null;
            }
            teamConnections.clear();
          }
          broadcast();
          return;
        }
      }
    });

    ws.on("close", () => {
      unbindTeam(client);
      clients.delete(client);
      broadcast();
    });
  });

  return { wss, broadcast };
}
