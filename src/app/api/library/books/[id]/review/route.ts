import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { USER_ROLES } from "@/features/auth/roles";
import { submitAdminReview } from "@/features/library/review-workflow.service";
import type { ReviewDecision } from "@/features/library/review-workflow.types";

const ALLOWED_DECISIONS: ReviewDecision[] = [
  "changes_requested",
  "approved",
  "rejected",
];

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

    // Strict server-side role enforcement: ONLY Admin or Developer can review
    const isAdmin =
      auth.role === USER_ROLES.DEVELOPER || auth.role === USER_ROLES.ADMIN;
    if (!isAdmin) {
      return NextResponse.json(
        { message: "Only admins can submit editorial review decisions." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      decision?: ReviewDecision;
      adminNotes?: string;
      flaggedIssues?: string[];
      sendEmail?: boolean;
    };

    if (!body.decision || !ALLOWED_DECISIONS.includes(body.decision)) {
      return NextResponse.json(
        {
          message: `Invalid decision. Allowed: ${ALLOWED_DECISIONS.join(", ")}`,
        },
        { status: 400 }
      );
    }

    const adminNotes = (body.adminNotes || "").trim();
    if (
      (body.decision === "changes_requested" || body.decision === "rejected") &&
      adminNotes.length === 0
    ) {
      return NextResponse.json(
        {
          message:
            body.decision === "rejected"
              ? "Please provide a reason for rejecting this book."
              : "Please write at least one revision note before requesting changes.",
        },
        { status: 400 }
      );
    }

    const result = await submitAdminReview({
      bookId: params.id,
      decision: body.decision,
      adminNotes,
      flaggedIssues: Array.isArray(body.flaggedIssues)
        ? body.flaggedIssues.map(String)
        : [],
      reviewerUserId: auth.userId,
      sendEmail: body.sendEmail !== false,
    });

    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    console.error("Admin book review POST error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to submit review.";
    const status =
      message.includes("required") || message.includes("not found") ? 400 : 500;
    return NextResponse.json({ message }, { status });
  }
}
