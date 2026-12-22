import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, Gavel } from "lucide-react";
import { cn } from "@heroui/react";
import type { HostAction, HostState, Team } from "../../types/game";
import { HostButton } from "./HostButton";
import { playSound } from "../../utils/sounds";

interface AuctionViewProps {
  state: HostState;
  dispatch: (action: HostAction) => void;
}

/** Порядок раскрытия итогов: от меньшего счёта к большему */
function revealOrder(teams: Team[]): Team[] {
  return [...teams].sort((a, b) => a.score - b.score);
}

/** Крупный индикатор этапа аукциона: СТАВКИ → ОТВЕТЫ → ИТОГИ */
const AuctionStageProgress: React.FC<{
  stage: "bet" | "answer" | "results";
}> = ({ stage }) => {
  const stages = [
    { key: "bet", label: "СТАВКИ" },
    { key: "answer", label: "ОТВЕТЫ" },
    { key: "results", label: "ИТОГИ" },
  ] as const;

  return (
    <div className="flex items-center justify-center gap-4">
      {stages.map((item, index) => (
        <React.Fragment key={item.key}>
          {index > 0 && <span className="text-4xl text-blue-900/40">→</span>}
          <span
            className={cn(
              "rounded-2xl px-8 py-2 font-bernier text-4xl shadow-lg transition-all",
              stage === item.key
                ? "scale-110 bg-blue-900 text-white shadow-2xl"
                : "bg-blue-900/20 text-blue-900/40",
            )}
          >
            {item.label}
          </span>
        </React.Fragment>
      ))}
    </div>
  );
};

/** Крупная плашка статуса команды: ЖДЁТ… / ГОТОВА ✓ */
const TeamStatusBadge: React.FC<{ done: boolean; doneLabel: string }> = ({
  done,
  doneLabel,
}) => (
  <div
    className={cn(
      "mt-2 rounded-xl px-4 py-2 font-bernier text-2xl",
      done ? "bg-green-500 text-white" : "bg-blue-950/60 text-blue-200",
    )}
  >
    {done ? doneLabel : "ЖДЁТ…"}
  </div>
);

/** Счётчик прогресса: «Поставили N из M» */
const ProgressCounter: React.FC<{
  label: string;
  done: number;
  total: number;
}> = ({ label, done, total }) => (
  <div className="font-bernier text-5xl text-blue-900 drop-shadow-lg">
    {label} {done} из {total}
  </div>
);

// ===== Фаза 1: ставки =====

export const AuctionBetsView: React.FC<AuctionViewProps> = ({
  state,
  dispatch,
}) => {
  const auction = state.auction;
  if (!auction) return null;

  const placedCount = state.teams.filter(
    (team) => team.id in auction.bets,
  ).length;

  return (
    <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-10 p-8">
      <AuctionStageProgress stage="bet" />

      <header className="text-center">
        <div className="text-2xl text-blue-900 drop-shadow-lg">
          Финальный раунд
        </div>
        <h1 className="font-bernier text-7xl text-blue-900 drop-shadow-2xl">
          Аукцион
        </h1>
      </header>

      <motion.div
        animate={{ scale: [1, 1.02, 1] }}
        transition={{ repeat: Infinity, duration: 1.6 }}
        className="flex items-center gap-4 rounded-3xl bg-blue-600/90 px-10 py-5 text-3xl text-white shadow-xl"
      >
        <Gavel className="text-amber-300" size={40} />
        Капитаны, сделайте ставки с телефонов
      </motion.div>

      <ProgressCounter
        label="Поставили"
        done={placedCount}
        total={state.teams.length}
      />

      <div className="text-2xl text-blue-900/80">
        Ставка — от 0 до баланса команды. Суммы скрыты до конца аукциона.
      </div>

      <div
        className="grid gap-4"
        style={{
          gridTemplateColumns: `repeat(${Math.max(state.teams.length, 1)}, minmax(0, 1fr))`,
        }}
      >
        {state.teams.map((team) => {
          const placed = team.id in auction.bets;
          return (
            <div
              key={team.id}
              className={cn(
                "w-64 rounded-2xl px-5 py-4 text-center text-white shadow-lg",
                placed ? "bg-green-800/90" : "bg-blue-900/90",
              )}
            >
              <div className="text-3xl">{team.name}</div>
              <div className="text-2xl opacity-70">баланс: {team.score}</div>
              <TeamStatusBadge done={placed} doneLabel="ГОТОВА ✓" />
            </div>
          );
        })}
      </div>

      <HostButton
        color="gray"
        onClick={() => dispatch({ type: "forceAuctionPhase" })}
      >
        Принять ставки (не поставившим — 0)
      </HostButton>
    </div>
  );
};

