# src/seo

- Hamilton, Wellington and Christchurch city pages take branch address, hours and common questions from `src/seo/branch-details.ts`, shown by `BranchDetails` and written into the initial HTML by `static-branch-html.ts`; one source keeps what visitors, Google and AI assistants read identical.
- Each city keeps one page per vehicle type; a merged address needs a 301 in `vercel.json`, an in-app forward and removal from `sitemap-routes.ts` together, or Google keeps indexing the duplicate.
