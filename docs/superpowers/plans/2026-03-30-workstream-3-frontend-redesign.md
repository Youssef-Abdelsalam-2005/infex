# Workstream 3: Frontend Redesign

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign every page of the Infex frontend with a warm, editorial aesthetic inspired by Mosaic — cream backgrounds, amber accents, sharp corners (4-6px radius), generous whitespace, Satoshi typography. The frontend is for demos, not daily use.

**Architecture:** Retheme globals.css with new color tokens, update all pages and components to use the new design system. Add a new Dashboard page as the landing page. No structural changes to the API or data layer — this is purely visual.

**Tech Stack:** Next.js 14, React, TailwindCSS 4, Satoshi font, Lucide icons

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Rewrite | `app/app/globals.css` | New color tokens, typography, animations |
| Rewrite | `app/app/layout.tsx` | Root layout with new theme |
| Rewrite | `app/components/sidebar.tsx` | Warm-themed navigation |
| Rewrite | `app/app/page.tsx` | New dashboard landing page |
| Rewrite | `app/app/search/page.tsx` | Redesigned search experience |
| Rewrite | `app/app/collections/page.tsx` | Redesigned collections grid |
| Rewrite | `app/app/collections/[id]/page.tsx` | Redesigned collection detail |
| Rewrite | `app/app/documents/page.tsx` | Redesigned documents list |
| Rewrite | `app/app/settings/page.tsx` | Redesigned settings |
| Rewrite | `app/app/docs/page.tsx` | Redesigned API docs |
| Rewrite | `app/app/(auth)/login/page.tsx` | Warm login page |
| Rewrite | `app/app/(auth)/signup/page.tsx` | Warm signup page |
| Rewrite | `app/app/(auth)/layout.tsx` | Auth layout with split panel |
| Rewrite | `app/components/upload-dialog.tsx` | Themed upload dialog |
| Rewrite | `app/components/edit-dialog.tsx` | Themed edit dialog |
| Rewrite | `app/components/delete-dialog.tsx` | Themed delete dialog |
| Rewrite | `app/components/collection-card.tsx` | Themed collection card |
| Rewrite | `app/components/document-row.tsx` | Themed document row |
| Rewrite | `app/components/skeleton.tsx` | Warm-toned loading skeletons |

---

### Task 1: Design System — globals.css

**Files:**
- Rewrite: `app/app/globals.css`

- [ ] **Step 1: Rewrite globals.css with new design tokens**

```css
@import "tailwindcss";
@import "tw-animate-css";

@custom-variant dark (&:is(.dark *));

:root {
  /* Warm editorial palette */
  --color-cream: #FFFBF5;
  --color-sand: #F5EDE3;
  --color-stone: #E8E0D4;
  --color-stone-dark: #D4C9B8;
  --color-charcoal: #1A1A1A;
  --color-gray-cool: #6B7280;
  --color-gray-light: #9CA3AF;
  --color-amber: #D97706;
  --color-amber-deep: #B45309;
  --color-amber-light: #FEF3C7;
  --color-emerald: #059669;
  --color-emerald-light: #D1FAE5;
  --color-blue: #2563EB;
  --color-blue-light: #DBEAFE;
  --color-destructive: #DC2626;
  --color-destructive-light: #FEE2E2;

  /* Semantic tokens */
  --background: var(--color-cream);
  --foreground: var(--color-charcoal);
  --card: var(--color-cream);
  --card-foreground: var(--color-charcoal);
  --primary: var(--color-amber);
  --primary-foreground: #FFFFFF;
  --primary-hover: var(--color-amber-deep);
  --secondary: var(--color-sand);
  --secondary-foreground: var(--color-charcoal);
  --muted: var(--color-sand);
  --muted-foreground: var(--color-gray-cool);
  --border: var(--color-stone);
  --input: #FFFFFF;
  --ring: var(--color-amber);

  /* Sidebar */
  --sidebar-bg: var(--color-sand);
  --sidebar-foreground: var(--color-charcoal);
  --sidebar-active: var(--color-amber);
  --sidebar-hover: var(--color-stone);

  /* Radius — sharp, editorial */
  --radius-sm: 4px;
  --radius: 6px;
  --radius-lg: 6px;

  /* Typography */
  --font-sans: 'Satoshi', system-ui, -apple-system, sans-serif;
  --font-mono: 'Geist Mono', ui-monospace, monospace;
}

* {
  border-color: var(--border);
}

body {
  background: var(--background);
  color: var(--foreground);
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

/* Label style — uppercase, tracked, small */
.label-caps {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 1.5px;
  color: var(--color-gray-light);
  font-weight: 500;
}

/* Subtle hover — background shift only */
.hover-warm {
  transition: background-color 150ms ease;
}
.hover-warm:hover {
  background-color: var(--color-sand);
}

/* Status badges */
.badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 500;
}
.badge-success {
  background: var(--color-emerald-light);
  color: var(--color-emerald);
}
.badge-processing {
  background: var(--color-amber-light);
  color: var(--color-amber);
}
.badge-failed {
  background: var(--color-destructive-light);
  color: var(--color-destructive);
}
.badge-info {
  background: var(--color-blue-light);
  color: var(--color-blue);
}

/* Animations */
@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes fade-in-up {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

.animate-fade-in { animation: fade-in 300ms ease-out; }
.animate-fade-in-up { animation: fade-in-up 300ms ease-out; }
.animate-shimmer {
  background: linear-gradient(90deg, var(--color-sand) 25%, var(--color-stone) 50%, var(--color-sand) 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
}
```

