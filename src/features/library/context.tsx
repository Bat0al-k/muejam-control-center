"use client";

import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import {
  LibraryActiveDrawerType,
  LibraryActiveModalType,
  LibraryAlert,
  LibraryDateRangeOption,
  LibraryKpiStats,
  LibraryToastMessage,
  PendingBookItem,
  SubmissionFilter,
  SubmissionRecord,
} from "./library.types";
import { INITIAL_LIBRARY_ALERTS } from "./mock-data";

export interface LibraryCategoryOption {
  id: string;
  name: string;
}

export interface CreateSubmissionPayload {
  title: string;
  authorName?: string;
  authorEmail?: string;
  isbn?: string;
  pages?: string;
  chapterNum?: string;
  categoryId?: string;
  category?: string;
  description?: string;
  tags?: string[];
  coverImage?: string;
  manuscriptFile?: string;
  manuscriptFileObj?: File | null;
}

interface LibraryContextType {
  libraryStatus: "loading" | "live" | "error";
  dateRange: LibraryDateRangeOption;
  setDateRange: (range: LibraryDateRangeOption) => void;
  isRefreshing: boolean;
  syncLatency: number;
  refreshLibrary: (options?: { silent?: boolean }) => Promise<void>;

  kpiStats: LibraryKpiStats;
  alerts: LibraryAlert[];
  pendingBooks: PendingBookItem[];
  submissions: SubmissionRecord[];
  categories: LibraryCategoryOption[];
  filteredSubmissions: SubmissionRecord[];

  searchQuery: string;
  setSearchQuery: (query: string) => void;
  activeTab: SubmissionFilter;
  setActiveTab: (tab: SubmissionFilter) => void;
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;

  approveBook: (
    book: PendingBookItem,
    options?: { skipPersist?: boolean }
  ) => Promise<void>;
  rejectBook: (
    book: PendingBookItem,
    options?: { skipPersist?: boolean; reason?: string }
  ) => Promise<void>;
  requestChangesForBook: (
    book: PendingBookItem,
    note?: string,
    options?: { skipPersist?: boolean }
  ) => Promise<void>;
  createSubmission: (payload: CreateSubmissionPayload) => Promise<boolean>;
  exportLibraryReport: (format: "csv" | "json", scope: string) => void;

  activeModal: LibraryActiveModalType;
  openModal: (modal: LibraryActiveModalType) => void;
  closeModal: () => void;

  activeDrawer: LibraryActiveDrawerType;
  openDrawer: (drawer: LibraryActiveDrawerType) => void;
  closeDrawer: () => void;

  toasts: LibraryToastMessage[];
  showToast: (
    type: "success" | "error" | "info",
    message: string,
    title?: string
  ) => void;
  dismissToast: (id: string) => void;
}