// ===== Фаза 2: ввод ответов =====

export const AuctionAnswerView: React.FC<AuctionViewProps> = ({
  state,
  dispatch,
}) => {
  const auction = state.auction;
  const round = state.board.rounds[state.currentRound];
  if (!auction || !round) return null;

  const answeredCount = state.teams.filter(
    (team) => team.id in auction.answers,
  ).length;

  return (
    <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-10 p-8">
      <AuctionStageProgress stage="answer" />

      <header className="text-center">
        <div className="text-2xl text-blue-900 drop-shadow-lg">
          Аукцион — ответ
        </div>
        <h1 className="font-bernier mx-auto mt-4 w-3/4 text-center text-5xl leading-tight text-blue-900 drop-shadow-2xl">
          {round.question}
        </h1>
      </header>

      <ProgressCounter
        label="Ответили"
        done={answeredCount}
        total={state.teams.length}
      />

      <div
        className="grid gap-4"
        style={{
          gridTemplateColumns: `repeat(${Math.max(state.teams.length, 1)}, minmax(0, 1fr))`,
        }}
      >
        {state.teams.map((team) => {
          const answered = team.id in auction.answers;
          return (
            <div
              key={team.id}
              className={cn(
                "w-64 rounded-2xl px-5 py-4 text-center text-white shadow-lg",
                answered ? "bg-green-800/90" : "bg-blue-900/90",
              )}
            >
              <div className="text-3xl">{team.name}</div>
              <TeamStatusBadge done={answered} doneLabel="ОТВЕТИЛА ✓" />
            </div>
          );
        })}
      </div>

      <HostButton
        color="gray"
        onClick={() => dispatch({ type: "forceAuctionPhase" })}
      >
        Принять ответы
      </HostButton>
    </div>
  );
};

// ===== Фаза 3: анимированные итоги =====

const REVEAL_STEP_MS = 4000; // ответ → 2 сек → ставка → 2 сек → следующая команда

export const AuctionResultsView: React.FC<AuctionViewProps> = ({
  state,
  dispatch,
}) => {
  const auction = state.auction;
  const round = state.board.rounds[state.currentRound];
  const ordered = auction ? revealOrder(state.teams) : [];
  const revealIndex = auction?.revealIndex ?? 0;
  const allRevealed = revealIndex >= ordered.length;

  // Автопрокрутка: ведущий может ускорить кнопкой «Далее»
  // (хук объявлен до раннего return — правила hooks)
  useEffect(() => {
    if (!auction || allRevealed) return;
    const timer = window.setTimeout(() => {
      playSound("buzz");
      dispatch({ type: "revealNext" });
    }, REVEAL_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [auction, revealIndex, allRevealed, dispatch]);

  if (!auction || !round) return null;

  const revealNextNow = () => {
    if (allRevealed) return;
    playSound("buzz");
    dispatch({ type: "revealNext" });
  };

  if (!allRevealed) {
    return (
      <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-10 p-8">
        <AuctionStageProgress stage="results" />

        <header className="text-center">
          <div className="text-2xl text-blue-900 drop-shadow-lg">
            Итоги аукциона
          </div>
          <h1 className="font-bernier mx-auto mt-3 max-w-4xl text-center text-5xl leading-tight text-blue-900 drop-shadow-2xl">
            {round.question}
          </h1>
        </header>

        <div className="flex flex-wrap items-end justify-center gap-6">
          {ordered.map((team, index) => {
            const revealed = index < revealIndex;
            const active = index === revealIndex;
            const bet = auction.bets[team.id] ?? 0;
            const answer = auction.answers[team.id] ?? "";
            return (
              <motion.div
                key={team.id}
                initial={false}
                animate={{
                  scale: revealed || active ? 1 : 0.85,
                  opacity: revealed || active ? 1 : 0.45,
                }}
                className={cn(
                  "w-96 rounded-3xl px-6 py-5 text-center text-white shadow-2xl",
                  active
                    ? "bg-blue-800"
                    : revealed
                      ? "bg-blue-900"
                      : "bg-blue-900/60",
                )}
              >
                <div className="text-3xl">{team.name}</div>
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: revealed || active ? 1 : 0, y: 0 }}
                  transition={active ? { delay: 0.3 } : undefined}
                  className="font-bernier mt-3 min-h-20 text-4xl leading-tight"
                >
                  {revealed || active ? answer || "—" : "?"}
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: revealed ? 1 : active ? 1 : 0, scale: 1 }}
                  transition={active ? { delay: 2 } : undefined}
                  className="font-bernier mt-3 text-5xl text-amber-300"
                >
                  {revealed || active ? `ставка: ${bet}` : ""}
                </motion.div>
              </motion.div>
            );
          })}
        </div>

        <HostButton color="blue" onClick={revealNextNow}>
          Далее (не ждать)
        </HostButton>
      </div>
    );
  }

  // Все карты раскрыты — ведущий отмечает правильные ответы
  return (
    <AuctionJudging
      state={state}
      dispatch={dispatch}
      ordered={ordered}
      roundAnswer={round.answer}
      roundQuestion={round.question}
    />
  );
};

