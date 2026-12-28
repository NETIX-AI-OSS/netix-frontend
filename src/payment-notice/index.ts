// The logic every payment-notice surface shares. Tones, copy, icons and storage keys stay with the
// app. The types mirror the billing notice payload, so generated client types fit as they are.

export type NoticeSeverity = 'advisory' | 'attention' | 'critical'
export type NoticeModalMode = 'none' | 'daily' | 'blocking'

export type NoticeBanner = {
  visible: boolean
  dismissable: boolean
  text: string
  base_height_px: number
  base_height_px_mobile: number
  height_scale: number
}

export type NoticeModal = { mode: NoticeModalMode; dismissable: boolean }

export type NoticePresentation = {
  severity: NoticeSeverity
  body: string
  banner: NoticeBanner
  modal: NoticeModal
}

export type NoticeInput = { level?: string; audience?: string; presentation?: unknown }

const BASE_HEIGHT_PX = 56
const BASE_HEIGHT_MOBILE_PX = 44
// The server offers 1 to 3; the clamp only guards against a payload that would swallow the page.
const MIN_HEIGHT_SCALE = 0.5
const MAX_HEIGHT_SCALE = 4
const BASE_PADDING_PX = 12
const MAX_PADDING_PX = 28
const TYPE_STEP_SCALE = 2

const SEVERITIES: readonly unknown[] = ['advisory', 'attention', 'critical']
const MODAL_MODES: readonly unknown[] = ['none', 'daily', 'blocking']
/** The levels that opened the modal for an admin before `presentation.modal` existed. */
const LEGACY_MODAL_LEVELS: readonly unknown[] = ['overdue', 'overdue_critical', 'suspended']

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {}

const booleanOr = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback

const positiveOr = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback

const heightScale = (value: unknown): number =>
  Math.min(MAX_HEIGHT_SCALE, Math.max(MIN_HEIGHT_SCALE, positiveOr(value, 1)))

function legacySeverity(level: unknown): NoticeSeverity {
  if (level === 'overdue_critical' || level === 'suspended') return 'critical'
  return level === 'overdue' ? 'attention' : 'advisory'
}

/**
 * The notice's `presentation` block, completed field by field. A backend that sends none gets the
 * severity its `level` implies and, for an admin, the daily modal from `overdue` up.
 */
export function resolveNoticePresentation(notice?: NoticeInput | null): NoticePresentation {
  const presentation = asRecord(notice?.presentation)
  const banner = asRecord(presentation.banner)
  const modal = asRecord(presentation.modal)
  const body = typeof presentation.body === 'string' ? presentation.body : ''
  const legacyMode =
    notice?.audience === 'admin' && LEGACY_MODAL_LEVELS.includes(notice.level) ? 'daily' : 'none'
  const mode = MODAL_MODES.includes(modal.mode) ? (modal.mode as NoticeModalMode) : legacyMode

  return {
    severity: SEVERITIES.includes(presentation.severity)
      ? (presentation.severity as NoticeSeverity)
      : legacySeverity(notice?.level),
    body,
    banner: {
      visible: booleanOr(banner.visible, true),
      dismissable: booleanOr(banner.dismissable, true),
      // A server that sends no banner.text keeps its copy in the bar through the body.
      text: typeof banner.text === 'string' ? banner.text : body,
      base_height_px: positiveOr(banner.base_height_px, BASE_HEIGHT_PX),
      base_height_px_mobile: positiveOr(banner.base_height_px_mobile, BASE_HEIGHT_MOBILE_PX),
      height_scale: heightScale(banner.height_scale),
    },
    modal: { mode, dismissable: booleanOr(modal.dismissable, mode !== 'blocking') },
  }
}

export type NoticeBannerMetrics = {
  scale: number
  heightPx: number
  heightMobilePx: number
  paddingPx: number
  iconPx: number
  titlePx: number
  subPx: number
}

/** Height and padding scale with the server's `height_scale`; icon and type step once. */
export function bannerMetrics(
  banner: NoticeBanner,
  { basePaddingPx = BASE_PADDING_PX }: { basePaddingPx?: number } = {},
): NoticeBannerMetrics {
  const scale = heightScale(banner.height_scale)
  const stepped = scale >= TYPE_STEP_SCALE
  return {
    scale,
    heightPx: Math.round(positiveOr(banner.base_height_px, BASE_HEIGHT_PX) * scale),
    heightMobilePx: Math.round(
      positiveOr(banner.base_height_px_mobile, BASE_HEIGHT_MOBILE_PX) * scale,
    ),
    paddingPx: Math.min(MAX_PADDING_PX, Math.round(basePaddingPx * scale)),
    iconPx: stepped ? 20 : 16,
    titlePx: stepped ? 15 : 14,
    subPx: stepped ? 13 : 12,
  }
}

/** Paragraphs of a server body, split on blank lines. Render them as text, never as HTML. */
export function splitNoticeBody(body?: string | null): string[] {
  return (body ?? '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
}

/** `YYYY-MM-DD` in local time, so a daily mark expires at the user's midnight. */
export function localDateStamp(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export type StampStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/**
 * A once-a-day mark, for a dismissed bar or an opened modal. By default the key holds the day;
 * with `dateInKey` the day is appended to the key. Storage failures leave the mark unset.
 */
export function createDailyStamp(
  key: string,
  { storage, dateInKey = false }: { storage?: StampStorage; dateInKey?: boolean } = {},
) {
  // Looked up per call: reading `localStorage` itself throws where the browser blocks it.
  const store = (): StampStorage => storage ?? globalThis.localStorage
  const entry = (today: string): [string, string] =>
    dateInKey ? [`${key}${today}`, '1'] : [key, today]

  return {
    isStamped(today = localDateStamp()): boolean {
      const [name, value] = entry(today)
      try {
        return store().getItem(name) === value
      } catch {
        return false
      }
    },
    stamp(today = localDateStamp()): void {
      try {
        store().setItem(...entry(today))
      } catch {
        // Private mode or quota: the surface shows again, nothing else to do.
      }
    },
  }
}
