import { executeGraphQL, type ExecuteGraphQLOptions } from "@/graphql/client";
import {
    GET_LIBRARY_USERS_WITH_ACTIVITY,
    GET_LIBRARY_USER_DETAILS,
} from "@/graphql/queries/library/users";
import {
    GET_LIBRARY_OVERVIEW_DATA,
    GET_ALL_LIBRARY_BOOKS,
    GET_BOOK_BY_ID,
    UPDATE_BOOK_REVIEW_STATUS,
    DELETE_LIBRARY_BOOK,
    FIND_USER_FOR_BOOK_SUBMIT_BY_EMAIL,
    FIND_USER_FOR_BOOK_SUBMIT_BY_ID,
    INSERT_AUTHOR_FOR_USER,
    INSERT_LIBRARY_BOOK,
} from "@/graphql/queries/library/books";
import {
    GET_LIBRARY_AUTHOR_PROFILE,
    GET_LIBRARY_AUTHOR_ACCOUNT,
    GET_LIBRARY_BOOKS_BY_USER,
    UPDATE_LIBRARY_AUTHOR_PROFILE,
    SEARCH_LIBRARY_USERS_BY_EMAIL,
} from "@/graphql/queries/library/authors";
import type {
    AuthorBookItem,
    BookEditorialReview,
    LibraryAuthorProfileData,
    LibraryAuthorSearchItem,
    LibraryKpiStats,
    PendingBookItem,
    SubmissionRecord,
    SubmissionStatus,
} from "./library.types";
import { getEditorialReviewById } from "./mock-data";
import { INSERT_LIBRARY_CHAPTER } from "@/graphql/queries/library/reviews";
import { createInitialSubmissionSnapshot } from "./review-workflow.service";
import type { ChapterSnapshotItem } from "./review-workflow.types";

const PRESENCE_WINDOW_MS = 90 * 1000; // 90 seconds per USER_ACTIVITY_AND_LTS_UPDATES.pdf

export interface LibraryUser {
    id: string;
    displayName: string;
    email: string;
    lastSeen: string | null;
    onlineAt: string | null;
    offlineAt: string | null;
    lastLoginAt: string | null;
    phoneNumber: string | null;
    emailVerified: boolean;
    disabled: boolean;
    accountStatus: "active" | "suspended";
    product: "studio" | "library";
    role: string;
    defaultRole: string;
    bookCount: number;
    projectCount: number;
    sessionCount: number;
    isAuthorProfile: boolean;
    authorName: string | null;
    online: boolean;
}

export interface LibraryUsersData {
    users: LibraryUser[];
    totalAccounts: number;
    activeUsers: number;
    suspendedUsers: number;
    onlineUsers: number;
    offlineUsers: number;
    verifiedEmails: number;
    authorAccounts: number;
    readerAccounts: number;
    isolatedStudioAccounts: number;
    totalPlatformAccounts: number;
}

interface LibraryUsersQueryResponse {
    auth_users: {
        id: string;
        display_name: string | null;
        email: string | null;
        last_seen: string | null;
        phone_number: string | null;
        email_verified: boolean | null;
        disabled: boolean | null;
        default_role: string | null;
        created_at: string | null;
        updated_at: string | null;
    }[];
    auth_user_activity: {
        user_id: string;
        last_login_at: string | null;
        last_login_product: string | null;
        account_status: string | null;
        created_at: string | null;
        updated_at: string | null;
    }[];
    libaray_user_session_presence: {
        user_id: string;
        is_online: boolean | null;
        last_seen: string | null;
    }[];
    libaray_user_sessions: {
        session_id: string;
        user_id: string;
        started_at: string | null;
        last_seen: string | null;
        ended_at: string | null;
    }[];
    libaray_Autor: {
        id: string;
        user_id: string | null;
        name: string;
        book_num: number | null;
    }[];
}

