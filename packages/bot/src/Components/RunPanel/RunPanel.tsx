import React from 'react';
import classNames from 'classnames';
import { observer } from 'mobx-react-lite';

import { Button, Text } from '@deriv/components';
import { formatMoney, redirectToLogin } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import { useBotStore } from '../../Stores/bot-store-context';

const formatTime = (time: number) =>
    new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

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

const SummaryTab = observer(() => {
    const { stats, is_running } = useBotStore();
    const { client } = useStore();
    const rows = [
        { label: localize('Total stake'), value: formatMoney(client.currency, stats.total_stake, true) },
        { label: localize('Total payout'), value: formatMoney(client.currency, stats.total_payout, true) },
        { label: localize('Number of runs'), value: String(stats.number_of_runs) },
        { label: localize('Contracts lost'), value: String(stats.contracts_lost) },
        { label: localize('Contracts won'), value: String(stats.contracts_won) },
        {
            label: localize('Total profit/loss'),
            value: formatMoney(client.currency, stats.profit, true),
            profit: stats.profit,
        },
    ];

    return (
        <div className='run-panel__summary'>
            {!is_running && stats.number_of_runs === 0 && (
                <Text size='xxs' className='run-panel__hint'>
                    <Localize i18n_default_text="When you're ready to trade, hit Run. You'll be able to track your bot's performance here." />
                </Text>
            )}
            <div className='run-panel__stats'>
                {rows.map(row => (
                    <div key={row.label} className='run-panel__stat'>
                        <Text size='xxs'>{row.label}</Text>
                        <Text
                            size='xs'
                            weight='bold'
                            className={classNames({
                                'run-panel__stat--profit': typeof row.profit === 'number' && row.profit > 0,
                                'run-panel__stat--loss': typeof row.profit === 'number' && row.profit < 0,
                            })}
                        >
                            {row.value}
                        </Text>
                    </div>
                ))}
            </div>
        </div>
    );
});

