"use client";

import React, { useState, useRef, useEffect } from "react";
import { useStudioOptional } from "@/features/studio/context";
import { useLibraryOptional } from "@/features/library/context";
import { usePathname, useRouter } from "next/navigation";
import { FiChevronDown, FiUser, FiSettings, FiLogOut, FiShield } from "react-icons/fi";
import type { UserRole } from "@/features/auth/roles";
import { logout } from "@/features/auth/auth.utils";

interface UserMenuProps {
  userRole?: UserRole;
  authorId?: string | null;
  userName?: string | null;
  userEmail?: string | null;
}

export function UserMenu({
  userRole,
  authorId,
  userName,
  userEmail,
}: UserMenuProps) {
  const studio = useStudioOptional();
  const library = useLibraryOptional();
  const pathname = usePathname();
  const isLibrary = pathname?.startsWith("/dashboard/library");
  const isDeveloper = userRole === "admin";
  const isSubAdmin = userRole === "sub_admin";
  const isAuthor = userRole === "author";

  const displayName =
    userName?.trim() ||
    (isAuthor ? "Author" : isSubAdmin ? "Sub Admin" : "Developer");
  const displayEmail =
    userEmail?.trim() ||
    (isAuthor
      ? "Muejam Author"
      : isSubAdmin
        ? "Library Sub Admin"
        : "developer@muejam.com");
  const initials = displayName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "MU";
  const roleLabel = isAuthor
    ? "Role: Author"
    : isSubAdmin
      ? "Role: Sub Admin"
      : "Role: Developer";

  const showToast = (type: "success" | "error" | "info", message: string) => {
    if (library) library.showToast(type, message);
    else if (studio) studio.showToast(type, message);
  };
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSignOut = async () => {
    showToast("info", "Signing out of Muejam Control Center...");
    await logout();
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 p-1.5 pr-2.5 rounded-xl hover:bg-[#F3F4F6] transition-colors"
      >
        <div className="w-8 h-8 rounded-full bg-[#1F2937] text-white flex items-center justify-center font-bold text-xs shadow-xs overflow-hidden border border-[#D1D5DB]">
          <span>{initials}</span>
        </div>
        <span className="text-xs font-bold text-[#111111] hidden sm:inline max-w-[140px] truncate">
          {displayName}
        </span>
        <FiChevronDown
          className={`w-3.5 h-3.5 text-[#6B7280] transition-transform ${isOpen ? "rotate-180" : ""
            }`}
        />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-white border border-[#E5E7EB] rounded-2xl shadow-xl z-30 animate-fade-in overflow-hidden text-xs divide-y divide-[#F0F0F2]">
          <div className="p-3.5 bg-[#FAFAFB]">
            <span className="font-bold text-[#111111] block font-syne truncate">
              {displayName}
            </span>
            <span className="text-[11px] text-[#6B7280] block truncate">
              {displayEmail}
            </span>
            <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#EDF4F4] text-stone-700 text-[10px] font-semibold">
              <FiShield className="w-3 h-3 text-[#E8785A]" />
              {roleLabel}
            </div>
          </div>

          <div className="py-1">
            <button
              onClick={() => {
                setIsOpen(false);
                if (isAuthor) {
                  router.push(
                    authorId
                      ? `/dashboard/library/authors/${authorId}`
                      : "/dashboard/library/messages"
                  );
                } else if (isSubAdmin || isLibrary) {
                  router.push("/dashboard/library/users");
                } else {
                  router.push("/dashboard/studio/users");
                }
              }}
              className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-[#374151] hover:bg-[#FFF5F2] hover:text-[#E8785A] transition-colors"
            >
              <FiUser className="w-3.5 h-3.5" />
              <span>
                {isAuthor
                  ? "My Author Page"
                  : isSubAdmin || isLibrary
                    ? "Library Accounts"
                    : "Studio Profile"}
              </span>
            </button>
            {isDeveloper && (
              <button
                onClick={() => {
                  setIsOpen(false);
                  router.push("/dashboard/test-auth");
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-[#374151] hover:bg-[#FFF5F2] hover:text-[#E8785A] transition-colors"
              >
                <FiSettings className="w-3.5 h-3.5" />
                <span>Platform Settings</span>
              </button>
            )}
          </div>

          <div className="py-1">
            <button
              onClick={handleSignOut}
              className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-red-600 hover:bg-red-50 transition-colors"
            >
              <FiLogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
