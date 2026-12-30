const path = require('path');
const stylelintFormatter = require('stylelint-formatter-pretty');
const { transformContentUrlBase } = require('./helpers');
const { GitRevisionPlugin } = require('git-revision-webpack-plugin');
// [AI]
const fs = require('fs');

const brandProfile = process.env.BRAND_PROFILE || 'arrow-trader';
const brandProfilePath = path.resolve(__dirname, `../../../brands/${brandProfile}.json`);
if (!/^[a-z0-9-]+$/.test(brandProfile) || !fs.existsSync(brandProfilePath)) {
    throw new Error(`Unknown BRAND_PROFILE "${brandProfile}". Choose arrow-trader or matech-traders.`);
}
const brandConfig = JSON.parse(fs.readFileSync(brandProfilePath, 'utf8'));

const getCanonicalHost = () => `https://${brandConfig.brand_hostname.production}`;

const getSeoTemplateParams = () => {
    const seo = brandConfig.seo || {};
    const brand = brandConfig.brand_name;
    const description = seo.description || brandConfig.platform?.description || '';
    const default_title = seo.default_title || brandConfig.platform?.name || brand;
    const title_template = seo.title_template || `%s | ${brand}`;
    const page_title = title_template.includes('%s')
        ? title_template.replace('%s', default_title)
        : `${default_title} | ${brand}`;
    const canonical = getCanonicalHost();
    const og_image_path = seo.og_image || brandConfig.platform?.logo || brandConfig.brand_logo || '';
    const og_image = /^https?:\/\//i.test(og_image_path)
        ? og_image_path
        : `${canonical}/${String(og_image_path).replace(/^\//, '')}`;
    const logo_url = `${canonical}/${String(brandConfig.brand_logo || '').replace(/^\//, '')}`;

    const structured_data = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Organization',
                '@id': `${canonical}/#organization`,
                name: brand,
                url: canonical,
                logo: logo_url,
                description,
            },
            {
                '@type': 'WebSite',
                '@id': `${canonical}/#website`,
                name: brand,
                url: canonical,
                description,
                publisher: { '@id': `${canonical}/#organization` },
                inLanguage: String(seo.locale || 'en_US').replace('_', '-'),
            },
            {
                '@type': 'WebApplication',
                '@id': `${canonical}/#app`,
                name: brand,
                url: canonical,
                description,
                applicationCategory: 'FinanceApplication',
                operatingSystem: 'Web',
                offers: {
                    '@type': 'Offer',
                    price: '0',
                    priceCurrency: 'USD',
                },
                publisher: { '@id': `${canonical}/#organization` },
            },
        ],
    };

    return {
        page_title,
        seo_description: description,
        seo_keywords: seo.keywords || '',
        seo_robots: seo.robots || 'index, follow',
        seo_locale: seo.locale || 'en_US',
        seo_og_image: og_image,
        seo_og_image_alt: seo.og_image_alt || brand,
        seo_og_image_width: seo.og_image_width || '1200',
        seo_og_image_height: seo.og_image_height || '630',
        seo_twitter_card: seo.twitter_card || 'summary_large_image',
        seo_twitter_site: seo.twitter_site || '',
        structured_data: JSON.stringify(structured_data),
    };
};

const buildRobotsTxt = () => `User-agent: *
Allow: /
Disallow: /reports
Disallow: /positions
Disallow: /contract
Disallow: /endpoint
Disallow: /callback

Sitemap: ${getCanonicalHost()}/sitemap.xml
`;

const buildSitemapXml = () => {
    const canonical = getCanonicalHost();
    const lastmod = new Date().toISOString().slice(0, 10);
    const paths = brandConfig.seo?.sitemap || [{ path: '/', changefreq: 'weekly', priority: 1.0 }];
    const urls = paths
        .map(item => {
            const loc = `${canonical}${item.path === '/' ? '/' : item.path}`;
            return `    <url>
        <loc>${loc}</loc>
        <lastmod>${lastmod}</lastmod>
        <changefreq>${item.changefreq || 'weekly'}</changefreq>
        <priority>${Number(item.priority).toFixed(1)}</priority>
    </url>`;
        })
        .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
};
// [/AI]

const gitRevisionPlugin = new GitRevisionPlugin();

