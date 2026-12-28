import React from 'react';

import { useWS } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { localize } from '@deriv-com/translations';

import { getStoredToken } from 'Services/oauth';

type TActivity = {
    account_id: string;
    is_running: boolean;
    run_status: string;
    run_error: string;
    stats: {
        total_stake: number;
        total_payout: number;
        number_of_runs: number;
        contracts_lost: number;
        contracts_won: number;
        profit: number;
    };
    transactions: Array<Record<string, unknown> & { id: string; status: string }>;
    journal: Array<{ id: string; time: number; type: string; message: string }>;
};

const storage_key = (account_id: string, key: string) =>
    `deriv_bot_v1_${encodeURIComponent(account_id || 'guest')}_${key}`;

const empty_activity = (account_id: string): TActivity => ({
    account_id,
    is_running: false,
    run_status: 'Ready',
    run_error: '',
    stats: { total_stake: 0, total_payout: 0, number_of_runs: 0, contracts_lost: 0, contracts_won: 0, profit: 0 },
    transactions: [],
    journal: [],
});

const read_list = <T,>(key: string): T[] => {
    try {
        const value = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
};

const BotActivityPanel = observer(
    ({ is_mobile = false, hide_panel = false }: { is_mobile?: boolean; hide_panel?: boolean }) => {
        const { client, common } = useStore();
        const ws = useWS();
        const api = ws?.get?.() || ws;
        const account_id = client.loginid || 'guest';
        const [activity, setActivity] = React.useState<TActivity>(() => empty_activity(account_id));
        const activity_ref = React.useRef(activity);
        const [is_collapsed, setIsCollapsed] = React.useState(false);
        const [is_mobile_panel_open, setIsMobilePanelOpen] = React.useState(false);
        const panel_iframe_ref = React.useRef<HTMLIFrameElement>(null);
        const runbar_iframe_ref = React.useRef<HTMLIFrameElement>(null);
        const [panel_ready, setPanelReady] = React.useState(false);
        const [runbar_ready, setRunbarReady] = React.useState(false);

        React.useEffect(() => {
            activity_ref.current = activity;
        }, [activity]);

        React.useEffect(() => {
            const win = window as Window & {
                matechBotBridge?: {
                    api: unknown;
                    token: string | null;
                    client: {
                        is_logged_in: boolean;
                        loginid: string;
                        currency: string;
                        balance: string | number;
                        account_list: typeof client.account_list;
                    };
                    language: string;
                };
            };
            win.matechBotBridge = {
                api,
                token: getStoredToken(),
                client: {
                    is_logged_in: client.is_logged_in,
                    loginid: client.loginid || '',
                    currency: client.currency || 'USD',
                    balance: client.balance || '0',
                    account_list: client.account_list || [],
                },
                language: common.current_language,
            };
            window.dispatchEvent(new Event('matech-bot-bridge-updated'));
        }, [
            api,
            client.account_list,
            client.balance,
            client.currency,
            client.is_logged_in,
            client.loginid,
            common.current_language,
        ]);

        React.useEffect(() => {
            const refresh = () => {
                const next = empty_activity(account_id);
                try {
                    next.stats = {
                        ...next.stats,
                        ...JSON.parse(localStorage.getItem(storage_key(account_id, 'stats')) || '{}'),
                    };
                    const persisted = JSON.parse(localStorage.getItem(storage_key(account_id, 'activity')) || '{}');
                    next.run_status = persisted.run_status || 'Ready';
                    next.run_error = persisted.run_error || '';
                } catch {
                    // Keep the empty activity record if local storage is malformed.
                }
                next.transactions = read_list(storage_key(account_id, 'transactions'));
                next.journal = read_list(storage_key(account_id, 'journal'));
                setActivity(next);
            };
            refresh();

            const on_activity = (event: Event) => {
                const next = (event as CustomEvent<TActivity>).detail;
                if (next?.account_id === account_id) setActivity(next);
            };
            const on_builder_message = (event: MessageEvent) => {
                if (event.origin !== window.location.origin) return;
                const builder = document.getElementById('deriv-official-bot-frame') as HTMLIFrameElement | null;
                if (event.source !== builder?.contentWindow) return;
                if (
                    event.data?.type === 'deriv-bot-activity-update' &&
                    event.data.activity?.account_id === account_id
                ) {
                    setActivity(event.data.activity);
                }
            };
            const on_runtime_status = (event: MessageEvent) => {
                if (event.origin !== window.location.origin || event.data?.type !== 'deriv-bot-runtime-status') return;
                const runtime = document.getElementById('deriv-official-bot-frame') as HTMLIFrameElement | null;
                if (event.source !== runtime?.contentWindow || event.data.account_id !== account_id) return;
                try {
                    if (localStorage.getItem('deriv_bot_pending_run') === 'true') {
                        localStorage.removeItem('deriv_bot_pending_run');
                        (event.source as Window | null)?.postMessage(
                            { type: 'deriv-bot-command', command: 'run' },
                            window.location.origin
                        );
                    }
                } catch {
                    // The runtime is still available from the builder page.
                }
                setActivity(current => ({
                    ...current,
                    is_running: !!event.data.is_running,
                    run_status: event.data.run_status || (event.data.is_running ? 'Running' : 'Ready'),
                    stats: event.data.stats || current.stats,
                    transactions: Array.isArray(event.data.transactions)
                        ? event.data.transactions
                        : current.transactions,
                    journal: Array.isArray(event.data.journal) ? event.data.journal : current.journal,
                }));
            };
            const on_panel_message = (event: MessageEvent) => {
                if (event.origin !== window.location.origin || event.source !== panel_iframe_ref.current?.contentWindow)
                    return;
                if (event.data?.type === 'deriv-bot-panel-ready') {
                    setPanelReady(true);
                    (event.source as WindowProxy).postMessage(
                        { type: 'deriv-bot-activity-sync', activity: activity_ref.current },
                        window.location.origin
                    );
                }
                if (event.data?.type === 'deriv-bot-activity-cleared') {
                    localStorage.removeItem(storage_key(account_id, 'stats'));
                    localStorage.removeItem(storage_key(account_id, 'transactions'));
                    localStorage.removeItem(storage_key(account_id, 'journal'));
                    localStorage.removeItem(storage_key(account_id, 'activity'));
                    setActivity(empty_activity(account_id));
                }
            };
            const on_runbar_message = (event: MessageEvent) => {
                if (
                    event.origin !== window.location.origin ||
                    event.source !== runbar_iframe_ref.current?.contentWindow
                )
                    return;
                if (event.data?.type === 'deriv-bot-panel-ready') setRunbarReady(true);
                if (event.data?.type === 'deriv-bot-command' && ['run', 'stop'].includes(event.data.command)) {
                    window.dispatchEvent(
                        new CustomEvent('deriv-bot-command', { detail: { command: event.data.command } })
                    );
                }
            };

            window.addEventListener('storage', refresh);
            window.addEventListener('deriv-bot-activity', on_activity);
            window.addEventListener('message', on_builder_message);
            window.addEventListener('message', on_runtime_status);
            window.addEventListener('message', on_panel_message);
            window.addEventListener('message', on_runbar_message);
            return () => {
                window.removeEventListener('storage', refresh);
                window.removeEventListener('deriv-bot-activity', on_activity);
                window.removeEventListener('message', on_builder_message);
                window.removeEventListener('message', on_runtime_status);
                window.removeEventListener('message', on_panel_message);
                window.removeEventListener('message', on_runbar_message);
            };
        }, [account_id]);

        React.useEffect(() => {
            if (panel_ready) {
                panel_iframe_ref.current?.contentWindow?.postMessage(
                    { type: 'deriv-bot-activity-sync', activity },
                    window.location.origin
                );
            }
            if (runbar_ready) {
                runbar_iframe_ref.current?.contentWindow?.postMessage(
                    { type: 'deriv-bot-activity-sync', activity },
                    window.location.origin
                );
            }
        }, [activity, panel_ready, runbar_ready]);

        const runbar = (
            <iframe
                ref={runbar_iframe_ref}
                className='bot-activity-runbar'
                title={localize('Bot run controls')}
                src='/bot/official/?embed=panel&host=runbar#bot_builder'
                allow='clipboard-read; clipboard-write'
            />
        );

        if (is_mobile) {
            return (
                <>
                    <button
                        type='button'
                        className='mobile-activity-bar'
                        aria-expanded={is_mobile_panel_open}
                        onClick={() => setIsMobilePanelOpen(value => !value)}
                    >
                        <span>{localize('Bot activity')}</span>
                        <span>{activity.is_running ? activity.run_status : localize('Open panel')}</span>
                    </button>
                    {is_mobile_panel_open && (
                        <div
                            className='bot-activity-panel bot-activity-panel--mobile'
                            aria-label={localize('Bot activity')}
                        >
                            <button
                                type='button'
                                className='mobile-activity-panel__close'
                                aria-label={localize('Close activity panel')}
                                onClick={() => setIsMobilePanelOpen(false)}
                            >
                                ×
                            </button>
                            <iframe
                                ref={panel_iframe_ref}
                                className='bot-activity-panel__iframe'
                                title={localize('Bot activity')}
                                src='/bot/official/?embed=panel&host=activity#bot_builder'
                                allow='clipboard-read; clipboard-write'
                            />
                        </div>
                    )}
                    {runbar}
                </>
            );
        }

        if (hide_panel) return runbar;

        return (
            <>
                <aside
                    className={`bot-activity-panel${is_collapsed ? ' bot-activity-panel--collapsed' : ''}`}
                    aria-label={localize('Bot activity')}
                >
                    <div className='bot-activity-panel__divider'>
                        <button
                            type='button'
                            className='bot-activity-panel__toggle bot-activity-panel__toggle--floating'
                            aria-label={localize(is_collapsed ? 'Show activity panel' : 'Hide activity panel')}
                            onClick={() => setIsCollapsed(value => !value)}
                        >
                            <svg viewBox='0 0 16 24' aria-hidden='true' focusable='false'>
                                {is_collapsed ? (
                                    <path d='m2 3 5 5-5 5m6-10 5 5-5 5' />
                                ) : (
                                    <path d='m14 3-5 5 5 5M8 3 3 8l5 5' />
                                )}
                            </svg>
                        </button>
                    </div>
                    <iframe
                        ref={panel_iframe_ref}
                        className='bot-activity-panel__iframe'
                        title={localize('Bot activity')}
                        src='/bot/official/?embed=panel&host=activity#bot_builder'
                        allow='clipboard-read; clipboard-write'
                        aria-hidden={is_collapsed}
                    />
                </aside>
                {runbar}
            </>
        );
    }
);

export default BotActivityPanel;
