import "server-only";

import { executeGraphQL } from "@/graphql/client";
import { USER_ROLES, type UserRole } from "@/features/auth/roles";
import {
  GET_BOOK_WORKFLOW_DETAILS,
  GET_BOOK_WORKFLOW_DETAILS_FALLBACK,
  GET_ADMIN_REVIEW_QUEUE_BOOKS,
  GET_ADMIN_REVIEW_QUEUE_BOOKS_FALLBACK,
  INSERT_INITIAL_SUBMISSION,
  GET_ADMIN_RECIPIENTS,
  SUBMIT_ADMIN_REVIEW_TX,
  SUBMIT_AUTHOR_RESUBMISSION_TX,
  UPDATE_BOOK_METADATA_FALLBACK,
  UPDATE_LIBRARY_CHAPTER,
  INSERT_LIBRARY_CHAPTER,
  GET_USER_DASHBOARD_NOTIFICATIONS,
  MARK_NOTIFICATIONS_READ,
  MARK_ALL_NOTIFICATIONS_READ,
} from "@/graphql/queries/library/reviews";
import { UPDATE_BOOK_REVIEW_STATUS } from "@/graphql/queries/library/books";
import type {
  AdminQueueBookItem,
  BookReviewCycleRecord,
  BookSnapshotData,
  BookSubmissionVersion,
  BookWorkflowDetails,
  ChapterSnapshotItem,
  DashboardNotificationItem,
  ReviewDecision,
  SubmissionWorkflowStatus,
  WorkflowBucket,
} from "./review-workflow.types";

interface RawChapter {
  id: string;
  chapter_num: number;
  title: string;
  content: unknown;
  Create_at?: string;
}

interface RawSubmission {
  id: string;
  book_id: string;
  version_number: number;
  status: string;
  submitted_by_user_id: string | null;
  author_notes: string | null;
  book_snapshot: Record<string, unknown> | null;
  chapters_snapshot: unknown;
  submitted_at: string;
  updated_at: string;
}

interface RawReviewCycle {
  id: string;
  book_id: string;
  submission_id: string;
  review_number: number;
  version_number: number;
  reviewer_user_id: string | null;
  decision: string;
  admin_notes: string;
  flagged_issues: unknown;
  created_at: string;
  reviewer?: {
    id: string;
    display_name: string | null;
    email: string | null;
  } | null;
}

interface RawBookWorkflow {
  id: string;
  title: string;
  ISBN: number | string | null;
  coverImage: string | null;
  description: string | null;
  publicationDate: string | null;
  review_status: string;
  total_pages: number | null;
  chapter_num: number | null;
  views_count: number | null;
  Category_id: string | null;
  author_id: string | null;
  book_category?: { id: string; name: string }[] | null;
  Book_Author?: {
    id: string;
    name: string | null;
    image_url: string | null;
    followers_num: number | null;
    book_num: number | null;
    user_id: string | null;
  }[] | null;
  Bookchapters?: RawChapter[] | null;
  submissions?: RawSubmission[] | null;
  review_cycles?: RawReviewCycle[] | null;
}

function getRawBookAuthor<T>(book: { Book_Author?: T[] | null }): T | null {
  return Array.isArray(book.Book_Author) ? (book.Book_Author[0] ?? null) : null;
}

function isMissingWorkflowSchemaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return (
    /not found in type/i.test(msg) &&
    /(submissions|review_cycles|libaray_book_submissions|libaray_book_review_cycles)/i.test(
      msg
    )
  );
}

