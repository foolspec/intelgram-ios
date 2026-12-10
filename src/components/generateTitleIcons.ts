import {attachClickEvent} from '@helpers/dom/clickEvent';
import {Chat, User} from '@layer';
import {i18n} from '@lib/langPack';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import generateFakeIcon from '@components/generateFakeIcon';
import generatePremiumIcon from '@components/generatePremiumIcon';
import generateVerifiedIcon from '@components/generateVerifiedIcon';
import {wrapAdaptiveCustomEmoji} from '@components/wrappers/customEmojiSimple';
import wrapEmojiStatus from '@components/wrappers/emojiStatus';
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {bindManagersToSession} from '@lib/accounts/bindManagersToAccount';
import {getLocalProfileSnapshot} from '@stores/localProfile';
import {getLocalProfileOverride, isLocalPremiumActive, isPeerGiftedPremiumActive} from '@lib/intelgram/localProfile';

export default async function generateTitleIcons({
  peerId,
  noVerifiedIcon,
  noBotVerifiedIcon,
  noFakeIcon,
  noPremiumIcon,
  noDirectMessagesBadge,
  peer,
  wrapOptions,
  clickableEmojiStatus = false
}: {
  peerId: PeerId,
  wrapOptions: WrapSomethingOptions,
  noVerifiedIcon?: boolean,
  noBotVerifiedIcon?: boolean,
  noFakeIcon?: boolean,
  noPremiumIcon?: boolean,
  noDirectMessagesBadge?: boolean,
  clickableEmojiStatus?: boolean,
  peer?: Chat | User
}): Promise<{elements: HTMLElement[]; botVerification?: HTMLElement;}> {
  peer ??= apiManagerProxy.getPeer(peerId);
  const elements: HTMLElement[] = [];
  // * whether a Premium-ish badge is already on: a local Premium adds the star only when none is
  let premiumIconAdded = false;
  if(!peer) {
    return {elements};
  }

  // * IntelGram Phase 1: a manual badge override (#49) decides every badge
  // * itself — the server's FAKE/SCAM, emoji status, Premium, verified and
  // * bot-verification branches below are all gated on it. Automatic mode
  // * keeps the server badges (plus the Phase 0 local Premium add).
  const localOverride = getLocalProfileOverride(getLocalProfileSnapshot(), peerId, rootScope.myId);
  const manualBadge = localOverride?.badgeMode === 'manual';

  if(!noFakeIcon) {
    if(manualBadge) {
      if(localOverride.badge === 'scam' || localOverride.badge === 'fake') {
        elements.push(generateFakeIcon(localOverride.badge === 'scam'));
      }
    } else if((peer as Chat.channel).pFlags.fake || (peer as User.user).pFlags.scam) {
      elements.push(generateFakeIcon((peer as User.user).pFlags.scam));
    }
  }

  if(!noPremiumIcon && wrapOptions?.middleware) {
    const emojiStatus = (peer as User.user | Chat.channel).emoji_status;
    const isPremiumFeaturesHidden = await apiManagerProxy.isPremiumFeaturesHidden();
    if(!manualBadge && emojiStatus && 'document_id' in emojiStatus && !isPremiumFeaturesHidden) {
      const {middleware} = wrapOptions;
      const container = await wrapEmojiStatus({
        emojiStatus,
        wrapOptions
      });

      if(clickableEmojiStatus) {
        container.classList.add('clickable');
        let busy = false;
        const detach = attachClickEvent(container, async(e) => {
          e.stopPropagation();
          if(peerId === rootScope.myId) {
            hotReloadGuard.openEmojiStatusPicker({
              managers: bindManagersToSession(rootScope.managers),
              anchorElement: container
            });
          } else if(emojiStatus._ === 'emojiStatusCollectible') {
            if(busy) return;
            busy = true;
            const gift = await rootScope.managers.appGiftsManager.getGiftBySlug(emojiStatus.slug);
            hotReloadGuard.showStarGiftInfoPopup({gift});
            busy = false;
          } else {
            hotReloadGuard.showPremiumPopup({
              peerId,
              emojiStatusId: emojiStatus.document_id
            });
          }
        });

        middleware.onDestroy(detach);
      }

      if(!middleware()) return {elements};
      elements.push(container);
      premiumIconAdded = true;
    } else if(!manualBadge && (peer as User.user).pFlags.premium && !isPremiumFeaturesHidden) {
      const premiumIcon = generatePremiumIcon();

      if(clickableEmojiStatus) {
        premiumIcon.classList.add('clickable');
        const detach = attachClickEvent(premiumIcon, (e) => {
          e.stopPropagation();
          hotReloadGuard.showPremiumPopup({
            peerId
          });
        });

        wrapOptions.middleware.onDestroy(detach);
      }

      elements.push(premiumIcon);
      premiumIconAdded = true;
    }

    // * manual badge override: a custom-emoji status takes the Premium slot
    // * (as the server's emoji status does), else the chosen primary badge.
    if(manualBadge && !premiumIconAdded) {
      if(localOverride.emojiStatusDocId) {
        const {middleware} = wrapOptions;
        const container = await wrapEmojiStatus({
          emojiStatus: {_: 'emojiStatus', document_id: localOverride.emojiStatusDocId},
          wrapOptions
        });

        if(!middleware()) return {elements};
        elements.push(container);
        premiumIconAdded = true;
      } else if(localOverride.badge === 'premium') {
        elements.push(generatePremiumIcon());
        premiumIconAdded = true;
      }
    }
  }

  // * IntelGram Phase 0: a local Premium (or a Premium badge gifted to this
  // * peer) shows the star even when the server says otherwise. It is a badge
  // * only — it grants no Premium features. Automatic mode only — manual mode
  // * decides the star itself above.
  if(!manualBadge && !noPremiumIcon && !premiumIconAdded) {
    const localProfile = getLocalProfileSnapshot();
    const localPremium = peerId === rootScope.myId ?
      isLocalPremiumActive(localProfile) :
      isPeerGiftedPremiumActive(localProfile, peerId, rootScope.myId);
    if(localPremium) {
      elements.push(generatePremiumIcon());
    }
  }

  if(!noVerifiedIcon) {
    if(manualBadge) {
      // * the verified check: the toggle, or the chosen primary badge itself
      if(localOverride.showVerified || localOverride.badge === 'verified') {
        elements.push(generateVerifiedIcon());
      }
    } else if((peer as Chat.channel).pFlags.verified) {
      elements.push(generateVerifiedIcon());
    }
  }

  // * the DIRECT badge: the monoforum DM badge on a channel, or the chosen
  // * primary badge on a user in manual mode.
  if(!noDirectMessagesBadge) {
    if(manualBadge ? localOverride.badge === 'direct' : peer?._ === 'channel' && peer.pFlags?.monoforum) {
      const span = document.createElement('span');
      span.append(i18n('ChannelDirectMessages.Badge'));
      span.classList.add('peer-title-direct-badge');
      elements.push(span);
    }
  }

  let botVerification: HTMLElement;
  if(!noBotVerifiedIcon) {
    // * manual mode: the chosen organization-verification symbol, or none —
    // * the server's icon is not shown.
    const orgVerifyDocId = manualBadge ? localOverride.orgVerifyDocId : (peer as User.user | Chat.channel).bot_verification_icon;
    if(orgVerifyDocId) {
      const {container} = wrapAdaptiveCustomEmoji({
        docId: orgVerifyDocId,
        size: 24,
        // * a text-colour icon is of the accent colour, as the verified badge next to it; white on an accent background
        wrapOptions: {...wrapOptions, textColor: wrapOptions?.textColor === 'white' ? 'white' : 'primary-color'}
      });
      botVerification = container;
      container.classList.add('peer-title-bot-verification');
    }
  }

  return {elements, botVerification};
}
