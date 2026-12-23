import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import ErrorBoundary from '@/components/error-component/error-boundary';
import ErrorComponent from '@/components/error-component/error-component';
import ChunkLoader from '@/components/loader/chunk-loader';
import { ApiHelpers, api_base, runIrreversibleEvents } from '@/external/bot-skeleton';
import {
    CONNECTION_STATUS,
    setConnectionStatus,
    setIsAuthorized,
} from '@/external/bot-skeleton/services/api/observables/connection-status-stream';
import { useStore } from '@/hooks/useStore';
import useTMB from '@/hooks/useTMB';
import { localize } from '@deriv-com/translations';
import './app-root.scss';

const AppContent = lazy(() => import('./app-content'));

const AppRootLoader = () => {
    return <ChunkLoader message={localize('Loading...')} />;
};

const ErrorComponentWrapper = observer(() => {
    const { common } = useStore();

    if (!common.error) return null;

    return (
        <ErrorComponent
            header={common.error?.header}
            message={common.error?.message}
            redirect_label={common.error?.redirect_label}
            redirectOnClick={common.error?.redirectOnClick}
            should_clear_error_on_click={common.error?.should_clear_error_on_click}
            setError={common.setError}
            redirect_to={common.error?.redirect_to}
            should_redirect={common.error?.should_redirect}
        />
    );
});

