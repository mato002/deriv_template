import React from 'react';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';

import { useLocalStorageData } from '@deriv/api';
import { Loading } from '@deriv/components';
import { getSymbolDisplayName } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { Loader } from '@deriv-com/ui';

import AccumulatorStats from 'AppV2/Components/AccumulatorStats';
import ClosedMarketMessage from 'AppV2/Components/ClosedMarketMessage';
import TradePanelTypeSelector from 'AppV2/Components/ChartTradeTypeSelector';
import OnboardingGuide, {
    OnboardingGuideDesktop,
    OnboardingGuideDesktopReturning,
} from 'AppV2/Components/OnboardingGuide/GuideForPages';
import PurchaseButton from 'AppV2/Components/PurchaseButton';
import TradeErrorSnackbar from 'AppV2/Components/TradeErrorSnackbar';
import { TradeParameters } from 'AppV2/Components/TradeParameters';
import Digit from 'AppV2/Components/TradeParameters/LastDigitPrediction/digit';
import LastDigitPointer from 'AppV2/Components/TradeParameters/LastDigitPrediction/last-digit-pointer';
import TradeParamsFooter from 'AppV2/Components/TradeParamsFooter';
import { isDigitTradeType } from 'AppV2/Utils/digits';
import useContractsFor from 'AppV2/Hooks/useContractsFor';
import useDefaultSymbol from 'AppV2/Hooks/useDefaultSymbol';
import useTabletLandscape from 'AppV2/Hooks/useTabletLandscape';
import { getDisplayedContractTypes } from 'AppV2/Utils/trade-types-utils';
import { useTraderStore } from 'Stores/useTraderStores';

import { TradeChart } from '../Chart';

