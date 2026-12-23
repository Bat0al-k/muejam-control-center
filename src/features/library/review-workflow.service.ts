import "server-only";

import crypto from "crypto";
import { executeGraphQL } from "@/graphql/client";
import { USER_ROLES, type UserRole } from "@/features/auth/roles";
import {
  GET_BOOK_WORKFLOW_DETAILS,
  GET_ADMIN_REVIEW_QUEUE_BOOKS,
  INSERT_INITIAL_SUBMISSION,
  INSERT_DASHBOARD_NOTIFICATIONS,
  GET_ADMIN_RECIPIENTS,
  SUBMIT_ADMIN_REVIEW_TX,
  SUBMIT_AUTHOR_RESUBMISSION_TX,
  UPDATE_LIBRARY_CHAPTER,
  INSERT_LIBRARY_CHAPTER,
  GET_USER_DASHBOARD_NOTIFICATIONS,
  MARK_NOTIFICATIONS_READ,
  MARK_ALL_NOTIFICATIONS_READ,
} from "@/graphql/queries/library/reviews";
import { GET_LIBRARY_AUTHOR_ACCOUNT } from "@/graphql/queries/library/authors";
import {
  sendAdminSubmissionEmail,
  sendBookReviewEmail,
} from "@/lib/mailer";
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

type DbSubmissionStatusEnum =
  | "APPROVED"
  | "Changes_Requested"
  | "Draft"
  | "Edit_Requested"
  | "PENDING"
  | "REJECTED";

type DbReviewDecisionEnum = "APPROVED" | "Changes_Requested" | "REJECTED";

interface RawChapter {
  id: string;
  chapter_num: number;
  title: string;
  content: unknown;
  Create_at?: string;
}

interface RawBookReview {
  id: string;
  submission_id: string;
  admin_id: string | null;
  decision: string;
  notes: string | null;
  created_at: string;
  admin?: {
    id: string;
    display_name: string | null;
    email: string | null;
  } | null;
}

interface RawSubmission {
  id: string;
  book_id: string;
  version_number: number;
  status: string;
  submitted_by: string | null;
  content_snapshot: Record<string, unknown> | null;
  submitted_at: string;
  book_reviews?: RawBookReview[] | null;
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
  book_submissions?: RawSubmission[] | null;
}

function getRawBookAuthor<T>(book: { Book_Author?: T[] | null }): T | null {
  return Array.isArray(book.Book_Author) ? (book.Book_Author[0] ?? null) : null;
}

/**
 * Postgres `timestamp without time zone` columns (`book_submissions.submitted_at`,
 * `book_reviews.created_at`) store UTC timestamps without a trailing timezone marker.
 * Appending `Z` when missing ensures consistent UTC parsing in both Node and browsers.
 */
function normalizeDbTimestamp(ts: string | null | undefined): string {
  if (!ts) return new Date().toISOString();
  const trimmed = ts.trim();
  if (!trimmed) return new Date().toISOString();
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(trimmed)) return trimmed;
  return `${trimmed}Z`;
}

async function getAuthorEmailByUserId(
  userId: string | null | undefined
): Promise<string | null> {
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
  if (s === "edit_requested" || s === "changes_requested") {
    return "changes_requested";
  }
  if (s === "rejected") return "rejected";
  if (s === "draft") return "draft";
  return "pending";
}

function toDbSubmissionStatusEnum(
  status: SubmissionWorkflowStatus
): DbSubmissionStatusEnum {
  if (status === "approved") return "APPROVED";
  if (status === "changes_requested") return "Changes_Requested";
  if (status === "rejected") return "REJECTED";
  if (status === "draft") return "Draft";
  return "PENDING";
}

function toDbReviewDecisionEnum(decision: ReviewDecision): DbReviewDecisionEnum {
  if (decision === "approved") return "APPROVED";
  if (decision === "rejected") return "REJECTED";
  return "Changes_Requested";
}

