"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SubmissionRecord, SubmissionStatus } from "@/features/library/library.types";
import {
  FiClock,
  FiCheckCircle,
  FiAlertCircle,
  FiSearch,
  FiArrowRight,
  FiArrowLeft,
  FiBookOpen,
  FiUser,
} from "react-icons/fi";

type ReviewFilter = "all" | "pending" | "changes" | "approved" | "rejected";

export default function BookReviewsPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [query, setQuery] = useState("");
  const [books, setBooks] = useState<SubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function fetchBooks() {
      try {
        setLoading(true);
        const res = await fetch("/api/library/books?limit=200");
        if (!res.ok) throw new Error("Failed to fetch library books");
        const data = await res.json();
        if (isMounted && Array.isArray(data.books)) {
          setBooks(data.books);
        }
      } catch (err) {
        console.error("Error fetching library books for reviews:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    fetchBooks();
    return () => {
      isMounted = false;
    };
  }, []);

  const counts = useMemo(() => {
    const pending = books.filter((b) => b.status === "Pending Review").length;
    const changes = books.filter((b) => b.status === "Changes Requested").length;
    const approved = books.filter((b) => b.status === "Approved").length;
    return { pending, changes, approved, total: books.length };
  }, [books]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books.filter((item) => {
      if (filter === "pending" && item.status !== "Pending Review") return false;
      if (filter === "changes" && item.status !== "Changes Requested") return false;
      if (filter === "approved" && item.status !== "Approved") return false;
      if (filter === "rejected" && item.status !== "Rejected") return false;

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q) ||
        (item.category && item.category.toLowerCase().includes(q)) ||
        item.isbn.toLowerCase().includes(q)
      );
    });
  }, [books, filter, query]);

  const renderStatusBadge = (status: SubmissionStatus) => {
    switch (status) {
      case "Approved":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#EAFBF1] text-[#065F46] border border-[#A7F3D0]">
            <FiCheckCircle className="w-3 h-3 text-[#0ea472]" />
            <span>معتمد</span>
          </span>
        );
      case "Pending Review":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#FFF3EE] text-[#E8785A] border border-[#FCD9CE]">
            <FiClock className="w-3 h-3 text-[#E8785A]" />
            <span>قيد المراجعة</span>
          </span>
        );
      case "Changes Requested":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <FiAlertCircle className="w-3 h-3 text-blue-600" />
            <span>مطلوب تعديلات</span>
          </span>
        );
      case "Rejected":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
            <span>مرفوض</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            <span>مسودة</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-[#6B7280] mb-1">
            <Link href="/dashboard/library" className="hover:text-[#111111] transition-colors">
              Library
            </Link>
            <span>&gt;</span>
            <span className="font-semibold text-[#111111]">Book Reviews</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-syne text-[#111111] tracking-tight">
            Editorial Book Reviews
          </h1>
          <p className="text-xs text-[#6B7280] mt-1">
            فحص وتقييم مسودات الكتب وإصدار توجيهات التحرير والمراجعة الشاملة.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/library"
            className="px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:bg-[#FAFAFB] text-xs font-semibold text-[#374151] transition-colors flex items-center gap-1.5"
          >
            <FiArrowLeft className="w-4 h-4" />
            <span>Library Overview</span>
          </Link>
        </div>
      </div>

      {/* KPI stats bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex items-center justify-between shadow-xs">
          <div>
            <span className="text-xs text-[#6B7280] font-semibold">
              Pending Evaluation
            </span>
            <div className="text-2xl font-extrabold font-syne text-[#E8785A] mt-1">
              {loading ? "..." : `${counts.pending} manuscripts`}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#FFF3EE] text-[#E8785A] flex items-center justify-center font-bold">
            <FiClock className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex items-center justify-between shadow-xs">
          <div>
            <span className="text-xs text-[#6B7280] font-semibold">
              Changes Requested
            </span>
            <div className="text-2xl font-extrabold font-syne text-blue-600 mt-1">
              {loading ? "..." : `${counts.changes} manuscripts`}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <FiAlertCircle className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex items-center justify-between shadow-xs">
          <div>
            <span className="text-xs text-[#6B7280] font-semibold">
              Approved Publications
            </span>
            <div className="text-2xl font-extrabold font-syne text-[#006A61] mt-1">
              {loading ? "..." : `${counts.approved} publications`}
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-[#EAFBF1] text-[#006A61] flex items-center justify-center font-bold">
            <FiCheckCircle className="w-5 h-5" />
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 bg-[#FAF8F5] p-1 rounded-xl border border-[#E5E7EB] text-xs font-semibold self-start sm:self-auto flex-wrap">
          {(
            [
              { id: "all", label: `All (${books.length})` },
              { id: "pending", label: `Pending (${counts.pending})` },
              { id: "changes", label: `Changes (${counts.changes})` },
              { id: "approved", label: `Approved (${counts.approved})` },
              { id: "rejected", label: "Rejected" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                filter === t.id
                  ? "bg-[#111111] text-white shadow-2xs"
                  : "text-[#6B7280] hover:text-[#111111]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-72">
          <FiSearch className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, author, ISBN..."
            className="w-full pl-9 pr-3 py-2 bg-[#FAF8F5] border border-[#D1D5DB] focus:border-[#E8785A] focus:bg-white rounded-xl text-xs text-[#111111] outline-none transition-colors"
          />
        </div>
      </div>

      {/* Reviews Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((sk) => (
            <div
              key={sk}
              className="bg-white border border-[#E5E7EB] rounded-2xl p-5 animate-pulse space-y-4"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-[84px] h-[116px] rounded-xl bg-slate-200 shrink-0" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                  <div className="h-4 bg-slate-200 rounded w-3/4" />
                  <div className="h-3 bg-slate-200 rounded w-1/2" />
                </div>
              </div>
              <div className="h-4 bg-slate-200 rounded w-full" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-[#D1D5DB] rounded-2xl p-12 text-center space-y-2">
          <FiBookOpen className="w-8 h-8 text-[#9CA3AF] mx-auto mb-2" />
          <p className="text-base font-bold font-syne text-[#111111]">
            No manuscripts found
          </p>
          <p className="text-xs text-[#6B7280]">
            No book reviews currently match the selected filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => router.push(`/dashboard/library/reviews/${item.id}`)}
              className="bg-white border border-[#E5E7EB] hover:border-[#E8785A]/50 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group space-y-4"
            >
              <div className="space-y-3">
                {/* Real Book Cover and Metadata */}
                <div className="flex items-start gap-3.5">
                  {item.coverImageUrl ? (
                    <div className="w-[74px] h-[104px] rounded-xl overflow-hidden border border-[#E5E7EB] shrink-0 shadow-xs bg-slate-100 relative group-hover:scale-102 transition-transform">
                      <img
                        src={item.coverImageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-[74px] h-[104px] rounded-xl bg-gradient-to-br from-[#063940] via-[#0B5560] to-[#041F24] border border-[#006A61]/40 p-2 flex flex-col justify-between text-white shrink-0 shadow-xs relative overflow-hidden group-hover:scale-102 transition-transform">
                      <div className="bg-white/95 text-[#063940] rounded px-1.5 py-1 text-[7px] font-extrabold leading-tight line-clamp-3">
                        {item.title}
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-[6.5px] font-mono text-[#A7F3D0] block truncate">
                          {item.category || "كتاب"}
                        </span>
                        <p className="text-[6px] text-white/70 font-mono truncate">
                          {item.isbn}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-[#374151]">
                        {item.category || "عام"}
                      </span>
                      {renderStatusBadge(item.status)}
                    </div>

                    <h3 className="text-sm sm:text-base font-bold font-syne text-[#111111] group-hover:text-[#E8785A] transition-colors leading-snug line-clamp-2 pt-0.5">
                      {item.title}
                    </h3>

                    <p className="text-xs text-[#6B7280] line-clamp-1 flex items-center gap-1">
                      <FiUser className="w-3 h-3 text-[#9CA3AF] shrink-0" />
                      <span className="truncate">{item.authorName}</span>
                    </p>
                  </div>
                </div>

                {/* Author & Specs Bar */}
                <div className="flex items-center gap-2.5 pt-2 border-t border-[#F0F0F2]">
                  {item.authorAvatarUrl ? (
                    <img
                      src={item.authorAvatarUrl}
                      alt={item.authorName}
                      className="w-7 h-7 rounded-full object-cover shrink-0 border border-[#E5E7EB]"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-800 flex items-center justify-center font-bold text-[10px] shrink-0">
                      {item.authorInitials}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 flex items-center justify-between text-[11px] text-[#9CA3AF] font-mono">
                    <span className="truncate">{item.isbn}</span>
                    <span className="shrink-0">{item.pages}</span>
                  </div>
                </div>
              </div>

              {/* Action CTA */}
              <div className="pt-3 border-t border-[#F0F0F2] flex items-center justify-between text-xs font-bold text-[#006A61] group-hover:text-[#E8785A] transition-colors">
                <span>Open Editorial Review Studio</span>
                <FiArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
