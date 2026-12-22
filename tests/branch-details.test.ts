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

describe('merged Hamilton, Wellington and Christchurch pages', () => {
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
    '/small-truck-hire-christchurch': '/truck-hire-christchurch',
    '/central-christchurch-truck-hire': '/truck-hire-christchurch',
    '/central-christchurch-van-hire': '/van-hire-christchurch',
    '/christchurch-minibus-hire': '/12-seater-van-hire-christchurch',
    '/central-christchurch-car-hire': '/car-hire-christchurch',
    '/furniture-truck-hire-auckland': '/auckland-truck-rentals-hire',
    '/moving-truck-hire-auckland': '/auckland-truck-rentals-hire',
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

  it('gives each Christchurch page its own branch address and names the other branch', () => {
    const central = staticBranchBody('/truck-hire-christchurch');
    expect(central).toContain('515 Moorhouse Avenue, Waltham, Christchurch 8011');
    expect(central).toContain('25 Logistics Drive, Harewood');
    expect(central).toContain('Only the 19–20m³ truck requires a Class 2 licence');
    const airport = branchJsonLd('/airport/christchurch')!;
    expect((airport.address as { streetAddress: string }).streetAddress).toBe('25 Logistics Drive');
    expect((airport.openingHoursSpecification as { dayOfWeek: string[] }[])[0].dayOfWeek).toHaveLength(7);
  });

  it('gives each Auckland branch its own address and keeps trucks out of Mt Wellington', () => {
    const west = staticBranchBody('/auckland-truck-rentals-hire');
    expect(west).toContain('4004 Great North Road, Glen Eden, Auckland 0602');
    expect(west).toContain('Only the 19–20m³ truck requires a Class 2 licence');
    expect(staticBranchBody('/auckland-airport-car-rentals')).toContain('203 Kirkbride Road, Māngere, Auckland 2022');
    const east = staticBranchBody('/car-van-hire-east-auckland');
    expect(east).toContain('6C McLennan Road, Mt Wellington, Auckland.');
    expect(east).toContain('cars and vans only');
    expect(east).not.toMatch(/truck hire in Auckland\?/);
    // Commercial vehicles are never returned to an airport branch.
    expect(staticBranchBody('/auckland-airport-cargo-van-rentals-hire')).not.toContain('returned to the Māngere branch');
  });

  it('adds nothing to pages without a branch', () => {
    expect(staticBranchBody('/truck-hire')).toBe('');
    expect(branchJsonLd('/')).toBeUndefined();
  });
});
