import React from 'react';
import { useHistory } from 'react-router-dom';

import { Button } from '@deriv/components';
import { queueWorkspaceXml, routes } from '@deriv/shared';
import { observer } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import useAIDigitScan from '../Analyser/use-ai-digit-scan';
import type { TAIDigitScan } from '../Analyser/use-ai-digit-scan';

const MARKETS = [
    { symbol: '1HZ10V', name: 'Volatility 10 (1s)' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s)' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s)' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s)' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s)' },
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: 'R_100', name: 'Volatility 100 Index' },
];

const STRATEGIES = [
    { id: 'matches', label: 'Matches & Differs' },
    { id: 'even_odd', label: 'Even / Odd' },
    { id: 'over_under', label: 'Over / Under' },
] as const;

type TStrategyId = (typeof STRATEGIES)[number]['id'];

type TAnalysis = {
    title: string;
    lines: string[];
    contractType: string;
    tradeType: string;
    barrier: string;
};

const samplePct = (count: number, total: number) => (total > 0 ? (count / total) * 100 : 0);

const topDigits = (scan: TAIDigitScan, digits: number[]) =>
    [...digits].sort((left, right) => scan.counts[right] - scan.counts[left] || left - right);

const buildScannerXml = (result: TAnalysis, marketSymbol: string) =>
    `
<xml xmlns="https://developers.google.com/blockly/xml">
  <block type="trade_definition" id="trade_root" x="40" y="40" deletable="false">
    <field name="MARKET">synthetic_index</field>
    <field name="SUBMARKET">random_index</field>
    <field name="SYMBOL">${marketSymbol}</field>
    <field name="TRADE_CATEGORY">digits</field>
    <field name="TRADE_TYPE">${result.tradeType}</field>
    <field name="CONTRACT_TYPE">${result.contractType}</field>
    <field name="CANDLE_INTERVAL">60</field>
    <field name="RESTART_ON_ERROR">FALSE</field>
    <field name="RESTART_LAST_TRADE">FALSE</field>
    <statement name="TRADE_OPTIONS">
      <block type="trade_options" id="trade_opts">
        <field name="DURATION">1</field>
        <field name="DURATION_UNIT">t</field>
        <field name="AMOUNT">1</field>
        <field name="CURRENCY">USD</field>
        <field name="BARRIER">${result.barrier}</field>
      </block>
    </statement>
  </block>
  <block type="purchase_conditions" id="purchase_root" x="40" y="640" deletable="false">
    <statement name="PURCHASE_LOGIC">
      <block type="purchase" id="purchase_signal">
        <field name="PURCHASE_TYPE">${result.contractType}</field>
      </block>
    </statement>
  </block>
  <block type="sell_conditions" id="sell_root" x="40" y="860" deletable="false"></block>
  <block type="restart_conditions" id="restart_root" x="40" y="1040" deletable="false">
    <statement name="RESTART_LOGIC">
      <block type="trade_again" id="trade_again_1"></block>
    </statement>
  </block>
</xml>
`.trim();

const formatQuote = (quote: number) => {
    const text = String(quote);
    return text.length > 12 ? quote.toFixed(2) : text;
};