const copyConfig = base => {
    const patterns = [
        {
            from: path.resolve(__dirname, '../src/root_files/api/deployment-settings.php'),
            to: 'api/deployment-settings.php',
            toType: 'file',
        },
        {
            from: path.resolve(__dirname, '../src/root_files/api/data/.htaccess'),
            to: 'api/data/.htaccess',
            toType: 'file',
        },
        {
            from: brandProfilePath,
            to: 'api/deployment-defaults.json',
            toType: 'file',
            transform() {
                return JSON.stringify(
                    {
                        app_id: brandConfig.auth.oauth_app_id,
                        production_hostname: brandConfig.brand_hostname.production,
                        oauth_redirect_uri: brandConfig.auth.oauth_redirect_uri_production,
                        admin_login_id: brandConfig.deployment_admin_login_id || '',
                        brand_name: brandConfig.brand_name,
                        platform_name: brandConfig.platform.name,
                        brand_logo: brandConfig.brand_logo,
                        brand_logo_dark: brandConfig.brand_logo_dark || brandConfig.brand_logo,
                        platform_logo: brandConfig.platform.logo,
                        platform_description: brandConfig.platform.description,
                        brand_primary_color: brandConfig.colors.primary,
                        brand_accent_color: brandConfig.colors.tertiary,
                        seo_title: brandConfig.seo.default_title,
                        seo_description: brandConfig.seo.description,
                        oauth_scopes: brandConfig.auth.oauth_scopes || ['trade'],
                        launch_tagline: brandConfig.launch_screen?.tagline || brandConfig.platform.name,
                        launch_welcome: brandConfig.launch_screen?.welcome || `Welcome to ${brandConfig.brand_name}`,
                        launch_subtitle: brandConfig.launch_screen?.subtitle || brandConfig.platform.description,
                        launch_footer: brandConfig.launch_screen?.footer || '',
                    },
                    null,
                    2
                );
            },
        },
        {
            from: path.resolve(__dirname, '../../../node_modules/@deriv-com/smartcharts-champion/dist'),
            to: 'js/smartcharts/',
            globOptions: {
                ignore: ['**/NOTICES'],
            },
        },
        {
            from: path.resolve(__dirname, '../../../node_modules/@deriv-com/smartcharts-champion/dist/assets'),
            to: 'assets',
            globOptions: {
                ignore: ['**/NOTICES'],
            },
        },
        {
            from: path.resolve(__dirname, '../../../node_modules/@deriv/trader/dist/trader'),
            to: 'trader',
        },
        {
            from: path.resolve(__dirname, '../../../node_modules/@deriv/reports/dist/reports/js/'),
            to: 'reports/js',
        },
        {
            from: path.resolve(__dirname, '../../../node_modules/@deriv/reports/dist/reports/css/'),
            to: 'reports/css',
        },
        {
            from: path.resolve(__dirname, '../../../packages/bot/dist/bot'),
            to: 'bot',
            noErrorOnMissing: true,
        },
        {
            from: path.resolve(__dirname, '../../../node_modules/blockly/media'),
            to: 'bot/media',
            noErrorOnMissing: true,
        },
        { from: path.resolve(__dirname, '../scripts/CNAME'), to: 'CNAME', toType: 'file', noErrorOnMissing: true },
        {
            from: path.resolve(__dirname, '../src/public/.well-known/apple-app-site-association'),
            to: '.well-known/apple-app-site-association',
            toType: 'file',
        },
        {
            from: path.resolve(__dirname, '../src/public/.well-known/assetslinks.json'),
            to: '.well-known/assetlinks.json',
            toType: 'file',
        },
        {
            from: path.resolve(__dirname, '../src/public/.well-known/apple-app-site-association'),
            to: 'apple-app-site-association',
            toType: 'file',
        },
        {
            from: path.resolve(__dirname, '../src/public/.well-known/assetslinks.json'),
            to: 'assetlinks.json',
            toType: 'file',
        },
        { from: path.resolve(__dirname, '../src/root_files/custom404.html'), to: 'custom404.html', toType: 'file' },
        {
            from: path.resolve(__dirname, '../src/root_files/front-channel.html'),
            to: 'front-channel.html',
            toType: 'file',
        },
        { from: path.resolve(__dirname, '../src/root_files/.htaccess'), to: '.htaccess', toType: 'file' },
        {
            from: path.resolve(__dirname, '../src/root_files/robots.txt'),
            to: 'robots.txt',
            toType: 'file',
            transform() {
                return buildRobotsTxt();
            },
        },
        {
            from: path.resolve(__dirname, '../src/root_files/sitemap.xml'),
            to: 'sitemap.xml',
            toType: 'file',
            transform() {
                return buildSitemapXml();
            },
        },
        {
            from: path.resolve(__dirname, '../src/public/images/favicons/favicon.ico'),
            to: 'favicon.ico',
            toType: 'file',
        },
        { from: path.resolve(__dirname, '../src/public/images/favicons/'), to: 'public/images/favicons/' },
        {
            from: path.resolve(__dirname, '../src/public/images/common/static_images/'),
            to: 'public/images/common',
        },
        {
            from: path.resolve(__dirname, '../src/public/videos/'),
            to: 'public/videos',
            globOptions: {
                ignore: ['**/*.mp4', '**/*.webm'],
            },
        },
        {
            from: path.resolve(__dirname, '../src/public/images/common/callback_loader.gif'),
            to: 'public/images/common/callback_loader.gif',
        },
        {
            from: path.resolve(__dirname, '../src/public/images/common/logos/platform_logos/'),
            to: 'public/images/common/logos/platform_logos/',
        },
        {
            from: path.resolve(__dirname, '../src/templates/app/manifest.json'),
            to: 'manifest.json',
            toType: 'file',
            transform(content, transform_path) {
                // [AI]
                const manifest = JSON.parse(transformContentUrlBase(content, transform_path, base).toString());
                manifest.name = brandConfig.brand_name;
                manifest.short_name = brandConfig.brand_name;
                manifest.description = brandConfig.seo?.description || brandConfig.platform.description || '';
                if (brandConfig.colors?.primary) {
                    manifest.theme_color = brandConfig.colors.primary;
                    manifest.background_color = brandConfig.colors.primary;
                }
                return JSON.stringify(manifest, null, 4);
                // [/AI]
            },
        },
        // [AI]
        {
            from: path.resolve(__dirname, '../../../assets/brand'),
            to: 'brand',
            noErrorOnMissing: false,
        },
        // [/AI]
    ];

    return {
        patterns,
        options: {
            concurrency: 100,
        },
    };
};

