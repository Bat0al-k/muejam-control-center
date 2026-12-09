"use client";
import React from "react";
import { LibraryHeader } from "./sections/LibraryHeader";
import { LibraryKpiGrid } from "./sections/LibraryKpiGrid";
import { PendingAdminReview } from "./sections/PendingAdminReview";
import { RecentBookSubmissions } from "./sections/RecentBookSubmissions";
import { LibraryFooter } from "./sections/LibraryFooter";
// Modals
import { ReviewBookModal } from "./modals/ReviewBookModal";
import { SubmitBookModal } from "./modals/SubmitBookModal";
import { ExportLibraryModal } from "./modals/ExportLibraryModal";
// Drawers
import { SubmissionDetailsDrawer } from "./drawers/SubmissionDetailsDrawer";
import { LibraryEnvironmentDrawer } from "./drawers/LibraryEnvironmentDrawer";
// Toast
import { LibraryToastContainer } from "./LibraryToastContainer";

export function LibraryConsole() {
    return (
        <div className="space-y-5 max-w-[1440px] mx-auto">
            {/* 1. Header (Breadcrumbs, Title, Live Sync Badge, Date Filter, Refresh, Export Report, Submit New Book) */}
            <LibraryHeader />

            {/* 2. 6-Card KPI Grid */}
            <LibraryKpiGrid />

            {/* 3. Pending Admin Review Queue */}
            <PendingAdminReview />

            {/* 4. Recent Book Submissions Table */}
            <RecentBookSubmissions />

            {/* 5. Telemetry Footer */}
            <LibraryFooter />

            {/* Drawers */}
            <SubmissionDetailsDrawer />
            <LibraryEnvironmentDrawer />

            {/* Modals */}
            <ReviewBookModal />
            <SubmitBookModal />
            <ExportLibraryModal />

            {/* Floating Toasts */}
            <LibraryToastContainer />
        </div>
    );
}

export default LibraryConsole;
