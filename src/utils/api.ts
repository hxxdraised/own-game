import type { GameContent } from "../types/game";

/** Загрузить контент вопросов (для редактора) */
export async function fetchContent(): Promise<GameContent> {
  const response = await fetch("/api/content");
  if (!response.ok) {
    throw new Error(`Не удалось загрузить вопросы (${response.status})`);
  }
  return (await response.json()) as GameContent;
}

/** Сохранить контент вопросов в public/questions.yml */
export async function saveContent(content: GameContent): Promise<void> {
  const response = await fetch("/api/content", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(content),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(body?.error ?? `Не удалось сохранить (${response.status})`);
  }
}
