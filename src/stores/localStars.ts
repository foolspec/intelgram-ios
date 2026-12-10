/**
 * IntelGram Phase 2 — the local Stars store writers.
 *
 * Every Stars flow writes here, into the per-account local profile
 * (`State.localProfile`): top-ups, gifts, quest claims, withdrawals and gift
 * conversions. Nothing here calls a manager or MTProto — the balance and the
 * ledger are local data, and `useStars` reads them as the source of truth.
 */
import type {StarsTopupOption} from '@layer';
import I18n from '@lib/langPack';
import {getLocalProfileSnapshot, updateLocalProfile} from '@stores/localProfile';
import {
  LOCAL_STARS_QUESTS,
  creditLocalStars,
  debitLocalStars,
  isLocalStarsQuestClaimed,
  localGiftConvertValue,
  type LocalStarsQuestId
} from '@lib/intelgram/localStars';

/** Credits a top-up to the local balance, from the demo Amex card. */
export async function topUpLocalStars(option: StarsTopupOption, holderName?: string): Promise<void> {
  const current = getLocalProfileSnapshot();
  const stars = creditLocalStars(
    current.stars,
    +option.stars,
    'topup',
    I18n.format('IntelGram.Stars.History.TopUp', true, [+option.stars])
  );

  await updateLocalProfile({
    stars: {
      ...stars,
      savedCard: holderName !== undefined ? {holderName} : current.stars.savedCard
    }
  });
}

/**
 * Gifts Stars to a peer, from the local balance. Returns `false` when the
 * balance does not cover it — the checkout offers a top-up then. The gift is
 * recorded on the peer's local record, so the friend's profile renders it
 * (Phase 3), and in the ledger as a `gift_sent` entry.
 */
export async function giftLocalStars(peerId: PeerId, stars: number, peerTitle: string): Promise<boolean> {
  const current = getLocalProfileSnapshot();
  const next = debitLocalStars(
    current.stars,
    stars,
    'gift_sent',
    I18n.format('IntelGram.Stars.History.GiftSent', true, [peerTitle])
  );
  if(!next) {
    return false;
  }

  const previous = current.peers[peerId]?.giftedStars;
  await updateLocalProfile({
    stars: next,
    peers: {
      ...current.peers,
      [peerId]: {
        ...current.peers[peerId],
        giftedStars: {
          total: (previous?.total || 0) + stars,
          lastDate: Math.floor(Date.now() / 1000)
        }
      }
    }
  }, [peerId]);

  return true;
}

/**
 * Claims an Earn quest: once a day each, the Stars land at once — no task is
 * actually performed. Returns `false` when it was already claimed today.
 */
export async function claimLocalStarsQuest(questId: LocalStarsQuestId): Promise<boolean> {
  const current = getLocalProfileSnapshot();
  if(isLocalStarsQuestClaimed(current, questId)) {
    return false;
  }

  const quest = LOCAL_STARS_QUESTS.find((quest) => quest.id === questId);
  if(!quest) {
    return false;
  }

  const now = Math.floor(Date.now() / 1000);
  const stars = creditLocalStars(
    current.stars,
    quest.amount,
    'earn',
    I18n.format('IntelGram.Stars.History.Earned', true, [quest.amount])
  );

  await updateLocalProfile({
    stars: {
      ...stars,
      quests: {...current.stars.quests, [questId]: now}
    }
  });

  return true;
}

/** Withdraws Stars from the local balance. Returns `false` when it does not cover the amount. */
export async function withdrawLocalStars(amount: number): Promise<boolean> {
  const current = getLocalProfileSnapshot();
  const next = debitLocalStars(
    current.stars,
    amount,
    'withdraw',
    I18n.format('IntelGram.Stars.History.Withdrawn', true, [amount])
  );
  if(!next) {
    return false;
  }

  await updateLocalProfile({stars: next});
  return true;
}

/**
 * Converts a local gift into Stars at 85% of its price, rounded to the
 * nearest Star. Upgraded (unique) gifts cannot be converted, and neither can
 * a gift that is not in the local inventory. Returns the Stars credited, or
 * `false` when the gift cannot be converted.
 */
export async function convertLocalGiftToStars(giftId: string): Promise<number | false> {
  const current = getLocalProfileSnapshot();
  const gift = current.gifts.items.find((item) => item.id === giftId);
  if(!gift || gift.collectible) {
    return false;
  }

  const value = localGiftConvertValue(gift.starsPrice);
  const stars = creditLocalStars(
    current.stars,
    value,
    'convert',
    I18n.format('IntelGram.Stars.History.Converted', true, [value])
  );

  await updateLocalProfile({
    stars,
    gifts: {
      ...current.gifts,
      items: current.gifts.items.filter((item) => item.id !== giftId)
    }
  });

  return value;
}

/** The saved cardholder name of the demo Amex card, if one was typed in. */
export function getLocalStarsCardHolderName(): string | undefined {
  return getLocalProfileSnapshot().stars.savedCard?.holderName;
}
