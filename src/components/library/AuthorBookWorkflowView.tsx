"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  FiArrowLeft,
  FiAlertCircle,
  FiCheckCircle,
  FiClock,
  FiEdit2,
  FiBookOpen,
  FiSend,
  FiLock,
  FiSave,
  FiPlus,
  FiX,
  FiLoader,
  FiFileText,
  FiLayers,
  FiUploadCloud,
} from "react-icons/fi";
import type {
  BookWorkflowDetails,
  ChapterSnapshotItem,
  SubmissionWorkflowStatus,
} from "@/features/library/review-workflow.types";

function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function StatusBadge({ status }: { status: SubmissionWorkflowStatus | string }) {
  const s = status.toLowerCase();
  if (s === "approved" || s === "published") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#EAFBF1] px-2.5 py-0.5 text-xs font-semibold text-[#065F46]">
        <FiCheckCircle className="h-3.5 w-3.5 text-[#0ea472]" />
        Approved / Published
      </span>
    );
  }
  if (s === "changes_requested" || s === "edit_requested") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
        <FiAlertCircle className="h-3.5 w-3.5 text-blue-600" />
        Changes Requested
      </span>
    );
  }
  if (s === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
        <FiX className="h-3.5 w-3.5 text-red-600" />
        Rejected
      </span>
    );
  }
  if (s === "draft") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
        Draft
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#FCD9CE] bg-[#FFF3EE] px-2.5 py-0.5 text-xs font-semibold text-[#E8785A]">
      <FiClock className="h-3.5 w-3.5 text-[#E8785A]" />
      Pending
    </span>
  );
}

