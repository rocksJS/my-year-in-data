/*
 * My Year in Data — вход в аккаунт и облачная синхронизация через Supabase.
 *
 * Работает поверх app.js: localStorage остаётся локальным кэшем и офлайн-хранилищем,
 * а при входе в аккаунт годы синхронизируются с таблицей public.years.
 */
(function () {
  'use strict';

  const PREFIX = 'my-year-in-data:v1:';
  const cfg = window.MYID_CONFIG || {};
  const supabaseUrl = String(cfg.supabaseUrl || '').trim();
  const supabaseAnonKey = String(cfg.supabaseAnonKey || '').trim();

  // Без настроенного Supabase сайт продолжает работать в локальном режиме.
  if (!supabaseUrl || !supabaseAnonKey) return;
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    console.warn('[MyYearAuth] supabase-js не загрузился — вход в аккаунт недоступен.');
    return;
  }
  if (!window.MyYearApp) {
    console.warn('[MyYearAuth] app.js не загрузился — вход в аккаунт недоступен.');
    return;
  }

  const $ = (id) => document.getElementById(id);
  const els = {
    authBtn: $('authBtn'),
    authBtnText: $('authBtnText'),
    authDivider: $('authDivider'),
    backdrop: $('authBackdrop'),
    close: $('authClose'),
    title: $('authTitle'),
    lead: $('authLead'),
    signedOut: $('authSignedOut'),
    signedIn: $('authSignedIn'),
    emailForm: $('authEmailForm'),
    emailInput: $('authEmail'),
    emailSubmit: $('authEmailSubmit'),
    googleBtn: $('authGoogleBtn'),
    avatar: $('authAvatar'),
    emailLabel: $('authEmailLabel'),
    statusLabel: $('authStatusLabel'),
    signOutBtn: $('authSignOutBtn'),
    message: $('authMessage')
  };

  if (!els.authBtn || !els.backdrop) return;

  const client = window.supabase.createClient(supabaseUrl, supabaseAnonKey);

  const STATUS_LABELS = {
    saved: 'Сохранено в облаке',
    saving: 'Сохранение…',
    syncing: 'Синхронизация…',
    error: 'Не удалось сохранить — повторим позже'
  };

  let user = null;
  let mergedUserId = null;
  let syncStatus = 'idle';
  let pendingMessage = null;

  const pending = new Map(); // year -> { data, updatedAt }
  let flushTimer = 0;
  let retryTimer = 0;
  let syncRetryTimer = 0;
  let flushing = false;

  // ---------------------------------------------------------------------------
  // Утилиты
  // ---------------------------------------------------------------------------

  function redirectUrl() {
    return window.location.origin + window.location.pathname;
  }

  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  function isValidYearData(year, data) {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return false;
    if (typeof data !== 'string') return false;
    const expected = (isLeapYear(year) ? 366 : 365) * 48;
    if (data.length !== expected) return false;
    for (let i = 0; i < data.length; i++) {
      const code = data.charCodeAt(i) - 48;
      if (code < 0 || code > 9) return false;
    }
    return true;
  }

  function setBusy(button, busy) {
    if (!button) return;
    button.disabled = !!busy;
    if (busy) button.setAttribute('aria-busy', 'true');
    else button.removeAttribute('aria-busy');
  }

  function showMessage(text, isError) {
    els.message.textContent = text;
    els.message.classList.toggle('is-error', !!isError);
    els.message.hidden = false;
  }

  function hideMessage() {
    els.message.hidden = true;
    els.message.textContent = '';
    els.message.classList.remove('is-error');
  }

  function translateAuthError(error) {
    const message = String((error && error.message) || error || '');
    const code = (error && error.code) || '';
    if (code === 'over_email_send_rate_limit' || /rate limit|too many|security purposes/i.test(message)) {
      return 'Слишком много попыток. Подождите немного и попробуйте снова.';
    }
    if (/invalid.*email|unable to validate email/i.test(message)) {
      return 'Проверьте правильность email.';
    }
    if (/provider is not enabled|unsupported provider/i.test(message)) {
      return 'Вход через Google пока не настроен.';
    }
    if (/failed to fetch|network/i.test(message)) {
      return 'Нет связи с сервером. Проверьте интернет и попробуйте снова.';
    }
    return message || 'Что-то пошло не так. Попробуйте ещё раз.';
  }

  function setStatus(status) {
    syncStatus = status;
    const label = STATUS_LABELS[status] || '';
    els.statusLabel.textContent = label;
    els.statusLabel.dataset.sync = status;
    els.authBtn.dataset.sync = status;
    if (user) {
      const email = user.email || '';
      els.authBtn.title = label ? `Аккаунт: ${email} — ${label}` : `Аккаунт: ${email}`;
      els.authBtn.setAttribute('aria-label', `Аккаунт: ${email}`);
    } else {
      els.authBtn.title = 'Войти в аккаунт';
      els.authBtn.setAttribute('aria-label', 'Войти в аккаунт');
    }
  }

  // ---------------------------------------------------------------------------
  // Локальные данные
  // ---------------------------------------------------------------------------

  function readLocalYears() {
    const out = new Map();
    const keys = [];
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(PREFIX)) keys.push(key);
      }
    } catch (err) {
      return out;
    }
    keys.forEach((key) => {
      const year = parseInt(key.slice(PREFIX.length), 10);
      if (!Number.isInteger(year)) return;
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed.data !== 'string') return;
        if (!isValidYearData(year, parsed.data)) return;
        const updatedAt = Number.isFinite(parsed.updatedAt) && parsed.updatedAt > 0 ? parsed.updatedAt : 0;
        out.set(year, { data: parsed.data, updatedAt });
      } catch (err) {
        // повреждённая запись — пропускаем
      }
    });
    return out;
  }

  function applyRemote(year, data, updatedAt) {
    window.MyYearApp.applyRemoteYear(year, data, updatedAt);
  }

  // ---------------------------------------------------------------------------
  // Отправка изменений в облако
  // ---------------------------------------------------------------------------

  function scheduleFlush(delay) {
    window.clearTimeout(flushTimer);
    flushTimer = window.setTimeout(flushPending, delay);
  }

  async function flushPending() {
    if (flushing || !user || !pending.size) return;
    flushing = true;
    window.clearTimeout(retryTimer);
    retryTimer = 0;
    const activeUser = user;
    const batch = Array.from(pending.entries()).map(([year, value]) => ({
      user_id: activeUser.id,
      year,
      data: value.data,
      updated_at: new Date(value.updatedAt).toISOString()
    }));
    pending.clear();
    let ok = true;
    try {
      const { error } = await client
        .from('years')
        .upsert(batch, { onConflict: 'user_id,year' });
      if (error) throw error;
    } catch (err) {
      ok = false;
      console.error('[MyYearAuth] не удалось сохранить в облако:', err);
      batch.forEach((row) => {
        if (!pending.has(row.year)) {
          pending.set(row.year, { data: row.data, updatedAt: Date.parse(row.updated_at) });
        }
      });
    }
    flushing = false;
    if (!user || user.id !== activeUser.id) return;
    if (ok) {
      if (pending.size) scheduleFlush(120);
      else setStatus('saved');
    } else {
      setStatus('error');
      retryTimer = window.setTimeout(() => {
        retryTimer = 0;
        flushPending();
      }, 5000);
    }
  }

  // Вызывается из app.js после каждого локального сохранения.
  function pushLocalChange(year, data, updatedAt) {
    if (!user) return;
    if (!isValidYearData(year, data)) return;
    pending.set(year, { data, updatedAt });
    setStatus('saving');
    scheduleFlush(700);
  }

  window.MyYearAuth = { pushLocalChange };

  // ---------------------------------------------------------------------------
  // Синхронизация после входа
  // ---------------------------------------------------------------------------

  async function syncAfterSignIn(activeUser) {
    setStatus('syncing');
    try {
      const { data: rows, error } = await client
        .from('years')
        .select('year,data,updated_at')
        .eq('user_id', activeUser.id);
      if (error) throw error;
      if (!user || user.id !== activeUser.id) return;

      const remote = new Map();
      (rows || []).forEach((row) => {
        const year = Number(row.year);
        if (!isValidYearData(year, row.data)) return;
        const updatedAt = Date.parse(row.updated_at) || 0;
        remote.set(year, { data: row.data, updatedAt });
      });

      const local = readLocalYears();
      const years = new Set(Array.from(remote.keys()).concat(Array.from(local.keys())));
      const uploads = [];
      let applied = 0;
      const now = Date.now();

      years.forEach((year) => {
        const r = remote.get(year);
        const l = local.get(year);
        if (l && !r) {
          uploads.push({ year, data: l.data, updatedAt: l.updatedAt || now });
        } else if (r && !l) {
          applyRemote(year, r.data, r.updatedAt);
          applied++;
        } else if (l && r) {
          if (l.data === r.data) return;
          // Старые локальные данные без отметки времени считаем свежей правкой:
          // человек вошёл в аккаунт, чтобы сохранить то, что видит на экране.
          const localTime = l.updatedAt || now;
          if (localTime >= r.updatedAt) {
            uploads.push({ year, data: l.data, updatedAt: localTime });
          } else {
            applyRemote(year, r.data, r.updatedAt);
            applied++;
          }
        }
      });

      if (uploads.length) {
        const payload = uploads.map((item) => ({
          user_id: activeUser.id,
          year: item.year,
          data: item.data,
          updated_at: new Date(item.updatedAt).toISOString()
        }));
        const { error: uploadError } = await client
          .from('years')
          .upsert(payload, { onConflict: 'user_id,year' });
        if (uploadError) throw uploadError;
      }

      if (!user || user.id !== activeUser.id) return;
      setStatus(pending.size ? 'saving' : 'saved');
      if (pending.size) scheduleFlush(120);
      if (applied > 0) window.MyYearApp.showToast('Данные загружены из аккаунта', 2600);
    } catch (err) {
      console.error('[MyYearAuth] синхронизация не удалась:', err);
      if (user && user.id === activeUser.id) {
        setStatus('error');
        window.clearTimeout(syncRetryTimer);
        syncRetryTimer = window.setTimeout(() => {
          syncRetryTimer = 0;
          if (user && user.id === activeUser.id) syncAfterSignIn(activeUser);
        }, 6000);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Интерфейс
  // ---------------------------------------------------------------------------

  function renderAuthState() {
    const authed = !!user;
    els.authBtn.hidden = false;
    els.authDivider.hidden = false;
    els.authBtn.classList.toggle('is-authed', authed);
    els.authBtnText.textContent = authed ? 'Аккаунт' : 'Войти';
    els.title.textContent = authed ? 'Аккаунт' : 'Вход в аккаунт';
    els.lead.hidden = authed;
    els.signedOut.hidden = authed;
    els.signedIn.hidden = !authed;

    if (authed) {
      const email = user.email || '';
      els.emailLabel.textContent = email;
      els.avatar.textContent = (email.trim()[0] || '?').toUpperCase();
      if (syncStatus === 'idle') setStatus('saved');
      else setStatus(syncStatus);
    } else {
      setStatus('idle');
    }
  }

  function handleAuthEvent(session) {
    const nextUser = session && session.user ? session.user : null;
    user = nextUser;
    renderAuthState();
    if (user) {
      if (mergedUserId !== user.id) {
        mergedUserId = user.id;
        syncAfterSignIn(user);
      }
    } else {
      mergedUserId = null;
      pending.clear();
      window.clearTimeout(flushTimer);
      window.clearTimeout(retryTimer);
      window.clearTimeout(syncRetryTimer);
      flushTimer = 0;
      retryTimer = 0;
      syncRetryTimer = 0;
    }
  }

  function openModal() {
    if (window.MyYearApp && typeof window.MyYearApp.openAuthModal === 'function') {
      window.MyYearApp.openAuthModal();
    }
  }

  function closeModal() {
    if (window.MyYearApp && typeof window.MyYearApp.closeAuthModal === 'function') {
      window.MyYearApp.closeAuthModal();
    }
  }

  els.authBtn.addEventListener('click', openModal);
  els.close.addEventListener('click', closeModal);
  els.backdrop.addEventListener('pointerdown', (event) => {
    if (event.target === els.backdrop) closeModal();
  });

  document.addEventListener('myid:auth-modal-open', () => {
    if (pendingMessage) {
      showMessage(pendingMessage.text, pendingMessage.error);
      pendingMessage = null;
    }
  });

  els.emailForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = els.emailInput.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showMessage('Введите корректный email.', true);
      els.emailInput.focus();
      return;
    }
    hideMessage();
    setBusy(els.emailSubmit, true);
    try {
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: redirectUrl() }
      });
      if (error) throw error;
      showMessage(`Ссылка для входа отправлена на ${email}. Проверьте почту и папку «Спам».`, false);
    } catch (err) {
      showMessage(translateAuthError(err), true);
    } finally {
      setBusy(els.emailSubmit, false);
    }
  });

  els.googleBtn.addEventListener('click', async () => {
    hideMessage();
    setBusy(els.googleBtn, true);
    try {
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: redirectUrl() }
      });
      if (error) throw error;
      // При успехе браузер уходит на страницу Google; кнопку не разблокируем.
    } catch (err) {
      setBusy(els.googleBtn, false);
      showMessage(translateAuthError(err), true);
    }
  });

  els.signOutBtn.addEventListener('click', async () => {
    hideMessage();
    setBusy(els.signOutBtn, true);
    try {
      if (user && pending.size) await flushPending();
      await client.auth.signOut();
    } catch (err) {
      console.error('[MyYearAuth] не удалось выйти:', err);
    } finally {
      setBusy(els.signOutBtn, false);
    }
    closeModal();
    window.MyYearApp.showToast('Вы вышли из аккаунта. Данные остались в этом браузере.', 3000);
  });

  // ---------------------------------------------------------------------------
  // Старт
  // ---------------------------------------------------------------------------

  function consumeAuthRedirectError() {
    try {
      const hash = window.location.hash ? window.location.hash.slice(1) : '';
      const query = window.location.search ? window.location.search.slice(1) : '';
      const params = new URLSearchParams(hash || query);
      const description = params.get('error_description') || params.get('error');
      if (!description) return;
      const text = /expired|invalid/i.test(description)
        ? 'Ссылка для входа недействительна или истекла. Запросите новую.'
        : description.replace(/\+/g, ' ');
      pendingMessage = { text, error: true };
      window.history.replaceState(null, '', window.location.pathname);
    } catch (err) {
      // ignore
    }
  }

  function initAuth() {
    consumeAuthRedirectError();
    renderAuthState();
    els.authBtn.hidden = false;
    els.authDivider.hidden = false;

    client.auth.onAuthStateChange((event, session) => {
      // Не делаем await внутри колбэка: supabase-js держит внутреннюю блокировку.
      window.setTimeout(() => handleAuthEvent(session), 0);
    });

    client.auth.getSession().then(({ data }) => {
      if (data && data.session) handleAuthEvent(data.session);
    }).catch((err) => {
      console.warn('[MyYearAuth] не удалось прочитать сессию:', err);
    });
  }

  window.addEventListener('online', () => {
    if (user && pending.size) flushPending();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && user && pending.size) flushPending();
  });
  window.addEventListener('pagehide', () => {
    if (user && pending.size) flushPending();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuth);
  } else {
    initAuth();
  }
})();
