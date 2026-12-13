"use client";

import React, { useState, useEffect, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { DashboardHeader } from "@/components/layout/DashboardHeader";
import { LibraryProvider } from "@/features/library/context";
import { SessionTracker } from "@/components/SessionTracker";
import type { UserRole } from "@/features/auth/roles";

interface LibraryLayoutClientProps {
  children: React.ReactNode;
  userRole: UserRole;
  authorId?: string | null;
  userName?: string | null;
  userEmail?: string | null;
}

export function LibraryLayoutClient({
  children,
  userRole,
  authorId,
  userName,
  userEmail,
}: LibraryLayoutClientProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  const isAuthor = userRole === "author";
  const authorHomePath = authorId
    ? `/dashboard/library/authors/${authorId}`
    : "/dashboard/library/messages";

  const isAuthorRouteAllowed = useMemo(() => {
    if (!isAuthor) return true;
    const p = (pathname || "").replace(/\/+$/, "");
    if (authorId && p === `/dashboard/library/authors/${authorId}`) {
      return true;
    }
    if (p === "/dashboard/library/messages") {
      return true;
    }
    // Allow viewing/editing their own individual book workflow page (ownership enforced by API)
    if (/^\/dashboard\/library\/books\/[^/]+$/.test(p)) {
      return true;
    }
    return false;
  }, [isAuthor, pathname, authorId]);

  useEffect(() => {
    if (isAuthor && !isAuthorRouteAllowed) {
      router.replace(authorHomePath);
    }
  }, [isAuthor, isAuthorRouteAllowed, authorHomePath, router]);

  useEffect(() => {
    // If the user navigated via browser back/forward and the page was loaded from bfcache,
    // trigger a fresh reload so the server enforces authentication.
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        window.location.reload();
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  return (
    <LibraryProvider>
      <SessionTracker product="library" />
      <div className="flex min-h-screen bg-[#FAF8F5] text-[#111111] antialiased">
        {/* Left Sidebar */}
        <Sidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          userRole={userRole}
          authorId={authorId}
          userName={userName}
          userEmail={userEmail}
        />

        {/* Right Main Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <DashboardHeader
            onOpenSidebar={() => setSidebarOpen(true)}
            userRole={userRole}
            authorId={authorId}
            userName={userName}
            userEmail={userEmail}
          />

          <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
            {isAuthorRouteAllowed ? (
              children
            ) : (
              <div className="mx-auto max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#6B7280]">
                Redirecting to your Author page...
              </div>
            )}
          </main>
        </div>
      </div>
    </LibraryProvider>
  );
}
