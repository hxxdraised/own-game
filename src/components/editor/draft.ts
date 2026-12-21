import type { GameContent, QuestionKind, RoundType } from "../../types/game";

// ===== Модель черновика редактора =====
// Отличается от GameContent стабильными id (для React-ключей, дерева
// и аккордеонов) и строковыми значениями чисел.

export interface DraftQuestion {
  id: string;
  kind: QuestionKind;
  price: string;
  question: string;
  answer: string;
  description: string;
  bonus: string;
}

export interface DraftTheme {
  id: string;
  name: string;
  questions: DraftQuestion[];
}

export interface DraftRound {
  id: string;
  name: string;
  type: RoundType;
  question: string;
  answer: string;
  themes: DraftTheme[];
}

export interface DraftContent {
  rounds: DraftRound[];
}

export interface DraftValidation {
  valid: boolean;
  problems: string[];
  /** Количество ошибок по id карточки — для бейджей в дереве и на карточках */
  problemsById: Record<string, number>;
}

let idCounter = 0;
const uid = (): string => `draft-${(idCounter += 1)}`;

export function isPriceValid(price: string): boolean {
  const trimmed = price.trim();
  return /^\d+$/.test(trimmed) && Number(trimmed) > 0;
}

export function isBonusValid(bonus: string): boolean {
  const trimmed = bonus.trim();
  return /^-?\d+$/.test(trimmed) && Number(trimmed) !== 0;
}

export const QUESTION_KIND_LABELS: Record<QuestionKind, string> = {
  question: "Вопрос",
  modifier: "Модификатор",
  cat: "Кот в мешке",
};

function newQuestion(price: string): DraftQuestion {
  return {
    id: uid(),
    kind: "question",
    price,
    question: "",
    answer: "",
    description: "",
    bonus: "",
  };
}

function newTheme(): DraftTheme {
  return { id: uid(), name: "Новая тема", questions: [newQuestion("100")] };
}

function nextPrice(questions: DraftQuestion[]): string {
  const lastValid = [...questions]
    .reverse()
    .find((question) => isPriceValid(question.price));
  if (!lastValid) return "100";
  return String(Number(lastValid.price) + 100);
}

export function toDraft(content: GameContent): DraftContent {
  return {
    rounds: content.rounds.map((round) => ({
      id: uid(),
      name: round.name,
      type: round.type,
      question: round.type === "auction" ? round.question : "",
      answer: round.type === "auction" ? round.answer : "",
      themes: round.themes.map((theme) => ({
        id: uid(),
        name: theme.name,
        questions: theme.questions.map((question) => ({
          id: uid(),
          kind: question.kind,
          price: String(question.price),
          question: question.question,
          answer: question.answer,
          description: question.description,
          bonus: question.bonus == null ? "" : String(question.bonus),
        })),
      })),
    })),
  };
}

export function fromDraft(draft: DraftContent): GameContent {
  return {
    rounds: draft.rounds.map((round) => {
      if (round.type === "auction") {
        return {
          name: round.name.trim(),
          type: "auction",
          themes: [],
          question: round.question.trim(),
          answer: round.answer.trim(),
        };
      }
      return {
        name: round.name.trim(),
        type: "regular",
        themes: round.themes.map((theme) => ({
          name: theme.name.trim(),
          questions: theme.questions.map((question) => ({
            kind: question.kind,
            price: Number(question.price.trim()),
            question:
              question.kind === "modifier" ? "" : question.question.trim(),
            answer: question.kind === "modifier" ? "" : question.answer.trim(),
            description:
              question.kind === "modifier" ? question.description.trim() : "",
            bonus:
              question.kind === "modifier"
                ? Number(question.bonus.trim())
                : null,
          })),
        })),
        question: "",
        answer: "",
      };
    }),
  };
}

export function validateDraft(draft: DraftContent): DraftValidation {
  const problems: string[] = [];
  const problemsById: Record<string, number> = {};
  const pushProblem = (id: string, message: string): void => {
    problems.push(message);
    problemsById[id] = (problemsById[id] ?? 0) + 1;
  };

  if (draft.rounds.length === 0) {
    problems.push("Нужен хотя бы один раунд");
  }
  draft.rounds.forEach((round, roundIndex) => {
    const roundLabel = round.name.trim() || `Раунд ${roundIndex + 1}`;
    if (!round.name.trim()) {
      pushProblem(round.id, `${roundLabel}: не задано название`);
    }

    if (round.type === "auction") {
      if (!round.question.trim()) {
        pushProblem(round.id, `${roundLabel} (аукцион): не задан вопрос`);
      }
      if (!round.answer.trim()) {
        pushProblem(round.id, `${roundLabel} (аукцион): не задан ответ`);
      }
      return;
    }

    if (round.themes.length === 0) {
      pushProblem(round.id, `${roundLabel}: нет ни одной темы`);
    }
    round.themes.forEach((theme, themeIndex) => {
      const themeLabel = theme.name.trim() || `Тема ${themeIndex + 1}`;
      if (!theme.name.trim()) {
        pushProblem(
          theme.id,
          `${roundLabel} → ${themeLabel}: не задано название`,
        );
      }
      if (theme.questions.length === 0) {
        pushProblem(theme.id, `${roundLabel} → ${themeLabel}: нет вопросов`);
      }
      theme.questions.forEach((question, questionIndex) => {
        const label = `${roundLabel} → ${themeLabel} → вопрос ${questionIndex + 1}`;
        const kindLabel = QUESTION_KIND_LABELS[question.kind];
        if (!isPriceValid(question.price)) {
          pushProblem(
            question.id,
            `${label} (${kindLabel}): цена — целое число больше нуля`,
          );
        }
        if (question.kind === "modifier") {
          if (!question.description.trim()) {
            pushProblem(
              question.id,
              `${label} (модификатор): не задано описание`,
            );
          }
          if (!isBonusValid(question.bonus)) {
            pushProblem(
              question.id,
              `${label} (модификатор): бонус — целое число, не равное нулю`,
            );
          }
        } else {
          if (!question.question.trim()) {
            pushProblem(
              question.id,
              `${label} (${kindLabel}): не задан вопрос`,
            );
          }
          if (!question.answer.trim()) {
            pushProblem(question.id, `${label} (${kindLabel}): не задан ответ`);
          }
        }
      });
    });
  });
  return { valid: problems.length === 0, problems, problemsById };
}

