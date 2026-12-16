export const routes = {
    // Essential routes
    index: '/',
    callback_page: '/callback',
    error404: '/404',
    endpoint: '/endpoint',

    // Trading routes
    menu: '/menu',
    dashboard: '/dashboard',
    free_bots: '/free-bots',
    copy_trading: '/copy-trading',
    bot: '/bot',
    analyser: '/analyser',
    scanner: '/scanner',
    matches: '/matches',
    bulk_trader: '/bulk-trader',
    risk_calculator: '/risk_calculator',
    hedging_tool: '/hedging-tool',
    charts: '/charts',
    trader_positions: '/positions',
    contract: '/contract/:contract_id',

    // Reports routes
    reports: '/reports',
    positions: '/reports/positions',
    profit: '/reports/profit',
    statement: '/reports/statement',

    // Admin routes
    admin: '/admin',
    admin_analysis: '/admin/analysis',
    admin_strategies: '/admin/strategies',
    admin_auto_trader: '/admin/auto-trader',
    admin_logs: '/admin/logs',
    admin_settings: '/admin/settings',
};

export const DISABLE_LANDSCAPE_BLOCKER_ROUTES = [
    routes.index,
    routes.dashboard,
    routes.free_bots,
    routes.copy_trading,
    routes.bot,
    routes.analyser,
    routes.scanner,
    routes.matches,
    routes.bulk_trader,
    routes.risk_calculator,
    routes.hedging_tool,
    routes.charts,
    routes.trader_positions,
    routes.reports,
    routes.admin,
    routes.endpoint,
    /** because contract route has dynamic id */
    '/contract',
];

export const isDisabledLandscapeBlockerRoute = (path: string) => {
    // Root path is now the trade page
    if (path === '/') return true;
    return DISABLE_LANDSCAPE_BLOCKER_ROUTES.some(route => path.startsWith(route));
};
