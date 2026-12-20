import "server-only";

import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT || 465),
    secure: process.env.MAIL_SECURE !== "false",
    auth: {
        user: process.env.MAIL_USER,
        pass: process.env.MAIL_PASSWORD,
    },
});

type VerificationEmailType =
    | "registration"
    | "password-reset";

export async function sendVerificationEmail(
    email: string,
    otp: string,
    type: VerificationEmailType = "registration"
) {
    if (
        !process.env.MAIL_HOST ||
        !process.env.MAIL_USER ||
        !process.env.MAIL_PASSWORD
    ) {
        throw new Error("Mail server configuration is missing.");
    }

    const currentYear = new Date().getFullYear();

    const emailTitle = type === "password-reset"
        ? "Reset your password"
        : "Verify your email";

    await transporter.sendMail({
        from: `"Muejam" <${process.env.MAIL_USER}>`,
        to: email,
        subject: emailTitle,
        text: `
${emailTitle}

${type === "password-reset"
                ? "You requested to reset your password. Use the code below to verify your identity."
                : "Thanks for signing up with Muejam."}

${type === "password-reset"
                ? "Enter the code below to verify your identity and reset your password:"
                : "Your verification code is:"}

${otp}

This code expires in 15 minutes.

If you didn't request this code, you can safely ignore this email.

© ${currentYear} Muejam
        `.trim(),

        html: `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta
        name="viewport"
        content="width=device-width, initial-scale=1.0"
    />
    <title>${emailTitle}</title>
</head>

<body
    style="
        margin: 0;
        padding: 0;
        background-color: #E5E5E5;
        font-family: 'Syne', sans-serif;
        color: #111111;
    "
>
    <table
        width="100%"
        cellpadding="0"
        cellspacing="0"
        border="0"
        style="
            background-color: #E5E5E5;
            padding: 48px 16px;
        "
    >
        <tr>
            <td align="center">

                <!-- Main Card -->
                <table
                    width="100%"
                    cellpadding="0"
                    cellspacing="0"
                    border="0"
                    style="
                        max-width: 540px;
                        background-color: #FFFFFF;
                        border-radius: 18px;
                        overflow: hidden;
                        border: 1px solid rgba(217, 105, 72, 0.12);
                    "
                >

                    <!-- Brand Header -->
                    <tr>
                        <td
                            style="
                                padding: 30px 32px;
                                text-align: center;
                                border-bottom: 1px solid #F1F1F1;
                            "
                        >
                            <div
                                style="
                                    font-size: 28px;
                                    line-height: 1;
                                    font-weight: 700;
                                    letter-spacing: -0.8px;
                                    color: #111111;
                                "
                            >
                                Muejam
                            </div>

                            <div
                                style="
                                    margin-top: 8px;
                                    font-size: 18px;
                                    line-height: 1;
                                    font-weight: 700;
                                    letter-spacing: 1.8px;
                                    text-transform: uppercase;
                                    color: #E8785A;
                                "
                            >
                                Control Center
                            </div>
                        </td>
                    </tr>

                    <!-- Content -->
                    <tr>
                        <td
                            style="
                                padding: 44px 36px 40px;
                            "
                        >

                            <!-- Heading -->
                            <h1
                                style="
                                    margin: 0;
                                    text-align: center;
                                    font-size: 28px;
                                    line-height: 1.25;
                                    font-weight: 700;
                                    letter-spacing: -0.5px;
                                    color: #111111;
                                "
                            >
                                ${emailTitle}
                            </h1>

                            <!-- Description -->
                            <p
                                style="
                                    max-width: 410px;
                                    margin: 16px auto 0;
                                    text-align: center;
                                    font-size: 15px;
                                    line-height: 1.7;
                                    color: #6B6B6B;
                                "
                            >
                                ${type === "password-reset"
                ? "You requested to reset your password. Use the code below to verify your identity."
                : "Thanks for signing up with Muejam."}

                                ${type === "password-reset"
                ? "Enter the code below to verify your identity and reset your password:"
                : "Your verification code is:"}
                            </p>

                            <!-- OTP Box -->
                            <table
                                width="100%"
                                cellpadding="0"
                                cellspacing="0"
                                border="0"
                                style="
                                    margin-top: 32px;
                                "
                            >
                                <tr>
                                    <td
                                        align="center"
                                        style="
                                            padding: 25px 20px;
                                            background-color: #FDE8E1;
                                            border: 1px solid rgba(232, 120, 90, 0.18);
                                            border-radius: 14px;
                                        "
                                    >

                                        <div
                                            style="
                                                margin-bottom: 11px;
                                                font-size: 10px;
                                                line-height: 1;
                                                font-weight: 700;
                                                letter-spacing: 1.8px;
                                                text-transform: uppercase;
                                                color: #D96948;
                                            "
                                        >
                                            Verification code
                                        </div>

                                        <div
                                            style="
                                                font-size: 34px;
                                                line-height: 1.2;
                                                font-weight: 700;
                                                letter-spacing: 9px;
                                                color: #111111;
                                                padding-left: 9px;
                                            "
                                        >
                                            ${otp}
                                        </div>

                                    </td>
                                </tr>
                            </table>

                            <!-- Expiration -->
                            <p
                                style="
                                    margin: 18px 0 0;
                                    text-align: center;
                                    font-size: 13px;
                                    line-height: 1.6;
                                    color: #6B6B6B;
                                "
                            >
                                This code expires in
                                <strong style="color: #111111;">
                                    15 minutes
                                </strong>.
                            </p>

                            <!-- Security Notice -->
                            <table
                                width="100%"
                                cellpadding="0"
                                cellspacing="0"
                                border="0"
                                style="
                                    margin-top: 30px;
                                "
                            >
                                <tr>
                                    <td
                                        style="
                                            padding: 15px 17px;
                                            background-color: #FAFAFA;
                                            border-left: 3px solid #E8785A;
                                            border-radius: 4px;
                                        "
                                    >
                                        <p
                                            style="
                                                margin: 0;
                                                font-size: 12px;
                                                line-height: 1.65;
                                                color: #6B6B6B;
                                            "
                                        >
                                            If you didn't request this code,
                                            you can safely ignore this email.
                                            Never share your verification
                                            code with anyone.
                                        </p>
                                    </td>
                                </tr>
                            </table>

                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td
                            style="
                                padding: 22px 32px;
                                background-color: #FAFAFA;
                                border-top: 1px solid #F1F1F1;
                                text-align: center;
                            "
                        >
                            <p
                                style="
                                    margin: 0;
                                    font-size: 11px;
                                    line-height: 1.6;
                                    color: #6B6B6B;
                                "
                            >
                                This is an automated message.
                                Please do not reply to this email.
                            </p>

                            <p
                                style="
                                    margin: 7px 0 0;
                                    font-size: 11px;
                                    color: #A0A0A0;
                                "
                            >
                                © ${currentYear} Muejam
                            </p>
                        </td>
                    </tr>

                </table>

                <!-- Small Brand Footer -->
                <p
                    style="
                        margin: 18px 0 0;
                        text-align: center;
                        font-size: 11px;
                        color: #9B7469;
                    "
                >
                    Muejam Control Center
                </p>

            </td>
        </tr>
    </table>
</body>
</html>
        `.trim(),
    });
}

