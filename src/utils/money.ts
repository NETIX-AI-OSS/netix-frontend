// Exact money from integer minor units. The amount is never turned into a decimal number, so no
// digit is rounded away, and an unknown currency or unit yields null instead of a guess.

// ISO 4217 List One, matching the provider's codes with defined numeric minor units.
// https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml
const ISO_CODES_BY_DIGITS = {
  0: 'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF',
  2:
    'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BOV BRL BSD BTN BWP BYN BZD ' +
    'CAD CDF CHE CHF CHW CNY COP COU CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP ' +
    'GEL GHS GIP GMD GTQ GYD HKD HNL HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK ' +
    'LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MXV MYR MZN NAD NGN NIO ' +
    'NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS ' +
    'SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD USN UYU UZS VED VES WST ' +
    'XAD XCD XCG YER ZAR ZMW ZWG',
  3: 'BHD IQD JOD KWD LYD OMR TND',
  4: 'CLF UYW',
}
const ISO_MINOR_DIGITS = new Map(
  Object.entries(ISO_CODES_BY_DIGITS).flatMap(([digits, codes]) =>
    codes.split(' ').map((code): [string, number] => [code, Number(digits)]),
  ),
)

// Stripe presentment invoice units. ISK/UGX use two storage digits for whole major units.
// https://docs.stripe.com/currencies#special-cases
const STRIPE_PRESENTMENT = new Set(
  (
    'USD AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BIF BMD BND BOB BRL BSD BWP BYN BZD ' +
    'CAD CDF CHF CLP CNY COP CRC CVE CZK DJF DKK DOP DZD EGP ETB EUR FJD FKP GBP GEL GIP GMD ' +
    'GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR ISK JMD JPY KES KGS KHR KMF KRW KYD KZT LAK LBP ' +
    'LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD ' +
    'PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SEK SGD SHP SLE SOS SRD ' +
    'STD THB TJS TOP TRY TTD TWD TZS UAH UGX UYU UZS VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW'
  ).split(' '),
)
const STRIPE_WHOLE = new Set(
  'BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF'.split(' '),
)
const STRIPE_WHOLE_WITH_TWO_DIGITS = new Set(['ISK', 'UGX'])

function storedMinorDigits(code: string, source: string | undefined): number | undefined {
  if (source === 'stripe') {
    if (!STRIPE_PRESENTMENT.has(code)) return undefined
    return STRIPE_WHOLE.has(code) ? 0 : 2
  }
  return source === undefined || source === 'manual' ? ISO_MINOR_DIGITS.get(code) : undefined
}

export type FormatMinorAmountOptions = {
  /** Defaults to `en`. */
  locale?: string
  /** `stripe` amounts use the provider's storage units; `manual` or none, the ISO 4217 minor unit. */
  source?: string
  /** As in `Intl.NumberFormat`; defaults to `symbol`. */
  currencyDisplay?: Intl.NumberFormatOptions['currencyDisplay']
}

export function formatMinorAmount(
  minor: number | null | undefined,
  currency: string | null | undefined,
  { locale = 'en', source, currencyDisplay }: FormatMinorAmountOptions = {},
): string | null {
  if (typeof minor !== 'number' || !Number.isSafeInteger(minor)) return null
  const code = currency?.trim().toUpperCase() ?? ''
  const storedDigits = storedMinorDigits(code, source)
  if (storedDigits === undefined) return null

  const digits = source === 'stripe' && STRIPE_WHOLE_WITH_TWO_DIGITS.has(code) ? 0 : storedDigits
  // The remainder of a safe integer is exact, and so is the division of what is left.
  const scale = 10 ** storedDigits
  const remainder = Math.abs(minor) % scale
  if (storedDigits > digits && remainder !== 0) return null
  // `|| 0` turns a -0 input into 0.
  const whole = (minor - (minor < 0 ? -remainder : remainder)) / scale || 0

  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    currencyDisplay,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  if (digits === 0) return formatter.format(whole)

  const fraction = new Intl.NumberFormat(locale, {
    useGrouping: false,
    minimumIntegerDigits: digits,
    maximumFractionDigits: 0,
  }).format(remainder)
  // Intl keeps the grouping, sign and currency placement; -0 keeps the sign of -0.05.
  return formatter
    .formatToParts(whole === 0 && minor < 0 ? -0 : whole)
    .map((part) => (part.type === 'fraction' ? fraction : part.value))
    .join('')
}
