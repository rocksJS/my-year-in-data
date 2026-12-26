/*
 * Yearmetry — аналитика: Яндекс.Метрика, GA4 и UTM-метки.
 *
 * ID счётчиков задаются в config.js:
 *   analytics: {
 *     yandexMetrikaId: '12345678',   // номер счётчика Яндекс.Метрики
 *     googleAnalyticsId: 'G-XXXXXXXXXX', // идентификатор GA4
 *     debug: false
 *   }
 *
 * Пока ID пустые, модуль не загружает сторонние скрипты и не отправляет данные,
 * но запоминает UTM-метки из адресной строки (для ссылок из кнопки «Поделиться»).
 */
(function () {
  'use strict';

  const cfg = (window.MYID_CONFIG && window.MYID_CONFIG.analytics) || {};
  const ymRaw = String(cfg.yandexMetrikaId || '').trim();
  const ymId = /^\d+$/.test(ymRaw) ? Number(ymRaw) : 0;
  const gaId = /^G-[A-Z0-9]+$/i.test(String(cfg.googleAnalyticsId || '').trim())
    ? String(cfg.googleAnalyticsId).trim()
    : '';
  const debug = !!cfg.debug;

  const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  const STORAGE_KEY = 'my-year-in-data:attribution';
  const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000; // 90 дней

  function readStoredAttribution() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (err) {
      return null;
    }
  }

  function captureAttribution() {
    const params = new URLSearchParams(window.location.search);
    const utm = {};
    let hasUtm = false;
    UTM_KEYS.forEach((key) => {
      const value = params.get(key);
      if (value) {
        utm[key] = value.slice(0, 160);
        hasUtm = true;
      }
    });
    if (!hasUtm) return readStoredAttribution() || {};
    const next = Object.assign({}, utm, {
      landing: (window.location.pathname || '/').slice(0, 160),
      referrer: document.referrer ? document.referrer.slice(0, 300) : '',
      captured_at: Date.now()
    });
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (err) {
      // localStorage может быть недоступен — не мешаем работе сайта.
    }
    return next;
  }

  const attribution = captureAttribution();

  function currentUtm() {
    const result = {};
    if (!attribution.captured_at || Date.now() - attribution.captured_at > MAX_AGE_MS) return result;
    UTM_KEYS.forEach((key) => {
      if (attribution[key]) result[key] = attribution[key];
    });
    return result;
  }

  function getAttribution() {
    const result = Object.assign({}, attribution);
    return result;
  }

  function loadYandexMetrika() {
    if (!ymId) return;
    window.ym = window.ym || function () {
      (window.ym.a = window.ym.a || []).push(arguments);
    };
    window.ym.l = 1 * new Date();
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://mc.yandex.ru/metrika/tag.js';
    document.head.appendChild(script);
    window.ym(ymId, 'init', {
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true,
      webvisor: false
    });
  }

  function loadGoogleAnalytics() {
    if (!gaId) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () {
      window.dataLayer.push(arguments);
    };
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gaId);
    document.head.appendChild(script);
    window.gtag('js', new Date());
    window.gtag('config', gaId, { send_page_view: true });
  }

  function track(name, params) {
    if (!name) return;
    const payload = Object.assign({}, currentUtm(), params || {});
    if (debug) console.info('[MyYearAnalytics]', name, payload);
    if (ymId) {
      try {
        window.ym(ymId, 'reachGoal', name, payload);
      } catch (err) {
        // аналитика не должна ломать интерфейс
      }
    }
    if (gaId) {
      try {
        window.gtag('event', name, payload);
      } catch (err) {
        // аналитика не должна ломать интерфейс
      }
    }
  }

  window.MyYearAnalytics = {
    track,
    getAttribution,
    isEnabled: !!(ymId || gaId)
  };

  loadYandexMetrika();
  loadGoogleAnalytics();
})();
