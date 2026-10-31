import React from 'react';
import { useHistory, useLocation } from 'react-router-dom';

import { formatMoney, getContractPath, routes } from '@deriv/shared';
import { DataTable, IconTradeTypes, Money, SymbolIconsMapper } from '@deriv/components';
import { observer, useStore } from '@deriv/stores';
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
        contract_id?: number;
        reference?: string;
        trade_type: string;
        symbol?: string;
        contract_type?: string;
        barrier?: string;
        entry_spot?: number | string;
        exit_spot?: number | string;
        buy_price: number;
        payout?: number;
        profit?: number;
        status: string;
        time: number;
        currency?: string;
        duration?: number;
        duration_unit?: string;
        ticks_elapsed?: number;
        started_at?: number;
        expires_at?: number;
        current_value?: number;
        can_sell?: boolean;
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

const EmptyTableLoader = () => null;

const readList = <T,>(key: string): T[] => {
    try {
        const parsed = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const downloadCsv = (filename: string, rows: unknown[][]) => {
    const csv = rows.map(row => row.map(value => {
        const text = String(value ?? '');
        const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
        return `"${safe.replace(/"/g, '""')}"`;
    }).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
};

const BotActivityPanel = observer(() => {
    const history = useHistory();
    const { pathname } = useLocation();
    const { client, portfolio } = useStore();
    const account_id = client.loginid || 'guest';
    const [tab, setTab] = React.useState<'summary' | 'transactions' | 'journal'>('summary');
    const [is_collapsed, setIsCollapsed] = React.useState(false);
    const [journal_filter, setJournalFilter] = React.useState('all');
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
            try {
                sessionStorage.setItem('deriv_bot_pending_run', 'true');
            } catch {
                // Navigation to Bot Builder still works if session storage is unavailable.
            }
            history.push(routes.bot);
            return;
        }
        window.dispatchEvent(new CustomEvent('deriv-bot-command', { detail: { command: 'run' } }));
    };
    const requestStop = () => window.dispatchEvent(new CustomEvent('deriv-bot-command', { detail: { command: 'stop' } }));
    const requestReset = () => {
        if (activity.is_running) return;
        window.dispatchEvent(new CustomEvent('deriv-bot-command', { detail: { command: 'reset' } }));
        try {
            localStorage.removeItem(storage_key(account_id, 'stats'));
            localStorage.removeItem(storage_key(account_id, 'transactions'));
            localStorage.removeItem(storage_key(account_id, 'journal'));
            localStorage.removeItem(storage_key(account_id, 'activity'));
        } catch {
            // The panel can still reset its visible state when storage is unavailable.
        }
        setActivity(empty_activity(account_id));
    };
    const money = (value: number) => formatMoney(client.currency || 'USD', Number(value || 0), true);
    // Bot activity is persisted locally, while manual contracts arrive through
    // the live portfolio store. Merge them by contract ID so the shared panel
    // reflects trades opened from either flow without showing bot trades twice.
    const live_transactions: TActivity['transactions'] = (portfolio.all_positions || []).map(position => {
        const contract = position.contract_info || {};
        const contract_id = Number(contract.contract_id || position.id);
        const buy_price = Number(contract.buy_price ?? position.purchase ?? 0);
        const profit_value = contract.profit ?? position.profit_loss;
        const profit = profit_value === undefined || profit_value === null ? undefined : Number(profit_value);
        const status = contract.is_sold || position.is_sold
            ? (contract.status === 'won' || position.result === 'won' ? 'won' : 'lost')
            : 'open';
        const raw_time = Number(contract.date_start || contract.purchase_time || Date.now() / 1000);

        return {
            id: `live-${contract_id}`,
            contract_id,
            reference: String(contract.transaction_id || contract.transaction_ids?.buy || contract_id),
            trade_type: contract.contract_type || position.type || localize('Trade'),
            contract_type: contract.contract_type || position.type,
            symbol: contract.underlying_symbol || '',
            barrier: contract.barrier,
            entry_spot: contract.entry_spot,
            exit_spot: contract.exit_spot ?? position.exit_spot,
            buy_price,
            payout: Number(contract.payout ?? position.payout ?? 0),
            profit,
            status,
            time: raw_time < 1e12 ? raw_time * 1000 : raw_time,
            currency: contract.currency || client.currency || 'USD',
            duration: position.duration,
            duration_unit: contract.duration_unit || position.duration_unit,
            current_value: Number(contract.bid_price ?? position.indicative ?? 0),
            can_sell: position.is_valid_to_sell,
        };
    });
    const live_contract_ids = new Set(live_transactions.map(transaction => transaction.contract_id));
    const transactions = [
        ...live_transactions,
        ...activity.transactions.filter(transaction => !transaction.contract_id || !live_contract_ids.has(transaction.contract_id)),
    ].sort((first, second) => second.time - first.time);
    const closed_transactions = transactions.filter(transaction => transaction.status === 'won' || transaction.status === 'lost');
    const summary = {
        total_stake: transactions.reduce((total, transaction) => total + Number(transaction.buy_price || 0), 0),
        total_payout: closed_transactions.reduce((total, transaction) => total + (transaction.status === 'won'
            ? Number(transaction.buy_price || 0) + Number(transaction.profit || 0)
            : 0), 0),
        number_of_runs: transactions.length,
        contracts_lost: closed_transactions.filter(transaction => transaction.status === 'lost').length,
        contracts_won: closed_transactions.filter(transaction => transaction.status === 'won').length,
        profit: transactions.reduce((total, transaction) => total + Number(transaction.profit || 0), 0),
    };
    const recent_tx = transactions[0];
    const transaction_columns: React.ComponentProps<typeof DataTable>['columns'] = [
        {
            title: localize('Type'),
            col_index: 'trade_type',
            renderCellContent: ({ row_obj }) => {
                const transaction = row_obj as TActivity['transactions'][number];
                return (
                    <div className='bot-activity-panel__transaction-type'>
                        <SymbolIconsMapper symbol={transaction.symbol || ''} iconSize='sm' />
                        {transaction.contract_type && <IconTradeTypes type={transaction.contract_type} iconSize='sm' />}
                    </div>
                );
            },
        },
        {
            title: localize('Entry/Exit spot'),
            col_index: 'entry_spot',
            renderCellContent: ({ row_obj }) => {
                const transaction = row_obj as TActivity['transactions'][number];
                return (
                    <div className='bot-activity-panel__transaction-spots'>
                        <span>{transaction.entry_spot ?? '—'}</span>
                        <span>{transaction.exit_spot ?? (transaction.status === 'open' ? localize('Open') : '—')}</span>
                    </div>
                );
            },
        },
        {
            title: localize('Buy price and P/L'),
            col_index: 'buy_price',
            renderCellContent: ({ row_obj }) => {
                const transaction = row_obj as TActivity['transactions'][number];
                return (
                    <div className='bot-activity-panel__transaction-values'>
                        <Money amount={transaction.buy_price} currency={transaction.currency || client.currency || 'USD'} show_currency />
                        {transaction.profit !== undefined ? (
                            <span className={transaction.profit >= 0 ? 'is-profit' : 'is-loss'}>
                                <Money amount={transaction.profit} currency={transaction.currency || client.currency || 'USD'} has_sign show_currency />
                            </span>
                        ) : (
                            <span>{localize('Open')}</span>
                        )}
                    </div>
                );
            },
        },
    ];
    const contract_progress = recent_tx?.duration && recent_tx.duration_unit === 't'
        ? Math.min(100, Math.max(5, ((recent_tx.ticks_elapsed || 0) / recent_tx.duration) * 100))
        : recent_tx?.started_at && recent_tx.expires_at
          ? Math.min(100, Math.max(5, ((Date.now() - recent_tx.started_at) / Math.max((recent_tx.expires_at - recent_tx.started_at) * 1000, 1000)) * 100))
          : 40;
    const filtered_journal = activity.journal.filter(entry => {
        const message = entry.message.toLowerCase();
        if (journal_filter === 'bought') return /purchased|bought/.test(message);
        if (journal_filter === 'wins') return message.includes('won');
        if (journal_filter === 'losses') return /lost|loss/.test(message);
        if (journal_filter === 'errors') return entry.type === 'error';
        return true;
    });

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
                    </button>
                ))}
                <button type='button' className='bot-activity-panel__toggle' aria-label={localize('Toggle panel')} onClick={() => setIsCollapsed(value => !value)}>{is_collapsed ? '‹' : '›'}</button>
            </div>
            {!is_collapsed && (
                <>
                    <div className='bot-activity-panel__body'>
                        {tab === 'summary' && (
                            recent_tx ? (
                                <article className={`bot-activity-panel__contract${recent_tx.status === 'open' ? ' is-open' : recent_tx.status === 'lost' || recent_tx.status === 'error' ? ' is-loss' : ' is-win'}`}>
                                    <header>
                                        <strong>{recent_tx.symbol || localize('Deriv market')} · {recent_tx.trade_type}</strong>
                                        <span>{recent_tx.status === 'open' ? localize('In progress') : recent_tx.status === 'won' ? localize('Closed') : localize('Closed')}</span>
                                    </header>
                                    {recent_tx.status === 'open' ? (
                                        <>
                                            <div className='bot-activity-panel__contract-progress'><span>{recent_tx.duration ? `${recent_tx.duration} ${recent_tx.duration_unit === 't' ? localize('ticks') : recent_tx.duration_unit || localize('ticks')}` : localize('Contract')}</span><div><i style={{ width: `${contract_progress}%` }} /></div></div>
                                            <div className='bot-activity-panel__contract-metrics'>
                                                <span><Localize i18n_default_text='Total profit/loss' /><strong className={(recent_tx.profit || 0) >= 0 ? 'is-profit' : 'is-loss'}>{recent_tx.profit !== undefined ? money(recent_tx.profit) : '—'}</strong></span>
                                                <span><Localize i18n_default_text='Contract value' /><strong>{recent_tx.current_value !== undefined ? money(recent_tx.current_value) : '—'}</strong></span>
                                                <span><Localize i18n_default_text='Stake' /><strong>{money(recent_tx.buy_price)}</strong></span>
                                                <span><Localize i18n_default_text='Potential payout' /><strong>{money(recent_tx.payout || 0)}</strong></span>
                                            </div>
                                            <small>{recent_tx.can_sell ? localize('Resale available') : localize('Resale not offered')}</small>
                                        </>
                                    ) : (
                                        <div className={`bot-activity-panel__closed-result ${recent_tx.status === 'won' ? 'is-profit' : 'is-loss'}`}>
                                            <strong>⚑ <Localize i18n_default_text='Closed' /></strong>
                                            <b>{recent_tx.profit !== undefined ? money(recent_tx.profit) : localize('Not settled')}</b>
                                        </div>
                                    )}
                                </article>
                            ) : activity.is_running ? (
                                <div className='bot-activity-panel__waiting'><i /><p><Localize i18n_default_text='Your bot is running and waiting for a signal to buy a contract.' /></p></div>
                            ) : (
                                <div className='bot-activity-panel__empty'><span aria-hidden='true'>▤</span><p><Localize i18n_default_text='When you’re ready to trade, hit Run. You’ll be able to track your bot’s performance here.' /></p></div>
                            )
                        )}
                        {tab === 'transactions' && (
                            <>
                                <div className='bot-activity-panel__table-actions'>
                                    <button type='button' disabled={!transactions.length} onClick={() => downloadCsv('trades.csv', [['Time', 'Reference', 'Market', 'Trade type', 'Entry', 'Exit', 'Buy price', 'Payout', 'Profit', 'Status'], ...transactions.map(tx => [new Date(tx.time).toISOString(), tx.reference || tx.id, tx.symbol, tx.trade_type, tx.entry_spot, tx.exit_spot, tx.buy_price, tx.payout, tx.profit, tx.status])])}>Download</button>
                                    <button type='button' disabled={!transactions.some(tx => tx.contract_id)} onClick={() => {
                                        const transaction = transactions.find(tx => tx.contract_id);
                                        if (transaction?.contract_id) history.push(getContractPath(transaction.contract_id));
                                    }}>View Detail</button>
                                    <button type='button' disabled={activity.is_running} onClick={requestReset}>Reset</button>
                                </div>
                                {transactions.length ? (
                                    <DataTable
                                        className='bot-activity-panel__transactions-table'
                                        columns={transaction_columns}
                                        content_loader={EmptyTableLoader}
                                        data_source={transactions}
                                        getRowAction={row => {
                                            const transaction = row as TActivity['transactions'][number];
                                            return transaction.contract_id ? getContractPath(transaction.contract_id) : undefined;
                                        }}
                                        getRowSize={() => 62}
                                        keyMapper={row => (row as TActivity['transactions'][number]).id}
                                    />
                                ) : <p className='bot-activity-panel__empty-copy'><Localize i18n_default_text='Your bot transactions will appear here when it runs.' /></p>}
                            </>
                        )}
                        {tab === 'journal' && (
                            activity.journal.length ? (
                                <>
                                    <div className='bot-activity-panel__table-actions'>
                                        <label>Filter<select value={journal_filter} onChange={event => setJournalFilter(event.target.value)}><option value='all'>All events</option><option value='bought'>Bought</option><option value='wins'>Wins</option><option value='losses'>Losses</option><option value='errors'>Errors</option></select></label>
                                        <button type='button' disabled={!filtered_journal.length} onClick={() => downloadCsv('bot-journal.csv', [['Time', 'Type', 'Message'], ...filtered_journal.map(entry => [new Date(entry.time).toISOString(), entry.type, entry.message])])}>Download</button>
                                    </div>
                                    <ul className='bot-activity-panel__list'>{filtered_journal.map(entry => <li key={entry.id}><div><strong>{entry.message}</strong><small>{new Date(entry.time).toLocaleString()}</small></div><span>{entry.type}</span></li>)}</ul>
                                </>
                            ) : <p className='bot-activity-panel__empty-copy'><Localize i18n_default_text='Bot events and messages will appear here.' /></p>
                        )}
                    </div>
                    <footer className='bot-activity-panel__footer'>
                        <span><Localize i18n_default_text='Total stake' /> <strong>{money(summary.total_stake)}</strong></span>
                        <span><Localize i18n_default_text='Total payout' /> <strong>{money(summary.total_payout)}</strong></span>
                        <span><Localize i18n_default_text='Runs' /> <strong>{summary.number_of_runs}</strong></span>
                        <span><Localize i18n_default_text='Contracts lost' /> <strong>{summary.contracts_lost}</strong></span>
                        <span><Localize i18n_default_text='Contracts won' /> <strong>{summary.contracts_won}</strong></span>
                        <span><Localize i18n_default_text='Total profit/loss' /> <strong className={summary.profit >= 0 ? 'is-profit' : 'is-loss'}>{money(summary.profit)}</strong></span>
                    </footer>
                </>
            )}
        </aside>
    );
});

export default BotActivityPanel;
