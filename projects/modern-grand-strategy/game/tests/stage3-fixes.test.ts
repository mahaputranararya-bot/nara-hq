// Stage 3 playtest fixes (test-report-stage3.md): B1 election popup after the news cap, B2 leader names,
// B3 month-only dates, B4 mudik at Eid, B5 news grammar, B6 non-competitive elections, B7 deferred events.
import { describe, expect, it } from 'vitest';
import { createInitialState, formatDateP, dayToDate, GROUP_IDS, type GameState } from '../src/sim';
import { NEWS_MAX, pushEvent } from '../src/sim/orders';
import { MUDIK_MONTHS, checkCondition } from '../src/sim/politics/conditions';
import { electionsMonthly, leaderNews } from '../src/sim/politics/elections';
import { EVENT_BY_ID } from '../src/sim';
import { seedRng } from '../src/sim/rng';
import { electionResult, lastNewsSeq, newsSince, playerPendingEvent } from '../src/ui/politics';
import { fireEvent } from '../src/sim/politics/events';
import { saveFromJson, saveToJson, makeSave } from '../src/ui/save';
import { realScenario } from './helpers/realWorld';

const P = 'IDN';
const newGame = (): GameState => createInitialState({ ...realScenario(), options: {} }, 7, P);

/** Loses the player's election (low approval, retry seeds until the government loses). */
function loseElection(s: GameState, id = P) {
  const p = s.countries[id].pol!;
  for (const g of GROUP_IDS) p.groups[g].approval = 20;
  p.approval = 20;
  let k = 0;
  while (p.election!.lost === 0 && k < 200) {
    p.election!.next = 0;
    electionsMonthly(s, id, p, 0, seedRng(k++));
  }
  return p;
}

describe('Stage 3 playtest fixes', () => {
  it('B1: the player election result is found after the news list hits its cap', () => {
    const s = newGame();
    s.countries[P].pol!.parties = null; // one try loses at approval 20 without parties (parties move monthly)
    for (let i = 0; i < NEWS_MAX + 30; i++) pushEvent(s, { day: s.day, country: 'USA', kind: 'election', text: `United States: filler ${i}` });
    const news = s.politics!.news!;
    expect(news.length).toBe(NEWS_MAX);
    const seen = lastNewsSeq(news); // what the UI remembers
    expect(seen).toBe(NEWS_MAX + 30);
    loseElection(s);
    expect(news.length).toBe(NEWS_MAX); // length is stuck: the old length-based check found nothing
    const fresh = newsSince(news, seen).filter((n) => n.country === P && electionResult(n));
    expect(fresh.length).toBeGreaterThanOrEqual(1);
    expect(electionResult(fresh[0])!.won).toBe(false);
    expect(newsSince(news, lastNewsSeq(news))).toEqual([]);
  });

  it('B2: the new leader after a lost election is named after the opposition party', () => {
    const s = newGame();
    s.countries[P].pol!.parties = null; // the fallback without parties (rework 6b: with parties the winner is a party)
    const p = loseElection(s);
    expect(p.leader!.name).toBe('President (PDI-P)');
    expect(p.leader!.party).toBe('PDI-P');
    expect(p.leader!.estimated).toBe(true);
    expect(s.politics!.news!.some((n) => n.text.startsWith('Indonesia: President (PDI-P) takes office.'))).toBe(true);
  });

  it('B3: month-only dates show the month', () => {
    expect(formatDateP(dayToDate(150), true)).toBe('May 2025');
    expect(formatDateP(dayToDate(0))).toBe('1 Jan 2025');
  });

  it('B4: mudik only in the Eid month', () => {
    expect(MUDIK_MONTHS.has('2025-03')).toBe(true);
    expect(MUDIK_MONTHS.has('2028-02')).toBe(true);
    expect(MUDIK_MONTHS.has('2027-11')).toBe(false);
    const s = newGame();
    const cond = EVENT_BY_ID['idn_mudik'].trigger;
    s.day = 59; // 1 Mar 2025
    expect(checkCondition(s, P, cond, 2025)).toBe(true);
    s.day = 304; // 1 Nov 2025
    expect(checkCondition(s, P, cond, 2025)).toBe(false);
  });

  it('B5: plural subjects take office; titles are not repeated', () => {
    expect(leaderNews('San Marino', { name: 'Denise Bronzetti and Italo Righi', party: null }, 'San Marino: new Captains Regent')).toBe('San Marino: Denise Bronzetti and Italo Righi take office.');
    expect(leaderNews('Ghana', { name: 'John Mahama', party: null }, 'Ghana: new President')).toBe('Ghana: John Mahama takes office.');
  });

  it('B6: Belarus holds no competitive elections; Australia still can lose', () => {
    const s = newGame();
    const p = loseElectionTries(s, 'BLR');
    expect(p.election!.lost).toBe(0);
    expect(s.politics!.news!.some((n) => n.country === 'BLR' && /not a free contest/.test(n.text))).toBe(true);
    expect(loseElection(s, 'AUS').election!.lost).toBe(1);
  });

  it('B7: a deferred event stays deferred after save and load', () => {
    const s = newGame();
    fireEvent(s, P, s.countries[P].pol!, EVENT_BY_ID['gen_stock_crash'], seedRng(1));
    playerPendingEvent(s, P)!.deferred = true;
    const back = saveFromJson(saveToJson(makeSave(s)));
    expect(playerPendingEvent(back.state, P)!.deferred).toBe(true);
  });
});

function loseElectionTries(s: GameState, id: string) {
  const p = s.countries[id].pol!;
  for (const g of GROUP_IDS) p.groups[g].approval = 10;
  p.approval = 10;
  for (let k = 0; k < 50; k++) {
    p.election!.next = 0;
    electionsMonthly(s, id, p, 0, seedRng(k));
  }
  return p;
}