export async function getLibraryUsers(
    graphqlOptions?: ExecuteGraphQLOptions,
): Promise<LibraryUsersData> {
    const data = await executeGraphQL<LibraryUsersQueryResponse>(
        GET_LIBRARY_USERS_WITH_ACTIVITY,
        undefined,
        graphqlOptions,
    );

    const activityMap = new Map(
        data.auth_user_activity.map((item) => [item.user_id, item]),
    );

    const libPresenceMap = new Map(
        // data.libaray_user_presence.map((item) => [item.user_id, item]),
        data.libaray_user_session_presence.map((item) => [item.user_id, item]),
    );

    const libSessionsMap = new Map<
        string,
        LibraryUsersQueryResponse["libaray_user_sessions"]
    >();
    for (const session of data.libaray_user_sessions) {
        const list = libSessionsMap.get(session.user_id) ?? [];
        list.push(session);
        libSessionsMap.set(session.user_id, list);
    }

    const authorMap = new Map<
        string,
        { authorName: string; bookCount: number }
    >();
    for (const author of data.libaray_Autor) {
        if (!author.user_id) continue;
        const existing = authorMap.get(author.user_id);
        if (existing) {
            existing.bookCount += author.book_num ?? 0;
        } else {
            authorMap.set(author.user_id, {
                authorName: author.name,
                bookCount: author.book_num ?? 0,
            });
        }
    }

    const now = Date.now();
    const libraryUsers: LibraryUser[] = [];
    let isolatedStudioAccounts = 0;

    for (const user of data.auth_users) {
        const activity = activityMap.get(user.id);
        // const userProjects = projectsCount.get(user.id) ?? 0;
        // const userStudioSess = studioSessionsCount.get(user.id) ?? 0;

        // Strict product separation per USER_ACTIVITY_AND_LTS_UPDATES.pdf
        let product: "studio" | "library";
        if (
            activity?.last_login_product === "studio" ||
            activity?.last_login_product === "library"
        ) {
            product = activity.last_login_product;
        } else if (
            user.default_role === "admin" ||
            user.default_role === "me"
        ) {
            product = "studio";
        } else {
            product = "library";
        }

        if (product !== "library") {
            isolatedStudioAccounts += 1;
            continue;
        }

        const presence = libPresenceMap.get(user.id);
        const userLibSessions = libSessionsMap.get(user.id) ?? [];
        const latestSession = userLibSessions[0] ?? null;
        const authorInfo = authorMap.get(user.id);

        const accountStatus: "active" | "suspended" =
            user.disabled || activity?.account_status === "suspended"
                ? "suspended"
                : "active";

        const isDisabled = user.disabled === true || accountStatus === "suspended";

        const sessionLastSeenMs = latestSession?.last_seen
            ? new Date(latestSession.last_seen).getTime()
            : Number.NaN;

        const isSessionLive =
            latestSession != null &&
            latestSession.ended_at == null &&
            Number.isFinite(sessionLastSeenMs) &&
            now - sessionLastSeenMs >= -5000 &&
            now - sessionLastSeenMs <= PRESENCE_WINDOW_MS;

        const online =
            !isDisabled && (presence?.is_online === true || isSessionLive);

        const onlineAt =
            latestSession?.started_at ??
            activity?.last_login_at ??
            user.last_seen ??
            user.created_at ??
            null;

        const offlineAt = online
            ? null
            : latestSession?.ended_at ??
            latestSession?.last_seen ??
            presence?.last_seen ??
            activity?.updated_at ??
            user.last_seen ??
            null;

        const lastSeen =
            presence?.last_seen ??
            latestSession?.last_seen ??
            activity?.last_login_at ??
            user.last_seen ??
            null;

        const bookCount = authorInfo?.bookCount ?? 0;

        libraryUsers.push({
            id: user.id,
            displayName:
                user.display_name?.trim() ||
                authorInfo?.authorName?.trim() ||
                "Unnamed User",
            email: user.email ?? "",
            lastSeen,
            onlineAt,
            offlineAt,
            lastLoginAt: activity?.last_login_at ?? onlineAt,
            phoneNumber: user.phone_number,
            emailVerified: user.email_verified === true,
            disabled: isDisabled,
            accountStatus,
            product: "library",
            role: user.default_role || (authorInfo ? "author" : "user"),
            defaultRole: user.default_role || (authorInfo ? "author" : "user"),
            bookCount,
            projectCount: bookCount,
            sessionCount: userLibSessions.length,
            isAuthorProfile: Boolean(authorInfo),
            authorName: authorInfo?.authorName ?? null,
            online,
        });
    }

    // Sort: Online users first, then by most recent onlineAt
    libraryUsers.sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        const timeA = a.onlineAt ? new Date(a.onlineAt).getTime() : 0;
        const timeB = b.onlineAt ? new Date(b.onlineAt).getTime() : 0;
        return timeB - timeA;
    });

    const activeUsers = libraryUsers.filter(
        (u) => u.accountStatus === "active" && !u.disabled,
    ).length;
    const suspendedUsers = libraryUsers.length - activeUsers;
    const onlineUsers = libraryUsers.filter((u) => u.online).length;
    const offlineUsers = libraryUsers.length - onlineUsers;
    const authorAccounts = libraryUsers.filter(
        (u) => u.role === "author" || u.isAuthorProfile,
    ).length;
    const readerAccounts = libraryUsers.filter(
        (u) => u.role !== "author" && !u.isAuthorProfile,
    ).length;

    return {
        users: libraryUsers,
        totalAccounts: libraryUsers.length,
        activeUsers,
        suspendedUsers,
        onlineUsers,
        offlineUsers,
        verifiedEmails: libraryUsers.filter((u) => u.emailVerified).length,
        authorAccounts,
        readerAccounts,
        isolatedStudioAccounts,
        totalPlatformAccounts: data.auth_users.length,
    };
}

