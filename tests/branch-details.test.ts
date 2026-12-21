import { describe, expect, it } from 'bun:test';
import fs from 'fs';
import path from 'path';
import { branchFaqsForPath, branchJsonLd } from '../src/seo/branch-details';
import { staticBranchBody } from '../src/seo/static-branch-html';
import { sitemapRoutes } from '../src/sitemap-routes';

const vercel = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf-8')) as {
  redirects: { source: string; destination: string; statusCode: number }[];
};
const forward = (source: string) => vercel.redirects.find((r) => r.source === source);

describe('merged Hamilton and Wellington pages', () => {
  const merged: Record<string, string> = {
    '/hamilton-truck-rentals-hire': '/truck-hire-hamilton',
    '/furniture-truck-hire-hamilton': '/truck-hire-hamilton',
    '/moving-truck-hire-hamilton': '/truck-hire-hamilton',
    '/wellington-10-12-seat-van-minibus-rental': '/12-seater-van-hire-wellington',
    '/wellington-minibus-hire': '/12-seater-van-hire-wellington',
    '/minibus-hire-wellington': '/12-seater-van-hire-wellington',
    '/wellington-minibus-hire-cbd': '/12-seater-van-hire-wellington',
    '/moving-truck-hire-wellington': '/truck-hire-wellington',
    '/furniture-truck-hire-wellington': '/truck-hire-wellington',
    '/small-truck-hire-wellington': '/truck-hire-wellington',
    '/moving-van-hire-wellington': '/van-hire-wellington',
  };

  it('forwards every merged address permanently to a page that is still listed', () => {
    const listed = new Set(sitemapRoutes.map((route) => route.path));
    for (const [source, destination] of Object.entries(merged)) {
      expect(forward(source)).toEqual({ source, destination, statusCode: 301 });
      expect(listed.has(source)).toBe(false);
      expect(listed.has(destination)).toBe(true);
    }
  });

  it('never forwards to an address that is itself forwarded', () => {
    const sources = new Set(vercel.redirects.map((r) => r.source));
    for (const destination of Object.values(merged)) expect(sources.has(destination)).toBe(false);
  });
});

describe('branch details', () => {
  it('states the truck licence rule without asking customers to confirm it', () => {
    const answers = branchFaqsForPath('/truck-hire-hamilton').map((faq) => faq.answer).join(' ');
    expect(answers).toContain('up to 18m³');
    expect(answers).toContain('Only the 19–20m³ truck requires a Class 2 licence');
    expect(answers).not.toMatch(/confirm/i);
  });

  it('offers same-day pickup at both branches', () => {
    for (const page of ['/truck-hire-hamilton', '/van-hire-wellington']) {
      expect(branchFaqsForPath(page).some((faq) => faq.answer.startsWith('Yes. Same-day pickup is available'))).toBe(true);
    }
  });

  it('keeps Wellington city closed on Sundays and Hamilton open seven days', () => {
    const days = (page: string) =>
      (branchJsonLd(page)!.openingHoursSpecification as { dayOfWeek: string[] }[])[0].dayOfWeek;
    expect(days('/contact/wellington')).not.toContain('Sunday');
    expect(days('/contact/hamilton')).toContain('Sunday');
    expect(staticBranchBody('/truck-hire-wellington')).toContain('no Sunday pickups or returns');
  });

  it('quotes the school minibus rate and the midweek discount as the owner set them', () => {
    expect(staticBranchBody('/12-seater-van-hire-wellington')).toContain('flat $210 per day');
    expect(staticBranchBody('/truck-hire-hamilton')).toContain('50% off the hire rate Monday to Thursday for hires of four hours or more');
  });

  it('adds nothing to pages without a branch', () => {
    expect(staticBranchBody('/truck-hire')).toBe('');
    expect(branchJsonLd('/')).toBeUndefined();
  });
});
