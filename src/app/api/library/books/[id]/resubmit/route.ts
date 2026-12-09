import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { resubmitBookByAuthor } from "@/features/library/review-workflow.service";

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

    if (!body.title || !body.title.trim()) {
      return NextResponse.json(
        { message: "Book title is required." },
        { status: 400 }
      );
    }

    const result = await resubmitBookByAuthor({
      bookId: params.id,
      actorUserId: auth.userId,
      actorRole: auth.role,
      title: body.title,
      description: body.description || "",
      coverImage: body.coverImage,
      categoryId: body.categoryId,
      authorNotes: body.authorNotes,
      chapters: body.chapters,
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
      message.includes("not found")
        ? 400
        : 500;
    return NextResponse.json({ message }, { status });
  }
}
