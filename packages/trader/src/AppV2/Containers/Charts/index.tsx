import React from 'react';
import { useStore } from '@deriv/stores';

import TradeChart from 'AppV2/Containers/Chart/trade-chart';

import './charts.scss';

type TChartTab = 'charts' | 'tradingview';

const TradingViewChart = () => {
    const container_ref = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const container = container_ref.current;
        if (!container) return;

        container.replaceChildren();
        const widget = document.createElement('div');
        widget.className = 'tradingview-widget-container__widget';
        const attribution = document.createElement('div');
        attribution.className = 'tradingview-widget-copyright';
        const link = document.createElement('a');
        link.href = 'https://www.tradingview.com/';
        link.target = '_blank';
        link.rel = 'noopener nofollow';
        link.textContent = 'Track all markets on TradingView';
        attribution.append(link);

        const script = document.createElement('script');
        script.type = 'text/javascript';
        script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
        script.async = true;
        script.textContent = JSON.stringify({
            autosize: true,
            symbol: 'DERIV:VOLATILITY_25_INDEX',
            interval: 'D',
            timezone: 'Etc/UTC',
            theme: 'light',
            style: '1',
            locale: 'en',
            allow_symbol_change: true,
            calendar: false,
            support_host: 'https://www.tradingview.com',
        });
        container.append(widget, attribution, script);

        return () => container.replaceChildren();
    }, []);

    return <div className='charts-page__tradingview tradingview-widget-container' ref={container_ref} />;
};

const ChartsPage = () => {
    const { ui } = useStore();
    const [active_tab, setActiveTab] = React.useState<TChartTab>('charts');

    React.useEffect(() => {
        const class_name = 'app-contents--charts-page';
        document.getElementById('app_contents')?.classList.add(class_name);
        return () => document.getElementById('app_contents')?.classList.remove(class_name);
    }, []);

    return (
        <main className={`charts-page${ui.is_dark_mode_on ? ' charts-page--dark' : ''}`}>
            <div className='charts-page__tabs' role='tablist' aria-label='Chart provider'>
                <button
                    type='button'
                    role='tab'
                    aria-selected={active_tab === 'charts'}
                    className={active_tab === 'charts' ? 'is-active' : ''}
                    onClick={() => setActiveTab('charts')}
                >
                    Charts
                </button>
                <button
                    type='button'
                    role='tab'
                    aria-selected={active_tab === 'tradingview'}
                    className={active_tab === 'tradingview' ? 'is-active' : ''}
                    onClick={() => setActiveTab('tradingview')}
                >
                    TradingView
                </button>
            </div>
            <section className='charts-page__content' role='tabpanel' aria-label={active_tab === 'charts' ? 'Deriv Charts' : 'TradingView chart'}>
                {active_tab === 'charts' ? <TradeChart /> : <TradingViewChart />}
            </section>
        </main>
    );
};

export default ChartsPage;
