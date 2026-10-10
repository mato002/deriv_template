/**
 * AI-Powered Digit Analyser
 * Real-time predictive intelligence with Markov Chain probabilities,
 * streak anomaly detection, and AI confidence scoring
 */

import React from 'react';
import { useHistory } from 'react-router-dom';
import classNames from 'classnames';

import { Button } from '@deriv/components';
import { StandaloneFileChartColumnRegularIcon } from '@deriv/quill-icons';
import { queueWorkspaceXml, routes } from '@deriv/shared';
import { observer } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import useAIDigitScan, { TSampleSize } from './use-ai-digit-scan';
import { calculateAIConfidence, getAnomalyAlerts } from './ai-confidence-scoring';
import { pct } from './digit-scan';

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

const SAMPLE_SIZES: TSampleSize[] = [100, 500, 1000, 5000];
const ENTRY_HOLD_SECONDS = 10;

const winningDigitsFor = (contractType: string): number[] => {
    if (contractType === 'DIGITEVEN') return [0, 2, 4, 6, 8];
    if (contractType === 'DIGITODD') return [1, 3, 5, 7, 9];
    if (contractType === 'DIGITOVER') return [5, 6, 7, 8, 9];
    if (contractType === 'DIGITUNDER') return [0, 1, 2, 3, 4];
    return [];
};

const entryPlanFor = (contractType: string) => {
    if (contractType === 'DIGITEVEN') {
        return {
            name: 'Even',
            block: 'None',
            tradeType: 'even_odd',
            detail: 'No block. Last digit 0, 2, 4, 6 or 8 wins.',
        };
    }
    if (contractType === 'DIGITODD') {
        return {
            name: 'Odd',
            block: 'None',
            tradeType: 'even_odd',
            detail: 'No block. Last digit 1, 3, 5, 7 or 9 wins.',
        };
    }
    if (contractType === 'DIGITOVER') {
        return {
            name: 'Over',
            block: '4',
            tradeType: 'over_under',
            detail: 'Block 4. Buy Over. Last digit 5, 6, 7, 8 or 9 wins.',
        };
    }
    if (contractType === 'DIGITUNDER') {
        return {
            name: 'Under',
            block: '5',
            tradeType: 'over_under',
            detail: 'Block 5. Buy Under. Last digit 0, 1, 2, 3 or 4 wins.',
        };
    }
    return null;
};

