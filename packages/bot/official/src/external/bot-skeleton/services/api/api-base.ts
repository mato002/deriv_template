/* eslint-disable no-console */
import Cookies from 'js-cookie';
import CommonStore from '@/stores/common-store';
import { TAuthData } from '@/types/api-types';
import { clearAuthData } from '@/utils/auth-utils';
import { observer as globalObserver } from '../../utils/observer';
import { doUntilDone, socket_state } from '../tradeEngine/utils/helpers';
import {
    CONNECTION_STATUS,
    setAccountList,
    setAuthData,
    setConnectionStatus,
    setIsAuthorized,
    setIsAuthorizing,
} from './observables/connection-status-stream';
// ApiHelpers creates ActiveSymbols, which reads APIBase's shared singleton.
// eslint-disable-next-line import/no-cycle
import ApiHelpers from './api-helpers';
import { generateDerivApiInstance, V2GetActiveClientId, V2GetActiveToken } from './appId';
import chart_api from './chart-api';

type CurrentSubscription = {
    id: string;
    unsubscribe: () => void;
};

type SubscriptionPromise = Promise<{
    subscription: CurrentSubscription;
}>;

type TApiBaseApi = {
    connection: {
        readyState: keyof typeof socket_state;
        addEventListener: (event: string, callback: () => void) => void;
        removeEventListener: (event: string, callback: () => void) => void;
    };
    send: (data: unknown) => void;
    disconnect: () => void;
    authorize: (token: string) => Promise<{ authorize: TAuthData; error: unknown }>;
    getSelfExclusion: () => Promise<unknown>;
    onMessage: () => {
        subscribe: (callback: (message: unknown) => void) => {
            unsubscribe: () => void;
        };
    };
} & ReturnType<typeof generateDerivApiInstance>;

class APIBase {
    api: TApiBaseApi | null = null;
    token: string = '';
    account_id: string = '';
    pip_sizes = {};
    account_info = {};
    is_running = false;
    subscriptions: CurrentSubscription[] = [];
    time_interval: ReturnType<typeof setInterval> | null = null;
    has_active_symbols = false;
    is_stopping = false;
    active_symbols = [];
    current_auth_subscriptions: SubscriptionPromise[] = [];
    auth_subscribe_promise: Promise<void> | null = null;
    auth_subscriptions_active = false;
    is_authorized = false;
    active_symbols_promise: Promise<void> | null = null;
    common_store: CommonStore | undefined;
    landing_company: string | null = null;

    unsubscribeAllSubscriptions = async () => {
        const subscriptions = this.current_auth_subscriptions;
        this.current_auth_subscriptions = [];
        this.auth_subscriptions_active = false;
        this.auth_subscribe_promise = null;

        await Promise.all(
            subscriptions.map(async subscription_promise => {
                try {
                    const { subscription } = await subscription_promise;
                    if (subscription?.id && this.api?.connection.readyState === 1) {
                        await this.api.send({ forget: subscription.id });
                    }
                } catch {
                    // Socket reconnects discard its subscriptions; proceed with reauthorization.
                }
            })
        );
    };

    onsocketopen() {
        setConnectionStatus(CONNECTION_STATUS.OPENED);
    }

    onsocketclose() {
        setConnectionStatus(CONNECTION_STATUS.CLOSED);
        this.reconnectIfNotConnected();
    }

    async init(force_create_connection = false) {
        this.toggleRunButton(true);

        if (this.api) {
            await this.unsubscribeAllSubscriptions();
        }

        if (!this.api || this.api?.connection.readyState !== 1 || force_create_connection) {
            if (this.api?.connection) {
                ApiHelpers.disposeInstance();
                setConnectionStatus(CONNECTION_STATUS.CLOSED);
                this.api.disconnect();
                this.api.connection.removeEventListener('open', this.onsocketopen.bind(this));
                this.api.connection.removeEventListener('close', this.onsocketclose.bind(this));
            }

            this.api = generateDerivApiInstance();
            this.api?.connection.addEventListener('open', this.onsocketopen.bind(this));
            this.api?.connection.addEventListener('close', this.onsocketclose.bind(this));
        }

        if (!this.has_active_symbols && !V2GetActiveToken()) {
            this.active_symbols_promise = this.getActiveSymbols();
        }

        this.initEventListeners();

        if (this.time_interval) clearInterval(this.time_interval);
        this.time_interval = null;

        if (V2GetActiveToken()) {
            setIsAuthorizing(true);
            await this.authorizeAndSubscribe();
        }

        chart_api.init(force_create_connection);
    }

