import React from 'react';
import { useHistory } from 'react-router-dom';

import { useMobileBridge } from '@deriv/api';
import { routes } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize } from '@deriv-com/translations';

import './app-status-bar.scss';

const formatUtc = (date: Date) => `${date.toISOString().slice(0, 19).replace('T', ' ')} GMT`;

const AppStatusBar = observer(() => {
    const { client, ui } = useStore();
    const { is_logged_in, logout } = client;
    const { is_dark_mode_on, setDarkMode } = ui;
    const { sendBridgeEvent } = useMobileBridge();
    const history = useHistory();
    const [now, setNow] = React.useState(() => new Date());
    const [is_fullscreen, setIsFullscreen] = React.useState(!!document.fullscreenElement);

    React.useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 1000);
        const updateFullscreen = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', updateFullscreen);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('fullscreenchange', updateFullscreen);
        };
    }, []);

    const handleLogout = async () => {
        try {
            await sendBridgeEvent('trading:back', async () => logout());
            history.push(routes.index);
        } catch {
            // The account menu remains available if a logout request fails.
        }
    };

    const toggleFullscreen = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen();
        } catch {
            setIsFullscreen(!!document.fullscreenElement);
        }
    };

    return (
        <footer className='app-status-bar' aria-label='Platform status and controls'>
            <span className='app-status-bar__connection' aria-label='Connected' title='Connected' />
            <time className='app-status-bar__time' dateTime={now.toISOString()}>{formatUtc(now)}</time>
            <button type='button' className='app-status-bar__button' onClick={() => setDarkMode(!is_dark_mode_on)} aria-label={is_dark_mode_on ? 'Switch to light theme' : 'Switch to dark theme'} title={is_dark_mode_on ? 'Switch to light theme' : 'Switch to dark theme'}>
                {is_dark_mode_on ? (
                    <svg viewBox='0 0 24 24' aria-hidden='true'><circle cx='12' cy='12' r='4' /><path d='M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42' /></svg>
                ) : (
                    <svg viewBox='0 0 24 24' aria-hidden='true'><path d='M20.2 15.4A8.5 8.5 0 0 1 8.6 3.8 8.7 8.7 0 1 0 20.2 15.4Z' /></svg>
                )}
            </button>
            {is_logged_in && (
                <button type='button' className='app-status-bar__button' onClick={() => void handleLogout()} aria-label='Log out' title='Log out'>
                    <svg viewBox='0 0 24 24' aria-hidden='true'><path d='M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M14 16l4-4-4-4m4 4H9' /></svg>
                    <span className='app-status-bar__tooltip'><Localize i18n_default_text='Log out' /></span>
                </button>
            )}
            <button type='button' className='app-status-bar__button' onClick={() => void toggleFullscreen()} aria-label={is_fullscreen ? 'Exit full screen' : 'Enter full screen'} title={is_fullscreen ? 'Exit full screen' : 'Full screen'}>
                {is_fullscreen ? (
                    <svg viewBox='0 0 24 24' aria-hidden='true'><path d='M8 3v5H3m13-5v5h5M8 21v-5H3m13 5v-5h5' /></svg>
                ) : (
                    <svg viewBox='0 0 24 24' aria-hidden='true'><path d='M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5' /></svg>
                )}
            </button>
        </footer>
    );
});

export default AppStatusBar;