- [ ] **Step 2: Commit**

```bash
git add app/app/globals.css
git commit -m "feat: rewrite design system with warm editorial palette"
```

---

### Task 2: Root Layout

**Files:**
- Rewrite: `app/app/layout.tsx`

- [ ] **Step 1: Update root layout**

```tsx
// app/app/layout.tsx
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Sidebar } from '@/components/sidebar';

const satoshi = localFont({
  src: [
    { path: './fonts/Satoshi-Regular.woff2', weight: '400' },
    { path: './fonts/Satoshi-Medium.woff2', weight: '500' },
    { path: './fonts/Satoshi-Bold.woff2', weight: '700' },
  ],
  variable: '--font-satoshi',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Infex',
  description: 'Intelligent document ingestion for voice AI agents',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${satoshi.variable} font-sans antialiased bg-[var(--background)]`}>
        <Sidebar />
        <main className="ml-[72px] lg:ml-[264px] transition-[margin] duration-200 min-h-screen">
          <div className="max-w-6xl mx-auto px-8 py-10">
            {children}
          </div>
        </main>
      </body>
    </html>
  );
}
```

> **Note:** Verify font file paths match the project. If Satoshi fonts are loaded from fontshare CDN instead of local files, use the existing import method.

- [ ] **Step 2: Commit**

```bash
git add app/app/layout.tsx
git commit -m "feat: update root layout with warm theme"
```

---

### Task 3: Sidebar

**Files:**
- Rewrite: `app/components/sidebar.tsx`

- [ ] **Step 1: Rewrite sidebar with warm palette**

The sidebar should have:
- `var(--color-sand)` background
- Logo/brand at top: "Infex" in bold charcoal
- Nav items: Dashboard, Search, Collections, Documents, API Docs, Settings
- Active state: amber left border + amber text
- Hover: stone background
- User section at bottom with sign out
- Collapsible: 72px (icons) → 264px (icons + labels)
- Icons from Lucide: LayoutDashboard, Search, FolderOpen, FileText, BookOpen, Settings, LogOut

Key styles:
- `border-radius: var(--radius-sm)` on nav items
- No shadows — flat, clean borders
- Transition on width: `duration-200`

```tsx
// Key class patterns for nav items:
// Default: "flex items-center gap-3 px-3 py-2 rounded-[4px] text-[var(--color-gray-cool)] hover:bg-[var(--color-stone)] transition-colors"
// Active: "flex items-center gap-3 px-3 py-2 rounded-[4px] text-[var(--color-amber)] bg-[var(--color-amber-light)] border-l-2 border-[var(--color-amber)]"
```

- [ ] **Step 2: Commit**

```bash
git add app/components/sidebar.tsx
git commit -m "feat: redesign sidebar with warm editorial theme"
```

---

### Task 4: Dashboard Page (New Landing)

**Files:**
- Rewrite: `app/app/page.tsx`

- [ ] **Step 1: Create the dashboard page**

The dashboard replaces the bare landing page. It shows:

1. **Page header**: "Dashboard" title, subtitle "Overview of your knowledge base"
2. **Stats grid** (4 cards in a row):
   - Documents (fetched from API)
   - Chunks indexed
   - Collections
   - System status (call /ready endpoint)
3. **Quick actions row**: "Upload Document" button (amber), "Search" button (secondary)
4. **Recent activity**: Last 5 processed documents with status badges

Each stat card structure:
```tsx
<div className="bg-[var(--card)] border border-[var(--border)] rounded-[6px] p-6">
  <div className="label-caps mb-2">Documents</div>
  <div className="text-3xl font-bold text-[var(--foreground)]">142</div>
  <div className="text-sm text-[var(--color-gray-cool)] mt-1">Across 8 collections</div>
