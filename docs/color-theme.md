# Colour theme: online store + CRM

Decided 25 Dec 2026. Applies to the website, to `/crm`, and to the invoices, packing slips and emails made by PHP. How the CRM uses these colours, its grey ground and its dark theme are in [crm-style.md](crm-style.md).

**In one line:** the website (`storefront/`) is red and white only (§3). The CRM and the papers made by PHP have a white ground, charcoal for text and structure, greys for everything else, and red for the brand and for problems.

---

## 1. Where the colours come from

Measured pixel by pixel from the logo tile on all 12 public Instagram posts (@siddhi_vinayak_power_solutions, checked 25 Dec 2026).

| Logo part | Measured | Token |
|---|---|---|
| Wordmark "Siddhi Vinayak" (red) | #BD0F20 on the white tile, #BE1626 on the dark tile | **#BE1622** = `--sv-red-600` |
| Emblem (fist and lightning ring) | #707070 | `--sv-grey-500` |
| Dark version of the logo tile | ~#161616 | `--sv-grey-950` |

The red in their post graphics is slightly brighter (#CC1520). The UI uses red 600 everywhere so it matches the logo.

> These are samples from compressed Instagram images. Confirm them against the original logo file (brief Q11) before launch. If the file gives a different red, replace step 600 and regenerate the red scale with the same lightness steps. Change the PHP invoice and email templates too; they hold their own copy of the hex values.

---

## 2. Shades

### Red: logo red at 600

Each step keeps the logo's hue (OKLCH h ≈ 25.5) and changes only lightness and chroma.

| Step | Hex | White text on it | Use |
|---|---|---|---|
| 50 | #FFF2F1 | — | Error message and danger badge background |
| 100 | #FFE2DF | — | Hover on red outline buttons |
| 200 | #FFCBC5 | — | Border around an error message box |
| 300 | #FEA69E | — | Rare |
| 400 | #F9746C | — | Red text or icons on charcoal (6.67:1) |
| 500 | #E43035 | 4.40 ✗ | Large banner graphics only, never small white text |
| **600** | **#BE1622** | 6.31 ✓ | **Logo red.** Store main button, 3px header line, error icons |
| 700 | #A0171E | 7.97 ✓ | Button hover; error text; danger badge text; CRM danger button |
| 800 | #7E1417 | 10.50 ✓ | Button pressed |
| 900 | #5D1112 | 13.51 ✓ | Rare: deep red promo band |
| 950 | #3B0909 | 17.09 ✓ | Rare |

### Grey: emblem grey at 500

| Step | Hex | Contrast on white | Use |
|---|---|---|---|
| 0 | #FFFFFF | — | Page background |
| 25 | #FAFAF9 | — | Alternate sections, row hover |
| 50 | #F5F5F4 | — | Product photo backgrounds, table headers, disabled inputs |
| 100 | #EDEDEB | — | Selected table row, neutral badge, the ground behind the CRM's cards |
| 200 | #E1E1DE | — | Dividers, card edges |
| 300 | #C9C9C6 | — | Footer text on charcoal; disabled borders |
| 400 | #8A8A87 | 3.46 | Input, checkbox and select borders on white (needs 3:1). The CRM's grey ground needs a darker one: [crm-style.md §3.1](crm-style.md). |
| 500 | #707070 | 4.95 | Muted text: hints, MRP, dates. Only on grey 0, 25 or 50 |
| 600 | #595958 | 7.01 | Secondary text, including on grey 100 |
| 700 | #434342 | 9.90 | Icons, neutral badge text |
| 800 | #2D2D2C | 13.79 | CRM main button hover |
| 900 | #1C1C1C | 17.04 | Body text, headings, CRM main button, focus ring |
| 950 | #161616 | 18.10 | Store top strip and footer (matches the logo's dark tile) |

### Status tints (text on tint)

| Meaning | Text | Background | Contrast |
|---|---|---|---|
| Green: done | #17683A | #EAF5EE | 6.11 |
| Amber: waiting on someone | #8A4B00 | #FFF3DC | 6.19 |
| Blue: moving along | #1D4F91 | #EAF1FA | 7.16 |
| Grey: closed, nothing to do | #434342 | #EDEDEB | 8.45 |
| Red: a problem to fix | #A0171E | #FFF2F1 | 7.29 |

WhatsApp button (not used: the store has none, frontend.md §6): #0E7A3E with white text (5.42:1). WhatsApp's own #25D366 fails with white text (1.98:1).

---

## 3. Rules

**Budget in the CRM:** about 85% white and light greys, 10% text and lines, 5% or less red on any screen.

### Website (`storefront/`): red and white only

Decided by the owner on 1 January 2027. Every colour of the interface is white or a shade of red, on every page, menu, dialog and message. There is no black, charcoal, grey, green, amber or blue, no second theme and no theme switch.

**What keeps its own colours:** product photos, photos of sites, the logo, and the cable colours a buyer picks from (a black cable has to look black).

The tokens are in `storefront/src/app/globals.css`. They are steps on the hue of the logo's red. Contrast is on white / on `panel` / on `raised`.

| Token | Value | Contrast | Use |
|---|---|---|---|
| `page`, `card`, `white` | #FFFFFF | – | Page, cards, fields |
| `panel` | #FFF8F7 | – | Every other section, panels |
| `raised` | #FFEAE8 | – | Ground behind a photo, hover, quiet badges, a message that it worked |
| `line` | #FBD3CF | 1.37 | Dividers and card edges, never the edge of a control |
| `line-strong` | #C46760 | 3.85 / 3.67 / 3.33 | Edges of fields, checkboxes, chips and outline buttons |
| `ink` | #5D1112 | 13.51 / 12.88 / 11.70 | Headings, text, prices, focus ring, the marker of what is selected |
| `ink-2` | #852F2B | 8.61 / 8.21 / 7.46 | Secondary text |
| `ink-3` | #9F4D47 | 5.79 / 5.52 / 5.01 | Hints, MRP, captions |
| `red-600` | #BE1622 | 6.31 / 6.02 / 5.47 | Main button, the hero's product side, chosen chip, % off, "Only 4 left" |
| `red-700` | #A0171E | 7.97 / 7.60 / 6.90 | Its hover, and the text of a mistake |
| `red-800` | #7E1417 | 10.50 / 10.01 / 9.10 | Pressed, and the badge "Delivered" |
| `red-900` | #5D1112 | 13.51 | Footer, order slip, "Your order is in" |

**White on red.** The class `on-red` gives the same tokens other values for everything inside it: white text (`ink-2` #FFE2DF, `ink-3` #FFCBC5), white edges, a white focus ring, and a main button that is white with red text. It brings no ground of its own. Put it beside `bg-red-600` or darker, and on **every photo with text on it**.

- `ink-3` needs `red-800` or darker: 7.30 there, but 4.39 on `red-600`. `ink-2` has 5.17 on `red-600`.
- A photo with text gets a gradient of deep red, `rgb(59 9 9 / …)`, strong enough for 4.5:1 on the lightest part behind the text.
- Shadows and the shade behind a dialog are the same deep red, never black.

**One main button.** `btn-red` is for the one action that matters in a view: "Add to cart" on a product page, "Checkout", "Place order", "Request a site quote". The buttons on product cards are red outlines that fill on hover.

**Meaning without colour.** With only reds on the page, a colour can't tell good from bad. Each state has words and a shape of its own, and has to be clear in a black and white print.

| State | How it reads |
|---|---|
| In stock | Check, `ink-2` |
| Only 4 left | Filled dot, `red-600`, bold |
| Out of stock | Crossed circle, `ink-3` |
| Discount | "21% off" in `red-600`, bold, beside the MRP struck through in `ink-3` |
| A field with a mistake | Alert sign and words in `red-700`, 2 px `red-600` edge. The focused field has a 2 px `ink` edge |
| A form that failed | The same sign and words in a white box with a 2 px `red-600` edge (`Mistake` in `field.tsx`) |
| It worked | Check and words on `raised`, without an edge (`Done` in `field.tsx`) |
| Order on its way | `red-700` on `raised`, with a dot |
| Delivered, default address | White on `red-800`, with a check |
| Cancelled | White with a `line-strong` edge and a cross |
| Password strength | The word, and bars in `red-600` on `line` |

### Sample store in `frontend/`

> This is the development reference that `storefront/` replaced. It is dark since 26 Dec 2026: the grey scale is inverted on its pages (see `:root:has([data-store])` in `frontend/src/styles/color-theme.css`), red 600 stays for buttons and red *text* uses red 400. Where the table below says otherwise, this note wins.

| | |
|---|---|
| Main button | Red 600 (Add to cart, Place order, Search). Hover 700, pressed 800. One red button per view, not counting Search in the header. |
| Also red | Logo; the 3px line under the header; form errors (red 700, always with an icon and words). |
| Not red | Prices, links, headings, "Out of stock" (grey, because the buyer can't act on it), discounts (green #17683A). |
| Charcoal 950 | Top strip with phone and "24/7 Industrial Power Solutions", and the footer. Red text there uses red 400. |
| Links | Grey 900, underlined; hover red 700. On charcoal: grey 300, underlined; hover white. |

### CRM

| | |
|---|---|
| Main button | **Charcoal (grey 900)**: Approve, Mark as dispatched, Receive purchase, Save. Hover 800. |
| Red means | Danger or a problem only. Buttons: Reject, Cancel order, Delete, Deactivate, always followed by a confirmation step. Statuses: Rejected, "Out of stock", failed states. |
| Brand | Logo. The open entry of the charcoal menu is a white tile with red (`action`) text and icon ([crm-style.md §5](crm-style.md)). |
| Selected row | Grey 100, never red (a red-tinted row reads as an error). |
| Why charcoal | If the main button were red, "Approve" and "Reject" would look the same. Staff shouldn't have to read twice to tell them apart. |

### Everywhere

- Focus ring: 2px outline with a 2px offset, so it shows against white and around red buttons: grey 900 in the CRM, `ink` on the website. On charcoal and on red the ring is white.
- Never put small text on red 500, or red 600 text on charcoal (2.87:1).
- Colour is never the only signal: errors and statuses always have words (and an icon for errors).

### Invoices, packing slips and emails

PHP makes these, and they don't load the website's CSS. Write the hex values from §2 straight into the template (as inline styles in emails), not `var(--…)` or Tailwind classes.

- White background, text #1C1C1C, secondary text #595958, lines #E1E1DE, table header #F5F5F4.
- Red #BE1622 only for the logo, one thin line under the header, and the main button in a customer email (white text).
- They must still read clearly when printed in black and white.

---

## 4. Status mapping

For the CRM and the sample store. The website shows the same statuses in red and white (§3).

| Area | Status | Tint |
|---|---|---|
| Orders | Awaiting payment | Amber |
| | Placed, Confirmed, Packed, Dispatched, Out for delivery | Blue |
| | Delivered | Green |
| | Cancelled | Grey |
| Payments | Unpaid, Refund pending | Amber |
| | Paid | Green |
| | Refunded | Grey |
| Purchases | Draft | Amber |
| | Received | Green |
| | Cancelled | Grey |
| Retailer accounts | Pending | Amber |
| | Approved | Green |
| | Rejected | Red |
| | Suspended | Grey |
| Buyer accounts | Active | Green |
| | Disabled | Grey |
| Categories, vendors | Active | Green |
| | Inactive, Parent inactive | Grey |
| Stock | In stock | Green |
| | Only N left / below low-stock level | Amber |
| | Out of stock (store) | Grey |
| | Out of stock (CRM) | Red |
| | Discontinued | Grey |

---

## 5. Tokens

The website has its own in `storefront/src/app/globals.css` (§3). In `frontend/` this block is split in two, because Tailwind v4 only makes classes such as `bg-action` from names declared in `@theme`:
- the `--sv-*` scales go in `:root` in `frontend/src/styles/color-theme.css`;
- the `--color-*` names go in `@theme static` in `frontend/src/styles/globals.css` (the store has its own `store.css`). `static` keeps each name as a real CSS variable, so the CRM can change its value in `frontend/src/styles/crm-theme.css` ([crm-style.md §14](crm-style.md)). With `inline` the dark theme would have no effect.

`next build` turns all of it into plain CSS files for the static site.

```css
:root {
  /* Red: logo red is 600 */
  --sv-red-50: #FFF2F1;
  --sv-red-100: #FFE2DF;
  --sv-red-200: #FFCBC5;
  --sv-red-300: #FEA69E;
  --sv-red-400: #F9746C;
  --sv-red-500: #E43035;
  --sv-red-600: #BE1622;
  --sv-red-700: #A0171E;
  --sv-red-800: #7E1417;
  --sv-red-900: #5D1112;
  --sv-red-950: #3B0909;

  /* Grey: emblem grey is 500, dark tile is 950 */
  --sv-grey-0: #FFFFFF;
  --sv-grey-25: #FAFAF9;
  --sv-grey-50: #F5F5F4;
  --sv-grey-100: #EDEDEB;
  --sv-grey-200: #E1E1DE;
  --sv-grey-300: #C9C9C6;
  --sv-grey-400: #8A8A87;
  --sv-grey-500: #707070;
  --sv-grey-600: #595958;
  --sv-grey-700: #434342;
  --sv-grey-800: #2D2D2C;
  --sv-grey-900: #1C1C1C;
  --sv-grey-950: #161616;

  /* Surfaces and text */
  --color-canvas: var(--sv-grey-0); /* behind the cards; grey 100 in the CRM */
  --color-bg: var(--sv-grey-0);
  --color-bg-subtle: var(--sv-grey-25);
  --color-bg-muted: var(--sv-grey-50);
  --color-bg-selected: var(--sv-grey-100);
  --color-bg-inverse: var(--sv-grey-950);
  --color-border: var(--sv-grey-200);
  --color-border-input: var(--sv-grey-400);
  --color-text: var(--sv-grey-900);
  --color-text-secondary: var(--sv-grey-600);
  --color-text-muted: var(--sv-grey-500);
  --color-text-on-inverse: var(--sv-grey-300);
  --color-brand: var(--sv-red-600);
  --color-focus: var(--sv-grey-900);
  --color-focus-inverse: var(--sv-grey-0); /* on charcoal */

  /* Store main action */
  --color-action: var(--sv-red-600);
  --color-action-hover: var(--sv-red-700);
  --color-action-pressed: var(--sv-red-800);

  /* CRM main action */
  --color-crm-action: var(--sv-grey-900);
  --color-crm-action-hover: var(--sv-grey-800);

  /* Status: text on tint */
  --color-danger: var(--sv-red-700);
  --color-danger-hover: var(--sv-red-800);
  --color-danger-bg: var(--sv-red-50);
  --color-success: #17683A;
  --color-success-bg: #EAF5EE;
  --color-warning: #8A4B00;
  --color-warning-bg: #FFF3DC;
  --color-info: #1D4F91;
  --color-info-bg: #EAF1FA;
  --color-neutral: var(--sv-grey-700);
  --color-neutral-bg: var(--sv-grey-100);

  --color-whatsapp: #0E7A3E;

  /* Charts, darkest first (crm-style.md §3.6) */
  --color-chart-1: var(--sv-grey-900);
  --color-chart-2: var(--sv-grey-700);
  --color-chart-3: var(--sv-grey-500);
  --color-chart-4: var(--sv-grey-400);
}
```

---

## 6. References checked (25 Dec 2026)

| Site | What it does with red | What we took |
|---|---|---|
| Hilti India | #D2051E on white, #AB0115 for pressed, warm-grey text; all-red top bar | Darker pressed shade, grey body text. Not the all-red bar. |
| RS Components India | Red only in the logo and a thin line under the header; blue buttons | Red identity line under the header |
| Milwaukee Tool | Solid red header #DB011C over a near-black strip | Charcoal strip for phone and 24/7 message. Not a red header. |
| Moglix | Red #D9232D on Search and Buy now, plus blue, green and yellow on the same card | One accent only |
| Dribbble (CRM dashboards) | Calm CRMs: neutral tables, one accent on the main button | Neutral-first CRM |
| Grainger | Not checked: the site blocks automated browsers with a captcha | — |

Visual preview with store and CRM mock-ups: https://claude.ai/artifact/FpX6sgNfst4N2g5uYy4KJg (private until shared).
