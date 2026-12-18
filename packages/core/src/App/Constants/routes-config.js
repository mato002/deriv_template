import React from 'react';

import { LegacyPositionIcon, LegacyProfitTableIcon, LegacyReportsIcon, LegacyStatementIcon } from '@deriv/quill-icons';
import { getBrandName, routes } from '@deriv/shared';
import { localize } from '@deriv-com/translations';

import Endpoint from 'Modules/Endpoint';

// Error Routes
const Page404 = React.lazy(() => import(/* webpackChunkName: "404" */ 'Modules/Page404'));

const MenuPage = React.lazy(() => import(/* webpackChunkName: "menu" */ 'Modules/Menu'));

const Dashboard = React.lazy(() => import(/* webpackChunkName: "dashboard" */ 'Modules/Dashboard'));

const FreeBots = React.lazy(() => import(/* webpackChunkName: "free-bots" */ 'Modules/FreeBots'));

const CopyTrading = React.lazy(() => import(/* webpackChunkName: "copy-trading" */ 'Modules/CopyTrading'));

const Analyser = React.lazy(() => import(/* webpackChunkName: "analyser" */ 'Modules/Analyser'));

const SignalScanner = React.lazy(() => import(/* webpackChunkName: "scanner" */ 'Modules/Scanner'));
const AutoStrategy = React.lazy(() => import(/* webpackChunkName: "auto-strategy" */ 'Modules/AutoStrategy'));
const ManualDigitTrader = React.lazy(
    () => import(/* webpackChunkName: "manual-digit-trader" */ 'Modules/ManualDigitTrader')
);

const Matches = React.lazy(() => import(/* webpackChunkName: "matches" */ 'Modules/Matches'));

const BulkTrader = React.lazy(() => import(/* webpackChunkName: "bulk-trader" */ 'Modules/BulkTrader'));

const Speedbot = React.lazy(() => import(/* webpackChunkName: "speedbot" */ 'Modules/Speedbot'));

const QuickBot = React.lazy(() => import(/* webpackChunkName: "quickbot" */ 'Modules/QuickBot'));

const DoubleDouble = React.lazy(() => import(/* webpackChunkName: "double-double" */ 'Modules/DoubleDouble'));

const RiskCalculator = React.lazy(() => import(/* webpackChunkName: "risk-calculator" */ 'Modules/RiskCalculator'));

const HedgingTool = React.lazy(() => import(/* webpackChunkName: "hedging-tool" */ 'Modules/HedgingTool'));

const Trader = React.lazy(() => import(/* webpackChunkName: "trader" */ '@deriv/trader'));

const Charts = Trader;

const Reports = React.lazy(() => import(/* webpackChunkName: "reports" */ '@deriv/reports'));

const Bot = React.lazy(() => import(/* webpackChunkName: "bot" */ 'Modules/Bot'));

const Admin = React.lazy(() => import(/* webpackChunkName: "admin" */ 'Modules/Admin'));
const AdminDashboard = React.lazy(
    () => import(/* webpackChunkName: "admin-dashboard" */ 'Modules/Admin/Pages/AdminDashboard')
);
const TradeAnalysis = React.lazy(
    () => import(/* webpackChunkName: "admin-trade-analysis" */ 'Modules/Admin/Pages/TradeAnalysis')
);
const StrategyBuilder = React.lazy(
    () => import(/* webpackChunkName: "strategy-builder" */ 'Modules/Admin/Pages/StrategyBuilder')
);
const AutoTraderMonitor = React.lazy(
    () => import(/* webpackChunkName: "auto-trader-monitor" */ 'Modules/Admin/Pages/AutoTraderMonitor')
);
const ExecutionLogs = React.lazy(
    () => import(/* webpackChunkName: "execution-logs" */ 'Modules/Admin/Pages/ExecutionLogs')
);
const ApiSettings = React.lazy(() => import(/* webpackChunkName: "api-settings" */ 'Modules/Admin/Pages/ApiSettings'));

