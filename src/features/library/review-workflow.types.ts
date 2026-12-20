export type SubmissionWorkflowStatus =
  | "draft"
  | "pending"
  | "changes_requested"
  | "approved"
  | "rejected";

export type ReviewDecision = "changes_requested" | "approved" | "rejected";

export type WorkflowBucket =
  | "resubmitted"
  | "awaiting_revision"
  | "new_submission"
  | "approved"
  | "rejected"
  | "draft";

export interface BookSnapshotData {
  title: string;
  description: string;
  coverImage?: string | null;
  categoryId?: string | null;
  categoryName?: string;
  isbn?: string | null;
  totalPages?: number;
  chapterNum?: number;
}

export interface ChapterSnapshotItem {
  id?: string;
  chapter_num: number;
  title: string;
  paragraphs: string[];
}

export interface BookSubmissionVersion {
  id: string;
  bookId: string;
  versionNumber: number;
  status: SubmissionWorkflowStatus;
  submittedByUserId: string | null;
  authorNotes: string | null;
  bookSnapshot: BookSnapshotData;
  chaptersSnapshot: ChapterSnapshotItem[];
  submittedAt: string;
  updatedAt: string;
}

export interface BookReviewCycleRecord {
  id: string;
  bookId: string;
  submissionId: string;
  reviewNumber: number;
  versionNumber: number;
  reviewerUserId: string | null;
  reviewerName: string;
  decision: ReviewDecision;
  adminNotes: string;
  flaggedIssues: string[];
  createdAt: string;
}

export interface BookWorkflowDetails {
  book: {
    id: string;
    title: string;
    description: string;
    coverImage?: string;
    categoryId?: string | null;
    categoryName: string;
    isbn: string;
    totalPages: number;
    chapterNum: number;
    reviewStatus: string;
    publicationDate: string | null;
    author: {
      id: string | null;
      name: string;
      imageUrl?: string;
      userId: string | null;
      bookNum: number;
    };
  };
  liveChapters: ChapterSnapshotItem[];
  submissions: BookSubmissionVersion[];
  reviewCycles: BookReviewCycleRecord[];
  categories: { id: string; name: string }[];
  currentVersion: number;
  workflowBucket: WorkflowBucket;
  canAuthorEdit: boolean;
  viewerRole: string;
  isAdminViewer: boolean;
}

export interface AdminQueueBookItem {
  bookId: string;
  title: string;
  coverImage?: string;
  authorName: string;
  authorId: string | null;
  categoryName: string;
  versionNumber: number;
  bucket: "resubmitted" | "awaiting_revision";
  statusLabel: "Resubmitted" | "Awaiting Revision";
  latestSubmissionId: string | null;
  submittedAt: string | null;
  updatedAt: string | null;
  authorNotes: string | null;
  latestAdminNotes: string | null;
  notesSentAt: string | null;
  waitingDuration: string | null;
  reviewCount: number;
}

export interface DashboardNotificationItem {
  id: string;
  recipientId: string;
  actorId: string | null;
  type: string;
  title: string;
  body: string;
  link: string;
  metadata: {
    bookId?: string;
    bookTitle?: string;
    statusLabel?: string;
    adminNotes?: string;
    flaggedIssues?: string[];
    submissionId?: string;
    versionNumber?: number;
    ctaLabel?: string;
    secondaryCtaLabel?: string;
    secondaryLink?: string;
    [key: string]: unknown;
  };
  isRead: boolean;
  createdAt: string;
}
