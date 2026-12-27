# Buyer app redesign: audit, design system, navigation, plan

Written 26 Dec 2026, before the redesign code. Scope: the Flutter buyer app in `mobile/` only.
`docs/frontend.md` §8 ("Panel board") stays the brand rule. This page says how the app uses it.

## 1. What the app is

- Flutter 3.44, Material 3, plain `Navigator`, one `ChangeNotifier` (`AppState`), 4 packages.
- Buyers: visitors, customers (prices with GST), retailers (trade prices, + GST).
- Data comes from `StoreApi`, a sample of the API in `docs/backend.md`. There is no backend yet.
- Must not change: one price per viewer, money in whole paise, cart merge at login, order rules,
  GSTIN/PAN checks, the method names and shapes of `StoreApi`.

## 2. Screen inventory

| # | Screen | How you get there | Old problem | Level |
|---|---|---|---|---|
| 1 | Home (tab) | Start | A slogan fills the first screen; web top strip and black web footer | High |
| 2 | Products (tab) | Tab | Long list of rows, scrolls for 5 categories | Medium |
| 3 | Cart (tab, and opened from any page) | Tab, cart icon | "View cart" loses the list you were in | High |
| 4 | Account (tab) | Tab | Orders are one row between others | Medium |
| 5 | Product list | Category, brand, search | About 1.6 rows of cards fit; filters hidden in a sheet | High |
| 6 | Search | Search bar | No recent searches; every search is typed again | Medium |
| 7 | Product | Card | Photo pushes price and options down; one size at a time | High |
| 8 | Made to order (panels) | Category | Buyer has to think of what to write | Medium |
| 9 | Checkout | Cart | Spinner for ever when addresses do not load | Critical |
| 10 | Payment not completed | Checkout | Fine | Low |
| 11 | Order placed | Checkout | Plain icon, next step not clear | Low |
| 12 | Log in | Account, checkout | Fine | Low |
| 13 | Choose account type | Log in | Sign-up during checkout throws the buyer out of checkout | High |
| 14 | Customer sign-up | 13 | SMS code is one plain field | Medium |
| 15 | Retailer sign-up, 2 steps | 13, Home | Progress is only a title | Low |
| 16 | Application (waiting / rejected) | Log in | Fine | Low |
| 17 | Edit and re-submit | 16 | Fine | Low |
| 18 | New password | Log in | Same SMS field as 14 | Medium |
| 19 | Orders | Account | Status is a small tag; no way to order again | High |
| 20 | Order | Orders | Starts with a tag, not with an answer to "where is it?" | High |
| 21 | Addresses | Account | Red button for a side action is fine here | Low |
| 22 | Address form | 21, checkout | Fine | Low |
| 23 | Business details | Account | Fine | Low |
| 24 | Profile | Account | Fine | Low |
| 25 | Change password | 24 | Fine | Low |
| 26 | Delete account | 24 | Fine | Low |
| 27 | About and contact | Account, Home | Fine | Low |
| 28 | Policies, policy text | Account, Home | Text must come from the company | Low |
| Sheets | Filters, sort, added to cart, payment, cancel order | | Button errors appear behind the sheet, so nobody sees them | Critical |
| Dialogs | Type a quantity, delete address | | Fine | Low |

## 3. Problem list

