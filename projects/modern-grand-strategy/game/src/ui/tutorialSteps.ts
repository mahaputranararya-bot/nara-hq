// The guided tutorial (Stage 6 step 4): its steps as plain data, so tests can check them without a browser.
// tutorial.ts draws them (card, highlight ring, arrow) and moves on when `done` turns true.
// The tutorial plays as Indonesia. Texts: short sentences, plain words (players are about 15).

import type { GameState } from '../sim';
import type { MapMode } from './mapModes';
import type { PanelId } from './panels';

export const TUTORIAL_COUNTRY = 'IDN';

/** What a step can read about the game (main.ts fills it in from the live game). */
export interface TutorialCtx {
  state: GameState;
  player: string;
  paused(): boolean;
  speed(): number;
  zoom(): number;
  mapMode(): MapMode;
  sidePanel(): PanelId | null;
  milTab(): string | null;
  /** Owner of the province shown in the province panel (null when it is closed). */
  provinceOwner(): string | null;
  reportOpen(): boolean;
  divisionsSelected(): number;
  /** Times the player clicked a Save button since the tutorial started. */
  saves(): number;
}

export interface TutorialStep {
  id: string;
  /** Which topic of the brief the step teaches (tests check every topic is covered). */
  topic: Topic;
  title: string;
  /** Short sentences, shown as one paragraph each. */
  text: string[];
  /** What to do now (shown in gold). Missing = read and press Next. */
  todo?: string;
  /** CSS selectors to highlight; the first one that is visible wins. Missing = no highlight. */
  target?: string[];
  /** The step is finished (real action). Missing = a Next button. */
  done?: (ctx: TutorialCtx, start: StepStart) => boolean;
  /** The game may run during this step (all other steps keep it paused while you read). */
  run?: boolean;
  /** When this turns false (e.g. the player closed the panel the step talks about), go back one step. */
  needs?: (ctx: TutorialCtx) => boolean;
  /** Stage 6 step 6: done once when the step opens. 'closeProvince' closes the province panel left open from step 7
   *  (it squeezed the map-mode bar); a country id flies the map there (e.g. Malaysia for the Diplomacy step). */
  enter?: { closeProvince?: boolean; flyTo?: string };
  /** Do not scroll the side panel to the target (the text talks about the top of the panel). */
  noScroll?: boolean;
}

/** Values remembered when a step starts (to notice a change). */
export interface StepStart {
  zoom: number;
  saves: number;
}

export type Topic =
  | 'intro'
  | 'time'
  | 'map'
  | 'province'
  | 'budget'
  | 'taxes'
  | 'report'
  | 'desk'
  | 'projects'
  | 'laws'
  | 'politics'
  | 'military'
  | 'war'
  | 'diplomacy'
  | 'research'
  | 'trade'
  | 'navair'
  | 'save'
  | 'help';

export const TOPICS: Topic[] = ['intro', 'time', 'map', 'province', 'budget', 'taxes', 'report', 'desk', 'projects', 'laws', 'politics', 'military', 'war', 'diplomacy', 'research', 'trade', 'navair', 'save', 'help'];

