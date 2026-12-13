"use client";

import React, { useState, useEffect } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { DashboardHeader } from "@/components/layout/DashboardHeader";
import { StudioProvider } from "@/features/studio/context";
import { SessionTracker } from "@/components/SessionTracker";
import type { UserRole } from "@/features/auth/roles";

interface StudioLayoutClientProps {
  children: React.ReactNode;
  userRole: UserRole;
  userName?: string | null;
  userEmail?: string | null;
}

export function StudioLayoutClient({
  children,
  userRole,
  userName,
  userEmail,
}: StudioLayoutClientProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
    <StudioProvider>
      <SessionTracker product="studio" />
      <div className="flex min-h-screen bg-[#FAF8F5] text-[#111111] antialiased">
        {/* Left Sidebar */}
        <Sidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          userRole={userRole}
          userName={userName}
          userEmail={userEmail}
        />

        {/* Right Main Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <DashboardHeader
            onOpenSidebar={() => setSidebarOpen(true)}
            userRole={userRole}
            userName={userName}
            userEmail={userEmail}
          />

          <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
            {children}
          </main>
        </div>
      </div>
    </StudioProvider>
  );
}
