import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Gavel, Trophy } from "lucide-react";
import type { HostAction, HostState } from "../../types/game";
import { Scoreboard } from "./Scoreboard";

interface BoardProps {
  state: HostState;
  dispatch: (action: HostAction) => void;
}

const cellKey = (round: number, theme: number, question: number): string =>
  `${round}-${theme}-${question}`;

export const Board: React.FC<BoardProps> = ({ state, dispatch }) => {
  const round = state.board.rounds[state.currentRound];
  if (!round) return null;

  // Раунд-аукцион: ждём подтверждения ведущего
  if (round.type === "auction") {
    return (
      <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-10 p-8">
        <header className="text-center">
          <div className="text-2xl text-blue-900 drop-shadow-lg">
            Финальный раунд
          </div>
          <h1 className="font-bernier text-6xl text-blue-900 drop-shadow-2xl">
            {round.name}
          </h1>
        </header>

        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 16 }}
          className="flex max-w-xl flex-col items-center gap-4 rounded-3xl bg-blue-900/85 px-12 py-10 text-center text-white shadow-2xl"
        >
          <Gavel className="text-amber-300" size={64} />
          <p className="text-2xl">
            Все команды делают ставки на телефонах, затем письменно отвечают на
            один вопрос.
          </p>
          <p className="text-xl opacity-70">
            Ставка — от 0 до баланса команды. Верно — плюс ставка, неверно —
            минус.
          </p>
          <button
            onClick={() => dispatch({ type: "nextRound" })}
            className="font-bernier mt-2 rounded-2xl bg-green-600 px-10 py-4 text-3xl text-white shadow-xl transition-all hover:scale-105 hover:bg-green-500"
          >
            Начать аукцион
          </button>
        </motion.div>

        <div className="w-full">
          <Scoreboard state={state} />
        </div>
      </div>
    );
  }

  const maxQuestions = Math.max(
    ...round.themes.map((theme) => theme.prices.length),
  );
  const isLastRound = state.currentRound === state.board.rounds.length - 1;
  const nextRoundData = state.board.rounds[state.currentRound + 1];
  const nextIsAuction = nextRoundData?.type === "auction";

  const isUsed = (themeIndex: number, questionIndex: number) =>
    state.usedCells.includes(
      cellKey(state.currentRound, themeIndex, questionIndex),
    );

  const remaining = round.themes.reduce(
    (sum, theme, themeIndex) =>
      sum +
      theme.prices.filter(
        (_price, questionIndex) => !isUsed(themeIndex, questionIndex),
      ).length,
    0,
  );

  return (
    <div className="relative z-20 mx-auto flex min-h-screen max-w-6xl flex-col p-6">
      <header className="mb-8 text-center">
        <div className="text-2xl text-blue-900 drop-shadow-lg">
          Раунд {state.currentRound + 1} из {state.board.rounds.length}
        </div>
        <h1 className="font-bernier text-6xl text-blue-900 drop-shadow-2xl">
          {round.name}
        </h1>
      </header>

      {/* Таблица тем × цен */}
      <div
        className="grid flex-1 gap-4"
        style={{
          gridTemplateColumns: `repeat(${round.themes.length}, minmax(0, 1fr))`,
        }}
      >
        {round.themes.map((theme, themeIndex) => (
          <div key={themeIndex} className="flex flex-col gap-4">
            <div className="font-bernier rounded-2xl bg-blue-900 px-2 py-4 text-center text-3xl text-white shadow-lg">
              {theme.name}
            </div>
            {Array.from({ length: maxQuestions }).map((_, questionIndex) => {
              const price = theme.prices[questionIndex];
              if (price === undefined) {
                return <div key={questionIndex} />;
              }
              if (isUsed(themeIndex, questionIndex)) {
                return (
                  <div
                    key={questionIndex}
                    className="font-bernier rounded-2xl bg-blue-900/20 py-6 text-center text-5xl text-blue-900/10 shadow-inner"
                  >
                    {price}
                  </div>
                );
              }
              return (
                <motion.button
                  key={questionIndex}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() =>
                    dispatch({
                      type: "openCell",
                      cell: {
                        round: state.currentRound,
                        theme: themeIndex,
                        question: questionIndex,
                      },
                    })
                  }
                  className="font-bernier rounded-2xl bg-blue-600 py-6 text-center text-5xl text-white shadow-lg transition-colors hover:bg-blue-500"
                >
                  {price}
                </motion.button>
              );
            })}
          </div>
        ))}
      </div>

      {remaining === 0 && (
        <div className="mt-8 flex justify-center">
          <button
            onClick={() => dispatch({ type: "nextRound" })}
            className="font-bernier flex items-center gap-3 rounded-2xl bg-green-600 px-8 py-4 text-3xl text-white shadow-xl transition-colors hover:bg-green-500"
          >
            {nextIsAuction ? (
              <Gavel size={32} />
            ) : isLastRound ? (
              <Trophy size={32} />
            ) : (
              <ArrowRight size={32} />
            )}
            {nextIsAuction
              ? "Перейти к аукциону"
              : isLastRound
                ? "Итоги игры"
                : "Следующий раунд"}
          </button>
        </div>
      )}

      <Scoreboard state={state} />
    </div>
  );
};
