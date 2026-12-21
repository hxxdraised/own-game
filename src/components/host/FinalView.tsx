import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { Crown, RotateCcw } from "lucide-react";
import type { HostAction, HostState } from "../../types/game";
import { HostButton } from "./HostButton";

interface FinalViewProps {
  state: HostState;
  dispatch: (action: HostAction) => void;
}

const CONFETTI_COLORS = [
  "#f59e0b",
  "#ef4444",
  "#22c55e",
  "#3b82f6",
  "#eab308",
  "#ec4899",
];

/** Конфетти без внешних зависимостей: частицы падают циклично */
const Confetti: React.FC = () => {
  const particles = useMemo(
    () =>
      Array.from({ length: 90 }, () => ({
        left: Math.random() * 100,
        delay: Math.random() * 4,
        duration: 3.5 + Math.random() * 3,
        size: 6 + Math.random() * 8,
        color:
          CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        drift: (Math.random() - 0.5) * 160,
        rotate: Math.random() * 720,
      })),
    [],
  );

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {particles.map((particle, index) => (
        <motion.span
          key={index}
          style={{
            position: "absolute",
            left: `${particle.left}%`,
            top: -30,
            width: particle.size,
            height: particle.size * 0.6,
            backgroundColor: particle.color,
            borderRadius: 2,
          }}
          animate={{
            y: ["-5vh", "110vh"],
            x: [0, particle.drift],
            rotate: [0, particle.rotate],
          }}
          transition={{
            duration: particle.duration,
            delay: particle.delay,
            repeat: Infinity,
            ease: "linear",
          }}
        />
      ))}
    </div>
  );
};

/** Высоты блоков пьедестала по местам: 1-е самое высокое, 2-е ниже, 3-е самое низкое */
const PODIUM_HEIGHTS = ["h-56", "h-40", "h-28"];

export const FinalView: React.FC<FinalViewProps> = ({ state, dispatch }) => {
  if (state.teams.length === 0) return null;

  const sorted = [...state.teams].sort((a, b) => b.score - a.score);
  const winner = sorted[0];
  // Порядок колонок подиума: 2-е, 1-е, 3-е место (классика)
  const podium =
    sorted.length >= 3 ? [sorted[1], sorted[0], sorted[2]] : sorted;
  const rest = sorted.slice(3);

  return (
    <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-10 overflow-hidden p-8">
      <Confetti />

      <motion.div
        initial={{ scale: 0, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 14, delay: 0.2 }}
      >
        <Crown
          className="text-amber-400 drop-shadow-[0_0_24px_rgba(251,191,36,0.8)]"
          size={120}
          strokeWidth={1.5}
        />
      </motion.div>

      <motion.h1
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.35 }}
        className="font-bernier relative z-10 text-center text-8xl leading-none text-blue-900 drop-shadow-2xl"
      >
        {winner.name}
      </motion.h1>

      <motion.div
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 180, damping: 16, delay: 0.5 }}
        className="relative z-10 rounded-3xl bg-blue-900 px-16 py-5 text-center text-white shadow-2xl"
      >
        <div className="text-3xl opacity-80">Победитель</div>
        <div className="font-bernier text-6xl">{winner.score} очков</div>
      </motion.div>

      {/* Подиум: названия — над блоками тёмным шрифтом (светлый фон) */}
      <div className="relative z-10 flex items-end justify-center gap-6">
        {podium.map((team, index) => {
          const place = sorted.findIndex((t) => t.id === team.id) + 1;
          return (
            <div key={team.id} className="flex w-72 flex-col items-center">
              {/* Название и счёт: на светлом фоне, тёмным шрифтом */}
              <div className="flex min-h-40 w-full flex-col items-center justify-end gap-1 px-2">
                <div className="font-bernier line-clamp-2 text-center text-3xl leading-tight text-blue-900 drop-shadow-lg">
                  {team.name}
                </div>
                <div className="font-bernier text-4xl text-blue-900 drop-shadow-lg">
                  {team.score}
                </div>
              </div>

              {/* Блок пьедестала: только номер места */}
              <motion.div
                initial={{ scaleY: 0, opacity: 0 }}
                animate={{ scaleY: 1, opacity: 1 }}
                transition={{
                  delay: 0.7 + index * 0.25,
                  type: "spring",
                  stiffness: 120,
                  damping: 14,
                }}
                style={{ transformOrigin: "bottom" }}
                className={`flex w-full items-end justify-center rounded-t-3xl pb-2 shadow-2xl ${
                  PODIUM_HEIGHTS[Math.min(place - 1, PODIUM_HEIGHTS.length - 1)]
                } ${place === 1 ? "bg-amber-500" : "bg-blue-900/90"}`}
              >
                <span className="font-bernier text-6xl text-white opacity-70">
                  {place}
                </span>
              </motion.div>
            </div>
          );
        })}
      </div>

      {/* Остальные команды */}
      {rest.length > 0 && (
        <div className="relative z-10 flex w-full max-w-2xl flex-col gap-2">
          {rest.map((team, index) => (
            <motion.div
              key={team.id}
              initial={{ x: -40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 1.4 + index * 0.15 }}
              className="flex items-center justify-between gap-10 rounded-2xl bg-blue-900/70 px-6 py-3 text-white shadow-lg"
            >
              <span className="text-3xl">
                {sorted.findIndex((t) => t.id === team.id) + 1}. {team.name}
              </span>
              <span className="font-bernier text-4xl">{team.score}</span>
            </motion.div>
          ))}
        </div>
      )}

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.8 }}
        className="relative z-10"
      >
        <HostButton onClick={() => dispatch({ type: "reset" })}>
          <RotateCcw size={28} />
          Новая игра
        </HostButton>
      </motion.div>
    </div>
  );
};
