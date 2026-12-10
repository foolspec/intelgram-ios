/**
 * IntelGram Disguise — the IntelGram side is hidden by default, so the app
 * opens looking like plain Telegram. A triple-tap (touch) or triple-click
 * (mouse) anywhere reveals it; the same gesture hides it again.
 *
 * The state is one flag on the account's local profile, per account like
 * everything else IntelGram keeps — it rides the existing `State` machinery,
 * so it switches with the account, mirrors across tabs and never leaks into
 * another account. Nothing here touches the server.
 */
import {isDisguiseRevealed as isRevealed} from '@lib/intelgram/localProfile';
import rootScope from '@lib/rootScope';
import {getLocalProfileSnapshot, updateLocalProfile, useLocalProfile} from '@stores/localProfile';

/** The shown account's IntelGram side, for a component to read (reactively, inside a tracking scope). */
export function useDisguiseRevealed(): boolean {
  return isRevealed(useLocalProfile());
}

/** A plain read of the current disguise, for code with no reactive scope. */
export function getDisguiseRevealed(): boolean {
  return isRevealed(getLocalProfileSnapshot());
}

/** Reveals or hides the IntelGram side of the shown account. */
export async function setDisguiseRevealed(revealed: boolean): Promise<void> {
  return updateLocalProfile({disguiseRevealed: revealed});
}

/** Flips the disguise of the shown account. Silent while signed out: there is no account to flip. */
export function toggleDisguise(): void {
  if(!rootScope.myId) {
    return;
  }

  void setDisguiseRevealed(!getDisguiseRevealed());
}

// * three quick taps inside this window, in one place, flip the disguise;
// * a tap is a press and release that barely moved and did not linger
const TRIPLE_TAP_WINDOW_MS = 600;
const TRIPLE_TAP_MAX_MOVE_PX = 12;
const TRIPLE_TAP_MAX_DURATION_MS = 600;

let tripleTapAttached = false;

/**
 * Installs the triple-tap / triple-click gesture that flips the disguise.
 * One `pointerup` per tap whatever the pointer — a touch tap and a mouse
 * click alike — so a tap is never counted twice, and a scroll or a drag
 * (the pointer moved, or lingered) is never a tap. Taps in a text field
 * stay text fields. Call once, at boot.
 */
export function attachDisguiseTripleTap(): void {
  if(tripleTapAttached) {
    return;
  }

  tripleTapAttached = true;

  let downX = 0;
  let downY = 0;
  let downTime = 0;
  let downPointerId: number | undefined;
  const taps: number[] = [];

  const isEditable = (target: EventTarget | null): boolean => {
    return !!(target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable]');
  };

  window.addEventListener('pointerdown', (e) => {
    if(e.isPrimary === false) {
      return;
    }

    downPointerId = e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
    downTime = Date.now();
  });

  window.addEventListener('pointerup', (e) => {
    if(e.pointerId !== downPointerId || !rootScope.myId || isEditable(e.target)) {
      return;
    }

    const moved = Math.max(Math.abs(e.clientX - downX), Math.abs(e.clientY - downY));
    if(moved > TRIPLE_TAP_MAX_MOVE_PX || Date.now() - downTime > TRIPLE_TAP_MAX_DURATION_MS) {
      return;
    }

    const now = Date.now();
    while(taps.length && now - taps[0] > TRIPLE_TAP_WINDOW_MS) {
      taps.shift();
    }

    taps.push(now);
    if(taps.length >= 3) {
      taps.length = 0;
      toggleDisguise();
    }
  });
}
