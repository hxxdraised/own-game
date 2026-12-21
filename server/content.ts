import fs from "node:fs";
import yaml from "js-yaml";
import type {
  GameContent,
  QuestionContent,
  QuestionKind,
  RoundContent,
  RoundType,
} from "../src/types/game";

interface RawQuestion {
  /** Ключ «type» — в YAML, «kind» — в нормализованном JSON из редактора */
  type?: string;
  kind?: string;
  price: number;
  question: string;
  answer: string;
  description?: string;
  bonus?: number;
}

interface RawTheme {
  name: string;
  questions: RawQuestion[];
}

interface RawRound {
  name: string;
  type?: string;
  themes?: RawTheme[];
  question?: string;
  answer?: string;
}

interface RawContent {
  rounds: RawRound[];
}

const QUESTION_KINDS: QuestionKind[] = ["question", "modifier", "cat"];
const ROUND_TYPES: RoundType[] = ["regular", "auction"];

function requireNonEmptyString(value: unknown, path: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${path}: ожидается непустая строка`);
  }
  return value.trim();
}

function requirePositiveIntPrice(value: unknown, path: string): number {
  const price = Number(value);
  if (!Number.isInteger(price) || price <= 0) {
    throw new Error(
      `${path}: цена должна быть целым числом больше нуля (получено: ${JSON.stringify(value)})`,
    );
  }
  return price;
}

function validateQuestion(raw: unknown, path: string): QuestionContent {
  if (!raw || typeof raw !== "object") {
    throw new Error(`${path}: ожидается объект`);
  }
  const question = raw as RawQuestion;
  const kindRaw = question.kind ?? question.type ?? "question";
  if (!QUESTION_KINDS.includes(kindRaw as QuestionKind)) {
    throw new Error(
      `${path}.type: ожидается один из ${QUESTION_KINDS.join("/")}`,
    );
  }
  const kind = kindRaw as QuestionKind;
  const price = requirePositiveIntPrice(question.price, `${path}.price`);

  if (kind === "modifier") {
    const description = requireNonEmptyString(
      question.description,
      `${path}.description`,
    );
    const bonus = Number(question.bonus);
    if (!Number.isInteger(bonus) || bonus === 0) {
      throw new Error(
        `${path}.bonus: бонус должен быть целым числом, не равным нулю (получено: ${JSON.stringify(question.bonus)})`,
      );
    }
    return { kind, price, question: "", answer: "", description, bonus };
  }

  return {
    kind,
    price,
    question: requireNonEmptyString(question.question, `${path}.question`),
    answer: requireNonEmptyString(question.answer, `${path}.answer`),
    description: "",
    bonus: null,
  };
}

function validateRound(raw: unknown, index: number): RoundContent {
  if (!raw || typeof raw !== "object") {
    throw new Error(`rounds[${index}]: ожидается объект`);
  }
  const round = raw as RawRound;
  const name = requireNonEmptyString(round.name, `rounds[${index}].name`);
  const typeRaw = round.type ?? "regular";
  if (!ROUND_TYPES.includes(typeRaw as RoundType)) {
    throw new Error(
      `rounds[${index}].type: ожидается ${ROUND_TYPES.join("/")} (получено: ${JSON.stringify(typeRaw)})`,
    );
  }

  if (typeRaw === "auction") {
    return {
      name,
      type: "auction",
      themes: [],
      question: requireNonEmptyString(
        round.question,
        `rounds[${index}].question`,
      ),
      answer: requireNonEmptyString(round.answer, `rounds[${index}].answer`),
    };
  }

  if (!Array.isArray(round.themes) || round.themes.length === 0) {
    throw new Error(`rounds[${index}]: ожидается непустой список themes`);
  }
  return {
    name,
    type: "regular",
    themes: round.themes.map((theme, themeIndex) => {
      const themePath = `rounds[${index}].themes[${themeIndex}]`;
      if (
        !theme ||
        !Array.isArray(theme.questions) ||
        theme.questions.length === 0
      ) {
        throw new Error(`${themePath}: ожидается непустой список questions`);
      }
      return {
        name: requireNonEmptyString(theme.name, `${themePath}.name`),
        questions: theme.questions.map((question, questionIndex) =>
          validateQuestion(
            question,
            `${themePath}.questions[${questionIndex}]`,
          ),
        ),
      };
    }),
    question: "",
    answer: "",
  };
}

/** Валидация структуры контента (исходник — YAML-файл или JSON из редактора) */
export function validateContent(raw: unknown): GameContent {
  const data = raw as RawContent | null;
  if (!data || !Array.isArray(data.rounds) || data.rounds.length === 0) {
    throw new Error("questions: ожидается непустой список rounds");
  }
  return {
    rounds: data.rounds.map((round, index) => validateRound(round, index)),
  };
}

/** Загружает и валидирует public/questions.yml */
export function loadContent(filePath: string): GameContent {
  let text: string;
  try {
    text = fs.readFileSync(filePath, "utf-8");
  } catch {
    throw new Error(`Не найден файл вопросов: ${filePath}`);
  }

  let raw: unknown;
  try {
    raw = yaml.load(text);
  } catch (error) {
    throw new Error(
      `Ошибка разбора questions.yml: ${(error as Error).message}`,
    );
  }

  return validateContent(raw);
}

/**
 * Сериализация контента в YAML.
 * lineWidth: -1 — не переносить длинные русские строки.
 * Комментарии из исходного файла не сохраняются (это документировано).
 */
export function serializeContent(content: GameContent): string {
  return yaml.dump(content, {
    lineWidth: -1,
    noRefs: true,
    sortKeys: false,
  });
}
