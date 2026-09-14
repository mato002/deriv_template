import { getBrandName, getBrandUrl, getSeoConfig } from '../brand';

export type TApplyDocumentSeo = {
    title?: string;
    description?: string;
    indexable?: boolean;
    pathname?: string;
};

const getCanonicalOrigin = () => getBrandUrl().replace(/\/$/, '');

export const formatPageTitle = (page_title?: string) => {
    const seo = getSeoConfig();
    const title = page_title?.trim() || seo.default_title;
    if (seo.title_template.includes('%s')) {
        return seo.title_template.replace('%s', title);
    }
    return `${title} | ${getBrandName()}`;
};

export const getCanonicalUrl = (pathname?: string) => {
    const origin = getCanonicalOrigin();
    const raw_path = pathname ?? (typeof window === 'undefined' ? '/' : window.location.pathname);
    const path = raw_path || '/';
    if (path === '/') {
        return `${origin}/`;
    }
    return `${origin}${path.replace(/\/$/, '')}`;
};

export const getOgImageUrl = () => {
    const { og_image } = getSeoConfig();
    if (!og_image) return '';
    if (/^https?:\/\//i.test(og_image)) return og_image;
    return `${getCanonicalOrigin()}/${og_image.replace(/^\//, '')}`;
};

const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
    if (typeof document === 'undefined' || !content) return;
    let element = document.head.querySelector(`meta[${attr}="${key}"]`);
    if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attr, key);
        document.head.appendChild(element);
    }
    element.setAttribute('content', content);
};

const upsertLink = (rel: string, href: string) => {
    if (typeof document === 'undefined' || !href) return;
    let element = document.head.querySelector(`link[rel="${rel}"]`);
    if (!element) {
        element = document.createElement('link');
        element.setAttribute('rel', rel);
        document.head.appendChild(element);
    }
    element.setAttribute('href', href);
};

export const applyDocumentSeo = ({ title, description, indexable = true, pathname }: TApplyDocumentSeo = {}) => {
    if (typeof document === 'undefined') return;

    const seo = getSeoConfig();
    const page_title = formatPageTitle(title);
    const page_description = description?.trim() || seo.description;
    const canonical_url = getCanonicalUrl(pathname);
    const robots = indexable ? seo.robots : 'noindex, nofollow';

    document.title = page_title;
    upsertMeta('name', 'description', page_description);
    upsertMeta('name', 'robots', robots);
    upsertMeta('property', 'og:title', page_title);
    upsertMeta('property', 'og:description', page_description);
    upsertMeta('property', 'og:url', canonical_url);
    upsertMeta('name', 'twitter:title', page_title);
    upsertMeta('name', 'twitter:description', page_description);
    upsertLink('canonical', canonical_url);
};
