import { NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/features/auth/permissions";
import { USER_ROLES } from "@/features/auth/roles";
import {
    createLibraryBook,
    getAllLibraryBooks,
    getLibraryBooksByUser,
} from "@/features/library/library.service";
import {
    parseManuscriptFile,
    type ParsedManuscriptChapter,
} from "@/features/library/manuscript-parser";

export async function GET(request: Request) {
    try {
        const auth = await getCurrentAuth();

        if (!auth) {
            return NextResponse.json(
                { message: "Authentication required" },
                { status: 401 },
            );
        }

        const permissions = ROLE_PERMISSIONS[auth.role] ?? [];
        if (
            !permissions.includes(PERMISSIONS.LIBRARY_VIEW) &&
            !permissions.includes(PERMISSIONS.BOOKS_VIEW_ALL) &&
            !permissions.includes(PERMISSIONS.BOOKS_VIEW_OWN)
        ) {
            return NextResponse.json(
                { message: "Access forbidden" },
                { status: 403 },
            );
        }

        // Author sees ONLY their own books (Section 2 & 11)
        if (auth.role === USER_ROLES.AUTHOR) {
            const ownBooks = await getLibraryBooksByUser(auth.userId);
            const mapped = ownBooks.map((b) => ({
                id: b.id,
                title: b.title,
                isbn: b.isbn !== "—" ? `ISBN ${b.isbn}` : "غير مسجل",
                pages: b.pageCount > 0 ? `${b.pageCount} صفحة` : "—",
                authorName: "My Publication",
                authorEmail: "",
                authorInitials: "AU",
                authorAvatarBg: "bg-[#FFF3EE] text-[#E8785A]",
                submittedDate: b.lastUpdated,
                submittedTime: b.lastUpdatedAgo,
                status: b.status,
                coverTheme: "teal" as const,
                category: b.category,
                coverImageUrl: b.coverImageUrl,
                chapterCount: b.chapterCount,
            }));
            const uniqueCategories = Array.from(
                new Set(ownBooks.map((b) => b.category).filter(Boolean)),
            ).map((name) => ({ id: name, name }));

            return NextResponse.json({
                books: mapped,
                totalCount: mapped.length,
                categories: uniqueCategories,
                role: auth.role,
            });
        }

        const { searchParams } = new URL(request.url);
        const limit = parseInt(searchParams.get("limit") || "200", 10);
        const offset = parseInt(searchParams.get("offset") || "0", 10);

        const data = await getAllLibraryBooks(limit, offset);
        return NextResponse.json({ ...data, role: auth.role });
    } catch (error) {
        console.error("Library books GET error:", error);
        return NextResponse.json(
            {
                message: "Failed to load Library books catalog",
                error: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 },
        );
    }
}

export async function POST(request: Request) {
    try {
        const auth = await getCurrentAuth();

        if (!auth) {
            return NextResponse.json(
                { message: "Authentication required" },
                { status: 401 },
            );
        }

        const permissions = ROLE_PERMISSIONS[auth.role] ?? [];
        if (
            !permissions.includes(PERMISSIONS.BOOKS_UPLOAD) &&
            !permissions.includes(PERMISSIONS.BOOKS_APPROVE) &&
            !permissions.includes(PERMISSIONS.BOOKS_REVIEW) &&
            !permissions.includes(PERMISSIONS.LIBRARY_VIEW)
        ) {
            return NextResponse.json(
                { message: "Access forbidden" },
                { status: 403 },
            );
        }

        const contentType = request.headers.get("content-type") || "";

        let title = "";
        let description: string | undefined;
        let categoryId: string | null = null;
        let isbn: string | null = null;
        let parsedPages: number | null = null;
        let parsedChapters: number | null = null;
        let coverImage: string | null = null;
        let authorEmail: string | null = null;
        let chapters: ParsedManuscriptChapter[] = [];

        if (contentType.includes("multipart/form-data")) {
            const formData = await request.formData();
            const getStr = (key: string) => {
                const v = formData.get(key);
                return typeof v === "string" ? v : "";
            };

            title = getStr("title");
            description = getStr("description") || undefined;
            categoryId = getStr("categoryId") || null;
            isbn = getStr("isbn") || null;
            const pagesStr = getStr("pages").trim();
            const chaptersStr = getStr("chapterNum").trim();
            parsedPages = pagesStr !== "" ? Number(pagesStr) : null;
            parsedChapters = chaptersStr !== "" ? Number(chaptersStr) : null;
            coverImage = getStr("coverImage") || null;
            authorEmail = getStr("authorEmail") || null;

            const manuscriptEntry = formData.get("manuscript");
            if (manuscriptEntry && manuscriptEntry instanceof File && manuscriptEntry.size > 0) {
                const arrayBuffer = await manuscriptEntry.arrayBuffer();
                const parsed = await parseManuscriptFile({
                    buffer: Buffer.from(arrayBuffer),
                    filename: manuscriptEntry.name,
                    mimeType: manuscriptEntry.type,
                    bookTitle: title,
                });
                chapters = parsed.chapters;
                if (!parsedPages || !Number.isFinite(parsedPages) || parsedPages <= 0) {
                    parsedPages = parsed.estimatedPages;
                }
                if (!parsedChapters || !Number.isFinite(parsedChapters) || parsedChapters <= 0) {
                    parsedChapters = parsed.chapters.length;
                }
            }
        } else {
            const body = (await request.json().catch(() => ({}))) as {
                title?: string;
                description?: string;
                categoryId?: string;
                isbn?: string;
                pages?: string | number;
                chapterNum?: string | number;
                coverImage?: string;
                authorEmail?: string;
                chapters?: ParsedManuscriptChapter[];
            };

            title = body.title || "";
            description = body.description;
            categoryId = body.categoryId || null;
            isbn = body.isbn || null;
            parsedPages =
                body.pages !== undefined && body.pages !== ""
                    ? Number(body.pages)
                    : null;
            parsedChapters =
                body.chapterNum !== undefined && body.chapterNum !== ""
                    ? Number(body.chapterNum)
                    : null;
            coverImage = body.coverImage || null;
            authorEmail = body.authorEmail || null;
            if (Array.isArray(body.chapters)) {
                chapters = body.chapters;
            }
        }

        if (!title || !title.trim()) {
            return NextResponse.json(
                { message: "Book title is required." },
                { status: 400 },
            );
        }

        const canSelectOtherAuthor =
            auth.role === USER_ROLES.DEVELOPER || auth.role === USER_ROLES.ADMIN;

        const result = await createLibraryBook({
            title,
            description,
            categoryId,
            isbn,
            pages: parsedPages,
            chapterNum: parsedChapters,
            coverImage,
            targetEmail: canSelectOtherAuthor ? authorEmail : null,
            actorUserId: auth.userId,
            canSelectOtherAuthor,
            chapters,
        });

        return NextResponse.json(
            {
                success: true,
                book: result.book,
                authorEmail: result.authorEmail,
                chaptersSaved: result.chaptersSaved,
            },
            { status: 201 },
        );
    } catch (error) {
        console.error("Library books POST error:", error);
        const message =
            error instanceof Error ? error.message : "Failed to submit new book.";
        const status =
            message.includes("No user account found") ||
            message.includes("required") ||
            message.includes("Unsupported manuscript") ||
            message.includes("Could not extract")
                ? 400
                : 500;
        return NextResponse.json({ message }, { status });
    }
}
