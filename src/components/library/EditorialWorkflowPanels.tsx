"use client";

import React, { useState } from "react";
import {
  FiClock,
  FiCheckCircle,
  FiAlertCircle,
  FiXCircle,
  FiGitBranch,
  FiChevronDown,
  FiChevronUp,
} from "react-icons/fi";
import type {
  BookReviewCycleRecord,
  BookSubmissionVersion,
} from "@/features/library/review-workflow.types";

function formatShortDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function DecisionBadge({
  decision,
}: {
  decision: BookReviewCycleRecord["decision"];
}) {
  if (decision === "approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#EAFBF1] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]">
        <FiCheckCircle className="h-3 w-3 text-[#0ea472]" />
        Approved
      </span>
    );
  }
  if (decision === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
        <FiXCircle className="h-3 w-3 text-red-600" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
      <FiAlertCircle className="h-3 w-3 text-blue-600" />
      Changes Requested
    </span>
  );
}

/**
 * Section 3: Previous Reviews panel placed BEFORE Editorial Feedback.
 */
export function PreviousReviewsCard({
  reviews,
  loading,
}: {
  reviews: BookReviewCycleRecord[];
  loading: boolean;
}) {
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-xs space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold font-syne text-[#111111] text-sm">
          <FiClock className="w-4 h-4 text-[#006A61]" />
          <span>Previous Reviews</span>
        </div>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#6B7280]">
          {reviews.length} total
        </span>
      </div>

      {loading ? (
        <p className="text-xs text-[#9CA3AF] py-3 text-center">
          Loading review history...
        </p>
      ) : reviews.length === 0 ? (
        <p className="text-xs text-[#9CA3AF] bg-[#FAFAFB] border border-dashed border-[#E5E7EB] rounded-xl p-3 text-center">
          No previous reviews recorded yet for this book.
        </p>
      ) : (
        <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
          {reviews.map((rc) => (
            <div
              key={rc.id}
              className="rounded-xl border border-[#F0F0F2] bg-[#FAFAFB] p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-[#111111]">
                    #{rc.reviewNumber}
                  </span>
                  <span className="rounded bg-white border border-[#E5E7EB] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#374151]">
                    v{rc.versionNumber}
                  </span>
                  <DecisionBadge decision={rc.decision} />
                </div>
                <span className="font-mono text-[10px] text-[#9CA3AF]">
                  {formatShortDate(rc.createdAt)}
                </span>
              </div>

              {rc.flaggedIssues.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {rc.flaggedIssues.map((tag) => (
                    <span
                      key={tag}
                      className="rounded bg-white border border-[#E5E7EB] px-1.5 py-0.5 text-[9px] font-semibold text-[#6B7280]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <p className="whitespace-pre-line text-xs text-[#374151] leading-relaxed">
                {rc.adminNotes}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Section 1 & 10: Version Comparison panel allowing Admin to compare e.g. v2 vs v1.
 */
export function VersionComparisonBanner({
  submissions,
}: {
  submissions: BookSubmissionVersion[];
}) {
  const [open, setOpen] = useState(false);
  const [leftVersion, setLeftVersion] = useState<number>(
    submissions.length > 1 ? submissions[1].versionNumber : 1
  );
  const [rightVersion, setRightVersion] = useState<number>(
    submissions[0]?.versionNumber ?? 1
  );

  if (submissions.length < 2) {
    return null;
  }

  const leftSub =
    submissions.find((s) => s.versionNumber === leftVersion) ?? submissions[1];
  const rightSub =
    submissions.find((s) => s.versionNumber === rightVersion) ?? submissions[0];

  const titleChanged = leftSub.bookSnapshot.title !== rightSub.bookSnapshot.title;
  const descChanged =
    leftSub.bookSnapshot.description !== rightSub.bookSnapshot.description;
  const coverChanged =
    (leftSub.bookSnapshot.coverImage || "") !==
    (rightSub.bookSnapshot.coverImage || "");
  const chaptersCountChanged =
    leftSub.chaptersSnapshot.length !== rightSub.chaptersSnapshot.length;

  const allChapterNums = Array.from(
    new Set([
      ...leftSub.chaptersSnapshot.map((c) => c.chapter_num),
      ...rightSub.chaptersSnapshot.map((c) => c.chapter_num),
    ])
  ).sort((a, b) => a - b);

  const chapterDiffs = allChapterNums.map((num) => {
    const prevCh =
      leftSub.chaptersSnapshot.find((c) => c.chapter_num === num) ?? null;
    const currCh =
      rightSub.chaptersSnapshot.find((c) => c.chapter_num === num) ?? null;
    const prevText = prevCh ? prevCh.paragraphs.join("\n\n") : "";
    const currText = currCh ? currCh.paragraphs.join("\n\n") : "";
    const status: "added" | "removed" | "modified" | "unchanged" = !prevCh
      ? "added"
      : !currCh
        ? "removed"
        : prevCh.title !== currCh.title || prevText !== currText
          ? "modified"
          : "unchanged";
    return { num, prevCh, currCh, prevText, currText, status };
  });

  const changedChaptersCount = chapterDiffs.filter(
    (d) => d.status !== "unchanged"
  ).length;

  return (
    <div className="rounded-2xl border border-[#E5E7EB] bg-white shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 bg-[#FAFAFB] hover:bg-[#FFF8F6] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 text-xs">
          <FiGitBranch className="w-4 h-4 text-[#E8785A]" />
          <span className="font-syne font-bold text-[#111111]">
            Compare Versions (v{leftSub.versionNumber} vs v{rightSub.versionNumber})
          </span>
          <span className="rounded-full bg-[#FFF3EE] text-[#E8785A] border border-[#FCD9CE] px-2 py-0.5 text-[10px] font-bold">
            {submissions.length} versions saved
          </span>
        </div>
        {open ? (
          <FiChevronUp className="w-4 h-4 text-[#6B7280]" />
        ) : (
          <FiChevronDown className="w-4 h-4 text-[#6B7280]" />
        )}
      </button>

      {open && (
        <div className="p-5 border-t border-[#F0F0F2] space-y-4">
          {/* Version Selectors */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#6B7280]">Previous:</span>
              <select
                value={leftSub.versionNumber}
                onChange={(e) => setLeftVersion(Number(e.target.value))}
                className="rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1 font-mono font-bold text-[#111111]"
              >
                {submissions.map((s) => (
                  <option key={s.id} value={s.versionNumber}>
                    v{s.versionNumber} ({s.status})
                  </option>
                ))}
              </select>
            </div>

            <span className="text-[#9CA3AF] font-bold">→</span>

            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#6B7280]">Current:</span>
              <select
                value={rightSub.versionNumber}
                onChange={(e) => setRightVersion(Number(e.target.value))}
                className="rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1 font-mono font-bold text-[#111111]"
              >
                {submissions.map((s) => (
                  <option key={s.id} value={s.versionNumber}>
                    v{s.versionNumber} ({s.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Side-by-side Metadata Diff */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {[
              { label: `Previous (v${leftSub.versionNumber})`, sub: leftSub },
              { label: `Current (v${rightSub.versionNumber})`, sub: rightSub },
            ].map(({ label, sub }) => (
              <div
                key={sub.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFB] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
                  <span className="font-syne font-bold text-[#111111]">
                    {label}
                  </span>
                  <span className="font-mono text-[10px] text-[#6B7280]">
                    {formatShortDate(sub.submittedAt)}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase text-[#9CA3AF]">
                    Title {titleChanged ? "• Changed" : ""}
                  </span>
                  <p
                    className={`font-semibold ${
                      titleChanged ? "text-[#E8785A]" : "text-[#111111]"
                    }`}
                  >
                    {sub.bookSnapshot.title || "—"}
                  </p>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase text-[#9CA3AF]">
                    Description {descChanged ? "• Changed" : ""}
                  </span>
                  <p
                    className={`line-clamp-4 leading-relaxed ${
                      descChanged ? "text-[#065F46] bg-[#EAFBF1]/60 p-1.5 rounded" : "text-[#4B5563]"
                    }`}
                  >
                    {sub.bookSnapshot.description || "—"}
                  </p>
                </div>

                <div className="flex items-center gap-3 text-[11px]">
                  <span>
                    <strong>Cover:</strong>{" "}
                    {coverChanged ? (
                      <span className="text-[#E8785A] font-semibold">Updated</span>
                    ) : (
                      "Unchanged"
                    )}
                  </span>
                  <span>
                    <strong>Chapters:</strong>{" "}
                    <span
                      className={
                        chaptersCountChanged ? "text-[#E8785A] font-bold" : ""
                      }
                    >
                      {sub.chaptersSnapshot.length}
                    </span>
                  </span>
                </div>

                {sub.authorNotes && (
                  <div className="rounded-lg bg-white border border-[#E5E7EB] p-2 text-[11px] text-[#374151]">
                    <strong>Author Note:</strong> {sub.authorNotes}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Chapter-by-Chapter Content Comparison */}
          {chapterDiffs.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-[#F0F0F2]">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="font-syne text-xs font-bold text-[#111111]">
                  Chapter-by-Chapter Comparison ({chapterDiffs.length} chapters)
                </h4>
                <span className="text-[11px] font-semibold text-[#6B7280]">
                  {changedChaptersCount > 0 ? (
                    <span className="text-[#E8785A]">
                      {changedChaptersCount} chapter(s) updated
                    </span>
                  ) : (
                    "No chapter text changes detected"
                  )}
                </span>
              </div>

              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {chapterDiffs.map((diff) => (
                  <div
                    key={diff.num}
                    className={`rounded-xl border p-3 space-y-2 text-xs ${
                      diff.status === "modified"
                        ? "border-[#FCD9CE] bg-[#FFF8F6]/60"
                        : diff.status === "added"
                          ? "border-[#A7F3D0] bg-[#EAFBF1]/50"
                          : diff.status === "removed"
                            ? "border-red-200 bg-red-50/50"
                            : "border-[#E5E7EB] bg-[#FAFAFB]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#111111]">
                        Chapter {diff.num}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          diff.status === "modified"
                            ? "bg-[#FFF3EE] text-[#E8785A] border border-[#FCD9CE]"
                            : diff.status === "added"
                              ? "bg-[#EAFBF1] text-[#065F46] border border-[#A7F3D0]"
                              : diff.status === "removed"
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : "bg-slate-100 text-[#6B7280]"
                        }`}
                      >
                        {diff.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-lg bg-white border border-[#E5E7EB] p-2.5 space-y-1">
                        <span className="text-[10px] font-bold text-[#9CA3AF] block">
                          v{leftSub.versionNumber} · {diff.prevCh?.title || "Not present"}
                        </span>
                        <p
                          dir="auto"
                          className="whitespace-pre-line text-[11px] text-[#4B5563] line-clamp-6"
                        >
                          {diff.prevText || "—"}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white border border-[#E5E7EB] p-2.5 space-y-1">
                        <span className="text-[10px] font-bold text-[#006A61] block">
                          v{rightSub.versionNumber} · {diff.currCh?.title || "Removed"}
                        </span>
                        <p
                          dir="auto"
                          className="whitespace-pre-line text-[11px] text-[#111111] line-clamp-6"
                        >
                          {diff.currText || "—"}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
