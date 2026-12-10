/* @refresh reload */

import {createMemo, createSignal, JSX, onCleanup, Show} from 'solid-js';
import type {StarsTopupOption} from '@layer';
import {i18n} from '@lib/langPack';
import PopupElement, {createPopup} from '@components/popups/indexTsx';
import MediaHeader from '@components/mediaHeader';
import StarsHero, {createStarsParticles} from '@components/popups/starsHero';
import Section from '@components/section';
import Row from '@components/rowTsx';
import Button from '@components/buttonTsx';
import {InputFieldTsx} from '@components/inputFieldTsx';
import {StarsStackedStars, StarsBalance} from '@components/stars/starsAmount';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {createPaymentHandle, type PaymentFormEmitter} from '@components/popups/paymentHandle';
import type {PopupPaymentResult} from '@components/popups/payment';
import {getMiddleware} from '@helpers/middleware';
import {bindManagersToSession} from '@lib/accounts/bindManagersToAccount';
import rootScope from '@lib/rootScope';
import useStars from '@stores/stars';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
import {avatarNew} from '@components/avatarNew';
import {LOCAL_STARS_DEMO_CARD} from '@lib/intelgram/localStars';
import {giftLocalStars, topUpLocalStars, getLocalStarsCardHolderName} from '@stores/localStars';

export type LocalStarsCheckoutOptions = {
  /** The package being bought — the same 15-package list as a top-up or a gift. */
  option: StarsTopupOption,
  /** Gift mode when set: the Stars come out of the local balance, not the card. */
  giftPeerId?: PeerId
};

/**
 * IntelGram Phase 2 — the local checkout: what every Stars top-up and Stars
 * gift is routed to instead of Telegram's payment form. A top-up is paid
 * with the fixed demo AMEX card (never a real card, never charged) and lands
 * in the local balance at once; a gift is paid out of the local balance.
 * The handle ends `paid` on success, `cancelled` when the payer walks away.
 */