</div>
```

Fetch data from existing API endpoints: `GET /documents`, `GET /collections`, `GET /ready`.

- [ ] **Step 2: Commit**

```bash
git add app/app/page.tsx
git commit -m "feat: add dashboard landing page with stats and quick actions"
```

---

### Task 5: Search Page

**Files:**
- Rewrite: `app/app/search/page.tsx`

- [ ] **Step 1: Redesign the search page**

Structure:
1. **Page header**: "Search" title
2. **Search bar**: Full-width white input with stone border, amber "Search →" button on the right
3. **Filter row**: Collection filter pills in sand/stone colors, top_k selector
4. **Results area**:
   - Latency badge (amber-light background): "142ms"
   - Result count: "8 results"
   - Result cards, each with:
     - Source document name + page number in label-caps
     - Content snippet (14px, charcoal)
     - Relevance score as subtle percentage
     - Content type badge (text/table/image_description)
     - Stone border, 6px radius, cream background

Key styles:
```tsx
// Search input
"w-full bg-white border border-[var(--border)] rounded-[4px] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-amber)]/30 focus:border-[var(--color-amber)]"

// Search button
"bg-[var(--color-amber)] text-white px-6 py-3 rounded-[4px] font-semibold text-sm hover:bg-[var(--color-amber-deep)] transition-colors"

// Result card
"bg-[var(--card)] border border-[var(--border)] rounded-[6px] p-6 animate-fade-in-up"
```

- [ ] **Step 2: Commit**

```bash
git add app/app/search/page.tsx
git commit -m "feat: redesign search page with warm editorial theme"
```

---

### Task 6: Collections Page

**Files:**
- Rewrite: `app/app/collections/page.tsx`
- Rewrite: `app/components/collection-card.tsx`

- [ ] **Step 1: Redesign collections page**

Structure:
1. **Page header**: "Collections" title + "Create Collection" amber button
2. **Card grid**: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3` gap-6

- [ ] **Step 2: Redesign collection card**

```tsx
// Collection card structure:
<div className="bg-[var(--card)] border border-[var(--border)] rounded-[6px] p-6 hover-warm cursor-pointer">
  <div className="label-caps mb-3">Collection</div>
  <h3 className="text-lg font-semibold text-[var(--foreground)] mb-1">{name}</h3>
  <p className="text-sm text-[var(--color-gray-cool)] mb-4 line-clamp-2">{description}</p>
  <div className="flex items-center justify-between">
    <span className="text-xs text-[var(--color-gray-light)]">{docCount} documents · {chunkCount} chunks</span>
    <span className="badge badge-success">Ready</span>
  </div>
</div>
```

- [ ] **Step 3: Commit**

```bash
git add app/app/collections/page.tsx app/components/collection-card.tsx
git commit -m "feat: redesign collections page and cards"
```

---

### Task 7: Collection Detail Page

**Files:**
- Rewrite: `app/app/collections/[id]/page.tsx`

- [ ] **Step 1: Redesign collection detail**

Structure:
1. **Header**: Collection name (h1), description, stats (doc count, chunk count)
2. **Actions**: "Upload Document" amber button, "Edit" secondary button
3. **Documents table**: Rows with name, status badge, pages, chunks, uploaded date
4. **Empty state**: Centered message with upload CTA when no documents

Use the same card/table patterns from the design system.

- [ ] **Step 2: Commit**

```bash
git add app/app/collections/\[id\]/page.tsx
git commit -m "feat: redesign collection detail page"
```

---

### Task 8: Documents Page

**Files:**
- Rewrite: `app/app/documents/page.tsx`
- Rewrite: `app/components/document-row.tsx`

- [ ] **Step 1: Redesign documents page**

Structure:
1. **Page header**: "Documents" title, subtitle with total count
2. **Table**: Rows with columns — name, collection, status, pages, chunks, date
3. **Status badges**: Using the global badge classes (badge-success, badge-processing, badge-failed)

- [ ] **Step 2: Redesign document row**

