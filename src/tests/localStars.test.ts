import {describe, expect, it} from 'vitest';
import {LOCAL_PROFILE_INIT, type LocalProfileState} from '@lib/intelgram/localProfile';
import {
  LOCAL_STARS_TOPUP_OPTIONS,
  LOCAL_STARS_WITHDRAW_RATE_X1000_DEFAULT,
  computeLocalStarsProceeds,
  creditLocalStars,
  debitLocalStars,
  getLocalDayKey,
  getLocalDayStart,
  isLocalGiftInventoryFull,
  isLocalStarsQuestClaimed,
  localGiftConvertValue,
  localStarsEarningsByDay,
  localStarsToUsd,
  makeLocalStarsLedgerEntry
} from '@lib/intelgram/localStars';

/** A local profile with `balance` Stars and the ledger `entries` (newest first). */
function profile(balance: number, entries: ReturnType<typeof makeLocalStarsLedgerEntry>[] = []): LocalProfileState {
  return {
    ...LOCAL_PROFILE_INIT,
    stars: {balance, ledger: entries}
  };
}

const noon = (year: number, month: number, day: number) => Math.floor(new Date(year, month, day, 12).getTime() / 1000);

describe('The local top-up table', () => {
  it('has the 15 packages Telegram itself offers, in USD', () => {
    expect(LOCAL_STARS_TOPUP_OPTIONS).toHaveLength(15);
    expect(LOCAL_STARS_TOPUP_OPTIONS.map((option) => +option.stars)).toEqual([
      100, 150, 250, 350, 500, 750, 1000, 1500, 2500, 5000, 10000, 25000, 50000, 100000, 150000
    ]);
    expect(LOCAL_STARS_TOPUP_OPTIONS.every((option) => option.currency === 'USD')).toBe(true);
  });

  it('prices the anchors the desktop verified', () => {
    const price = (stars: number) => LOCAL_STARS_TOPUP_OPTIONS.find((option) => +option.stars === stars)?.amount;
    expect(price(100)).toBe(169);
    expect(price(250)).toBe(403);
    expect(price(50000)).toBe(77900);
  });

  it('hides every second package behind "Show more"', () => {
    expect(LOCAL_STARS_TOPUP_OPTIONS.map((option) => !!option.pFlags.extended)).toEqual([
      false, true, false, true, false, true, false, true, false, true, false, true, false, true, false
    ]);
  });
});

describe('A gift converted to Stars', () => {
  it('is worth 85%, rounded to the nearest Star', () => {
    expect(localGiftConvertValue(15)).toBe(13);
    expect(localGiftConvertValue(100)).toBe(85);
    expect(localGiftConvertValue(1000)).toBe(850);
  });

  it('is never negative', () => {
    expect(localGiftConvertValue(0)).toBe(0);
  });
});

describe('The withdrawal rate', () => {
  it('is $0.013 a Star by default', () => {
    expect(LOCAL_STARS_WITHDRAW_RATE_X1000_DEFAULT).toBe(1300);
    expect(localStarsToUsd(1000)).toBe(13);
    expect(localStarsToUsd(100)).toBe(1.3);
  });
});

describe('A local calendar day', () => {
  it('is the same key for one day and another for the next', () => {
    expect(getLocalDayKey(noon(2026, 11, 10))).toBe(getLocalDayKey(noon(2026, 11, 10) + 3600));
    expect(getLocalDayKey(noon(2026, 11, 10))).not.toBe(getLocalDayKey(noon(2026, 11, 11)));
  });
});

describe('The Earn quests', () => {
  it('are claimed once a day each', () => {
    const today = noon(2026, 11, 10);
    const claimed = profile(0);
    claimed.stars.quests = {daily: today};
    expect(isLocalStarsQuestClaimed(claimed, 'daily', today)).toBe(true);
    expect(isLocalStarsQuestClaimed(claimed, 'game', today)).toBe(false);
    expect(isLocalStarsQuestClaimed(claimed, 'daily', noon(2026, 11, 11))).toBe(false);
  });
});

describe('The local ledger', () => {
  it('credits a top-up to the balance and the front of the ledger', () => {
    const next = creditLocalStars(profile(0).stars, 100, 'topup', 'Added 100 Stars via Amex', noon(2026, 11, 10));
    expect(next.balance).toBe(100);
    expect(next.ledger).toHaveLength(1);
    expect(next.ledger[0]).toMatchObject({kind: 'topup', amount: 100});
  });

  it('refuses a spend the balance does not cover', () => {
    expect(debitLocalStars(profile(50).stars, 100, 'withdraw', 'Withdrew 100 Stars')).toBe(undefined);
    const next = debitLocalStars(profile(50).stars, 50, 'withdraw', 'Withdrew 50 Stars', noon(2026, 11, 10));
    expect(next.balance).toBe(0);
    expect(next.ledger[0]).toMatchObject({kind: 'withdraw', amount: -50});
  });
});

describe('The Statistics proceeds', () => {
  it('count top-ups, earnings and conversions as lifetime, and the balance as available', () => {
    const day = noon(2026, 11, 10);
    const state = profile(60, [
      makeLocalStarsLedgerEntry('withdraw', -100, 'Withdrew 100 Stars', day),
      makeLocalStarsLedgerEntry('convert', 13, 'Converted a gift into 13 Stars', day),
      makeLocalStarsLedgerEntry('earn', 50, 'Earned 50 Stars from mini apps', day),
      makeLocalStarsLedgerEntry('topup', 100, 'Added 100 Stars via Amex', day)
    ]);
    expect(computeLocalStarsProceeds(state)).toEqual({lifetime: 163, total: 60, available: 60, withdrawn: 100});
  });
});

describe('The earnings chart', () => {
  it('groups earnings by local day and fills the empty days in', () => {
    const first = noon(2026, 11, 8);
    const third = noon(2026, 11, 10);
    const state = profile(0, [
      makeLocalStarsLedgerEntry('earn', 25, 'Earned 25 Stars from mini apps', third),
      makeLocalStarsLedgerEntry('topup', 100, 'Added 100 Stars via Amex', third),
      makeLocalStarsLedgerEntry('earn', 50, 'Earned 50 Stars from mini apps', first)
    ]);
    const days = localStarsEarningsByDay(state, third);
    expect(days).toEqual([
      {day: getLocalDayStart(first), amount: 50},
      {day: getLocalDayStart(first) + 86400, amount: 0},
      {day: getLocalDayStart(third), amount: 25}
    ]);
  });

  it('is empty with no earnings', () => {
    expect(localStarsEarningsByDay(profile(100, [
      makeLocalStarsLedgerEntry('topup', 100, 'Added 100 Stars via Amex', noon(2026, 11, 10))
    ]))).toEqual([]);
  });
});

describe('The gift inventory cap', () => {
  it('is full at 200 gifts', () => {
    const items = Array.from({length: 200}, (_, i) => ({
      id: `gift-${i}`,
      slug: `gift-${i}`,
      title: `Gift ${i}`,
      starsPrice: 10,
      date: noon(2026, 11, 10)
    }));
    expect(isLocalGiftInventoryFull(profile(0))).toBe(false);
    expect(isLocalGiftInventoryFull({...profile(0), gifts: {items, collections: []}})).toBe(true);
  });
});