const analyseScan = (strategy: TStrategyId, scan: TAIDigitScan, marketSymbol: string): TAnalysis => {
    if (strategy === 'matches') {
        const matchDigit = scan.hottest;
        const differDigit = scan.coldest;
        const matchPct = samplePct(scan.counts[matchDigit], scan.sample_size);
        const differPct = samplePct(scan.counts[differDigit], scan.sample_size);
        const preferMatch = matchPct >= 15;
        return {
            title: `Analysis Dashboard - Matches & Differs on ${marketSymbol}`,
            lines: [
                `MATCH with ${matchDigit} (${matchPct.toFixed(2)}% of this sample)`,
                `DIFFERS with ${differDigit} (${differPct.toFixed(2)}% of this sample)`,
            ],
            contractType: preferMatch ? 'DIGITMATCH' : 'DIGITDIFF',
            tradeType: 'matchesdiffers',
            barrier: String(preferMatch ? matchDigit : differDigit),
        };
    }

    if (strategy === 'over_under') {
        const preferOver = scan.overProbability >= scan.underProbability;
        const sideDigits = preferOver ? [5, 6, 7, 8, 9] : [0, 1, 2, 3, 4];
        const ranked = topDigits(scan, sideDigits);
        const sidePct = (preferOver ? scan.overProbability : scan.underProbability) * 100;
        return {
            title: `Analysis Dashboard - Over & Under on ${marketSymbol}`,
            lines: [
                `${preferOver ? 'OVER (5-9)' : 'UNDER (0-4)'} with ${sidePct.toFixed(2)}%`,
                `Recommended digit: ${ranked[0]}`,
                `Entry points: ${ranked.slice(0, 3).join(', ')}`,
            ],
            contractType: preferOver ? 'DIGITOVER' : 'DIGITUNDER',
            tradeType: 'overunder',
            barrier: preferOver ? '4' : '5',
        };
    }

    const preferEven = scan.evenProbability >= scan.oddProbability;
    const sideDigits = preferEven ? [0, 2, 4, 6, 8] : [1, 3, 5, 7, 9];
    const ranked = topDigits(scan, sideDigits);
    const sidePct = (preferEven ? scan.evenProbability : scan.oddProbability) * 100;
    return {
        title: `Analysis Dashboard - Even & Odd on ${marketSymbol}`,
        lines: [
            `${preferEven ? 'EVEN' : 'ODD'} with ${sidePct.toFixed(2)}%`,
            `Recommended digit: ${ranked[0]}`,
            `Entry points: ${ranked.slice(0, 3).join(', ')}`,
        ],
        contractType: preferEven ? 'DIGITEVEN' : 'DIGITODD',
        tradeType: 'evenodd',
        barrier: '',
    };
};