// ===== Структурные операции (чистые функции над черновиком) =====

const mapRound = (
  draft: DraftContent,
  roundId: string,
  fn: (round: DraftRound) => DraftRound,
): DraftContent => ({
  ...draft,
  rounds: draft.rounds.map((round) =>
    round.id === roundId ? fn(round) : round,
  ),
});

const mapTheme = (
  draft: DraftContent,
  roundId: string,
  themeId: string,
  fn: (theme: DraftTheme) => DraftTheme,
): DraftContent =>
  mapRound(draft, roundId, (round) => ({
    ...round,
    themes: round.themes.map((theme) =>
      theme.id === themeId ? fn(theme) : theme,
    ),
  }));

const mapQuestion = (
  draft: DraftContent,
  roundId: string,
  themeId: string,
  questionId: string,
  fn: (question: DraftQuestion) => DraftQuestion,
): DraftContent =>
  mapTheme(draft, roundId, themeId, (theme) => ({
    ...theme,
    questions: theme.questions.map((question) =>
      question.id === questionId ? fn(question) : question,
    ),
  }));

// ===== Порядок карточек =====

function move<T extends { id: string }>(
  items: T[],
  id: string,
  direction: -1 | 1,
): T[] {
  const index = items.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= items.length) {
    return items;
  }
  const copy = [...items];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}

/** Раунды переставляются кнопками: в основном поле виден только один раунд */
export function moveRound(
  draft: DraftContent,
  roundId: string,
  direction: -1 | 1,
): DraftContent {
  return { rounds: move(draft.rounds, roundId, direction) };
}

export function reorderRounds(rounds: DraftRound[]): DraftContent {
  return { rounds };
}

export function reorderThemes(
  draft: DraftContent,
  roundId: string,
  themes: DraftTheme[],
): DraftContent {
  return mapRound(draft, roundId, (round) => ({ ...round, themes }));
}

export function reorderQuestions(
  draft: DraftContent,
  roundId: string,
  themeId: string,
  questions: DraftQuestion[],
): DraftContent {
  return mapTheme(draft, roundId, themeId, (theme) => ({
    ...theme,
    questions,
  }));
}

// ===== Добавление / удаление =====

export function addRound(draft: DraftContent): DraftContent {
  return {
    rounds: [
      ...draft.rounds,
      {
        id: uid(),
        name: `Раунд ${draft.rounds.length + 1}`,
        type: "regular",
        question: "",
        answer: "",
        themes: [newTheme()],
      },
    ],
  };
}

export function addAuctionRound(draft: DraftContent): DraftContent {
  return {
    rounds: [
      ...draft.rounds,
      {
        id: uid(),
        name: "Аукцион",
        type: "auction",
        question: "",
        answer: "",
        themes: [],
      },
    ],
  };
}

export function addTheme(draft: DraftContent, roundId: string): DraftContent {
  return mapRound(draft, roundId, (round) => ({
    ...round,
    themes: [...round.themes, newTheme()],
  }));
}

export function addQuestion(
  draft: DraftContent,
  roundId: string,
  themeId: string,
): DraftContent {
  return mapTheme(draft, roundId, themeId, (theme) => ({
    ...theme,
    questions: [...theme.questions, newQuestion(nextPrice(theme.questions))],
  }));
}

export function removeRound(
  draft: DraftContent,
  roundId: string,
): DraftContent {
  return {
    rounds: draft.rounds.filter((round) => round.id !== roundId),
  };
}

export function removeTheme(
  draft: DraftContent,
  roundId: string,
  themeId: string,
): DraftContent {
  return mapRound(draft, roundId, (round) => ({
    ...round,
    themes: round.themes.filter((theme) => theme.id !== themeId),
  }));
}

export function removeQuestion(
  draft: DraftContent,
  roundId: string,
  themeId: string,
  questionId: string,
): DraftContent {
  return mapTheme(draft, roundId, themeId, (theme) => ({
    ...theme,
    questions: theme.questions.filter((question) => question.id !== questionId),
  }));
}

// ===== Правка полей =====

export function patchRound(
  draft: DraftContent,
  roundId: string,
  patch: Partial<Pick<DraftRound, "name" | "type" | "question" | "answer">>,
): DraftContent {
  return mapRound(draft, roundId, (round) => ({ ...round, ...patch }));
}

export function patchTheme(
  draft: DraftContent,
  roundId: string,
  themeId: string,
  patch: Partial<Pick<DraftTheme, "name">>,
): DraftContent {
  return mapTheme(draft, roundId, themeId, (theme) => ({
    ...theme,
    ...patch,
  }));
}

export function patchQuestion(
  draft: DraftContent,
  roundId: string,
  themeId: string,
  questionId: string,
  patch: Partial<
    Pick<
      DraftQuestion,
      "kind" | "price" | "question" | "answer" | "description" | "bonus"
    >
  >,
): DraftContent {
  return mapQuestion(draft, roundId, themeId, questionId, (question) => ({
    ...question,
    ...patch,
  }));
}
