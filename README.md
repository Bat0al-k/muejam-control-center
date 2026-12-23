# Muejam Company Control Center (معجم)

> Internal enterprise control center for operating the **Muejam Studio / Voice Studio** and **Muejam Library** platforms. Built with **Next.js 14 App Router**, **TypeScript**, **Tailwind CSS**, direct **Hasura GraphQL** calls via `fetch`, JWT-in-HttpOnly-cookie authentication, and a role-based access control layer.

Repository: <https://github.com/Bat0al-k/muejam-control-center>

---

## 📑 Table of Contents

- [Overview](#-overview)
- [At a Glance](#-at-a-glance)
- [Getting Started](#-getting-started)
- [Environment Variables](#-environment-variables)
- [Available Scripts](#-available-scripts)
- [Configuration Files](#-configuration-files)
- [Architecture & Directory Structure](#-architecture--directory-structure)
- [Authentication & Authorization](#-authentication--authorization)
  - [Roles](#roles)
  - [Permissions Matrix](#permissions-matrix)
  - [Route Guards and Redirects](#route-guards-and-redirects)
  - [JWT and Cookies](#jwt-and-cookies)
  - [Login Flow](#login-flow)
  - [Registration Flow](#registration-flow)
  - [Password Reset Flow](#password-reset-flow)
  - [Logout and Session Lookup](#logout-and-session-lookup)
  - [Hasura Operation Policy](#hasura-operation-policy)
  - [Email Delivery](#email-delivery)
- [Multi-Schema User Activity & Presence](#-multi-schema-user-activity--presence)
  - [Database Objects](#database-objects)
  - [Session Lifecycle](#session-lifecycle)
  - [Heartbeat Engine](#heartbeat-engine)
  - [Users Pages KPIs](#users-pages-kpis)
- [Data Layer / GraphQL](#-data-layer--graphql)
  - [GraphQL Executor](#graphql-executor)
  - [Hasura Schema Reference](#hasura-schema-reference)
  - [Database-Backed Role Permissions](#database-backed-role-permissions)
- [Studio Vertical](#-studio-vertical)
  - [Studio Pages](#studio-pages)
  - [Studio API Endpoints](#studio-api-endpoints)
  - [Live vs Simulated Studio Data](#live-vs-simulated-studio-data)
  - [Studio Console Components](#studio-console-components)
  - [Studio Drawers](#studio-drawers)
  - [Studio Modals](#studio-modals)
  - [Studio Context and Actions](#studio-context-and-actions)
- [Library Vertical](#-library-vertical)
  - [Library Pages](#library-pages)
  - [Library API Endpoints](#library-api-endpoints)
  - [Book Submission & Review Workflow](#book-submission--review-workflow)
  - [Manuscript Parsing](#manuscript-parsing)
  - [Notifications and Messages](#notifications-and-messages)
  - [Library Export](#library-export)
  - [Library Components](#library-components)
- [Shared Dashboard Shell](#-shared-dashboard-shell)
- [Implementation Notes & Known Limitations](#-implementation-notes--known-limitations)

---

## 🌟 Overview

The control center is one administrative umbrella over two product verticals:

1. **Studio (Voice Studio)** — developer-only operations console: accounts, session telemetry, AI/TTS/video/image usage, credit balances, payments, pipelines, GPU/model telemetry, and audit activity.
2. **Library Platform** — publishing operations: book catalog, manuscript submissions, editorial reviews, revision/resubmission versions, authors, notifications, and library accounts.

Both verticals share:

- One JWT auth session (`token` cookie) and one role model.
- One server-side GraphQL executor backed by Hasura.
- A shared dashboard shell (sidebar, header, product switcher, command palette, notifications, account menu).
- A per-product session heartbeat that keeps online/offline presence fresh in product-specific PostgreSQL schemas.

The repository is a frontend + API-routes application only: the Hasura/Postgres backend is external (schema definitions and role permissions live directly in PostgreSQL / Hasura).

---

## ⚡ At a Glance

| Item | Value |
| :--- | :--- |
| Package | `company-control-center` v0.1.0 (private) |
| Framework | Next.js 14 (App Router, Server Components + Client Components) |
| Language | TypeScript 5, `strict`, `noUnusedLocals`, `noUnusedParameters`, `moduleResolution: bundler` |
| Styling | Tailwind CSS 3.4 + PostCSS + Autoprefixer; Inter/Syne fonts; custom brand, `studio`, and `library` palettes; `darkMode: "class"` |
| Charts | Recharts (`AreaChart` in the credit usage chart) |
| Data access | `fetch` to Hasura `/v1/graphql` (`src/graphql/client.ts`), no Apollo client instance in runtime code |
| Auth | `jsonwebtoken` HS256 JWT in an HttpOnly cookie; `bcryptjs` for password/OTP hashes |
| Email | `nodemailer` SMTP (verification, password reset, book review, admin submission notifications) |
| Validation | Manual checks in route handlers and forms (no zod usage despite the dependency) |
| File parsing | `pdf-parse`, `mammoth`, `jszip` for manuscript uploads |
| Dates | `date-fns`, `clsx`, `tailwind-merge` utilities |
| Workflow persistence | Native Hasura / PostgreSQL (`libaray.book_submissions`, `libaray.book_reviews`, `libaray.notifications`) |

---

## 💻 Getting Started

### 1. Clone and install

```bash
git clone https://github.com/Bat0al-k/muejam-control-center.git
cd muejam-control-center
npm install
```

### 2. Configure environment

```bash
cp .env.example .env.local
```

`.env.example` does **not** contain every variable the running app reads. At minimum, set the Hasura endpoint plus admin secret, the JWT secret JSON, the password-reset secret, and the SMTP variables described below. `.env.local` is git-ignored.

### 3. Prepare Hasura

- Track `auth.users`, `auth.user_activity`, `auth.role_permissions`, `auth_pending_registrations`, and the `Voice_Studio` / `libaray` tables and views referenced in [Hasura Schema Reference](#hasura-schema-reference).
- Ensure `libaray.book_submissions`, `libaray.book_reviews`, and `libaray.notifications` (including the `libaray_book_submission_status_enum_enum` status enum) are tracked in Hasura for native Library review workflow persistence.
- Configure Hasura's JWT secret to match `HASURA_GRAPHQL_JWT_SECRET` (the app signs claims that Hasura consumes).

### 4. Run

```bash
npm run dev
```

Open <http://localhost:3000>. The Next.js config redirects `/` to `/login`; unauthenticated dashboard requests also redirect to `/login`.

---

## 🔑 Environment Variables

Variables actually read by the code:

| Variable | Required | Used by | Purpose |
| :--- | :---: | :--- | :--- |
| `HASURA_GRAPHQL_URL` | Yes | `src/graphql/client.ts` | Server-side GraphQL endpoint for `executeGraphQL`. Throws if missing. |
| `HASURA_ADMIN_SECRET` | Yes | `src/graphql/client.ts`, `getUsers()` | `x-hasura-admin-secret` header. Throws if missing in `executeGraphQL`. Server-only. |
| `HASURA_GRAPHQL_JWT_SECRET` | Yes | `src/lib/server-auth.ts`, `/api/auth/token` | JSON string containing `key`; used to sign and verify HS256 JWTs and must match Hasura's JWT config. |
| `NEXT_PUBLIC_HASURA_GRAPHQL_URL` | Yes* | `src/graphql/client.ts` (`getUsers()`) | Public GraphQL URL used by the legacy `getUsers()` helper. |
| `NEXT_PUBLIC_HASURA_GRAPHQL_WS_URL` | No | `.env.example` only | Declared for subscriptions; no subscription client is currently instantiated. |
| `HASURA_ENFORCE_USER_JWT` | No | `src/graphql/client.ts` | When `"true"` **and** a non-system call has a resolved role + user JWT (either passed explicitly or resolved from the request cookie), sends `Authorization: Bearer …` and `x-hasura-role`; otherwise uses the admin secret. Off by default. |
| `PASSWORD_RESET_SECRET` | Yes | `src/lib/password-reset.ts` | Signs 10-minute password-reset JWTs. |
| `NEXTAUTH_URL` | No | `src/lib/mailer.ts` | Base URL for links in emails; falls back to `NEXT_PUBLIC_APP_URL` then `http://localhost:3000`. |
| `NEXT_PUBLIC_APP_URL` | No | `src/lib/mailer.ts` | Alternate base URL for email links. |
| `MAIL_HOST` | Yes | `src/lib/mailer.ts` | SMTP host. |
| `MAIL_PORT` | No | `src/lib/mailer.ts` | SMTP port; defaults to `465`. |
| `MAIL_SECURE` | No | `src/lib/mailer.ts` | `"false"` disables TLS; any other value enables it. |
| `MAIL_USER` | Yes | `src/lib/mailer.ts` | SMTP username and `From` address (`"Muejam" <…>` / `"Muejam Library" <…>`). |
| `MAIL_PASSWORD` | Yes | `src/lib/mailer.ts` | SMTP password. |
| `NEXTAUTH_SECRET` | In `.env.example` | — | Declared but not read by current `src` code; `next-auth` is installed but not used. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | In `.env.example` | — | Declared OAuth placeholders; not used by current auth flows. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | In `.env.example` | — | Declared storage placeholders; not used by current code. |

`NODE_ENV` also affects runtime behavior: auth and reset cookies are `secure: true` only in production.

---

## 📜 Available Scripts

| Command | Action |
| :--- | :--- |
| `npm run dev` | Start the Next.js development server (port 3000, HMR). |
| `npm run build` | Create a production build. |
| `npm run start` | Serve the production build. |
| `npm run lint` | Run `next lint` (ESLint via `eslint-config-next`). |
| `npm run type-check` | Run `tsc --noEmit`. |
| `npm run format` | Run Prettier over `src/**/*.{ts,tsx,json,css}` (with `prettier-plugin-tailwindcss`). |

No test script or test files are present.

---

## ⚙️ Configuration Files

- **`next.config.js`** — redirects `/` → `/login`; adds `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0`, `Pragma: no-cache`, and `Expires: 0` headers to `/dashboard/:path*`; enables `experimental.serverComponentsExternalPackages: ["pdf-parse"]`. A larger commented-out config (typed routes, remote image patterns, security headers) is preserved in the file but inactive.
- **`tsconfig.json`** — `strict`, `noEmit`, `noUnusedLocals`, `noUnusedParameters`, `forceConsistentCasingInFileNames`, `incremental`; path aliases `@/*` → `./src/*` plus `@/components/*`, `@/features/*`, `@/graphql/*`, `@/hooks/*`, `@/lib/*`, `@/types/*`.
- **`tailwind.config.ts`** — content scans `src/pages`, `src/components`, `src/app`; `xs: 475px`; brand palette 50–950 with primary `brand.500 = #4361f4`; `library` blue and `studio` purple accents; `fade-in`, `slide-in`, `slide-in-left` animations; `4xl` radius; `var(--font-inter)` / `var(--font-geist-mono)` font stacks.
- **`src/app/globals.css`** — Tailwind directives, Google Fonts import (Inter + Syne), CSS variables for coral accent (`#E8785A`), neutrals, radii, and base box-sizing/typography resets.
- **`postcss.config.js`** — Tailwind + Autoprefixer plugins.
- **`introspect.js`** — fully commented-out Hasura introspection snippet (not executable).

---

## 🏗 Architecture & Directory Structure

```text
company-control-center/
├── public/
│   ├── auth-bg.jpg
│   ├── icons/{Muejam.svg,Muejam-Logo.svg}
│   └── images/auth-bg (1..3).png
├── src/
│   ├── app/
│   │   ├── (auth)/                    # Login, register (3 steps), verify, forgot-password, success
│   │   ├── api/
│   │   │   ├── auth/                  # token, register/*, verify, resend-otp, forgot-password/*, logout, me
│   │   │   ├── session/heartbeat/     # Per-product presence heartbeat
│   │   │   ├── studio/                # overview, activity, activity/users, feature-utilization, payments, users
│   │   │   └── library/               # overview, books, books/[id]/*, authors, users, notifications
│   │   ├── dashboard/
│   │   │   ├── studio/                # Developer-only vertical + layouts + SessionTracker
│   │   │   ├── library/               # Developer/Admin/Author vertical + layouts + SessionTracker
│   │   │   ├── test-auth/             # Role validation tester (Developer)
│   │   │   └── page.tsx               # Role-based dashboard router
│   │   ├── unauthorized/page.tsx      # 403 fallback
│   │   ├── layout.tsx                 # Root HTML shell
│   │   ├── page.tsx                   # Redirects to /dashboard
│   │   └── globals.css
│   ├── components/
│   │   ├── layout/                    # Sidebar, DashboardHeader, ProductSwitcher, SearchPalette,
│   │   │                              # NotificationMenu, UserMenu
│   │   ├── studio/                    # StudioConsole, sections/, drawers/, modals/, tables, toasts
│   │   ├── library/                   # LibraryConsole, EditorialReviewView, AuthorBookWorkflowView,
│   │   │                              # sections/, drawers/, modals/, authors/
│   │   ├── shared/                    # Placeholder components (currently empty files)
│   │   └── SessionTracker.tsx         # Invisible client heartbeat component
│   ├── features/
│   │   ├── auth/                      # roles, permissions, Hasura policy, services, OTP, register, utils
│   │   ├── studio/                    # studio.service.ts, context.tsx, mock-data.ts, types
│   │   └── library/                   # library.service.ts, review-workflow.*, manuscript-parser,
│   │                                  # context.tsx, types, mock-data
│   ├── graphql/
│   │   ├── client.ts                  # executeGraphQL + getUsers
│   │   ├── queries/{auth,studio,library}/
│   │   └── mutations/{studio,library}/
│   ├── hooks/                         # useHeartbeat, useProduct, useCurrentUser, usePermissions
│   ├── lib/                           # server-auth, password-reset, mailer, formatters, utils
│   └── types/                         # Mostly empty placeholder type files
├── package.json
├── package-lock.json
├── next.config.js
├── next-env.d.ts
├── tailwind.config.ts
├── tsconfig.json
├── postcss.config.js
├── .env.example
└── README.md
```

---

## 🔐 Authentication & Authorization

### Roles

Defined in `src/features/auth/roles.ts`. The internal constant names and database strings are intentionally mismatched — read the table carefully:

| Constant | Database/`default_role` string | Display label | Scope |
| :--- | :--- | :--- | :--- |
| `USER_ROLES.DEVELOPER` | `admin` | **Developer** | Full access: Studio, Library, users, roles, settings. |
| `USER_ROLES.ADMIN` | `sub_admin` | **Admin** (Sub-Admin) | Library only; review/catalog/users view; no Studio. |
| `USER_ROLES.AUTHOR` | `author` | **Author** | Library only; own books, uploads, own profile. |

`DEFAULT_USER_ROLE` is `author`. `ROLE_LABELS` maps the three strings to the display names above.

### Permissions Matrix

Defined in `src/features/auth/permissions.ts`:

| Permission constant | Key | Developer (`admin`) | Admin (`sub_admin`) | Author (`author`) |
| :--- | :--- | :---: | :---: | :---: |
| `USERS_VIEW` | `users:view` | ✅ | ✅ | ❌ |
| `USERS_MANAGE` | `users:manage` | ✅ | ❌ | ❌ |
| `AUTHORS_PROFILE_EDIT` | `authors:profile-edit` | ✅ | ✅ | ❌ |
| `BOOKS_VIEW_ALL` | `books:view-all` | ✅ | ✅ | ❌ |
| `BOOKS_VIEW_OWN` | `books:view-own` | ✅ | ❌ | ✅ |
| `BOOKS_UPLOAD` | `books:upload` | ✅ | ❌ | ✅ |
| `BOOKS_EDIT_OWN` | `books:edit-own` | ✅ | ❌ | ✅ |
| `BOOKS_REVIEW` | `books:review` | ✅ | ✅ | ❌ |
| `BOOKS_APPROVE` | `books:approve` | ✅ | ✅ | ❌ |
| `BOOKS_REJECT` | `books:reject` | ✅ | ✅ | ❌ |
| `BOOKS_REQUEST_EDITS` | `books:request-edits` | ✅ | ✅ | ❌ |
| `LIBRARY_VIEW` | `library:view` | ✅ | ✅ | ✅ |
| `STUDIO_VIEW` | `studio:view` | ✅ | ❌ | ❌ |
| `STUDIO_USAGE_VIEW` | `studio:usage-view` | ✅ | ❌ | ❌ |
| `STUDIO_PAYMENTS_VIEW` | `studio:payments-view` | ✅ | ❌ | ❌ |
| `STUDIO_LOGS_VIEW` | `studio:logs-view` | ✅ | ❌ | ❌ |
| `ROLES_MANAGE` | `roles:manage` | ✅ | ❌ | ❌ |

Helpers: `canAccessStudio(role)`, `canAccessLibrary(role)`.

### Route Guards and Redirects

- `/` → `/login` (Next.js redirect); `src/app/page.tsx` also redirects to `/dashboard`.
- `/dashboard`: unauthenticated → `/login`; Developer → `/dashboard/studio`; Author → `/dashboard/library/authors/{authorId}` (or `/dashboard/library/messages`); Admin → `/dashboard/library`.
- Studio layout (`src/app/dashboard/studio/layout.tsx`): requires auth and `studio:view`; otherwise redirects to `/dashboard/library`.
- Studio page (`/dashboard/studio/page.tsx`): requires `studio:view`, otherwise → `/unauthorized`.
- Library layout (`src/app/dashboard/library/layout.tsx`): requires auth and `library:view`; otherwise → `/unauthorized`. Authors get an author profile resolved/created via `resolveOrCreateAuthorIdForUser()`.
- Library client layout restricts Author navigation to their own author page, `/dashboard/library/messages`, and their own book detail routes; other library routes redirect them back.
- `/api/studio/*` and user-management routes use `requireApiAuth` / role checks directly in each route (401 unauthenticated, 403 forbidden).
- `/dashboard/test-auth` is a Developer-only role validation page.

Server helpers in `src/lib/server-auth.ts`: `getCurrentAuth()`, `requireAuth()`, `hasPermission()`, `requirePermission()`, `requireRole()`, `getCurrentAuthToken()`, `requireApiAuth(options)`.

### JWT and Cookies

- Auth cookie: **`token`**, `httpOnly`, `sameSite: "lax"`, `path: "/"`, `secure` in production, `maxAge: 604800` (7 days).
- JWT: signed with `jsonwebtoken`, algorithm **HS256**, `expiresIn: "7d"`, secret parsed from `HASURA_GRAPHQL_JWT_SECRET` JSON `.key`.
- Hasura claims: `x-hasura-allowed-roles: [role]`, `x-hasura-default-role: role`, `x-hasura-user-id: userId`.
- `getCurrentAuth()` verifies the cookie, extracts those claims, and rejects unknown roles.
- Password-reset cookie: **`password_reset_token`**, HttpOnly/lax/secure-in-production, `maxAge: 600` (10 minutes); JWT signed with `PASSWORD_RESET_SECRET`, `purpose: "password-reset"`, `sub: userId`.
- There is no refresh-token endpoint; a new 7-day token is issued only by successful login.

### Login Flow

`POST /api/auth/token` (`src/app/api/auth/token/route.ts`):

1. Body `{ email, password, product?, rememberMe? }`; email is trimmed/lowercased; missing fields → 400. (`rememberMe` is sent by the UI but not used server-side.)
2. `authenticateUser()` loads `auth_users`, requires a password hash, compares with `bcrypt.compare`, rejects disabled users and unsupported roles.
3. Resolves the product: explicit `"studio"|"library"` body value, otherwise `studio` for Developer, otherwise `library`.
4. Reads `auth_user_activity_by_pk`; `account_status === "suspended"` → 403.
5. Upserts `auth.user_activity` with the product, `active` status, and `last_login_at`.
6. Inserts a session row into `Voice_Studio_user_sessions` or `libaray_user_sessions` with `started_at`, `last_seen`, `user_agent`, and IP (`x-forwarded-for` first value or `x-real-ip`), and updates `auth_users.last_seen`.
7. Signs the JWT, sets the `token` cookie, returns `{ user }`.

Known auth messages (`Invalid email or password.`, `This account is disabled.`, `This account does not have a password yet.`) map to 401; other failures to 500. The login page (`src/app/(auth)/login/page.tsx`) posts `{ email, password, rememberMe }`, shows/hides the password, and blocks browser back navigation after auth.

### Registration Flow

A pending-registration record in `auth_pending_registrations` carries the flow; no auth cookie is issued until the user logs in normally. `sessionStorage.registrationEmail` keeps state across pages (and `registrationUsername` is written but not consumed later).

| Step | UI route | API | Behavior |
| :--- | :--- | :--- | :--- |
| 1. Email | `/register` | `POST /api/auth/register` | Validates email; rejects already-registered/disabled accounts; creates or refreshes a pending record and sends a 6-digit OTP. Pending registrations expire after 30 minutes. Returns `{ success, email, requiresVerification }`. |
| 2. Verify OTP | `/verify` | `POST /api/auth/verify` | Validates 6-digit code against bcrypt hash and expiry; marks `email_verified: true` and invalidates the OTP (random hash + past expiry). |
| 3. Username | `/register/username` | `POST /api/auth/register/username` | Requires verified pending record; stores username (min 3 chars, letters/digits/underscore in UI). |
| 4. Password | `/register/password` | `POST /api/auth/register/password`, then `POST /api/auth/register/complete` | Hashes password with bcrypt cost 12 on the pending row, then creates the real `auth_users` row (`display_name = username`, `email_verified: true`, `default_role: "author"`, `locale: "en"`) plus a `libaray_Autor` profile, and deletes the pending row. |

OTP resend: `POST /api/auth/resend-otp` with `{ email, context: "registration" | "password-reset" }` regenerates the code and refreshes expiry; the registration verify pages expose a resend button.

Completion routes to `/success`, which links to `/dashboard`.

### Password Reset Flow

| Step | UI / API | Behavior |
| :--- | :--- | :--- |
| Request code | `/forgot-password`, `POST /api/auth/forgot-password` | Sends a reset OTP stored on `auth_users.otp_hash` / `otp_hash_expires_at`. Always returns a generic "If the account exists…" message (anti-enumeration), including for invalid format, missing, disabled, or passwordless accounts. |
| Verify code | `/forgot-password/verify`, `POST /api/auth/forgot-password/verify` | bcrypt-compares the 6-digit code; on success issues a 10-minute reset JWT in the `password_reset_token` cookie. |
| Gate reset page | `/forgot-password/reset/page.tsx` | Server component checks the cookie and redirects to `/forgot-password` if invalid. `GET /api/auth/forgot-password/reset-session` exposes the same validity check as JSON. |
| Set password | `POST /api/auth/forgot-password/reset` | Requires password + confirmation, min 8 chars, at least one uppercase, one number, and one special character; bcrypt cost 12; updates `auth_users.password_hash` and clears the reset cookie. |

### Logout and Session Lookup

- `POST /api/auth/logout`: calls `terminateCurrentUserSessions()` (best effort: `TERMINATE_USER_ALL_SESSIONS` closes open sessions in both product schemas), clears `token`, returns JSON.
- `GET /api/auth/logout`: same termination/cookie clearing, then redirects to `/login`.
- `src/features/auth/auth.utils.ts` `logout()` calls the POST endpoint, removes `localStorage.user`, clears `sessionStorage`, and hard-redirects to `/login`.
- `GET /api/auth/me`: returns `{ authenticated, user: { id, role, isDeveloper, isAdmin, email, displayName, authorId, authorName, permissions } }`; profile fields fall back gracefully if the GraphQL lookup fails.

### Hasura Operation Policy

`src/features/auth/hasura-permissions.ts` (`server-only`) loads role policies directly from PostgreSQL/Hasura (`auth.role_permissions`) via `getRolePoliciesFromDatabase()` with a **60-second in-memory TTL cache** and in-flight deduplication, falling back to built-in `DEFAULT_ROLE_POLICIES` if the database is unavailable or empty.

- Developer (`admin`) is unrestricted.
- `sub_admin` and `author` are denied `Voice_Studio_*` tables/mutations, `auth_users` mutations, and `auth_role_permissions` mutations.
- `author` also cannot delete `libaray_Book` rows or mutate `libaray_book_reviews`.
- `await assertGraphQLOperationAllowedForRole(role, query)` enforces these rules via string checks (not AST parsing).

`executeGraphQL()` automatically resolves the active session context (`getCurrentAuth()` / `getCurrentAuthToken()`) unless `options.asSystem === true` (used for internal auth/session lifecycle mutations in login, logout, and heartbeat) or an explicit `role` is provided. Hasura-side JWT forwarding is controlled by `HASURA_ENFORCE_USER_JWT="true"`; otherwise requests are sent with `HASURA_ADMIN_SECRET` after the policy check passes.

### Email Delivery

`src/lib/mailer.ts` uses a single Nodemailer SMTP transporter and provides:

- `sendVerificationEmail()` — registration/password-reset OTP email, text + branded HTML, states codes expire in 15 minutes.
- `sendBookReviewEmail()` — approval / changes-requested / rejection notification to the author.
- `sendAdminSubmissionEmail()` — new submission and resubmission notification to admins.

OTP codes are 6 digits (`randomInt(100000, 1000000)`), bcrypt-hashed at cost 10, and expire after 15 minutes (`src/features/auth/otp.service.ts`). Verification emails throw if SMTP config is missing.

### UTC Timestamp Handling

Auth OTP and registration GraphQL mutations declare expiration variables as `timestamp!` to match Postgres `timestamp without time zone` columns (`otp_hash_expires_at`, `expires_at`). Because Postgres drops the `Z` suffix when returning naive timestamps, `parseUtcTimestampMs()` in `src/features/auth/auth.utils.ts` appends `Z` when no timezone offset is present (and preserves explicit `Z`/offsets if columns are later migrated to `timestamptz`). It is used across `verify`, `resend-otp`, `forgot-password/verify`, `register/password`, and `completeRegistration()`. Similarly, `normalizeDbTimestamp()` in `src/features/library/review-workflow.service.ts` normalizes naive `book_submissions.submitted_at` and `book_reviews.created_at` timestamps to UTC.

---

## 📡 Multi-Schema User Activity & Presence

Studio and Library accounts are isolated by product while sharing the same `auth.users` identity table. Presence and session history are written into product-specific schemas.

### Database Objects

| Schema / object | Hasura root | Purpose |
| :--- | :--- | :--- |
| `auth.users` | `auth_users` | Identity, `display_name`, `email`, `password_hash`, `disabled`, `default_role`, `last_seen`, `otp_hash`, `otp_hash_expires_at`. |
| `auth.user_activity` | `auth_user_activity` | `user_id`, `last_login_at`, `last_login_product` (`studio`/`library`), `account_status` (`active`/`suspended`), `created_at`, `updated_at`. |
| `auth_pending_registrations` | `auth_pending_registrations` | Email, `email_verified`, `username`, `password_hash`, OTP hash/expiry, registration `expires_at`. |
| `"Voice_Studio".user_sessions` | `Voice_Studio_user_sessions` | Studio session rows: `session_id`, `user_id`, `started_at`, `last_seen`, `ended_at`, `user_agent`, `ip_address`. |
| `"Voice_Studio".user_session_presence` | `Voice_Studio_user_session_presence` | Presence view: `user_id`, `is_online`, `last_seen`. |
| `libaray.user_sessions` | `libaray_user_sessions` | Library session rows with the same columns (note the intentional `libaray` spelling). |
| `libaray.user_session_presence` | `libaray_user_session_presence` | Library presence view. |
| `auth.trg_cascade_user_suspension` | *(PostgreSQL trigger)* | On suspension, closes all open sessions in both product schemas by setting `ended_at = NOW()`. |

The older view names `Voice_Studio_user_presence` / `libaray_user_presence` appear only in a commented-out query in `src/graphql/queries/studio/users.ts`; active code uses the `*_user_session_presence` variants.

### Session Lifecycle

1. **Login** (`POST /api/auth/token`) checks suspension, upserts activity, and inserts a product-specific session with `started_at = last_seen = NOW()`.
2. **Heartbeat** (`POST /api/session/heartbeat`) keeps the current session's `last_seen` fresh, touches `auth_users.last_seen`, and upserts activity.
3. **Suspension** — detected at login and on every heartbeat; `TERMINATE_USER_ALL_SESSIONS` sets `ended_at = NOW()` on all open Studio and Library sessions for that user. The client heartbeat receives 403 and redirects to `/api/auth/logout`.
4. **Logout** — terminates all open sessions across both schemas before clearing the auth cookie.

`src/graphql/queries/studio/users.ts` contains `UPSERT_USER_ACTIVITY`, `UPDATE_USER_ACTIVITY_STATUS`, and `TERMINATE_USER_ALL_SESSIONS`; dynamic mutation names in the heartbeat route target `update_Voice_Studio_user_sessions_by_pk` and `update_libaray_user_sessions_by_pk`.

### Heartbeat Engine

- `SessionTracker` (`src/components/SessionTracker.tsx`) renders nothing; it calls `useHeartbeat(product)`.
- Mounted in `StudioLayoutClient` with `product="studio"` and `LibraryLayoutClient` with `product="library"`.
- `useHeartbeat` (`src/hooks/useHeartbeat.ts`): sends immediately on mount, then every **30 seconds**, and again on `visibilitychange` when the tab becomes visible; skips sends while hidden.
- Session ID is stored in `sessionStorage` under `muejam_session_id_${product}` and sent as `{ product, sessionId }`.
- The route finds an open session (`ended_at IS NULL`) or creates one; presence is considered online within a **90-second** heartbeat window (`PRESENCE_WINDOW_MS = 90 * 1000` in the Studio service).

### Users Pages KPIs

Both `/dashboard/studio/users` and `/dashboard/library/users` isolate accounts by `last_login_product` and show five KPI cards:

1. **Studio/Library Accounts** — product total, with a link showing the isolated count in the other product.
2. **Active Users** — enabled accounts, with suspended count.
3. **Online Users** — presence within the 90-second window.
4. **Offline Users** — ended sessions or stale heartbeats.
5. **Verified Emails** — verified accounts (Library additionally breaks down Authors vs Readers).

Each user row exposes **Came Online (Online At)** = `started_at` / `last_login_at` with relative time, and **Went Offline (Offline At)** = a pulsing "Currently Online" badge or the `ended_at` / `last_seen` timestamp. Developers can edit users, switch their product, and suspend/disable accounts (which terminates sessions immediately).

User detail pages (`/dashboard/studio/users/[id]`, `/dashboard/library/users/[id]`) show the full product-specific session history plus projects, payments, AI/TTS/usage/transcription records (Studio) or author profiles and books (Library).

---

## 🧩 Data Layer / GraphQL

### GraphQL Executor

`src/graphql/client.ts`:

- `executeGraphQL<T>(query, variables?, options?)` accepts `{ role?, userToken?, asSystem? }`. It throws if `HASURA_GRAPHQL_URL` or `HASURA_ADMIN_SECRET` is missing. When `asSystem` is not `true`, it automatically resolves the current session role (and JWT when `HASURA_ENFORCE_USER_JWT === "true"`) via `getCurrentAuth()`, runs `await assertGraphQLOperationAllowedForRole(effectiveRole, query)`, sends `POST` with `cache: "no-store"`, throws on HTTP/GraphQL errors or missing `data`, and returns `result.data`.
- `getUsers()` is a separate legacy helper querying `auth_users` via `NEXT_PUBLIC_HASURA_GRAPHQL_URL` with the admin secret header.

GraphQL documents live under `src/graphql/queries/{auth,studio,library}` and `src/graphql/mutations/{studio,library}`. Several are declared but not currently used (e.g. `GetStudioPayments`, studio usage queries, image/video metric queries, `GetStudioRecentActivity`).

### Hasura Schema Reference

Tables/views referenced by the application:

- **Auth:** `auth_users`, `auth_users_by_pk`, `auth_user_activity`, `auth_user_activity_by_pk`, `auth_role_permissions`, `auth_role_permissions_by_pk`, `auth_pending_registrations`.
- **Studio:** `Voice_Studio_projects` (note `crated_at`), `Voice_Studio_payments`, `Voice_Studio_ai_usage`, `Voice_Studio_voice_generations`, `Voice_Studio_videos`, `Voice_Studio_semantic_images`, `Voice_Studio_tts_request` (`output_formate`), `Voice_Studio_usage_logs`, `Voice_Studio_transcription_usage`, `Voice_Studio_realtime_sessions`, `Voice_Studio_user_sessions`, `Voice_Studio_user_session_presence`.
- **Library:** `libaray_Book`, `libaray_Chapter`, `libaray_Category`, `libaray_Autor`, `libaray_user_sessions`, `libaray_user_session_presence`, `libaray_chapter_read_sessions`, `libaray_book_submissions`, `libaray_book_reviews`, `libaray_notifications`.
- **Declared but unused views:** `Studio_image_generation_metrics`, `Studio_image_generation_details`, `Studio_video_generation_metrics`, `Studio_video_generation_details`.

### Database-Backed Role Permissions

Role policies are stored in `auth.role_permissions` (Hasura root: `auth_role_permissions`) with `role`, `description`, `allowed_tables`, `writable_tables`, `forbidden_prefixes`, `forbidden_mutations`, `table_permissions`, and `updated_at`. `src/features/auth/hasura-permissions.ts` caches loaded policies in memory for 60 seconds and falls back to `DEFAULT_ROLE_POLICIES` if the table is unreachable or empty.

The earlier local `hasura/workflow_tables.sql`, `hasura/sub_admin_permissions.json`, and `.data/library-workflow-store.json` fallback store have been removed; Library review workflow persistence and role policies now run directly against PostgreSQL / Hasura.

---

## 🖥 Studio Vertical

Developer-only (`admin` role). Layout wraps children in `StudioProvider` + `SessionTracker product="studio"` + shared shell.

### Studio Pages

| Route | View | Description |
| :--- | :--- | :--- |
| `/dashboard/studio` | Studio Console | KPIs, cluster health, alerts, credit chart, feature utilization, active pipelines, recent activity, footer; all drawers/modals mounted here. |
| `/dashboard/studio/users` | Studio Users | Five isolated-account KPI cards, search/status filters, table with Came Online/Went Offline timestamps, Developer edit/delete modals. |
| `/dashboard/studio/users/[id]` | User Profile | Live session history, projects, payments, AI/TTS/usage/transcription/voice records; edit/delete/record-payment modals. |
| `/dashboard/studio/credits` | Credits Ledger | Mock balance card + mock credit transaction table. |
| `/dashboard/studio/transactions` | Transactions Ledger | Same ledger table under a transactions heading. |
| `/dashboard/studio/usage` | Analytics & Insights | Usage cards/table built from feature utilization (partly live counts, mock metadata). |
| `/dashboard/studio/activity` | Activity Logs | Live activity-user table + `UserActivityDrawer`. |

### Studio API Endpoints

| Method / Path | Purpose | Guards / validation |
| :--- | :--- | :--- |
| `GET /api/studio/overview` | Overview KPIs and payments. | `studio:view`. `range` = `7d` (default), `30d`, `this_month`, `prev_month`, or `custom` with `start`/`end`. |
| `GET /api/studio/activity` | Merged recent activity from payments, projects, voice, AI usage, TTS, usage logs, transcription. | `studio:view` or `studio:logs-view`. |
| `GET /api/studio/activity/users` | Activity-discovered users (paginated, 200 per index page). | `studio:view` or `studio:logs-view`. |
| `GET /api/studio/activity/users/[userId]` | One user's sessions, projects, payments, AI/TTS/usage/transcription/voice records. | Logs permission; UUID validated → 400; unknown user → 404. |
| `GET /api/studio/feature-utilization` | AI text/voice/video/image counts, sums, and recent records. | `studio:view` or `studio:usage-view`; `startDate`/`endDate` required, `start < end`. |
| `POST /api/studio/payments` | Inserts a payment into `Voice_Studio_payments`. | **Developer only**; string `userId`; amount > 0; defaults USD/card/successful. |
| `GET /api/studio/users` | Studio user list, stats, presence, `currentUser`. | `studio:view`. |
| `PATCH /api/studio/users` | Update user (`displayName`, email, phone, verification, disabled, role, product). | Developer only; `id` required; defaults `product: "studio"`. |
| `PATCH /api/studio/users/[id]` | Same update by path ID. | Developer only. |
| `DELETE /api/studio/users` / `[id]` | Delete user; self-delete blocked. | Developer only. |
| `POST /api/studio/users` | Explicitly disabled creation endpoint. | 405 for Developers, 403 otherwise. |
| `POST /api/session/heartbeat` | Create/touch a product session, enforce suspension. | Auth required; `product` and optional `sessionId`. |

Amounts passed to `POST /api/studio/payments` are parsed with `parseBankAmountInput()` and stored as minor units (`Math.round(amount * 100)`), then normalized for display with `normalizePaymentAmount()`.

### Live vs Simulated Studio Data

**Live (Hasura-backed)** — via `src/features/studio/studio.service.ts`:

- Overview `activeCreators` and `totalTransactions` KPIs.
- Payment rows, recent activity, activity-user discovery, per-user activity detail.
- Feature utilization counts/sums and recent records.
- Studio user list with presence-derived online state and user update/delete (including suspension session cascade).
- Payment insertion, session heartbeat.

**Simulated** — via `src/features/studio/mock-data.ts` and context/component constants:

- Credits added/consumed, trend percentages, 7/30-day charts, peak callouts.
- Cluster health, uptime, latency, incidents, alerts.
- Active pipeline logs/steps, GPU/VRAM/node distribution, model training, weights inspection.
- Feature percentages, credits, success rates, failed counts, latency, recentJobs/subModels metadata.
- Credit ledger rows, export/add-credits/cancel/pause actions, docs/security footer actions.

`ActivePipelines.tsx` is hybrid: visible cards come from live recent feature records; its training/GPU panel is mock.

### Studio Console Components

- **Sections:** `StudioHeader`, `AlertBanner`, `ClusterHealthBar`, `KpiGrid`, `CreditUsageChart`, `FeatureUtilization`, `ActivePipelines`, `RecentActivity`, `StudioFooter`.
- **KPIs:** Active Studio Creators (live), Credits Added (mock + simulated increments), Credits Consumed (mock), Total Transactions (live), each linked to its detail page.
- **Chart:** Recharts `AreaChart` comparing `used` vs `recharged`; clicking a point opens `CreditActivityDrawer`; peak callout opens the same drawer.
- **Tables:** `ActivityLogTable` (live activity users with filters/pagination), `CreditTransactionTable` (mock ledger), `UsageTable` (+ `UsageCard` re-export).
- **Toasts:** `ToastContainer` renders auto-dismissing notifications (3.8 s) managed by the Studio context.

### Studio Drawers

Mounted by `StudioConsole` unless noted; `DrawerShell` provides backdrop/Escape close and right-slide animation.

| Drawer | Content |
| :--- | :--- |
| `EnvironmentDrawer` | Environment picker; telemetry inspect shows a toast. |
| `AlertsDrawer` | Mock alerts; acknowledge toast; links to health/pipeline/GPU drawers. |
| `ServiceHealthDrawer` | Per-service mock telemetry. |
| `CreatorsDrawer` | Mock creator breakdown. |
| `CreditActivityDrawer` | Mock daily credit activity for the clicked chart point. |
| `FeatureUtilizationDrawer` | **Live** recent DB records for the selected feature. |
| `PipelineDetailsDrawer` | **Live** record detail for `image:<uuid>`, `text:<uuid>`, `voice:<uuid>` IDs. |
| `GpuUsageDrawer` | Mock GPU/VRAM/node dashboard. |
| `ModelTrainingDrawer` | Mock training telemetry; opens weights inspector. |
| `InspectWeightsDrawer` | Mock weights/checksum view. |
| `ActivityDetailsDrawer` | **Live** activity record; links to transactions or pipeline details. |
| `UserActivityDrawer` | **Live** per-user activity; mounted on `/activity`, fetches `/api/studio/activity/users/[userId]`. |

`ActiveDrawerType` also declares `pipelineLogs`, but no matching drawer component exists.

### Studio Modals

| Modal | Content |
| :--- | :--- |
| `AddCreditsModal` | Simulated `addEnterpriseCredits()` (no payment API). |
| `ExportModal` | Client-side CSV/JSON Blob download. |
| `CancelPipelineModal` | Simulated cancellation. |
| `PauseTrainingModal` | Simulated pause/resume. |
| `CustomDateRangeModal` | Sets date range and shows toast. |
| `PipelineOutputModal` | Mock artifact view; download shows a toast. |
| `EditUserModal` | Two-step live edit form → `PATCH /api/studio/users`. |
| `DeleteUserModal` | Confirmation → `DELETE /api/studio/users?id=…`. |
| `RecordPaymentModal` | Live `POST /api/studio/payments` with plan/currency/method/status fields. |

`ModalShell` provides backdrop/Escape close. `ActiveModalType` declares `retryPipeline`, but no `RetryPipelineModal.tsx` exists.

### Studio Context and Actions

`src/features/studio/context.tsx` holds date range, custom range, event filter, live overview/activity/feature fetches, status flags, mock state, toast state, and drawer/modal state. Actions:

- `refreshDashboard()` — re-fetches live activity.
- `addEnterpriseCredits()` — 500 ms simulated delay, increments local credits, prepends mock activity, toast.
- `cancelPipeline()` / `retryPipeline()` — mutate local mock pipelines, toast.
- `toggleTrainingPause()` — toggles local training state, toast.
- `exportData()` — client-side CSV/JSON download of KPIs, chart data, feature utilization, and date range.
- `showToast()` / `dismissToast()` — toast lifecycle.
- `useStudio()` throws outside the provider; `useStudioOptional()` returns a possibly-undefined context.

---

## 📚 Library Vertical

Accessible to Developer, Admin (`sub_admin`), and Author with role-specific views and route restrictions.

### Library Pages

| Route | View | Description |
| :--- | :--- | :--- |
| `/dashboard/library` | Library Console | KPI grid, pending admin review, recent submissions, header/footer, drawers/modals/toasts. Authors redirect to their own author page. |
| `/dashboard/library/books` | Books Directory | Searchable/filterable catalog with submit-book modal and links to detail/review pages. |
| `/dashboard/library/books/[id]` | Book detail switch | Authors see `AuthorBookWorkflowView`; admins/developers see `EditorialReviewView`. |
| `/dashboard/library/reviews` | Review Queue | Searchable/filterable list of review cards. Authors are redirected away. |
| `/dashboard/library/reviews/[id]` | Editorial Review | Full admin review workspace; authors redirect to their book detail page. |
| `/dashboard/library/authors` | Authors Directory | Redirect-only: Authors → own profile; others → `/dashboard/library/users`. |
| `/dashboard/library/authors/[id]` | Author Profile | Profile, stats, books, revisions, author submit modal/toasts, profile edit for allowed roles. |
| `/dashboard/library/messages` | Notifications Center | Notification feed plus admin queue tabs (**Resubmitted**, **Awaiting Revision**). Not a chat UI. |
| `/dashboard/library/notifications` | Notifications | Listed in the product navigation; notification state comes from the shared menu/API. |
| `/dashboard/library/users` | Library Users | Five KPI cards, isolated library accounts, search/filters, presence timestamps, Developer edit/delete. |
| `/dashboard/library/users/[id]` | Library User Profile | Account/session history, author profile(s), books, Developer actions. |
| `/dashboard/library/activity` | Library Activity | Placeholder page. |

### Library API Endpoints

| Method / Path | Purpose | Guards / validation |
| :--- | :--- | :--- |
| `GET /api/library/overview` | KPIs, pending books, submissions, categories; `range` = `all|7d|30d|this_month|prev_month`. | `books:view-all`. |
| `PATCH /api/library/overview` | Quick review-status update by `{ id, status }`. | Approve/reject/review permission; validated status enum. |
| `GET /api/library/books` | Full paginated catalog for admins; own books for Authors. | `library:view` / `books:view-all` / `books:view-own`. |
| `POST /api/library/books` | Submit a book (JSON or multipart with cover/manuscript); parses manuscript and saves chapters. | Upload/review/approve/library permission; only Developer/Admin may use `targetEmail` to submit for another author. |
| `PATCH /api/library/books/[id]` | Direct review-status update. | Approve/review permission. |
| `DELETE /api/library/books/[id]` | Delete a book. | Approve/reject permission. |
| `GET /api/library/books/[id]/workflow` | Book metadata, live chapters, submissions, review cycles, categories, bucket, `canAuthorEdit`, viewer flags. | Auth required; non-admin can only view own book. |
| `POST /api/library/books/[id]/review` | Approve / request changes / reject; creates review cycle, updates statuses, notifies/emails author. | **Developer or Admin only**; notes required for rejection/changes. |
| `POST /api/library/books/[id]/resubmit` | Author resubmission with new version snapshot and optional replacement manuscript. | Auth + ownership; blocked while latest status is `pending`. |
| `GET /api/library/notifications` | User notifications, unread count; admins also get review queue buckets. | Auth required; queue only for Developer/Admin. |
| `PATCH /api/library/notifications` | Mark specific IDs or all as read. | Auth required; user-scoped. |
| `GET /api/library/users` | Library-isolated user list with session/presence/author stats. | `users:view`. |
| `PATCH /api/library/users` | Update user (delegates to `updateStudioUser` with `product: "library"`). | **Developer only**. |
| `DELETE /api/library/users` | Delete user (delegates to `deleteStudioUser`); self-delete blocked. | **Developer only**. |
| `POST /api/library/users`, `PUT /api/library/users` | Provisioning placeholders. | Developer check, then 405. |
| `GET /api/library/users/[id]` | Library user profile detail. | `users:view`. |
| `PATCH /api/library/users/[id]`, `DELETE …/[id]` | Blocked; use `/api/library/users` instead. | Developer check, then 405. |
| `GET /api/library/authors/search?q=&limit=` | Author email search for the submit modal. | Developer/Admin only. |
| `GET /api/library/authors/[id]` | Author profile, linked account, books, stats. | `library:view` / `books:view-all`; Authors only own profile. |
| `PATCH /api/library/authors/[id]` | Edit `name`, `bio`, `imageUrl`. | `authors:profile-edit`; forbidden keys (role, permissions, email, password, userId, …) rejected for non-Developers. |

### Book Submission & Review Workflow

**Status vocabulary** (`src/features/library/review-workflow.types.ts`):

- Workflow status: `draft | pending | changes_requested | approved | rejected`.
- Review decision: `changes_requested | approved | rejected`.
- UI labels: `Draft | Pending Review | Changes Requested | Approved | Rejected`.
- Raw `Book.review_status` mapping: `approved|published → approved`, `edit_requested|changes_requested → changes_requested`, `rejected → rejected`, `draft → draft`, anything else → `pending`.

**Admin decision effects** (`submitAdminReview()`):

| Decision | Book `review_status` | Submission status | Notification |
| :--- | :--- | :--- | :--- |
| `changes_requested` | `edit_requested` | `changes_requested` | Author: "Book Revision Required" with notes, flagged issues, "Edit & Resubmit" (`?edit=1`). |
| `approved` | `approved` | `approved` | Author: "Book Approved & Published". |
| `rejected` | `rejected` | `rejected` | Author: "Book Submission Rejected". |

**Workflow bucket classification** for the admin queue:

- **Resubmitted** — latest non-draft submission is `pending` and the previous non-draft was `changes_requested`.
- **Awaiting Revision** — latest non-draft submission is `changes_requested` (even if a draft exists).
- Otherwise based on latest non-draft (`approved` / `rejected`) or a fallback to raw book status; with no submissions: `new_submission`, `awaiting_revision`, `approved`, `rejected`, or `draft`.

**Resubmission rules** (`resubmitBookByAuthor()`):

- Non-admins must own the book (`Book_Author.user_id` match), otherwise `FORBIDDEN_BOOK_ACCESS`.
- A book whose latest submission is `pending` cannot be edited/resubmitted.
- Author can edit only when `canAuthorEdit` is true: latest status `changes_requested` or `draft`.
- Existing chapters are updated by ID; new chapters are inserted; omitted chapters stay live.
- Book metadata is updated, `review_status` becomes `pending_review`, and a new immutable version (`latest + 1`) with `content_snapshot` (book + chapters snapshot) is created in `libaray.book_submissions`.
- Admins are notified via dashboard + email (`book_resubmitted`); first submissions notify admins as `book_submitted`.

**Persistence:** the service writes directly to Hasura via atomic transaction mutations (`SUBMIT_ADMIN_REVIEW_TX`, `SUBMIT_AUTHOR_RESUBMISSION_TX`) targeting `libaray.book_submissions`, `libaray.book_reviews` (status enum `libaray_book_submission_status_enum_enum`), and `libaray.notifications` (including `book_id` and `submission_id`). Library context actions (`approveBook`, `rejectBook`, `requestChangesForBook`) persist through `POST /api/library/books/[id]/review` unless `{ skipPersist: true }` is passed (used by `EditorialReviewView` and `ReviewBookModal` after calling the review endpoint directly).

**Author UI** (`AuthorBookWorkflowView.tsx`): loads `/api/library/books/{id}/workflow`, shows status/version/history/notes, opens edit mode automatically with `?edit=1` when allowed, supports metadata/chapter edits, author notes, replacement manuscript, and a browser-only draft saved under `localStorage.author_book_draft_{bookId}`. "Save Draft" does **not** create a server draft submission.

### Manuscript Parsing

`src/features/library/manuscript-parser.ts` (`server-only`) supports:

| Format | Detection | Parser |
| :--- | :--- | :--- |
| PDF | `.pdf` / `application/pdf` | `pdf-parse/lib/pdf-parse.js` via dynamic `require` (avoids the package's debug self-test); uses `numpages` when available. |
| DOCX | `.docx` / OOXML MIME | `mammoth.extractRawText`. |
| EPUB | `.epub` / `application/epub+zip` | `JSZip` + `META-INF/container.xml` → OPF manifest/spine ordering, HTML fallback scan. |
| TXT/MD | `.txt`, `.md`, `text/*` | UTF-8 buffer decode. |

Output: `{ chapters[], estimatedPages, wordCount }`; chapters contain `chapter_num`, `title`, `paragraphs[]`. Chapter detection recognizes English (`chapter`, `part`, `prologue`, `epilogue`), Arabic (`الفصل`, `فصل`, `الباب`, `الجزء`, `مقدمة`, `تمهيد`, `خاتمة`), and Markdown `#`–`###` headings. HTML entities are decoded and script/style stripped. Unsupported formats or unreadable text (e.g. scanned PDFs without a text layer) throw explicit errors. Estimated pages fall back to `ceil(wordCount / 250)`.

### Notifications and Messages

- Producers: initial submission, resubmission, and every admin review decision create dashboard notification items and (non-blocking) emails.
- `libaray.notifications` is self-scoped in Hasura (`recipient_id = X-Hasura-User-Id`) and includes `book_id` and `submission_id`; rows are sorted newest-first and capped at 50 by default.
- `GET/PATCH /api/library/notifications` backs the notification center and "Mark all as read".
- Admin queue tabs are **Resubmitted** and **Awaiting Revision**; first-time submissions remain in the Books page.

### Library Export

`exportLibraryReport()` in `src/features/library/context.tsx`, driven by `ExportLibraryModal.tsx`:

- Formats: `csv` or `json`.
- Scopes: Full Catalog & Submissions, Pending Editorial Queue, Approved Books Ledger, Policy Non-Compliant & Rejections.
- Filename pattern: `library-{scope}-{dateRange}-{YYYY-MM-DD}.{format}`.
- JSON includes `exportedAt`, `dateRange`, `scope`, `kpiStats`, `totalRecords`, and records (`id,title,author,category,isbn,pages,status,submittedDate`).
- CSV includes a UTF-8 BOM for Excel/Arabic compatibility and escaped cells.
- Export is entirely client-side from loaded context data; there is no export API route.

### Library Components

- **Core views:** `LibraryConsole`, `EditorialReviewView` (reader, author dossier, prior reviews, version compare, decisions), `AuthorBookWorkflowView`, `EditorialWorkflowPanels` (previous reviews + metadata/chapter diff), `LibraryToastContainer` (4.5 s toasts).
- **Sections:** `LibraryHeader` (date range, refresh, export, submit, live-sync badge), `LibraryKpiGrid` (6 cards: users/authors/books/pending/approved/rejected), `KpisGrid` (older alternate grid), `PendingAdminReview` (top 3), `RecentBookSubmissions`, `LibraryFooter`.
- **Modals:** `LibraryModalShell`, `SubmitBookModal` (4-step wizard with author-email search), `ReviewBookModal`, `ExportLibraryModal`.
- **Drawers:** `LibraryDrawerShell`, `SubmissionDetailsDrawer`, `LibraryEnvironmentDrawer`.
- **Author sections:** `AuthorBooksSection`, `AuthorRevisionsSection`.
- Empty placeholder files: `BookDetails.tsx`, `BookReviewCard.tsx`, `BookStatusBadge.tsx`, `ReviewActions.tsx`, `RequestChangesModal.tsx`, `MessageAuthorModal.tsx`.

---

## 🧭 Shared Dashboard Shell

| Component | Purpose |
| :--- | :--- |
| `Sidebar.tsx` | Role-aware navigation; Studio/Library/Author sections, Developer-only "Platform Core", workspace box, role popover, sign out. |
| `DashboardHeader.tsx` | Sticky header: mobile menu, product label/switcher, search trigger, notifications, user menu. |
| `ProductSwitcher.tsx` | Developer-only toggle between `/dashboard/library` and `/dashboard/studio`. |
| `SearchPalette.tsx` | Cmd/Ctrl+K command palette with hard-coded Studio/Library quick actions and Escape close. |
| `NotificationMenu.tsx` | Studio: mock cluster alerts from `StudioProvider`. Library: fetches and patches `/api/library/notifications`. |
| `UserMenu.tsx` | Role-aware account menu with profile/settings links and `logout()`. |
| `useProduct.ts` | Derives product from pathname (`/dashboard/library` → `library`, otherwise `studio`); `setProduct()` routes via `router.push`. |

Studio and Library layouts both listen for `pageshow` bfcache events and reload to avoid stale state after back/forward navigation.

---

## 🧱 Implementation Notes & Known Limitations

- **Role naming:** `admin` = Developer, `sub_admin` = Admin. Do not assume the string `admin` means the "Admin" UI label.
- **Hasura enforcement & policy source:** `executeGraphQL()` automatically resolves the active session and enforces policies from `auth.role_permissions` (with a 60s cache and `DEFAULT_ROLE_POLICIES` fallback) unless `asSystem: true` is set. Forwarding the user JWT to Hasura itself remains opt-in via `HASURA_ENFORCE_USER_JWT="true"`; otherwise requests use `HASURA_ADMIN_SECRET`.
- **Studio financial/telemetry values are simulated:** credit totals, trends, charts, cluster/GPU/training data, and ledger rows are mock. Only payments inserted via `POST /api/studio/payments` and the live KPI/activity queries are backed by Hasura.
- **Overview date filtering:** `getStudioOverview()` fetches only the latest 20 projects/payments/users, then filters in JavaScript; large date ranges can undercount.
- **Activity-user mapping caveat:** the voice-generation index query selects `created_at` and `project { user_id }`, but the mapper reads `row.user_id`; voice-generation users are not captured correctly in the activity-user summary.
- **Demo IDs:** `SearchPalette` uses hard-coded job IDs (e.g. `3842`) that do not match the live `PipelineDetailsDrawer` ID format (`image:`/`text:`/`voice:` + UUID).
- **Unimplemented UI types:** `ActiveModalType.retryPipeline` and `ActiveDrawerType.pipelineLogs` have no components.
- **OTP invalidation asymmetry:** registration verify replaces the OTP hash with a random value and a past expiry; forgot-password verify writes the same hash/expiry back (effectively not invalidating it).
- **Console logging:** `POST /api/auth/register/password` contains a `PASSWORD DEBUG:` log statement; consider removing in production.
- **Empty placeholder files:** `src/lib/auth.ts`, `src/lib/validations.ts`, `src/lib/constants.ts`, `src/hooks/useCurrentUser.ts`, `src/hooks/usePermissions.ts`, `src/features/studio/studio.permissions.ts`, `src/graphql/mutations/studio/credits.ts`, `src/graphql/mutations/library/{books,messages}.ts`, `src/types/{activity,author,book,credit,review,studio,transaction,user}.ts`, and `src/components/shared/*`.
- **Unused dependencies:** `@apollo/client`, `next-auth`, and `zod` are installed but not used in current runtime code; Supabase and Google OAuth env keys are placeholders.
- **Library route naming:** `/dashboard/library/messages` is the notifications + review-queue center, not a chat thread; `/dashboard/library/activity` is a placeholder.

---

Developed with ❤️ by **Batoal Karam** (Frontend Developer, **Muejam (معجم)**).