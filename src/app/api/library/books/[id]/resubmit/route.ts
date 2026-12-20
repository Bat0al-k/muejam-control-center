import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { resubmitBookByAuthor } from "@/features/library/review-workflow.service";
import { parseManuscriptFile } from "@/features/library/manuscript-parser";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getCurrentAuth();
    if (!auth) {
      return NextResponse.json(
        { message: "Authentication required" },
        { status: 401 }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    let title = "";
    let description = "";
    let coverImage: string | null | undefined = undefined;
    let categoryId: string | null | undefined = undefined;
    let authorNotes: string | undefined = undefined;
    let chapters:
      | Array<{
          id?: string;
          chapter_num: number;
          title: string;
          paragraphs: string[];
        }>
      | undefined = undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const getStr = (key: string) => {
        const v = formData.get(key);
        return typeof v === "string" ? v : "";
      };

      title = getStr("title");
      description = getStr("description");
      const rawCover = formData.get("coverImage");
      if (typeof rawCover === "string") {
        coverImage = rawCover.trim() || null;
      }
      const rawCategory = getStr("categoryId");
      categoryId = rawCategory || null;
      authorNotes = getStr("authorNotes") || undefined;

      const rawChapters = getStr("chapters");
      if (rawChapters) {
        try {
          const parsed = JSON.parse(rawChapters);
          if (Array.isArray(parsed)) {
            chapters = parsed;
          }
        } catch {
          // ignore malformed chapters json
        }
      }

      const manuscriptEntry = formData.get("manuscript");
      if (
        manuscriptEntry &&
        manuscriptEntry instanceof File &&
        manuscriptEntry.size > 0
      ) {
        const arrayBuffer = await manuscriptEntry.arrayBuffer();
        const parsedFile = await parseManuscriptFile({
          buffer: Buffer.from(arrayBuffer),
          filename: manuscriptEntry.name,
          mimeType: manuscriptEntry.type,
          bookTitle: title,
        });
        chapters = parsedFile.chapters.map((ch) => ({
          chapter_num: ch.chapter_num,
          title: ch.title,
          paragraphs: ch.paragraphs,
        }));
      }
    } else {
      const body = (await request.json().catch(() => ({}))) as {
        title?: string;
        description?: string;
        coverImage?: string | null;
        categoryId?: string | null;
        authorNotes?: string;
        chapters?: Array<{
          id?: string;
          chapter_num: number;
          title: string;
          paragraphs: string[];
        }>;
      };

      title = body.title || "";
      description = body.description || "";
      coverImage = body.coverImage;
      categoryId = body.categoryId;
      authorNotes = body.authorNotes;
      chapters = body.chapters;
    }

    if (!title || !title.trim()) {
      return NextResponse.json(
        { message: "Book title is required." },
        { status: 400 }
      );
    }

    const result = await resubmitBookByAuthor({
      bookId: params.id,
      actorUserId: auth.userId,
      actorRole: auth.role,
      title,
      description,
      coverImage,
      categoryId,
      authorNotes,
      chapters,
    });

    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN_BOOK_ACCESS") {
      return NextResponse.json(
        { message: "You can only resubmit your own books." },
        { status: 403 }
      );
    }
    console.error("Author resubmit POST error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to resubmit book.";
    const status =
      message.includes("Pending") ||
      message.includes("required") ||
      message.includes("not found") ||
      message.includes("Unsupported manuscript") ||
      message.includes("Could not extract")
        ? 400
        : 500;
    return NextResponse.json({ message }, { status });
  }
}
