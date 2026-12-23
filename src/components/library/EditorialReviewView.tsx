"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import Link from "next/link";
// import { useRouter } from "next/navigation";
import { useLibrary } from "@/features/library/context";
import {
  BookEditorialReview,
  SubmissionStatus,
} from "@/features/library/library.types";
import type { BookWorkflowDetails } from "@/features/library/review-workflow.types";
import {
  PreviousReviewsCard,
  VersionComparisonBanner,
} from "./EditorialWorkflowPanels";
import {
  FiX,
  FiCheckCircle,
  FiAlertCircle,
  FiList,
  FiZoomIn,
  FiZoomOut,
  FiMaximize,
  FiMinimize,
  FiMessageSquare,
  FiSend,
  FiUser,
  FiBookOpen,
  FiCheck,
  FiFileText,
  FiLoader,
} from "react-icons/fi";


interface EditorialReviewViewProps {
  initialReview: BookEditorialReview;
}

const ISSUE_CATEGORIES = [
  "Format & Layout",
  "Code Licensing",
  "Citation Missing",
  "Typo / Grammar",
  "Scope Adjustment",
];

export function EditorialReviewView({ initialReview }: EditorialReviewViewProps) {
  // const router = useRouter();
  const { showToast, approveBook, rejectBook } = useLibrary();

  const [review, setReview] = useState<BookEditorialReview>(initialReview);
  // const [data, setData] = useState<LibraryUserDetails | null>(null);
  const [currentChapterIdx, setCurrentChapterIdx] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = review.pageCount || 312;

  // Zoom controls (80% to 130%)
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const readerContainerRef = useRef<HTMLDivElement>(null);


  // Editorial Feedback State (starts empty so Request Changes requires at least one note)
  const [flaggedIssues, setFlaggedIssues] = useState<string[]>([]);
  const [revisionDirectives, setRevisionDirectives] = useState("");
  const [notifyAuthor, setNotifyAuthor] = useState(true);
  const [autoDispatch, setAutoDispatch] = useState(true);
  const [submittingAction, setSubmittingAction] = useState<
    "approve" | "changes" | "reject" | null
  >(null);

  // Reject reason modal state (Section 6 & 11: Reject requires a reason)
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  // Live Review Workflow state (versions, previous reviews, live chapters)
  const [workflow, setWorkflow] = useState<BookWorkflowDetails | null>(null);
  const [workflowLoading, setWorkflowLoading] = useState(true);

  const loadWorkflow = useCallback(async () => {
    try {
      setWorkflowLoading(true);
      const res = await fetch(
        `/api/library/books/${encodeURIComponent(initialReview.id)}/workflow`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const details = (await res.json()) as BookWorkflowDetails;
      setWorkflow(details);

      // Sync live chapters & version into reader state
      setReview((prev) => {
        const mappedStatus: SubmissionStatus =
          details.book.reviewStatus === "approved"
            ? "Approved"
            : details.book.reviewStatus === "rejected"
              ? "Rejected"
              : details.book.reviewStatus === "edit_requested" ||
                  details.book.reviewStatus === "changes_requested"
                ? "Changes Requested"
                : details.book.reviewStatus === "draft"
                  ? "Draft"
                  : "Pending Review";

        const liveChapters =
          details.liveChapters.length > 0
            ? details.liveChapters.map((ch) => ({
                number: ch.chapter_num,
                title: ch.title,
                subtitle: details.book.title,
                paragraphs:
                  ch.paragraphs.length > 0
                    ? ch.paragraphs
                    : ["(No paragraph content in this chapter)"],
              }))
            : prev.chapters;

        return {
          ...prev,
          version: `v${details.currentVersion}`,
          status: mappedStatus,
          description: details.book.description ?? prev.description,
          chapters: liveChapters,
          chapterCount: liveChapters.length || prev.chapterCount,
        };
      });
    } catch (err) {
      console.error("Failed to load book workflow:", err);
    } finally {
      setWorkflowLoading(false);
    }
  }, [initialReview.id]);

  useEffect(() => {
    loadWorkflow();
  }, [loadWorkflow]);

  // Inline comment marker on canvas
  const [inlineCommentOpen, setInlineCommentOpen] = useState(false);
  const [inlineCommentText, setInlineCommentText] = useState("");
  const [savedInlineComments, setSavedInlineComments] = useState<
    Array<{ id: string; paragraph: number; text: string; time: string }>
  >([
    {
      id: "c1",
      paragraph: 1,
      text: "Verify terminology alignment with Chapter 3 state-machine formalisms.",
      time: "24m ago",
    },
  ]);

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement && readerContainerRef.current) {
      readerContainerRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else if (document.exitFullscreen) {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  const activeChapter =
    review.chapters[currentChapterIdx] || review.chapters[0];

  const handleToggleIssue = (cat: string) => {
    if (flaggedIssues.includes(cat)) {
      setFlaggedIssues(flaggedIssues.filter((c) => c !== cat));
    } else {
      setFlaggedIssues([...flaggedIssues, cat]);
    }
  };

  const handleApprove = async () => {
    try {
      setSubmittingAction("approve");
      const res = await fetch(
        `/api/library/books/${encodeURIComponent(review.id)}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: "approved",
            adminNotes:
              revisionDirectives.trim() || "All changes are approved.",
            flaggedIssues: [],
            sendEmail: notifyAuthor,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Failed to approve book.");
      }

      setReview((prev) => ({ ...prev, status: "Approved" }));
      setRevisionDirectives("");
      approveBook(
        {
          id: review.id,
          category: review.category,
          timeAgo: "Just now",
          title: review.bookTitle,
          author: review.author.name,
          pages: review.pageCount,
          fileSize: review.assetArchiveSize,
          secondaryAction: "Inspect",
          coverTheme: "teal",
          coverTitle: review.bookTitle.toUpperCase(),
          coverSubtitle: review.isbn,
          isbn: review.isbn,
        },
        { skipPersist: true }
      );
      await loadWorkflow();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to approve book."
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    const reason = rejectReason.trim();
    if (!reason) {
      showToast("error", "Please enter a reason before rejecting this book.");
      return;
    }

    try {
      setSubmittingAction("reject");
      const res = await fetch(
        `/api/library/books/${encodeURIComponent(review.id)}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: "rejected",
            adminNotes: reason,
            flaggedIssues,
            sendEmail: notifyAuthor,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Failed to reject book.");
      }

      setReview((prev) => ({ ...prev, status: "Rejected" }));
      setRejectModalOpen(false);
      setRejectReason("");
      rejectBook(
        {
          id: review.id,
          category: review.category,
          timeAgo: "Just now",
          title: review.bookTitle,
          author: review.author.name,
          pages: review.pageCount,
          fileSize: review.assetArchiveSize,
          secondaryAction: "Quick Reject",
          coverTheme: review.coverTheme || "slate",
          coverTitle: review.bookTitle.toUpperCase(),
          coverSubtitle: review.isbn,
          isbn: review.isbn,
        },
        { skipPersist: true }
      );
      await loadWorkflow();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to reject book."
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleSubmitChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const notes = revisionDirectives.trim();
    if (!notes) {
      showToast(
        "error",
        "Please write at least one revision note before requesting changes."
      );
      return;
    }

    try {
      setSubmittingAction("changes");
      const res = await fetch(
        `/api/library/books/${encodeURIComponent(review.id)}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: "changes_requested",
            adminNotes: notes,
            flaggedIssues,
            sendEmail: notifyAuthor,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Failed to submit change request.");
      }

      setReview((prev) => ({ ...prev, status: "Changes Requested" }));
      setRevisionDirectives("");
      setFlaggedIssues([]);
      showToast(
        "info",
        json.emailSent
          ? `Change request saved. Dashboard notification & email sent to ${review.author.name}.`
          : `Change request saved and dashboard notification sent to ${review.author.name}.`
      );
      await loadWorkflow();
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to submit change request."
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleAddInlineComment = () => {
    if (!inlineCommentText.trim()) return;
    setSavedInlineComments([
      ...savedInlineComments,
      {
        id: `ic-${Date.now()}`,
        paragraph: 1,
        text: inlineCommentText.trim(),
        time: "Just now",
      },
    ]);
    setInlineCommentText("");
    setInlineCommentOpen(false);
    showToast("success", "Inline editorial annotation pinned to Chapter 1.");
  };

  const renderStatusBadge = (status: SubmissionStatus) => {
    switch (status) {
      case "Approved":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EAFBF1] text-[#065F46] border border-[#A7F3D0]">
            <FiCheckCircle className="w-3.5 h-3.5 text-[#0ea472]" />
            <span>Approved</span>
          </span>
        );
      case "Changes Requested":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <FiAlertCircle className="w-3.5 h-3.5 text-blue-600" />
            <span>Changes Requested</span>
          </span>
        );
      case "Rejected":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
            <FiX className="w-3.5 h-3.5 text-red-600" />
            <span>Rejected</span>
          </span>
        );
      case "Pending Review":
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <span>Pending Review</span>
          </span>
        );
    }
  };

  return (
    <div
      className={`space-y-5 max-w-[1520px] mx-auto pb-12 ${isFullscreen ? "fixed inset-0 z-50 bg-[#FAF8F5] p-6 overflow-y-auto" : ""
        }`}
    >
      {/* 1. Top Breadcrumbs, Title, Meta & Primary Action Header */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-2 border-b border-[#E5E7EB]">
        {/* Left info */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
            <Link
              href="/dashboard/library"
              className="hover:text-[#111111] transition-colors"
            >
              Library
            </Link>
            <span>&gt;</span>
            <Link
              href="/dashboard/library/reviews"
              className="hover:text-[#111111] transition-colors"
            >
              Book Reviews
            </Link>
            <span>&gt;</span>
            <span className="font-semibold text-[#111111] truncate max-w-xs sm:max-w-md">
              {review.bookTitle} ({review.edition})
            </span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold font-syne text-[#111111] tracking-tight">
              Editorial Review: {review.bookTitle}
            </h1>

            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-purple-50 text-purple-700 border border-purple-200 shadow-2xs">
              {workflow ? `v${workflow.currentVersion}` : review.version}
            </span>

            {workflow?.workflowBucket === "resubmitted" && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF3EE] text-[#E8785A] border border-[#FCD9CE]">
                Resubmitted
              </span>
            )}
            {workflow?.workflowBucket === "awaiting_revision" && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                Awaiting Revision
              </span>
            )}

            {renderStatusBadge(review.status)}
          </div>

          <p className="text-xs text-[#6B7280]">
            Submitted by{" "}
            <strong className="text-[#111111] font-semibold">
              {review.submittedBy}
            </strong>{" "}
            on {review.submittedDate} • Editorial Queue:{" "}
            <span className="font-medium text-[#374151]">
              {review.editorialQueue}
            </span>
          </p>
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap self-start xl:self-center">
          {/* Reject */}
          <button
            type="button"
            disabled={submittingAction !== null}
            onClick={() => setRejectModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition-all cursor-pointer shadow-2xs disabled:opacity-50"
          >
            <FiX className="w-3.5 h-3.5" />
            <span>Reject Book</span>
          </button>

          {/* Request Changes */}
          <button
            type="button"
            disabled={submittingAction !== null}
            onClick={() => {
              const el = document.getElementById("editorial-directives");
              el?.scrollIntoView({ behavior: "smooth" });
              el?.focus();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#2520B8] bg-purple-50/70 hover:bg-purple-100 border border-[#2520B8]/30 transition-all cursor-pointer shadow-2xs disabled:opacity-50"
          >
            <FiFileText className="w-3.5 h-3.5" />
            <span>Request Changes</span>
          </button>

          {/* Approve Book */}
          <button
            type="button"
            disabled={submittingAction !== null}
            onClick={handleApprove}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#006A61] hover:bg-[#065F46] active:scale-[0.99] transition-all cursor-pointer shadow-sm disabled:opacity-50"
          >
            {submittingAction === "approve" ? (
              <FiLoader className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FiCheckCircle className="w-3.5 h-3.5 text-emerald-300" />
            )}
            <span>Approve Book</span>
          </button>
        </div>
      </div>

      {/* Author's Latest Revision Note & Version Comparison (Sections 1 & 10) */}
      {workflow?.submissions[0]?.authorNotes && (
        <div className="rounded-2xl border border-[#FCD9CE] bg-[#FFF8F6] px-5 py-3.5 text-xs text-[#374151]">
          <span className="font-syne font-bold text-[#E8785A] mr-2">
            Author Revision Note (v{workflow.currentVersion}):
          </span>
          <span>{workflow.submissions[0].authorNotes}</span>
        </div>
      )}

      {workflow && workflow.submissions.length >= 2 && (
        <VersionComparisonBanner submissions={workflow.submissions} />
      )}

      {/* 2. Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Document & Manuscript Reader View */}
        <div
          className={`lg:col-span-7 xl:col-span-8 ${isFullscreen
            ? "fixed inset-0 z-50 bg-[#F8F9FA] p-4 sm:p-6 flex flex-col gap-3 h-[100dvh] overflow-hidden"
            : "space-y-4"
            }`}
          ref={readerContainerRef}
        >
          {/* Reader Top Bar Controls */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-3 sm:px-5 flex items-center justify-between gap-3 shadow-xs shrink-0">
            {/* Table of contents & chapter button */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setTocOpen(!tocOpen)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${tocOpen
                  ? "bg-[#2520B8] text-white border-[#2520B8]"
                  : "bg-[#FAFAFB] border-[#E5E7EB] text-[#374151] hover:bg-[#F3F4F6]"
                  }`}
                title="Table of Contents"
              >
                <FiList className="w-4 h-4" />
                <span className="hidden sm:inline">Contents</span>
              </button>

              <span className="text-xs font-mono text-[#6B7280]">
                Page{" "}
                <strong className="text-[#111111]">{currentPage}</strong> of{" "}
                {totalPages}
              </span>
            </div>

            {/* Zoom Controls & Fullscreen */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(80, z - 10))}
                className="p-1.5 rounded-lg border border-[#E5E7EB] bg-[#FAFAFB] hover:bg-[#F3F4F6] text-[#374151] transition-colors cursor-pointer"
                title="Zoom Out"
              >
                <FiZoomOut className="w-3.5 h-3.5" />
              </button>

              <span className="text-xs font-mono font-semibold text-[#111111] px-1.5 min-w-[42px] text-center">
                {zoomLevel}%
              </span>

              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(140, z + 10))}
                className="p-1.5 rounded-lg border border-[#E5E7EB] bg-[#FAFAFB] hover:bg-[#F3F4F6] text-[#374151] transition-colors cursor-pointer"
                title="Zoom In"
              >
                <FiZoomIn className="w-3.5 h-3.5" />
              </button>

              <div className="h-4 w-px bg-[#E5E7EB] mx-1" />

              <button
                type="button"
                onClick={() => handleToggleFullscreen()}
                className="p-1.5 rounded-lg border border-[#E5E7EB] bg-[#FAFAFB] hover:bg-[#F3F4F6] text-[#374151] transition-colors cursor-pointer"
                title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Reading"}
              >
                {isFullscreen ? (
                  <FiMinimize className="w-3.5 h-3.5" />
                ) : (
                  <FiMaximize className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Table of Contents Drawer / Popover */}
          {tocOpen && (
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 shadow-lg animate-fade-in space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-[#F0F0F2]">
                <span className="text-xs font-bold font-syne text-[#111111]">
                  Manuscript Chapters ({review.chapters.length})
                </span>
                <button
                  type="button"
                  onClick={() => setTocOpen(false)}
                  className="text-[#9CA3AF] hover:text-[#111111]"
                >
                  <FiX className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-60 overflow-y-auto space-y-1 text-xs">
                {review.chapters.map((ch, idx) => (
                  <button
                    key={ch.number}
                    type="button"
                    onClick={() => {
                      setCurrentChapterIdx(idx);
                      setCurrentPage(idx * 28 + 1);
                      setTocOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between transition-colors ${currentChapterIdx === idx
                      ? "bg-[#FFF3EE] text-[#E8785A] font-bold"
                      : "hover:bg-[#FAFAFB] text-[#374151]"
                      }`}
                  >
                    <span>
                      {ch.title} — {ch.subtitle || "Chapter Content"}
                    </span>
                    <span className="text-[11px] font-mono text-[#9CA3AF]">
                      p. {idx * 28 + 1}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Reading Paper Canvas */}
          <div
            className={`bg-white rounded-2xl border border-[#E5E7EB] p-8 sm:p-14 shadow-sm relative transition-all ${isFullscreen
              ? "flex-1 min-h-0 overflow-y-auto"
              : "min-h-[750px]"
              }`}
          >
            {/* Inline Comment Marker Flag (Left margin) */}
            <div className="absolute left-3 sm:left-4 top-40 flex flex-col items-center">
              <button
                type="button"
                onClick={() => setInlineCommentOpen(!inlineCommentOpen)}
                className="w-7 h-7 rounded-lg bg-[#006A61]/10 text-[#006A61] border border-[#006A61]/30 hover:bg-[#006A61]/20 flex items-center justify-center shadow-2xs transition-transform hover:scale-105 cursor-pointer"
                title="Add inline review note"
              >
                <FiMessageSquare className="w-3.5 h-3.5" />
              </button>

              {savedInlineComments.length > 0 && (
                <span className="mt-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#006A61] text-white leading-none">
                  {savedInlineComments.length}
                </span>
              )}
            </div>

            {/* Inline Comment Popover */}
            {inlineCommentOpen && (
              <div className="absolute left-12 top-40 z-30 w-72 bg-white border border-[#E5E7EB] rounded-2xl shadow-xl p-3.5 space-y-2.5 text-xs animate-fade-in">
                <div className="flex items-center justify-between font-bold text-[#111111]">
                  <span>Inline Annotation (Para 1)</span>
                  <button
                    type="button"
                    onClick={() => setInlineCommentOpen(false)}
                    className="text-[#9CA3AF] hover:text-[#111111]"
                  >
                    <FiX className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {savedInlineComments.map((c) => (
                    <div
                      key={c.id}
                      className="p-2 rounded-xl bg-[#FAFAFB] border border-[#F0F0F2] text-[11px] text-[#374151]"
                    >
                      <p>{c.text}</p>
                      <span className="text-[10px] text-[#9CA3AF] font-mono mt-0.5 block">
                        {c.time}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-1 flex gap-1.5">
                  <input
                    type="text"
                    value={inlineCommentText}
                    onChange={(e) => setInlineCommentText(e.target.value)}
                    placeholder="Leave comment on paragraph..."
                    className="flex-1 px-2.5 py-1.5 bg-[#FAF8F5] border border-[#D1D5DB] rounded-lg text-xs outline-none focus:border-[#006A61]"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleAddInlineComment();
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddInlineComment}
                    className="p-1.5 rounded-lg bg-[#006A61] text-white hover:bg-[#065F46] cursor-pointer"
                  >
                    <FiSend className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Document Content with scaling zoom */}
            <div
              className="max-w-[620px] mx-auto text-[#1F2937] transition-all"
              style={{
                fontSize: `${(15 * zoomLevel) / 100}px`,
                lineHeight: 1.85,
              }}
            >
              {activeChapter ? (
                <>
                  {/* Chapter Header */}
                  <div className="text-center space-y-3 mb-10 pt-4">
                    <h2
                      dir="auto"
                      className="text-lg sm:text-2xl font-bold font-serif tracking-wide text-[#111111]"
                    >
                      {activeChapter.title}
                    </h2>
                    <div className="w-16 h-0.5 bg-[#111111]/30 mx-auto" />
                    {activeChapter.subtitle && (
                      <p dir="auto" className="text-xs text-[#6B7280] italic font-serif">
                        {activeChapter.subtitle}
                      </p>
                    )}
                  </div>

                  {/* Story Paragraphs */}
                  <div className="space-y-6 font-serif text-justify font-normal selection:bg-cyan-100">
                    {activeChapter.paragraphs.map((p, pIdx) => {
                      const isRtl = /[\u0600-\u06FF]/.test(p);
                      return (
                        <p
                          key={pIdx}
                          dir="auto"
                          className={
                            pIdx === 0 && !isRtl
                              ? "first-letter:text-4xl first-letter:font-bold first-letter:float-left first-letter:mr-2.5 first-letter:text-[#111111] first-letter:leading-none"
                              : ""
                          }
                        >
                          {p}
                        </p>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="py-24 text-center space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-full bg-[#F3F4F6] text-[#9CA3AF] flex items-center justify-center">
                    <FiBookOpen className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold font-syne text-[#111111]">
                    No Story Content Uploaded
                  </h3>
                  <p className="text-xs text-[#6B7280] max-w-sm mx-auto leading-relaxed">
                    No manuscript file or chapters have been attached to this book yet. Upload a PDF, DOCX, EPUB, or TXT file to read the story here.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Pagination Controls */}
          {/* Bottom Pagination Controls */}
          <div
            className={`flex items-center justify-between gap-3 pt-3 shrink-0 ${isFullscreen
              ? "bg-white border border-[#E5E7EB] rounded-2xl px-4 py-3 shadow-lg"
              : ""
              }`}
          >
            <button
              type="button"
              onClick={() => {
                if (currentChapterIdx > 0) {
                  setCurrentChapterIdx((c) => c - 1);
                  setCurrentPage((p) => Math.max(1, p - 28));
                }
              }}
              disabled={currentChapterIdx === 0}
              className="px-4 py-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:bg-[#FAFAFB] text-[#374151] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              &lt; Previous
            </button>

            <span className="text-xs text-[#6B7280] font-semibold text-center whitespace-nowrap">
              {review.chapters.length > 0
                ? `Chapter ${currentChapterIdx + 1} of ${review.chapters.length}`
                : "No chapters"}
            </span>

            <button
              type="button"
              onClick={() => {
                if (currentChapterIdx < review.chapters.length - 1) {
                  setCurrentChapterIdx((c) => c + 1);
                  setCurrentPage((p) => Math.min(totalPages, p + 28));
                }
              }}
              disabled={
                review.chapters.length === 0 ||
                currentChapterIdx >= review.chapters.length - 1
              }
              className="px-4 py-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:bg-[#FAFAFB] text-[#374151] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Next &gt;
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Book Specs, Author Dossier, Editorial Feedback */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4">
          {/* Card 1: Book Specs & Metrics */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-start gap-4">
              {/* Cover Thumbnail with Edition tag */}
              <div className="relative shrink-0">
                {review.coverImageUrl ? (
                  <div className="w-[84px] h-[116px] rounded-xl overflow-hidden border border-[#E5E7EB] bg-slate-100 shadow-md relative">
                    <img
                      src={review.coverImageUrl}
                      alt={review.bookTitle}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-[84px] h-[116px] rounded-xl bg-gradient-to-b from-[#0A1128] via-[#101F42] to-[#050814] border border-slate-700 p-2 flex flex-col justify-between text-white shadow-md overflow-hidden">
                    <div className="text-[8px] font-extrabold tracking-wider text-amber-300 uppercase leading-tight line-clamp-3">
                      {review.bookTitle}
                    </div>
                    <div className="w-7 h-7 mx-auto rounded-full border border-amber-400/40 bg-amber-400/10 flex items-center justify-center">
                      <div className="w-3.5 h-3.5 rotate-45 border border-cyan-300/60 bg-cyan-400/20" />
                    </div>
                    <div className="text-[6px] text-slate-300 font-mono text-center truncate">
                      {review.isbn}
                    </div>
                  </div>
                )}

                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded bg-[#111111] text-white text-[9px] font-bold font-mono shadow-xs border border-white/20">
                  {review.edition}
                </span>
              </div>

              {/* Title & Category Details */}
              <div className="min-w-0 space-y-1">
                <span className="text-[11px] font-semibold text-[#6B7280] block">
                  {review.category}
                </span>
                <h3 className="text-sm sm:text-base font-bold font-syne text-[#111111] leading-snug">
                  {review.bookTitle}
                </h3>
                <p className="text-[11px] font-mono text-[#9CA3AF] pt-1">
                  ISBN: {review.isbn}
                </p>
              </div>
            </div>

            {/* Book Description */}
            <div className="pt-3 border-t border-[#F0F0F2] space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF] block">
                Book Description
              </span>
              <p
                dir="auto"
                className="text-xs text-[#4B5563] leading-relaxed whitespace-pre-line"
              >
                {review.description || "No description provided for this book."}
              </p>
            </div>

            {/* 2x2 Metrics Grid */}
            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#F0F0F2]">
              <div className="space-y-0.5">
                <span className="text-[11px] text-[#6B7280] block">Page Count</span>
                <span className="text-base font-bold font-syne text-[#111111]">
                  {review.pageCount}
                </span>
              </div>

              <div className="space-y-0.5">
                <span className="text-[11px] text-[#6B7280] block">Word Count</span>
                <span className="text-base font-bold font-syne text-[#111111]">
                  {review.wordCount}
                </span>
              </div>

              <div className="space-y-0.5">
                <span className="text-[11px] text-[#6B7280] block">Chapter Count</span>
                <span className="text-base font-bold font-syne text-[#111111]">
                  {review.chapterCount}
                </span>
              </div>

              <div className="space-y-0.5">
                <span className="text-[11px] text-[#6B7280] block">Asset Archive</span>
                <span className="text-base font-bold font-syne text-[#111111]">
                  {review.assetArchiveSize}
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: AUTHOR DOSSIER */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                AUTHOR DOSSIER
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EAFBF1] text-[#065F46] border border-[#A7F3D0]">
                <FiCheck className="w-3 h-3 text-[#0ea472]" />
                <span>Verified</span>
              </span>
            </div>

            <div className="flex items-center gap-3">
              {review.author.avatarUrl ? (
                <img
                  src={review.author.avatarUrl}
                  alt={review.author.name}
                  className="w-11 h-11 rounded-full object-cover shrink-0 border border-[#E5E7EB]"
                />
              ) : (
                <div
                  className={`w-11 h-11 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${review.author.avatarBg || "bg-slate-200 text-slate-800"
                    }`}
                >
                  {review.author.avatarInitials}
                </div>
              )}

              <div className="min-w-0 space-y-0.5">
                <div className="font-bold text-sm text-[#111111]">
                  {review.author.name}
                </div>
                <div className="text-xs text-[#6B7280]">
                  {review.author.degree}
                </div>
                <div className="text-[11px] font-mono text-[#9CA3AF] truncate">
                  {review.author.email}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#6B7280] bg-[#FAFAFB] p-2.5 rounded-xl border border-[#F0F0F2]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#111111]">
                <FiBookOpen className="w-3.5 h-3.5 text-[#006A61]" />
                {review.author.booksCount} Books
              </span>
              <span>•</span>
              <span className="font-semibold text-[#111111]">
                ⭐ {review.author.avgRating} Avg
              </span>
              <span>•</span>
              <span className="font-medium text-[#6B7280]">
                {review.author.tier}
              </span>
            </div>

            <Link
              href={
                review.author.id
                  ? `/dashboard/library/authors/${review.author.id}`
                  : "/dashboard/library/authors"
              }
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:bg-[#FAFAFB] text-xs font-semibold text-[#374151] transition-colors"
            >
              <FiUser className="w-3.5 h-3.5" />
              <span>View Profile</span>
            </Link>
          </div>

          {/* Card 3: PREVIOUS REVIEWS (Section 3 - placed BEFORE Editorial Feedback) */}
          <PreviousReviewsCard
            reviews={workflow?.reviewCycles ?? []}
            loading={workflowLoading}
          />

          {/* Card 4: EDITORIAL FEEDBACK */}
          <form
            onSubmit={handleSubmitChangeRequest}
            className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold font-syne text-[#111111] text-sm">
                <FiFileText className="w-4 h-4 text-[#2520B8]" />
                <span>Editorial Feedback</span>
              </div>
              <span className="text-[11px] font-mono text-[#9CA3AF]">
                Step 2 of 2
              </span>
            </div>

            <p className="text-xs text-[#6B7280] leading-relaxed">
              Tag issues and specify required manuscript corrections before
              re-submitting to technical layout.
            </p>

            {/* Flagged Issue Categories Chips */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#374151] block">
                Flagged Issue Categories
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ISSUE_CATEGORIES.map((cat) => {
                  const isSelected = flaggedIssues.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleToggleIssue(cat)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${isSelected
                        ? "bg-[#2520B8] text-white shadow-2xs"
                        : "bg-[#F3F4F6] text-[#4B5563] hover:bg-[#E5E7EB]"
                        }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Detailed Revision Directives Textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <label
                  htmlFor="editorial-directives"
                  className="font-semibold text-[#374151]"
                >
                  Detailed Revision Directives
                </label>
                <span className="text-[#9CA3AF] font-mono">
                  {revisionDirectives.length} chars
                </span>
              </div>

              <textarea
                id="editorial-directives"
                rows={5}
                value={revisionDirectives}
                onChange={(e) => setRevisionDirectives(e.target.value)}
                placeholder="Enter specific chapter revision instructions..."
                className="w-full p-3 rounded-xl border border-[#D1D5DB] focus:border-[#2520B8] focus:ring-2 focus:ring-[#2520B8]/10 text-xs text-[#111111] placeholder:text-[#9CA3AF] outline-none font-mono leading-relaxed resize-none"
              />
            </div>

            {/* Notification Checkboxes */}
            <div className="space-y-2 pt-1 text-xs">
              <label className="flex items-start gap-2 text-[#374151] cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyAuthor}
                  onChange={(e) => setNotifyAuthor(e.target.checked)}
                  className="mt-0.5 rounded text-[#2520B8]"
                />
                <span className="text-[11px]">
                  <strong>Notify author</strong> via email &amp; direct message
                </span>
              </label>

              <label className="flex items-start gap-2 text-[#374151] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoDispatch}
                  onChange={(e) => setAutoDispatch(e.target.checked)}
                  className="mt-0.5 rounded text-[#2520B8]"
                />
                <span className="text-[11px] text-[#6B7280]">
                  Automated dispatch upon ticket status change
                </span>
              </label>
            </div>

            {/* Form Actions */}
            <div className="space-y-2 pt-2">
              <button
                type="submit"
                disabled={
                  !revisionDirectives.trim() || submittingAction !== null
                }
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2520B8] hover:bg-[#1E1996] active:scale-[0.99] text-white text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {submittingAction === "changes" ? (
                  <FiLoader className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FiSend className="w-3.5 h-3.5" />
                )}
                <span>Submit Change Request</span>
              </button>
              {!revisionDirectives.trim() && (
                <p className="text-[10px] text-center text-[#9CA3AF]">
                  Write at least one revision note above to enable Request Changes.
                </p>
              )}

              <button
                type="button"
                onClick={() => setRevisionDirectives("")}
                className="w-full text-center py-1.5 text-xs font-medium text-[#6B7280] hover:text-[#111111] transition-colors cursor-pointer"
              >
                Cancel / Clear Draft
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Reject Book Reason Modal (Section 6 & 11: Reject requires a reason) */}
      {rejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleConfirmReject}
            className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-syne text-base font-bold text-[#111111]">
                Reject &quot;{review.bookTitle}&quot;
              </h3>
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="p-1 text-[#9CA3AF] hover:text-[#111111]"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#6B7280]">
              Please specify the rejection reason. This will be saved in Review
              History and sent as a notification to the author.
            </p>
            <textarea
              rows={4}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why this book submission is rejected..."
              className="w-full rounded-xl border border-[#D1D5DB] p-3 text-xs outline-none focus:border-red-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-semibold text-[#374151] hover:bg-[#FAFAFB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!rejectReason.trim() || submittingAction === "reject"}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 cursor-pointer disabled:opacity-50"
              >
                {submittingAction === "reject" && (
                  <FiLoader className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>Confirm Rejection</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
export default EditorialReviewView;

