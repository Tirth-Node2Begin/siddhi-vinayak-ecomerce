# From Siddhi Vinayak's Instagram to the website and CRM

On 31 December 2026, a parallel SEO Browser review covered 12 public grid entries and seven reel previews on [@siddhi_vinayak_power_solutions](https://www.instagram.com/siddhi_vinayak_power_solutions/). The industrial fan reel appears in both views. The [profile](https://www.instagram.com/siddhi_vinayak_power_solutions/) describes industrial power work in Palsana, Surat, including switchyards, transformers, panels and earthing. Give a contractor two clear starting points on the home page, **Browse products** and **Request a site quote**.

The profile and several posts returned inconsistent link identifiers during review. Use the linked examples as leads and match them to the original posts before importing data. Confirm each SKU, specification, price, stock level, warranty and photo permission with staff before publication. Keep conflicting and unreadable details blank in drafts. See the [earlier business brief](info.md) for additional categories and services.

## How a lead becomes a product

A post is a lead: it says what the shop shows off, not what a product costs or which GST rate applies. A person reads the posts into a sheet, staff confirm the facts, and a script turns the confirmed rows into drafts in the CRM. Nothing in the website or the CRM reads Instagram.

```mermaid
flowchart LR
  post[Instagram post] -->|read by a person| sheet["leads.csv<br/>one row per product"]
  sheet -->|staff confirm HSN, GST, unit and facts| import["import-instagram.php"]
  import -->|confirmed rows only, once each| draft["Draft product<br/>not on the website"]
  draft -->|CRM: photo, variant, price, publish| live[Published product]
  live -->|next page load| home[Home page and product page]
```

1. Open `backend/database/instagram/leads.csv` in Excel. Each row has the facts of one post. `toConfirm` says what to check for it.
2. Fill in the empty cells of a row, and the day you confirmed it in `confirmedOn`. Save it as **CSV UTF-8**.
3. See what would happen, then do it. `--staff` is the email address of the staff member who confirms the facts. They need the permission `catalog.edit`.

   ```sh
   node scripts/local.mjs php backend/database/import-instagram.php --staff=<email> --check
   node scripts/local.mjs php backend/database/import-instagram.php --staff=<email>
   ```

4. Finish the draft in the CRM: photos we may use, variants with SKU and stock, and prices. Publish it there. It then shows among the newest products on the home page.

| Result of a row | Meaning |
|---|---|
| `imported` | There is a new draft |
| `skipped` | It was imported before. The product is left alone, whatever staff changed, published or archived since |
| `waiting` | Something is still to be filled in, or the category isn't in the CRM yet. The line says what |
| `invalid` | A cell has a mistake. The line says which. The other rows go on |
| `failed` | The database refused it, or something went wrong that nobody expected. Nothing of this row was saved. The rows before it are kept and listed |

A file with the wrong columns, with letters that are not UTF-8, or with a `"` that is never closed is refused as a whole. The message says which row to look at, and nothing is imported.

| Column | What goes in |
|---|---|
| `key` | A short name such as `ip66-led-flood-light`: small letters, digits and hyphens. **Never change it** after the import, or the row gives a second product |
| `sourceUrl` | The address of the post: `https://www.instagram.com/…` |
| `checkedOn`, `confirmedOn` | The day the post was read, and the day staff confirmed the facts: `2027-01-31` or `31-01-2027`, not in the future |
| `name`, `model`, `leadTime`, `shortDescription` | As in the product editor |
| `category` | The slug from the CRM |
| `brand` | The brand's slug, such as `finolex` or `schneider-electric` (the starter brands in [database.md §10](database.md)). The CRM has no page for brands, and a product's brand can't be changed there later. Leave it empty when the brand isn't in the table, and keep the word in the name |
| `unit` | `PIECE`, `METRE`, `COIL` or `SET` |
| `hsnCode`, `gstPercent` | From the supplier's invoice or the accountant, such as `940542` and `18`. No post says them, so never guess |
| `sellingMode` | `BUY_ONLINE` or `REQUEST_QUOTE` |
| `specs` | `Name=Value; Name=Value` |
| `toConfirm` | A note for staff. It isn't imported |

On 2 January 2027 the sheet has 11 rows and every one is waiting. Two of them, `ip66-led-flood-light` and `industrial-pedestal-fan`, show products that the demo shop already has; their `toConfirm` says so. Two posts have no row: [one](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhhWxl8iLy2/) shows the same surveillance drives again, the [other](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhZpGKdAdz7/) is advice on cooling. The categories `pumps` and `cctv-storage` have to be added in the CRM first.

The link to the post, the day and the staff member are kept in `product_sources` ([database.md §4](database.md)). The website's database user can't read that table, and a test watches over it. **Still to be done in the CRM:** show this link on the product editor. Until then it is only in the database.

## Local CRM review of 2 January 2027

The 22 supplied screenshots included five repeats, two views of the HRC fuse range and one service advert for transformer maintenance, testing and breaker servicing. The 3M cable kit and motion sensor already had photos. The Finolex FR house wire listing now uses the supplied wire photo in place of its grey placeholder.

In [Products → Drafts](http://localhost:3200/crm/products/?state=draft), 13 new local drafts have 14 photos. Both fuse photos belong to one listing. The batch also added the Pumps and CCTV Storage categories. These changes belong to the local database and media folder. The photo counts below describe the original demo seed.

**Before publication**, open each draft marked `TAX REVIEW REQUIRED`. Replace the demo GST rate of 0% and any `0000` HSN code. Check the two codes printed on the changeover switch and energy meter posts against supplier records too. Confirm ratings, packaging, photo rights, SKUs, stock and current prices. The prices printed on posters are for reference only.

Six leads already have local drafts. Search Products for the recessed light, distribution panel, surveillance drive, submersible pump, solar street light and house wire before importing the sheet again. These manually created drafts have no `product_sources` confirmation, so the CSV importer cannot detect them by source key.

## Photos for products we already have

Checked on 2 January 2027: the 24 newest posts and 7 reels, which is all that Instagram shows without an account. Older posts stay behind its sign-up page. Of the 30 products in the demo shop, 29 had no real photo: 28 showed a grey square with their name and one had nothing. A post was used only when it shows **the same product**, by its name, its model or its figures.

| Product | Post | Why it is the same |
|---|---|---|
| AGNI CRF60/A LED Flood Light | [DhewcDSgSUT](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhewcDSgSUT/) | Names the model. IP66 and 120° |
| Almonard Pedestal Air Circulator | [DhPUMb5Ab2f](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhPUMb5Ab2f/) | Names it, with the same table of sweep, watts and speed. The air delivery came from this table |
| RAW CRS70 LED Street Light | [DhR4f-nCE8S](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhR4f-nCE8S/), left pair | The text names both models, and the right pair is labelled DESIRE |
| DESIRE CRS100 LED Street Light | [DhR4f-nCE8S](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhR4f-nCE8S/), right pair | Labelled DESIRE |
| Crompton Microwave Motion Sensor | [DhpE0UkAYbd](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhpE0UkAYbd/) | The same range, time and light level. The post names no brand |
| 3M Cable Jointing Kit | [Dhrqx3zgeiL](https://www.instagram.com/siddhi_vinayak_power_solutions/p/Dhrqx3zgeiL/) | The 3M Scotchcast splicing kit. The post is about a range for 5 to 46 kV; our kit is for 1.1 kV |
| Siddhi Vinayak Industrial Air Cooler | [DhZpGKdAdz7](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhZpGKdAdz7/) | The only industrial cooler in the posts, on wheels like ours. The post doesn't name it, so staff should check |

The product was cut out of each post and put on white. Headlines, logos and pointer lines are gone; the product itself wasn't changed. The files are in `backend/database/demo/photos/`, named after the product's slug, and `seed-demo.php` uses them. To add one, save a square WebP there under the slug. A shop that already has data, the live one included, gets its photos in the CRM's product editor.

**On the live site** (2 January 2027): `crm-live/media/product-image/` and `website-live/media/product-image/` hold the photos under the names that the live database expects, so no row was changed. They are the 7 above and 19 **sample photos**. A sample shows the kind of product, not the article itself, and says "Sample photo" in the picture. Replace each one in the CRM's product editor as soon as there is a real photo.

- 17 samples come from the website's own photos in `storefront/public/images/`.
- The [meters](https://commons.wikimedia.org/w/index.php?curid=19892367) (CC0, the maker's name blurred) and the [tape](https://www.flickr.com/photos/140612216@N06/33979915805) (public domain) come from elsewhere.
- Without a photo: the Bharat Bijlee Induction Motor, the Philips CFL Flood Light, and "RDX", which was added in the live CRM and whose two uploads are missing.

**To confirm with the client:**

- **Brand.** The label in the flood light post reads "Crescent", and the one on the DESIRE street light looks like "Cranus". The catalogue has Crompton for the flood light and both street lights.
- **Watts.** The flood light in the photo is marked 50 W. The catalogue sells it with 60 W.
- **Air delivery.** The post prints "M/min". It is entered as m³/min, the usual unit for a fan.

**Looked alike, but not used:**

- The exhaust fans ([one](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhXCEFTgZnb/), [two](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhMvVPbgdVZ/)) are large belt-driven shutter fans without a brand. Ours are 230 to 450 mm Almonard and Crompton fans.
- The [starter cabinet](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhQbpO-gZ05/) stands on the floor. Our starter panel hangs on the wall, for 5 and 10 HP.
- The [distribution panel](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhhXA1GAUSz/) has another company's name plate.

**Still without a photo (22):**

| Category | Products |
|---|---|
| Wires & Cables | Finolex FR House Wire; Finolex FR-LSH Panel Wire; Finolex Flexible Cable, 3 Core; Polycab HFFR Wire; Polycab Solar DC Cable; Polycab Armoured Cable, 3.5 Core; Polycab Welding Cable (draft); 3M Vinyl Electrical Tape, Pack of 10 |
| Lighting | Crompton Solar LED Street Light; Philips LED Street Light; Crompton LED Flood Light; Philips LED High Bay Light (draft); Philips CFL Flood Light (archived) |
| Fans & Ventilation | Almonard Wall-mounted Air Circulator; Almonard Industrial Exhaust Fan; Crompton Industrial Exhaust Fan |
| Panels & Distribution | Siddhi Vinayak Three-phase Distribution Board; Siddhi Vinayak DOL Motor Starter Panel; Schneider Electric MCB, C Curve; Secure Three-phase Energy Meter; Yaskawa Variable Speed Drive; Bharat Bijlee Induction Motor |

The Schneider Electric Isolator (draft) isn't counted: on this PC it has a screenshot of 265 × 148 pixels that was added by hand, which is too small for the product page. A new demo shop has none for it.

## What buyers need to compare

The middle column describes social evidence. The last two columns propose website behavior and staff inputs. A field listed for collection requires a supplier sheet or staff confirmation.

| Family | Evidence | Website presentation | CRM data to collect |
|---|---|---|---|
| Retail lighting | [Pull-out recessed COB fittings](https://www.instagram.com/siddhi_vinayak_power_solutions/p/Dhmgl-NCJEn/) show single 7, 12 and 18 W and twin 2 × 12 and 2 × 18 W versions | Show one family card. Let the buyer select head count and watts per head, with a photo of the chosen fitting. | Head count and W per head as a valid pair per SKU, mounting, tilt, cut-out mm, beam angle, colour temperature K, finish and lumen output |
| Industrial and outdoor lighting | [Flood lights](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhewcDSgSUT/) mention IP66 and a 120° beam. [Solar lighting](https://www.instagram.com/siddhi_vinayak_power_solutions/reel/DgAoOmmAjl_/) shows multiple outputs and controls. | Separate mains and solar filters. Compare protection, beam and power. Give solar products a controls and battery section. | Supply type, W, K, IP rating, beam, mounting, sensor, remote, solar panel W, battery Wh, runtime conditions and documented warranty |
| Architectural lighting | [Flexible profile lighting](https://www.instagram.com/siddhi_vinayak_power_solutions/reel/DcgWv8fE04k/) for ceilings | Show installation photos and length options. Offer a quote for custom runs. | Profile dimensions, voltage, driver requirement, W/m, cut interval, finish, supplied length and selling unit |
| Pumps | [TEXMO submersible pumpsets](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhiUn7HgQ0H/) describe a 6-inch stainless assembly and water-lubricated motor | Show a duty chart and a sizing enquiry. Ask for head and flow. | Series, compatible bore diameter, motor power, phase, voltage, stages, material, lubrication, bearings, head in m, flow in L/min at that head, approved curve PDF |
| CCTV storage | [Surveillance drives](https://www.instagram.com/siddhi_vinayak_power_solutions/p/Dhj7YH9iICW/) and [continuous recording](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhhWxl8iLy2/) mention a 2–16 TB range | Use one family page for matching models. Offer only individually confirmed capacities. | Brand, series, exact manufacturer part number, capacity TB, interface, form factor, recorder compatibility, duty rating and warranty |
| Air movement and cooling | [Industrial pedestal fan](https://www.instagram.com/siddhi_vinayak_power_solutions/reel/DhhVKlcxXEm/), [exhaust fans](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhXCEFTgZnb/) and [cooling guidance](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhZpGKdAdz7/) | Let buyers choose circulation, extraction or cooling. Show sizing help for factories. | Fan type, sweep mm, mounting, airflow m³/h, power W, rpm, noise dB, voltage and phase. For cooling enquiries ask about floor area, height, heat sources and obstructions. |
| Wires and cables | [House wire](https://www.instagram.com/siddhi_vinayak_power_solutions/reel/DdMh-Z9DFzg/) shows a 90 m coil with several conductor sizes | Show cross-section, colour and pack length. Label prices per coil or per metre and show total length. | Conductor material, area mm², cores, insulation class, rated V, colour, coil length m, order increment, SKU and sale unit |
| Distribution panels | [Panel assembly](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhhXA1GAUSz/) and [HT/LT installation](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhcLm9fiP89/) cover wiring, testing, commissioning and maintenance | Show project photos, typical scope and a quote form for the site. Link an available standard cabinet separately. | Panel type, supply voltage, phases, rated current, enclosure rating, incomer, outgoing circuits, installation scope, commissioning, site and lead time |

## Which content belongs on which page

- **Home.** Lead with the industrial supply and contracting business. Place product categories, featured items, services and contact details within reach. Let a user start from an application such as factory ventilation or retail display lighting.
- **Categories and search.** Show photo, name, model, two relevant specifications, unit, eligible price or quote action and availability. Filter lighting by W, K and IP rating, wires by mm² and coil length, drives by TB, and fans by sweep and airflow. Use numeric comparisons within a common unit. Match filters on the same active variant.
- **Product details.** Show the selected combination beside the photo, then the full specification table, applications, included accessories, technical downloads, warranty and related services. Show **Add to cart** for eligible stocked selections and **Request a quote** for configurable work. Keep sold-out items visible with purchase disabled. Omit unknown public values.
- **Services and company.** Describe approved installation, testing, maintenance and consultation scope. Link switchyard, transformer and earthing work from Services. Use the [power-room design post](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhmgMU3iONp/) as editorial inspiration only. Publish completed projects with evidence and permission. Confirm business name, service area, hours, phone, email and map before release.
- **Editorial review.** The [reels grid](https://www.instagram.com/siddhi_vinayak_power_solutions/reels/) includes visual leads for a compressor and a cable price notice. Hold these for staff review. Ignore greetings, including the [holiday post](https://www.instagram.com/siddhi_vinayak_power_solutions/p/DhW9bFSgVsR/). Staff control live prices in the CRM. Use approved originals for photos and downloads.

## What the CRM already holds and what needs extending

| Staff task | Use existing data | Add or change |
|---|---|---|
| Identify the item | Product name, slug, model number, optional brand, category, descriptions, featured flag, unit, HSN and GST. The private source link, the day it was confirmed and by whom (`product_sources`) | Show the source link on the product editor. Store approved applications for browsing. Preserve optional brands and existing slugs. |
| Specify a family | Ordered product specifications, photos, alt text, variant image association and datasheet | Define category templates with stable keys, labels, type, canonical unit, allowed choices and filter visibility. Reuse existing name/value rows for display. Add typed values for numeric filters and separate model-specific documents where needed. |
| Configure a purchasable SKU | Unique SKU, label, option pairs, MRP, customer and retailer prices, active state and stock ledger | Treat options as actual combinations. Deduplicate equivalent sets. Keep model-specific performance data with the selected variant. Use a validated pack length and order increment where needed. |
| Publish | Existing publish, archive, permission and version checks | Default existing products to **Buy online**. Add **Request quote** and lead time to products. Keep existing price and variant requirements for online sales. Permit a quote listing with a verified scope, image and contact path. Enforce the mode in CRM validation, public queries, cart and checkout. |
| Describe services | Company settings and existing media storage | Add a service record with title, slug, scope, applications, service area, approved media, visibility and display order. Allow links to relevant products. Keep services outside the stock ledger. |
| Follow an enquiry | Link a signed-in buyer when available | Store reference, source page, product and variant or service, quantity and unit where relevant, snapshot of selected options, name, preferred contact, site locality, requirements, assignee, timestamps, staff notes and status. Use New, In progress, Quoted, Won and Closed. Keep contact details and notes staff-only. |

The current public catalogue requires a priced variant, and the existing editor enforces publication rules. Extend both together. A missing price on a regular product must never turn it into a quote automatically. For quote requests, collect just the inputs that help staff respond. A buyer can choose **Need help sizing** when head, flow or electrical ratings are unknown.

## Trial records for acceptance testing

Use synthetic SKUs and prices. A single 18 W light and a twin 12 W fitting must never match a search for twin 18 W together. A buyer selecting two 90 m coils should see two coils and 180 m total. A 2–16 TB marketing range must yield only the capacities staff actually entered. An enquiry for an LT panel must reach the CRM with its site and scope and leave inventory unchanged.

See the [implementation prompt](storefront-integration-prompt.md) for API ownership, cutover and end-to-end verification.
