import React, { useState } from 'react';
import classNames from 'classnames';
import { observer } from 'mobx-react-lite';

import { Button, DataTable, IconTradeTypes, Modal, Money, SymbolIconsMapper, Text } from '@deriv/components';
import {
    StandaloneCircleExclamationRegularIcon,
    StandaloneFlagCheckeredFillIcon,
    StandaloneShieldCheckRegularIcon,
} from '@deriv/quill-icons';
import { formatMoney, getContractPath } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import { useBotStore } from '../../Stores/bot-store-context';
import { TBotTransaction, TJournalEntry } from '../../Types';

const money = (currency: string, value?: number) => formatMoney(currency, Number(value || 0), true);
const EmptyDataTableLoader = () => null;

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
    const duration = tx.duration
        ? `${tx.duration} ${tx.duration_unit === 't' ? 'ticks' : tx.duration_unit || 'ticks'}`
        : localize('Contract');
    const displayed_profit =
        tx.profit ?? (tx.current_value !== undefined ? tx.current_value - tx.buy_price : undefined);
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
                'run-panel__contract-card--open': !closed,
                'run-panel__contract-card--loss': tx.status === 'lost',
                'run-panel__contract-card--win': tx.status === 'won',
                'run-panel__contract-card--error': tx.status === 'error',
            })}
        >
            <div className='run-panel__contract-heading'>
                <div className='run-panel__contract-market'>
                    <SymbolIconsMapper symbol={tx.symbol || ''} iconSize='sm' />
                    <IconTradeTypes type={tx.contract_type || tx.trade_type} iconSize='sm' />
                    <span>
                        <strong>{tx.trade_type}</strong>
                        <small>{tx.symbol || localize('Deriv market')}</small>
                    </span>
                </div>
                <span className='run-panel__contract-state'>
                    {closed
                        ? tx.status === 'won'
                            ? localize('Won')
                            : tx.status === 'lost'
                              ? localize('Lost')
                              : localize('Stopped')
                        : localize('In progress')}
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
                                    'run-panel__stat--profit': (displayed_profit || 0) > 0,
                                    'run-panel__stat--loss': (displayed_profit || 0) < 0,
                                })}
                            >
                                {displayed_profit !== undefined
                                    ? money(tx.currency || client.currency, displayed_profit)
                                    : '—'}
                            </b>
                        </span>
                        <span>
                            {localize('Contract value')}
                            <b>
                                {tx.current_value !== undefined
                                    ? money(tx.currency || client.currency, tx.current_value)
                                    : '—'}
                            </b>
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
                        'run-panel__stat--profit': tx.status === 'won',
                        'run-panel__stat--loss': tx.status === 'lost',
                    })}
                >
                    {tx.profit !== undefined
                        ? money(tx.currency || client.currency, tx.profit)
                        : localize('Not settled')}
                </strong>
            )}
        </div>
    );
};

const SummaryTab = observer(() => {
    const bot = useBotStore();
    const { transactions } = bot;
    const active = transactions.find(tx => tx.status === 'open');
    const recent = (active ? [active, ...transactions.filter(tx => tx.id !== active.id)] : transactions).slice(0, 8);

    return (
        <div className='run-panel__summary'>
            {(bot.is_running || bot.run_error) && (
                <div
                    className={`run-panel__live-status${bot.run_error ? ' run-panel__live-status--error' : ''}`}
                    role='status'
                    aria-live='polite'
                >
                    <span className='run-panel__live-status-dot' />
                    <div>
                        <strong>
                            {bot.run_error ? localize('Bot stopped with an error') : localize('Bot is running')}
                        </strong>
                        <span>{bot.run_error || bot.run_status || localize('Waiting for market activity…')}</span>
                    </div>
                </div>
            )}
            {recent.length ? (
                <div className='run-panel__contract-list' aria-label={localize('Recent contract results')}>
                    {recent.map(tx => (
                        <ContractCard key={tx.id} tx={tx} closed={tx.status !== 'open'} />
                    ))}
                </div>
            ) : (
                <div className='run-panel__empty'>
                    <Text size='xs'>
                        <Localize i18n_default_text="When you're ready to trade, hit Run. You'll be able to track your bot's performance here." />
                    </Text>
                </div>
            )}
        </div>
    );
});

