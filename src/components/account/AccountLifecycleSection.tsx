"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Laptop,
  Loader2,
  LogOut,
  PauseCircle,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/i18n";

interface SessionItem {
  _id: string;
  userAgent?: string;
  ipAddress?: string;
  lastUsedAt?: string;
  createdAt?: string;
}

export function AccountLifecycleSection() {
  const router = useRouter();
  const { locale } = useI18n();
  const { currentUser, freezeAccount, deleteAccount, logoutAllDevices } = useAuth();
  const lang: "hy" | "en" | "ru" = locale === "en" || locale === "ru" ? locale : "hy";

  const hasPasswordAuth =
    !(currentUser as any)?.oauthProviders?.length ||
    !((currentUser as any)?.oauthProviders?.includes("google") && !(currentUser as any)?.hasPassword);

  // Active sessions
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);

  // Freeze modal
  const [showFreezeModal, setShowFreezeModal] = useState(false);
  const [freezePassword, setFreezePassword] = useState("");
  const [freezeConfirmText, setFreezeConfirmText] = useState("");
  const [freezing, setFreezing] = useState(false);
  const [freezeError, setFreezeError] = useState("");

  // Soft delete modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [ackCoinLoss, setAckCoinLoss] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function fetchSessions() {
      setLoadingSessions(true);
      try {
        const res = await api.get("/auth/sessions");
        if (!cancelled && res.data?.success) {
          setSessions(res.data.data || []);
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setLoadingSessions(false);
      }
    }
    if (currentUser) fetchSessions();
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  const handleLogoutAll = async () => {
    setRevokingAll(true);
    try {
      await logoutAllDevices();
      router.push("/signin");
    } finally {
      setRevokingAll(false);
    }
  };

  const handleFreezeConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFreezeError("");
    setFreezing(true);
    try {
      const res = await freezeAccount({
        password: freezePassword || undefined,
        confirmation: freezeConfirmText || "FREEZE",
      });
      if (res.success) {
        setShowFreezeModal(false);
        router.push("/signin?frozen=1");
      } else {
        setFreezeError(
          res.error ||
            (lang === "hy"
              ? "Չհաջողվեց սառեցնել հաշիվը"
              : lang === "ru"
              ? "Не удалось заморозить аккаунт"
              : "Failed to freeze account")
        );
      }
    } finally {
      setFreezing(false);
    }
  };

  const handleDeleteConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError("");
    setDeleting(true);
    try {
      const res = await deleteAccount({
        confirmation: deleteConfirmText,
        password: deletePassword || undefined,
        acknowledgeCoinLoss: ackCoinLoss,
      });
      if (res.success) {
        setShowDeleteModal(false);
        router.push("/signin?deleted=1");
      } else {
        setDeleteError(
          res.error ||
            (lang === "hy"
              ? "Չհաջողվեց ջնջել հաշիվը"
              : lang === "ru"
              ? "Не удалось удалить аккаунт"
              : "Failed to delete account")
        );
      }
    } finally {
      setDeleting(false);
    }
  };

  const coinsBalance = (currentUser as any)?.treeoCoins ?? 0;

  return (
    <div className="space-y-6 pt-4 border-t border-[hsl(var(--border))]">
      {/* Active Sessions */}
      <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/50 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
              <Laptop className="w-4 h-4 text-emerald-500" />
              {lang === "hy"
                ? "Ակտիվ սարքեր և մուտքեր"
                : lang === "ru"
                ? "Активные устройства и сеансы"
                : "Active Devices & Sessions"}
            </h3>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
              {lang === "hy"
                ? "Դիտեք Ձեր հաշվի ակտիվ մուտքերը և անվտանգության համար դուրս եկեք բոլոր սարքերից։"
                : lang === "ru"
                ? "Управляйте активными сеансами и выйдите со всех устройств для безопасности."
                : "Review signed-in sessions or sign out from all devices at once."}
            </p>
          </div>
          <button
            type="button"
            disabled={revokingAll}
            onClick={handleLogoutAll}
            className="px-3.5 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted))] text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 disabled:opacity-50"
          >
            {revokingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
            {lang === "hy"
              ? "Դուրս գալ բոլոր սարքերից"
              : lang === "ru"
              ? "Выйти со всех устройств"
              : "Sign out all devices"}
          </button>
        </div>

        {loadingSessions ? (
          <div className="text-xs text-[hsl(var(--muted-foreground))] flex items-center gap-2 py-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {lang === "hy" ? "Բեռնվում է..." : lang === "ru" ? "Загрузка..." : "Loading sessions..."}
          </div>
        ) : sessions.length === 0 ? (
          <p className="text-xs text-[hsl(var(--muted-foreground))]">
            {lang === "hy"
              ? "Ընթացիկ ակտիվ սեսիա"
              : lang === "ru"
              ? "Текущий активный сеанс"
              : "Current active session"}
          </p>
        ) : (
          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {sessions.slice(0, 5).map((s) => (
              <div
                key={s._id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[hsl(var(--border))]/70 bg-[hsl(var(--card))] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[hsl(var(--foreground))] truncate">
                    {s.userAgent || "Web Browser Session"}
                  </p>
                  <p className="text-[11px] text-[hsl(var(--muted-foreground))]">
                    {s.ipAddress || "IP hidden"} •{" "}
                    {s.lastUsedAt || s.createdAt
                      ? new Date(s.lastUsedAt || s.createdAt!).toLocaleDateString()
                      : "Active"}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-3 h-3" />
                  {lang === "hy" ? "Ակտիվ" : lang === "ru" ? "Активно" : "Active"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Freeze Account (30 days, coins preserved) */}
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-amber-700 dark:text-amber-400 flex items-center gap-2">
            <PauseCircle className="w-4 h-4" />
            {lang === "hy"
              ? "Հաշվի ժամանակավոր սառեցում (30 օր)"
              : lang === "ru"
              ? "Временная заморозка аккаунта (30 дней)"
              : "Temporary Account Freeze (30 days)"}
          </h3>
          <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
            {lang === "hy"
              ? "Հաշիվը և Ձեր բիզնեսները ժամանակավորապես թաքցվում են։ 30 օր անց հաշիվը ավտոմատ կվերականգնվի (կամ ավելի վաղ՝ մուտք գործելիս)։ Ձեր Treeo միավորները (Coins) լրիվ պահպանվում են։"
              : lang === "ru"
              ? "Аккаунт и ваши компании временно скрываются. Через 30 дней доступ восстановится автоматически (или раньше при входе). Ваши Treeo Coins полностью сохраняются."
              : "Your profile and businesses are temporarily hidden for up to 30 days and automatically reactivated afterwards (or sooner when you sign in). Your Treeo Coins are safely preserved."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFreezeError("");
            setFreezePassword("");
            setFreezeConfirmText("");
            setShowFreezeModal(true);
          }}
          className="px-4 py-2 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold shrink-0 transition-colors"
        >
          {lang === "hy" ? "Սառեցնել հաշիվը" : lang === "ru" ? "Заморозить" : "Freeze Account"}
        </button>
      </div>

      {/* Delete Account (Coins Zeroed Immediately + 30d Recovery) */}
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1.5">
          <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            {lang === "hy"
              ? "Ջնջել հաշիվը (30-օրյա վերականգնման հնարավորությամբ)"
              : lang === "ru"
              ? "Удаление аккаунта (восстановление в течение 30 дней)"
              : "Delete Account (30-Day Recovery Window)"}
          </h3>
          <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
            {lang === "hy"
              ? "ՈՒՇԱԴՐՈՒԹՅՈՒՆ․ Հաշիվը ջնջելու դեպքում Ձեր կուտակած բոլոր Treeo միավորները (Coins) անհապաղ և անվերադարձ զրոյացվում են։ Հաշիվը կարող եք վերականգնել 30 օրվա ընթացքում մուտք գործելով, որից հետո տվյալները վերջնականապես կջնջվեն։"
              : lang === "ru"
              ? "ВНИМАНИЕ: При удалении аккаунта все ваши баллы (Treeo Coins) мгновенно и безвозвратно обнуляются. Вы сможете восстановить доступ в течение 30 дней (без возврата баллов), после чего данные будут удалены навсегда."
              : "WARNING: Deleting your account immediately and permanently resets your Treeo Coins balance to 0. You may restore your account within 30 days by signing back in (Coins will remain 0), after which all data is permanently purged."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDeleteError("");
            setDeletePassword("");
            setDeleteConfirmText("");
            setAckCoinLoss(false);
            setShowDeleteModal(true);
          }}
          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 flex items-center gap-1.5 transition-colors shadow-sm"
        >
          <Trash2 className="w-3.5 h-3.5" />
          {lang === "hy" ? "Ջնջել հաշիվը" : lang === "ru" ? "Удалить аккаунт" : "Delete Account"}
        </button>
      </div>

      {/* Freeze Modal */}
      {showFreezeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleFreezeConfirm}
            className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-[hsl(var(--card))] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[hsl(var(--border))]">
              <h4 className="font-bold text-sm text-amber-600 dark:text-amber-400 flex items-center gap-2">
                <PauseCircle className="w-4 h-4" />
                {lang === "hy"
                  ? "Հաստատել հաշվի սառեցումը"
                  : lang === "ru"
                  ? "Подтвердить заморозку"
                  : "Confirm Account Freeze"}
              </h4>
              <button type="button" onClick={() => setShowFreezeModal(false)} className="p-1 opacity-70 hover:opacity-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
              <Coins className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {lang === "hy"
                  ? `Ձեր ${coinsBalance} Treeo միավորները կպահպանվեն, և 30 օր հետո հաշիվը ավտոմատ կվերականգնվի։`
                  : lang === "ru"
                  ? `Ваши ${coinsBalance} Treeo Coins будут сохранены, а через 30 дней аккаунт автоматически восстановится.`
                  : `Your ${coinsBalance} Treeo Coins will be preserved, and your account automatically reactivates in 30 days.`}
              </span>
            </div>

            {hasPasswordAuth ? (
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {lang === "hy" ? "Մուտքագրեք գաղտնաբառը" : lang === "ru" ? "Введите пароль" : "Enter your password"}
                </label>
                <input
                  type="password"
                  required
                  value={freezePassword}
                  onChange={(e) => setFreezePassword(e.target.value)}
                  className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm outline-none focus:border-amber-500"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {lang === "hy" ? "Գրեք FREEZE՝ հաստատելու համար" : "Type FREEZE to confirm"}
                </label>
                <input
                  type="text"
                  required
                  value={freezeConfirmText}
                  onChange={(e) => setFreezeConfirmText(e.target.value)}
                  placeholder="FREEZE"
                  className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm font-mono outline-none focus:border-amber-500"
                />
              </div>
            )}

            {freezeError && <p className="text-xs text-rose-500 font-medium">{freezeError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowFreezeModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium hover:bg-[hsl(var(--muted))]"
              >
                {lang === "hy" ? "Չեղարկել" : lang === "ru" ? "Отмена" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={freezing}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {freezing ? "..." : lang === "hy" ? "Սառեցնել 30 օրով" : lang === "ru" ? "Заморозить" : "Freeze 30 Days"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Soft Delete Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleDeleteConfirm}
            className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[hsl(var(--card))] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[hsl(var(--border))]">
              <h4 className="font-bold text-sm text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                {lang === "hy"
                  ? "Ջնջել հաշիվը"
                  : lang === "ru"
                  ? "Удаление аккаунта"
                  : "Delete Account"}
              </h4>
              <button type="button" onClick={() => setShowDeleteModal(false)} className="p-1 opacity-70 hover:opacity-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-1.5">
              <p className="font-bold flex items-center gap-1.5">
                <Coins className="w-4 h-4 shrink-0" />
                {lang === "hy"
                  ? `Ձեր ${coinsBalance} Treeo միավորները (Coins) անհապաղ զրոյացվելու են։`
                  : lang === "ru"
                  ? `Ваши ${coinsBalance} Treeo Coins будут мгновенно обнулены.`
                  : `Your ${coinsBalance} Treeo Coins will be immediately and permanently set to 0.`}
              </p>
              <p className="opacity-90">
                {lang === "hy"
                  ? "Կարող եք վերականգնել հաշիվը 30 օրվա ընթացքում մուտք գործելով (առանց միավորների վերադարձի)։ 30 օր անց հաշիվը վերջնականապես կջնջվի։"
                  : lang === "ru"
                  ? "Вы можете восстановить аккаунт в течение 30 дней при входе (баллы не восстанавливаются). После 30 дней данные будут окончательно стерты."
                  : "You can restore your account within 30 days by logging in again (Coins cannot be restored). After 30 days your data is permanently erased."}
              </p>
            </div>

            <label className="flex items-start gap-2 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={ackCoinLoss}
                onChange={(e) => setAckCoinLoss(e.target.checked)}
                className="mt-0.5 rounded border-[hsl(var(--border))]"
                required
              />
              <span className="text-[hsl(var(--foreground))]">
                {lang === "hy"
                  ? "Ես հասկանում եմ, որ իմ բոլոր Treeo միավորները անվերադարձ զրոյացվելու են։"
                  : lang === "ru"
                  ? "Я понимаю, что все мои Treeo Coins будут безвозвратно обнулены."
                  : "I understand that all of my Treeo Coins will be permanently zeroed."}
              </span>
            </label>

            {hasPasswordAuth && (
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {lang === "hy" ? "Գաղտնաբառ" : lang === "ru" ? "Пароль" : "Password"}
                </label>
                <input
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm outline-none focus:border-rose-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1">
                {lang === "hy"
                  ? "Հաստատելու համար գրեք DELETE"
                  : lang === "ru"
                  ? "Для подтверждения введите DELETE"
                  : "Type DELETE to confirm"}
              </label>
              <input
                type="text"
                required
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm font-mono font-bold outline-none focus:border-rose-500"
              />
            </div>

            {deleteError && <p className="text-xs text-rose-500 font-medium">{deleteError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium hover:bg-[hsl(var(--muted))]"
              >
                {lang === "hy" ? "Չեղարկել" : lang === "ru" ? "Отмена" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={deleting || !ackCoinLoss || deleteConfirmText !== "DELETE"}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-40"
              >
                {deleting
                  ? "..."
                  : lang === "hy"
                  ? "Հաստատել ջնջումը"
                  : lang === "ru"
                  ? "Подтвердить удаление"
                  : "Confirm Deletion"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
