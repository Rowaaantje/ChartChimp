const INTERVALS = { '1m': '1', '5m': '5', '15m': '15', '1h': '60', '4h': '240', '1d': 'D' };
const $ = (id) => document.getElementById(id);

const state = {
  watchlist: JSON.parse(localStorage.getItem('watchlist') || '[]'),
  interval: localStorage.getItem('interval') || '15m',
};

function save() {
  localStorage.setItem('watchlist', JSON.stringify(state.watchlist));
  localStorage.setItem('interval', state.interval);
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
    hide_side_toolbar: true,
    allow_symbol_change: false,
    save_image: false,
  });

  container.append(widget, script);
  chartEl.appendChild(container);
}

/* ---------- Volledig scherm ---------- */

let fullscreenSymbol = null;
let fullscreenRotated = false;

function openFullscreen(symbol) {
  fullscreenSymbol = symbol;
  document.body.classList.add('no-scroll');
  history.pushState({ fullscreen: symbol }, '');
  renderAll();
}

function closeFullscreen(fromHistory = false) {
  if (!fullscreenSymbol) return;
  fullscreenSymbol = null;
  fullscreenRotated = false;
  document.body.classList.remove('no-scroll');
  if (!fromHistory && history.state && history.state.fullscreen) {
    history.back(); // popstate ruimt de weergave op
  }
  renderAll();
}

// Android-terugknop en browser-terug sluiten het volledige scherm eerst
window.addEventListener('popstate', () => {
  if (fullscreenSymbol) closeFullscreen(true);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && fullscreenSymbol) closeFullscreen();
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
      ${isFs ? '<button class="rotate" title="Draaien" aria-label="Draaien">⟳</button>' : ''}
      <button class="expand" title="Volledig scherm" aria-label="Volledig scherm">⛶</button>
      <button class="remove${isFs ? ' close-fs' : ''}" title="${isFs ? 'Sluiten' : 'Verwijderen'}" aria-label="${isFs ? 'Sluiten' : 'Verwijderen'}">${isFs ? '✕<span class="close-text"> Sluiten</span>' : '✕'}</button>
    </div>
    <div class="chart"></div>`;

  card.querySelector('.remove').addEventListener('click', () =>
    isFs ? closeFullscreen() : removeSymbol(symbol)
  );
  card.querySelector('.expand').addEventListener('click', () => openFullscreen(symbol));
  if (isFs) {
    card.classList.add('fullscreen');
    if (fullscreenRotated) card.classList.add('rotated');
    card.querySelector('.rotate').addEventListener('click', () => {
      fullscreenRotated = !fullscreenRotated;
      renderAll();
    });
  }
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

renderAll();
