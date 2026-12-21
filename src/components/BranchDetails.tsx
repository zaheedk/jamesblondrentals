import { Link } from 'react-router-dom';
import { MapPin, Phone, Clock } from 'lucide-react';
import JsonLd from '@/components/JsonLd';
import { branchAddress, branchFaqsForPath, branchForPath, branchJsonLd } from '@/seo/branch-details';

interface Props {
  path: string;
  /** Leave off on pages that already publish their own branch details. */
  structuredData?: boolean;
}

export default function BranchDetails({ path, structuredData = false }: Props) {
  const branch = branchForPath(path);
  if (!branch) return null;
  const faqs = branchFaqsForPath(path);
  const jsonLd = branchJsonLd(path);
  const links = [...branch.vehiclePages, { label: `${branch.city} branch details`, path: branch.contactPath }].filter(
    (link) => link.path !== path,
  );

  return (
    <section className="border-t border-border bg-muted/30 py-12 md:py-16" aria-labelledby="branch-details-heading">
      {structuredData && jsonLd && <JsonLd data={jsonLd} />}
      <div className="container mx-auto max-w-5xl px-6">
        <h2 id="branch-details-heading" className="text-2xl font-semibold md:text-3xl">
          {branch.name} — {branch.suburb} branch
        </h2>
        <dl className="mt-6 grid gap-6 sm:grid-cols-3">
          <div className="flex gap-3">
            <MapPin className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <dt className="font-medium">Address</dt>
              <dd className="text-muted-foreground">{branchAddress(branch)}</dd>
            </div>
          </div>
          <div className="flex gap-3">
            <Clock className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <dt className="font-medium">Opening hours</dt>
              <dd className="text-muted-foreground">{branch.hoursText}</dd>
            </div>
          </div>
          <div className="flex gap-3">
            <Phone className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <dt className="font-medium">Phone</dt>
              <dd>
                <a href={`tel:${branch.phoneDisplay.replace(/\s/g, '')}`} className="text-muted-foreground hover:text-primary">
                  {branch.phoneDisplay}
                </a>
              </dd>
            </div>
          </div>
        </dl>

        <h3 className="mt-10 text-xl font-semibold">{branch.city} hire questions</h3>
        <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-2">
          {faqs.map((faq) => (
            <div key={faq.question}>
              <h4 className="text-base font-semibold">{faq.question}</h4>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{faq.answer}</p>
            </div>
          ))}
        </div>

        <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-6">
          {links.map((link) => (
            <li key={link.path}>
              <Link to={link.path} className="text-sm font-medium text-primary hover:underline">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
