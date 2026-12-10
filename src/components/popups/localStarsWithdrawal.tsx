/* @refresh reload */

import {createMemo, createSignal, onCleanup} from 'solid-js';
import {i18n} from '@lib/langPack';
import PopupElement, {createPopup} from '@components/popups/indexTsx';
import MediaHeader from '@components/mediaHeader';
import Section from '@components/section';
import Row from '@components/rowTsx';
import {InputFieldTsx} from '@components/inputFieldTsx';
import {StarsBalance} from '@components/stars/starsAmount';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {getMiddleware} from '@helpers/middleware';
import {bindManagersToSession} from '@lib/accounts/bindManagersToAccount';
import rootScope from '@lib/rootScope';
import {useAppConfig} from '@stores/appState';
import {useLocalProfile} from '@stores/localProfile';
import {toastNew} from '@components/toast';
import confirmationPopup from '@components/confirmationPopup';
import {
  LOCAL_STARS_WITHDRAW_MIN_DEFAULT,
  LOCAL_STARS_WITHDRAW_RATE_X1000_DEFAULT,
  computeLocalStarsProceeds,
  localStarsToUsd
} from '@lib/intelgram/localStars';
import {withdrawLocalStars} from '@stores/localStars';

/**
 * IntelGram Phase 2 — the local Stars withdrawal.
 *
 * A new screen in My Stars: the available, total and lifetime proceeds, an
 * amount to withdraw and its dollar value at the Stars withdrawal rate
 * (appConfig `stars_usd_withdraw_rate_x1000`, $0.013 a Star by default).
 * There is no maturity — everything in the balance is available at once —
 * and no Fragment navigation: the Stars leave the local balance only.
 */
export default function showLocalStarsWithdrawal() {
  const managers = bindManagersToSession(rootScope.managers);
  const middlewareHelper = getMiddleware();

  const [show, setShow] = createSignal(true);
  const [withdrawing, setWithdrawing] = createSignal(false);

  function openPopup() {
    createPopup(() => {
      onCleanup(() => middlewareHelper.destroy());

      const appConfig = useAppConfig();
      // * the config may not be loaded yet when the popup opens (the sandbox):
      // * the defaults below are the server's own
      const min = +(appConfig?.stars_revenue_withdrawal_min || 0) || LOCAL_STARS_WITHDRAW_MIN_DEFAULT;
      const rateX1000 = +(appConfig?.stars_usd_withdraw_rate_x1000 || 0) || LOCAL_STARS_WITHDRAW_RATE_X1000_DEFAULT;
      const [amountText, setAmountText] = createSignal(String(min));

      const amount = createMemo(() => {
        const value = Math.floor(+amountText().replace(/[^\d]/g, '') || 0);
        return Number.isFinite(value) ? value : 0;
      });
      const usd = createMemo(() => localStarsToUsd(amount(), rateX1000));
      const proceeds = createMemo(() => computeLocalStarsProceeds(useLocalProfile()));

      const confirmWithdraw = async() => {
        const value = amount();
        if(withdrawing()) return;

        if(value < min) {
          toastNew({langPackKey: 'IntelGram.Stars.Withdraw.Min', langPackArguments: [min]});
          setAmountText(String(min));
          return;
        }

        if(value > proceeds().available) {
          toastNew({langPackKey: 'IntelGram.Stars.Withdraw.TooMuch'});
          return;
        }

        const confirmed = await confirmationPopup({
          titleLangKey: 'IntelGram.Stars.Withdraw.Title',
          descriptionLangKey: 'IntelGram.Stars.Withdraw.Confirm',
          descriptionLangArgs: [value, paymentsWrapCurrencyAmount(Math.round(usd() * 100), 'USD')],
          button: {langKey: 'IntelGram.Stars.Withdraw.ConfirmButton'}
        }).then(() => true, () => false);
        if(!confirmed) return;

        setWithdrawing(true);
        try {
          const withdrawn = await withdrawLocalStars(value);
          if(withdrawn) {
            toastNew({langPackKey: 'IntelGram.Stars.Withdraw.Done', langPackArguments: [value]});
            setShow(false);
          } else {
            toastNew({langPackKey: 'IntelGram.Stars.Withdraw.TooMuch'});
            setWithdrawing(false);
          }
        } catch(err) {
          console.error('local stars withdraw error', err);
          setWithdrawing(false);
        }
      };

      return (
        <PopupElement
          managers={managers}
          class="popup-stars popup-stars-withdraw"
          closable
          show={show()}
          onClose={() => {}}
          onCloseAfterTimeout={() => middlewareHelper.destroy()}
        >
          <PopupElement.Header>
            <PopupElement.CloseButton />
            <PopupElement.Title title="IntelGram.Stars.Withdraw.Title" />
            <StarsBalance />
          </PopupElement.Header>
          <PopupElement.Body>
            <PopupElement.Scrollable>
              <div class="popup-stars-pay-padding">
                <MediaHeader class="popup-stars-intro">
                  <MediaHeader.Title>{i18n('IntelGram.Stars.Withdraw.Title')}</MediaHeader.Title>
                  <MediaHeader.Subtitle>{i18n('IntelGram.Stars.Withdraw.Subtitle')}</MediaHeader.Subtitle>
                </MediaHeader>
                <Section name="IntelGram.Stars.Withdraw.Proceeds">
                  <Row>
                    <Row.Title>{i18n('IntelGram.Stars.Withdraw.Available')}</Row.Title>
                    <Row.RightContent>{proceeds().available}</Row.RightContent>
                  </Row>
                  <Row>
                    <Row.Title>{i18n('IntelGram.Stars.Withdraw.Total')}</Row.Title>
                    <Row.RightContent>{proceeds().total}</Row.RightContent>
                  </Row>
                  <Row>
                    <Row.Title>{i18n('IntelGram.Stars.Withdraw.Lifetime')}</Row.Title>
                    <Row.RightContent>{proceeds().lifetime}</Row.RightContent>
                  </Row>
                  <Row>
                    <Row.Title>{i18n('IntelGram.Stars.Withdraw.Withdrawn')}</Row.Title>
                    <Row.RightContent>{proceeds().withdrawn}</Row.RightContent>
                  </Row>
                </Section>
                <Section name="IntelGram.Stars.Withdraw.Amount">
                  <InputFieldTsx
                    label="IntelGram.Stars.Withdraw.AmountLabel"
                    value={amountText()}
                    onRawInput={(value) => setAmountText(value)}
                  />
                  <Row>
                    <Row.Title>{i18n('IntelGram.Stars.Withdraw.Value')}</Row.Title>
                    <Row.RightContent>{paymentsWrapCurrencyAmount(Math.round(usd() * 100), 'USD')}</Row.RightContent>
                  </Row>
                </Section>
              </div>
            </PopupElement.Scrollable>
          </PopupElement.Body>
          <PopupElement.Footer>
            <PopupElement.FooterButton
              disabled={withdrawing() || amount() <= 0}
              callback={() => {
                void confirmWithdraw();
                return false;
              }}
            >
              {i18n('IntelGram.Stars.Withdraw.ConfirmButton')}
            </PopupElement.FooterButton>
          </PopupElement.Footer>
        </PopupElement>
      );
    });

    setShow(true);
  }

  openPopup();
}
