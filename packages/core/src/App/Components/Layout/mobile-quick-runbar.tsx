import React from 'react';
import { useLocation } from 'react-router-dom';

import { routes } from '@deriv/shared';
import { Localize } from '@deriv-com/translations';

import './mobile-quick-runbar.scss';

const MobileQuickRunBar = () => {
    const { pathname } = useLocation();
    const is_bot_builder = pathname.startsWith(routes.bot);
    const [is_bot_running, setIsBotRunning] = React.useState(false);
    const [is_activity_open, setIsActivityOpen] = React.useState(false);

    React.useEffect(() => {
        if (!is_bot_builder) return undefined;
        const on_builder_activity = (event: MessageEvent) => {
            const builder = document.getElementById('deriv-official-bot-frame') as HTMLIFrameElement | null;
            if (event.origin !== window.location.origin || event.source !== builder?.contentWindow) return;
            if (event.data?.type === 'deriv-bot-activity-update') {
                setIsBotRunning(!!event.data.activity?.is_running);
            }
            if (event.data?.type === 'deriv-bot-runtime-status') {
                setIsBotRunning(!!event.data.is_running);
            }
            if (event.data?.type === 'deriv-bot-panel-state') {
                setIsActivityOpen(!!event.data.is_open);
            }
        };
        window.addEventListener('message', on_builder_activity);
        return () => window.removeEventListener('message', on_builder_activity);
    }, [is_bot_builder]);

    const run = () => {
        if (is_bot_builder) {
            window.dispatchEvent(
                new CustomEvent('deriv-bot-command', { detail: { command: is_bot_running ? 'stop' : 'run' } })
            );
            return;
        }
        if (pathname.startsWith(routes.speedbot)) {
            window.dispatchEvent(new CustomEvent('deriv-speedbot-command', { detail: { command: 'run' } }));
            return;
        }
        if (pathname.startsWith(routes.quickbot)) {
            window.dispatchEvent(new CustomEvent('deriv-quickbot-command', { detail: { command: 'run' } }));
            return;
        }
        if (pathname.startsWith(routes.double_double)) {
            window.dispatchEvent(new CustomEvent('deriv-double-double-command', { detail: { command: 'run' } }));
            return;
        }
        window.dispatchEvent(
            new CustomEvent('deriv-page-trade-command', {
                detail: {
                    command: 'run',
                    report: (status: string, is_error = false) => {
                        window.dispatchEvent(
                            new CustomEvent('deriv-mobile-run-status', { detail: { status, is_error } })
                        );
                    },
                },
            })
        );
    };

    const open_activity = () => {
        window.dispatchEvent(
            new CustomEvent('deriv-bot-panel-command', {
                detail: { command: is_activity_open ? 'close' : 'open' },
            })
        );
    };

    return (
        <div className='mobile-quick-runbar'>
            <button type='button' className='mobile-quick-runbar__run' onClick={run}>
                <span aria-hidden='true'>{is_bot_running ? '■' : '▶'}</span>
                {is_bot_running ? <Localize i18n_default_text='Stop' /> : <Localize i18n_default_text='Run' />}
            </button>
            <div className='mobile-quick-runbar__execution' role='status' aria-live='polite'>
                <strong>
                    <Localize i18n_default_text='Ready' />
                </strong>
            </div>
            {is_bot_builder && (
                <button type='button' className='mobile-quick-runbar__activity' onClick={open_activity}>
                    {is_activity_open ? (
                        <Localize i18n_default_text='Close' />
                    ) : (
                        <Localize i18n_default_text='Activity' />
                    )}
                </button>
            )}
        </div>
    );
};

export default MobileQuickRunBar;