export async function getLibraryUserDetails(
    userId: string,
    graphqlOptions?: ExecuteGraphQLOptions,
) {
    const result = await executeGraphQL<{
        auth_users_by_pk: {
            id: string;
            display_name: string | null;
            email: string | null;
            phone_number: string | null;
            email_verified: boolean | null;
            disabled: boolean | null;
            default_role: string | null;
            last_seen: string | null;
            created_at: string | null;
            updated_at: string | null;
            user_auth: {
                id: string;
                name: string;
                bio: string;
                image_url: string | null;
                book_num: number;
                followers_num: number | null;
            }[];
            user_reading_aggregate: { aggregate: { count: number } | null };
            user_fav_aggregate: { aggregate: { count: number } | null };
            UserReview_aggregate: { aggregate: { count: number } | null };
        } | null;
        auth_user_activity_by_pk: {
            user_id: string;
            last_login_at: string;
            last_login_product: string;
            account_status: string;
            created_at: string;
            updated_at: string;
        } | null;
        // libaray_user_presence: {
        libaray_user_session_presence: {
            user_id: string;
            is_online: boolean;
            last_seen: string | null;
        }[];
        libaray_user_sessions: {
            id: string;
            user_id: string;
            started_at: string;
            last_seen: string;
            ended_at: string | null;
            // user_agent: string | null;
            // ip_address: string | null;
        }[];
        libaray_chapter_read_sessions: {
            id: string;
            chapter_id: string;
            started_at: string;
            last_heartbeat_at: string;
            ended_at: string;
            accumulated_sec: number;
        }[];
    }>(GET_LIBRARY_USER_DETAILS, { userId }, graphqlOptions);

    const user = result.auth_users_by_pk;
    if (!user) return null;

    const activity = result.auth_user_activity_by_pk;
    // const presence = result.libaray_user_presence[0] ?? null;
    const presence = result.libaray_user_session_presence[0] ?? null;
    const userSessions = result.libaray_user_sessions ?? [];
    const latestSession = userSessions[0] ?? null;

    const accountStatus: "active" | "suspended" =
        user.disabled || activity?.account_status === "suspended"
            ? "suspended"
            : "active";

    const isOnline =
        accountStatus === "active" &&
        !user.disabled &&
        Boolean(presence?.is_online);

    const onlineAt =
        latestSession?.started_at ??
        activity?.last_login_at ??
        user.last_seen ??
        user.created_at ??
        null;

    const offlineAt = isOnline
        ? null
        : latestSession?.ended_at ??
        latestSession?.last_seen ??
        presence?.last_seen ??
        activity?.updated_at ??
        user.last_seen ??
        null;

    const totalBooks = (user.user_auth ?? []).reduce(
        (sum, a) => sum + (a.book_num ?? 0),
        0,
    );

    let books: AuthorBookItem[] = [];
    if ((user.user_auth ?? []).length > 0) {
        try {
            books = await getLibraryBooksByUser(user.id);
        } catch (err) {
            console.error("Failed to load books for library user:", err);
        }
    }

    return {
        user: {
            id: user.id,
            name:
                user.display_name ||
                user.user_auth?.[0]?.name ||
                user.email ||
                "Unknown User",
            email: user.email,
            phoneNumber: user.phone_number,
            emailVerified: user.email_verified === true,
            disabled: user.disabled === true || accountStatus === "suspended",
            role: user.default_role || "author",
            accountStatus,
            product: (activity?.last_login_product === "studio"
                ? "studio"
                : "library") as "studio" | "library",
            online: isOnline,
            onlineAt,
            offlineAt,
            lastSeen:
                presence?.last_seen ??
                latestSession?.last_seen ??
                user.last_seen ??
                null,
            bookCount: totalBooks,
            readingCount: user.user_reading_aggregate?.aggregate?.count ?? 0,
            favoritesCount: user.user_fav_aggregate?.aggregate?.count ?? 0,
            reviewsCount: user.UserReview_aggregate?.aggregate?.count ?? 0,
        },
        authorProfiles: user.user_auth ?? [],
        books,
        userSessions,
        chapterReadSessions: result.libaray_chapter_read_sessions ?? [],
    };
}

// ─────────────────────── Library Overview & Real Data Integration ───────────────────────

export interface GraphQLBook {
    id: string;
    title: string;
    ISBN: string | number | null;
    coverImage: string | null;
    description: string | null;
    publicationDate: string | null;
    review_status: string | null;
    total_pages: number | null;
    chapter_num: number | null;
    views_count: number | null;
    book_category?: {
        id: string;
        name: string;
    }[] | null;
    Book_Author?: {
        id: string;
        name: string;
        image_url: string | null;
        followers_num: number | null;
        book_num: number | null;
    }[] | null;
    Bookchapters?: {
        id: string;
        chapter_num: number;
        title: string;
        content: unknown;
        Create_at?: string;
    }[] | null;
}

function getBookAuthor(b: GraphQLBook) {
    return Array.isArray(b.Book_Author) ? (b.Book_Author[0] ?? null) : null;
}

export interface LibraryOverviewGraphQLResponse {
    totalBooks: { aggregate: { count: number } };
    approvedBooks: { aggregate: { count: number } };
    pendingBooks: { aggregate: { count: number } };
    rejectedBooks: { aggregate: { count: number } };
    totalAuthors: { aggregate: { count: number } };
    totalUsers: { aggregate: { count: number } };
    pendingReviewBooks: GraphQLBook[];
    recentSubmissions: GraphQLBook[];
    categories: { id: string; name: string }[];
}

export interface LibraryOverviewData {
    kpiStats: LibraryKpiStats;
    pendingBooks: PendingBookItem[];
    submissions: SubmissionRecord[];
    categories: { id: string; name: string }[];
}

function formatLibraryDate(dateStr: string | null) {
    if (!dateStr) {
        return {
            date: "Recently",
            time: "Live Index",
            isToday: false,
            timeAgo: "Recently",
        };
    }

    const d = new Date(dateStr);
    if (isNaN(d.getTime())) {
        return {
            date: dateStr,
            time: "Archival",
            isToday: false,
            timeAgo: dateStr,
        };
    }

    const now = Date.now();
    const diff = Math.max(0, Math.floor((now - d.getTime()) / 1000));
    const isToday =
        diff < 24 * 3600 &&
        d.getDate() === new Date().getDate() &&
        d.getMonth() === new Date().getMonth();

    let timeAgo = "Just now";
    if (diff >= 3600 * 24 * 30) {
        timeAgo = `${Math.floor(diff / (3600 * 24 * 30))}mo ago`;
    } else if (diff >= 3600 * 24) {
        timeAgo = `${Math.floor(diff / (3600 * 24))}d ago`;
    } else if (diff >= 3600) {
        timeAgo = `${Math.floor(diff / 3600)}h ago`;
    } else if (diff >= 60) {
        timeAgo = `${Math.floor(diff / 60)}m ago`;
    }

    const dateFormatted = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });

    const timeFormatted =
        d.toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
        }) + " EST";

    return {
        date: isToday ? `Today (${timeAgo})` : dateFormatted,
        time: timeFormatted,
        isToday,
        timeAgo,
    };
}

function mapBookStatus(status: string | null | undefined): SubmissionStatus {
    const s = (status || "").toLowerCase().trim();
    if (s === "approved") return "Approved";
    if (s === "pending" || s === "pending_review") return "Pending Review";
    if (s === "rejected") return "Rejected";
    if (s === "edit_requested" || s === "changes_requested") return "Changes Requested";
    if (s === "draft") return "Draft";
    return "Pending Review";
}

const COVER_THEMES: PendingBookItem["coverTheme"][] = [
    "teal",
    "navy",
    "light",
    "amber",
    "slate",
];

