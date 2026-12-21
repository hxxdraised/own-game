import React from "react";
import { cn } from "@heroui/react";
import type { HostState } from "../../types/game";

interface ScoreboardProps {
  state: HostState;
}

/** Панель команд: счёт, онлайн-статус, кто отвечает, кто ошибся */
export const Scoreboard: React.FC<ScoreboardProps> = ({ state }) => {
  const lockedTeamIds = state.current?.lockedTeamIds ?? [];
  const current = state.current;
  const answeringTeamId =
    state.phase === "question" && current
      ? current.kind === "cat"
        ? current.answeringTeamId
        : current.buzzWinnerId
      : null;

  return (
    <div
      className="mt-8 grid gap-4"
      style={{
        gridTemplateColumns: `repeat(${Math.max(state.teams.length, 1)}, minmax(0, 1fr))`,
      }}
    >
      {state.teams.map((team) => (
        <div
          key={team.id}
          className={cn(
            "rounded-2xl px-4 py-4 text-center shadow-lg transition-all",
            answeringTeamId === team.id
              ? "scale-105 bg-green-600 text-white"
              : "bg-blue-900/90 text-white",
          )}
        >
          <div className="flex items-center justify-center gap-3 text-3xl">
            <span
              className={cn(
                "size-3 rounded-full",
                team.online ? "bg-green-400" : "bg-gray-400",
              )}
            />
            <span className="truncate">{team.name}</span>
            {lockedTeamIds.includes(team.id) && (
              <span className="font-bernier text-4xl text-red-300">✕</span>
            )}
          </div>
          <div className="font-bernier text-5xl">{team.score}</div>
        </div>
      ))}
    </div>
  );
};
