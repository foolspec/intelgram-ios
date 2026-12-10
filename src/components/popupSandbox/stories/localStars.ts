/*
 * The local Stars checkout and withdrawal (IntelGram Phase 2): the demo Amex
 * card top-up, the gift paid out of the local balance, and the withdrawal
 * screen. The checkout writes the local balance, so these stay on fixtures.
 *
 * Popup modules are imported inside `open()` — see the note in `confirmations.ts`.
 */

import {defineStories} from '../registry';
import {LOCAL_STARS_TOPUP_OPTIONS} from '@lib/intelgram/localStars';

defineStories('Local Stars', [
  {
    id: 'localStars/checkoutTopUp',
    fixtureOnly: true,
    title: 'Local checkout — top-up',
    open: async() => {
      const {default: showLocalStarsCheckout} = await import('@components/popups/localStarsCheckout');
      showLocalStarsCheckout({option: LOCAL_STARS_TOPUP_OPTIONS[2]});
    }
  },
  {
    id: 'localStars/checkoutGift',
    fixtureOnly: true,
    title: 'Local checkout — gift Stars',
    open: async(ctx) => {
      const {default: showLocalStarsCheckout} = await import('@components/popups/localStarsCheckout');
      showLocalStarsCheckout({option: LOCAL_STARS_TOPUP_OPTIONS[2], giftPeerId: ctx.peer('private')});
    }
  },
  {
    id: 'localStars/withdrawal',
    fixtureOnly: true,
    title: 'Local Stars withdrawal',
    open: async() => {
      const {default: showLocalStarsWithdrawal} = await import('@components/popups/localStarsWithdrawal');
      showLocalStarsWithdrawal();
    }
  }
]);

// The sandbox reloads on an edit anyway (watchForEdits). Accepting here keeps an edit of a popup this story imports
// from climbing through the story to the app's root once the sandbox has been opened on the dev server.
if(import.meta.hot) import.meta.hot.accept();
