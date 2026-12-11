const INTERVALS = { '1m': '1', '5m': '5', '15m': '15', '1h': '60', '4h': '240', '1d': 'D' };

// Indicatoren die gebruikers aan de grafieken kunnen toevoegen (TradingView-studie-ID's)
const STUDY_OPTIONS = {
  sma: { short: 'SMA 20', label: 'Voortschrijdend gemiddelde (20)', id: 'MASimple@tv-basicstudies', inputs: { length: 20 } },
  ema: { short: 'EMA 20', label: 'Exponentieel gemiddelde (20)', id: 'MAExp@tv-basicstudies', inputs: { length: 20 } },
  rsi: { short: 'RSI', label: 'RSI', id: 'RSI@tv-basicstudies' },
  macd: { short: 'MACD', label: 'MACD', id: 'MACD@tv-basicstudies' },
  bb: { short: 'BB', label: 'Bollinger Banden', id: 'BB@tv-basicstudies' },
  vol: { short: 'Volume', label: 'Volume', id: 'Volume@tv-basicstudies' },
};
const $ = (id) => document.getElementById(id);

const state = {
  watchlist: JSON.parse(localStorage.getItem('watchlist') || '[]'),
  interval: localStorage.getItem('interval') || '15m',
  studies: JSON.parse(localStorage.getItem('studies') || '[]').filter((k) => k !== 'vol'),
};

let studiesOn = localStorage.getItem('studiesOn') !== 'false';


function save() {
  localStorage.setItem('watchlist', JSON.stringify(state.watchlist));
  localStorage.setItem('interval', state.interval);
  localStorage.setItem('studies', JSON.stringify(state.studies));
  localStorage.setItem('studiesOn', String(studiesOn));
}

function updateEmptyMessage() {
  $('emptyMsg').classList.toggle('hidden', state.watchlist.length > 0);
}

function updateIntervalButtons() {
  document.querySelectorAll('#intervals button').forEach((b) =>
    b.classList.toggle('active', b.dataset.interval === state.interval)
  );
}

/* ---------- TradingView-widget ---------- */

function loadWidget(chartEl, symbol) {
  chartEl.innerHTML = '';

  const container = document.createElement('div');
  container.className = 'tradingview-widget-container';

  const widget = document.createElement('div');
  widget.className = 'tradingview-widget-container__widget';

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
  script.async = true;
  script.textContent = JSON.stringify({
    autosize: true,
    symbol,
    interval: INTERVALS[state.interval],
    timezone: 'Europe/Amsterdam',
    theme: 'dark',
    style: '1',
    locale: 'nl',
    hide_top_toolbar: true,
    hide_side_toolbar: fullscreenSymbol !== symbol,
    allow_symbol_change: false,
    save_image: false,
    hide_volume: true,
    studies: !studiesOn ? [] : state.studies.map((key) => ({
      id: STUDY_OPTIONS[key].id,
      inputs: STUDY_OPTIONS[key].inputs || {},
    })),
  });

  container.append(widget, script);
  chartEl.appendChild(container);
}

/* ---------- Indicatoren: middenvenster via de ⋯-knop ---------- */

function renderStudyChips() {
  const master = `<button class="chip ${studiesOn ? 'active' : ''}" data-master="1">Aan</button>`;
  const chips = Object.entries(STUDY_OPTIONS).map(([key, opt]) => {
    const on = studiesOn && state.studies.includes(key);
    return `<button class="chip ${on ? 'active' : ''}" data-study="${key}" title="${opt.label}" ${studiesOn ? '' : 'disabled'}>${opt.short}</button>`;
  });
  $('studiesChips').innerHTML = [master, ...chips].join('');
}

function openStudies() {
  renderStudyChips();
  $('studiesModal').classList.remove('hidden');
  history.pushState({ modal: true }, '');
}

let ignorePop = 0; // aantal popstate-events dat we zelf veroorzaken (door history.back in het venster)

function closeStudies(fromHistory = false) {
  if ($('studiesModal').classList.contains('hidden')) return;
  $('studiesModal').classList.add('hidden');
  if (!fromHistory && history.state && history.state.modal) {
    ignorePop++;
    history.back();
  }
}

$('studiesChips').addEventListener('click', (e) => {
  const btn = e.target.closest('button.chip');
  if (!btn) return;
  if (btn.dataset.master) {
    studiesOn = !studiesOn;
  } else {
    if (!studiesOn) return;
    const key = btn.dataset.study;
    state.studies = state.studies.includes(key)
      ? state.studies.filter((s) => s !== key)
      : [...state.studies, key];
  }
  save();
  renderStudyChips();
  renderAll();
});

$('studiesToggle').addEventListener('click', openStudies);
$('modalClose').addEventListener('click', () => closeStudies());
$('modalBackdrop').addEventListener('click', () => closeStudies());

/* ---------- Volledig scherm ---------- */

let fullscreenSymbol = null;

function applyFullscreenClasses() {
  document.querySelectorAll('#grid .card').forEach((card) => {
    const isFs = card.dataset.symbol === fullscreenSymbol;
    card.classList.toggle('fullscreen', isFs);
  });
}

// Op telefoon: volledig scherm van de browser + liggend vergrendelen (Android Chrome).
// Op iPhone en computer werkt dit niet; daar gebeurt niets extra.
function isPhone() {
  return window.matchMedia('(max-width: 639px)').matches;
}