export function AuthorBookWorkflowView({ bookId }: { bookId: string }) {
  const searchParams = useSearchParams();
  const autoOpenedEditRef = useRef(false);
  const manuscriptFileInputRef = useRef<HTMLInputElement>(null);

  const [data, setData] = useState<BookWorkflowDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);

  // Edit & Resubmit Draft state
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftCategoryId, setDraftCategoryId] = useState("");
  const [draftCoverImage, setDraftCoverImage] = useState("");
  const [draftAuthorNotes, setDraftAuthorNotes] = useState("");
  const [draftChapters, setDraftChapters] = useState<ChapterSnapshotItem[]>([]);
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const draftStorageKey = `author_book_draft_${bookId}`;

  const flash = (type: "success" | "error" | "info", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const loadWorkflow = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await fetch(
        `/api/library/books/${encodeURIComponent(bookId)}/workflow`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Failed to load book details.");
      }
      const details = json as BookWorkflowDetails;
      setData(details);
      setSelectedVersion((prev) => prev ?? details.currentVersion);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load book details."
      );
    } finally {
      setLoading(false);
    }
  }, [bookId]);

  useEffect(() => {
    loadWorkflow();
  }, [loadWorkflow]);

  // Auto-open Edit & Resubmit when navigated via ?edit=1 from Dashboard Notification or Email
  useEffect(() => {
    if (
      !autoOpenedEditRef.current &&
      data &&
      data.canAuthorEdit &&
      searchParams?.get("edit") === "1"
    ) {
      autoOpenedEditRef.current = true;
      setDraftTitle(data.book.title);
      setDraftDescription(data.book.description);
      setDraftCategoryId(data.book.categoryId ?? "");
      setDraftCoverImage(data.book.coverImage ?? "");
      setDraftAuthorNotes("");
      setDraftChapters(
        data.liveChapters.length > 0
          ? data.liveChapters
          : [{ chapter_num: 1, title: "Chapter 1", paragraphs: [""] }]
      );
      setIsEditing(true);
    }
  }, [data, searchParams]);

  const startEditMode = () => {
    if (!data || !data.canAuthorEdit) return;

    // Restore unsaved local draft if present (Section 9: Draft keeps book in Awaiting Revision)
    try {
      const saved = localStorage.getItem(draftStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        setDraftTitle(parsed.title ?? data.book.title);
        setDraftDescription(parsed.description ?? data.book.description);
        setDraftCategoryId(parsed.categoryId ?? data.book.categoryId ?? "");
        setDraftCoverImage(parsed.coverImage ?? data.book.coverImage ?? "");
        setDraftAuthorNotes(parsed.authorNotes ?? "");
        setDraftChapters(
          Array.isArray(parsed.chapters) && parsed.chapters.length > 0
            ? parsed.chapters
            : data.liveChapters
        );
        setIsEditing(true);
        flash("info", "Restored your saved local draft.");
        return;
      }
    } catch {
      // Ignore storage error
    }

    setDraftTitle(data.book.title);
    setDraftDescription(data.book.description);
    setDraftCategoryId(data.book.categoryId ?? "");
    setDraftCoverImage(data.book.coverImage ?? "");
    setDraftAuthorNotes("");
    setDraftChapters(
      data.liveChapters.length > 0
        ? data.liveChapters
        : [{ chapter_num: 1, title: "Chapter 1", paragraphs: [""] }]
    );
    setIsEditing(true);
  };

  const handleSaveLocalDraft = () => {
    try {
      localStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          title: draftTitle,
          description: draftDescription,
          categoryId: draftCategoryId,
          coverImage: draftCoverImage,
          authorNotes: draftAuthorNotes,
          chapters: draftChapters,
        })
      );
      flash(
        "info",
        "Draft saved locally. Click 'Submit for Review' when ready to send to the admin."
      );
    } catch {
      flash("error", "Could not save draft locally.");
    }
  };

  const handleSubmitResubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim()) {
      flash("error", "Book title is required.");
      return;
    }

    try {
      setSubmitting(true);
      let res: Response;

      if (replacementFile) {
        const formData = new FormData();
        formData.append("title", draftTitle.trim());
        formData.append("description", draftDescription.trim());
        if (draftCategoryId) formData.append("categoryId", draftCategoryId);
        if (draftCoverImage.trim()) {
          formData.append("coverImage", draftCoverImage.trim());
        }
        formData.append("authorNotes", draftAuthorNotes.trim());
        formData.append("manuscript", replacementFile);

        res = await fetch(
          `/api/library/books/${encodeURIComponent(bookId)}/resubmit`,
          {
            method: "POST",
            body: formData,
          }
        );
      } else {
        res = await fetch(
          `/api/library/books/${encodeURIComponent(bookId)}/resubmit`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: draftTitle.trim(),
              description: draftDescription.trim(),
              categoryId: draftCategoryId || null,
              coverImage: draftCoverImage.trim() || null,
              authorNotes: draftAuthorNotes.trim(),
              chapters: draftChapters,
            }),
          }
        );
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Failed to resubmit book.");
      }

      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // Ignore
      }

      setReplacementFile(null);
      setIsEditing(false);
      setSelectedVersion(json.versionNumber ?? null);
      flash(
        "success",
        `Version v${json.versionNumber} submitted for admin review!`
      );
      await loadWorkflow();
    } catch (err) {
      flash(
        "error",
        err instanceof Error ? err.message : "Failed to resubmit book."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] rounded-2xl border border-[#E5E7EB] bg-white p-12 text-center text-sm text-[#6B7280]">
        Loading book details and review history...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-4">
        <Link
          href="/dashboard/library/books"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#374151] hover:text-[#111111]"
        >
          <FiArrowLeft />
          Back to My Books
        </Link>
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {error || "Book not found."}
        </div>
      </div>
    );
  }

  const latestSubmission = data.submissions[0] ?? null;
  const activeSubmission =
    data.submissions.find((s) => s.versionNumber === selectedVersion) ??
    latestSubmission;

  const reviewsForActiveVersion = activeSubmission
    ? data.reviewCycles.filter((r) => r.submissionId === activeSubmission.id)
    : [];
  const latestReview =
    data.reviewCycles.length > 0
      ? data.reviewCycles[data.reviewCycles.length - 1]
      : null;

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 pb-12">
      {/* Top bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs text-[#6B7280]">
            <Link
              href="/dashboard/library/books"
              className="hover:text-[#111111]"
            >
              My Books
            </Link>
            <span>&gt;</span>
            <span className="font-semibold text-[#111111]">
              {data.book.title}
            </span>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-syne text-2xl sm:text-3xl font-extrabold text-[#111111]">
              {data.book.title}
            </h1>
            <span className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-[#111111]">
              v{data.currentVersion}
            </span>
            <StatusBadge
              status={latestSubmission?.status || data.book.reviewStatus}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          {data.canAuthorEdit ? (
            <button
              type="button"
              onClick={() => (isEditing ? setIsEditing(false) : startEditMode())}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8785A] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#D96948] transition-colors cursor-pointer"
            >
              <FiEdit2 className="h-3.5 w-3.5" />
              <span>{isEditing ? "Cancel Editing" : "Edit & Resubmit"}</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#6B7280]">
              <FiLock className="h-3.5 w-3.5" />
              <span>
                {latestSubmission?.status === "pending"
                  ? "Locked while Pending review"
                  : "Editing unavailable"}
              </span>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-blue-200 bg-blue-50 text-blue-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Latest Admin Revision Notes Callout */}
      {latestReview &&
        (latestSubmission?.status === "changes_requested" ||
          latestSubmission?.status === "rejected") && (
          <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 font-syne text-sm font-bold text-blue-900">
                <FiAlertCircle className="h-4 w-4 text-blue-600" />
                <span>
                  Admin Revision Notes (Review #{latestReview.reviewNumber} · v
                  {latestReview.versionNumber})
                </span>
              </div>
              <span className="font-mono text-[11px] text-blue-700">
                {formatDate(latestReview.createdAt)}
              </span>
            </div>

            {latestReview.flaggedIssues.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {latestReview.flaggedIssues.map((issue) => (
                  <span
                    key={issue}
                    className="rounded-md border border-blue-200 bg-white px-2 py-0.5 text-[10px] font-bold text-blue-700"
                  >
                    {issue}
                  </span>
                ))}
              </div>
            )}

            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm leading-relaxed text-blue-950">
              {latestReview.adminNotes
                .split(/\r?\n/)
                .map((l) => l.trim().replace(/^[-•]\s*/, ""))
                .filter(Boolean)
                .map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
            </ul>

            {data.canAuthorEdit && !isEditing && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={startEditMode}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8785A] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#D96948] transition-colors cursor-pointer"
                >
                  <FiEdit2 className="h-3.5 w-3.5" />
                  <span>Edit &amp; Resubmit</span>
                </button>
              </div>
            )}
          </section>
        )}

      {/* EDIT & RESUBMIT FORM (DRAFT EDITOR) */}
      {isEditing && data.canAuthorEdit && (
        <form
          onSubmit={handleSubmitResubmission}
          className="rounded-2xl border-2 border-[#E8785A]/40 bg-white p-6 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#F0F0F2] pb-3">
            <div>
              <h2 className="font-syne text-base font-bold text-[#111111]">
                Edit &amp; Resubmit (Creating v{data.currentVersion + 1})
              </h2>
              <p className="text-xs text-[#6B7280]">
                Make the requested revisions below. Submitting creates a brand-new
                immutable version v{data.currentVersion + 1} for admin review.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveLocalDraft}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#374151] hover:bg-[#FAFAFB] cursor-pointer"
            >
              <FiSave className="h-3.5 w-3.5" />
              <span>Save Draft</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111111]">
                Book Title *
              </label>
              <input
                type="text"
                required
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-xs sm:text-sm outline-none focus:border-[#E8785A]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111111]">
                Category
              </label>
              <select
                value={draftCategoryId}
                onChange={(e) => setDraftCategoryId(e.target.value)}
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs sm:text-sm outline-none focus:border-[#E8785A]"
              >
                <option value="">{data.book.categoryName}</option>
                {data.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111111]">
              Description
            </label>
            <textarea
              rows={3}
              value={draftDescription}
              onChange={(e) => setDraftDescription(e.target.value)}
              className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-xs sm:text-sm outline-none focus:border-[#E8785A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111111]">
              Cover Image URL
            </label>
            <input
              type="text"
              value={draftCoverImage}
              onChange={(e) => setDraftCoverImage(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-xs sm:text-sm outline-none focus:border-[#E8785A]"
            />
          </div>

          {/* Optional: Upload Replacement Manuscript File */}
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#FAF8F5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[#111111] flex items-center gap-1.5">
                <FiUploadCloud className="h-4 w-4 text-[#E8785A]" />
                <span>Upload Updated Manuscript File (Optional)</span>
              </p>
              <p className="text-[11px] text-[#6B7280]">
                Upload a new PDF, DOCX, EPUB, TXT, or MD file to replace all chapters automatically, or edit chapters manually below.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={manuscriptFileInputRef}
                type="file"
                accept=".pdf,.docx,.epub,.txt,.md"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setReplacementFile(file);
                }}
                className="hidden"
              />
              {replacementFile ? (
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#A7F3D0] bg-[#EAFBF1] px-3 py-1.5 text-xs font-semibold text-[#065F46]">
                  <span className="max-w-[160px] truncate">{replacementFile.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setReplacementFile(null);
                      if (manuscriptFileInputRef.current) {
                        manuscriptFileInputRef.current.value = "";
                      }
                    }}
                    className="hover:text-red-600 cursor-pointer"
                    aria-label="Remove file"
                  >
                    <FiX className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => manuscriptFileInputRef.current?.click()}
                  className="rounded-lg border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] hover:border-[#E8785A] hover:text-[#E8785A] cursor-pointer"
                >
                  Choose File
                </button>
              )}
            </div>
          </div>

          {/* Chapters Editor */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#111111]">
                Chapters ({draftChapters.length})
              </label>
              <button
                type="button"
                onClick={() =>
                  setDraftChapters((prev) => [
                    ...prev,
                    {
                      chapter_num: prev.length + 1,
                      title: `Chapter ${prev.length + 1}`,
                      paragraphs: [""],
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#374151] hover:bg-white cursor-pointer"
              >
                <FiPlus className="h-3 w-3" />
                Add Chapter
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {draftChapters.map((ch, idx) => (
                <div
                  key={ch.id || `new-${idx}`}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFB] p-3.5 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-[10px] font-bold">
                      Ch {ch.chapter_num}
                    </span>
                    <input
                      type="text"
                      value={ch.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftChapters((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, title: val } : item
                          )
                        );
                      }}
                      className="flex-1 rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-[#E8785A]"
                    />
                  </div>
                  <textarea
                    rows={4}
                    value={ch.paragraphs.join("\n\n")}
                    onChange={(e) => {
                      const paras = e.target.value.split(/\n{2,}/);
                      setDraftChapters((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, paragraphs: paras } : item
                        )
                      );
                    }}
                    placeholder="Chapter content (separate paragraphs with blank lines)..."
                    className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs outline-none focus:border-[#E8785A]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111111]">
              Notes for Admin (What did you update?)
            </label>
            <textarea
              rows={2}
              value={draftAuthorNotes}
              onChange={(e) => setDraftAuthorNotes(e.target.value)}
              placeholder="e.g. Fixed chapter 2 formatting and updated cover image as requested..."
              className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-xs sm:text-sm outline-none focus:border-[#E8785A]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              disabled={submitting}
              className="rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-semibold text-[#374151] hover:bg-[#FAFAFB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#006A61] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#065F46] transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <FiLoader className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FiSend className="h-3.5 w-3.5" />
              )}
              <span>Submit for Review (v{data.currentVersion + 1})</span>
            </button>
          </div>
        </form>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Book Information & Chapters for Selected Version */}
        <div className="lg:col-span-7 space-y-5">
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-syne text-sm font-bold text-[#111111] flex items-center gap-2">
                <FiBookOpen className="h-4 w-4 text-[#E8785A]" />
                <span>
                  Book Information{" "}
                  {activeSubmission
                    ? `(Snapshot v${activeSubmission.versionNumber})`
                    : ""}
                </span>
              </h2>
              {activeSubmission && (
                <StatusBadge status={activeSubmission.status} />
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              {(activeSubmission?.bookSnapshot.coverImage ||
                data.book.coverImage) ? (
                <img
                  src={
                    activeSubmission?.bookSnapshot.coverImage ||
                    data.book.coverImage
                  }
                  alt={data.book.title}
                  className="h-40 w-28 shrink-0 rounded-xl border border-[#E5E7EB] object-cover shadow-xs"
                />
              ) : (
                <div className="flex h-40 w-28 shrink-0 items-center justify-center rounded-xl bg-[#063940] text-white">
                  <FiBookOpen className="h-8 w-8" />
                </div>
              )}

              <div className="space-y-2 min-w-0 flex-1">
                <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#374151]">
                  {activeSubmission?.bookSnapshot.categoryName ||
                    data.book.categoryName}
                </span>
                <h3 className="font-syne text-lg font-bold text-[#111111]">
                  {activeSubmission?.bookSnapshot.title || data.book.title}
                </h3>
                <p className="text-xs leading-relaxed text-[#4B5563]">
                  {activeSubmission?.bookSnapshot.description ||
                    data.book.description ||
                    "No description provided."}
                </p>
                {activeSubmission?.authorNotes && (
                  <p className="rounded-lg bg-[#FAFAFB] border border-[#F0F0F2] px-3 py-2 text-[11px] text-[#374151]">
                    <strong>Your submission note:</strong>{" "}
                    {activeSubmission.authorNotes}
                  </p>
                )}
              </div>
            </div>

            {/* Chapters Preview */}
            <div className="border-t border-[#F0F0F2] pt-4 space-y-2.5">
              <h3 className="text-xs font-bold text-[#111111] flex items-center gap-1.5">
                <FiLayers className="h-3.5 w-3.5 text-[#006A61]" />
                <span>
                  Chapters (
                  {(activeSubmission?.chaptersSnapshot.length
                    ? activeSubmission.chaptersSnapshot
                    : data.liveChapters
                  ).length}
                  )
                </span>
              </h3>
              {(activeSubmission?.chaptersSnapshot.length
                ? activeSubmission.chaptersSnapshot
                : data.liveChapters
              ).length === 0 ? (
                <p className="text-xs text-[#9CA3AF]">No chapters added yet.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {(activeSubmission?.chaptersSnapshot.length
                    ? activeSubmission.chaptersSnapshot
                    : data.liveChapters
                  ).map((ch, i) => (
                    <div
                      key={ch.id || i}
                      className="rounded-xl border border-[#F0F0F2] bg-[#FAFAFB] p-3 space-y-1"
                    >
                      <div className="text-xs font-bold text-[#111111]">
                        Chapter {ch.chapter_num}: {ch.title}
                      </div>
                      <p className="line-clamp-3 text-[11px] text-[#4B5563]">
                        {ch.paragraphs.join(" ") || "Empty chapter"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right: Submission Information & Review History */}
        <div className="lg:col-span-5 space-y-5">
          {/* Submission Information */}
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs space-y-3">
            <h2 className="font-syne text-sm font-bold text-[#111111] flex items-center gap-2">
              <FiFileText className="h-4 w-4 text-[#006A61]" />
              <span>Submission Information</span>
            </h2>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#FAFAFB] p-3 border border-[#F0F0F2]">
                <span className="text-[10px] text-[#6B7280] block">
                  Version
                </span>
                <span className="font-mono text-base font-bold text-[#111111]">
                  v{data.currentVersion}
                </span>
              </div>
              <div className="rounded-xl bg-[#FAFAFB] p-3 border border-[#F0F0F2]">
                <span className="text-[10px] text-[#6B7280] block">
                  Submitted
                </span>
                <span className="font-semibold text-[#111111]">
                  {formatDate(latestSubmission?.submittedAt)}
                </span>
              </div>
              <div className="rounded-xl bg-[#FAFAFB] p-3 border border-[#F0F0F2]">
                <span className="text-[10px] text-[#6B7280] block">
                  Reviews
                </span>
                <span className="font-mono text-base font-bold text-[#111111]">
                  {data.reviewCycles.length}
                </span>
              </div>
            </div>
          </section>

          {/* Review History Table (Section 2) */}
          <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
            <div className="border-b border-[#F0F0F2] bg-[#FAFAFB] px-5 py-3.5">
              <h2 className="font-syne text-sm font-bold text-[#111111]">
                Review History (Click version to inspect)
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F0F0F2] text-[10px] uppercase tracking-wider text-[#6B7280]">
                    <th className="px-4 py-2.5 font-bold">Version</th>
                    <th className="px-4 py-2.5 font-bold">Date</th>
                    <th className="px-4 py-2.5 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F2]">
                  {data.submissions.map((sub) => {
                    const isSelected =
                      sub.versionNumber === activeSubmission?.versionNumber;
                    return (
                      <tr
                        key={sub.id}
                        onClick={() => setSelectedVersion(sub.versionNumber)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-[#FFF8F6]"
                            : "hover:bg-[#FAFAFB]"
                        }`}
                      >
                        <td className="px-4 py-3 font-mono font-bold text-[#111111]">
                          v{sub.versionNumber}
                        </td>
                        <td className="px-4 py-3 text-[#6B7280]">
                          {formatDate(sub.submittedAt)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={sub.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Notes linked to selected version */}
            <div className="border-t border-[#F0F0F2] bg-[#FAFAFB] p-4 space-y-2.5">
              <span className="text-[11px] font-bold text-[#374151] block">
                Admin Notes for v{activeSubmission?.versionNumber ?? 1}
              </span>
              {reviewsForActiveVersion.length === 0 ? (
                <p className="text-xs text-[#9CA3AF]">
                  No admin review notes recorded for this version yet.
                </p>
              ) : (
                reviewsForActiveVersion.map((rc) => (
                  <div
                    key={rc.id}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#111111]">
                        Review #{rc.reviewNumber} · {rc.reviewerName}
                      </span>
                      <span className="font-mono text-[#9CA3AF]">
                        {formatDate(rc.createdAt)}
                      </span>
                    </div>
                    <p className="whitespace-pre-line text-xs text-[#374151]">
                      {rc.adminNotes}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