export default function showLocalStarsCheckout(options: LocalStarsCheckoutOptions): PaymentFormEmitter {
  const {handle: emitter, onShow} = createPaymentHandle(() => closePopup());
  const managers = bindManagersToSession(rootScope.managers);
  const middlewareHelper = getMiddleware();
  const middleware = middlewareHelper.get();

  const {option, giftPeerId} = options;
  const stars = +option.stars;
  const price = paymentsWrapCurrencyAmount(option.amount, option.currency);

  let result: PopupPaymentResult = 'cancelled';
  let finished = false;
  let popupOpened = false;
  let popupClosed = false;
  let successTimeout: number | undefined;

  const [show, setShow] = createSignal(true);
  const [paying, setPaying] = createSignal(false);
  const [success, setSuccess] = createSignal(false);
  const [insufficient, setInsufficient] = createSignal(false);
  const [holderName, setHolderName] = createSignal(getLocalStarsCardHolderName() || '');
  const [peerTitle, setPeerTitle] = createSignal<string | HTMLElement>('');
  const [particles, setParticles] = createSignal<HTMLElement>();
  // * the ledger and the success text take the name as plain text; the
  // * header shows the peer title element, with its emoji
  const peerTitleText = createMemo(() => {
    const title = peerTitle();
    return typeof title === 'string' ? title : title.textContent || '';
  });

  const emitFinish = () => {
    if(finished) return;
    finished = true;
    emitter.dispatchEvent('finish', result);
  };

  const closePopup = () => {
    if(popupOpened) {
      setShow(false);
      return;
    }

    middlewareHelper.destroy();
    emitFinish();
  };

  const onPopupClose = () => {
    popupClosed = true;
    if(!paying()) emitFinish();
  };

  /** The payment went through: the success state shows, then the popup ends `paid`. */
  const finishPaid = () => {
    result = 'paid';
    setPaying(false);
    setSuccess(true);
    void createStarsParticles().then(setParticles);
    successTimeout = window.setTimeout(() => {
      if(popupClosed) emitFinish();
      else closePopup();
    }, 900);
  };

  const attemptTopUp = async() => {
    if(paying()) return;
    setPaying(true);
    try {
      await topUpLocalStars(option, holderName() || undefined);
      finishPaid();
    } catch(err) {
      console.error('local stars top-up error', err);
      setPaying(false);
    }
  };

  const attemptGift = async() => {
    if(paying()) return;
    setPaying(true);
    try {
      const gifted = await giftLocalStars(giftPeerId, stars, peerTitleText());
      if(!gifted) {
        setPaying(false);
        setInsufficient(true);
        return;
      }

      finishPaid();
    } catch(err) {
      console.error('local stars gift error', err);
      setPaying(false);
    }
  };

  /** The gift needs more Stars than the balance holds: top up, then try again. */
  const offerTopUp = () => {
    hotReloadGuard.showStarsPopup({
      onTopup: () => {
        setInsufficient(false);
        void attemptGift();
      }
    });
  };

  async function construct() {
    if(giftPeerId) {
      const title = await wrapPeerTitle({peerId: giftPeerId});
      if(!middleware()) return;
      setPeerTitle(title);
    }

    openPopup();
  }

  function openPopup() {
    popupOpened = true;
    createPopup(() => {
      onCleanup(() => {
        clearTimeout(successTimeout);
        middlewareHelper.destroy();
      });
      const balance = useStars();

      const Content = (): JSX.Element => {
        if(success()) {
          return (
            <div class="popup-stars-pay-padding">
              <MediaHeader class="popup-stars-intro">
                {particles()}
                <MediaHeader.Title>
                  {giftPeerId ?
                    i18n('IntelGram.Stars.Checkout.GiftSuccess', [stars, peerTitleText()]) :
                    i18n('IntelGram.Stars.Checkout.TopUpSuccess', [stars])}
                </MediaHeader.Title>
              </MediaHeader>
            </div>
          );
        }

        const isGift = !!giftPeerId;
        return (
          <div class="popup-stars-pay-padding">
            <MediaHeader class="popup-stars-intro">
              <StarsHero />
              <MediaHeader.Title>
                {isGift ? (
                  <>{stars} {i18n('IntelGram.Stars.Checkout.GiftFor')} {peerTitle()}</>
                ) : i18n('IntelGram.Stars.Checkout.TopUpTitle')}
              </MediaHeader.Title>
              <MediaHeader.Subtitle>{i18n('Stars.Via.Bot')}</MediaHeader.Subtitle>
            </MediaHeader>
            <Section>
              <Row>
                <Row.Media><StarsStackedStars stars={stars} size={26} /></Row.Media>
                <Row.Title>{i18n('IntelGram.Stars.Checkout.Item', [stars])}</Row.Title>
                <Row.RightContent>{price}</Row.RightContent>
              </Row>
              {isGift && (
                <Row>
                  <Row.Media>{avatarNew({peerId: giftPeerId, size: 42, middleware}).node}</Row.Media>
                  <Row.Title>{peerTitleText()}</Row.Title>
                  <Row.Subtitle>{i18n('IntelGram.Stars.Checkout.Balance', [Math.max(0, Math.floor(+balance()))])}</Row.Subtitle>
                </Row>
              )}
            </Section>
            {!isGift && (
              <Section name="IntelGram.Stars.Checkout.Card">
                <Row>
                  <Row.Icon icon="card" />
                  <Row.Title>{LOCAL_STARS_DEMO_CARD.label}</Row.Title>
                  <Row.Subtitle>{LOCAL_STARS_DEMO_CARD.number} · {LOCAL_STARS_DEMO_CARD.expiry}</Row.Subtitle>
                </Row>
                <InputFieldTsx
                  label="IntelGram.Stars.Checkout.Cardholder"
                  value={holderName()}
                  onRawInput={(value) => setHolderName(value)}
                />
              </Section>
            )}
            <Show when={isGift && insufficient()}>
              <Section>
                <div class="popup-stars-pay-tos danger">
                  {i18n('IntelGram.Stars.Checkout.GiftInsufficient', [Math.max(0, stars - Math.floor(+balance()))])}
                </div>
                <Button
                  class="btn-primary btn-transparent primary"
                  text="IntelGram.Stars.Checkout.TopUp"
                  onClick={offerTopUp}
                />
              </Section>
            </Show>
          </div>
        );
      };

      return (
        <PopupElement
          managers={managers}
          class="popup-stars popup-stars-pay"
          closable
          show={show()}
          onShow={onShow}
          onClose={onPopupClose}
          onCloseAfterTimeout={() => middlewareHelper.destroy()}
        >
          <PopupElement.Header>
            <PopupElement.CloseButton />
            <StarsBalance />
          </PopupElement.Header>
          <PopupElement.Body>
            <PopupElement.Scrollable>
              <Content />
            </PopupElement.Scrollable>
          </PopupElement.Body>
          <Show when={!success()}>
            <PopupElement.Footer>
              <PopupElement.FooterButton
                disabled={paying()}
                callback={() => {
                  void (giftPeerId ? attemptGift() : attemptTopUp());
                  return false;
                }}
              >
                {giftPeerId ?
                  i18n('IntelGram.Stars.Checkout.PayGift', [stars]) :
                  i18n('IntelGram.Stars.Checkout.PayTopUp', [stars])}
              </PopupElement.FooterButton>
            </PopupElement.Footer>
          </Show>
        </PopupElement>
      );
    });

    setShow(true);
  }

  construct().catch((err) => {
    console.error('local stars checkout error', err);
    result = 'failed';
    middlewareHelper.destroy();
    emitFinish();
  });

  return emitter;
}
