# Design system

A quiet academic workspace: warm paper, ink, one terracotta accent, serif reading
text, sans chrome. The interface should disappear behind the research.

## Palette

CSS variables live in `src/index.css`; Tailwind exposes them as `bg-paper`,
`text-ink`, etc. (`tailwind.config.js` maps RGB channels).

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--paper` | `#FAF9F6` | `#17181A` | App background |
| `--surface` | `#FFFFFF` | `#1E1F22` | Cards, inputs, sidebar |
| `--raised` | `#F4F2ED` | `#27282C` | Hover, quiet fills, code |
| `--ink` | `#1E1E1C` | `#E8E5DE` | Primary text |
| `--muted` | `#5C5952` | `#A6A298` | Secondary text |
| `--faint` | `#8C887F` | `#7A766E` | Meta, placeholders, icons |
| `--line` | `#E2DED5` | `#38393E` | Hairlines, borders |
| `--accent` | `#7C5537` | `#C99E6E` | Primary actions, links, active nav |
| `--accent-soft` | `#F3EADE` | `#312B25` | Active chips, highlights, selection |
| `--sage` | `#4A6754` | `#8FB297` | Secondary/positive accent (reserved) |

Status colours are additive badges, always with text:

| Status | Light | Dark |
| --- | --- | --- |
| To read | slate 100/600 | slate 800/300 |
| Reading | amber 100/800 | amber 900/200 |
| Read | emerald 100/800 | emerald 900/200 |
| Cited | violet 100/800 | violet 900/200 |

Quote roles reuse the same families: Core Claim → accent, Empirical Evidence →
emerald, Methodology → sky, Limitation/Gap → amber, Definition → violet.

## Typography

```css
--font-ui: 'Avenir Next', 'Segoe UI', system-ui, -apple-system, sans-serif;
--font-reading: 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Georgia, serif;
```

- **UI / chrome:** `font-ui`, 13–15 px, tight tracking on headings.
- **Reading surfaces:** `font-reading` for paper titles in detail, takeaways,
  blockquotes, and matrix takeaways.
- **Serif/sans toggle:** `.sans-reading` on `<html>` sets `--font-reading` to the UI
  stack. Persisted in `localStorage` (`quill-font`). Default: serif.
- **Sizes:** page title 18 px; detail title 26 px serif; card title 15 px; body 13 px;
  meta 12 px; micro-labels 11 px (`text-2xs`, uppercase tracking 0.08–0.12em).
- **Line length:** quotes feed capped at `max-w-4xl` (~75 characters); detail body
  `max-w-2xl` inside a 768 px drawer.

No web fonts are downloaded. Everything uses platform fonts for speed and privacy.

## Layout

- App shell: `h-screen`, sidebar 264 px fixed on ≥1024 px, scrollable main.
- Top bar: 64 px, sticky, blurred paper background. Search left; quick add right;
  theme toggle far right.
- Filter bar: 40–48 px, wraps on narrow screens; result count, status chips,
  facet selects, clear.
- Content max width: 1400 px (papers/matrix), 896 px (quotes feed/detail).
- Paper grid: 1 column mobile, 2 ≥640 px, 3 ≥1280 px.
- Detail drawer: right-side, full height, max 3xl (768 px), backdrop `black/30`.
- Mobile: sidebar becomes a 288 px drawer with backdrop; top bar keeps search and
  theme; quick add hides below 768 px (the Add paper button remains).

Spacing follows a 4 px scale; cards use 12–16 px padding; section rhythm is 24–28 px.
Radii: 6 px inputs/buttons, 8 px cards, 12 px modals/banner. Shadows are subtle:
`card` for rest, `float` for overlays.

## Components

| Component | Notes |
| --- | --- |
| `.btn` | 13 px medium, hairline border, surface fill, hover raised. |
| `.btn-primary` | Accent fill, paper text (dark ink in dark mode). |
| `.btn-ghost` | Transparent, muted; icon buttons. |
| `.btn-danger` | Red text on transparent; used for delete. |
| `.input` | 13 px, 32–36 px tall, focus ring accent 15%. |
| `.label` | 11 px uppercase, 0.09em tracking, muted. |
| `.card` | Surface, hairline, subtle shadow; hover lift on paper cards. |
| `.chip` | Pill, 12 px; `.chip-active` uses accent-soft. |
| `.nav-item` | Sidebar row; active uses accent-soft + accent text. |
| `.tag` | 11 px, tight radius; used for roles/methodology. |
| `.skeleton` | Pulsing raised block for loading cards. |

Shared primitives: `Modal` (Escape, backdrop click, body scroll lock), `ToastStack`
(auto-dismiss 4.2 s), `EmptyState`, `StatusBadge`, `RoleTag`, `MethodologyTag`,
`Highlight` (token-aware `<mark>`).

## Interaction principles

- **One primary action per surface.** Add paper in the sidebar; Fetch in quick add;
  Add to library in the modal; Save quote in the editor.
- **Progressive disclosure.** Detail metadata is read-first; “Edit” reveals a form.
  Takeaway and notes are click-to-edit. Destructive actions require a second click.
- **Selection is explicit.** Synthesis checkboxes appear on hover/focus and stay
  visible when selected; a selection bar shows the count and export action.
- **Search is instant and forgiving.** Fuzzy matching + substring fallback; matching
  text is highlighted in titles, authors, venues, takeaways, topics, and quotes.
- **Failure is visible.** Extraction warnings sit next to the source badge; duplicate
  warnings list the existing paper with an “Open” link; save becomes “Save anyway”.
- **Status is not colour-only.** Badges include labels; role tags include names.

## Accessibility

- All actions are real `<button>`/`<a>` elements with visible focus rings
  (`focus-visible:ring-accent/40`).
- Inputs have associated labels (`htmlFor`/`id`); icon-only buttons have
  `aria-label`; the detail drawer uses `role="dialog"`/`aria-modal` in the modal and
  a labelled header.
- Escape closes quote editor → metadata editor → notes → takeaway → detail drawer.
- `/` focuses search, `n` focuses quick add, ignored while typing.
- Colour contrast targets WCAG AA for text; muted text is used for secondary content
  only. Status relies on text + dot, not hue alone.
- `prefers-color-scheme` is respected on first visit; the choice persists.
- Reduced motion: hover transforms are 150 ms and non-essential; no autoplay video,
  no parallax, no looping animation (only loading spinners).

## Responsive checks

| Width | Expected |
| --- | --- |
| 1440×900 | Sidebar, 3 paper columns, all filter selects on one row (may wrap at 1280). |
| 1280×720 | Sidebar, 3 columns, filter bar wraps gracefully, no horizontal page scroll. |
| 1024 | Sidebar visible, 2 columns. |
| 768 | Sidebar hidden behind menu, quick add hidden, 2 columns. |
| 390 | Single column, stacked filter chips, scrollable matrix container. |

## Content voice

Precise, calm, researcher-facing. Short labels. No exclamation marks. Warnings say
what happened and what to do next (“The publisher blocked automated access. Fill in
the details manually — your URL is preserved.”). Empty states invite the next action
without marketing language.
