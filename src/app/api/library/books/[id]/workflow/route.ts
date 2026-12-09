import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { getBookWorkflowDetails } from "@/features/library/review-workflow.service";

export async function GET(
  _request: NextRequest,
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

    const details = await getBookWorkflowDetails(params.id, {
      userId: auth.userId,
      role: auth.role,
    });

    if (!details) {
      return NextResponse.json({ message: "Book not found" }, { status: 404 });
    }

    return NextResponse.json(details);
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN_BOOK_ACCESS") {
      return NextResponse.json(
        { message: "You do not have permission to view this book." },
        { status: 403 }
      );
    }
    console.error("Book workflow GET error:", error);
    return NextResponse.json(
      {
        message: "Failed to load book workflow details",
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
