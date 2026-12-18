import React from 'react';
import { useHistory } from 'react-router-dom';

import { Button } from '@deriv/components';
import { queueWorkspaceXml, routes } from '@deriv/shared';
import { Localize } from '@deriv-com/translations';

import { lastDigitFromQuote } from '../Analyser/digit-scan';
import useAIDigitScan from '../Analyser/use-ai-digit-scan';

const MARKETS = [
    { symbol: 'R_10', name: 'Volatility 10', shortName: 'Volatility 10' },
    { symbol: 'R_25', name: 'Volatility 25', shortName: 'Volatility 25' },
    { symbol: 'R_50', name: 'Volatility 50', shortName: 'Volatility 50' },
    { symbol: 'R_75', name: 'Volatility 75', shortName: 'Volatility 75' },
    { symbol: 'R_100', name: 'Volatility 100', shortName: 'Volatility 100' },
    { symbol: '1HZ10V', name: 'Volatility 10 (1s)', shortName: 'Volatility 10 (1s)' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s)', shortName: 'Volatility 25 (1s)' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s)', shortName: 'Volatility 50 (1s)' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s)', shortName: 'Volatility 75 (1s)' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s)', shortName: 'Volatility 100 (1s)' },
];

const STRATEGIES = [
    { id: 'even_odd', label: 'Even / Odd', threshold: 60 },
    { id: 'over_under', label: 'Over / Under', threshold: 60 },
    { id: 'digit_match', label: 'Digit Match', threshold: 20 },
] as const;

type TStrategyId = (typeof STRATEGIES)[number]['id'];

type TEntrySignal = {
    label: string;
    percentage: number;
    contractType: string;
    tradeType: string;
    barrier: string;
    highlightedDigit?: number;
};

const WINDOW_SIZE = 40;

const percent = (count: number, total: number) => (total ? Math.round((count / total) * 1000) / 10 : 0);

const topDigit = (counts: number[]) => counts.reduce((best, count, digit) => (count > counts[best] ? digit : best), 0);

const buildEntrySignal = (strategy: TStrategyId, digits: number[]): TEntrySignal | null => {
    if (digits.length < WINDOW_SIZE) return null;

    if (strategy === 'even_odd') {
        const even_count = digits.filter(digit => digit % 2 === 0).length;
        const even_percentage = percent(even_count, digits.length);
        const is_even = even_percentage >= 50;
        const percentage = is_even ? even_percentage : 100 - even_percentage;
        if (percentage < 60) return null;
        return {
            label: is_even ? 'EVEN' : 'ODD',
            percentage,
            contractType: is_even ? 'DIGITEVEN' : 'DIGITODD',
            tradeType: 'evenodd',
            barrier: '',
        };
    }

    if (strategy === 'over_under') {
        const over_count = digits.filter(digit => digit > 4).length;
        const over_percentage = percent(over_count, digits.length);
        const is_over = over_percentage >= 50;
        const percentage = is_over ? over_percentage : 100 - over_percentage;
        if (percentage < 60) return null;
        return {
            label: is_over ? 'OVER 4' : 'UNDER 5',
            percentage,
            contractType: is_over ? 'DIGITOVER' : 'DIGITUNDER',
            tradeType: 'overunder',
            barrier: is_over ? '4' : '5',
        };
    }

    const counts = Array.from({ length: 10 }, () => 0);
    digits.forEach(digit => {
        counts[digit] += 1;
    });
    const match_digit = topDigit(counts);
    const percentage = percent(counts[match_digit], digits.length);
    if (percentage < 20) return null;
    return {
        label: `MATCH ${match_digit}`,
        percentage,
        contractType: 'DIGITMATCH',
        tradeType: 'matchesdiffers',
        barrier: String(match_digit),
        highlightedDigit: match_digit,
    };
};

