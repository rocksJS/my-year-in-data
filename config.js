/*
 * Yearmetry — настройки Supabase.
 *
 * 1. Создайте бесплатный проект на https://supabase.com
 * 2. Project Settings → API: скопируйте Project URL и anon public key сюда.
 * 3. В SQL Editor выполните supabase/schema.sql.
 * 4. В Authentication → URL Configuration добавьте адрес сайта.
 *
 * anon public key предназначен для использования в браузере и не является секретом:
 * доступ к данным ограничен политиками Row Level Security в базе.
 * Пока поля пустые, сайт работает как раньше — данные хранятся только в localStorage.
 *
 * Аналитика (необязательно):
 * - yandexMetrikaId — номер счётчика Яндекс.Метрики (создать: https://metrika.yandex.ru);
 * - googleAnalyticsId — идентификатор GA4 вида G-XXXXXXXXXX (создать: https://analytics.google.com).
 * Пока ID пустые, analytics.js не загружает сторонние скрипты и не отправляет данные.
 */
window.MYID_CONFIG = {
  supabaseUrl: 'https://lardfpmcvhpnzordqgud.supabase.co',
  supabaseAnonKey: 'sb_publishable_9pLcvdh5HYvCMEvZGKySHg_20KVVjwF',
  analytics: {
    yandexMetrikaId: '',
    googleAnalyticsId: '',
    debug: false
  }
};
