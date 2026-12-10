/**
 * IntelGram Phase 1 — local profile: the override fields.
 *
 * Extends the Phase 0 overlay with the per-field switches, UID / anonymous
 * number, extra usernames, badge overrides, showcase channel and clone state
 * the local-profile editors need. Everything here is still local-only:
 * nothing is sent to Telegram, and no value is read from the server.
 *
 * Enable switches: a value applies only while its flag is not `false`.
 * An `undefined` flag with a value present means enabled — that is how
 * Phase 0 data reads, and how the UI writes a field it never switched off.
 * Turning a switch off keeps the stored value, so turning it back on
 * restores it; "clear" deletes the value itself.
 */
import type {PeerColor} from '@layer';

/** The primary badge a manual badge override shows. `hide` shows none. */
export type LocalBadgeOverride = 'hide' | 'premium' | 'verified' | 'scam' | 'fake' | 'direct';

export type LocalProfileOverride = {
  firstName?: string,
  lastName?: string,
  bio?: string,
  username?: string,
  /** Up to 20 extra usernames (#41). The primary username stays `username`. */
  usernames?: string[],
  /** Local UID override, display-only (#40). Never the account's real id. */
  uid?: number,
  /** Anonymous number / visible phone display override (#42). */
  phoneOverride?: string,
  /**
   * A `data:` URL of the local avatar photo, as a picker will store it in Phase 1.
   * A `blob:`/`http(s):` URL is runtime-only and must never be persisted.
   */
  photoDataUrl?: string,
  /**
   * The cloned peer has no photo: show no photo at all (initials), instead of
   * falling back to the account's real server photo (#45).
   */
  photoHidden?: boolean,
  /**
   * Until when (unix seconds) this peer shows the Premium badge — gift Premium,
   * badge only. It never grants Premium features.
   */
  giftedPremiumUntil?: number,
  /** Per-field enable switches: a value applies only while its flag is not `false`. */
  nameEnabled?: boolean,
  bioEnabled?: boolean,
  usernameEnabled?: boolean,
  photoEnabled?: boolean,
  uidEnabled?: boolean,
  phoneEnabled?: boolean,
  /** The cloned peer's profile colour (#45): avatar + name colour. */
  profileColor?: PeerColor,
  /** #49: `automatic` follows the real Telegram badge state; `manual` uses `badge` below. */
  badgeMode?: 'automatic' | 'manual',
  /** The primary badge in manual mode. `undefined` in manual mode hides it. */
  badge?: LocalBadgeOverride,
  /** Extra verified check in manual mode, beside the primary badge. */
  showVerified?: boolean,
  /** Custom-emoji document id for the emoji status (#49), rendered through the native custom-emoji renderer. */
  emojiStatusDocId?: DocId,
  /** Custom-emoji document id for the organization-verification symbol (#49). */
  orgVerifyDocId?: DocId,
  /** The cloned peer's personal channel (#45). */
  personalChannelId?: ChatId,
  /** Local showcase channel (#50): the `@channel` username, resolved read-only. */
  showcaseChannelUsername?: string,
  /** The cloned peer's featured collectible slug (#45; rendered by Phase 3). */
  featuredCollectibleSlug?: string,
  /**
   * Stars gifted to this peer, locally (Phase 2; rendered by Phase 3): the
   * total gifted and the last gift's date, unix seconds.
   */
  giftedStars?: {
    total: number,
    lastDate: number
  }
};

export type LocalStarsLedgerEntry = {
  id: string,
  date: number, // unix seconds
  kind: 'topup' | 'gift_sent' | 'gift_received' | 'earn' | 'withdraw' | 'convert' | 'spend',
  amount: number, // signed Stars: positive in, negative out
  title: string
};

export type LocalGiftItem = {
  id: string, // local id; Phase 2 picks the scheme
  slug: string, // the gift's slug in Telegram's catalog
  title: string,
  starsPrice: number,
  date: number, // unix seconds
  collectible?: {
    model: string,
    pattern: string,
    backdrop: string,
    num: number
  },
  hidden?: boolean,
  pinned?: boolean,
  collectionId?: string
};

export type LocalGiftCollection = {
  id: string,
  title: string,
  giftIds: string[]
};

export type LocalBusinessState = {
  greeting?: string,
  away?: string,
  quickReplies?: Array<{
    id: string,
    shortcut: string,
    message: string
  }>
};

/**
 * The account's whole local profile. It lives in the per-account `State`
 * (`State.localProfile`, IndexedDB `tweb-account-N`), never in the shared
 * `StateSettings`, so nothing of one account leaks into another.
 */