```tsx
// Document row:
<tr className="border-b border-[var(--border)] hover-warm">
  <td className="py-4 px-4 text-sm font-medium text-[var(--foreground)]">{name}</td>
  <td className="py-4 px-4 text-sm text-[var(--color-gray-cool)]">{collection}</td>
  <td className="py-4 px-4"><span className="badge badge-success">Completed</span></td>
  <td className="py-4 px-4 text-sm text-[var(--color-gray-cool)]">{pages}</td>
  <td className="py-4 px-4 text-sm text-[var(--color-gray-cool)]">{chunks}</td>
  <td className="py-4 px-4 text-sm text-[var(--color-gray-light)]">{date}</td>
</tr>
```

- [ ] **Step 3: Commit**

```bash
git add app/app/documents/page.tsx app/components/document-row.tsx
git commit -m "feat: redesign documents page and row component"
```

---

### Task 9: Settings Page

**Files:**
- Rewrite: `app/app/settings/page.tsx`

- [ ] **Step 1: Redesign settings page**

Structure:
1. **Page header**: "Settings" title
2. **API Keys section**: label-caps header, list of keys with:
   - Key prefix display (`infex_xxxx...`)
   - Created date
   - Copy/delete actions
3. **Create key button**: amber CTA
4. **Card wrapper**: cream background, stone border, 6px radius

- [ ] **Step 2: Commit**

```bash
git add app/app/settings/page.tsx
git commit -m "feat: redesign settings page"
```

---

### Task 10: API Docs Page

**Files:**
- Rewrite: `app/app/docs/page.tsx`

- [ ] **Step 1: Redesign API docs page**

Structure:
1. **Page header**: "API Documentation" title
2. **Endpoint cards**: Each endpoint in a card with:
   - Method badge (GET=blue, POST=amber) — 4px radius
   - Path in monospace
   - Description
   - Expandable section with cURL example in a code block
3. **Code blocks**: charcoal background, cream text, Geist Mono font, 4px radius

Key styles:
```tsx
// Method badge
"inline-flex items-center px-2 py-1 rounded-[4px] text-xs font-mono font-bold"
// GET: "bg-[var(--color-blue-light)] text-[var(--color-blue)]"
// POST: "bg-[var(--color-amber-light)] text-[var(--color-amber)]"

// Code block
"bg-[var(--color-charcoal)] text-[var(--color-cream)] p-4 rounded-[4px] font-mono text-sm overflow-x-auto"
```

- [ ] **Step 2: Commit**

```bash
git add app/app/docs/page.tsx
git commit -m "feat: redesign API docs page"
```

---

### Task 11: Auth Pages (Login & Signup)

**Files:**
- Rewrite: `app/app/(auth)/layout.tsx`
- Rewrite: `app/app/(auth)/login/page.tsx`
- Rewrite: `app/app/(auth)/signup/page.tsx`

- [ ] **Step 1: Redesign auth layout with split panel**

```tsx
// app/app/(auth)/layout.tsx
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex">
      {/* Left panel — warm gradient with branding */}
      <div className="hidden lg:flex lg:w-[40%] bg-gradient-to-b from-[var(--color-charcoal)] to-[#2D2A26] p-12 flex-col justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-cream)]">Infex</h1>
          <p className="text-sm text-[var(--color-stone)] mt-1">EST. 2026</p>
        </div>
        <div>
          <h2 className="text-3xl font-bold text-[var(--color-cream)] leading-tight mb-4">
            Intelligent document<br />ingestion for voice<br />AI agents.
          </h2>
          <p className="text-[var(--color-stone)] text-sm leading-relaxed max-w-sm">
            Upload any document. Our pipeline handles parsing, chunking, and embedding —
            so your agents can search with semantic understanding.
          </p>
        </div>
        <div className="text-xs text-[var(--color-gray-cool)]">
          infex.ai · EST. 2026
        </div>
      </div>
      {/* Right panel — form */}
      <div className="flex-1 flex items-center justify-center bg-[var(--background)] p-8">
        <div className="w-full max-w-md">
          {children}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Redesign login page**

```tsx
// Key form styles:
// Input: "w-full bg-white border border-[var(--border)] rounded-[4px] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-amber)]/30 focus:border-[var(--color-amber)]"
// Submit button: "w-full bg-[var(--color-amber)] text-white py-3 rounded-[4px] font-semibold text-sm hover:bg-[var(--color-amber-deep)] transition-colors"
// Link: "text-[var(--color-amber)] hover:text-[var(--color-amber-deep)]"
```

- [ ] **Step 3: Redesign signup page**

Same form structure as login with additional fields (name, confirm password). Password validation indicators using stone/emerald colors.

- [ ] **Step 4: Commit**

```bash
git add app/app/\(auth\)/
git commit -m "feat: redesign auth pages with split panel layout"
```

---

### Task 12: Dialogs (Upload, Edit, Delete)

**Files:**
- Rewrite: `app/components/upload-dialog.tsx`
- Rewrite: `app/components/edit-dialog.tsx`
- Rewrite: `app/components/delete-dialog.tsx`

- [ ] **Step 1: Update dialog styles**

All dialogs share this pattern:

```tsx
// Overlay
"fixed inset-0 bg-black/40 backdrop-blur-sm z-50 animate-fade-in"

