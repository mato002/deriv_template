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
};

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
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [isOwner, setIsOwner] = useState(false);

    useEffect(() => {
        fetch(SETTINGS_URL, { cache: 'no-store' })
            .then(async response => {
                if (!response.ok) throw new Error('Could not load settings from the server.');
                const data = await response.json();
                setSettings({
                    app_id: data.app_id || '',
                    production_hostname: data.production_hostname || '',
                    oauth_redirect_uri: data.oauth_redirect_uri || '',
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
                });
                setIsOwner(localStorage.getItem('active_loginid') === data.admin_login_id);
            })
            .catch(error => setMessage(error.message))
            .finally(() => setLoading(false));
    }, []);

    const updateHostname = (hostname: string) => {
        const normalized = hostname.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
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
            <form className='admin-card api-settings__form' onSubmit={saveSettings}>
                <h3 className='api-settings__section-title'>Brand identity</h3>
                <label className='api-settings__field'>
                    <span>Brand name</span>
                    <input required maxLength={100} value={settings.brand_name} onChange={event => setSettings(current => ({ ...current, brand_name: event.target.value }))} placeholder='Your company name' />
                </label>
                <label className='api-settings__field'>
                    <span>Platform name</span>
                    <input required maxLength={100} value={settings.platform_name} onChange={event => setSettings(current => ({ ...current, platform_name: event.target.value }))} placeholder='Your platform name' />
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Platform description</span>
                    <textarea maxLength={500} rows={3} value={settings.platform_description} onChange={event => setSettings(current => ({ ...current, platform_description: event.target.value }))} placeholder='Short description shown by the platform' />
                </label>
                <label className='api-settings__field'>
                    <span>Browser and search title</span>
                    <input maxLength={160} value={settings.seo_title} onChange={event => setSettings(current => ({ ...current, seo_title: event.target.value }))} placeholder='Your trading platform' />
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Search description</span>
                    <textarea maxLength={500} rows={3} value={settings.seo_description} onChange={event => setSettings(current => ({ ...current, seo_description: event.target.value }))} placeholder='Short description for search results' />
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Main logo path or HTTPS URL</span>
                    <input required value={settings.brand_logo} onChange={event => setSettings(current => ({ ...current, brand_logo: event.target.value }))} placeholder='brand/logo.svg or https://…' />
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Dark mode logo path or HTTPS URL</span>
                    <input required value={settings.brand_logo_dark} onChange={event => setSettings(current => ({ ...current, brand_logo_dark: event.target.value }))} placeholder='brand/logo-dark.svg or https://…' />
                </label>
                <label className='api-settings__field api-settings__field--wide'>
                    <span>Header logo path or HTTPS URL</span>
                    <input required value={settings.platform_logo} onChange={event => setSettings(current => ({ ...current, platform_logo: event.target.value }))} placeholder='brand/platform-logo.svg or https://…' />
                </label>
                <div className='api-settings__color-fields'>
                    <label className='api-settings__field'>
                        <span>Primary color</span>
                        <input type='color' value={settings.brand_primary_color} onChange={event => setSettings(current => ({ ...current, brand_primary_color: event.target.value.toUpperCase() }))} />
                    </label>
                    <label className='api-settings__field'>
                        <span>Accent color</span>
                        <input type='color' value={settings.brand_accent_color} onChange={event => setSettings(current => ({ ...current, brand_accent_color: event.target.value.toUpperCase() }))} />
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
                    <small>Enter the host name only, such as matechtraders.site.</small>
                </label>
                <label className='api-settings__field'>
                    <span>OAuth redirect URI</span>
                    <input readOnly value={settings.oauth_redirect_uri} />
                    <small>This exact URL must also be registered in the Deriv app settings.</small>
                </label>
                {message && <p className='api-settings__message' role='status'>{message}</p>}
                <button className='api-settings__save' type='submit' disabled={loading || saving}>
                    {loading ? 'Loading settings…' : saving ? 'Saving…' : 'Save branding and deployment settings'}
                </button>
            </form>
        </section>
    );
};

export default ApiSettings;
