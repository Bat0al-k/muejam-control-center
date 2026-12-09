"use client";

import { FiMessageSquare, FiSend, FiInbox } from "react-icons/fi";
import type { AuthorBookItem } from "@/features/library/library.types";

const ISSUE_CATEGORIES = [
  "Format & Layout",
  "Typo / Grammar",
  "Cover Image",
  "Content Policy",
  "Missing Chapters",
];

/**
 * Placeholder for the admin → author revision requests workflow.
 * The UI is laid out, but sending is disabled until the backend is implemented.
 */
export function AuthorRevisionsSection({
  authorName,
  books,
}: {
  authorName: string;
  books: AuthorBookItem[];
}) {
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
