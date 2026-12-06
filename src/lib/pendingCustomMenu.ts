export interface CustomMenuDraft {
  cart: Record<string, any>;
  customWrittenNote: string;
  customWrittenItems: string[];
  updatedAt?: number;
}

const DRAFT_PREFIX = "treeo_custom_menu_draft_";
const PENDING_RETURN_KEY = "treeo_pending_custom_menu_return";
const RETURN_MAX_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

export function isSafeInternalPath(path?: string | null): path is string {
  if (!path || typeof path !== "string") return false;
  return path.startsWith("/") && !path.startsWith("//");
}

export function getCustomMenuDraftKey(businessKey: string): string {
  return businessKey ? `${DRAFT_PREFIX}${businessKey}` : "";
}

export function saveCustomMenuDraft(businessKey: string, draft: CustomMenuDraft): void {
  if (typeof window === "undefined" || !businessKey) return;
  const key = getCustomMenuDraftKey(businessKey);
  const hasCart = draft.cart && Object.values(draft.cart).some((c: any) => Number(c?.quantity) > 0);
  const hasNotes = Boolean(draft.customWrittenNote?.trim());
  const hasCustomItems = Array.isArray(draft.customWrittenItems) && draft.customWrittenItems.length > 0;

  try {
    if (!hasCart && !hasNotes && !hasCustomItems) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(
      key,
      JSON.stringify({
        cart: draft.cart || {},
        customWrittenNote: draft.customWrittenNote || "",
        customWrittenItems: draft.customWrittenItems || [],
        updatedAt: Date.now(),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCustomMenuDraft(businessKey: string): CustomMenuDraft | null {
  if (typeof window === "undefined" || !businessKey) return null;
  try {
    const raw = window.localStorage.getItem(getCustomMenuDraftKey(businessKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      cart: parsed.cart && typeof parsed.cart === "object" ? parsed.cart : {},
      customWrittenNote: typeof parsed.customWrittenNote === "string" ? parsed.customWrittenNote : "",
      customWrittenItems: Array.isArray(parsed.customWrittenItems) ? parsed.customWrittenItems : [],
      updatedAt: Number(parsed.updatedAt) || undefined,
    };
  } catch {
    return null;
  }
}

export function clearCustomMenuDraft(businessKey: string): void {
  if (typeof window === "undefined" || !businessKey) return;
  try {
    window.localStorage.removeItem(getCustomMenuDraftKey(businessKey));
  } catch {
    // Ignore
  }
}

export function savePendingMenuReturn(returnPath: string, businessKey: string): void {
  if (typeof window === "undefined" || !isSafeInternalPath(returnPath)) return;
  try {
    window.localStorage.setItem(
      PENDING_RETURN_KEY,
      JSON.stringify({ returnPath, businessKey, ts: Date.now() })
    );
  } catch {
    // Ignore
  }
}

export function getPendingMenuReturnData(
  isBusinessAccount?: boolean
): { returnPath: string; businessKey: string } | null {
  if (typeof window === "undefined" || isBusinessAccount) return null;
  try {
    const raw = window.localStorage.getItem(PENDING_RETURN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const ts = Number(parsed?.ts) || 0;
    if (Date.now() - ts > RETURN_MAX_AGE_MS) {
      window.localStorage.removeItem(PENDING_RETURN_KEY);
      return null;
    }
    if (!isSafeInternalPath(parsed?.returnPath)) return null;
    return {
      returnPath: parsed.returnPath,
      businessKey: typeof parsed?.businessKey === "string" ? parsed.businessKey : "",
    };
  } catch {
    return null;
  }
}

export function getValidPendingMenuReturn(isBusinessAccount?: boolean): string | null {
  return getPendingMenuReturnData(isBusinessAccount)?.returnPath || null;
}

export function clearPendingMenuReturn(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_RETURN_KEY);
  } catch {
    // Ignore
  }
}
