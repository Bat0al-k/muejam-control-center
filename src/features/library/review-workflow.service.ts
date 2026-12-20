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
import { GET_LIBRARY_AUTHOR_ACCOUNT } from "@/graphql/queries/library/authors";
import {
  sendAdminSubmissionEmail,
  sendBookReviewEmail,
} from "@/lib/mailer";
import {
  appendStoreNotifications,
  ensureStoreInitialSubmission,
  getAllStoreWorkflowState,
  getStoreReviewCyclesForBook,
  getStoreSubmissionsForBook,
  getStoreUserNotifications,
  markStoreNotificationsRead,
  saveStoreAdminReview,
  saveStoreAuthorResubmission,
} from "./workflow-fallback-store";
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
    /(submissions|review_cycles|libaray_book_submissions|libaray_book_review_cycles|libaray_notifications)/i.test(
      msg
    )
  );
}

function isMissingNotificationsSchemaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /not found in type/i.test(msg) && /libaray_notifications/i.test(msg);
}

async function getAuthorEmailByUserId(userId: string | null | undefined): Promise<string | null> {
  if (!userId) return null;
  try {
    const res = await executeGraphQL<{
      auth_users_by_pk: { email: string | null } | null;
    }>(GET_LIBRARY_AUTHOR_ACCOUNT, { userId });
    return res.auth_users_by_pk?.email?.trim() || null;
  } catch {
    return null;
  }
}

async function getReviewerDisplayName(userId: string): Promise<string> {
  try {
    const res = await executeGraphQL<{
      auth_users_by_pk: { display_name: string | null; email: string | null } | null;
    }>(GET_LIBRARY_AUTHOR_ACCOUNT, { userId });
    return (
      res.auth_users_by_pk?.display_name?.trim() ||
      res.auth_users_by_pk?.email?.trim() ||
      "Admin Reviewer"
    );
  } catch {
    return "Admin Reviewer";
  }
}

async function getAdminRecipientAccounts(): Promise<
  Array<{ id: string; email: string | null; display_name: string | null }>
> {
  try {
    const res = await executeGraphQL<{
      auth_users: Array<{
        id: string;
        email: string | null;
        display_name: string | null;
      }>;
    }>(GET_ADMIN_RECIPIENTS);
    return res.auth_users ?? [];
  } catch {
    return [];
  }
}

