import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import { Reorder, motion, useDragControls } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Cat,
  ChevronsDownUp,
  ChevronsUpDown,
  ChevronDown,
  Gavel,
  Gift,
  GripVertical,
  Layers,
  MessageCircleQuestion,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { cn } from "@heroui/react";
import { useGameSocket } from "../../hooks/useGameSocket";
import { fetchContent, saveContent } from "../../utils/api";
import type {
  GameContent,
  HostState,
  QuestionKind,
  RoundType,
} from "../../types/game";
import {
  QUESTION_KIND_LABELS,
  addAuctionRound,
  addQuestion,
  addRound,
  addTheme,
  fromDraft,
  isBonusValid,
  isPriceValid,
  moveRound,
  reorderQuestions,
  reorderThemes,
  reorderRounds,
  patchQuestion,
  patchRound,
  patchTheme,
  removeQuestion,
  removeRound,
  removeTheme,
  toDraft,
  validateDraft,
  type DraftContent,
  type DraftQuestion,
  type DraftRound,
  type DraftTheme,
} from "./draft";

type Update = (fn: (draft: DraftContent) => DraftContent) => void;

const QUESTION_KINDS: QuestionKind[] = ["question", "modifier", "cat"];
const ROUND_TYPES: RoundType[] = ["regular", "auction"];

const ROUND_TYPE_LABELS: Record<RoundType, string> = {
  regular: "Обычный раунд",
  auction: "Аукцион",
};

const stop = (event: React.MouseEvent): void => {
  event.stopPropagation();
};

// ===== Типы ячеек: иконки и цвета =====

const KIND_ICON_COLORS: Record<QuestionKind, string> = {
  question: "text-blue-200",
  modifier: "text-green-300",
  cat: "text-amber-300",
};

const KIND_TEXT_COLORS: Record<QuestionKind, string> = {
  question: "text-white",
  modifier: "text-green-300",
  cat: "text-amber-300",
};

const KindIcon: React.FC<{ kind: QuestionKind; size?: number }> = ({
  kind,
  size = 20,
}) => {
  if (kind === "modifier") {
    return <Gift size={size} />;
  }
  if (kind === "cat") {
    return <Cat size={size} />;
  }
  return <MessageCircleQuestion size={size} />;
};

// ===== Общие стили контролов (одинаковая высота h-10) =====

const controlClass = (invalid: boolean): string =>
  [
    "h-10 w-full rounded-xl bg-blue-950/60 px-4 text-white placeholder:opacity-40 focus:outline-none focus:ring-2 focus:ring-blue-300",
    invalid ? "ring-2 ring-red-500" : "",
  ]
    .filter(Boolean)
    .join(" ");

const ghostButtonClass =
  "flex h-10 w-10 items-center justify-center rounded-lg text-blue-300 transition-colors hover:bg-blue-800";

const gripButtonClass = `${ghostButtonClass} cursor-grab touch-none active:cursor-grabbing`;

const iconButtonClass =
  "flex h-10 w-10 items-center justify-center rounded-lg bg-blue-800 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-30";

const deleteButtonClass =
  "flex h-10 w-10 items-center justify-center rounded-lg bg-red-900/70 text-white transition-colors hover:bg-red-800";

// ===== Autorастягивающийся textarea =====

interface AutoTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  value: string;
}

const AutoTextarea: React.FC<AutoTextareaProps> = ({
  value,
  className,
  ...props
}) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      rows={1}
      className={cn("resize-none overflow-hidden", className)}
      {...props}
    />
  );
};

const autoTextareaClass = (invalid: boolean): string =>
  `${controlClass(invalid)} py-2.5 leading-snug`;

const ProblemsBadge: React.FC<{ count: number }> = ({ count }) =>
  count > 0 ? (
    <span className="flex h-7 items-center rounded-lg bg-red-600 px-2 text-sm text-white shadow">
      ⚠ {count}
    </span>
  ) : null;

const ToggleChevron: React.FC<{ open: boolean; onClick: () => void }> = ({
  open,
  onClick,
}) => (
  <button
    onClick={(event) => {
      stop(event);
      onClick();
    }}
    title={open ? "Свернуть" : "Развернуть"}
    className={ghostButtonClass}
  >
    <ChevronDown
      size={22}
      className={cn("transition-transform", open ? "rotate-180" : "")}
    />
  </button>
);

// ===== Карточка задания =====

