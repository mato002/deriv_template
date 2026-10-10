export const routes = {
    // Essential routes
    index: '/',
    callback_page: '/callback',
    error404: '/404',
    endpoint: '/endpoint',

    // Trading routes
    menu: '/menu',
    dashboard: '/dashboard',
    bot: '/bot',
    analyser: '/analyser',
    scanner: '/scanner',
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
    routes.bot,
    routes.analyser,
    routes.scanner,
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