const AIAnalyser = observer(() => {
    const history = useHistory();
    const [symbol, setSymbol] = React.useState('1HZ100V');
    const [sampleSize, setSampleSize] = React.useState<TSampleSize>(1000);
    const { scan, is_loading, error, connection_status } = useAIDigitScan(symbol, sampleSize);

    const aiSignal = React.useMemo(() => calculateAIConfidence(scan), [scan]);
    const anomalyAlerts = React.useMemo(() => getAnomalyAlerts(scan), [scan]);
    const entryPlan = entryPlanFor(aiSignal.contractType);
    const canConfirmEntry = aiSignal.confidence === 'high' && entryPlan != null;
    const [entrySecondsLeft, setEntrySecondsLeft] = React.useState(ENTRY_HOLD_SECONDS);
    const entryReady = canConfirmEntry && entrySecondsLeft === 0;

    React.useEffect(() => {
        if (!canConfirmEntry) {
            setEntrySecondsLeft(ENTRY_HOLD_SECONDS);
            return undefined;
        }

        const startedAt = Date.now();
        setEntrySecondsLeft(ENTRY_HOLD_SECONDS);
        const timer = window.setInterval(() => {
            const elapsed = Math.floor((Date.now() - startedAt) / 1000);
            setEntrySecondsLeft(Math.max(0, ENTRY_HOLD_SECONDS - elapsed));
        }, 250);

        return () => window.clearInterval(timer);
    }, [canConfirmEntry, aiSignal.contractType]);

    const max_count = Math.max(...scan.counts, 1);

    const injectStrategy = () => {
        if (aiSignal.contractType === 'NONE') return;

        // Generate XML strategy based on AI signal
        const strategyXml = generateStrategyXML(aiSignal, symbol);
        queueWorkspaceXml(strategyXml);
        history.push(routes.bot);
    };

    const generateStrategyXML = (signal: ReturnType<typeof calculateAIConfidence>, marketSymbol: string): string => {
        const plans: Record<string, { tradeType: string; barrier: string }> = {
            DIGITEVEN: { tradeType: 'evenodd', barrier: '' },
            DIGITODD: { tradeType: 'evenodd', barrier: '' },
            DIGITOVER: { tradeType: 'overunder', barrier: '4' },
            DIGITUNDER: { tradeType: 'overunder', barrier: '5' },
        };
        const plan = plans[signal.contractType] ?? plans.DIGITODD;

        return `
<xml xmlns="https://developers.google.com/blockly/xml">
  <block type="trade_definition" id="trade_root" x="40" y="40" deletable="false">
    <field name="MARKET">synthetic_index</field>
    <field name="SUBMARKET">random_index</field>
    <field name="SYMBOL">${marketSymbol}</field>
    <field name="TRADE_CATEGORY">digits</field>
    <field name="TRADE_TYPE">${plan.tradeType}</field>
    <field name="CONTRACT_TYPE">${signal.contractType}</field>
    <field name="CANDLE_INTERVAL">60</field>
    <field name="RESTART_ON_ERROR">FALSE</field>
    <field name="RESTART_LAST_TRADE">FALSE</field>
    <statement name="TRADE_OPTIONS">
      <block type="trade_options" id="trade_opts">
        <field name="DURATION">1</field>
        <field name="DURATION_UNIT">t</field>
        <field name="AMOUNT">1</field>
        <field name="CURRENCY">USD</field>
        <field name="BARRIER">${plan.barrier}</field>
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
      <block type="trade_again" id="trade_again_1"></block>
    </statement>
  </block>
</xml>
`.trim();
    };

    const connection_modifier =
        connection_status === 'connected'
            ? 'dt-analyser__status-dot--connected'
            : connection_status === 'connecting'
              ? 'dt-analyser__status-dot--connecting'
              : '';

    return (
        <div className='platform-dashboard dt-analyser' data-testid='dt_analyser'>
            <main className='platform-dashboard__main dt-analyser__content'>
                <div className='dt-analyser__intro'>
                    <span className='platform-dashboard__card-icon'>
                        <StandaloneFileChartColumnRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />
                    </span>
                    <div>
                        <h1 className='dt-analyser__heading'>
                            <Localize i18n_default_text='AI Digit Analyser' />
                        </h1>
                        <p className='platform-dashboard__subtitle'>
                            <Localize i18n_default_text='Live tick statistics and historical pattern checks; signals are not validated predictions' />
                        </p>
                    </div>
                </div>

                <section className='dt-analyser__panel dt-analyser__toolbar'>
                    <label className='dt-analyser__field'>
                        <span className='dt-analyser__label'>
                            <Localize i18n_default_text='Market' />
                        </span>
                        <select
                            className='dt-analyser__select'
                            value={symbol}
                            onChange={e => setSymbol(e.target.value)}
                        >
                            {MARKETS.map(market => (
                                <option key={market.symbol} value={market.symbol}>
                                    {market.name}
                                </option>
                            ))}
                        </select>
                    </label>

                    <div className='dt-analyser__field'>
                        <span className='dt-analyser__label'>
                            <Localize i18n_default_text='Sample Size' />
                        </span>
                        <div className='dt-analyser__segment'>
                            {SAMPLE_SIZES.map(size => (
                                <button
                                    key={size}
                                    type='button'
                                    className={classNames('dt-analyser__segment-btn', {
                                        'dt-analyser__segment-btn--active': sampleSize === size,
                                    })}
                                    onClick={() => setSampleSize(size)}
                                >
                                    {size >= 1000 ? `${size / 1000}K` : size}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className='dt-analyser__status'>
                        <span className={classNames('dt-analyser__status-dot', connection_modifier)} />
                        <span>{connection_status}</span>
                    </div>
                </section>

                {error && <div className='dt-analyser__panel dt-analyser__error'>{error}</div>}

                {is_loading && scan.sample_size === 0 ? (
                    <div className='dt-analyser__panel dt-analyser__empty'>
                        <Localize i18n_default_text='Loading tick data...' />
                    </div>
                ) : (
                    <>
                        <div className='dt-analyser__hero'>
                            <section className='dt-analyser__card'>
                                <div className='dt-analyser__card-head'>
                                    <h2 className='dt-analyser__heading'>
                                        <Localize i18n_default_text='Validation Status' />
                                    </h2>
                                    <span className={`dt-analyser__badge dt-analyser__badge--${aiSignal.confidence}`}>
                                        {aiSignal.confidence}
                                    </span>
                                </div>
                                <div className='dt-analyser__meter'>
                                    <div className='dt-analyser__meter-track'>
                                        <div
                                            className={`dt-analyser__meter-fill dt-analyser__meter-fill--${aiSignal.confidence}`}
                                            style={{ width: `${aiSignal.score}%` }}
                                        />
                                    </div>
                                    <div className='dt-analyser__meter-scale'>
                                        <span>0%</span>
                                        <span className='dt-analyser__score'>{aiSignal.score.toFixed(0)}%</span>
                                        <span>100%</span>
                                    </div>
                                </div>
                            </section>

                            <section className='dt-analyser__card'>
                                <h2 className='dt-analyser__heading'>
                                    <Localize i18n_default_text='Recommended contract' />
                                </h2>
                                <div className='dt-analyser__callout'>
                                    <p className='dt-analyser__callout-title'>{aiSignal.recommendation}</p>
                                    {aiSignal.contractType !== 'NONE' && (
                                        <p className='dt-analyser__callout-meta'>
                                            <Localize
                                                i18n_default_text='Recommended Contract: {{contract}} | Duration: {{duration}}'
                                                values={{
                                                    contract: aiSignal.contractType,
                                                    duration: aiSignal.duration,
                                                }}
                                            />
                                        </p>
                                    )}
                                </div>
                            </section>
                        </div>

                        <section
                            className={classNames('dt-analyser__card dt-analyser__entry', {
                                'dt-analyser__entry--place': entryReady,
                            })}
                        >
                            <div className='dt-analyser__card-head'>
                                <h2 className='dt-analyser__heading'>
                                    <Localize i18n_default_text='Entry' />
                                </h2>
                                <span
                                    className={classNames('dt-analyser__badge', {
                                        'dt-analyser__badge--high': entryReady,
                                        'dt-analyser__badge--medium': canConfirmEntry && !entryReady,
                                        'dt-analyser__badge--low': !canConfirmEntry,
                                    })}
                                >
                                    {entryReady ? (
                                        <Localize i18n_default_text='Place' />
                                    ) : (
                                        <Localize i18n_default_text='Wait' />
                                    )}
                                </span>
                            </div>

                            <div className='dt-analyser__digits-row' aria-hidden='true'>
                                {Array.from({ length: 10 }, (_, digit) => (
                                    <div key={digit} className='dt-analyser__digit-cell'>
                                        <span
                                            className={classNames('dt-analyser__digit-arrow', {
                                                'dt-analyser__digit-arrow--on': digit === scan.latest,
                                            })}
                                        />
                                        <span
                                            className={classNames('dt-analyser__digit-pip', {
                                                'dt-analyser__digit-pip--latest': digit === scan.latest,
                                                'dt-analyser__digit-pip--win':
                                                    entryPlan != null &&
                                                    winningDigitsFor(aiSignal.contractType).includes(digit),
                                            })}
                                        >
                                            {digit}
                                        </span>
                                    </div>
                                ))}
                            </div>

                            {entryReady && entryPlan ? (
                                <div className='dt-analyser__callout'>
                                    <p className='dt-analyser__callout-title'>
                                        {entryPlan.block === 'None' ? (
                                            <Localize
                                                i18n_default_text='Place now: {{name}}, 1 tick. No block.'
                                                values={{ name: entryPlan.name }}
                                            />
                                        ) : (
                                            <Localize
                                                i18n_default_text='Place now: {{name}}, block {{block}}, 1 tick'
                                                values={{ name: entryPlan.name, block: entryPlan.block }}
                                            />
                                        )}
                                    </p>
                                    <p className='dt-analyser__callout-meta'>{entryPlan.detail}</p>
                                    <p className='dt-analyser__callout-meta'>
                                        <Localize i18n_default_text='Click Buy on the trade page now. The next tick settles the contract. On a 1-second index that is about one second after you click.' />
                                    </p>
                                </div>
                            ) : canConfirmEntry && entryPlan ? (
                                <div className='dt-analyser__callout'>
                                    <p className='dt-analyser__callout-title'>
                                        {entryPlan.block === 'None' ? (
                                            <Localize
                                                i18n_default_text='Hold {{name}}. No block. Place in {{seconds}}s if it stays the same.'
                                                values={{ name: entryPlan.name, seconds: entrySecondsLeft }}
                                            />
                                        ) : (
                                            <Localize
                                                i18n_default_text='Hold {{name}}, block {{block}}. Place in {{seconds}}s if it stays the same.'
                                                values={{
                                                    name: entryPlan.name,
                                                    block: entryPlan.block,
                                                    seconds: entrySecondsLeft,
                                                }}
                                            />
                                        )}
                                    </p>
                                    <p className='dt-analyser__callout-meta'>{entryPlan.detail}</p>
                                </div>
                            ) : (
                                <div className='dt-analyser__callout'>
                                    <p className='dt-analyser__callout-title'>
                                        <Localize i18n_default_text='Wait. Do not buy yet.' />
                                    </p>
                                    <p className='dt-analyser__callout-meta'>
                                        <Localize i18n_default_text='The signal has to stay on one high-confidence contract for 10 seconds before Place appears.' />
                                    </p>
                                </div>
                            )}

                            <div className='dt-analyser__meter-track'>
                                <div
                                    className='dt-analyser__meter-fill dt-analyser__meter-fill--high'
                                    style={{
                                        width: `${((ENTRY_HOLD_SECONDS - entrySecondsLeft) / ENTRY_HOLD_SECONDS) * 100}%`,
                                    }}
                                />
                            </div>
                            <p className='dt-analyser__callout-meta'>
                                <Localize i18n_default_text='The arrow marks the last digit that already printed. That is not the entry. You enter only when this card says Place. Outlined digits are the ones that win for that contract. The block is the barrier you set on Over or Under.' />
                            </p>
                            <Button
                                primary
                                disabled={!entryReady || !entryPlan}
                                onClick={() =>
                                    history.push(
                                        `${routes.index}?symbol=${symbol}&trade_type=${entryPlan?.tradeType ?? 'even_odd'}`
                                    )
                                }
                            >
                                <Localize i18n_default_text='Open trade and place' />
                            </Button>
                        </section>

                        <section className='dt-analyser__probs'>
                            <article className='dt-analyser__card'>
                                <p className='dt-analyser__prob-label'>EVEN</p>
                                <p className='dt-analyser__prob-value'>{(scan.evenProbability * 100).toFixed(0)}%</p>
                            </article>
                            <article className='dt-analyser__card'>
                                <p className='dt-analyser__prob-label'>ODD</p>
                                <p className='dt-analyser__prob-value'>{(scan.oddProbability * 100).toFixed(0)}%</p>
                            </article>
                            <article className='dt-analyser__card'>
                                <p className='dt-analyser__prob-label'>OVER 4</p>
                                <p className='dt-analyser__prob-value'>{(scan.overProbability * 100).toFixed(0)}%</p>
                            </article>
                            <article className='dt-analyser__card'>
                                <p className='dt-analyser__prob-label'>UNDER 5</p>
                                <p className='dt-analyser__prob-value'>{(scan.underProbability * 100).toFixed(0)}%</p>
                            </article>
                        </section>

                        <div className='dt-analyser__split'>
                            <section className='dt-analyser__card'>
                                <div>
                                    <h2 className='dt-analyser__heading'>
                                        <Localize i18n_default_text='Markov Transition Probabilities' />
                                    </h2>
                                    <p className='dt-analyser__callout-meta'>
                                        <Localize
                                            i18n_default_text='Next Digit (Current Digit: {{digit}})'
                                            values={{ digit: scan.latest }}
                                        />
                                    </p>
                                </div>

                                <div className='dt-analyser__stack'>
                                    <div className='dt-analyser__stack'>
                                        <p className='dt-analyser__label'>
                                            <Localize i18n_default_text='Top Predictions' />
                                        </p>
                                        <div className='dt-analyser__predictions'>
                                            {scan.topPredictions.map((pred, idx) => (
                                                <div
                                                    key={pred.digit}
                                                    className={classNames('dt-analyser__prediction', {
                                                        'dt-analyser__prediction--lead': idx === 0,
                                                    })}
                                                >
                                                    <p className='dt-analyser__prediction-digit'>{pred.digit}</p>
                                                    <p className='dt-analyser__prediction-pct'>
                                                        {(pred.probability * 100).toFixed(0)}%
                                                    </p>
                                                    <p
                                                        className={classNames(
                                                            'dt-analyser__confidence',
                                                            `dt-analyser__confidence--${pred.confidence}`
                                                        )}
                                                    >
                                                        {pred.confidence}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className='dt-analyser__pair'>
                                        <article className='dt-analyser__prob'>
                                            <p className='dt-analyser__prob-label'>EVEN after {scan.latest}</p>
                                            <p className='dt-analyser__prob-value'>
                                                {(scan.evenProbability * 100).toFixed(0)}%
                                            </p>
                                        </article>
                                        <article className='dt-analyser__prob'>
                                            <p className='dt-analyser__prob-label'>ODD after {scan.latest}</p>
                                            <p className='dt-analyser__prob-value'>
                                                {(scan.oddProbability * 100).toFixed(0)}%
                                            </p>
                                        </article>
                                        <article className='dt-analyser__prob'>
                                            <p className='dt-analyser__prob-label'>OVER 4 after {scan.latest}</p>
                                            <p className='dt-analyser__prob-value'>
                                                {(scan.overProbability * 100).toFixed(0)}%
                                            </p>
                                        </article>
                                        <article className='dt-analyser__prob'>
                                            <p className='dt-analyser__prob-label'>UNDER 5 after {scan.latest}</p>
                                            <p className='dt-analyser__prob-value'>
                                                {(scan.underProbability * 100).toFixed(0)}%
                                            </p>
                                        </article>
                                    </div>
                                </div>
                            </section>

                            <section className='dt-analyser__card'>
                                <h2 className='dt-analyser__heading'>
                                    <Localize i18n_default_text='Streak & Anomaly Alerts' />
                                </h2>
                                <div className='dt-analyser__pair'>
                                    <article
                                        className={classNames('dt-analyser__prob', {
                                            'dt-analyser__prob--warn': scan.even_streak >= 5,
                                        })}
                                    >
                                        <p className='dt-analyser__prob-label'>EVEN Streak</p>
                                        <p className='dt-analyser__prob-value'>{scan.even_streak}</p>
                                    </article>
                                    <article
                                        className={classNames('dt-analyser__prob', {
                                            'dt-analyser__prob--warn': scan.odd_streak >= 5,
                                        })}
                                    >
                                        <p className='dt-analyser__prob-label'>ODD Streak</p>
                                        <p className='dt-analyser__prob-value'>{scan.odd_streak}</p>
                                    </article>
                                    <article
                                        className={classNames('dt-analyser__prob', {
                                            'dt-analyser__prob--warn': scan.over_streak >= 5,
                                        })}
                                    >
                                        <p className='dt-analyser__prob-label'>OVER 4 Streak</p>
                                        <p className='dt-analyser__prob-value'>{scan.over_streak}</p>
                                    </article>
                                    <article
                                        className={classNames('dt-analyser__prob', {
                                            'dt-analyser__prob--warn': scan.under_streak >= 5,
                                        })}
                                    >
                                        <p className='dt-analyser__prob-label'>UNDER 5 Streak</p>
                                        <p className='dt-analyser__prob-value'>{scan.under_streak}</p>
                                    </article>
                                </div>

                                <div className='dt-analyser__stack'>
                                    <p className='dt-analyser__label'>
                                        <Localize i18n_default_text='Active alerts' />
                                    </p>
                                    {anomalyAlerts.length > 0 ? (
                                        <ul className='dt-analyser__alerts'>
                                            {anomalyAlerts.map((alert, idx) => (
                                                <li key={idx} className='dt-analyser__alert'>
                                                    {alert}
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className='dt-analyser__empty'>
                                            <Localize i18n_default_text='None' />
                                        </p>
                                    )}
                                </div>

                                {scan.cold_digits.length > 0 && (
                                    <div className='dt-analyser__stack'>
                                        <p className='dt-analyser__label'>
                                            <Localize i18n_default_text='Cold Digits (not seen in 30 ticks)' />
                                        </p>
                                        <div className='dt-analyser__chips'>
                                            {scan.cold_digits.map(digit => (
                                                <span key={digit} className='dt-analyser__chip'>
                                                    {digit}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </section>
                        </div>

                        <section className='dt-analyser__card'>
                            <h2 className='dt-analyser__heading'>
                                <Localize i18n_default_text='Digit Distribution' />
                            </h2>
                            <div className='dt-analyser__chart'>
                                {scan.counts.map((count, digit) => (
                                    <div key={digit} className='dt-analyser__chart-col'>
                                        <div className='dt-analyser__chart-track'>
                                            <div
                                                className={classNames('dt-analyser__chart-bar', {
                                                    'dt-analyser__chart-bar--hot': digit === scan.hottest,
                                                    'dt-analyser__chart-bar--cold': digit === scan.coldest,
                                                })}
                                                style={{ height: `${Math.max(8, (count / max_count) * 100)}%` }}
                                            />
                                        </div>
                                        <span className='dt-analyser__chart-digit'>{digit}</span>
                                        <span className='dt-analyser__chart-pct'>{pct(count, scan.sample_size)}%</span>
                                    </div>
                                ))}
                            </div>
                            <div className='dt-analyser__legend'>
                                <span>
                                    <Localize i18n_default_text='Hottest: {{digit}}' values={{ digit: scan.hottest }} />
                                </span>
                                <span>
                                    <Localize i18n_default_text='Latest: {{digit}}' values={{ digit: scan.latest }} />
                                </span>
                                <span>
                                    <Localize i18n_default_text='Coldest: {{digit}}' values={{ digit: scan.coldest }} />
                                </span>
                            </div>
                        </section>

                        <section className='dt-analyser__cta'>
                            <div className='dt-analyser__cta-copy'>
                                <h2 className='dt-analyser__heading'>
                                    <Localize i18n_default_text='Inject Strategy to Bot Builder' />
                                </h2>
                                <p className='dt-analyser__callout-meta'>
                                    <Localize i18n_default_text='Generate and load the AI-recommended strategy parameters into Bot Builder' />
                                </p>
                            </div>
                            <Button primary onClick={injectStrategy} disabled={aiSignal.contractType === 'NONE'}>
                                <Localize i18n_default_text='Inject Strategy' />
                            </Button>
                        </section>

                        <div className='dt-analyser__footer'>
                            <Button
                                secondary
                                onClick={() => history.push(`${routes.index}?trade_type=even_odd&symbol=${symbol}`)}
                            >
                                <Localize i18n_default_text='Open this market on Trade' />
                            </Button>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
});

export default AIAnalyser;
