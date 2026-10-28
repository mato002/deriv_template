import React from 'react';
import { useHistory, useLocation } from 'react-router-dom';

import { formatMoney, routes } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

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
    transactions: Array<{
        id: string;
        trade_type: string;
        symbol?: string;
        buy_price: number;
        payout?: number;
        profit?: number;
        status: string;
        time: number;
    }>;
    journal: Array<{ id: string; time: number; type: string; message: string }>;
};

const storage_key = (account_id: string, key: string) => `deriv_bot_v1_${encodeURIComponent(account_id || 'guest')}_${key}`;

const empty_activity = (account_id: string): TActivity => ({
    account_id,
    is_running: false,
    run_status: 'Ready',
    run_error: '',
    stats: { total_stake: 0, total_payout: 0, number_of_runs: 0, contracts_lost: 0, contracts_won: 0, profit: 0 },
    transactions: [],
    journal: [],
});

const readList = <T,>(key: string): T[] => {
    try {
        const parsed = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const BotActivityPanel = () => {
    const history = useHistory();
    const { pathname } = useLocation();
    const { client } = useStore();
    const account_id = client.loginid || 'guest';
    const [tab, setTab] = React.useState<'summary' | 'transactions' | 'journal'>('summary');
    const [is_collapsed, setIsCollapsed] = React.useState(false);
    const [activity, setActivity] = React.useState<TActivity>(() => empty_activity(account_id));

    React.useEffect(() => {
        const refresh = () => {
            const next = empty_activity(account_id);
            try {
                next.stats = { ...next.stats, ...JSON.parse(localStorage.getItem(storage_key(account_id, 'stats')) || '{}') };
                const persisted = JSON.parse(localStorage.getItem(storage_key(account_id, 'activity')) || '{}');
                next.run_status = persisted.run_status || 'Ready';
                next.run_error = persisted.run_error || '';
            } catch {
                // Keep empty summary if persisted activity is malformed.
            }
            next.transactions = readList(storage_key(account_id, 'transactions'));
            next.journal = readList(storage_key(account_id, 'journal'));
            setActivity(next);
        };
        refresh();
        const on_activity = (event: Event) => {
            const detail = (event as CustomEvent<TActivity>).detail;
            if (detail?.account_id === account_id) setActivity(detail);
        };
        window.addEventListener('deriv-bot-activity', on_activity);
        window.addEventListener('storage', refresh);
        return () => {
            window.removeEventListener('deriv-bot-activity', on_activity);
            window.removeEventListener('storage', refresh);
        };
    }, [account_id]);

    const requestRun = () => {
        if (!client.is_logged_in) return;
        if (!pathname.startsWith(routes.bot)) {
            history.push(routes.bot);
            return;
        }
        window.dispatchEvent(new CustomEvent('deriv-bot-command', { detail: { command: 'run' } }));
    };
    const requestStop = () => window.dispatchEvent(new CustomEvent('deriv-bot-command', { detail: { command: 'stop' } }));
    const money = (value: number) => formatMoney(client.currency || 'USD', Number(value || 0), true);

    return (
        <aside className={`bot-activity-panel${is_collapsed ? ' bot-activity-panel--collapsed' : ''}`} aria-label={localize('Bot activity')}>
            {!is_collapsed && (
                <div className='bot-activity-panel__runbar'>
                    <button type='button' className={activity.is_running ? 'is-running' : ''} onClick={activity.is_running ? requestStop : requestRun}>
                        {activity.is_running ? (
                            <Localize i18n_default_text='Stop' />
                        ) : pathname.startsWith(routes.bot) ? (
                            <Localize i18n_default_text='Run' />
                        ) : (
                            <Localize i18n_default_text='Open Bot Builder' />
                        )}
                    </button>
                    <div role='status' aria-live='polite'>
                        <strong className={activity.run_error ? 'is-error' : ''}>{activity.run_error || activity.run_status}</strong>
                        <span className={activity.is_running ? 'is-running' : ''} />
                    </div>
                </div>
            )}
            <div className='bot-activity-panel__tabs' role='tablist' aria-label={localize('Bot activity')}>
                {(['summary', 'transactions', 'journal'] as const).map(item => (
                    <button key={item} type='button' role='tab' aria-selected={tab === item} className={tab === item ? 'is-active' : ''} onClick={() => setTab(item)}>
                        {item === 'summary' ? localize('Summary') : item === 'transactions' ? localize('Transactions') : localize('Journal')}
                        {item === 'transactions' && activity.transactions.some(tx => tx.status === 'open') && <b>{activity.transactions.filter(tx => tx.status === 'open').length}</b>}
                    </button>
                ))}
                <button type='button' className='bot-activity-panel__toggle' aria-label={localize('Toggle panel')} onClick={() => setIsCollapsed(value => !value)}>{is_collapsed ? '‹' : '›'}</button>
            </div>
            {!is_collapsed && (
                <>
                    <div className='bot-activity-panel__body'>
                        {tab === 'summary' && (
                            activity.stats.number_of_runs || activity.is_running ? (
                                <div className='bot-activity-panel__summary-grid'>
                                    <article><span><Localize i18n_default_text='Total stake' /></span><strong>{money(activity.stats.total_stake)}</strong></article>
                                    <article><span><Localize i18n_default_text='Total payout' /></span><strong>{money(activity.stats.total_payout)}</strong></article>
                                    <article><span><Localize i18n_default_text='No. of runs' /></span><strong>{activity.stats.number_of_runs}</strong></article>
                                    <article><span><Localize i18n_default_text='Contracts lost' /></span><strong>{activity.stats.contracts_lost}</strong></article>
                                    <article><span><Localize i18n_default_text='Contracts won' /></span><strong>{activity.stats.contracts_won}</strong></article>
                                    <article><span><Localize i18n_default_text='Total profit/loss' /></span><strong className={activity.stats.profit >= 0 ? 'is-profit' : 'is-loss'}>{money(activity.stats.profit)}</strong></article>
                                </div>
                            ) : (
                                <div className='bot-activity-panel__empty'><span aria-hidden='true'>▤</span><p><Localize i18n_default_text='When you’re ready to trade, hit Run. You’ll be able to track your bot’s performance here.' /></p></div>
                            )
                        )}
                        {tab === 'transactions' && (
                            activity.transactions.length ? (
                                <ul className='bot-activity-panel__list'>{activity.transactions.map(tx => (
                                    <li key={tx.id}><div><strong>{tx.trade_type}</strong><small>{tx.symbol || ''} · {new Date(tx.time).toLocaleTimeString()}</small></div><span className={tx.status === 'won' ? 'is-profit' : tx.status === 'lost' ? 'is-loss' : ''}>{tx.profit === undefined ? tx.status : money(tx.profit)}</span></li>
                                ))}</ul>
                            ) : <p className='bot-activity-panel__empty-copy'><Localize i18n_default_text='Your bot transactions will appear here when it runs.' /></p>
                        )}
                        {tab === 'journal' && (
                            activity.journal.length ? (
                                <ul className='bot-activity-panel__list'>{activity.journal.map(entry => <li key={entry.id}><div><strong>{entry.message}</strong><small>{new Date(entry.time).toLocaleTimeString()}</small></div><span>{entry.type}</span></li>)}</ul>
                            ) : <p className='bot-activity-panel__empty-copy'><Localize i18n_default_text='Bot events and messages will appear here.' /></p>
                        )}
                    </div>
                    <footer className='bot-activity-panel__footer'>
                        <span><Localize i18n_default_text='Total stake' /> <strong>{money(activity.stats.total_stake)}</strong></span>
                        <span><Localize i18n_default_text='Total payout' /> <strong>{money(activity.stats.total_payout)}</strong></span>
                        <span><Localize i18n_default_text='Runs' /> <strong>{activity.stats.number_of_runs}</strong></span>
                        <span><Localize i18n_default_text='Contracts lost' /> <strong>{activity.stats.contracts_lost}</strong></span>
                        <span><Localize i18n_default_text='Contracts won' /> <strong>{activity.stats.contracts_won}</strong></span>
                        <span><Localize i18n_default_text='Total profit/loss' /> <strong className={activity.stats.profit >= 0 ? 'is-profit' : 'is-loss'}>{money(activity.stats.profit)}</strong></span>
                    </footer>
                </>
            )}
        </aside>
    );
};

export default BotActivityPanel;
