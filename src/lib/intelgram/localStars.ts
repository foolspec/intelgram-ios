/**
 * IntelGram Phase 2 — the local Stars simulation: pure data and rules.
 *
 * Everything here is local-only and account-scoped through the local profile
 * store (`State.localProfile`): no MTProto call, no real money, ever. The
 * numbers follow the desktop IntelGram record (the same packages and prices
 * Telegram itself offers, so the local top-up looks exactly like a real one):
 * 100 Stars = $1.69, 250 = $4.03, 50,000 = $779.00.
 */
import type {StarsTopupOption} from '@layer';
import type {LocalProfileState, LocalStarsLedgerEntry} from '@lib/intelgram/localProfile';

/** The 15 top-up packages, in USD cents, `extended` ones behind "Show more". */
export const LOCAL_STARS_TOPUP_OPTIONS: StarsTopupOption[] = [
  {_: 'starsTopupOption', pFlags: {}, stars: 100, store_product: 'intelgram_stars_100', currency: 'USD', amount: 169},
  {_: 'starsTopupOption', pFlags: {extended: true}, stars: 150, store_product: 'intelgram_stars_150', currency: 'USD', amount: 249},
  {_: 'starsTopupOption', pFlags: {}, stars: 250, store_product: 'intelgram_stars_250', currency: 'USD', amount: 403},
  {_: 'starsTopupOption', pFlags: {extended: true}, stars: 350, store_product: 'intelgram_stars_350', currency: 'USD', amount: 559},
  {_: 'starsTopupOption', pFlags: {}, stars: 500, store_product: 'intelgram_stars_500', currency: 'USD', amount: 789},
  {_: 'starsTopupOption', pFlags: {extended: true}, stars: 750, store_product: 'intelgram_stars_750', currency: 'USD', amount: 1179},
  {_: 'starsTopupOption', pFlags: {}, stars: 1000, store_product: 'intelgram_stars_1000', currency: 'USD', amount: 1569},
  {_: 'starsTopupOption', pFlags: {extended: true}, stars: 1500, store_product: 'intelgram_stars_1500', currency: 'USD', amount: 2339},
  {_: 'starsTopupOption', pFlags: {}, stars: 2500, store_product: 'intelgram_stars_2500', currency: 'USD', amount: 3899},
  {_: 'starsTopupOption', pFlags: {extended: true}, stars: 5000, store_product: 'intelgram_stars_5000', currency: 'USD', amount: 7799},
  {_: 'starsTopupOption', pFlags: {}, stars: 10000, store_product: 'intelgram_stars_10000', currency: 'USD', amount: 15599},
  {_: 'starsTopupOption', pFlags: {extended: true}, stars: 25000, store_product: 'intelgram_stars_25000', currency: 'USD', amount: 38900},
  {_: 'starsTopupOption', pFlags: {}, stars: 50000, store_product: 'intelgram_stars_50000', currency: 'USD', amount: 77900},
  {_: 'starsTopupOption', pFlags: {extended: true}, stars: 100000, store_product: 'intelgram_stars_100000', currency: 'USD', amount: 154900},
  {_: 'starsTopupOption', pFlags: {}, stars: 150000, store_product: 'intelgram_stars_150000', currency: 'USD', amount: 232900}
];

/** Gifting Stars reuses the same 15 packages as topping up. */
export const LOCAL_STARS_GIFT_OPTIONS = LOCAL_STARS_TOPUP_OPTIONS;

/**
 * The demo card of the local checkout: a fixed sample AMEX, never a real
 * card and never charged. The cardholder name is editable and kept in the
 * local store (`stars.savedCard.holderName`); the number and expiry are not.
 */
export const LOCAL_STARS_DEMO_CARD = {
  methodId: 'intelgram-local-card',
  number: '3782 822463 10005',
  expiry: '12/29',
  brand: 'AMEX',
  label: 'AMEX •••• 10005'
} as const;

/** The Stars withdrawal rate: appConfig `stars_usd_withdraw_rate_x1000`, default 1300. */
export const LOCAL_STARS_WITHDRAW_RATE_X1000_DEFAULT = 1300;
/** The minimum withdrawal: appConfig `stars_revenue_withdrawal_min`, default 1,000 Stars. */
export const LOCAL_STARS_WITHDRAW_MIN_DEFAULT = 1000;

/** The local gift inventory cap (#11): a full inventory refuses a new gift. */
export const LOCAL_GIFT_INVENTORY_CAP = 200;

/** USD for `stars` at the withdrawal rate (`rateX1000` per 1,000 Stars in cents). */
export function localStarsToUsd(stars: number, rateX1000 = LOCAL_STARS_WITHDRAW_RATE_X1000_DEFAULT): number {
  return stars * rateX1000 / 100000;
}

/** A gift converts to 85% of its Stars, rounded to the nearest Star. */
export function localGiftConvertValue(stars: number): number {
  return Math.max(Math.floor((stars * 85 + 50) / 100), 0);
}

