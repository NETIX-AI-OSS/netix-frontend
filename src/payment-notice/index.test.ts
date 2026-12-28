import {
  bannerMetrics,
  createDailyStamp,
  localDateStamp,
  type NoticeBanner,
  resolveNoticePresentation,
  splitNoticeBody,
} from './index'

const banner: NoticeBanner = {
  visible: true,
  dismissable: true,
  text: '',
  base_height_px: 56,
  base_height_px_mobile: 44,
  height_scale: 1,
}

describe('resolveNoticePresentation', () => {
  it.each([
    ['due_soon', 'advisory', 'none'],
    ['overdue', 'attention', 'daily'],
    ['overdue_critical', 'critical', 'daily'],
    ['suspended', 'critical', 'daily'],
    ['none', 'advisory', 'none'],
    [undefined, 'advisory', 'none'],
  ])('derives severity and modal from level %s without a block', (level, severity, mode) => {
    expect(resolveNoticePresentation({ level, audience: 'admin' })).toEqual({
      severity,
      body: '',
      banner,
      modal: { mode, dismissable: true },
    })
  })

  it('never opens the legacy modal for anyone but an admin', () => {
    expect(resolveNoticePresentation({ level: 'suspended', audience: 'user' }).modal.mode).toBe(
      'none',
    )
  })

  it('tolerates no notice at all', () => {
    expect(resolveNoticePresentation(undefined).severity).toBe('advisory')
    expect(resolveNoticePresentation(null).banner).toEqual(banner)
  })

  it('keeps every field the server sends', () => {
    const presentation = {
      severity: 'critical',
      body: 'One\n\nTwo',
      banner: {
        visible: false,
        dismissable: false,
        text: '',
        base_height_px: 80,
        base_height_px_mobile: 60,
        height_scale: 2.5,
      },
      modal: { mode: 'daily', dismissable: false },
    }
    expect(resolveNoticePresentation({ level: 'due_soon', presentation })).toEqual(presentation)
  })

  it('replaces malformed fields one by one', () => {
    const resolved = resolveNoticePresentation({
      level: 'overdue',
      audience: 'admin',
      presentation: {
        severity: 'loud',
        body: 7,
        banner: {
          visible: 'no',
          dismissable: null,
          text: 3,
          base_height_px: 0,
          base_height_px_mobile: '60',
          height_scale: Number.NaN,
        },
        modal: { mode: 'always', dismissable: 'no' },
      },
    })
    expect(resolved).toEqual({
      severity: 'attention',
      body: '',
      banner,
      modal: { mode: 'daily', dismissable: true },
    })
  })

  it('shows the body in the bar when the server sends no banner text', () => {
    expect(resolveNoticePresentation({ presentation: { body: 'Pay up' } }).banner.text).toBe(
      'Pay up',
    )
  })

  it('makes a blocking modal undismissable unless the server says otherwise', () => {
    const resolve = (modal: object) => resolveNoticePresentation({ presentation: { modal } }).modal
    expect(resolve({ mode: 'blocking' })).toEqual({ mode: 'blocking', dismissable: false })
    expect(resolve({ mode: 'blocking', dismissable: true }).dismissable).toBe(true)
  })

  it('clamps the height scale to 0.5 through 4', () => {
    const scale = (height_scale: number) =>
      resolveNoticePresentation({ presentation: { banner: { height_scale } } }).banner.height_scale
    expect([scale(0.1), scale(3), scale(40), scale(0), scale(-1)]).toEqual([0.5, 3, 4, 1, 1])
  })
})

describe('bannerMetrics', () => {
  it('uses 12px padding and the small type below scale 2', () => {
    expect(bannerMetrics({ ...banner, height_scale: 1.9 })).toEqual({
      scale: 1.9,
      heightPx: 106,
      heightMobilePx: 84,
      paddingPx: 23,
      iconPx: 16,
      titlePx: 14,
      subPx: 12,
    })
  })

  it('steps the type at scale 2 and caps the padding at 28px', () => {
    expect(bannerMetrics({ ...banner, height_scale: 3 })).toMatchObject({
      heightPx: 168,
      paddingPx: 28,
      iconPx: 20,
      titlePx: 15,
      subPx: 13,
    })
  })

  it('takes the app base padding', () => {
    expect(bannerMetrics(banner, { basePaddingPx: 16 }).paddingPx).toBe(16)
  })

  it('defends against a banner that skipped the resolver', () => {
    expect(
      bannerMetrics({ ...banner, base_height_px: 0, base_height_px_mobile: -1, height_scale: 0 }),
    ).toMatchObject({ scale: 1, heightPx: 56, heightMobilePx: 44 })
  })
})

describe('splitNoticeBody', () => {
  it('splits on blank lines, whatever the line ending', () => {
    expect(splitNoticeBody(' a\nb \n \n\nc\r\n\r\nd\n\n')).toEqual(['a\nb', 'c', 'd'])
  })

  it.each(['', '  \n\n ', undefined, null])('yields nothing for %j', (body) => {
    expect(splitNoticeBody(body)).toEqual([])
  })
})

describe('daily stamp', () => {
  const day = new Date(2026, 0, 5, 23, 59)

  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(day)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('formats the local calendar day', () => {
    expect(localDateStamp()).toBe('2026-01-05')
    expect(localDateStamp(new Date(2026, 10, 30))).toBe('2026-11-30')
  })

  it('stores today under the key and expires the next day', () => {
    const stamp = createDailyStamp('bar')
    expect(stamp.isStamped()).toBe(false)
    stamp.stamp()
    expect(localStorage.getItem('bar')).toBe('2026-01-05')
    expect(stamp.isStamped()).toBe(true)
    vi.setSystemTime(new Date(2026, 0, 6, 0, 1))
    expect(stamp.isStamped()).toBe(false)
  })

  it('takes the day from the caller, for a server date', () => {
    const stamp = createDailyStamp('bar')
    stamp.stamp('2030-02-01')
    expect(stamp.isStamped('2030-02-01')).toBe(true)
    expect(stamp.isStamped()).toBe(false)
  })

  it('can carry the day in the key instead', () => {
    const stamp = createDailyStamp('bar:', { dateInKey: true })
    expect(stamp.isStamped()).toBe(false)
    stamp.stamp()
    expect(localStorage.getItem('bar:2026-01-05')).toBe('1')
    expect(stamp.isStamped()).toBe(true)
    expect(stamp.isStamped('2026-01-06')).toBe(false)
  })

  it('writes to the storage it is given', () => {
    const storage = { getItem: vi.fn(() => null), setItem: vi.fn() }
    createDailyStamp('bar', { storage }).stamp()
    expect(storage.setItem).toHaveBeenCalledWith('bar', '2026-01-05')
    expect(localStorage.getItem('bar')).toBeNull()
  })

  it('survives a storage that throws', () => {
    const fail = () => {
      throw new Error('quota')
    }
    const stamp = createDailyStamp('bar', { storage: { getItem: fail, setItem: fail } })
    expect(() => stamp.stamp()).not.toThrow()
    expect(stamp.isStamped()).toBe(false)
  })

  it('survives a runtime without localStorage', () => {
    vi.stubGlobal('localStorage', undefined)
    const stamp = createDailyStamp('bar')
    expect(() => stamp.stamp()).not.toThrow()
    expect(stamp.isStamped()).toBe(false)
  })
})