interface QuestionCardProps {
  question: DraftQuestion;
  roundId: string;
  themeId: string;
  collapsed: boolean;
  problemsCount: number;
  update: Update;
  toggle: (id: string) => void;
  registerRef: (id: string, el: HTMLElement | null) => void;
}

const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  roundId,
  themeId,
  collapsed,
  problemsCount,
  update,
  toggle,
  registerRef,
}) => {
  const dragControls = useDragControls();
  const isModifier = question.kind === "modifier";
  const priceInvalid = !isPriceValid(question.price);
  const preview = isModifier ? question.description : question.question;

  return (
    <Reorder.Item
      value={question}
      dragListener={false}
      dragControls={dragControls}
      ref={(el: HTMLElement | null) => registerRef(question.id, el)}
      whileDrag={{
        scale: 1.02,
        boxShadow: "0 14px 36px rgba(0, 0, 0, 0.45)",
        zIndex: 40,
        position: "relative",
      }}
      className={cn(
        "relative rounded-2xl border border-dashed border-blue-400/30",
        problemsCount > 0 && "ring-1 ring-red-500/60",
      )}
    >
      {/* Ряд 1: иконка типа + тип + цена (+ превью, если свёрнуто) */}
      <div
        className="flex cursor-pointer flex-wrap items-center gap-2 p-2"
        onClick={() => toggle(question.id)}
      >
        <button
          className={gripButtonClass}
          title="Перетащите, чтобы поменять порядок"
          onClick={stop}
          onPointerDown={(event) => dragControls.start(event)}
        >
          <GripVertical size={18} />
        </button>

        <span
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center",
            KIND_ICON_COLORS[question.kind],
          )}
        >
          <KindIcon kind={question.kind} size={22} />
        </span>

        <select
          value={question.kind}
          onChange={(event) =>
            update((draft) =>
              patchQuestion(draft, roundId, themeId, question.id, {
                kind: event.target.value as QuestionKind,
              }),
            )
          }
          onClick={stop}
          aria-label="Тип ячейки"
          className={cn(
            "h-10 w-52 shrink-0 rounded-xl bg-blue-950/60 px-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-300 [&>option]:text-white",
            KIND_TEXT_COLORS[question.kind],
          )}
        >
          {QUESTION_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {QUESTION_KIND_LABELS[kind]}
            </option>
          ))}
        </select>

        <input
          value={question.price}
          onChange={(event) =>
            update((draft) =>
              patchQuestion(draft, roundId, themeId, question.id, {
                price: event.target.value,
              }),
            )
          }
          onClick={stop}
          placeholder="Цена"
          inputMode="numeric"
          aria-label="Цена ячейки"
          className={cn(
            controlClass(priceInvalid),
            "w-24 shrink-0 text-center font-bernier text-xl",
          )}
        />

        {collapsed && (
          <span className="hidden max-w-xs flex-1 truncate text-blue-200/60 md:inline">
            {preview || "пустая ячейка"}
          </span>
        )}

        <div className="ml-auto flex items-center gap-1">
          <ProblemsBadge count={problemsCount} />
          <ToggleChevron
            open={!collapsed}
            onClick={() => toggle(question.id)}
          />
          <button
            onClick={(event) => {
              stop(event);
              update((draft) =>
                removeQuestion(draft, roundId, themeId, question.id),
              );
            }}
            title="Удалить ячейку"
            className={deleteButtonClass}
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      {/* Ряд 2: остальные поля */}
      {!collapsed && (
        <div className="flex flex-col gap-2 p-2 pt-0 md:flex-row">
          {isModifier ? (
            <>
              <AutoTextarea
                value={question.description}
                onChange={(event) =>
                  update((draft) =>
                    patchQuestion(draft, roundId, themeId, question.id, {
                      description: event.target.value,
                    }),
                  )
                }
                placeholder="Описание события (например: первый нажавший получает бонус)"
                aria-label="Описание модификатора"
                className={cn(
                  autoTextareaClass(!question.description.trim()),
                  "md:flex-1",
                )}
              />
              <input
                value={question.bonus}
                onChange={(event) =>
                  update((draft) =>
                    patchQuestion(draft, roundId, themeId, question.id, {
                      bonus: event.target.value,
                    }),
                  )
                }
                placeholder="Бонус ±"
                inputMode="numeric"
                aria-label="Бонус модификатора"
                className={cn(
                  controlClass(!isBonusValid(question.bonus)),
                  "w-28 shrink-0 text-center font-bernier text-xl",
                )}
              />
            </>
          ) : (
            <>
              <AutoTextarea
                value={question.question}
                onChange={(event) =>
                  update((draft) =>
                    patchQuestion(draft, roundId, themeId, question.id, {
                      question: event.target.value,
                    }),
                  )
                }
                placeholder={
                  question.kind === "cat"
                    ? "Текст вопроса (получит соперник)"
                    : "Текст вопроса"
                }
                aria-label="Текст вопроса"
                className={cn(
                  autoTextareaClass(!question.question.trim()),
                  "md:flex-1",
                )}
              />
              <AutoTextarea
                value={question.answer}
                onChange={(event) =>
                  update((draft) =>
                    patchQuestion(draft, roundId, themeId, question.id, {
                      answer: event.target.value,
                    }),
                  )
                }
                placeholder="Правильный ответ"
                aria-label="Правильный ответ"
                className={cn(
                  autoTextareaClass(!question.answer.trim()),
                  "md:w-72 md:shrink-0",
                )}
              />
            </>
          )}
        </div>
      )}
    </Reorder.Item>
  );
};

