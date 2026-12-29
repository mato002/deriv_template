import React from 'react';

import { bot_store } from '@deriv/bot/src/Stores/bot-store';
import { redirectToLogin, useWS } from '@deriv/shared';
import { useStore } from '@deriv/stores';

import { lastDigitFromQuote } from '../Analyser/digit-scan';
import useAIDigitScan from '../Analyser/use-ai-digit-scan';

import './manual-digit-trader.scss';

const MARKETS = [
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: 'R_100', name: 'Volatility 100 Index' },
    { symbol: '1HZ10V', name: 'Volatility 10 (1s) Index' },
    { symbol: '1HZ15V', name: 'Volatility 15 (1s) Index' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s) Index' },
    { symbol: '1HZ30V', name: 'Volatility 30 (1s) Index' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s) Index' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s) Index' },
    { symbol: '1HZ90V', name: 'Volatility 90 (1s) Index' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s) Index' },
];

type TLevel = 'Beginner' | 'Intermediate' | 'Pro' | 'Auto';
type TPair = { over: number; under: number; label: string };
type TQuote = { id: string; payout?: number; ask_price?: number };
type TProposalResponse = { proposal?: TQuote; error?: { message?: string } };
type TBuyResponse = { buy?: { contract_id?: number }; error?: { message?: string } };
type TAutoSignal = {
    symbol: string;
    side: 'DIGITOVER' | 'DIGITUNDER' | 'DIGITEVEN' | 'DIGITODD';
    barrier?: number;
    label: string;
    frequency: number;
};
type TAutoMarketScannerProps = {
    market: (typeof MARKETS)[number];
    running: boolean;
    min_frequency: number;
    recovery: boolean;
    on_signal: (symbol: string, signal: TAutoSignal | null) => void;
};

const AutoMarketScanner = ({ market, running, min_frequency, recovery, on_signal }: TAutoMarketScannerProps) => {
    const { scan, quotes, quote_precision, error, connection_status } = useAIDigitScan(market.symbol, 100);
    const digits = React.useMemo(
        () => quotes.map(quote => lastDigitFromQuote(quote, quote_precision)),
        [quotes, quote_precision]
    );
    let streak = 0;
    for (let index = digits.length - 1; index >= 0 && index >= digits.length - 8; index--) {
        if (digits[index] !== digits[digits.length - 1]) break;
        streak++;
    }
    const latest_digit = digits[digits.length - 1];
    const recent = digits.slice(-20);
    const older_digit = digits[digits.length - 3];
    const middle_digit = digits[digits.length - 2];
    const has_reversal =
        digits.length >= 3 &&
        ((older_digit < middle_digit && latest_digit < middle_digit) ||
            (older_digit > middle_digit && latest_digit > middle_digit));
    const entry_barrier = streak >= 3 ? 2 : 1;
    const entry_under_barrier = streak >= 3 ? 7 : 8;
    const candidates = recovery
        ? [
              {
                  side: 'DIGITEVEN' as const,
                  label: 'Even',
                  barrier: undefined,
                  hit: (digit: number) => digit % 2 === 0,
              },
              { side: 'DIGITODD' as const, label: 'Odd', barrier: undefined, hit: (digit: number) => digit % 2 === 1 },
              { side: 'DIGITOVER' as const, label: 'Over 4', barrier: 4, hit: (digit: number) => digit > 4 },
              { side: 'DIGITUNDER' as const, label: 'Under 5', barrier: 5, hit: (digit: number) => digit < 5 },
          ]
        : [
              {
                  side: 'DIGITOVER' as const,
                  label: `Over ${entry_barrier}`,
                  barrier: entry_barrier,
                  hit: (digit: number) => digit > entry_barrier,
              },
              {
                  side: 'DIGITUNDER' as const,
                  label: `Under ${entry_under_barrier}`,
                  barrier: entry_under_barrier,
                  hit: (digit: number) => digit < entry_under_barrier,
              },
          ];
    const frequencies = candidates.map(candidate => ({
        ...candidate,
        frequency: scan.sample_size
            ? (scan.counts.reduce((sum, count, digit) => sum + (candidate.hit(digit) ? count : 0), 0) /
                  scan.sample_size) *
              100
            : 0,
        recent_frequency: recent.length ? (recent.filter(candidate.hit).length / recent.length) * 100 : 0,
    }));
    const selected = frequencies.reduce((best, candidate) => (candidate.frequency > best.frequency ? candidate : best));
    const signal = React.useMemo(
        () =>
            running &&
            scan.sample_size >= 100 &&
            (recovery ? has_reversal : streak >= 2) &&
            selected.frequency >= min_frequency &&
            selected.recent_frequency >= 55
                ? {
                      symbol: market.symbol,
                      side: selected.side,
                      barrier: selected.barrier,
                      label: selected.label,
                      frequency: selected.frequency,
                  }
                : null,
        [running, scan.sample_size, streak, recovery, has_reversal, selected, min_frequency, market.symbol]
    );

    React.useEffect(() => on_signal(market.symbol, signal), [market.symbol, signal, on_signal]);

    let status = 'Scanning…';
    if (error) status = 'Offline';
    else if (connection_status !== 'connected') status = 'Connecting…';
    else if (signal) status = `Entry: ${signal.label}`;
    else if (scan.sample_size < 100) status = `Collecting ${scan.sample_size}/100 ticks`;
    else if (recovery && digits.length >= 3) status = 'Checking reversal';
    else if (streak >= 2) status = 'Checking frequency';
    return (
        <article className={`mdt__auto-market${signal ? ' is-signal' : ''}`}>
            <span className='mdt__auto-market-icon' aria-hidden='true'>
                ◉
            </span>
            <div>
                <strong>{market.name}</strong>
                <small>{status}</small>
            </div>
            <span className='mdt__auto-frequency'>{scan.sample_size ? `${frequency.toFixed(0)}%` : '—'}</span>
        </article>
    );
};