export type LocalProfileState = {
  /** The account this is kept for. The store, not the data, guarantees it matches the shown account. */
  userId?: UserId,
  /**
   * Disguise: the IntelGram side is hidden while this is not `true` — the
   * app opens looking like plain Telegram, and a triple-tap reveals it.
   * Per account, like everything else in this state.
   */
  disguiseRevealed?: boolean,
  /** The account's own local profile clone. */
  self: LocalProfileOverride,
  /** Per-peer records, keyed by peer id: friends' badge-only Premium, gifted rendering. */
  peers: {[peerId: PeerId]: LocalProfileOverride},
  /**
   * An active profile clone (#45): whose profile is cloned, and my own local
   * fields before the clone, so Stop cloning restores them.
   */
  cloning?: {
    sourceId: UserId,
    previousSelf: LocalProfileOverride
  },
  stars: {
    balance: number,
    ledger: LocalStarsLedgerEntry[],
    /** Last claim of each Earn quest, unix seconds (Phase 2; once a day each). */
    quests?: {[questId: string]: number},
    /** The demo card's saved holder name (Phase 2). */
    savedCard?: {holderName?: string}
  },
  gifts: {
    items: LocalGiftItem[],
    collections: LocalGiftCollection[]
  },
  premium: {
    untilDate?: number, // unix seconds; local Premium is active while this is in the future
    plan?: 'monthly' | 'annual'
  },
  business: LocalBusinessState
};

export const LOCAL_PROFILE_INIT: LocalProfileState = {
  userId: undefined,
  disguiseRevealed: undefined,
  self: {},
  peers: {},
  cloning: undefined,
  stars: {
    balance: 0,
    ledger: []
  },
  gifts: {
    items: [],
    collections: []
  },
  premium: {},
  business: {}
};

/** A value applies while its enable flag is not `false`; an absent flag means on. */
export function localFieldApplies(value: unknown, enabledFlag?: boolean): boolean {
  return value !== undefined && enabledFlag !== false;
}

/** The local name that applies, honouring the name switch — `undefined` when none. */
export function getEffectiveLocalName(override?: LocalProfileOverride): {firstName?: string, lastName?: string} | undefined {
  if(!override || override.nameEnabled === false) {
    return undefined;
  }

  const {firstName, lastName} = override;
  return firstName !== undefined || lastName !== undefined ? {firstName, lastName} : undefined;
}

/** Whether an override actually changes anything: an empty record is no override. */
export function hasLocalProfileOverride(override?: LocalProfileOverride): boolean {
  return !!override && (
    override.firstName !== undefined ||
    override.lastName !== undefined ||
    override.bio !== undefined ||
    override.username !== undefined ||
    (override.usernames !== undefined && override.usernames.length > 0) ||
    override.uid !== undefined ||
    override.phoneOverride !== undefined ||
    override.photoDataUrl !== undefined ||
    override.photoHidden === true ||
    override.giftedPremiumUntil !== undefined ||
    override.profileColor !== undefined ||
    override.badgeMode !== undefined ||
    override.badge !== undefined ||
    override.showVerified !== undefined ||
    override.emojiStatusDocId !== undefined ||
    override.orgVerifyDocId !== undefined ||
    override.personalChannelId !== undefined ||
    override.showcaseChannelUsername !== undefined ||
    override.featuredCollectibleSlug !== undefined
  );
}

/** Whether the account's IntelGram side is revealed: hidden unless explicitly revealed. */
export function isDisguiseRevealed(state: LocalProfileState | undefined): boolean {
  return state?.disguiseRevealed === true;
}

/**
 * The override that applies to `peerId`: the account's own clone for itself,
 * the per-peer record for anyone else. `undefined` when nothing is overridden —
 * and always `undefined` while the disguise is on, so every render chokepoint
 * that reads through here shows the real Telegram profile.
 */
export function getLocalProfileOverride(
  state: LocalProfileState | undefined,
  peerId: PeerId,
  myId: PeerId
): LocalProfileOverride | undefined {
  if(!state || !peerId || !isDisguiseRevealed(state)) {
    return undefined;
  }

  const override = peerId === myId ? state.self : state.peers[peerId];
  return hasLocalProfileOverride(override) ? override : undefined;
}

/** Whether the account is currently cloning another profile (#45). */
export function isCloning(state: LocalProfileState | undefined): boolean {
  return isDisguiseRevealed(state) && !!state?.cloning;
}

/** Whether the account's local Premium is active right now. */
export function isLocalPremiumActive(state: LocalProfileState | undefined, now = Date.now() / 1000): boolean {
  return isDisguiseRevealed(state) && !!state?.premium?.untilDate && state.premium.untilDate > now;
}

/** Whether a peer shows the Premium badge from a gifted (badge-only) Premium. */
export function isPeerGiftedPremiumActive(
  state: LocalProfileState | undefined,
  peerId: PeerId,
  myId: PeerId,
  now = Date.now() / 1000
): boolean {
  const override = getLocalProfileOverride(state, peerId, myId);
  return !!override?.giftedPremiumUntil && override.giftedPremiumUntil > now;
}