const rail = (p: PanelId) => `.rail-btn[data-panel="${p}"]`;
const panelOpen = (p: PanelId) => (c: TutorialCtx) => c.sidePanel() === p;

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    topic: 'intro',
    title: 'Welcome to Daulat',
    text: [
      'You lead Indonesia. The date is 1 January 2025.',
      'Your job: keep the economy growing, keep people happy and keep the country safe.',
      'This tour shows you every part of the screen. It takes about 10 minutes.',
      'The game is paused while you read.',
    ],
  },
  {
    id: 'play',
    topic: 'time',
    title: 'Start the clock',
    text: ['Time is stopped. The date in the middle of the top bar is today in the game.'],
    todo: 'Press the Play button (or the Space key).',
    target: ['[data-pause]'],
    done: (c) => !c.paused(),
    run: true,
  },
  {
    id: 'speed',
    topic: 'time',
    title: 'Game speed',
    text: ['The bars next to the date are the speed. Speed 2 is normal: about 2 minutes a month. Speed 1 is slow (for wars and crises), speed 3 is one day a second, and speed 5 skips about 12 days a second.'],
    todo: 'Click the third bar (or press 3) for speed 3.',
    target: ['.tb-speeds'],
    done: (c) => c.speed() >= 3,
    run: true,
  },
  {
    id: 'pause',
    topic: 'time',
    title: 'Pause any time',
    text: ['Time is running now. Pause whenever you need to think. While paused, nothing happens, but you can still give orders.'],
    todo: 'Pause the game now (button or Space).',
    target: ['[data-pause]'],
    done: (c) => c.paused(),
    run: true,
  },
  {
    id: 'zoom',
    topic: 'map',
    title: 'Move around the map',
    text: ['Drag the map to move it. Use the mouse wheel, or the + and − buttons, to zoom.', 'The ◎ button shows the whole world.'],
    todo: 'Zoom in or out once.',
    target: ['.map-controls'],
    done: (c, s) => Math.abs(Math.log(c.zoom() / s.zoom)) > 0.15,
  },
  {
    id: 'modes',
    topic: 'map',
    title: 'Map modes',
    text: [
      'Map modes colour the map by one number. "GDP / person" shows how rich people are in each place.',
      '"Political" brings back the normal colours of each country.',
    ],
    todo: 'Click any map mode except Political.',
    target: ['.modes-btns'],
    done: (c) => c.mapMode() !== 'political',
  },
  {
    id: 'province-click',
    topic: 'province',
    title: 'Your provinces',
    text: ['A country is made of provinces. Indonesia has 33 of them in this game.'],
    todo: 'Click a province of Indonesia on the map, for example West Java or Bali.',
    done: (c) => c.provinceOwner() === c.player,
  },
  {
    id: 'province-panel',
    topic: 'province',
    title: 'The province panel',
    text: [
      'Here you see how many people live in the province and how much they produce (GDP).',
      'The five bars show its infrastructure: transport, power, water, digital and social. Orange means it needs maintenance money.',
      'In your own provinces, "Build here" opens the Build panel. Below that is your country card.',
      'Every number says where it comes from.',
    ],
    target: ['.info-panel:not(.hidden)'],
    needs: (c) => c.provinceOwner() !== null,
  },
  {
    id: 'budget-open',
    topic: 'budget',
    title: 'The budget',
    text: ['The buttons on the left open the government panels. Each one has a key, shown when you hover over it.'],
    todo: 'Click Budget (or press B).',
    target: [rail('budget')],
    enter: { closeProvince: true },
    done: panelOpen('budget'),
  },
  {
    id: 'budget-read',
    topic: 'budget',
    title: 'Where the money goes',
    text: [
      'Each slider is money for one job of the government, like hospitals, schools or the army.',
      'More money helps that area, but slowly. If you spend more than you earn, you have a deficit and your debt grows.',
      'Changes start on the 1st of next month.',
    ],
    target: ['.side-panel:not(.hidden)'],
    needs: panelOpen('budget'),
  },
  {
    id: 'taxes-open',
    topic: 'taxes',
    title: 'Taxes',
    text: ['Taxes pay for the budget.'],
    todo: 'Open Taxes (or press T).',
    target: [rail('taxes')],
    done: panelOpen('taxes'),
  },
  {
    id: 'taxes-read',
    topic: 'taxes',
    title: 'Three taxes',
    text: [
      'Income tax is paid by workers. Corporate tax is paid by companies. VAT is added to prices in shops.',
      'Higher taxes bring more money, but people do not like them. Very high taxes can even bring in less money, because people avoid them.',
    ],
    target: ['.side-panel:not(.hidden)'],
    needs: panelOpen('taxes'),
  },
  {
    id: 'projects-open',
    topic: 'projects',
    title: 'Build',
    text: ['Buildings are the only way to raise a province\'s infrastructure: railways, power plants, clean water, internet, hospitals, schools and more.'],
    todo: 'Open Build (or press P).',
    target: [rail('projects')],
    done: panelOpen('projects'),
  },
  {
    id: 'projects-read',
    topic: 'projects',
    title: 'Building takes time',
    text: [
      'Your new capital, Nusantara, is already half built.',
      'Pick a province at the top, or click one on the map. Then open a group and click a building.',
      'Its card shows the cost, build time, upkeep and every effect in numbers, before you pay.',
      'The budget pays the upkeep. Cut it and the bars slowly turn orange.',
    ],
    target: ['.side-panel:not(.hidden)'],
    needs: panelOpen('projects'),
  },
  {
    id: 'report-wait',
    topic: 'report',
    title: 'The monthly report',
    text: ['On the 1st of every month you get a report on how things went.'],
    todo: 'Press Play and wait for 1 February. If a small "report ready" badge appears, click it.',
    target: ['.badges .report-badge:not(.event-badge):not(.war-badge):not(.hidden)', '[data-pause]'],
    done: (c) => c.reportOpen(),
    run: true,
  },
  {
    id: 'report-read',
    topic: 'report',
    title: 'Read your report',
    text: [
      'At the top: your approval and how each group of people feels.',
      'Key numbers show this month and the last 12 months. Green is good, red is bad.',
      '"What changed and why" tells you the reasons.',
    ],
    todo: 'Read it, then click Close.',
    target: ['.report-wrap:not(.hidden) .report'],
    done: (c) => !c.reportOpen(),
  },
  {
    id: 'desk-open',
    topic: 'desk',
    title: 'Your Desk',
    text: ['Every month 2 to 4 decisions land on your Desk. A number on the Desk button shows how many wait.'],
    todo: 'Open the Desk (or press J).',
    target: [rail('desk')],
    done: panelOpen('desk'),
  },
  {
    id: 'desk-read',
    topic: 'desk',
    title: 'Deciding',
    text: [
      'Each card shows every choice with its effects in numbers. Click one to decide.',
      'Each card has a deadline. If you wait too long, the default choice happens, and it is usually the worst one.',
      'At high speed the game slows down by itself when something urgent arrives.',
    ],
    target: ['.side-panel:not(.hidden)'],
    needs: panelOpen('desk'),
  },
  {
    id: 'laws-open',
    topic: 'laws',
    title: 'Laws',
    text: ['Laws are the big rules of your country, like the minimum wage or how free the press is.'],
    todo: 'Open Laws (or press L).',
    target: [rail('laws')],
    done: panelOpen('laws'),
  },
  {
    id: 'laws-read',
    topic: 'laws',
    title: 'Changing a law',
    text: [
      'Click a law to see its levels. Every level helps some people and upsets others.',
      'A change upsets people at first. It then works slowly, and you cannot change it again for a while.',
    ],
    target: ['.side-panel:not(.hidden)'],
    needs: panelOpen('laws'),
  },
  {
    id: 'politics-open',
    topic: 'politics',
    title: 'Politics',
    text: ['Indonesia is a democracy. Voters judge you.'],
    todo: 'Open Politics (or press G).',
    target: [rail('politics')],
    done: panelOpen('politics'),
  },
  {
    id: 'politics-read',
    topic: 'politics',
    title: 'Approval',
    text: [
      'Approval (0 to 100, top bar) shows how happy voters are with you. Below 35 is danger: you can lose the next election.',
      'The compass shows your government (G, the average of your laws) and society (S). The tabs show each group (Factions), the seats (Parliament) and how to change the system (Government).',
      'Sometimes an event pops up and you must choose. The game waits for your answer.',
    ],
    target: ['[data-stats]', '.side-panel:not(.hidden)'],
    needs: panelOpen('politics'),
  },
  {
    id: 'military-open',
    topic: 'military',
    title: 'The military',
    text: ['Your army is made of divisions. They show on the map as small boxes with a number.'],
    todo: 'Open Military (or press M).',
    target: [rail('military')],
    done: panelOpen('military'),
  },
  {
    id: 'military-select',
    topic: 'military',
    title: 'Moving troops',
    text: [
      'To move troops: select them, then right-click a province. They walk there over a few days.',
      'You can click a box on the map, or drag with Shift held to select many.',
    ],
    todo: 'Click "Select all" in the panel (or click a unit box on the map).',
    target: ['.side-panel:not(.hidden) [data-sel-all]', '.side-panel:not(.hidden)'],
    done: (c) => c.divisionsSelected() > 0,
    needs: panelOpen('military'),
  },
  {
    id: 'navy-tab',
    topic: 'navair',
    title: 'Navy and air force',
    text: [
      'Indonesia is made of islands, so the sea matters. Fleets fight for control of each sea.',
      'Air wings protect your sky or help your troops in a war.',
    ],
    todo: 'Click the Navy tab in the panel.',
    target: ['.side-panel:not(.hidden) [data-mil-tab="navy"]'],
    done: (c) => c.milTab() === 'navy',
    needs: panelOpen('military'),
  },
  {
    id: 'navy-map',
    topic: 'navair',
    title: 'Who rules the sea',
    text: [
      'Troops can only land on another island if the enemy does not rule that sea.',
      'The "Sea & air" map mode shows this. Select a fleet, then right-click the sea to sail.',
    ],
    todo: 'Click the "Sea & air" map mode.',
    target: ['[data-mode="naval"]'],
    done: (c) => c.mapMode() === 'naval',
  },
  {
    id: 'war-open',
    topic: 'war',
    title: 'War',
    text: ['War is the last choice. It costs a lot of money and lives, and people get angry.'],
    todo: 'Open War (or press W).',
    target: [rail('war')],
    done: panelOpen('war'),
  },
  {
    id: 'war-read',
    topic: 'war',
    title: 'How a war works',
    text: [
      'First you need a reason. "Justify a war" makes one, but it takes about three months and the target notices.',
      'In a war, troops fight for provinces. Taking enemy land helps you in the peace deal.',
      'If a friend is attacked, they may ask you to join. The answer is up to you.',
    ],
    target: ['.side-panel:not(.hidden)'],
    needs: panelOpen('war'),
  },
  {
    id: 'diplomacy-open',
    topic: 'diplomacy',
    title: 'Diplomacy',
    text: ['Diplomacy is how you deal with other countries without fighting.'],
    todo: 'Open Diplomacy (or press R).',
    target: [rail('diplomacy')],
    done: panelOpen('diplomacy'),
  },
  {
    id: 'diplomacy-click',
    topic: 'diplomacy',
    title: 'Relations',
    text: ['The panel lists how much each country likes you, from −100 to +100.'],
    todo: 'Now click another country on the map, for example Malaysia. Clicking a name in the list works too.',
    enter: { flyTo: 'MYS' },
    done: (c) => c.provinceOwner() !== null && c.provinceOwner() !== c.player,
  },
  {
    id: 'diplomacy-card',
    topic: 'diplomacy',
    title: 'Talk to a country',
    text: [
      'From this card you can improve relations, offer a trade deal or a defence pact, or put sanctions on them.',
      'They say yes more often when they like you. Answers come after a few days.',
    ],
    target: ['.info-panel:not(.hidden) [data-diplo-card]', '.info-panel:not(.hidden)'],
    needs: (c) => c.provinceOwner() !== null,
  },
  {
    id: 'research-open',
    topic: 'research',
    title: 'Research',
    text: ['New technologies make your economy, schools, hospitals and army better.'],
    todo: 'Open Research (or press N).',
    target: [rail('research')],
    done: panelOpen('research'),
  },
  {
    id: 'research-pick',
    topic: 'research',
    title: 'Pick a technology',
    text: [
      'Research points (RP) come from your science and university budget.',
      'Technologies most of the world already has are cheaper.',
    ],
    todo: 'Click "Research" on any technology.',
    target: ['.side-panel:not(.hidden) [data-rs-list]', '.side-panel:not(.hidden)'],
    noScroll: true,
    done: (c) => c.state.orders.some((o) => o.kind === 'research' && o.country === c.player) || !!c.state.research?.countries[c.player]?.current,
    needs: panelOpen('research'),
  },
  {
    id: 'trade-open',
    topic: 'trade',
    title: 'Resources and trade',
    text: ['Countries buy and sell oil, coal, grain, chips and more.'],
    todo: 'Open Trade (or press K).',
    target: [rail('trade')],
    done: panelOpen('trade'),
  },
  {
    id: 'trade-read',
    topic: 'trade',
    title: 'Indonesia sells nickel',
    text: [
      'Indonesia is one of the world\'s biggest sellers of nickel and coal. Most nickel goes to China.',
      'For each resource you can leave trade open, add an export tax, or ban exports.',
      'A ban raises world prices, but buyers will not like it.',
    ],
    target: ['.side-panel:not(.hidden) [data-tr-row="4"]', '.side-panel:not(.hidden)'],
    needs: panelOpen('trade'),
  },
  {
    id: 'save',
    topic: 'save',
    title: 'Save your game',
    text: ['The game is saved in this browser. "Continue" on the main menu brings you back.'],
    todo: 'Click Save.',
    target: ['[data-save]'],
    done: (c, s) => c.saves() > s.saves,
  },
  {
    id: 'finish',
    topic: 'help',
    title: 'You are ready',
    text: [
      'That is everything. Try small changes first and watch the monthly report.',
      'Press ? (or this button) any time to see all keys. You can restart this tour from there or from the main menu.',
      'Good luck, leader!',
    ],
    target: ['[data-help]'],
  },
];

// ---------------------------------------------------------------- saved progress (localStorage, optional)

const KEY = 'daulat.tutorial';

export type TutorialStatus = 'new' | 'done' | 'skipped' | 'started';

/** 'new' = never started (the menu suggests it). Storage errors or no storage: 'new'. */
export function readTutorialStatus(): TutorialStatus {
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    return v === 'done' || v === 'skipped' || v === 'started' ? v : 'new';
  } catch {
    return 'new';
  }
}

export function writeTutorialStatus(s: TutorialStatus) {
  try {
    globalThis.localStorage?.setItem(KEY, s);
  } catch {
    /* storage blocked: the tutorial still works, it just is offered again next time */
  }
}

/** Index of the step after `i` (or -1 when it was the last). */
export function nextStep(i: number): number {
  return i + 1 < TUTORIAL_STEPS.length ? i + 1 : -1;
}
