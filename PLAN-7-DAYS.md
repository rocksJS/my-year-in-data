# План на 7 дней — Yearmetry

Рабочий чек-лист запуска и первого трафика. Домен: `https://yearmetry.online/`.

## День 1 — вирусные петли и аналитика (26.12.2026)

- [x] Бэкап проекта: `my-year-in-data-backups/my-year-in-data-68d9f7d-2026-12-26.zip`
- [x] Выбран бренд **Yearmetry**, куплен домен `yearmetry.online`
- [x] Ребрендинг интерфейса, экспорта, GitHub-карточки и документации
- [x] Водяной знак `yearmetry.online` на PNG/SVG-экспорте и в GitHub-карточке
- [x] OG/Twitter-превью: `og-image.png` (1200 × 630) + генератор
- [x] Кнопка «Поделиться»: Telegram, ВКонтакте, X, «Скопировать ссылку»
- [x] UTM-метки в share-ссылках и их запоминание в `localStorage`
- [x] `analytics.js`: поддержка Яндекс.Метрики и GA4, события экспорта, GitHub-окна, шаринга и входа
- [ ] Создать счётчики Яндекс.Метрики и GA4 и вписать их ID в `config.js` (`analytics.yandexMetrikaId`, `analytics.googleAnalyticsId`)
- [x] Прописать DNS на reg.ru: A-записи `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`; CNAME `www` → `rocksjs.github.io` (сделано 26.12.2026)
- [x] В GitHub → Settings → Pages указать custom domain `yearmetry.online` и включить Enforce HTTPS (сделано 26.12.2026; HTTPS уже работает)
- [x] В Supabase → Authentication → URL Configuration добавить `https://yearmetry.online/` и `https://www.yearmetry.online/` в Site URL и Redirect URLs; старый домен удалён (сделано 26.12.2026)

## День 2 — английская версия и SEO-страницы

- [ ] EN-локаль интерфейса и лендинга
- [ ] Индексируемые страницы под «итоги года», «year in pixels», «year in review»
- [ ] Демо-страница с превью для соцсетей

## День 3 — Pro на Robokassa: бэкенд

- [ ] Таблицы `payments` и `entitlements` + RLS
- [ ] Edge Functions `create-checkout` и `payment-webhook`
- [ ] Тестовый режим Robokassa, проверка вебхука

## День 4 — Pro на Robokassa: фронтенд

- [ ] `pro.js`, кнопка Pro, модалка тарифов, активация по коду
- [ ] Проверка оплаты в тестовом режиме, обновление оферты и политики

## День 5 — запуски

- [x] Habr — статья опубликована (26.12.2026; черновик, обложка и генераторы — в `articles/` и `scripts/`)
- [ ] VC.ru (история), Pikabu
- [ ] Reddit, Product Hunt, Hacker News
- [ ] Обновить README и topics на GitHub

## День 6 — короткие видео и Telegram

- [ ] 5 вертикальных видео → Shorts / Reels / TikTok / VK Клипы
- [ ] Написать 20 Telegram-каналам: бесплатные Pro-коды + аффилиатка

## День 7 — замеры и платный тест

- [ ] Свести цифры по каналам: визиты, регистрации, оплаты
- [ ] Отключить слабые каналы, усилить сильные
- [ ] При желании — тест Яндекс.Директа на 5–10 тыс. ₽
