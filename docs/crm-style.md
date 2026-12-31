# CRM style guide

> **Covers:** how every `/crm` screen looks, moves and speaks: colours in light and dark, type, layout, components, charts and page patterns.
> **Doesn't cover:** the store's look ([frontend.md §8](frontend.md)), the colour scales, light colours and status mapping ([color-theme.md](color-theme.md)), what each screen contains ([info.md §5](info.md), [frontend.md §7](frontend.md)), and invoices and emails ([color-theme.md §3](color-theme.md)).
> Choices the client hasn't seen yet are marked **(our choice)**.

1. [Direction](#1-direction)
2. [Principles](#2-principles)
3. [Colour](#3-colour)
4. [Type](#4-type)
5. [Space and layout](#5-space-and-layout)
6. [Shape and depth](#6-shape-and-depth)
7. [Components](#7-components)
8. [Page patterns](#8-page-patterns)
9. [Motion](#9-motion)
10. [Behaviour](#10-behaviour)
11. [Words and numbers](#11-words-and-numbers)
12. [Phone first](#12-phone-first)
13. [Accessibility](#13-accessibility)
14. [Token sheet](#14-token-sheet)
15. [New screen checklist](#15-new-screen-checklist)

---

## 1. Direction

**The look:** white rounded cards on a light grey ground, charcoal for whatever matters most, big plain numbers, and almost no colour. When a colour does appear, something needs attention.

**What makes it this client's:** the company builds electrical panels, and the CRM reads like one. Every group has a small capital label, like a breaker label. Every number that staff must act on has an **indicator lamp**: green means nothing to do, amber means someone is waiting on us, red means a problem. The lamp always comes with words.

### What comes from each reference image

Three dashboard designs supplied on 26 Dec 2026. The images aren't kept in this repo, because they are other designers' work.

| Reference | What we take | What we leave out |
|---|---|---|
| **Deskboard** (dark navy sidebar, sales dashboard) | Menu groups with small capital labels; a count badge on a menu item; the control that keeps the menu open; icon tiles on the number cards; the ring chart with its total in the middle and counts beside it; the line chart with a tooltip; the table card with a Filter button and status pills; greeting on the left, search, bell and profile on the right | The navy, indigo, teal and pink. Four accent colours would hide the one that matters. |
| **iDraft** (black, white and grey) | One charcoal card among white ones; the charcoal "Create" button; white icon buttons; the dashed "add" card; the charcoal menu; the grid / list switch | Fully round buttons, glass blur, tilted cards, and pale grey text that can't be read in daylight |
| **Skillset** (light grey ground, white cards) | The grey ground; four number cards with the first one charcoal; Week / Month / Year switch beside the date range; charcoal bars with one bar that looks different; the table card; Settings and Log out at the bottom of the menu | Grey text on the active menu item (it looks switched off), the upgrade box, and "Paid" in mid-grey (a status needs its colour) |

---

## 2. Principles

1. **One main action per screen.** It is the only charcoal button, and it is the next sensible step.
2. **Colour marks a state, never decoration.** A screen with nothing wrong is black, white and grey.
3. **Red means a problem or a danger.** The only other red is the logo and, in the charcoal sidebar, the open entry and the counts.
4. **Say it in words.** Every lamp, pill and icon has text next to it.
5. **What needs doing comes before what happened.** Waiting work sits above charts, and on a phone it comes first.
6. **One charcoal card per screen at most.** Two of them cancel each other out.
7. **Nothing moves unless something changed.**
8. **The same thing looks the same everywhere.** Use the shared component; don't restyle it on a page.

---

## 3. Colour

The scales, the light values and the status mapping are in [color-theme.md](color-theme.md). This section adds what only the CRM has: the grey ground, the dark theme and the chart colours. All contrast figures are calculated (WCAG 2.1): text needs 4.5, control borders and chart marks need 3.

### 3.1 Ground and cards

| Token | Light | Dark | Used for |
|---|---|---|---|
| `canvas` | #EDEDEB | #0F0F0F | Behind the cards |
| `bg` | #FFFFFF | #1C1C1C | Cards, dialogs, menus, fields |
| `bg-subtle` | #FAFAF9 | #232322 | Hover on a card that is a link, and on Needs attention lines |
| `bg-muted` | #F5F5F4 | #2D2D2C | Table header, icon tiles, disabled fields, button hover, table row hover |
| `bg-selected` | #EDEDEB | #383837 | Selected row |
| `border` | #E1E1DE | #333332 | Dividers, and the edge of floating panels in the dark theme (decoration, so no minimum contrast) |
| `control` | `bg`; `bg-muted` on a card | same | Fill of fields, secondary buttons and the period switch. They have no edge. Whatever has the card colour carries the class `on-card`, which switches the fill (and `control-hover`). |
| `border-input` | #7C7C7A | #7C7C7A | Edges of checkboxes. On a card 4.18 light and 4.07 dark; on the ground 3.57 and 4.58. The store's #8A8A87 gives only 2.95 on this ground. |

### 3.2 Text

| Token | Light | Dark | Contrast on a card | Used for |
|---|---|---|---|---|
| `text` | #1C1C1C | #F5F5F4 | 17.04 · 15.62 | Headings, numbers, body |
| `text-secondary` | #595958 | #C9C9C6 | 7.01 · 10.27 | Supporting text, axis labels. **The only grey text allowed directly on the ground** (5.98 light). |
| `text-muted` | #707070 | #A3A3A0 | 4.95 · 6.74 | Hints and placeholders, on cards only. On the light ground it is 4.22 and fails. |

### 3.3 States

| Meaning | Light: text on tint | Dark: text on tint | Contrast |
|---|---|---|---|
| Green: done, nothing to do | #17683A on #EAF5EE | #6FCF97 on #12301F | 6.11 · 7.52 |
| Amber: waiting on someone | #8A4B00 on #FFF3DC | #F2B45C on #3A2608 | 6.19 · 7.84 |
| Blue: moving along | #1D4F91 on #EAF1FA | #8FBCF5 on #12263F | 7.16 · 7.77 |
| Grey: closed | #434342 on #EDEDEB | #C9C9C6 on #2D2D2C | 8.45 · 8.31 |
| Red: a problem | #A0171E on #FFF2F1 | #F9746C on #3B0909 | 7.29 · 6.30 |

Which status gets which colour: [color-theme.md §4](color-theme.md).

### 3.4 Buttons

| Token | Light | Dark | Text on it |
|---|---|---|---|
| `crm-action` | #1C1C1C, hover #2D2D2C | #F5F5F4, hover #E1E1DE | `bg`: 17.04 · 15.62 |
| `danger` | #A0171E, hover #7E1417 | #F9746C, hover #FEA69E | `bg`: 7.97 · 6.28 |

In the dark theme ink and paper swap: the main button becomes light with dark text.

### 3.5 The charcoal card

Put the class `inverse` on a card to make it charcoal. Everything inside it switches to the dark values, so text, pills, lamps and buttons keep their contrast without extra classes. In the dark theme the same card is lifted (#2D2D2C) instead. Tooltips and row menus use it too.

### 3.6 Charts

| Token | Light | Dark | On a card |
|---|---|---|---|
| `chart-1` | #1C1C1C | #F5F5F4 | 17.04 · 15.62 |
| `chart-2` | #434342 | #C9C9C6 | 9.90 · 10.27 |
| `chart-3` | #707070 | #969693 | 4.95 · 5.75 |
| `chart-4` | #8A8A87 | #707070 | 3.46 · 3.44 |

- At most four greys in one chart, always in this order. Neighbouring steps were checked for a visible difference in both themes.
- A thing keeps its grey in every chart: Customers are always `chart-1`, Retailers always `chart-4`.
- Green, amber and red never colour a chart. They mean a state.

---

## 4. Type

**IBM Plex Sans** (400 and 600, page titles 700) for everything and **IBM Plex Mono** (400) for codes. Both come through `next/font`, so nothing loads from Google in the browser. No condensed headings: those belong to the store.

| Use | Size / line height | Weight |
|---|---|---|
| Page title, always the page's `<h1>` | 36 / 44 px from 1280 px; 32 / 38 from 768; 28 / 34 on phones (client request, 28-12-2026). The count beside it stays at its own size | Extra-bold (client request, 28-12-2026): 700, the heaviest Plex Sans has, with a thin outline that makes it 800. One `.crm h1` rule in `crm-theme.css` |
| Number on a card | 36 / 40 px; 30 / 36 on phones; tracking −0.02em | 600 |
| Card title, dialog title | 18 / 24 px | 600 |
| Body, menu items, fields | 16 / 25 px; menu items 14 / 20 | 400, active item 600 |
| Table cells, buttons, helper text | 14 / 20 px | 400, buttons 600 |
| Small label (menu groups, sections) | 12 / 16 px, capitals, tracking 0.06em | 600 |

- 12 px is the smallest size anywhere.
- Columns of numbers use tabular figures (`tabular-nums`) and align right. A big number standing alone uses normal figures, because tabular ones leave gaps around a "1".
- Order numbers, SKUs, GSTIN and PAN are in Plex Mono.

---

## 5. Space and layout

Steps of 4 px. Card padding 20 px (16 on phones); 16 px between cards; 24 px around the content (16 on phones); 32 px between groups of cards; 20 px between form fields.

**From 1024 px, with the menu open**

```mermaid
block-beta
  columns 5
  side["Sidebar, 256 px<br/>charcoal, full height, 12 px from the window edge<br/><br/>Logo<br/><br/>Dashboard<br/><br/>SELL · Orders, Customers, Retailers<br/>CATALOGUE · Products, Categories, Brands<br/>STOCK · Inventory, Purchases, Vendors<br/>ADMIN · Staff, Roles, Settings, Activity log<br/><br/>Log out · Unpin menu"]:1
  block:page:4
    columns 1
    top["Top bar: page title or greeting — dashboard search, account (theme and bell roll out of it)"]
    content["Page content on the grey ground<br/>fluid width, up to 1440 px; short forms up to 720 px"]
  end
```

| Window | Menu |
|---|---|
| From 1024 px | Rail, 84 px: icons only, names for screen readers. It opens to 256 px while the mouse or the keyboard is in it. **Keep menu open** holds it open, **Unpin menu** lets it go, and this device remembers it. |
| Below 1024 px | Hidden. A menu button in the top bar opens it as a drawer from the left, 300 px wide, with the same charcoal look. |

- **Look (after the client's Vishwkarma Aluminium CRM, 26-12-2026):** `bg-inverse` #161616 in both themes, with the class `inverse` for what is inside, with four rounded corners and 12 px of ground around it. Entries are 40 px high (44 px on touch screens), 14 px white text, with the icon in a 52 px wide slot, so icons don't move when the rail opens. The open entry is a white tile with `action` red text and icon; hover is a `bg-muted` fill. Counts are small round `danger` badges. The name of a group fades into a short dash while the rail is closed. The logo tile is brand red with "SV" until the client sends the logo.
- **Opening:** 90 ms after the mouse enters, and 160 ms after it leaves it closes. The keyboard opens it at once. The page always makes room for it; it never covers the page (client request, 26-12-2026).
- The change-password page uses a single centered card with the logo, staff name and Log out. It omits the sidebar and top bar.
- The sidebar stays in place while the page scrolls. If the window is too short, the menu scrolls inside it, and the open entry is always scrolled into view.
- The top bar scrolls away with the page, so tables get the height. On phones it stays at the top.
- Menu order and permissions: [frontend.md §7.1](frontend.md).

---

## 6. Shape and depth

| Element | Corner |
|---|---|
| Buttons, icon buttons, period control, fields, menus, tooltips, icon tiles, checkbox rows | 8 px |
| Badges, chips, key caps, small logo tile, options inside a menu or period control | 6 px |
| Menu entries and logo tile of the sidebar | 8 px |
| Sidebar | 20 px |
| Cards | 12 px |
| Dialogs, drawers (inner corners) | 16 px |
| The account button with the theme switch and the bell beside it, and what is round by nature: switch, lamp, spinner, notification dot, count on a menu icon, progress bar | Fully round |

- One shape language (client request, 28-12-2026): a button has the same corners as the field beside it. No fully round buttons, except the three of the account in the top bar.
- Cards and controls have no edge and no shadow (client request, 26-12-2026): the fill sets them apart. Only things that float have one: menus, dialogs, drawers, toasts, the save bar.
- A card inside a card is never white on white: use `bg-muted`, or just a divider.
- Layer order: page 0, phone top bar and save bar 10, drawer and dialog shade 40, dialog and menu 50, toast 60.

---

## 7. Components

Where a component started as a Kokonut UI or Watermelon UI part, the name is given. All of them are rebuilt with our tokens, words and accessibility rules; the original look never ships.

### 7.1 Buttons

| Kind | Look | Used for |
|---|---|---|
| Main (`crm-action`) | Charcoal | The one main action |
| Secondary | White on the ground, `bg-muted` on a card, no edge | Other actions |
| Ghost | No fill until hover | Actions inside a card or row |
| Danger | Red | Inside a confirmation dialog only |
| Icon | 44 px square, white on the ground, transparent on a card; always has an `aria-label` and a tooltip | Search, bell, close, more |

- **Size:** 44 px high. A small one of 36 px is for table rows and card headers; on touch screens it is 44.
- **Hover:** one step of background, in 120 ms. **Pressed:** slightly darker, and the button doesn't move. **Focus:** 2 px ring, 2 px away from the button.
- **Links** (client request, 28-12-2026): Links and buttons have no underline, including inside sentences and on hover. A table row changes its background, and its first column has weight 600, except codes in Plex Mono, which come in 400 only, and names in rows that open nothing. A link that stands alone has an icon and changes its background or colour. Use a heavier weight for actions inside a sentence.
- **Disabled:** 60% opacity with the reason in a tooltip ("Needs permission: Change prices").
- **Busy:** spinner before the label, same width, can't be pressed again.
- **Success button** (Kokonut *particle-button*): a main button that lets off one short burst after the server says yes. Only for **Approve retailer**, **Mark as delivered** and **Record payment received**. The words change too ("Approved"), so nothing is lost with reduced motion.

### 7.2 Fields

- 44 px high, 16 px text, label above, hint under the label, error under the field with an icon.
- **Focus:** the ring. **Error:** red edge plus the sentence; otherwise a field has no edge. **Disabled:** 60% opacity. **Read-only:** plain text without a box.
- **Quantity stepper** (Kokonut *cart-button*): minus, number, plus. The number can also be typed. Used on the reorder list. Purchase lines have a plain number field, because metres need large numbers. The store uses the stepper in the cart later.
- **Amount pad** (Kokonut *amount-pad*): big number with a keypad, for **Record payment received** on phones. Indian digit grouping, paise allowed, and a "Full amount ₹12,480.00" shortcut. A keyboard works as well.

### 7.3 Status pill

Text on tint, 12 px, weight 600, never a colour alone. Words and colours: [color-theme.md §4](color-theme.md).

### 7.4 Indicator lamp

A 10 px dot in the state colour with a 3 px ring of its tint, then a short sentence.

| Card | Green | Amber | Red |
|---|---|---|---|
| New orders today | "All confirmed" | "3 to confirm" | — |
| To dispatch | "Nothing waiting" | "Oldest packed today" | "Oldest packed 3 days ago", from 2 days **(our choice)** |
| Retailers waiting | "Nothing waiting" | "Oldest applied yesterday" | "Oldest applied 4 days ago", from 3 days **(our choice)** |
| Low stock | "All above their level" | "6 running low" | "2 out of stock" |

While loading, the lamp is grey. It never blinks.

### 7.5 Number card

Icon tile and label on top, the number, then the lamp line. The whole card is one link to the matching list, already filtered. The first card is charcoal. Hover changes the background one step; the card doesn't lift.

### 7.6 Table

- Lives in a card. Header row `bg-muted`, 12 px label style. Rows 56 px high with a hairline between them. Hover `bg-muted`, the only sign that a row can be pressed; selected `bg-selected`.
- The first column is the link (order number, SKU, name). A click anywhere on the row opens it too.
- Text aligns left, numbers right, status pills centred under their heading. Money shows 2 decimals.
- A sorted column shows an arrow and announces it. At most one action button per row; more go into a "⋯" menu.
- **On phones each row becomes a card:** code and status on the first line, name and amount on the second, date on the third.
- **Loading:** grey bars in rows of the real height.
- **Page numbers:** the current page is charcoal with weight 600, like the chosen period; the others are plain. It marks a choice, so it doesn't count as the screen's one charcoal button.

### 7.7 Empty, loading and error

| State | What it looks like |
|---|---|
| Nothing yet, and the first one is made here (vendors, purchases, categories) | Kokonut *empty-state*: icon, one sentence, one button. "No vendors yet. Add the companies you buy stock from." **Add vendor** |
| Nothing yet, and it arrives from elsewhere (orders, customers, applications) | Kokonut *stacked-empty-state*: a small stack of blank cards and one sentence, no button. "No orders yet. They appear here as soon as someone buys." |
| Filters match nothing | "No orders match this search or filter." **Clear search and filters**, inside the table card |
| Loading a list or card | Skeleton in the final size. Nothing jumps when the data arrives. |
| Loading a whole page or a file that takes a while | Kokonut *loader*, with words: "Preparing the invoice…" It appears only after 400 ms. |
| It failed | "Couldn't load the orders." **Try again**, and the reference number in small text. The rest of the page keeps working, also when only the file of a chart doesn't arrive. Without internet a request fails at once instead of waiting. |

### 7.8 Charts

Built on Recharts, which the Watermelon UI charts use too. Loaded only on the pages that have a chart.

| Chart | Shows | Form |
|---|---|---|
| Sales | ₹ per day or month, with the total and the change from the period before | Bars |
| Orders | Orders per day or month: customers and retailers | Two lines |
| Open orders | To confirm, To pack, To dispatch, On the way | Ring, total in the middle |

- **Bars:** at most 24 px wide, 6 px corners on top, square at the bottom. Charcoal. **The day or month that isn't over yet is hatched**, with "Not finished yet" in the legend, so a short last bar isn't read as a bad month.
- **Lines:** 2 px, straight from point to point (a curve through 0, 1 and 2 orders shows half orders), no dots except the last point and the one under the pointer (8 px). Names at the line ends as well as in the legend. A light wash under the first line only.
- **Ring:** 22 px thick, 2 px gaps, darkest = earliest step. The list beside it has the counts, and each row links to that list of orders.
- **Axes:** zero-based, 4 or 5 lines, hairline, 12 px `text-secondary`. Money in short form: ₹50K, ₹1.2L, ₹3.5Cr. One axis per chart, never two.
- **Tooltip:** charcoal, value first in bold, then the name. On bars it sits centred above the bar; on lines it follows the pointer. The arrow keys move it too.
- **Show as table:** in every chart card, as a switch between the chart and a plain table.
- **Periods:** Week is the last 7 days, Month the last 30 days, Year the last 12 months, always up to today. A calendar month would be almost empty on its first day.
- **Changing the period:** the old chart stays, faded, until the new numbers arrive.
- **Empty:** "No sales in this period." where the chart would be.
- No pie, no 3D, no gradient bars, no numbers counting up.

### 7.9 Top bar

- **Search** (Kokonut *command-button*): the dashboard keeps its top-bar search and its icon on phones. Other CRM pages place one wide search control under the title. Ctrl+K opens the panel and focuses its input. Use arrows to move and Enter to choose.
- **Account:** initials in a circle, alone in the corner. A click opens name, role, Change password and Log out, and rolls out the theme switch and the bell to its left (client request, 28-12-2026). A click elsewhere rolls them back in. Escape goes one step back: from the bell's list to the account, then closed.
- **Theme** (Kokonut *switch-button*): sun or moon. Light is the default **(our choice)**. The choice is kept on this device.
- **Bell:** the "Needs attention" list from the dashboard, on every page. Its list takes the place of the account's. A dot shows only when something is waiting: on the account button while the bell is hidden, on the bell once it is rolled out.

### 7.10 Dialogs, drawers and toasts

- **Dialog:** for a short task or a confirmation. The title is a question or the action ("Cancel this order?"). Buttons at the bottom right: the way back first, then the action. On phones they are full width, action on top.
- **Dropdown** (*popover*): opens under its button and leaves the page visible, without a shade. The account and bell dropdowns use the same card colours in each theme. Filters and the date range also use popovers.
- **Drawer** opens from the left for the mobile menu. Filters never use one.
- **Toast:** bottom right, bottom centre on phones. 5 seconds; errors stay until closed. A dialog that opens clears the others, so they don't lie on its buttons.

---

## 8. Page patterns

### 8.1 Dashboard

```mermaid
block-beta
  columns 3
  hello["Good morning, Kiran · Saturday, 26 December 2026"]:3
  block:tiles:3
    columns 4
    t1["New orders today<br/>(charcoal card)"]
    t2["To dispatch"]
    t3["Retailers waiting"]
    t4["Low stock"]
  end
  block:left:2
    columns 1
    p["SALES AND ORDERS — Week · Month · Year, date range"]
    s["Sales: bars"]
    l["Orders: lines"]
  end
  block:right:1
    columns 1
    a["Needs attention: the 5 oldest"]
    d["Open orders: ring"]
  end
  r["Recent orders: 8 rows, All orders →"]:3
```

- The left side changes with the period. The four cards and the right side always show **now**, so they sit outside the period control.
- On phones the order is: greeting, four cards (2 × 2), Needs attention, Open orders, period and charts, Recent orders.
- Cards the role may not see are left out, and the rest fill the row.

### 8.2 List

Under the title and count, place a wide search bar on the left and one **Filters** button on the right, then the page's main button, such as **Add product** (client request, 28-12-2026). The button shows the active filter count and opens a dropdown, also on phones. A change applies at once. What is active stands as removable chips under the toolbar, with **Clear filters**. The search has its own clear button. On phones search and Filters stay side by side, and the main button stays at the bottom of the screen. See [frontend.md section 7.2](frontend.md).

### 8.3 Detail

Back link, title with its status pill, then the actions on the right: secondary first, main last. Two columns from 1024 px: main two thirds, side cards one third. On phones the side cards come after the main column, and the main button stays at the bottom of the screen. Details: [frontend.md §7.3](frontend.md).

### 8.4 Form

A form with a handful of fields (category, brand) opens in a dialog over its list. Any other form has its sections as cards. A short one is one column, up to 720 px. **A long one (the product) fills the width:** from about 900 px of room a main column and a side column of 352 px, below that one column. The side column starts with the state and what is missing. It stays in view: it scrolls up with the page until its end shows, then stays there while the longer main column goes on, so the right side is never empty. The room counts, not the window, because the pinned menu takes some of it. Short fields that belong together share a row. Unsaved changes bring up a floating charcoal bar at the bottom: "Unsaved changes", **Discard**, **Save**. What gets the focus scrolls clear of that bar. Details: [frontend.md §7.4](frontend.md).

### 8.5 Log in

One card in the middle of the ground. From 768 px it has two halves: a charcoal one with the logo and "Forgot your password? Ask the owner to reset it", and a white one with the form. On phones the logo sits above the form.

---

## 9. Motion

| What | How long |
|---|---|
| Hover, press, focus | 120 ms |
| Menu, tooltip, dialog, toast, faded chart | 200 ms, fade and at most 8 px of travel |
| Drawer, sidebar opening and closing | 240 ms |
| Names in the sidebar | 180 ms, fade |
| Chart marks growing | 400 ms, once, when the page opens. Not when the period changes. |
| Theme change | 500 ms: the new theme opens as a circle from the switch |
| Success button burst | 600 ms, once |
| Loader | Repeats while waiting |

- One easing for all: `cubic-bezier(0.2, 0, 0, 1)`.
- **Never:** page transitions, cards that lift or tilt, numbers counting up, anything that repeats when nothing is loading, movement on scroll.
- **Reduced motion:** no travel, growing, burst or circle. Fades and the changed words remain.

---

## 10. Behaviour

- Saving, conflicts and unsaved changes: [frontend.md §7.4](frontend.md).
- **Before anything is cancelled, rejected, deactivated or deleted**, a dialog says what will happen in numbers: "Stock for 3 items will be put back."
- **After an action** the page shows the new state straight away and a toast says what happened: "Order SV-000318 marked as packed."
- Filters, sorting and the page number are in the address, so Back works and a list can be shared.
- Focus moves to a dialog when it opens and returns to the button that opened it.
- `/` or Ctrl+K opens the shared search. It also finds customers, retailers, products, stock, purchases, vendors, staff and roles through the API, each only with the permission to see them. On every list page the first result filters the current list; with the text of an active search removed, it shows the list without a search. Esc closes whatever is on top.

---

## 11. Words and numbers

Plain, short and exact, like a careful colleague. No "Oops", no exclamation marks, no jargon.

| Instead of | Write |
|---|---|
| "Submit" | "Save vendor" |
| "Are you sure?" | "Cancel this order? Stock for 3 items will be put back." |
| "Invalid input" | "Enter a 6-digit pincode." |
| "Fulfilment pending" | "To dispatch" |

| Thing | Format | Example |
|---|---|---|
| Money in tables and details | ₹, Indian grouping, 2 decimals | ₹1,23,456.50 |
| Money on cards | No paise | ₹4,82,300 |
| Money on chart axes | Short | ₹50K · ₹1.2L · ₹3.5Cr |
| Date and time in tables | DD-MM-YYYY HH:mm, IST | 24-12-2026 15:42 |
| Date in a sentence | | 24 Dec 2026, 3:42 pm |
| How long ago | Dashboard and activity only | 5 min ago · yesterday · 3 days ago |
| Phone | | +91 99983 20254 |
| Quantity | Always with its unit | 12 coils |

Words for people and things: [info.md §2.1](info.md). Buttons start with a verb.

---

## 12. Phone first

Design at 390 px, then give it more room.

| From | What changes |
|---|---|
| 0 | One column, drawer menu, tables as cards, main button at the bottom of the screen |
| 640 px | Dialog buttons side by side |
| 768 px | Real tables. A table narrower than 832 px (also with the pinned menu at 1024 px) drops the columns that matter least; in the orders table the date then stands under the order number. |
| 1024 px | Sidebar rail instead of the drawer menu. Four number cards in a row (2 × 2 below that). Dashboard and detail pages in two columns |

- Everything that can be tapped is at least 44 × 44 px, with 8 px between neighbours.
- Fields use 16 px text; anything smaller makes an iPhone zoom in.
- No sideways scrolling of the page. A wide table that can't become cards scrolls inside its own card.
- `inputMode` brings up the number keypad for phone numbers, OTP, pincode, quantity and money. The change of a stock adjustment keeps the normal keyboard, because the iPhone keypad has no minus.

---

## 13. Accessibility

- The rules in [frontend.md §14](frontend.md) apply. For the CRM they also mean:
- **Focus ring:** 2 px, 2 px away: charcoal in the light theme, white in the dark theme and on the charcoal card. When the whole charcoal card is the link, the ring goes inside its edge, because a white ring can't be seen on the light ground.
- **Landmarks:** a "Skip to content" link first, then the menu as `nav`, then `main`. One `h1` per page.
- **Active menu item:** `aria-current="page"`, not just the white tile.
- **Charts:** a sentence for screen readers with the main message, arrow keys to read the values, and the table view.
- **Lamps:** the dot is hidden from screen readers; the sentence is what they read.
- **Period switch:** a radio group, not separate buttons.
- **Result count:** after a search or filter change, a list says once how many it found ("3 products found."). It stays silent on arrival, sorting and paging.
- **Phone top bar:** `scroll-padding-top` keeps whatever gets the focus from stopping behind it.

---

## 14. Token sheet

The shared names and light values are in `frontend/src/styles/globals.css` ([color-theme.md §5](color-theme.md)). The CRM's own values are in `frontend/src/styles/crm-theme.css`. The class `crm` is on `<html>`, so dialogs and menus get them too; `dark` is added next to it.

```css
.crm {
  --color-canvas: var(--sv-grey-100);
  --color-border-input: #7c7c7a;

  --radius-control: 8px;
  --radius-field: 8px;
  --radius-badge: 6px;
  --radius-card: 12px;
  --radius-dialog: 16px;
}

/* Below 768 px the top bar (60 px) stays on top: what gets the focus must not stop behind it */
@media (width < 48rem) {
  .crm {
    scroll-padding-top: 4.25rem;
  }
}

/* The dark theme, and the one charcoal card of the light theme */
.crm.dark,
.crm:not(.dark) .inverse {
  color-scheme: dark;

  --color-bg: var(--sv-grey-900);
  --color-bg-subtle: #232322;
  --color-bg-muted: var(--sv-grey-800);
  --color-bg-selected: #383837;
  --color-border: #333332;
  --color-text: var(--sv-grey-50);
  --color-text-secondary: var(--sv-grey-300);
  --color-text-muted: #a3a3a0;
  --color-brand: var(--sv-red-500);
  --color-focus: var(--sv-grey-0);
  --color-crm-action: var(--sv-grey-50);
  --color-crm-action-hover: var(--sv-grey-200);
  --color-danger: var(--sv-red-400);
  --color-danger-hover: var(--sv-red-300);
  --color-danger-bg: var(--sv-red-950);
  --color-success: #6fcf97;
  --color-success-bg: #12301f;
  --color-warning: #f2b45c;
  --color-warning-bg: #3a2608;
  --color-info: #8fbcf5;
  --color-info-bg: #12263f;
  --color-neutral: var(--sv-grey-300);
  --color-neutral-bg: var(--sv-grey-800);
  --color-chart-1: var(--sv-grey-50);
  --color-chart-2: var(--sv-grey-300);
  --color-chart-3: #969693;
  --color-chart-4: var(--sv-grey-500);
}

.crm.dark {
  --color-canvas: #0f0f0f;
  --shadow-float: 0 8px 24px rgb(0 0 0 / 0.5);
}

/* In the dark theme that card is lifted instead of charcoal */
.crm.dark .inverse {
  --color-bg: var(--sv-grey-800);
  --color-bg-muted: #383837;
  --color-border: var(--sv-grey-700);
  --color-neutral-bg: #383837;
}

.crm .inverse {
  background: var(--color-bg);
  color: var(--color-text);
}
```

---

## 15. New screen checklist

1. One charcoal button, and it is the next step.
2. Every colour on the screen marks a state and has words beside it.
3. Looked at in 390, 768 and 1440 px, light and dark.
4. No grey 500 text on the ground.
5. Loading, empty, no-match and error states exist.
6. Works with the keyboard alone, and the focus ring is visible everywhere.
7. Money, dates and units follow section 11.
8. Nothing moves that didn't change.
9. No colour, radius or font size that isn't in this guide.
