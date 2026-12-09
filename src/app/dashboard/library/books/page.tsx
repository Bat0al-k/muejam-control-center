"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLibrary } from "@/features/library/context";
import type { SubmissionRecord } from "@/features/library/library.types";
import {
  FiSearch,
  FiArrowRight,
  FiUser,
  FiPlus,
  FiArrowLeft,
  FiCheckCircle,
  FiClock,
  FiXCircle,
  FiRefreshCw,
} from "react-icons/fi";

export default function BooksPage() {
  const router = useRouter();
  const { openModal, submissions: contextSubmissions } = useLibrary();

  const [books, setBooks] = useState<SubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  // Fetch full real catalog from API
  useEffect(() => {
    let cancelled = false;

    async function loadBooks() {
      try {
        setLoading(true);
        const res = await fetch("/api/library/books", {
          method: "GET",
          cache: "no-store",
        });

        if (res.ok) {
          const data = await res.json();
          if (!cancelled && Array.isArray(data.books)) {
            setBooks(data.books);
            return;
          }
        }
      } catch (err) {
        console.error("Failed to fetch books catalog:", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }

      // Fallback to context submissions if api call fails
      if (!cancelled && contextSubmissions && contextSubmissions.length > 0) {
        setBooks(contextSubmissions);
      }
    }

    loadBooks();

    return () => {
      cancelled = true;
    };
  }, [contextSubmissions]);

  // Dynamically extract real categories from loaded catalog
  const categories = useMemo(() => {
    const catSet = new Set<string>();
    books.forEach((b) => {
      if (b.category && b.category.trim() && b.category.trim() !== "عام") {
        catSet.add(b.category.trim());
      }
    });
    return ["All", ...Array.from(catSet)];
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((b) => {
      const matchCat =
        selectedCategory === "All" ||
        (b.category &&
          b.category.toLowerCase().includes(selectedCategory.toLowerCase()));
      const matchSearch =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.authorName.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [books, search, selectedCategory]);

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case "Approved":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EAFBF1] text-[#065F46] border border-[#A7F3D0]">
            <FiCheckCircle className="w-3 h-3 text-[#0ea472]" />
            <span>Approved</span>
          </span>
        );
      case "Pending Review":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            <FiClock className="w-3 h-3 text-[#E8785A]" />
            <span>Pending Review</span>
          </span>
        );
      case "Changes Requested":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <FiRefreshCw className="w-3 h-3 text-blue-600" />
            <span>Changes Requested</span>
          </span>
        );
      case "Rejected":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
            <FiXCircle className="w-3 h-3 text-red-600" />
            <span>Rejected</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-[#374151] border border-[#E5E7EB]">
            <span>{status}</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
            <Link
              href="/dashboard/library"
              className="hover:text-[#111111] transition-colors"
            >
              Library
            </Link>
            <span>&gt;</span>
            <span className="font-semibold text-[#111111]">Books Catalog</span>
          </div>

          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111] font-syne tracking-tight">
              Published &amp; Archival Books Catalog
            </h1>
          </div>
          <p className="text-xs text-[#6B7280]">
            Browse all books in the catalog. Click any book to inspect its
            manuscript, author dossier, and editorial review.
          </p>
        </div>

        <div className="flex flex-row flex-wrap sm:flex-nowrap justify-start sm:justify-end items-center gap-2.5">
          <span className="flex shrink-0 items-center px-4 py-2 bg-[#EAFBF1] text-[#065F46] rounded-xl text-xs font-bold border border-[#A7F3D0]">
            {filteredBooks.length} Books
          </span>
          <Link
            href="/dashboard/library"
            className="flex shrink-0 items-center px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:bg-[#FAFAFB] text-xs font-semibold text-[#374151] transition-colors gap-1.5 shadow-2xs"
          >
            <FiArrowLeft className="w-4 h-4" />
            <span>Library Overview</span>
          </Link>

          <button
            type="button"
            onClick={() => openModal({ type: "submitBook" })}
            className="flex shrink-0 items-center gap-2 px-4 py-2 bg-[#E8785A] hover:bg-[#D96948] active:scale-[0.99] text-white rounded-xl text-xs font-bold tracking-wide transition-all shadow-sm cursor-pointer"
          >
            <FiPlus className="w-4 h-4" />
            <span>Upload New Book</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
        {/* Real Category Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                selectedCategory === cat
                  ? "bg-[#111111] text-white shadow-2xs"
                  : "bg-[#F8FAFC] text-[#6B7280] hover:text-[#111111] border border-[#E5E7EB]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <FiSearch className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-3 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, author, ISBN..."
            className="w-full pl-8 pr-3 py-2 bg-[#F8FAFC] border border-[#E5E7EB] focus:border-[#E8785A] focus:bg-white rounded-xl text-xs text-[#111111] outline-none transition-all"
          />
        </div>
      </div>

      {/* Books Grid */}
      {loading && books.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((sk) => (
            <div
              key={sk}
              className="bg-white border border-[#E5E7EB] rounded-2xl p-5 flex flex-col justify-between gap-4 animate-pulse shadow-xs"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-[84px] h-[116px] rounded-xl bg-slate-200 shrink-0" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                  <div className="h-4 bg-slate-200 rounded w-3/4" />
                  <div className="h-3 bg-slate-200 rounded w-1/2" />
                  <div className="h-3 bg-slate-200 rounded w-2/3" />
                </div>
              </div>
              <div className="h-4 bg-slate-200 rounded w-full" />
            </div>
          ))}
        </div>
      ) : filteredBooks.length === 0 ? (
        <div className="bg-white border border-dashed border-[#D1D5DB] rounded-2xl p-12 text-center space-y-2">
          <p className="text-base font-bold font-syne text-[#111111]">
            No books found matching your criteria
          </p>
          <p className="text-xs text-[#6B7280]">
            Try adjusting your search query or selecting a different category.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBooks.map((book) => (
            <div
              key={book.id}
              onClick={() => router.push(`/dashboard/library/books/${book.id}`)}
              className="bg-white border border-[#E5E7EB] hover:border-[#D1D5DB] rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-4 cursor-pointer group"
            >
              <div className="flex items-start gap-3.5">
                {/* Real Book Cover or Dynamic Fallback */}
                {book.coverImageUrl ? (
                  <div className="w-[84px] h-[116px] rounded-xl overflow-hidden border border-[#E5E7EB] shrink-0 shadow-sm bg-slate-100 relative group-hover:scale-102 transition-transform">
                    <img
                      src={book.coverImageUrl}
                      alt={book.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-[84px] h-[116px] rounded-xl bg-gradient-to-br from-[#063940] via-[#0B5560] to-[#041F24] border border-[#006A61]/40 p-2 flex flex-col justify-between text-white shrink-0 shadow-sm relative overflow-hidden group-hover:scale-102 transition-transform">
                    <div className="bg-white/95 text-[#063940] rounded px-1.5 py-1 text-[7.5px] font-extrabold leading-tight line-clamp-3">
                      {book.title}
                    </div>
                    <div className="space-y-1">
                      <div className="w-full py-0.5 px-1 rounded bg-[#0ea472]/20 border border-[#0ea472]/40 flex items-center justify-center">
                        <span className="text-[6.5px] font-mono text-[#A7F3D0] tracking-wider truncate">
                          {book.category || "كتاب"}
                        </span>
                      </div>
                      <p className="text-[6px] text-white/70 font-mono truncate">
                        {book.isbn}
                      </p>
                    </div>
                  </div>
                )}

                {/* Title & Metadata */}
                <div className="min-w-0 space-y-1.5 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-[#374151]">
                      {book.category || "عام"}
                    </span>

                    {renderStatusBadge(book.status)}
                  </div>

                  <h3 className="text-sm sm:text-base font-bold font-syne text-[#111111] leading-snug group-hover:text-[#E8785A] transition-colors line-clamp-2">
                    {book.title}
                  </h3>

                  <p className="text-xs text-[#6B7280] flex items-center gap-1.5">
                    <FiUser className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                    <span className="truncate">{book.authorName}</span>
                  </p>

                  <p className="text-[11px] font-mono text-[#9CA3AF]">
                    {book.isbn} • {book.pages}
                  </p>
                </div>
              </div>

              {/* Bottom Card Action */}
              <div className="pt-3 border-t border-[#F0F0F2] flex items-center justify-between text-xs">
                <span className="text-[11px] text-[#6B7280]">
                  نشر {book.submittedDate}
                </span>

                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#006A61] group-hover:text-[#E8785A] transition-colors">
                  <span>Open Reader &amp; Review</span>
                  <FiArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