function mapRawDecisionToReviewDecision(
  raw: string | null | undefined
): ReviewDecision {
  const d = (raw || "").toLowerCase().trim();
  if (d === "approved") return "approved";
  if (d === "rejected") return "rejected";
  return "changes_requested";
}

function encodeReviewNotes(
  adminNotes: string,
  flaggedIssues: string[]
): string {
  const trimmedNotes = adminNotes.trim();
  const cleanIssues = flaggedIssues
    .map((issue) => issue.trim())
    .filter(Boolean);
  if (cleanIssues.length === 0) {
    return trimmedNotes;
  }
  return `[Flagged Issues: ${cleanIssues.join(", ")}]\n${trimmedNotes}`;
}

function decodeReviewNotes(rawNotes: string | null | undefined): {
  adminNotes: string;
  flaggedIssues: string[];
} {
  const text = (rawNotes || "").trim();
  const match = text.match(/^\[Flagged Issues:\s*([^\]]*)\]\r?\n?([\s\S]*)$/i);
  if (!match) {
    return { adminNotes: text, flaggedIssues: [] };
  }
  const flaggedIssues = match[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    adminNotes: (match[2] || "").trim(),
    flaggedIssues,
  };
}

function buildContentSnapshotPayload(params: {
  authorNotes: string | null;
  updatedAt: string;
  bookSnapshot: BookSnapshotData;
  chaptersSnapshot: ChapterSnapshotItem[];
}): Record<string, unknown> {
  return {
    authorNotes: params.authorNotes,
    updatedAt: params.updatedAt,
    bookSnapshot: params.bookSnapshot,
    chaptersSnapshot: params.chaptersSnapshot,
  };
}

function mapRawSubmission(sub: RawSubmission): BookSubmissionVersion {
  const content = (sub.content_snapshot || {}) as Record<string, unknown>;
  const snap =
    content.bookSnapshot && typeof content.bookSnapshot === "object"
      ? (content.bookSnapshot as Record<string, unknown>)
      : content;

  const rawChapters = Array.isArray(content.chaptersSnapshot)
    ? (content.chaptersSnapshot as Array<Record<string, unknown>>)
    : Array.isArray(content.chapters)
      ? (content.chapters as Array<Record<string, unknown>>)
      : [];

  const authorNotes =
    typeof content.authorNotes === "string" ? content.authorNotes : null;

  const submittedAt = normalizeDbTimestamp(sub.submitted_at);
  const updatedAt =
    typeof content.updatedAt === "string" && content.updatedAt.trim()
      ? normalizeDbTimestamp(content.updatedAt)
      : submittedAt;

  return {
    id: sub.id,
    bookId: sub.book_id,
    versionNumber: sub.version_number,
    status: mapRawBookStatusToSubmissionStatus(sub.status),
    submittedByUserId: sub.submitted_by,
    authorNotes,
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
    submittedAt,
    updatedAt,
  };
}

