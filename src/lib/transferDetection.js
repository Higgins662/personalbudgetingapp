/**
 * Spotting money that moves without being spent: paying a credit card, or
 * moving funds between the user's own accounts. These are left out of the
 * budget by default, so a wrong guess hides real spending — when in doubt,
 * it is not a transfer.
 *
 * How something was paid says nothing about what it was. "Autopay", "bill
 * pay" and "online payment" appear on power bills and insurance as often as
 * on card payments, so they only count together with a card issuer's name.
 * Mortgage, car and student loan payments are real monthly costs, and
 * Venmo/Zelle/PayPal are how spending arrives, so none of those count.
 */

const PAYMENT = /payment|pa?ymn?t\b|\bpmt|auto-?\s?pay|e-?pay|bill\s?pay|crcardpmt/i

const CARD_ISSUER = new RegExp([
  'chase', 'citi', 'amex', 'american express', 'discover', 'capital one', 'bank of america', '\\bboa\\b',
  'barclay', 'synchrony', 'wells fargo', 'us bank', 'usaa', 'navy federal',
  'apple\\s?card', 'gsbank', 'comenity', 'bread financial', 'elan',
].join('|'), 'i')

// Unmistakably about a card on their own.
const CARD_WORDS = /crcardpmt|credit crd|credit\s?card (payment|pa?ymn?t|pmt|auto)|cardmember serv|apple\s?card|(chase|citi|boa|bank of america|wells fargo|us bank) card\b|(minimum|min) payment/i

// The same issuers also lend and insure. Those payments are spending.
const NOT_A_CARD = /mortgage|\bmtg\b|loan|lending|lease|auto finance|carpay|insurance|\bins\b|premium|p\s?&\s?c|tuition/i

const OWN_TRANSFER = /\btransfer (to|from)\b|\b(online|acct|account|internal|mobile|savings|checking|deposit) transfer\b|(?<!t-)\bmobile (from|to)\b/i
const PERSON_TO_PERSON = /zelle|venmo|cash\s?app|paypal|apple cash/i

// How a card's own statement describes the payment it received.
const PAYMENT_RECEIVED = /thank you|payment received|auto-?\s?pay|(online|web|mobile|internet|electronic|e-?|bill)\s?-?\s?(payment|pa?ymn?t|pmt|pay)\b/i

/** A payment towards a credit card, seen from either side. */
export function isCardPayment(description) {
  const s = description ?? ''
  if (NOT_A_CARD.test(s) || PERSON_TO_PERSON.test(s)) return false
  return CARD_WORDS.test(s) || /payment.*thank you|payment received/i.test(s) || (CARD_ISSUER.test(s) && PAYMENT.test(s))
}

/**
 * @param {string} description
 * @param {number} [amount] — money in (positive) described as a payment is a
 *   card statement recording that it was paid, even with no issuer named
 */
export function isTransferOrPayment(description, amount) {
  const s = description ?? ''
  if (isCardPayment(s)) return true
  if (PERSON_TO_PERSON.test(s) || NOT_A_CARD.test(s)) return false
  return OWN_TRANSFER.test(s) || (amount > 0 && PAYMENT_RECEIVED.test(s))
}

/** Add `likelyTransfer` to each transaction. */
export const tagTransfers = transactions =>
  transactions.map(tx => ({ ...tx, likelyTransfer: isTransferOrPayment(tx.description, tx.amount) }))