// ===== Карточка темы =====

interface ThemeCardProps {
  theme: DraftTheme;
  roundId: string;
  collapsed: boolean;
  problemsCount: number;
  problemsById: Record<string, number>;
  collapsedIds: Set<string>;
  update: Update;
  toggle: (id: string) => void;
  registerRef: (id: string, el: HTMLElement | null) => void;
}

const ThemeCard: React.FC<ThemeCardProps> = ({
  theme,
  roundId,
  collapsed,
  problemsCount,
  problemsById,
  collapsedIds,
  update,
  toggle,
  registerRef,
}) => {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      value={theme}
      dragListener={false}
      dragControls={dragControls}
      ref={(el: HTMLElement | null) => registerRef(theme.id, el)}
      whileDrag={{
        scale: 1.01,
        boxShadow: "0 14px 36px rgba(0, 0, 0, 0.45)",
        zIndex: 40,
        position: "relative",
      }}
      className={cn(
        "relative rounded-3xl border-2 border-dashed border-blue-400/40 p-3",
        problemsCount > 0 && "ring-1 ring-red-500/60",
      )}
    >
      <div
        className="flex cursor-pointer flex-wrap items-center gap-2"
        onClick={() => toggle(theme.id)}
      >
        <button
          className={gripButtonClass}
          title="Перетащите, чтобы поменять порядок тем"
          onClick={stop}
          onPointerDown={(event) => dragControls.start(event)}
        >
          <GripVertical size={20} />
        </button>

        <span className="text-xl text-blue-200">Тема:</span>

        <input
          value={theme.name}
          onChange={(event) =>
            update((draft) =>
              patchTheme(draft, roundId, theme.id, {
                name: event.target.value,
              }),
            )
          }
          onClick={stop}
          placeholder="Название темы"
          aria-label="Название темы"
          className={cn(
            controlClass(!theme.name.trim()),
            "max-w-xs flex-1 text-lg",
          )}
        />

        <span className="text-lg text-blue-200 opacity-70">
          {theme.questions.length} яч.
        </span>

        <div className="ml-auto flex items-center gap-1">
          <ProblemsBadge count={problemsCount} />
          <ToggleChevron open={!collapsed} onClick={() => toggle(theme.id)} />
          <button
            onClick={(event) => {
              stop(event);
              update((draft) => removeTheme(draft, roundId, theme.id));
            }}
            title="Удалить тему"
            className={deleteButtonClass}
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="mt-3">
          <Reorder.Group
            axis="y"
            values={theme.questions}
            onReorder={(order) =>
              update((draft) =>
                reorderQuestions(draft, roundId, theme.id, order),
              )
            }
            className="flex flex-col gap-3"
          >
            {theme.questions.map((question) => (
              <QuestionCard
                key={question.id}
                question={question}
                roundId={roundId}
                themeId={theme.id}
                collapsed={collapsedIds.has(question.id)}
                problemsCount={problemsById[question.id] ?? 0}
                update={update}
                toggle={toggle}
                registerRef={registerRef}
              />
            ))}
          </Reorder.Group>

          <button
            onClick={() =>
              update((draft) => addQuestion(draft, roundId, theme.id))
            }
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-blue-400/50 py-2 text-xl text-blue-200 transition-colors hover:bg-blue-700/40"
          >
            <Plus size={20} />
            Добавить ячейку
          </button>
        </div>
      )}
    </Reorder.Item>
  );
};

