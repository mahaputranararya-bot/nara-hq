// Public entry point of the simulation. Pure TypeScript: no DOM, no WebGL, no Pixi.
export * from './rng';
export * from './calendar';
export * from './clock';
export * from './state';
export * from './tick';
export * from './orders';
export * from './scenario';
export * from './defs';
export type * from './input';
export type * from './economy/types';
export { canStartProject, projectCost, nationalCapacity } from './economy/projects';
export { taxRevenueYear } from './economy/budget';
export type { MonthHooks } from './economy/month';
export type { Term } from './util';
export type * from './politics/types';
export { LAWS, LAW_BY_ID, EVENTS, EVENT_BY_ID, ELECTIONS } from './politics/data';
export { canChangeLaw, lawEffects } from './politics/laws';
export { incumbentWinChance } from './politics/elections';
