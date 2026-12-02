# Aether Drive — The Index

Frontend design specification, 2 December 2026.
Project: X:\Projects\aether-drive
Current implementation scope: standalone frontend demo. Server and deployment requirements below describe future integration.

## 1. Design intent

A personal file collection arranged with the clarity of an editorial index. Borrow Apple's hierarchy, restraint, accessibility, and continuity—not Finder, iCloud, proprietary fonts, window controls, or Liquid Glass.

Seven mandatory signature features:
1. Large, restrained folder titles.
2. A fine ruled directory strip above the title.
3. Open ruled file lists, without an enclosing rounded card.
4. A navigation margin marked by a small petrol square, not a filled pill.
5. Monospaced counts and file sizes paired with warm sans-serif text.
6. A transfer drawer emerging from the bottom workspace edge.
7. Flat preview sheets with filenames beneath in grid view.

Exclude gradients, colorful dashboard cards, hero greetings, AI buttons, fake graphs, decorative blobs, oversized pills, rainbow file icons, confetti, glowing borders, paper textures, page curls, and all liquid/refraction effects.

The original product, architecture, and API plans remain authoritative for security and supported functionality. This document replaces their generic visual direction. No unsupported control should appear functional.

## 2. Exact visual tokens

Color token | Light | Dark
Canvas | #F4F3EF | #141918
Navigation | #ECEDE7 | #101513
Raised surface | #FCFCF9 | #202724
Secondary surface | #E8EBE5 | #29322D
Hover | #E7EBE5 | #28352F
Text | #202A26 | #EFF2EA
Muted text | #59655E | #AFBBB3
Decorative rule | #D3D8CF | #3B4840
Control border | #768279 | #819088
Accent petrol | #205C53 | #A8D8C5
On accent | #FFFFFF | #122C24
Selected | #DFEAE2 | #293E33
Danger | #A52F30 | #FFACAA
Warning | #805600 | #E8C77F
Success | #28613F | #A8D8B4

Implement semantic CSS variables; no component-specific invented palette. Folder icons use accent; other file types use neutral icons. Status always includes text/icon, never color alone. Validate actual text contrast >=4.5:1 and essential controls >=3:1; decorative rules are not sufficient input boundaries.

Fonts: self-hosted Manrope Variable 400–700 for prose/UI and IBM Plex Mono 400/500 for numbers. WOFF2, font-display swap. System sans/mono fallbacks. No proprietary Apple font.

Typography desktop/mobile: location title 38/28px, weight 500, line-height 46/36px, tracking -.035em; dialog 22px/600/30px; section 18px/600/26px; body 14/16px with 22/24px line-height; filenames 14/15px/500/22px; metadata 12/13px/18px; mono facts 12px/18px. Sentence case. Nothing below 12px.

Spacing: 4,8,12,16,24,32,48,64px. Button radius 6px, height 38px desktop/44px touch, 16px horizontal padding. Input 42/48px, radius 6px. Menu radius 8px, item 4px; dialog 12px; mobile sheet top 16px; preview sheet 3px. Icons Lucide stroke 1.75px, sizes 18/20/24px. Icon target 36px desktop/44px touch. Checkbox visual 18px radius 3px inside sufficient target. Focus 2px accent outline with 3px offset. Borders 1px.

No file/button/navigation shadows. Menus: 0 8px 24px rgba(15,30,22,.12). Dialogs: 0 20px 64px rgba(15,30,22,.18); dark black .28/.42.

## 3. Blur rules

Only: sticky location strip 12px blur with canvas 95%; expanded transfer header 12px with raised surface 96%; mobile nav 12px with navigation 96%; modal scrim 3px plus black .24 light/.52 dark.

Bodies, sidebar, menus, details, rows, tiles and preview content are opaque. Never animate blur radius. At most two active filters; underlying chrome becomes opaque during a modal. Disable blur for unsupported browsers, forced colors, reduced motion, or Reduce transparency preference. Fallback uses the same opaque surface color. Test actual contrast over dense content.

## 4. Desktop composition

Breakpoints mobile <768, tablet 768–1023, desktop >=1024; docked Details >=1280.
Navigation margin 208px. No full-width generic top navbar. Main inset 40px at >=1280, 24px below. Sidebar brand region 88px. Workspace utility row 64px. Directory strip 32px. Gap 16px to title row (minimum 52px), then 32px to toolbar (44px), then 12px to table.

1440x900 reference: navigation x0–208; content x248–1400; utility y0–64; directory y80–112; title starts y128; toolbar y212–256; table header starts y268. Main content scrolls; utility/directory wrapper is sticky. Large title scrolls away; strip then shows current folder in 14px/600. Sidebar scrolls separately on short screens.

