import React from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';

import { bot_store } from '@deriv/bot/src/Stores/bot-store';
import { DataTable, IconTradeTypes, SymbolIconsMapper } from '@deriv/components';
import { routes, useWS } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import { getStoredToken } from 'Services/oauth';

import { useDisplayMoney } from './Header/currency-display';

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
        buy_reference?: string;
        sell_reference?: string;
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

const EmptyTableLoader = () => null;

const formatUtcDateTime = (timestamp?: number) => {
    if (!timestamp || !Number.isFinite(Number(timestamp))) return '—';
    const milliseconds = Number(timestamp) < 1e12 ? Number(timestamp) * 1000 : Number(timestamp);
    const date = new Date(milliseconds);
    return Number.isNaN(date.getTime()) ? '—' : `${date.toISOString().slice(0, 19).replace('T', ' ')} GMT`;
};

const marketName = (symbol?: string) => {
    if (!symbol) return localize('Deriv market');
    const one_second_market = symbol.match(/^1HZ(10|15|25|30|50|75|90|100)V$/);
    if (one_second_market) return `Volatility ${one_second_market[1]} (1s) Index`;
    const volatility_market = symbol.match(/^R_(10|25|50|75|100)$/);
    if (volatility_market) return `Volatility ${volatility_market[1]} Index`;
    return symbol;
};

const contractName = (transaction: TActivity['transactions'][number]) => {
    const type = transaction.contract_type || transaction.trade_type;
    const labels: Record<string, string> = {
        CALL: localize('Rise'),
        CALLE: localize('Rise Equals'),
        PUT: localize('Fall'),
        PUTE: localize('Fall Equals'),
        DIGITEVEN: localize('Even'),
        DIGITODD: localize('Odd'),
        DIGITMATCH: localize('Matches'),
        DIGITDIFF: localize('Differs'),
        RUNHIGH: localize('Only Ups'),
        RUNLOW: localize('Only Downs'),
    };
    if (type === 'DIGITOVER') return `${localize('Over')} ${transaction.barrier ?? ''}`.trim();
    if (type === 'DIGITUNDER') return `${localize('Under')} ${transaction.barrier ?? ''}`.trim();
    return labels[type] || type || localize('Trade');
};

const TransactionDetailPopover = ({
    transaction,
    anchor_row,
    onClose,
}: {
    transaction: TActivity['transactions'][number];
    anchor_row: HTMLElement;
    onClose: () => void;
}) => {
    const content_ref = React.useRef<HTMLDivElement>(null);
    const [position, setPosition] = React.useState<{ left: number; top: number } | null>(null);

    React.useLayoutEffect(() => {
        const updatePosition = () => {
            const content = content_ref.current;
            if (!content || !anchor_row.isConnected) return onClose();
            const bounds = anchor_row.getBoundingClientRect();
            if (bounds.bottom < 0 || bounds.top > window.innerHeight) return onClose();
            const popover_width = content.offsetWidth || 204;
            const popover_height = content.offsetHeight;
            setPosition({
                left: Math.max(8, bounds.left - popover_width - 12),
                top: Math.max(
                    8,
                    Math.min(
                        window.innerHeight - popover_height - 8,
                        bounds.top + bounds.height / 2 - popover_height / 2
                    )
                ),
            });
        };
        const onOutsidePointerDown = (event: PointerEvent) => {
            if (!content_ref.current?.contains(event.target as Node) && !anchor_row.contains(event.target as Node))
                onClose();
        };
        updatePosition();
        document.addEventListener('scroll', updatePosition, true);
        document.addEventListener('pointerdown', onOutsidePointerDown);
        window.addEventListener('resize', updatePosition);
        return () => {
            document.removeEventListener('scroll', updatePosition, true);
            document.removeEventListener('pointerdown', onOutsidePointerDown);
            window.removeEventListener('resize', updatePosition);
        };
    }, [anchor_row, onClose]);

    const duration_unit = transaction.duration_unit === 't' ? 'ticks' : transaction.duration_unit || 'ticks';
    const started_at = transaction.started_at || transaction.time;
    const started_at_ms = started_at && started_at < 1e12 ? started_at * 1000 : started_at;
    const duration_multiplier: Record<string, number> = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 };
    const duration_ms = Number(transaction.duration || 0) * (duration_multiplier[transaction.duration_unit || ''] || 0);
    const exit_time =
        transaction.expires_at || (started_at_ms && duration_ms ? started_at_ms + duration_ms : undefined);
    const details = [
        {
            label: localize('Reference IDs'),
            value: `${transaction.buy_reference || transaction.reference || transaction.contract_id || '—'} (Buy)\n${transaction.sell_reference || '—'} (Sell)`,
            is_multiline: true,
        },
        { label: localize('Duration'), value: transaction.duration ? `${transaction.duration} ${duration_unit}` : '—' },
        { label: localize('Barrier'), value: transaction.barrier || '—' },
        { label: localize('Start time'), value: formatUtcDateTime(started_at) },
        { label: localize('Entry spot'), value: transaction.entry_spot ?? '—' },
        { label: localize('Exit time'), value: formatUtcDateTime(exit_time) },
    ];

    return createPortal(
        <div
            ref={content_ref}
            className='bot-activity-panel__transaction-detail'
            style={
                position
                    ? { left: `${position.left}px`, top: `${position.top}px` }
                    : { left: '-10000px', top: '-10000px' }
            }
            onClick={event => event.stopPropagation()}
        >
            {details.map(detail => (
                <div key={detail.label} className={detail.is_multiline ? 'is-multiline' : undefined}>
                    <span>{detail.label}</span>
                    <strong>{detail.value}</strong>
                </div>
            ))}
        </div>,
        document.body
    );
};

