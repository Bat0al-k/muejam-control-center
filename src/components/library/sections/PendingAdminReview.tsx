"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useLibrary } from "@/features/library/context";
import { PendingBookItem } from "@/features/library/library.types";
import { FiArrowRight } from "react-icons/fi";

function BookCoverPreview({
  theme,
  title,
  subtitle,
  category,
}: {
  theme: PendingBookItem["coverTheme"];
  title: string;
  subtitle: string;
  category?: string;
}) {
  const bgClasses =
    theme === "navy"
      ? "bg-gradient-to-b from-[#0A1128] via-[#101F42] to-[#050814] text-white border-slate-700"
      : theme === "amber"
      ? "bg-gradient-to-br from-[#D96948] to-[#9A3412] text-white border-[#E8785A]/40"
      : "bg-gradient-to-br from-[#063940] via-[#0B5560] to-[#041F24] text-white border-[#006A61]/40";

  return (
    <div
      className={`w-[82px] h-[112px] rounded-xl border p-2 flex flex-col justify-between shrink-0 shadow-sm relative overflow-hidden ${bgClasses}`}
    >
      <div className="bg-white/95 text-[#063940] rounded px-1.5 py-1 text-[7.5px] font-extrabold leading-tight tracking-tight line-clamp-3">
        {title}
      </div>
      <div className="space-y-1 relative z-10">
        <div className="w-full py-0.5 px-1 rounded bg-white/20 border border-white/30 flex items-center justify-center">
          <span className="text-[6.5px] font-mono text-emerald-200 tracking-wider truncate">
            {category || "كتاب"}
          </span>
        </div>
        <p className="text-[6px] text-white/80 font-mono truncate">{subtitle}</p>
      </div>
    </div>
  );
}

export function PendingAdminReview() {
  const router = useRouter();
  const {
    pendingBooks,
    rejectBook,
    kpiStats,
    libraryStatus,
  } = useLibrary();

  const waitingCount = kpiStats.pendingBooksBase || pendingBooks.length;

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#E8785A]" />
          <h2 className="text-base sm:text-lg font-bold font-syne text-[#111111] tracking-tight">
            Pending Admin Review
          </h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-[#6B7280] border border-[#E5E7EB]">
            {waitingCount} waiting
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            router.push("/dashboard/library/reviews");
          }}
          className="group inline-flex items-center gap-1.5 text-xs font-bold text-[#006A61] hover:text-[#E8785A] transition-colors self-start sm:self-auto cursor-pointer"
        >
          <span>Enter Full Review Queue</span>
          <FiArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      {/* Review Spotlight Cards */}
      {libraryStatus === "loading" && pendingBooks.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((sk) => (
            <div
              key={sk}
              className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-2xl p-4 flex flex-col justify-between gap-4 animate-pulse"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-[82px] h-[112px] rounded-xl bg-slate-200 shrink-0" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                  <div className="h-4 bg-slate-200 rounded w-3/4" />
                  <div className="h-3 bg-slate-200 rounded w-1/2" />
                  <div className="h-3 bg-slate-200 rounded w-2/3" />
                </div>
              </div>
              <div className="h-9 bg-slate-200 rounded-xl w-full" />
            </div>
          ))}
        </div>
      ) : pendingBooks.length === 0 ? (
        <div className="bg-[#FAFAFB] border border-dashed border-[#D1D5DB] rounded-2xl p-8 text-center">
          <p className="text-sm font-bold font-syne text-[#111111]">
            All immediate review items cleared!
          </p>
          <p className="text-xs text-[#6B7280] mt-1">
            No high-priority manuscripts are waiting in the spotlight queue.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {pendingBooks.slice(0, 3).map((book) => (
            <div
              key={book.id}
              className="bg-[#F8FAFC] border border-[#E5E7EB] hover:border-[#D1D5DB] rounded-2xl p-4 flex flex-col justify-between gap-4 transition-all hover:shadow-sm"
            >
              <div className="flex items-start gap-3.5">
                {book.coverImageUrl ? (
                  <div className="w-[82px] h-[112px] rounded-xl overflow-hidden border border-[#E5E7EB] shrink-0 shadow-sm bg-slate-100 relative">
                    <img
                      src={book.coverImageUrl}
                      alt={book.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <BookCoverPreview
                    theme={book.coverTheme}
                    title={book.coverTitle}
                    subtitle={book.coverSubtitle}
                    category={book.category}
                  />
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-200/80 text-[#374151]">
                      {book.category}
                    </span>
                    <span className="text-[11px] font-semibold text-[#E8785A]">
                      {book.timeAgo}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-bold font-syne text-[#111111] leading-snug pt-0.5 truncate">
                    {book.title}
                  </h3>

                  <p className="text-xs text-[#6B7280] truncate">{book.author}</p>

                  <p className="text-[11px] font-mono text-[#6B7280] pt-1">
                    {book.pages} pages • {book.fileSize}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => router.push(`/dashboard/library/reviews/${book.id}`)}
                  className="flex-1 py-2 px-4 rounded-xl bg-[#111111] hover:bg-[#E8785A] text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Review Now
                </button>

                <button
                  type="button"
                  onClick={() =>
                    book.secondaryAction === "Quick Reject"
                      ? rejectBook(book)
                      : router.push(`/dashboard/library/reviews/${book.id}`)
                  }
                  className="py-2 px-3.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#D1D5DB] hover:bg-[#FAFAFB] text-[#374151] text-xs font-semibold transition-colors cursor-pointer"
                >
                  {book.secondaryAction}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

