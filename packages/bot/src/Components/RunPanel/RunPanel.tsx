import React, { useState } from 'react';
import classNames from 'classnames';
import { observer } from 'mobx-react-lite';

import { Button, Text } from '@deriv/components';
import { formatMoney, redirectToLogin } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import { useBotStore } from '../../Stores/bot-store-context';
import { TBotTransaction, TJournalEntry } from '../../Types';

const money = (currency: string, value?: number) => formatMoney(currency, Number(value || 0), true);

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

const PerformanceFooter = observer(() => {
    const { stats } = useBotStore();
    const { client } = useStore();
    const entries = [
        [localize('Total stake'), money(client.currency, stats.total_stake)],
        [localize('Total payout'), money(client.currency, stats.total_payout)],
        [localize('No. of runs'), String(stats.number_of_runs)],
        [localize('Contracts lost'), String(stats.contracts_lost)],
        [localize('Contracts won'), String(stats.contracts_won)],
        [localize('Total profit/loss'), money(client.currency, stats.profit)],
    ];
    return (
        <div className='run-panel__performance-footer'>
            <span className='run-panel__whats-this'>{localize("What's this?")}</span>
            <div className='run-panel__performance-grid'>
                {entries.map(([label, value], index) => (
                    <div key={label}>
                        <Text size='xxs' weight='bold'>
                            {label}
                        </Text>
                        <Text
                            size='xxs'
                            weight='bold'
                            className={classNames({
                                'run-panel__stat--profit': index === 5 && stats.profit > 0,
                                'run-panel__stat--loss': index === 5 && stats.profit < 0,
                            })}
                        >
                            {value}
                        </Text>
                    </div>
                ))}
            </div>
        </div>
    );
});

const ContractCard = ({ tx, closed = false }: { tx: TBotTransaction; closed?: boolean }) => {
    const { client } = useStore();
    const rising = /CALL|MULTUP|RISE|HIGHER/.test(`${tx.trade_type} ${tx.contract_type}`.toUpperCase());
    const duration = tx.duration
        ? `${tx.duration} ${tx.duration_unit === 't' ? 'ticks' : tx.duration_unit || 'ticks'}`
        : localize('Contract');
    const progress =
        tx.duration && tx.duration_unit === 't'
            ? Math.min(100, Math.max(5, ((tx.ticks_elapsed || 0) / tx.duration) * 100))
            : tx.started_at && tx.expires_at
              ? Math.min(
                    100,
                    Math.max(
                        5,
                        ((Date.now() - tx.started_at) / Math.max((tx.expires_at - tx.started_at) * 1000, 1000)) * 100
                    )
                )
              : 40;
    return (
        <div
            className={classNames('run-panel__contract-card', {
                'run-panel__contract-card--closed': closed,
                'run-panel__contract-card--loss': closed && (tx.profit || 0) < 0,
                'run-panel__contract-card--win': closed && (tx.profit || 0) >= 0,
            })}
        >
            <div className='run-panel__contract-heading'>
                <strong>{tx.symbol || localize('Deriv market')}</strong>
                <span className='run-panel__contract-state'>
                    {closed
                        ? tx.status === 'won'
                            ? localize('Won')
                            : tx.status === 'lost'
                              ? localize('Lost')
                              : localize('Closed')
                        : `${rising ? '↗' : '↘'} ${tx.trade_type}`}
                </span>
            </div>
            {!closed && (
                <>
                    <div className='run-panel__contract-progress'>
                        <span>{duration}</span>
                        <div>
                            <i style={{ width: `${progress}%` }} />
                        </div>
                    </div>
                    <div className='run-panel__contract-metrics'>
                        <span>
                            {localize('Total profit/loss')}
                            <b
                                className={classNames({
                                    'run-panel__stat--profit': (tx.profit || 0) > 0,
                                    'run-panel__stat--loss': (tx.profit || 0) < 0,
                                })}
                            >
                                {money(
                                    tx.currency || client.currency,
                                    tx.profit ??
                                        (tx.current_value !== undefined ? tx.current_value - tx.buy_price : undefined)
                                )}
                            </b>
                        </span>
                        <span>
                            {localize('Contract value')}
                            <b>{money(tx.currency || client.currency, tx.current_value)}</b>
                        </span>
                        <span>
                            {localize('Stake')}
                            <b>{money(tx.currency || client.currency, tx.buy_price)}</b>
                        </span>
                        <span>
                            {localize('Potential payout')}
                            <b>{money(tx.currency || client.currency, tx.payout)}</b>
                        </span>
                    </div>
                    <div className='run-panel__resale'>
                        {tx.can_sell ? localize('Resale available') : localize('Resale not offered')}
                    </div>
                </>
            )}
            {closed && (
                <strong
                    className={classNames('run-panel__closed-result', {
                        'run-panel__stat--profit': (tx.profit || 0) >= 0,
                        'run-panel__stat--loss': (tx.profit || 0) < 0,
                    })}
                >
                    {money(tx.currency || client.currency, tx.profit)}
                </strong>
            )}
        </div>
    );
};

