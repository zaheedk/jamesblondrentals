# src/seo

- Hamilton, Wellington, Christchurch and Auckland (West Auckland, Airport, Mt Wellington) pages take branch address, hours and common questions from `src/seo/branch-details.ts`, shown by `BranchDetails` and written into the initial HTML by `static-branch-html.ts`; one source keeps what visitors, Google and AI assistants read identical.
- Each city keeps one page per vehicle type; a merged address needs a 301 in `vercel.json`, an in-app forward and removal from `sitemap-routes.ts` together, or Google keeps indexing the duplicate.
- The first HTML of every listed page carries its own share tags (og:title, og:description, og:url) from `vite.config.ts`, and `PageSEO` removes those first copies once the page sets its own; a second description or canonical link gives search engines two answers.
