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
        <ul className='run-panel__journal'>
            {journal.map(entry => (
                <li key={entry.id} className={`run-panel__journal-item run-panel__journal-item--${entry.type}`}>
                    <span>{formatTime(entry.time)}</span>
                    <span>{entry.message}</span>
                </li>
            ))}
        </ul>
    );
});

const RunPanel = observer(() => {
    const bot = useBotStore();
    const { client, common } = useStore();
    const { is_logged_in } = client;

    const handleRun = () => {
        if (!is_logged_in) {
            redirectToLogin(common.current_language);
            return;
        }
        if (bot.is_running) bot.stop();
        else bot.start();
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
                    {bot.active_tab === 'summary' && <SummaryTab />}
                    {bot.active_tab === 'transactions' && <TransactionsTab />}
                    {bot.active_tab === 'journal' && <JournalTab />}
                    {bot.run_error && (
                        <Text size='xxs' className='run-panel__error'>
                            {bot.run_error}
                        </Text>
                    )}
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
                </div>
            )}
        </aside>
    );
});

export default RunPanel;