// ===== Карточка раунда (в поле виден только активный раунд) =====

interface RoundCardProps {
  round: DraftRound;
  index: number;
  total: number;
  problemsCount: number;
  problemsById: Record<string, number>;
  collapsedIds: Set<string>;
  update: Update;
  toggle: (id: string) => void;
  registerRef: (id: string, el: HTMLElement | null) => void;
}

const RoundCard: React.FC<RoundCardProps> = ({
  round,
  index,
  total,
  problemsCount,
  problemsById,
  collapsedIds,
  update,
  toggle,
  registerRef,
}) => {
  const isAuction = round.type === "auction";
  const totalCells = round.themes.reduce(
    (sum, theme) => sum + theme.questions.length,
    0,
  );

  return (
    <div
      ref={(el: HTMLElement | null) => registerRef(round.id, el)}
      className={cn(
        "rounded-3xl bg-blue-900 p-4 shadow-xl",
        problemsCount > 0 && "ring-2 ring-red-500/70",
      )}
    >
      {/* Шапка раунда */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={round.name}
          onChange={(event) =>
            update((draft) =>
              patchRound(draft, round.id, { name: event.target.value }),
            )
          }
          placeholder="Название раунда"
          aria-label="Название раунда"
          className={cn(
            controlClass(!round.name.trim()),
            "max-w-sm flex-1 text-xl font-bernier",
          )}
        />

        <span
          className={cn(
            "flex h-10 items-center rounded-xl px-3 text-sm text-white",
            isAuction ? "bg-amber-600" : "bg-blue-600",
          )}
        >
          {ROUND_TYPE_LABELS[round.type]}
        </span>

        <span className="text-lg text-blue-200 opacity-70">
          {isAuction
            ? "финальный"
            : `${round.themes.length} тем · ${totalCells} ячеек`}
        </span>

        <div className="ml-auto flex items-center gap-1">
          <ProblemsBadge count={problemsCount} />
          <button
            onClick={() => update((draft) => moveRound(draft, round.id, -1))}
            disabled={index === 0}
            title="Переставить раунд выше"
            className={iconButtonClass}
          >
            <ArrowUp size={18} />
          </button>
          <button
            onClick={() => update((draft) => moveRound(draft, round.id, 1))}
            disabled={index === total - 1}
            title="Переставить раунд ниже"
            className={iconButtonClass}
          >
            <ArrowDown size={18} />
          </button>
          <button
            onClick={() => update((draft) => removeRound(draft, round.id))}
            title="Удалить раунд"
            className={deleteButtonClass}
          >
            <Trash2 size={20} />
          </button>
        </div>
      </div>

      {/* Тело раунда */}
      <div className="mt-4 space-y-4">
        <div className="flex flex-wrap gap-2">
          {ROUND_TYPES.map((type) => (
            <button
              key={type}
              onClick={() =>
                update((draft) => patchRound(draft, round.id, { type }))
              }
              className={cn(
                "flex h-10 items-center gap-2 rounded-xl px-4 text-sm text-white transition-colors",
                round.type === type
                  ? "bg-blue-500"
                  : "bg-blue-950/60 hover:bg-blue-800",
              )}
            >
              {type === "auction" && <Gavel size={16} />}
              {ROUND_TYPE_LABELS[type]}
            </button>
          ))}
        </div>

        {isAuction ? (
          <div className="space-y-3 rounded-3xl border-2 border-amber-400/40 p-4">
            <p className="text-lg text-blue-200">
              Финальный раунд: команды делают ставки (0…баланс) и письменно
              отвечают на один вопрос.
            </p>
            <AutoTextarea
              value={round.question}
              onChange={(event) =>
                update((draft) =>
                  patchRound(draft, round.id, {
                    question: event.target.value,
                  }),
                )
              }
              placeholder="Вопрос аукциона"
              aria-label="Вопрос аукциона"
              className={cn(
                autoTextareaClass(!round.question.trim()),
                "text-xl",
              )}
            />
            <AutoTextarea
              value={round.answer}
              onChange={(event) =>
                update((draft) =>
                  patchRound(draft, round.id, {
                    answer: event.target.value,
                  }),
                )
              }
              placeholder="Правильный ответ"
              aria-label="Ответ аукциона"
              className={cn(autoTextareaClass(!round.answer.trim()), "text-xl")}
            />
          </div>
        ) : (
          <>
            <Reorder.Group
              axis="y"
              values={round.themes}
              onReorder={(order) =>
                update((draft) => reorderThemes(draft, round.id, order))
              }
              className="flex flex-col gap-4"
            >
              {round.themes.map((theme) => (
                <ThemeCard
                  key={theme.id}
                  theme={theme}
                  roundId={round.id}
                  collapsed={collapsedIds.has(theme.id)}
                  problemsCount={problemsById[theme.id] ?? 0}
                  problemsById={problemsById}
                  collapsedIds={collapsedIds}
                  update={update}
                  toggle={toggle}
                  registerRef={registerRef}
                />
              ))}
            </Reorder.Group>

            <button
              onClick={() => update((draft) => addTheme(draft, round.id))}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-blue-300/40 py-3 text-2xl text-blue-100 transition-colors hover:bg-blue-800/40"
            >
              <Plus size={24} />
              Добавить тему
            </button>
          </>
        )}
      </div>
    </div>
  );
};

// ===== Дерево навигации (сайдбар) =====

interface TreeProps {
  draft: DraftContent;
  activeRoundIndex: number;
  activeId: string | null;
  problemsById: Record<string, number>;
  onGoToRound: (index: number) => void;
  onGoToTheme: (roundIndex: number, themeId: string) => void;
  onReorderRounds: (regular: DraftRound[]) => void;
  onCollapseAll: () => void;
  onExpandAll: () => void;
  onAddRound: () => void;
  onAddAuctionRound: () => void;
}

/** Строка раунда в дереве: перетаскивается за ручку (кроме аукциона) */
const SidebarRoundItem: React.FC<{
  round: DraftRound;
  index: number;
  active: boolean;
  problemsCount: number;
  onGoToRound: (index: number) => void;
  children?: React.ReactNode;
}> = ({ round, index, active, problemsCount, onGoToRound, children }) => {
  const dragControls = useDragControls();
  const isAuction = round.type === "auction";

  return (
    <div>
      <div
        onClick={() => onGoToRound(index)}
        className={cn(
          "flex w-full cursor-pointer items-center gap-2 rounded-xl px-2 py-2 text-left text-lg transition-colors",
          active
            ? "bg-blue-600 text-white"
            : "text-blue-100 hover:bg-blue-800/60",
        )}
      >
        {isAuction ? (
          <span className="flex size-7 shrink-0 items-center justify-center text-amber-400">
            <Gavel size={18} />
          </span>
        ) : (
          <button
            className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-blue-400 transition-colors hover:bg-blue-800 hover:text-blue-200 active:cursor-grabbing"
            title="Перетащите, чтобы поменять порядок раундов"
            onClick={stop}
            onPointerDown={(event) => dragControls.start(event)}
          >
            <GripVertical size={16} />
          </button>
        )}

        <span className="truncate">
          {round.name.trim() || `Раунд ${index + 1}`}
        </span>

        <span className="ml-auto shrink-0 rounded-md bg-blue-800 px-1.5 text-sm text-blue-300">
          {isAuction
            ? "1"
            : round.themes.reduce(
                (sum, theme) => sum + theme.questions.length,
                0,
              )}
        </span>
        <ProblemsBadge count={problemsCount} />
      </div>

      {!isAuction && children}
    </div>
  );
};

/** Обёртка для Reorder.Item строки раунда (только обычные раунды) */
const DraggableRoundRow: React.FC<{
  round: DraftRound;
  index: number;
  active: boolean;
  problemsCount: number;
  onGoToRound: (index: number) => void;
  children: React.ReactNode;
}> = ({ round, index, active, problemsCount, onGoToRound, children }) => {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      value={round}
      dragListener={false}
      dragControls={dragControls}
      whileDrag={{
        scale: 1.02,
        boxShadow: "0 10px 26px rgba(0, 0, 0, 0.45)",
        zIndex: 40,
        position: "relative",
      }}
    >
      <div
        onClick={() => onGoToRound(index)}
        className={cn(
          "flex w-full cursor-pointer items-center gap-2 rounded-xl px-2 py-2 text-left text-lg transition-colors",
          active
            ? "bg-blue-600 text-white"
            : "text-blue-100 hover:bg-blue-800/60",
        )}
      >
        <button
          className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-blue-400 transition-colors hover:bg-blue-800 hover:text-blue-200 active:cursor-grabbing"
          title="Перетащите, чтобы поменять порядок раундов"
          onClick={stop}
          onPointerDown={(event) => dragControls.start(event)}
        >
          <GripVertical size={16} />
        </button>

        <Layers className="shrink-0 text-blue-400" size={18} />

        <span className="truncate">
          {round.name.trim() || `Раунд ${index + 1}`}
        </span>

        <span className="ml-auto shrink-0 rounded-md bg-blue-800 px-1.5 text-sm text-blue-300">
          {round.themes.reduce((sum, theme) => sum + theme.questions.length, 0)}
        </span>
        <ProblemsBadge count={problemsCount} />
      </div>

      {children}
    </Reorder.Item>
  );
};

