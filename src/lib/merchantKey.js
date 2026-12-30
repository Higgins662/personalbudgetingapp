/**
 * What leaves this browser when we ask how others file a merchant.
 *
 * A bank description can carry a name, a phone number, a city or part of a
 * card number. merchantKey() cuts it down to at most three words naming the
 * shop, before anything is sent. The database does the same to whatever it
 * receives — merchant_key() and is_personal_payment() there are the same
 * rules in SQL, and tests/db/merchant-key.test.js keeps the two in step.
 */

const DATES  = /\b\d{4}[-/]\d{2}[-/]\d{2}\b|\b\d{2}[-/]\d{2}[-/]\d{4}\b|\b\d{2}[-/]\d{2}\b/g
const PHRASES = /\b(DEBIT CARD|RECURRING PYMT|RECURRING PAYMENT|POS PURCHASE|POS DEBIT|ONLINE PMT)\b/g
const FILLER = new Set('PURCHASE POS DEBIT CARD CHECKCARD RECURRING PAYMENT AUTHORIZED ON ACH ONLINE PYMT'.split(' '))
const PROCESSORS = new Set('SQ TST SP PP DD PY CPI TLF CAT AMZ PAYPAL'.split(' '))
const STATES = new Set(('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM ' +
  'NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC').split(' '))

/** Payments between people, and anything else that names no shop. Never sent. */
export function isPersonalPayment(description) {
  return /venmo|zelle|cash app|apple cash|square cash|person-to-person|transfer|xfer|way2save|deposit|withdrawal|payroll|\bcheck\b|\batm\b/i
    .test(description ?? '')
}

/** 'SQ *CORNER CAFE 0142 555-0100 SPRINGFIELD IL' → 'SQ *CORNER CAFE' */
export function merchantKey(description) {
  const words = (description ?? '').toUpperCase().replace(DATES, ' ').replace(PHRASES, ' ').split(/\s+/).filter(Boolean)
  while (words.length && (FILLER.has(words[0]) || /^\d{1,4}$/.test(words[0]) || /^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(words[0]))) words.shift()

  const key = []
  for (const word of words) {
    if (key.length === 3) break
    // A number, a masked card, a reference or a state: the name has ended.
    if (/^[\d\-/.]+$/.test(word) || /#|X{3,}/.test(word) || STATES.has(word)) break
    let w = word.replace(/\d+/g, '')
    const [before] = w.split('*')
    if (/\*[A-Z]{1,6}$/.test(w) && before && !PROCESSORS.has(before)) w = w.replace(/\*[A-Z]{1,6}$/, '')
    if (w.replace(/[^A-Z]/g, '').length >= 2) key.push(w)
  }
  return key.join(' ') || null
}

/** The key to send for a description, or null if nothing should be sent. */
export const shareableMerchant = description => (isPersonalPayment(description) ? null : merchantKey(description))