function formatAdminNotesBullets(notes: string): string {
  const lines = notes
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return "";
  return lines
    .map((l) => (l.startsWith("-") || l.startsWith("•") ? l : `- ${l}`))
    .join("\n");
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
  authorName?: string;
}) {
  const chapters = params.chaptersSnapshot ?? [];
  let createdSubmissionId: string | undefined;

  try {
    const res = await executeGraphQL<{
      insert_libaray_book_submissions_one: RawSubmission | null;
    }>(INSERT_INITIAL_SUBMISSION, {
      object: {
        book_id: params.bookId,
        version_number: 1,
        status: "pending",
        submitted_by_user_id: params.submittedByUserId,
        author_notes: "Initial book submission",
        book_snapshot: params.bookSnapshot,
        chapters_snapshot: chapters,
      },
    });
    createdSubmissionId = res.insert_libaray_book_submissions_one?.id;
  } catch (err) {
    if (isMissingWorkflowSchemaError(err)) {
      const storeSub = await ensureStoreInitialSubmission({
        bookId: params.bookId,
        submittedByUserId: params.submittedByUserId,
        status: "pending",
        authorNotes: "Initial book submission",
        bookSnapshot: params.bookSnapshot,
        chaptersSnapshot: chapters,
      });
      createdSubmissionId = storeSub.id;
    } else {
      console.error("Failed to create initial v1 submission snapshot:", err);
    }
  }

  // Notify admins about the new submission (Dashboard + Email)
  const admins = await getAdminRecipientAccounts();
  if (admins.length > 0) {
    const title = params.bookSnapshot.title;
    const authorLabel = params.authorName?.trim() || "Author";
    const notifItems = admins.map((admin) => ({
      recipientId: admin.id,
      actorId: params.submittedByUserId,
      type: "book_submitted",
      title: "New Book Submission",
      body: `Book: ${title}\nAuthor: ${authorLabel}\nStatus: Pending Review\nVersion: v1`,
      link: `/dashboard/library/reviews/${params.bookId}`,
      metadata: {
        bookId: params.bookId,
        bookTitle: title,
        statusLabel: "Pending Review",
        submissionId: createdSubmissionId,
        versionNumber: 1,
        ctaLabel: "Review Book",
      },
      isRead: false,
    }));

    try {
      await appendStoreNotifications(notifItems);
    } catch (err) {
      console.error("Failed to save admin submission notification:", err);
    }

    const adminEmails = admins
      .map((a) => a.email)
      .filter((e): e is string => Boolean(e));
    if (adminEmails.length > 0) {
      sendAdminSubmissionEmail({
        toEmails: adminEmails,
        bookId: params.bookId,
        bookTitle: title,
        authorName: authorLabel,
        versionNumber: 1,
        isResubmission: false,
      }).catch((err) => {
        console.error("Failed to send new submission email to admins:", err);
      });
    }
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
  let submissions: BookSubmissionVersion[] = [];
  let reviewCycles: BookReviewCycleRecord[] = [];

  if (usedWorkflowFallback) {
    let storeSubs = await getStoreSubmissionsForBook(book.id);
    if (storeSubs.length === 0) {
      const bootstrapped = await ensureStoreInitialSubmission({
        bookId: book.id,
        submittedByUserId: bookAuthor?.user_id || viewer.userId,
        status: mapRawBookStatusToSubmissionStatus(book.review_status),
        authorNotes: "Initial submission snapshot",
        bookSnapshot: buildBookSnapshotFromRaw(book),
        chaptersSnapshot: liveChapters,
      });
      storeSubs = [bootstrapped];
    }
    submissions = storeSubs;
    reviewCycles = await getStoreReviewCyclesForBook(book.id);
  } else {
    let rawSubs = book.submissions ?? [];
    if (rawSubs.length === 0) {
      try {
        const v1 = await ensureInitialSubmissionForBook(book, viewer.userId);
        rawSubs = [v1];
      } catch (err) {
        console.error("Could not bootstrap v1 submission:", err);
      }
    }
    submissions = rawSubs.map(mapRawSubmission);
    reviewCycles = (book.review_cycles ?? []).map(mapRawReviewCycle);
  }

  const workflowBucket = computeWorkflowBucket(submissions, book.review_status);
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
  sendEmail?: boolean;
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

  const bookTitle = book.title.trim();
  const bookReviewStatus =
    params.decision === "approved"
      ? "approved"
      : params.decision === "rejected"
        ? "rejected"
        : "edit_requested";

  const submissionStatus: SubmissionWorkflowStatus =
    params.decision === "approved"
      ? "approved"
      : params.decision === "rejected"
        ? "rejected"
        : "changes_requested";

  const statusLabel =
    params.decision === "approved"
      ? "Approved"
      : params.decision === "rejected"
        ? "Rejected"
        : "Changes Requested";

  const authorUserId = getRawBookAuthor(book)?.user_id ?? null;
  const authorName = getRawBookAuthor(book)?.name?.trim() || "Author";
  const flaggedIssues = params.flaggedIssues ?? [];
  const effectiveNotes =
    notes || (params.decision === "approved" ? "All changes approved." : "");
  const bulletedNotes = formatAdminNotesBullets(effectiveNotes);

  const buildAuthorNotification = (submissionId: string, versionNumber: number) => {
    if (!authorUserId) return null;

    if (params.decision === "changes_requested") {
      return {
        recipientId: authorUserId,
        actorId: params.reviewerUserId,
        type: "book_revision_required",
        title: "Book Revision Required",
        body: `Book: ${bookTitle}\nStatus: Changes Requested\n\nAdmin Notes:\n${bulletedNotes}`,
        link: `/dashboard/library/books/${book.id}`,
        metadata: {
          bookId: book.id,
          bookTitle,
          statusLabel: "Changes Requested",
          adminNotes: effectiveNotes,
          flaggedIssues,
          submissionId,
          versionNumber,
          ctaLabel: "View Book",
          secondaryCtaLabel: "Edit & Resubmit",
          secondaryLink: `/dashboard/library/books/${book.id}?edit=1`,
        },
        isRead: false,
      };
    }

    if (params.decision === "approved") {
      return {
        recipientId: authorUserId,
        actorId: params.reviewerUserId,
        type: "book_approved",
        title: "Book Approved & Published",
        body: `Book: ${bookTitle}\nStatus: Approved\nVersion: v${versionNumber}\n\n${effectiveNotes}`,
        link: `/dashboard/library/books/${book.id}`,
        metadata: {
          bookId: book.id,
          bookTitle,
          statusLabel: "Approved",
          adminNotes: effectiveNotes,
          flaggedIssues: [],
          submissionId,
          versionNumber,
          ctaLabel: "View Book",
        },
        isRead: false,
      };
    }

    return {
      recipientId: authorUserId,
      actorId: params.reviewerUserId,
      type: "book_rejected",
      title: "Book Submission Rejected",
      body: `Book: ${bookTitle}\nStatus: Rejected\n\nAdmin Notes:\n${bulletedNotes}`,
      link: `/dashboard/library/books/${book.id}`,
      metadata: {
        bookId: book.id,
        bookTitle,
        statusLabel: "Rejected",
        adminNotes: effectiveNotes,
        flaggedIssues,
        submissionId,
        versionNumber,
        ctaLabel: "View Book",
      },
      isRead: false,
    };
  };

  let reviewResult: unknown = null;
  let versionNumber = 1;

  if (usedWorkflowFallback) {
    // 1. Update real book review_status in Hasura
    await executeGraphQL(UPDATE_BOOK_REVIEW_STATUS, {
      id: book.id,
      review_status: bookReviewStatus,
    });

    // 2. Ensure v1 snapshot & save immutable review cycle in durable local store
    const latestSub = await ensureStoreInitialSubmission({
      bookId: book.id,
      submittedByUserId: authorUserId ?? params.reviewerUserId,
      status: mapRawBookStatusToSubmissionStatus(book.review_status),
      authorNotes: "Initial submission snapshot",
      bookSnapshot: buildBookSnapshotFromRaw(book),
      chaptersSnapshot: (book.Bookchapters ?? []).map(mapRawChapter),
    });

    const reviewerName = await getReviewerDisplayName(params.reviewerUserId);
    reviewResult = await saveStoreAdminReview({
      bookId: book.id,
      submissionId: latestSub.id,
      submissionStatus,
      versionNumber: latestSub.versionNumber,
      reviewerUserId: params.reviewerUserId,
      reviewerName,
      decision: params.decision,
      adminNotes: effectiveNotes,
      flaggedIssues,
    });
    versionNumber = latestSub.versionNumber;

    // 3. Save dashboard notification for Author
    const notif = buildAuthorNotification(latestSub.id, latestSub.versionNumber);
    if (notif) {
      await appendStoreNotifications([notif]);
    }
  } else {
    const latestSubmission = await ensureInitialSubmissionForBook(
      book,
      params.reviewerUserId
    );
    versionNumber = latestSubmission.version_number;

    const existingReviews = book.review_cycles ?? [];
    const nextReviewNumber =
      existingReviews.length > 0
        ? Math.max(...existingReviews.map((r) => r.review_number)) + 1
        : 1;

    const notif = buildAuthorNotification(
      latestSubmission.id,
      latestSubmission.version_number
    );
    const notifications: Record<string, unknown>[] = notif
      ? [
          {
            recipient_id: notif.recipientId,
            actor_id: notif.actorId,
            type: notif.type,
            title: notif.title,
            body: notif.body,
            link: notif.link,
            metadata: notif.metadata,
            is_read: false,
          },
        ]
      : [];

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
        admin_notes: effectiveNotes,
        flagged_issues: flaggedIssues,
      },
      notifications,
    });
    reviewResult = txResult.insert_libaray_book_review_cycles_one;
  }

  // Send Email notification even when Author is offline (unless explicitly disabled)
  let emailSent = false;
  let emailReason: string | undefined;
  if (params.sendEmail !== false && authorUserId) {
    const authorEmail = await getAuthorEmailByUserId(authorUserId);
    if (authorEmail) {
      try {
        const mailRes = await sendBookReviewEmail({
          toEmail: authorEmail,
          authorName,
          bookId: book.id,
          bookTitle,
          decision: params.decision,
          adminNotes: effectiveNotes,
          versionNumber,
        });
        emailSent = mailRes.sent;
        emailReason = mailRes.reason;
      } catch (err) {
        console.error("Failed to send review email to author:", err);
        emailReason = err instanceof Error ? err.message : "Email send failed";
      }
    } else {
      emailReason = "Author email address not found.";
    }
  }

  return {
    review: reviewResult,
    bookStatus: bookReviewStatus,
    submissionStatus,
    statusLabel,
    versionNumber,
    emailSent,
    emailReason,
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

  let latestSubVersion = 1;
  let latestStatus: SubmissionWorkflowStatus;

  if (usedWorkflowFallback) {
    let storeSubs = await getStoreSubmissionsForBook(book.id);
    if (storeSubs.length === 0) {
      const bootstrapped = await ensureStoreInitialSubmission({
        bookId: book.id,
        submittedByUserId: getRawBookAuthor(book)?.user_id || params.actorUserId,
        status: mapRawBookStatusToSubmissionStatus(book.review_status),
        authorNotes: "Initial submission snapshot",
        bookSnapshot: buildBookSnapshotFromRaw(book),
        chaptersSnapshot: (book.Bookchapters ?? []).map(mapRawChapter),
      });
      storeSubs = [bootstrapped];
    }
    latestSubVersion = storeSubs[0].versionNumber;
    latestStatus = storeSubs[0].status;
  } else {
    const existingSubs = book.submissions ?? [];
    const latestSub =
      existingSubs.length > 0
        ? existingSubs[0]
        : await ensureInitialSubmissionForBook(book, params.actorUserId);
    latestSubVersion = latestSub.version_number;
    latestStatus = mapRawBookStatusToSubmissionStatus(latestSub.status);
  }

  // Enforce: Author cannot edit/resubmit while Pending review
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

  const nextVersion = latestSubVersion + 1;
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

  const authorNotes = params.authorNotes?.trim() || null;
  const authorName = getRawBookAuthor(book)?.name?.trim() || "Author";
  const admins = await getAdminRecipientAccounts();

  if (usedWorkflowFallback) {
    await executeGraphQL(UPDATE_BOOK_METADATA_FALLBACK, {
      bookId: book.id,
      bookPatch,
    });

    const newSubmission = await saveStoreAuthorResubmission({
      bookId: book.id,
      versionNumber: nextVersion,
      submittedByUserId: params.actorUserId,
      authorNotes,
      bookSnapshot,
      chaptersSnapshot: finalChapters,
    });

    if (admins.length > 0) {
      await appendStoreNotifications(
        admins.map((admin) => ({
          recipientId: admin.id,
          actorId: params.actorUserId,
          type: "book_resubmitted",
          title: "Book Resubmitted",
          body: `Book: ${title}\nAuthor: ${authorName}\nStatus: Pending Review\nVersion: v${nextVersion}${authorNotes ? `\nAuthor Note: ${authorNotes}` : ""}`,
          link: `/dashboard/library/reviews/${book.id}`,
          metadata: {
            bookId: book.id,
            bookTitle: title,
            statusLabel: "Pending Review",
            submissionId: newSubmission.id,
            versionNumber: nextVersion,
            ctaLabel: "Review Book",
          },
          isRead: false,
        }))
      );
    }

    const adminEmails = admins
      .map((a) => a.email)
      .filter((e): e is string => Boolean(e));
    if (adminEmails.length > 0) {
      sendAdminSubmissionEmail({
        toEmails: adminEmails,
        bookId: book.id,
        bookTitle: title,
        authorName,
        versionNumber: nextVersion,
        isResubmission: true,
        authorNotes,
      }).catch((err) => {
        console.error("Failed to email admins on resubmission:", err);
      });
    }

    return {
      submission: newSubmission,
      versionNumber: nextVersion,
    };
  }

  const notifications = admins.map((admin) => ({
    recipient_id: admin.id,
    actor_id: params.actorUserId,
    type: "book_resubmitted",
    title: "Book Resubmitted",
    body: `Book: ${title}\nAuthor: ${authorName}\nStatus: Pending Review\nVersion: v${nextVersion}${authorNotes ? `\nAuthor Note: ${authorNotes}` : ""}`,
    link: `/dashboard/library/reviews/${book.id}`,
    metadata: {
      bookId: book.id,
      bookTitle: title,
      statusLabel: "Pending Review",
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
      author_notes: authorNotes,
      book_snapshot: bookSnapshot,
      chapters_snapshot: finalChapters,
    },
    notifications,
  });

  const adminEmails = admins
    .map((a) => a.email)
    .filter((e): e is string => Boolean(e));
  if (adminEmails.length > 0) {
    sendAdminSubmissionEmail({
      toEmails: adminEmails,
      bookId: book.id,
      bookTitle: title,
      authorName,
      versionNumber: nextVersion,
      isResubmission: true,
      authorNotes,
    }).catch((err) => {
      console.error("Failed to email admins on resubmission:", err);
    });
  }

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
  let usedWorkflowFallback = false;
  try {
    res = await executeGraphQL<QueueQueryResult>(GET_ADMIN_REVIEW_QUEUE_BOOKS);
  } catch (err) {
    if (!isMissingWorkflowSchemaError(err)) throw err;
    usedWorkflowFallback = true;
    res = await executeGraphQL<QueueQueryResult>(
      GET_ADMIN_REVIEW_QUEUE_BOOKS_FALLBACK
    );
  }

  const storeState = usedWorkflowFallback
    ? await getAllStoreWorkflowState()
    : null;

  const resubmitted: AdminQueueBookItem[] = [];
  const awaitingRevision: AdminQueueBookItem[] = [];
  const seenBookIds = new Set<string>();

  for (const b of res.libaray_Book ?? []) {
    seenBookIds.add(b.id);
    const storeSubs = storeState
      ? storeState.submissions
          .filter((s) => s.bookId === b.id)
          .sort((x, y) => y.versionNumber - x.versionNumber)
      : [];
    const storeReviews = storeState
      ? storeState.reviewCycles
          .filter((r) => r.bookId === b.id)
          .sort((x, y) => y.reviewNumber - x.reviewNumber)
      : [];

    const subs = usedWorkflowFallback
      ? storeSubs.map((s) => ({
          id: s.id,
          version_number: s.versionNumber,
          status: s.status,
          author_notes: s.authorNotes,
          submitted_at: s.submittedAt,
          updated_at: s.updatedAt,
        }))
      : (b.submissions ?? []);
    const reviews = usedWorkflowFallback
      ? storeReviews.map((r) => ({
          id: r.id,
          submission_id: r.submissionId,
          review_number: r.reviewNumber,
          version_number: r.versionNumber,
          decision: r.decision,
          admin_notes: r.adminNotes,
          created_at: r.createdAt,
        }))
      : (b.review_cycles ?? []);

    const bucket = computeWorkflowBucket(subs, b.review_status);

    if (bucket !== "resubmitted" && bucket !== "awaiting_revision") {
      continue;
    }

    const latestNonDraft = subs.find(
      (s) => mapRawBookStatusToSubmissionStatus(s.status) !== "draft"
    );
    const latestReview = reviews[0] ?? null;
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
      reviewCount: reviews.length,
    };

    if (bucket === "resubmitted") {
      resubmitted.push(item);
    } else {
      awaitingRevision.push(item);
    }
  }

  // In fallback mode, also include resubmitted books that are now `pending_review`
  // (since GET_ADMIN_REVIEW_QUEUE_BOOKS_FALLBACK only queries `edit_requested`/`changes_requested`).
  if (usedWorkflowFallback && storeState) {
    const storeBookIds = Array.from(
      new Set(storeState.submissions.map((s) => s.bookId))
    ).filter((id) => !seenBookIds.has(id));

    for (const bookId of storeBookIds) {
      const subs = storeState.submissions
        .filter((s) => s.bookId === bookId)
        .sort((x, y) => y.versionNumber - x.versionNumber);
      const bucket = computeWorkflowBucket(subs, "pending_review");
      if (bucket !== "resubmitted" && bucket !== "awaiting_revision") continue;

      const latest = subs[0];
      const reviews = storeState.reviewCycles
        .filter((r) => r.bookId === bookId)
        .sort((x, y) => y.reviewNumber - x.reviewNumber);
      const latestReview = reviews[0] ?? null;

      const item: AdminQueueBookItem = {
        bookId,
        title: latest.bookSnapshot.title || "Untitled Book",
        coverImage: latest.bookSnapshot.coverImage || undefined,
        authorName: "Author",
        authorId: null,
        categoryName: latest.bookSnapshot.categoryName || "عام",
        versionNumber: latest.versionNumber,
        bucket,
        statusLabel:
          bucket === "resubmitted" ? "Resubmitted" : "Awaiting Revision",
        latestSubmissionId: latest.id,
        submittedAt: latest.submittedAt,
        updatedAt: latest.updatedAt,
        authorNotes: latest.authorNotes,
        latestAdminNotes: latestReview?.adminNotes ?? null,
        notesSentAt: latestReview?.createdAt ?? null,
        waitingDuration:
          bucket === "awaiting_revision"
            ? formatWaitingDuration(
                latestReview?.createdAt ?? latest.updatedAt ?? null
              )
            : null,
        reviewCount: reviews.length,
      };

      if (bucket === "resubmitted") {
        resubmitted.push(item);
      } else {
        awaitingRevision.push(item);
      }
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
    if (isMissingNotificationsSchemaError(err)) {
      return getStoreUserNotifications(userId, limit);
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

  // Include any store-backed notifications (e.g. new submission notifications)
  const storeRes = await getStoreUserNotifications(userId, limit);
  const existingIds = new Set(notifications.map((n) => n.id));
  const merged = [
    ...notifications,
    ...storeRes.notifications.filter((n) => !existingIds.has(n.id)),
  ]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .slice(0, limit);

  const unreadCount = merged.filter((n) => !n.isRead).length;
  return { notifications: merged, unreadCount };
}

export async function markDashboardNotificationsRead(
  userId: string,
  ids?: string[]
) {
  await markStoreNotificationsRead(userId, ids);
  try {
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
  } catch (err) {
    if (!isMissingNotificationsSchemaError(err)) {
      throw err;
    }
  }
}