const AVATAR_BGS = [
    "bg-[#FFF3EE] text-[#E8785A]",
    "bg-indigo-50 text-indigo-700",
    "bg-emerald-50 text-emerald-700",
    "bg-purple-50 text-purple-700",
    "bg-amber-50 text-amber-700",
];

export interface LibraryOverviewDateFilter {
    startDate?: string; // YYYY-MM-DD
    endDate?: string;   // YYYY-MM-DD
    startTimestamp?: string; // ISO
    endTimestamp?: string;   // ISO
}

export async function getLibraryOverview(
    dateFilter?: LibraryOverviewDateFilter,
): Promise<LibraryOverviewData> {
    const hasDateFilter = Boolean(dateFilter?.startDate && dateFilter?.endDate);
    const pubDateClause = hasDateFilter
        ? {
            publicationDate: {
                _gte: dateFilter!.startDate,
                _lte: dateFilter!.endDate,
            },
        }
        : {};

    const variables = {
        bookWhere: pubDateClause,
        approvedWhere: {
            ...pubDateClause,
            review_status: { _eq: "approved" },
        },
        pendingWhere: {
            ...pubDateClause,
            review_status: { _in: ["pending_review", "pending", "draft"] },
        },
        rejectedWhere: {
            ...pubDateClause,
            review_status: { _eq: "rejected" },
        },
        userWhere:
            dateFilter?.startTimestamp && dateFilter?.endTimestamp
                ? {
                    created_at: {
                        _gte: dateFilter.startTimestamp,
                        _lte: dateFilter.endTimestamp,
                    },
                }
                : {},
    };

    const raw = await executeGraphQL<LibraryOverviewGraphQLResponse>(
        GET_LIBRARY_OVERVIEW_DATA,
        variables,
    );

    const totalBooksCount = raw.totalBooks?.aggregate?.count ?? 0;
    const approvedBooksCount = raw.approvedBooks?.aggregate?.count ?? 0;
    const pendingBooksCount = raw.pendingBooks?.aggregate?.count ?? 0;
    const rejectedBooksCount = raw.rejectedBooks?.aggregate?.count ?? 0;
    const totalAuthorsCount = raw.totalAuthors?.aggregate?.count ?? 0;
    const totalUsersCount = raw.totalUsers?.aggregate?.count ?? 0;

    const indexedPercent = totalBooksCount > 0
        ? `${((approvedBooksCount / totalBooksCount) * 100).toFixed(1)}%`
        : "100%";

    const kpiStats: LibraryKpiStats = {
        totalUsers: totalUsersCount,
        usersTrend: "12.4%",
        totalAuthors: totalAuthorsCount,
        authorsTrend: "+14.2%",
        totalBooks: totalBooksCount,
        indexedPercent,
        pendingBooksBase: pendingBooksCount,
        approvedBooks: approvedBooksCount,
        activeCatalogPercent: indexedPercent,
        rejectedBooks: rejectedBooksCount,
    };

    // Map pending spotlight books (or fallback to top items awaiting review or recent items)
    const spotlightSource = (raw.pendingReviewBooks && raw.pendingReviewBooks.length > 0)
        ? raw.pendingReviewBooks
        : (raw.recentSubmissions || []).slice(0, 3);

    const pendingBooks: PendingBookItem[] = spotlightSource.map((b, i) => {
        const dateInfo = formatLibraryDate(b.publicationDate);
        const bookAuthor = getBookAuthor(b);
        const isbnText = b.ISBN ? `ISBN ${b.ISBN}` : "رقم الإيداع غير مدرج";
        const theme = COVER_THEMES[i % COVER_THEMES.length];
        const categoryName = (Array.isArray(b.book_category) && b.book_category[0]?.name)
            ? b.book_category[0].name.trim()
            : "عام";
        const pages = b.total_pages && b.total_pages > 0 ? b.total_pages : 0;
        const pagesDisplay = pages > 0 ? `${pages} صفحة` : "غير محدد";

        return {
            id: b.id,
            category: categoryName,
            timeAgo: dateInfo.timeAgo,
            title: b.title.trim(),
            author: bookAuthor?.name ? bookAuthor.name.trim() : "مؤلف غير مسجل",
            pages,
            fileSize: pagesDisplay,
            secondaryAction: i % 2 === 0 ? "Quick Reject" : "Inspect",
            coverTheme: theme,
            coverTitle: b.title.trim().slice(0, 32),
            coverSubtitle: bookAuthor?.name ? bookAuthor.name.trim() : isbnText,
            isbn: isbnText,
            coverImageUrl: b.coverImage && b.coverImage.trim() !== "" ? b.coverImage.trim() : null,
        };
    });

    // Map recent submissions table
    const submissions: SubmissionRecord[] = (raw.recentSubmissions || []).map((b, i) => {
        const dateInfo = formatLibraryDate(b.publicationDate);
        const bookAuthor = getBookAuthor(b);
        const authorName = bookAuthor?.name ? bookAuthor.name.trim() : "مؤلف غير مسجل";
        const authorInitials = authorName
            .trim()
            .split(/\s+/)
            .map((p) => p[0])
            .join("")
            .slice(0, 2)
            .toUpperCase() || "ك";

        const authorEmail = bookAuthor?.name
            ? `${bookAuthor.name.trim()}`
            : "مؤلف المنصة";

        const isbnText = b.ISBN ? `ISBN ${b.ISBN}` : "غير مسجل";
        const pagesText = b.total_pages && b.total_pages > 0 ? `${b.total_pages} صفحة` : "—";
        const status = mapBookStatus(b.review_status);
        const theme = COVER_THEMES[i % COVER_THEMES.length];
        const categoryName = (Array.isArray(b.book_category) && b.book_category[0]?.name)
            ? b.book_category[0].name.trim()
            : "عام";

        return {
            id: b.id,
            title: b.title.trim(),
            isbn: isbnText,
            pages: pagesText,
            authorName,
            authorEmail,
            authorInitials,
            authorAvatarBg: AVATAR_BGS[i % AVATAR_BGS.length],
            authorAvatarUrl: bookAuthor?.image_url && bookAuthor.image_url.trim() !== "" ? bookAuthor.image_url.trim() : undefined,
            submittedDate: dateInfo.date,
            submittedTime: dateInfo.time,
            isToday: dateInfo.isToday,
            status,
            coverTheme: theme,
            category: categoryName,
            fileSize: pagesText,
            description: b.description || undefined,
            coverImageUrl: b.coverImage && b.coverImage.trim() !== "" ? b.coverImage.trim() : undefined,
            wordCount: b.total_pages ? `${Math.round((b.total_pages * 250) / 1000)}k` : undefined,
            chapterCount: b.chapter_num ?? undefined,
            authorBooksCount: bookAuthor?.book_num ?? undefined,
        };
    });

    return {
        kpiStats,
        pendingBooks,
        submissions,
        categories: raw.categories || [],
    };
}