| Level | Problem | Fix | What the buyer gets | Work |
|---|---|---|---|---|
| Critical | An error from a button in a sheet (payment, cancel) shows behind the sheet | Show it under the button itself | Knows why nothing happened | Small |
| Critical | Checkout never stops loading if addresses or the total fail | Message with "Try again" | Can finish the order | Small |
| High | Cart icon and "View cart" drop the open list | Open the cart as a page with a back arrow | Goes back to the same place | Small |
| High | Sign-up during checkout ends on another page | Return to checkout after sign-up | First order in one go | Small |
| High | 5 sizes of wire = 5 rounds of choose, add, close | One sheet: every size with its own quantity | A whole wire order in one step | Medium |
| High | No way to repeat an order | "Order again" and "Buy again" | Repeat order in 2 taps | Small |
| High | Cards are 460 px high | Shorter picture, stock on the picture, one small add button | More products on the screen | Medium |
| High | Order page starts with a tag | A sentence and a 5-step bar | "Where is it?" answered first | Small |
| High | Home shows a slogan first | Search, categories and products first | Starts shopping at once | Medium |
| Medium | Filters are only in a sheet | Chips above the list: active filters (tap to remove) and the next useful filter | Narrow down in 1 tap | Medium |
| Medium | HFFR wire is drawn red but is not sold in red | Draw the first colour that is sold | Correct picture | Small |
| Medium | Wires look the same in the list | Size range and colour dots on each row | Tell them apart | Small |
| Medium | "Added" sheet after every tap in a list | Count on the button and a cart bar at the bottom | Add many without stopping | Small |
| Medium | Spinners everywhere | Grey page shapes, then a short fade | Feels faster, nothing jumps | Small |
| Medium | Only the cart can be pulled to refresh | All lists and orders | Fresh prices and tracking | Small |
| Medium | No recent searches or products | Kept on the phone, never a price, cleared at log out | Less typing | Small |
| Medium | SMS code in one field | 6 boxes that take paste and autofill | Easy to check | Small |
| Low | Tapping the open tab does nothing | Scrolls to the top | Expected on phones | Small |
| Low | White flash when the app starts | Charcoal start screen | Calmer start | Small |
| Low | Default app icon | SV on red for now (`design/icon.py`); the final one needs the logo file | | Waiting for the logo |

## 4. Design system in the app

- **Idea:** a panel board. White and light grey, 1 px lines, small uppercase labels, one red lamp.
- **Colour:** only the tokens in `theme.dart`. Red = the brand line and the one main action
  on a screen. Prices are never red. Charcoal = header, cart bar, open tab, selected. Green, amber, blue = state only.
