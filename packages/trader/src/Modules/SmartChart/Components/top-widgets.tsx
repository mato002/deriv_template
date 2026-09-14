import React from 'react';
import ReactDOM from 'react-dom';

import ChartTradeTypeSelector from 'AppV2/Components/ChartTradeTypeSelector';
import { ChartTitle } from 'Modules/SmartChart';
import { useTraderStore } from 'Stores/useTraderStores';

import RecentTradeInfo from './recent-trade-info';

import 'AppV2/Components/ChartTradeTypeSelector/chart-trade-type-selector.scss';

type TTopWidgets = {
    InfoBox?: React.ReactNode;
    is_digits_widget_active?: boolean;
    is_mobile?: boolean;
    is_title_enabled?: boolean;
    onSymbolChange?: ReturnType<typeof useTraderStore>['onChange'];
    open?: boolean;
    open_market?: {
        category?: string;
        subcategory?: string;
    } | null;
    theme?: string;
    y_axis_width?: number;
};

const TopWidgets = ({
    InfoBox,
    is_mobile,
    is_title_enabled = true,
    onSymbolChange,
    theme,
    open_market,
    open,
    is_digits_widget_active,
}: TTopWidgets) => {
    const ChartTitleLocal = (
        <ChartTitle
            open_market={open_market}
            open={open}
            enabled={is_title_enabled}
            onChange={onSymbolChange}
            searchInputClassName='data-hj-whitelist'
            isNestedList={is_mobile}
            portalNodeId={is_mobile ? 'derivatives_trader' : undefined}
        />
    );

    const chart_controls = (
        <div className='chart-trade-controls'>
            {ChartTitleLocal}
            {!is_mobile && <ChartTradeTypeSelector />}
        </div>
    );

    const portal = ReactDOM.createPortal(
        <div className={`smartcharts-${theme}`}>
            <div className='top-widgets-portal'>
                {ChartTitleLocal}
                {!is_digits_widget_active && <RecentTradeInfo />}
            </div>
        </div>,
        document.getElementById('app_contents') as Element | DocumentFragment
    );

    return (
        <React.Fragment>
            {/* Hidden as we disable longcode temporarily */}
            {/* TODO: enable or delete when decision is made */}
            {/* {InfoBox} */}
            {is_mobile ? portal : chart_controls}
        </React.Fragment>
    );
};

export default TopWidgets;
