## Project scope and search

- Read [AGENTS.local.md](AGENTS.local.md) when present for the current working scope.
- Each page may have at most one search bar. Ctrl+K opens it. In the CRM, place search below the title and group all list filters under one Filters button to its right. The dashboard keeps its top-bar search.

## Website design

- The company's colours are white and red. Every major part of the website uses them: header, hero, buttons, cards, menus and footer. Take the colours from the tokens in `storefront/src/app/globals.css`. The values and the few exceptions, such as product photos, are in [docs/color-theme.md](docs/color-theme.md).
- The home page opens with a hero that shows one real product. It is the newest product, or the most sold of the last day, week, month or of all time.
- Staff choose which of these it is in the CRM under Settings, Website. Keep the choice and the product out of the website's code.
- The order of the home page is fixed: hero, products directly below it, categories below the products, then everything else.

## Database and API ownership

- Use one shared MySQL database for the website and CRM in each environment. MariaDB is supported under the compatibility rules in [docs/database.md](docs/database.md). Use the same migration history for both PHP APIs and isolated test databases for automated tests.
- SQLite is prohibited throughout the project, including development, tests, fixtures, scripts, demos and fallback storage. Remove legacy dependencies when replacing their callers. Leave old database files untouched.
- The website calls the website API and the CRM calls the staff API. Each backend owns its routes, sessions and permissions. Share database-backed business rules across the two APIs.

## Handling credentials

- Keep credentials out of tool output, transcripts and logs. Use tracked source files for searches. Exclude local settings, `.env*`, `.local/`, uploads and logs from content searches.
- When a check needs local credentials, read them inside the process and return only a status or count. Use synthetic values in tests. Apply the same rules to delegated reviews.

## Project documentation

- Review and update all relevant Markdown files alongside project changes. Preserve unrelated content.
- Use fenced `mermaid` code blocks for all diagrams in project Markdown, including architecture, workflows, relationships and page layouts. Convert ASCII and Unicode text diagrams when you find them. Check that each diagram renders and matches the surrounding documentation.