const TransactionsTab = observer(() => {
    const { transactions } = useBotStore();
    const { client } = useStore();

    if (!transactions.length) {
        return (
            <Text size='xxs' className='run-panel__hint'>
                <Localize i18n_default_text='No transactions yet. Run the bot to see purchased contracts here.' />
            </Text>
        );
    }

    return (
        <div className='run-panel__table-section'>
            <button
                type='button'
                className='run-panel__export'
                onClick={() =>
                    downloadCsv('bot-trades.csv', [
                        ['Time', 'Reference', 'Trade type', 'Entry', 'Exit', 'Stake', 'Payout', 'Profit', 'Status'],
                        ...transactions.map(tx => [
                            new Date(tx.time).toISOString(),
                            tx.reference || tx.id,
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
                {localize('Export CSV')}
            </button>
            <div className='run-panel__table-wrap'>
                <table className='run-panel__table'>
                    <thead>
                        <tr>
                            <th>{localize('Ref.')}</th>
                            <th>{localize('Trade type')}</th>
                            <th>{localize('Entry')}</th>
                            <th>{localize('Exit')}</th>
                            <th>{localize('P/L')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {transactions.map(tx => (
                            <tr key={tx.id}>
                                <td>{tx.reference || tx.id}</td>
                                <td>{tx.trade_type}</td>
                                <td>{tx.entry_spot ?? '—'}</td>
                                <td>{tx.exit_spot ?? '—'}</td>
                                <td
                                    className={classNames({
                                        'run-panel__stat--profit': (tx.profit || 0) > 0,
                                        'run-panel__stat--loss': (tx.profit || 0) < 0,
                                    })}
                                >
                                    {typeof tx.profit === 'number'
                                        ? formatMoney(client.currency, tx.profit, true)
                                        : tx.status}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
});

const JournalTab = observer(() => {
    const { journal } = useBotStore();
    if (!journal.length) {
        return (
            <Text size='xxs' className='run-panel__hint'>
                <Localize i18n_default_text='The journal will show bot messages, notifications and errors.' />
            </Text>
        );
    }

    return (
        <div className='run-panel__journal-section'>
            <button
                type='button'
                className='run-panel__export'
                onClick={() =>
                    downloadCsv('bot-journal.csv', [
                        ['Time', 'Type', 'Message'],
                        ...journal.map(entry => [new Date(entry.time).toISOString(), entry.type, entry.message]),
                    ])
                }
            >
                {localize('Export CSV')}
            </button>
            <ul className='run-panel__journal'>
                {journal.map(entry => (
                    <li key={entry.id} className={`run-panel__journal-item run-panel__journal-item--${entry.type}`}>
                        <span>{formatTime(entry.time)}</span>
                        <span>{entry.message}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
});

const RunPanel = observer(() => {
    const bot = useBotStore();
    const { client, common } = useStore();
    const { is_logged_in } = client;
    const open_contracts = bot.transactions.filter(tx => tx.status === 'open').length;

    const handleRun = () => {
        if (!is_logged_in) {
            redirectToLogin(common.current_language);
            return;
        }
        if (bot.is_running) bot.stop();
        else if (
            bot.run_mode !== 'live' ||
            window.confirm('Start LIVE trading? This can place real trades and lose money.')
        ) {
            bot.start();
        }
    };

    return (
        <aside className={classNames('run-panel', { 'run-panel--collapsed': !bot.is_drawer_open })}>
            <div className='run-panel__tabs'>
                {(['summary', 'transactions', 'journal'] as const).map(tab => (
                    <button
                        key={tab}
                        type='button'
                        className={classNames('run-panel__tab', { 'run-panel__tab--active': bot.active_tab === tab })}
                        onClick={() => bot.setTab(tab)}
                    >
                        {tab === 'summary' && localize('Summary')}
                        {tab === 'transactions' && localize('Transactions')}
                        {tab === 'journal' && localize('Journal')}
                    </button>
                ))}
                <button
                    type='button'
                    className='run-panel__toggle'
                    onClick={bot.toggleDrawer}
                    aria-label='Toggle panel'
                >
                    {bot.is_drawer_open ? '⟩' : '⟨'}
                </button>
            </div>
            {bot.is_drawer_open && (
                <div className='run-panel__body'>
                    <div
                        className={classNames('run-panel__status-message', {
                            'run-panel__status-message--error': Boolean(bot.run_error),
                            'run-panel__status-message--running': bot.is_running,
                        })}
                        role='status'
                        aria-live='polite'
                    >
                        <span>{bot.is_running ? localize('Bot running') : localize('Bot status')}</span>
                        <strong>{bot.run_error || bot.run_status}</strong>
                        <div className='run-panel__activity' aria-label={localize('Trade activity')}>
                            <span>
                                {localize('Runs')}: <b>{bot.stats.number_of_runs}</b>
                            </span>
                            <span>
                                {localize('Open')}: <b>{open_contracts}</b>
                            </span>
                            <span>
                                {localize('Won')}: <b>{bot.stats.contracts_won}</b>
                            </span>
                            <span>
                                {localize('Lost')}: <b>{bot.stats.contracts_lost}</b>
                            </span>
                        </div>
                    </div>
                    <section className='run-panel__safety' aria-label={localize('Run mode and risk limits')}>
                        <div className='run-panel__mode-row'>
                            <span>{localize('Run mode')}</span>
                            <div role='group' aria-label={localize('Run mode')}>
                                <button
                                    type='button'
                                    disabled={bot.is_running}
                                    className={bot.run_mode === 'paper' ? 'is-selected' : ''}
                                    onClick={() => bot.setRunMode('paper')}
                                >
                                    {localize('Paper')}
                                </button>
                                <button
                                    type='button'
                                    disabled={bot.is_running}
                                    className={bot.run_mode === 'live' ? 'is-selected' : ''}
                                    onClick={() => bot.setRunMode('live')}
                                >
                                    {localize('Live')}
                                </button>
                            </div>
                        </div>
                        <p>
                            {bot.run_mode === 'paper'
                                ? localize('Paper mode uses live market ticks but does not buy contracts.')
                                : localize('Live mode can place real trades. Limits below apply per run.')}
                        </p>
                        <div className='run-panel__limits'>
                            {(
                                [
                                    ['max_stake', localize('Max stake')],
                                    ['max_session_loss', localize('Stop at run loss')],
                                    ['max_trades', localize('Max trades')],
                                    ['max_consecutive_losses', localize('Max losses in a row')],
                                ] as const
                            ).map(([key, label]) => (
                                <label key={key}>
                                    <span>{label}</span>
                                    <input
                                        type='number'
                                        min='0'
                                        step={key === 'max_trades' || key === 'max_consecutive_losses' ? '1' : '0.01'}
                                        value={bot.risk_limits[key]}
                                        disabled={bot.is_running}
                                        onChange={event => bot.setRiskLimit(key, Number(event.target.value))}
                                    />
                                </label>
                            ))}
                        </div>
                        <small>
                            {localize('Set a limit to 0 to disable it. Run limits reset each time you start the bot.')}
                        </small>
                    </section>
                    {bot.active_tab === 'summary' && <SummaryTab />}
                    {bot.active_tab === 'transactions' && <TransactionsTab />}
                    {bot.active_tab === 'journal' && <JournalTab />}
                </div>
            )}
            {bot.is_drawer_open && (
                <div className='run-panel__actions'>
                    <Button
                        primary={!bot.is_running}
                        secondary={bot.is_running}
                        onClick={handleRun}
                        className='run-panel__run'
                    >
                        {bot.is_running ? localize('Stop') : localize('Run')}
                    </Button>
                    <Button tertiary small disabled={bot.is_running} onClick={() => bot.resetSession()}>
                        {localize('Reset')}
                    </Button>
                </div>
            )}
        </aside>
    );
});

export default RunPanel;
