import {
    getAuthBaseUrl,
    getLegacyOAuthAuthorizeUrl,
    getOAuthClientId,
    getOAuthRedirectUri,
    getOAuthScopes,
    getSignupUrl,
} from '../brand';

// ---------------------------------------------------------------------------
// PKCE helpers (duplicated here to avoid circular dependency with core)
// ---------------------------------------------------------------------------

const generateCodeVerifier = (): string => {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return btoa(String.fromCharCode(...array))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=/g, '');
};

const generateCodeChallenge = async (verifier: string): Promise<string> => {
    const encoder = new TextEncoder();
    const data = encoder.encode(verifier);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return btoa(String.fromCharCode(...new Uint8Array(digest)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=/g, '');
};

const PKCE_VERIFIER_KEY = 'oauth_code_verifier';
const PKCE_EXPIRY_KEY = 'oauth_code_verifier_timestamp';

const storePKCEVerifier = (verifier: string): void => {
    sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
    sessionStorage.setItem(PKCE_EXPIRY_KEY, String(Date.now()));
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Redirects to the OAuth2 authorize endpoint using PKCE.
 * Uses window.location.replace() so the authorize URL does not appear
 * in browser history (prevents back-button returning to a broken state).
 */
export const redirectToLogin = async (_language?: string): Promise<void> => {
    const is_local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
    if (!is_local && window.location.protocol !== 'https:') {
        const https_url = `https://${window.location.host}${window.location.pathname}${window.location.search}`;
        sessionStorage.setItem('oauth_start_login', '1');
        window.location.replace(https_url);
        return;
    }

    // Hosted sites use Deriv's registered app URL. The custom PKCE flow is
    // reserved for local development because hosted auth.deriv.com requests
    // have been rejected before the account login screen is reached.
    if (!is_local) {
        window.location.replace(getLegacyOAuthAuthorizeUrl());
        return;
    }

    const verifier = generateCodeVerifier();
    const challenge = await generateCodeChallenge(verifier);
    storePKCEVerifier(verifier);

    const csrf_token = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
    sessionStorage.setItem('oauth_csrf_token', csrf_token);

    const params = new URLSearchParams({
        response_type: 'code',
        client_id: getOAuthClientId(),
        redirect_uri: getOAuthRedirectUri(),
        scope: getOAuthScopes(),
        state: csrf_token,
        code_challenge: challenge,
        code_challenge_method: 'S256',
    });
    // app_id is a legacy numeric API id only. Sending the OAuth client id
    // as app_id makes Deriv return invalid_request and land on home.deriv.com.

    const auth_url = `${getAuthBaseUrl()}/oauth2/auth?${params}`;
    window.location.replace(auth_url);
};

export const redirectToSignUp = (_language?: string): void => {
    const signup_url = getSignupUrl();
    if (signup_url) window.open(signup_url, '_blank', 'noopener,noreferrer');
};
