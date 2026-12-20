import "server-only";

import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import type {
  BookReviewCycleRecord,
  BookSnapshotData,
  BookSubmissionVersion,
  ChapterSnapshotItem,
  DashboardNotificationItem,
  ReviewDecision,
  SubmissionWorkflowStatus,
} from "./review-workflow.types";

interface WorkflowStoreData {
  submissions: BookSubmissionVersion[];
  reviewCycles: BookReviewCycleRecord[];
  notifications: DashboardNotificationItem[];
}

const STORE_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(STORE_DIR, "library-workflow-store.json");

let writeQueue: Promise<void> = Promise.resolve();

async function readStore(): Promise<WorkflowStoreData> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<WorkflowStoreData>;
    return {
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      reviewCycles: Array.isArray(parsed.reviewCycles) ? parsed.reviewCycles : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    };
  } catch {
    return { submissions: [], reviewCycles: [], notifications: [] };
  }
}

async function mutateStore<T>(
  mutator: (data: WorkflowStoreData) => T | Promise<T>
): Promise<T> {
  let result!: T;
  const run = writeQueue.then(async () => {
    const data = await readStore();
    result = await mutator(data);
    await fs.mkdir(STORE_DIR, { recursive: true });
    const tmpPath = `${STORE_PATH}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf-8");
    await fs.rename(tmpPath, STORE_PATH);
  });
  writeQueue = run.catch(() => {});
  await run;
  return result;
}

export async function getStoreSubmissionsForBook(
  bookId: string
): Promise<BookSubmissionVersion[]> {
  const data = await readStore();
  return data.submissions
    .filter((s) => s.bookId === bookId)
    .sort((a, b) => b.versionNumber - a.versionNumber);
}

export async function getStoreReviewCyclesForBook(
  bookId: string
): Promise<BookReviewCycleRecord[]> {
  const data = await readStore();
  return data.reviewCycles
    .filter((r) => r.bookId === bookId)
    .sort((a, b) => a.reviewNumber - b.reviewNumber);
}

export async function getAllStoreWorkflowState(): Promise<WorkflowStoreData> {
  return readStore();
}

export async function ensureStoreInitialSubmission(params: {
  bookId: string;
  submittedByUserId: string | null;
  status: SubmissionWorkflowStatus;
  authorNotes?: string | null;
  bookSnapshot: BookSnapshotData;
  chaptersSnapshot: ChapterSnapshotItem[];
}): Promise<BookSubmissionVersion> {
  return mutateStore((data) => {
    const existing = data.submissions
      .filter((s) => s.bookId === params.bookId)
      .sort((a, b) => b.versionNumber - a.versionNumber);

    if (existing.length > 0) {
      return existing[0];
    }

    const now = new Date().toISOString();
    const created: BookSubmissionVersion = {
      id: crypto.randomUUID(),
      bookId: params.bookId,
      versionNumber: 1,
      status: params.status,
      submittedByUserId: params.submittedByUserId,
      authorNotes: params.authorNotes ?? "Initial submission snapshot",
      bookSnapshot: params.bookSnapshot,
      chaptersSnapshot: params.chaptersSnapshot,
      submittedAt: now,
      updatedAt: now,
    };
    data.submissions.push(created);
    return created;
  });
}

export async function saveStoreAdminReview(params: {
  bookId: string;
  submissionId: string;
  submissionStatus: SubmissionWorkflowStatus;
  versionNumber: number;
  reviewerUserId: string;
  reviewerName: string;
  decision: ReviewDecision;
  adminNotes: string;
  flaggedIssues: string[];
}): Promise<BookReviewCycleRecord> {
  return mutateStore((data) => {
    const now = new Date().toISOString();
    const sub = data.submissions.find((s) => s.id === params.submissionId);
    if (sub) {
      sub.status = params.submissionStatus;
      sub.updatedAt = now;
    }

    const existingReviews = data.reviewCycles.filter(
      (r) => r.bookId === params.bookId
    );
    const nextReviewNumber =
      existingReviews.length > 0
        ? Math.max(...existingReviews.map((r) => r.reviewNumber)) + 1
        : 1;

    const cycle: BookReviewCycleRecord = {
      id: crypto.randomUUID(),
      bookId: params.bookId,
      submissionId: params.submissionId,
      reviewNumber: nextReviewNumber,
      versionNumber: params.versionNumber,
      reviewerUserId: params.reviewerUserId,
      reviewerName: params.reviewerName,
      decision: params.decision,
      adminNotes: params.adminNotes,
      flaggedIssues: params.flaggedIssues,
      createdAt: now,
    };
    data.reviewCycles.push(cycle);
    return cycle;
  });
}

export async function saveStoreAuthorResubmission(params: {
  bookId: string;
  versionNumber: number;
  submittedByUserId: string;
  authorNotes: string | null;
  bookSnapshot: BookSnapshotData;
  chaptersSnapshot: ChapterSnapshotItem[];
}): Promise<BookSubmissionVersion> {
  return mutateStore((data) => {
    const now = new Date().toISOString();
    const created: BookSubmissionVersion = {
      id: crypto.randomUUID(),
      bookId: params.bookId,
      versionNumber: params.versionNumber,
      status: "pending",
      submittedByUserId: params.submittedByUserId,
      authorNotes: params.authorNotes,
      bookSnapshot: params.bookSnapshot,
      chaptersSnapshot: params.chaptersSnapshot,
      submittedAt: now,
      updatedAt: now,
    };
    data.submissions.push(created);
    return created;
  });
}

export async function appendStoreNotifications(
  items: Array<Omit<DashboardNotificationItem, "id" | "createdAt">>
): Promise<void> {
  if (items.length === 0) return;
  await mutateStore((data) => {
    const now = new Date().toISOString();
    for (const item of items) {
      data.notifications.unshift({
        id: crypto.randomUUID(),
        recipientId: item.recipientId,
        actorId: item.actorId,
        type: item.type,
        title: item.title,
        body: item.body,
        link: item.link,
        metadata: item.metadata ?? {},
        isRead: false,
        createdAt: now,
      });
    }
  });
}

export async function getStoreUserNotifications(
  userId: string,
  limit = 50
): Promise<{
  notifications: DashboardNotificationItem[];
  unreadCount: number;
}> {
  const data = await readStore();
  const mine = data.notifications
    .filter((n) => n.recipientId === userId)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .slice(0, limit);
  return {
    notifications: mine,
    unreadCount: mine.filter((n) => !n.isRead).length,
  };
}

export async function markStoreNotificationsRead(
  userId: string,
  ids?: string[]
): Promise<void> {
  await mutateStore((data) => {
    const idSet = ids && ids.length > 0 ? new Set(ids) : null;
    for (const n of data.notifications) {
      if (n.recipientId !== userId) continue;
      if (!idSet || idSet.has(n.id)) {
        n.isRead = true;
      }
    }
  });
}