Brand: two offset outlined rectangles in 20x20 area, word aether lowercase 18px/600. Accessible name Aether Drive. Navigation order Files, Recent, Favorites, Shared links, Trash; capability-gate unsupported entries. Items 42px high, inset 20px, icon gap 12px. Active marker 5px square in reserved 12px column, accent text, no filled capsule. Hover secondary surface radius 4px. Bottom storage meter is a 3px line with mono usage, followed by Storage and Settings. No wide-screen collapse control in v1.

Utility search: understated Search icon + Find a file + platform shortcut, 280x36px; no pill. Transfers count and account right. No notification bell. Directory strip has 12px outlined folder marker, Files, slash-separated ancestors. Maximum three visible segments; intermediate overflow menu. Current segment is text, ancestors links.

Title is current location plus exact server count, otherwise N shown. Right actions New folder quiet outline and Upload files petrol primary. At constrained widths actions move below title. Long titles wrap to two lines then truncate without overlapping actions; complete name accessible.

## 5. Mobile/tablet

Mobile header 56px plus safe area, brand mark left, Search/account right. Horizontal inset 16px. Directory strip minimum 28px, title 16px below, size 28px. Files has full-width Upload files with adjacent 44px New folder icon control beneath title. No floating plus button. Toolbar after 20px: count, Sort, View, explicit Select.

Bottom nav 64px plus safe area, four equal items. Polished v1: Files/Recent/Favorites/More. P0: Files/Search/Trash/More. More sheet lists supported remaining routes. Active state 3px line above icon, no pill. Content padding includes nav + safe area +24px and collapsed transfer height when present.

Tablet: 64px icon margin, inset 24px, title 32px. Menu opens 248px navigation drawer; search becomes icon below 900px. Use actual content width for table decisions.

Forms/actions become opaque bottom sheets max 90dvh, pinned footer and scroll body. Visible Close/Cancel mandatory, no swipe-only dismissal. Search/preview full-screen. Use dynamic viewport units, keyboard-safe scrolling, inert hidden chrome. Support 360px physical width and 320px effective reflow.

## 6. File list and grid

Native table, no card wrapper. Columns selection40/name flexible min180/modified152/size96/actions44px. Header36, rows56px. Horizontal rules, no zebra stripe. File icon24 + gap12. Size mono right-aligned. Folder size em dash, no recursive requests. Hover surface; selection fill plus 2px left accent line. Overflow always visible. Hide Modified below content700px; compact list below520px.

Compact rows minimum76px, 32px icon, stacked name/metadata, 44px overflow. Metadata example 4.2 MB · Yesterday. Large text grows rows. Full filename accessible despite truncation.

Desktop filename single-click opens; checkbox selects; blank row space selects one; Ctrl/Cmd toggles; Shift selects loaded range; double-click blank area opens. Mobile row tap opens unless Select mode; Select/Done explicit. Overflow never bubbles into open. Context menu on selected item preserves selection, otherwise selects target.

Selection toolbar replaces normal toolbar at stable height: N selected, Clear, Move, Move to trash, More. Download only for one file until batch/archive exists. Select all shown is page-local. New route/query clears selection; refetch retains valid IDs.

Grid uses preview sheets, not cards. Columns by content width: <420=2,420–699=3,700–979=4,980–1259=5,>=1260=6. Gaps24 desktop/16 mobile. Preview4:3, radius3, secondary surface, 1px rule. Filename outside below at10px, metadata4px below. Folder icon36 bottom-left inset16; file icon32 centered. No lift/shadow/scale hover. Selected region has2px outline. Actions and selection targets accessible. Optional thumbnails only bounded/lazy; no full large-file fetch per tile, no autoplay.

## 7. Routes, data and pagination

/login; /drive; /drive/:folderId; /recent; /favorites; /search?q=&type=; /shares; /trash; /storage; /settings; /s/:token. Preview query preview=nodeId on background listing route. Push on open, Back on close; direct links remove query by replace when no background entry. Restore cached page, scroll and focus on Back.

Sort/query in URL; theme/view preferences local. TanStack Query owns server data; upload provider above router content; selection/dialog state local. Never local-store credentials, tokens, filenames/listings or file contents.

Deterministic v1 pagination: 100-item cursor pages with Previous/Next, visited cursor history, Page N but no invented final count. Cache visited pages; selection page-local. Default folders first/name ascending. Supported sorts name A–Z/Z–A, modified newest/oldest, size largest/smallest; server must implement global ordering. Omit unsupported sorts.

Bytes decimal B/kB/MB/GB max one decimal; Details exact bytes. Today uses time, yesterday label, older local date; Details full timezone. Test locale en-GB. Display count only if returned, otherwise shown count.

## 8. Screens