const readList = <T,>(key: string): T[] => {
    try {
        const parsed = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const downloadCsv = (filename: string, rows: unknown[][]) => {
    const csv = rows
        .map(row =>
            row
                .map(value => {
                    const text = String(value ?? '');
                    const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
                    return `"${safe.replace(/"/g, '""')}"`;
                })
                .join(',')
        )
        .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
};

const BotActivityPanel = observer(({ is_mobile = false }: { is_mobile?: boolean }) => {
    const { pathname } = useLocation();
    const core_store = useStore();
    const { client, common, portfolio } = core_store;
    const { formatAmount } = useDisplayMoney();
    const account_id = client.loginid || 'guest';
    const [tab, setTab] = React.useState<'summary' | 'transactions' | 'journal'>(bot_store.active_tab);
    const [is_collapsed, setIsCollapsed] = React.useState(false);
    const [journal_filter, setJournalFilter] = React.useState('all');
    const [activity, setActivity] = React.useState<TActivity>(() => empty_activity(account_id));
    const [settlement_flash, setSettlementFlash] = React.useState<TActivity['transactions'][number] | null>(null);
    const seen_transaction_statuses = React.useRef(new Map<string, string>());
    const [selected_detail, setSelectedDetail] = React.useState<{
        transaction: TActivity['transactions'][number];
        row: HTMLElement;
    } | null>(null);
    const api = useWS();
    const api_instance = api?.get?.() || api;
    const auth_token = getStoredToken();
    const runbar_iframe_ref = React.useRef<HTMLIFrameElement>(null);
    const [runbar_ready, setRunbarReady] = React.useState(false);
    const [is_mobile_panel_open, setIsMobilePanelOpen] = React.useState(false);
    const closeSelectedDetail = React.useCallback(() => setSelectedDetail(null), []);

    React.useEffect(() => {
        if (!api_instance) return;
        const win = window as Window & {
            matechBotBridge?: {
                api: unknown;
                token: string | null;
                client: {
                    is_logged_in: boolean;
                    loginid: string;
                    currency: string;
                    balance: string | number;
                    account_list: Array<{
                        loginid: string;
                        is_virtual?: number;
                        currency?: string;
                        account_type?: string;
                        [key: string]: unknown;
                    }>;
                };
                language: string;
            };
        };
        win.matechBotBridge = {
            api: api_instance,
            token: auth_token,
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
        api_instance,
        auth_token,
        client.account_list,
        client.balance,
        client.currency,
        client.is_logged_in,
        client.loginid,
        common.current_language,
    ]);

    React.useEffect(() => {
        const on_runbar_message = (event: MessageEvent) => {
            if (event.origin !== window.location.origin || event.source !== runbar_iframe_ref.current?.contentWindow)
                return;
            if (event.data?.type === 'deriv-bot-panel-ready') {
                setRunbarReady(true);
                return;
            }
            if (
                event.data?.type === 'deriv-bot-command' &&
                (event.data.command === 'run' || event.data.command === 'stop')
            ) {
                window.dispatchEvent(new CustomEvent('deriv-bot-command', { detail: { command: event.data.command } }));
            }
        };
        window.addEventListener('message', on_runbar_message);
        return () => window.removeEventListener('message', on_runbar_message);
    }, []);

    React.useEffect(() => {
        if (!runbar_ready) return;
        runbar_iframe_ref.current?.contentWindow?.postMessage(
            { type: 'deriv-bot-activity-sync', activity },
            window.location.origin
        );
    }, [activity, runbar_ready]);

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
        const on_builder_activity = (event: MessageEvent) => {
            if (event.origin !== window.location.origin) return;
            const builder = document.getElementById('deriv-official-bot-frame') as HTMLIFrameElement | null;
            if (event.source !== builder?.contentWindow) return;
            if (event.data?.type !== 'deriv-bot-activity-update') return;
            const next_activity = event.data.activity as TActivity | undefined;
            if (next_activity?.account_id !== account_id) return;
            setActivity(next_activity);
        };
        const on_runtime_status = (event: MessageEvent) => {
            if (event.origin !== window.location.origin || event.data?.type !== 'deriv-bot-runtime-status') return;
            const runtime = document.getElementById('deriv-official-bot-frame') as HTMLIFrameElement | null;
            if (event.source !== runtime?.contentWindow) return;
            if (event.data.account_id !== account_id) return;
            try {
                if (localStorage.getItem('deriv_bot_pending_run') === 'true') {
                    localStorage.removeItem('deriv_bot_pending_run');
                    (event.source as Window | null)?.postMessage(
                        { type: 'deriv-bot-command', command: 'run' },
                        window.location.origin
                    );
                }
            } catch {
                // The runtime remains accessible through the builder controls.
            }
            setActivity(current => ({
                ...current,
                is_running: !!event.data.is_running,
                run_status: event.data.run_status || (event.data.is_running ? 'Running' : 'Ready'),
                stats: event.data.stats || current.stats,
                transactions: Array.isArray(event.data.transactions) ? event.data.transactions : current.transactions,
                journal: Array.isArray(event.data.journal) ? event.data.journal : current.journal,
            }));
        };
        window.addEventListener('message', on_builder_activity);
        window.addEventListener('message', on_runtime_status);
        return () => {
            window.removeEventListener('deriv-bot-activity', on_activity);
            window.removeEventListener('storage', refresh);
            window.removeEventListener('message', on_builder_activity);
            window.removeEventListener('message', on_runtime_status);
        };
    }, [account_id]);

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
    const toggleMobileActivity = () => {
        setIsMobilePanelOpen(value => !value);
    };
    const money = (value: number, source_currency = client.currency || 'USD') =>
        formatAmount(Number(value || 0), source_currency);
    const formatProfit = (value: number, source_currency = client.currency || 'USD') =>
        `${value > 0 ? '+' : ''}${money(value, source_currency)}`;
    // Bot activity is persisted locally, while manual contracts arrive through
    // the live portfolio store. Merge them by contract ID so the shared panel
    // reflects trades opened from either flow without showing bot trades twice.
    const live_transactions: TActivity['transactions'] = (portfolio.all_positions || []).map(position => {
        const contract = position.contract_info || {};
        const contract_id = Number(contract.contract_id || position.id);
        const buy_price = Number(contract.buy_price ?? position.purchase ?? 0);
        const profit_value = contract.profit ?? position.profit_loss;
        const profit = profit_value === undefined || profit_value === null ? undefined : Number(profit_value);
        const status =
            contract.is_sold || position.is_sold
                ? contract.status === 'won' || position.result === 'won'
                    ? 'won'
                    : 'lost'
                : 'open';
        const raw_time = Number(contract.date_start || contract.purchase_time || Date.now() / 1000);

        return {
            id: `live-${contract_id}`,
            contract_id,
            reference: String(contract.transaction_id || contract.transaction_ids?.buy || contract_id),
            buy_reference: String(contract.transaction_ids?.buy || contract.transaction_id || contract_id),
            sell_reference: contract.transaction_ids?.sell ? String(contract.transaction_ids.sell) : undefined,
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
            started_at: raw_time < 1e12 ? raw_time * 1000 : raw_time,
            expires_at: contract.date_expiry
                ? Number(contract.date_expiry) * 1000
                : contract.expiry_time
                  ? Number(contract.expiry_time) * 1000
                  : undefined,
            current_value: Number(contract.bid_price ?? position.indicative ?? 0),
            can_sell: position.is_valid_to_sell,
        };
    });
    const live_contract_ids = new Set(live_transactions.map(transaction => transaction.contract_id));
    const transactions = [
        ...live_transactions,
        ...activity.transactions.filter(
            transaction => !transaction.contract_id || !live_contract_ids.has(transaction.contract_id)
        ),
    ].sort((first, second) => second.time - first.time);
    React.useEffect(() => {
        let newly_settled: TActivity['transactions'][number] | undefined;
        transactions.forEach(transaction => {
            const status_key = transaction.contract_id ? String(transaction.contract_id) : transaction.id;
            const previous_status = seen_transaction_statuses.current.get(status_key);
            if (previous_status === 'open' && (transaction.status === 'won' || transaction.status === 'lost')) {
                newly_settled = transaction;
            }
            seen_transaction_statuses.current.set(status_key, transaction.status);
        });
        if (newly_settled) setSettlementFlash(newly_settled);
    }, [transactions]);

    React.useEffect(() => {
        if (!settlement_flash) return undefined;
        const timeout = window.setTimeout(() => setSettlementFlash(null), 3600);
        return () => window.clearTimeout(timeout);
    }, [settlement_flash]);
    const showTransactionDetails = (
        transaction: TActivity['transactions'][number],
        event: React.MouseEvent<HTMLDivElement> | React.KeyboardEvent<HTMLDivElement>
    ) => {
        if ('key' in event && event.key !== 'Enter' && event.key !== ' ') return;
        if ('key' in event) event.preventDefault();
        const row = event.currentTarget.closest('.table__row') as HTMLElement | null;
        if (row) setSelectedDetail(current => (current?.row === row ? null : { transaction, row }));
    };
    const transaction_detail_props = (transaction: TActivity['transactions'][number]) => ({
        role: 'button' as const,
        tabIndex: 0,
        'aria-label': `${localize('Show transaction details')}: ${transaction.trade_type}`,
        onClick: (event: React.MouseEvent<HTMLDivElement>) => showTransactionDetails(transaction, event),
        onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => showTransactionDetails(transaction, event),
    });
    const transaction_columns: React.ComponentProps<typeof DataTable>['columns'] = [
        {
            title: localize('Type'),
            col_index: 'trade_type',
            renderCellContent: ({ row_obj }) => {
                const transaction = row_obj as TActivity['transactions'][number];
                return (
                    <div className='bot-activity-panel__transaction-type' {...transaction_detail_props(transaction)}>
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
                    <div className='bot-activity-panel__transaction-spots' {...transaction_detail_props(transaction)}>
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
                    <div className='bot-activity-panel__transaction-values' {...transaction_detail_props(transaction)}>
                        <span>{money(transaction.buy_price, transaction.currency || client.currency || 'USD')}</span>
                        {transaction.profit !== undefined ? (
                            <span className={transaction.profit >= 0 ? 'is-profit' : 'is-loss'}>
                                {transaction.profit > 0 ? '+' : ''}
                                {money(transaction.profit, transaction.currency || client.currency || 'USD')}
                            </span>
                        ) : (
                            <span>{localize('Open')}</span>
                        )}
                    </div>
                );
            },
        },
    ];
    const filtered_journal = activity.journal.filter(entry => {
        const message = entry.message.toLowerCase();
        if (journal_filter === 'bought') return /purchased|bought/.test(message);
        if (journal_filter === 'wins') return message.includes('won');
        if (journal_filter === 'losses') return /lost|loss/.test(message);
        if (journal_filter === 'errors') return entry.type === 'error';
        return true;
    });
    const open_transactions = transactions.filter(transaction => transaction.status === 'open');
    const recent_transactions = transactions.slice(0, 4);
    const selectTab = (next_tab: 'summary' | 'transactions' | 'journal') => {
        bot_store.setTab(next_tab);
        setTab(next_tab);
    };
    const tabs = (
        <nav className='bot-activity-panel__tabs' aria-label={localize('Bot activity sections')}>
            {(['summary', 'transactions', 'journal'] as const).map((tab_name, index) => {
                const labels = [localize('Summary'), localize('Transactions'), localize('Journal')];
                return (
                    <button
                        key={tab_name}
                        type='button'
                        className={tab === tab_name ? 'is-active' : ''}
                        aria-current={tab === tab_name ? 'page' : undefined}
                        onClick={() => selectTab(tab_name)}
                    >
                        {labels[index]}
                    </button>
                );
            })}
        </nav>
    );
    const summary_body = (
        <div className='bot-activity-panel__body' role='tabpanel' aria-label={localize('Summary')}>
            {settlement_flash && (
                <div
                    className={`bot-activity-panel__settlement-flash ${
                        settlement_flash.status === 'won' ? 'is-profit' : 'is-loss'
                    }`}
                    role='status'
                >
                    <strong>{contractName(settlement_flash)}</strong>
                    <span>
                        {formatProfit(
                            Number(settlement_flash.profit || 0),
                            settlement_flash.currency || client.currency || 'USD'
                        )}
                    </span>
                </div>
            )}
            {open_transactions.length ? (
                <section className='bot-activity-panel__executions'>
                    <h3>{localize('Open trades')}</h3>
                    {open_transactions.map(transaction => (
                        <article className='bot-activity-panel__contract is-open' key={transaction.id}>
                            <header>
                                <strong>{contractName(transaction)}</strong>
                                <span>{marketName(transaction.symbol)}</span>
                            </header>
                            <div className='bot-activity-panel__contract-metrics'>
                                <span>
                                    {localize('Stake')}
                                    <strong>
                                        {money(transaction.buy_price, transaction.currency || client.currency || 'USD')}
                                    </strong>
                                </span>
                                <span>
                                    {localize('Potential payout')}
                                    <strong>
                                        {money(
                                            transaction.payout || 0,
                                            transaction.currency || client.currency || 'USD'
                                        )}
                                    </strong>
                                </span>
                                <span>
                                    {localize('Entry spot')}
                                    <strong>{transaction.entry_spot ?? '—'}</strong>
                                </span>
                                <span>
                                    {localize('Current value')}
                                    <strong>
                                        {money(
                                            transaction.current_value || 0,
                                            transaction.currency || client.currency || 'USD'
                                        )}
                                    </strong>
                                </span>
                            </div>
                        </article>
                    ))}
                </section>
            ) : recent_transactions.length ? (
                <section className='bot-activity-panel__executions'>
                    <h3>{localize('Recent trades')}</h3>
                    {recent_transactions.map(transaction => (
                        <article
                            className={`bot-activity-panel__contract ${transaction.status === 'won' ? 'is-win' : 'is-loss'}`}
                            key={transaction.id}
                        >
                            <header>
                                <strong>{contractName(transaction)}</strong>
                                <span>{marketName(transaction.symbol)}</span>
                            </header>
                            <div className='bot-activity-panel__contract-metrics'>
                                <span>
                                    {localize('Stake')}
                                    <strong>
                                        {money(transaction.buy_price, transaction.currency || client.currency || 'USD')}
                                    </strong>
                                </span>
                                <span>
                                    {localize('Profit/loss')}
                                    <strong className={Number(transaction.profit || 0) >= 0 ? 'is-profit' : 'is-loss'}>
                                        {formatProfit(
                                            Number(transaction.profit || 0),
                                            transaction.currency || client.currency || 'USD'
                                        )}
                                    </strong>
                                </span>
                            </div>
                        </article>
                    ))}
                </section>
            ) : (
                <div className='bot-activity-panel__empty-copy'>
                    {activity.is_running
                        ? activity.run_error || activity.run_status
                        : localize(
                              'Your bot trades and performance will appear here when you run a bot from the bottom control bar.'
                          )}
                </div>
            )}
        </div>
    );
    const transactions_body = (
        <div className='bot-activity-panel__body' role='tabpanel' aria-label={localize('Transactions')}>
            <div className='bot-activity-panel__table-actions'>
                <button
                    type='button'
                    disabled={!transactions.length}
                    onClick={() =>
                        downloadCsv('bot-trades.csv', [
                            [
                                'Time',
                                'Reference',
                                'Market',
                                'Trade type',
                                'Entry',
                                'Exit',
                                'Buy price',
                                'Payout',
                                'Profit',
                                'Status',
                            ],
                            ...transactions.map(transaction => [
                                new Date(transaction.time).toISOString(),
                                transaction.reference || transaction.id,
                                transaction.symbol,
                                contractName(transaction),
                                transaction.entry_spot,
                                transaction.exit_spot,
                                transaction.buy_price,
                                transaction.payout,
                                transaction.profit,
                                transaction.status,
                            ]),
                        ])
                    }
                >
                    {localize('Download')}
                </button>
            </div>
            {transactions.length ? (
                <DataTable
                    className='bot-activity-panel__transactions-table'
                    columns={transaction_columns}
                    content_loader={EmptyTableLoader}
                    data_source={transactions}
                    getRowSize={() => 62}
                    keyMapper={row => (row as TActivity['transactions'][number]).id}
                />
            ) : (
                <div className='bot-activity-panel__empty-copy'>
                    {localize('No transactions yet. Run a bot to see purchased contracts here.')}
                </div>
            )}
        </div>
    );
    const journal_body = (
        <div className='bot-activity-panel__body' role='tabpanel' aria-label={localize('Journal')}>
            <div className='bot-activity-panel__table-actions'>
                <label>
                    <span>{localize('Filter')}</span>
                    <select value={journal_filter} onChange={event => setJournalFilter(event.target.value)}>
                        <option value='all'>{localize('All activity')}</option>
                        <option value='bought'>{localize('Bought')}</option>
                        <option value='wins'>{localize('Wins')}</option>
                        <option value='losses'>{localize('Losses')}</option>
                        <option value='errors'>{localize('Errors')}</option>
                    </select>
                </label>
            </div>
            {filtered_journal.length ? (
                <ul className='bot-activity-panel__list'>
                    {filtered_journal.map(entry => (
                        <li key={entry.id}>
                            <div>
                                <strong>{entry.message}</strong>
                                <small>{formatUtcDateTime(entry.time)}</small>
                            </div>
                            <span>{entry.type}</span>
                        </li>
                    ))}
                </ul>
            ) : (
                <div className='bot-activity-panel__empty-copy'>{localize('No journal entries yet.')}</div>
            )}
        </div>
    );
    const summary_footer = (
        <>
            <div className='bot-activity-panel__footer'>
                <span>
                    {localize('Total stake')}
                    <strong>{money(activity.stats.total_stake)}</strong>
                </span>
                <span>
                    {localize('Total payout')}
                    <strong>{money(activity.stats.total_payout)}</strong>
                </span>
                <span>
                    {localize('No. of runs')}
                    <strong>{activity.stats.number_of_runs}</strong>
                </span>
                <span>
                    {localize('Contracts lost')}
                    <strong>{activity.stats.contracts_lost}</strong>
                </span>
                <span>
                    {localize('Contracts won')}
                    <strong>{activity.stats.contracts_won}</strong>
                </span>
                <span>
                    {localize('Total profit/loss')}
                    <strong className={activity.stats.profit >= 0 ? 'is-profit' : 'is-loss'}>
                        {formatProfit(activity.stats.profit)}
                    </strong>
                </span>
            </div>
            <button
                type='button'
                className='bot-activity-panel__reset'
                disabled={activity.is_running}
                onClick={requestReset}
            >
                {localize('Reset')}
            </button>
        </>
    );
    const panel_content = (
        <div className='bot-activity-panel__content'>
            {tabs}
            {tab === 'summary' ? summary_body : tab === 'transactions' ? transactions_body : journal_body}
            {summary_footer}
        </div>
    );

    if (is_mobile) {
        return (
            <>
                <div className='mobile-activity-bar'>
                    <div role='status' aria-live='polite'>
                        <strong className={activity.run_error ? 'is-error' : ''}>
                            {activity.run_error || activity.run_status}
                        </strong>
                    </div>
                    <button type='button' className='mobile-activity-bar__open' onClick={toggleMobileActivity}>
                        <Localize i18n_default_text='Activity' />
                    </button>
                </div>
                {is_mobile_panel_open && (
                    <div className='mobile-activity-panel' role='dialog' aria-label={localize('Bot activity')}>
                        <header className='mobile-activity-panel__header'>
                            <strong>{localize('Bot activity')}</strong>
                            <button
                                type='button'
                                className='mobile-activity-panel__close'
                                aria-label={localize('Close activity panel')}
                                onClick={toggleMobileActivity}
                            >
                                ×
                            </button>
                        </header>
                        {panel_content}
                    </div>
                )}
                {!pathname.startsWith(routes.bot) && (
                    <iframe
                        ref={runbar_iframe_ref}
                        className='bot-activity-runbar'
                        title={localize('Bot run controls')}
                        src='/bot/official/?embed=panel&host=runbar#bot_builder'
                        allow='clipboard-read; clipboard-write'
                    />
                )}
            </>
        );
    }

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
                {!is_collapsed && panel_content}
                {selected_detail && <TransactionDetailPopover {...selected_detail} onClose={closeSelectedDetail} />}
            </aside>
            <iframe
                ref={runbar_iframe_ref}
                className='bot-activity-runbar'
                title={localize('Bot run controls')}
                src='/bot/official/?embed=panel&host=runbar#bot_builder'
                allow='clipboard-read; clipboard-write'
            />
        </>
    );
});

export default BotActivityPanel;
