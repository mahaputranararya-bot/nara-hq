// Loading screen: logo, what is loading right now, and rotating tips (how to play + what is coming).

import { brandUrl } from './brand';
import { escapeHtml } from './format';

export interface LoadingTip {
  /** 'play' = works in the game now; 'soon' = planned (see design.md §4 Build stages). */
  kind: 'play' | 'soon';
  /** Build stage the feature is planned for (only for 'soon' tips). */
  stage?: number;
  text: string;
}

/** Keep tips short (one or two lines). 'soon' tips must match the stage plan in design.md. */
export const LOADING_TIPS: LoadingTip[] = [
  // How to play (Stage 1, works now)
  { kind: 'play', text: 'Drag the map to move around. Scroll, or press + and −, to zoom in and out.' },
  { kind: 'play', text: 'Press Space to pause or resume time. Keys 1 to 5 set the game speed.' },
  { kind: 'play', text: "Click any province to see its country's leader, economy and alliances." },
  { kind: 'play', text: 'Zoom in to see province borders and names, like West Java or Tokyo.' },
  { kind: 'play', text: 'Every number shows its year and source, so you always know how fresh it is.' },
  { kind: 'play', text: 'Striped provinces are occupied: owned by one country, but controlled by another.' },
  { kind: 'play', text: 'Press Home to see the whole world again. Arrow keys or W A S D also move the map.' },
  { kind: 'play', text: 'Choosing a nation? Search by name, sort by economy or population, or click it on the map.' },
  { kind: 'play', text: 'You can lead any nation on the map, from the largest powers to the smallest islands.' },
  { kind: 'play', text: 'The world starts on 1 January 2025, with the leaders who were in office that day.' },
  { kind: 'play', text: 'Pause often. In grand strategy, time to think matters more than fast clicks.' },
  // What is coming
  { kind: 'soon', stage: 2, text: 'Run the budget across 13 ministries, from health and schools to defence and space.' },
  { kind: 'soon', stage: 2, text: 'Set three taxes: income, corporate and VAT. Push them too high and people start avoiding them.' },
  { kind: 'soon', stage: 2, text: 'Build regional projects in any province: toll roads, railways, seaports, solar farms, universities.' },
  { kind: 'soon', stage: 2, text: 'Six groups judge your choices: workers, business, farmers, youth, retirees and the military.' },
  { kind: 'soon', stage: 2, text: 'Playing Indonesia? The new capital, Nusantara, is already under construction when the game starts.' },
  { kind: 'soon', stage: 2, text: 'A monthly report shows what changed, and every number explains itself in one tooltip.' },
  { kind: 'soon', stage: 2, text: 'Every country starts in balance. The game judges your changes, not the real government.' },
  { kind: 'soon', stage: 2, text: 'Saving and loading arrive in Stage 2. Then the Continue button wakes up.' },
  { kind: 'soon', stage: 3, text: 'Democracies hold elections. Let approval fall and another party may take over.' },
  { kind: 'soon', stage: 3, text: 'Laws come with trade-offs, and events like disasters, scandals and protests can strike.' },
  { kind: 'soon', stage: 4, text: 'War is never free: declaring one costs money, approval, relations and stability.' },
  { kind: 'soon', stage: 5, text: 'Alliances, sanctions and trade, with AI nations that make their own choices.' },
];

const TIP_MS = 5500;
const FADE_MS = 220;

function shuffled<T>(items: T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A "how to play" tip first, then alternate with "coming soon" tips, in a fresh order each time. */
function tipOrder(): LoadingTip[] {
  const play = shuffled(LOADING_TIPS.filter((t) => t.kind === 'play'));
  const soon = shuffled(LOADING_TIPS.filter((t) => t.kind === 'soon'));
  const out: LoadingTip[] = [];
  while (play.length || soon.length) {
    if (play.length) out.push(play.shift()!);
    if (soon.length) out.push(soon.shift()!);
  }
  return out;
}

function tipLabel(tip: LoadingTip): string {
  return tip.kind === 'play' ? 'How to play' : `Coming in Stage ${tip.stage}`;
}

/**
 * Shows the loading screen, or only updates its message if it is already showing
 * (so the tips keep rotating smoothly between loading steps).
 */
export function showLoading(root: HTMLElement, message: string) {
  const existing = root.querySelector<HTMLElement>('.loading-screen');
  if (existing) {
    existing.querySelector('.loading-msg')!.textContent = message;
    return;
  }
  root.innerHTML = `
    <div class="screen loading-screen">
      <div class="loading-grid"></div>
      <div class="loading-center">
        <div class="loading-emblem">
          <div class="loading-orbit"></div>
          <img src="${brandUrl('emblem.svg')}" alt="" width="112" height="112" />
        </div>
        <img class="loading-wordmark" src="${brandUrl('wordmark.svg')}" alt="Daulat" width="228" height="36" />
        <div class="loading-sub">Modern-world grand strategy</div>
        <div class="loading-status">
          <div class="loading-msg">${escapeHtml(message)}</div>
          <div class="loading-bar"><div></div></div>
        </div>
      </div>
      <button class="tip-card" type="button" title="Next tip" aria-live="polite">
        <div class="tip-head"><span class="tip-kind"></span><span class="tip-count"></span></div>
        <div class="tip-text"></div>
      </button>
    </div>`;
  startTips(root.querySelector<HTMLElement>('.loading-screen')!);
}

function startTips(screen: HTMLElement) {
  const card = screen.querySelector<HTMLElement>('.tip-card')!;
  const kind = card.querySelector<HTMLElement>('.tip-kind')!;
  const count = card.querySelector<HTMLElement>('.tip-count')!;
  const text = card.querySelector<HTMLElement>('.tip-text')!;
  const order = tipOrder();
  let index = 0;
  let timer = 0;

  const render = () => {
    const tip = order[index];
    card.dataset.kind = tip.kind;
    kind.textContent = tipLabel(tip);
    count.textContent = `Tip ${index + 1} of ${order.length}`;
    text.textContent = tip.text;
  };
  const next = () => {
    if (!screen.isConnected) {
      window.clearInterval(timer);
      return;
    }
    card.classList.add('tip-out');
    window.setTimeout(() => {
      index = (index + 1) % order.length;
      render();
      card.classList.remove('tip-out');
    }, FADE_MS);
  };

  render();
  timer = window.setInterval(next, TIP_MS);
  card.addEventListener('click', () => {
    window.clearInterval(timer);
    next();
    timer = window.setInterval(next, TIP_MS);
  });
}
