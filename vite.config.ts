
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
import { componentTagger } from "lovable-tagger";
import type { ConfigEnv, UserConfig, ViteDevServer } from 'vite';
import { sitemapRoutes } from './src/sitemap-routes';
import { staticPageMetadata } from './src/seo/static-page-metadata';
import { staticBranchBody, staticBranchHead } from './src/seo/static-branch-html';

const SITE_URL = 'https://www.jamesblond.co.nz';

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

const upsertHeadTag = (html: string, selector: RegExp, replacement: string) =>
  selector.test(html) ? html.replace(selector, replacement) : html.replace('</head>', `    ${replacement}\n  </head>`);

const injectStaticSeo = (html: string, pathname: string) => {
  const metadata = staticPageMetadata.find(route => route.path === pathname);
  if (!metadata) return html;

  const title = escapeHtml(metadata.title);
  const description = escapeHtml(metadata.description);
  const canonical = `${SITE_URL}${metadata.path}`;
  const heading = escapeHtml(metadata.heading);
  const body = escapeHtml(metadata.body);

  let output = html;
  output = upsertHeadTag(output, /<title>.*?<\/title>/s, `<title>${title}</title>`);
  output = upsertHeadTag(output, /<meta name="description" content=".*?"\s*\/>/s, `<meta name="description" content="${description}" />`);
  output = upsertHeadTag(output, /<link rel="canonical" href=".*?"\s*\/>/s, `<link rel="canonical" href="${canonical}" />`);
  // Share tags must name the same page as the canonical link, or previews and crawlers see the homepage.
  output = upsertHeadTag(output, /<meta property="og:title" content=".*?"\s*\/>/s, `<meta property="og:title" content="${title}" />`);
  output = upsertHeadTag(output, /<meta property="og:description" content=".*?"\s*\/>/s, `<meta property="og:description" content="${description}" />`);
  output = upsertHeadTag(output, /<meta property="og:url" content=".*?"\s*\/>/s, `<meta property="og:url" content="${canonical}" />`);
  output = upsertHeadTag(output, /<meta name="twitter:title" content=".*?"\s*\/>/s, `<meta name="twitter:title" content="${title}" />`);
  output = upsertHeadTag(output, /<meta name="twitter:description" content=".*?"\s*\/>/s, `<meta name="twitter:description" content="${description}" />`);
  const branchHead = staticBranchHead(metadata.path);
  if (branchHead) output = output.replace('</head>', `    ${branchHead}\n  </head>`);
  output = output.replace('<div id="root"></div>', `<div id="root"><main class="seo-prerender" aria-label="${heading}"><h1>${heading}</h1><p>${body}</p>${staticBranchBody(metadata.path)}</main></div>`);
  return output;
};

function sitemapPlugin() {
  return {
    name: 'generate-sitemap',
    buildStart() {
      const urls = sitemapRoutes.map(route => `  <url>
    <loc>${SITE_URL}${route.path}</loc>
    <priority>${route.priority.toFixed(1)}</priority>
    <changefreq>${route.changefreq}</changefreq>
  </url>`).join('\n');
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>\n`;
      fs.writeFileSync(path.resolve(__dirname, 'public/sitemap.xml'), sitemap, 'utf-8');
      console.log(`✅ Sitemap generated with ${sitemapRoutes.length} URLs`);
    }
  };
}

function devStaticSeoPlugin() {
  return {
    name: 'dev-static-seo-html',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = new URL(req.url || '/', 'http://localhost').pathname;
        const acceptsHtml = req.headers.accept?.includes('text/html');
        const hasStaticSeo = staticPageMetadata.some(route => route.path === pathname);

        if (!acceptsHtml || !hasStaticSeo) {
          next();
          return;
        }

        const template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        const transformed = await server.transformIndexHtml(pathname, injectStaticSeo(template, pathname));
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html');
        res.end(transformed);
      });
    },
  };
}

function staticSeoBuildPlugin() {
  return {
    name: 'build-static-seo-html',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const appHtmlPath = path.join(distDir, 'index.html');

      if (!fs.existsSync(appHtmlPath)) return;

      const appHtml = fs.readFileSync(appHtmlPath, 'utf-8');

      for (const metadata of staticPageMetadata) {
        const routeDir = metadata.path === '/' ? distDir : path.join(distDir, metadata.path.replace(/^\//, ''));
        fs.mkdirSync(routeDir, { recursive: true });
        fs.writeFileSync(path.join(routeDir, 'index.html'), injectStaticSeo(appHtml, metadata.path), 'utf-8');
      }

      console.log(`✅ Static SEO HTML generated for ${staticPageMetadata.length} public routes`);
    },
  };
}

export default defineConfig(({ mode }: ConfigEnv): UserConfig => ({
  server: {
    host: "::",
    port: 8080,

  },
  plugins: [
    react(),
    sitemapPlugin(),
    devStaticSeoPlugin(),
    staticSeoBuildPlugin(),
    mode === 'development' && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom"],
  },
}));
