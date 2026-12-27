import { businessTimeInput, serializeBusinessTime } from "../../../utils/businessTime";

export const sections = {
  HERO: "Hero Banner",
  SALE_BANNER: "Sale Banner",
  CATEGORY_CARD: "Category Card",
  COLLECTION_CARD: "Collection Card",
};

export const statuses = { DRAFT: "Draft", PUBLISHED: "Published", ARCHIVED: "Archived" };
export const textLimit = 191;
export const maxImageBytes = 5 * 1024 * 1024;
export const orderMin = -2_147_483_648;
export const orderMax = 2_147_483_647;
export const fieldErrors = {
  section: "Select a supported content type.",
  status: "Select a publication status.",
  title: "Enter a title.",
  displayOrder: "Enter a whole number within the supported range.",
  startAt: "Enter a valid start time.",
  endAt: "Enter an end time at or after the start time.",
};

export const isBanner = (section) => section === "HERO" || section === "SALE_BANNER";

export function contentDraft(content) {
  return {
    section: content?.section ?? "HERO", status: content?.status ?? "PUBLISHED",
    title: content?.title ?? "", eyebrow: content?.eyebrow ?? "", description: content?.description ?? "",
    imageUrl: content?.imageUrl ?? "", ctaLabel: content?.ctaLabel ?? "", ctaLink: content?.ctaLink ?? "",
    secondaryCtaLabel: content?.secondaryCtaLabel ?? "", secondaryCtaLink: content?.secondaryCtaLink ?? "",
    displayOrder: content?.displayOrder ?? 0, isActive: content?.isActive ?? true,
    startAt: businessTimeInput(content?.startAt), endAt: businessTimeInput(content?.endAt),
  };
}

export function buildContentPayload(form, initial, content) {
  // Retain seconds and milliseconds when the minute shown in the editor is unchanged.
  function schedule(field) {
    if (content && form[field] === initial[field]) return content[field] ?? null;
    return serializeBusinessTime(form[field]);
  }
  return {
    section: form.section, status: form.status,
    title: form.title.trim(), eyebrow: form.eyebrow.trim(), description: form.description.trim(),
    imageUrl: form.imageUrl.trim(), ctaLabel: form.ctaLabel.trim(), ctaLink: form.ctaLink.trim(),
    secondaryCtaLabel: form.secondaryCtaLabel.trim(), secondaryCtaLink: form.secondaryCtaLink.trim(),
    displayOrder: Number(form.displayOrder || 0), isActive: form.isActive,
    startAt: schedule("startAt"), endAt: schedule("endAt"),
  };
}

export function validateContent(form, payload) {
  const errors = {};
  if (!Object.hasOwn(sections, payload.section)) errors.section = fieldErrors.section;
  if (!Object.hasOwn(statuses, payload.status)) errors.status = fieldErrors.status;
  if (!payload.title) errors.title = fieldErrors.title;
  if (!Number.isInteger(payload.displayOrder) || payload.displayOrder < orderMin || payload.displayOrder > orderMax) {
    errors.displayOrder = fieldErrors.displayOrder;
  }
  const start = payload.startAt && Date.parse(payload.startAt);
  const end = payload.endAt && Date.parse(payload.endAt);
  if (form.startAt && !Number.isFinite(start)) errors.startAt = fieldErrors.startAt;
  if (form.endAt && !Number.isFinite(end)) errors.endAt = fieldErrors.endAt;
  if (Number.isFinite(start) && Number.isFinite(end) && start > end) {
    errors.endAt = fieldErrors.endAt;
  }
  return errors;
}

export function orderedContent(rows) {
  return [...rows].sort((a, b) =>
    a.section.localeCompare(b.section) || a.displayOrder - b.displayOrder ||
    String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")),
  );
}

export function safePhotoUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}