const generateSWConfig = () => ({
    cleanupOutdatedCaches: true,
    exclude: [/\**/],
    runtimeCaching: [
        // Google Fonts stylesheets - long cache
        {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
                cacheName: 'google-fonts-stylesheets',
                expiration: {
                    maxEntries: 20,
                    maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                },
            },
        },
        // Google Fonts webfonts - long cache
        {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
                cacheName: 'google-fonts-webfonts',
                cacheableResponse: {
                    statuses: [0, 200],
                },
                expiration: {
                    maxEntries: 30,
                    maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                },
            },
        },
        // CDN resources (fonts, libraries) - try network first with timeout
        {
            urlPattern: /^https:\/\/(cdn\.jsdelivr\.net)\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
                cacheName: 'cdn-resources',
                expiration: {
                    maxEntries: 20,
                    maxAgeSeconds: 60 * 60 * 24, // 1 day
                },
            },
        },
        {
            urlPattern: /public\/images\/(?!.*favicons).*$/,
            handler: 'CacheFirst',
            options: {
                cacheName: 'assets',
                expiration: {
                    maxAgeSeconds: 60 * 60 * 24,
                },
            },
        },
        {
            urlPattern: ({ url }) => {
                return url.pathname.match(/^\/js\/(?!(.*((core\.[a-z_]*-json\.)|smartcharts))).*$/);
            },
            handler: 'CacheFirst',
            options: {
                cacheName: 'core-js-files',
                expiration: {
                    maxAgeSeconds: 60 * 60 * 24,
                },
            },
        },
        {
            urlPattern: ({ url }) => {
                return url.pathname.match(/^\/js\/(smartcharts)\//);
            },
            handler: 'CacheFirst',
            options: {
                cacheName: 'smartchart-files',
                expiration: {
                    maxAgeSeconds: 60 * 60 * 24,
                },
            },
        },
        {
            urlPattern: ({ url }) => {
                return url.pathname.match(/^\/css\//);
            },
            handler: 'CacheFirst',
            options: {
                cacheName: 'core-css-files',
                expiration: {
                    maxAgeSeconds: 60 * 60 * 24,
                },
            },
        },
        {
            urlPattern: /(trader|reports|bot)\//,
            handler: 'CacheFirst',
            options: {
                cacheName: 'packages-files',
                expiration: {
                    maxAgeSeconds: 60 * 60 * 24,
                },
            },
        },
    ],
    skipWaiting: true,
    clientsClaim: true,
});

