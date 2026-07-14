import './styles.css';
import { CityMultiplexer } from './city';
import { MultiplexerState } from './state';

const state = new MultiplexerState();
const grid = document.querySelector<HTMLElement>('#monitor-grid');
const bank = document.querySelector<HTMLElement>('#channel-bank');
const canvas = document.querySelector<HTMLCanvasElement>('#stage');
if (!grid || !bank || !canvas) throw new Error('Multiplexer shell missing');

const screens: HTMLElement[] = [];
const statusOutputs: HTMLOutputElement[] = [];
const driftOutputs: HTMLOutputElement[] = [];
const monitorEls: HTMLElement[] = [];
const channelButtons: HTMLButtonElement[] = [];

state.feeds.forEach((feed) => {
  const monitor = document.createElement('article');
  monitor.className = 'monitor';
  monitor.dataset.channel = String(feed.id);
  monitor.tabIndex = 0;
  monitor.setAttribute('role', 'button');
  monitor.setAttribute('aria-label', `Select camera ${feed.id + 1}, ${feed.label}`);
  monitor.innerHTML = `
    <div class="bezel-top"><span>CAM ${String(feed.id + 1).padStart(2, '0')}</span><b>${feed.sector}</b><i></i></div>
    <div class="feed-screen">
      <div class="scanlines"></div>
      <div class="reticle"><span></span><span></span></div>
      <div class="occlusion"><span>OCC ${8 + (feed.id * 7) % 19}%</span></div>
      <div class="track-box" style="--track-x:${18 + (feed.id * 13) % 54}%;--track-y:${32 + (feed.id * 17) % 38}%;--track-delay:${feed.id * -0.31}s"><span>T-${String(71 + feed.id * 9).padStart(3, '0')}</span></div>
      <div class="feed-stamp"><strong>${feed.label}</strong><small>LOCAL SYNTHETIC / NO RECORD</small></div>
      <output class="feed-status">LOCK ${feed.confidence.toFixed(2)}</output>
      <div class="lost-card"><strong>SIGNAL ABSENT</strong><span>coverage cell released</span></div>
    </div>
    <div class="bezel-bottom"><output class="drift">${feed.driftMs >= 0 ? '+' : ''}${feed.driftMs}ms</output><span>75Ω TERM</span><span class="lamp">LIVE</span></div>`;
  grid.append(monitor);
  monitorEls.push(monitor);
  screens.push(monitor.querySelector<HTMLElement>('.feed-screen')!);
  statusOutputs.push(monitor.querySelector<HTMLOutputElement>('.feed-status')!);
  driftOutputs.push(monitor.querySelector<HTMLOutputElement>('.drift')!);
  monitor.addEventListener('click', () => selectFeed(feed.id));
  monitor.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectFeed(feed.id);
    }
  });

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'channel-key';
  button.innerHTML = `<strong>${String(feed.id + 1).padStart(2, '0')}</strong><span>${feed.sector}</span><i></i>`;
  button.setAttribute('aria-label', `Select camera ${feed.id + 1} ${feed.label}`);
  button.addEventListener('click', () => selectFeed(feed.id));
  bank.append(button);
  channelButtons.push(button);
});

let multiplexer: CityMultiplexer | null = null;
try {
  const probe = document.createElement('canvas');
  if (probe.getContext('webgl2') || probe.getContext('webgl')) multiplexer = new CityMultiplexer(canvas);
} catch {
  canvas.classList.add('fallback');
}

const coverageOut = document.querySelector<HTMLOutputElement>('#coverage')!;
const blindOut = document.querySelector<HTMLOutputElement>('#blind')!;
const driftOut = document.querySelector<HTMLOutputElement>('#drift')!;
const coverageBar = document.querySelector<HTMLElement>('#coverage-bar')!;
const blindBar = document.querySelector<HTMLElement>('#blind-bar')!;
const driftBar = document.querySelector<HTMLElement>('#drift-bar')!;
const sweepButton = document.querySelector<HTMLButtonElement>('#sweep')!;
const sweepOut = document.querySelector<HTMLOutputElement>('#sweep-out')!;
const injectOut = document.querySelector<HTMLOutputElement>('#inject-out')!;
const gainOut = document.querySelector<HTMLOutputElement>('#gain-out')!;
const clockOut = document.querySelector<HTMLElement>('#wall-clock')!;

function selectFeed(index: number): void {
  state.select(index);
  updateSelection();
}