function escapeHtml(input: string): string {
    return input
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getAppBaseUrl(): string {
    return (
        process.env.NEXTAUTH_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "http://localhost:3000"
    ).replace(/\/+$/, "");
}

function isMailConfigured(): boolean {
    return Boolean(
        process.env.MAIL_HOST &&
            process.env.MAIL_USER &&
            process.env.MAIL_PASSWORD
    );
}

export async function sendBookReviewEmail(params: {
    toEmail: string;
    authorName?: string | null;
    bookId: string;
    bookTitle: string;
    decision: "changes_requested" | "approved" | "rejected";
    adminNotes: string;
    versionNumber: number;
}): Promise<{ sent: boolean; reason?: string }> {
    if (!isMailConfigured()) {
        return { sent: false, reason: "Mail server configuration is missing." };
    }

    const baseUrl = getAppBaseUrl();
    const bookUrl = `${baseUrl}/dashboard/library/books/${encodeURIComponent(params.bookId)}`;
    const editUrl = `${bookUrl}?edit=1`;
    const currentYear = new Date().getFullYear();
    const title = params.bookTitle.trim();
    const notes = params.adminNotes.trim();

    let subject = "";
    let heading = "";
    let leadParagraph = "";
    let secondaryParagraph = "";
    let statusLabel = "";
    let badgeBg = "#FFF3EE";
    let badgeColor = "#D96948";
    let ctaUrl = bookUrl;
    let ctaLabel = "Open Dashboard";

    if (params.decision === "changes_requested") {
        subject = `Changes Requested – ${title}`;
        heading = "Changes Requested";
        leadParagraph =
            "Your book has been reviewed, and some revisions are required before approval.";
        secondaryParagraph =
            "Please log in to your dashboard to review the admin's notes and resubmit your book";
        statusLabel = "Changes Requested";
        badgeBg = "#EFF6FF";
        badgeColor = "#1D4ED8";
        ctaUrl = editUrl;
        ctaLabel = "Review Notes & Resubmit in Dashboard";
    } else if (params.decision === "approved") {
        subject = `Approved & Published – ${title}`;
        heading = "Book Approved";
        leadParagraph = `Congratulations! Your book "${title}" (v${params.versionNumber}) has been approved and published to the Muejam Digital Library.`;
        secondaryParagraph =
            "Log in to your dashboard to view your published book and submission history.";
        statusLabel = "Approved";
        badgeBg = "#EAFBF1";
        badgeColor = "#065F46";
        ctaUrl = bookUrl;
        ctaLabel = "View Book in Dashboard";
    } else {
        subject = `Submission Decision – ${title}`;
        heading = "Book Submission Rejected";
        leadParagraph = `Your book "${title}" (v${params.versionNumber}) was not approved for publication.`;
        secondaryParagraph =
            "Please log in to your dashboard to review the editorial notes.";
        statusLabel = "Rejected";
        badgeBg = "#FEF2F2";
        badgeColor = "#B91C1C";
        ctaUrl = bookUrl;
        ctaLabel = "View Details in Dashboard";
    }

    const formattedNotesLines = notes
        ? notes
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter(Boolean)
        : [];

    const textBody = [
        subject,
        "",
        `Book: ${title}`,
        `Status: ${statusLabel}`,
        `Version: v${params.versionNumber}`,
        "",
        leadParagraph,
        "",
        secondaryParagraph,
        ...(formattedNotesLines.length > 0
            ? [
                  "",
                  "Admin Notes:",
                  ...formattedNotesLines.map((l) =>
                      l.startsWith("-") ? l : `- ${l}`
                  ),
              ]
            : []),
        "",
        `Dashboard Link: ${ctaUrl}`,
        "",
        `© ${currentYear} Muejam`,
    ].join("\n");

    const notesHtml =
        formattedNotesLines.length > 0
            ? `
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 22px;">
                    <tr>
                        <td style="padding: 16px 18px; background-color: #FAFAFA; border-left: 3px solid #E8785A; border-radius: 6px;">
                            <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.2px; color: #111111; margin-bottom: 8px;">
                                Admin Notes (Preview)
                            </div>
                            <ul style="margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.65; color: #374151;">
                                ${formattedNotesLines
                                    .map(
                                        (line) =>
                                            `<li style="margin-bottom: 4px;">${escapeHtml(line.replace(/^[-•]\s*/, ""))}</li>`
                                    )
                                    .join("")}
                            </ul>
                        </td>
                    </tr>
                </table>
            `
            : "";

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F3F4F6;font-family:Arial,sans-serif;color:#111111;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F3F4F6;padding:40px 16px;">
        <tr>
            <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E5E7EB;">
                    <tr>
                        <td style="padding:24px 32px;text-align:center;border-bottom:1px solid #F0F0F2;">
                            <div style="font-size:24px;font-weight:800;color:#111111;">Muejam</div>
                            <div style="margin-top:4px;font-size:12px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#E8785A;">Digital Library</div>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:32px;">
                            <div style="margin-bottom:12px;">
                                <span style="display:inline-block;padding:4px 12px;border-radius:999px;background-color:${badgeBg};color:${badgeColor};font-size:11px;font-weight:700;">
                                    ${escapeHtml(statusLabel)} · v${params.versionNumber}
                                </span>
                            </div>
                            <h1 style="margin:0 0 8px;font-size:22px;line-height:1.3;color:#111111;">${escapeHtml(heading)}</h1>
                            <p style="margin:0 0 14px;font-size:14px;color:#374151;"><strong>Book:</strong> ${escapeHtml(title)}</p>
                            <p style="margin:0 0 10px;font-size:14px;line-height:1.65;color:#4B5563;">${escapeHtml(leadParagraph)}</p>
                            <p style="margin:0;font-size:14px;line-height:1.65;color:#4B5563;">${escapeHtml(secondaryParagraph)}</p>
                            ${notesHtml}
                            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;">
                                <tr>
                                    <td align="center">
                                        <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:13px 24px;border-radius:10px;background-color:#E8785A;color:#FFFFFF;font-size:13px;font-weight:700;text-decoration:none;">
                                            ${escapeHtml(ctaLabel)}
                                        </a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:18px 32px;background-color:#FAFAFA;border-top:1px solid #F0F0F2;text-align:center;">
                            <p style="margin:0;font-size:11px;color:#6B7280;">Your Dashboard is the primary source for all revision notes and version history.</p>
                            <p style="margin:6px 0 0;font-size:11px;color:#9CA3AF;">© ${currentYear} Muejam</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
    `.trim();

    await transporter.sendMail({
        from: `"Muejam Library" <${process.env.MAIL_USER}>`,
        to: params.toEmail,
        subject,
        text: textBody,
        html,
    });

    return { sent: true };
}

export async function sendAdminSubmissionEmail(params: {
    toEmails: string[];
    bookId: string;
    bookTitle: string;
    authorName: string;
    versionNumber: number;
    isResubmission: boolean;
    authorNotes?: string | null;
}): Promise<{ sent: boolean }> {
    const recipients = params.toEmails.filter((e) => e && e.includes("@"));
    if (!isMailConfigured() || recipients.length === 0) {
        return { sent: false };
    }

    const baseUrl = getAppBaseUrl();
    const reviewUrl = `${baseUrl}/dashboard/library/reviews/${encodeURIComponent(params.bookId)}`;
    const title = params.bookTitle.trim();
    const subject = params.isResubmission
        ? `Book Resubmitted (v${params.versionNumber}) – ${title}`
        : `New Book Submission – ${title}`;

    const text = [
        subject,
        "",
        `Book: ${title}`,
        `Author: ${params.authorName}`,
        `Version: v${params.versionNumber}`,
        "Status: Pending Review",
        ...(params.authorNotes?.trim()
            ? ["", `Author Notes: ${params.authorNotes.trim()}`]
            : []),
        "",
        `Review in Dashboard: ${reviewUrl}`,
    ].join("\n");

    await transporter.sendMail({
        from: `"Muejam Library" <${process.env.MAIL_USER}>`,
        to: recipients.join(", "),
        subject,
        text,
    });

    return { sent: true };
}