- **Type:** DM Sans for everything (the owner's wish, 2026-12-26; it replaces the fonts in docs/frontend.md 8.3).
  Its figures are not of equal width.
- **Space:** steps of 4. Page margin 16. Between sections 28 to 40.
- **Corners:** 4 for inputs and tags, 6 for buttons and cards, 10 for sheets. **Shadows:** none on cards.
- **Touch:** every control at least 44 × 44.
- **Buttons:** red filled (one per screen), outlined, underlined text, green for WhatsApp.
- **Loading:** still grey shapes in the layout of the page. No shimmer.
- **Motion:** 120 / 200 / 320 ms, curve (0.2, 0, 0, 1). All off when the phone asks for less motion.
  Used for: photo from card to product page, loading to content, cart count, open tab line, order tick.
  Not used: parallax, loops, auto-moving banners.
- **Touch feedback:** a light tick on quantity, a firmer one when something is added or ordered.

## 5. Navigation

```mermaid
flowchart TD
  Start --> Home
  subgraph Tabs
    Home --- Products --- Cart --- Account
  end
  Home --> Search & List & Product & Saved[Saved products] & Trade[Retailer sign-up] & Order
  Products --> Search & Product & Panels[Made to order]
  Saved --> Product
  Search --> List & Product
  List --> Product
  List -. sheet .-> Filters & Sort & Sizes[Order several sizes]
  Product -. sheet .-> Sizes & Added
  List & Product & Search --> CartPage[Cart with back arrow]
  Cart & CartPage & Added --> LoggedIn{Logged in?}
  LoggedIn -- no --> Login
  LoggedIn -- yes --> Checkout
  Login --> SignUp[Choose account] --> Customer[Customer sign-up]
  SignUp --> Trade --> Application
  Login --> NewPassword
  Customer -- back to where log in was asked --> Checkout
  Checkout --> AddressForm
  Checkout -. sheet .-> Payment --> Placed[Order placed]
  Checkout -- closed without paying --> Unpaid[Payment not completed]
  Placed --> Order
  Account --> Orders --> Order
  Order -. sheet .-> Cancel
  Orders & Order -- order again --> CartPage
  Account --> Addresses --> AddressForm
  Account --> Saved & Business & Profile & About & Policies
  Profile --> Password & Delete
```

- **Back:** one step back, always to the same scroll place. From another tab, back goes to Home, then out.
- **After an order:** the checkout pages are removed, so back never opens a finished checkout.
- **Home:** search, then all categories, then popular products. The wire card has its sizes: one tap opens the
  wires of that size.
- **Products:** every product at once, with the categories as pictures on top. Tap one to see only those.
- **Tabs:** 4. Each keeps its place. Tap the open tab to go to the top. The bar also stays under lists, search and
  panels: Cart opens over the list, the other tabs close it. Not on the product page, in the cart opened from a
  page, or at checkout. On a phone on its side a list shows only the cart bar.
- **Deep links:** none today. They need the website address and the backend; then `/p/<slug>` opens
  Product and `/orders/<number>` opens Order.

## 6. Screen plan

1. **Base:** loading shapes, pull to refresh, errors under buttons, motion helper, cart badge, chips.
2. **Shopping:** cards, rows, several-sizes sheet, cart bar, list chips, search, products tab, panels.
3. **Product and home.**
4. **Cart, checkout, order placed, orders, order, account.**
5. **Log in, sign-up, SMS code, start screen.**
6. **Tests:** every screen at 5 sizes (small, normal, large phone, sideways, tablet) and 3 text sizes (100%, 130%, 180%), and flows.

Places where this goes further than `docs/frontend.md`: adding from a list shows the count and a cart
bar instead of the panel (the product page still shows the panel), and home starts with products
instead of the slogan. The team should agree these for the website too.

## 7. Second round: the 13 screens marked "Fine"

| Screen | What changed | Why |
|---|---|---|
| Payment not completed | Time left, the amount on the button, the items; "Order again" when the time is over | Knows how long the items are kept |
| Log in | Brand header, forgot password under the button, a box for new buyers | New buyers see what an account gives |
| Choose account type | What each account gives, and which papers to keep ready | Chooses once, and is prepared |
| Application | Three steps, the reason and the fix at the top, products to look at | Knows what happens next |
| Edit and re-submit | The reason stays in view; three groups; a count of the papers | Fixes the right thing |
| Addresses | Default first, "Use as default", an icon per place, add button always in reach | One tap to change where checkout starts |
| Address form | Three groups, pincode and city on one line, Factory / Shop / Site / Home | Less typing |
| Business details | One dark card with GSTIN and PAN, each with a copy button | The number is needed on other forms |
| Profile | Save only when something changed; the log-in number is shown apart | No useless button |
| Change password | Two steps, counts to 8 characters, SMS code if it is forgotten | Not stuck |
| Delete account | What goes and what stays, a warning for open orders, "Keep my account" | No surprise |
| About and contact | Call, WhatsApp, directions first; tap a kind of work to ask about it | The list becomes an enquiry |
| Policies | What each one answers, and what the app can already do | Useful before the legal text is there |

`StoreApi.setDefaultAddress` is new and stands for `POST /account/addresses/{id}/default` in `docs/backend.md`.

## 8. The look: the wire runs through the app (27 Dec 2026)

The owner approved this look on 26 Dec 2026, after the simple one. Every picture stays flat 2D.

- **Home** starts with one product at a time on a page of its own colour. Swipe for the next one. Its wire runs down over the edge of the page.
- **Product page:** the chosen colour colours the page, and the wire plugs into "Add to cart". A lamp throws its light on the page.
- **Products** stand on a tile in their own colour, lamps on a dark one. Two across, tall and short tiles take turns.
- **Order:** a dark part where the wire grows with each step. The lamp at its end lights up when the order is delivered.
- **Account** starts with a dark card, with a copper chip for a trade buyer.
- **The tabs** are in a dark pill that floats over the page. The open tab is a raised copper button.
- **Cart, checkout and forms** stay light and simple.

**The team has to agree to three things here**, because `docs/color-theme.md` and `docs/frontend.md` say
something else: the page is ivory and not white, copper is a new colour, and the two bars at the bottom are nearly black.
The logo red, the greys and the status colours did not change.

### Colours

| Name | Hex | Use |
|---|---|---|
| Logo red | #BE1622 | The one main button of a page, the number in the cart |
| Ivory | #FAF6EE | The page |
| White | #FFFFFF | Panels and product tiles. The colour makes the edge, so there are no lines around them |
| Sand | #F3ECDF | Behind a product inside a white panel |
| Sand line | #D9CDB9 | Dividers and the edge of chips |
| Copper | #B8723A | The current: how far an order is. Also trade prices |
| Copper ink on copper pale | #6E3D14 on #F7EADB | The trade tag |
| Night | #14110F | The bar with the tabs, the cart bar, the order steps, the account card |
| Stage colours | `stageOf` in `lib/product_art.dart` | The page behind one product. White words on them reach 4.5:1 |
| Tile colours | `tileOf` in `lib/product_art.dart` | The tile behind a product in a list |
| Light copper | #E3A768 | The dot of an open order on the bar |
| Lamplight, daylight | #FFEBCF, #DFEAFF | The light of a 4000 K and a 5700 K lamp |

`test/look_test.dart` checks that every text pair reaches 4.5:1.

### Gradients: only these

| Where | What it is |
|---|---|
| Copper sheet (trade offer) | Light on metal. Only there |
| Stage | The product's own colour, lighter in the middle. Painted once |
| Lamp | Its beam, on the stage and on the page under it |
| Dark card | A copper sheen on the account card and on "Order placed" |
| Open tab | The copper button. A copper dot on Account means an open order |
| Loading | One pass of light over the shapes |
| Cart bar | One pulse of current when something is added |

Not on other buttons, chips, white panels, text or product tiles.

### Dark theme rules (not built: the docs say light only at launch)

Page night #14110F, panels #211B17, dividers #3A322C, text ivory, second text #C9C9C6. Copper and green use
their light versions. The main button stays #BE1622 with white words and gets a #F9746C edge, because red
on night is only 2.9:1. To build it: make `Sv` read from the theme (about 250 places).

### Type

DM Sans for all text (the owner's wish, 2026-12-26): 600 and 700 for names and headings, 400 and 500 for the rest.
Product page: colours stand next to the coil, sizes in one row with their price, short facts as tiles.
Orders: open ones first, then earlier ones. Search: categories with pictures. Checkout: a picture on every line.

### Motion

Rules: it answers the finger or shows a state. It runs once. It stops when the phone asks for less motion.

| Name | Where | What the buyer does and sees | Why | How | Cost |
|---|---|---|---|---|---|
| Picture closes | Product | Scrolls; the picture gets smaller, then its name stays | Room for the details | `SliverAppBar` | Only layout of one picture |
| Current | Orders | Opens a page; the red wire runs to the step reached | Where is my order | `CustomPainter`, once | 0.4 to 1 s |
| Pulse | Cart bar | Taps +; current runs along the bar | It was added | One gradient, once | 0.6 s |
| Rolling total | Cart, checkout, sizes | Changes a quantity; the total counts | See that the total changed | `TweenAnimationBuilder` | 0.4 s |
| Give way | Cards | Presses; the card gets a little smaller | It can be tapped | `AnimatedScale` .97 | 0.14 s |
| Light over shapes | Loading | Nothing | Working on it | `ShaderMask`, one pass | 1.1 s, then still |

### Ease of use (26 Dec 2026)

- **Save for later:** a heart on every card, row and product page. The list is in Home and Account. It is kept on
  the phone and cleared at log out, until the server has a place for it.
- **Share on WhatsApp:** on the product page. The message has no price, because trade prices are private.
- **+ button** next to the price. **Filters** go from small to large. The cart rounds the total to whole rupees.

### Product pictures

`design/pictures.py` draws them: flat 2D front views, no 3D (the owner's wish, 26 Dec 2026).
They stand in until the client sends photos. Then only `ProductShot` changes.
