import React from 'react';
import { useLocation, withRouter } from 'react-router';
import classNames from 'classnames';
import PropTypes from 'prop-types';

import { ThemedScrollbars } from '@deriv/components';
import { redirectToLogin, routes } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { useDevice } from '@deriv-com/ui';

import CookieBanner from '../../Components/Elements/CookieBanner/cookie-banner.jsx';
import PlatformNavHeader from '../../Components/Layout/platform-nav-header';
import AppStatusBar from '../../Components/Layout/app-status-bar';
import MobileQuickRunBar from '../../Components/Layout/mobile-quick-runbar';
import BotActivityPanel from '../../Components/Layout/bot-activity-panel';
import RiskDisclaimer from '../../Components/Layout/risk-disclaimer';
import AccountLoginGate from '../../Components/Layout/account-login-gate';
import '../../Components/Layout/bot-activity-panel.scss';
import '../../Components/Layout/bot-activity-executions.scss';

const PersistentBotRuntime = React.lazy(() =>
    import(/* webpackChunkName: "bot" */ 'Modules/Bot').then(module => ({ default: module.BotRuntime }))
);

const AppContents = observer(({ children }) => {
    const [show_cookie_banner, setShowCookieBanner] = React.useState(false);
    const { client, common, ui } = useStore();
    const { isDesktop, isMobile } = useDevice();
    const location = useLocation();
    const has_access_denied_error = location.search.includes('access_denied');
    const is_dashboard = location.pathname === routes.dashboard;
    const is_bot_builder = location.pathname.startsWith(routes.bot);
    const is_dtrader =
        location.pathname === routes.index ||
        location.pathname.startsWith(routes.trader_positions) ||
        location.pathname.startsWith('/contract');
    const is_charts = location.pathname === routes.charts;
    const is_mobile_bot_builder = isMobile && is_bot_builder;
    const show_platform_header = !location.pathname.startsWith('/endpoint');
    const show_shared_bot_activity =
        show_platform_header &&
        !is_dashboard &&
        !is_charts &&
        !is_dtrader &&
        !is_bot_builder &&
        !location.pathname.startsWith(routes.manual_digit_trader);
    const is_mobile_scrollable_page =
        isMobile &&
        [
            routes.dashboard,
            routes.free_bots,
            routes.copy_trading,
            routes.analyser,
            routes.scanner,
            routes.auto_strategy,
            routes.manual_digit_trader,
            routes.matches,
            routes.bulk_trader,
            routes.speedbot,
            routes.quickbot,
            routes.double_double,
            routes.risk_calculator,
            routes.hedging_tool,
            routes.reports,
            routes.menu,
            routes.trader_positions,
        ].some(route => location.pathname.startsWith(route));

    const { is_logged_in, is_logging_in, should_redirect_user_to_login, setShouldRedirectToLogin } = client;
    const requires_account = [
        routes.free_bots,
        routes.copy_trading,
        routes.analyser,
        routes.scanner,
        routes.matches,
        routes.bulk_trader,
        routes.speedbot,
        routes.quickbot,
        routes.double_double,
        routes.risk_calculator,
        routes.hedging_tool,
        routes.reports,
    ].some(route => location.pathname === route || location.pathname.startsWith(`${route}/`));
    const page_content =
        !is_logged_in && requires_account ? (
            <AccountLoginGate onLogin={() => redirectToLogin(common.current_language)} />
        ) : (
            children
        );
    const {
        is_app_disabled,
        active_sidebar_flyout,
        is_route_modal_on,
        notifyAppInstall,
        setAppContentsScrollRef,
        is_dark_mode_on: is_dark_mode,
    } = ui;

    const scroll_ref = React.useRef(null);
    const child_ref = React.useRef(null);

    React.useEffect(() => {
        const run = async () => {
            if (should_redirect_user_to_login && client.is_client_store_initialized) {
                const hasAccountId = !!localStorage.getItem('account_id');

                if (hasAccountId) {
                    setShouldRedirectToLogin(false);
                } else {
                    setShouldRedirectToLogin(false);
                    await redirectToLogin(common.current_language);
                }
            }
        };
        run();
    }, [should_redirect_user_to_login, is_logged_in, setShouldRedirectToLogin, client.is_client_store_initialized]);

    React.useEffect(() => {
        if (scroll_ref.current) setAppContentsScrollRef(scroll_ref);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    React.useEffect(() => {
        if (!is_logged_in && !is_logging_in) {
            setShowCookieBanner(false);
        }
    }, [is_logged_in, is_logging_in]);

    React.useEffect(() => {
        if (child_ref.current) {
            child_ref.current.scrollTop = 0;
        }
    }, [location?.pathname]);

    React.useEffect(() => {
        const handleInstallPrompt = e => {
            e.preventDefault();
            notifyAppInstall(e);
        };
        window.addEventListener('beforeinstallprompt', handleInstallPrompt);

        return () => window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
    }, [notifyAppInstall]);

    const onAccept = () => {
        setShowCookieBanner(false);
    };

    const onDecline = () => {
        setShowCookieBanner(false);
    };

    return (
        <div
            id='app_contents'
            className={classNames('app-contents', {
                'app-contents--show-positions-drawer': active_sidebar_flyout,
                'app-contents--is-disabled': is_app_disabled,
                'app-contents--is-mobile': isMobile,
                'app-contents--is-mobile-bot-builder': is_mobile_bot_builder,
                'app-contents--is-scrollable': is_mobile_scrollable_page,
                'app-contents--is-route-modal': is_route_modal_on,
                'app-contents--is-hidden': has_access_denied_error,
                'app-contents--is-dtrader-v2': isMobile && is_dtrader,
                'app-contents--with-platform-header': show_platform_header,
            })}
            ref={scroll_ref}
        >
            {show_platform_header && <PlatformNavHeader />}
            {isMobile && page_content}
            <React.Suspense fallback={null}>
                <PersistentBotRuntime is_visible={is_bot_builder} />
            </React.Suspense>
            {isMobile && show_shared_bot_activity && <BotActivityPanel is_mobile />}
            {isMobile &&
                !show_shared_bot_activity &&
                location.pathname !== routes.free_bots &&
                location.pathname !== routes.speedbot &&
                location.pathname !== routes.quickbot &&
                location.pathname !== routes.double_double && <MobileQuickRunBar />}
            {!isMobile && (
                <div className='app-contents__main'>
                    <ThemedScrollbars
                        height={
                            isDesktop
                                ? show_platform_header
                                    ? 'calc(100vh - var(--platform-nav-header-height, 10rem) - var(--platform-statusbar-height, 4.4rem))'
                                    : '100vh'
                                : undefined
                        }
                        has_horizontal
                        refSetter={child_ref}
                    >
                        {page_content}
                    </ThemedScrollbars>
                    {show_shared_bot_activity && <BotActivityPanel />}
                </div>
            )}
            {!isMobile && show_platform_header && <RiskDisclaimer />}
            {!isMobile && show_platform_header && <AppStatusBar />}
            {show_cookie_banner && (
                <CookieBanner
                    onAccept={onAccept}
                    onDecline={onDecline}
                    is_open={show_cookie_banner}
                    is_dark_mode={is_dark_mode}
                />
            )}
        </div>
    );
});

AppContents.propTypes = {
    children: PropTypes.any,
};

export default withRouter(AppContents);
