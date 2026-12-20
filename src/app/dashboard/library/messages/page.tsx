"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FiBell,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiRefreshCw,
  FiArrowRight,
  FiBookOpen,
  FiAlertCircle,
  FiRotateCcw,
  FiEye,
  FiFileText,
} from "react-icons/fi";
import type {
  AdminQueueBookItem,
  DashboardNotificationItem,
} from "@/features/library/review-workflow.types";

type QueueTab = "resubmitted" | "awaiting_revision";

interface NotificationsApiResponse {
  role: string;
  isAdmin: boolean;
  notifications: DashboardNotificationItem[];
  unreadCount: number;
  queue: {
    resubmitted: AdminQueueBookItem[];
    awaitingRevision: AdminQueueBookItem[];
  } | null;
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function LibraryNotificationsPage() {
  const router = useRouter();
  const [data, setData] = useState<NotificationsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<QueueTab>("resubmitted");
  const [markingAll, setMarkingAll] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch("/api/library/notifications", {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Failed to load notifications.");
      }
      setData(json as NotificationsApiResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load notifications."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleMarkRead = async (notif: DashboardNotificationItem) => {
    if (!notif.isRead) {
      setData((prev) =>
        prev
          ? {
            ...prev,
            unreadCount: Math.max(0, prev.unreadCount - 1),
            notifications: prev.notifications.map((n) =>
              n.id === notif.id ? { ...n, isRead: true } : n
            ),
          }
          : prev
      );
      fetch("/api/library/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [notif.id] }),
      }).catch(() => { });
    }
    if (notif.link) {
      router.push(notif.link);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      setMarkingAll(true);
      await fetch("/api/library/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      setData((prev) =>
        prev
          ? {
            ...prev,
            unreadCount: 0,
            notifications: prev.notifications.map((n) => ({
              ...n,
              isRead: true,
            })),
          }
          : prev
      );
    } finally {
      setMarkingAll(false);
    }
  };

  const resubmittedList = data?.queue?.resubmitted ?? [];
  const awaitingList = data?.queue?.awaitingRevision ?? [];
  const activeQueue =
    activeTab === "resubmitted" ? resubmittedList : awaitingList;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs text-[#6B7280]">
            {data?.isAdmin ? (
              <Link
                href="/dashboard/library"
                className="hover:text-[#111111] transition-colors"
              >
                Library
              </Link>
            ) : (
              <span>Author Portal</span>
            )}
            <span>&gt;</span>
            <span className="font-semibold text-[#111111]">Notifications</span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-syne text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111111]">
              {data?.isAdmin
                ? "Admin Review Notifications"
                : "Author Notifications"}
            </h1>
            {data && data.unreadCount > 0 && (
              <span className="rounded-full border border-[#FCD9CE] bg-[#FFF3EE] px-3 py-1 text-xs font-bold text-[#E8785A]">
                {data.unreadCount} Unread
              </span>
            )}
          </div>
          <p className="mt-1 text-xs sm:text-sm text-[#6B7280]">
            {data?.isAdmin
              ? "Track resubmitted manuscripts ready for re-review and books awaiting author revisions."
              : "Review revision requests and publishing updates from the editorial team."}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {data?.isAdmin && (
            <Link
              href="/dashboard/library/books"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#374151] hover:bg-[#FAFAFB] transition-colors"
            >
              <FiBookOpen className="h-3.5 w-3.5 text-[#006A61]" />
              <span>New Submissions (Books)</span>
            </Link>
          )}
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#374151] hover:bg-[#FAFAFB] transition-colors cursor-pointer disabled:opacity-50"
          >
            <FiRefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#E8785A]" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <FiAlertCircle className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ADMIN SECTION: Resubmitted & Awaiting Revision Queue (ONLY these 2 tabs per Section 1) */}
      {data?.isAdmin && (
        <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
          {/* Tabs Bar */}
          <div className="flex flex-col gap-3 border-b border-[#F0F0F2] bg-[#FAFAFB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setActiveTab("resubmitted")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${activeTab === "resubmitted"
                    ? "bg-[#111111] text-white shadow-xs"
                    : "border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F8FAFC]"
                  }`}
              >
                <FiRotateCcw className="h-3.5 w-3.5" />
                <span>Resubmitted</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${activeTab === "resubmitted"
                      ? "bg-[#E8785A] text-white"
                      : "bg-[#FFF3EE] text-[#E8785A]"
                    }`}
                >
                  {resubmittedList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("awaiting_revision")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${activeTab === "awaiting_revision"
                    ? "bg-[#111111] text-white shadow-xs"
                    : "border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F8FAFC]"
                  }`}
              >
                <FiClock className="h-3.5 w-3.5" />
                <span>Awaiting Revision</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${activeTab === "awaiting_revision"
                      ? "bg-blue-500 text-white"
                      : "bg-blue-50 text-blue-700"
                    }`}
                >
                  {awaitingList.length}
                </span>
              </button>
            </div>

            <span className="text-[11px] text-[#6B7280]">
              New first-time submissions remain in the{" "}
              <Link
                href="/dashboard/library/books"
                className="font-semibold text-[#006A61] underline hover:text-[#E8785A]"
              >
                Books
              </Link>{" "}
              page.
            </span>
          </div>

          {/* Queue Table */}
          {loading ? (
            <div className="p-8 text-center text-xs text-[#6B7280]">
              Loading follow-up queue...
            </div>
          ) : activeQueue.length === 0 ? (
            <div className="p-12 text-center space-y-1.5">
              <FiCheckCircle className="mx-auto h-8 w-8 text-[#006A61]" />
              <p className="font-syne text-sm font-bold text-[#111111]">
                {activeTab === "resubmitted"
                  ? "No resubmitted books right now"
                  : "No books awaiting author revision"}
              </p>
              <p className="text-xs text-[#6B7280]">
                {activeTab === "resubmitted"
                  ? "When an author submits revised changes, the new version will appear here."
                  : "All revision requests have either been resubmitted or resolved."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F0F0F2] bg-[#FAFAFB] text-[10px] uppercase tracking-wider text-[#6B7280]">
                    <th className="px-5 py-3 font-bold">Book</th>
                    <th className="px-4 py-3 font-bold">Version</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold">
                      {activeTab === "resubmitted"
                        ? "Author Notes & Submitted"
                        : "Admin Notes & Waiting Time"}
                    </th>
                    <th className="px-5 py-3 text-right font-bold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F2] text-[#374151]">
                  {activeQueue.map((item) => (
                    <tr
                      key={item.bookId}
                      onClick={() =>
                        router.push(`/dashboard/library/reviews/${item.bookId}`)
                      }
                      className="cursor-pointer transition-colors hover:bg-[#FAFAFB]"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {item.coverImage ? (
                            <img
                              src={item.coverImage}
                              alt={item.title}
                              className="h-12 w-9 shrink-0 rounded-lg border border-[#E5E7EB] object-cover"
                            />
                          ) : (
                            <div className="flex h-12 w-9 shrink-0 items-center justify-center rounded-lg bg-[#063940] text-white">
                              <FiBookOpen className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-syne text-sm font-bold text-[#111111]">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-[#6B7280]">
                              {item.authorName} · {item.categoryName}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 font-mono text-xs font-bold text-[#111111]">
                          v{item.versionNumber}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        {item.bucket === "resubmitted" ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#FCD9CE] bg-[#FFF3EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#E8785A]">
                            <FiRotateCcw className="h-3 w-3" />
                            Resubmitted
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                            <FiClock className="h-3 w-3" />
                            Awaiting Revision
                          </span>
                        )}
                      </td>

                      <td className="max-w-md px-4 py-3.5">
                        {item.bucket === "resubmitted" ? (
                          <div className="space-y-0.5">
                            <p className="line-clamp-2 text-xs text-[#111111]">
                              {item.authorNotes ||
                                "Author submitted updated manuscript."}
                            </p>
                            <p className="font-mono text-[10px] text-[#9CA3AF]">
                              Resubmitted: {formatDateTime(item.submittedAt)} ·{" "}
                              {item.reviewCount} prior review(s)
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <p className="line-clamp-2 text-xs text-[#111111]">
                              {item.latestAdminNotes || "Revision requested"}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#9CA3AF]">
                              <span>
                                Sent: {formatDateTime(item.notesSentAt)}
                              </span>
                              <span>·</span>
                              <span>
                                Updated: {formatDateTime(item.updatedAt)}
                              </span>
                              {item.waitingDuration && (
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700">
                                  {item.waitingDuration}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(
                              `/dashboard/library/reviews/${item.bookId}`
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${item.bucket === "resubmitted"
                              ? "bg-[#111111] text-white hover:bg-[#E8785A]"
                              : "border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#FAFAFB]"
                            }`}
                        >
                          {item.bucket === "resubmitted" ? (
                            <>
                              <FiFileText className="h-3.5 w-3.5" />
                              <span>Review</span>
                            </>
                          ) : (
                            <>
                              <FiEye className="h-3.5 w-3.5" />
                              <span>View</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* DASHBOARD NOTIFICATIONS FEED (Both Admin & Author) */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="flex items-center justify-between gap-3 border-b border-[#F0F0F2] bg-[#FAFAFB] px-5 py-4">
          <div className="flex items-center gap-2">
            <FiBell className="h-4 w-4 text-[#E8785A]" />
            <h2 className="font-syne text-sm font-bold text-[#111111]">
              Dashboard Notifications
            </h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-[#6B7280]">
              {data?.notifications.length ?? 0}
            </span>
          </div>

          {(data?.unreadCount ?? 0) > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={markingAll}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#006A61] hover:text-[#E8785A] transition-colors cursor-pointer disabled:opacity-50"
            >
              <FiCheck className="h-3.5 w-3.5" />
              <span>Mark all as read</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-[#6B7280]">
            Loading notifications...
          </div>
        ) : !data || data.notifications.length === 0 ? (
          <div className="p-10 text-center space-y-1">
            <FiBell className="mx-auto h-7 w-7 text-[#9CA3AF]" />
            <p className="font-syne text-sm font-bold text-[#111111]">
              No notifications yet
            </p>
            <p className="text-xs text-[#6B7280]">
              Updates about book submissions, revision requests, and approvals
              will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F0F0F2]">
            {data.notifications.map((notif) => (
              <div
                key={notif.id}
                onClick={() => handleMarkRead(notif)}
                className={`flex flex-col gap-3 px-5 py-4 transition-colors cursor-pointer sm:flex-row sm:items-center sm:justify-between ${notif.isRead
                    ? "bg-white hover:bg-[#FAFAFB]"
                    : "bg-[#FFF8F6] hover:bg-[#FFF3EE]"
                  }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${notif.isRead ? "bg-slate-200" : "bg-[#E8785A]"
                      }`}
                  />
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-syne text-sm font-bold text-[#111111]">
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
                      {notif.metadata?.versionNumber && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#374151]">
                          v{notif.metadata.versionNumber}
                        </span>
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
                      {formatDateTime(notif.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-start sm:self-center flex-wrap">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMarkRead(notif);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#E8785A] transition-colors cursor-pointer"
                  >
                    <span>
                      {notif.metadata?.ctaLabel ||
                        (data.isAdmin ? "Review Book" : "View Book")}
                    </span>
                    <FiArrowRight className="h-3.5 w-3.5" />
                  </button>
                  {notif.metadata?.secondaryLink && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(notif.metadata.secondaryLink!);
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#E8785A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#D96948] transition-colors cursor-pointer"
                    >
                      <span>
                        {notif.metadata.secondaryCtaLabel || "Edit & Resubmit"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
