/**
 * IntelGram Phase 0 — the local profile.
 *
 * The per-account, on-device overlay every later phase builds on: the account's own
 * profile clone (name, bio, username, photo), its local Stars balance + ledger, its
 * local gifts + collections, its local Premium state, and the per-peer records friends
 * need (a Premium badge gifted to a friend, a gift rendered on their profile).
 *
 * Everything here is local-only: nothing is sent to Telegram, and no value is read
 * from the server. The shape is deliberately minimal but complete enough for the
 * later phases — a field whose shape is still open says so.
 */

export type LocalProfileOverride = {
  firstName?: string,
  lastName?: string,
  bio?: string,
  username?: string,
  /**
   * A `data:` URL of the local avatar photo, as a picker will store it in Phase 1.
   * A `blob:`/`http(s):` URL is runtime-only and must never be persisted.
   */
  photoDataUrl?: string,
  /**
   * Until when (unix seconds) this peer shows the Premium badge — gift Premium,
   * badge only. It never grants Premium features.
   */
  giftedPremiumUntil?: number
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
  /** The account's own local profile clone. */
  self: LocalProfileOverride,
  /** Per-peer records, keyed by peer id: friends' badge-only Premium, gifted rendering. */
  peers: {[peerId: PeerId]: LocalProfileOverride},
  stars: {
    balance: number,
    ledger: LocalStarsLedgerEntry[]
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
  self: {},
  peers: {},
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

/** Whether an override actually changes anything: an empty record is no override. */
export function hasLocalProfileOverride(override?: LocalProfileOverride): boolean {
  return !!override && (
    override.firstName !== undefined ||
    override.lastName !== undefined ||
    override.bio !== undefined ||
    override.username !== undefined ||
    override.photoDataUrl !== undefined ||
    override.giftedPremiumUntil !== undefined
  );
}

/**
 * The override that applies to `peerId`: the account's own clone for itself,
 * the per-peer record for anyone else. `undefined` when nothing is overridden.
 */
export function getLocalProfileOverride(
  state: LocalProfileState | undefined,
  peerId: PeerId,
  myId: PeerId
): LocalProfileOverride | undefined {
  if(!state || !peerId) {
    return undefined;
  }

  const override = peerId === myId ? state.self : state.peers[peerId];
  return hasLocalProfileOverride(override) ? override : undefined;
}

/** Whether the account's local Premium is active right now. */
export function isLocalPremiumActive(state: LocalProfileState | undefined, now = Date.now() / 1000): boolean {
  return !!state?.premium?.untilDate && state.premium.untilDate > now;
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
