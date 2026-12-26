## Handling credentials

- Keep credentials out of tool output, transcripts and logs. Use tracked source files for searches. Exclude local settings, `.env*`, `.local/`, uploads and logs from content searches.
- When a check needs local credentials, read them inside the process and return only a status or count. Use synthetic values in tests. Apply the same rules to delegated reviews.

## Project documentation

- Review and update all relevant Markdown files alongside project changes. Preserve unrelated content.
- Use fenced `mermaid` code blocks for all diagrams in project Markdown, including architecture, workflows, relationships and page layouts. Convert ASCII and Unicode text diagrams when you find them. Check that each diagram renders and matches the surrounding documentation.
