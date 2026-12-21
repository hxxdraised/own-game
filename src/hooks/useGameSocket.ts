import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ClientMessage,
  ControllerState,
  HostState,
  ServerMessage,
} from "../types/game";

export type GameView = HostState | ControllerState;

export interface UseGameSocketResult {
  connected: boolean;
  view: GameView | null;
  teamId: string | null;
  teamName: string | null;
  error: string | null;
  fatalError: string | null;
  send: (message: ClientMessage) => void;
}

const RECONNECT_DELAY_MS = 1500;
const ERROR_TTL_MS = 4000;

/**
 * Подключение к игровому серверу по WebSocket.
 * Хост получает HostState, пульт — ControllerState.
 */
export function useGameSocket(
  role: "host" | "controller",
  token?: string | null,
): UseGameSocketResult {
  const [connected, setConnected] = useState(false);
  const [view, setView] = useState<GameView | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [teamName, setTeamName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<number | undefined>(undefined);
  const fatalErrorRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const connect = () => {
      if (cancelled || fatalErrorRef.current) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        const hello: ClientMessage =
          role === "host"
            ? { type: "hello", role: "host" }
            : { type: "hello", role: "controller", token: token ?? "" };
        ws.send(JSON.stringify(hello));
      };

      ws.onmessage = (event: MessageEvent<string>) => {
        let message: ServerMessage;
        try {
          message = JSON.parse(event.data) as ServerMessage;
        } catch (parseError) {
          console.error("Некорректное сообщение от сервера:", parseError);
          return;
        }

        switch (message.type) {
          case "welcome":
          case "state":
            setView(message.state);
            break;
          case "joined":
            setTeamId(message.teamId);
            setTeamName(message.teamName);
            setError(null);
            break;
          case "error":
            setError(message.message);
            if (message.fatal) {
              fatalErrorRef.current = message.message;
              setFatalError(message.message);
            } else {
              window.setTimeout(() => setError(null), ERROR_TTL_MS);
            }
            break;
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!cancelled && !fatalErrorRef.current) {
          reconnectTimer.current = window.setTimeout(
            connect,
            RECONNECT_DELAY_MS,
          );
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      window.clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [role, token]);

  const send = useCallback((message: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }, []);

  return {
    connected,
    view,
    teamId,
    teamName,
    error,
    fatalError,
    send,
  };
}
