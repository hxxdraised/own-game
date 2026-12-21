import React, { useCallback } from "react";
import { useGameSocket } from "../../hooks/useGameSocket";
import type { HostAction, HostState } from "../../types/game";
import { Lobby } from "./Lobby";
import { Board } from "./Board";
import { QuestionView } from "./QuestionView";
import { RevealView } from "./RevealView";
import { FinalView } from "./FinalView";
import {
  AuctionAnswerView,
  AuctionBetsView,
  AuctionResultsView,
} from "./AuctionViews";

export const HostPage: React.FC = () => {
  const { connected, view, send } = useGameSocket("host");
  const state = view as HostState | null;

  const dispatch = useCallback(
    (action: HostAction) => {
      send({ type: "action", action });
    },
    [send],
  );

  return (
    <div className="relative min-h-screen">
      {!connected && (
        <div className="fixed right-4 top-4 z-50 rounded-2xl bg-red-600/90 px-5 py-3 text-xl text-white shadow-lg">
          Нет связи с сервером
        </div>
      )}

      {state === null ? (
        <div className="flex min-h-screen items-center justify-center">
          <div className="font-bernier text-7xl text-blue-900 drop-shadow-2xl">
            Своя игра
          </div>
        </div>
      ) : (
        <>
          {state.phase === "lobby" && (
            <Lobby state={state} dispatch={dispatch} />
          )}
          {state.phase === "round" && (
            <Board state={state} dispatch={dispatch} />
          )}
          {state.phase === "question" && (
            <QuestionView state={state} dispatch={dispatch} />
          )}
          {state.phase === "reveal" && (
            <RevealView state={state} dispatch={dispatch} />
          )}
          {state.phase === "auctionBet" && (
            <AuctionBetsView state={state} dispatch={dispatch} />
          )}
          {state.phase === "auctionAnswer" && (
            <AuctionAnswerView state={state} dispatch={dispatch} />
          )}
          {state.phase === "auctionResults" && (
            <AuctionResultsView state={state} dispatch={dispatch} />
          )}
          {state.phase === "final" && (
            <FinalView state={state} dispatch={dispatch} />
          )}
        </>
      )}
    </div>
  );
};
