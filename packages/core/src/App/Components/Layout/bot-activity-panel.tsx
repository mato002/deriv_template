import React from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';

import { DataTable, IconTradeTypes, SymbolIconsMapper } from '@deriv/components';
import { redirectToLogin, routes } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';
import { bot_store } from '@deriv/bot/src/Stores/bot-store';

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

const BotActivityPanel = observer(() => {
    const { pathname } = useLocation();
    const { client, common, portfolio } = useStore();
    const { formatAmount } = useDisplayMoney();
    const account_id = client.loginid || 'guest';
    const [tab, setTab] = React.useState<'summary' | 'transactions' | 'journal'>(bot_store.active_tab);
    const [is_collapsed, setIsCollapsed] = React.useState(false);
    const [journal_filter, setJournalFilter] = React.useState('all');
    const [runtime_ready, setRuntimeReady] = React.useState(false);
    const [activity, setActivity] = React.useState<TActivity>(() => empty_activity(account_id));
    const [settlement_flash, setSettlementFlash] = React.useState<TActivity['transactions'][number] | null>(null);
    const seen_transaction_statuses = React.useRef(new Map<string, string>());
    const [selected_detail, setSelectedDetail] = React.useState<{
        transaction: TActivity['transactions'][number];
        row: HTMLElement;
    } | null>(null);
    const [is_detail_open, setIsDetailOpen] = React.useState(false);
    const closeSelectedDetail = React.useCallback(() => setSelectedDetail(null), []);

    React.useEffect(() => {
        if (!is_detail_open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setIsDetailOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [is_detail_open]);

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
        const on_runtime_status = (event: MessageEvent) => {
            if (event.origin !== window.location.origin || event.data?.type !== 'deriv-bot-runtime-status') return;
            const runtime = document.getElementById('deriv-bot-runtime-frame') as HTMLIFrameElement | null;
            if (event.source !== runtime?.contentWindow) return;
            if (event.data.account_id !== account_id) return;
            setRuntimeReady(true);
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
        window.addEventListener('message', on_runtime_status);
        return () => {
            window.removeEventListener('deriv-bot-activity', on_activity);
            window.removeEventListener('storage', refresh);
            window.removeEventListener('message', on_runtime_status);
        };
    }, [account_id]);

    const requestRun = () => {
        if (!client.is_logged_in) {
            redirectToLogin(common.current_language);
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
        if (pathname.startsWith(routes.bot)) {
            window.dispatchEvent(new CustomEvent('deriv-bot-command', { detail: { command: 'run' } }));
            return;
        }
        const runtime = document.getElementById('deriv-bot-runtime-frame') as HTMLIFrameElement | null;
        if (!runtime || !runtime_ready) {
            try {
                localStorage.setItem('deriv_bot_pending_run', 'true');
            } catch {
                // The runtime will still load; the user can run from its controls.
            }
            window.dispatchEvent(new Event('deriv-bot-runtime-request'));
            return;
        }
        runtime.contentWindow?.postMessage({ type: 'deriv-bot-command', command: 'run' }, window.location.origin);
    };
    const requestStop = () => {
        if (pathname.startsWith(routes.speedbot)) {
            window.dispatchEvent(new CustomEvent('deriv-speedbot-command', { detail: { command: 'stop' } }));
            return;
        }
        if (pathname.startsWith(routes.quickbot)) {
            window.dispatchEvent(new CustomEvent('deriv-quickbot-command', { detail: { command: 'stop' } }));
            return;
        }
        if (pathname.startsWith(routes.double_double)) {
            window.dispatchEvent(new CustomEvent('deriv-double-double-command', { detail: { command: 'stop' } }));
            return;
        }
        if (pathname.startsWith(routes.bot)) {
            window.dispatchEvent(new CustomEvent('deriv-bot-command', { detail: { command: 'stop' } }));
            return;
        }
        const runtime = document.getElementById('deriv-bot-runtime-frame') as HTMLIFrameElement | null;
        runtime?.contentWindow?.postMessage({ type: 'deriv-bot-command', command: 'stop' }, window.location.origin);
    };
    const requestReset = () => {
        if (activity.is_running) return;
        if (
            pathname.startsWith(routes.bot) ||
            pathname.startsWith(routes.speedbot) ||
            pathname.startsWith(routes.quickbot) ||
            pathname.startsWith(routes.double_double)
        ) {
            window.dispatchEvent(new CustomEvent('deriv-bot-command', { detail: { command: 'reset' } }));
        }
        const runtime = document.getElementById('deriv-bot-runtime-frame') as HTMLIFrameElement | null;
        if (runtime && runtime_ready) {
            runtime.contentWindow?.postMessage({ type: 'deriv-bot-command', command: 'reset' }, window.location.origin);
        }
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
    const closed_transactions = transactions.filter(
        transaction => transaction.status === 'won' || transaction.status === 'lost'
    );
    const active_tx = transactions.find(transaction => transaction.status === 'open');
    const recent_executions = transactions.filter(transaction => transaction.status !== 'open').slice(0, 5);
    const summary = {
        total_stake: transactions.reduce((total, transaction) => total + Number(transaction.buy_price || 0), 0),
        total_payout: closed_transactions.reduce(
            (total, transaction) =>
                total +
                (transaction.status === 'won'
                    ? Number(transaction.buy_price || 0) + Number(transaction.profit || 0)
                    : 0),
            0
        ),
        number_of_runs: transactions.length,
        contracts_lost: closed_transactions.filter(transaction => transaction.status === 'lost').length,
        contracts_won: closed_transactions.filter(transaction => transaction.status === 'won').length,
        profit: transactions.reduce((total, transaction) => total + Number(transaction.profit || 0), 0),
    };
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
    const contract_progress =
        active_tx?.duration && active_tx.duration_unit === 't'
            ? Math.min(100, Math.max(5, ((active_tx.ticks_elapsed || 0) / active_tx.duration) * 100))
            : active_tx?.started_at && active_tx.expires_at
              ? Math.min(
                    100,
                    Math.max(
                        5,
                        ((Date.now() - active_tx.started_at) /
                            Math.max((active_tx.expires_at - active_tx.started_at) * 1000, 1000)) *
                            100
                    )
                )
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
        <aside
            className={`bot-activity-panel${is_collapsed ? ' bot-activity-panel--collapsed' : ''}`}
            aria-label={localize('Bot activity')}
        >
            {!is_collapsed && pathname !== routes.bulk_trader && !pathname.startsWith(routes.bot) && (
                <div className='bot-activity-panel__runbar'>
                    <button
                        type='button'
                        className={activity.is_running ? 'is-running' : ''}
                        onClick={activity.is_running ? requestStop : requestRun}
                    >
                        {activity.is_running ? (
                            <Localize i18n_default_text='Stop' />
                        ) : (
                            <Localize i18n_default_text='Run' />
                        )}
                    </button>
                    <div role='status' aria-live='polite'>
                        <strong className={activity.run_error ? 'is-error' : ''}>
                            {activity.run_error || activity.run_status}
                        </strong>
                        <span className={activity.is_running ? 'is-running' : ''} />
                    </div>
                </div>
            )}
            <div className='bot-activity-panel__tabs' role='tablist' aria-label={localize('Bot activity')}>
                {(['summary', 'transactions', 'journal'] as const).map(item => (
                    <button
                        key={item}
                        type='button'
                        role='tab'
                        aria-selected={tab === item}
                        className={tab === item ? 'is-active' : ''}
                        onClick={() => {
                            setTab(item);
                            bot_store.setTab(item);
                        }}
                    >
                        {item === 'summary'
                            ? localize('Summary')
                            : item === 'transactions'
                              ? localize('Transactions')
                              : localize('Journal')}
                    </button>
                ))}
                <button
                    type='button'
                    className='bot-activity-panel__toggle'
                    aria-label={localize('Toggle panel')}
                    onClick={() => setIsCollapsed(value => !value)}
                >
                    {is_collapsed ? '‹' : '›'}
                </button>
            </div>
            {!is_collapsed && settlement_flash && (
                <div
                    key={settlement_flash.id}
                    className={`bot-activity-panel__settlement-flash ${settlement_flash.status === 'won' ? 'is-profit' : 'is-loss'}`}
                    role='status'
                    aria-live='polite'
                >
                    <strong>
                        {settlement_flash.status === 'won' ? localize('Contract won') : localize('Contract lost')}
                    </strong>
                    <span>
                        {settlement_flash.profit !== undefined
                            ? formatProfit(
                                  settlement_flash.profit,
                                  settlement_flash.currency || client.currency || 'USD'
                              )
                            : localize('Settled')}
                    </span>
                </div>
            )}
            {!is_collapsed && (
                <>
                    <div className='bot-activity-panel__body'>
                        {tab === 'summary' && active_tx && (
                            <article className='bot-activity-panel__contract is-open'>
                                <header>
                                    <div className='bot-activity-panel__market'>
                                        <SymbolIconsMapper symbol={active_tx.symbol || ''} iconSize='sm' />
                                        <strong>{marketName(active_tx.symbol)}</strong>
                                    </div>
                                    <span className='bot-activity-panel__contract-type'>{contractName(active_tx)}</span>
                                </header>
                                <div className='bot-activity-panel__contract-progress'>
                                    <span>
                                        {active_tx.duration_unit === 't'
                                            ? `${localize('Tick')} ${active_tx.ticks_elapsed || 0}`
                                            : active_tx.duration
                                              ? `${active_tx.duration} ${active_tx.duration_unit || localize('ticks')}`
                                              : localize('Contract in progress')}
                                    </span>
                                    <div>
                                        <i style={{ width: `${contract_progress}%` }} />
                                    </div>
                                </div>
                                <span className='bot-activity-panel__currency'>
                                    {active_tx.currency || client.currency || 'USD'}
                                </span>
                                <div className='bot-activity-panel__contract-metrics'>
                                    <span>
                                        <Localize i18n_default_text='Total profit/loss' />
                                        <strong className={(active_tx.profit || 0) >= 0 ? 'is-profit' : 'is-loss'}>
                                            {active_tx.profit !== undefined
                                                ? formatProfit(
                                                      active_tx.profit,
                                                      active_tx.currency || client.currency || 'USD'
                                                  )
                                                : '—'}
                                        </strong>
                                    </span>
                                    <span>
                                        <Localize i18n_default_text='Contract value' />
                                        <strong>
                                            {active_tx.current_value !== undefined
                                                ? money(
                                                      active_tx.current_value,
                                                      active_tx.currency || client.currency || 'USD'
                                                  )
                                                : '—'}
                                        </strong>
                                    </span>
                                    <span>
                                        <Localize i18n_default_text='Stake' />
                                        <strong>
                                            {money(active_tx.buy_price, active_tx.currency || client.currency || 'USD')}
                                        </strong>
                                    </span>
                                    <span>
                                        <Localize i18n_default_text='Potential payout' />
                                        <strong>
                                            {money(
                                                active_tx.payout || 0,
                                                active_tx.currency || client.currency || 'USD'
                                            )}
                                        </strong>
                                    </span>
                                </div>
                                <small>
                                    {active_tx.can_sell ? localize('Resale available') : localize('Resale not offered')}
                                </small>
                            </article>
                        )}
                        {tab === 'summary' && !active_tx && activity.is_running && (
                            <div className='bot-activity-panel__waiting'>
                                <i />
                                <p>
                                    <Localize i18n_default_text='Your bot is running and waiting for a signal to buy a contract.' />
                                </p>
                            </div>
                        )}
                        {tab === 'summary' && !active_tx && !activity.is_running && recent_executions.length === 0 && (
                            <div className='bot-activity-panel__empty'>
                                <span aria-hidden='true'>▤</span>
                                <p>
                                    <Localize i18n_default_text='When you’re ready to trade, hit Run. You’ll be able to track your bot’s performance here.' />
                                </p>
                            </div>
                        )}
                        {tab === 'summary' && recent_executions.length > 0 && (
                            <section
                                className='bot-activity-panel__executions'
                                aria-label={localize('Recent executions')}
                            >
                                <h3>
                                    <Localize i18n_default_text='Recent executions' />
                                </h3>
                                {recent_executions.map(transaction => (
                                    <div className='bot-activity-panel__execution' key={transaction.id}>
                                        <div>
                                            <strong>{marketName(transaction.symbol)}</strong>
                                            <span>
                                                {contractName(transaction)} · {transaction.entry_spot ?? '—'} →{' '}
                                                {transaction.exit_spot ?? '—'}
                                            </span>
                                            <small>{formatUtcDateTime(transaction.time)}</small>
                                        </div>
                                        <div>
                                            <span>
                                                {money(
                                                    transaction.buy_price,
                                                    transaction.currency || client.currency || 'USD'
                                                )}
                                            </span>
                                            <strong
                                                className={(transaction.profit || 0) >= 0 ? 'is-profit' : 'is-loss'}
                                            >
                                                {transaction.profit !== undefined
                                                    ? formatProfit(
                                                          transaction.profit,
                                                          transaction.currency || client.currency || 'USD'
                                                      )
                                                    : localize('Settled')}
                                            </strong>
                                        </div>
                                    </div>
                                ))}
                            </section>
                        )}
                        {tab === 'transactions' && (
                            <>
                                <div className='bot-activity-panel__table-actions'>
                                    <button
                                        type='button'
                                        disabled={!transactions.length}
                                        onClick={() =>
                                            downloadCsv('trades.csv', [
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
                                                ...transactions.map(tx => [
                                                    new Date(tx.time).toISOString(),
                                                    tx.reference || tx.id,
                                                    tx.symbol,
                                                    tx.trade_type,
                                                    tx.entry_spot,
                                                    tx.exit_spot,
                                                    tx.buy_price,
                                                    tx.payout,
                                                    tx.profit,
                                                    tx.status,
                                                ]),
                                            ])
                                        }
                                    >
                                        Download
                                    </button>
                                    <button
                                        type='button'
                                        disabled={!transactions.length}
                                        onClick={() => setIsDetailOpen(true)}
                                    >
                                        View Detail
                                    </button>
                                    <button type='button' disabled={activity.is_running} onClick={requestReset}>
                                        Reset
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
                                    <p className='bot-activity-panel__empty-copy'>
                                        <Localize i18n_default_text='Your bot transactions will appear here when it runs.' />
                                    </p>
                                )}
                            </>
                        )}
                        {tab === 'journal' &&
                            (activity.journal.length ? (
                                <>
                                    <div className='bot-activity-panel__table-actions'>
                                        <label>
                                            Filter
                                            <select
                                                value={journal_filter}
                                                onChange={event => setJournalFilter(event.target.value)}
                                            >
                                                <option value='all'>All events</option>
                                                <option value='bought'>Bought</option>
                                                <option value='wins'>Wins</option>
                                                <option value='losses'>Losses</option>
                                                <option value='errors'>Errors</option>
                                            </select>
                                        </label>
                                        <button
                                            type='button'
                                            disabled={!filtered_journal.length}
                                            onClick={() =>
                                                downloadCsv('bot-journal.csv', [
                                                    ['Time', 'Type', 'Message'],
                                                    ...filtered_journal.map(entry => [
                                                        new Date(entry.time).toISOString(),
                                                        entry.type,
                                                        entry.message,
                                                    ]),
                                                ])
                                            }
                                        >
                                            Download
                                        </button>
                                    </div>
                                    <ul className='bot-activity-panel__list'>
                                        {filtered_journal.map(entry => (
                                            <li key={entry.id}>
                                                <div>
                                                    <strong>{entry.message}</strong>
                                                    <small>{new Date(entry.time).toLocaleString()}</small>
                                                </div>
                                                <span>{entry.type}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </>
                            ) : (
                                <p className='bot-activity-panel__empty-copy'>
                                    <Localize i18n_default_text='Bot events and messages will appear here.' />
                                </p>
                            ))}
                    </div>
                    <footer className='bot-activity-panel__footer'>
                        <span>
                            <Localize i18n_default_text='Total stake' /> <strong>{money(summary.total_stake)}</strong>
                        </span>
                        <span>
                            <Localize i18n_default_text='Total payout' /> <strong>{money(summary.total_payout)}</strong>
                        </span>
                        <span>
                            <Localize i18n_default_text='Runs' /> <strong>{summary.number_of_runs}</strong>
                        </span>
                        <span>
                            <Localize i18n_default_text='Contracts lost' /> <strong>{summary.contracts_lost}</strong>
                        </span>
                        <span>
                            <Localize i18n_default_text='Contracts won' /> <strong>{summary.contracts_won}</strong>
                        </span>
                        <span>
                            <Localize i18n_default_text='Total profit/loss' />{' '}
                            <strong className={summary.profit >= 0 ? 'is-profit' : 'is-loss'}>
                                {money(summary.profit)}
                            </strong>
                        </span>
                    </footer>
                </>
            )}
            {!is_collapsed && tab === 'transactions' && selected_detail && (
                <TransactionDetailPopover
                    transaction={selected_detail.transaction}
                    anchor_row={selected_detail.row}
                    onClose={closeSelectedDetail}
                />
            )}
            {is_detail_open &&
                tab === 'transactions' &&
                createPortal(
                    <div
                        className='bot-activity-panel__detail-backdrop'
                        role='presentation'
                        onMouseDown={event => {
                            if (event.target === event.currentTarget) setIsDetailOpen(false);
                        }}
                    >
                        <section
                            className='bot-activity-panel__detail-modal'
                            role='dialog'
                            aria-modal='true'
                            aria-labelledby='bot-transactions-detail-title'
                        >
                            <header>
                                <h2 id='bot-transactions-detail-title'>
                                    <Localize i18n_default_text='Transactions detailed summary' />
                                </h2>
                                <button
                                    type='button'
                                    aria-label={localize('Close')}
                                    onClick={() => setIsDetailOpen(false)}
                                >
                                    ×
                                </button>
                            </header>
                            <div className='bot-activity-panel__detail-table-wrap'>
                                <table>
                                    <thead>
                                        <tr>
                                            <th>
                                                <Localize i18n_default_text='Timestamp' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Reference' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Market' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Trade type' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Entry spot' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Exit spot' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Buy price' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Profit/Loss' />
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {transactions.map(transaction => (
                                            <tr key={transaction.id}>
                                                <td>{formatUtcDateTime(transaction.time)}</td>
                                                <td>
                                                    {transaction.reference || transaction.contract_id || transaction.id}
                                                </td>
                                                <td>{transaction.symbol || '—'}</td>
                                                <td>{transaction.contract_type || transaction.trade_type}</td>
                                                <td>{transaction.entry_spot ?? '—'}</td>
                                                <td>
                                                    {transaction.exit_spot ??
                                                        (transaction.status === 'open' ? localize('Open') : '—')}
                                                </td>
                                                <td>
                                                    {money(
                                                        transaction.buy_price,
                                                        transaction.currency || client.currency || 'USD'
                                                    )}
                                                </td>
                                                <td
                                                    className={(transaction.profit || 0) >= 0 ? 'is-profit' : 'is-loss'}
                                                >
                                                    {transaction.profit === undefined
                                                        ? '—'
                                                        : money(
                                                              transaction.profit,
                                                              transaction.currency || client.currency || 'USD'
                                                          )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className='bot-activity-panel__detail-summary'>
                                <table>
                                    <thead>
                                        <tr>
                                            <th>
                                                <Localize i18n_default_text='Account' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='No. of runs' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Total stake' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Total payout' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Win' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Loss' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Total profit/loss' />
                                            </th>
                                            <th>
                                                <Localize i18n_default_text='Balance' />
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td>{client.loginid || account_id}</td>
                                            <td>{summary.number_of_runs}</td>
                                            <td>{money(summary.total_stake)}</td>
                                            <td>{money(summary.total_payout)}</td>
                                            <td>{summary.contracts_won}</td>
                                            <td>{summary.contracts_lost}</td>
                                            <td className={summary.profit >= 0 ? 'is-profit' : 'is-loss'}>
                                                {money(summary.profit)}
                                            </td>
                                            <td>{money(Number(client.balance || 0))}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    </div>,
                    document.body
                )}
        </aside>
    );
});

export default BotActivityPanel;
