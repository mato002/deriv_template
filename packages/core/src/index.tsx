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
            (window as Window & { traderDeploymentSettings?: Record<string, string> }).traderDeploymentSettings =
                runtime_settings;
            const root_style = document.documentElement.style;
            if (runtime_settings.brand_primary_color) {
                root_style.setProperty('--brand-primary', runtime_settings.brand_primary_color);
                root_style.setProperty('--color-interactive-primary', runtime_settings.brand_primary_color);
                root_style.setProperty('--arrow-trader-primary', runtime_settings.brand_primary_color);
            }
            if (runtime_settings.brand_accent_color) {
                root_style.setProperty('--brand-tertiary', runtime_settings.brand_accent_color);
                root_style.setProperty('--site-accent', runtime_settings.brand_accent_color);
                root_style.setProperty('--arrow-trader-accent', runtime_settings.brand_accent_color);
            }

            const setting_text = (key: string) =>
                typeof runtime_settings[key] === 'string' ? runtime_settings[key].trim() : '';
            const set_launch_text = (id: string, value: string) => {
                const element = document.getElementById(id);
                if (element && value) element.textContent = value;
            };
            const brand_name = setting_text('brand_name');
            const platform_name = setting_text('platform_name');
            const platform_description = setting_text('platform_description');
            const launch_tagline =
                setting_text('launch_tagline') ||
                (platform_name && platform_name.toLowerCase() !== brand_name.toLowerCase() ? platform_name : '');

            set_launch_text('arrow-trader-brand-name', brand_name);
            set_launch_text('arrow-trader-launch-tagline', launch_tagline);
            set_launch_text(
                'arrow-trader-launch-welcome',
                setting_text('launch_welcome') || (brand_name ? `Welcome to ${brand_name}` : '')
            );
            set_launch_text('arrow-trader-launch-subtitle', setting_text('launch_subtitle') || platform_description);
            set_launch_text('arrow-trader-launch-footer', setting_text('launch_footer'));

            const brand_image = document.getElementById('arrow-trader-brand-image') as HTMLImageElement | null;
            const brand_logo = setting_text('brand_logo');
            if (brand_image && brand_logo) {
                brand_image.src = /^https:\/\//i.test(brand_logo) ? brand_logo : `/${brand_logo.replace(/^\/+/, '')}`;
                brand_image.style.display = 'block';
                brand_image.hidden = false;
            }

            const page_title = setting_text('seo_title') || brand_name;
            if (page_title) {
                document.title = page_title;
                document
                    .querySelector<HTMLMetaElement>('meta[property="og:title"]')
                    ?.setAttribute('content', page_title);
                document
                    .querySelector<HTMLMetaElement>('meta[name="twitter:title"]')
                    ?.setAttribute('content', page_title);
            }
            if (brand_name) {
                document
                    .querySelector<HTMLMetaElement>('meta[property="og:site_name"]')
                    ?.setAttribute('content', brand_name);
                document
                    .querySelector<HTMLMetaElement>('meta[name="application-name"]')
                    ?.setAttribute('content', brand_name);
                document
                    .querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')
                    ?.setAttribute('content', brand_name);
            }
            const page_description = setting_text('seo_description') || platform_description;
            const description_meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
            if (page_description) {
                if (description_meta) description_meta.content = page_description;
                document
                    .querySelector<HTMLMetaElement>('meta[property="og:description"]')
                    ?.setAttribute('content', page_description);
                document
                    .querySelector<HTMLMetaElement>('meta[name="twitter:description"]')
                    ?.setAttribute('content', page_description);
            }
        }
    } catch {
        // Local development and older deployments continue using their build-time brand settings.
    } finally {
        document.documentElement.classList.remove('deployment-settings-pending');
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

    const is_bot_route = /^\/bot(?:\/|$)/.test(window.location.pathname);
    if (!is_bot_route && window.ArrowTraderLaunchScreen?.complete) {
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