const ChartDigitPrediction = observer(() => {
    const { contract_type, digit_stats, last_digit, tick_data } = useTraderStore();
    const container_ref = React.useRef<HTMLDivElement>(null);
    const digit_refs = React.useRef<(HTMLDivElement | null)[]>([]);
    const [pointer_position, setPointerPosition] = React.useState<{ left: number; top: number } | null>(null);
    const quote = tick_data?.quote;
    const pip_size = tick_data?.pip_size;
    const latest_digit = quote == null || pip_size == null ? null : Number(quote.toFixed(Number(pip_size)).slice(-1));
    const is_digit_contract = isDigitTradeType(contract_type);
    const max_stat = digit_stats.length ? Math.max(...digit_stats) : null;
    const min_stat = digit_stats.length ? Math.min(...digit_stats) : null;

    React.useLayoutEffect(() => {
        const container = container_ref.current;
        const digit = latest_digit == null ? null : digit_refs.current[latest_digit];
        if (!container || !digit) {
            setPointerPosition(null);
            return;
        }
        const digit_rect = digit.getBoundingClientRect();
        const container_rect = container.getBoundingClientRect();
        setPointerPosition({
            left: digit_rect.left - container_rect.left + digit_rect.width / 2,
            top: digit_rect.bottom - container_rect.top + 2,
        });
    }, [digit_stats, last_digit, latest_digit]);

    React.useEffect(() => {
        const update = () => {
            const container = container_ref.current;
            const digit = latest_digit == null ? null : digit_refs.current[latest_digit];
            if (!container || !digit) return;
            const digit_rect = digit.getBoundingClientRect();
            const container_rect = container.getBoundingClientRect();
            setPointerPosition({ left: digit_rect.left - container_rect.left + digit_rect.width / 2, top: digit_rect.bottom - container_rect.top + 2 });
        };
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, [latest_digit]);

    if (!is_digit_contract) return null;
    return (
        <section className='trade__digit-stats' aria-label='Last digit prediction statistics'>
            <div className='trade__digit-stats-heading'>Last digit prediction</div>
            <div className='last-digit-prediction__selector trade__digit-stats-selector' ref={container_ref}>
                <div className='last-digit-prediction__selector-row trade__digit-stats-row'>
                    {Array.from({ length: 10 }, (_, digit) => (
                        <Digit
                            key={digit}
                            ref={element => { digit_refs.current[digit] = element; }}
                            digit={digit}
                            digit_stats={digit_stats}
                            is_active={Number(last_digit) === digit}
                            is_disabled
                            is_latest={latest_digit === digit}
                            is_max={max_stat !== null && digit_stats[digit] === max_stat}
                            is_min={min_stat !== null && digit_stats[digit] === min_stat}
                            is_selected={Number(last_digit) === digit}
                        />
                    ))}
                </div>
                <LastDigitPointer position={pointer_position} />
            </div>
        </section>
    );
});

const TradeDesktop = observer(() => {
    const chart_ref = React.useRef<HTMLDivElement>(null);
    const has_initialized_positions_flyout = React.useRef(false);
    const {
        client,
        common: { current_language, network_status },
        ui: { active_sidebar_flyout, setSidebarFlyout },
    } = useStore();
    const { is_logged_in } = client;
    const {
        active_symbols,
        contract_type,
        is_accumulator,
        is_multiplier,
        is_chart_loading,
        is_market_closed,
        onMount,
        onUnmount,
        proposal_info,
        should_show_active_symbols_loading,
        trade_types: trade_types_store,
        trade_type_tab,
    } = useTraderStore();
    const { trade_types } = useContractsFor();
    useDefaultSymbol();
    const { should_show_portrait_loader } = useTabletLandscape({
        is_chart_loading,
        should_show_active_symbols_loading,
    });
    const [guide_dtrader_v2] = useLocalStorageData<Record<string, boolean>>('guide_dtrader_v2', {
        trade_types_selection: false,
        trade_page: false,
        positions_page: false,
    });

    const contract_types = getDisplayedContractTypes(trade_types_store, contract_type, trade_type_tab);
    const is_all_types_with_errors = contract_types.every(item => proposal_info?.[item]?.has_error);
    const is_any_type_with_errors = contract_types.some(item => proposal_info?.[item]?.has_error);
    const is_high_low = /^high_low$/.test(contract_type.toLowerCase());

    const should_show_snackbar =
        contract_types.length === 1 ||
        is_multiplier ||
        is_all_types_with_errors ||
        (is_high_low && is_any_type_with_errors);

    const symbols = React.useMemo(
        () =>
            active_symbols.map(({ underlying_symbol: underlying }) => ({
                text: getSymbolDisplayName(underlying || ''),
                value: underlying || '',
            })),
        [active_symbols]
    );

    React.useEffect(() => {
        onMount();
        return onUnmount;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [current_language, network_status.class]);

    React.useEffect(() => {
        if (has_initialized_positions_flyout.current) return;
        has_initialized_positions_flyout.current = true;
        if (active_sidebar_flyout === null) setSidebarFlyout('positions');
    }, [active_sidebar_flyout, setSidebarFlyout]);

    return (
        <>
            {should_show_portrait_loader && <Loader isFullScreen />}
            {symbols.length && trade_types.length ? (
                <div
                    className={clsx('trade', {
                        trade__logout: !is_logged_in,
                        'trade--flyout-open': active_sidebar_flyout !== null,
                    })}
                >
                    <div className='trade__grid'>
                        <div className='trade__chart-tooltip'>
                            <section
                                className={clsx('trade__chart', {
                                    'trade__chart--with-borderRadius': !is_accumulator,
                                })}
                                style={{
                                    height: '100%',
                                }}
                                ref={chart_ref}
                            >
                                <TradeChart />
                            </section>
                            <ChartDigitPrediction />
                            {is_accumulator && <AccumulatorStats />}
                        </div>
                        <div className='trade-params'>
                            <TradePanelTypeSelector />
                            <TradeParameters />
                            <ClosedMarketMessage />
                            {!is_market_closed && <PurchaseButton />}
                            <TradeParamsFooter />
                        </div>
                    </div>
                    {!guide_dtrader_v2?.trade_page && is_logged_in && <OnboardingGuide type='trade_page' />}
                    {is_logged_in && <OnboardingGuideDesktop type='trade_page' />}
                    {is_logged_in && <OnboardingGuideDesktopReturning type='trade_page' />}
                </div>
            ) : (
                <div className='trade__loading' role='status' aria-label='Loading DTrader'>
                    <div className='trade__loading-mark'>DT</div>
                    <strong>DTRADER</strong>
                    <span className='trade__loading-dots' aria-hidden='true'><i /><i /><i /></span>
                </div>
            )}
            <TradeErrorSnackbar
                error_fields={['stop_loss', 'take_profit', 'date_start', 'stake', 'amount']}
                should_show_snackbar={should_show_snackbar}
            />
        </>
    );
});

export default TradeDesktop;
