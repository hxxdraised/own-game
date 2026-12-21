import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Cat, Check, Eye, Gift, X } from "lucide-react";
import type { HostAction, HostState } from "../../types/game";
import { Scoreboard } from "./Scoreboard";
import { HostButton } from "./HostButton";
import { playSound } from "../../utils/sounds";

interface QuestionViewProps {
  state: HostState;
  dispatch: (action: HostAction) => void;
}

export const QuestionView: React.FC<QuestionViewProps> = ({
  state,
  dispatch,
}) => {
  const current = state.current;
  const prevWinnerRef = useRef<string | null>(null);

  // Звук при фиксации базза (вопрос/пойманный кот) — событие приходит с пульта
  const stage = current?.stage;
  const buzzWinnerId = current?.buzzWinnerId ?? null;
  useEffect(() => {
    const winner = stage === "answered" ? null : buzzWinnerId;
    if (winner && winner !== prevWinnerRef.current) {
      playSound("buzz");
    }
    prevWinnerRef.current = winner ?? null;
  }, [stage, buzzWinnerId]);

  if (!current) return null;

  if (current.kind === "modifier") {
    return <ModifierStage state={state} dispatch={dispatch} />;
  }
  if (current.kind === "cat") {
    return <CatStage state={state} dispatch={dispatch} />;
  }
  return <RegularQuestion state={state} dispatch={dispatch} />;
};

/** Шапка: тема · цена */
const ContextHeader: React.FC<{ state: HostState }> = ({ state }) => (
  <div className="text-center text-3xl text-blue-900 drop-shadow-lg">
    {state.current?.themeName} · {state.current?.price}
  </div>
);

// ===== Обычный вопрос =====

const RegularQuestion: React.FC<QuestionViewProps> = ({ state, dispatch }) => {
  const current = state.current;
  if (!current) return null;

  const answeringTeam =
    state.teams.find((team) => team.id === current.buzzWinnerId) ?? null;

  return (
    <div className="relative z-20 flex min-h-screen flex-col p-8">
      <ContextHeader state={state} />

      <h2 className="font-bernier mx-auto my-10 w-3/4 text-center text-6xl leading-tight text-blue-900 drop-shadow-2xl">
        {current.question}
      </h2>

      {/* Баннер: кто отвечает */}
      <div className="flex justify-center">
        <AnimatePresence mode="wait">
          {current.stage === "judging" && answeringTeam ? (
            <motion.div
              key={answeringTeam.id}
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 20 }}
              className="rounded-3xl bg-blue-900 px-12 py-6 text-center text-white shadow-2xl"
            >
              <div className="text-2xl opacity-80">Отвечает</div>
              <div className="font-bernier text-5xl">{answeringTeam.name}</div>
            </motion.div>
          ) : current.stage === "buzz" ? (
            <motion.div
              key="waiting"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-3xl bg-blue-600/90 px-12 py-6 text-3xl text-white shadow-2xl"
            >
              Кто первый нажмёт кнопку — тот и отвечает
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="flex-1" />

      {/* Судейство */}
      <div className="flex flex-wrap justify-center gap-6">
        {current.stage === "judging" && (
          <>
            <HostButton
              color="green"
              onClick={() => {
                playSound("correct");
                dispatch({ type: "judge", correct: true });
              }}
            >
              <Check size={32} />
              Верно +{current.price}
            </HostButton>
            <HostButton
              color="red"
              onClick={() => {
                playSound("wrong");
                dispatch({ type: "judge", correct: false });
              }}
            >
              <X size={32} />
              Неверно −{current.price}
            </HostButton>
          </>
        )}
        <HostButton color="gray" onClick={() => dispatch({ type: "skip" })}>
          <Eye size={32} />
          Никто не ответил — показать ответ
        </HostButton>
      </div>

      <Scoreboard state={state} />
    </div>
  );
};

// ===== Модификатор =====

const ModifierStage: React.FC<QuestionViewProps> = ({ state, dispatch }) => {
  const current = state.current;
  if (!current) return null;

  return (
    <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-10 p-8">
      <ContextHeader state={state} />

      <motion.div
        initial={{ scale: 0.6, rotate: -8, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 16 }}
        className="rounded-3xl bg-blue-900 px-16 py-10 text-center text-white shadow-2xl"
      >
        <Gift className="mx-auto mb-4 text-amber-300" size={72} />
        <div className="font-bernier text-6xl">Модификатор</div>
      </motion.div>

      <motion.div
        animate={{ scale: [1, 1.03, 1] }}
        transition={{ repeat: Infinity, duration: 1.4 }}
        className="rounded-3xl bg-blue-600/90 px-10 py-5 text-center text-3xl text-white shadow-xl"
      >
        Кто первый нажмёт кнопку — получает эффект
      </motion.div>

      <HostButton color="gray" onClick={() => dispatch({ type: "closeCell" })}>
        Закрыть без эффекта
      </HostButton>

      <div className="w-full">
        <Scoreboard state={state} />
      </div>
    </div>
  );
};

// ===== Кот в мешке =====

