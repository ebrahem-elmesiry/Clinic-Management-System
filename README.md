# HealthCare Clinic Management System

A role-based clinic management frontend built with **Next.js 16**, **React 19**, **TypeScript**, and **Tailwind CSS v4**. The interface covers the day-to-day workflows of three roles — **admin**, **doctor**, and **patient** — including dashboards, appointment scheduling, patient records, visit notes, prescriptions, user management, clinic settings, global search, dark mode, and validation-driven forms.

The UI is based on the [Clinic Management System UI community design](https://www.figma.com/design/9674O8SEbVZBz3RdFFFu6S/Clinic-Management-System-UI--Community-).

> **Implementation status:** this repository currently contains a complete, interactive **frontend prototype**. Its screens, forms, charts, searches, and CRUD interactions work against local/mock data held in React state and constants. Supabase client helpers and a security design document are present, but no backend queries, API routes, or authentication server are wired up yet. See [Current implementation status](#current-implementation-status).

---

## Table of contents

- [Features](#features)
  - [Authentication and role selection](#authentication-and-role-selection)
  - [Shared application shell](#shared-application-shell)
  - [Global search](#global-search)
  - [Admin features](#admin-features)
  - [Doctor features](#doctor-features)
  - [Patient features](#patient-features)
  - [Shared settings](#shared-settings)
- [Routes](#routes)
- [Technology stack](#technology-stack)
- [Project structure](#project-structure)
- [Architecture and data flow](#architecture-and-data-flow)
- [Validation](#validation)
- [Design system and theming](#design-system-and-theming)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Environment variables](#environment-variables)
- [Conventions](#conventions)
- [Current implementation status](#current-implementation-status)
- [Documentation and attributions](#documentation-and-attributions)

---

## Features

### Authentication and role selection

Implemented in `src/shared/components/auth/` and `src/providers/AuthProvider.tsx`:

- Split-screen login/register page with a branded illustration panel and an auth form panel.
- **Login as** selector supporting all three roles: Doctor, Admin, and Patient.
- Login tab with email, password, "Remember me", and "Forgot password?" UI.
- Register tab with full name, email, and password; Zod validation (name ≥ 2 characters, valid email, password ≥ 6 characters).
- Role-based redirect after login/registration:
  - Doctor → `/doctor/dashboard`
  - Admin → `/admin/dashboard`
  - Patient → `/patient/dashboard`
- Logout from the sidebar returns to `/login`.
- Role-aware 404 page in `src/app/not-found.tsx` that links back to the role dashboard or the login page, plus a browser back action.

The current auth is a **UI-level mock**: the role is held in React context and no credentials are checked against a server.

### Shared application shell

Implemented in `src/app/layout.tsx`, `src/app/providers/Providers.tsx`, and `src/shared/components/`:

- Responsive shell: fixed desktop sidebar (`md` and up) and a mobile sidebar that opens as a left sheet.
- Sticky navbar with mobile menu trigger, global search, dark-mode toggle, profile menu, and a loading skeleton.
- Sidebar navigation generated from `menuItems[role]` in `src/shared/constants/constants.ts`, with active-link highlighting and role-specific destinations.
- Skip-to-main-content accessibility link, `aria-label`s and screen-reader-only titles for key controls, focus styles, and Radix-driven focus management for dialogs, sheets, tabs, selects, and popovers.
- Global toast notifications via `sonner` (`richColors`, top-right) used across 16+ flows for success/error feedback.
- `next-themes` light/dark/system theming with class-based dark mode.

### Global search

Implemented in `src/shared/components/Navbar/NavbarSearch/` and `src/shared/hooks/NavbarSearchHook.ts`:

- Role-aware search placeholders and result scopes:
  - Admin: patients, doctors, and appointments.
  - Doctor: patients and appointments.
  - Patient: appointments only.
- Patients match by name; doctors by name/specialty; appointments by specialty, doctor, or patient name.
- Simulated asynchronous search with a 1-second delay and grouped, role-specific result views.
- Search is also embedded in the sidebar.

### Admin features

**Admin dashboard** (`/admin/dashboard`, `src/role/admin/components/dashboard/`):

- Stat cards: Total Patients, Today's Appointments, Monthly Revenue, and Active Doctors with trend/context text.
- Revenue line chart, appointments bar chart, and departments pie chart (`recharts`).
- Recent bookings table and quick-action links.

**Appointments** (`/admin/appointments`):

- Shared appointment page with month navigation (`?month=YYYY-MM`), previous/next/today controls, search, status filter, and a doctor filter visible only to admins.
- Table of patients, times, doctors, reasons, and statuses; role-gated actions to view details, start a visit, or cancel an appointment.

**Patient records** (`/admin/patients`):

- Searchable patient list; selection driven by `?patientID=`.
- Tabs (`?tab=`) for Visit History, Vitals, and Prescriptions.
- Add Patient modal, View Details modal with print support, and loading skeletons.

**User management** (`/admin/user-management`, `src/role/admin/components/UserManagement/`):

- Role summary cards, text search, and filter by role via `?search=all|doctor|admin|patient`.
- Users table with name/email or phone, role badge, specialty, join date, edit, and delete actions.
- Two-step Add/Edit User modal: role selection (doctor/admin/patient) followed by role-specific fields.
- Confirmation dialog for deletion; all changes are local state.

**Clinic settings** (`/admin/settings`):

- Clinic Information: name, phone, opening/closing time, description, working-day toggles, appointment duration, and buffer time; validated and saved to `AppointmentContext` with a success toast.
- Doctor Fees: table of specialty/doctor/fee with add, inline edit, cancel, and delete, including fee validation.
- Shares profile, notifications, security, and preferences tabs with the other roles.

### Doctor features

**Doctor dashboard** (`/doctor/dashboard`, `src/role/doctor/components/dashboard/`):

- Time-based greeting and stat cards for today's appointments, total patients, pending reviews, and completed visits.
- Today's appointment cards that open a details modal.

**Appointments** (`/doctor/appointments`):

- Patient search and status filter; doctor filter hidden.
- Table actions to view details or start a visit for eligible appointments (cancelled/completed ones are excluded).

**Patient records** (`/doctor/patient-records`):

- Patient list with debounced search (1 second) and patient selection from the URL.
- Visit History, Vitals, and Prescriptions tabs with view/print, add/edit vitals, add/edit/delete prescriptions, and skeleton loaders.
- Doctor-only editing controls are gated by the auth role.

**Visit notes** (`/doctor/visit-notes`, `src/role/doctor/components/VisitNote/`):

- Patient information and visit status panels.
- Visit cancellation flow with reasons ("Patient did not attend", "Doctor unavailable").
- Diagnosis textarea, doctor notes, and medication rows with dosage, frequency, and duration.
- Follow-up question with yes/no controls and a reusable appointment modal in follow-up mode.
- Complete Visit and Export PDF actions (currently toast-only), plus a visit-notes skeleton.

**Doctor settings** (`/doctor/settings`): role-specific profile (email and specialty read-only), notifications, security, and preferences.

### Patient features

**Patient dashboard** (`/patient/dashboard`, `src/role/patient/components/dashboard/`):

- Patient information panel with age and blood group.
- Upcoming appointments with count badge and appointment cards.

**Appointments** (`/patient/appointments`):

- Shared appointment page with search and status filter.
- Patient-only **New Appointment** button (`?appointment=create`) opening a booking modal with:
  - Calendar that disables non-working days from clinic settings.
  - ReUI time picker (disabled until a date is chosen).
  - Specialty selection, appointment type, notes, and displayed price.
  - Busy-schedule conflict checks using specialty, appointment duration, and buffer time.
  - Creation of a `pending` appointment in `AppointmentContext`.

**Medical records** (`/patient/medical-records`):

- Fixed patient profile with Visit History, Vitals, and Prescriptions tabs.
- View Details modal and browser print action.

**Patient settings** (`/patient/settings`): profile fields (name, phone, birth date, blood group, gender, address, computed age), avatar upload UI, notifications, security, and preferences.

### Shared settings

Implemented in `src/shared/components/settings/` and role hooks:

- **Profile**: avatar upload UI and role-aware fields with Zod validation; age computed from birth date.
- **Security**: current/new/confirm password with show/hide toggles and password-strength rules (≥ 8 chars, uppercase, number, special character).
- **Notifications**: appointment alerts for every role and new-patient-registration alerts for admin; toggles use local state.
- **Preferences**: Light/Dark/System appearance buttons (`next-themes`), language select UI, and a Danger Zone with delete-account UI.
- Admin-only clinic information and doctor-fees panels are hidden from other roles.

---

## Routes

| Route | Role | Purpose |
| --- | --- | --- |
| `/login` | all | Login/register UI with role selection |
| `/admin/dashboard` | Admin | Statistics, charts, recent bookings, quick actions |
| `/admin/appointments` | Admin | All appointments with doctor filter |
| `/admin/patients` | Admin | Patient search, records tabs, add-patient modal |
| `/admin/user-management` | Admin | User CRUD and role filters |
| `/admin/settings` | Admin | Shared settings + clinic info + doctor fees |
| `/doctor/dashboard` | Doctor | Daily overview and today's appointments |
| `/doctor/appointments` | Doctor | Appointment list, details, start visit |
| `/doctor/patient-records` | Doctor | Patient search, vitals, prescriptions, visit history |
| `/doctor/visit-notes` | Doctor | Diagnosis, medications, notes, follow-up, visit completion |
| `/doctor/settings` | Doctor | Profile, notifications, security, preferences |
| `/patient/dashboard` | Patient | Patient info and upcoming appointments |
| `/patient/appointments` | Patient | Appointment list and new-appointment booking |
| `/patient/medical-records` | Patient | Personal visit history, vitals, prescriptions |
| `/patient/settings` | Patient | Profile, notifications, security, preferences |
| `/design-system-dark`, `/design-system-visual` | docs | Route handlers serving standalone design-system HTML previews |
| any unknown path | all | Role-aware 404 page |

---

## Technology stack

### Programming language and core framework

| Technology | Version | Use |
| --- | --- | --- |
| **TypeScript** | 7.0.2 | Strictly typed application code (`strict: true`, ES2022, bundler resolution) |
| **React** | 19.2.8 | UI components, hooks, contexts |
| **Next.js** | 16.3.0 | App Router, React Server Components, routing, metadata, route handlers |
| **Node.js** | — | Runtime for Next.js and npm scripts |

### Styling and UI

| Technology | Version | Use |
| --- | --- | --- |
| Tailwind CSS | 4.3.3 | Utility-first styling with CSS-first config in `src/app/globals.css` |
| `@tailwindcss/postcss` | 4.3.3 | PostCSS integration for Tailwind v4 |
| `tw-animate-css` | 1.3.8 | CSS animation utilities |
| shadcn/ui-style primitives | — | Local components in `src/shared/components/ui/` (new-york style, neutral base) |
| Radix UI | 1.1.2–1.6.7 | Accessible dialogs, alerts, labels, selects, slots, tabs, popovers |
| `class-variance-authority` | 0.7.1 | Component variant APIs (buttons, badges, input groups) |
| `clsx` + `tailwind-merge` | 2.1.1 / 3.2.0 | `cn()` class composition helper |

### State, data, forms, and feedback

| Technology | Version | Use |
| --- | --- | --- |
| React Context | built in | `AuthProvider` and `AppointmentProvider` |
| URL search params | built in | `tab`, `month`, `search`, `status`, `doctor`, `patientID`, `appointment`, `prescription`, `prescriptionId` |
| Zod | 4.4.3 | Auth, profile, password, patient, clinic, fee, vitals, and prescription validation |
| `date-fns` | 4.4.0 | Month navigation, ages, and appointment date math |
| `react-day-picker` | 10.0.1 | Calendar UI in booking modal and date pickers |
| `recharts` | 3.10.1 | Dashboard line, bar, and pie charts |
| `sonner` | 2.0.7 | Toast notifications |
| `next-themes` | 0.4.6 | Light/dark/system theme |
| `lucide-react` | 1.30.0 | Icon system |

### Backend scaffold (present but not connected)

| Technology | Version | Use |
| --- | --- | --- |
| Supabase JS | 2.112.3 | Installed for backend/database/auth integration |
| `@supabase/ssr` | 0.12.4 | Browser/server cookie-based Supabase client helpers in `utils/supabase/` |

### Tooling

| Tool | Version | Use |
| --- | --- | --- |
| TypeScript compiler | 7.0.2 | `npm run typecheck` |
| PostCSS | — | Configured via `postcss.config.mjs` |
| ESLint | — | Not configured in this repository |
| webpack | — | Development server via `next dev --webpack` |

---

## Project structure

```text
.
├── src/
│   ├── app/
│   │   ├── (shell)/                 # Role-based App Router pages
│   │   │   ├── admin/               # dashboard, appointments, patients,
│   │   │   │                        # user-management, settings
│   │   │   ├── doctor/              # dashboard, appointments, patient-records,
│   │   │   │                        # visit-notes, settings
│   │   │   └── patient/             # dashboard, appointments, medical-records,
│   │   │                            # settings
│   │   ├── login/                   # Authentication UI
│   │   ├── providers/Providers.tsx  # Theme, toaster, navbar, sidebar, main
│   │   ├── design-system-*/route.ts # Static design preview route handlers
│   │   ├── globals.css              # Tailwind v4 imports, design tokens, themes
│   │   ├── layout.tsx               # Root layout and global providers
│   │   ├── not-found.tsx            # Role-aware 404 page
│   │   └── SECURITY_IMPLEMENTATION.md
│   ├── role/
│   │   ├── admin/                   # Dashboard charts, user management, settings,
│   │   │                            # hooks, modals, constants, types, validations
│   │   ├── doctor/                  # Visit-note workflow, dashboard, modals,
│   │   │                            # hooks, constants, types, validations
│   │   └── patient/                 # Dashboard, booking modal, types, validations
│   ├── shared/
│   │   ├── components/              # Appointments, patient records, settings,
│   │   │   │                        # navbar, sidebar, tables, auth UI, shared UI
│   │   │   └── ui/                  # shadcn-style primitives
│   │   ├── context/                 # AppointmentContext
│   │   ├── hooks/                   # Filtering, search, navigation, prescriptions
│   │   ├── constants/               # Menu items, mock appointments, records, search
│   │   ├── types/                   # Shared TypeScript declarations
│   │   └── validations/             # Shared Zod schemas
│   ├── providers/                   # AuthProvider and ThemeProvider
│   ├── utils/                       # Small helpers (e.g. formatLastVisit)
│   └── lib/utils.ts                 # cn() helper
├── utils/supabase/                  # Browser/server/middleware Supabase helpers
├── DESIGN_SYSTEM*.html              # Static design-system references
├── DESIGN_SYSTEM.md
├── ATTRIBUTIONS.md
├── components.json                  # shadcn configuration
├── next.config.ts
├── postcss.config.mjs
├── tsconfig.json
└── package.json
```

---

## Architecture and data flow

- **Routing:** Next.js App Router. The `(shell)` route group holds all role pages but does not have its own layout; the global shell comes from `src/app/layout.tsx` and `src/app/providers/Providers.tsx`.
- **Authentication state:** `AuthProvider` exposes `role`, `isLoggedIn`, `login(role)`, `logout()`, and a hardcoded `profile`. Role defaults to `"doctor"`.
- **Appointment state:** `AppointmentContext` exposes `appointmentsDB`, `clinicInfo`, and `doctorFees` plus setters. Clinic information and doctor fees come from `src/role/admin/constants/clinicInfo.ts`.
- **URL state:** filters, selected tabs, selected patients, and modal visibility are stored in query parameters so views can be linked/shared; hooks use `router.replace(..., { scroll: false })` or `window.history.replaceState`.
- **Mock data:** appointments exist for Oct–Dec 2026 in `src/shared/constants/appointments.ts`; patient records, search results, users, dashboards, and doctor/patient profiles use static constants.
- **No persistence:** create/update/delete operations modify React state only and show a toast; refreshing the page resets changes.
- **No API layer:** there are no `src/app/api` routes or server actions.

---

## Validation

Zod schemas live close to their features:

- `src/shared/validations/validations.ts` — role-specific profile schemas, patient phone/blood group/birth date fields.
- `src/shared/validations/password-validations.ts` — password strength and confirm-password matching.
- `src/shared/components/auth/validation/validation.ts` — login and registration schemas (login validation is currently commented out in the hook).
- `src/role/admin/validations/settings/validation.ts` — patient, admin user, clinic info, and fee-related schemas.
- `src/role/doctor/validations/validation.ts` — vitals and prescription rules.
- `src/role/patient/validations/validation.ts` — appointment and patient form rules.

---

## Design system and theming

- Design tokens (background, foreground, cards, primary, secondary, muted, accent, destructive, borders, charts, sidebar colors, radius) are CSS variables in `src/app/globals.css`, with light values in `:root` and dark overrides in `.dark`.
- `@theme inline` maps the tokens to Tailwind utilities such as `bg-background`, `text-foreground`, and `border-border`.
- `next-themes` applies the theme class; the navbar toggle and Preferences → Appearance control light/dark/system modes.
- UI primitives live in `src/shared/components/ui/` and include button, input, label, select, dialog, alert dialog, sheet, tabs, calendar, card, popover, skeleton, textarea, input group, and sonner wrappers. `src/components/reui/time-picker.tsx` provides the custom time picker.
- `DESIGN_SYSTEM.md` and the `DESIGN_SYSTEM_*.html` files are standalone reference material (pages, components, colors, typography, spacing, dark mode). `/design-system-dark` and `/design-system-visual` serve two of those HTML files.
- Accessibility: Radix focus management, `sr-only` labels/titles, skip link, focus-visible styles, `aria-invalid` styles, and labels tied to inputs.

---

## Getting started

### Prerequisites

- Node.js compatible with Next.js 16 and npm.
- npm.

### Install and run

```bash
npm install
```

Create a `.env.local` file in the project root if you plan to connect Supabase:

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

Then start the development server:

```bash
npm run dev
```

Open <http://localhost:3000>. Because the mock auth role defaults to `doctor`, visiting the root/login flow enters the doctor dashboard; use **Logout** on `/login` or select a role on the auth screen to explore other dashboards.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server with webpack |
| `npm run build` | Create an optimized production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` | Run TypeScript with `tsc --noEmit` |

No lint script or ESLint configuration exists yet.

---

## Environment variables

| Variable | Used by | Required now? |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `utils/supabase/{client,server,middleware}.ts` | Only for Supabase integration (currently unwired) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Same helpers | Only for Supabase integration (currently unwired) |

`src/app/SECURITY_IMPLEMENTATION.md` also documents a planned `JWT_SECRET` for a future token-based backend; that variable is not read by current code.

---

## Conventions

- TypeScript path alias `@/*` maps to `./src/*` (`tsconfig.json`).
- Components are grouped by role (`src/role/*`), shared feature code (`src/shared/*`), and UI primitives (`src/shared/components/ui`).
- `components.json` configures shadcn-style generation with the `new-york` style, `neutral` base color, Lucide icons, and `@/shared/components/ui` as the UI alias.
- Feature state is typically a combination of React state, the two contexts, and URL search params.
- Styling uses Tailwind utilities plus CSS variables; avoid hard-coded colors for theme-sensitive surfaces.

---

## Current implementation status

This is a frontend prototype. The following areas are **ui-only or planned**, not production backends:

- Supabase helpers, environment variables, and `@supabase/ssr` are scaffolded but no source file calls them; there is no root middleware or database schema/migration.
- Login/register validate input and switch roles locally; no credentials are checked and no session/token is stored.
- Patient data filtering, JWT authorization, Prisma examples, and row-level security policies in `src/app/SECURITY_IMPLEMENTATION.md` are documentation/design guidance, not implemented code.
- User/patient creation, editing, deletion, clinic settings, fees, prescriptions, vitals, visit completion, and PDF export update local state or show toasts only.
- Billing and reports appear in the design-system mockups but have no application routes.
- The admin sidebar includes an `/admin/design-system` link for which no page exists; `/design-system-dark` and `/design-system-visual` are the working preview routes.
- The navbar notification menu exists but is commented out; Terms/Privacy, Remember me, Forgot password, language select, and delete-account controls are inert UI.

---

## Documentation and attributions

- `DESIGN_SYSTEM.md` and `DESIGN_SYSTEM_*.html` — visual reference (note: `DESIGN_SYSTEM.md` describes an older Vite setup and is partially stale).
- `src/app/SECURITY_IMPLEMENTATION.md` — planned server-side authentication/authorization and Supabase RLS strategy.
- `ATTRIBUTIONS.md` and `src/app/Attributions.md` — shadcn/ui (MIT) and Unsplash image attributions.
- Original design: [Clinic Management System UI (Community) on Figma](https://www.figma.com/design/9674O8SEbVZBz3RdFFFu6S/Clinic-Management-System-UI--Community-).
