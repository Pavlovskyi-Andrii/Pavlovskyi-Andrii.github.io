# Сайт-визитка Андрея Павловского

Статический сайт-портфолио на двух языках (EN / UK) в двух темах (тёмная — основная, светлая — по кнопке):
главная с фото и кнопками под ним (резюме, GitHub, LinkedIn, Telegram, почта), год активности на GitHub,
проекты, спорт, фокус и навыки; отдельная страница на каждый проект и страница резюме `cv.html`
(кнопка «Сохранить в PDF»). Без фреймворков и зависимостей: Node собирает HTML из JSON.

Живой адрес: https://pavlovskyi-andrii.github.io

## Как добавить проект

1. Скопируй любой файл из `content/projects/`, например `mycast.json`, и назови его `<slug>.json`.
2. Заполни поля на двух языках (`en` и `uk`):
   - `slug` — короткое имя латиницей, из него будет адрес `projects/<slug>.html`;
   - `order` — место на главной (1 — первый); `icon` — имя иконки из `scripts/icons.json`;
   - `title`, `tagline`, `summary`, `status`, `statusKind` (`live`, `beta` или `dev`), `period`;
   - `links` — только **публичные** ссылки (`kind`: `site`, `repo` или `releases`);
   - `stack`, `facts`, `sections` (в разделе можно `body` — абзацы через пустую строку, `items` — список, `image` — `cover` или `scheme`).
3. Положи картинки в `static/img/projects/<slug>/`:
   - обязательно `cover-dark.webp`, `cover-light.webp` (1600×1200) и уменьшенные `cover-dark-sm.webp`, `cover-light-sm.webp` (960×720);
   - по желанию схему `scheme-dark.webp`, `scheme-light.webp`.
4. Сделай `git push` — через минуту проект появится на сайте.

## Что меняется в одном месте

- Фото: `static/img/photo.jpg` (квадрат, от 480×480).
- Имя, роль, заголовок, кнопки под фото (`contacts`), фокус, навыки, интересы, спортивные рекорды (`sports.records`): `content/site.json`.
  Чтобы добавить кнопку, например профиль на Кабанчике, допиши в `contacts` объект с `kind`, `icon`, `label`, `sub`, `url`.
- Резюме: `content/cv.json`.
- Свой домен: добавь в `content/site.json` поле `"cname": "example.com"`, затем укажи домен в настройках Pages.

## Активность на GitHub

Каждый день в 03:17 UTC GitHub Actions забирает календарь вкладов (`scripts/fetch-contributions.mjs`):
сначала со страницы профиля — ровно то, что видно на github.com, вместе с приватными вкладами, — а если не вышло,
через GraphQL API. Свежие данные коммитятся в `data/`, поэтому неудачный запрос не стирает старые.

## Спорт (Garmin)

Пока Garmin не подключён, в блоке «Спорт» показаны **демо-данные** с пометкой «Демо-дані». Подключить:

1. На своём компьютере: `pip install "garminconnect>=0.3.2"` и `python3 scripts/garmin-login.py` — вход в Garmin
   (с кодом подтверждения, если он включён). Скрипт напечатает токен.
2. GitHub → этот репозиторий → Settings → Secrets and variables → Actions → New repository secret:
   имя `GARMIN_TOKENS`, значение — напечатанный токен. Пароль на GitHub не хранится.
3. Actions → «Build and deploy» → Run workflow. Дальше тренировки обновляются каждый день.

Сохраняются только дата, вид спорта, длительность и дистанция — без GPS, пульса, названий и мест.
`garminconnect` — неофициальная библиотека; если Garmin снова поменяет вход и синхронизация остановится,
повтори шаг 1 или загрузи тренировки вручную: Garmin Connect (веб) → Активности → Экспорт CSV →
`node scripts/import-sports-csv.mjs Activities.csv` → `git push`.

Почему не Strava: по правилам Strava API данные пользователя можно показывать только ему самому,
а не посетителям сайта. Если часы Garmin синхронизируются со Strava, подключение Garmin всё равно даёт те же тренировки.

## Локально

```bash
node scripts/build.mjs
python3 -m http.server -d dist 8000   # открыть http://localhost:8000
```

## Хостинг

GitHub Pages из этого репозитория (`Pavlovskyi-Andrii.github.io`), сборка и выкладка — `.github/workflows/pages.yml`.
В настройках репозитория: Settings → Pages → Source: GitHub Actions.

Иконки — Lucide (ISC), подмножество в `scripts/icons.json` (`node scripts/gen-icons.mjs <путь к lucide-static>`).
Шрифты — подмножества Inter, Roboto (узкое начертание) и Noto Serif CJK JP для кандзи, лицензия SIL OFL (`static/fonts/`).