function lockLandscape() {
  if (!isPhone()) return;
  try {
    const request = document.documentElement.requestFullscreen
      ? document.documentElement.requestFullscreen()
      : Promise.resolve();
    Promise.resolve(request)
      .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'))
      .catch(() => {});
  } catch (e) { /* niet ondersteund */ }
}

function unlockOrientation() {
  try {
    if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
  } catch (e) { /* niet ondersteund */ }
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }
}

function openFullscreen(symbol) {
  lockLandscape();
  fullscreenSymbol = symbol;
  document.body.classList.add('no-scroll');
  history.pushState({ fullscreen: symbol }, '');
  renderAll(); // laadt de grafiek opnieuw zodat de zijbalk alleen in volledig scherm zichtbaar is
}

function closeFullscreen(fromHistory = false) {
  if (!fullscreenSymbol) return;
  fullscreenSymbol = null;
  unlockOrientation();
  document.body.classList.remove('no-scroll');
  if (!fromHistory && history.state && history.state.fullscreen) {
    history.back(); // popstate ruimt de weergave op
  }
  renderAll();
}

document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && fullscreenSymbol) closeFullscreen();
});

// Android-terugknop en browser-terug sluiten het volledige scherm eerst
window.addEventListener('popstate', () => {
  if (ignorePop > 0) { // dit kwam door het sluiten van het venster zelf; het volledige scherm blijft open
    ignorePop--;
    return;
  }
  if (!$('studiesModal').classList.contains('hidden')) closeStudies(true);
  else if (fullscreenSymbol) closeFullscreen(true);
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('studiesModal').classList.contains('hidden')) closeStudies();
  else if (fullscreenSymbol) closeFullscreen();
});

/* ---------- Kaarten ---------- */

function addCard(symbol) {
  const isFs = symbol === fullscreenSymbol;
  const card = document.createElement('article');
  card.className = 'card';
  card.dataset.symbol = symbol;
  card.innerHTML = `
    <div class="card-head">
      <strong>${symbol}</strong>
      <button class="expand" title="Volledig scherm" aria-label="Volledig scherm">⛶</button>
      <button class="remove" title="Verwijderen" aria-label="Verwijderen">✕<span class="close-text"> Sluiten</span></button>
    </div>
    <div class="chart"></div>`;

  card.querySelector('.remove').addEventListener('click', () =>
    fullscreenSymbol === symbol ? closeFullscreen() : removeSymbol(symbol)
  );
  card.querySelector('.expand').addEventListener('click', () => openFullscreen(symbol));

  if (isFs) card.classList.add('fullscreen');
  $('grid').appendChild(card);
  loadWidget(card.querySelector('.chart'), symbol);
  updateEmptyMessage();
}

function renderAll() {
  $('grid').innerHTML = '';
  state.watchlist.forEach(addCard);
  updateIntervalButtons();
  updateEmptyMessage();
}

/* ---------- Toevoegen-paneel ---------- */

function openAddPanel() {
  $('addPanel').classList.remove('hidden');
  $('tickerInput').focus();
}

function closeAddPanel() {
  $('addPanel').classList.add('hidden');
  $('tickerInput').value = '';
}

$('addToggle').addEventListener('click', () => {
  $('addPanel').classList.contains('hidden') ? openAddPanel() : closeAddPanel();
});

$('cancelBtn').addEventListener('click', closeAddPanel);

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAddPanel();
});

function normalize(input) {
  return input.trim().toUpperCase().replace(/\s+/g, '');
}

$('addForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const symbol = normalize($('tickerInput').value);
  if (!/^[A-Z0-9.:_-]+$/.test(symbol)) return;

  if (!state.watchlist.includes(symbol)) {
    state.watchlist.push(symbol);
    save();
    addCard(symbol);
  }
  closeAddPanel();
});

/* ---------- Verwijderen ---------- */

function removeSymbol(symbol) {
  state.watchlist = state.watchlist.filter((s) => s !== symbol);
  save();
  document.querySelector(`.card[data-symbol="${symbol}"]`)?.remove();
  updateEmptyMessage();
}

/* ---------- Tijdsintervallen ---------- */

$('intervals').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-interval]');
  if (!btn) return;
  state.interval = btn.dataset.interval;
  save();
  renderAll();
});

/* ---------- App installeren ---------- */

const installBtn = $('installBtn');
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
let deferredPrompt = null;

if (!isStandalone) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installBtn.classList.remove('hidden');
  });
  if (isIOS) installBtn.classList.remove('hidden');
}

installBtn.addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    installBtn.classList.add('hidden');
  } else if (isIOS) {
    alert('Tik op het deelicoon onderaan in Safari en kies "Zet op beginscherm".');
  }
});

window.addEventListener('appinstalled', () => installBtn.classList.add('hidden'));

/* ---------- Hoogte van de onderbalk meten, zodat volledig scherm daar precies op aansluit ---------- */

function updateBarHeight() {
  const h = $('bottombar').offsetHeight;
  document.documentElement.style.setProperty('--bar-h', h + 'px');
}

window.addEventListener('resize', updateBarHeight);
window.addEventListener('orientationchange', updateBarHeight);

updateBarHeight();
renderAll();