const buildScannerXml = (signal: TEntrySignal, marketSymbol: string) =>
    `
<xml xmlns="https://developers.google.com/blockly/xml">
  <variables>
    <variable id="scanner_initial_stake">Initial Stake</variable>
    <variable id="scanner_stake">Stake</variable>
    <variable id="scanner_loss_counter">Loss Counter</variable>
    <variable id="scanner_take_profit">Take Profit</variable>
    <variable id="scanner_stop_loss">Stop Loss</variable>
    <variable id="scanner_martingale">Martingale</variable>
    <variable id="scanner_search_number">Search Number</variable>
    <variable id="scanner_martingale_level">Martingale Level</variable>
    <variable id="scanner_loop_stop">Loop Stop</variable>
    <variable id="scanner_prediction_before_loss">prediction before loss</variable>
    <variable id="scanner_prediction_after_loss">prediction after loss</variable>
    <variable id="scanner_prediction">prediction</variable>
  </variables>
  <block type="trade_definition" id="trade_root" x="40" y="40" deletable="false">
    <field name="MARKET">synthetic_index</field>
    <field name="SUBMARKET">random_index</field>
    <field name="SYMBOL">${marketSymbol}</field>
    <field name="TRADE_CATEGORY">digits</field>
    <field name="TRADE_TYPE">${signal.tradeType}</field>
    <field name="CONTRACT_TYPE">BOTH</field>
    <field name="CANDLE_INTERVAL">60</field>
    <field name="RESTART_ON_ERROR">FALSE</field>
    <field name="RESTART_LAST_TRADE">FALSE</field>
    <statement name="INITIALIZATION">
      <block type="variables_set" id="scanner_set_initial_stake">
        <field name="VAR" id="scanner_initial_stake">Initial Stake</field>
        <value name="VALUE"><block type="math_number_positive"><field name="NUM">1</field></block></value>
        <next>
          <block type="variables_set" id="scanner_set_stake">
            <field name="VAR" id="scanner_stake">Stake</field>
            <value name="VALUE"><block type="variables_get"><field name="VAR" id="scanner_initial_stake">Initial Stake</field></block></value>
            <next>
              <block type="variables_set" id="scanner_set_loss_counter">
                <field name="VAR" id="scanner_loss_counter">Loss Counter</field>
                <value name="VALUE"><block type="math_number"><field name="NUM">0</field></block></value>
                <next>
                  <block type="variables_set" id="scanner_set_take_profit">
                    <field name="VAR" id="scanner_take_profit">Take Profit</field>
                    <value name="VALUE"><block type="math_number_positive"><field name="NUM">5</field></block></value>
                    <next>
                      <block type="variables_set" id="scanner_set_stop_loss">
                        <field name="VAR" id="scanner_stop_loss">Stop Loss</field>
                        <value name="VALUE"><block type="math_number_positive"><field name="NUM">5</field></block></value>
                        <next>
                          <block type="variables_set" id="scanner_set_martingale">
                            <field name="VAR" id="scanner_martingale">Martingale</field>
                            <value name="VALUE"><block type="math_number"><field name="NUM">1.67</field></block></value>
                            <next>
                              <block type="variables_set" id="scanner_set_prediction_before_loss">
                                <field name="VAR" id="scanner_prediction_before_loss">prediction before loss</field>
                                <value name="VALUE"><block type="math_number"><field name="NUM">${signal.barrier || '0'}</field></block></value>
                                <next>
                                  <block type="variables_set" id="scanner_set_prediction_after_loss">
                                    <field name="VAR" id="scanner_prediction_after_loss">prediction after loss</field>
                                    <value name="VALUE"><block type="math_number"><field name="NUM">${signal.barrier || '0'}</field></block></value>
                                    <next>
                                      <block type="variables_set" id="scanner_set_prediction">
                                        <field name="VAR" id="scanner_prediction">prediction</field>
                                        <value name="VALUE"><block type="math_number"><field name="NUM">${signal.barrier || '0'}</field></block></value>
                                        <next>
                                      <block type="variables_set" id="scanner_set_search_number">
                                        <field name="VAR" id="scanner_search_number">Search Number</field>
                                        <value name="VALUE"><block type="math_number"><field name="NUM">3</field></block></value>
                                        <next>
                                          <block type="variables_set" id="scanner_set_martingale_level">
                                            <field name="VAR" id="scanner_martingale_level">Martingale Level</field>
                                            <value name="VALUE"><block type="math_number"><field name="NUM">9</field></block></value>
                                            <next>
                                              <block type="variables_set" id="scanner_set_loop_stop">
                                                <field name="VAR" id="scanner_loop_stop">Loop Stop</field>
                                                <value name="VALUE"><block type="logic_boolean"><field name="BOOL">FALSE</field></block></value>
                                                <next>
                                                  <block type="set_strategy_parameter" id="scanner_set_expected_profit">
                                                    <field name="PARAMETER">expected_profit</field>
                                                    <value name="VALUE"><block type="variables_get"><field name="VAR" id="scanner_take_profit">Take Profit</field></block></value>
                                                    <next>
                                                      <block type="set_strategy_parameter" id="scanner_set_max_loss">
                                                        <field name="PARAMETER">max_acceptable_loss</field>
                                                        <value name="VALUE"><block type="variables_get"><field name="VAR" id="scanner_stop_loss">Stop Loss</field></block></value>
                                                      </block>
                                                    </next>
                                                  </block>
                                                </next>
                                              </block>
                                            </next>
                                          </block>
                                        </next>
                                      </block>
                                        </next>
                                      </block>
                                    </next>
                                  </block>
                                </next>
                              </block>
                            </next>
                          </block>
                        </next>
                      </block>
                    </next>
                  </block>
                </next>
              </block>
            </next>
          </block>
        </next>
      </block>
    </statement>
    <statement name="TRADE_OPTIONS">
      <block type="trade_options" id="trade_opts">
        <field name="DURATION">1</field>
        <field name="DURATION_UNIT">t</field>
        <value name="AMOUNT"><block type="variables_get"><field name="VAR" id="scanner_stake">Stake</field></block></value>
        <field name="CURRENCY">USD</field>
        <value name="PREDICTION"><block type="variables_get"><field name="VAR" id="scanner_prediction">prediction</field></block></value>
        <value name="BARRIER"><block type="variables_get"><field name="VAR" id="scanner_prediction">prediction</field></block></value>
      </block>
    </statement>
  </block>
  <block type="purchase_conditions" id="purchase_root" x="40" y="640" deletable="false">
    <statement name="PURCHASE_LOGIC">
      <block type="purchase" id="purchase_signal">
        <field name="PURCHASE_TYPE">${signal.contractType}</field>
      </block>
    </statement>
  </block>
  <block type="sell_conditions" id="sell_root" x="40" y="860" deletable="false"></block>
  <block type="restart_conditions" id="restart_root" x="40" y="1040" deletable="false">
    <statement name="RESTART_LOGIC">
      <block type="max_loss" id="scanner_max_loss"><field name="AMOUNT">5</field>
        <next>
          <block type="pause_after_loss" id="scanner_pause_after_loss"><field name="COUNT">10</field>
            <next>
              <block type="controls_if" id="scanner_take_profit_check">
                <value name="IF0">
                  <block type="logic_compare">
                    <field name="OP">GTE</field>
                    <value name="A"><block type="trade_metric"><field name="METRIC">profit</field></block></value>
                    <value name="B"><block type="variables_get"><field name="VAR" id="scanner_take_profit">Take Profit</field></block></value>
                  </block>
                </value>
                <statement name="DO0">
                  <block type="custom_notification"><field name="COLOR">green</field><field name="SOUND">silent</field><field name="MESSAGE">Take profit reached</field></block>
                </statement>
                <next>
                  <block type="controls_if" id="scanner_stop_loss_check">
                    <value name="IF0">
                      <block type="logic_compare">
                        <field name="OP">LTE</field>
                        <value name="A"><block type="trade_metric"><field name="METRIC">profit</field></block></value>
                        <value name="B">
                          <block type="math_arithmetic">
                            <field name="OP">MINUS</field>
                            <value name="A"><shadow type="math_number"><field name="NUM">0</field></shadow></value>
                            <value name="B"><block type="variables_get"><field name="VAR" id="scanner_stop_loss">Stop Loss</field></block></value>
                          </block>
                        </value>
                      </block>
                    </value>
                    <statement name="DO0">
                      <block type="custom_notification"><field name="COLOR">red</field><field name="SOUND">silent</field><field name="MESSAGE">Maximum loss reached</field></block>
                    </statement>
                    <next>
                      <block type="controls_if" id="scanner_result_branch">
                        <mutation else="1"></mutation>
                        <value name="IF0"><block type="contract_check_result"><field name="CHECK_RESULT">win</field></block></value>
                        <statement name="DO0">
                          <block type="variables_set" id="scanner_reset_stake">
                            <field name="VAR" id="scanner_stake">Stake</field>
                            <value name="VALUE"><block type="variables_get"><field name="VAR" id="scanner_initial_stake">Initial Stake</field></block></value>
                            <next>
                              <block type="variables_set" id="scanner_reset_loss_counter">
                                <field name="VAR" id="scanner_loss_counter">Loss Counter</field>
                                <value name="VALUE"><block type="math_number"><field name="NUM">0</field></block></value>
                                <next>
                                  <block type="variables_set" id="scanner_reset_prediction">
                                    <field name="VAR" id="scanner_prediction">prediction</field>
                                    <value name="VALUE"><block type="variables_get"><field name="VAR" id="scanner_prediction_before_loss">prediction before loss</field></block></value>
                                  </block>
                                </next>
                              </block>
                            </next>
                          </block>
                        </statement>
                        <statement name="ELSE">
                          <block type="variables_set" id="scanner_increase_stake">
                            <field name="VAR" id="scanner_stake">Stake</field>
                            <value name="VALUE">
                              <block type="math_arithmetic">
                                <field name="OP">MULTIPLY</field>
                                <value name="A"><block type="variables_get"><field name="VAR" id="scanner_stake">Stake</field></block></value>
                                <value name="B"><block type="variables_get"><field name="VAR" id="scanner_martingale">Martingale</field></block></value>
                              </block>
                            </value>
                            <next>
                              <block type="variables_set" id="scanner_increment_loss_counter">
                                <field name="VAR" id="scanner_loss_counter">Loss Counter</field>
                                <value name="VALUE">
                                  <block type="math_arithmetic">
                                    <field name="OP">ADD</field>
                                    <value name="A"><block type="variables_get"><field name="VAR" id="scanner_loss_counter">Loss Counter</field></block></value>
                                    <value name="B"><block type="math_number"><field name="NUM">1</field></block></value>
                                  </block>
                                </value>
                                <next>
                                  <block type="variables_set" id="scanner_after_loss_prediction">
                                    <field name="VAR" id="scanner_prediction">prediction</field>
                                    <value name="VALUE"><block type="variables_get"><field name="VAR" id="scanner_prediction_after_loss">prediction after loss</field></block></value>
                                  </block>
                                </next>
                              </block>
                            </next>
                          </block>
                        </statement>
                        <next><block type="trade_again" id="trade_again_1"></block></next>
                      </block>
                    </next>
                  </block>
                </next>
              </block>
            </next>
          </block>
        </next>
      </block>
    </statement>
  </block>
</xml>
`.trim();