const ThemeTreeButton: React.FC<{
  theme: DraftTheme;
  themeIndex: number;
  active: boolean;
  onClick: () => void;
  problemsCount: number;
}> = ({ theme, themeIndex, active, onClick, problemsCount }) => (
  <button
    onClick={onClick}
    className={cn(
      "flex w-full items-center gap-2 rounded-xl px-3 py-2 pl-8 text-left text-base text-blue-100 transition-colors",
      active ? "bg-blue-600 text-white" : "hover:bg-blue-800/60",
    )}
  >
    <span className="truncate">
      {theme.name.trim() || `Тема ${themeIndex + 1}`}
    </span>
    <span className="ml-auto shrink-0 rounded-md bg-blue-800 px-1.5 text-sm text-blue-300">
      {theme.questions.length}
    </span>
    <ProblemsBadge count={problemsCount} />
  </button>
);

const SidebarTree: React.FC<TreeProps> = ({
  draft,
  activeRoundIndex,
  activeId,
  problemsById,
  onGoToRound,
  onGoToTheme,
  onReorderRounds,
  onCollapseAll,
  onExpandAll,
  onAddRound,
  onAddAuctionRound,
}) => {
  const regularRounds = draft.rounds.filter(
    (round) => round.type === "regular",
  );
  const auctionRounds = draft.rounds.filter(
    (round) => round.type === "auction",
  );

  return (
    <nav className="rounded-3xl bg-blue-900 p-4 shadow-xl">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-2xl text-blue-200">Структура</h2>
        <div className="flex gap-1">
          <button
            onClick={onCollapseAll}
            title="Свернуть всё"
            className={iconButtonClass}
          >
            <ChevronsDownUp size={18} />
          </button>
          <button
            onClick={onExpandAll}
            title="Развернуть всё"
            className={iconButtonClass}
          >
            <ChevronsUpDown size={18} />
          </button>
        </div>
      </div>

      <div className="space-y-1">
        {/* Обычные раунды: перетаскиваются за ручку */}
        <Reorder.Group
          axis="y"
          values={regularRounds}
          onReorder={onReorderRounds}
          className="space-y-1"
        >
          {regularRounds.map((round) => {
            const index = draft.rounds.indexOf(round);
            return (
              <DraggableRoundRow
                key={round.id}
                round={round}
                index={index}
                active={activeRoundIndex === index && activeId === round.id}
                problemsCount={problemsById[round.id] ?? 0}
                onGoToRound={onGoToRound}
              >
                <div className="space-y-1">
                  {round.themes.map((theme, themeIndex) => (
                    <ThemeTreeButton
                      key={theme.id}
                      theme={theme}
                      themeIndex={themeIndex}
                      active={activeId === theme.id}
                      problemsCount={problemsById[theme.id] ?? 0}
                      onClick={() => onGoToTheme(index, theme.id)}
                    />
                  ))}
                </div>
              </DraggableRoundRow>
            );
          })}
        </Reorder.Group>

        {/* Аукцион — всегда последним, без перетаскивания */}
        {auctionRounds.map((round) => {
          const index = draft.rounds.indexOf(round);
          return (
            <SidebarRoundItem
              key={round.id}
              round={round}
              index={index}
              active={activeRoundIndex === index && activeId === round.id}
              problemsCount={problemsById[round.id] ?? 0}
              onGoToRound={onGoToRound}
            />
          );
        })}
      </div>

      <div className="mt-4 space-y-2">
        <button
          onClick={onAddRound}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-blue-400/50 py-2 text-lg text-blue-200 transition-colors hover:bg-blue-700/40"
        >
          <Plus size={18} />
          Добавить раунд
        </button>
        <button
          onClick={onAddAuctionRound}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-400/50 py-2 text-lg text-amber-200 transition-colors hover:bg-amber-700/30"
        >
          <Gavel size={18} />
          Раунд-аукцион
        </button>
      </div>
    </nav>
  );
};