const htmlOutputConfig = is_release => ({
    template: 'index.html',
    filename: 'index.html',
    // [AI]
    templateParameters: (compilation, assets, assetTags, options) => ({
        compilation,
        webpackConfig: compilation.options,
        htmlWebpackPlugin: {
            tags: assetTags,
            files: assets,
            options,
        },
        brand_name: brandConfig.brand_name,
        platform_name: brandConfig.platform.name,
        platform_description: brandConfig.seo?.description || brandConfig.platform.description || '',
        ...getSeoTemplateParams(),
        launch_tagline: brandConfig.launch_screen?.tagline || 'TRADING HUB',
        launch_welcome: brandConfig.launch_screen?.welcome || `Welcome to ${brandConfig.brand_name}`,
        launch_subtitle: brandConfig.launch_screen?.subtitle || brandConfig.platform.description || '',
        launch_footer: brandConfig.launch_screen?.footer || 'Preparing a seamless trading experience for you',
        launch_status_messages: JSON.stringify(brandConfig.launch_screen?.status_messages || ['Loading...']),
        brand_primary: brandConfig.colors?.primary || '#00e5c0',
        brand_accent: brandConfig.colors?.tertiary || '#ff4757',
        canonical_url: `https://${brandConfig.brand_hostname.production}`,
        theme_color: brandConfig.colors?.primary || '#000000',
        api_core_url: `https://${brandConfig.api_core.production}`,
        api_url: `https://${brandConfig.api.production}`,
        auth_url: brandConfig.auth.production,
    }),
    // [/AI]
    meta: is_release
        ? {
              versionMetaTAG: {
                  name: 'version',
                  content: gitRevisionPlugin.version(),
              },
          }
        : {},
    minify: !is_release
        ? false
        : {
              collapseWhitespace: true,
              removeComments: true,
              removeRedundantAttributes: true,
              useShortDoctype: true,
          },
});

const htmlInjectConfig = () => ({
    links: [
        {
            path: 'manifest.json',
            attributes: {
                rel: 'manifest',
                crossorigin: 'use-credentials',
            },
        },
        {
            path: 'favicon.ico',
            attributes: {
                rel: 'icon',
            },
        },
        ...[
            { name: 'favicon', rel: 'icon', size: '16' },
            { name: 'favicon', rel: 'icon', size: '32' },
            { name: 'favicon', rel: 'icon', size: '96' },
            { name: 'favicon', rel: 'icon', size: '160' },
            { name: 'favicon', rel: 'icon', size: '192' },
            { name: 'apple-touch-icon', size: '57' },
            { name: 'apple-touch-icon', size: '60' },
            { name: 'apple-touch-icon', size: '72' },
            { name: 'apple-touch-icon', size: '76' },
            { name: 'apple-touch-icon', size: '114' },
            { name: 'apple-touch-icon', size: '120' },
            { name: 'apple-touch-icon', size: '144' },
            { name: 'apple-touch-icon', size: '152' },
            { name: 'apple-touch-icon', size: '180' },
        ].map(({ name, rel, size }) => ({
            path: `public/images/favicons/${name}-${size}.png`,
            attributes: {
                rel: rel || name,
                sizes: `${size}x${size}`,
            },
        })),
    ],
    append: false,
});

const htmlPreloadConfig = () => ({
    rel: 'preload',
    include: 'initial',
    as(entry) {
        if (/\.css$/.test(entry)) return 'style';
        if (/\.woff$/.test(entry)) return 'font';
        return 'script';
    },
    fileWhitelist: [/\.css$/],
});

const cssConfig = () => ({
    filename: 'css/core.[name].[contenthash].main.css',
    chunkFilename: 'css/core.chunk.[name].[contenthash].css',
});

const stylelintConfig = () => ({
    configFile: path.resolve(__dirname, '../.stylelintrc.js'),
    formatter: stylelintFormatter,
    files: 'sass/**/*.s?(a|c)ss',
    failOnError: false, // Even though it's false, it will fail on error, and we need this to be false to display trace
});

module.exports = {
    copyConfig,
    htmlOutputConfig,
    htmlInjectConfig,
    htmlPreloadConfig,
    cssConfig,
    stylelintConfig,
    generateSWConfig,
};