const LibraryContext = createContext<LibraryContextType | undefined>(undefined);

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [libraryStatus, setLibraryStatus] = useState<"loading" | "live" | "error">("loading");
  const [dateRange, setDateRange] = useState<LibraryDateRangeOption>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncLatency, setSyncLatency] = useState(28);

  const [kpiStats, setKpiStats] = useState<LibraryKpiStats>({
    totalUsers: 0,
    usersTrend: "0%",
    totalAuthors: 0,
    authorsTrend: "0%",
    totalBooks: 0,
    indexedPercent: "0%",
    pendingBooksBase: 0,
    approvedBooks: 0,
    activeCatalogPercent: "0%",
    rejectedBooks: 0,
  });
  const [alerts] = useState<LibraryAlert[]>(INITIAL_LIBRARY_ALERTS);
  const [pendingBooks, setPendingBooks] = useState<PendingBookItem[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [categories, setCategories] = useState<LibraryCategoryOption[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<SubmissionFilter>("all");
  const [currentPage, setCurrentPage] = useState(1);

  const [activeModal, setActiveModal] =
    useState<LibraryActiveModalType>(null);
  const [activeDrawer, setActiveDrawer] =
    useState<LibraryActiveDrawerType>(null);
  const [toasts, setToasts] = useState<LibraryToastMessage[]>([]);

  const showToast = useCallback(
    (type: "success" | "error" | "info", message: string, title?: string) => {
      const id = `lib-toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, message, title }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchOverviewData = useCallback(
    async (range: LibraryDateRangeOption, signal?: AbortSignal) => {
      const start = performance.now();
      const params = new URLSearchParams();
      if (range && range !== "all") {
        params.set("range", range);
      }
      const queryStr = params.toString();
      const url = queryStr
        ? `/api/library/overview?${queryStr}`
        : "/api/library/overview";

      const res = await fetch(url, {
        method: "GET",
        cache: "no-store",
        signal,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.message || "Failed to load library overview");
      }

      const data = await res.json();
      const elapsed = Math.round(performance.now() - start);
      return { data, elapsed: elapsed > 0 ? elapsed : 24 };
    },
    []
  );

  // Fetch real Library overview data from API whenever dateRange changes
  useEffect(() => {
    const controller = new AbortController();

    async function loadLibraryOverview() {
      try {
        setLibraryStatus("loading");
        const { data, elapsed } = await fetchOverviewData(
          dateRange,
          controller.signal
        );
        if (!controller.signal.aborted && data) {
          if (data.kpiStats) setKpiStats(data.kpiStats);
          if (Array.isArray(data.pendingBooks)) setPendingBooks(data.pendingBooks);
          if (Array.isArray(data.submissions)) setSubmissions(data.submissions);
          if (Array.isArray(data.categories)) setCategories(data.categories);
          setSyncLatency(elapsed);
          setLibraryStatus("live");
        }
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("Library overview fetch error:", error);
        if (!controller.signal.aborted) setLibraryStatus("error");
      }
    }

    loadLibraryOverview();

    return () => {
      controller.abort();
    };
  }, [dateRange, fetchOverviewData]);

  const refreshLibrary = useCallback(
    async (options?: { silent?: boolean }) => {
      setIsRefreshing(true);
      try {
        const { data, elapsed } = await fetchOverviewData(dateRange);
        if (data.kpiStats) setKpiStats(data.kpiStats);
        if (Array.isArray(data.pendingBooks)) setPendingBooks(data.pendingBooks);
        if (Array.isArray(data.submissions)) setSubmissions(data.submissions);
        if (Array.isArray(data.categories)) setCategories(data.categories);
        setSyncLatency(elapsed);
        setLibraryStatus("live");
        if (!options?.silent) {
          showToast(
            "success",
            `Library catalog & editorial queue synchronized (${elapsed}ms).`
          );
        }
      } catch (err) {
        console.error("Library refresh failed:", err);
        setLibraryStatus("error");
        if (!options?.silent) {
          showToast(
            "error",
            err instanceof Error
              ? err.message
              : "Failed to sync with library catalog."
          );
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [dateRange, fetchOverviewData, showToast]
  );

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((item) => {
      if (
        activeTab === "pending" &&
        item.status !== "Pending Review" &&
        item.status !== "Draft"
      ) {
        return false;
      }
      if (activeTab === "approved" && item.status !== "Approved") {
        return false;
      }
      if (
        activeTab === "issues" &&
        item.status !== "Rejected" &&
        item.status !== "Changes Requested"
      ) {
        return false;
      }

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q) ||
        item.authorEmail.toLowerCase().includes(q) ||
        item.isbn.toLowerCase().includes(q)
      );
    });
  }, [submissions, searchQuery, activeTab]);

  const approveBook = async (
    book: PendingBookItem,
    options?: { skipPersist?: boolean }
  ) => {
    setPendingBooks((prev) => prev.filter((b) => b.id !== book.id));
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.id === book.id || sub.title === book.title
          ? { ...sub, status: "Approved" }
          : sub
      )
    );
    setKpiStats((prev) => ({
      ...prev,
      approvedBooks: prev.approvedBooks + 1,
      pendingBooksBase: Math.max(0, prev.pendingBooksBase - 1),
    }));
    setActiveModal(null);
    showToast(
      "success",
      `"${book.title}" has been approved and indexed in the catalog.`
    );

    if (options?.skipPersist) return;

    try {
      await fetch(`/api/library/books/${encodeURIComponent(book.id)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "approved",
          adminNotes: "All changes approved.",
          flaggedIssues: [],
          sendEmail: true,
        }),
      });
    } catch (e) {
      console.error("Failed to persist approval review:", e);
    }
  };

  const rejectBook = async (
    book: PendingBookItem,
    options?: { skipPersist?: boolean; reason?: string }
  ) => {
    setPendingBooks((prev) => prev.filter((b) => b.id !== book.id));
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.id === book.id || sub.title === book.title
          ? { ...sub, status: "Rejected" }
          : sub
      )
    );
    setKpiStats((prev) => ({
      ...prev,
      rejectedBooks: prev.rejectedBooks + 1,
      pendingBooksBase: Math.max(0, prev.pendingBooksBase - 1),
    }));
    setActiveModal(null);
    showToast("info", `"${book.title}" was marked as policy non-compliant.`);

    if (options?.skipPersist) return;

    try {
      await fetch(`/api/library/books/${encodeURIComponent(book.id)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "rejected",
          adminNotes:
            options?.reason?.trim() ||
            "Rejected due to editorial policy non-compliance.",
          flaggedIssues: [],
          sendEmail: true,
        }),
      });
    } catch (e) {
      console.error("Failed to persist rejection review:", e);
    }
  };

  const requestChangesForBook = async (
    book: PendingBookItem,
    note?: string,
    options?: { skipPersist?: boolean }
  ) => {
    setPendingBooks((prev) => prev.filter((b) => b.id !== book.id));
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.id === book.id || sub.title === book.title
          ? { ...sub, status: "Changes Requested" }
          : sub
      )
    );
    setActiveModal(null);
    showToast(
      "info",
      note
        ? `Changes requested for "${book.title}": ${note}`
        : `Requested editorial revisions for "${book.title}".`
    );

    if (options?.skipPersist) return;

    try {
      await fetch(`/api/library/books/${encodeURIComponent(book.id)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "changes_requested",
          adminNotes: note?.trim() || "Editorial revisions requested.",
          flaggedIssues: [],
          sendEmail: true,
        }),
      });
    } catch (e) {
      console.error("Failed to persist changes requested review:", e);
    }
  };

  const createSubmission = async (
    payload: CreateSubmissionPayload
  ): Promise<boolean> => {
    try {
      let res: Response;

      if (payload.manuscriptFileObj) {
        const formData = new FormData();
        formData.append("title", payload.title.trim());
        formData.append("description", payload.description?.trim() || "");
        if (payload.categoryId) formData.append("categoryId", payload.categoryId);
        if (payload.isbn?.trim()) formData.append("isbn", payload.isbn.trim());
        if (payload.pages?.trim()) formData.append("pages", payload.pages.trim());
        if (payload.chapterNum?.trim()) {
          formData.append("chapterNum", payload.chapterNum.trim());
        }
        if (payload.coverImage) formData.append("coverImage", payload.coverImage);
        if (payload.authorEmail?.trim()) {
          formData.append("authorEmail", payload.authorEmail.trim());
        }
        formData.append("manuscript", payload.manuscriptFileObj);

        res = await fetch("/api/library/books", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/library/books", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: payload.title.trim(),
            description: payload.description?.trim() || "",
            categoryId: payload.categoryId || undefined,
            isbn: payload.isbn?.trim() || undefined,
            pages: payload.pages?.trim() || undefined,
            chapterNum: payload.chapterNum?.trim() || undefined,
            coverImage: payload.coverImage || undefined,
            authorEmail: payload.authorEmail?.trim() || undefined,
          }),
        });
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || "Failed to submit book.");
      }

      setActiveModal(null);
      showToast(
        "success",
        `"${payload.title.trim()}" submitted to the editorial review queue.`
      );
      await refreshLibrary({ silent: true });
      return true;
    } catch (error) {
      console.error("Book submission error:", error);
      showToast(
        "error",
        error instanceof Error
          ? error.message
          : "Failed to submit publication."
      );
      return false;
    }
  };

  const exportLibraryReport = (format: "csv" | "json", scope: string) => {
    let records = submissions;
    if (scope === "Pending Editorial Queue") {
      records = submissions.filter(
        (s) => s.status === "Pending Review" || s.status === "Draft"
      );
    } else if (scope === "Approved Books Ledger") {
      records = submissions.filter((s) => s.status === "Approved");
    } else if (scope === "Policy Non-Compliant & Rejections") {
      records = submissions.filter(
        (s) => s.status === "Rejected" || s.status === "Changes Requested"
      );
    }

    const safeSlug = scope
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `library-${safeSlug}-${dateRange}-${dateStamp}.${format}`;

    let content: string;
    let mimeType: string;

    if (format === "json") {
      content = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          dateRange,
          scope,
          kpiStats,
          totalRecords: records.length,
          records: records.map((r) => ({
            id: r.id,
            title: r.title,
            author: r.authorName,
            category: r.category || "عام",
            isbn: r.isbn,
            pages: r.pages,
            status: r.status,
            submittedDate: r.submittedDate,
          })),
        },
        null,
        2
      );
      mimeType = "application/json;charset=utf-8;";
    } else {
      const headers = [
        "ID",
        "Title",
        "Author",
        "Category",
        "ISBN",
        "Pages",
        "Status",
        "Submitted Date",
      ];
      const rows = records.map((r) =>
        [
          r.id,
          r.title,
          r.authorName,
          r.category || "عام",
          r.isbn,
          r.pages,
          r.status,
          r.submittedDate,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
      // Prefix with UTF-8 BOM so Arabic titles open properly in Excel
      content = `\uFEFF${headers.join(",")}\n${rows.join("\n")}`;
      mimeType = "text/csv;charset=utf-8;";
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setActiveModal(null);
    showToast(
      "success",
      `Downloaded ${records.length} record(s) from "${scope}" as ${format.toUpperCase()}.`
    );
  };

  return (
    <LibraryContext.Provider
      value={{
        libraryStatus,
        dateRange,
        setDateRange,
        isRefreshing,
        syncLatency,
        refreshLibrary,
        kpiStats,
        alerts,
        pendingBooks,
        submissions,
        categories,
        filteredSubmissions,
        searchQuery,
        setSearchQuery,
        activeTab,
        setActiveTab,
        currentPage,
        setCurrentPage,
        approveBook,
        rejectBook,
        requestChangesForBook,
        createSubmission,
        exportLibraryReport,
        activeModal,
        openModal: setActiveModal,
        closeModal: () => setActiveModal(null),
        activeDrawer,
        openDrawer: setActiveDrawer,
        closeDrawer: () => setActiveDrawer(null),
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  const context = useContext(LibraryContext);
  if (!context) {
    throw new Error("useLibrary must be used within a LibraryProvider");
  }
  return context;
}

export function useLibraryOptional() {
  return useContext(LibraryContext);
}