export async function updateBookReviewStatus(
    id: string,
    status: string,
): Promise<{ id: string; review_status: string } | null> {
    const result = await executeGraphQL<{
        update_libaray_Book_by_pk: { id: string; review_status: string } | null;
    }>(UPDATE_BOOK_REVIEW_STATUS, {
        id,
        review_status: status,
    });

    return result.update_libaray_Book_by_pk ?? null;
}

// ─────────────────────── Author Profile & Author Books ───────────────────────

function mapAuthorBook(b: GraphQLBook): AuthorBookItem {
    const dateInfo = formatLibraryDate(b.publicationDate);
    const categoryName =
        Array.isArray(b.book_category) && b.book_category[0]?.name
            ? b.book_category[0].name.trim()
            : "عام";

    return {
        id: b.id,
        title: (b.title || "").trim() || "Untitled",
        coverImageUrl:
            b.coverImage && b.coverImage.trim() !== "" ? b.coverImage.trim() : undefined,
        category: categoryName,
        isbn: b.ISBN ? String(b.ISBN) : "—",
        chapterCount: b.chapter_num ?? 0,
        pageCount: b.total_pages ?? 0,
        viewsCount: b.views_count ?? 0,
        status: mapBookStatus(b.review_status),
        rawStatus: b.review_status || "",
        lastUpdated: b.publicationDate ? dateInfo.date : "—",
        lastUpdatedAgo: b.publicationDate ? dateInfo.timeAgo : "—",
    };
}

function buildAuthorBookStats(books: AuthorBookItem[]): LibraryAuthorProfileData["stats"] {
    return {
        total: books.length,
        approved: books.filter((b) => b.status === "Approved").length,
        pending: books.filter((b) => b.status === "Pending Review").length,
        changes: books.filter((b) => b.status === "Changes Requested").length,
        rejected: books.filter((b) => b.status === "Rejected").length,
        drafts: books.filter((b) => b.status === "Draft").length,
        totalPages: books.reduce((sum, b) => sum + b.pageCount, 0),
        totalChapters: books.reduce((sum, b) => sum + b.chapterCount, 0),
        totalViews: books.reduce((sum, b) => sum + b.viewsCount, 0),
    };
}

export async function getLibraryBooksByUser(userId: string): Promise<AuthorBookItem[]> {
    const result = await executeGraphQL<{ libaray_Book: GraphQLBook[] }>(
        GET_LIBRARY_BOOKS_BY_USER,
        { userId },
    );
    return (result.libaray_Book ?? []).map(mapAuthorBook);
}

export async function getLibraryAuthorProfile(
    authorId: string,
    graphqlOptions?: ExecuteGraphQLOptions,
): Promise<LibraryAuthorProfileData | null> {
    const result = await executeGraphQL<{
        libaray_Autor_by_pk: {
            id: string;
            name: string | null;
            bio: string | null;
            image_url: string | null;
            book_num: number | null;
            followers_num: number | null;
            user_id: string | null;
        } | null;
        libaray_Book: GraphQLBook[];
    }>(GET_LIBRARY_AUTHOR_PROFILE, { authorId }, graphqlOptions);

    const author = result.libaray_Autor_by_pk;
    if (!author) return null;

    let account: LibraryAuthorProfileData["account"] = null;
    if (author.user_id) {
        try {
            const accountResult = await executeGraphQL<{
                auth_users_by_pk: {
                    id: string;
                    display_name: string | null;
                    email: string | null;
                    phone_number: string | null;
                    email_verified: boolean | null;
                    disabled: boolean | null;
                    created_at: string | null;
                    last_seen: string | null;
                } | null;
            }>(GET_LIBRARY_AUTHOR_ACCOUNT, { userId: author.user_id }, graphqlOptions);

            const u = accountResult.auth_users_by_pk;
            if (u) {
                account = {
                    id: u.id,
                    displayName: u.display_name,
                    email: u.email,
                    phoneNumber: u.phone_number,
                    emailVerified: u.email_verified === true,
                    disabled: u.disabled === true,
                    createdAt: u.created_at,
                    lastSeen: u.last_seen,
                };
            }
        } catch (err) {
            console.error("Failed to load author account:", err);
        }
    }

    const books = (result.libaray_Book ?? []).map(mapAuthorBook);

    return {
        author: {
            id: author.id,
            name: author.name?.trim() || account?.displayName || "Unnamed Author",
            bio: author.bio,
            imageUrl:
                author.image_url && author.image_url.trim() !== ""
                    ? author.image_url.trim()
                    : undefined,
            bookCount: Math.max(author.book_num ?? 0, books.length),
            followersCount: author.followers_num ?? 0,
            userId: author.user_id,
        },
        account,
        books,
        stats: buildAuthorBookStats(books),
    };
}

