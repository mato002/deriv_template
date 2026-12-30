// eslint-disable-next-line import/no-relative-packages
import config_data from '../../../../../brand.config.json';
import { appendLangParam } from '../url/helpers';

type RuntimeDeploymentSettings = {
    app_id?: string;
    oauth_client_id?: string;
    production_hostname?: string;
    oauth_redirect_uri?: string;
    brand_name?: string;
    platform_name?: string;
    brand_logo?: string;
    brand_logo_dark?: string;
    platform_logo?: string;
    platform_description?: string;
    brand_primary_color?: string;
    brand_accent_color?: string;
    seo_title?: string;
    seo_description?: string;
    oauth_scopes?: string[];
};

const getRuntimeSettings = (): RuntimeDeploymentSettings =>
    typeof window === 'undefined'
        ? {}
        : ((window as Window & { traderDeploymentSettings?: RuntimeDeploymentSettings }).traderDeploymentSettings ??
          {});

export const getBrandDomain = (): string => {
    const configured_domain = getRuntimeSettings().production_hostname || config_data.brand_hostname.production;
    return configured_domain.replace(/^www\./, '');
};

export const getBrandName = () => {
    return getRuntimeSettings().brand_name || config_data.brand_name;
};

export const getBrandLogo = () => {
    return getRuntimeSettings().brand_logo || config_data.brand_logo;
};

export const getBrandAssetUrl = (asset: string): string =>
    /^https:\/\//i.test(asset) ? asset : `/${asset.replace(/^\/+/, '')}`;

/**
 * Runtime production check based on window.location.hostname.
 * Matches against the configured brand_hostname.production value.
 */
export const isProduction = (): boolean => {
    if (typeof window === 'undefined') return false;
    const hostname = window.location.hostname.replace(/^www\./, '');
    const production_hostname = String(
        getRuntimeSettings().production_hostname || config_data.brand_hostname.production
    ).replace(/^www\./, '');
    return hostname === production_hostname;
};

export const getBrandHostname = () => {
    const hostname = isProduction()
        ? getRuntimeSettings().production_hostname || config_data.brand_hostname.production
        : config_data.brand_hostname.staging;
    return substituteDerivDomain(hostname);
};

export const getBrandUrl = () => {
    const hostname = isProduction()
        ? getRuntimeSettings().production_hostname || config_data.brand_hostname.production
        : config_data.brand_hostname.staging;
    return `https://${substituteDerivDomain(hostname)}`;
};

export const getBrandHomeUrl = (language?: string) => {
    const baseUrl = `${getBrandUrl()}/home`;
    return appendLangParam(baseUrl, language);
};

export const getBrandLoginUrl = (language?: string) => {
    const baseUrl = `${getBrandUrl()}/login`;
    return appendLangParam(baseUrl, language);
};

export const getBrandSignupUrl = (language?: string) => {
    const baseUrl = `${getBrandUrl()}/signup`;
    return appendLangParam(baseUrl, language);
};

export const getPlatformName = () => {
    return getRuntimeSettings().platform_name || config_data.platform.name;
};

export const getPlatformLogo = () => {
    return getRuntimeSettings().platform_logo || config_data.platform.logo;
};

// [AI]
export const getBrandLogoDark = (): string => {
    return getRuntimeSettings().brand_logo_dark ?? config_data.brand_logo_dark ?? config_data.brand_logo;
};

export const getPlatformDescription = (): string => {
    return (
        getRuntimeSettings().platform_description ??
        ((config_data.platform as Record<string, unknown>).description as string) ??
        ''
    );
};

export const getRuntimeBrandColors = () => ({
    primary: getRuntimeSettings().brand_primary_color,
    accent: getRuntimeSettings().brand_accent_color,
});

export type TBrandSeoSitemapEntry = {
    path: string;
    changefreq: string;
    priority: number;
};

