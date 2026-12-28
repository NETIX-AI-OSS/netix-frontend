type NoticeSeverity = 'advisory' | 'attention' | 'critical';
type NoticeModalMode = 'none' | 'daily' | 'blocking';
type NoticeBanner = {
    visible: boolean;
    dismissable: boolean;
    text: string;
    base_height_px: number;
    base_height_px_mobile: number;
    height_scale: number;
};
type NoticeModal = {
    mode: NoticeModalMode;
    dismissable: boolean;
};
type NoticePresentation = {
    severity: NoticeSeverity;
    body: string;
    banner: NoticeBanner;
    modal: NoticeModal;
};
type NoticeInput = {
    level?: string;
    audience?: string;
    presentation?: unknown;
};
/**
 * The notice's `presentation` block, completed field by field. A backend that sends none gets the
 * severity its `level` implies and, for an admin, the daily modal from `overdue` up.
 */
declare function resolveNoticePresentation(notice?: NoticeInput | null): NoticePresentation;
type NoticeBannerMetrics = {
    scale: number;
    heightPx: number;
    heightMobilePx: number;
    paddingPx: number;
    iconPx: number;
    titlePx: number;
    subPx: number;
};
/** Height and padding scale with the server's `height_scale`; icon and type step once. */
declare function bannerMetrics(banner: NoticeBanner, { basePaddingPx }?: {
    basePaddingPx?: number;
}): NoticeBannerMetrics;
/** Paragraphs of a server body, split on blank lines. Render them as text, never as HTML. */
declare function splitNoticeBody(body?: string | null): string[];
/** `YYYY-MM-DD` in local time, so a daily mark expires at the user's midnight. */
declare function localDateStamp(date?: Date): string;
type StampStorage = {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
};
/**
 * A once-a-day mark, for a dismissed bar or an opened modal. By default the key holds the day;
 * with `dateInKey` the day is appended to the key. Storage failures leave the mark unset.
 */
declare function createDailyStamp(key: string, { storage, dateInKey }?: {
    storage?: StampStorage;
    dateInKey?: boolean;
}): {
    isStamped(today?: string): boolean;
    stamp(today?: string): void;
};

export { bannerMetrics, createDailyStamp, localDateStamp, resolveNoticePresentation, splitNoticeBody };
export type { NoticeBanner, NoticeBannerMetrics, NoticeInput, NoticeModal, NoticeModalMode, NoticePresentation, NoticeSeverity, StampStorage };
