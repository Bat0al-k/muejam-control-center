"use client";

import React, { useState } from "react";
import { ProductSwitcher } from "./ProductSwitcher";
import { NotificationMenu } from "./NotificationMenu";
import { UserMenu } from "./UserMenu";
import { SearchPalette } from "./SearchPalette";
import { FiSearch, FiMenu, FiBookOpen } from "react-icons/fi";
import type { UserRole } from "@/features/auth/roles";

interface DashboardHeaderProps {
  onOpenSidebar?: () => void;
  userRole?: UserRole;
  authorId?: string | null;
  userName?: string | null;
  userEmail?: string | null;
}

export function DashboardHeader({
  onOpenSidebar,
  userRole,
  authorId,
  userName,
  userEmail,
}: DashboardHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const isAuthor = userRole === "author";
  const isSubAdmin = userRole === "sub_admin";
  const isDeveloper = userRole === "admin" || !userRole;

  return (
    <>
      <header className="h-16 border-b border-[#E5E7EB] bg-white px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
        {/* Left: Hamburger (mobile) + Product Switcher */}
        <div className="flex items-center gap-3">
          {/* Hamburger button — mobile only */}
          {onOpenSidebar && (
            <button
              onClick={onOpenSidebar}
              className="lg:hidden p-2 rounded-xl hover:bg-[#F3F4F6] text-[#374151] transition-colors"
              aria-label="Open navigation"
            >
              <FiMenu className="w-5 h-5" />
            </button>
          )}
          {isAuthor ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#FAF8F5] px-3 py-1.5 text-xs font-bold text-[#111111]">
              <FiBookOpen className="w-3.5 h-3.5 text-[#006A61]" />
              <span>Author Portal</span>
            </div>
          ) : isSubAdmin ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#EDF4F4] px-3 py-1.5 text-xs font-bold text-[#111111]">
              <FiBookOpen className="w-3.5 h-3.5 text-[#006A61]" />
              <span>Library</span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded-full text-[10px] text-[#037457] bg-[#ECFDF5] font-semibold">
                Sub Admin
              </span>
            </div>
          ) : (
            isDeveloper && <ProductSwitcher />
          )}
        </div>

        {/* Center/Right: Search + Notifications + Profile */}
        <div className="flex items-center justify-between gap-4">
          {!isAuthor && (
            <>
              <div className="flex-1 max-w-md hidden md:block">
                <button
                  onClick={() => setSearchOpen(true)}
                  className="w-fit flex items-center justify-between px-3.5 py-2 bg-[#FAF8F5] hover:bg-[#F3F4F6] border border-[#E5E7EB] rounded-xl text-xs text-[#6B7280] transition-colors"
                >
                  <div className="flex items-center gap-2 mr-10">
                    <FiSearch className="w-4 h-4 text-[#9CA3AF]" />
                    <span>
                      {isSubAdmin
                        ? "Search library books, authors, users..."
                        : "Search repository, entries, logs..."}
                    </span>
                  </div>
                  <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-white border border-[#E5E7EB] rounded text-[#6B7280]">
                    ⌘K
                  </kbd>
                </button>
              </div>

              {/* Mobile search icon */}
              <button
                onClick={() => setSearchOpen(true)}
                className="md:hidden p-2 rounded-xl hover:bg-[#F3F4F6] text-[#6B7280] transition-colors"
                aria-label="Search"
              >
                <FiSearch className="w-5 h-5" />
              </button>
            </>
          )}

          {/* Right: Notifications & Profile */}
          <div className="flex items-center gap-3">
            <NotificationMenu />
            <UserMenu
              userRole={userRole}
              authorId={authorId}
              userName={userName}
              userEmail={userEmail}
            />
          </div>
        </div>
      </header>

      {/* ⌘K Command Palette Modal */}
      {!isAuthor && (
        <SearchPalette
          isOpen={searchOpen}
          onClose={() => setSearchOpen(false)}
          userRole={userRole}
        />
      )}
    </>
  );
}
