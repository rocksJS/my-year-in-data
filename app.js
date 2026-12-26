/*
 * Yearmetry (ранее My Year in Data) — интерактивная круговая карта года.
 *
 * Каждая ячейка = 30 минут. Дни идут по часовой стрелке с 1 января (12 часов),
 * внутри дня время растёт от центра (00:00) к внешнему краю (24:00).
 * Данные хранятся в localStorage отдельно для каждого года.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Константы и справочники
  // ---------------------------------------------------------------------------

  const CATEGORIES = [
    { id: 'sleep', label: 'SLEEP', ru: 'Сон', color: '#15439c', rgb: '21, 67, 156' },
    { id: 'passive', label: 'PASSIVE', ru: 'Пассив', color: '#2e73dc', rgb: '46, 115, 220' },
    { id: 'recreation', label: 'RECREATION', ru: 'Досуг', color: '#8fd0e8', rgb: '143, 208, 232' },
    { id: 'friends', label: 'FRIENDS', ru: 'Друзья', color: '#e0a3e2', rgb: '224, 163, 226' },
    { id: 'family', label: 'FAMILY', ru: 'Семья', color: '#8a16b5', rgb: '138, 22, 181' },
    { id: 'reading', label: 'READING', ru: 'Чтение', color: '#27a637', rgb: '39, 166, 55' },
    { id: 'exercise', label: 'EXERCISE', ru: 'Спорт', color: '#d9df25', rgb: '217, 223, 37' },
    { id: 'productive', label: 'PRODUCTIVE', ru: 'Проекты', color: '#f3922f', rgb: '243, 146, 47' },
    { id: 'work', label: 'WORK', ru: 'Работа', color: '#e84a22', rgb: '232, 74, 34' }
  ];

  // Серая ячейка «без категории»: в неё превращает год кнопка «Сбросить».
  const UNSET = CATEGORIES.length;
  const UNSET_CATEGORY = { id: 'unset', label: 'ПУСТО', ru: 'Без категории', color: '#4d525c', rgb: '77, 82, 92' };
  const ALL_CELL_COLORS = CATEGORIES.map((cat) => cat.color).concat(UNSET_CATEGORY.color);

  function categoryAt(index) {
    return index === UNSET ? UNSET_CATEGORY : CATEGORIES[index];
  }

  const SLOTS = 48;
  const TAU = Math.PI * 2;
  const HALF_PI = Math.PI / 2;

  const BRAND_NAME = 'Yearmetry';
  const CANONICAL_URL = (() => {
    const link = document.querySelector('link[rel="canonical"]');
    try {
      return new URL((link && link.href) || 'https://yearmetry.online/', window.location.href).href;
    } catch (err) {
      return 'https://yearmetry.online/';
    }
  })();
  const SITE_HOST = (() => {
    try {
      return new URL(CANONICAL_URL).host;
    } catch (err) {
      return 'yearmetry.online';
    }
  })();

  // Ключи localStorage не переименовываем при смене бренда — иначе у пользователей
  // пропадут сохранённые годы, выбранный год и фоновый рисунок.
  const STORAGE_PREFIX = 'my-year-in-data:v1:';
  const LAST_YEAR_KEY = 'my-year-in-data:last-year';
  const BG_STORAGE_KEY = 'my-year-in-data:background';
  const BG_SMALL_BYTES = 1.2 * 1024 * 1024;
  const BG_MAX_FILE_BYTES = 30 * 1024 * 1024;
  const BG_MAX_SIDE = 2560;
  const MAX_HISTORY = 400;

  const CURRENT_YEAR = new Date().getFullYear();
  const MIN_YEAR = CURRENT_YEAR - 5;
  const MAX_YEAR = CURRENT_YEAR;
  const MAX_ZOOM = 4.5;

  const MONTH_NAMES_EN = [
    'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
    'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
  ];
  const MONTHS_RU_GEN = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];
  const MONTHS_RU_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const WEEKDAYS_RU = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

  const prefersReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sheetMedia = window.matchMedia ? window.matchMedia('(max-width: 760px)') : { matches: false };

  // ---------------------------------------------------------------------------
  // DOM
  // ---------------------------------------------------------------------------

  const $ = (id) => document.getElementById(id);
  const dom = {
    app: $('app'),
    brandLink: $('brandLink'),
    prevYear: $('prevYear'),
    nextYear: $('nextYear'),
    yearLabel: $('yearLabel'),
    undoBtn: $('undoBtn'),
    redoBtn: $('redoBtn'),
    exportBtn: $('exportBtn'),
    embedBtn: $('embedBtn'),
    bgBtn: $('bgBtn'),
    resetBtn: $('resetBtn'),
    customBg: $('customBg'),
    customBgImage: $('customBgImage'),
    bgFileInput: $('bgFileInput'),
    bgPopover: $('bgPopover'),
    bgPreviewImg: $('bgPreviewImg'),
    bgReplaceBtn: $('bgReplaceBtn'),
    bgRemoveBtn: $('bgRemoveBtn'),
    chartWrap: $('chartWrap'),
    baseCanvas: $('baseCanvas'),
    overlayCanvas: $('overlayCanvas'),
    center: $('center'),
    centerMeta: $('centerMeta'),
    centerNote: $('centerNote'),
    centerSelection: $('centerSelection'),
    csDate: $('csDate'),
    csTime: $('csTime'),
    csDot: document.querySelector('#centerSelection .cs-dot'),
    csSwatch: $('csSwatch'),
    csName: $('csName'),
    csRu: $('csRu'),
    legend: $('legend'),
    legendTitle: $('legendTitle'),
    legendSub: $('legendSub'),
    legendList: $('legendList'),
    hint: $('hint'),
    tooltip: $('tooltip'),
    picker: $('picker'),
    pickerDate: $('pickerDate'),
    pickerTime: $('pickerTime'),
    pickerKicker: $('pickerKicker'),
    pickerClose: $('pickerClose'),
    pickerList: $('pickerList'),
    zoomBar: $('zoomBar'),
    zoomOut: $('zoomOut'),
    zoomReset: $('zoomReset'),
    zoomIn: $('zoomIn'),
    embedBackdrop: $('embedBackdrop'),
    authBackdrop: $('authBackdrop'),
    resetBackdrop: $('resetBackdrop'),
    resetTitle: $('resetTitle'),
    resetText: $('resetText'),
    resetCancelBtn: $('resetCancelBtn'),
    resetConfirmBtn: $('resetConfirmBtn'),
    embedClose: $('embedClose'),
    embedPreviewImg: $('embedPreviewImg'),
    embedFileName: $('embedFileName'),
    embedSnippet: $('embedSnippet'),
    copySnippetBtn: $('copySnippetBtn'),
    embedSvgBtn: $('embedSvgBtn'),
    embedPngBtn: $('embedPngBtn'),
    shareBtn: $('shareBtn'),
    sharePopover: $('sharePopover'),
    toast: $('toast'),
    srLive: $('srLive')
  };

  const baseCtx = dom.baseCanvas.getContext('2d');
  const overlayCtx = dom.overlayCanvas.getContext('2d');

  // ---------------------------------------------------------------------------
  // Состояние
  // ---------------------------------------------------------------------------

  const state = {
    year: CURRENT_YEAR,
    dayCount: 365,
    monthStarts: [],
    cells: new Uint8Array(0),
    geo: null,
    size: 0,
    dpr: 1,
    renderScale: 1,
    zoom: 1,
    panX: 0,
    panY: 0,
    baseCenter: { x: 0, y: 0 },
    drag: null,
    rightDrag: null,
    shiftDrag: null,
    suppressClick: false,
    hovered: null,
    selected: null,
    multi: [],
    previewCat: null,
    pickerOpen: false,
    undo: [],
    redo: [],
    modalOpen: false,
    activeModal: null,
    resetStep: 0,
    embedPreviewUrl: null,
    copyResetTimer: 0,
    lastFocusBeforeModal: null,
    pointer: { x: 0, y: 0 },
    toastTimer: 0,
    stats: null,
    bgDataUrl: null,
    bgName: '',
    bgPopoverOpen: false,
    sharePopoverOpen: false,
    parallax: { tx: 0, ty: 0, cx: 0, cy: 0, raf: 0 }
  };

  const legendButtons = [];
  const pickerButtons = [];

  // ---------------------------------------------------------------------------
  // Утилиты
  // ---------------------------------------------------------------------------

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function clampYear(year) {
    return clamp(year, MIN_YEAR, MAX_YEAR);
  }

  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  function daysInYear(year) {
    return isLeapYear(year) ? 366 : 365;
  }

  function getMonthDays(year) {
    const result = [];
    for (let m = 0; m < 12; m++) result.push(new Date(year, m + 1, 0).getDate());
    return result;
  }

  function getMonthStarts(year) {
    const monthDays = getMonthDays(year);
    const starts = [0];
    for (let m = 0; m < 12; m++) starts.push(starts[m] + monthDays[m]);
    return starts;
  }

  function dateFor(dayIndex) {
    return new Date(state.year, 0, 1 + dayIndex);
  }

  function formatFullDate(dayIndex) {
    const d = dateFor(dayIndex);
    return `${d.getDate()} ${MONTHS_RU_GEN[d.getMonth()]}, ${WEEKDAYS_RU[d.getDay()]}`;
  }

  function formatShortDate(dayIndex) {
    const d = dateFor(dayIndex);
    return `${d.getDate()} ${MONTHS_RU_SHORT[d.getMonth()]}`;
  }

  function minutesToHHMM(minutes) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function formatTime(slot) {
    return `${minutesToHHMM(slot * 30)}–${minutesToHHMM(slot * 30 + 30)}`;
  }

  function formatPercent(value) {
    if (value > 0 && value < 0.5) return '<1%';
    return `${Math.round(value)}%`;
  }

  function formatHours(hours) {
    return `${Math.round(hours).toLocaleString('ru-RU')} ч`;
  }

  function pluralDays(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return 'день';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня';
    return 'дней';
  }

  function announce(message) {
    dom.srLive.textContent = '';
    window.setTimeout(() => {
      dom.srLive.textContent = message;
    }, 20);
  }

  function showToast(message, duration = 2400) {
    window.clearTimeout(state.toastTimer);
    dom.toast.textContent = message;
    dom.toast.classList.add('is-visible');
    state.toastTimer = window.setTimeout(() => dom.toast.classList.remove('is-visible'), duration);
  }

  function lightenColor(rgb, amount) {
    const parts = rgb.split(',').map((n) => parseInt(n, 10));
    const mixed = parts.map((n) => Math.round(n + (255 - n) * amount));
    return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`;
  }

  // ---------------------------------------------------------------------------
  // localStorage
  // ---------------------------------------------------------------------------

  function storageKey(year) {
    return STORAGE_PREFIX + year;
  }

  function loadStoredCells(year, expectedLength) {
    try {
      const raw = window.localStorage.getItem(storageKey(year));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.data !== 'string' || parsed.data.length !== expectedLength) return null;
      const cells = new Uint8Array(expectedLength);
      for (let i = 0; i < expectedLength; i++) {
        const value = parsed.data.charCodeAt(i) - 48;
        if (value < 0 || value > UNSET) return null;
        cells[i] = value;
      }
      return cells;
    } catch (err) {
      return null;
    }
  }

  function saveCurrentYear() {
    const updatedAt = Date.now();
    let data = '';
    for (let i = 0; i < state.cells.length; i++) data += String.fromCharCode(48 + state.cells[i]);
    try {
      window.localStorage.setItem(storageKey(state.year), JSON.stringify({ v: 1, data, updatedAt }));
    } catch (err) {
      // Приватный режим или переполнение хранилища: приложение продолжает работать в памяти.
    }
    if (window.MyYearAuth && typeof window.MyYearAuth.pushLocalChange === 'function') {
      window.MyYearAuth.pushLocalChange(state.year, data, updatedAt);
    }
  }

  // Применяет год, пришедший из облачного аккаунта: обновляет localStorage и,
  // если открыт этот же год, перерисовывает круг. Возвращает true при успехе.
  function applyRemoteYear(year, data, updatedAt) {
    const y = Number(year);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return false;
    const expected = daysInYear(y) * SLOTS;
    if (typeof data !== 'string' || data.length !== expected) return false;
    for (let i = 0; i < data.length; i++) {
      const value = data.charCodeAt(i) - 48;
      if (value < 0 || value > UNSET) return false;
    }
    const ts = Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : Date.now();
    try {
      window.localStorage.setItem(storageKey(y), JSON.stringify({ v: 1, data, updatedAt: ts }));
    } catch (err) {
      // ignore
    }
    if (y === state.year) {
      state.undo.length = 0;
      state.redo.length = 0;
      loadYearData(y);
      drawBase();
      drawOverlay();
      syncUI();
    }
    return true;
  }

  function saveLastYear(year) {
    try {
      window.localStorage.setItem(LAST_YEAR_KEY, String(year));
    } catch (err) {
      // ignore
    }
  }

  function readLastYear() {
    try {
      const value = parseInt(window.localStorage.getItem(LAST_YEAR_KEY) || '', 10);
      return Number.isFinite(value) ? clampYear(value) : CURRENT_YEAR;
    } catch (err) {
      return CURRENT_YEAR;
    }
  }

  // ---------------------------------------------------------------------------
  // Пользовательский фон
  // ---------------------------------------------------------------------------

  function readStoredBackground() {
    try {
      const value = window.localStorage.getItem(BG_STORAGE_KEY);
      return value && value.startsWith('data:image/') ? value : null;
    } catch (err) {
      return null;
    }
  }

  function storeBackground(dataUrl) {
    try {
      window.localStorage.setItem(BG_STORAGE_KEY, dataUrl);
      return true;
    } catch (err) {
      return false;
    }
  }

  function clearStoredBackground() {
    try {
      window.localStorage.removeItem(BG_STORAGE_KEY);
    } catch (err) {
      // ignore
    }
  }

  function writeBgParallax() {
    const p = state.parallax;
    dom.customBg.style.setProperty('--px', p.cx.toFixed(4));
    dom.customBg.style.setProperty('--py', p.cy.toFixed(4));
  }

  function bgParallaxTick() {
    const p = state.parallax;
    p.raf = 0;
    if (!state.bgDataUrl) return;
    const ease = 0.075;
    p.cx += (p.tx - p.cx) * ease;
    p.cy += (p.ty - p.cy) * ease;
    if (Math.abs(p.tx - p.cx) < 0.0006) p.cx = p.tx;
    if (Math.abs(p.ty - p.cy) < 0.0006) p.cy = p.ty;
    writeBgParallax();
    if (p.cx !== p.tx || p.cy !== p.ty) {
      p.raf = window.requestAnimationFrame(bgParallaxTick);
    }
  }

  function startBgParallax() {
    const p = state.parallax;
    if (!state.bgDataUrl || prefersReducedMotion) return;
    if (!p.raf) p.raf = window.requestAnimationFrame(bgParallaxTick);
  }

  function setBgParallaxTarget(clientX, clientY) {
    if (!state.bgDataUrl || prefersReducedMotion) return;
    const p = state.parallax;
    p.tx = clamp((clientX / Math.max(1, window.innerWidth) - 0.5) * 2, -1, 1);
    p.ty = clamp((clientY / Math.max(1, window.innerHeight) - 0.5) * 2, -1, 1);
    startBgParallax();
  }

  function resetBgParallaxTarget() {
    if (!state.bgDataUrl) return;
    state.parallax.tx = 0;
    state.parallax.ty = 0;
    startBgParallax();
  }

  function clearBgParallax() {
    const p = state.parallax;
    if (p.raf) window.cancelAnimationFrame(p.raf);
    p.raf = 0;
    p.tx = p.ty = p.cx = p.cy = 0;
    dom.customBg.style.setProperty('--px', '0');
    dom.customBg.style.setProperty('--py', '0');
  }

  function applyBackground(dataUrl, opts = {}) {
    const on = !!dataUrl;
    state.bgDataUrl = on ? dataUrl : null;
    document.body.classList.toggle('has-custom-bg', on);
    dom.customBgImage.style.backgroundImage = on ? `url("${dataUrl}")` : '';
    dom.bgBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    dom.bgBtn.title = on
      ? 'Свой фон: заменить или убрать изображение'
      : 'Свой фон: изображение на весь экран';
    dom.bgBtn.setAttribute('aria-label', on
      ? 'Свой фон включён: заменить или убрать изображение'
      : 'Добавить свой фоновый рисунок');
    if (on) dom.bgPreviewImg.src = dataUrl;
    else {
      dom.bgPreviewImg.removeAttribute('src');
      clearBgParallax();
      return true;
    }
    return opts.persist ? storeBackground(dataUrl) : true;
  }

  function positionBgPopover() {
    const br = dom.bgBtn.getBoundingClientRect();
    const w = dom.bgPopover.offsetWidth || 264;
    const h = dom.bgPopover.offsetHeight || 244;
    const margin = 12;
    const left = clamp(br.right - w, margin, Math.max(margin, window.innerWidth - w - margin));
    let top = br.bottom + 10;
    if (top + h > window.innerHeight - margin) top = Math.max(margin, br.top - h - 10);
    dom.bgPopover.style.left = `${Math.round(left)}px`;
    dom.bgPopover.style.top = `${Math.round(top)}px`;
  }

  function openBgPopover() {
    if (!state.bgDataUrl) return;
    closeSharePopover(false);
    dom.bgPopover.hidden = false;
    state.bgPopoverOpen = true;
    positionBgPopover();
    dom.bgPopover.focus({ preventScroll: true });
  }

  function closeBgPopover() {
    if (!state.bgPopoverOpen) return;
    state.bgPopoverOpen = false;
    dom.bgPopover.hidden = true;
  }

  function closeSharePopover(restoreFocus) {
    if (!state.sharePopoverOpen) return;
    state.sharePopoverOpen = false;
    dom.sharePopover.hidden = true;
    dom.shareBtn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) dom.shareBtn.focus({ preventScroll: true });
  }

  function toggleSharePopover() {
    if (state.sharePopoverOpen) {
      closeSharePopover(false);
    } else {
      closeBgPopover();
      openSharePopover();
    }
  }

  async function copyShareLink() {
    const url = buildShareUrl('copy_link');
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch (err) {
      copied = false;
    }
    if (!copied) copied = fallbackCopyText(url);
    if (!copied) {
      showToast('Не удалось скопировать ссылку');
      return;
    }
    trackEvent('share_click', { method: 'copy_link', year: state.year });
    closeSharePopover(true);
    showToast('Ссылка скопирована');
  }

  function openBackgroundFilePicker() {
    closeBgPopover();
    dom.bgFileInput.value = '';
    dom.bgFileInput.click();
  }

  function shrinkBackgroundImage(img) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const encode = (maxSide, quality) => {
      const scale = Math.min(1, maxSide / Math.max(iw, ih));
      const w = Math.max(1, Math.round(iw * scale));
      const h = Math.max(1, Math.round(ih * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      let out = canvas.toDataURL('image/webp', quality);
      if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/jpeg', quality);
      return out;
    };
    let data = encode(BG_MAX_SIDE, 0.86);
    if (data.length > 3.4e6) data = encode(1920, 0.8);
    if (data.length > 3.8e6) data = encode(1600, 0.76);
    return data;
  }

  function commitBackground(dataUrl, name) {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      showToast('Не удалось подготовить изображение');
      return;
    }
    closeBgPopover();
    state.bgName = name || '';
    const saved = applyBackground(dataUrl, { persist: true });
    if (saved) showToast('Фон добавлен — изображение растянуто на весь экран');
    else showToast('Фон применён, но не сохранится после перезагрузки: недостаточно места в браузере', 3400);
    announce('Фоновый рисунок добавлен.');
  }

  function handleBackgroundFile(file) {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      showToast('Нужен файл изображения: JPG, PNG, WebP, GIF или SVG');
      return;
    }
    if (file.size > BG_MAX_FILE_BYTES) {
      showToast('Файл больше 30 МБ — выберите изображение поменьше');
      return;
    }
    showToast('Загружаем фон…', 1400);

    const reader = new FileReader();
    reader.onerror = () => showToast('Не удалось прочитать файл');
    reader.onload = () => {
      const result = String(reader.result || '');
      const vectorOrAnimated = file.type === 'image/svg+xml' || file.type === 'image/gif';
      const preserveOriginal = file.size <= BG_SMALL_BYTES || (vectorOrAnimated && file.size <= 2.4 * 1024 * 1024);
      if (preserveOriginal) {
        commitBackground(result, file.name);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          commitBackground(shrinkBackgroundImage(img), file.name);
        } catch (err) {
          commitBackground(result, file.name);
        }
      };
      img.onerror = () => showToast('Не удалось открыть изображение');
      img.src = result;
    };
    reader.readAsDataURL(file);
  }

  function removeBackground() {
    if (!state.bgDataUrl) return;
    closeBgPopover();
    applyBackground(null, { persist: false });
    clearStoredBackground();
    state.bgName = '';
    showToast('Фон убран');
    announce('Фоновый рисунок убран.');
    dom.bgBtn.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------------------
  // Данные года
  // ---------------------------------------------------------------------------

  function loadYearData(year) {
    state.year = clampYear(year);
    state.dayCount = daysInYear(state.year);
    state.monthStarts = getMonthStarts(state.year);
    const demo = window.YearDemoData.generateYear(state.year);
    const expected = state.dayCount * SLOTS;
    const stored = loadStoredCells(state.year, expected);
    state.cells = stored || demo.cells;
    state.selected = null;
    state.multi = [];
    state.hovered = null;
    state.previewCat = null;
    hidePickerSilently();
    hideTooltip();
    saveLastYear(state.year);
  }

  function computeStats() {
    const counts = new Array(CATEGORIES.length).fill(0);
    const cells = state.cells;
    for (let i = 0; i < cells.length; i++) {
      const value = cells[i];
      if (value < CATEGORIES.length) counts[value]++;
    }
    const total = cells.length || 1;
    return {
      counts,
      total,
      pct: counts.map((count) => (count / total) * 100),
      hours: counts.map((count) => count / 2)
    };
  }

  // ---------------------------------------------------------------------------
  // Геометрия круга
  // ---------------------------------------------------------------------------

  function makeGeo(size, days, monthStarts) {
    const cx = size / 2;
    const cy = size / 2;
    const R_OUT = size * 0.402;
    const R_IN = size * 0.238;
    const ringW = R_OUT - R_IN;
    const rowH = ringW / SLOTS;
    const dayAngle = TAU / days;
    const chordFactor = 2 * Math.sin(dayAngle / 2);
    const gapR = Math.min(0.8, Math.max(0.34, rowH * 0.27));
    const gapT = Math.min(1.2, Math.max(0.42, size * 0.00128));
    const cellH = Math.max(0.3, rowH - gapR);
    const radius = Math.min(cellH * 0.34, size * 0.001);

    const slots = [];
    for (let s = 0; s < SLOTS; s++) {
      const r = R_IN + (s + 0.5) * rowH;
      slots.push({ r, h: cellH, w: Math.max(0.35, r * chordFactor - gapT) });
    }

    return {
      size,
      cx,
      cy,
      R_OUT,
      R_IN,
      ringW,
      rowH,
      dayAngle,
      days,
      monthStarts,
      gapR,
      gapT,
      radius,
      slots,
      rInnerAccent: R_IN - size * 0.021,
      rBracketIn: R_IN - size * 0.043,
      rBracketOut: R_OUT + size * 0.009,
      rArc: R_OUT + size * 0.0225,
      rLabel: size * 0.448,
      monthGap: dayAngle * 0.52,
      tickLen: size * 0.006,
      line: Math.max(0.85, size * 0.0011)
    };
  }

  function updateGeometry() {
    if (!state.size) return;
    state.geo = makeGeo(state.size, state.dayCount, state.monthStarts);
  }

  function dayRotation(day, geo) {
    return -HALF_PI + (day + 0.5) * geo.dayAngle;
  }

  function traceRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    traceRoundRect(ctx, x, y, w, h, r);
  }

  function drawSpacedText(ctx, text, x, y, spacing, align = 'center') {
    const chars = Array.from(text);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    let total = widths.reduce((sum, w) => sum + w, 0) + spacing * Math.max(0, chars.length - 1);
    let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    const prevAlign = ctx.textAlign;
    const prevBaseline = ctx.textBaseline;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cursor, y);
      cursor += widths[i] + spacing;
    }
    ctx.textAlign = prevAlign;
    ctx.textBaseline = prevBaseline;
    return total;
  }

  // ---------------------------------------------------------------------------
  // Отрисовка базового слоя
  // ---------------------------------------------------------------------------

  function drawInnerGuide(ctx, geo) {
    const r = geo.rInnerAccent;
    const gap = geo.monthGap;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineWidth = Math.max(0.9, geo.size * 0.00125);
    ctx.strokeStyle = `rgba(234, 238, 246, ${geo.size > 600 ? 0.32 : 0.25})`;
    for (let m = 0; m < 12; m++) {
      const a0 = -HALF_PI + geo.monthStarts[m] * geo.dayAngle + gap / 2;
      const a1 = -HALF_PI + geo.monthStarts[m + 1] * geo.dayAngle - gap / 2;
      ctx.beginPath();
      ctx.arc(geo.cx, geo.cy, r, a0, a1);
      ctx.stroke();
    }

    // Едва заметные насечки на месте стыков месяцев.
    ctx.strokeStyle = `rgba(234, 238, 246, 0.2)`;
    ctx.lineWidth = Math.max(0.8, geo.size * 0.00095);
    for (let m = 0; m < 12; m++) {
      const a = -HALF_PI + geo.monthStarts[m] * geo.dayAngle;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(geo.cx + (geo.R_IN - geo.size * 0.004) * cos, geo.cy + (geo.R_IN - geo.size * 0.004) * sin);
      ctx.lineTo(geo.cx + (geo.R_IN - geo.size * 0.028) * cos, geo.cy + (geo.R_IN - geo.size * 0.028) * sin);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCells(ctx, geo, cells) {
    const colors = ALL_CELL_COLORS;
    const days = geo.days;
    for (let day = 0; day < days; day++) {
      ctx.save();
      ctx.translate(geo.cx, geo.cy);
      ctx.rotate(dayRotation(day, geo));
      const offset = day * SLOTS;
      for (let slot = 0; slot < SLOTS; slot++) {
        const sr = geo.slots[slot];
        ctx.fillStyle = colors[cells[offset + slot]];
        roundRectPath(ctx, sr.r - sr.h / 2, -sr.w / 2, sr.h, sr.w, geo.radius);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawMonthRing(ctx, geo) {
    const gap = geo.monthGap;

    // Тонкая дуга месяца с разрывом на стыках.
    ctx.save();
    ctx.lineWidth = geo.line;
    ctx.strokeStyle = 'rgba(226, 231, 241, 0.2)';
    for (let m = 0; m < 12; m++) {
      const a0 = -HALF_PI + geo.monthStarts[m] * geo.dayAngle + gap / 2;
      const a1 = -HALF_PI + geo.monthStarts[m + 1] * geo.dayAngle - gap / 2;
      ctx.beginPath();
      ctx.arc(geo.cx, geo.cy, geo.rArc, a0, a1);
      ctx.stroke();
    }

    // Короткие засечки по краям разрывов.
    ctx.lineWidth = Math.max(0.85, geo.size * 0.00105);
    ctx.strokeStyle = 'rgba(226, 231, 241, 0.22)';
    ctx.lineCap = 'butt';
    for (let m = 0; m < 12; m++) {
      const boundary = -HALF_PI + geo.monthStarts[m] * geo.dayAngle;
      for (const side of [-1, 1]) {
        const a = boundary + side * gap / 2;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(geo.cx + (geo.rArc - geo.tickLen) * cos, geo.cy + (geo.rArc - geo.tickLen) * sin);
        ctx.lineTo(geo.cx + (geo.rArc + geo.tickLen) * cos, geo.cy + (geo.rArc + geo.tickLen) * sin);
        ctx.stroke();
      }
    }

    // Названия месяцев снаружи, по касательной к кругу.
    const labelPx = clamp(geo.size * 0.0119, 7.8, 13.5);
    ctx.font = `500 ${labelPx}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    ctx.fillStyle = 'rgba(230, 234, 242, 0.53)';
    const labelSpacing = labelPx * 0.11;
    for (let m = 0; m < 12; m++) {
      const mid = (geo.monthStarts[m] + geo.monthStarts[m + 1]) / 2;
      const angle = -HALF_PI + mid * geo.dayAngle;
      ctx.save();
      ctx.translate(geo.cx, geo.cy);
      ctx.rotate(angle + HALF_PI);
      drawSpacedText(ctx, MONTH_NAMES_EN[m], 0, -geo.rLabel, labelSpacing, 'center');
      ctx.restore();
    }
    ctx.restore();
  }

  function drawChart(ctx, geo, cells) {
    drawInnerGuide(ctx, geo);
    drawCells(ctx, geo, cells);
    drawMonthRing(ctx, geo);
  }

  function drawBase() {
    if (!state.geo) return;
    const ctx = baseCtx;
    const g = state.geo;
    ctx.save();
    ctx.setTransform(state.renderScale, 0, 0, state.renderScale, 0, 0);
    ctx.clearRect(0, 0, g.size, g.size);
    drawChart(ctx, g, state.cells);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Отрисовка слоя взаимодействия
  // ---------------------------------------------------------------------------

  function drawDayWedge(ctx, geo, day, alpha) {
    const a0 = -HALF_PI + day * geo.dayAngle;
    const a1 = a0 + geo.dayAngle;
    const pad = geo.size * 0.0055;
    ctx.beginPath();
    ctx.arc(geo.cx, geo.cy, geo.R_OUT + pad, a0, a1);
    ctx.arc(geo.cx, geo.cy, geo.R_IN - pad, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fill();
  }

  function drawCellHighlight(ctx, geo, day, slot, opts) {
    const strong = !!opts.strong;
    const preview = opts.preview;
    const sr = geo.slots[slot];
    const catIndex = state.cells[day * SLOTS + slot];
    const cat = categoryAt(catIndex);
    const pad = strong ? Math.max(0.65, geo.size * 0.00095) : Math.max(0.45, geo.size * 0.0007);
    const h = sr.h + pad * 2;
    const w = sr.w + pad * 2;
    const radius = geo.radius + pad * 0.6;

    ctx.save();
    ctx.translate(geo.cx, geo.cy);
    ctx.rotate(dayRotation(day, geo));

    const noShadow = !!opts.noShadow;
    ctx.shadowColor = noShadow ? 'transparent' : (strong ? 'rgba(255, 255, 255, 0.58)' : 'rgba(255, 255, 255, 0.36)');
    ctx.shadowBlur = noShadow ? 0 : (strong ? Math.max(8, geo.size * 0.016) : Math.max(4.5, geo.size * 0.009));
    ctx.fillStyle = preview != null ? categoryAt(preview).color : lightenColor(cat.rgb, strong ? 0.24 : 0.34);
    roundRectPath(ctx, sr.r - h / 2, -w / 2, h, w, radius);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.lineWidth = strong ? Math.max(1.3, geo.size * 0.0019) : Math.max(0.95, geo.size * 0.00125);
    ctx.strokeStyle = strong ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.84)';
    roundRectPath(ctx, sr.r - h / 2, -w / 2, h, w, radius);
    ctx.stroke();
    ctx.restore();
  }

  function drawSelectionBrackets(ctx, geo, day) {
    const expand = geo.dayAngle * 0.32;
    const a0 = -HALF_PI + day * geo.dayAngle - expand;
    const a1 = -HALF_PI + (day + 1) * geo.dayAngle + expand;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.25, geo.size * 0.00175);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(geo.cx, geo.cy, geo.rBracketOut, a0, a1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(geo.cx, geo.cy, geo.rBracketIn, a0, a1);
    ctx.stroke();
    ctx.restore();
  }

  function drawSelectionBatch(ctx, geo, indices, preview) {
    const pad = Math.max(0.65, geo.size * 0.00095);
    const radius = geo.radius + pad * 0.6;
    ctx.save();
    ctx.beginPath();
    for (const idx of indices) {
      const day = Math.floor(idx / SLOTS);
      const slot = idx % SLOTS;
      const sr = geo.slots[slot];
      const h = sr.h + pad * 2;
      const w = sr.w + pad * 2;
      ctx.save();
      ctx.translate(geo.cx, geo.cy);
      ctx.rotate(dayRotation(day, geo));
      traceRoundRect(ctx, sr.r - h / 2, -w / 2, h, w, radius);
      ctx.restore();
    }
    ctx.fillStyle = preview != null ? categoryAt(preview).color : 'rgba(255, 255, 255, 0.14)';
    ctx.fill();
    ctx.lineWidth = Math.max(1.1, geo.size * 0.0016);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.stroke();
    ctx.restore();
  }

  function currentMomentCell() {
    const now = new Date();
    const year = now.getFullYear();
    if (state.year !== year) return null;
    const day = Math.floor((Date.UTC(year, now.getMonth(), now.getDate()) - Date.UTC(year, 0, 1)) / 86400000);
    if (day < 0 || day >= state.dayCount) return null;
    const slot = clamp(Math.floor((now.getHours() * 60 + now.getMinutes()) / 30), 0, SLOTS - 1);
    return { day, slot };
  }

  // Квадратик текущего момента просто закрашивается белым цветом.
  function drawNowCell(ctx, geo, day, slot) {
    const sr = geo.slots[slot];
    ctx.save();
    ctx.translate(geo.cx, geo.cy);
    ctx.rotate(dayRotation(day, geo));
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, sr.r - sr.h / 2, -sr.w / 2, sr.h, sr.w, geo.radius);
    ctx.fill();
    ctx.restore();
  }

  function drawOverlay() {
    if (!state.geo) return;
    const ctx = overlayCtx;
    const g = state.geo;
    const indices = selectedIndices();
    const hov = state.hovered;
    const selectedSet = indices.length ? new Set(indices) : null;

    ctx.save();
    ctx.setTransform(state.renderScale, 0, 0, state.renderScale, 0, 0);
    ctx.clearRect(0, 0, g.size, g.size);

    const wedgeDays = new Set();
    indices.forEach((idx) => wedgeDays.add(Math.floor(idx / SLOTS)));
    wedgeDays.forEach((day) => drawDayWedge(ctx, g, day, 0.052));
    if (hov && !wedgeDays.has(hov.day)) drawDayWedge(ctx, g, hov.day, 0.03);

    const nowCell = currentMomentCell();
    if (nowCell) drawNowCell(ctx, g, nowCell.day, nowCell.slot);

    const anchorIdx = state.selected ? state.selected.day * SLOTS + state.selected.slot : -1;
    if (indices.length > 80) {
      drawSelectionBatch(ctx, g, indices, state.previewCat);
      if (anchorIdx >= 0) {
        drawCellHighlight(ctx, g, Math.floor(anchorIdx / SLOTS), anchorIdx % SLOTS, { strong: true, preview: state.previewCat });
      }
    } else {
      indices.forEach((idx) => {
        const day = Math.floor(idx / SLOTS);
        const slot = idx % SLOTS;
        drawCellHighlight(ctx, g, day, slot, {
          strong: true,
          preview: state.previewCat,
          noShadow: indices.length > 1 && idx !== anchorIdx
        });
      });
    }
    if (hov) {
      const hovIdx = hov.day * SLOTS + hov.slot;
      if (!selectedSet || !selectedSet.has(hovIdx)) {
        drawCellHighlight(ctx, g, hov.day, hov.slot, { strong: false, preview: null });
      }
    }
    wedgeDays.forEach((day) => drawSelectionBrackets(ctx, g, day));

    ctx.restore();
  }

  function resizeCanvas() {
    // Замеряем геометрию без текущего zoom/pan, чтобы знать центр круга на экране.
    const prevTransform = dom.chartWrap.style.transform;
    dom.chartWrap.style.transform = 'none';
    const rect = dom.chartWrap.getBoundingClientRect();
    dom.chartWrap.style.transform = prevTransform;

    const size = Math.max(120, Math.round(Math.min(rect.width, rect.height)));
    const dpr = clamp(window.devicePixelRatio || 1, 1, 3);

    state.size = size;
    state.dpr = dpr;
    // Рисуем с запасом по разрешению (до 2600 px по стороне), чтобы круг
    // оставался чётким при приближении колёсиком мыши.
    const renderScale = dpr * Math.min(2, 2600 / Math.max(1, size * dpr));
    state.renderScale = renderScale;
    state.baseCenter.x = rect.left + rect.width / 2;
    state.baseCenter.y = rect.top + rect.height / 2;
    dom.chartWrap.style.setProperty('--chart-px', `${size}px`);

    for (const canvas of [dom.baseCanvas, dom.overlayCanvas]) {
      const pixelSize = Math.max(1, Math.round(size * renderScale));
      if (canvas.width !== pixelSize) canvas.width = pixelSize;
      if (canvas.height !== pixelSize) canvas.height = pixelSize;
    }
    baseCtx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    overlayCtx.setTransform(renderScale, 0, 0, renderScale, 0, 0);

    updateGeometry();
    drawBase();
    drawOverlay();
    applyCamera();
    refreshTooltip();
  }

  // ---------------------------------------------------------------------------
  // Масштаб и панорамирование круга
  // ---------------------------------------------------------------------------

  function refreshCursor() {
    if (state.drag) {
      dom.chartWrap.style.cursor = 'grabbing';
    } else if (state.zoom > 1.001) {
      dom.chartWrap.style.cursor = 'grab';
    } else {
      dom.chartWrap.style.cursor = state.hovered && !state.modalOpen ? 'pointer' : 'default';
    }
  }

  function updateZoomUI() {
    const zoomed = state.zoom > 1.001;
    dom.zoomReset.textContent = `${Math.round(state.zoom * 100)}%`;
    dom.zoomOut.disabled = !zoomed;
    dom.zoomReset.disabled = !zoomed;
    dom.zoomIn.disabled = state.zoom >= MAX_ZOOM - 0.001;
    dom.zoomBar.classList.toggle('is-zoomed', zoomed);
  }

  function applyCamera(repositionPicker = true) {
    if (state.zoom <= 1.001) {
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
    }
    const limit = Math.max(160, state.size || 400) * state.zoom * 0.62;
    state.panX = clamp(state.panX, -limit, limit);
    state.panY = clamp(state.panY, -limit, limit);

    const zoomed = state.zoom > 1.001;
    if (zoomed) {
      dom.chartWrap.style.transform =
        `translate3d(${state.panX.toFixed(2)}px, ${state.panY.toFixed(2)}px, 0) scale(${state.zoom.toFixed(4)})`;
    } else {
      dom.chartWrap.style.transform = '';
    }
    dom.chartWrap.classList.toggle('is-zoomed', zoomed);
    dom.app.classList.toggle('is-zoomed', zoomed);
    updateZoomUI();
    refreshCursor();
    updateHint();

    if (state.pickerOpen && repositionPicker) {
      positionPickerForSelection();
    }
  }

  function setZoom(nextZoom, anchor) {
    const targetRaw = clamp(nextZoom, 1, MAX_ZOOM);
    const target = targetRaw < 1.03 ? 1 : targetRaw;
    if (target === state.zoom) return;

    const ax = anchor && Number.isFinite(anchor.x) ? anchor.x : state.baseCenter.x;
    const ay = anchor && Number.isFinite(anchor.y) ? anchor.y : state.baseCenter.y;
    const sx = ax - state.baseCenter.x;
    const sy = ay - state.baseCenter.y;

    // Точка под курсором остаётся на месте: pan'ы пересчитываются относительно неё.
    const localX = (sx - state.panX) / state.zoom;
    const localY = (sy - state.panY) / state.zoom;
    let nextPanX = target === 1 ? 0 : sx - target * localX;
    let nextPanY = target === 1 ? 0 : sy - target * localY;

    const limit = Math.max(160, state.size || 400) * target * 0.62;
    nextPanX = clamp(nextPanX, -limit, limit);
    nextPanY = clamp(nextPanY, -limit, limit);

    state.zoom = target;
    state.panX = nextPanX;
    state.panY = nextPanY;
    dom.chartWrap.style.transition = '';
    applyCamera();
  }

  function zoomByFactor(factor) {
    state.hovered = null;
    hideTooltip();
    drawOverlay();
    setZoom(state.zoom * factor);
    updateHover(null, 0, 0);
  }

  function resetZoom(animate = true) {
    if (state.zoom === 1 && state.panX === 0 && state.panY === 0) return;
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    if (animate && !prefersReducedMotion) {
      dom.chartWrap.style.transition = 'transform 0.28s cubic-bezier(0.2, 0.75, 0.25, 1)';
      applyCamera();
      window.setTimeout(() => {
        dom.chartWrap.style.transition = '';
      }, 300);
    } else {
      dom.chartWrap.style.transition = '';
      applyCamera();
    }
  }

  function resetZoomFromControl() {
    state.hovered = null;
    state.drag = null;
    dom.chartWrap.classList.remove('is-panning');
    hideTooltip();
    drawOverlay();
    resetZoom(true);
  }

  function normalizeWheelDelta(event) {
    let delta = event.deltaY;
    if (event.deltaMode === 1) delta *= 16;
    else if (event.deltaMode === 2) delta *= window.innerHeight;
    return delta;
  }

  function handleWheel(event) {
    if (state.modalOpen) return;
    const target = event.target instanceof Element ? event.target : null;
    // Над панелями управления колесо не перехватываем: там может быть свой скролл.
    if (target && target.closest('.topbar, .legend, .zoom-bar, .picker, .bg-popover, .modal, .modal-backdrop')) return;

    const delta = normalizeWheelDelta(event);
    if (!delta) return;
    // На исходном масштабе колесо вниз не блокируем (например, для прокрутки страницы на мобильном).
    if (state.zoom <= 1.001 && delta > 0) return;
    event.preventDefault();

    const factor = clamp(Math.exp(-delta * 0.0017), 0.72, 1.4);
    const before = state.zoom;
    const overCircle = !!eventToCell(event.clientX, event.clientY);
    // Над самим кругом (кольцом ячеек) приближаем к точке под курсором,
    // над фоном — вокруг текущего центра круга.
    const anchor = overCircle
      ? { x: event.clientX, y: event.clientY }
      : { x: state.baseCenter.x + state.panX, y: state.baseCenter.y + state.panY };

    dom.chartWrap.style.transition = '';
    setZoom(state.zoom * factor, anchor);

    if (state.zoom !== before) {
      const hit = eventToCell(event.clientX, event.clientY);
      updateHover(hit, event.clientX, event.clientY);
    }
  }

  function beginDrag(event) {
    if (state.modalOpen || state.zoom <= 1.001 || event.button !== 0 || event.pointerType === 'touch') return;
    state.drag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: state.panX,
      panY: state.panY,
      moved: false
    };
    hideTooltip();
    refreshCursor();
  }

  function moveDrag(event) {
    const drag = state.drag;
    if (!drag || event.pointerId !== drag.id) return false;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      state.hovered = null;
      hideTooltip();
      drawOverlay();
      try {
        dom.chartWrap.setPointerCapture(event.pointerId);
      } catch (err) {
        // ignore
      }
    }
    if (drag.moved) {
      state.panX = drag.panX + dx;
      state.panY = drag.panY + dy;
      applyCamera(false);
      return true;
    }
    return false;
  }

  function endDrag(event) {
    const drag = state.drag;
    if (!drag || event.pointerId !== drag.id) return;
    state.drag = null;
    try {
      dom.chartWrap.releasePointerCapture(event.pointerId);
    } catch (err) {
      // ignore
    }
    dom.chartWrap.classList.remove('is-panning');

    if (drag.moved) {
      state.suppressClick = true;
      window.setTimeout(() => {
        state.suppressClick = false;
      }, 0);
      const hit = eventToCell(event.clientX, event.clientY);
      updateHover(hit, event.clientX, event.clientY);
    }
    refreshCursor();
  }

  // ---------------------------------------------------------------------------
  // Hit-testing
  // ---------------------------------------------------------------------------

  function eventToCell(clientX, clientY) {
    const g = state.geo;
    if (!g) return null;
    const rect = dom.chartWrap.getBoundingClientRect();
    // Учитываем CSS-трансформацию (scale + translate) контейнера круга.
    const k = rect.width > 0 ? g.size / rect.width : 1;
    const x = (clientX - rect.left) * k;
    const y = (clientY - rect.top) * k;
    const dx = x - g.cx;
    const dy = y - g.cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < g.R_IN - g.size * 0.002 || dist > g.R_OUT + g.size * 0.002) return null;

    let angle = Math.atan2(dy, dx) + HALF_PI;
    if (angle < 0) angle += TAU;
    angle %= TAU;
    let day = Math.floor(angle / g.dayAngle);
    if (day >= state.dayCount) day = state.dayCount - 1;

    const t = (dist - g.R_IN) / g.ringW;
    const slot = Math.floor(t * SLOTS);
    if (slot < 0 || slot >= SLOTS) return null;
    return { day, slot };
  }

  function cellClientPoint(day, slot) {
    const g = state.geo;
    const angle = -HALF_PI + (day + 0.5) * g.dayAngle;
    const r = g.R_IN + (slot + 0.5) * g.rowH;
    const localX = r * Math.cos(angle);
    const localY = r * Math.sin(angle);
    return {
      x: state.baseCenter.x + state.panX + state.zoom * localX,
      y: state.baseCenter.y + state.panY + state.zoom * localY
    };
  }

  // ---------------------------------------------------------------------------
  // Tooltip
  // ---------------------------------------------------------------------------

  function tooltipMarkup(day, slot) {
    const cat = categoryAt(state.cells[day * SLOTS + slot]);
    return (
      `<div class="tip-top"><span class="tip-date">${formatFullDate(day)}</span><span class="tip-time">${formatTime(slot)}</span></div>` +
      `<div class="tip-cat"><span class="tip-swatch" style="--c:${cat.color};--rgb:${cat.rgb}"></span><span class="tip-label">${cat.label}</span><span class="tip-ru">${cat.ru}</span></div>` +
      `<div class="tip-hint">Кликните, чтобы выбрать и изменить</div>`
    );
  }

  function positionTooltip(x, y) {
    const tip = dom.tooltip;
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    let left = x + 18;
    let top = y + 18;
    if (left + w > window.innerWidth - 10) left = x - 18 - w;
    if (top + h > window.innerHeight - 10) top = y - 18 - h;
    left = clamp(left, 10, Math.max(10, window.innerWidth - w - 10));
    top = clamp(top, 10, Math.max(10, window.innerHeight - h - 10));
    tip.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }

  function showTooltipFor(hit, x, y) {
    if (!hit || state.pickerOpen || sheetMedia.matches) {
      dom.tooltip.classList.remove('is-visible');
      dom.tooltip.setAttribute('aria-hidden', 'true');
      return;
    }
    const markup = tooltipMarkup(hit.day, hit.slot);
    if (dom.tooltip.dataset.cell !== `${hit.day}:${hit.slot}` || dom.tooltip.dataset.year !== String(state.year)) {
      dom.tooltip.innerHTML = markup;
      dom.tooltip.dataset.cell = `${hit.day}:${hit.slot}`;
      dom.tooltip.dataset.year = String(state.year);
    }
    dom.tooltip.classList.add('is-visible');
    dom.tooltip.setAttribute('aria-hidden', 'false');
    positionTooltip(x, y);
  }

  function refreshTooltip() {
    const hov = state.hovered;
    if (!hov || state.pickerOpen || state.modalOpen || !state.geo) {
      dom.tooltip.classList.remove('is-visible');
      dom.tooltip.setAttribute('aria-hidden', 'true');
      return;
    }
    const x = state.pointer.x;
    const y = state.pointer.y;
    dom.tooltip.dataset.cell = '';
    showTooltipFor(hov, x, y);
  }

  function hideTooltip() {
    dom.tooltip.classList.remove('is-visible');
    dom.tooltip.setAttribute('aria-hidden', 'true');
    // Сбрасываем кэш разметки: после правки категории подсказка для той же
    // ячейки должна собраться заново.
    dom.tooltip.dataset.cell = '';
  }

  function updateHover(hit, x, y) {
    if (state.modalOpen) return;
    state.pointer.x = x;
    state.pointer.y = y;
    const prev = state.hovered;
    const changed = (!hit && !!prev) || (hit && !prev) || (hit && prev && (hit.day !== prev.day || hit.slot !== prev.slot));
    state.hovered = hit;

    if (changed) {
      drawOverlay();
      refreshCursor();
    }
    if (hit) {
      if (state.pickerOpen) {
        hideTooltip();
      } else {
        showTooltipFor(hit, x, y);
      }
    } else {
      hideTooltip();
    }
  }

  // ---------------------------------------------------------------------------
  // Легенда и picker: разметка
  // ---------------------------------------------------------------------------

  function buildLegend() {
    const checkIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
    CATEGORIES.forEach((cat, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'legend-item';
      btn.dataset.cat = String(index);
      btn.style.setProperty('--c', cat.color);
      btn.style.setProperty('--rgb', cat.rgb);
      btn.innerHTML =
        `<span class="swatch" aria-hidden="true"></span>` +
        `<span class="legend-name">${cat.label}</span>` +
        `<span class="legend-tail"><span class="legend-pct"></span><kbd class="legend-kbd" aria-hidden="true">${index + 1}</kbd></span>`;
      btn.setAttribute('aria-label', `${cat.label} — ${cat.ru}. Назначить выбранной ячейке.`);

      btn.addEventListener('click', () => {
        if (!state.selected) {
          showToast('Сначала нажмите на ячейку в круге, затем выберите категорию');
          return;
        }
        applyCategory(index);
      });
      btn.addEventListener('pointerenter', () => {
        if (state.selected) setPreview(index);
      });
      btn.addEventListener('pointerleave', () => {
        if (state.selected && state.previewCat !== null) setPreview(null);
      });
      btn.addEventListener('focus', () => {
        if (state.selected && btn.matches(':focus-visible')) setPreview(index);
      });
      btn.addEventListener('blur', () => {
        if (state.previewCat !== null) setPreview(null);
      });

      dom.legendList.appendChild(btn);
      legendButtons.push(btn);
    });
    // Иконка check понадобитсяpicker-кнопкам.
    buildLegend.checkIcon = checkIcon;
  }

  function buildPicker() {
    const checkIcon = buildLegend.checkIcon || '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
    const items = CATEGORIES.map((cat, index) => ({
      cat,
      index,
      key: String(index + 1),
      label: cat.label,
      ru: cat.ru
    }));
    // Дополнительный пункт «не выбрано»: переводит ячейку в серое состояние.
    items.push({ cat: UNSET_CATEGORY, index: UNSET, key: '0', label: 'UNSET', ru: 'Не выбрано' });

    items.forEach(({ cat, index, key, label, ru }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pick';
      btn.dataset.cat = String(index);
      btn.style.setProperty('--c', cat.color);
      btn.style.setProperty('--rgb', cat.rgb);
      btn.innerHTML =
        `<span class="swatch" aria-hidden="true"></span>` +
        `<span class="pick-name">${label}</span>` +
        `<span class="pick-ru">${ru}</span>` +
        `<kbd aria-hidden="true">${key}</kbd>` +
        `<span class="pick-check" aria-hidden="true">${checkIcon}</span>`;
      btn.setAttribute('aria-label', `${label} — ${ru}`);

      btn.addEventListener('click', () => applyCategory(index));
      btn.addEventListener('pointerenter', () => {
        if (state.selected) setPreview(index);
      });
      btn.addEventListener('pointerleave', () => {
        if (state.selected && state.previewCat !== null) setPreview(null);
      });
      btn.addEventListener('focus', () => {
        if (state.selected && btn.matches(':focus-visible')) setPreview(index);
      });
      btn.addEventListener('blur', () => {
        if (state.previewCat !== null) setPreview(null);
      });

      dom.pickerList.appendChild(btn);
      pickerButtons.push(btn);
    });
  }

  // ---------------------------------------------------------------------------
  // Синхронизация интерфейса
  // ---------------------------------------------------------------------------

  function updateLegendStats() {
    const stats = state.stats;
    legendButtons.forEach((btn, index) => {
      const cat = CATEGORIES[index];
      const pct = stats.pct[index];
      const pctText = formatPercent(pct);
      btn.querySelector('.legend-pct').textContent = pctText;
      btn.title = `${cat.label} · ${cat.ru} — ${formatHours(stats.hours[index])}, ${pct.toFixed(1)}% года`;
    });
  }

  function updateHistoryButtons() {
    dom.undoBtn.disabled = state.undo.length === 0;
    dom.redoBtn.disabled = state.redo.length === 0;
  }

  function selectionSummary() {
    const indices = selectedIndices();
    if (!indices.length) return null;
    let minDay = Infinity, maxDay = -Infinity, minSlot = Infinity, maxSlot = -Infinity;
    for (const idx of indices) {
      const day = Math.floor(idx / SLOTS);
      const slot = idx % SLOTS;
      if (day < minDay) minDay = day;
      if (day > maxDay) maxDay = day;
      if (slot < minSlot) minSlot = slot;
      if (slot > maxSlot) maxSlot = slot;
    }
    return { count: indices.length, minDay, maxDay, minSlot, maxSlot };
  }

  function formatSlotRange(fromSlot, toSlot) {
    return `${minutesToHHMM(fromSlot * 30)}–${minutesToHHMM((toSlot + 1) * 30)}`;
  }

  function updateCenter() {
    const days = state.dayCount;
    dom.centerMeta.textContent = `${state.year} · ${days} ${pluralDays(days)} · ${(days * SLOTS).toLocaleString('ru-RU')} ячеек`;

    const sel = state.selected;
    const hasSel = !!sel;
    dom.centerNote.hidden = hasSel;
    dom.centerSelection.hidden = !hasSel;
    if (!hasSel) return;

    const indices = selectedIndices();
    const summary = selectionSummary();
    // Дата и промежуток времени показываются, только если все выбранные ячейки в одном дне.
    if (indices.length > 1 && summary.minDay !== summary.maxDay) {
      dom.csDate.textContent = `Выбрано: ${indices.length} ячеек`;
      if (dom.csDot) dom.csDot.hidden = true;
      dom.csTime.hidden = true;
      dom.csTime.textContent = '';
    } else {
      dom.csDate.textContent = formatFullDate(summary.minDay);
      dom.csTime.textContent = formatSlotRange(summary.minSlot, summary.maxSlot);
      if (dom.csDot) dom.csDot.hidden = false;
      dom.csTime.hidden = false;
    }

    if (state.previewCat != null) {
      const cat = categoryAt(state.previewCat);
      dom.csSwatch.style.setProperty('--c', cat.color);
      dom.csSwatch.style.setProperty('--rgb', cat.rgb);
      dom.csName.textContent = cat.label;
      dom.csRu.textContent = cat.ru;
      return;
    }

    if (indices.length > 1) {
      const firstVal = state.cells[indices[0]];
      const uniform = indices.every((idx) => state.cells[idx] === firstVal);
      if (uniform) {
        const cat = categoryAt(firstVal);
        dom.csSwatch.style.setProperty('--c', cat.color);
        dom.csSwatch.style.setProperty('--rgb', cat.rgb);
        dom.csName.textContent = cat.label;
        dom.csRu.textContent = cat.ru;
      } else {
        dom.csSwatch.style.setProperty('--c', 'linear-gradient(135deg, #5c78ff, #aa69ff)');
        dom.csSwatch.style.setProperty('--rgb', '140, 150, 175');
        dom.csName.textContent = 'РАЗНЫЕ';
        dom.csRu.textContent = 'Разные категории';
      }
      return;
    }

    const idx = sel.day * SLOTS + sel.slot;
    const actual = state.cells[idx];
    const cat = categoryAt(actual);
    dom.csSwatch.style.setProperty('--c', cat.color);
    dom.csSwatch.style.setProperty('--rgb', cat.rgb);
    dom.csName.textContent = cat.label;
    dom.csRu.textContent = cat.ru;
  }

  function updateLegendHeader() {
    const count = selectedIndices().length;
    if (count > 1) {
      dom.legendTitle.textContent = 'Выберите категорию';
      dom.legendSub.textContent = `для ${count} выбранных ячеек`;
    } else if (state.selected) {
      dom.legendTitle.textContent = 'Выберите категорию';
      dom.legendSub.textContent = `для ${formatShortDate(state.selected.day)} · ${formatTime(state.selected.slot)}`;
    } else {
      dom.legendTitle.textContent = 'Категории';
      dom.legendSub.textContent = '9 сфер жизни · 30 минут';
    }
  }

  function updateHint() {
    const zoomed = state.zoom > 1.001;
    if (state.selected) {
      dom.hint.innerHTML =
        `<kbd class="h-kbd">1</kbd><span>–</span><kbd class="h-kbd">9</kbd><span class="h-accent">выбрать категорию</span>` +
        `<span class="h-sep">·</span><kbd class="h-kbd">0</kbd><span>не выбрано</span>` +
        `<span class="h-sep">·</span><span>Shift+ЛКМ — свободный выбор</span>` +
        `<span class="h-sep">·</span><span>ПКМ+протяжка — диапазон в дне</span>` +
        `<span class="h-sep">·</span><kbd class="h-kbd">Esc</kbd><span>снять выделение</span>` +
        (zoomed ? `<span class="h-sep">·</span><span>колесо — масштаб</span>` : '');
    } else if (zoomed) {
      dom.hint.innerHTML =
        `<span class="h-accent">колесо</span><span>— масштаб</span>` +
        `<span class="h-sep">·</span><span>перетаскивание — сдвинуть круг</span>` +
        `<span class="h-sep">·</span><kbd class="h-kbd">0</kbd><span>сбросить</span>`;
    } else {
      dom.hint.innerHTML =
        `<span>Наведите на ячейку, чтобы увидеть момент времени</span>` +
        `<span class="h-sep">·</span><span class="h-accent">клик — редактировать</span>` +
        `<span class="h-sep">·</span><span>Shift+ЛКМ — свободный выбор ячеек</span>` +
        `<span class="h-sep">·</span><span>ПКМ+протяжка — диапазон в одном дне</span>`;
    }
  }

  function syncUI() {
    const hasSel = !!state.selected;
    dom.app.classList.toggle('has-selection', hasSel);

    state.stats = computeStats();
    updateLegendStats();

    let activeCat = -1;
    if (hasSel) {
      const indices = selectedIndices();
      const firstVal = state.cells[indices[0]];
      activeCat = indices.every((idx) => state.cells[idx] === firstVal) ? firstVal : -1;
    }

    legendButtons.forEach((btn, index) => {
      btn.classList.toggle('is-active', index === activeCat);
      if (hasSel) btn.setAttribute('aria-pressed', index === activeCat ? 'true' : 'false');
      else btn.removeAttribute('aria-pressed');
    });
    pickerButtons.forEach((btn, index) => {
      btn.classList.toggle('is-current', index === activeCat);
      if (index === activeCat) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });

    if (hasSel) {
      const summary = selectionSummary();
      if (summary.count > 1 && summary.minDay !== summary.maxDay) {
        dom.pickerKicker.textContent = 'Куда отнести выбранные ячейки?';
        dom.pickerDate.textContent = `Выбрано: ${summary.count} ячеек`;
        dom.pickerTime.textContent = '';
        dom.pickerTime.hidden = true;
      } else {
        dom.pickerKicker.textContent = summary.count > 1 ? 'Куда отнести выбранные ячейки?' : 'Куда отнести эти 30 минут?';
        dom.pickerDate.textContent = formatFullDate(summary.minDay);
        dom.pickerTime.textContent = formatSlotRange(summary.minSlot, summary.maxSlot);
        dom.pickerTime.hidden = false;
      }
    }

    updateCenter();
    updateLegendHeader();
    updateHint();
    updateHistoryButtons();

    dom.yearLabel.textContent = String(state.year);
    dom.prevYear.disabled = state.year <= MIN_YEAR;
    dom.nextYear.disabled = state.year >= MAX_YEAR;
  }

  function setPreview(catIndex) {
    if (!state.selected) return;
    const next = catIndex == null ? null : catIndex;
    if (state.previewCat === next) return;
    state.previewCat = next;
    drawOverlay();
    updateCenter();
  }

  // ---------------------------------------------------------------------------
  // Picker
  // ---------------------------------------------------------------------------

  function isSheetMode() {
    return sheetMedia.matches;
  }

  function positionPickerAt(x, y) {
    const picker = dom.picker;
    const sheet = isSheetMode();
    picker.classList.toggle('is-sheet', sheet);
    if (sheet) {
      picker.style.left = '';
      picker.style.top = '';
      return;
    }
    const w = picker.offsetWidth;
    const h = picker.offsetHeight;
    const gap = 18;
    const margin = 12;
    const topSafe = 74;

    let left = x + gap;
    if (left + w > window.innerWidth - margin) left = x - gap - w;
    if (left < margin) left = clamp(x - w / 2, margin, Math.max(margin, window.innerWidth - w - margin));

    let top = y - h * 0.42;
    const maxTop = Math.max(topSafe, window.innerHeight - h - margin);
    top = clamp(top, topSafe, maxTop);

    picker.style.left = `${Math.round(left)}px`;
    picker.style.top = `${Math.round(top)}px`;
  }

  function positionPickerForSelection(pointer) {
    if (!state.selected) return;
    const pt = pointer || cellClientPoint(state.selected.day, state.selected.slot);
    positionPickerAt(pt.x, pt.y);
  }

  function openPicker(pointer) {
    if (!state.selected) return;
    state.pickerOpen = true;
    dom.picker.hidden = false;
    dom.picker.classList.toggle('is-sheet', isSheetMode());
    dom.picker.style.animation = 'none';
    // Перезапуск анимации появления.
    void dom.picker.offsetWidth;
    dom.picker.style.animation = '';
    syncUI();
    positionPickerForSelection(pointer);
    hideTooltip();

    // Фокус на контейнере, а не на первой опции: так picker удобен с клавиатуры
    // (Tab → закрыть → варианты) и не показывает лишнюю рамку после клика мышью.
    dom.picker.focus({ preventScroll: true });
  }

  function hidePickerSilently() {
    state.pickerOpen = false;
    state.previewCat = null;
    dom.picker.hidden = true;
    dom.picker.classList.remove('is-sheet');
  }

  function closePicker() {
    if (!state.pickerOpen) return;
    hidePickerSilently();
    drawOverlay();
    updateCenter();
  }

  // ---------------------------------------------------------------------------
  // Выбор и редактирование ячеек
  // ---------------------------------------------------------------------------

  function selectedIndex() {
    return state.selected ? state.selected.day * SLOTS + state.selected.slot : -1;
  }

  // Индексы всех выбранных ячеек: для одиночного выбора — одна ячейка,
  // для множественного — массив state.multi (включая опорную).
  function selectedIndices() {
    if (!state.selected) return [];
    if (state.multi.length) return state.multi;
    return [state.selected.day * SLOTS + state.selected.slot];
  }

  function isIndexSelected(idx) {
    if (!state.selected) return false;
    if (state.multi.length) return state.multi.indexOf(idx) !== -1;
    return state.selected.day * SLOTS + state.selected.slot === idx;
  }

  function describeSelection() {
    const count = selectedIndices().length;
    if (count > 1) return `Выбрано ячеек: ${count}.`;
    return `Выбрано: ${formatFullDate(state.selected.day)}, ${formatTime(state.selected.slot)}. ` +
      `Сейчас: ${categoryAt(state.cells[state.selected.day * SLOTS + state.selected.slot]).ru}. ` +
      `Нажмите 1–9 или выберите категорию в списке.`;
  }

  function selectCell(day, slot, opts = {}) {
    const normalizedDay = ((day % state.dayCount) + state.dayCount) % state.dayCount;
    const normalizedSlot = clamp(slot, 0, SLOTS - 1);
    state.selected = { day: normalizedDay, slot: normalizedSlot };
    state.multi = [];
    state.previewCat = null;
    state.hovered = null;
    state.pointer.x = 0;
    state.pointer.y = 0;
    hideTooltip();
    refreshCursor();
    drawOverlay();

    if (opts.openPicker) {
      openPicker(opts.pointer);
    } else {
      closePicker();
    }
    syncUI();
    announce(describeSelection());
  }

  // Применяет набор индексов как выделение (опорная ячейка — anchorIdx).
  function applySelectionIndices(indices, anchorIdx) {
    const unique = Array.from(new Set(indices))
      .filter((idx) => idx >= 0 && idx < state.dayCount * SLOTS)
      .sort((a, b) => a - b);
    if (!unique.length) {
      clearSelection();
      return false;
    }
    if (unique.indexOf(anchorIdx) === -1) anchorIdx = unique[0];
    state.selected = { day: Math.floor(anchorIdx / SLOTS), slot: anchorIdx % SLOTS };
    state.multi = unique.length > 1 ? unique : [];
    state.previewCat = null;
    state.hovered = null;
    hideTooltip();
    refreshCursor();
    drawOverlay();
    syncUI();
    return true;
  }

  // Shift+клик: переключить одну ячейку в выбранных (дни могут быть любыми).
  function toggleShiftCell(day, slot, pointer) {
    const idx = day * SLOTS + slot;
    const current = selectedIndices();
    const exists = current.indexOf(idx) !== -1;
    const next = exists ? current.filter((i) => i !== idx) : current.concat([idx]);
    if (!next.length) {
      clearSelection();
      return;
    }
    const anchorIdx = state.selected ? state.selected.day * SLOTS + state.selected.slot : idx;
    applySelectionIndices(next, anchorIdx);
    openPicker(pointer);
    announce(describeSelection());
  }

  // Shift+ЛКМ: свободное выделение ячеек «рисованием» по квадратикам,
  // в том числе из разных дней. Протяжка добавляет ячейки к выбранным.
  function beginShiftSelection(event) {
    if (state.modalOpen || event.button !== 0 || !event.shiftKey) return false;
    const hit = eventToCell(event.clientX, event.clientY);
    if (!hit) return false;
    const current = selectedIndices();
    const idx = hit.day * SLOTS + hit.slot;
    const painted = new Set(current);
    const startWasSelected = painted.has(idx);
    painted.add(idx);
    const anchorIdx = state.selected ? state.selected.day * SLOTS + state.selected.slot : idx;
    state.shiftDrag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      startIdx: idx,
      startWasSelected,
      anchorIdx,
      painted
    };
    hidePickerSilently();
    try {
      dom.chartWrap.setPointerCapture(event.pointerId);
    } catch (err) {
      // ignore
    }
    applySelectionIndices(Array.from(painted), anchorIdx);
    return true;
  }

  function updateShiftSelection(event) {
    const drag = state.shiftDrag;
    if (!drag || event.pointerId !== drag.id) return false;
    const hit = eventToCell(event.clientX, event.clientY);
    const hitIdx = hit ? hit.day * SLOTS + hit.slot : -1;
    if (!drag.moved) {
      const farEnough = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6;
      if (farEnough || (hitIdx >= 0 && hitIdx !== drag.startIdx)) drag.moved = true;
    }
    if (!drag.moved) return true;
    if (hitIdx < 0 || drag.painted.has(hitIdx)) return true;
    drag.painted.add(hitIdx);
    applySelectionIndices(Array.from(drag.painted), drag.anchorIdx);
    return true;
  }

  function endShiftSelection(event, cancelled) {
    const drag = state.shiftDrag;
    if (!drag || event.pointerId !== drag.id) return;
    state.shiftDrag = null;
    try {
      dom.chartWrap.releasePointerCapture(event.pointerId);
    } catch (err) {
      // ignore
    }
    if (cancelled) return;
    if (!drag.moved && drag.startWasSelected) {
      // Shift+клик по уже выбранной ячейке без протяжки — убрать её из выбора.
      const next = selectedIndices().filter((i) => i !== drag.startIdx);
      if (!next.length) {
        clearSelection();
      } else {
        const anchorIdx = next.indexOf(drag.anchorIdx) !== -1 ? drag.anchorIdx : next[0];
        applySelectionIndices(next, anchorIdx);
      }
    }
    state.suppressClick = true;
    window.setTimeout(() => {
      state.suppressClick = false;
    }, 0);
    if (state.selected) {
      openPicker();
      announce(describeSelection());
    }
  }

  // ПКМ с зажатием и протяжкой: выделить диапазон ячеек в одном дне.
  function beginRightSelection(event) {
    if (state.modalOpen || event.button !== 2) return false;
    const hit = eventToCell(event.clientX, event.clientY);
    if (!hit) return false;
    state.rightDrag = {
      id: event.pointerId,
      day: hit.day,
      startSlot: hit.slot,
      endSlot: hit.slot
    };
    state.selected = { day: hit.day, slot: hit.slot };
    state.multi = [];
    state.previewCat = null;
    state.hovered = null;
    hidePickerSilently();
    hideTooltip();
    try {
      dom.chartWrap.setPointerCapture(event.pointerId);
    } catch (err) {
      // ignore
    }
    drawOverlay();
    syncUI();
    return true;
  }

  // Ближайшая к курсору ячейка исходного дня (в пределах того же дня).
  function nearestSlotInDay(day, clientX, clientY) {
    let bestSlot = 0;
    let bestDist = Infinity;
    for (let slot = 0; slot < SLOTS; slot++) {
      const pt = cellClientPoint(day, slot);
      const dx = pt.x - clientX;
      const dy = pt.y - clientY;
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        bestSlot = slot;
      }
    }
    return bestSlot;
  }

  function updateRightSelection(event) {
    const drag = state.rightDrag;
    if (!drag || event.pointerId !== drag.id) return false;
    const hit = eventToCell(event.clientX, event.clientY);
    // Диапазон ограничен одним днём: если курсор ушёл в другой день
    // (или вышел за пределы кольца), берём ближайшую к нему ячейку исходного дня.
    const slot = hit && hit.day === drag.day
      ? hit.slot
      : nearestSlotInDay(drag.day, event.clientX, event.clientY);
    if (slot === drag.endSlot) return true;
    drag.endSlot = slot;
    const from = Math.min(drag.startSlot, drag.endSlot);
    const to = Math.max(drag.startSlot, drag.endSlot);
    const base = drag.day * SLOTS;
    const indices = [];
    for (let s = from; s <= to; s++) indices.push(base + s);
    state.selected = { day: drag.day, slot: drag.startSlot };
    state.multi = indices.length > 1 ? indices : [];
    state.previewCat = null;
    state.hovered = null;
    hideTooltip();
    drawOverlay();
    syncUI();
    return true;
  }

  function endRightSelection(event, cancelled) {
    const drag = state.rightDrag;
    if (!drag || event.pointerId !== drag.id) return;
    state.rightDrag = null;
    try {
      dom.chartWrap.releasePointerCapture(event.pointerId);
    } catch (err) {
      // ignore
    }
    if (cancelled) return;
    refreshCursor();
    if (state.selected) {
      openPicker();
      announce(describeSelection());
    }
  }

  function clearSelection() {
    if (!state.selected && !state.pickerOpen) return;
    state.selected = null;
    state.multi = [];
    hidePickerSilently();
    drawOverlay();
    syncUI();
  }

  function pushUndo(action) {
    state.undo.push(action);
    if (state.undo.length > MAX_HISTORY) state.undo.shift();
    state.redo.length = 0;
    updateHistoryButtons();
  }

  function applyCategory(catIndex) {
    if (!state.selected) {
      showToast('Сначала нажмите на ячейку в круге, затем выберите категорию');
      return;
    }
    const indices = selectedIndices();
    const items = [];
    for (const idx of indices) {
      const from = state.cells[idx];
      if (from !== catIndex) {
        items.push({ day: Math.floor(idx / SLOTS), slot: idx % SLOTS, from, to: catIndex });
      }
    }
    if (!items.length) {
      state.previewCat = null;
      closePicker();
      drawOverlay();
      updateCenter();
      return;
    }

    pushUndo({ year: state.year, items });
    for (const item of items) state.cells[item.day * SLOTS + item.slot] = catIndex;
    state.previewCat = null;
    saveCurrentYear();
    closePicker();
    drawBase();
    drawOverlay();
    syncUI();

    if (!prefersReducedMotion) {
      dom.overlayCanvas.animate(
        [{ opacity: 0.45 }, { opacity: 1 }],
        { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
      );
    }

    const cat = categoryAt(catIndex);
    const ru = catIndex === UNSET ? 'не выбрано' : cat.ru;
    if (items.length === 1) {
      const item = items[0];
      if (catIndex === UNSET) {
        showToast(`${formatShortDate(item.day)} · ${formatTime(item.slot)} → не выбрано`, 1700);
        announce(`${formatFullDate(item.day)}, ${formatTime(item.slot)} — теперь не выбрано.`);
      } else {
        showToast(`${formatShortDate(item.day)} · ${formatTime(item.slot)} → ${cat.ru}`, 1700);
        announce(`${formatFullDate(item.day)}, ${formatTime(item.slot)} — теперь ${cat.label}, ${cat.ru}.`);
      }
    } else {
      showToast(`Выбрано ячеек: ${items.length} → ${ru}`, 1800);
      announce(`Изменено ячеек: ${items.length} — теперь ${ru}.`);
    }
  }

  function restoreHistory(action, direction, sourceKey) {
    if (!action) return;
    if (state.year !== action.year) {
      switchYear(action.year, { animate: false });
    }

    state[sourceKey].push(action);
    state.previewCat = null;
    state.hovered = null;
    hidePickerSilently();
    hideTooltip();

    if (action.type === 'reset') {
      state.cells = direction === 'undo'
        ? action.before.slice()
        : new Uint8Array(action.before.length).fill(UNSET);
      state.selected = null;
      state.multi = [];
      resetZoom(false);
      saveCurrentYear();
      drawBase();
      drawOverlay();
      syncUI();
      announce(direction === 'undo' ? 'Изменения возвращены.' : 'Все ячейки снова серые.');
      return;
    }

    const items = action.items || [];
    const restored = [];
    for (const item of items) {
      const idx = item.day * SLOTS + item.slot;
      state.cells[idx] = direction === 'undo' ? item.from : item.to;
      restored.push(idx);
    }
    if (items.length) {
      const first = items[0];
      state.selected = { day: first.day, slot: first.slot };
      state.multi = restored.length > 1 ? restored.slice().sort((a, b) => a - b) : [];
    }
    saveCurrentYear();
    drawBase();
    drawOverlay();
    syncUI();

    if (items.length === 1) {
      const item = items[0];
      const targetValue = direction === 'undo' ? item.from : item.to;
      const cat = categoryAt(targetValue);
      announce(`${formatFullDate(item.day)}, ${formatTime(item.slot)} — ${cat.label}, ${cat.ru}.`);
    } else if (items.length > 1) {
      announce(`Изменено ячеек: ${items.length}.`);
    }
  }

  function undo() {
    if (!state.undo.length) return;
    const action = state.undo.pop();
    restoreHistory(action, 'undo', 'redo');
  }

  function redo() {
    if (!state.redo.length) return;
    const action = state.redo.pop();
    restoreHistory(action, 'redo', 'undo');
  }

  function clearYear() {
    const allGray = state.cells.every((value) => value === UNSET);
    if (allGray) {
      showToast('Все ячейки уже серые');
      return;
    }
    const before = state.cells.slice();
    pushUndo({ type: 'reset', year: state.year, before });
    state.cells = new Uint8Array(before.length).fill(UNSET);
    state.selected = null;
    state.multi = [];
    state.hovered = null;
    state.previewCat = null;
    hidePickerSilently();
    hideTooltip();
    resetZoom(false);
    saveCurrentYear();
    drawBase();
    drawOverlay();
    syncUI();

    if (!prefersReducedMotion) {
      dom.baseCanvas.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
    }
    showToast(`${state.year}: все ячейки стали серыми · Ctrl+Z — вернуть`, 3200);
    announce(`${state.year}: все ячейки стали серыми. Отменить действие можно сочетанием Ctrl+Z.`);
  }

  function moveSelection(dayDelta, slotDelta) {
    if (!state.selected) return;
    const nextDay = ((state.selected.day + dayDelta) % state.dayCount + state.dayCount) % state.dayCount;
    const nextSlot = clamp(state.selected.slot + slotDelta, 0, SLOTS - 1);
    if (nextDay === state.selected.day && nextSlot === state.selected.slot) return;

    state.selected = { day: nextDay, slot: nextSlot };
    state.multi = [];
    state.previewCat = null;
    state.hovered = null;
    hideTooltip();
    refreshCursor();
    drawOverlay();
    syncUI();
    if (state.pickerOpen) {
      positionPickerForSelection();
      const current = pickerButtons.find((btn) => btn.classList.contains('is-current'));
      if (current && !isSheetMode()) current.focus({ preventScroll: true });
    }
    announce(`${formatFullDate(nextDay)}, ${formatTime(nextSlot)}. ${categoryAt(state.cells[nextDay * SLOTS + nextSlot]).ru}.`);
  }

  // ---------------------------------------------------------------------------
  // Переключение года
  // ---------------------------------------------------------------------------

  function switchYear(year, opts = {}) {
    const nextYear = clampYear(year);
    const animate = opts.animate !== false;
    if (nextYear === state.year && !opts.force) return;

    loadYearData(nextYear);
    resetZoom(false);
    dom.yearLabel.textContent = String(nextYear);
    updateGeometry();
    drawBase();
    drawOverlay();
    syncUI();

    if (animate && !prefersReducedMotion) {
      dom.baseCanvas.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 360, easing: 'ease-out' });
      dom.yearLabel.animate(
        [{ opacity: 0.2, transform: 'translateY(3px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 260, easing: 'ease-out' }
      );
    }
    announce(`Показан ${nextYear} год. ${state.stats.pct[8].toFixed(0)}% времени — работа.`);
  }

  // ---------------------------------------------------------------------------
  // Модальные окна
  // ---------------------------------------------------------------------------

  const RESET_STEPS = [
    {
      title: 'Сбросить весь год?',
      text: 'Все ячейки выбранного года станут серыми: категории и проценты обнулятся.',
      confirm: 'Продолжить'
    },
    {
      title: 'Вы уверены?',
      text: 'Сброс затронет весь год целиком. Вернуть данные можно будет только кнопкой отмены или Ctrl+Z до перезагрузки страницы.',
      confirm: 'Всё равно продолжить'
    },
    {
      title: 'Ты точно точно точно уверен???',
      text: 'Это последний шаг — после подтверждения год станет пустым.',
      confirm: 'Да, сбросить',
      danger: true
    }
  ];

  function showResetStep(stepIndex) {
    const step = RESET_STEPS[stepIndex];
    state.resetStep = stepIndex;
    dom.resetTitle.textContent = step.title;
    dom.resetText.textContent = step.text;
    dom.resetConfirmBtn.textContent = step.confirm;
    dom.resetConfirmBtn.classList.toggle('btn--primary', !step.danger);
    dom.resetConfirmBtn.classList.toggle('btn--danger', !!step.danger);
  }

  function requestReset() {
    const allGray = state.cells.every((value) => value === UNSET);
    if (allGray) {
      showToast('Все ячейки уже серые');
      return;
    }
    if (state.modalOpen) return;
    closeSharePopover(false);
    state.modalOpen = true;
    state.activeModal = 'reset';
    state.lastFocusBeforeModal = document.activeElement;
    hideTooltip();
    showResetStep(0);
    dom.resetBackdrop.hidden = false;
    window.requestAnimationFrame(() => {
      const dialog = activeDialog();
      if (dialog) dialog.focus({ preventScroll: true });
    });
  }

  function advanceReset() {
    if (state.activeModal !== 'reset') return;
    const next = state.resetStep + 1;
    if (next < RESET_STEPS.length) {
      showResetStep(next);
      dom.resetCancelBtn.focus({ preventScroll: true });
      return;
    }
    closeModal();
    clearYear();
  }

  function activeDialog() {
    if (state.activeModal === 'embed' && !dom.embedBackdrop.hidden) return dom.embedBackdrop.querySelector('.modal');
    if (state.activeModal === 'auth' && !dom.authBackdrop.hidden) return dom.authBackdrop.querySelector('.modal');
    if (state.activeModal === 'reset' && !dom.resetBackdrop.hidden) return dom.resetBackdrop.querySelector('.modal');
    return null;
  }

  function openAuthModal() {
    if (state.modalOpen) return;
    closeSharePopover(false);
    state.modalOpen = true;
    state.activeModal = 'auth';
    state.lastFocusBeforeModal = document.activeElement;
    hideTooltip();
    dom.authBackdrop.hidden = false;
    document.dispatchEvent(new CustomEvent('myid:auth-modal-open'));
    trackEvent('auth_open');
    window.requestAnimationFrame(() => {
      const dialog = activeDialog();
      if (dialog) dialog.focus({ preventScroll: true });
    });
  }

  function clearEmbedPreview() {
    if (state.embedPreviewUrl) {
      URL.revokeObjectURL(state.embedPreviewUrl);
      state.embedPreviewUrl = null;
    }
    dom.embedPreviewImg.classList.remove('is-loaded');
    dom.embedPreviewImg.removeAttribute('src');
  }

  function resetCopyButton() {
    window.clearTimeout(state.copyResetTimer);
    dom.copySnippetBtn.textContent = 'Копировать';
  }

  function prepareEmbedPreview() {
    clearEmbedPreview();
    try {
      const svg = buildExportSVG();
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      state.embedPreviewUrl = URL.createObjectURL(blob);
      dom.embedPreviewImg.src = state.embedPreviewUrl;
    } catch (err) {
      dom.embedPreviewImg.removeAttribute('src');
    }
  }

  function buildEmbedSnippet(year, fileName) {
    return [
      `<a href="${CANONICAL_URL}">`,
      `  <img src="${fileName}" alt="${BRAND_NAME} — ${year}" width="100%">`,
      '</a>'
    ].join('\n');
  }

  function openEmbedModal() {
    if (state.modalOpen) return;
    closeSharePopover(false);
    state.modalOpen = true;
    state.activeModal = 'embed';
    state.lastFocusBeforeModal = document.activeElement;
    hideTooltip();

    const fileName = `yearmetry-${state.year}.svg`;
    dom.embedFileName.textContent = fileName;
    dom.embedSnippet.textContent = buildEmbedSnippet(state.year, fileName);
    resetCopyButton();
    prepareEmbedPreview();
    dom.embedBackdrop.hidden = false;
    trackEvent('embed_open', { year: state.year });
    window.requestAnimationFrame(() => {
      const dialog = activeDialog();
      if (dialog) dialog.focus({ preventScroll: true });
    });
  }

  function closeModal(restoreFocus = true) {
    if (!state.modalOpen) return;
    state.modalOpen = false;
    state.activeModal = null;
    state.resetStep = 0;
    dom.embedBackdrop.hidden = true;
    dom.authBackdrop.hidden = true;
    dom.resetBackdrop.hidden = true;
    clearEmbedPreview();
    resetCopyButton();
    if (restoreFocus && state.lastFocusBeforeModal && document.contains(state.lastFocusBeforeModal)) {
      state.lastFocusBeforeModal.focus({ preventScroll: true });
    }
    state.lastFocusBeforeModal = null;
  }

  function trapModalFocus(event) {
    if (event.key !== 'Tab') return;
    const dialog = activeDialog();
    if (!dialog) return;
    const focusable = Array.from(dialog.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'))
      .filter((el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (!dialog.contains(active)) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (active === dialog) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function fallbackCopyText(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (err) {
      copied = false;
    }
    area.remove();
    return copied;
  }

  function selectSnippetText() {
    const range = document.createRange();
    range.selectNodeContents(dom.embedSnippet);
    const selection = window.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    selection.addRange(range);
  }

  async function copyEmbedSnippet() {
    const text = dom.embedSnippet.textContent;
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (err) {
      copied = false;
    }
    if (!copied) copied = fallbackCopyText(text);
    if (!copied) {
      selectSnippetText();
      showToast('Не удалось скопировать автоматически — код уже выделен');
      return;
    }
    dom.copySnippetBtn.textContent = 'Скопировано ✓';
    window.clearTimeout(state.copyResetTimer);
    state.copyResetTimer = window.setTimeout(() => {
      dom.copySnippetBtn.textContent = 'Копировать';
    }, 1800);
    trackEvent('embed_copy', { year: state.year });
    showToast('Код для README скопирован');
  }

  // ---------------------------------------------------------------------------
  // Поделиться
  // ---------------------------------------------------------------------------

  function trackEvent(name, params) {
    try {
      if (window.MyYearAnalytics && typeof window.MyYearAnalytics.track === 'function') {
        window.MyYearAnalytics.track(name, params);
      }
    } catch (err) {
      // Аналитика не должна ломать интерфейс.
    }
  }

  function buildShareUrl(source) {
    try {
      const url = new URL(CANONICAL_URL);
      url.searchParams.set('utm_source', source);
      url.searchParams.set('utm_medium', 'social');
      url.searchParams.set('utm_campaign', 'share_button');
      url.searchParams.set('utm_content', `year_${state.year}`);
      return url.toString();
    } catch (err) {
      return CANONICAL_URL;
    }
  }

  function shareText() {
    const cells = (state.dayCount * SLOTS).toLocaleString('ru-RU');
    return `Мой ${state.year} год в ${cells} клетках — ${BRAND_NAME}`;
  }

  function shareIntent(network) {
    const text = encodeURIComponent(shareText());
    if (network === 'telegram') {
      return `https://t.me/share/url?url=${encodeURIComponent(buildShareUrl('telegram'))}&text=${text}`;
    }
    if (network === 'vk') {
      return `https://vk.com/share.php?url=${encodeURIComponent(buildShareUrl('vk'))}&title=${text}`;
    }
    if (network === 'x') {
      return `https://x.com/intent/post?url=${encodeURIComponent(buildShareUrl('x'))}&text=${text}`;
    }
    return CANONICAL_URL;
  }

  function positionSharePopover() {
    const br = dom.shareBtn.getBoundingClientRect();
    const w = dom.sharePopover.offsetWidth || 282;
    const h = dom.sharePopover.offsetHeight || 236;
    const margin = 12;
    const left = clamp(br.right - w, margin, Math.max(margin, window.innerWidth - w - margin));
    let top = br.bottom + 10;
    if (top + h > window.innerHeight - margin) top = Math.max(margin, br.top - h - 10);
    dom.sharePopover.style.left = `${Math.round(left)}px`;
    dom.sharePopover.style.top = `${Math.round(top)}px`;
  }

  function openSharePopover() {
    if (state.modalOpen) return;
    closeBgPopover();
    dom.sharePopover.hidden = false;
    state.sharePopoverOpen = true;
    dom.shareBtn.setAttribute('aria-expanded', 'true');
    ['telegram', 'vk', 'x'].forEach((network) => {
      const link = dom.sharePopover.querySelector(`[data-share="${network}"]`);
      if (link) link.setAttribute('href', shareIntent(network));
    });
    positionSharePopover();
    dom.sharePopover.focus({ preventScroll: true });
    trackEvent('share_open', { year: state.year });
  }

  // ---------------------------------------------------------------------------
  // Экспорт: PNG и SVG-открытка для GitHub
  // ---------------------------------------------------------------------------

  function drawExportCenter(ctx, size) {
    const cx = size / 2;
    const cy = size / 2;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e9ebef';
    ctx.font = '400 62px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText(BRAND_NAME, cx, cy - 12);

    ctx.fillStyle = 'rgba(236, 239, 245, 0.46)';
    ctx.font = '500 20px "Helvetica Neue", Helvetica, Arial, sans-serif';
    const meta = `${state.year} · ${state.dayCount} ${pluralDays(state.dayCount)} · ${(state.dayCount * SLOTS).toLocaleString('ru-RU')} ячеек`;
    drawSpacedText(ctx, meta, cx, cy + 46, 1.1, 'center');

    ctx.fillStyle = 'rgba(236, 239, 245, 0.3)';
    ctx.font = '400 17px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText('одна ячейка = 30 минут', cx, cy + 82);
    ctx.restore();
  }

  function drawExportLegend(ctx, size) {
    const stats = computeStats();
    const x = 64;
    ctx.save();
    ctx.fillStyle = 'rgba(236, 239, 245, 0.34)';
    ctx.font = '700 15px "Helvetica Neue", Helvetica, Arial, sans-serif';
    drawSpacedText(ctx, 'КАТЕГОРИИ', x + 8, 1198, 2.2, 'left');

    CATEGORIES.forEach((cat, index) => {
      const cy = 1246 + index * 38;
      ctx.save();
      ctx.shadowColor = `rgba(${cat.rgb}, 0.45)`;
      ctx.shadowBlur = 12;
      ctx.fillStyle = cat.color;
      roundRectPath(ctx, x + 8, cy - 10, 20, 20, 5);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(238, 241, 246, 0.82)';
      ctx.font = '600 19px "Helvetica Neue", Helvetica, Arial, sans-serif';
      drawSpacedText(ctx, cat.label, x + 42, cy, 2.0, 'left');

      ctx.fillStyle = 'rgba(236, 239, 245, 0.37)';
      ctx.font = '500 17px "Helvetica Neue", Helvetica, Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatPercent(stats.pct[index]), x + 258, cy + 1);
    });
    ctx.restore();
  }

  function drawExportWatermark(ctx, size) {
    const baseline = size - 52;
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = '600 21px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillStyle = 'rgba(236, 239, 245, 0.52)';
    ctx.fillText(SITE_HOST, size - 72, baseline);
    ctx.beginPath();
    ctx.fillStyle = '#f3922f';
    ctx.arc(size - 56, baseline, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function buildExportCanvas() {
    const size = 1600;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createRadialGradient(size * 0.55, size * 0.46, size * 0.04, size * 0.5, size * 0.5, size * 0.78);
    bg.addColorStop(0, '#0d0f13');
    bg.addColorStop(0.48, '#08090b');
    bg.addColorStop(1, '#050607');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    const monthStarts = getMonthStarts(state.year);
    const geo = makeGeo(size, state.dayCount, monthStarts);
    drawChart(ctx, geo, state.cells);
    drawExportCenter(ctx, size);
    drawExportLegend(ctx, size);
    drawExportWatermark(ctx, size);
    return canvas;
  }

  function triggerDownload(url, filename, revoke) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (revoke) window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportPNG() {
    try {
      const canvas = buildExportCanvas();
      const filename = `yearmetry-${state.year}.png`;
      if (canvas.toBlob) {
        canvas.toBlob((blob) => {
          if (blob) triggerDownload(URL.createObjectURL(blob), filename, true);
          else triggerDownload(canvas.toDataURL('image/png'), filename, false);
          trackEvent('export_png', { year: state.year });
          showToast(`PNG за ${state.year} год сохранён`);
        }, 'image/png');
      } else {
        triggerDownload(canvas.toDataURL('image/png'), filename, false);
        trackEvent('export_png', { year: state.year });
        showToast(`PNG за ${state.year} год сохранён`);
      }
    } catch (err) {
      showToast('Не удалось сохранить PNG — попробуйте ещё раз');
    }
  }

  function escapeXml(value) {
    return String(value).replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[ch]));
  }

  function fmtSvg(n) {
    return (Math.round(n * 10) / 10).toString();
  }

  function polarPoint(cx, cy, r, angle) {
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  }

  function svgArcPath(cx, cy, r, a0, a1) {
    const p0 = polarPoint(cx, cy, r, a0);
    const p1 = polarPoint(cx, cy, r, a1);
    return `M${fmtSvg(p0.x)} ${fmtSvg(p0.y)}A${fmtSvg(r)} ${fmtSvg(r)} 0 0 1 ${fmtSvg(p1.x)} ${fmtSvg(p1.y)}`;
  }

  function buildExportSVG() {
    const size = 1600;
    const g = makeGeo(size, state.dayCount, getMonthStarts(state.year));
    const cells = state.cells;
    const stats = computeStats();
    const SVG_FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";
    const out = [];

    out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-labelledby="title desc">`);
    out.push(`<title id="title">${BRAND_NAME} — ${state.year}</title>`);
    const grayCount = stats.total - stats.counts.reduce((sum, count) => sum + count, 0);
    out.push(`<desc id="desc">Круговая карта года: ${state.dayCount} ${pluralDays(state.dayCount)}, 48 получасовых ячеек в каждом дне. ${CATEGORIES.map((c, i) => `${c.label} ${formatPercent(stats.pct[i])}`).join(', ')}. Серых ячеек без категории: ${grayCount}. </desc>`);
    out.push('<defs><radialGradient id="bg" cx="55%" cy="46%" r="72%"><stop offset="0" stop-color="#0d0f13"/><stop offset=".48" stop-color="#08090b"/><stop offset="1" stop-color="#050607"/></radialGradient></defs>');
    out.push(`<rect width="${size}" height="${size}" fill="url(#bg)"/>`);

    // Направляющие дуги и разметка месяцев.
    out.push('<g fill="none" stroke-linecap="butt">');
    for (let m = 0; m < 12; m++) {
      const a0 = -HALF_PI + g.monthStarts[m] * g.dayAngle + g.monthGap / 2;
      const a1 = -HALF_PI + g.monthStarts[m + 1] * g.dayAngle - g.monthGap / 2;
      out.push(`<path d="${svgArcPath(g.cx, g.cy, g.rInnerAccent, a0, a1)}" stroke="#eaeef6" stroke-opacity=".3" stroke-width="${fmtSvg(Math.max(1.4, g.size * 0.0015))}"/>`);
    }
    out.push(`<g stroke="#eaeef6" stroke-opacity=".2" stroke-width="${fmtSvg(Math.max(1.2, g.size * 0.0011))}">`);
    for (let m = 0; m < 12; m++) {
      const a = -HALF_PI + g.monthStarts[m] * g.dayAngle;
      const p0 = polarPoint(g.cx, g.cy, g.R_IN - g.size * 0.004, a);
      const p1 = polarPoint(g.cx, g.cy, g.R_IN - g.size * 0.028, a);
      out.push(`<path d="M${fmtSvg(p0.x)} ${fmtSvg(p0.y)}L${fmtSvg(p1.x)} ${fmtSvg(p1.y)}"/>`);
    }
    out.push('</g>');
    for (let m = 0; m < 12; m++) {
      const a0 = -HALF_PI + g.monthStarts[m] * g.dayAngle + g.monthGap / 2;
      const a1 = -HALF_PI + g.monthStarts[m + 1] * g.dayAngle - g.monthGap / 2;
      out.push(`<path d="${svgArcPath(g.cx, g.cy, g.rArc, a0, a1)}" stroke="#e2e7f1" stroke-opacity=".2" stroke-width="${fmtSvg(Math.max(1.4, g.size * 0.00135))}"/>`);
    }
    out.push(`<g stroke="#e2e7f1" stroke-opacity=".22" stroke-width="${fmtSvg(Math.max(1.3, g.size * 0.0013))}">`);
    for (let m = 0; m < 12; m++) {
      const boundary = -HALF_PI + g.monthStarts[m] * g.dayAngle;
      for (const side of [-1, 1]) {
        const a = boundary + side * g.monthGap / 2;
        const p0 = polarPoint(g.cx, g.cy, g.rArc - g.tickLen, a);
        const p1 = polarPoint(g.cx, g.cy, g.rArc + g.tickLen, a);
        out.push(`<path d="M${fmtSvg(p0.x)} ${fmtSvg(p0.y)}L${fmtSvg(p1.x)} ${fmtSvg(p1.y)}"/>`);
      }
    }
    out.push('</g></g>');

    // Ячейки: одна фигура-путь на категорию (включая серые «без категории»),
    // координаты уже повёрнуты.
    const paths = CATEGORIES.map(() => []);
    paths.push([]);
    for (let day = 0; day < state.dayCount; day++) {
      const angle = dayRotation(day, g);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const offset = day * SLOTS;
      for (let s = 0; s < SLOTS; s++) {
        const sr = g.slots[s];
        const xr0 = sr.r - sr.h / 2;
        const xr1 = sr.r + sr.h / 2;
        const yt0 = -sr.w / 2;
        const yt1 = sr.w / 2;
        const x00 = (g.cx + xr0 * cos - yt0 * sin).toFixed(1);
        const y00 = (g.cy + xr0 * sin + yt0 * cos).toFixed(1);
        const x10 = (g.cx + xr1 * cos - yt0 * sin).toFixed(1);
        const y10 = (g.cy + xr1 * sin + yt0 * cos).toFixed(1);
        const x11 = (g.cx + xr1 * cos - yt1 * sin).toFixed(1);
        const y11 = (g.cy + xr1 * sin + yt1 * cos).toFixed(1);
        const x01 = (g.cx + xr0 * cos - yt1 * sin).toFixed(1);
        const y01 = (g.cy + xr0 * sin + yt1 * cos).toFixed(1);
        paths[cells[offset + s]].push(`M${x00} ${y00}L${x10} ${y10}L${x11} ${y11}L${x01} ${y01}Z`);
      }
    }
    paths.forEach((segments, i) => {
      if (segments.length) out.push(`<path fill="${ALL_CELL_COLORS[i]}" d="${segments.join('')}"/>`);
    });

    // Названия месяцев.
    const labelPx = clamp(size * 0.0119, 8, 19.2);
    out.push(`<g font-family="${SVG_FONT}" font-size="${fmtSvg(labelPx)}" font-weight="500" fill="#e6eaf2" fill-opacity=".53" text-anchor="middle" dominant-baseline="central" letter-spacing="${fmtSvg(labelPx * 0.11)}">`);
    for (let m = 0; m < 12; m++) {
      const mid = (g.monthStarts[m] + g.monthStarts[m + 1]) / 2;
      const angleDeg = -90 + mid * (360 / state.dayCount);
      out.push(`<text transform="translate(${g.cx} ${g.cy}) rotate(${(angleDeg + 90).toFixed(2)})" x="0" y="${fmtSvg(-g.rLabel)}">${MONTH_NAMES_EN[m]}</text>`);
    }
    out.push('</g>');

    // Центральный заголовок.
    out.push(`<g font-family="${SVG_FONT}" text-anchor="middle" dominant-baseline="central">`);
    out.push(`<text x="${g.cx}" y="${g.cy - 12}" font-size="62" font-weight="400" fill="#e9ebef">${BRAND_NAME}</text>`);
    const meta = `${state.year} · ${state.dayCount} ${pluralDays(state.dayCount)} · ${(state.dayCount * SLOTS).toLocaleString('ru-RU')} ячеек`;
    out.push(`<text x="${g.cx}" y="${g.cy + 46}" font-size="20" font-weight="500" fill="#ecf0f5" fill-opacity=".46" letter-spacing="1.1">${escapeXml(meta)}</text>`);
    out.push(`<text x="${g.cx}" y="${g.cy + 82}" font-size="17" font-weight="400" fill="#ecf0f5" fill-opacity=".3">одна ячейка = 30 минут</text>`);
    out.push('</g>');

    // Легенда: вынесена ниже дуги месяцев, чтобы не пересекаться с кругом.
    const lx = 44;
    out.push(`<g font-family="${SVG_FONT}" dominant-baseline="central">`);
    out.push(`<text x="${lx + 8}" y="1286" font-size="15" font-weight="700" fill="#ecf0f5" fill-opacity=".34" letter-spacing="2.2">КАТЕГОРИИ</text>`);
    CATEGORIES.forEach((cat, i) => {
      const cy = 1334 + i * 29.5;
      out.push(`<rect x="${lx + 8}" y="${fmtSvg(cy - 9)}" width="18" height="18" rx="4.5" fill="${cat.color}"/>`);
      out.push(`<text x="${lx + 42}" y="${fmtSvg(cy)}" font-size="18" font-weight="600" fill="#eef1f6" fill-opacity=".82" letter-spacing="1.9">${cat.label}</text>`);
      out.push(`<text x="${lx + 246}" y="${fmtSvg(cy + 1)}" font-size="15.5" font-weight="500" fill="#ecf0f5" fill-opacity=".4" text-anchor="end">${escapeXml(formatPercent(stats.pct[i]))}</text>`);
    });
    out.push('</g>');

    // Водяной знак: адрес сайта.
    out.push(`<g font-family="${SVG_FONT}" text-anchor="end" dominant-baseline="central">`);
    out.push(`<text x="${size - 72}" y="${size - 52}" font-size="21" font-weight="600" fill="#ecf0f5" fill-opacity=".52" letter-spacing=".6">${escapeXml(SITE_HOST)}</text>`);
    out.push(`<circle cx="${size - 56}" cy="${size - 52}" r="4" fill="#f3922f"/>`);
    out.push('</g></svg>');
    return out.join('\n');
  }

  function exportSVG() {
    try {
      const svg = buildExportSVG();
      const filename = `yearmetry-${state.year}.svg`;
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      triggerDownload(URL.createObjectURL(blob), filename, true);
      trackEvent('export_svg', { year: state.year });
      showToast(`SVG для GitHub за ${state.year} год сохранён`);
    } catch (err) {
      showToast('Не удалось сохранить SVG — попробуйте ещё раз');
    }
  }

  // ---------------------------------------------------------------------------
  // События
  // ---------------------------------------------------------------------------

  function bindEvents() {
    // Параллакс пользовательского фона: реагирует на движение курсора и пальца.
    window.addEventListener('pointermove', (event) => {
      if (!state.bgDataUrl || state.modalOpen) return;
      setBgParallaxTarget(event.clientX, event.clientY);
    }, { passive: true });

    const resetTouchParallax = (event) => {
      if (event.pointerType === 'touch') resetBgParallaxTarget();
    };
    window.addEventListener('pointerup', resetTouchParallax, { passive: true });
    window.addEventListener('pointercancel', resetTouchParallax, { passive: true });
    document.documentElement.addEventListener('mouseleave', resetBgParallaxTarget);
    window.addEventListener('blur', resetBgParallaxTarget);

    // Наведение, перетаскивание и клики по кругу.
    dom.chartWrap.addEventListener('pointermove', (event) => {
      if (state.modalOpen) return;
      if (state.shiftDrag && updateShiftSelection(event)) return;
      if (state.rightDrag && updateRightSelection(event)) return;
      if (event.pointerType === 'touch') return;
      if (state.drag && moveDrag(event)) return;
      const hit = eventToCell(event.clientX, event.clientY);
      updateHover(hit, event.clientX, event.clientY);
    });

    dom.chartWrap.addEventListener('pointerdown', (event) => {
      if (state.modalOpen) return;
      if (event.button === 0 && event.shiftKey) {
        if (beginShiftSelection(event)) event.preventDefault();
        return;
      }
      if (event.button === 2) {
        if (beginRightSelection(event)) event.preventDefault();
        return;
      }
      beginDrag(event);
    });

    dom.chartWrap.addEventListener('pointerup', (event) => {
      if (state.shiftDrag) {
        endShiftSelection(event, false);
        return;
      }
      if (state.rightDrag) {
        endRightSelection(event, false);
        return;
      }
      endDrag(event);
    });
    dom.chartWrap.addEventListener('pointercancel', (event) => {
      if (state.shiftDrag) {
        endShiftSelection(event, true);
        return;
      }
      if (state.rightDrag) {
        endRightSelection(event, true);
        return;
      }
      endDrag(event);
    });

    dom.chartWrap.addEventListener('pointerleave', () => {
      if (state.modalOpen || state.drag) return;
      updateHover(null, 0, 0);
    });

    // Колесо мыши работает и над кругом, и в любом месте фона.
    window.addEventListener('wheel', handleWheel, { passive: false });

    dom.chartWrap.addEventListener('click', (event) => {
      if (state.suppressClick) {
        state.suppressClick = false;
        return;
      }
      if (state.modalOpen) return;
      const hit = eventToCell(event.clientX, event.clientY);
      if (!hit) {
        if (!event.shiftKey) clearSelection();
        return;
      }
      if (event.shiftKey) {
        toggleShiftCell(hit.day, hit.slot, { x: event.clientX, y: event.clientY });
        return;
      }
      selectCell(hit.day, hit.slot, {
        openPicker: true,
        pointer: { x: event.clientX, y: event.clientY }
      });
    });

    dom.chartWrap.addEventListener('contextmenu', (event) => {
      event.preventDefault();
    });

    // Закрытие поповеров кликом вне них (pointerdown раньше click).
    document.addEventListener('pointerdown', (event) => {
      if (state.modalOpen) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      if (state.bgPopoverOpen && !target.closest('.bg-popover, #bgBtn')) {
        closeBgPopover();
      }
      if (state.sharePopoverOpen && !target.closest('.share-popover, #shareBtn')) {
        closeSharePopover(false);
      }
      if (state.pickerOpen && !target.closest('.picker')) {
        closePicker();
      }
      if (state.selected && !target.closest('.picker, .legend, .topbar, #chartWrap, .modal, .bg-popover, .share-popover')) {
        clearSelection();
      }
    }, true);

    dom.pickerClose.addEventListener('click', () => closePicker());

    // Тулбар.
    dom.prevYear.addEventListener('click', () => switchYear(state.year - 1));
    dom.nextYear.addEventListener('click', () => switchYear(state.year + 1));
    dom.undoBtn.addEventListener('click', undo);
    dom.redoBtn.addEventListener('click', redo);
    dom.exportBtn.addEventListener('click', exportPNG);
    dom.embedBtn.addEventListener('click', openEmbedModal);
    dom.resetBtn.addEventListener('click', requestReset);

    dom.shareBtn.addEventListener('click', toggleSharePopover);
    if (dom.sharePopover) {
      dom.sharePopover.querySelectorAll('[data-share]').forEach((el) => {
        el.addEventListener('click', () => {
          const method = el.getAttribute('data-share');
          if (method === 'copy') {
            copyShareLink();
            return;
          }
          trackEvent('share_click', { method, year: state.year });
          closeSharePopover(true);
        });
      });
    }

    dom.bgBtn.addEventListener('click', () => {
      if (state.bgDataUrl) {
        if (state.bgPopoverOpen) closeBgPopover();
        else openBgPopover();
      } else {
        openBackgroundFilePicker();
      }
    });
    dom.bgReplaceBtn.addEventListener('click', openBackgroundFilePicker);
    dom.bgRemoveBtn.addEventListener('click', removeBackground);
    dom.bgFileInput.addEventListener('change', () => {
      const file = dom.bgFileInput.files && dom.bgFileInput.files[0];
      dom.bgFileInput.value = '';
      if (file) handleBackgroundFile(file);
    });

    dom.brandLink.addEventListener('click', (event) => {
      event.preventDefault();
      if (state.year !== CURRENT_YEAR) switchYear(CURRENT_YEAR);
      else clearSelection();
    });

    // Масштаб круга.
    dom.zoomIn.addEventListener('click', () => zoomByFactor(1.3));
    dom.zoomOut.addEventListener('click', () => zoomByFactor(1 / 1.3));
    dom.zoomReset.addEventListener('click', resetZoomFromControl);

    // Модальное окно сброса года: три последовательных подтверждения.
    dom.resetCancelBtn.addEventListener('click', () => closeModal());
    dom.resetConfirmBtn.addEventListener('click', advanceReset);
    dom.resetBackdrop.addEventListener('pointerdown', (event) => {
      if (event.target === dom.resetBackdrop) closeModal();
    });

    // Модальное окно встраивания в GitHub.
    dom.embedClose.addEventListener('click', () => closeModal());
    dom.embedBackdrop.addEventListener('pointerdown', (event) => {
      if (event.target === dom.embedBackdrop) closeModal();
    });
    dom.embedSvgBtn.addEventListener('click', exportSVG);
    dom.embedPngBtn.addEventListener('click', exportPNG);
    dom.copySnippetBtn.addEventListener('click', copyEmbedSnippet);
    dom.embedPreviewImg.addEventListener('load', () => dom.embedPreviewImg.classList.add('is-loaded'));

    // Клавиатура.
    window.addEventListener('keydown', (event) => {
      if (state.modalOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeModal();
        } else if (event.key === 'Tab') {
          trapModalFocus(event);
        }
        return;
      }

      const key = event.key;
      const lower = key.length === 1 ? key.toLowerCase() : key;
      const mod = event.ctrlKey || event.metaKey;

      if (mod && lower === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && lower === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (mod && lower === 's') {
        event.preventDefault();
        exportPNG();
        return;
      }
      if (mod || event.altKey) return;

      if (key === 'Escape') {
        if (state.pickerOpen) {
          event.preventDefault();
          closePicker();
        } else if (state.sharePopoverOpen) {
          event.preventDefault();
          closeSharePopover(true);
        } else if (state.bgPopoverOpen) {
          event.preventDefault();
          closeBgPopover();
          dom.bgBtn.focus({ preventScroll: true });
        } else if (state.selected) {
          event.preventDefault();
          clearSelection();
        } else if (state.zoom > 1.001) {
          event.preventDefault();
          resetZoomFromControl();
        }
        return;
      }

      if (key === '+' || key === '=') {
        event.preventDefault();
        zoomByFactor(1.25);
        return;
      }
      if (key === '-' || key === '_') {
        event.preventDefault();
        zoomByFactor(0.8);
        return;
      }
      if (key === '0') {
        event.preventDefault();
        if (state.selected) {
          applyCategory(UNSET);
        } else if (state.zoom > 1.001) {
          resetZoomFromControl();
        }
        return;
      }

      if (!state.selected) return;

      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        if (state.pickerOpen) closePicker();
        else openPicker();
        return;
      }

      if (/^[1-9]$/.test(key)) {
        event.preventDefault();
        applyCategory(Number(key) - 1);
        return;
      }

      if (key === 'ArrowLeft') {
        event.preventDefault();
        moveSelection(-1, 0);
      } else if (key === 'ArrowRight') {
        event.preventDefault();
        moveSelection(1, 0);
      } else if (key === 'ArrowUp') {
        event.preventDefault();
        moveSelection(0, 1);
      } else if (key === 'ArrowDown') {
        event.preventDefault();
        moveSelection(0, -1);
      }
    });

    // При прокрутке на мобильных тултип не должен «зависать».
    window.addEventListener('scroll', () => {
      hideTooltip();
      if (state.bgPopoverOpen) closeBgPopover();
      if (state.sharePopoverOpen) closeSharePopover(false);
    }, { passive: true });

    // Изменение размера / плотности пикселей.
    let resizeRaf = 0;
    const scheduleResize = () => {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        resizeCanvas();
        if (state.bgPopoverOpen) positionBgPopover();
        if (state.sharePopoverOpen) positionSharePopover();
      });
    };

    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(scheduleResize);
      observer.observe(dom.chartWrap);
    }
    window.addEventListener('resize', scheduleResize);

    if (sheetMedia.addEventListener) {
      sheetMedia.addEventListener('change', () => {
        if (state.pickerOpen) positionPickerForSelection();
        hideTooltip();
      });
    }

    // Если вкладка вернулась в фокус — перерисовать на случай смены DPR.
    window.addEventListener('focus', () => {
      const dpr = clamp(window.devicePixelRatio || 1, 1, 3);
      if (Math.abs(dpr - state.dpr) > 0.01) scheduleResize();
    });
  }

  // ---------------------------------------------------------------------------
  // Старт
  // ---------------------------------------------------------------------------

  function playIntro() {
    if (prefersReducedMotion) return;
    dom.baseCanvas.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 900,
      easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)'
    });
    dom.center.animate(
      [
        { opacity: 0, transform: 'translate(-50%, -48%)' },
        { opacity: 1, transform: 'translate(-50%, -50%)' }
      ],
      { duration: 760, delay: 180, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'backwards' }
    );
    dom.legend.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ],
      { duration: 640, delay: 300, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'backwards' }
    );
  }

  // Публичный мостик для auth.js (вход и облачная синхронизация).
  let nowHighlightTimer = 0;

  function startNowHighlightTimer() {
    if (nowHighlightTimer) return;
    nowHighlightTimer = window.setInterval(() => {
      if (document.hidden) return;
      drawOverlay();
    }, 5000);
  }

  window.MyYearApp = {

    openAuthModal,
    closeAuthModal: () => closeModal(),
    showToast,
    getCurrentYear: () => state.year,
    applyRemoteYear
  };

  function init() {
    buildLegend();
    buildPicker();
    bindEvents();

    const storedBg = readStoredBackground();
    if (storedBg) applyBackground(storedBg, { persist: false });

    const startYear = readLastYear();
    loadYearData(startYear);
    resizeCanvas();
    syncUI();
    playIntro();
    startNowHighlightTimer();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