const STRATEGIES: Record<Exclude<TLevel, 'Auto'>, TPair[]> = {
    Beginner: [
        { over: 1, under: 8, label: 'Over 1 / Under 8' },
        { over: 2, under: 7, label: 'Over 2 / Under 7' },
    ],
    Intermediate: [
        { over: 2, under: 7, label: 'Over 2 / Under 7' },
        { over: 3, under: 6, label: 'Over 3 / Under 6' },
    ],
    Pro: [
        { over: 3, under: 6, label: 'Over 3 / Under 6' },
        { over: 4, under: 5, label: 'Over 4 / Under 5' },
    ],
};

const ManualDigitTrader = () => {
    const WS = useWS();
    const { client, common } = useStore();
    const [symbol, setSymbol] = React.useState('1HZ100V');
    const [level, setLevel] = React.useState<TLevel>('Beginner');
    const [strategy_index, setStrategyIndex] = React.useState(0);
    const [stake, setStake] = React.useState('1');
    const [duration, setDuration] = React.useState('1');
    const [message, setMessage] = React.useState('');
    const [quotes_by_type, setQuotesByType] = React.useState<Record<string, TQuote>>({});
    const [is_trading, setIsTrading] = React.useState(false);
    const [auto_settings, setAutoSettings] = React.useState({
        stake: '1',
        stop_loss: '10',
        take_profit: '10',
        max_stake: '10',
        recovery_attempts: '2',
    });
    const [auto_running, setAutoRunning] = React.useState(false);
    const [auto_message, setAutoMessage] = React.useState('Scanning for an entry pattern…');
    const [auto_trades, setAutoTrades] = React.useState(0);
    const [auto_profit, setAutoProfit] = React.useState(0);
    const [auto_markets, setAutoMarkets] = React.useState<Record<string, TAutoSignal | null>>({});
    const auto_stop_ref = React.useRef(false);
    const auto_busy_ref = React.useRef(false);
    const auto_seen_ref = React.useRef('');
    const auto_recovery_ref = React.useRef(0);
    const { scan, quotes, quote_precision, is_loading, error, connection_status } = useAIDigitScan(symbol, 100);
    const currency = client.currency || 'USD';

    React.useEffect(() => {
        bot_store.attachSocket(WS, currency, client.loginid || 'guest');
    }, [WS, currency, client.loginid]);
    const amount = Math.max(0.35, Number(stake) || 1);
    const tick_count = Math.max(1, Math.min(10, Math.floor(Number(duration) || 1)));
    const market_name = MARKETS.find(market => market.symbol === symbol)?.name || symbol;
    const current_quote = quotes[quotes.length - 1];
    const recent_digits = quotes.slice(-10).map(quote => lastDigitFromQuote(quote, quote_precision));
    const active_pairs = level === 'Auto' ? STRATEGIES.Pro : STRATEGIES[level];
    const selected_pair = active_pairs[Math.min(strategy_index, active_pairs.length - 1)] || STRATEGIES.Beginner[0];
    const live = connection_status === 'connected' && !error;
    const sparkline = quotes.slice(-35);
    const spark_min = Math.min(...(sparkline.length ? sparkline : [0]));
    const spark_max = Math.max(...(sparkline.length ? sparkline : [1]));
    const spark_points = sparkline
        .map(
            (value, index) =>
                `${(index / Math.max(1, sparkline.length - 1)) * 100},${36 - ((value - spark_min) / Math.max(0.000001, spark_max - spark_min)) * 30}`
        )
        .join(' ');
    const over_frequency = scan.counts.slice(selected_pair.over + 1).reduce((sum, value) => sum + value, 0);
    const under_frequency = scan.counts.slice(0, selected_pair.under).reduce((sum, value) => sum + value, 0);
    const scan_contract = over_frequency >= under_frequency ? 'DIGITOVER' : 'DIGITUNDER';

    React.useEffect(() => {
        let mounted = true;
        let sequence = 0;
        const socket = typeof WS?.authorized?.send === 'function' ? WS.authorized : WS;
        const request_quotes = async () => {
            if (typeof socket?.send !== 'function') {
                setQuotesByType({});
                return;
            }
            const current_sequence = ++sequence;
            try {
                const responses = await Promise.all(
                    [
                        ['DIGITOVER', selected_pair.over],
                        ['DIGITUNDER', selected_pair.under],
                    ].map(async ([contract_type, barrier]) => {
                        const response = (await socket.send({
                            proposal: 1,
                            amount,
                            basis: 'stake',
                            contract_type,
                            currency,
                            duration: tick_count,
                            duration_unit: 't',
                            underlying_symbol: symbol,
                            barrier: String(barrier),
                        })) as TProposalResponse;
                        if (response.error || !response.proposal)
                            throw new Error(response.error?.message || 'Live payout quote is unavailable.');
                        return [contract_type, response.proposal] as const;
                    })
                );
                if (mounted && current_sequence === sequence) setQuotesByType(Object.fromEntries(responses));
            } catch {
                if (mounted && current_sequence === sequence) setQuotesByType({});
            }
        };
        const timer = window.setTimeout(() => {
            request_quotes();
        }, 200);
        return () => {
            mounted = false;
            window.clearTimeout(timer);
            sequence += 1;
        };
    }, [WS, amount, currency, selected_pair.over, selected_pair.under, symbol, tick_count]);

    const trade = async (contract_type: 'DIGITOVER' | 'DIGITUNDER') => {
        if (!client.is_logged_in) {
            await redirectToLogin(common.current_language);
            return;
        }
        const socket = typeof WS?.authorized?.send === 'function' ? WS.authorized : WS;
        const buy_socket = typeof WS?.authorized?.buy === 'function' ? WS.authorized : WS;
        const displayed_quote = quotes_by_type[contract_type];
        const barrier = contract_type === 'DIGITOVER' ? selected_pair.over : selected_pair.under;
        const side = contract_type === 'DIGITOVER' ? `Over ${barrier}` : `Under ${barrier}`;
        if (!displayed_quote?.id || typeof socket?.send !== 'function' || typeof buy_socket?.buy !== 'function') {
            setMessage('A live payout quote is not ready. Please wait and try again.');
            return;
        }
        if (
            !window.confirm(
                `Place a ${side} ${tick_count}-tick trade on ${market_name} for ${amount.toFixed(2)} ${currency}?`
            )
        )
            return;
        setIsTrading(true);
        setMessage(`Placing ${side} trade…`);
        try {
            const fresh_quote = (await socket.send({
                proposal: 1,
                amount,
                basis: 'stake',
                contract_type,
                currency,
                duration: tick_count,
                duration_unit: 't',
                underlying_symbol: symbol,
                barrier: String(barrier),
            })) as TProposalResponse;
            if (fresh_quote.error || !fresh_quote.proposal?.id)
                throw new Error(fresh_quote.error?.message || 'Could not refresh the payout quote.');
            const proposal = fresh_quote.proposal;
            const response = (await buy_socket.buy({
                proposal_id: proposal.id,
                price: proposal.ask_price || amount,
            })) as TBuyResponse;
            if (response.error || !response.buy?.contract_id)
                throw new Error(response.error?.message || 'The trade was not accepted.');
            setMessage(`${side} trade opened on ${market_name}. Contract #${response.buy.contract_id}.`);
        } catch (reason) {
            setMessage(reason instanceof Error ? reason.message : 'Could not place the trade.');
        } finally {
            setIsTrading(false);
        }
    };

    const choose_level = (next_level: TLevel) => {
        setLevel(next_level);
        setStrategyIndex(0);
    };
    const payout_text = (type: string) => {
        const payout = quotes_by_type[type]?.payout;
        return payout === undefined ? '—' : `${payout.toFixed(2)} ${currency}`;
    };

    const update_auto_setting = (key: keyof typeof auto_settings, value: string) =>
        setAutoSettings(previous => ({ ...previous, [key]: value }));

    const set_auto_signal = React.useCallback((symbol_key: string, signal: TAutoSignal | null) => {
        setAutoMarkets(previous => {
            if (previous[symbol_key]?.side === signal?.side && previous[symbol_key]?.frequency === signal?.frequency)
                return previous;
            if (!signal && auto_seen_ref.current.startsWith(`${symbol_key}:`)) auto_seen_ref.current = '';
            return { ...previous, [symbol_key]: signal };
        });
    }, []);

    const wait_for_auto_settlement = React.useCallback(
        (contract_id: number) =>
            new Promise<number>((resolve, reject) => {
                const socket = typeof WS?.subscribeProposalOpenContract === 'function' ? WS : WS?.authorized;
                if (typeof socket?.subscribeProposalOpenContract !== 'function') {
                    reject(new Error('Contract monitoring is unavailable. Check your Deriv connection.'));
                    return;
                }
                const subscription = socket.subscribeProposalOpenContract(
                    contract_id,
                    (response: {
                        proposal_open_contract?: { is_sold?: number; status?: string; profit?: number };
                        error?: { message?: string };
                    }) => {
                        if (response?.error) {
                            subscription?.unsubscribe?.();
                            reject(new Error(response.error.message || 'Could not monitor the contract.'));
                            return;
                        }
                        const contract = response?.proposal_open_contract;
                        if (contract && (contract.is_sold || ['won', 'lost', 'sold'].includes(contract.status || ''))) {
                            subscription?.unsubscribe?.();
                            resolve(Number(contract.profit || 0));
                        }
                    }
                );
            }),
        [WS]
    );

    const run_auto_trade = React.useCallback(
        async (signal: TAutoSignal) => {
            if (!auto_running || auto_busy_ref.current || auto_stop_ref.current) return;
            auto_busy_ref.current = true;
            setIsTrading(true);
            const socket = typeof WS?.authorized?.send === 'function' ? WS.authorized : WS;
            const buy_socket = typeof WS?.authorized?.buy === 'function' ? WS.authorized : WS;
            const base_stake = Math.max(0.35, Number(auto_settings.stake) || 1);
            const max_stake = Math.max(base_stake, Number(auto_settings.max_stake) || base_stake);
            const recovery_limit = Math.max(0, Math.min(20, Math.floor(Number(auto_settings.recovery_attempts) || 0)));
            const stop_loss = Math.max(0, Number(auto_settings.stop_loss) || 0);
            const take_profit = Math.max(0, Number(auto_settings.take_profit) || 0);
            try {
                if (!client.is_logged_in) throw new Error('Log in to your Deriv account to start Auto trading.');
                if (typeof socket?.send !== 'function' || typeof buy_socket?.buy !== 'function')
                    throw new Error('The authorized Deriv trading connection is not ready.');

                setAutoMessage(
                    `Entry signal on ${MARKETS.find(market => market.symbol === signal.symbol)?.name || signal.symbol}. Requesting a live quote…`
                );
                const proposal_request = {
                    proposal: 1,
                    amount: base_stake,
                    basis: 'stake',
                    contract_type: signal.side,
                    currency,
                    duration: 1,
                    duration_unit: 't',
                    symbol: signal.symbol,
                    ...(signal.barrier === undefined ? {} : { barrier: String(signal.barrier) }),
                };
                const quote = (await socket.send(proposal_request)) as TProposalResponse;
                if (quote.error || !quote.proposal?.id)
                    throw new Error(quote.error?.message || 'Could not get a live contract quote.');

                const total_payout = Number(quote.proposal.payout || 0);
                const payout_per_unit = total_payout / base_stake;
                const unrecovered_loss = Math.max(0, -auto_profit);
                const desired_stake =
                    unrecovered_loss > 0 && payout_per_unit > 1
                        ? (unrecovered_loss + base_stake) / (payout_per_unit - 1)
                        : base_stake;
                const remaining_stop_loss = stop_loss > 0 ? stop_loss + auto_profit : Number.POSITIVE_INFINITY;
                if (desired_stake > max_stake)
                    throw new Error('Required recovery stake exceeds the configured maximum. Auto trading stopped.');
                if (desired_stake > remaining_stop_loss)
                    throw new Error('Required stake exceeds the remaining stop-loss allowance. Auto trading stopped.');
                const trade_stake = Math.max(base_stake, desired_stake);
                let trade_quote = quote.proposal;
                if (trade_stake !== base_stake) {
                    const recovery_quote = (await socket.send({
                        ...proposal_request,
                        amount: trade_stake,
                    })) as TProposalResponse;
                    if (recovery_quote.error || !recovery_quote.proposal?.id)
                        throw new Error(recovery_quote.error?.message || 'Could not get the recovery quote.');
                    trade_quote = recovery_quote.proposal;
                }
                const purchase = (await buy_socket.buy({
                    proposal_id: trade_quote.id,
                    price: trade_quote.ask_price || trade_stake,
                })) as TBuyResponse;
                if (purchase.error || !purchase.buy?.contract_id)
                    throw new Error(purchase.error?.message || 'Deriv did not accept the trade.');

                const contract_id = purchase.buy.contract_id;
                const market_label = MARKETS.find(market => market.symbol === signal.symbol)?.name || signal.symbol;
                const transaction_id = `manual-auto-${contract_id}`;
                bot_store.addTransaction({
                    id: transaction_id,
                    contract_id,
                    trade_type: signal.label,
                    contract_type: signal.side,
                    symbol: signal.symbol,
                    currency,
                    duration: 1,
                    duration_unit: 't',
                    buy_price: trade_stake,
                    status: 'open',
                    time: Date.now(),
                });
                bot_store.addJournal({
                    id: `${transaction_id}-placed`,
                    time: Date.now(),
                    type: 'info',
                    message: `Auto scanner bought ${signal.label} on ${market_label} · ${trade_stake.toFixed(2)} ${currency}.`,
                });
                setAutoMessage(`Trade placed on ${market_label}. Waiting for settlement…`);
                const result = await wait_for_auto_settlement(contract_id);
                const next_profit = auto_profit + result;
                auto_recovery_ref.current = result < 0 ? auto_recovery_ref.current + 1 : 0;
                setAutoProfit(next_profit);
                setAutoTrades(count => count + 1);
                bot_store.updateTransaction(transaction_id, {
                    status: result >= 0 ? 'won' : 'lost',
                    profit: result,
                    payout: Math.max(0, trade_stake + result),
                });
                bot_store.setStats({
                    ...bot_store.stats,
                    total_stake: bot_store.stats.total_stake + trade_stake,
                    total_payout: bot_store.stats.total_payout + Math.max(0, trade_stake + result),
                    number_of_runs: bot_store.stats.number_of_runs + 1,
                    contracts_won: bot_store.stats.contracts_won + (result >= 0 ? 1 : 0),
                    contracts_lost: bot_store.stats.contracts_lost + (result < 0 ? 1 : 0),
                    profit: bot_store.stats.profit + result,
                });

                if (next_profit >= take_profit && take_profit > 0) {
                    auto_stop_ref.current = true;
                    setAutoMessage(`Take-profit reached · Session P/L ${next_profit.toFixed(2)} ${currency}.`);
                } else if (next_profit <= -stop_loss && stop_loss > 0) {
                    auto_stop_ref.current = true;
                    setAutoMessage(`Stop loss reached · Session P/L ${next_profit.toFixed(2)} ${currency}.`);
                } else if (result < 0 && trade_stake >= max_stake) {
                    auto_stop_ref.current = true;
                    setAutoMessage('Maximum stake reached after a loss. Auto trading stopped.');
                } else if (result < 0 && auto_recovery_ref.current >= recovery_limit) {
                    auto_stop_ref.current = true;
                    setAutoMessage('Recovery attempt limit reached. Auto trading stopped.');
                } else {
                    setAutoMessage(
                        `${result >= 0 ? 'Contract won' : 'Contract lost'} · Session P/L ${next_profit.toFixed(2)} ${currency}. Cooling down for 10 seconds…`
                    );
                    await new Promise(resolve => window.setTimeout(resolve, 10000));
                    auto_seen_ref.current = '';
                    if (!auto_stop_ref.current) setAutoMessage('Scanning for an entry pattern…');
                }
            } catch (reason) {
                auto_stop_ref.current = true;
                setAutoMessage(reason instanceof Error ? reason.message : 'Auto trading stopped after an error.');
                bot_store.setRunError(
                    reason instanceof Error ? reason.message : 'Auto trading stopped after an error.'
                );
            } finally {
                auto_busy_ref.current = false;
                setIsTrading(false);
                if (auto_stop_ref.current) {
                    setAutoRunning(false);
                    bot_store.setRunning(false);
                }
            }
        },
        [auto_running, auto_settings, auto_profit, WS, client.is_logged_in, currency, wait_for_auto_settlement]
    );

    React.useEffect(() => {
        if (!auto_running || auto_busy_ref.current || auto_stop_ref.current) return;
        const signal = Object.values(auto_markets).find(
            (candidate): candidate is TAutoSignal => candidate !== null && !!candidate
        );
        if (!signal) return;
        const key = `${signal.symbol}:${signal.side}`;
        if (auto_seen_ref.current === key) return;
        auto_seen_ref.current = key;
        run_auto_trade(signal).then(() => undefined);
    }, [auto_markets, auto_running, run_auto_trade]);

    const start_auto = async () => {
        if (auto_running) {
            auto_stop_ref.current = true;
            setAutoRunning(false);
            setAutoMessage(
                auto_busy_ref.current ? 'Stop requested. The open contract will settle first.' : 'Auto scan stopped.'
            );
            if (!auto_busy_ref.current) bot_store.setRunning(false);
            return;
        }
        if (!client.is_logged_in) {
            await redirectToLogin(common.current_language);
            return;
        }
        if (
            !window.confirm(
                'Start live Auto trading? This scans markets and can place repeated real trades up to your configured limits.'
            )
        )
            return;
        auto_stop_ref.current = false;
        auto_seen_ref.current = '';
        auto_busy_ref.current = false;
        auto_recovery_ref.current = 0;
        setAutoProfit(0);
        setAutoTrades(0);
        setAutoMessage('Scanning for an entry pattern…');
        setAutoRunning(true);
        bot_store.setRunError('');
        bot_store.setRunning(true);
    };

    if (level === 'Auto') {
        const auto_field = (label: string, key: keyof typeof auto_settings) => (
            <label className='mdt__auto-field'>
                <span>{label}</span>
                <input
                    type='number'
                    min='0'
                    step='any'
                    value={auto_settings[key]}
                    disabled={auto_running}
                    onChange={event => update_auto_setting(key, event.target.value)}
                />
            </label>
        );
        const connected_count = Object.values(auto_markets).filter(Boolean).length;
        return (
            <main className='mdt mdt--auto'>
                <div className='mdt__wrap'>
                    <section className='mdt__market-head mdt__auto-market-head'>
                        <div className='mdt__market-icon'>
                            <span>♧</span>
                        </div>
                        <div className='mdt__market-select'>
                            <strong>Scan All Markets</strong>
                            <span>
                                <i className='mdt__auto-live-dot' /> {MARKETS.length} markets connected · Live analysis
                            </span>
                        </div>
                        <span className='mdt__market-chevron' aria-hidden='true'>
                            ⌄
                        </span>
                    </section>

                    <nav className='mdt__levels' aria-label='Trading skill level'>
                        {(['Beginner', 'Intermediate', 'Pro', 'Auto'] as TLevel[]).map((item, index) => (
                            <button
                                type='button'
                                key={item}
                                className={level === item ? 'is-active' : ''}
                                onClick={() => choose_level(item)}
                                aria-pressed={level === item}
                            >
                                <span aria-hidden='true'>{['♧', '▥', '♕', 'ϟ'][index]}</span>
                                {item}
                            </button>
                        ))}
                    </nav>

                    <section className='mdt__card mdt__auto-control'>
                        <header>
                            <h2>
                                <span>ϟ</span> Auto Market Scanner
                            </h2>
                            <small>Initial entries</small>
                        </header>
                        <div className='mdt__auto-fields'>
                            {auto_field(`Stake (${currency})`, 'stake')}
                            {auto_field(`Stop loss (${currency})`, 'stop_loss')}
                            {auto_field(`Take profit (${currency})`, 'take_profit')}
                            {auto_field(`Max stake (${currency})`, 'max_stake')}
                            {auto_field('Recovery attempts', 'recovery_attempts')}
                        </div>
                        <button
                            type='button'
                            className='mdt__auto-start'
                            onClick={() => {
                                start_auto().catch(() => undefined);
                            }}
                            disabled={is_trading && !auto_running}
                        >
                            {auto_running ? 'Stop Auto Trading' : 'Start Auto Trading'}
                        </button>
                        <p className='mdt__auto-message' role='status'>
                            {auto_message}
                        </p>
                        <p className='mdt__auto-recovery'>
                            Payout-based martingale · Unrecovered loss: {Math.max(0, -auto_profit).toFixed(2)}{' '}
                            {currency} · Stake resets after recovery.
                        </p>
                        <footer className='mdt__auto-stats'>
                            <span>
                                Markets <b>{MARKETS.length}</b>
                            </span>
                            <span>
                                Trades <b>{auto_trades}</b>
                            </span>
                            <span>
                                Session P/L{' '}
                                <b className={auto_profit >= 0 ? 'is-positive' : 'is-negative'}>
                                    {auto_profit.toFixed(2)} {currency}
                                </b>
                            </span>
                        </footer>
                    </section>

                    <section className='mdt__card mdt__auto-live-markets'>
                        <header>
                            <h2>
                                <span>⌁</span> Live Market Scanner
                            </h2>
                            <small>
                                {MARKETS.length} markets connected · {connected_count} signals
                            </small>
                        </header>
                        <div className='mdt__auto-market-grid'>
                            {MARKETS.map(market => (
                                <AutoMarketScanner
                                    key={market.symbol}
                                    market={market}
                                    running={auto_running}
                                    min_frequency={55}
                                    recovery={auto_recovery_ref.current > 0}
                                    on_signal={set_auto_signal}
                                />
                            ))}
                        </div>
                    </section>

                    <section className='mdt__card mdt__auto-rules'>
                        <header>
                            <h2>
                                <span>☷</span> Strategy Rules
                            </h2>
                        </header>
                        <p>
                            Initial entries: Over 1 / Under 8 after 2 matching digits, or Over 2 / Under 7 after 3;
                            signals need 55% observed frequency across 100 ticks and confirmation in the latest 20.
                        </p>
                        <p>
                            After a loss, the scanner looks for a three-tick reversal and checks Even / Odd or Over 4 /
                            Under 5 at 55% observed frequency. Recovery stakes use the live payout and are checked
                            against max stake, recovery attempts, and remaining stop loss.
                        </p>
                        <p>
                            One-tick trades run one at a time with a 10-second cooldown. Stop loss and take profit stop
                            the scanner. Frequency ranks observed setups and does not predict future outcomes.
                        </p>
                    </section>
                </div>
            </main>
        );
    }

    return (
        <main className='mdt'>
            <div className='mdt__wrap'>
                <section className='mdt__market-head'>
                    <div className='mdt__market-icon'>
                        <span>▥</span>
                        <i>{symbol.includes('100') ? '100' : symbol.split('_')[1] || '10'}</i>
                    </div>
                    <label className='mdt__market-select' aria-label='Select market'>
                        <select value={symbol} onChange={event => setSymbol(event.target.value)}>
                            {MARKETS.map(market => (
                                <option key={market.symbol} value={market.symbol}>
                                    {market.name}
                                </option>
                            ))}
                        </select>
                        <strong>{market_name}</strong>
                        <span>
                            {current_quote === undefined ? '—' : current_quote.toFixed(quote_precision ?? 2)}{' '}
                            <small>
                                {error
                                    ? 'Market unavailable'
                                    : live
                                      ? 'Live'
                                      : is_loading
                                        ? 'Connecting…'
                                        : 'Waiting for ticks'}
                            </small>
                        </span>
                    </label>
                    <svg
                        className='mdt__sparkline'
                        viewBox='0 0 100 40'
                        role='img'
                        aria-label='Recent market price trend'
                    >
                        {spark_points && <polyline points={spark_points} />}
                    </svg>
                    <span className='mdt__market-chevron' aria-hidden='true'>
                        ⌄
                    </span>
                </section>

                <nav className='mdt__levels' aria-label='Trading skill level'>
                    {(['Beginner', 'Intermediate', 'Pro', 'Auto'] as TLevel[]).map((item, index) => (
                        <button
                            type='button'
                            key={item}
                            className={level === item ? 'is-active' : ''}
                            onClick={() => choose_level(item)}
                            aria-pressed={level === item}
                        >
                            <span aria-hidden='true'>{['♧', '▥', '♕', 'ϟ'][index]}</span>
                            {item}
                        </button>
                    ))}
                </nav>

                <section className='mdt__card mdt__probability'>
                    <header>
                        <h2>
                            <span>▥</span> Digit Probability Analysis
                        </h2>
                        <div>
                            <i className={live ? 'is-live' : ''} />
                            {live ? 'Live Analysis' : error || 'Connecting'}
                            <b title='Observed frequency from the latest 100 ticks; it does not predict the next digit.'>
                                ⓘ
                            </b>
                        </div>
                    </header>
                    <div className='mdt__digits'>
                        {scan.counts.map((count, digit) => {
                            const percent = scan.sample_size ? (count / scan.sample_size) * 100 : 0;
                            const last_digit = recent_digits[recent_digits.length - 1];
                            const tone =
                                digit === 0 || digit === 1 || digit === 5
                                    ? 'teal'
                                    : digit === 2 || digit === 4
                                      ? 'red'
                                      : 'gray';
                            return (
                                <div
                                    className={`mdt__digit mdt__digit--${tone}${last_digit === digit ? ' is-current' : ''}`}
                                    key={digit}
                                >
                                    <span
                                        className='mdt__ring'
                                        style={{ '--progress': `${percent * 3.6}deg` } as React.CSSProperties}
                                    >
                                        <b>{digit}</b>
                                        <small>{percent.toFixed(1)}%</small>
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </section>

                <section className='mdt__card mdt__pattern'>
                    <header>
                        <h2>
                            <span>◷</span> Last 10 Digit Pattern
                        </h2>
                        <small>
                            Most recent on right <b title='Digits are extracted from the live tick quote.'>ⓘ</b>
                        </small>
                    </header>
                    <div className='mdt__recent'>
                        {recent_digits.map((digit, index) => (
                            <span
                                key={`${index}-${digit}`}
                                className={
                                    digit < selected_pair.over
                                        ? 'is-green'
                                        : digit > selected_pair.under
                                          ? 'is-red'
                                          : ''
                                }
                            >
                                {digit}
                            </span>
                        ))}
                    </div>
                </section>

                <section className='mdt__card mdt__strategy-choice'>
                    <header>
                        <h2>
                            <span>⌖</span> Select Prediction
                        </h2>
                        <small>Choose a barrier pair for your skill level</small>
                    </header>
                    <div className='mdt__pair-list'>
                        {active_pairs.map((pair, index) => (
                            <button
                                type='button'
                                key={pair.label}
                                onClick={() => setStrategyIndex(index)}
                                className={strategy_index === index ? 'is-selected' : ''}
                                aria-pressed={strategy_index === index}
                            >
                                <i /> <strong>{pair.label}</strong>
                                <span>↗</span>
                            </button>
                        ))}
                    </div>
                </section>

                <section className='mdt__card mdt__settings'>
                    <header>
                        <h2>
                            <span>⚙</span> Trade Settings
                        </h2>
                        <small>
                            Configure your trade{' '}
                            <b title='Payout shows the quoted total return for a winning trade.'>ⓘ</b>
                        </small>
                    </header>
                    <div className='mdt__inputs'>
                        <label>
                            <span>Stake ({currency})</span>
                            <div>
                                <b>$</b>
                                <input
                                    type='number'
                                    min='0.35'
                                    step='0.01'
                                    value={stake}
                                    onChange={event => setStake(event.target.value)}
                                />
                            </div>
                        </label>
                        <label>
                            <span>Ticks (Duration)</span>
                            <div>
                                <b>#</b>
                                <input
                                    type='number'
                                    min='1'
                                    max='10'
                                    value={duration}
                                    onChange={event => setDuration(event.target.value)}
                                />
                            </div>
                        </label>
                        <label>
                            <span>Selected Type</span>
                            <div>
                                <b>⌁</b>
                                <select value='manual' disabled>
                                    <option value='manual'>Manual</option>
                                </select>
                            </div>
                        </label>
                    </div>
                    <p className='mdt__tip'>
                        <span>♧</span> Click Over {selected_pair.over} or Under {selected_pair.under} to buy a{' '}
                        {tick_count}-tick contract. Payout is the total return on a winning trade.
                    </p>
                    <div className='mdt__trade-actions'>
                        <button
                            type='button'
                            className='mdt__trade mdt__trade--over'
                            onClick={() => trade('DIGITOVER')}
                            disabled={is_trading || !quotes_by_type.DIGITOVER}
                        >
                            <strong>↗ Over {selected_pair.over}</strong>
                            <small>
                                Payout <b>{payout_text('DIGITOVER')}</b>
                            </small>
                        </button>
                        <button
                            type='button'
                            className='mdt__scan-trade'
                            onClick={() => trade(scan_contract)}
                            disabled={is_trading || !quotes_by_type.DIGITOVER || !quotes_by_type.DIGITUNDER}
                        >
                            Scan
                            <br />
                            &amp;
                            <br />
                            Trade{' '}
                            <small>
                                {tick_count} tick{tick_count === 1 ? '' : 's'}
                            </small>
                        </button>
                        <button
                            type='button'
                            className='mdt__trade mdt__trade--under'
                            onClick={() => trade('DIGITUNDER')}
                            disabled={is_trading || !quotes_by_type.DIGITUNDER}
                        >
                            <strong>↘ Under {selected_pair.under}</strong>
                            <small>
                                Payout <b>{payout_text('DIGITUNDER')}</b>
                            </small>
                        </button>
                    </div>
                    {message && (
                        <p className='mdt__message' role='status'>
                            {message}
                        </p>
                    )}
                </section>

                <section className='mdt__card mdt__skill-map'>
                    <header>
                        <h2>
                            <span>▤</span> Strategy Map by Skill Level
                        </h2>
                        <small>
                            Quick reference{' '}
                            <b title='Beginner pairs use wider barriers. Pro pairs use closer barriers.'>ⓘ</b>
                        </small>
                    </header>
                    <div>
                        {(['Beginner', 'Intermediate', 'Pro'] as const).map((item, index) => (
                            <article className={`mdt__skill mdt__skill--${item.toLowerCase()}`} key={item}>
                                <h3>
                                    <span>{['♧', '▥', '♕'][index]}</span>
                                    {item}
                                </h3>
                                {STRATEGIES[item].map(pair => (
                                    <p key={pair.label}>
                                        <i />
                                        {pair.label}
                                    </p>
                                ))}
                            </article>
                        ))}
                    </div>
                </section>
                <p className='mdt__disclaimer'>
                    Digit frequency describes recent history and cannot predict the next tick. Trading involves risk.
                </p>
            </div>
        </main>
    );
};

export default ManualDigitTrader;
