import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { cn } from "@heroui/react";
import { useGameSocket } from "../../hooks/useGameSocket";
import type { ControllerState } from "../../types/game";
import { MAX_TEAM_NAME_LENGTH } from "../../constants/game";

const CenteredCard: React.FC<{ title: string; text?: string | null }> = ({
  title,
  text,
}) => (
  <div className="flex min-h-screen items-center justify-center p-6">
    <div className="z-20 max-w-md space-y-3 rounded-3xl bg-blue-900/90 p-8 text-center text-white shadow-2xl">
      <div className="font-bernier text-4xl">{title}</div>
      {text && <div className="text-xl opacity-80">{text}</div>}
    </div>
  </div>
);

// ===== Экран ставки аукциона =====

const BetControls: React.FC<{
  myTeamScore: number;
  myBet: number | null;
  onPlaceBet: (amount: number) => void;
}> = ({ myTeamScore, myBet, onPlaceBet }) => {
  const maxBet = Math.max(0, myTeamScore);
  const [betValue, setBetValue] = useState<number | null>(null);
  const value = Math.min(betValue ?? myBet ?? 0, maxBet);
  const canBet = maxBet > 0;

  const presets = [0, 0.25, 0.5, 0.75, 1].map((fraction) =>
    Math.floor(maxBet * fraction),
  );

  return (
    <div className="z-20 flex w-full max-w-md flex-col items-center gap-6 rounded-3xl bg-blue-900/85 p-6 text-white shadow-xl">
      <div className="text-2xl">Ваш баланс: {myTeamScore}</div>

      {canBet ? (
        <>
          <div className="font-bernier text-7xl">{value}</div>
          <input
            type="range"
            min={0}
            max={maxBet}
            step={1}
            value={value}
            onChange={(event) => setBetValue(Number(event.target.value))}
            className="w-full accent-red-500"
          />
          <div className="flex w-full justify-between gap-2">
            {presets.map((preset, index) => (
              <button
                key={index}
                onClick={() => setBetValue(preset)}
                className="flex-1 rounded-xl bg-blue-800 py-2 text-lg transition-colors hover:bg-blue-700"
              >
                {index === presets.length - 1 ? "всё" : preset}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="text-xl opacity-80">
          Баланс неположительный — можно поставить только 0
        </div>
      )}

      <button
        onClick={() => onPlaceBet(value)}
        className="font-bernier w-full rounded-2xl bg-green-600 py-4 text-2xl transition-colors hover:bg-green-500"
      >
        Поставить {value}
      </button>

      {myBet != null && (
        <div className="text-center text-xl text-green-300">
          Ставка принята: {myBet}
          <span className="opacity-70"> (можно изменить)</span>
        </div>
      )}
    </div>
  );
};

// ===== Экран ответа аукциона =====

const AnswerControls: React.FC<{
  question: string;
  myAnswer: string | null;
  onSubmitAnswer: (text: string) => void;
}> = ({ question, myAnswer, onSubmitAnswer }) => {
  const [text, setText] = useState("");

  const value = text || myAnswer || "";

  return (
    <div className="z-20 flex w-full max-w-md flex-col items-center gap-5 rounded-3xl bg-blue-900/85 p-6 text-white shadow-xl">
      <div className="text-center text-2xl leading-snug">{question}</div>
      <input
        value={value}
        onChange={(event) => setText(event.target.value)}
        maxLength={200}
        placeholder="Ваш ответ"
        className="w-full rounded-2xl bg-blue-800 px-5 py-4 text-2xl placeholder:opacity-40 focus:outline-none focus:ring-2 focus:ring-blue-300"
      />
      <button
        onClick={() => onSubmitAnswer(value)}
        disabled={value.trim().length === 0}
        className="font-bernier w-full rounded-2xl bg-green-600 py-4 text-2xl transition-colors hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Ответить
      </button>
      {myAnswer != null && (
        <div className="text-center text-xl text-green-300">
          Ответ принят: «{myAnswer}»
          <span className="opacity-70"> (можно изменить)</span>
        </div>
      )}
    </div>
  );
};

// ===== Итоги аукциона на пульте =====

const AuctionResults: React.FC<{
  auction: NonNullable<ControllerState["auction"]>;
}> = ({ auction }) => (
  <div className="z-20 flex w-full max-w-md flex-col gap-3 rounded-3xl bg-blue-900/85 p-5 text-white shadow-xl">
    {auction.results?.map((result) => (
      <motion.div
        key={result.teamId}
        initial={false}
        animate={{
          opacity: result.revealed ? 1 : 0.5,
          scale: result.revealed ? 1 : 0.97,
        }}
        className="rounded-2xl px-4 py-3"
        style={{ backgroundColor: result.revealed ? "#1d4ed8" : "#1e3a8a" }}
      >
        <div className="text-xl">{result.name}</div>
        {result.revealed ? (
          <div className="flex items-center justify-between">
            <span className="font-bernier text-2xl">
              «{result.answer || "—"}»
            </span>
            <span className="font-bernier text-2xl text-amber-300">
              {result.bet}
            </span>
          </div>
        ) : (
          <div className="text-xl opacity-60">ещё не раскрыто…</div>
        )}
      </motion.div>
    ))}
  </div>
);

export const ControllerPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get("t") ?? "";
  const { connected, view, teamId, teamName, error, fatalError, send } =
    useGameSocket("controller", token);
  const state = view as ControllerState | null;

  const storageKey = `own-game:team:${token}`;
  // Имя предзаполнено из прошлой игры — после «Новая игра» достаточно нажать кнопку
  const [nameInput, setNameInput] = useState(
    () => localStorage.getItem(storageKey) ?? "",
  );
  const autoJoinDoneRef = useRef(false);

  const myTeam = state?.teams.find((team) => team.id === teamId) ?? null;

  // Сохраняем имя после успешного подключения
  useEffect(() => {
    if (teamName) {
      localStorage.setItem(storageKey, teamName);
    }
  }, [teamName, storageKey]);

  // Автоподключение по сохранённому имени (в т.ч. в новую игру после reset)
  useEffect(() => {
    const savedName = localStorage.getItem(storageKey);
    if (connected && myTeam === null && savedName && !autoJoinDoneRef.current) {
      autoJoinDoneRef.current = true;
      send({ type: "join", teamName: savedName });
    }
  }, [connected, myTeam, storageKey, send]);

  if (fatalError) {
    return <CenteredCard title="Сессия недоступна" text={fatalError} />;
  }

  if (!token) {
    return (
      <CenteredCard
        title="Нет токена"
        text="Откройте страницу по QR-коду с экрана ведущего."
      />
    );
  }

  if (state === null) {
    return (
      <CenteredCard
        title="Подключение…"
        text={connected ? "Ожидаем состояние игры" : "Ищем сервер…"}
      />
    );
  }

  // ===== Форма подключения =====
  if (!myTeam) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="z-20 w-full max-w-md space-y-6 rounded-3xl bg-blue-900/90 p-8 text-white shadow-2xl">
          <h1 className="font-bernier text-center text-4xl">Пульт капитана</h1>
          <p className="text-center text-xl opacity-80">
            Введите название вашей команды
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send({ type: "join", teamName: nameInput });
            }}
            className="space-y-4"
          >
            <input
              value={nameInput}
              onChange={(event) => setNameInput(event.target.value)}
              maxLength={MAX_TEAM_NAME_LENGTH}
              autoFocus
              placeholder="Название команды"
              className="w-full rounded-2xl bg-blue-800 px-5 py-4 text-2xl placeholder:opacity-40 focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
            <button
              type="submit"
              disabled={nameInput.trim().length === 0}
              className="w-full rounded-2xl bg-green-600 py-4 text-2xl transition-colors hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Подключиться
            </button>
          </form>
          {error && (
            <div className="text-center text-xl text-red-300">{error}</div>
          )}
          {!connected && (
            <div className="text-center text-xl text-amber-300">
              Нет связи — переподключаемся…
            </div>
          )}
        </div>
      </div>
    );
  }

  // ===== Основной экран пульта =====
  const current = state.current;
  const phase = state.phase;
  const auction = state.auction;

  const buzzStage = phase === "question" && current?.stage === "buzz";
  const isQuestionKind = current?.kind === "question";
  const locked = current?.lockedTeamIds.includes(myTeam.id) ?? false;
  // Модификатор и кот ловит любой; обычный вопрос — не заблокированная команда
  const canBuzz = buzzStage && (isQuestionKind ? !locked : true);
  const buzzLabel = !isQuestionKind
    ? current?.kind === "modifier"
      ? "ХОЧУ!"
      : "ЛОВИ!"
    : "ОТВЕЧАТЬ";

  const answeringName = current?.answeringTeamId
    ? state.teams.find((team) => team.id === current.answeringTeamId)?.name
    : null;
  const catcherName = current?.buzzWinnerId
    ? state.teams.find((team) => team.id === current.buzzWinnerId)?.name
    : null;

  const status = (() => {
    if (phase === "lobby") return "Ждём начала игры…";
    if (phase === "round") return "Идёт раунд — ждите вопрос";
    if (phase === "reveal") {
      return current?.kind === "modifier"
        ? "Событие применено — смотрите экран"
        : "Правильный ответ — на общем экране";
    }
    if (phase === "final") return "Игра завершена";

    if (phase === "auctionBet") {
      return auction?.myBet == null
        ? "Введите ставку и нажмите «Поставить»"
        : "Ставка принята. Ждём остальные команды…";
    }
    if (phase === "auctionAnswer") {
      return auction?.myAnswer == null
        ? "Введите ответ и нажмите «Ответить»"
        : "Ответ отправлен. Ждём остальные команды…";
    }
    if (phase === "auctionResults") return "Итоги аукциона — на экране";

    // phase === "question"
    if (current?.kind === "modifier" && current.stage === "buzz") {
      return "Первый нажавший получает эффект!";
    }
    if (current?.kind === "cat") {
      if (current.stage === "buzz") return "Первый нажавший ловит кота!";
      if (current.stage === "transfer")
        return `Кота поймала: ${catcherName ?? "команда"}`;
      if (current.stage === "bet")
        return `Кот в мешке: ${answeringName ?? "команда"} выбирает ставку`;
      if (current.stage === "judging") {
        if (current.answeringTeamId === myTeam.id) {
          return `ВЫ отвечаете! Ставка ${current.bet}`;
        }
        return `Отвечает: ${answeringName ?? "команда"} (ставка ${current.bet})`;
      }
    }
    if (buzzStage && locked) return "Вы уже ответили неверно в этом вопросе";
    if (buzzStage) return "Первый нажавший — отвечает!";
    if (current?.stage === "judging") {
      if (current.buzzWinnerId === myTeam.id) {
        return "ВЫ отвечаете! Ждите решения ведущего";
      }
      return `Отвечает: ${
        state.teams.find((team) => team.id === current.buzzWinnerId)?.name ??
        "другая команда"
      }`;
    }
    return "";
  })();

  const handleBuzz = () => {
    if (!canBuzz) return;
    const navigatorWithVibrate = navigator as Navigator & {
      vibrate?: (pattern: number | number[]) => boolean;
    };
    navigatorWithVibrate.vibrate?.(80);
    send({ type: "buzz" });
  };

  const handlePlaceBet = (amount: number) => {
    send({ type: "placeBet", amount });
  };

  const handleSubmitAnswer = (text: string) => {
    send({ type: "submitAnswer", text });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-between p-5">
      {/* Заголовок */}
      <header className="z-20 flex w-full max-w-md flex-col items-center gap-2 pt-2">
        <div className="flex items-center gap-3 text-blue-900">
          <span
            className={cn(
              "size-3 rounded-full",
              connected ? "bg-green-500" : "animate-pulse bg-red-500",
            )}
          />
          <span className="font-bernier text-4xl">{myTeam.name}</span>
        </div>
        {!connected && (
          <div className="text-center text-xl text-red-600">
            Связь потеряна — переподключение…
          </div>
        )}
      </header>

      {/* Центр: кнопка / аукцион */}
      <div className="z-20 flex w-full flex-col items-center gap-5">
        <div className="max-w-md px-4 text-center text-2xl text-blue-900">
          {status}
        </div>

        {phase === "question" && (
          <motion.button
            whileTap={canBuzz ? { scale: 0.9 } : undefined}
            animate={canBuzz ? { scale: [1, 1.05, 1] } : { scale: 1 }}
            transition={
              canBuzz ? { repeat: Infinity, duration: 1.2 } : undefined
            }
            onClick={handleBuzz}
            disabled={!canBuzz}
            className={cn(
              "flex size-44 items-center justify-center rounded-full font-bernier text-3xl text-white shadow-2xl transition-colors",
              canBuzz ? "bg-red-600" : "cursor-not-allowed bg-blue-900/40",
            )}
          >
            {canBuzz ? buzzLabel : "…"}
          </motion.button>
        )}

        {phase === "auctionBet" && (
          <BetControls
            myTeamScore={myTeam.score}
            myBet={auction?.myBet ?? null}
            onPlaceBet={handlePlaceBet}
          />
        )}

        {phase === "auctionAnswer" && auction?.question && (
          <AnswerControls
            question={auction.question}
            myAnswer={auction?.myAnswer ?? null}
            onSubmitAnswer={handleSubmitAnswer}
          />
        )}

        {phase === "auctionResults" && auction && (
          <AuctionResults auction={auction} />
        )}

        {error && (
          <div className="text-center text-xl text-red-600">{error}</div>
        )}
      </div>

      {/* Мини-скорборд */}
      <div className="z-20 w-full max-w-md space-y-2 rounded-3xl bg-blue-900/85 p-4 text-white shadow-xl">
        {state.teams.map((team) => {
          const placed =
            auction?.statuses.find((s) => s.teamId === team.id)?.placed ?? true;
          return (
            <div
              key={team.id}
              className={cn(
                "flex items-center justify-between rounded-2xl px-4 py-2 text-xl",
                team.id === myTeam.id && "bg-blue-700",
              )}
            >
              <span className="flex items-center gap-2">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    team.online ? "bg-green-400" : "bg-gray-400",
                  )}
                />
                {team.name}
                {auction &&
                  (phase === "auctionBet" || phase === "auctionAnswer") && (
                    <span
                      className={cn(
                        "text-base",
                        placed ? "text-green-300" : "opacity-50",
                      )}
                    >
                      {placed ? "✓" : "…"}
                    </span>
                  )}
              </span>
              <span className="font-bernier text-2xl">{team.score}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
