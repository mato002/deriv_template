import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { getStoredToken } from 'Services/oauth';

import './api-settings.scss';

type DeploymentSettings = {
    app_id: string;
    production_hostname: string;
    oauth_redirect_uri: string;
    admin_login_id: string;
};

const SETTINGS_URL = `${window.location.origin}/api/deployment-settings.php`;

const ApiSettings = () => {
    const [settings, setSettings] = useState<DeploymentSettings>({
        app_id: '',
        production_hostname: '',
        oauth_redirect_uri: '',
        admin_login_id: '',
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
            setMessage('Saved on this server. Reloading the app to apply the new OAuth settings…');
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
            <p className='api-settings__intro'>Update this deployment’s Deriv OAuth app and production domain.</p>
            <form className='admin-card api-settings__form' onSubmit={saveSettings}>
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
                    <small>Enter the host name only, such as www.matechtraders.site.</small>
                </label>
                <label className='api-settings__field'>
                    <span>OAuth redirect URI</span>
                    <input readOnly value={settings.oauth_redirect_uri} />
                    <small>This exact URL must also be registered in the Deriv app settings.</small>
                </label>
                {message && <p className='api-settings__message' role='status'>{message}</p>}
                <button className='api-settings__save' type='submit' disabled={loading || saving}>
                    {loading ? 'Loading settings…' : saving ? 'Saving…' : 'Save server settings'}
                </button>
            </form>
        </section>
    );
};

export default ApiSettings;