const AppRoot = () => {
    const store = useStore();
    const embed_mode = new URLSearchParams(window.location.search).get('embed');
    const is_embedded_builder = embed_mode === 'builder';
    const is_embedded_panel = embed_mode === 'panel';
    const is_embedded = is_embedded_builder || is_embedded_panel;
    const api_base_initialized = useRef(false);
    const catalog_bridge_key = useRef('');
    const [is_api_initialized, setIsApiInitialized] = useState(false);
    const [is_tmb_check_complete, setIsTmbCheckComplete] = useState(false);
    const [, setIsTmbEnabled] = useState(false);
    const { isTmbEnabled } = useTMB();

    // In the embedded Builder/Panel, use the platform's existing websocket. The iframe
    // keeps Deriv's real UI and stores, but must never open/disconnect a
    // second trading connection.
    useEffect(() => {
        if (!is_embedded || !store) return;

        const sync_shared_api = () => {
            const bridge =
                window.parent === window
                    ? undefined
                    : (
                          window.parent as Window & {
                              matechBotBridge?: {
                                  api?: Record<string, unknown>;
                                  client?: {
                                      is_logged_in?: boolean;
                                      loginid?: string;
                                      currency?: string;
                                      balance?: string | number;
                                  };
                                  language?: string;
                              };
                          }
                      ).matechBotBridge;
            if (!bridge?.api) return;

            const shared_api = new Proxy(bridge.api, {
                get(target, property, receiver) {
                    if (property === 'disconnect') return () => undefined;
                    const value = Reflect.get(target, property, receiver);
                    return typeof value === 'function' ? value.bind(target) : value;
                },
            });
            api_base.api = shared_api as typeof api_base.api;
            // AppContent creates the helpers before the parent bridge is ready.
            // Refresh the captured socket references so trading times and
            // contracts_for requests use the shared live connection.
            if (store.app.api_helpers_store) store.app.api_helpers_store.ws = shared_api;
            const api_helpers = ApiHelpers.instance;
            if (api_helpers) {
                api_helpers.trading_times.ws = shared_api;
                api_helpers.contracts_for.ws = shared_api;
            }
            api_base.account_id = bridge.client?.loginid || '';
            api_base.is_authorized = !!bridge.client?.is_logged_in;
            store.client.setLoginId(bridge.client?.loginid || '');
            store.client.setIsLoggedIn(!!bridge.client?.is_logged_in);
            store.client.setCurrency(bridge.client?.currency || 'USD');
            store.client.setBalance(String(bridge.client?.balance || 0));
            if (bridge.language) store.common.setCurrentLanguage(bridge.language);

            const ready_state = (bridge.api.connection as { readyState?: number } | undefined)?.readyState;
            const next_catalog_key = `${bridge.client?.loginid || 'logged-out'}:${bridge.client?.currency || 'USD'}`;
            if (ready_state !== 1) {
                catalog_bridge_key.current = '';
            } else if (is_embedded_builder && api_helpers && catalog_bridge_key.current !== next_catalog_key) {
                catalog_bridge_key.current = next_catalog_key;
                api_helpers.contracts_for.disposeCache();
                api_base.has_active_symbols = false;
                const active_symbols_fetch = api_base.getActiveSymbols();
                api_base.active_symbols_promise = active_symbols_fetch;
                active_symbols_fetch
                    .then(() => api_helpers.active_symbols.retrieveActiveSymbols(true))
                    .then(() => {
                        if (window.Blockly?.derivWorkspace) {
                            window.Blockly.derivWorkspace
                                .getAllBlocks()
                                .filter((block: { type: string }) => block.type === 'trade_definition_market')
                                .forEach((block: unknown) => {
                                    runIrreversibleEvents(() => {
                                        const fake_create_event = new window.Blockly.Events.BlockCreate(block);
                                        window.Blockly.Events.fire(fake_create_event);
                                    });
                                });
                        }
                    })
                    .catch(error => {
                        api_base.active_symbols_promise = null;
                        catalog_bridge_key.current = '';
                        // eslint-disable-next-line no-console
                        console.error('[Bot catalog] Failed to hydrate catalogs on shared connection:', error);
                    });
            }
            setConnectionStatus(ready_state === 1 ? CONNECTION_STATUS.OPENED : CONNECTION_STATUS.CLOSED);
            setIsAuthorized(!!bridge.client?.is_logged_in);
            setIsApiInitialized(true);
        };

        sync_shared_api();
        window.parent.addEventListener('matech-bot-bridge-updated', sync_shared_api);
        const bridge_poll = window.setInterval(sync_shared_api, 1000);
        return () => {
            window.parent.removeEventListener('matech-bot-bridge-updated', sync_shared_api);
            window.clearInterval(bridge_poll);
        };
    }, [is_embedded, is_embedded_builder, store]);

    // Effect to check TMB status - independent of API initialization
    useEffect(() => {
        const checkTmbStatus = async () => {
            try {
                const tmb_status = await isTmbEnabled();
                const final_status = tmb_status || window.is_tmb_enabled === true;

                setIsTmbEnabled(final_status);

                setIsTmbCheckComplete(true);
            } catch (error) {
                // eslint-disable-next-line no-console
                console.error('TMB check failed:', error);
                setIsTmbCheckComplete(true);
            }
        };

        checkTmbStatus();
    }, []);

    // Initialize API when TMB check is complete with timeout fallback
    useEffect(() => {
        if (is_embedded) {
            setIsApiInitialized(true);
            return;
        }
        if (!is_tmb_check_complete) {
            return; // Wait until TMB check is complete
        }

        const timeoutId = setTimeout(() => {
            if (!is_api_initialized) {
                setIsApiInitialized(true);
            }
        }, 5000);

        const initializeApi = async () => {
            if (!api_base_initialized.current) {
                try {
                    await api_base.init();
                    api_base_initialized.current = true;
                } catch (error) {
                    // eslint-disable-next-line no-console
                    console.error('API initialization failed:', error);
                    api_base_initialized.current = false;
                } finally {
                    setIsApiInitialized(true);
                    clearTimeout(timeoutId); // Clear timeout if API init completes
                }
            }
        };

        initializeApi();
        return () => clearTimeout(timeoutId);
    }, [is_embedded, is_tmb_check_complete]);

    if (!store || !is_api_initialized) return <AppRootLoader />;

    return (
        <Suspense fallback={<AppRootLoader />}>
            <ErrorBoundary root_store={store}>
                <ErrorComponentWrapper />
                <AppContent />
            </ErrorBoundary>
        </Suspense>
    );
};

export default AppRoot;