function extractReviewCyclesFromSubmissions(
  bookId: string,
  rawSubs: RawSubmission[]
): BookReviewCycleRecord[] {
  const collected: Array<{
    raw: RawBookReview;
    versionNumber: number;
    createdAtIso: string;
    createdAtMs: number;
  }> = [];

  for (const sub of rawSubs) {
    for (const rev of sub.book_reviews ?? []) {
      const createdAtIso = normalizeDbTimestamp(rev.created_at);
      const ms = new Date(createdAtIso).getTime();
      collected.push({
        raw: rev,
        versionNumber: sub.version_number,
        createdAtIso,
        createdAtMs: Number.isNaN(ms) ? 0 : ms,
      });
    }
  }

  collected.sort((a, b) => {
    if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
    return a.versionNumber - b.versionNumber;
  });

  return collected.map((item, idx) => {
    const { adminNotes, flaggedIssues } = decodeReviewNotes(item.raw.notes);
    return {
      id: item.raw.id,
      bookId,
      submissionId: item.raw.submission_id,
      reviewNumber: idx + 1,
      versionNumber: item.versionNumber,
      reviewerUserId: item.raw.admin_id,
      reviewerName:
        item.raw.admin?.display_name?.trim() ||
        item.raw.admin?.email ||
        "Admin Reviewer",
      decision: mapRawDecisionToReviewDecision(item.raw.decision),
      adminNotes,
      flaggedIssues,
      createdAt: item.createdAtIso,
    };
  });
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
  const ts = new Date(normalizeDbTimestamp(fromIso)).getTime();
  if (Number.isNaN(ts)) return null;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h waiting`;
  if (hours > 0) return `${hours}h ${mins}m waiting`;
  return `${Math.max(1, mins)}m waiting`;
}

export function buildBookSnapshotFromRaw(
  book: RawBookWorkflow
): BookSnapshotData {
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
  fallbackUserId: string
): Promise<RawSubmission> {
  if (book.book_submissions && book.book_submissions.length > 0) {
    return book.book_submissions[0];
  }

  const liveChapters = (book.Bookchapters ?? []).map(mapRawChapter);
  const bookSnapshot = buildBookSnapshotFromRaw(book);
  const initialStatus = mapRawBookStatusToSubmissionStatus(book.review_status);
  const nowIso = new Date().toISOString();

  const inserted = await executeGraphQL<{
    insert_libaray_book_submissions_one: RawSubmission;
  }>(INSERT_INITIAL_SUBMISSION, {
    object: {
      book_id: book.id,
      version_number: 1,
      status: toDbSubmissionStatusEnum(initialStatus),
      submitted_by: getRawBookAuthor(book)?.user_id || fallbackUserId,
      submitted_at: nowIso,
      content_snapshot: buildContentSnapshotPayload({
        authorNotes: "Initial submission snapshot",
        updatedAt: nowIso,
        bookSnapshot,
        chaptersSnapshot: liveChapters,
      }),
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
  const nowIso = new Date().toISOString();
  const submissionId = crypto.randomUUID();

  const res = await executeGraphQL<{
    insert_libaray_book_submissions_one: RawSubmission | null;
  }>(INSERT_INITIAL_SUBMISSION, {
    object: {
      id: submissionId,
      book_id: params.bookId,
      version_number: 1,
      status: "PENDING" satisfies DbSubmissionStatusEnum,
      submitted_by: params.submittedByUserId,
      submitted_at: nowIso,
      content_snapshot: buildContentSnapshotPayload({
        authorNotes: "Initial book submission",
        updatedAt: nowIso,
        bookSnapshot: params.bookSnapshot,
        chaptersSnapshot: chapters,
      }),
    },
  });

  const createdSubmissionId =
    res.insert_libaray_book_submissions_one?.id ?? submissionId;

  // Notify admins about the new submission in `libaray.notifications` + Email
  const admins = await getAdminRecipientAccounts();
  if (admins.length > 0) {
    const title = params.bookSnapshot.title;
    const authorLabel = params.authorName?.trim() || "Author";
    const notifications = admins.map((admin) => ({
      recipient_id: admin.id,
      actor_id: params.submittedByUserId,
      book_id: params.bookId,
      submission_id: createdSubmissionId,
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
      is_read: false,
    }));

    try {
      await executeGraphQL(INSERT_DASHBOARD_NOTIFICATIONS, { notifications });
    } catch (err) {
      console.error("Failed to save admin submission notification in DB:", err);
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
  const res = await executeGraphQL<{
    libaray_Book_by_pk: RawBookWorkflow | null;
    categories: { id: string; name: string }[];
  }>(GET_BOOK_WORKFLOW_DETAILS, { bookId });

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
  let rawSubs = book.book_submissions ?? [];
  if (rawSubs.length === 0) {
    const v1 = await ensureInitialSubmissionForBook(book, viewer.userId);
    rawSubs = [v1];
  }

  const submissions = rawSubs.map(mapRawSubmission);
  const reviewCycles = extractReviewCyclesFromSubmissions(book.id, rawSubs);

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

  const res = await executeGraphQL<{
    libaray_Book_by_pk: RawBookWorkflow | null;
  }>(GET_BOOK_WORKFLOW_DETAILS, { bookId: params.bookId });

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

  const buildAuthorNotification = (
    submissionId: string,
    versionNumber: number
  ) => {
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
    };
  };

  const latestSubmission = await ensureInitialSubmissionForBook(
    book,
    params.reviewerUserId
  );
  const versionNumber = latestSubmission.version_number;

  const existingReviewsCount = (book.book_submissions ?? []).reduce(
    (acc, s) => acc + (s.book_reviews?.length ?? 0),
    0
  );
  const nextReviewNumber = existingReviewsCount + 1;

  const notif = buildAuthorNotification(
    latestSubmission.id,
    latestSubmission.version_number
  );
  const notifications: Record<string, unknown>[] = notif
    ? [
        {
          recipient_id: notif.recipientId,
          actor_id: notif.actorId,
          book_id: book.id,
          submission_id: latestSubmission.id,
          type: notif.type,
          title: notif.title,
          body: notif.body,
          link: notif.link,
          metadata: notif.metadata,
          is_read: false,
        },
      ]
    : [];

  const nowIso = new Date().toISOString();
  const updatedContentSnapshot: Record<string, unknown> = {
    ...(latestSubmission.content_snapshot ?? {}),
    updatedAt: nowIso,
  };

  const txResult = await executeGraphQL<{
    insert_libaray_book_reviews_one: RawBookReview;
  }>(SUBMIT_ADMIN_REVIEW_TX, {
    bookId: book.id,
    bookReviewStatus,
    submissionId: latestSubmission.id,
    submissionStatus: toDbSubmissionStatusEnum(submissionStatus),
    updatedContentSnapshot,
    review: {
      submission_id: latestSubmission.id,
      admin_id: params.reviewerUserId,
      decision: toDbReviewDecisionEnum(params.decision),
      notes: encodeReviewNotes(effectiveNotes, flaggedIssues),
      created_at: nowIso,
    },
    notifications,
  });

  const insertedReview = txResult.insert_libaray_book_reviews_one;
  const reviewResult: BookReviewCycleRecord = {
    id: insertedReview.id,
    bookId: book.id,
    submissionId: latestSubmission.id,
    reviewNumber: nextReviewNumber,
    versionNumber,
    reviewerUserId: insertedReview.admin_id,
    reviewerName:
      insertedReview.admin?.display_name?.trim() ||
      insertedReview.admin?.email ||
      "Admin Reviewer",
    decision: params.decision,
    adminNotes: effectiveNotes,
    flaggedIssues,
    createdAt: normalizeDbTimestamp(insertedReview.created_at),
  };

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
        emailReason =
          err instanceof Error ? err.message : "Email send failed";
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

  const res = await executeGraphQL<{
    libaray_Book_by_pk: RawBookWorkflow | null;
    categories: { id: string; name: string }[];
  }>(GET_BOOK_WORKFLOW_DETAILS, { bookId: params.bookId });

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

  const existingSubs = book.book_submissions ?? [];
  const latestSub =
    existingSubs.length > 0
      ? existingSubs[0]
      : await ensureInitialSubmissionForBook(book, params.actorUserId);

  const latestSubVersion = latestSub.version_number;
  const latestStatus = mapRawBookStatusToSubmissionStatus(latestSub.status);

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

  const newSubmissionId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  const notifications = admins.map((admin) => ({
    recipient_id: admin.id,
    actor_id: params.actorUserId,
    book_id: book.id,
    submission_id: newSubmissionId,
    type: "book_resubmitted",
    title: "Book Resubmitted",
    body: `Book: ${title}\nAuthor: ${authorName}\nStatus: Pending Review\nVersion: v${nextVersion}${authorNotes ? `\nAuthor Note: ${authorNotes}` : ""}`,
    link: `/dashboard/library/reviews/${book.id}`,
    metadata: {
      bookId: book.id,
      bookTitle: title,
      statusLabel: "Pending Review",
      submissionId: newSubmissionId,
      versionNumber: nextVersion,
      ctaLabel: "Review Book",
    },
    is_read: false,
  }));

  const txResult = await executeGraphQL<{
    insert_libaray_book_submissions_one: RawSubmission;
  }>(SUBMIT_AUTHOR_RESUBMISSION_TX, {
    bookId: book.id,
    bookPatch,
    newSubmission: {
      id: newSubmissionId,
      book_id: book.id,
      version_number: nextVersion,
      status: "PENDING" satisfies DbSubmissionStatusEnum,
      submitted_by: params.actorUserId,
      submitted_at: nowIso,
      content_snapshot: buildContentSnapshotPayload({
        authorNotes,
        updatedAt: nowIso,
        bookSnapshot,
        chaptersSnapshot: finalChapters,
      }),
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
    submission: mapRawSubmission(txResult.insert_libaray_book_submissions_one),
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
      book_submissions?: RawSubmission[] | null;
    }>;
  };

  const res = await executeGraphQL<QueueQueryResult>(
    GET_ADMIN_REVIEW_QUEUE_BOOKS
  );

  const resubmitted: AdminQueueBookItem[] = [];
  const awaitingRevision: AdminQueueBookItem[] = [];

  for (const b of res.libaray_Book ?? []) {
    const rawSubs = b.book_submissions ?? [];
    const mappedSubs = rawSubs.map(mapRawSubmission);
    const bucket = computeWorkflowBucket(mappedSubs, b.review_status);

    if (bucket !== "resubmitted" && bucket !== "awaiting_revision") {
      continue;
    }

    const latestNonDraft = mappedSubs.find((s) => s.status !== "draft");
    const reviewCyclesAsc = extractReviewCyclesFromSubmissions(b.id, rawSubs);
    const latestReview =
      reviewCyclesAsc.length > 0
        ? reviewCyclesAsc[reviewCyclesAsc.length - 1]
        : null;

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
      versionNumber: latestNonDraft?.versionNumber ?? 1,
      bucket,
      statusLabel:
        bucket === "resubmitted" ? "Resubmitted" : "Awaiting Revision",
      latestSubmissionId: latestNonDraft?.id ?? null,
      submittedAt: latestNonDraft?.submittedAt ?? b.publicationDate,
      updatedAt:
        latestNonDraft?.updatedAt ??
        latestReview?.createdAt ??
        b.publicationDate,
      authorNotes: latestNonDraft?.authorNotes ?? null,
      latestAdminNotes: latestReview?.adminNotes ?? null,
      notesSentAt: latestReview?.createdAt ?? null,
      waitingDuration:
        bucket === "awaiting_revision"
          ? formatWaitingDuration(
              latestReview?.createdAt ?? latestNonDraft?.updatedAt ?? null
            )
          : null,
      reviewCount: reviewCyclesAsc.length,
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
  const res = await executeGraphQL<{
    libaray_notifications: Array<{
      id: string;
      recipient_id: string;
      actor_id: string | null;
      book_id: string | null;
      submission_id: string | null;
      type: string;
      title: string;
      body: string;
      link: string;
      metadata: Record<string, unknown> | null;
      is_read: boolean;
      created_at: string;
    }>;
  }>(GET_USER_DASHBOARD_NOTIFICATIONS, {
    recipientId: userId,
    limit,
  });

  const notifications: DashboardNotificationItem[] = (
    res.libaray_notifications ?? []
  ).map((n) => {
    const rawMeta = (n.metadata || {}) as DashboardNotificationItem["metadata"];
    return {
      id: n.id,
      recipientId: n.recipient_id,
      actorId: n.actor_id,
      type: n.type,
      title: n.title,
      body: n.body,
      link: n.link,
      metadata: {
        ...rawMeta,
        bookId: rawMeta.bookId ?? n.book_id ?? undefined,
        submissionId: rawMeta.submissionId ?? n.submission_id ?? undefined,
      },
      isRead: n.is_read,
      createdAt: n.created_at,
    };
  });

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
