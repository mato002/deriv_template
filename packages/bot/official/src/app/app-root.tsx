import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { observer } from 'mobx-react-lite';
import ErrorBoundary from '@/components/error-component/error-boundary';
import ErrorComponent from '@/components/error-component/error-component';
import ChunkLoader from '@/components/loader/chunk-loader';
import { ApiHelpers, api_base, runIrreversibleEvents } from '@/external/bot-skeleton';
import {
    CONNECTION_STATUS,
    setAccountList as setSharedAccountList,
    setConnectionStatus,
    setIsAuthorized,
    setAuthData,
} from '@/external/bot-skeleton/services/api/observables/connection-status-stream';
import { useStore } from '@/hooks/useStore';
import useTMB from '@/hooks/useTMB';
import type { TAuthData } from '@/types/api-types';
import { localize } from '@deriv-com/translations';
import './app-root.scss';

const AppContent = lazy(() => import('./app-content'));

const adaptLegacyBotRequest = (request: unknown): unknown => {
    if (!request || typeof request !== 'object' || Array.isArray(request)) return request;

    const payload = { ...(request as Record<string, unknown>) };
    const is_direct_buy = payload.buy === 1 && payload.parameters && typeof payload.parameters === 'object';
    const is_proposal = payload.proposal === 1;
    if (!is_direct_buy && !is_proposal) return request;

    // The current trading API schema defines the direct-buy selector as a
    // string ("1"); the legacy bot engine sends it as the number 1.
    if (is_direct_buy) payload.buy = '1';

    const fields = is_direct_buy ? { ...(payload.parameters as Record<string, unknown>) } : payload;
    if (typeof fields.symbol === 'string') {
        fields.underlying_symbol = fields.symbol;
        delete fields.symbol;
    }

    const unsupported_fields = is_direct_buy
        ? [
              'app_markup_percentage',
              'barrier_range',
              'date_start',
              'product_type',
              'trade_risk_profile',
              'trading_period_start',
          ]
        : ['barrier_range', 'date_start', 'product_type', 'trade_risk_profile', 'trading_period_start'];
    unsupported_fields.forEach(field => delete fields[field]);
    if (is_direct_buy) payload.parameters = fields;

    return payload;
};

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
    const shared_api_cache = useRef<{ source: unknown; proxy: Record<string, unknown> } | null>(null);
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
                                  token?: string | null;
                                  client?: {
                                      is_logged_in?: boolean;
                                      loginid?: string;
                                      currency?: string;
                                      balance?: string | number;
                                      account_list?: Array<Record<string, unknown>>;
                                  };
                                  language?: string;
                              };
                          }
                      ).matechBotBridge;
            if (!bridge?.api) return;

            const get_shared_api = () => {
                const api_facade = bridge.api as Record<string, unknown> & {
                    get?: () => Record<string, unknown> | undefined;
                };
                return api_facade.get?.() || api_facade;
            };
            const underlying_api = get_shared_api();
            if (!shared_api_cache.current || shared_api_cache.current.source !== underlying_api) {
                const proxy = new Proxy<Record<string, unknown>>(
                    {},
                    {
                        get(_target, property) {
                            if (property === 'disconnect') return () => undefined;
                            const target = get_shared_api();
                            const value = Reflect.get(target, property, target);
                            if ((property === 'send' || property === 'subscribe') && typeof value === 'function') {
                                return (request: unknown, ...args: unknown[]) =>
                                    Reflect.apply(value, target, [adaptLegacyBotRequest(request), ...args]);
                            }
                            return typeof value === 'function' ? value.bind(target) : value;
                        },
                    }
                );
                shared_api_cache.current = { source: underlying_api, proxy };
            }
            const shared_api = shared_api_cache.current.proxy;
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
            const account_list = (bridge.client?.account_list || []) as TAuthData['account_list'];
            const active_account = account_list.find(account => account.loginid === bridge.client?.loginid);
            const auth_data =
                bridge.client?.is_logged_in && active_account
                    ? ({
                          account_list,
                          balance: Number(bridge.client.balance || 0),
                          country: '',
                          currency: bridge.client.currency || active_account.currency || 'USD',
                          email: '',
                          fullname: '',
                          is_virtual: active_account.is_virtual,
                          landing_company_fullname: active_account.landing_company_name,
                          landing_company_name: active_account.landing_company_name,
                          linked_to: [],
                          local_currencies: {},
                          loginid: active_account.loginid,
                          preferred_language: bridge.language || 'EN',
                          scopes: [],
                          upgradeable_landing_companies: [],
                          user_id: 0,
                      } satisfies TAuthData)
                    : null;
            api_base.account_id = bridge.client?.loginid || '';
            api_base.token = bridge.token || '';
            api_base.is_authorized = !!bridge.client?.is_logged_in;
            api_base.account_info =
                auth_data ||
                (bridge.client?.loginid
                    ? {
                          loginid: bridge.client.loginid,
                          currency: bridge.client.currency || 'USD',
                          balance: Number(bridge.client.balance || 0),
                          account_list,
                      }
                    : {});
            store.client.setLoginId(bridge.client?.loginid || '');
            store.client.setAccountList(account_list);
            store.client.setToken(bridge.client?.loginid || '', bridge.token || '');
            store.client.setIsLoggedIn(!!bridge.client?.is_logged_in);
            store.client.setCurrency(bridge.client?.currency || 'USD');
            store.client.setBalance(String(bridge.client?.balance || 0));
            setSharedAccountList(account_list);
            setAuthData(auth_data);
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
        if (['localhost', '127.0.0.1'].includes(window.location.hostname)) {
            // Local standalone development has no host bridge to authorize.
            // Render the bot shell immediately; login can initialize the API later.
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
