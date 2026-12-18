import React from 'react';

import { redirectToLogin, useWS } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { bot_store } from '@deriv/bot/src/Stores/bot-store';

import useAIDigitScan from '../Analyser/use-ai-digit-scan';
import './quickbot.scss';

const MARKETS = [
    ['R_10', 'Volatility 10 Index'],
    ['R_25', 'Volatility 25 Index'],
    ['R_50', 'Volatility 50 Index'],
    ['R_75', 'Volatility 75 Index'],
    ['R_100', 'Volatility 100 Index'],
    ['1HZ100V', 'Volatility 100 (1s) Index'],
];
type TQuickBotSettings = {
    symbol: string;
    trade_type: 'rise_fall' | 'higher_lower' | 'even_odd';
    contract_type: 'both' | 'call' | 'put';
    recovery: boolean;
    hedging: boolean;
    stake: string;
    take_profit: string;
    stop_loss: string;
    martingale: boolean;
    multiplier: string;
    duration_unit: 't' | 's' | 'm';
    duration: string;
    purchase: 'CALL' | 'PUT';
    enable_analysis: boolean;
};
const DEFAULTS: TQuickBotSettings = {
    symbol: 'R_100',
    trade_type: 'rise_fall',
    contract_type: 'both',
    recovery: false,
    hedging: false,
    stake: '1',
    take_profit: '10',
    stop_loss: '30',
    martingale: true,
    multiplier: '2',
    duration_unit: 't',
    duration: '1',
    purchase: 'CALL',
    enable_analysis: false,
};
const SETTINGS_KEY = 'matech_quickbot_settings_v1';
type TContractUpdate = {
    proposal_open_contract?: { is_sold?: number; status?: string; profit?: number };
    error?: { message?: string };
};