export async function updateLibraryAuthorProfile(
    authorId: string,
    input: {
        name?: string;
        bio?: string;
        imageUrl?: string | null;
    },
    graphqlOptions?: ExecuteGraphQLOptions,
) {
    const changes: Record<string, unknown> = {};
    if (typeof input.name === "string" && input.name.trim()) {
        changes.name = input.name.trim();
    }
    if (typeof input.bio === "string") {
        changes.bio = input.bio.trim();
    }
    if (input.imageUrl !== undefined) {
        changes.image_url =
            typeof input.imageUrl === "string" && input.imageUrl.trim()
                ? input.imageUrl.trim()
                : null;
    }

    const res = await executeGraphQL<{
        update_libaray_Autor_by_pk: {
            id: string;
            name: string;
            bio: string | null;
            image_url: string | null;
        } | null;
    }>(
        UPDATE_LIBRARY_AUTHOR_PROFILE,
        { authorId, changes },
        graphqlOptions,
    );

    return res.update_libaray_Autor_by_pk ?? null;
}

export async function deleteLibraryBook(
    id: string,
): Promise<{ id: string; title: string } | null> {
    const result = await executeGraphQL<{
        delete_libaray_Book_by_pk: { id: string; title: string } | null;
    }>(DELETE_LIBRARY_BOOK, { id });

    return result.delete_libaray_Book_by_pk ?? null;
}

export interface LibraryCatalogData {
    books: SubmissionRecord[];
    totalCount: number;
    categories: { id: string; name: string }[];
}

export async function getAllLibraryBooks(limit = 200, offset = 0): Promise<LibraryCatalogData> {
    const raw = await executeGraphQL<{
        libaray_Book: GraphQLBook[];
        libaray_Book_aggregate: { aggregate: { count: number } };
        categories: { id: string; name: string }[];
    }>(GET_ALL_LIBRARY_BOOKS, { limit, offset });

    const totalCount = raw.libaray_Book_aggregate?.aggregate?.count ?? 0;

    const books: SubmissionRecord[] = (raw.libaray_Book || []).map((b, i) => {
        const dateInfo = formatLibraryDate(b.publicationDate);
        const bookAuthor = getBookAuthor(b);
        const authorName = bookAuthor?.name ? bookAuthor.name.trim() : "مؤلف غير مسجل";
        const authorInitials = authorName
            .trim()
            .split(/\s+/)
            .map((p) => p[0])
            .join("")
            .slice(0, 2)
            .toUpperCase() || "ك";

        const authorEmail = bookAuthor?.name
            ? `${bookAuthor.name.trim()}`
            : "مؤلف المنصة";

        const isbnText = b.ISBN ? `ISBN ${b.ISBN}` : "غير مسجل";
        const pagesText = b.total_pages && b.total_pages > 0 ? `${b.total_pages} صفحة` : "—";
        const status = mapBookStatus(b.review_status);
        const theme = COVER_THEMES[i % COVER_THEMES.length];
        const categoryName = (Array.isArray(b.book_category) && b.book_category[0]?.name)
            ? b.book_category[0].name.trim()
            : "عام";

        return {
            id: b.id,
            title: b.title.trim(),
            isbn: isbnText,
            pages: pagesText,
            authorName,
            authorEmail,
            authorInitials,
            authorAvatarBg: AVATAR_BGS[i % AVATAR_BGS.length],
            authorAvatarUrl: bookAuthor?.image_url && bookAuthor.image_url.trim() !== "" ? bookAuthor.image_url.trim() : undefined,
            submittedDate: dateInfo.date,
            submittedTime: dateInfo.time,
            isToday: dateInfo.isToday,
            status,
            coverTheme: theme,
            category: categoryName,
            fileSize: pagesText,
            description: b.description || undefined,
            coverImageUrl: b.coverImage && b.coverImage.trim() !== "" ? b.coverImage.trim() : undefined,
            wordCount: b.total_pages ? `${Math.round((b.total_pages * 250) / 1000)}k` : undefined,
            chapterCount: b.chapter_num ?? undefined,
            authorBooksCount: bookAuthor?.book_num ?? undefined,
        };
    });

    return {
        books,
        totalCount,
        categories: raw.categories || [],
    };
}

