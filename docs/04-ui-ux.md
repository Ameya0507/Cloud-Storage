# 04 — UI/UX specification

## Design direction

A calm, functional file manager, inspired by Finder and iCloud Drive rather than a generic admin dashboard. Make the files the visual focal point. No decorative gradients, oversized hero sections, gratuitous glass effects, gamification, or permanent floating widgets. Use a restrained blue accent, neutral surfaces, consistent spacing, crisp type and subtle motion. Default follows OS appearance; Light/Dark/System available.

| Token | Light | Dark |
|---|---|---|
| Canvas | #F6F7F9 | #101216 |
| Surface | #FFFFFF | #191C22 |
| Secondary surface | #F0F2F5 | #242831 |
| Text | #17202B | #F1F3F5 |
| Muted | #596575 | #AAB3C0 |
| Border | #DDE2E8 | #353B45 |
| Accent | #245DD7 | #87ACFF |
| Danger | #B42318 | #FF9B91 |

Validate actual contrast for all text and controls; use white text on dark-blue light-theme primary button and dark text on light-blue dark-theme button. System font stack or self-hosted Inter. Body 14–15 px desktop, 16 px mobile; section headings 20–24 px; use tabular digits for size and progress. Spacing scale 4/8/12/16/24/32; radii 8/12/16; icon sizes 18/20/24; 1 px borders. Minimum 44 px mobile targets, visible focus rings, motion 120–180 ms; honor reduced motion. Use color + icon/text to communicate errors.

## Desktop layout (>=1024 px)

```
┌────────────────────────────────────────────────────────────────────────┐
│ Aether Drive              Search files…  [Ctrl K]       [+ Upload]  ◉ │
├───────────────┬────────────────────────────────────────────────────────┤
│ My Drive      │ My Drive / University                                  │
│ Recent        │ University             [New folder] [Sort] [List|Grid] │
│ Favorites     │                                                        │
│ Shared links  │ □ Name                  Modified       Size       ...  │
│ Trash         │ □ 📁 Computer Networks   Today            —        ...  │
│               │ □ 📄 Lecture notes.pdf    Yesterday      4 MB      ...  │
│ Collections   │ □ 📄 Assignment.pdf       2 Dec           1 MB      ...  │
│               │                                                        │
│ Storage       │                                                        │
│ 2.3 / 3.5 GB  │                           [Transfer queue when active] │
│ ━━━━━━━░░░    │                                                        │
│ Settings      │                                                        │
└───────────────┴────────────────────────────────────────────────────────┘
```

Sidebar 232 px, collapsible to icon rail; top bar 60 px; content padding 24 px. Table row 48 px, columns Name/Modified/Size/actions; optional type; sticky header. Main content width flexible; optional right-side details panel 320 px opens on explicit Info. Breadcrumb collapse intermediate items on narrow width. Desktop click selects, double-click opens, Enter opens, Ctrl/Cmd+A selects visible items, Shift range-select, Escape clears, F2 rename, Delete opens trash confirmation/undo. Keyboard shortcuts ignored in text inputs. Add shortcut help dialog. Context menus accessible by keyboard and explicit overflow buttons; never depend on right click.

## Mobile layout (360–767 px)

```
┌─────────────────────────────┐
│ University       🔍      ⋯  │
│ My Drive / University       │
│ [List ▾] [Select]           │
│ 📁  Computer Networks    ⋯  │
│ 📄  Lecture notes.pdf    ⋯  │
│     4 MB · Yesterday        │
│                             │
│                   [+]       │
│ Files  Recent  Star  More   │
└─────────────────────────────┘
```

Use bottom nav Files/Recent/Favorites/More with labels; More includes Shared, Trash, Storage, Settings. Floating plus opens action sheet Upload files/New folder, not a hidden gesture. Long press may select but provide explicit Select control. Details/actions in bottom sheet, preview full screen, safe-area padding. Tablet 768–1023 px uses collapsible sidebar. No horizontal scrolling for primary list.

