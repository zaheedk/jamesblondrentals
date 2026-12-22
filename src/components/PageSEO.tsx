import { useEffect } from 'react';
import { Helmet } from 'react-helmet-async';

interface PageSEOProps {
  title: string;
  description: string;
  canonical?: string;
  noindex?: boolean;
  ogImage?: string;
  ogType?: string;
}

const SITE_URL = 'https://www.jamesblond.co.nz';
const DEFAULT_OG_IMAGE = `${SITE_URL}/lovable-uploads/6213906e-4949-494b-b006-8d6e516cdd9a.png`;

// Tags written into the first HTML. Once a page sets its own, the first copies
// are removed so a page never carries two descriptions or two canonical links.
const STATIC_TAGS = [
  'meta[name="description"]',
  'meta[property="og:title"]',
  'meta[property="og:description"]',
  'meta[property="og:type"]',
  'meta[property="og:image"]',
  'meta[name="twitter:title"]',
  'meta[name="twitter:description"]',
];
const STATIC_URL_TAGS = ['link[rel="canonical"]', 'meta[property="og:url"]'];

const PageSEO = ({ title, description, canonical, noindex, ogImage, ogType = 'website' }: PageSEOProps) => {
  useEffect(() => {
    const selectors = canonical ? [...STATIC_TAGS, ...STATIC_URL_TAGS] : STATIC_TAGS;
    document.head
      .querySelectorAll(selectors.map((selector) => `${selector}:not([data-rh])`).join(','))
      .forEach((tag) => tag.remove());
  }, [canonical]);

  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      {canonical && <link rel="canonical" href={`${SITE_URL}${canonical}`} />}
      {noindex && <meta name="robots" content="noindex, nofollow" />}

      {/* Open Graph */}
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content={ogType} />
      {canonical && <meta property="og:url" content={`${SITE_URL}${canonical}`} />}
      <meta property="og:image" content={ogImage || DEFAULT_OG_IMAGE} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
    </Helmet>
  );
};

export default PageSEO;