Sign in: plain canvas, unboxed form max380px. Brand, Sign in title32, Access your Aether Drive. Labels above Email/Password, visibility toggle, full-width Sign in. Groups20px, submit gap24. Password-manager support, generic credential error, no signup/reset without API. Mobile keyboard top-aligns form.

Empty Files: retain normal title/actions. Left-aligned at filename column, top inset56, outlined folder32, No files here yet, Upload a file or create a folder. No cartoon or duplicate primary action. Skeleton8 rows after150ms, static/no shimmer. Initial error Retry; refetch retains data with stale warning; deleted folder Back to Files.

Recent: same surface with parent paths, Today/This week/Earlier, Monday week start, latest activity deduplicated by ID. Requires server activity contract; no fake history. Favorites removal never deletes. Empty states explain actual action.

Search: desktop dialog640px, top96, max-height viewport-144. Input20px with bottom rule, no capsule. Empty Search filenames and extensions. Debounce250ms, cancel stale results,8 suggestions; correct combobox/listbox semantics, arrows/Enter, View all results. Mobile full-screen. Type filters must match server enum; date filter gated. No content/Trash search implied. No results gives clear retry/filter suggestion.

Preview: opaque full-screen, toolbar64/56, Close/name/Download/Info. Lazy PDF page/total, next/previous, zoom/Fit width. Images fit and50/100/150/200%, keyboard/scroll panning. Text escaped, max1MB with truncation notice. Raster cap20MB default; fallback Download. No arbitrary HTML/inline SVG. Native media controls, no autoplay. Loading, Retry and unsupported/download states required. Close restores list position/focus.

Details: explicit Info, no auto-open on select. Dock320px >=1280; otherwise right sheet360; mobile bottom sheet85dvh. Filename wraps; Type, exact Size, Created, Modified, Location, checksum only if known. Folder Not calculated. Tags/version gated. Multi-selection only known aggregate facts.

Shares: ruled File/Status/Expires/Actions list; Active/Expired/Revoked text+icon. Create expiry1/7/30 days default7 and password only when supported. Token-once result Copy link/Done: Copy this link now. It won’t be shown again. Memory only; later Create new link, never fake Copy. Revoke confirms. Public page shows only permitted metadata/download/password; generic unavailable response; no private navigation or owner details.

Trash: original location/deleted/deadline, Restore/Delete forever. Missing parent/collision opens destination/name form. Top-level roots only. Deleting status until server purge; quota unchanged until cleanup. Permanent confirm count/known bytes; unknown folder total says Includes folder contents. No Empty trash without scoped backend batch.

Storage: heading, mono32 used/quota,12px segmented bar; ruled Active/Trash/Versions if enabled/Pending list. No cards/pie chart. Disjoint reserved/purge buckets. Warnings75/90/100%, Review trash. Provider figures explicitly estimated. Backups ruled section: View backup instructions in P0, no fake export. Status unavailable if not reported.

Settings: max880px, ruled sections. Theme System/Light/Dark, Default view, Reduce transparency; apply locally immediately. Server settings explicit Save, only with working contracts. No fabricated sessions/retention. About actual version/shortcuts/backup instructions. Theme changes one frame, no color tween.

## 9. Dialogs and mutations

Desktop width440, folder picker560; padding24; max-height viewport-48. Mobile sheet90dvh. Footer Cancel then primary. Focus trap/restore/inert background. No stacked dialogs. Dirty form confirms discard. Closing dispatched request does not cancel server operation.

New folder: autofocus empty name; validate slash/control/NUL/dot/dot-dot/reserved names/200 UTF-8 bytes; server owns normalized collisions. Rename selects basename excluding extension, preserves proposed input on revision conflict. Move folder-only picker disables self/descendants/current parent with reasons, server rechecks.

Ordinary Move to trash executes with Undo, no routine confirmation. Keyboard Delete only workspace, never permanent. Undo is real restore; destination conflicts handled. Permanent deletion always confirms.

Collision shows existing/incoming facts; Keep both default, Skip; Replace only supported versioning/quota. Server assigns safe name, including late finalization collisions. Batch concurrency2 before batch API; partial results explicit, failed selection retained.

## 10. Transfer drawer

Desktop collapsed48px across workspace bottom excluding sidebar, top rule, raised surface. Left upload icon/state; middle progress; right bytes/Expand. Expanded280px with scroll rows/fixed header. Bottom content padding reserves collapsed height. Opens once on picker/drop, persists across navigation. Mobile48px strip above nav opens sheet. Toasts appear above drawer, never overlap.

Rows filename/destination/state/acknowledged bytes/actions. Destination fixed at queue creation. States Waiting to upload, Preparing, Uploading, Waiting for connection, Retrying in Ns, Processing, Complete, Failed, Cancelling, Cancelled. Cap percent99 until published; finalizing Processing. Zero-byte safe. Two active transfers, UI <=4Hz. No Pause until implemented.

