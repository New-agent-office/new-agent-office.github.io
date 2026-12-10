/* Общий сборщик заявок для всех лендингов.
   Контракт:
   - форма: <form data-lead data-landing="claude-code"> с полями name, contact, message (необязательно), consent (checkbox);
   - внутри формы: блоки [data-ok] и [data-fail], изначально hidden; кнопка type=submit;
   - отправка: POST JSON на LEAD_ENDPOINT → сервер шлёт заявку в Телеграм-бот.
   Пока LEAD_ENDPOINT пустой или сервер недоступен — показываем ссылку на бота с меткой лендинга. */
{
  const LEAD_ENDPOINT = 'https://srv1503603.hstgr.cloud/landings/lead';
  const BOT = 'newagentmaster_bot';          // имя Телеграм-бота без @ — заполнить при запуске
  const METRIKA_ID = 114901850;        // счётчик Яндекс Метрики; сам код счётчика стоит в <head> каждой страницы

  // display:grid/flex у блоков формы перебивает атрибут hidden — возвращаем ему силу на всех страницах
  const st = document.createElement('style');
  st.textContent = '[hidden]{display:none!important}';
  document.head.appendChild(st);

  const utm = {};
  try {
    const q = new URLSearchParams(location.search);
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'yclid']) {
      if (q.get(k)) utm[k] = q.get(k).slice(0, 200);
    }
  } catch (e) { /* превью без адресной строки: метки просто не собираем */ }

  const goal = (name) => {
    try { if (METRIKA_ID && window.ym) window.ym(METRIKA_ID, 'reachGoal', name); } catch (e) { /* счётчик не загрузился — заявка важнее цели */ }
  };

  for (const form of document.querySelectorAll('form[data-lead]')) {
    const landing = form.dataset.landing || 'unknown';
    const ok = form.querySelector('[data-ok]');
    const fail = form.querySelector('[data-fail]');
    const btn = form.querySelector('[type=submit]');
    const tg = form.querySelector('[data-tg]');
    if (tg) tg.href = `https://t.me/${BOT}?start=${encodeURIComponent(landing)}`;

    let started = false;
    form.addEventListener('input', () => { if (!started) { started = true; goal('form_start'); } });

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!form.reportValidity()) return;
      const d = new FormData(form);
      // поля формы v3 (роль, компания, команда, задачи, сервер; на посадочной ещё CRM и способ) приёмник отдельно не знает —
      // складываем их в текст заявки строками «Поле: значение», механика отправки та же
      const extra = [['role', 'Роль'], ['company', 'Компания'], ['team', 'Команда'], ['area', 'Ускорить'], ['server', 'Сервер'], ['crm', 'CRM'], ['need', 'Нужно']]
        .map(([k, label]) => [label, d.getAll(k).map((v) => String(v).trim()).filter(Boolean).join(', ')])
        .filter(([, v]) => v)
        .map(([label, v]) => `${label}: ${v}`);
      const message = [...extra, String(d.get('message') || '').trim()].filter(Boolean).join('\n');
      const payload = {
        landing,
        name: String(d.get('name') || '').trim().slice(0, 120),
        contact: String(d.get('contact') || '').trim().slice(0, 120),
        message: message.slice(0, 1500),
        option: String(d.get('option') || d.get('team') || '').slice(0, 120),
        consent: d.get('consent') === 'on',
        website: String(d.get('website') || ''), // поле-ловушка для ботов, если на странице есть

        page: location.href.split('#')[0].slice(0, 300),
        referrer: document.referrer.slice(0, 300),
        utm,
        ts: new Date().toISOString(),
      };
      if (fail) fail.hidden = true;
      btn.disabled = true;
      const label = btn.textContent;
      btn.textContent = 'Отправляем…';
      let sent = false;
      if (LEAD_ENDPOINT) {
        try {
          const r = await fetch(LEAD_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // простой запрос без CORS-preflight
            body: JSON.stringify(payload),
          });
          sent = r.ok;
        } catch (e) { sent = false; }
      }
      btn.disabled = false;
      btn.textContent = label;
      if (sent) {
        goal('lead');
        form.querySelectorAll('.f-fields').forEach((el) => { el.hidden = true; });
        if (ok) ok.hidden = false;
      } else {
        goal('lead_fallback');
        if (fail) fail.hidden = false;
      }
    });
  }

  // переход в Телеграм-бота (кнопки и ссылки t.me на любой странице) — отдельная цель
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest && ev.target.closest('a[href*="t.me/"]');
    if (a) goal('tg_click');
  });

}