const getModules = () => {
    const modules = [
        {
            path: routes.reports,
            component: Reports,
            getTitle: () => localize('Reports'),
            getDescription: () => `Review open positions, trade history, and account statements on ${getBrandName()}.`,
            icon_component: <LegacyReportsIcon />,
            protected: true,
            indexable: false,
            routes: [
                {
                    path: routes.positions,
                    component: Reports,
                    getTitle: () => localize('Open positions'),
                    icon_component: <LegacyPositionIcon />,
                    default: true,
                    protected: true,
                },
                {
                    path: routes.profit,
                    component: Reports,
                    getTitle: () => localize('Trade table'),
                    icon_component: <LegacyProfitTableIcon />,
                    protected: true,
                },
                {
                    path: routes.statement,
                    component: Reports,
                    getTitle: () => localize('Statement'),
                    icon_component: <LegacyStatementIcon />,
                    protected: true,
                },
            ],
        },
        {
            path: routes.menu,
            component: MenuPage,
            getTitle: () => localize('Menu'),
            getDescription: () =>
                `Navigate ${getBrandName()} tools, including trading, bot builder, analyser, and reports.`,
            protected: false,
        },
        {
            path: routes.dashboard,
            component: Dashboard,
            getTitle: () => localize('Trading Hub'),
            getDescription: () =>
                `Open ${getBrandName()} to load bots, build strategies, scan last digits, or trade manually.`,
            protected: false,
        },
        {
            path: routes.free_bots,
            component: FreeBots,
            getTitle: () => localize('Free Bots'),
            getDescription: () => localize('Browse free starter bots and load a strategy into Bot Builder.'),
            protected: false,
        },
        {
            path: routes.copy_trading,
            component: CopyTrading,
            getTitle: () => localize('Copy Trading'),
            getDescription: () =>
                localize('Choose a strategy template and copy it into your own Bot Builder workspace.'),
            protected: false,
        },
        {
            path: routes.bot,
            component: Bot,
            getTitle: () => localize('Bot Builder'),
            getDescription: () => localize('Build and run strategies with this platform’s Bot Builder.'),
            protected: false,
        },
        {
            path: routes.scanner,
            component: SignalScanner,
            getTitle: () => localize('Signal Scanner'),
            getDescription: () =>
                `Scan the latest Volatility tick and compare Matches, Even/Odd, or Over/Under on ${getBrandName()}.`,
            protected: false,
        },
        {
            path: routes.auto_strategy,
            component: AutoStrategy,
            getTitle: () => localize('Auto Strategy'),
            getDescription: () => localize('Configure a digit strategy and scan live volatility markets.'),
            protected: false,
        },
        {
            path: routes.manual_digit_trader,
            component: ManualDigitTrader,
            getTitle: () => localize('Manual Digit Trader'),
            getDescription: () => localize('Review live digit probabilities and place manual digit trades.'),
            protected: false,
        },
        {
            path: routes.analyser,
            component: Analyser,
            getTitle: () => localize('Digit Analyser'),
            getDescription: () =>
                `Scan last digits on Volatility markets and add matching strategies on ${getBrandName()}.`,
            protected: false,
        },
        {
            path: routes.matches,
            component: Matches,
            getTitle: () => localize('Matches'),
            getDescription: () => localize('Track the frequency of each last digit on a live market.'),
            protected: false,
        },
        {
            path: routes.bulk_trader,
            component: BulkTrader,
            getTitle: () => localize('Bulk Trader'),
            getDescription: () =>
                localize('Run an Over/Under strategy across a selected number of trades and review session results.'),
            protected: false,
        },
        {
            path: routes.speedbot,
            component: Speedbot,
            getTitle: () => localize('Speedbot'),
            getDescription: () => localize('Configure and run a digit trading strategy with session controls.'),
            protected: false,
        },
        {
            path: routes.quickbot,
            component: QuickBot,
            getTitle: () => localize('QuickBot'),
            getDescription: () => localize('Configure and run a QuickBot trading strategy.'),
            protected: false,
        },
        {
            path: routes.double_double,
            component: DoubleDouble,
            getTitle: () => localize('Double Double'),
            getDescription: () =>
                localize('Run two complementary strategies with shared session limits and trade history.'),
            protected: false,
        },
        {
            path: routes.risk_calculator,
            component: RiskCalculator,
            getTitle: () => localize('Risk Management'),
            getDescription: () =>
                localize('Plan your trades, size your stake, and understand your potential exposure.'),
            protected: false,
        },
        {
            path: routes.hedging_tool,
            component: HedgingTool,
            getTitle: () => localize('Hedging Tool'),
            getDescription: () => localize('Quote and manage paired Deriv contracts from one workspace.'),
            protected: false,
        },
        {
            path: routes.charts,
            component: Charts,
            getTitle: () => localize('Charts'),
            getDescription: () => localize('Explore live Deriv charts and TradingView charts.'),
            protected: false,
        },
        {
            path: routes.trader_positions,
            component: Trader,
            getTitle: () => localize('Positions'),
            protected: true,
            indexable: false,
        },
        {
            path: routes.contract,
            component: Trader,
            getTitle: () => localize('Contract Details'),
            protected: true,
            indexable: false,
        },
        {
            path: routes.index,
            component: Trader,
            getTitle: () => localize('Online Trading'),
            getDescription: () =>
                `Trade forex, synthetic indices, and digital options from live charts on ${getBrandName()}.`,
            protected: false,
            exact: true,
        },
        {
            path: routes.admin,
            component: Admin,
            getTitle: () => localize('Trading Operator Console'),
            getDescription: () => localize('Analyze markets, prepare trading strategies, and monitor execution.'),
            protected: true,
            routes: [
                {
                    path: routes.admin,
                    component: AdminDashboard,
                    getTitle: () => localize('Dashboard'),
                    icon_component: <LegacyReportsIcon />,
                    default: true,
                    protected: true,
                },
                {
                    path: routes.admin_analysis,
                    component: TradeAnalysis,
                    getTitle: () => localize('Trade Analysis'),
                    icon_component: <LegacyReportsIcon />,
                    protected: true,
                },
                {
                    path: routes.admin_strategies,
                    component: StrategyBuilder,
                    getTitle: () => localize('Strategy Builder'),
                    icon_component: <LegacyReportsIcon />,
                    protected: true,
                },
                {
                    path: routes.admin_auto_trader,
                    component: AutoTraderMonitor,
                    getTitle: () => localize('Auto-Trader Monitor'),
                    icon_component: <LegacyReportsIcon />,
                    protected: true,
                },
                {
                    path: routes.admin_logs,
                    component: ExecutionLogs,
                    getTitle: () => localize('Execution Logs'),
                    icon_component: <LegacyReportsIcon />,
                    protected: true,
                },
                {
                    path: routes.admin_settings,
                    component: ApiSettings,
                    getTitle: () => localize('API Settings'),
                    icon_component: <LegacyReportsIcon />,
                    protected: true,
                },
            ],
        },
    ];

    return modules;
};

// Order matters
// TODO: search tag: test-route-parent-info -> Enable test for getting route parent info when there are nested routes
const initRoutesConfig = () => [
    { path: routes.endpoint, component: Endpoint, getTitle: () => 'Endpoint', indexable: false }, // internal use only
    ...getModules(),
];

let routesConfig;

// For default page route if page/path is not found, must be kept at the end of routes_config array
const route_default = { component: Page404, getTitle: () => localize('Error 404'), indexable: false };

const getRoutesConfig = () => {
    if (!routesConfig) {
        routesConfig = initRoutesConfig();
        routesConfig.push(route_default);
    }
    return routesConfig;
};

export default getRoutesConfig;