Keep this tab open until uploads finish. Network retry does not promise cross-reload recovery. Cancel may retain reserved quota until cleanup. Auto-collapse5s after all complete; errors remain. Clear completed explicit. Drawer disappears when empty.

External files drag reveals dashed in-content boundary Drop files into {folder}; file-type/drag-depth handling prevents flicker. Prevent unintended browser navigation on drop. No folder upload in v1.

## 11. Motion

Ease-out cubic-bezier(.22,.8,.24,1); ease-in-out(.4,0,.2,1).
Hover120ms. Button press translateY1px80ms, no scale bounce. Menu opacity +Y-4→0 120ms, exit90. Dialog opacity+Y10→0 180ms, exit120. Sheets offset24→0 260ms. Transfer clipped transform reveal260, no blur tween. Selection crossfade120 fixed height. Preview fade180, no fake zoom. ToastY6→0+opacity180. New row selected highlight fades700. Progress width linear150. Completion crossfade160.

No row stagger, sort shuffling, full-page route slides, or delayed input. Refetch does not replay entrances. Interruptible transitions reverse from current state. Reduced motion removes spatial animation/smooth scrolling/spinners; opacity<=80; static loading text. Focus immediately on mount; exiting controls inert immediately.

## 12. Feedback/accessibility

Max3 toasts; success5s, Undo8s paused hover/focus. Persistent Trash recovery. Inline errors remain until resolved. Offline banner explains cached data may be stale, disables mutation; network flag advisory. Auth expiry preserves safe route, pauses/reconciles transfer after login, no secret persistence. Handle409 collision,412 revision,413 actual limit,429 Retry-After,503 retry.

Landmarks/skip link/route title, real semantics, named icons. Shortcuts outside inputs: Ctrl/Cmd K search; Ctrl/Cmd A page selection only workspace; Escape overlay/clear; F2 single rename; Delete trash; Enter filename open; Space checkbox; Shift F10 menu. Natural tab order; no partial spreadsheet keyboard model. Zoom200%, reflow320px, forced colors, screen-reader and large-text support. Coarse transfer announcements, not byte stream. Tooltip500ms hover/immediate focus, never sole accessible name.

## 13. Implementation map and gates

React/TS/Vite, Tailwind semantic tokens, Radix, Lucide, React Router, TanStack Query. CSS transitions first; no heavyweight motion dependency for basic overlays.
app: providers/routes/shell/theme/errors. components/ui: primitives. components/layout: NavigationMargin, UtilityRow, DirectoryStrip, LocationHeading. components/files: table/compact/grid/actions/selection. features: auth/drive/uploads/search/preview/recent/favorites/shares/trash/storage/settings. styles: fonts/tokens/base/motion/accessibility. lib: API/format/query/capabilities. e2e: interaction/visual/accessibility.

P0 core; P1 previews/favorites/recents/shares/tags. Gate missing capabilities through explicit configuration. API gaps: stable sort/totals, date search, recents, tags, token-once share, quota buckets/purge, restore/revision conflict, safe naming, settings/sessions, export jobs. P0 export is documented operational workflow.

Do not reuse Fokusful's Ledger design system; this is a distinct product.

## 14. Build sequence and acceptance

A: tokens/fonts/primitives/theme; static five-file screen visual review first. Reject generic card dashboard.
B: responsive shell/list/grid/selection/pagination, review1440x900,768x1024,390x844,360x800.
C: real auth/CRUD/search/trash/quota with failures built alongside success.
D: persistent transfer drawer/offline/retry/cancel/finalize.
E: supported P1 features.
F: exact motion/blur/accessibility/performance.

Fixtures: long180-byte Unicode name, unbroken basename, zero-byte file, unsupported binary, long folder title,100-item page, empty/loading/stale/error, light/dark, selected/grid/details/search/preview, transfer finalizing/offline/failed, partial batch, purge pending, quota25/80/95/100, keyboard-visible login.

Verify journeys: create+upload publication; navigation while transferring; acknowledged-chunk resume; rename collision preserves input; partial move preserves failures; Undo missing-parent recovery; purge quota truth; search-preview-Back restoration; token absent from persistence; keyboard-only actions; auth expiry/reconcile.

Initial JS<=250KB gzip excluding lazy viewers. LCP target<2.5s under recorded mobile profile. No per-row icon requests/full offscreen file fetch. Transfer state must not rerender all rows. Profile overlay transitions for repeated>50ms tasks. Axe plus manual keyboard/mobile screen reader. Contrast tested on actual blended surfaces.

Final design test: remove logo. The navigation marker, directory strip, large title, ruled surface, petrol accent and file-sheet grid must still identify The Index. If it looks like an interchangeable admin template, implementation has missed the design.
