"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useStudioOptional } from "@/features/studio/context";
import { useLibraryOptional } from "@/features/library/context";
import type { DashboardNotificationItem } from "@/features/library/review-workflow.types";
import {
  FiBell,
  FiAlertCircle,
  FiAlertTriangle,
  FiArrowRight,
  FiBookOpen,
} from "react-icons/fi";

export function NotificationMenu() {
  const router = useRouter();
  const studio = useStudioOptional();
  const library = useLibraryOptional();

  const [isOpen, setIsOpen] = useState(false);
  const [libraryNotifs, setLibraryNotifs] = useState<
    DashboardNotificationItem[]
  >([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  const isLibraryMode = Boolean(library && !studio);

  const loadLibraryNotifications = useCallback(async () => {
    if (!isLibraryMode) return;
    try {
      const res = await fetch("/api/library/notifications", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.notifications)) {
        setLibraryNotifs(json.notifications);
        setUnreadCount(Number(json.unreadCount || 0));
      }
    } catch {
      // Ignore background fetch error
    }
  }, [isLibraryMode]);

  useEffect(() => {
    loadLibraryNotifications();
  }, [loadLibraryNotifications]);

  useEffect(() => {
    if (isOpen && isLibraryMode) {
      loadLibraryNotifications();
    }
  }, [isOpen, isLibraryMode, loadLibraryNotifications]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Studio mode (unchanged)
  if (!isLibraryMode) {
    const alerts = studio
      ? studio.alerts.map((a) => ({
          id: a.id,
          severity: a.severity,
          type: a.type,
          message: a.message,
          time: a.time,
          node: a.clusterNode,
        }))
      : [];

    const handleOpenAlerts = () => {
      setIsOpen(false);
      studio?.openDrawer({ type: "alerts" });
    };

    return (
      <div className="relative" ref={menuRef}>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="relative p-2 rounded-xl bg-[#FAF8F5] text-[#111111] hover:text-[#111111] hover:bg-[#F3F4F6] transition-colors"
          aria-label="Notifications"
        >
          <FiBell className="w-5 h-5" />
          {alerts.length > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E8785A] ring-2 ring-white" />
          )}
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E5E7EB] rounded-2xl shadow-xl z-30 animate-fade-in overflow-hidden text-xs">
            <div className="p-3.5 border-b border-[#F0F0F2] flex items-center justify-between bg-[#FAFAFB]">
              <span className="font-bold text-[#111111] font-syne">
                Cluster Notifications
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                {alerts.length} Active
              </span>
            </div>

            <div className="divide-y divide-[#F0F0F2] max-h-64 overflow-y-auto">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  onClick={handleOpenAlerts}
                  className="p-3 hover:bg-[#FFF5F2] cursor-pointer transition-colors space-y-1"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-[#111111]">
                    {alert.severity === "high" ? (
                      <FiAlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    ) : (
                      <FiAlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                    <span className="truncate">{alert.type}</span>
                  </div>
                  <p className="text-[11px] text-[#6B7280] line-clamp-2">
                    {alert.message}
                  </p>
                  <span className="text-[10px] text-[#9CA3AF] block font-mono">
                    {alert.time} · {alert.node}
                  </span>
                </div>
              ))}
            </div>

            <div className="p-2.5 border-t border-[#F0F0F2] bg-[#FAFAFB]">
              <button
                onClick={handleOpenAlerts}
                className="w-full flex items-center justify-center gap-1 text-xs font-semibold text-[#E8785A] hover:text-[#D96948] py-1"
              >
                <span>Inspect All Alerts</span>
                <FiArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Library mode: Real Dashboard Notifications
  const handleClickNotif = (notif: DashboardNotificationItem) => {
    setIsOpen(false);
    if (!notif.isRead) {
      setLibraryNotifs((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      fetch("/api/library/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [notif.id] }),
      }).catch(() => {});
    }
    if (notif.link) {
      router.push(notif.link);
    }
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-xl bg-[#FAF8F5] text-[#111111] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
        aria-label="Library Notifications"
      >
        <FiBell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E8785A] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-[#E5E7EB] rounded-2xl shadow-xl z-30 animate-fade-in overflow-hidden text-xs">
          <div className="p-3.5 border-b border-[#F0F0F2] flex items-center justify-between bg-[#FAFAFB]">
            <span className="font-bold text-[#111111] font-syne">
              Library Notifications
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FFF3EE] text-[#E8785A]">
              {unreadCount} Unread
            </span>
          </div>

          <div className="divide-y divide-[#F0F0F2] max-h-72 overflow-y-auto">
            {libraryNotifs.length === 0 ? (
              <div className="p-6 text-center text-[#6B7280]">
                No notifications yet.
              </div>
            ) : (
              libraryNotifs.slice(0, 8).map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleClickNotif(notif)}
                  className={`p-3 cursor-pointer transition-colors space-y-1 ${
                    notif.isRead
                      ? "bg-white hover:bg-[#FAFAFB]"
                      : "bg-[#FFF8F6] hover:bg-[#FFF3EE]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-[#111111] min-w-0">
                      <FiBookOpen className="w-3.5 h-3.5 text-[#E8785A] shrink-0" />
                      <span className="truncate">{notif.title}</span>
                    </div>
                    {!notif.isRead && (
                      <span className="w-2 h-2 rounded-full bg-[#E8785A] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#6B7280] line-clamp-2 whitespace-pre-line">
                    {notif.body}
                  </p>
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[10px] text-[#9CA3AF] font-mono">
                      {new Date(notif.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                    <span className="text-[10px] font-bold text-[#006A61]">
                      {notif.metadata?.ctaLabel || "Open"} →
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-2.5 border-t border-[#F0F0F2] bg-[#FAFAFB]">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                router.push("/dashboard/library/notifications");
              }}
              className="w-full flex items-center justify-center gap-1 text-xs font-semibold text-[#E8785A] hover:text-[#D96948] py-1 cursor-pointer"
            >
              <span>Open Notifications Center</span>
              <FiArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
