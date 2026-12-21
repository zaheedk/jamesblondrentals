import { branchAddress, branchFaqsForPath, branchForPath, branchJsonLd } from './branch-details';

const SITE_URL = 'https://www.jamesblond.co.nz';

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

/** Branch structured data for the page head; empty for pages without a branch. */
export const staticBranchHead = (path: string): string => {
  const data = branchJsonLd(path);
  if (!data) return '';
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
};

/** Branch address, hours, links and questions for the initial page body. */
export const staticBranchBody = (path: string): string => {
  const branch = branchForPath(path);
  if (!branch) return '';
  const links = [...branch.vehiclePages, { label: `${branch.city} branch contact details`, path: branch.contactPath }]
    .filter(link => link.path !== path)
    .map(link => `<li><a href="${SITE_URL}${link.path}">${escapeHtml(link.label)}</a></li>`)
    .join('');
  const faqs = branchFaqsForPath(path)
    .map(faq => `<h3>${escapeHtml(faq.question)}</h3><p>${escapeHtml(faq.answer)}</p>`)
    .join('');
  return (
    `<section><h2>${escapeHtml(branch.name)}</h2>` +
    `<p>Address: ${escapeHtml(branchAddress(branch))}. Phone: ${escapeHtml(branch.phoneDisplay)}. Opening hours: ${escapeHtml(branch.hoursText)}.</p>` +
    `<ul>${links}</ul></section>` +
    `<section><h2>${escapeHtml(branch.city)} hire questions</h2>${faqs}</section>`
  );
};
