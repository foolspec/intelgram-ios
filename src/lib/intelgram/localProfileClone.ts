/**
 * IntelGram Phase 1 — profile cloning by UID (#45).
 *
 * A clone is a local copy of a profile the account can already see: name,
 * UID, usernames, visible phone, bio, photo, profile colour, badges, emoji
 * status, organization verification and personal channel. It is built only
 * from the already-known peer record (the `User` + cached `UserFull` the
 * profile screen already holds) — never a fetch, never a hidden profile.
 * If the source lacks an element, the clone carries none of it: no fallback
 * to the account's own real profile.
 */
import type {Chat, User, UserFull} from '@layer';
import getPeerPhoto from '@appManagers/utils/peers/getPeerPhoto';
import type {AppManagers} from '@lib/managers';
import type {LocalProfileOverride} from '@lib/intelgram/localProfile';
import {blobUrlToAvatarDataUrl} from '@lib/intelgram/localPhoto';

const MAX_USERNAMES = 20;

/** The peer's active usernames, primary first — the same read `getPeerTitleText` uses. */
function getActiveUsernames(user: User.user): string[] {
  const usernames = user.usernames;
  if(usernames) {
    return usernames
    .filter((username) => username.pFlags.active)
    .map((username) => username.username);
  }

  return user.username ? [user.username] : [];
}

/**
 * Build the clone record from the already-known peer record. The photo is
 * not part of this (it needs an async blob → data URL conversion); see
 * `cloneProfilePhoto`. A source element that is missing stays missing.
 */
export function buildCloneOverride(user: User.user, full?: UserFull.userFull): LocalProfileOverride {
  const activeUsernames = getActiveUsernames(user);
  const override: LocalProfileOverride = {
    nameEnabled: true,
    bioEnabled: true,
    usernameEnabled: true,
    photoEnabled: true,
    uidEnabled: true,
    phoneEnabled: true
  };

  if(user.first_name) {
    override.firstName = user.first_name;
  }

  if(user.last_name) {
    override.lastName = user.last_name;
  }

  if(activeUsernames[0]) {
    override.username = activeUsernames[0];
  }

  if(activeUsernames.length > 1) {
    override.usernames = activeUsernames.slice(1, MAX_USERNAMES + 1);
  }

  override.uid = Number(user.id);
  if(user.phone) {
    override.phoneOverride = user.phone;
  }

  if(user.color) {
    override.profileColor = user.color;
  }

  if(full?.about) {
    override.bio = full.about;
  }

  if(full?.personal_channel_id) {
    override.personalChannelId = full.personal_channel_id.toChatId();
  }

  // * badges: manual mode, derived from the source's visible state, in the
  // * order the client renders them — emoji status replaces the Premium star,
  // * the verified check stands beside the primary badge.
  override.badgeMode = 'manual';
  const emojiStatus = (user as User.user).emoji_status;
  if(emojiStatus && 'document_id' in emojiStatus) {
    override.emojiStatusDocId = emojiStatus.document_id;
  }

  if((user as User.user).pFlags.scam) {
    override.badge = 'scam';
  } else if((user as User.user).pFlags.fake) {
    override.badge = 'fake';
  } else if((user as User.user).pFlags.premium) {
    override.badge = 'premium';
  } else {
    override.badge = 'hide';
  }

  override.showVerified = !!(user as User.user).pFlags.verified;

  const botVerificationIcon = (user as User.user | Chat.channel).bot_verification_icon;
  if(botVerificationIcon) {
    override.orgVerifyDocId = botVerificationIcon;
  }

  return override;
}

/**
 * The source's photo as a `data:` URL for the store, from the avatar the
 * client already shows. `undefined` when the source has no photo — the
 * caller then sets `photoHidden` so the clone shows no photo at all.
 */
export async function cloneProfilePhoto(
  managers: AppManagers,
  peerId: PeerId,
  peer: User.user
): Promise<string | undefined> {
  const photo = getPeerPhoto(peer);
  if(!photo) {
    return undefined;
  }

  const url = await managers.appAvatarsManager.loadAvatar(peerId, photo, 'photo_big');
  if(typeof url !== 'string' || !url) {
    return undefined;
  }

  try {
    return await blobUrlToAvatarDataUrl(url);
  } catch{
    return undefined;
  }
}
