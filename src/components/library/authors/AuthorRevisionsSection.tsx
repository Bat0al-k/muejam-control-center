"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FiMessageSquare,
  FiSend,
  FiInbox,
  FiBell,
  FiBookOpen,
  FiArrowRight,
  FiRefreshCw,
} from "react-icons/fi";
import type { AuthorBookItem } from "@/features/library/library.types";
import type { DashboardNotificationItem } from "@/features/library/review-workflow.types";

const ISSUE_CATEGORIES = [
  "Format & Layout",
  "Typo / Grammar",
  "Cover Image",
  "Content Policy",
  "Missing Chapters",
];

function formatNotifDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AuthorRevisionsSection({
  authorName,
  books,
  isAuthorView = false,
}: {
  authorName: string;
  books: AuthorBookItem[];
  isAuthorView?: boolean;
}) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<DashboardNotificationItem[]>(
    []
  );
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const loadAuthorNotifications = useCallback(async () => {
    if (!isAuthorView) return;
    try {
      setLoadingNotifs(true);
      const res = await fetch("/api/library/notifications", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.notifications)) {
        const ownBookIds = new Set(books.map((b) => b.id));
        const filtered = (json.notifications as DashboardNotificationItem[]).filter(
          (n) => {
            const bookId = n.metadata?.bookId;
            return !bookId || ownBookIds.size === 0 || ownBookIds.has(bookId);
          }
        );
        setNotifications(filtered);
        setUnreadCount(filtered.filter((n) => !n.isRead).length);
      }
    } catch {
      // Ignore network error
    } finally {
      setLoadingNotifs(false);
    }
  }, [isAuthorView, books]);

  useEffect(() => {
    loadAuthorNotifications();
  }, [loadAuthorNotifications]);

  const handleOpenNotification = (notif: DashboardNotificationItem) => {
    if (!notif.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      fetch("/api/library/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [notif.id] }),
      }).catch(() => {});
    }
    if (notif.link) {
      router.push(notif.link);
    }
  };

  if (isAuthorView) {
    return (
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0F0F2] px-5 py-4">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF3EE] text-[#E8785A]">
              <FiBell className="h-4 w-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-syne text-base font-bold text-[#111111]">
                  Admin Messages &amp; Notifications
                </h2>
                {unreadCount > 0 && (
                  <span className="rounded-full border border-[#FCD9CE] bg-[#FFF3EE] px-2 py-0.5 text-[10px] font-bold text-[#E8785A]">
                    {unreadCount} Unread
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6B7280]">
                Revision requests, approvals, and editorial updates from the admin team on your books.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAuthorNotifications}
              disabled={loadingNotifs}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] hover:bg-[#FAFAFB] cursor-pointer disabled:opacity-50"
            >
              <FiRefreshCw
                className={`h-3.5 w-3.5 ${loadingNotifs ? "animate-spin text-[#E8785A]" : ""}`}
              />
              <span>Refresh</span>
            </button>
            <Link
              href="/dashboard/library/messages"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#E8785A] transition-colors"
            >
              <span>All Messages</span>
              <FiArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {loadingNotifs && notifications.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6B7280]">
            Loading messages from admin...
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-10 text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-[#9CA3AF]">
              <FiInbox className="h-6 w-6" />
            </span>
            <p className="font-syne text-sm font-bold text-[#111111]">
              No admin messages yet
            </p>
            <p className="mt-1 max-w-sm text-xs text-[#6B7280]">
              When the editorial team reviews, approves, or requests changes on any of your books, their messages will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F0F0F2]">
            {notifications.slice(0, 10).map((notif) => (
              <div
                key={notif.id}
                onClick={() => handleOpenNotification(notif)}
                className={`flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between cursor-pointer transition-colors ${
                  notif.isRead
                    ? "bg-white hover:bg-[#FAFAFB]"
                    : "bg-[#FFF8F6] hover:bg-[#FFF3EE]"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#006A61]/10 text-[#006A61]">
                    <FiBookOpen className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-[#111111]">
                        {notif.title}
                      </span>
                      {notif.metadata?.statusLabel && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                            notif.metadata.statusLabel === "Changes Requested"
                              ? "bg-blue-50 text-blue-700 border-blue-200"
                              : notif.metadata.statusLabel === "Approved"
                                ? "bg-[#EAFBF1] text-[#065F46] border-[#A7F3D0]"
                                : notif.metadata.statusLabel === "Rejected"
                                  ? "bg-red-50 text-red-700 border-red-200"
                                  : "bg-[#FFF3EE] text-[#E8785A] border-[#FCD9CE]"
                          }`}
                        >
                          {notif.metadata.statusLabel}
                        </span>
                      )}
                      {!notif.isRead && (
                        <span className="h-2 w-2 rounded-full bg-[#E8785A]" />
                      )}
                    </div>
                    {notif.metadata?.bookTitle && (
                      <p className="text-xs font-semibold text-[#111111]">
                        Book: {notif.metadata.bookTitle}
                      </p>
                    )}
                    {notif.metadata?.adminNotes ? (
                      <div className="text-xs text-[#4B5563] space-y-0.5">
                        <span className="font-semibold text-[#374151] block">
                          Admin Notes:
                        </span>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {notif.metadata.adminNotes
                            .split(/\r?\n/)
                            .map((l) => l.trim().replace(/^[-•]\s*/, ""))
                            .filter(Boolean)
                            .map((line, idx) => (
                              <li key={idx}>{line}</li>
                            ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="whitespace-pre-line text-xs text-[#4B5563]">
                        {notif.body}
                      </p>
                    )}
                    <span className="block font-mono text-[10px] text-[#9CA3AF]">
                      {formatNotifDate(notif.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                  {notif.link && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[11px] font-bold text-[#006A61]">
                      <span>{notif.metadata?.ctaLabel || "View Book"}</span>
                      <FiArrowRight className="h-3 w-3" />
                    </span>
                  )}
                  {notif.metadata?.secondaryLink && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(notif.metadata.secondaryLink!);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#E8785A] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#D96948] transition-colors cursor-pointer"
                    >
                      <span>{notif.metadata.secondaryCtaLabel || "Edit & Resubmit"}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
      <div className="flex items-center justify-between gap-3 border-b border-[#F0F0F2] px-5 py-4">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl bg-[#006A61]/10 text-[#006A61]">
            <FiMessageSquare className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-syne text-base font-bold text-[#111111]">
              Admin Revision Requests
            </h2>
            <p className="text-xs text-[#6B7280]">
              Edits and change directives sent from the admin team to {authorName}.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-700">
          Coming soon
        </span>
      </div>

      <div className="grid grid-cols-1 gap-0 lg:grid-cols-5">
        {/* Composer */}
        <div className="space-y-3 border-b border-[#F0F0F2] p-5 lg:col-span-2 lg:border-b-0 lg:border-r">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
              Target book
            </label>
            <select
              disabled
              className="w-full cursor-not-allowed rounded-xl border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 text-xs text-[#6B7280]"
            >
              <option>{books.length > 0 ? books[0].title : "No books available"}</option>
            </select>
          </div>

          <div>
            <span className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
              Issue categories
            </span>
            <div className="flex flex-wrap gap-1.5">
              {ISSUE_CATEGORIES.map((c) => (
                <span
                  key={c}
                  className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-1 text-[11px] font-semibold text-[#9CA3AF]"
                >
                  {c}
                </span>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#6B7280]">
              Revision directives
            </label>
            <textarea
              disabled
              rows={4}
              placeholder="Describe the required changes for the author..."
              className="w-full cursor-not-allowed resize-none rounded-xl border border-[#E5E7EB] bg-[#FAFAFB] px-3 py-2 text-xs text-[#6B7280] placeholder:text-[#9CA3AF]"
            />
          </div>

          <button
            type="button"
            disabled
            className="flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-xl bg-[#111111] py-2.5 text-xs font-bold text-white opacity-40"
          >
            <FiSend className="h-3.5 w-3.5" />
            Send Revision Request
          </button>
        </div>

        {/* History */}
        <div className="flex flex-col items-center justify-center p-8 text-center lg:col-span-3">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-[#9CA3AF]">
            <FiInbox className="h-6 w-6" />
          </span>
          <p className="font-syne text-sm font-bold text-[#111111]">No revision requests yet</p>
          <p className="mt-1 max-w-sm text-xs text-[#6B7280]">
            Sent revision requests, their status, and author replies will appear here once the
            revision workflow is enabled.
          </p>
        </div>
      </div>
    </section>
  );
}