export type TBrandSeoConfig = {
    default_title: string;
    title_template: string;
    description: string;
    keywords: string;
    og_image: string;
    og_image_alt: string;
    og_image_width: string;
    og_image_height: string;
    twitter_card: string;
    twitter_site: string;
    locale: string;
    robots: string;
    sitemap: TBrandSeoSitemapEntry[];
};

export const getSeoConfig = (): TBrandSeoConfig => {
    const seo = ((config_data as Record<string, unknown>).seo as Partial<TBrandSeoConfig> | undefined) ?? {};
    const runtime = getRuntimeSettings();
    const description = seo.description || getPlatformDescription();

    return {
        default_title: runtime.seo_title || seo.default_title || getPlatformName(),
        title_template: runtime.brand_name ? `%s | ${getBrandName()}` : seo.title_template || `%s | ${getBrandName()}`,
        description: runtime.seo_description || description,
        keywords: seo.keywords || '',
        og_image: seo.og_image || getPlatformLogo(),
        og_image_alt: runtime.brand_name
            ? `${getBrandName()} — ${description}`
            : seo.og_image_alt || `${getBrandName()} — ${description}`,
        og_image_width: seo.og_image_width || '1200',
        og_image_height: seo.og_image_height || '630',
        twitter_card: seo.twitter_card || 'summary_large_image',
        twitter_site: seo.twitter_site || '',
        locale: seo.locale || 'en_US',
        robots: seo.robots || 'index, follow',
        sitemap: Array.isArray(seo.sitemap) ? seo.sitemap : [],
    };
};

export const getAppId = (): number => {
    const app_id = (config_data as Record<string, unknown> & typeof config_data).app_id as
        | { staging: number; production: number }
        | undefined;
    if (!app_id) return 16929;
    return isProduction() ? app_id.production : app_id.staging;
};

/**
 * Legacy Deriv OAuth used by third-party platforms (Epictraders, etc.).
 * After login, Deriv redirects to the Website URL registered on this app_id
 * with ?acct1=&token1=&cur1=
 */
export const getLegacyOAuthAuthorizeUrl = (): string => {
    return `https://oauth.deriv.com/oauth2/authorize?app_id=${getAppId()}`;
};
// [/AI]

export const getDomainName = () => {
    if (typeof window === 'undefined') return '';
    const hostname = window.location.hostname;
    if (!hostname) return '';
    // Split the hostname into parts
    const domainParts = hostname.split('.');

    // Ensure we have at least two parts (SLD and TLD)
    if (domainParts.length >= 2) {
        // Combine the SLD and TLD
        const domain = `${domainParts[domainParts.length - 2]}.${domainParts[domainParts.length - 1]}`;
        return domain;
    }

    return '';
};

/**
 * Replaces "deriv.com" in a URL with the current domain (e.g. deriv.be, deriv.me).
 * Returns the URL unchanged when running on localhost or an unrecognised hostname.
 */
const substituteDerivDomain = (url: string): string => {
    const domain = getDomainName();
    if (!domain || domain !== getBrandDomain()) return url;
    try {
        // Parse the URL so we only rewrite the hostname — not query params or path segments
        const parsed = new URL(url);
        parsed.hostname = parsed.hostname.replace(/deriv\.com$/, domain);
        return parsed.toString();
    } catch {
        // Fallback for non-absolute strings (e.g. "api-core.deriv.com", "home.deriv.com/dashboard")
        return url.replace(/deriv\.com/, domain);
    }
};

/**
 * Returns the current TLD (e.g. "deriv.be") only when it is a known brand domain.
 * Falls back to "deriv.com" on unrecognised hostnames to keep cookies on a trusted domain.
 */
export const getTrustedDomainName = (): string => {
    const domain = getDomainName();
    return domain === getBrandDomain() ? domain : 'deriv.com';
};

/**
 * Returns window.location.hostname for use as an OAuth redirect parameter,
 * but only if the current hostname belongs to a known brand domain or a
 * recognised Cloudflare Pages preview deployment.
 * Returns empty string on unrecognised hostnames to prevent open-redirect
 * attacks where an attacker-controlled copy of the app injects a redirect
 * back to their domain after authentication.
 */