const SummaryTab = observer(() => {
    const { stats, transactions, is_running } = useBotStore();
    const active = transactions.find(tx => tx.status === 'open');
    const latest = transactions[0];
    return (
        <div className='run-panel__summary'>
            {active ? (
                <ContractCard tx={active} />
            ) : latest && latest.status !== 'open' ? (
                <ContractCard tx={latest} closed />
            ) : (
                <div className='run-panel__empty'>
                    <Text size='xs'>
                        <Localize i18n_default_text="When you're ready to trade, hit Run. You'll be able to track your bot's performance here." />
                    </Text>
                </div>
            )}
            {!is_running && stats.number_of_runs > 0 && !active && (
                <Text size='xxs' className='run-panel__hint'>
                    {localize('Bot is stopped. Your latest contract result is shown above.')}
                </Text>
            )}
        </div>
    );
});

const TransactionsTab = observer(() => {
    const { transactions } = useBotStore();
    const { client } = useStore();
    const [selected, setSelected] = useState<string | null>(null);
    const selectedTx = transactions.find(tx => tx.id === selected);
    return (
        <div className='run-panel__table-section'>
            <div className='run-panel__table-actions'>
                <button
                    type='button'
                    className='run-panel__export'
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
                    {localize('Download CSV')}
                </button>
                <button
                    type='button'
                    className='run-panel__export'
                    disabled={!selectedTx}
                    onClick={() => selectedTx && setSelected(selectedTx.id)}
                >
                    {localize('View detail')}
                </button>
            </div>
            {!transactions.length ? (
                <Text size='xxs' className='run-panel__hint'>
                    {localize('No transactions yet. Run the bot to see purchased contracts here.')}
                </Text>
            ) : (
                <div className='run-panel__table-wrap'>
                    <table className='run-panel__table'>
                        <thead>
                            <tr>
                                <th>{localize('Type')}</th>
                                <th>{localize('Entry/Exit spot')}</th>
                                <th>{localize('Buy price and P/L')}</th>
                                <th aria-label={localize('Details')} />
                            </tr>
                        </thead>
                        <tbody>
                            {transactions.map((tx, index) => (
                                <tr
                                    key={tx.id}
                                    className={classNames(
                                        'run-panel__transaction-row',
                                        `run-panel__transaction-row--${tx.status}`,
                                        {
                                            'is-selected': selected === tx.id,
                                        }
                                    )}
                                    style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
                                    onClick={() => setSelected(tx.id)}
                                >
                                    <td>
                                        <strong>{tx.trade_type}</strong>
                                        <small>{tx.symbol || tx.reference || tx.id}</small>
                                        <span
                                            className={classNames(
                                                'run-panel__transaction-state',
                                                `run-panel__transaction-state--${tx.status}`
                                            )}
                                        >
                                            {tx.status === 'open'
                                                ? localize('Open')
                                                : tx.status === 'won'
                                                  ? localize('Won')
                                                  : tx.status === 'lost'
                                                    ? localize('Lost')
                                                    : localize('Error')}
                                        </span>
                                    </td>
                                    <td>
                                        {tx.entry_spot ?? '—'}
                                        <small>{tx.exit_spot ?? (tx.status === 'open' ? localize('Open') : '—')}</small>
                                    </td>
                                    <td>
                                        {money(tx.currency || client.currency, tx.buy_price)}
                                        <small
                                            className={classNames({
                                                'run-panel__stat--profit': (tx.profit || 0) > 0,
                                                'run-panel__stat--loss': (tx.profit || 0) < 0,
                                            })}
                                        >
                                            {typeof tx.profit === 'number'
                                                ? money(tx.currency || client.currency, tx.profit)
                                                : localize('Open')}
                                        </small>
                                    </td>
                                    <td>
                                        <button
                                            type='button'
                                            className='run-panel__detail-link'
                                            onClick={event => {
                                                event.stopPropagation();
                                                setSelected(tx.id);
                                            }}
                                        >
                                            {localize('View')}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {selectedTx && (
                        <div className='run-panel__detail-card'>
                            <button
                                type='button'
                                onClick={() => setSelected(null)}
                                aria-label={localize('Close details')}
                            >
                                ×
                            </button>
                            <strong>
                                {selectedTx.trade_type} · {selectedTx.status}
                            </strong>
                            <span>
                                {localize('Contract ID')}: {selectedTx.contract_id || selectedTx.id}
                            </span>
                            <span>
                                {localize('Purchased')}: {new Date(selectedTx.time).toLocaleString()}
                            </span>
                            <span>
                                {localize('Stake')}:{' '}
                                {money(selectedTx.currency || client.currency, selectedTx.buy_price)}
                            </span>
                            <span>
                                {localize('Potential payout')}:{' '}
                                {money(selectedTx.currency || client.currency, selectedTx.payout)}
                            </span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
});

const JournalTab = observer(() => {
    const { journal } = useBotStore();
    const [filter, setFilter] = useState('all');
    const filtered = journal.filter(entry => {
        const message = entry.message.toLowerCase();
        if (filter === 'bought') return message.includes('purchased') || message.includes('bought');
        if (filter === 'wins') return message.includes('won');
        if (filter === 'losses') return message.includes('lost') || message.includes('loss');
        if (filter === 'errors') return entry.type === 'error';
        return true;
    });
    return (
        <div className='run-panel__journal-section'>
            <div className='run-panel__table-actions'>
                <label className='run-panel__filter'>
                    {localize('Filters')}
                    <select value={filter} onChange={event => setFilter(event.target.value)}>
                        <option value='all'>{localize('All events')}</option>
                        <option value='bought'>{localize('Bought')}</option>
                        <option value='wins'>{localize('Wins')}</option>
                        <option value='losses'>{localize('Losses')}</option>
                        <option value='errors'>{localize('Errors')}</option>
                    </select>
                </label>
                <button
                    type='button'
                    className='run-panel__export'
                    disabled={!journal.length}
                    onClick={() =>
                        downloadCsv('bot-journal.csv', [
                            ['Time', 'Type', 'Message'],
                            ...filtered.map(entry => [new Date(entry.time).toISOString(), entry.type, entry.message]),
                        ])
                    }
                >
                    {localize('Download CSV')}
                </button>
            </div>
            {!filtered.length ? (
                <Text size='xxs' className='run-panel__hint'>
                    {localize('No journal events match this filter.')}
                </Text>
            ) : (
                <ul className='run-panel__journal'>
                    {filtered.map((entry: TJournalEntry) => (
                        <li key={entry.id} className={`run-panel__journal-item run-panel__journal-item--${entry.type}`}>
                            <span>
                                {/purchased|bought/i.test(entry.message)
                                    ? localize('Bought')
                                    : entry.type === 'error'
                                      ? localize('Error')
                                      : /won/i.test(entry.message)
                                        ? localize('Win')
                                        : /lost|loss/i.test(entry.message)
                                          ? localize('Loss')
                                          : localize('Info')}
                            </span>
                            <div>
                                <strong>{entry.message}</strong>
                                <small>{new Date(entry.time).toLocaleString()}</small>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
});

const RunPanel = observer(() => {
    const bot = useBotStore();
    const { client, common } = useStore();
    const open_contracts = bot.transactions.filter(tx => tx.status === 'open').length;
    const handleRun = () => {
        if (!client.is_logged_in) {
            redirectToLogin(common.current_language);
            return;
        }
        if (bot.is_running) bot.stop();
        else if (
            bot.run_mode !== 'live' ||
            window.confirm('Start LIVE trading? This can place real trades and lose money.')
        )
            bot.start();
    };
    return (
        <aside className={classNames('run-panel', { 'run-panel--collapsed': !bot.is_drawer_open })}>
            {bot.is_drawer_open && (
                <div className='run-panel__runbar'>
                    <Button
                        primary={!bot.is_running}
                        secondary={bot.is_running}
                        onClick={handleRun}
                        className='run-panel__run'
                    >
                        {bot.is_running ? localize('Stop') : localize('Run')}
                    </Button>
                    <div className='run-panel__run-status' role='status' aria-live='polite'>
                        <strong>{bot.run_error || bot.run_status}</strong>
                        <div className='run-panel__progress'>
                            <i className={bot.is_running ? 'is-running' : ''} />
                        </div>
                    </div>
                </div>
            )}
            <div className='run-panel__tabs' role='tablist' aria-label={localize('Bot activity')}>
                {(['summary', 'transactions', 'journal'] as const).map(tab => (
                    <button
                        key={tab}
                        type='button'
                        role='tab'
                        aria-selected={bot.active_tab === tab}
                        tabIndex={bot.active_tab === tab ? 0 : -1}
                        className={classNames('run-panel__tab', { 'run-panel__tab--active': bot.active_tab === tab })}
                        onClick={() => bot.setTab(tab)}
                    >
                        {tab === 'summary'
                            ? localize('Summary')
                            : tab === 'transactions'
                              ? localize('Transactions')
                              : localize('Journal')}
                        {tab === 'transactions' && open_contracts > 0 && (
                            <b className='run-panel__count'>{open_contracts}</b>
                        )}
                    </button>
                ))}
                <button
                    type='button'
                    className='run-panel__toggle'
                    onClick={bot.toggleDrawer}
                    aria-label={localize('Toggle panel')}
                >
                    {bot.is_drawer_open ? '⟩' : '⟨'}
                </button>
            </div>
            {bot.is_drawer_open && (
                <>
                    <div
                        className='run-panel__body'
                        key={bot.active_tab}
                        role='tabpanel'
                        aria-label={localize(
                            bot.active_tab === 'summary'
                                ? 'Summary'
                                : bot.active_tab === 'transactions'
                                  ? 'Transactions'
                                  : 'Journal'
                        )}
                    >
                        <div className='run-panel__tab-content'>
                            {bot.active_tab === 'summary' && <SummaryTab />}
                            {bot.active_tab === 'transactions' && <TransactionsTab />}
                            {bot.active_tab === 'journal' && <JournalTab />}
                        </div>
                    </div>
                    <PerformanceFooter />
                    <div className='run-panel__actions'>
                        <Button tertiary small disabled={bot.is_running} onClick={() => bot.resetSession()}>
                            {localize('Reset')}
                        </Button>
                    </div>
                </>
            )}
        </aside>
    );
});

export default RunPanel;