function updateSelection(): void {
  monitorEls.forEach((monitor, index) => monitor.classList.toggle('selected', index === state.selected));
  channelButtons.forEach((button, index) => {
    button.classList.toggle('selected', index === state.selected);
    button.setAttribute('aria-pressed', String(index === state.selected));
  });
  requestAnimationFrame(cacheRects);
}

function cacheRects(): void {
  multiplexer?.cacheRects(screens);
}

function updateReadouts(): void {
  state.feeds.forEach((feed, index) => {
    monitorEls[index].classList.toggle('offline', !feed.online);
    statusOutputs[index].textContent = feed.online ? `LOCK ${feed.confidence.toFixed(2)}` : 'NO CARRIER';
    driftOutputs[index].textContent = `${feed.driftMs >= 0 ? '+' : ''}${feed.driftMs}ms`;
    const lamp = monitorEls[index].querySelector<HTMLElement>('.lamp')!;
    lamp.textContent = feed.online ? 'LIVE' : 'LOSS';
  });
  const metrics = state.metrics();
  coverageOut.value = `${metrics.coverage.toFixed(1)}%`;
  blindOut.value = `${metrics.blind.toFixed(1)}%`;
  driftOut.value = `±${metrics.maxDrift}ms`;
  coverageBar.style.setProperty('--meter', `${metrics.coverage}%`);
  blindBar.style.setProperty('--meter', `${Math.min(100, metrics.blind * 3.2)}%`);
  driftBar.style.setProperty('--meter', `${Math.min(100, metrics.maxDrift / 4)}%`);
  gainOut.value = `${Math.round(state.gain * 100)}%`;
  sweepOut.value = state.sweep ? `${state.sweepSeconds.toFixed(1)}s` : 'HOLD';
  sweepButton.setAttribute('aria-pressed', String(state.sweep));
  document.documentElement.style.setProperty('--gain', state.gain.toFixed(2));
  const totalSeconds = 6 * 3600 + 14 * 60 + Math.floor(state.elapsed);
  const hh = String(Math.floor(totalSeconds / 3600) % 24).padStart(2, '0');
  const mm = String(Math.floor(totalSeconds / 60) % 60).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');
  clockOut.textContent = `${hh}:${mm}:${ss} / LOOP ${String(47 + Math.floor(state.elapsed / 60)).padStart(3, '0')}`;
}

sweepButton.addEventListener('click', () => {
  state.sweep = !state.sweep;
  updateReadouts();
});
document.querySelector<HTMLButtonElement>('#inject')!.addEventListener('click', () => {
  const target = state.injectLoss();
  injectOut.value = target >= 0 ? `CAM ${String(target + 1).padStart(2, '0')} LOST` : 'NO TARGET';
  updateReadouts();
});
document.querySelector<HTMLButtonElement>('#gain')!.addEventListener('click', () => {
  state.cycleGain();
  updateReadouts();
});
document.querySelector<HTMLButtonElement>('#reset')!.addEventListener('click', () => {
  state.restore();
  injectOut.value = 'READY';
  updateReadouts();
});

window.addEventListener('keydown', (event) => {
  if (/^[1-9]$/.test(event.key)) selectFeed(Number(event.key) - 1);
  if (event.key === '0') selectFeed(9);
  if (event.key === '-') selectFeed(10);
  if (event.key === '=') selectFeed(11);
  if (event.key.toLowerCase() === 's') sweepButton.click();
  if (event.key.toLowerCase() === 'x') document.querySelector<HTMLButtonElement>('#inject')!.click();
  if (event.key.toLowerCase() === 'g') document.querySelector<HTMLButtonElement>('#gain')!.click();
  if (event.key.toLowerCase() === 'r') document.querySelector<HTMLButtonElement>('#reset')!.click();
});

window.addEventListener('resize', () => {
  multiplexer?.resize();
  requestAnimationFrame(cacheRects);
});

let previous = performance.now();
let readoutAccumulator = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
  previous = now;
  const changed = state.update(dt);
  if (changed) updateSelection();
  multiplexer?.update(dt);
  multiplexer?.render(state.feeds.map((feed) => feed.online), state.gain);
  readoutAccumulator += dt;
  if (readoutAccumulator > 0.2) {
    readoutAccumulator = 0;
    updateReadouts();
  }
  requestAnimationFrame(frame);
}

updateSelection();
updateReadouts();
requestAnimationFrame(() => {
  cacheRects();
  requestAnimationFrame(frame);
});