// ===== Страница редактора =====

const EDITOR_MAX_WIDTH = "max-w-[1400px]";

export const EditorPage: React.FC = () => {
  const navigate = useNavigate();
  const { view } = useGameSocket("host");
  const phase = (view as HostState | null)?.phase ?? null;

  const [draft, setDraft] = useState<DraftContent | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Аккордеоны тем и ячеек: по умолчанию всё раскрыто
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  // Активный раунд (в поле виден только он) и подсветка в дереве
  const [activeRoundIndex, setActiveRoundIndex] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null);
  const itemRefs = useRef(new Map<string, HTMLElement>());

  const registerRef = useCallback(
    (id: string, el: HTMLElement | null): void => {
      if (el) {
        itemRefs.current.set(id, el);
      } else {
        itemRefs.current.delete(id);
      }
    },
    [],
  );

  const toggle = useCallback((id: string): void => {
    setCollapsedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const allIds = useMemo(() => {
    const ids: string[] = [];
    for (const round of draft?.rounds ?? []) {
      for (const theme of round.themes) {
        ids.push(theme.id);
        for (const question of theme.questions) {
          ids.push(question.id);
        }
      }
    }
    return ids;
  }, [draft]);

  // Не даём активному раунду выйти за границы списка
  useEffect(() => {
    if (draft && activeRoundIndex >= draft.rounds.length) {
      setActiveRoundIndex(Math.max(0, draft.rounds.length - 1));
    }
  }, [draft, activeRoundIndex]);

  // Отложенный скролл к карточке (после переключения активного раунда)
  useEffect(() => {
    if (!pendingScrollId) {
      return;
    }
    const element = itemRefs.current.get(pendingScrollId);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
      setPendingScrollId(null);
    }
  }, [pendingScrollId, draft, activeRoundIndex]);

  useEffect(() => {
    let cancelled = false;
    fetchContent()
      .then((content: GameContent) => {
        if (!cancelled) {
          setDraft(toDraft(content));
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : String(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Предупреждение при закрытии вкладки с несохранёнными правками
  useEffect(() => {
    if (!dirty) {
      return;
    }
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const update: Update = useCallback((fn) => {
    setDraft((current) => (current ? fn(current) : current));
    setDirty(true);
    setSaved(false);
    setSaveError(null);
  }, []);

  const validation = useMemo(
    () =>
      draft
        ? validateDraft(draft)
        : { valid: true, problems: [], problemsById: {} },
    [draft],
  );

  const gameRunning = phase !== null && phase !== "lobby";
  const canSave = validation.valid && !saving && !gameRunning;

  const goToRound = useCallback(
    (index: number): void => {
      setActiveRoundIndex(index);
      const round = draft?.rounds[index];
      if (round) {
        setActiveId(round.id);
        setPendingScrollId(round.id);
      }
    },
    [draft],
  );

  const goToTheme = useCallback((roundIndex: number, themeId: string): void => {
    setActiveRoundIndex(roundIndex);
    setActiveId(themeId);
    setCollapsedIds((current) => {
      const next = new Set(current);
      next.delete(themeId);
      return next;
    });
    setPendingScrollId(themeId);
  }, []);

  const handleReorderRounds = useCallback(
    (regular: DraftRound[]): void => {
      // Аукцион всегда остаётся последним
      update((current) => {
        const auctions = current.rounds.filter(
          (round) => round.type === "auction",
        );
        return reorderRounds([...regular, ...auctions]);
      });
    },
    [update],
  );

  const handleAddRound = useCallback((): void => {
    const newIndex = draft ? draft.rounds.length : 0;
    update(addRound);
    setActiveRoundIndex(newIndex);
    setPendingScrollId(null);
  }, [draft, update]);

  const handleAddAuctionRound = useCallback((): void => {
    const newIndex = draft ? draft.rounds.length : 0;
    update(addAuctionRound);
    setActiveRoundIndex(newIndex);
    setPendingScrollId(null);
  }, [draft, update]);

  const handleBack = () => {
    if (
      dirty &&
      !window.confirm("Есть несохранённые изменения. Выйти без сохранения?")
    ) {
      return;
    }
    navigate("/");
  };

  const handleSave = async () => {
    if (!draft || !validation.valid || saving) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await saveContent(fromDraft(draft));
      setDirty(false);
      setSaved(true);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <div className="relative z-20 flex h-screen items-center justify-center bg-blue-950 p-8">
        <div className="max-w-lg space-y-4 rounded-3xl bg-blue-900 p-10 text-center text-white shadow-2xl">
          <h1 className="font-bernier text-4xl">Редактор вопросов</h1>
          <p className="text-xl text-red-300">{loadError}</p>
          <button
            onClick={() => navigate("/")}
            className="rounded-2xl bg-gray-600 px-6 py-3 text-xl transition-colors hover:bg-gray-500"
          >
            ← К игре
          </button>
        </div>
      </div>
    );
  }

  if (draft === null) {
    return (
      <div className="relative z-20 flex h-screen items-center justify-center bg-blue-950 p-8">
        <div className="font-bernier rounded-3xl bg-blue-900 px-10 py-6 text-4xl text-white shadow-2xl">
          Загрузка вопросов…
        </div>
      </div>
    );
  }

  const activeRound = draft.rounds[activeRoundIndex] ?? draft.rounds[0];

  return (
    <div className="relative z-20 flex h-screen flex-col bg-blue-950">
      {/* Панель действий — во всю ширину */}
      <div className="shrink-0 border-b-2 border-blue-900 bg-blue-900/95 px-6 py-3 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={handleBack}
              className="flex h-10 items-center gap-2 rounded-xl bg-gray-600 px-4 text-lg text-white transition-colors hover:bg-gray-500"
            >
              <ArrowLeft size={22} />К игре
            </button>
            <h1 className="font-bernier text-3xl text-white">
              Редактор вопросов
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {gameRunning && (
              <span className="flex h-10 items-center rounded-2xl bg-red-600/80 px-4 text-lg text-white">
                Игра идёт — сначала сбросьте её
              </span>
            )}
            {saved && (
              <span className="text-xl text-green-300">
                Сохранено ✓ (файл questions.yml)
              </span>
            )}
            {saveError && (
              <span
                className="max-w-sm truncate text-xl text-red-300"
                title={saveError}
              >
                {saveError}
              </span>
            )}
            <button
              onClick={handleSave}
              disabled={!canSave}
              className="flex h-10 items-center gap-3 rounded-xl bg-green-600 px-5 text-xl text-white shadow-lg transition-colors hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Save size={24} />
              {saving ? "Сохранение…" : "Сохранить"}
            </button>
          </div>
        </div>
      </div>

      {/* Сайдбар + контент — центрированная колонка ограниченной ширины */}
      <div className="flex min-h-0 flex-1 justify-center overflow-hidden">
        <div
          className={cn(
            "flex w-full flex-1 flex-col overflow-hidden md:flex-row",
            EDITOR_MAX_WIDTH,
          )}
        >
          <motion.div
            className="max-h-48 shrink-0 overflow-y-auto p-4 md:max-h-full md:w-[30%]"
            layoutScroll
          >
            <SidebarTree
              draft={draft}
              activeRoundIndex={activeRoundIndex}
              activeId={activeId}
              problemsById={validation.problemsById}
              onGoToRound={goToRound}
              onGoToTheme={goToTheme}
              onReorderRounds={handleReorderRounds}
              onCollapseAll={() => setCollapsedIds(new Set(allIds))}
              onExpandAll={() => setCollapsedIds(new Set())}
              onAddRound={handleAddRound}
              onAddAuctionRound={handleAddAuctionRound}
            />
          </motion.div>

          <motion.main className="flex-1 overflow-y-auto p-6" layoutScroll>
            {/* Ошибки валидации */}
            {!validation.valid && (
              <div className="mb-6 space-y-2 rounded-3xl bg-red-600/90 p-6 px-8 text-white shadow-xl">
                <div className="text-2xl">
                  Исправьте ошибки перед сохранением (
                  {validation.problems.length}):
                </div>
                <ul className="max-h-40 list-inside list-disc space-y-1 overflow-auto text-lg">
                  {validation.problems.slice(0, 30).map((problem) => (
                    <li key={problem}>{problem}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Активный раунд */}
            {activeRound && (
              <RoundCard
                key={activeRound.id}
                round={activeRound}
                index={Math.max(0, draft.rounds.indexOf(activeRound))}
                total={draft.rounds.length}
                problemsCount={validation.problemsById[activeRound.id] ?? 0}
                problemsById={validation.problemsById}
                collapsedIds={collapsedIds}
                update={update}
                toggle={toggle}
                registerRef={registerRef}
              />
            )}

            <div className="pb-6" />
          </motion.main>
        </div>
      </div>
    </div>
  );
};
