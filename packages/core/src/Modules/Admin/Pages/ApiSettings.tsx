import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { getStoredToken } from 'Services/oauth';

import './api-settings.scss';

type DeploymentSettings = {
    app_id: string;
    production_hostname: string;
    oauth_redirect_uri: string;
    admin_login_id: string;
    brand_name: string;
    platform_name: string;
    brand_logo: string;
    brand_logo_dark: string;
    platform_logo: string;
    platform_description: string;
    brand_primary_color: string;
    brand_accent_color: string;
    seo_title: string;
    seo_description: string;
    launch_tagline: string;
    launch_welcome: string;
    launch_subtitle: string;
    launch_footer: string;
};
type LogoField = 'brand_logo' | 'brand_logo_dark' | 'platform_logo';

const SETTINGS_URL = `${window.location.origin}/api/deployment-settings.php`;

const ApiSettings = () => {
    const [settings, setSettings] = useState<DeploymentSettings>({
        app_id: '',
        production_hostname: '',
        oauth_redirect_uri: '',
        admin_login_id: '',
        brand_name: '',
        platform_name: '',
        brand_logo: '',
        brand_logo_dark: '',
        platform_logo: '',
        platform_description: '',
        brand_primary_color: '#00E5C0',
        brand_accent_color: '#FF4757',
        seo_title: '',
        seo_description: '',
        launch_tagline: '',
        launch_welcome: '',
        launch_subtitle: '',
        launch_footer: '',
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [isOwner, setIsOwner] = useState(false);
    const [uploadingLogo, setUploadingLogo] = useState<LogoField | null>(null);

    useEffect(() => {
        fetch(SETTINGS_URL, { cache: 'no-store' })
            .then(async response => {
                if (!response.ok) throw new Error('Could not load settings from the server.');
                const data = await response.json();
                const saved_redirect_uri =
                    data.oauth_redirect_uri && !/\/bot\/official\/callback\/?$/i.test(data.oauth_redirect_uri)
                        ? data.oauth_redirect_uri
                        : '';
                setSettings({
                    app_id: data.app_id || '',
                    production_hostname: data.production_hostname || '',
                    oauth_redirect_uri:
                        saved_redirect_uri || (data.production_hostname ? `https://${data.production_hostname}/` : ''),
                    admin_login_id: data.admin_login_id || '',
                    brand_name: data.brand_name || '',
                    platform_name: data.platform_name || '',
                    brand_logo: data.brand_logo || '',
                    brand_logo_dark: data.brand_logo_dark || data.brand_logo || '',
                    platform_logo: data.platform_logo || '',
                    platform_description: data.platform_description || '',
                    brand_primary_color: data.brand_primary_color || '#00E5C0',
                    brand_accent_color: data.brand_accent_color || '#FF4757',
                    seo_title: data.seo_title || '',
                    seo_description: data.seo_description || '',
                    launch_tagline: data.launch_tagline || data.platform_name || '',
                    launch_welcome: data.launch_welcome || (data.brand_name ? `Welcome to ${data.brand_name}` : ''),
                    launch_subtitle: data.launch_subtitle || data.platform_description || '',
                    launch_footer: data.launch_footer || '',
                });
                setIsOwner(localStorage.getItem('active_loginid') === data.admin_login_id);
            })
            .catch(error => setMessage(error.message))
            .finally(() => setLoading(false));
    }, []);

    const updateHostname = (hostname: string) => {
        const normalized = hostname
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//, '')
            .replace(/\/$/, '');
        setSettings(current => ({
            ...current,
            production_hostname: normalized,
            oauth_redirect_uri: normalized ? `https://${normalized}/` : '',
        }));
    };

    const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setMessage('');
        const token = getStoredToken();
        if (!token) {
            setMessage('Sign in to the owner Deriv account before saving.');
            return;
        }
        setSaving(true);
        try {
            const response = await fetch(SETTINGS_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify(settings),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Settings could not be saved.');
            setMessage('Brand and deployment settings saved. Reloading to apply them…');
            window.setTimeout(() => window.location.reload(), 900);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Settings could not be saved.');
        } finally {
            setSaving(false);
        }
    };

    const uploadLogo = async (field: LogoField, file?: File) => {
        if (!file) return;
        const token = getStoredToken();
        if (!token) {
            setMessage('Sign in to the owner Deriv account before uploading a logo.');
            return;
        }

        setMessage('');
        setUploadingLogo(field);
        try {
            const formData = new FormData();
            formData.append('logo', file);
            const response = await fetch(SETTINGS_URL, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Logo upload failed.');
            setSettings(current => ({ ...current, [field]: data.path }));
            setMessage('Logo uploaded. Save branding and deployment settings to apply it.');
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Logo upload failed.');
        } finally {
            setUploadingLogo(null);
        }
    };

    const logoPreviewUrl = (path: string) => {
        if (!path) return '';
        return /^https:\/\//i.test(path) ? path : `${window.location.origin}/${path.replace(/^\/+/, '')}`;
    };

    if (!isOwner) {
        return (
            <section className='api-settings'>
                <h2 className='api-settings__title'>Deployment settings</h2>
                <div className='admin-card'>
                    Sign in with the configured owner Deriv account to manage deployment settings.
                </div>
            </section>
        );
    }

    return (
        <section className='api-settings'>
            <h2 className='api-settings__title'>Deployment settings</h2>
            <p className='api-settings__intro'>Update this site’s branding, domain, and Deriv OAuth settings.</p>
            <p className='api-settings__intro'>
                Settings are saved for this domain only and apply after reload. Each client domain has its own branding.
            </p>
            <form className='admin-card api-settings__form' onSubmit={saveSettings}>
                <h3 className='api-settings__section-title'>Brand identity</h3>
                <label className='api-settings__field'>
                    <span>Brand name</span>
                    <input
                        required
                        maxLength={100}
                        value={settings.brand_name}
                        onChange={event => setSettings(current => ({ ...current, brand_name: event.target.value }))}
                        placeholder='Your company name'
                    />
                </label>
                <label className='api-settings__field'>
                    <span>Platform name</span>
                    <input
                        required
                        maxLength={100}
                        value={settings.platform_name}
                        onChange={event => setSettings(current => ({ ...current, platform_name: event.target.value }))}
                        placeholder='Your platform name'
                    />
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Platform description</span>
                    <textarea
                        maxLength={500}
                        rows={3}
                        value={settings.platform_description}
                        onChange={event =>
                            setSettings(current => ({ ...current, platform_description: event.target.value }))
                        }
                        placeholder='Short description shown by the platform'
                    />
                </label>
                <h3 className='api-settings__section-title'>Loading screen</h3>
                <label className='api-settings__field'>
                    <span>Tagline</span>
                    <input
                        maxLength={100}
                        value={settings.launch_tagline}
                        onChange={event => setSettings(current => ({ ...current, launch_tagline: event.target.value }))}
                        placeholder='TRADING HUB'
                    />
                </label>
                <label className='api-settings__field'>
                    <span>Welcome message</span>
                    <input
                        maxLength={150}
                        value={settings.launch_welcome}
                        onChange={event => setSettings(current => ({ ...current, launch_welcome: event.target.value }))}
                        placeholder={`Welcome to ${settings.brand_name || 'your platform'}`}
                    />
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Loading screen subtitle</span>
                    <textarea
                        maxLength={300}
                        rows={2}
                        value={settings.launch_subtitle}
                        onChange={event =>
                            setSettings(current => ({ ...current, launch_subtitle: event.target.value }))
                        }
                        placeholder='A short description of your platform'
                    />
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Loading screen footer</span>
                    <input
                        maxLength={150}
                        value={settings.launch_footer}
                        onChange={event => setSettings(current => ({ ...current, launch_footer: event.target.value }))}
                        placeholder='Preparing your trading experience'
                    />
                </label>
                <label className='api-settings__field'>
                    <span>Browser and search title</span>
                    <input
                        maxLength={160}
                        value={settings.seo_title}
                        onChange={event => setSettings(current => ({ ...current, seo_title: event.target.value }))}
                        placeholder='Your trading platform'
                    />
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Search description</span>
                    <textarea
                        maxLength={500}
                        rows={3}
                        value={settings.seo_description}
                        onChange={event =>
                            setSettings(current => ({ ...current, seo_description: event.target.value }))
                        }
                        placeholder='Short description for search results'
                    />
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Main logo</span>
                    <input
                        required
                        value={settings.brand_logo}
                        onChange={event => setSettings(current => ({ ...current, brand_logo: event.target.value }))}
                        placeholder='brand/logo.svg or https://…'
                    />
                    <input
                        type='file'
                        accept='image/png,image/jpeg,image/webp'
                        aria-label='Upload main logo image'
                        onChange={event => uploadLogo('brand_logo', event.target.files?.[0])}
                    />
                    <small>Choose a PNG, JPG, or WebP image up to 2 MB, or enter a path or HTTPS URL above.</small>
                    {settings.brand_logo && (
                        <img
                            className='api-settings__logo-preview'
                            src={logoPreviewUrl(settings.brand_logo)}
                            alt='Main logo preview'
                        />
                    )}
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Dark mode logo</span>
                    <input
                        required
                        value={settings.brand_logo_dark}
                        onChange={event =>
                            setSettings(current => ({ ...current, brand_logo_dark: event.target.value }))
                        }
                        placeholder='brand/logo-dark.svg or https://…'
                    />
                    <input
                        type='file'
                        accept='image/png,image/jpeg,image/webp'
                        aria-label='Upload dark mode logo image'
                        onChange={event => uploadLogo('brand_logo_dark', event.target.files?.[0])}
                    />
                    {settings.brand_logo_dark && (
                        <img
                            className='api-settings__logo-preview'
                            src={logoPreviewUrl(settings.brand_logo_dark)}
                            alt='Dark mode logo preview'
                        />
                    )}
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Header logo</span>
                    <input
                        required
                        value={settings.platform_logo}
                        onChange={event => setSettings(current => ({ ...current, platform_logo: event.target.value }))}
                        placeholder='brand/platform-logo.svg or https://…'
                    />
                    <input
                        type='file'
                        accept='image/png,image/jpeg,image/webp'
                        aria-label='Upload header logo image'
                        onChange={event => uploadLogo('platform_logo', event.target.files?.[0])}
                    />
                    {settings.platform_logo && (
                        <img
                            className='api-settings__logo-preview'
                            src={logoPreviewUrl(settings.platform_logo)}
                            alt='Header logo preview'
                        />
                    )}
                </label>
                <div className='api-settings__color-fields'>
                    <label className='api-settings__field'>
                        <span>Primary color</span>
                        <input
                            type='color'
                            value={settings.brand_primary_color}
                            onChange={event =>
                                setSettings(current => ({
                                    ...current,
                                    brand_primary_color: event.target.value.toUpperCase(),
                                }))
                            }
                        />
                    </label>
                    <label className='api-settings__field'>
                        <span>Accent color</span>
                        <input
                            type='color'
                            value={settings.brand_accent_color}
                            onChange={event =>
                                setSettings(current => ({
                                    ...current,
                                    brand_accent_color: event.target.value.toUpperCase(),
                                }))
                            }
                        />
                    </label>
                </div>
                <h3 className='api-settings__section-title'>Domain and Deriv connection</h3>
                <label className='api-settings__field'>
                    <span>Deriv OAuth app ID</span>
                    <input
                        required
                        value={settings.app_id}
                        onChange={event => setSettings(current => ({ ...current, app_id: event.target.value }))}
                        placeholder='Your Deriv app ID'
                    />
                </label>
                <label className='api-settings__field'>
                    <span>Owner Deriv login ID</span>
                    <input
                        required
                        value={settings.admin_login_id}
                        onChange={event =>
                            setSettings(current => ({
                                ...current,
                                admin_login_id: event.target.value.trim().toUpperCase(),
                            }))
                        }
                        placeholder='DOT…'
                    />
                    <small>
                        The selected account will be the only one allowed to update this page. Sign in as that account
                        before changing this value.
                    </small>
                </label>
                <label className='api-settings__field'>
                    <span>Production domain</span>
                    <input
                        required
                        value={settings.production_hostname}
                        onChange={event => updateHostname(event.target.value)}
                        placeholder='www.example.com'
                        autoComplete='url'
                    />
                    <small>Enter the host name only; do not include a protocol or path.</small>
                </label>
                <label className='api-settings__field'>
                    <span>OAuth redirect URI</span>
                    <input readOnly value={settings.oauth_redirect_uri} />
                    <small>This exact URL must also be registered in the Deriv app settings.</small>
                </label>
                {message && (
                    <p className='api-settings__message' role='status'>
                        {message}
                    </p>
                )}
                <button
                    className='api-settings__save'
                    type='submit'
                    disabled={loading || saving || uploadingLogo !== null}
                >
                    {loading
                        ? 'Loading settings…'
                        : saving
                          ? 'Saving…'
                          : uploadingLogo
                            ? 'Uploading logo…'
                            : 'Save branding and deployment settings'}
                </button>
            </form>
        </section>
    );
};

export default ApiSettings;
