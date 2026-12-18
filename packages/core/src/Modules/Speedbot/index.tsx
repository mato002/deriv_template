import React from 'react';

import { redirectToLogin, useWS } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { bot_store } from '@deriv/bot/src/Stores/bot-store';

import { useDisplayMoney } from '../../App/Components/Layout/Header/currency-display';
import useAIDigitScan from '../Analyser/use-ai-digit-scan';

import './speedbot.scss';

const MARKETS = [
    ['R_10', 'Volatility 10 Index'],
    ['R_25', 'Volatility 25 Index'],
    ['R_50', 'Volatility 50 Index'],
    ['R_75', 'Volatility 75 Index'],
    ['R_100', 'Volatility 100 Index'],
    ['1HZ100V', 'Volatility 100 (1s) Index'],
];
type TContractUpdate = {
    proposal_open_contract?: { is_sold?: number; status?: string; profit?: number };
    error?: { message?: string };
};

const Speedbot = () => {
    const WS = useWS();
    const { client, common } = useStore();
    const { formatAmount } = useDisplayMoney();
    const [symbol, setSymbol] = React.useState('R_100');
    const [contract, setContract] = React.useState<'DIGITEVEN' | 'DIGITODD'>('DIGITEVEN');
    const [ticks, setTicks] = React.useState('1');
    const [stake, setStake] = React.useState('0.5');
    const [takeProfit, setTakeProfit] = React.useState('10');
    const [stopLoss, setStopLoss] = React.useState('50');
    const [slowMode, setSlowMode] = React.useState(true);
    const [alternate, setAlternate] = React.useState(false);
    const [alternateOnLoss, setAlternateOnLoss] = React.useState(false);
    const [martingale, setMartingale] = React.useState(true);
    const [multiplier, setMultiplier] = React.useState('1.15');
    const [recovery, setRecovery] = React.useState(false);
    const [isRunning, setIsRunning] = React.useState(false);
    const [sessionProfit, setSessionProfit] = React.useState(0);
    const [runCount, setRunCount] = React.useState(0);
    const [message, setMessage] = React.useState('Ready');
    const stopRef = React.useRef(false);
    const { scan, quotes, quote_precision, is_loading, error } = useAIDigitScan(symbol, 100);
    const current_tick = quotes[quotes.length - 1];
    const last_digit =
        current_tick === undefined
            ? null
            : Number(
                  String(current_tick.toFixed(quote_precision ?? 2))
                      .replace('.', '')
                      .slice(-1)
              );

    React.useEffect(
        () => () => {
            stopRef.current = true;
        },
        []
    );

    React.useEffect(() => {
        bot_store.attachSocket(WS, client.currency || 'USD', client.loginid || 'guest');
    }, [WS, client.currency, client.loginid]);

    const waitForSettlement = React.useCallback(
        (contract_id: number) =>
            new Promise<number>((resolve, reject) => {
                const socket = typeof WS?.subscribeProposalOpenContract === 'function' ? WS : WS?.authorized;
                if (typeof socket?.subscribeProposalOpenContract !== 'function') {
                    reject(new Error('Contract monitoring is unavailable. Check your Deriv connection.'));
                    return;
                }
                const subscription: { current?: { unsubscribe?: () => void } } = {};
                subscription.current = socket.subscribeProposalOpenContract(
                    contract_id,
                    (response: TContractUpdate) => {
                        if (response?.error) {
                            subscription.current?.unsubscribe?.();
                            reject(new Error(response.error.message || 'Could not monitor the contract.'));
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

    const execute = React.useCallback(
        async (single: boolean) => {
            if (!client.is_logged_in) {
                await redirectToLogin(common.current_language);
                return;
            }
            if (
                !window.confirm(
                    single
                        ? 'Place one live Speedbot trade?'
                        : 'Start live Speedbot trading? This can place real trades and lose money.'
                )
            )
                return;
            const socket = typeof WS?.authorized?.send === 'function' ? WS.authorized : WS;
            const buySocket = typeof WS?.authorized?.buy === 'function' ? WS.authorized : WS;
            if (typeof socket?.send !== 'function' || typeof buySocket?.buy !== 'function') {
                setMessage('The authorized Deriv trading connection is not ready.');
                return;
            }
            stopRef.current = false;
            setIsRunning(true);
            bot_store.setRunError('');
            bot_store.setRunning(true);
            bot_store.addJournal({
                id: `speedbot-${Date.now()}`,
                time: Date.now(),
                type: 'info',
                message: single ? 'Speedbot single trade started.' : 'Speedbot session started.',
            });
            setSessionProfit(0);
            setRunCount(0);
            let profit = 0;
            let count = 0;
            let level = 0;
            let side = contract;
            const base_stake = Math.max(0.35, Number(stake) || 0.5);
            const max_loss = Math.max(0, Number(stopLoss) || 0);
            const target = Math.max(0, Number(takeProfit) || 0);
            const factor = Math.max(1, Math.min(10, Number(multiplier) || 1.15));
            try {
                do {
                    if (stopRef.current) break;
                    if (alternate && count > 0) side = side === 'DIGITEVEN' ? 'DIGITODD' : 'DIGITEVEN';
                    const amount = base_stake * (martingale || recovery ? factor ** level : 1);
                    setMessage(`Requesting ${side === 'DIGITEVEN' ? 'Even' : 'Odd'} contract quote…`);
                    // Trades are placed and settled one at a time by design.
                    // eslint-disable-next-line no-await-in-loop
                    const quote = (await socket.send({
                        proposal: 1,
                        amount,
                        basis: 'stake',
                        contract_type: side,
                        currency: client.currency || 'USD',
                        duration: Math.max(1, Number(ticks) || 1),
                        duration_unit: 't',
                        symbol,
                    })) as { proposal?: { id: string; ask_price: number }; error?: { message?: string } };
                    if (quote.error || !quote.proposal)
                        throw new Error(quote.error?.message || 'Could not get a contract quote.');
                    // Trades are placed and settled one at a time by design.
                    // eslint-disable-next-line no-await-in-loop
                    const purchase = (await buySocket.buy({
                        proposal_id: quote.proposal.id,
                        price: quote.proposal.ask_price,
                    })) as { buy?: { contract_id?: number }; error?: { message?: string } };
                    if (purchase.error || !purchase.buy?.contract_id)
                        throw new Error(purchase.error?.message || 'Deriv did not accept the trade.');
                    const transaction_id = `speedbot-${purchase.buy.contract_id}`;
                    bot_store.addTransaction({
                        id: transaction_id,
                        contract_id: purchase.buy.contract_id,
                        trade_type: side === 'DIGITEVEN' ? 'Even' : 'Odd',
                        contract_type: side,
                        symbol,
                        currency: client.currency || 'USD',
                        duration: Math.max(1, Number(ticks) || 1),
                        duration_unit: 't',
                        buy_price: amount,
                        status: 'open',
                        time: Date.now(),
                    });
                    bot_store.addJournal({
                        id: `${transaction_id}-placed`,
                        time: Date.now(),
                        type: 'info',
                        message: `Speedbot purchased ${side === 'DIGITEVEN' ? 'Even' : 'Odd'} on ${symbol}.`,
                    });
                    setMessage('Trade placed. Waiting for contract to finish…');
                    // Trades are placed and settled one at a time by design.
                    // eslint-disable-next-line no-await-in-loop
                    const result = await waitForSettlement(purchase.buy.contract_id);
                    bot_store.updateTransaction(transaction_id, {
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
                    bot_store.addJournal({
                        id: `${transaction_id}-settled`,
                        time: Date.now(),
                        type: result >= 0 ? 'success' : 'error',
                        message: `Speedbot contract ${result >= 0 ? 'won' : 'lost'} · ${formatAmount(result, client.currency || 'USD')}.`,
                    });
                    profit += result;
                    count += 1;
                    level = result < 0 && (martingale || recovery) ? Math.min(level + 1, 8) : 0;
                    setSessionProfit(profit);
                    setRunCount(count);
                    setMessage(
                        `${result >= 0 ? 'Contract won' : 'Contract lost'} · Session ${formatAmount(profit, client.currency || 'USD')}`
                    );
                    if (alternateOnLoss && result < 0) side = side === 'DIGITEVEN' ? 'DIGITODD' : 'DIGITEVEN';
                    if (single || (target > 0 && profit >= target) || (max_loss > 0 && profit <= -max_loss)) break;
                    if (slowMode) {
                        // Trades are placed and settled one at a time by design.
                        // eslint-disable-next-line no-await-in-loop
                        await new Promise(resolve => window.setTimeout(resolve, 500));
                    }
                    if (!slowMode && count > 1000) break;
                } while (!stopRef.current);
                if (stopRef.current) setMessage('Stop requested. The open contract was allowed to settle.');
                else if (!single && ((target > 0 && profit >= target) || (max_loss > 0 && profit <= -max_loss)))
                    setMessage(`Session limit reached · ${formatAmount(profit, client.currency || 'USD')}`);
                else if (single) setMessage('One trade completed.');
                else setMessage('Speedbot stopped.');
            } catch (reason) {
                setMessage(reason instanceof Error ? reason.message : 'Speedbot could not complete the trade.');
                bot_store.setRunError(
                    reason instanceof Error ? reason.message : 'Speedbot could not complete the trade.'
                );
            } finally {
                setIsRunning(false);
                bot_store.setRunning(false);
            }
        },
        [
            WS,
            client.currency,
            client.is_logged_in,
            common.current_language,
            contract,
            alternate,
            alternateOnLoss,
            martingale,
            recovery,
            multiplier,
            stake,
            stopLoss,
            takeProfit,
            ticks,
            symbol,
            slowMode,
            waitForSettlement,
            formatAmount,
        ]
    );

    const stop = () => {
        stopRef.current = true;
        setMessage('Stopping after the current contract settles…');
    };

    React.useEffect(() => {
        const on_command = (event: Event) => {
            const command = (event as CustomEvent<{ command?: string }>).detail?.command;
            if (command === 'run' && !isRunning) execute(false);
            if (command === 'stop' && isRunning) stop();
        };
        window.addEventListener('deriv-speedbot-command', on_command);
        return () => window.removeEventListener('deriv-speedbot-command', on_command);
    }, [execute, isRunning]);

    return (
        <main className='speedbot' aria-label='Speedbot'>
            <div className='speedbot__slow-row'>
                <span>
                    {slowMode
                        ? 'Slow Mode (wait for contract to finish)'
                        : 'Fast Mode (minimal pause after settlement)'}
                </span>
                <button
                    type='button'
                    className={`speedbot__switch${slowMode ? ' is-on' : ''}`}
                    onClick={() => setSlowMode(value => !value)}
                    aria-pressed={slowMode}
                >
                    <i />
                </button>
            </div>
            <div className='speedbot__market-row'>
                <select aria-label='Market' value={symbol} onChange={event => setSymbol(event.target.value)}>
                    {MARKETS.map(([value, label]) => (
                        <option key={value} value={value}>
                            {label}
                        </option>
                    ))}
                </select>
                <strong>{current_tick === undefined ? '—' : current_tick.toFixed(quote_precision ?? 2)}</strong>
                <button type='button' onClick={() => window.location.reload()} aria-label='Refresh market'>
                    ↻
                </button>
            </div>
            <select
                className='speedbot__contract'
                aria-label='Contract type'
                value={contract}
                onChange={event => setContract(event.target.value as typeof contract)}
            >
                <option value='DIGITEVEN'>Even</option>
                <option value='DIGITODD'>Odd</option>
            </select>
            <div className='speedbot__two-fields'>
                <label>
                    Ticks
                    <input
                        type='number'
                        min='1'
                        max='10'
                        value={ticks}
                        onChange={event => setTicks(event.target.value)}
                    />
                </label>
                <label>
                    Stake ({client.currency || 'USD'})
                    <input
                        type='number'
                        min='0.35'
                        step='0.01'
                        value={stake}
                        onChange={event => setStake(event.target.value)}
                    />
                </label>
            </div>
            <fieldset className='speedbot__limits'>
                <legend>Session limits</legend>
                <div className='speedbot__two-fields'>
                    <label>
                        Take profit ({client.currency || 'USD'})
                        <input
                            type='number'
                            min='0'
                            step='0.01'
                            value={takeProfit}
                            onChange={event => setTakeProfit(event.target.value)}
                        />
                    </label>
                    <label>
                        Stop loss ({client.currency || 'USD'})
                        <input
                            type='number'
                            min='0'
                            step='0.01'
                            value={stopLoss}
                            onChange={event => setStopLoss(event.target.value)}
                        />
                    </label>
                </div>
                <p>
                    Session profit: {formatAmount(sessionProfit, client.currency || 'USD')}. Open purchases settle after
                    stopping.
                </p>
            </fieldset>
            <div className='speedbot__actions'>
                <button type='button' disabled={isRunning || is_loading || !!error} onClick={() => execute(true)}>
                    Trade Once
                </button>
                <button
                    type='button'
                    disabled={is_loading || !!error}
                    onClick={isRunning ? stop : () => execute(false)}
                >
                    {isRunning ? 'Stop Trading' : 'Start Trading'}
                </button>
            </div>
            <div className='speedbot__options'>
                <label>
                    <span>Alternate Even and Odd</span>
                    <button
                        type='button'
                        className={`speedbot__switch${alternate ? ' is-on' : ''}`}
                        onClick={() => setAlternate(value => !value)}
                        aria-pressed={alternate}
                    >
                        <i />
                    </button>
                </label>
                <label>
                    <span>Alternate on Loss</span>
                    <button
                        type='button'
                        className={`speedbot__switch${alternateOnLoss ? ' is-on' : ''}`}
                        onClick={() => setAlternateOnLoss(value => !value)}
                        aria-pressed={alternateOnLoss}
                    >
                        <i />
                    </button>
                </label>
            </div>
            <div className='speedbot__setting'>
                <span>Use Martingale (Digit trades only)</span>
                <button
                    type='button'
                    className={`speedbot__switch${martingale ? ' is-on' : ''}`}
                    onClick={() => setMartingale(value => !value)}
                    aria-pressed={martingale}
                >
                    <i />
                </button>
            </div>
            {martingale && (
                <label className='speedbot__setting'>
                    Martingale Multiplier
                    <input
                        type='number'
                        min='1'
                        max='10'
                        step='0.01'
                        value={multiplier}
                        onChange={event => setMultiplier(event.target.value)}
                    />
                </label>
            )}
            <div className='speedbot__setting'>
                <span>Recovery Mode</span>
                <button
                    type='button'
                    className={`speedbot__switch${recovery ? ' is-on' : ''}`}
                    onClick={() => setRecovery(value => !value)}
                    aria-pressed={recovery}
                >
                    <i />
                </button>
            </div>
            <footer className='speedbot__status'>
                <span>{is_loading ? 'Loading market ticks…' : error || message}</span>
                <span>Ticks Processed: {scan.sample_size}</span>
                <span>Last Digit: {last_digit ?? '—'}</span>
                <span>Runs: {runCount}</span>
            </footer>
        </main>
    );
};

export default Speedbot;