/** The local calendar day of `date` (unix seconds), as a `YYYY-MM-DD` key. */
export function getLocalDayKey(date = Math.floor(Date.now() / 1000)): string {
  const d = new Date(date * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The start of the local calendar day of `date` (unix seconds). */
export function getLocalDayStart(date = Math.floor(Date.now() / 1000)): number {
  const d = new Date(date * 1000);
  return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 1000);
}

export type LocalStarsQuestId = 'daily' | 'game' | 'ad';

export type LocalStarsQuest = {
  id: LocalStarsQuestId,
  /** The lang key of the quest's title. */
  titleKey: string,
  amount: number
};

/** The Earn quests: tap to claim at once, once a day each. */
export const LOCAL_STARS_QUESTS: LocalStarsQuest[] = [
  {id: 'daily', titleKey: 'IntelGram.Stars.Earn.DailyQuest', amount: 50},
  {id: 'game', titleKey: 'IntelGram.Stars.Earn.MiniGame', amount: 25},
  {id: 'ad', titleKey: 'IntelGram.Stars.Earn.WatchAd', amount: 10}
];

/** Whether `questId` was already claimed on the local calendar day of `date`. */
export function isLocalStarsQuestClaimed(state: LocalProfileState, questId: LocalStarsQuestId, date = Math.floor(Date.now() / 1000)): boolean {
  const claimedAt = state.stars.quests?.[questId];
  return claimedAt !== undefined && getLocalDayKey(claimedAt) === getLocalDayKey(date);
}

/** A ledger entry id: local entries never collide with the server's string ids. */
export function makeLocalStarsLedgerId(): string {
  return `local-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function makeLocalStarsLedgerEntry(
  kind: LocalStarsLedgerEntry['kind'],
  amount: number,
  title: string,
  date = Math.floor(Date.now() / 1000)
): LocalStarsLedgerEntry {
  return {id: makeLocalStarsLedgerId(), date, kind, amount, title};
}

export type LocalStarsState = LocalProfileState['stars'];

/** The new stars state after crediting `amount` Stars with a ledger entry. */
export function creditLocalStars(
  stars: LocalStarsState,
  amount: number,
  kind: LocalStarsLedgerEntry['kind'],
  title: string,
  date = Math.floor(Date.now() / 1000)
): LocalStarsState {
  return {
    ...stars,
    balance: stars.balance + amount,
    ledger: [makeLocalStarsLedgerEntry(kind, amount, title, date), ...stars.ledger]
  };
}

/** The new stars state after spending `amount` Stars, or `undefined` when the balance does not cover it. */
export function debitLocalStars(
  stars: LocalStarsState,
  amount: number,
  kind: LocalStarsLedgerEntry['kind'],
  title: string,
  date = Math.floor(Date.now() / 1000)
): LocalStarsState | undefined {
  if(stars.balance < amount) {
    return undefined;
  }

  return {
    ...stars,
    balance: stars.balance - amount,
    ledger: [makeLocalStarsLedgerEntry(kind, -amount, title, date), ...stars.ledger]
  };
}

export type LocalStarsProceeds = {
  /** Everything earned ever: top-ups, quest earnings and gift conversions. */
  lifetime: number,
  /** The current balance. */
  total: number,
  /**
   * What can be withdrawn: the whole balance. There is no maturity — the
   * desktop's 21-day rule was removed, so everything is available at once.
   */
  available: number,
  /** Everything withdrawn ever. */
  withdrawn: number
};

/** The Statistics panel's figures, from the ledger and the balance. */
export function computeLocalStarsProceeds(state: LocalProfileState): LocalStarsProceeds {
  let lifetime = 0;
  let withdrawn = 0;
  for(const entry of state.stars.ledger) {
    if(entry.kind === 'topup' || entry.kind === 'earn' || entry.kind === 'convert') {
      lifetime += entry.amount;
    } else if(entry.kind === 'withdraw') {
      withdrawn += -entry.amount;
    }
  }

  return {lifetime, total: state.stars.balance, available: state.stars.balance, withdrawn};
}

export type LocalStarsEarningDay = {
  /** The local calendar day, unix seconds at its start. */
  day: number,
  /** Stars earned that day (quests + gift conversions). */
  amount: number
};

/**
 * Earnings over time for the Statistics chart: quest earnings and gift
 * conversions grouped by local calendar day, from the first earning day
 * through today, with empty days filled in as zero. No earnings at all
 * means an empty chart.
 */
export function localStarsEarningsByDay(state: LocalProfileState, now = Math.floor(Date.now() / 1000)): LocalStarsEarningDay[] {
  const byDay = new Map<number, number>();
  for(const entry of state.stars.ledger) {
    if(entry.kind !== 'earn' && entry.kind !== 'convert') {
      continue;
    }

    const day = getLocalDayStart(entry.date);
    byDay.set(day, (byDay.get(day) || 0) + entry.amount);
  }

  if(!byDay.size) {
    return [];
  }

  const firstDay = Math.min(...byDay.keys());
  const lastDay = getLocalDayStart(now);
  const days: LocalStarsEarningDay[] = [];
  for(let day = firstDay; day <= lastDay; day += 86400) {
    days.push({day, amount: byDay.get(day) || 0});
  }

  return days;
}

/** Whether the local gift inventory is full (#11): a new gift is refused then. */
export function isLocalGiftInventoryFull(state: LocalProfileState): boolean {
  return state.gifts.items.length >= LOCAL_GIFT_INVENTORY_CAP;
}