const QuickBot = () => {
    const WS = useWS();
    const { client, common } = useStore();
    const [settings, setSettings] = React.useState<TQuickBotSettings>(() => {
        try {
            return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
        } catch {
            return DEFAULTS;
        }
    });
    const [message, setMessage] = React.useState('Bot is not running');
    const [isRunning, setIsRunning] = React.useState(false);
    const [sessionProfit, setSessionProfit] = React.useState(0);
    const stopRef = React.useRef(false);
    const fileRef = React.useRef<HTMLInputElement>(null);
    const { scan, quotes, is_loading, error } = useAIDigitScan(settings.symbol, 100);
    const latest_price = quotes[quotes.length - 1];
    const update = <K extends keyof TQuickBotSettings>(key: K, value: TQuickBotSettings[K]) =>
        setSettings(current => ({ ...current, [key]: value }));

    React.useEffect(() => {
        bot_store.attachSocket(WS, client.currency || 'USD', client.loginid || 'guest');
    }, [WS, client.currency, client.loginid]);
    React.useEffect(() => {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        } catch {
            /* browser storage is optional */
        }
    }, [settings]);
    React.useEffect(
        () => () => {
            stopRef.current = true;
        },
        []
    );

    const waitForSettlement = React.useCallback(
        (contract_id: number) =>
            new Promise<number>((resolve, reject) => {
                const socket = typeof WS?.subscribeProposalOpenContract === 'function' ? WS : WS?.authorized;
                if (typeof socket?.subscribeProposalOpenContract !== 'function') {
                    reject(new Error('Contract monitoring is unavailable.'));
                    return;
                }
                const subscription: { current?: { unsubscribe?: () => void } } = {};
                subscription.current = socket.subscribeProposalOpenContract(
                    contract_id,
                    (response: TContractUpdate) => {
                        if (response?.error) {
                            subscription.current?.unsubscribe?.();
                            reject(new Error(response.error.message || 'Could not monitor contract.'));
                            return;
                        }
                        const item = response?.proposal_open_contract;
                        if (item && (item.is_sold || ['won', 'lost', 'sold'].includes(item.status || ''))) {
                            subscription.current?.unsubscribe?.();
                            resolve(Number(item.profit || 0));
                        }
                    }
                );
            }),
        [WS]
    );

    const run = React.useCallback(async () => {
        if (isRunning) return;
        if (!client.is_logged_in) {
            await redirectToLogin(common.current_language);
            return;
        }
        if (!window.confirm('Start QuickBot live trading? This can place real trades and lose money.')) return;
        const socket = typeof WS?.authorized?.send === 'function' ? WS.authorized : WS;
        const buy_socket = typeof WS?.authorized?.buy === 'function' ? WS.authorized : WS;
        if (typeof socket?.send !== 'function' || typeof buy_socket?.buy !== 'function') {
            setMessage('The authorized Deriv trading connection is not ready.');
            return;
        }
        stopRef.current = false;
        setIsRunning(true);
        setSessionProfit(0);
        bot_store.setRunError('');
        bot_store.setRunning(true);
        let profit = 0;
        let level = 0;
        let run_number = 0;
        const base_stake = Math.max(0.35, Number(settings.stake) || 1);
        const target = Math.max(0, Number(settings.take_profit) || 0);
        const stop_loss = Math.max(0, Number(settings.stop_loss) || 0);
        const multiplier = Math.max(1, Math.min(10, Number(settings.multiplier) || 2));
        const duration_units = { t: 't', s: 's', m: 'm' } as const;
        try {
            do {
                if (stopRef.current) break;
                let direction = settings.purchase;
                if (settings.enable_analysis && quotes.length > 1)
                    direction = quotes[quotes.length - 1] >= quotes[quotes.length - 2] ? 'CALL' : 'PUT';
                const directions: Array<'CALL' | 'PUT'> = settings.hedging
                    ? [direction, direction === 'CALL' ? 'PUT' : 'CALL']
                    : settings.contract_type === 'call'
                      ? ['CALL']
                      : settings.contract_type === 'put'
                        ? ['PUT']
                        : [direction];
                const amount = base_stake * (settings.martingale || settings.recovery ? multiplier ** level : 1);
                setMessage(
                    `Run ${run_number + 1}: requesting ${directions.map(item => (item === 'CALL' ? 'Rise' : 'Fall')).join(' + ')} quote…`
                );
                // Each run waits for its open contracts before starting the next one.
                // eslint-disable-next-line no-await-in-loop
                const purchases = await Promise.all(
                    directions.map(async side => {
                        const proposal = (await socket.send({
                            proposal: 1,
                            amount,
                            basis: 'stake',
                            contract_type: side,
                            currency: client.currency || 'USD',
                            duration: Math.max(1, Number(settings.duration) || 1),
                            duration_unit: duration_units[settings.duration_unit],
                            symbol: settings.symbol,
                        })) as { proposal?: { id: string; ask_price: number }; error?: { message?: string } };
                        if (proposal.error || !proposal.proposal)
                            throw new Error(proposal.error?.message || 'Could not get a live contract quote.');
                        const result = (await buy_socket.buy({
                            proposal_id: proposal.proposal.id,
                            price: proposal.proposal.ask_price,
                        })) as { buy?: { contract_id?: number }; error?: { message?: string } };
                        if (result.error || !result.buy?.contract_id)
                            throw new Error(result.error?.message || 'Deriv did not accept a purchase.');
                        return { side, contract_id: result.buy.contract_id };
                    })
                );
                bot_store.addJournal({
                    id: `quickbot-${Date.now()}-${run_number}`,
                    time: Date.now(),
                    type: 'info',
                    message: `QuickBot run ${run_number + 1} opened ${purchases.length} contract${purchases.length === 1 ? '' : 's'} on ${settings.symbol}.`,
                });
                // Each run waits for its open contracts before starting the next one.
                // eslint-disable-next-line no-await-in-loop
                const outcomes = await Promise.all(
                    purchases.map(async purchase => {
                        const id = `quickbot-${purchase.contract_id}`;
                        bot_store.addTransaction({
                            id,
                            contract_id: purchase.contract_id,
                            trade_type: purchase.side === 'CALL' ? 'Rise' : 'Fall',
                            contract_type: purchase.side,
                            symbol: settings.symbol,
                            currency: client.currency || 'USD',
                            duration: Number(settings.duration) || 1,
                            duration_unit: settings.duration_unit,
                            buy_price: amount,
                            status: 'open',
                            time: Date.now(),
                        });
                        const result = await waitForSettlement(purchase.contract_id);
                        bot_store.updateTransaction(id, {
                            status: result >= 0 ? 'won' : 'lost',
                            profit: result,
                            payout: Math.max(0, amount + result),
                        });
                        bot_store.setStats({
                            ...bot_store.stats,
                            total_stake: bot_store.stats.total_stake + amount,
                            total_payout: bot_store.stats.total_payout + Math.max(0, amount + result),
                            number_of_runs: bot_store.stats.number_of_runs + 1,
                            contracts_won: bot_store.stats.contracts_won + (result >= 0 ? 1 : 0),
                            contracts_lost: bot_store.stats.contracts_lost + (result < 0 ? 1 : 0),
                            profit: bot_store.stats.profit + result,
                        });
                        return result;
                    })
                );
                const run_profit = outcomes.reduce((sum, result) => sum + result, 0);
                profit += run_profit;
                run_number += 1;
                level = run_profit < 0 && (settings.martingale || settings.recovery) ? Math.min(level + 1, 8) : 0;
                setSessionProfit(profit);
                bot_store.addJournal({
                    id: `quickbot-${Date.now()}-${run_number}-settled`,
                    time: Date.now(),
                    type: run_profit >= 0 ? 'success' : 'error',
                    message: `QuickBot run settled · ${profit.toFixed(2)} ${client.currency || 'USD'} session P/L.`,
                });
                setMessage(`Run ${run_number} settled · Session P/L ${profit.toFixed(2)} ${client.currency || 'USD'}`);
                if ((target > 0 && profit >= target) || (stop_loss > 0 && profit <= -stop_loss)) break;
            } while (!stopRef.current);
            setMessage(
                stopRef.current
                    ? 'Stop requested. Open contracts were allowed to settle.'
                    : 'Session limit reached or QuickBot stopped.'
            );
        } catch (reason) {
            setMessage(reason instanceof Error ? reason.message : 'QuickBot stopped after an error.');
            bot_store.setRunError(reason instanceof Error ? reason.message : 'QuickBot stopped after an error.');
        } finally {
            setIsRunning(false);
            bot_store.setRunning(false);
        }
    }, [
        WS,
        client.currency,
        client.is_logged_in,
        common.current_language,
        isRunning,
        settings,
        quotes,
        waitForSettlement,
    ]);

    const stop = () => {
        stopRef.current = true;
        setMessage('Stopping after current contracts settle…');
    };
    React.useEffect(() => {
        const on_command = (event: Event) => {
            const command = (event as CustomEvent<{ command?: string }>).detail?.command;
            if (command === 'run') run();
            if (command === 'stop') stop();
        };
        window.addEventListener('deriv-quickbot-command', on_command);
        return () => window.removeEventListener('deriv-quickbot-command', on_command);
    }, [run]);

    const download = () => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' }));
        link.download = 'quickbot-settings.json';
        link.click();
        URL.revokeObjectURL(link.href);
    };
    const load = async (file?: File) => {
        if (!file) return;
        try {
            const parsed = JSON.parse(await file.text()) as Partial<TQuickBotSettings>;
            setSettings({ ...DEFAULTS, ...parsed });
            setMessage('QuickBot settings loaded.');
        } catch {
            setMessage('Could not load that QuickBot settings file.');
        }
    };
    const reset = () => {
        setSettings(DEFAULTS);
        setMessage('Bot parameters reset to defaults.');
    };
    const resetLayout = () => {
        setSettings(current => ({ ...current }));
        setMessage('QuickBot layout restored.');
    };

    return (
        <main className='quickbot' aria-label='QuickBot'>
            <header className='quickbot__toolbar'>
                <div className='quickbot__toolbar-actions'>
                    <button type='button' onClick={download}>
                        ▣ Download bot
                    </button>
                    <button type='button' onClick={() => fileRef.current?.click()}>
                        ▱ Load bot
                    </button>
                    <button type='button' onClick={reset}>
                        ⟲ Reset bot
                    </button>
                    <button type='button' onClick={resetLayout}>
                        ⠿ Reset layout
                    </button>
                    <input
                        ref={fileRef}
                        type='file'
                        accept='.json,application/json'
                        onChange={event => load(event.target.files?.[0])}
                    />
                </div>
                <div className='quickbot__market-price'>
                    <span>{MARKETS.find(([value]) => value === settings.symbol)?.[1]}</span>
                    <strong>{latest_price === undefined ? '—' : latest_price.toFixed(2)}</strong>
                </div>
            </header>
            <div className='quickbot__canvas'>
                <section className='quickbot__block quickbot__block--trade'>
                    <header>
                        <span>⠿ ▤ TRADE PARAMETERS</span>
                    </header>
                    <div className='quickbot__block-body'>
                        <label>
                            Market:
                            <select value='derived' disabled>
                                <option value='derived'>Derived</option>
                            </select>
                            <i>›</i>
                            <select value='continuous' disabled>
                                <option value='continuous'>Continuous Indices</option>
                            </select>
                            <i>›</i>
                            <select value={settings.symbol} onChange={event => update('symbol', event.target.value)}>
                                {MARKETS.map(([symbol, label]) => (
                                    <option key={symbol} value={symbol}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Trade type:
                            <select value='up_down' disabled>
                                <option value='up_down'>Up/Down</option>
                            </select>
                            <i>›</i>
                            <select
                                value={settings.trade_type}
                                onChange={event =>
                                    update('trade_type', event.target.value as TQuickBotSettings['trade_type'])
                                }
                            >
                                <option value='rise_fall'>Rise/Fall</option>
                            </select>
                        </label>
                        <label>
                            Contract type:
                            <select
                                value={settings.contract_type}
                                onChange={event =>
                                    update('contract_type', event.target.value as TQuickBotSettings['contract_type'])
                                }
                            >
                                <option value='both'>Both</option>
                                <option value='call'>Call</option>
                                <option value='put'>Put</option>
                            </select>
                        </label>
                        <label>
                            Recovery Mode:
                            <button
                                type='button'
                                className={`quickbot__switch${settings.recovery ? ' is-on' : ''}`}
                                onClick={() => update('recovery', !settings.recovery)}
                                aria-pressed={settings.recovery}
                            >
                                <i />
                            </button>
                        </label>
                        <label>
                            Hedging:
                            <button
                                type='button'
                                className={`quickbot__switch${settings.hedging ? ' is-on' : ''}`}
                                onClick={() => update('hedging', !settings.hedging)}
                                aria-pressed={settings.hedging}
                            >
                                <i />
                            </button>
                        </label>
                        {settings.hedging && (
                            <p className='quickbot__warning'>
                                Hedging purchases Rise and Fall contracts separately; both legs can lose.
                            </p>
                        )}
                    </div>
                </section>
                <section className='quickbot__block quickbot__block--parameters'>
                    <header>
                        <span>⠿ ☷ BOT PARAMETERS</span>
                    </header>
                    <div className='quickbot__block-body'>
                        <label>
                            Stake:
                            <span className='quickbot__unit-input'>
                                <input
                                    type='number'
                                    min='0.35'
                                    step='0.01'
                                    value={settings.stake}
                                    onChange={event => update('stake', event.target.value)}
                                />
                                <b>{client.currency || 'USD'}</b>
                            </span>
                        </label>
                        <label>
                            Take profit:
                            <span className='quickbot__unit-input'>
                                <input
                                    type='number'
                                    min='0'
                                    step='0.01'
                                    value={settings.take_profit}
                                    onChange={event => update('take_profit', event.target.value)}
                                />
                                <b>{client.currency || 'USD'}</b>
                            </span>
                        </label>
                        <label>
                            Stop loss:
                            <span className='quickbot__unit-input'>
                                <input
                                    type='number'
                                    min='0'
                                    step='0.01'
                                    value={settings.stop_loss}
                                    onChange={event => update('stop_loss', event.target.value)}
                                />
                                <b>{client.currency || 'USD'}</b>
                            </span>
                        </label>
                        <label>
                            Martingale:
                            <button
                                type='button'
                                className={`quickbot__switch${settings.martingale ? ' is-on' : ''}`}
                                onClick={() => update('martingale', !settings.martingale)}
                                aria-pressed={settings.martingale}
                            >
                                <i />
                            </button>
                            <i>×</i>
                            <input
                                className='quickbot__small-input'
                                type='number'
                                min='1'
                                max='10'
                                step='0.1'
                                value={settings.multiplier}
                                onChange={event => update('multiplier', event.target.value)}
                                disabled={!settings.martingale}
                            />
                        </label>
                        <label>
                            Duration:
                            <select
                                value={settings.duration_unit}
                                onChange={event =>
                                    update('duration_unit', event.target.value as TQuickBotSettings['duration_unit'])
                                }
                            >
                                <option value='t'>Ticks</option>
                                <option value='s'>Seconds</option>
                                <option value='m'>Minutes</option>
                            </select>
                            <input
                                className='quickbot__small-input'
                                type='number'
                                min='1'
                                value={settings.duration}
                                onChange={event => update('duration', event.target.value)}
                            />
                        </label>
                    </div>
                </section>
                <section className='quickbot__block quickbot__block--purchase'>
                    <header>
                        <span>⠿ 🛒 PURCHASE</span>
                        <label>
                            Enable Analysis
                            <button
                                type='button'
                                className={`quickbot__switch${settings.enable_analysis ? ' is-on' : ''}`}
                                onClick={() => update('enable_analysis', !settings.enable_analysis)}
                                aria-pressed={settings.enable_analysis}
                            >
                                <i />
                            </button>
                        </label>
                    </header>
                    <div className='quickbot__block-body'>
                        <label>
                            Purchase
                            <select
                                value={settings.purchase}
                                onChange={event =>
                                    update('purchase', event.target.value as TQuickBotSettings['purchase'])
                                }
                            >
                                <option value='CALL'>Rise</option>
                                <option value='PUT'>Fall</option>
                            </select>
                        </label>
                        {settings.enable_analysis && (
                            <p>
                                Live signal:{' '}
                                {quotes.length > 1 && quotes[quotes.length - 1] < quotes[quotes.length - 2]
                                    ? 'Fall'
                                    : 'Rise'}{' '}
                                tendency · {scan.sample_size} ticks analyzed.
                            </p>
                        )}
                    </div>
                </section>
                <footer className='quickbot__status' role='status'>
                    {is_loading ? 'Loading market data…' : error || message} · Session P/L: {sessionProfit.toFixed(2)}{' '}
                    {client.currency || 'USD'} · Trades: {bot_store.stats.number_of_runs}
                </footer>
            </div>
        </main>
    );
};

export default QuickBot;
