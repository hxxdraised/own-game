import React, { useEffect } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { HostAction, HostState } from "../../types/game";
import { Scoreboard } from "./Scoreboard";
import { HostButton } from "./HostButton";
import { playSound } from "../../utils/sounds";

interface RevealViewProps {
  state: HostState;
  dispatch: (action: HostAction) => void;
}

export const RevealView: React.FC<RevealViewProps> = ({ state, dispatch }) => {
  const current = state.current;
  const delta = state.lastDelta;
  const deltaTeam =
    delta != null
      ? (state.teams.find((team) => team.id === delta.teamId) ?? null)
      : null;

  // Звук: модификатор — базз при получении; вопрос без судейства — открытие
  const deltaValue = delta?.delta ?? null;
  const isModifier = current?.kind === "modifier";
  useEffect(() => {
    if (isModifier) {
      playSound("buzz");
    } else if (deltaValue === null) {
      playSound("correct");
    }
  }, [deltaValue, isModifier]);

  if (!current) return null;

  const title = isModifier ? "Модификатор:" : "Правильный ответ:";
  const bigText = isModifier ? current.description : current.answer;

  return (
    <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-10 p-8">
      <div className="text-3xl text-blue-900 drop-shadow-lg">{title}</div>

      <motion.div
        key={bigText}
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 16 }}
        className="rounded-3xl bg-blue-900 px-14 py-8 text-center text-white shadow-2xl"
      >
        <div className="font-bernier text-6xl leading-tight">{bigText}</div>
      </motion.div>

      {delta != null && deltaTeam && (
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className={`font-bernier rounded-2xl px-8 py-3 text-4xl text-white shadow-lg ${
            delta.delta > 0 ? "bg-green-600" : "bg-red-600"
          }`}
        >
          {delta.delta > 0 ? "+" : ""}
          {delta.delta} · {deltaTeam.name}
        </motion.div>
      )}

      <HostButton onClick={() => dispatch({ type: "backToBoard" })}>
        <ArrowRight size={32} />К доске
      </HostButton>

      <div className="w-full">
        <Scoreboard state={state} />
      </div>
    </div>
  );
};