const formatQuote = (quote: number) => {
    const text = String(quote);
    return text.length > 12 ? quote.toFixed(2) : text;
};

const ScannerMarketCard = ({
    market,
    strategy,
    history,
}: {
    market: (typeof MARKETS)[number];
    strategy: TStrategyId;
    history: ReturnType<typeof useHistory>;
}) => {
    const { scan, quotes, quote_precision, is_loading, error, connection_status } = useAIDigitScan(market.symbol, 100);
    const recent_quotes = quotes.slice(-WINDOW_SIZE);
    const recent_digits = recent_quotes.map(quote => lastDigitFromQuote(quote, quote_precision));
    const signal = buildEntrySignal(strategy, recent_digits);
    const latest = recent_digits[recent_digits.length - 1] ?? scan.latest;
    const threshold = STRATEGIES.find(item => item.id === strategy)?.threshold ?? 60;
    const connected = connection_status === 'connected';
    const is_live = connected && !error;

    const loadSignal = () => {
        if (!signal) return;
        queueWorkspaceXml(buildScannerXml(signal, market.symbol));
        history.push(routes.bot);
    };

    return (
        <article className={`dt-scanner__market-card${signal ? ' dt-scanner__market-card--signal' : ''}`}>
            <header className='dt-scanner__market-heading'>
                <div>
                    <h2>{market.shortName}</h2>
                    <small>{market.symbol}</small>
                </div>
                <span
                    className={`dt-scanner__connection${is_live ? ' is-live' : error ? ' has-error' : ''}`}
                    title={is_live ? 'Live tick stream connected' : error || 'Connecting to market'}
                    aria-label={is_live ? 'Live tick stream connected' : error || 'Connecting to market'}
                />
            </header>

            {signal ? (
                <div className='dt-scanner__signal' aria-live='polite'>
                    <strong className={`dt-scanner__signal-badge dt-scanner__signal-badge--${strategy}`}>
                        {signal.label}
                    </strong>
                    <div className='dt-scanner__signal-copy'>
                        <b>
                            {signal.percentage}% of last {WINDOW_SIZE} ticks
                        </b>
                        <span>Entry gate met · observed frequency</span>
                    </div>
                </div>
            ) : (
                <div className='dt-scanner__scan-state'>
                    <div className='dt-scanner__digit-ring' aria-label={`Latest digit ${latest}`}>
                        {latest}
                    </div>
                    <div className='dt-scanner__scan-copy'>
                        <b>{error ? 'OFFLINE' : is_loading ? 'CONNECTING' : 'SCANNING'}</b>
                        <div className='dt-scanner__progress' aria-hidden='true'>
                            <span style={{ width: `${Math.min(100, (recent_digits.length / WINDOW_SIZE) * 100)}%` }} />
                        </div>
                        <small>
                            {error
                                ? 'Live ticks unavailable'
                                : `${Math.min(recent_digits.length, WINDOW_SIZE)} / ${WINDOW_SIZE} ticks · ${threshold}% entry gate`}
                        </small>
                    </div>
                </div>
            )}

            <div
                className={`dt-scanner__digit-strip dt-scanner__digit-strip--${strategy}`}
                aria-label={`Latest ${recent_digits.length} digits`}
            >
                {recent_digits.slice(-12).map((digit, index) => (
                    <span
                        key={`${index}-${digit}`}
                        className={digit === signal?.highlightedDigit ? 'is-highlighted' : ''}
                    >
                        {digit}
                    </span>
                ))}
            </div>

            {signal && (
                <Button primary className='dt-scanner__use-signal' type='button' onClick={loadSignal}>
                    <Localize i18n_default_text='Trade with Arrow Trader' /> <span aria-hidden='true'>→</span>
                </Button>
            )}

            {!signal && !error && recent_digits.length >= WINDOW_SIZE && (
                <p className='dt-scanner__waiting'>No entry gate yet · watching the next tick</p>
            )}

            {error && <p className='dt-scanner__error'>{error}</p>}
            <div className='dt-scanner__market-sample'>
                <span>Latest digit: {latest}</span>
                <span>{recent_digits.length} ticks in sample</span>
            </div>
        </article>
    );
};

