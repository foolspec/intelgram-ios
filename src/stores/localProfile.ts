/**
 * IntelGram Phase 0 — the tab-side local profile store.
 *
 * A thin typed layer over the worker's per-account state, not a signal of its
 * own: the profile lives in `State.localProfile` (the tab's `appState` store),
 * so there is nothing to keep in sync and nothing a hot update can duplicate.
 * Reads here are of the shown account, always — the worker's state is loaded
 * at start, replaced on an account switch and mirrored from another tab's
 * write, all into `appState`.
 *
 * `useLocalProfile` reads `appState.localProfile` directly, so a component
 * that reads it inside a reactive scope re-renders when it changes, the way
 * any other `appState` read does. Nothing writes to it yet — later phases do,
 * through `updateLocalProfile`.
 */
import {appState, setAppState, setAppStateSilent} from '@stores/appState';
import rootScope from '@lib/rootScope';
import {hotListen} from '@helpers/hotModule';
import {
  LOCAL_PROFILE_INIT,
  getLocalProfileOverride,
  type LocalProfileOverride,
  type LocalProfileState
} from '@lib/intelgram/localProfile';
import '@lib/intelgram/stringOverrides'; // the override layer loads with the store: it re-applies after a language change

// * the account changed: drop this one's profile at once, then take the new
// * one's from the worker, in case its mirror has not landed yet. Tab-local
// * only — persisting the reset would clobber the new account's stored profile.
hotListen(import.meta.hot, rootScope, 'account_switched', () => {
  setAppStateSilent('localProfile', LOCAL_PROFILE_INIT);
  rootScope.managers.appStateManager.getState().then((state) => {
    if(state.localProfile) {
      setAppStateSilent('localProfile', state.localProfile);
    }
  }).catch(() => {});
});

/** The shown account's local profile, for a component to read (reactively, inside a tracking scope). */
export function useLocalProfile(): LocalProfileState {
  return appState.localProfile ?? LOCAL_PROFILE_INIT;
}

export default useLocalProfile;

/** A plain read of the current profile, for code with no reactive scope (title/avatar/badge hooks). */
export function getLocalProfileSnapshot(): LocalProfileState {
  return appState.localProfile ?? LOCAL_PROFILE_INIT;
}

/** The override that applies to `peerId`, if any — the account's own clone for itself, else its per-peer record. */
export function getLocalOverrideFor(peerId: PeerId): LocalProfileOverride | undefined {
  return getLocalProfileOverride(getLocalProfileSnapshot(), peerId, rootScope.myId);
}

/**
 * Writes a new local profile: the tab's store first, so the UI follows at once, then
 * the worker's state (which persists it to the account's IndexedDB and mirrors it
 * to the other tabs). `peerIds` are the peers whose rendering may have changed;
 * the account itself when omitted.
 */
export async function updateLocalProfile(
  patch: Partial<LocalProfileState>,
  peerIds?: PeerId[]
): Promise<void> {
  const current = getLocalProfileSnapshot();
  const next: LocalProfileState = {
    ...current,
    ...patch,
    self: {...current.self, ...(patch.self || {})},
    peers: {...current.peers, ...(patch.peers || {})},
    stars: {...current.stars, ...(patch.stars || {})},
    gifts: {...current.gifts, ...(patch.gifts || {})},
    premium: {...current.premium, ...(patch.premium || {})},
    business: {...current.business, ...(patch.business || {})}
  };

  await setAppState('localProfile', next);
  notifyLocalProfileChanged(peerIds ?? [rootScope.myId]);
}

/** Replaces one peer's record (or the account's own, for `rootScope.myId`). */
export async function setLocalPeerOverride(peerId: PeerId, patch: LocalProfileOverride): Promise<void> {
  const current = getLocalProfileSnapshot();
  if(peerId === rootScope.myId) {
    return updateLocalProfile({self: {...current.self, ...patch}}, [peerId]);
  }

  return updateLocalProfile({peers: {...current.peers, [peerId]: {...current.peers[peerId], ...patch}}}, [peerId]);
}

function notifyLocalProfileChanged(peerIds: PeerId[]) {
  rootScope.dispatchEvent('local_profile_changed', {peerIds});
  for(const peerId of peerIds) {
    // * the listeners already on these re-render the name, the avatar and the chat list
    rootScope.dispatchEvent('peer_title_edit', {peerId});
    rootScope.dispatchEvent('avatar_update', {peerId});
  }
}
