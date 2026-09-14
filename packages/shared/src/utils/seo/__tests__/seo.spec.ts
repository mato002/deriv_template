import { applyDocumentSeo, formatPageTitle, getCanonicalUrl, getOgImageUrl } from '../seo';

describe('SEO helpers', () => {
    it('formats the page title with the brand template', () => {
        expect(formatPageTitle('Bot Builder')).toBe('Bot Builder | Matech traders');
        expect(formatPageTitle('')).toBe('Online Trading Platform | Matech traders');
    });

    it('builds canonical URLs from the brand hostname', () => {
        expect(getCanonicalUrl('/')).toBe('https://deriv.zhengkyc.com/');
        expect(getCanonicalUrl('/dashboard')).toBe('https://deriv.zhengkyc.com/dashboard');
        expect(getCanonicalUrl('/bot/')).toBe('https://deriv.zhengkyc.com/bot');
    });

    it('builds an absolute Open Graph image URL', () => {
        expect(getOgImageUrl()).toBe('https://deriv.zhengkyc.com/brand/og-image.png');
    });

    it('updates document title and meta tags', () => {
        applyDocumentSeo({
            title: 'Digit Analyser',
            description: 'Scan last digits on Volatility markets.',
            pathname: '/analyser',
        });

        expect(document.title).toBe('Digit Analyser | Matech traders');
        expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(
            'Scan last digits on Volatility markets.'
        );
        expect(document.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(
            'https://deriv.zhengkyc.com/analyser'
        );
        expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
            'https://deriv.zhengkyc.com/analyser'
        );
        expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index, follow');
    });

    it('sets noindex on private routes', () => {
        applyDocumentSeo({
            title: 'Reports',
            indexable: false,
            pathname: '/reports',
        });

        expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
    });
});