const SignalScanner = observer(() => {
    const history = useHistory();
    const [symbol, setSymbol] = React.useState('R_100');
    const [strategy, setStrategy] = React.useState<TStrategyId>('matches');
    const [lines, setLines] = React.useState<string[]>([]);
    const [result, setResult] = React.useState<TAnalysis | null>(null);
    const [secondsLeft, setSecondsLeft] = React.useState<number | null>(null);
    const [runLines, setRunLines] = React.useState<string[]>([]);
    const [activated, setActivated] = React.useState(false);
    const result_ref = React.useRef<TAnalysis | null>(null);
    const log_ref = React.useRef<HTMLDivElement>(null);
    const { scan, is_loading, error, connection_status, latest_quote } = useAIDigitScan(symbol, 1000);

    const market = MARKETS.find(item => item.symbol === symbol) ?? MARKETS[0];
    const ready = connection_status === 'connected' && scan.sample_size > 0;

    const addLine = React.useCallback((line: string) => {
        const stamp = new Date().toLocaleTimeString();
        setLines(previous => [...previous.slice(-36), `[${stamp}] ${line}`]);
    }, []);

    React.useEffect(() => {
        setResult(null);
        if (connection_status === 'connecting') {
            addLine(localize('[INFO] Connecting to {{market}}...', { market: market.name }));
        }
        if (error) addLine(localize('[ERROR] {{message}}', { message: error }));
    }, [addLine, connection_status, error, market.name, symbol]);

    React.useEffect(() => {
        if (!ready || latest_quote == null) return;
        addLine(
            localize('[INFO] Latest tick {{quote}} · last digit {{digit}}', {
                quote: formatQuote(latest_quote),
                digit: scan.latest,
            })
        );
    }, [addLine, latest_quote, ready, scan.latest]);

    React.useEffect(() => {
        if (log_ref.current) log_ref.current.scrollTop = log_ref.current.scrollHeight;
    }, [lines]);

    const closeDashboard = () => {
        result_ref.current = null;
        setResult(null);
        setSecondsLeft(null);
        setRunLines([]);
        setActivated(false);
    };

    React.useEffect(() => {
        if (secondsLeft == null) return undefined;
        if (secondsLeft === 0) {
            const current = result_ref.current;
            if (current) queueWorkspaceXml(buildScannerXml(current, symbol));
            setActivated(true);
            setRunLines(previous => {
                const with_zero =
                    previous[previous.length - 1] === 'Running bot in 0 seconds...'
                        ? previous
                        : [...previous, 'Running bot in 0 seconds...'];
                return with_zero.includes('Bot activated!') ? with_zero : [...with_zero, 'Bot activated!'];
            });
            return undefined;
        }

        const label = `Running bot in ${secondsLeft} seconds...`;
        setRunLines(previous => (previous[previous.length - 1] === label ? previous : [...previous, label]));
        const timer = window.setTimeout(() => setSecondsLeft(value => (value == null ? value : value - 1)), 1000);
        return () => window.clearTimeout(timer);
    }, [secondsLeft, symbol]);

    const onAnalyse = () => {
        if (!ready) return;
        const next = analyseScan(strategy, scan, symbol);
        result_ref.current = next;
        setResult(next);
        setActivated(false);
        setRunLines([]);
        setSecondsLeft(4);
        addLine(`[OK] ${next.title}`);
    };

    return (
        <div className='dt-scanner' data-testid='dt_signal_scanner'>
            <div className='dt-scanner__bar'>
                <h1 className='dt-scanner__title'>
                    <Localize i18n_default_text='AI Scanner' />
                </h1>
                <span className='dt-scanner__tab'>
                    <Localize i18n_default_text='Signal Center' />
                </span>
            </div>

            <div className='dt-scanner__stage'>
                <div className='dt-scanner__log' ref={log_ref} aria-hidden='true'>
                    {lines.map((line, index) => (
                        <p key={`${index}-${line}`} className='dt-scanner__log-line'>
                            {line}
                        </p>
                    ))}
                </div>

                {result ? (
                    <section className='dt-scanner__dash'>
                        <div className='dt-scanner__dash-top'>
                            <span className='dt-scanner__dots' aria-hidden='true'>
                                <i />
                                <i />
                                <i />
                            </span>
                            <button type='button' className='dt-scanner__close' onClick={closeDashboard}>
                                ×
                            </button>
                        </div>
                        <h2>{result.title}</h2>
                        <p className='dt-scanner__complete'>
                            <Localize i18n_default_text='Analysis Complete!' />
                        </p>
                        {result.lines.map(line => (
                            <p key={line}>{line}</p>
                        ))}
                        {runLines.map(line => (
                            <p key={line}>{line}</p>
                        ))}
                        {activated && (
                            <Button primary onClick={() => history.push(routes.bot)}>
                                <Localize i18n_default_text='Open Bot Builder and press Run' />
                            </Button>
                        )}
                        <hr />
                        <p>
                            <Localize i18n_default_text='Data transmission complete...' />
                        </p>
                    </section>
                ) : (
                    <section className='dt-scanner__card'>
                        <h2>
                            <Localize i18n_default_text='Signal Analyzer' />
                        </h2>
                        <div className='dt-scanner__fields'>
                            <label>
                                <span>
                                    <Localize i18n_default_text='Select Strategy' />
                                </span>
                                <select
                                    value={strategy}
                                    onChange={event => setStrategy(event.target.value as TStrategyId)}
                                >
                                    {STRATEGIES.map(item => (
                                        <option key={item.id} value={item.id}>
                                            {item.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label>
                                <span>
                                    <Localize i18n_default_text='Select Market' />
                                </span>
                                <select value={symbol} onChange={event => setSymbol(event.target.value)}>
                                    {MARKETS.map(item => (
                                        <option key={item.symbol} value={item.symbol}>
                                            {item.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        <p className='dt-scanner__tick'>
                            <Localize i18n_default_text='Latest Tick:' />{' '}
                            <strong>{latest_quote == null || is_loading ? '—' : formatQuote(latest_quote)}</strong>
                        </p>

                        <Button primary disabled={!ready} onClick={onAnalyse}>
                            <Localize i18n_default_text='Analyse' />
                        </Button>
                    </section>
                )}
            </div>
        </div>
    );
});

export default SignalScanner;