const TransactionsTab = observer(() => {
    const bot = useBotStore();
    const { transactions } = bot;
    const { client } = useStore();
    const [is_details_open, setDetailsOpen] = useState(false);
    const columns: React.ComponentProps<typeof DataTable>['columns'] = [
        {
            title: localize('Type'),
            col_index: 'trade_type',
            renderCellContent: ({ row_obj }) => {
                const transaction = row_obj as TBotTransaction;
                return (
                    <div className='run-panel__transaction-type'>
                        <SymbolIconsMapper symbol={transaction.symbol || ''} iconSize='sm' />
                        <IconTradeTypes type={transaction.contract_type || transaction.trade_type} iconSize='sm' />
                        <span
                            className={`run-panel__transaction-state run-panel__transaction-state--${transaction.status}`}
                        >
                            {transaction.status === 'open'
                                ? localize('Open')
                                : transaction.status === 'won'
                                  ? localize('Won')
                                  : transaction.status === 'lost'
                                    ? localize('Lost')
                                    : localize('Error')}
                        </span>
                    </div>
                );
            },
        },
        {
            title: localize('Entry/Exit spot'),
            col_index: 'entry_spot',
            renderCellContent: ({ row_obj }) => {
                const transaction = row_obj as TBotTransaction;
                return (
                    <div className='run-panel__transaction-spots'>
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
                const transaction = row_obj as TBotTransaction;
                return (
                    <div className='run-panel__transaction-values'>
                        <Money
                            amount={transaction.buy_price}
                            currency={transaction.currency || client.currency || 'USD'}
                            show_currency
                        />
                        {transaction.profit !== undefined ? (
                            <span
                                className={classNames({
                                    'run-panel__stat--profit': transaction.profit > 0,
                                    'run-panel__stat--loss': transaction.profit < 0,
                                })}
                            >
                                <Money
                                    amount={transaction.profit}
                                    currency={transaction.currency || client.currency || 'USD'}
                                    has_sign
                                    show_currency
                                />
                            </span>
                        ) : (
                            <span>{localize('Open')}</span>
                        )}
                    </div>
                );
            },
        },
    ];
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
                    {localize('Download')}
                </button>
                <button
                    type='button'
                    className='run-panel__export'
                    disabled={!transactions.length}
                    onClick={() => setDetailsOpen(true)}
                >
                    {localize('View Detail')}
                </button>
                <button
                    type='button'
                    className='run-panel__export'
                    disabled={bot.is_running}
                    onClick={() => bot.resetSession()}
                >
                    {localize('Reset')}
                </button>
            </div>
            {!transactions.length ? (
                <Text size='xxs' className='run-panel__hint'>
                    {localize('No transactions yet. Run the bot to see purchased contracts here.')}
                </Text>
            ) : (
                <DataTable
                    className='run-panel__transactions-table'
                    columns={columns}
                    content_loader={EmptyDataTableLoader}
                    data_source={transactions}
                    getRowAction={row => {
                        const transaction = row as TBotTransaction;
                        return transaction.contract_id ? getContractPath(String(transaction.contract_id)) : undefined;
                    }}
                    getRowSize={() => 68}
                    keyMapper={row => (row as TBotTransaction).id}
                />
            )}
            <Modal
                className='bot-transactions-modal'
                is_open={is_details_open}
                title={localize('Transactions detailed summary')}
                toggleModal={() => setDetailsOpen(false)}
                should_close_on_click_outside
                width='min(94vw, 112rem)'
                height='min(82vh, 78rem)'
            >
                <Modal.Body className='bot-transactions-modal__body'>
                    <div className='run-panel__details-scroll'>
                        <DataTable
                            className='run-panel__details-table'
                            columns={[
                                {
                                    title: localize('Timestamp'),
                                    col_index: 'time',
                                    renderCellContent: ({ row_obj }) => {
                                        const transaction = row_obj as TBotTransaction;
                                        return `${new Date(transaction.time).toISOString().replace('T', ' ').slice(0, 19)} GMT`;
                                    },
                                },
                                {
                                    title: localize('Reference'),
                                    col_index: 'reference',
                                    renderCellContent: ({ row_obj }) => {
                                        const transaction = row_obj as TBotTransaction;
                                        return transaction.reference || transaction.contract_id || transaction.id;
                                    },
                                },
                                {
                                    title: localize('Market'),
                                    col_index: 'symbol',
                                    renderCellContent: ({ row_obj }) => {
                                        const transaction = row_obj as TBotTransaction;
                                        return (
                                            <span className='run-panel__details-market'>
                                                <SymbolIconsMapper symbol={transaction.symbol || ''} iconSize='sm' />
                                                {transaction.symbol || '—'}
                                            </span>
                                        );
                                    },
                                },
                                {
                                    title: localize('Trade type'),
                                    col_index: 'trade_type',
                                    renderCellContent: ({ row_obj }) => {
                                        const transaction = row_obj as TBotTransaction;
                                        return (
                                            <span className='run-panel__details-market'>
                                                <IconTradeTypes
                                                    type={transaction.contract_type || transaction.trade_type}
                                                    iconSize='sm'
                                                />
                                                {transaction.trade_type}
                                            </span>
                                        );
                                    },
                                },
                                {
                                    title: localize('Entry spot'),
                                    col_index: 'entry_spot',
                                    renderCellContent: ({ row_obj }) => (row_obj as TBotTransaction).entry_spot ?? '—',
                                },
                                {
                                    title: localize('Exit spot'),
                                    col_index: 'exit_spot',
                                    renderCellContent: ({ row_obj }) => {
                                        const transaction = row_obj as TBotTransaction;
                                        return (
                                            transaction.exit_spot ??
                                            (transaction.status === 'open' ? localize('Open') : '—')
                                        );
                                    },
                                },
                                {
                                    title: localize('Buy price'),
                                    col_index: 'buy_price',
                                    renderCellContent: ({ row_obj }) => {
                                        const transaction = row_obj as TBotTransaction;
                                        return (
                                            <Money
                                                amount={transaction.buy_price}
                                                currency={transaction.currency || client.currency || 'USD'}
                                                show_currency
                                            />
                                        );
                                    },
                                },
                                {
                                    title: localize('Profit/Loss'),
                                    col_index: 'profit',
                                    renderCellContent: ({ row_obj }) => {
                                        const transaction = row_obj as TBotTransaction;
                                        return transaction.profit !== undefined ? (
                                            <span
                                                className={classNames({
                                                    'run-panel__stat--profit': transaction.profit > 0,
                                                    'run-panel__stat--loss': transaction.profit < 0,
                                                })}
                                            >
                                                <Money
                                                    amount={transaction.profit}
                                                    currency={transaction.currency || client.currency || 'USD'}
                                                    has_sign
                                                    show_currency
                                                />
                                            </span>
                                        ) : (
                                            localize('Open')
                                        );
                                    },
                                },
                            ]}
                            content_loader={EmptyDataTableLoader}
                            data_source={transactions}
                            getRowAction={row => {
                                const transaction = row as TBotTransaction;
                                return transaction.contract_id
                                    ? getContractPath(String(transaction.contract_id))
                                    : undefined;
                            }}
                            getRowSize={() => 56}
                            keyMapper={row => (row as TBotTransaction).id}
                        />
                    </div>
                    <div className='run-panel__detail-totals-scroll'>
                        <div className='run-panel__detail-totals'>
                            <div>
                                <span>{localize('Account')}</span>
                                <strong>{client.loginid || '—'}</strong>
                            </div>
                            <div>
                                <span>{localize('No. of runs')}</span>
                                <strong>{bot.stats.number_of_runs}</strong>
                            </div>
                            <div>
                                <span>{localize('Total stake')}</span>
                                <strong>
                                    <Money
                                        amount={bot.stats.total_stake}
                                        currency={client.currency || 'USD'}
                                        show_currency
                                    />
                                </strong>
                            </div>
                            <div>
                                <span>{localize('Total payout')}</span>
                                <strong>
                                    <Money
                                        amount={bot.stats.total_payout}
                                        currency={client.currency || 'USD'}
                                        show_currency
                                    />
                                </strong>
                            </div>
                            <div>
                                <span>{localize('Win')}</span>
                                <strong>{bot.stats.contracts_won}</strong>
                            </div>
                            <div>
                                <span>{localize('Loss')}</span>
                                <strong>{bot.stats.contracts_lost}</strong>
                            </div>
                            <div>
                                <span>{localize('Total profit/loss')}</span>
                                <strong
                                    className={classNames({
                                        'run-panel__stat--profit': bot.stats.profit > 0,
                                        'run-panel__stat--loss': bot.stats.profit < 0,
                                    })}
                                >
                                    <Money
                                        amount={bot.stats.profit}
                                        currency={client.currency || 'USD'}
                                        has_sign
                                        show_currency
                                    />
                                </strong>
                            </div>
                            <div>
                                <span>{localize('Balance')}</span>
                                <strong>
                                    <Money
                                        amount={Number(client.balance || 0)}
                                        currency={client.currency || 'USD'}
                                        show_currency
                                    />
                                </strong>
                            </div>
                        </div>
                    </div>
                </Modal.Body>
            </Modal>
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
                        <li
                            key={entry.id}
                            className={classNames(
                                'run-panel__journal-item',
                                `run-panel__journal-item--${entry.color || entry.type}`
                            )}
                        >
                            <span className='run-panel__journal-icon' aria-hidden='true'>
                                {entry.type === 'error' || /lost|loss/i.test(entry.message) ? (
                                    <StandaloneCircleExclamationRegularIcon iconSize='sm' />
                                ) : /purchased|bought/i.test(entry.message) ? (
                                    <StandaloneFlagCheckeredFillIcon iconSize='sm' />
                                ) : entry.type === 'success' || /won/i.test(entry.message) ? (
                                    <StandaloneShieldCheckRegularIcon iconSize='sm' />
                                ) : (
                                    <span>i</span>
                                )}
                            </span>
                            <div className='run-panel__journal-content'>
                                <header>
                                    <span className='run-panel__journal-tag'>
                                        {entry.type === 'error'
                                            ? localize('Error')
                                            : /purchased|bought/i.test(entry.message)
                                              ? localize('Bought')
                                              : /won/i.test(entry.message)
                                                ? localize('Win')
                                                : /lost|loss/i.test(entry.message)
                                                  ? localize('Loss')
                                                  : entry.type === 'success'
                                                    ? localize('Success')
                                                    : entry.type === 'notify'
                                                      ? localize('Notice')
                                                      : localize('Info')}
                                    </span>
                                    <time dateTime={new Date(entry.time).toISOString()}>
                                        {new Date(entry.time).toLocaleString()}
                                    </time>
                                </header>
                                <strong>{entry.message}</strong>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
});

const RunPanel = observer(({ mobile = false }: { mobile?: boolean }) => {
    const bot = useBotStore();
    return (
        <aside
            className={classNames('run-panel', {
                'run-panel--collapsed': !bot.is_drawer_open,
                'run-panel--mobile': mobile,
            })}
        >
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
                    </button>
                ))}
                <button
                    type='button'
                    className='run-panel__toggle'
                    onClick={bot.toggleDrawer}
                    aria-label={localize('Toggle panel')}
                >
                    {mobile ? (bot.is_drawer_open ? '⌄' : '⌃') : bot.is_drawer_open ? '⟩' : '⟨'}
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