const SignalScanner = () => {
    const history = useHistory();
    const [strategy, setStrategy] = React.useState<TStrategyId>('even_odd');
    const selected_strategy = STRATEGIES.find(item => item.id === strategy) ?? STRATEGIES[0];

    return (
        <div className='dt-scanner' data-testid='dt_signal_scanner'>
            <div className='dt-scanner__header'>
                <div>
                    <h1>
                        <Localize i18n_default_text='Signals Scanner' />
                    </h1>
                    <p>
                        <Localize i18n_default_text='Continuously scan live ticks across every Volatility market and watch for entry conditions.' />
                    </p>
                </div>
                <span className='dt-scanner__live-pill'>
                    <i /> <Localize i18n_default_text='Live ticks' />
                </span>
            </div>

            <div className='dt-scanner__controls'>
                <div className='dt-scanner__strategy-tabs' role='tablist' aria-label='Signal strategy'>
                    {STRATEGIES.map(item => (
                        <button
                            key={item.id}
                            type='button'
                            role='tab'
                            aria-selected={strategy === item.id}
                            className={strategy === item.id ? 'is-active' : ''}
                            onClick={() => setStrategy(item.id)}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
                <p className='dt-scanner__rule'>
                    Entry gate: <strong>{selected_strategy.threshold}%</strong> observed in the latest {WINDOW_SIZE}{' '}
                    ticks · scans update on every new tick
                </p>
            </div>

            <section className='dt-scanner__grid' aria-label='Live volatility market signals'>
                {MARKETS.map(market => (
                    <ScannerMarketCard key={market.symbol} market={market} strategy={strategy} history={history} />
                ))}
            </section>

            <p className='dt-scanner__disclaimer'>
                <Localize i18n_default_text='Signals describe recent tick frequency; they do not predict future outcomes. Review each signal before trading.' />
            </p>
        </div>
    );
};

export default SignalScanner;
