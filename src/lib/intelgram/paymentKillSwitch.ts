/**
 * IntelGram Phase 0 — the payment kill-switch.
 *
 * No real payment can be started from this client yet: every checkout is routed
 * here instead of to Telegram's card or Stars form. Phase 2 replaces this
 * placeholder with the local checkout (demo card, local Stars ledger).
 */
import confirmationPopup from '@components/confirmationPopup';
import {createPaymentHandle} from '@components/popups/paymentHandle';
import type {PopupPaymentHandle, PopupPaymentOptions} from '@components/popups/payment';

/**
 * Receipts are read-only views of payments that already happened: they move no
 * money, so they stay available. Everything else is a payment being started.
 */
export function isPaymentReceiptOptions(options: PopupPaymentOptions): boolean {
  if(options.isReceipt || options.transaction) {
    return true;
  }

  const form = options.paymentForm as {_: string} | undefined;
  return form?._ === 'payments.paymentReceipt' || form?._ === 'payments.paymentReceiptStars';
}

/**
 * What every real checkout is routed to until Phase 2 builds the local one: a
 * notice, no card form, no Stars form, no server call. The handle ends
 * `cancelled` when the notice is closed, as a checkout the user walked away
 * from would.
 */
export function showLocalCheckoutPlaceholder(): PopupPaymentHandle {
  const {handle, onShow} = createPaymentHandle(() => {});
  // * the confirmation draws synchronously: it is on screen already, so it is
  // * the payer's and stays — `cancelIfUnshown` is a no-op from here on
  onShow();
  confirmationPopup({
    titleLangKey: 'IntelGram.LocalCheckout.Title',
    descriptionLangKey: 'IntelGram.LocalCheckout.Text',
    button: {
      langKey: 'OK'
    }
  }).then(
    () => handle.dispatchEvent('finish', 'cancelled'),
    () => handle.dispatchEvent('finish', 'cancelled')
  );

  return handle;
}