// Dialog container
"fixed inset-0 flex items-center justify-center z-50 p-4"

// Dialog card
"bg-[var(--card)] border border-[var(--border)] rounded-[6px] p-6 w-full max-w-md shadow-sm animate-fade-in-up"

// Dialog title
"text-lg font-semibold text-[var(--foreground)] mb-4"

// Cancel button
"px-4 py-2 rounded-[4px] border border-[var(--border)] text-sm font-medium text-[var(--color-gray-cool)] hover:bg-[var(--color-sand)] transition-colors"

// Primary button (upload/save)
"px-4 py-2 rounded-[4px] bg-[var(--color-amber)] text-white text-sm font-medium hover:bg-[var(--color-amber-deep)] transition-colors"

// Destructive button (delete)
"px-4 py-2 rounded-[4px] bg-[var(--color-destructive)] text-white text-sm font-medium hover:bg-red-700 transition-colors"
```

Upload dialog: drag-and-drop zone with dashed stone border, sand background on hover.
Edit dialog: form inputs matching the design system.
Delete dialog: warning with destructive red button.

- [ ] **Step 2: Commit**

```bash
git add app/components/upload-dialog.tsx app/components/edit-dialog.tsx app/components/delete-dialog.tsx
git commit -m "feat: redesign all dialogs with warm editorial theme"
```

---

### Task 13: Loading Skeletons

**Files:**
- Rewrite: `app/components/skeleton.tsx`

- [ ] **Step 1: Update skeleton with warm shimmer**

```tsx
// Base skeleton
function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-shimmer rounded-[4px] ${className}`} />;
}

// Card skeleton
function CardSkeleton() {
  return (
    <div className="bg-[var(--card)] border border-[var(--border)] rounded-[6px] p-6">
      <Skeleton className="h-3 w-20 mb-4" />
      <Skeleton className="h-5 w-48 mb-2" />
      <Skeleton className="h-4 w-64 mb-4" />
      <div className="flex justify-between">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-5 w-16 rounded-[4px]" />
      </div>
    </div>
  );
}

// Table skeleton
function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-4 py-4 border-b border-[var(--border)]">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-5 w-20 rounded-[4px]" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add app/components/skeleton.tsx
git commit -m "feat: update loading skeletons with warm shimmer"
```

---

### Task 14: Visual QA Pass

**Files:**
- All pages

- [ ] **Step 1: Run the app locally and verify every page**

```bash
cd /home/yxa/Work/uni/infex/app
bun dev
```

Open http://localhost:3000 and check:
- [ ] Login page — split panel, warm gradient, form styling
- [ ] Signup page — same layout, password validation
- [ ] Dashboard — stats cards, quick actions, recent activity
- [ ] Search — search bar, filter pills, result cards
- [ ] Collections — card grid, create button, hover states
- [ ] Collection detail — header, document list, upload
- [ ] Documents — table with status badges
- [ ] Settings — API key list, create dialog
- [ ] API Docs — endpoint cards, code blocks
- [ ] Sidebar — warm colors, active state, collapse
- [ ] All dialogs — upload, edit, delete styling
- [ ] Loading states — warm shimmer skeletons

Check for:
- Consistent border radius (4px small, 6px containers)
- No bubbly corners anywhere
- Amber accent used only for primary actions
- Generous whitespace
- Stone borders (no shadows)
- label-caps style on section headers

- [ ] **Step 2: Fix any inconsistencies found**

- [ ] **Step 3: Commit**

```bash
git add app/
git commit -m "fix: visual QA — consistency fixes across all pages"
```
