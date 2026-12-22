# «Своя игра»

Веб-приложение для проведения игры «Своя игра» офлайн: экран ведущего на ноутбуке/проекторе + пульты-баззеры капитанов на смартфонах (локальная сеть, интернет не нужен).

## Как это работает

- **Экран ведущего** (`/`) — лобби с QR-кодом, доска тем × цен, вопросы, судейство, итоги + **редактор вопросов** с сохранением в `public/questions.yml`
- **Пульты капитанов** (`/controller?t=…`) — подключение по QR со смартфона: большая кнопка «ОТВЕЧАТЬ» + текущий счёт. Кто первый нажал — определяется на сервере.
- **Node-сервер** — хранит состояние игры (команды, счёт, базз): обновление страницы ведущего или телефона ничего не сбрасывает.

## Быстрый старт

### Просто играть

Установите зависимости один раз и соберите:

```bash
npm install
npm run build
powershell scripts\copy-node-runtime.ps1   # портативный node.exe в runtime\
```

Дальше — **START.bat** на любом Windows-ПК (Node.js и npm не нужны, папка переносится копированием — см. ИНСТРУКЦИЯ.md).

### Разработка

```bash
npm run dev
```

- Экран ведущего: http://localhost:5173
- Игровой сервер: http://localhost:8080

## Сборка и запуск «на мероприятии»

```bash
npm run build
npm start        # или START.bat — сервер + браузер
```

Телефоны и ноутбук должны быть в одной Wi-Fi сети. Подробности — в [ИНСТРУКЦИЯ.md](./ИНСТРУКЦИЯ.md).

## Автоматические релизы (CI)

- **пуш в `main`** — собирает ZIP-артефакт `own-game-win-portable` во вкладке [Actions](https://github.com/hxxdraised/own-game/actions) (хранится 30 дней)
- **тег `v*`** (например, `git tag v0.2.0 && git push origin v0.2.0`) — создаёт [GitHub Release](https://github.com/hxxdraised/own-game/releases) с вложенным `own-game-vX.Y.Z-win-portable.zip` и авто-заметками
- вручную — кнопка «Run workflow» в Actions

В ZIP — портативная сборка: `dist`, `server-dist`, `public`, `runtime/node.exe`, `START.bat`, `README`, `ИНСТРУКЦИЯ`. Распаковать на любой Windows-ПК и запустить `START.bat` — Node.js и npm не нужны (портативный Node скачивается CI с nodejs.org, версия закреплена в `.github/workflows/release.yml`).

## Процесс разработки

Работа идёт в ветке **`dev`**. Изменения попадают в `main` через Pull Request
([compare `main...dev`](https://github.com/hxxdraised/own-game/compare/main...dev)) —
CI проверяет сборку прямо в PR. После мержа:

- пуш в `main` (мерж PR) → свежий ZIP-артефакт во вкладке Actions;
- релиз — тегом с `main`:

```bash
git checkout main && git pull
git tag v0.2.0
git push origin v0.2.0
```

## Содержимое игры

Вопросы, темы и раунды задаются в `public/questions.yml`.

## Сквозные тесты

```bash
npm start              # в одном терминале
npm run smoke          # в другом: игровой протокол (базз, судейство, раунды)
npm run smoke:content  # редактор вопросов (GET/POST /api/content, блокировки)
```

## Технологии

React 18 · TypeScript · Vite · React Router · Tailwind CSS + HeroUI · framer-motion · js-yaml · Express + ws

## Структура проекта

```
own-game/
├── public/            # кастомизация: вопросы, фоны, звуки, шрифты
├── server/            # игровой сервер (Express + WebSocket)
├── scripts/           # smoke-тесты: игровой протокол и API редактора
├── src/
│   ├── components/
│   │   ├── host/      # экраны ведущего: лобби, доска, вопрос, ответ, финал
│   │   ├── controller/# пульт капитана
│   │   └── editor/    # редактор вопросов
│   ├── constants/     # лимиты игры
│   ├── hooks/         # useGameSocket — связь с сервером
│   ├── types/         # общие типы клиента и сервера
│   └── utils/         # звуки, API-клиент
├── ПЛАН.md            # план разработки и архитектура
└── START.bat          # запуск собранного приложения
```