    getConnectionStatus() {
        if (this.api?.connection) {
            const ready_state = this.api.connection.readyState;
            return socket_state[ready_state as keyof typeof socket_state] || 'Unknown';
        }
        return 'Socket not initialized';
    }

    terminate() {
        // eslint-disable-next-line no-console
        if (this.api) this.api.disconnect();
    }

    initEventListeners() {
        if (window) {
            window.addEventListener('online', this.reconnectIfNotConnected);
            window.addEventListener('focus', this.reconnectIfNotConnected);
        }
    }

    async createNewInstance(account_id: string) {
        if (this.account_id !== account_id) {
            await this.init();
        }
    }

    reconnectIfNotConnected = () => {
        // eslint-disable-next-line no-console
        console.log('connection state: ', this.api?.connection?.readyState);
        if (this.api?.connection?.readyState && this.api?.connection?.readyState > 1) {
            // eslint-disable-next-line no-console
            console.log('Info: Connection to the server was closed, trying to reconnect.');
            this.init(true);
        }
    };

    async authorizeAndSubscribe() {
        const token = V2GetActiveToken();
        if (!token || !this.api) return;
        this.token = token;
        this.account_id = V2GetActiveClientId() ?? '';
        setIsAuthorizing(true);
        setIsAuthorized(false);

        try {
            const { authorize, error } = await this.api.authorize(this.token);
            if (error) {
                if (error.code === 'InvalidToken') {
                    const is_tmb_enabled = window.is_tmb_enabled === true;
                    if (Cookies.get('logged_state') === 'true' && !is_tmb_enabled) {
                        globalObserver.emit('InvalidToken', { error });
                    } else {
                        clearAuthData();
                    }
                } else {
                    console.error('Authorization error:', error);
                }
                setIsAuthorizing(false);
                return error;
            }

            this.account_info = authorize;
            setAccountList(authorize?.account_list || []);
            setAuthData(authorize);
            setIsAuthorized(true);
            this.is_authorized = true;
            localStorage.setItem('client_account_details', JSON.stringify(authorize?.account_list));
            localStorage.setItem('client.country', authorize?.country);
            this.toggleRunButton(false);
            this.has_active_symbols = false;
            this.active_symbols_promise = this.getActiveSymbols().then(() => {
                // After getting active symbols, refresh them in the ApiHelpers instance too
                // Use type casting to fix TypeScript errors
                const apiHelpers = ApiHelpers.instance as any;
                if (apiHelpers?.active_symbols) {
                    apiHelpers.active_symbols.retrieveActiveSymbols(true).catch((error: Error) => {
                        console.error('[API] Failed to retrieve active symbols:', error);
                    });
                }
            });
            this.subscribe();
            // this.getSelfExclusion(); commented this so we dont call it from two places
        } catch (e) {
            console.error('Authorization failed:', e);
            this.is_authorized = false;
            clearAuthData();
            setIsAuthorized(false);
            globalObserver.emit('Error', e);
        } finally {
            setIsAuthorizing(false);
        }
    }

    async getSelfExclusion() {
        if (!this.api || !this.is_authorized) return;
        await this.api.getSelfExclusion();
        // TODO: fix self exclusion
    }

    async subscribe() {
        if (this.auth_subscribe_promise) return this.auth_subscribe_promise;
        if (this.auth_subscriptions_active) return;

        const subscribeToStream = (streamName: string) => {
            return doUntilDone(
                () => {
                    const subscription = this.api?.send({
                        [streamName]: 1,
                        subscribe: 1,
                        ...(streamName === 'balance' ? { account: 'all' } : {}),
                    });
                    if (subscription) {
                        this.current_auth_subscriptions.push(subscription);
                    }
                    return subscription;
                },
                [],
                this
            );
        };

        const streamsToSubscribe = ['balance', 'transaction', 'proposal_open_contract'];

        this.auth_subscribe_promise = Promise.all(streamsToSubscribe.map(subscribeToStream))
            .then(() => {
                this.auth_subscriptions_active = true;
            })
            .finally(() => {
                this.auth_subscribe_promise = null;
            });
        await this.auth_subscribe_promise;
    }

