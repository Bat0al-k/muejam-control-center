import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { USER_ROLES } from "@/features/auth/roles";
import {
  getAdminReviewQueue,
  getUserDashboardNotifications,
  markDashboardNotificationsRead,
} from "@/features/library/review-workflow.service";

export async function GET() {
  try {
    const auth = await getCurrentAuth();
    if (!auth) {
      return NextResponse.json(
        { message: "Authentication required" },
        { status: 401 }
      );
    }

    const isAdmin =
      auth.role === USER_ROLES.DEVELOPER || auth.role === USER_ROLES.ADMIN;

    const [{ notifications, unreadCount }, queue] = await Promise.all([
      getUserDashboardNotifications(auth.userId, 50),
      isAdmin ? getAdminReviewQueue() : Promise.resolve(null),
    ]);

    return NextResponse.json({
      role: auth.role,
      isAdmin,
      notifications,
      unreadCount,
      queue,
    });
  } catch (error) {
    console.error("Library notifications GET error:", error);
    return NextResponse.json(
      {
        message: "Failed to load notifications",
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getCurrentAuth();
    if (!auth) {
      return NextResponse.json(
        { message: "Authentication required" },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      ids?: string[];
      markAll?: boolean;
    };

    if (body.markAll) {
      await markDashboardNotificationsRead(auth.userId);
    } else if (Array.isArray(body.ids) && body.ids.length > 0) {
      await markDashboardNotificationsRead(auth.userId, body.ids);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Library notifications PATCH error:", error);
    return NextResponse.json(
      { message: "Failed to update notifications" },
      { status: 500 }
    );
  }
}
