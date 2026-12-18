/* eslint-disable import/no-named-as-default-member */
/* eslint-disable import/no-named-as-default */
import React from 'react';
import { createRoot } from 'react-dom/client';

import App from 'App/app.jsx';
import initStore from 'App/initStore';
import { captureLegacyOAuthCallback } from 'Services/oauth';
// eslint-disable-next-line
import registerServiceWorker from 'Utils/PWA';

import AppNotificationMessages from './App/Containers/app-notification-messages.jsx';

if (
    !!window?.localStorage.getItem?.('debug_service_worker') || // To enable local service worker related development
    !window.location.hostname.startsWith('localhost')
) {
    registerServiceWorker();
}

const initApp = async () => {
    try {
        const settings_response = await fetch(`${window.location.origin}/api/deployment-settings.php`, {
            cache: 'no-store',
        });
        if (settings_response.ok) {
            const runtime_settings = await settings_response.json();
            (
                window as Window & { __ARROW_TRADER_DEPLOYMENT_SETTINGS__?: Record<string, string> }
            ).__ARROW_TRADER_DEPLOYMENT_SETTINGS__ = runtime_settings;
            const root_style = document.documentElement.style;
            if (runtime_settings.brand_primary_color) {
                root_style.setProperty('--brand-primary', runtime_settings.brand_primary_color);
                root_style.setProperty('--color-interactive-primary', runtime_settings.brand_primary_color);
            }
            if (runtime_settings.brand_accent_color) {
                root_style.setProperty('--brand-tertiary', runtime_settings.brand_accent_color);
                root_style.setProperty('--site-accent', runtime_settings.brand_accent_color);
            }
        }
    } catch {
        // Local development and older deployments continue using their build-time brand settings.
    }

    // For simplified authentication, we don't need to pass accounts to initStore
    // The authentication will be handled by temp-auth.js and client-store.js
    // initStore is now async to perform whoami check before WebSocket connection
    const root_store = await initStore(AppNotificationMessages);

    const wrapper = document.getElementById('derivatives_trader');
    if (wrapper) {
        const root = createRoot(wrapper);
        root.render(<App root_store={root_store} />);
    }

    if (window.ArrowTraderLaunchScreen?.complete) {
        window.ArrowTraderLaunchScreen.complete();
    }
};

if (captureLegacyOAuthCallback()) {
    window.location.replace('/');
} else {
    initApp().catch(error => {
        // eslint-disable-next-line no-console
        console.error('[App] Failed to initialize:', error);
        if (window.ArrowTraderLaunchScreen?.complete) {
            window.ArrowTraderLaunchScreen.complete();
        }
    });
}