const AuctionJudging: React.FC<{
  state: HostState;
  dispatch: (action: HostAction) => void;
  ordered: Team[];
  roundQuestion: string;
  roundAnswer: string;
}> = ({ state, dispatch, ordered, roundQuestion, roundAnswer }) => {
  const auction = state.auction;
  // хук до раннего return — правила hooks
  const [correctIds, setCorrectIds] = useState<Set<string>>(new Set());

  if (!auction) return null;

  const toggle = (teamId: string) => {
    setCorrectIds((current) => {
      const next = new Set(current);
      if (next.has(teamId)) {
        next.delete(teamId);
      } else {
        next.add(teamId);
      }
      return next;
    });
  };

  return (
    <div className="relative z-20 flex min-h-screen flex-col items-center justify-center gap-8 p-8">
      <AuctionStageProgress stage="results" />

      <header className="text-center">
        <div className="text-2xl text-blue-900 drop-shadow-lg">
          Итоги аукциона
        </div>
        <h1 className="font-bernier mx-auto mt-3 max-w-3xl text-center text-4xl leading-tight text-blue-900 drop-shadow-2xl">
          {roundQuestion}
        </h1>
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="mx-auto mt-5 w-fit rounded-3xl bg-blue-900 px-10 py-4 text-center text-white shadow-2xl"
        >
          <div className="text-2xl opacity-80">Правильный ответ</div>
          <div className="font-bernier text-5xl">{roundAnswer}</div>
        </motion.div>
      </header>

      <div className="flex flex-col flex-wrap items-center justify-center gap-4">
        {ordered.map((team) => {
          const bet = auction.bets[team.id] ?? 0;
          const answer = auction.answers[team.id] ?? "";
          const correct = correctIds.has(team.id);
          return (
            <motion.button
              key={team.id}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => toggle(team.id)}
              className={cn(
                "flex w-full max-w-3xl items-center justify-between gap-6 rounded-3xl px-8 py-5 text-white shadow-xl transition-colors",
                correct ? "bg-green-600" : "bg-blue-900/90",
              )}
            >
              <span className="flex items-center gap-5">
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl border-2 border-white/60",
                    correct && "bg-white/90 text-green-700",
                  )}
                >
                  {correct && <Check size={28} />}
                </span>
                <span className="text-3xl">{team.name}</span>
              </span>
              <span className="flex items-center gap-6">
                <span className="font-bernier text-3xl">«{answer || "—"}»</span>
                <span className="font-bernier text-3xl text-amber-300">
                  {bet > 0 ? `+${bet}` : bet}
                </span>
              </span>
            </motion.button>
          );
        })}
      </div>

      <HostButton
        color="green"
        onClick={() =>
          dispatch({ type: "finishAuction", correctTeamIds: [...correctIds] })
        }
      >
        <Check size={32} />
        Подвести итоги аукциона
      </HostButton>
    </div>
  );
};
