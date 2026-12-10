import {describe, expect, it} from 'vitest';
import {
  LOCAL_PROFILE_INIT,
  getLocalProfileOverride,
  isCloning,
  isDisguiseRevealed,
  isLocalPremiumActive,
  isPeerGiftedPremiumActive,
  type LocalProfileState
} from '@lib/intelgram/localProfile';

/** A profile with a local name, a clone, a live local Premium and a gifted peer. */
function profile(revealed?: boolean): LocalProfileState {
  const future = Math.floor(Date.now() / 1000) + 3600;
  return {
    ...LOCAL_PROFILE_INIT,
    disguiseRevealed: revealed,
    self: {firstName: 'Ghost'},
    peers: {2: {giftedPremiumUntil: future}},
    cloning: {sourceId: 2, previousSelf: {}},
    premium: {untilDate: future}
  };
}

const myId = 1;

describe('The disguise', () => {
  it('is on by default: nothing is revealed', () => {
    expect(isDisguiseRevealed(LOCAL_PROFILE_INIT)).toBe(false);
    expect(isDisguiseRevealed(undefined)).toBe(false);
    expect(isDisguiseRevealed(profile(false))).toBe(false);
  });

  it('is off only while explicitly revealed', () => {
    expect(isDisguiseRevealed(profile(true))).toBe(true);
  });

  it('hides every override while on', () => {
    expect(getLocalProfileOverride(profile(false), myId, myId)).toBe(undefined);
    expect(getLocalProfileOverride(profile(), myId, myId)).toBe(undefined);
  });

  it('shows the override while off', () => {
    expect(getLocalProfileOverride(profile(true), myId, myId)).toMatchObject({firstName: 'Ghost'});
  });

  it('hides the clone and the local Premium while on', () => {
    expect(isCloning(profile(false))).toBe(false);
    expect(isLocalPremiumActive(profile(false))).toBe(false);
    expect(isPeerGiftedPremiumActive(profile(false), 2, myId)).toBe(false);
  });

  it('shows the clone and the local Premium while off', () => {
    expect(isCloning(profile(true))).toBe(true);
    expect(isLocalPremiumActive(profile(true))).toBe(true);
    expect(isPeerGiftedPremiumActive(profile(true), 2, myId)).toBe(true);
  });
});
