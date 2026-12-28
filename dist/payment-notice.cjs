'use strict';

// src/payment-notice/index.ts
var BASE_HEIGHT_PX = 56;
var BASE_HEIGHT_MOBILE_PX = 44;
var MIN_HEIGHT_SCALE = 0.5;
var MAX_HEIGHT_SCALE = 4;
var BASE_PADDING_PX = 12;
var MAX_PADDING_PX = 28;
var TYPE_STEP_SCALE = 2;
var SEVERITIES = ["advisory", "attention", "critical"];
var MODAL_MODES = ["none", "daily", "blocking"];
var LEGACY_MODAL_LEVELS = ["overdue", "overdue_critical", "suspended"];
var asRecord = (value) => value && typeof value === "object" ? value : {};
var booleanOr = (value, fallback) => typeof value === "boolean" ? value : fallback;
var positiveOr = (value, fallback) => typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
var heightScale = (value) => Math.min(MAX_HEIGHT_SCALE, Math.max(MIN_HEIGHT_SCALE, positiveOr(value, 1)));
function legacySeverity(level) {
  if (level === "overdue_critical" || level === "suspended") return "critical";
  return level === "overdue" ? "attention" : "advisory";
}
function resolveNoticePresentation(notice) {
  const presentation = asRecord(notice?.presentation);
  const banner = asRecord(presentation.banner);
  const modal = asRecord(presentation.modal);
  const body = typeof presentation.body === "string" ? presentation.body : "";
  const legacyMode = notice?.audience === "admin" && LEGACY_MODAL_LEVELS.includes(notice.level) ? "daily" : "none";
  const mode = MODAL_MODES.includes(modal.mode) ? modal.mode : legacyMode;
  return {
    severity: SEVERITIES.includes(presentation.severity) ? presentation.severity : legacySeverity(notice?.level),
    body,
    banner: {
      visible: booleanOr(banner.visible, true),
      dismissable: booleanOr(banner.dismissable, true),
      // A server that sends no banner.text keeps its copy in the bar through the body.
      text: typeof banner.text === "string" ? banner.text : body,
      base_height_px: positiveOr(banner.base_height_px, BASE_HEIGHT_PX),
      base_height_px_mobile: positiveOr(banner.base_height_px_mobile, BASE_HEIGHT_MOBILE_PX),
      height_scale: heightScale(banner.height_scale)
    },
    modal: { mode, dismissable: booleanOr(modal.dismissable, mode !== "blocking") }
  };
}
function bannerMetrics(banner, { basePaddingPx = BASE_PADDING_PX } = {}) {
  const scale = heightScale(banner.height_scale);
  const stepped = scale >= TYPE_STEP_SCALE;
  return {
    scale,
    heightPx: Math.round(positiveOr(banner.base_height_px, BASE_HEIGHT_PX) * scale),
    heightMobilePx: Math.round(
      positiveOr(banner.base_height_px_mobile, BASE_HEIGHT_MOBILE_PX) * scale
    ),
    paddingPx: Math.min(MAX_PADDING_PX, Math.round(basePaddingPx * scale)),
    iconPx: stepped ? 20 : 16,
    titlePx: stepped ? 15 : 14,
    subPx: stepped ? 13 : 12
  };
}
function splitNoticeBody(body) {
  return (body ?? "").split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
}
function localDateStamp(date = /* @__PURE__ */ new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
function createDailyStamp(key, { storage, dateInKey = false } = {}) {
  const store = () => storage ?? globalThis.localStorage;
  const entry = (today) => dateInKey ? [`${key}${today}`, "1"] : [key, today];
  return {
    isStamped(today = localDateStamp()) {
      const [name, value] = entry(today);
      try {
        return store().getItem(name) === value;
      } catch {
        return false;
      }
    },
    stamp(today = localDateStamp()) {
      try {
        store().setItem(...entry(today));
      } catch {
      }
    }
  };
}

exports.bannerMetrics = bannerMetrics;
exports.createDailyStamp = createDailyStamp;
exports.localDateStamp = localDateStamp;
exports.resolveNoticePresentation = resolveNoticePresentation;
exports.splitNoticeBody = splitNoticeBody;
