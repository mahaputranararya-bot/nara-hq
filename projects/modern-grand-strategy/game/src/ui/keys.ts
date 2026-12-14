// Keyboard shortcuts in one place: main.ts uses PANEL_KEYS for the key presses, game.ts for the rail
// buttons, and the help overlay ("?") lists SHORTCUTS. Tests check the three stay in step.

import type { PanelId } from './panels';

/** Side panels and their keys (lower case). */
export const PANEL_KEYS: { key: string; panel: PanelId; name: string; what: string }[] = [
  { key: 'j', panel: 'desk', name: 'Desk', what: 'decisions waiting for you this month' },
  { key: 'b', panel: 'budget', name: 'Budget', what: 'how much money each part of the government gets' },
  { key: 't', panel: 'taxes', name: 'Taxes', what: 'income tax, business tax and VAT' },
  { key: 'e', panel: 'economy', name: 'Economy', what: 'charts of growth, prices, jobs and debt' },
  { key: 'p', panel: 'projects', name: 'Build', what: 'roads, power plants, hospitals, schools and other buildings, with a full preview' },
  { key: 'l', panel: 'laws', name: 'Laws', what: 'change the rules of your country' },
  { key: 'g', panel: 'politics', name: 'Politics', what: 'approval by group, elections and news' },
  { key: 'm', panel: 'military', name: 'Military', what: 'army, navy and air force' },
  { key: 'w', panel: 'war', name: 'War', what: 'wars, allies, reasons for war and peace' },
  { key: 'r', panel: 'diplomacy', name: 'Diplomacy', what: 'relations, treaties and sanctions' },
  { key: 'n', panel: 'research', name: 'Research', what: 'new technologies' },
  { key: 'k', panel: 'trade', name: 'Trade', what: 'resources, world prices and export rules' },
];

/** Key -> panel, for the keydown handler. */
export function panelForKey(key: string): PanelId | null {
  const k = key.toLowerCase();
  return PANEL_KEYS.find((p) => p.key === k)?.panel ?? null;
}

/** Keys that open the help overlay. */
export const HELP_KEYS = ['?', 'h'];

/** Every shortcut shown in the help overlay (panel keys are added from PANEL_KEYS). */
export const SHORTCUTS: { group: string; items: { keys: string[]; what: string }[] }[] = [
  {
    group: 'Time',
    items: [
      { keys: ['Space'], what: 'Pause or play' },
      { keys: ['1', '2', '3', '4', '5'], what: 'Game speed (2 normal, 1 slow, 5 skip)' },
    ],
  },
  {
    group: 'Map',
    items: [
      { keys: ['Drag'], what: 'Move the map' },
      { keys: ['Scroll', '+', '−'], what: 'Zoom in and out' },
      { keys: ['←', '↑', '→', '↓'], what: 'Move the map (A, S and D work too)' },
      { keys: ['Home'], what: 'See the whole world' },
      { keys: ['Click'], what: 'Open a province and its country' },
    ],
  },
  {
    group: 'Units',
    items: [
      { keys: ['Click'], what: 'Select your units on the map' },
      { keys: ['Shift', 'Drag'], what: 'Select many units at once' },
      { keys: ['Right-click'], what: 'Move the selected units there' },
      { keys: ['Esc'], what: 'Clear the selection, then close panels' },
    ],
  },
  {
    group: 'Help',
    items: [
      { keys: ['?', 'H'], what: 'Open or close this help' },
      { keys: ['Shift', 'M'], what: 'Sound on or off (volumes in the Menu)' },
    ],
  },
];
