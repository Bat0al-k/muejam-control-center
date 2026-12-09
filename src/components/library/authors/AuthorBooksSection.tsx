"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FiBookOpen,
  FiCheckCircle,
  FiClock,
  FiAlertCircle,
  FiXCircle,
  FiEdit3,
  FiEdit2,
  FiTrash2,
  FiSend,
  FiEye,
  FiSearch,
  FiLoader,
} from "react-icons/fi";
import type { AuthorBookItem, SubmissionStatus } from "@/features/library/library.types";

type BookFilter = "all" | "published" | "pending" | "changes" | "drafts" | "rejected";

const FILTERS: { id: BookFilter; label: string; match?: SubmissionStatus }[] = [
  { id: "all", label: "All" },
  { id: "published", label: "Published", match: "Approved" },
  { id: "pending", label: "Pending", match: "Pending Review" },
  { id: "changes", label: "Changes", match: "Changes Requested" },
  { id: "drafts", label: "Drafts", match: "Draft" },
  { id: "rejected", label: "Rejected", match: "Rejected" },
];

export function BookStatusPill({ status }: { status: SubmissionStatus }) {
  const map: Record<SubmissionStatus, { cls: string; icon: typeof FiClock; label: string }> = {
    Approved: {
      cls: "bg-[#EAFBF1] text-[#065F46] border-[#A7F3D0]",
      icon: FiCheckCircle,
      label: "Published",
    },
    "Pending Review": {
      cls: "bg-[#FFF3EE] text-[#E8785A] border-[#FCD9CE]",
      icon: FiClock,
      label: "Pending Review",
    },
    "Changes Requested": {
      cls: "bg-blue-50 text-blue-700 border-blue-200",
      icon: FiAlertCircle,
      label: "Changes Requested",
    },
    Rejected: {
      cls: "bg-red-50 text-red-700 border-red-200",
      icon: FiXCircle,
      label: "Rejected",
    },
    Draft: {
      cls: "bg-slate-100 text-slate-700 border-slate-200",
      icon: FiEdit3,
      label: "Draft",
    },
  };
  const s = map[status];
  const Icon = s.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${s.cls}`}
    >
      <Icon className="h-3 w-3" />
      {s.label}
    </span>
  );
}

function BookCover({ book }: { book: AuthorBookItem }) {
  if (book.coverImageUrl) {
    return (
      <div className="h-[64px] w-[46px] shrink-0 overflow-hidden rounded-lg border border-[#E5E7EB] bg-slate-100 shadow-2xs">
        <img src={book.coverImageUrl} alt={book.title} className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div className="flex h-[64px] w-[46px] shrink-0 flex-col justify-between overflow-hidden rounded-lg border border-[#006A61]/40 bg-gradient-to-br from-[#063940] via-[#0B5560] to-[#041F24] p-1 shadow-2xs">
      <span className="line-clamp-3 rounded bg-white/95 px-1 py-0.5 text-[6px] font-extrabold leading-tight text-[#063940]">
        {book.title}
      </span>
      <FiBookOpen className="mx-auto h-3 w-3 text-[#A7F3D0]" />
    </div>
  );
}

interface AuthorBooksSectionProps {
  books: AuthorBookItem[];
  onBooksChange: (books: AuthorBookItem[]) => void;
  title?: string;
  subtitle?: string;
  canManage?: boolean;
}

export function AuthorBooksSection({
  books,
  onBooksChange,
  title = "Author Books",
  subtitle = "All manuscripts linked to this author, with their publishing status.",
  canManage = true,
}: AuthorBooksSectionProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<BookFilter>("all");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AuthorBookItem | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = FILTERS.find((f) => f.id === filter)?.match;
    return books.filter((b) => {
      if (match && b.status !== match) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q)
      );
    });
  }, [books, filter, query]);

  const flash = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4500);
  };

  const handlePublish = async (book: AuthorBookItem) => {
    try {
      setBusyId(book.id);
      const res = await fetch(`/api/library/books/${encodeURIComponent(book.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "approved" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || "Failed to publish book.");

      onBooksChange(
        books.map((b) =>
          b.id === book.id ? { ...b, status: "Approved", rawStatus: "approved" } : b
        )
      );
      flash("success", `"${book.title}" is now published.`);
    } catch (err) {
      flash("error", err instanceof Error ? err.message : "Failed to publish book.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (book: AuthorBookItem) => {
    try {
      setBusyId(book.id);
      const res = await fetch(`/api/library/books/${encodeURIComponent(book.id)}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || json.message || "Failed to delete book.");

      onBooksChange(books.filter((b) => b.id !== book.id));
      flash("success", `"${book.title}" was deleted.`);
    } catch (err) {
      flash("error", err instanceof Error ? err.message : "Failed to delete book.");
    } finally {
      setBusyId(null);
      setConfirmDelete(null);
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#F0F0F2] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF3EE] text-[#E8785A]">
            <FiBookOpen className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-syne text-base font-bold text-[#111111]">{title}</h2>
              <span className="rounded-full border border-[#E5E7EB] bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-[#6B7280]">
                {books.length}
              </span>
            </div>
            <p className="text-xs text-[#6B7280]">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] p-1 text-xs font-semibold">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 transition-colors ${filter === f.id
                    ? "bg-[#111111] text-white shadow-2xs"
                    : "text-[#6B7280] hover:text-[#111111]"
                  }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-56">
            <FiSearch className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#9CA3AF]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search books..."
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] py-2 pl-8 pr-3 text-xs text-[#111111] outline-none transition-all focus:border-[#E8785A] focus:bg-white"
            />
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`mx-5 mt-4 rounded-xl border px-4 py-2.5 text-xs font-semibold ${feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
            }`}
        >
          {feedback.text}
        </div>
      )}

      {books.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <FiBookOpen className="mx-auto mb-2 h-8 w-8 text-[#9CA3AF]" />
          <p className="font-syne text-sm font-bold text-[#111111]">No books yet</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            This author hasn&apos;t created any books on the platform.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-[#6B7280]">
          No books match the current filter.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#F0F0F2] bg-[#FAFAFB] text-[10px] uppercase tracking-wider text-[#6B7280]">
                <th className="px-5 py-3 font-bold">Book</th>
                <th className="px-4 py-3 font-bold">Chapters</th>
                <th className="px-4 py-3 font-bold">Pages</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold">Last Updated</th>
                <th className="px-5 py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F2] text-[#374151]">
              {filtered.map((book) => {
                const busy = busyId === book.id;
                return (
                  <tr key={book.id} className="transition-colors hover:bg-[#FAFAFB]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <BookCover book={book} />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => router.push(`/dashboard/library/books/${book.id}`)}
                            className="block max-w-[280px] cursor-pointer truncate text-left text-sm font-bold text-[#111111] transition-colors hover:text-[#E8785A]"
                            title={book.title}
                          >
                            {book.title}
                          </button>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#6B7280]">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#374151]">
                              {book.category}
                            </span>
                            <span className="font-mono text-[#9CA3AF]">ISBN {book.isbn}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#111111]">
                      {book.chapterCount}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#111111]">
                      {book.pageCount}
                    </td>
                    <td className="px-4 py-3">
                      <BookStatusPill status={book.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="font-semibold text-[#111111]">{book.lastUpdated}</div>
                      <div className="font-mono text-[10px] text-[#9CA3AF]">
                        {book.lastUpdatedAgo}
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title="Open reader"
                          onClick={() => router.push(`/dashboard/library/books/${book.id}`)}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#374151] transition-colors hover:bg-[#FAFAFB]"
                        >
                          <FiEye className="h-3.5 w-3.5" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              title="Edit book"
                              onClick={() => router.push(`/dashboard/library/reviews/${book.id}`)}
                              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#e8b45a59] bg-[#e8b45a]/10 text-[#d99a2b] transition-colors hover:bg-[#e8b45a35]"
                            >
                              <FiEdit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={book.status === "Approved" ? "Already published" : "Publish"}
                              disabled={busy || book.status === "Approved"}
                              onClick={() => handlePublish(book)}
                              className="flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[#006A61] px-2.5 text-[11px] font-bold text-white transition-colors hover:bg-[#065F46] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {busy ? (
                                <FiLoader className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <FiSend className="h-3.5 w-3.5" />
                              )}
                              Publish
                            </button>
                            <button
                              type="button"
                              title="Delete book"
                              disabled={busy}
                              onClick={() => setConfirmDelete(book)}
                              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-red-50/70 text-red-600 transition-colors hover:bg-red-100 disabled:opacity-40"
                            >
                              <FiTrash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <FiTrash2 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-syne text-base font-bold text-[#111111]">Delete book?</h3>
                <p className="mt-1 text-xs text-[#6B7280]">
                  &quot;{confirmDelete.title}&quot; will be permanently removed from the library.
                  This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                disabled={busyId === confirmDelete.id}
                className="cursor-pointer rounded-xl border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#374151] hover:bg-[#FAFAFB]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDelete)}
                disabled={busyId === confirmDelete.id}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busyId === confirmDelete.id && <FiLoader className="h-3.5 w-3.5 animate-spin" />}
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