## Screen specifications

| Screen | Contents and behavior |
|---|---|
| Sign in | Small centered panel, email/password, visibility toggle, generic failure, accessible label, no signup. Password manager compatible. |
| My Drive | Breadcrumb, file list/grid, drop zone only on drag, sorting, selected-count action bar, upload + new folder; root empty state with one primary CTA. |
| Recent | Opened/uploaded items grouped by Today/This week/Older, no duplicate entries; show parent path. |
| Favorites | Same list component, remove star without deleting file; empty message. |
| Search | Global search overlay or dedicated route; debounce 250 ms, filters type/date, keyboard selection; deep-link query, clear button, no-result suggestion. |
| Preview | Dark-neutral or theme canvas, filename, close/download, PDF page/zoom, image fit/zoom, safe text with limit, audio/video native controls. On unsupported format show details/download. |
| Details | Name, type, exact size, timestamps, parent, tags, version/checksum if known; accessible close. |
| Shared links | Active/expired/revoked, file, expiry, copy when token still available in current session or regenerate, revoke confirmation. Never persist raw token to recover it. |
| Public share | Minimal branding, file info, optional password, download; separate expired/revoked generic screen; no owner drive metadata. |
| Trash | Original location, date deleted, purge deadline, Restore, Delete forever with confirmation; clear distinction from normal deletion. |
| Storage | Used versus application quota; segmented active/trash/versions/pending; estimated provider use label; quota headroom, download export, link to Azure billing. |
| Settings | Theme, default list/grid, retention, session management, account password, backups/diagnostics; no raw secret fields. |
| Study library (P2) | Filter PDF/course/year, cover placeholders, recently read and progress, open in PDF preview or download. |

## Key interaction patterns

- Upload queue: bottom-right desktop / bottom sheet mobile, persists across in-app navigation. Show each file's state (queued, uploading, paused/retry, verifying, complete, failed, cancelled), exact transferred bytes and aggregate progress. Avoid false 100% before finalize. Network loss preserves acknowledged chunk state; retry resumes. Explicit cancel frees space only after server cleanup. Do not promise background uploads after browser closes.
- Conflict dialog: present existing and incoming names/sizes; Keep both default, Skip, Replace only when versioning support and quota permit. Bulk apply-to-all optional. No implicit overwrite.
- Move dialog: searchable folder tree/breadcrumb, disabled self/descendant destinations, confirm; announce results and offer Undo when safe.
- Delete: normal trash reversible with toast, permanent delete destructive modal with file count and size, disabled during submission. Undo validates revision and parent availability.
- Empty/loading/error states: skeleton rows avoid layout shift; empty folder explains upload; offline banner says changes unavailable; stale data labeled; errors offer Retry, no raw stack trace; non-blocking toast plus inline errors for actionable fields.
- Grid: 2–6 columns based on width, consistent tiles, generated icon by type; optional local browser thumbnails on demand, bounded lazy loading and revoke object URLs. Avoid reading entire folder contents for thumbnails. No large auto-video playback.
- Accessibility: semantic tables or accessible list semantics, role=dialog with focus trap/restore, live regions for coarse progress not every byte, tab order, keyboard selection instructions, screen reader names for icons, zoom 200%, reduced motion. Test with axe and manual keyboard + mobile screen reader.

## Component inventory and implementation

AppShell, Sidebar, TopBar, Breadcrumb, SearchDialog, FileTable, FileGrid, FileRow, FileTile, FileIcon, SelectionBar, FolderPicker, UploadQueue, ProgressRow, PreviewDialog, DetailsPanel, ShareDialog, ShareLanding, QuotaMeter, ConfirmDialog, Toast, EmptyState, Skeleton, ErrorState, MobileNav, BottomSheet, ThemeProvider. Build primitives before pages, use CSS token variables and reusable variants. Keep Storybook optional (local only); visual regression snapshots for desktop/mobile/dark. Design each page at 1440x900, 768x1024 and 390x844. No inaccessible drag-only workflows.
