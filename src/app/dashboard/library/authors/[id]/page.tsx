"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  FiArrowLeft,
  FiAlertCircle,
  FiRefreshCw,
  FiMail,
  FiPhone,
  FiCalendar,
  FiClock,
  FiUsers,
  FiBookOpen,
  FiCheckCircle,
  FiFileText,
  FiLayers,
  FiEye,
  FiUser,
  FiCheck,
} from "react-icons/fi";
import type {
  AuthorBookItem,
  LibraryAuthorProfileData,
} from "@/features/library/library.types";
import { AuthorBooksSection } from "@/components/library/authors/AuthorBooksSection";
import { AuthorRevisionsSection } from "@/components/library/authors/AuthorRevisionsSection";

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

function StatCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number | string;
  icon: typeof FiBookOpen;
  accent: string;
}) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xs">
      <div>
        <span className="text-xs font-semibold text-[#6B7280]">{label}</span>
        <div className="mt-1 font-syne text-2xl font-extrabold text-[#111111]">{value}</div>
      </div>
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}>
        <Icon className="h-5 w-5" />
      </span>
    </div>
  );
}

export default function LibraryAuthorProfilePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const authorId = params.id;

  const [data, setData] = useState<LibraryAuthorProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        setLoading(true);
        setError("");
        const res = await fetch(`/api/library/authors/${encodeURIComponent(authorId)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || "Failed to load author profile.");
        setData(json as LibraryAuthorProfileData);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to load author profile.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, [authorId]);

  const handleBooksChange = (books: AuthorBookItem[]) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        books,
        stats: {
          ...prev.stats,
          total: books.length,
          approved: books.filter((b) => b.status === "Approved").length,
          pending: books.filter((b) => b.status === "Pending Review").length,
          changes: books.filter((b) => b.status === "Changes Requested").length,
          rejected: books.filter((b) => b.status === "Rejected").length,
          drafts: books.filter((b) => b.status === "Draft").length,
          totalPages: books.reduce((s, b) => s + b.pageCount, 0),
          totalChapters: books.reduce((s, b) => s + b.chapterCount, 0),
          totalViews: books.reduce((s, b) => s + b.viewsCount, 0),
        },
      };
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 pb-12">
      <button
        type="button"
        onClick={() => router.back()}
        className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm font-semibold text-[#374151] transition-colors hover:bg-[#FAFAFB]"
      >
        <FiArrowLeft />
        Back
      </button>

      <div>
        <div className="mb-1 flex items-center gap-1.5 text-xs text-[#6B7280]">
          <Link href="/dashboard/library" className="hover:text-[#111111]">
            Library
          </Link>
          <span>&gt;</span>
          <Link href="/dashboard/library/authors" className="hover:text-[#111111]">
            Authors
          </Link>
          <span>&gt;</span>
          <span className="font-semibold text-[#111111]">Profile</span>
        </div>
        <h1 className="font-syne text-2xl font-extrabold tracking-tight text-[#111111] sm:text-3xl">
          Author Profile
        </h1>
        <p className="mt-1 text-sm text-[#6B7280]">
          Author information, published catalog, and editorial revision requests.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <FiAlertCircle className="shrink-0" />
          <span>{error}</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="ml-auto inline-flex items-center gap-1 font-semibold"
          >
            <FiRefreshCw />
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-20 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        </div>
      ) : data ? (
        <>
          {/* Profile card */}
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex min-w-0 items-start gap-5">
                {data.author.imageUrl ? (
                  <img
                    src={data.author.imageUrl}
                    alt={data.author.name}
                    className="h-20 w-20 shrink-0 rounded-2xl border border-[#E5E7EB] object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[#FFF0EA] font-syne text-2xl font-extrabold text-[#E8785A]">
                    {data.author.name.slice(0, 2).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words font-syne text-xl font-bold text-[#111111]">
                      {data.author.name}
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#EAFBF1] px-2.5 py-0.5 text-xs font-semibold text-[#065F46]">
                      <FiCheck className="h-3 w-3" />
                      Author
                    </span>
                    {data.account?.disabled && (
                      <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                        Suspended
                      </span>
                    )}
                  </div>

                  <p className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-[#4B5563]">
                    {data.author.bio?.trim() || "No bio provided by this author."}
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 xl:grid-cols-4">
                    <div className="flex items-center gap-2 text-[#374151]">
                      <FiMail className="h-3.5 w-3.5 text-[#9CA3AF]" />
                      <span className="truncate">{data.account?.email || "No email"}</span>
                      {data.account?.emailVerified && (
                        <FiCheckCircle className="h-3.5 w-3.5 text-[#0ea472]" title="Verified" />
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[#374151]">
                      <FiPhone className="h-3.5 w-3.5 text-[#9CA3AF]" />
                      <span>{data.account?.phoneNumber || "No phone"}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#374151]">
                      <FiCalendar className="h-3.5 w-3.5 text-[#9CA3AF]" />
                      <span>Joined {formatDate(data.account?.createdAt)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#374151]">
                      <FiClock className="h-3.5 w-3.5 text-[#9CA3AF]" />
                      <span>Last seen {formatDate(data.account?.lastSeen)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
                <div className="flex items-center gap-4 rounded-xl border border-[#F0F0F2] bg-[#FAFAFB] px-4 py-3">
                  <div className="text-center">
                    <div className="font-syne text-lg font-extrabold text-[#111111]">
                      {data.author.followersCount}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                      <FiUsers className="h-3 w-3" /> Followers
                    </div>
                  </div>
                  <div className="h-8 w-px bg-[#E5E7EB]" />
                  <div className="text-center">
                    <div className="font-syne text-lg font-extrabold text-[#111111]">
                      {data.stats.total}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                      <FiBookOpen className="h-3 w-3" /> Books
                    </div>
                  </div>
                </div>
                {data.author.userId && (
                  <Link
                    href={`/dashboard/library/users/${data.author.userId}`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#FAFAFB]"
                  >
                    <FiUser className="h-3.5 w-3.5" />
                    View User Account
                  </Link>
                )}
              </div>
            </div>
          </section>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Published"
              value={data.stats.approved}
              icon={FiCheckCircle}
              accent="bg-[#EAFBF1] text-[#006A61]"
            />
            <StatCard
              label="In Review / Drafts"
              value={data.stats.pending + data.stats.drafts + data.stats.changes}
              icon={FiFileText}
              accent="bg-[#FFF3EE] text-[#E8785A]"
            />
            <StatCard
              label="Total Chapters"
              value={data.stats.totalChapters}
              icon={FiLayers}
              accent="bg-indigo-50 text-indigo-600"
            />
            <StatCard
              label="Total Views"
              value={data.stats.totalViews.toLocaleString()}
              icon={FiEye}
              accent="bg-slate-100 text-slate-700"
            />
          </div>

          <AuthorBooksSection
            books={data.books}
            onBooksChange={handleBooksChange}
            title="Author Books"
          />

          <AuthorRevisionsSection authorName={data.author.name} books={data.books} />
        </>
      ) : (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white px-5 py-12 text-center">
          <FiAlertCircle className="mx-auto h-8 w-8 text-[#9CA3AF]" />
          <h2 className="mt-3 text-base font-bold text-[#111111]">Author not found</h2>
          <p className="mt-1 text-sm text-[#6B7280]">
            This author profile may no longer exist or could not be loaded.
          </p>
        </div>
      )}
    </div>
  );
}