    getActiveSymbols = async () => {
        try {
            const response = await doUntilDone(() => this.api?.send({ active_symbols: 'brief' }), [], this);
            const { active_symbols, error } = response ?? {};
            if (error) {
                console.error('[Bot catalog] active_symbols failed:', error);
                this.has_active_symbols = false;
                this.active_symbols = [];
                this.pip_sizes = {};
                return [];
            }
            if (!Array.isArray(active_symbols)) {
                console.error('[Bot catalog] Unexpected active_symbols response shape:', response);
                this.has_active_symbols = false;
                this.active_symbols = [];
                this.pip_sizes = {};
                return [];
            }
            if (!active_symbols.length)
                console.warn('[Bot catalog] active_symbols returned no symbols. Check API authorization and app_id.');
            const pip_sizes: Record<string, number> = {};
            const normalized_symbols = active_symbols
                .map((raw_symbol: Record<string, unknown>) => {
                    const symbol_id = String(raw_symbol.symbol || raw_symbol.underlying_symbol || '');
                    if (!symbol_id) return null;

                    let pip_size_num = 0;
                    if (raw_symbol.pip !== undefined && raw_symbol.pip !== null) {
                        const raw_pip_num = Number(raw_symbol.pip);
                        if (Number.isFinite(raw_pip_num) && raw_pip_num > 0) {
                            pip_size_num = +raw_pip_num.toExponential().substring(3);
                        }
                    } else if (raw_symbol.pip_size !== undefined && raw_symbol.pip_size !== null) {
                        const raw_pip_size_num = Number(raw_symbol.pip_size);
                        if (Number.isFinite(raw_pip_size_num) && raw_pip_size_num >= 0) {
                            pip_size_num =
                                raw_pip_size_num > 0 && raw_pip_size_num < 1
                                    ? +raw_pip_size_num.toExponential().substring(3)
                                    : raw_pip_size_num;
                        }
                    }

                    const pip =
                        raw_symbol.pip !== undefined && raw_symbol.pip !== null
                            ? raw_symbol.pip
                            : pip_size_num > 0
                              ? Number(`1e-${pip_size_num}`)
                              : 1;

                    pip_sizes[symbol_id] = pip_size_num;
                    return {
                        ...raw_symbol,
                        symbol: symbol_id,
                        underlying_symbol: String(raw_symbol.underlying_symbol || symbol_id),
                        pip,
                        pip_size: pip_size_num,
                    };
                })
                .filter(Boolean);
            this.pip_sizes = pip_sizes;
            this.has_active_symbols = normalized_symbols.length > 0;
            this.toggleRunButton(false);
            this.active_symbols = normalized_symbols as typeof this.active_symbols;
            return normalized_symbols;
        } catch (error) {
            console.error('[Bot catalog] active_symbols request failed:', error);
            this.has_active_symbols = false;
            this.active_symbols = [];
            this.pip_sizes = {};
            throw error;
        }
    };

    toggleRunButton = (toggle: boolean) => {
        const run_button = document.querySelector('#db-animation__run-button');
        if (!run_button) return;
        (run_button as HTMLButtonElement).disabled = toggle;
    };

    setIsRunning(toggle = false) {
        this.is_running = toggle;
    }

    pushSubscription(subscription: CurrentSubscription) {
        this.subscriptions.push(subscription);
    }

    clearSubscriptions() {
        this.subscriptions.forEach(s => s.unsubscribe());
        this.subscriptions = [];

        // Resetting timeout resolvers
        const global_timeouts = globalObserver.getState('global_timeouts') ?? [];

        global_timeouts.forEach((_: unknown, i: number) => {
            clearTimeout(i);
        });
    }
}

export const api_base = new APIBase();