function normalizeParagraphs(content: unknown): string[] {
  if (Array.isArray(content)) {
    return content
      .map((item) => (typeof item === "string" ? item : String(item ?? "")))
      .filter((s) => s.trim().length > 0);
  }
  if (typeof content === "string" && content.trim()) {
    return content
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function mapRawChapter(ch: RawChapter): ChapterSnapshotItem {
  return {
    id: ch.id,
    chapter_num: ch.chapter_num,
    title: ch.title || `Chapter ${ch.chapter_num}`,
    paragraphs: normalizeParagraphs(ch.content),
  };
}

function mapRawBookStatusToSubmissionStatus(
  raw: string | null | undefined
): SubmissionWorkflowStatus {
  const s = (raw || "").toLowerCase().trim();
  if (s === "approved" || s === "published") return "approved";
  if (s === "edit_requested" || s === "changes_requested")
    return "changes_requested";
  if (s === "rejected") return "rejected";
  if (s === "draft") return "draft";
  return "pending";
}

function mapRawSubmission(sub: RawSubmission): BookSubmissionVersion {
  const snap = (sub.book_snapshot || {}) as Record<string, unknown>;
  const rawChapters = Array.isArray(sub.chapters_snapshot)
    ? (sub.chapters_snapshot as Array<Record<string, unknown>>)
    : [];

  return {
    id: sub.id,
    bookId: sub.book_id,
    versionNumber: sub.version_number,
    status: mapRawBookStatusToSubmissionStatus(sub.status),
    submittedByUserId: sub.submitted_by_user_id,
    authorNotes: sub.author_notes,
    bookSnapshot: {
      title: String(snap.title || ""),
      description: String(snap.description || ""),
      coverImage: (snap.coverImage as string | null) ?? null,
      categoryId: (snap.categoryId as string | null) ?? null,
      categoryName: String(snap.categoryName || "عام"),
      isbn: (snap.isbn as string | null) ?? null,
      totalPages: Number(snap.totalPages || 0),
      chapterNum: Number(snap.chapterNum || 0),
    },
    chaptersSnapshot: rawChapters.map((ch, idx) => ({
      id: typeof ch.id === "string" ? ch.id : undefined,
      chapter_num: Number(ch.chapter_num ?? idx + 1),
      title: String(ch.title || `Chapter ${idx + 1}`),
      paragraphs: normalizeParagraphs(ch.paragraphs ?? ch.content),
    })),
    submittedAt: sub.submitted_at,
    updatedAt: sub.updated_at,
  };
}

function mapRawReviewCycle(rc: RawReviewCycle): BookReviewCycleRecord {
  const decision = (
    rc.decision === "approved" || rc.decision === "rejected"
      ? rc.decision
      : "changes_requested"
  ) as ReviewDecision;

  return {
    id: rc.id,
    bookId: rc.book_id,
    submissionId: rc.submission_id,
    reviewNumber: rc.review_number,
    versionNumber: rc.version_number,
    reviewerUserId: rc.reviewer_user_id,
    reviewerName:
      rc.reviewer?.display_name?.trim() ||
      rc.reviewer?.email ||
      "Admin Reviewer",
    decision,
    adminNotes: rc.admin_notes || "",
    flaggedIssues: Array.isArray(rc.flagged_issues)
      ? rc.flagged_issues.map(String)
      : [],
    createdAt: rc.created_at,
  };
}

/**
 * Exact Section 9 Logic:
 * - Resubmitted: latest non-draft submission is `pending` AND the previous non-draft submission was `changes_requested`.
 * - Awaiting Revision: latest non-draft submission is `changes_requested` (even if a draft exists).
 */
export function computeWorkflowBucket(
  submissionsDesc: Array<{ status: string }>,
  bookReviewStatus: string
): WorkflowBucket {
  const nonDraft = submissionsDesc.filter(
    (s) => mapRawBookStatusToSubmissionStatus(s.status) !== "draft"
  );

  if (nonDraft.length === 0) {
    const mapped = mapRawBookStatusToSubmissionStatus(bookReviewStatus);
    if (mapped === "changes_requested") return "awaiting_revision";
    if (mapped === "approved") return "approved";
    if (mapped === "rejected") return "rejected";
    if (mapped === "draft") return "draft";
    return "new_submission";
  }

  const latest = mapRawBookStatusToSubmissionStatus(nonDraft[0].status);
  const previous =
    nonDraft.length > 1
      ? mapRawBookStatusToSubmissionStatus(nonDraft[1].status)
      : null;

  if (latest === "pending" && previous === "changes_requested") {
    return "resubmitted";
  }
  if (latest === "changes_requested") {
    return "awaiting_revision";
  }
  if (latest === "approved") return "approved";
  if (latest === "rejected") return "rejected";
  return "new_submission";
}

function formatWaitingDuration(fromIso: string | null): string | null {
  if (!fromIso) return null;
  const ts = new Date(fromIso).getTime();
  if (Number.isNaN(ts)) return null;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h waiting`;
  if (hours > 0) return `${hours}h ${mins}m waiting`;
  return `${Math.max(1, mins)}m waiting`;
}

export function buildBookSnapshotFromRaw(book: RawBookWorkflow): BookSnapshotData {
  const categoryName =
    Array.isArray(book.book_category) && book.book_category[0]?.name
      ? book.book_category[0].name.trim()
      : "عام";

  return {
    title: (book.title || "").trim(),
    description: (book.description || "").trim(),
    coverImage: book.coverImage?.trim() || null,
    categoryId: book.Category_id || null,
    categoryName,
    isbn: book.ISBN ? String(book.ISBN) : null,
    totalPages: book.total_pages ?? 0,
    chapterNum: book.chapter_num ?? 0,
  };
}

/**
 * Ensures a book has at least a v1 submission snapshot in `libaray.book_submissions`.
 */
async function ensureInitialSubmissionForBook(
  book: RawBookWorkflow,
  fallbackUserId: string | null
): Promise<RawSubmission> {
  if (book.submissions && book.submissions.length > 0) {
    return book.submissions[0];
  }

  const liveChapters = (book.Bookchapters ?? []).map(mapRawChapter);
  const bookSnapshot = buildBookSnapshotFromRaw(book);
  const initialStatus = mapRawBookStatusToSubmissionStatus(book.review_status);

  const inserted = await executeGraphQL<{
    insert_libaray_book_submissions_one: RawSubmission;
  }>(INSERT_INITIAL_SUBMISSION, {
    object: {
      book_id: book.id,
      version_number: 1,
      status: initialStatus,
      submitted_by_user_id: getRawBookAuthor(book)?.user_id || fallbackUserId,
      author_notes: "Initial submission snapshot",
      book_snapshot: bookSnapshot,
      chapters_snapshot: liveChapters,
    },
  });

  return inserted.insert_libaray_book_submissions_one;
}

export async function createInitialSubmissionSnapshot(params: {
  bookId: string;
  submittedByUserId: string;
  bookSnapshot: BookSnapshotData;
  chaptersSnapshot?: ChapterSnapshotItem[];
}) {
  try {
    await executeGraphQL(INSERT_INITIAL_SUBMISSION, {
      object: {
        book_id: params.bookId,
        version_number: 1,
        status: "pending",
        submitted_by_user_id: params.submittedByUserId,
        author_notes: "Initial book submission",
        book_snapshot: params.bookSnapshot,
        chapters_snapshot: params.chaptersSnapshot ?? [],
      },
    });
  } catch (err) {
    console.error("Failed to create initial v1 submission snapshot:", err);
  }
}

export async function getBookWorkflowDetails(
  bookId: string,
  viewer: { userId: string; role: UserRole }
): Promise<BookWorkflowDetails | null> {
  let res: {
    libaray_Book_by_pk: RawBookWorkflow | null;
    categories: { id: string; name: string }[];
  };
  let usedWorkflowFallback = false;

  try {
    res = await executeGraphQL<{
      libaray_Book_by_pk: RawBookWorkflow | null;
      categories: { id: string; name: string }[];
    }>(GET_BOOK_WORKFLOW_DETAILS, { bookId });
  } catch (err) {
    if (!isMissingWorkflowSchemaError(err)) throw err;
    usedWorkflowFallback = true;
    res = await executeGraphQL<{
      libaray_Book_by_pk: RawBookWorkflow | null;
      categories: { id: string; name: string }[];
    }>(GET_BOOK_WORKFLOW_DETAILS_FALLBACK, { bookId });
  }

  const book = res.libaray_Book_by_pk;
  if (!book) return null;

  const isAdminViewer =
    viewer.role === USER_ROLES.DEVELOPER || viewer.role === USER_ROLES.ADMIN;

  const bookAuthor = getRawBookAuthor(book);

  // Enforce ownership: Author can only view their own books
  if (!isAdminViewer) {
    const ownerUserId = bookAuthor?.user_id;
    if (!ownerUserId || ownerUserId !== viewer.userId) {
      throw new Error("FORBIDDEN_BOOK_ACCESS");
    }
  }

  const liveChapters = (book.Bookchapters ?? []).map(mapRawChapter);
  let rawSubs = book.submissions ?? [];

  // Auto-bootstrap v1 snapshot for legacy books so Version History & Comparison always work
  if (!usedWorkflowFallback && rawSubs.length === 0) {
    try {
      const v1 = await ensureInitialSubmissionForBook(book, viewer.userId);
      rawSubs = [v1];
    } catch (err) {
      console.error("Could not bootstrap v1 submission:", err);
    }
  }

  const submissions = rawSubs.map(mapRawSubmission);
  const reviewCycles = (book.review_cycles ?? []).map(mapRawReviewCycle);
  const workflowBucket = computeWorkflowBucket(rawSubs, book.review_status);
  const currentVersion =
    submissions.length > 0 ? submissions[0].versionNumber : 1;

  // Author can ONLY edit & resubmit when latest submission is changes_requested or draft (NEVER when pending!)
  const latestStatus =
    submissions.length > 0
      ? submissions[0].status
      : mapRawBookStatusToSubmissionStatus(book.review_status);
  const canAuthorEdit =
    latestStatus === "changes_requested" || latestStatus === "draft";

  const categoryName =
    Array.isArray(book.book_category) && book.book_category[0]?.name
      ? book.book_category[0].name.trim()
      : "عام";

  return {
    book: {
      id: book.id,
      title: (book.title || "").trim(),
      description: (book.description || "").trim(),
      coverImage: book.coverImage?.trim() || undefined,
      categoryId: book.Category_id || null,
      categoryName,
      isbn: book.ISBN ? String(book.ISBN) : "—",
      totalPages: book.total_pages ?? 0,
      chapterNum: book.chapter_num ?? liveChapters.length,
      reviewStatus: book.review_status,
      publicationDate: book.publicationDate,
      author: {
        id: bookAuthor?.id ?? null,
        name: bookAuthor?.name?.trim() || "Unknown Author",
        imageUrl: bookAuthor?.image_url?.trim() || undefined,
        userId: bookAuthor?.user_id ?? null,
        bookNum: bookAuthor?.book_num ?? 0,
      },
    },
    liveChapters,
    submissions,
    reviewCycles,
    categories: res.categories ?? [],
    currentVersion,
    workflowBucket,
    canAuthorEdit,
    viewerRole: viewer.role,
    isAdminViewer,
  };
}

export async function submitAdminReview(params: {
  bookId: string;
  decision: ReviewDecision;
  adminNotes: string;
  flaggedIssues?: string[];
  reviewerUserId: string;
}) {
  const notes = params.adminNotes.trim();
  if (
    (params.decision === "changes_requested" ||
      params.decision === "rejected") &&
    notes.length === 0
  ) {
    throw new Error(
      params.decision === "rejected"
        ? "Rejection reason is required."
        : "At least one revision note is required to request changes."
    );
  }

  let res: {
    libaray_Book_by_pk: RawBookWorkflow | null;
  };
  let usedWorkflowFallback = false;

  try {
    res = await executeGraphQL<{
      libaray_Book_by_pk: RawBookWorkflow | null;
    }>(GET_BOOK_WORKFLOW_DETAILS, { bookId: params.bookId });
  } catch (err) {
    if (!isMissingWorkflowSchemaError(err)) throw err;
    usedWorkflowFallback = true;
    res = await executeGraphQL<{
      libaray_Book_by_pk: RawBookWorkflow | null;
    }>(GET_BOOK_WORKFLOW_DETAILS_FALLBACK, { bookId: params.bookId });
  }

  const book = res.libaray_Book_by_pk;
  if (!book) {
    throw new Error("Book not found.");
  }

  const bookReviewStatus =
    params.decision === "approved"
      ? "approved"
      : params.decision === "rejected"
        ? "rejected"
        : "edit_requested";

  const submissionStatus =
    params.decision === "approved"
      ? "approved"
      : params.decision === "rejected"
        ? "rejected"
        : "changes_requested";

  if (usedWorkflowFallback) {
    await executeGraphQL(UPDATE_BOOK_REVIEW_STATUS, {
      id: book.id,
      review_status: bookReviewStatus,
    });
    return {
      review: null,
      bookStatus: bookReviewStatus,
      submissionStatus,
      versionNumber: 1,
    };
  }

  const latestSubmission = await ensureInitialSubmissionForBook(
    book,
    params.reviewerUserId
  );

  const existingReviews = book.review_cycles ?? [];
  const nextReviewNumber =
    existingReviews.length > 0
      ? Math.max(...existingReviews.map((r) => r.review_number)) + 1
      : 1;

  const notifications: Record<string, unknown>[] = [];
  const authorUserId = getRawBookAuthor(book)?.user_id;

  if (authorUserId) {
    if (params.decision === "changes_requested") {
      notifications.push({
        recipient_id: authorUserId,
        actor_id: params.reviewerUserId,
        type: "book_revision_required",
        title: "Book Revision Required",
        body: `Your book "${book.title.trim()}" needs some changes.\nClick to review the admin notes.`,
        link: `/dashboard/library/books/${book.id}`,
        metadata: {
          bookId: book.id,
          submissionId: latestSubmission.id,
          versionNumber: latestSubmission.version_number,
          ctaLabel: "View Book",
        },
        is_read: false,
      });
    } else if (params.decision === "approved") {
      notifications.push({
        recipient_id: authorUserId,
        actor_id: params.reviewerUserId,
        type: "book_approved",
        title: "Book Approved & Published",
        body: `Your book "${book.title.trim()}" (v${latestSubmission.version_number}) has been approved and published.`,
        link: `/dashboard/library/books/${book.id}`,
        metadata: {
          bookId: book.id,
          submissionId: latestSubmission.id,
          versionNumber: latestSubmission.version_number,
          ctaLabel: "View Book",
        },
        is_read: false,
      });
    } else if (params.decision === "rejected") {
      notifications.push({
        recipient_id: authorUserId,
        actor_id: params.reviewerUserId,
        type: "book_rejected",
        title: "Book Submission Rejected",
        body: `Your book "${book.title.trim()}" was rejected. Reason: ${notes}`,
        link: `/dashboard/library/books/${book.id}`,
        metadata: {
          bookId: book.id,
          submissionId: latestSubmission.id,
          versionNumber: latestSubmission.version_number,
          ctaLabel: "View Book",
        },
        is_read: false,
      });
    }
  }

  const now = new Date().toISOString();

  const txResult = await executeGraphQL<{
    insert_libaray_book_review_cycles_one: RawReviewCycle;
  }>(SUBMIT_ADMIN_REVIEW_TX, {
    bookId: book.id,
    bookReviewStatus,
    submissionId: latestSubmission.id,
    submissionStatus,
    now,
    reviewCycle: {
      book_id: book.id,
      submission_id: latestSubmission.id,
      review_number: nextReviewNumber,
      version_number: latestSubmission.version_number,
      reviewer_user_id: params.reviewerUserId,
      decision: params.decision,
      admin_notes:
        notes ||
        (params.decision === "approved" ? "All changes approved." : ""),
      flagged_issues: params.flaggedIssues ?? [],
    },
    notifications,
  });

  return {
    review: txResult.insert_libaray_book_review_cycles_one,
    bookStatus: bookReviewStatus,
    submissionStatus,
    versionNumber: latestSubmission.version_number,
  };
}

export async function resubmitBookByAuthor(params: {
  bookId: string;
  actorUserId: string;
  actorRole: UserRole;
  title: string;
  description: string;
  coverImage?: string | null;
  categoryId?: string | null;
  authorNotes?: string;
  chapters?: Array<{
    id?: string;
    chapter_num: number;
    title: string;
    paragraphs: string[];
  }>;
}) {
  const title = params.title.trim();
  if (!title) {
    throw new Error("Book title is required.");
  }

  let res: {
    libaray_Book_by_pk: RawBookWorkflow | null;
    categories: { id: string; name: string }[];
  };
  let usedWorkflowFallback = false;

  try {
    res = await executeGraphQL<{
      libaray_Book_by_pk: RawBookWorkflow | null;
      categories: { id: string; name: string }[];
    }>(GET_BOOK_WORKFLOW_DETAILS, { bookId: params.bookId });
  } catch (err) {
    if (!isMissingWorkflowSchemaError(err)) throw err;
    usedWorkflowFallback = true;
    res = await executeGraphQL<{
      libaray_Book_by_pk: RawBookWorkflow | null;
      categories: { id: string; name: string }[];
    }>(GET_BOOK_WORKFLOW_DETAILS_FALLBACK, { bookId: params.bookId });
  }

  const book = res.libaray_Book_by_pk;
  if (!book) {
    throw new Error("Book not found.");
  }

  const isAdmin =
    params.actorRole === USER_ROLES.DEVELOPER ||
    params.actorRole === USER_ROLES.ADMIN;

  if (!isAdmin && getRawBookAuthor(book)?.user_id !== params.actorUserId) {
    throw new Error("FORBIDDEN_BOOK_ACCESS");
  }

  const existingSubs = book.submissions ?? [];
  const latestSub = usedWorkflowFallback
    ? null
    : existingSubs.length > 0
      ? existingSubs[0]
      : await ensureInitialSubmissionForBook(book, params.actorUserId);

  const latestStatus = latestSub
    ? mapRawBookStatusToSubmissionStatus(latestSub.status)
    : mapRawBookStatusToSubmissionStatus(book.review_status);

  // Enforce Section 4: Author cannot edit/resubmit while Pending review
  if (latestStatus === "pending") {
    throw new Error(
      "This book is currently Pending review and cannot be edited until the admin responds."
    );
  }

  // Update chapters if provided by the author
  const finalChapters: ChapterSnapshotItem[] = [];
  if (Array.isArray(params.chapters) && params.chapters.length > 0) {
    for (let i = 0; i < params.chapters.length; i++) {
      const ch = params.chapters[i];
      const chTitle = ch.title.trim() || `Chapter ${i + 1}`;
      const chParagraphs = ch.paragraphs
        .map((p) => p.trim())
        .filter(Boolean);

      if (ch.id) {
        await executeGraphQL(UPDATE_LIBRARY_CHAPTER, {
          id: ch.id,
          title: chTitle,
          content: chParagraphs,
        });
        finalChapters.push({
          id: ch.id,
          chapter_num: ch.chapter_num || i + 1,
          title: chTitle,
          paragraphs: chParagraphs,
        });
      } else {
        const insertedCh = await executeGraphQL<{
          insert_libaray_Chapter_one: {
            id: string;
            title: string;
            chapter_num: number;
          };
        }>(INSERT_LIBRARY_CHAPTER, {
          object: {
            book__id: book.id,
            chapter_num: ch.chapter_num || i + 1,
            title: chTitle,
            content: chParagraphs,
            Create_at: new Date().toISOString(),
          },
        });
        finalChapters.push({
          id: insertedCh.insert_libaray_Chapter_one.id,
          chapter_num: insertedCh.insert_libaray_Chapter_one.chapter_num,
          title: chTitle,
          paragraphs: chParagraphs,
        });
      }
    }
  } else {
    finalChapters.push(...(book.Bookchapters ?? []).map(mapRawChapter));
  }

  const nextVersion = (latestSub?.version_number ?? 1) + 1;
  const resolvedCategoryId = params.categoryId || book.Category_id || null;
  const resolvedCategoryName =
    res.categories.find((c) => c.id === resolvedCategoryId)?.name ||
    book.book_category?.[0]?.name ||
    "عام";

  const bookPatch: Record<string, unknown> = {
    title,
    description: params.description.trim(),
    review_status: "pending_review",
    chapter_num: finalChapters.length || book.chapter_num || 0,
  };
  if (params.coverImage !== undefined && params.coverImage !== null) {
    bookPatch.coverImage = params.coverImage;
  }
  if (resolvedCategoryId) {
    bookPatch.Category_id = resolvedCategoryId;
  }

  if (usedWorkflowFallback) {
    await executeGraphQL(UPDATE_BOOK_METADATA_FALLBACK, {
      bookId: book.id,
      bookPatch,
    });
    return {
      submission: null,
      versionNumber: nextVersion,
    };
  }

  const bookSnapshot: BookSnapshotData = {
    title,
    description: params.description.trim(),
    coverImage:
      params.coverImage !== undefined ? params.coverImage : book.coverImage,
    categoryId: resolvedCategoryId,
    categoryName: resolvedCategoryName,
    isbn: book.ISBN ? String(book.ISBN) : null,
    totalPages: book.total_pages ?? 0,
    chapterNum: finalChapters.length || book.chapter_num || 0,
  };

  // Notify all active admins / developers (Section 7 exact format)
  const adminRes = await executeGraphQL<{
    auth_users: { id: string }[];
  }>(GET_ADMIN_RECIPIENTS);

  const notifications = (adminRes.auth_users ?? []).map((admin) => ({
    recipient_id: admin.id,
    actor_id: params.actorUserId,
    type: "book_resubmitted",
    title: "Book Resubmitted",
    body: `The author has resubmitted "${title}".\nVersion: ${nextVersion}`,
    link: `/dashboard/library/reviews/${book.id}`,
    metadata: {
      bookId: book.id,
      versionNumber: nextVersion,
      ctaLabel: "Review Book",
    },
    is_read: false,
  }));

  const txResult = await executeGraphQL<{
    insert_libaray_book_submissions_one: {
      id: string;
      version_number: number;
      status: string;
      submitted_at: string;
    };
  }>(SUBMIT_AUTHOR_RESUBMISSION_TX, {
    bookId: book.id,
    bookPatch,
    newSubmission: {
      book_id: book.id,
      version_number: nextVersion,
      status: "pending",
      submitted_by_user_id: params.actorUserId,
      author_notes: params.authorNotes?.trim() || null,
      book_snapshot: bookSnapshot,
      chapters_snapshot: finalChapters,
    },
    notifications,
  });

  return {
    submission: txResult.insert_libaray_book_submissions_one,
    versionNumber: nextVersion,
  };
}

export async function getAdminReviewQueue(): Promise<{
  resubmitted: AdminQueueBookItem[];
  awaitingRevision: AdminQueueBookItem[];
}> {
  type QueueQueryResult = {
    libaray_Book: Array<{
      id: string;
      title: string;
      coverImage: string | null;
      review_status: string;
      publicationDate: string | null;
      Book_Author?: { id: string; name: string | null }[] | null;
      book_category?: { id: string; name: string }[] | null;
      submissions?: Array<{
        id: string;
        version_number: number;
        status: string;
        author_notes: string | null;
        submitted_at: string;
        updated_at: string;
      }>;
      review_cycles?: Array<{
        id: string;
        submission_id: string;
        review_number: number;
        version_number: number;
        decision: string;
        admin_notes: string;
        created_at: string;
      }>;
    }>;
  };

  let res: QueueQueryResult;
  try {
    res = await executeGraphQL<QueueQueryResult>(GET_ADMIN_REVIEW_QUEUE_BOOKS);
  } catch (err) {
    if (!isMissingWorkflowSchemaError(err)) throw err;
    res = await executeGraphQL<QueueQueryResult>(
      GET_ADMIN_REVIEW_QUEUE_BOOKS_FALLBACK
    );
  }

  const resubmitted: AdminQueueBookItem[] = [];
  const awaitingRevision: AdminQueueBookItem[] = [];

  for (const b of res.libaray_Book ?? []) {
    const subs = b.submissions ?? [];
    const bucket = computeWorkflowBucket(subs, b.review_status);

    if (bucket !== "resubmitted" && bucket !== "awaiting_revision") {
      continue;
    }

    const latestNonDraft = subs.find(
      (s) => mapRawBookStatusToSubmissionStatus(s.status) !== "draft"
    );
    const latestReview = (b.review_cycles ?? [])[0] ?? null;
    const categoryName =
      Array.isArray(b.book_category) && b.book_category[0]?.name
        ? b.book_category[0].name.trim()
        : "عام";

    const bookAuthor = getRawBookAuthor(b);
    const item: AdminQueueBookItem = {
      bookId: b.id,
      title: (b.title || "").trim(),
      coverImage: b.coverImage?.trim() || undefined,
      authorName: bookAuthor?.name?.trim() || "Unknown Author",
      authorId: bookAuthor?.id ?? null,
      categoryName,
      versionNumber: latestNonDraft?.version_number ?? 1,
      bucket,
      statusLabel:
        bucket === "resubmitted" ? "Resubmitted" : "Awaiting Revision",
      latestSubmissionId: latestNonDraft?.id ?? null,
      submittedAt: latestNonDraft?.submitted_at ?? b.publicationDate,
      updatedAt:
        latestNonDraft?.updated_at ??
        latestReview?.created_at ??
        b.publicationDate,
      authorNotes: latestNonDraft?.author_notes ?? null,
      latestAdminNotes: latestReview?.admin_notes ?? null,
      notesSentAt: latestReview?.created_at ?? null,
      waitingDuration:
        bucket === "awaiting_revision"
          ? formatWaitingDuration(
            latestReview?.created_at ?? latestNonDraft?.updated_at ?? null
          )
          : null,
      reviewCount: (b.review_cycles ?? []).length,
    };

    if (bucket === "resubmitted") {
      resubmitted.push(item);
    } else {
      awaitingRevision.push(item);
    }
  }

  return { resubmitted, awaitingRevision };
}

export async function getUserDashboardNotifications(
  userId: string,
  limit = 50
): Promise<{
  notifications: DashboardNotificationItem[];
  unreadCount: number;
}> {
  let res: {
    libaray_notifications: Array<{
      id: string;
      recipient_id: string;
      actor_id: string | null;
      type: string;
      title: string;
      body: string;
      link: string;
      metadata: Record<string, unknown> | null;
      is_read: boolean;
      created_at: string;
    }>;
  };
  try {
    res = await executeGraphQL(GET_USER_DASHBOARD_NOTIFICATIONS, {
      recipientId: userId,
      limit,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err ?? "");
    if (/not found in type/i.test(msg) && /libaray_notifications/i.test(msg)) {
      return { notifications: [], unreadCount: 0 };
    }
    throw err;
  }

  const notifications: DashboardNotificationItem[] = (
    res.libaray_notifications ?? []
  ).map((n) => ({
    id: n.id,
    recipientId: n.recipient_id,
    actorId: n.actor_id,
    type: n.type,
    title: n.title,
    body: n.body,
    link: n.link,
    metadata: (n.metadata || {}) as DashboardNotificationItem["metadata"],
    isRead: n.is_read,
    createdAt: n.created_at,
  }));

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return { notifications, unreadCount };
}

export async function markDashboardNotificationsRead(
  userId: string,
  ids?: string[]
) {
  if (ids && ids.length > 0) {
    await executeGraphQL(MARK_NOTIFICATIONS_READ, {
      recipientId: userId,
      ids,
    });
  } else {
    await executeGraphQL(MARK_ALL_NOTIFICATIONS_READ, {
      recipientId: userId,
    });
  }
}