export async function getBookEditorialDetails(id: string): Promise<BookEditorialReview> {
    try {
        const result = await executeGraphQL<{
            libaray_Book_by_pk: GraphQLBook | null;
        }>(GET_BOOK_BY_ID, { id });

        const b = result.libaray_Book_by_pk;
        if (b) {
            const dateInfo = formatLibraryDate(b.publicationDate);
            const bookAuthor = getBookAuthor(b);
            const categoryName = (Array.isArray(b.book_category) && b.book_category[0]?.name)
                ? b.book_category[0].name.trim()
                : "عام";
            const authorName = bookAuthor?.name ? bookAuthor.name.trim() : "مؤلف غير مسجل";
            const pages = b.total_pages && b.total_pages > 0 ? b.total_pages : 120;
            const isbnText = b.ISBN ? `ISBN ${b.ISBN}` : "غير مسجل";

            const rawChapters = Array.isArray(b.Bookchapters) ? b.Bookchapters : [];
            const mappedChapters = rawChapters.map((ch, idx) => {
                let paragraphs: string[] = [];
                if (Array.isArray(ch.content)) {
                    paragraphs = ch.content
                        .map((item) => (typeof item === "string" ? item : String(item ?? "")))
                        .filter((s) => s.trim().length > 0);
                } else if (typeof ch.content === "string" && ch.content.trim()) {
                    paragraphs = ch.content
                        .split(/\n+/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                }
                return {
                    number: ch.chapter_num || idx + 1,
                    title: ch.title?.trim() || `الفصل ${ch.chapter_num || idx + 1}`,
                    subtitle: b.title.trim(),
                    paragraphs,
                };
            });

            const totalWords = mappedChapters.reduce(
                (sum, ch) =>
                    sum +
                    ch.paragraphs.reduce(
                        (pSum, p) => pSum + p.split(/\s+/).filter(Boolean).length,
                        0,
                    ),
                0,
            );
            const wordCountText =
                totalWords > 0
                    ? totalWords >= 1000
                        ? `${(totalWords / 1000).toFixed(1)}k`
                        : String(totalWords)
                    : `${Math.round((pages * 250) / 1000)}k`;

            return {
                id: b.id,
                bookTitle: b.title.trim(),
                bookSubtitle: b.description ? b.description.slice(0, 120) : "مخطوطة النشر الرقمي",
                description: b.description?.trim() || "",
                edition: "الطبعة الأولى",
                category: categoryName,
                version: "v1.0.0",
                status: mapBookStatus(b.review_status),
                submittedBy: authorName,
                submittedDate: dateInfo.date,
                editorialQueue: "قائمة التدقيق والمراجعة التحريرية",
                isbn: isbnText,
                pageCount: pages,
                wordCount: wordCountText,
                chapterCount: mappedChapters.length || b.chapter_num || 0,
                assetArchiveSize: `${(pages * 0.045 + 3.2).toFixed(1)} MB`,
                coverTheme: "teal",
                coverImageUrl: b.coverImage && b.coverImage.trim() !== "" ? b.coverImage.trim() : undefined,
                author: {
                    id: bookAuthor?.id,
                    name: authorName,
                    degree: "مؤلف معتمد في المنصة",
                    email: `${authorName.replace(/\s+/g, "_")}@author.platform`,
                    avatarInitials: authorName.slice(0, 2),
                    avatarBg: "bg-emerald-50 text-emerald-800",
                    avatarUrl: bookAuthor?.image_url || undefined,
                    verified: true,
                    booksCount: bookAuthor?.book_num || 1,
                    avgRating: 4.9,
                    tier: "مؤلف معتمد",
                },
                chapters: mappedChapters,
                flaggedIssues: ["Format & Layout"],
                revisionDirectives: "ملاحظات وتوجيهات التحرير الخاصة بالمخطوطة ومراجعة الصياغة والتنسيق.",
            };
        }
    } catch (err) {
        console.error("Error fetching book by id from Hasura:", err);
    }

    return getEditorialReviewById(id);
}

// ─────────────────────── Search Users by Email & Submit New Book ───────────────────────

export async function searchLibraryUsersByEmail(
    query: string,
    limit = 15,
): Promise<LibraryAuthorSearchItem[]> {
    const trimmed = query.trim();
    const pattern = trimmed ? `%${trimmed}%` : "%";

    const res = await executeGraphQL<{
        auth_users: {
            id: string;
            email: string | null;
            display_name: string | null;
            default_role: string | null;
            user_auth: {
                id: string;
                name: string | null;
                image_url: string | null;
            }[];
        }[];
    }>(SEARCH_LIBRARY_USERS_BY_EMAIL, {
        emailQuery: pattern,
        textQuery: pattern,
        limit,
    });

    return (res.auth_users ?? [])
        .filter((u) => Boolean(u.email))
        .map((u) => {
            const author = u.user_auth?.[0];
            return {
                userId: u.id,
                email: u.email || "",
                displayName: u.display_name?.trim() || author?.name?.trim() || u.email || "User",
                role: u.default_role || "author",
                authorId: author?.id ?? null,
                authorName: author?.name?.trim() ?? null,
                avatarUrl: author?.image_url?.trim() || undefined,
            };
        });
}

export interface CreateLibraryBookInput {
    title: string;
    description?: string;
    categoryId?: string | null;
    isbn?: string | null;
    pages?: number | null;
    chapterNum?: number | null;
    coverImage?: string | null;
    targetEmail?: string | null;
    actorUserId: string;
    canSelectOtherAuthor: boolean;
    chapters?: Array<{
        chapter_num: number;
        title: string;
        paragraphs: string[];
    }>;
}

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createLibraryBook(input: CreateLibraryBookInput) {
    const title = input.title.trim();
    if (!title) {
        throw new Error("Book title is required.");
    }

    type UserWithAuthor = {
        id: string;
        email: string | null;
        display_name: string | null;
        user_auth: {
            id: string;
            name: string | null;
            image_url: string | null;
            book_num: number | null;
        }[];
    };

    let targetUser: UserWithAuthor | null = null;

    if (input.canSelectOtherAuthor && input.targetEmail && input.targetEmail.trim()) {
        const res = await executeGraphQL<{ auth_users: UserWithAuthor[] }>(
            FIND_USER_FOR_BOOK_SUBMIT_BY_EMAIL,
            { email: input.targetEmail.trim().toLowerCase() },
        );
        targetUser = res.auth_users?.[0] ?? null;
        if (!targetUser) {
            throw new Error(`No user account found with email "${input.targetEmail.trim()}".`);
        }
    } else {
        const res = await executeGraphQL<{ auth_users_by_pk: UserWithAuthor | null }>(
            FIND_USER_FOR_BOOK_SUBMIT_BY_ID,
            { id: input.actorUserId },
        );
        targetUser = res.auth_users_by_pk ?? null;
        if (!targetUser) {
            throw new Error("Could not resolve the logged-in user account.");
        }
    }

    let authorId = targetUser.user_auth?.[0]?.id ?? null;

    if (!authorId) {
        const authorDisplayName =
            targetUser.display_name?.trim() ||
            (targetUser.email ? targetUser.email.split("@")[0] : "Author");

        const createdAuthor = await executeGraphQL<{
            insert_libaray_Autor_one: { id: string; name: string; user_id: string } | null;
        }>(INSERT_AUTHOR_FOR_USER, {
            object: {
                name: authorDisplayName,
                user_id: targetUser.id,
                bio: "",
                book_num: 0,
            },
        });

        const newAuthorId = createdAuthor.insert_libaray_Autor_one?.id ?? null;
        if (!newAuthorId) {
            throw new Error("Failed to create author profile for this user.");
        }
        authorId = newAuthorId;
    }

    const object: Record<string, unknown> = {
        title,
        description: input.description?.trim() || "",
        author_id: authorId,
        publicationDate: new Date().toISOString().slice(0, 10),
        review_status: "pending_review",
    };

    if (input.categoryId && UUID_REGEX.test(input.categoryId.trim())) {
        object.Category_id = input.categoryId.trim();
    }

    if (input.coverImage && input.coverImage.trim()) {
        object.coverImage = input.coverImage.trim();
    }

    if (typeof input.pages === "number" && Number.isFinite(input.pages) && input.pages > 0) {
        object.total_pages = Math.round(input.pages);
    }

    if (
        typeof input.chapterNum === "number" &&
        Number.isFinite(input.chapterNum) &&
        input.chapterNum > 0
    ) {
        object.chapter_num = Math.round(input.chapterNum);
    } else if (Array.isArray(input.chapters) && input.chapters.length > 0) {
        object.chapter_num = input.chapters.length;
    }

    if (input.isbn) {
        const digits = input.isbn.replace(/\D/g, "");
        if (digits) {
            const parsed = Number(digits);
            if (Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 2147483647) {
                object.ISBN = parsed;
            }
        }
    }

    const inserted = await executeGraphQL<{
        insert_libaray_Book_one: GraphQLBook | null;
    }>(INSERT_LIBRARY_BOOK, { object });

    const b = inserted.insert_libaray_Book_one;
    if (!b) {
        throw new Error("Database did not return the created book.");
    }

    // Save extracted manuscript chapters to libaray_Chapter
    const savedChapters: ChapterSnapshotItem[] = [];
    if (Array.isArray(input.chapters) && input.chapters.length > 0) {
        for (let i = 0; i < input.chapters.length; i++) {
            const ch = input.chapters[i];
            const chNum = ch.chapter_num || i + 1;
            const chTitle = ch.title.trim() || `الفصل ${chNum}`;
            const chParagraphs = ch.paragraphs
                .map((p) => p.trim())
                .filter(Boolean);

            if (chParagraphs.length === 0) continue;

            const insertedCh = await executeGraphQL<{
                insert_libaray_Chapter_one: {
                    id: string;
                    title: string;
                    chapter_num: number;
                } | null;
            }>(INSERT_LIBRARY_CHAPTER, {
                object: {
                    book__id: b.id,
                    chapter_num: chNum,
                    title: chTitle,
                    content: chParagraphs,
                    Create_at: new Date().toISOString(),
                },
            });

            savedChapters.push({
                id: insertedCh.insert_libaray_Chapter_one?.id,
                chapter_num: chNum,
                title: chTitle,
                paragraphs: chParagraphs,
            });
        }
    }

    // Automatically record immutable v1 submission snapshot
    const catName =
        Array.isArray(b.book_category) && b.book_category[0]?.name
            ? b.book_category[0].name.trim()
            : "عام";
    await createInitialSubmissionSnapshot({
        bookId: b.id,
        submittedByUserId: targetUser.id,
        authorName:
            targetUser.user_auth?.[0]?.name?.trim() ||
            targetUser.display_name?.trim() ||
            targetUser.email ||
            "Author",
        bookSnapshot: {
            title: b.title.trim(),
            description: (b.description || "").trim(),
            coverImage: b.coverImage?.trim() || null,
            categoryId: input.categoryId || null,
            categoryName: catName,
            isbn: b.ISBN ? String(b.ISBN) : null,
            totalPages: b.total_pages ?? 0,
            chapterNum: savedChapters.length || b.chapter_num || 0,
        },
        chaptersSnapshot: savedChapters,
    });

    return {
        book: b,
        authorEmail: targetUser.email || "",
        chaptersSaved: savedChapters.length,
    };
}

/**
 * Resolves the `libaray_Autor.id` for a logged-in user, creating an Author profile
 * row automatically if the user has the `author` role but no row yet.
 */
export async function resolveOrCreateAuthorIdForUser(
    userId: string,
): Promise<{
    authorId: string | null;
    displayName: string;
    email: string;
}> {
    const res = await executeGraphQL<{
        auth_users_by_pk: {
            id: string;
            email: string | null;
            display_name: string | null;
            user_auth: {
                id: string;
                name: string | null;
            }[];
        } | null;
    }>(FIND_USER_FOR_BOOK_SUBMIT_BY_ID, { id: userId });

    const user = res.auth_users_by_pk;
    if (!user) {
        return { authorId: null, displayName: "Author", email: "" };
    }

    const email = user.email || "";
    const existingAuthor = user.user_auth?.[0];
    if (existingAuthor?.id) {
        return {
            authorId: existingAuthor.id,
            displayName: existingAuthor.name?.trim() || user.display_name?.trim() || email || "Author",
            email,
        };
    }

    const authorDisplayName =
        user.display_name?.trim() || (email ? email.split("@")[0] : "Author");

    try {
        const created = await executeGraphQL<{
            insert_libaray_Autor_one: { id: string; name: string; user_id: string } | null;
        }>(INSERT_AUTHOR_FOR_USER, {
            object: {
                name: authorDisplayName,
                user_id: user.id,
                bio: "",
                book_num: 0,
            },
        });
        return {
            authorId: created.insert_libaray_Autor_one?.id ?? null,
            displayName: authorDisplayName,
            email,
        };
    } catch (err) {
        console.error("Failed to auto-create author profile for user:", err);
        return { authorId: null, displayName: authorDisplayName, email };
    }
}





