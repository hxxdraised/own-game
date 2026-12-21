import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, PencilLine, Play, Trash2 } from "lucide-react";
import type { HostAction, HostState } from "../../types/game";
import { MAX_TEAMS, MIN_TEAMS } from "../../constants/game";

interface LobbyProps {
  state: HostState;
  dispatch: (action: HostAction) => void;
}

/**
 * Ссылка для пультов: в dev-режиме страница раздаётся Vite (порт 5173),
 * в продакшене — игровым сервером (порт из адреса хост-экрана).
 */
function buildControllerUrl(state: HostState): string {
  const token = encodeURIComponent(state.token);
  if (import.meta.env.DEV) {
    return state.lanIp
      ? `http://${state.lanIp}:5173/controller?t=${token}`
      : `/controller?t=${token}`;
  }
  return state.lanIp
    ? `http://${state.lanIp}:${window.location.port || "80"}/controller?t=${token}`
    : `${window.location.origin}/controller?t=${token}`;
}

/** Копирование в буфер: clipboard API недоступен в http-сети — есть fallback */
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // переходим к fallback
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export const Lobby: React.FC<LobbyProps> = ({ state, dispatch }) => {
  const navigate = useNavigate();
  const controllerUrl = useMemo(() => buildControllerUrl(state), [state]);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(controllerUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-8">
      <div className="z-20 flex w-full max-w-6xl flex-col gap-8 rounded-3xl bg-blue-900/85 p-10 text-white shadow-2xl backdrop-blur">
        {/* QR крупно справа, текст слева */}
        <div className="flex flex-wrap items-center justify-between gap-10">
          <div className="max-w-xl space-y-6">
            <h1 className="font-bernier text-7xl drop-shadow-2xl">Своя игра</h1>
            <p className="text-2xl">
              Капитаны: наведите камеру телефона на QR-код и введите название
              команды.
            </p>
            <div className="flex items-center gap-3">
              <span className="break-all font-mono text-2xl leading-snug text-blue-100">
                {controllerUrl}
              </span>
              <button
                onClick={handleCopy}
                title="Скопировать ссылку"
                className={`flex size-12 shrink-0 items-center justify-center rounded-xl text-white shadow-lg transition-colors ${
                  copied ? "bg-green-600" : "bg-blue-700 hover:bg-blue-600"
                }`}
              >
                {copied ? <Check size={24} /> : <Copy size={24} />}
              </button>
            </div>
          </div>
          <div className="mx-auto shrink-0 rounded-3xl bg-white p-6 shadow-xl">
            <QRCodeSVG value={controllerUrl} size={320} level="M" />
          </div>
        </div>

        {/* Команды */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-2xl">
            <div>
              Команды: {state.teams.length} / {MAX_TEAMS}
            </div>
            {state.teams.length < MIN_TEAMS && (
              <div className="text-lg opacity-70">
                Для старта нужно минимум {MIN_TEAMS} команды
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-4">
            {state.teams.map((team) => (
              <div
                key={team.id}
                className="flex items-center gap-3 rounded-2xl bg-blue-800 px-5 py-3 text-2xl shadow-lg"
              >
                <span
                  className={`size-3 rounded-full ${team.online ? "bg-green-400" : "bg-gray-400"}`}
                />
                <span>{team.name}</span>
                <button
                  onClick={() =>
                    dispatch({ type: "removeTeam", teamId: team.id })
                  }
                  title="Удалить команду"
                  className="text-red-300 transition-colors hover:text-red-100"
                >
                  <Trash2 size={24} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Старт */}
        <div className="flex flex-wrap items-center justify-center gap-6">
          <button
            disabled={state.teams.length < MIN_TEAMS}
            onClick={() => dispatch({ type: "start" })}
            className="font-bernier flex items-center gap-4 rounded-2xl bg-green-600 px-12 py-5 text-4xl text-white shadow-2xl transition-all hover:scale-105 hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
          >
            <Play size={40} />
            Начать игру
          </button>
          <button
            onClick={() => navigate("/editor")}
            className="flex items-center gap-2 rounded-2xl bg-gray-600 px-6 py-4 text-xl text-white transition-colors hover:bg-gray-500"
          >
            <PencilLine size={24} />
            Редактор вопросов
          </button>
        </div>
      </div>
    </div>
  );
};
