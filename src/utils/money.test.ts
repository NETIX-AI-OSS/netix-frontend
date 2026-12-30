// @vitest-environment node
import { formatMinorAmount } from './money'

// Intl separates a currency code with a no-break space.
const plain = (value: string | null) => value?.replace(/\u00a0/g, ' ') ?? null
const code = { currencyDisplay: 'code' } as const

describe('formatMinorAmount', () => {
  it.each([
    [123456, 'USD', '$1,234.56'],
    [5, 'USD', '$0.05'],
    [-5, 'USD', '-$0.05'],
    [-123456, 'EUR', '-€1,234.56'],
    [0, 'GBP', '£0.00'],
  ])('formats %i %s', (minor, currency, expected) => {
    expect(formatMinorAmount(minor, currency)).toBe(expected)
  })

  it.each([
    [1234567, 'JPY', 'JPY 1,234,567'],
    [1234567, 'KWD', 'KWD 1,234.567'],
    [1005, 'BHD', 'BHD 1.005'],
    [-7, 'OMR', '-OMR 0.007'],
    [12345, 'CLF', 'CLF 1.2345'],
  ])('uses the ISO minor unit of %i %s', (minor, currency, expected) => {
    expect(plain(formatMinorAmount(minor, currency, code))).toBe(expected)
  })

  it('keeps the last digit of the largest safe amount', () => {
    expect(formatMinorAmount(Number.MAX_SAFE_INTEGER, 'USD')).toBe('$90,071,992,547,409.91')
    expect(plain(formatMinorAmount(-Number.MAX_SAFE_INTEGER, 'KWD', code))).toBe(
      '-KWD 9,007,199,254,740.991',
    )
  })

  it('localizes digits, grouping and placement', () => {
    expect(plain(formatMinorAmount(123456, 'EUR', { locale: 'de' }))).toBe('1.234,56 €')
    const arabic = new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' })
    expect(formatMinorAmount(105, 'EGP', { locale: 'ar-EG' })).toBe(arabic.format(1.05))
  })

  it('normalizes the currency code', () => {
    expect(formatMinorAmount(100, ' usd ')).toBe('$1.00')
  })

  it.each([
    [undefined, 'USD'],
    [null, 'USD'],
    [1.5, 'USD'],
    [Number.MAX_SAFE_INTEGER + 1, 'USD'],
    [Number.NaN, 'USD'],
    [100, undefined],
    [100, null],
    [100, ''],
    [100, 'XXX'],
  ])('refuses %s %s instead of guessing', (minor, currency) => {
    expect(formatMinorAmount(minor, currency)).toBeNull()
  })

  it('reads ISO units for a manual invoice', () => {
    expect(plain(formatMinorAmount(1234, 'KWD', { ...code, source: 'manual' }))).toBe('KWD 1.234')
  })

  it('shows a negative zero as zero', () => {
    expect(plain(formatMinorAmount(-0, 'JPY', code))).toBe('JPY 0')
    expect(plain(formatMinorAmount(-0, 'USD', code))).toBe('USD 0.00')
  })

  it('refuses a source whose units it does not know', () => {
    expect(formatMinorAmount(100, 'USD', { source: 'paypal' })).toBeNull()
  })

  describe('stripe storage units', () => {
    const stripe = { ...code, source: 'stripe' } as const

    it.each([
      [1230, 'USD', 'USD 12.30'],
      [500, 'JPY', 'JPY 500'],
      [5000, 'MGA', 'MGA 5,000'],
      [500, 'ISK', 'ISK 5'],
      [-12300, 'UGX', '-UGX 123'],
    ])('formats %i %s', (minor, currency, expected) => {
      expect(plain(formatMinorAmount(minor, currency, stripe))).toBe(expected)
    })

    it('refuses a fraction of a whole-unit króna', () => {
      expect(formatMinorAmount(501, 'ISK', stripe)).toBeNull()
    })

    it('refuses a currency the provider does not present', () => {
      expect(formatMinorAmount(100, 'IQD', stripe)).toBeNull()
      expect(formatMinorAmount(100, 'KWD', stripe)).toBeNull()
    })
  })
})