const CatStage: React.FC<QuestionViewProps> = ({ state, dispatch }) => {
  const current = state.current;
  if (!current) return null;

  const catcher =
    state.teams.find((team) => team.id === current.buzzWinnerId) ?? null;
  const chosenTeam =
    state.teams.find((team) => team.id === current.answeringTeamId) ?? null;

  const round = state.board.rounds[current.cell.round];
  const prices = round.themes.flatMap((theme) => theme.prices);
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
  const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;

  // --- Кто первый — ловит кота ---
  if (current.stage === "buzz") {
    return (
      <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-10 p-8">
        <ContextHeader state={state} />

        <motion.div
          initial={{ scale: 0.6, rotate: -10, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
          className="rounded-3xl bg-amber-500 px-16 py-10 text-center text-white shadow-2xl"
        >
          <Cat className="mx-auto mb-4" size={80} strokeWidth={1.5} />
          <div className="font-bernier text-6xl">Кот в мешке!</div>
        </motion.div>

        <motion.div
          animate={{ scale: [1, 1.03, 1] }}
          transition={{ repeat: Infinity, duration: 1.4 }}
          className="rounded-3xl bg-blue-600/90 px-10 py-5 text-center text-3xl text-white shadow-xl"
        >
          Кто первый нажмёт — передаст кота сопернику
        </motion.div>

        <HostButton
          color="gray"
          onClick={() => dispatch({ type: "closeCell" })}
        >
          Закрыть без передачи
        </HostButton>

        <div className="w-full">
          <Scoreboard state={state} />
        </div>
      </div>
    );
  }

  // --- Поймавшая команда выбирает получателя ---
  if (current.stage === "transfer") {
    const candidates = state.teams.filter(
      (team) => team.id !== current.buzzWinnerId,
    );
    return (
      <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-8 p-8">
        <ContextHeader state={state} />

        <div className="rounded-3xl bg-amber-500 px-12 py-6 text-center text-white shadow-2xl">
          <div className="text-2xl opacity-90">Кота поймала</div>
          <div className="font-bernier text-5xl">{catcher?.name}</div>
        </div>

        <div className="text-3xl text-blue-900 drop-shadow-lg">
          Кому передать вопрос?
        </div>

        <div className="flex flex-wrap justify-center gap-6">
          {candidates.map((team) => (
            <motion.button
              key={team.id}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() =>
                dispatch({
                  type: "selectAnsweringTeam",
                  teamId: team.id,
                })
              }
              className="font-bernier rounded-3xl bg-green-600 px-10 py-6 text-4xl text-white shadow-2xl transition-colors hover:bg-green-500"
            >
              {team.name}
            </motion.button>
          ))}
        </div>

        <HostButton
          color="gray"
          onClick={() => dispatch({ type: "closeCell" })}
        >
          Закрыть без передачи
        </HostButton>

        <div className="w-full">
          <Scoreboard state={state} />
        </div>
      </div>
    );
  }

  // --- Выбранная команда выбирает ставку ---
  if (current.stage === "bet") {
    return (
      <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-8 p-8">
        <ContextHeader state={state} />

        <div className="rounded-3xl bg-blue-900 px-12 py-6 text-center text-white shadow-2xl">
          <div className="text-2xl opacity-80">Отвечает</div>
          <div className="font-bernier text-5xl">{chosenTeam?.name}</div>
        </div>

        <div className="text-3xl text-blue-900 drop-shadow-lg">
          Команда выбирает ставку:
        </div>

        <div className="flex flex-wrap justify-center gap-8">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => dispatch({ type: "selectCatBet", option: "min" })}
            className="rounded-3xl bg-blue-600 px-12 py-8 text-center text-white shadow-2xl transition-colors hover:bg-blue-500"
          >
            <div className="text-2xl">Минимальная</div>
            <div className="font-bernier text-6xl">{minPrice}</div>
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => dispatch({ type: "selectCatBet", option: "max" })}
            className="rounded-3xl bg-blue-800 px-12 py-8 text-center text-white shadow-2xl transition-colors hover:bg-blue-700"
          >
            <div className="text-2xl">Максимальная</div>
            <div className="font-bernier text-6xl">{maxPrice}</div>
          </motion.button>
        </div>

        <div className="w-full">
          <Scoreboard state={state} />
        </div>
      </div>
    );
  }

  // --- Отвечает выбранная команда с выбранной ставкой ---
  return (
    <div className="relative z-20 flex min-h-screen flex-col p-8">
      <ContextHeader state={state} />

      <h2 className="font-bernier mx-auto my-10 w-3/4 text-center text-6xl leading-tight text-blue-900 drop-shadow-2xl">
        {current.question}
      </h2>

      <div className="flex justify-center">
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
          className="rounded-3xl bg-amber-500 px-12 py-6 text-center text-white shadow-2xl"
        >
          <div className="text-2xl opacity-90">Отвечает</div>
          <div className="font-bernier text-5xl">
            {chosenTeam?.name} · ставка {current.bet}
          </div>
        </motion.div>
      </div>

      <div className="flex-1" />

      <div className="flex flex-wrap justify-center gap-6">
        <HostButton
          color="green"
          onClick={() => {
            playSound("correct");
            dispatch({ type: "judge", correct: true });
          }}
        >
          <Check size={32} />
          Верно +{current.bet}
        </HostButton>
        <HostButton
          color="red"
          onClick={() => {
            playSound("wrong");
            dispatch({ type: "judge", correct: false });
          }}
        >
          <X size={32} />
          Неверно −{current.bet}
        </HostButton>
      </div>

      <Scoreboard state={state} />
    </div>
  );
};