const CLOUDFLARE_PAGES_PATTERN = /^[a-zA-Z0-9-]+\.derivatives-trader\.pages\.dev$/;
export const getRedirectHostname = (): string => {
    if (typeof window === 'undefined') return '';
    const hostname = window.location.hostname;
    const domain = getDomainName();
    if (domain === getBrandDomain()) return hostname;
    if (CLOUDFLARE_PAGES_PATTERN.test(hostname)) return hostname;
    return '';
};

/**
 * Gets the v4 REST API base URL (e.g. "https://api.derivws.com")
 */
export const getApiV4BaseUrl = (): string => {
    const cfg = config_data as Record<string, unknown> & typeof config_data;
    const derivws = cfg.derivws as { staging: string; production: string } | undefined;
    if (!derivws) return 'https://api.derivws.com';
    return isProduction() ? derivws.production : derivws.staging;
};

/**
 * Gets the auth base URL (e.g., "https://auth.deriv.com")
 */
export const getAuthBaseUrl = (): string => {
    return isProduction() ? config_data.auth.production : config_data.auth.staging;
};

const getNonNumericOAuthId = (value: unknown): string => {
    const trimmed = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
    // Legacy numeric Deriv app IDs (e.g. 16929) are not valid OAuth2 client IDs.
    return trimmed && !/^\d+$/.test(trimmed) ? trimmed : '';
};

export const getOAuthAppId = (): string => {
    return (
        getNonNumericOAuthId(getRuntimeSettings().app_id) ||
        (((config_data.auth as Record<string, unknown>).oauth_app_id as string) ?? '')
    );
};

export const getOAuthClientId = (): string => {
    const from_env = getNonNumericOAuthId(process.env.OAUTH_CLIENT_ID);
    // deployment-defaults.json and deployment-settings.php expose the OAuth2
    // client ID as `app_id`; prefer explicit `oauth_client_id` if present.
    const runtime_client_id =
        getNonNumericOAuthId(getRuntimeSettings().oauth_client_id) || getNonNumericOAuthId(getRuntimeSettings().app_id);
    const client_id = runtime_client_id || from_env || getOAuthAppId();
    if (!client_id)
        throw new Error(
            'OAUTH_CLIENT_ID is not set. Add auth.oauth_app_id in brand.config.json, or OAUTH_CLIENT_ID in your .env / GitHub secrets.'
        );
    return client_id;
};

export const getOAuthScopes = (): string => {
    const scopes = getRuntimeSettings().oauth_scopes || (config_data.auth as { oauth_scopes?: string[] }).oauth_scopes;
    return Array.isArray(scopes) && scopes.length ? scopes.join(' ') : 'trade';
};

/**
 * OAuth2 redirect URI — must match the Deriv app registration exactly.
 * Deriv requires HTTPS in production; do not send the current page origin
 * (that would be http:// when AutoSSL is off and login would be rejected).
 */
export const getOAuthRedirectUri = (): string => {
    const auth = config_data.auth as Record<string, unknown>;
    const runtime = getRuntimeSettings();
    const runtime_uri = (runtime.oauth_redirect_uri || '').trim();
    const runtime_host = (runtime.production_hostname || '').replace(/^www\./, '').toLowerCase();
    const configured_uri = isProduction()
        ? ((auth.oauth_redirect_uri_production as string) ?? '')
        : ((auth.oauth_redirect_uri_staging as string) ?? '');
    const page_origin_uri =
        isProduction() && typeof window !== 'undefined' ? `https://${window.location.hostname}/` : '';

    // Older builds wrote /bot/official/callback into server-side settings.json,
    // which is not registered on the Matech OAuth client (causes invalid_request).
    // Note: brand.ts statically imports brand.config.json (Arrow Trader), so do
    // NOT fall back to configured_uri for a different runtime host — normalize the
    // stale runtime URI to its own origin root (e.g. https://matechtraders.site/).
    if (runtime_uri && /\/bot\/official\/callback\/?$/i.test(runtime_uri)) {
        try {
            return `${new URL(runtime_uri).origin}/`;
        } catch {
            if (runtime_host) return `https://${runtime_host}/`;
        }
    }

    if (runtime_uri) return runtime_uri;

    if (runtime_host && configured_uri) {
        try {
            const configured_host = new URL(configured_uri).hostname.replace(/^www\./, '').toLowerCase();
            if (configured_host === runtime_host) return configured_uri;
        } catch {
            // Fall through to page origin below.
        }
        return page_origin_uri || `https://${runtime_host}/`;
    }

    return configured_uri || page_origin_uri;
};

