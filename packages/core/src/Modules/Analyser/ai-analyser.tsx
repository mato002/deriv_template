/**
 * AI-Powered Digit Analyser
 * Real-time predictive intelligence with Markov Chain probabilities,
 * streak anomaly detection, and AI confidence scoring
 */

import React from 'react';
import { useHistory } from 'react-router-dom';
import classNames from 'classnames';

import { Button, Text } from '@deriv/components';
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

const AIAnalyser = observer(() => {
    const history = useHistory();
    const [symbol, setSymbol] = React.useState('1HZ100V');
    const [sampleSize, setSampleSize] = React.useState<TSampleSize>(1000);
    const { scan, is_loading, error, connection_status } = useAIDigitScan(symbol, sampleSize);

    const aiSignal = React.useMemo(() => calculateAIConfidence(scan), [scan]);
    const anomalyAlerts = React.useMemo(() => getAnomalyAlerts(scan), [scan]);

    const max_count = Math.max(...scan.counts, 1);

    const injectStrategy = () => {
        if (aiSignal.contractType === 'NONE') return;

        // Generate XML strategy based on AI signal
        const strategyXml = generateStrategyXML(aiSignal, symbol);
        queueWorkspaceXml(strategyXml);
        history.push(routes.bot);
    };

    const generateStrategyXML = (signal: ReturnType<typeof calculateAIConfidence>, marketSymbol: string): string => {
        return `<?xml version="1.0" encoding="UTF-8"?>
<strategy name="AI Generated ${signal.bias.toUpperCase()} Strategy">
    <description>Auto-generated from AI Digit Analyser - ${signal.recommendation}</description>
    <parameters>
        <market_symbol>${marketSymbol}</market_symbol>
        <contract_type>${signal.contractType}</contract_type>
        <duration>1</duration>
        <duration_unit>t</duration_unit>
        <stake>1</stake>
    </parameters>
    <conditions>
        <condition type="markov_probability" threshold="${signal.strength.toFixed(2)}" bias="${signal.bias}"/>
    </conditions>
</strategy>`;
    };

    const getConnectionColor = () => {
        switch (connection_status) {
            case 'connected':
                return 'bg-green-500';
            case 'connecting':
                return 'bg-yellow-500';
            default:
                return 'bg-red-500';
        }
    };

    const getConfidenceColor = () => {
        switch (aiSignal.confidence) {
            case 'high':
                return 'from-green-500 to-green-600';
            case 'medium':
                return 'from-yellow-500 to-yellow-600';
            default:
                return 'from-red-500 to-red-600';
        }
    };

    return (
        <div className='min-h-screen bg-[#0f141c] text-white p-6'>
            <div className='max-w-7xl mx-auto'>
                {/* Header */}
                <div className='flex items-center gap-4 mb-8'>
                    <div className='p-3 bg-[#00e5c0]/10 rounded-lg'>
                        <StandaloneFileChartColumnRegularIcon iconSize='md' fill='#00e5c0' />
                    </div>
                    <div>
                        <h1 className='text-2xl font-bold'>AI Digit Analyser</h1>
                        <p className='text-sm text-gray-400'>
                            Real-time predictive intelligence with Markov Chain probabilities and anomaly detection
                        </p>
                    </div>
                </div>

                {/* Top Bar */}
                <div className='bg-[#151e27] border border-[#24303a] rounded-xl p-4 mb-6 flex flex-wrap items-center gap-4'>
                    <div className='flex items-center gap-2'>
                        <label className='text-xs font-semibold text-gray-400'>Market</label>
                        <select
                            value={symbol}
                            onChange={e => setSymbol(e.target.value)}
                            className='bg-[#0f141c] border border-[#24303a] rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-[#00e5c0]'
                        >
                            {MARKETS.map(market => (
                                <option key={market.symbol} value={market.symbol}>
                                    {market.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className='flex items-center gap-2'>
                        <label className='text-xs font-semibold text-gray-400'>Sample Size</label>
                        <div className='flex gap-2'>
                            {SAMPLE_SIZES.map(size => (
                                <button
                                    key={size}
                                    type='button'
                                    className={classNames(
                                        'px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                                        sampleSize === size
                                            ? 'bg-[#00e5c0] text-black'
                                            : 'bg-[#0f141c] border border-[#24303a] hover:border-[#00e5c0]'
                                    )}
                                    onClick={() => setSampleSize(size)}
                                >
                                    {size >= 1000 ? `${size / 1000}K` : size}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className='flex items-center gap-2 ml-auto'>
                        <div className={classNames('w-3 h-3 rounded-full', getConnectionColor())} />
                        <span className='text-xs text-gray-400 capitalize'>{connection_status}</span>
                    </div>
                </div>

                {error && (
                    <div className='bg-red-500/10 border border-red-500 rounded-lg p-4 mb-6 text-red-400 text-sm'>
                        {error}
                    </div>
                )}

                {is_loading && scan.sample_size === 0 ? (
                    <div className='text-center py-12 text-gray-400'>
                        <Text size='sm'>
                            <Localize i18n_default_text='Loading tick data...' />
                        </Text>
                    </div>
                ) : (
                    <>
                        {/* AI Signal Meter */}
                        <div className='bg-[#151e27] border border-[#24303a] rounded-xl p-6 mb-6'>
                            <div className='flex items-center justify-between mb-4'>
                                <h2 className='text-lg font-bold'>AI Signal Meter</h2>
                                <span
                                    className={classNames(
                                        'px-3 py-1 rounded-full text-xs font-bold uppercase',
                                        aiSignal.confidence === 'high'
                                            ? 'bg-green-500/20 text-green-400'
                                            : aiSignal.confidence === 'medium'
                                              ? 'bg-yellow-500/20 text-yellow-400'
                                              : 'bg-red-500/20 text-red-400'
                                    )}
                                >
                                    {aiSignal.confidence}
                                </span>
                            </div>

                            <div className='mb-4'>
                                <div className='h-4 bg-[#0f141c] rounded-full overflow-hidden'>
                                    <div
                                        className={classNames(
                                            'h-full bg-gradient-to-r transition-all duration-500',
                                            getConfidenceColor()
                                        )}
                                        style={{ width: `${aiSignal.score}%` }}
                                    />
                                </div>
                                <div className='flex justify-between mt-2 text-xs text-gray-400'>
                                    <span>0%</span>
                                    <span className='font-bold text-white'>{aiSignal.score.toFixed(0)}%</span>
                                    <span>100%</span>
                                </div>
                            </div>

                            <div className='bg-[#0f141c] rounded-lg p-4 mb-4'>
                                <p className='text-sm font-semibold text-[#00e5c0]'>{aiSignal.recommendation}</p>
                                {aiSignal.contractType !== 'NONE' && (
                                    <p className='text-xs text-gray-400 mt-1'>
                                        Recommended Contract: {aiSignal.contractType} | Duration: {aiSignal.duration}
                                    </p>
                                )}
                            </div>

                            <div className='grid grid-cols-2 md:grid-cols-4 gap-4'>
                                <div className='bg-[#0f141c] rounded-lg p-3 text-center'>
                                    <p className='text-xs text-gray-400'>EVEN</p>
                                    <p className='text-lg font-bold'>{scan.evenProbability.toFixed(1)}%</p>
                                </div>
                                <div className='bg-[#0f141c] rounded-lg p-3 text-center'>
                                    <p className='text-xs text-gray-400'>ODD</p>
                                    <p className='text-lg font-bold'>{scan.oddProbability.toFixed(1)}%</p>
                                </div>
                                <div className='bg-[#0f141c] rounded-lg p-3 text-center'>
                                    <p className='text-xs text-gray-400'>OVER 4</p>
                                    <p className='text-lg font-bold'>{scan.overProbability.toFixed(1)}%</p>
                                </div>
                                <div className='bg-[#0f141c] rounded-lg p-3 text-center'>
                                    <p className='text-xs text-gray-400'>UNDER 5</p>
                                    <p className='text-lg font-bold'>{scan.underProbability.toFixed(1)}%</p>
                                </div>
                            </div>
                        </div>

                        {/* Middle Section: 2-Column Grid */}
                        <div className='grid md:grid-cols-2 gap-6 mb-6'>
                            {/* Markov Transition Matrix */}
                            <div className='bg-[#151e27] border border-[#24303a] rounded-xl p-6'>
                                <h2 className='text-lg font-bold mb-4'>Markov Transition Probabilities</h2>
                                <p className='text-xs text-gray-400 mb-4'>
                                    P(Next Digit | Current Digit: {scan.latest})
                                </p>

                                <div className='space-y-3'>
                                    <div className='bg-[#0f141c] rounded-lg p-3'>
                                        <div className='flex justify-between items-center mb-2'>
                                            <span className='text-xs text-gray-400'>Top Predictions</span>
                                        </div>
                                        <div className='flex gap-2'>
                                            {scan.topPredictions.map((pred, idx) => (
                                                <div
                                                    key={pred.digit}
                                                    className={classNames(
                                                        'flex-1 text-center p-2 rounded-lg',
                                                        idx === 0
                                                            ? 'bg-[#00e5c0]/20 border border-[#00e5c0]'
                                                            : 'bg-[#24303a]'
                                                    )}
                                                >
                                                    <p className='text-lg font-bold'>{pred.digit}</p>
                                                    <p className='text-xs text-gray-400'>
                                                        {(pred.probability * 100).toFixed(0)}%
                                                    </p>
                                                    <p
                                                        className={classNames(
                                                            'text-xs uppercase',
                                                            pred.confidence === 'high'
                                                                ? 'text-green-400'
                                                                : pred.confidence === 'medium'
                                                                  ? 'text-yellow-400'
                                                                  : 'text-red-400'
                                                        )}
                                                    >
                                                        {pred.confidence}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className='grid grid-cols-2 gap-3'>
                                        <div className='bg-[#0f141c] rounded-lg p-3'>
                                            <p className='text-xs text-gray-400 mb-1'>EVEN after {scan.latest}</p>
                                            <p className='text-lg font-bold'>
                                                {(scan.evenProbability * 100).toFixed(0)}%
                                            </p>
                                        </div>
                                        <div className='bg-[#0f141c] rounded-lg p-3'>
                                            <p className='text-xs text-gray-400 mb-1'>ODD after {scan.latest}</p>
                                            <p className='text-lg font-bold'>
                                                {(scan.oddProbability * 100).toFixed(0)}%
                                            </p>
                                        </div>
                                        <div className='bg-[#0f141c] rounded-lg p-3'>
                                            <p className='text-xs text-gray-400 mb-1'>OVER 4 after {scan.latest}</p>
                                            <p className='text-lg font-bold'>
                                                {(scan.overProbability * 100).toFixed(0)}%
                                            </p>
                                        </div>
                                        <div className='bg-[#0f141c] rounded-lg p-3'>
                                            <p className='text-xs text-gray-400 mb-1'>UNDER 5 after {scan.latest}</p>
                                            <p className='text-lg font-bold'>
                                                {(scan.underProbability * 100).toFixed(0)}%
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Streak & Anomaly Alerts */}
                            <div className='bg-[#151e27] border border-[#24303a] rounded-xl p-6'>
                                <h2 className='text-lg font-bold mb-4'>Streak & Anomaly Alerts</h2>

                                <div className='space-y-3'>
                                    <div className='grid grid-cols-2 gap-3'>
                                        <div
                                            className={classNames(
                                                'bg-[#0f141c] rounded-lg p-3',
                                                scan.even_streak >= 5 ? 'border border-yellow-500' : ''
                                            )}
                                        >
                                            <p className='text-xs text-gray-400'>EVEN Streak</p>
                                            <p className='text-lg font-bold'>{scan.even_streak}</p>
                                        </div>
                                        <div
                                            className={classNames(
                                                'bg-[#0f141c] rounded-lg p-3',
                                                scan.odd_streak >= 5 ? 'border border-yellow-500' : ''
                                            )}
                                        >
                                            <p className='text-xs text-gray-400'>ODD Streak</p>
                                            <p className='text-lg font-bold'>{scan.odd_streak}</p>
                                        </div>
                                        <div
                                            className={classNames(
                                                'bg-[#0f141c] rounded-lg p-3',
                                                scan.over_streak >= 5 ? 'border border-yellow-500' : ''
                                            )}
                                        >
                                            <p className='text-xs text-gray-400'>OVER 4 Streak</p>
                                            <p className='text-lg font-bold'>{scan.over_streak}</p>
                                        </div>
                                        <div
                                            className={classNames(
                                                'bg-[#0f141c] rounded-lg p-3',
                                                scan.under_streak >= 5 ? 'border border-yellow-500' : ''
                                            )}
                                        >
                                            <p className='text-xs text-gray-400'>UNDER 5 Streak</p>
                                            <p className='text-lg font-bold'>{scan.under_streak}</p>
                                        </div>
                                    </div>

                                    {anomalyAlerts.length > 0 && (
                                        <div className='bg-[#0f141c] rounded-lg p-3'>
                                            <p className='text-xs text-gray-400 mb-2'>Active Alerts</p>
                                            <div className='space-y-2'>
                                                {anomalyAlerts.map((alert, idx) => (
                                                    <div
                                                        key={idx}
                                                        className='text-xs text-yellow-400 flex items-start gap-2'
                                                    >
                                                        <span className='text-yellow-500'>⚠</span>
                                                        <span>{alert}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {scan.cold_digits.length > 0 && (
                                        <div className='bg-[#0f141c] rounded-lg p-3'>
                                            <p className='text-xs text-gray-400 mb-2'>
                                                Cold Digits (not seen in 30 ticks)
                                            </p>
                                            <div className='flex gap-2 flex-wrap'>
                                                {scan.cold_digits.map(digit => (
                                                    <span
                                                        key={digit}
                                                        className='px-2 py-1 bg-blue-500/20 text-blue-400 rounded text-xs font-bold'
                                                    >
                                                        {digit}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Digit Distribution Chart */}
                        <div className='bg-[#151e27] border border-[#24303a] rounded-xl p-6 mb-6'>
                            <h2 className='text-lg font-bold mb-4'>Digit Distribution</h2>
                            <div className='flex items-end gap-2 h-32 mb-4'>
                                {scan.counts.map((count, digit) => (
                                    <div key={digit} className='flex-1 flex flex-col items-center gap-1'>
                                        <div
                                            className={classNames(
                                                'w-full rounded-t transition-all duration-300',
                                                digit === scan.hottest
                                                    ? 'bg-[#00e5c0]'
                                                    : digit === scan.coldest
                                                      ? 'bg-blue-500'
                                                      : 'bg-[#24303a]'
                                            )}
                                            style={{ height: `${Math.max(8, (count / max_count) * 100)}%` }}
                                        />
                                        <span className='text-xs font-bold'>{digit}</span>
                                        <span className='text-xs text-gray-400'>{pct(count, scan.sample_size)}%</span>
                                    </div>
                                ))}
                            </div>
                            <div className='flex justify-between text-xs text-gray-400'>
                                <span>Hottest: {scan.hottest}</span>
                                <span>Latest: {scan.latest}</span>
                                <span>Coldest: {scan.coldest}</span>
                            </div>
                        </div>

                        {/* Inject Strategy CTA */}
                        <div className='bg-gradient-to-r from-[#00e5c0]/10 to-[#00e5c0]/5 border border-[#00e5c0]/30 rounded-xl p-6 flex items-center justify-between'>
                            <div>
                                <h3 className='text-lg font-bold text-[#00e5c0] mb-1'>
                                    Inject Strategy to Bot Builder
                                </h3>
                                <p className='text-sm text-gray-400'>
                                    Generate and load the AI-recommended strategy parameters into Bot Builder
                                </p>
                            </div>
                            <Button
                                primary
                                onClick={injectStrategy}
                                disabled={aiSignal.contractType === 'NONE'}
                                className='ml-4'
                            >
                                <Localize i18n_default_text='Inject Strategy' />
                            </Button>
                        </div>

                        <div className='mt-6 text-center'>
                            <Button
                                secondary
                                onClick={() => history.push(`${routes.index}?trade_type=even_odd&symbol=${symbol}`)}
                            >
                                <Localize i18n_default_text='Open this market on Trade' />
                            </Button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
});

export default AIAnalyser;
