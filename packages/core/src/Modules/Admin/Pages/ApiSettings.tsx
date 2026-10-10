import { useEffect, useState } from 'react';

import { observer } from '@deriv/stores';

import './api-settings.scss';

interface ApiCredentials {
    appId: string;
    apiKey: string;
    apiScope: string;
    serverUrl: string;
}

const ApiSettings = observer(() => {
    const [credentials, setCredentials] = useState<ApiCredentials>({
        appId: '1089',
        apiKey: '',
        apiScope: 'read trade',
        serverUrl: 'wss://ws.binaryws.com/websockets/v3',
    });
    const connectionStatus = 'idle';

    useEffect(() => {
        // Load credentials from localStorage
        const savedCredentials = localStorage.getItem('admin_api_credentials');
        if (savedCredentials) {
            const savedConfiguration = JSON.parse(savedCredentials);
            delete savedConfiguration.apiKey;
            setCredentials(current => ({ ...current, ...savedConfiguration, apiKey: '' }));
            localStorage.setItem('admin_api_credentials', JSON.stringify(savedConfiguration));
        }
    }, []);

    const handleSave = () => {
        const safeConfiguration = {
            appId: credentials.appId,
            apiScope: credentials.apiScope,
            serverUrl: credentials.serverUrl,
        };
        localStorage.setItem('admin_api_credentials', JSON.stringify(safeConfiguration));
    };

    const handleChange = (field: keyof ApiCredentials, value: string) => {
        setCredentials({ ...credentials, [field]: value });
    };

    const getStatusColor = () => {
        switch (connectionStatus) {
            case 'connecting':
                return '#ff9800';
            case 'connected':
                return '#00a792';
            case 'error':
                return '#ff444f';
            default:
                return '#999999';
        }
    };

    return (
        <div className='api-settings'>
            <h2 className='api-settings__title'>API Credentials</h2>

            <div className='admin-grid admin-grid--2'>
                <div className='admin-card'>
                    <h3 className='admin-card__title'>Deriv API Configuration</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
                                App ID
                            </label>
                            <input
                                type='text'
                                value={credentials.appId}
                                onChange={e => handleChange('appId', e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '0.5rem',
                                    border: '1px solid var(--border-normal, #e6e6e6)',
                                    borderRadius: '4px',
                                    fontSize: '0.875rem',
                                }}
                                placeholder='Enter your Deriv App ID'
                            />
                            <p
                                style={{
                                    fontSize: '0.75rem',
                                    color: 'var(--text-disabled, #999999)',
                                    marginTop: '0.25rem',
                                }}
                            >
                                Get your App ID from{' '}
                                <a
                                    href='https://developers.deriv.com/'
                                    target='_blank'
                                    rel='noopener noreferrer'
                                    style={{ color: 'var(--brand-primary, #ff444f)' }}
                                >
                                    developers.deriv.com
                                </a>
                            </p>
                        </div>

                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
                                API Key (Optional)
                            </label>
                            <input
                                type='password'
                                value={credentials.apiKey}
                                onChange={e => handleChange('apiKey', e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '0.5rem',
                                    border: '1px solid var(--border-normal, #e6e6e6)',
                                    borderRadius: '4px',
                                    fontSize: '0.875rem',
                                }}
                                placeholder='Enter your API key (if required)'
                            />
                            <p
                                style={{
                                    fontSize: '0.75rem',
                                    color: 'var(--text-disabled, #999999)',
                                    marginTop: '0.25rem',
                                }}
                            >
                                This field is not connected to authentication and is not saved.
                            </p>
                        </div>

                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
                                API Scope
                            </label>
                            <select
                                value={credentials.apiScope}
                                onChange={e => handleChange('apiScope', e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '0.5rem',
                                    border: '1px solid var(--border-normal, #e6e6e6)',
                                    borderRadius: '4px',
                                    fontSize: '0.875rem',
                                }}
                            >
                                <option value='read'>Read Only</option>
                                <option value='read trade'>Read & Trade</option>
                                <option value='read trade payments'>Read, Trade & Payments</option>
                                <option value='admin'>Admin</option>
                            </select>
                        </div>

                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
                                Server URL
                            </label>
                            <input
                                type='text'
                                value={credentials.serverUrl}
                                onChange={e => handleChange('serverUrl', e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '0.5rem',
                                    border: '1px solid var(--border-normal, #e6e6e6)',
                                    borderRadius: '4px',
                                    fontSize: '0.875rem',
                                }}
                                placeholder='WebSocket server URL'
                            />
                        </div>

                        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                            <button
                                onClick={handleSave}
                                style={{
                                    flex: 1,
                                    padding: '0.75rem',
                                    background: 'var(--brand-primary, #ff444f)',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    fontSize: '0.875rem',
                                }}
                            >
                                Save Configuration
                            </button>
                            <button
                                type='button'
                                disabled
                                style={{
                                    flex: 1,
                                    padding: '0.75rem',
                                    background: 'var(--general-section-2, #ffffff)',
                                    color: 'var(--text-general, #333333)',
                                    border: '1px solid var(--border-normal, #e6e6e6)',
                                    borderRadius: '4px',
                                    cursor: 'not-allowed',
                                    fontSize: '0.875rem',
                                }}
                            >
                                Connection test unavailable
                            </button>
                        </div>
                    </div>
                </div>

                <div className='admin-card'>
                    <h3 className='admin-card__title'>Connection Status</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '1rem',
                                background: 'var(--general-section-1, #f2f3f5)',
                                borderRadius: '4px',
                            }}
                        >
                            <span style={{ fontSize: '0.875rem' }}>WebSocket Connection</span>
                            <span
                                className='admin-status'
                                style={{
                                    background: `${getStatusColor()}20`,
                                    color: getStatusColor(),
                                }}
                            >
                                <span className='admin-status__dot' style={{ background: getStatusColor() }} />
                                {connectionStatus === 'idle'
                                    ? 'Not Tested'
                                    : connectionStatus.charAt(0).toUpperCase() + connectionStatus.slice(1)}
                            </span>
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '1rem',
                                background: 'var(--general-section-1, #f2f3f5)',
                                borderRadius: '4px',
                            }}
                        >
                            <span style={{ fontSize: '0.875rem' }}>API Authentication</span>
                            <span className='admin-status admin-status--inactive'>
                                <span className='admin-status__dot' />
                                Pending
                            </span>
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '1rem',
                                background: 'var(--general-section-1, #f2f3f5)',
                                borderRadius: '4px',
                            }}
                        >
                            <span style={{ fontSize: '0.875rem' }}>Tick Stream</span>
                            <span className='admin-status admin-status--inactive'>
                                <span className='admin-status__dot' />
                                Disconnected
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <div className='admin-card'>
                <h3 className='admin-card__title'>API Documentation</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ fontSize: '0.875rem' }}>
                        <strong>Deriv API:</strong> The Admin Panel uses the Deriv WebSocket API for real-time market
                        data and trade execution. Configure your App ID and API scope above to enable automated trading.
                    </div>
                    <div style={{ fontSize: '0.875rem' }}>
                        <strong>Supported Operations:</strong>
                    </div>
                    <ul style={{ fontSize: '0.875rem', paddingLeft: '1.5rem', margin: 0 }}>
                        <li>Tick streaming for digit analysis</li>
                        <li>Proposal generation for trade contracts</li>
                        <li>Buy execution for automated trading</li>
                        <li>Transaction history retrieval</li>
                        <li>Account balance monitoring</li>
                    </ul>
                    <div style={{ fontSize: '0.875rem' }}>
                        <a
                            href='https://developers.deriv.com/'
                            target='_blank'
                            rel='noopener noreferrer'
                            style={{ color: 'var(--brand-primary, #ff444f)' }}
                        >
                            View Full Documentation →
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
});

export default ApiSettings;