/**
 * Gets the WebSocket server URL with base path
 * @returns WebSocket server URL with base path (e.g., "staging-api-core.deriv.com/options/v1/ws")
 */
export const getWebSocketURL = (): string => {
    const base = isProduction() ? config_data.api_core.production : config_data.api_core.staging;
    return `${substituteDerivDomain(base)}/options/v1/ws`;
};

/**
 * Gets the whoami endpoint URL
 * @returns Whoami endpoint URL (e.g., "https://auth.deriv.com/sessions/whoami")
 */
export const getWhoAmIURL = (): string => {
    const base = isProduction() ? config_data.auth.production : config_data.auth.staging;
    return substituteDerivDomain(`${base}/sessions/whoami`);
};

/**
 * Gets the logout endpoint URL
 * @returns Logout endpoint URL (e.g., "https://auth.deriv.com/self-service/logout/browser")
 */
export const getLogoutURL = (): string => {
    const base = isProduction() ? config_data.auth.production : config_data.auth.staging;
    return substituteDerivDomain(`${base}/self-service/logout/browser`);
};

/**
 * Gets the API Core URL based on environment
 * @returns API Core base URL (without protocol)
 */
export const getApiCoreUrl = (): string => {
    const url = isProduction() ? config_data.api_core.production : config_data.api_core.staging;
    return substituteDerivDomain(url);
};

/**
 * Gets the full API Core URL with protocol
 * @returns Full API Core URL with https://
 */
export const getApiCoreBaseUrl = (): string => {
    return `https://${getApiCoreUrl()}`;
};

/**
 * Gets the API URL for account_list based on environment
 * @returns API base URL (without protocol), e.g. "api.deriv.be"
 */
export const getApiUrl = (): string => {
    const url = isProduction() ? config_data.api.production : config_data.api.staging;
    return substituteDerivDomain(url);
};

/**
 * Gets the full API URL for account_list with protocol
 * @returns Full API URL with https://, e.g. "https://api.deriv.be"
 */
export const getApiBaseUrl = (): string => {
    return `https://${getApiUrl()}`;
};

/**
 * Gets the Help Centre URL
 * @returns Help Centre URL (e.g., "https://trade.deriv.com/help-centre")
 */
export const getHomeUrl = (): string => {
    return substituteDerivDomain(((config_data.platform as Record<string, unknown>).home_url as string) ?? '');
};

export const getHelpCentreUrl = (): string => {
    return substituteDerivDomain(config_data.platform.help_centre_url);
};

export const getDepositUrl = (): string => {
    const runtime_hostname = getRuntimeSettings().production_hostname;
    if (isProduction() && runtime_hostname) return `https://${runtime_hostname}/transfer`;
    const deposit = (config_data as Record<string, unknown>).deposit_url as
        | { staging: string; production: string }
        | undefined;
    if (!deposit) return '';
    return substituteDerivDomain(isProduction() ? deposit.production : deposit.staging);
};

export const getSignupUrl = (): string => {
    const signup = (config_data as Record<string, unknown>).signup_url as
        | { staging: string; production: string }
        | undefined;
    if (!signup) return '';
    return substituteDerivDomain(isProduction() ? signup.production : signup.staging);
};

export const isFeatureEnabled = (feature: 'dark_mode' | 'language_switcher'): boolean => {
    const features = (config_data as Record<string, unknown>).features as Record<string, boolean> | undefined;
    return features?.[feature] ?? false;
};
