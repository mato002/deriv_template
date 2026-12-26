import React, { useEffect } from 'react';
import { ToastContainer } from 'react-toastify';
import { reaction } from 'mobx';
import { observer } from 'mobx-react-lite';

import { setSmartChartsPublicPath } from '@deriv/deriv-charts';
import { ThemeProvider } from '@deriv-com/quill-ui';
import { localize } from '@deriv-com/translations';

import AuthLoadingWrapper from '@/components/auth-loading-wrapper';
import useLiveChat from '@/components/chat/useLiveChat';
import { BOT_RESTRICTED_COUNTRIES_LIST } from '@/components/layout/header/utils';
import ChunkLoader from '@/components/loader/chunk-loader';
import MigrationModal from '@/components/migration-modal';
import PWAInstallModal from '@/components/pwa-install-modal';
import { getUrlBase } from '@/components/shared';
import TncStatusUpdateModal from '@/components/tnc-status-update-modal';
import TransactionDetailsModal from '@/components/transaction-details';
import { contract_stages } from '@/constants/contract-stage';
import { api_base, ApiHelpers, ServerTime } from '@/external/bot-skeleton';
import { V2GetActiveToken } from '@/external/bot-skeleton/services/api/appId';
import { CONNECTION_STATUS } from '@/external/bot-skeleton/services/api/observables/connection-status-stream';
import { useApiBase } from '@/hooks/useApiBase';
import useIntercom from '@/hooks/useIntercom';
import { useOfflineDetection } from '@/hooks/useOfflineDetection';
import { useStore } from '@/hooks/useStore';
import useThemeSwitcher from '@/hooks/useThemeSwitcher';
import useTrackjs from '@/hooks/useTrackjs';
import initDatadog from '@/utils/datadog';
import initHotjar from '@/utils/hotjar';

import Audio from '../components/audio';
import BlocklyLoading from '../components/blockly-loading';
import BotStopped from '../components/bot-stopped';
import BotBuilder from '../pages/bot-builder';
import Main from '../pages/main';

import './app.scss';
import 'react-toastify/dist/ReactToastify.css';
import '../components/bot-notification/bot-notification.scss';

const AppContent = observer(() => {
    const embed_mode = new URLSearchParams(window.location.search).get('embed');
    const is_embedded_builder = embed_mode === 'builder';
    const is_embedded_panel = embed_mode === 'panel';
    const is_embedded = is_embedded_builder || is_embedded_panel;
    const [is_api_initialized, setIsApiInitialized] = React.useState(false);
    const [is_loading, setIsLoading] = React.useState(true);
    const [is_eu_error_loading, setIsEuErrorLoading] = React.useState(true);
    const [offline_timeout, setOfflineTimeout] = React.useState(null);
    const store = useStore();
    const { app, transactions, common, client } = store;
    const { showDigitalOptionsMaltainvestError } = app;
    const { is_dark_mode_on } = useThemeSwitcher();
    const { isOnline } = useOfflineDetection();

    const { recovered_transactions, recoverPendingContracts } = transactions;
    const is_subscribed_to_msg_listener = React.useRef(false);
    const msg_listener = React.useRef(null);
    const { connectionStatus } = useApiBase();
    const { initTrackJS } = useTrackjs();

    initTrackJS(client.loginid);

    const livechat_client_information = {
        is_client_store_initialized: client?.is_logged_in ? !!client?.account_settings?.email : !!client,
        is_logged_in: client?.is_logged_in,
        loginid: client?.loginid,
        landing_company_shortcode: client?.landing_company_shortcode,
        currency: client?.currency,
        residence: client?.residence,
        email: client?.account_settings?.email,
        first_name: client?.account_settings?.first_name,
        last_name: client?.account_settings?.last_name,
    };

    useLiveChat(livechat_client_information);

    const token = V2GetActiveToken() ?? null;
    useIntercom(token);

    useEffect(() => {
        if (connectionStatus === CONNECTION_STATUS.OPENED) {
            setIsApiInitialized(true);
            common.setSocketOpened(true);
            // Clear offline timeout if connection is restored
            if (offline_timeout) {
                clearTimeout(offline_timeout);
                setOfflineTimeout(null);
            }
        } else if (connectionStatus !== CONNECTION_STATUS.OPENED) {
            common.setSocketOpened(false);
        }
    }, [common, connectionStatus, offline_timeout]);

    // Handle offline scenarios - don't wait indefinitely for API
    useEffect(() => {
        if (!isOnline && is_loading) {
            // eslint-disable-next-line no-console
            console.log('[Offline] Detected offline state, setting timeout to show dashboard');
            const timeout = setTimeout(() => {
                // eslint-disable-next-line no-console
                console.log('[Offline] Timeout reached, showing dashboard in offline mode');
                setIsLoading(false);
                setIsApiInitialized(true);
                // Initialize basic stores for offline mode
                if (!app.dbot_store) {
                    init();
                }
            }, 3000); // Wait 3 seconds for potential connection, then show dashboard

            setOfflineTimeout(timeout);
        } else if (isOnline && offline_timeout) {
            // Clear timeout if we come back online
            clearTimeout(offline_timeout);
            setOfflineTimeout(null);
        }

        return () => {
            if (offline_timeout) {
                clearTimeout(offline_timeout);
            }
        };
    }, [isOnline, is_loading, offline_timeout, app.dbot_store]);

    const { current_language } = common;
    const html = document.documentElement;
    React.useEffect(() => {
        html?.setAttribute('lang', current_language.toLowerCase());
        html?.setAttribute('dir', current_language.toLowerCase() === 'ar' ? 'rtl' : 'ltr');
    }, [current_language, html]);

    // Check for EU client error early
    const is_eu_country = client?.is_eu_country;
    const clients_logged_out_country_code = client?.clients_country;
    const clients_logged_in_country_code = client?.account_settings?.country_code;
    const is_client_logged_in = client?.is_logged_in;

    useEffect(() => {
        const bot_restricted_countries = BOT_RESTRICTED_COUNTRIES_LIST();

        if (!client.is_logged_in) {
            // For logged out users
            if (clients_logged_out_country_code) {
                const is_restricted = !!bot_restricted_countries[clients_logged_out_country_code];
                setIsEuErrorLoading(client.is_eu_country && is_restricted);
            }
        } else if (clients_logged_in_country_code) {
            // For logged in users
            const is_restricted = !!bot_restricted_countries[clients_logged_in_country_code];
            setIsEuErrorLoading(is_restricted);
        }
    }, [is_eu_country, clients_logged_out_country_code, clients_logged_in_country_code, is_client_logged_in]);

    const handleMessage = React.useCallback(
        ({ data }) => {
            if (data?.msg_type === 'proposal_open_contract' && !data?.error) {
                const { proposal_open_contract } = data;
                if (
                    proposal_open_contract?.status !== 'open' &&
                    !recovered_transactions?.includes(proposal_open_contract?.contract_id)
                ) {
                    recoverPendingContracts(proposal_open_contract);
                }
            }
        },
        [recovered_transactions, recoverPendingContracts]
    );

    React.useEffect(() => {
        setSmartChartsPublicPath(getUrlBase('/js/smartcharts/'));
    }, []);

    React.useEffect(() => {
        // Check if api is initialized and then subscribe to the api messages
        // Also we should only subscribe to the messages once user is logged in
        // And is not already subscribed to the messages
        if (!is_subscribed_to_msg_listener.current && client.is_logged_in && is_api_initialized && api_base?.api) {
            is_subscribed_to_msg_listener.current = true;
            msg_listener.current = api_base.api.onMessage()?.subscribe(handleMessage);
        }
        return () => {
            if (is_subscribed_to_msg_listener.current && msg_listener.current) {
                is_subscribed_to_msg_listener.current = false;
                msg_listener.current.unsubscribe?.();
            }
        };
    }, [is_api_initialized, client.is_logged_in, client.loginid, handleMessage, connectionStatus]);

    React.useEffect(() => {
        showDigitalOptionsMaltainvestError(client, common);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [client.is_options_blocked, client.account_settings?.country_code, client.clients_country]);

    const init = () => {
        ServerTime.init(common);
        app.setDBotEngineStores();
        ApiHelpers.setInstance(app.api_helpers_store);
        import('@/utils/gtm').then(({ default: GTM }) => {
            GTM.init(store);
        });
    };

    // The embedded editor/panel needs its stores, but does not need a live API socket
    // to render. Initialize those stores immediately and let the UI show
    // while the API connects; trading still checks the normal API connection.
    useEffect(() => {
        if (is_embedded && !app.dbot_store) init();
    }, [app.dbot_store, is_embedded, store]);

    // Sync shared bot activity from the parent platform into Deriv's native RunPanel stores.
    useEffect(() => {
        if (!is_embedded_panel) return;
        const on_message = event => {
            if (event.origin !== window.location.origin) return;
            const { type, activity } = event.data || {};
            if (type === 'deriv-bot-panel-command') {
                if (event.data.command === 'open') store.run_panel?.toggleDrawer(true);
                if (event.data.command === 'close') store.run_panel?.toggleDrawer(false);
                return;
            }
            if (type !== 'deriv-bot-activity-sync' || !activity) return;
            const loginid = client.loginid || activity.account_id || 'guest';
            if (!client.loginid && activity.account_id) {
                client.setLoginId(activity.account_id);
            }
            const txs = Array.isArray(activity.transactions) ? activity.transactions : [];
            store.run_panel?.setIsRunning(!!activity.is_running);
            store.run_panel?.setHasOpenContract(txs.some(tx => tx.status === 'open'));
            transactions.elements = {
                ...transactions.elements,
                [loginid]: txs.map(tx => ({
                    type: 'contract',
                    data: {
                        contract_id: tx.contract_id || tx.id,
                        reference_id: tx.reference || tx.contract_id || tx.id,
                        transaction_ids: {
                            buy: tx.buy_reference || tx.reference || tx.id,
                            sell: tx.sell_reference || undefined,
                        },
                        contract_type: tx.contract_type || tx.trade_type,
                        underlying: tx.symbol,
                        underlying_symbol: tx.symbol,
                        barrier: tx.barrier,
                        entry_tick_display_value: tx.entry_spot,
                        exit_tick_display_value: tx.exit_spot,
                        buy_price: Number(tx.buy_price) || 0,
                        payout: Number(tx.payout) || 0,
                        profit: Number(tx.profit) || 0,
                        bid_price: Number(tx.current_value ?? tx.payout) || 0,
                        currency: tx.currency || client.currency || 'USD',
                        status: tx.status === 'won' || tx.status === 'lost' ? tx.status : 'open',
                        is_completed: tx.status === 'won' || tx.status === 'lost' || tx.status === 'sold',
                        date_start: tx.started_at || tx.time,
                        date_expiry: tx.expires_at,
                    },
                })),
            };
            const journal_entries = Array.isArray(activity.journal) ? activity.journal : [];
            store.journal.unfiltered_messages = journal_entries.map(entry => ({
                unique_id: entry.id,
                message: entry.message,
                message_type: entry.type === 'error' ? 'error' : entry.type === 'success' ? 'success' : 'notify',
                date: entry.time ? new Date(entry.time).toISOString().slice(0, 10) : '',
                time: entry.time ? new Date(entry.time).toISOString().slice(11, 19) : '',
                extra: {},
            }));
            setIsLoading(false);
        };
        window.addEventListener('message', on_message);
        window.parent?.postMessage({ type: 'deriv-bot-panel-ready' }, window.location.origin);
        const dispose_panel_state = reaction(
            () => store.run_panel?.is_drawer_open,
            is_open => {
                window.parent?.postMessage(
                    { type: 'deriv-bot-panel-state', is_open: !!is_open },
                    window.location.origin
                );
            }
        );
        return () => {
            window.removeEventListener('message', on_message);
            dispose_panel_state();
        };
    }, [client, is_embedded_panel, store, transactions]);

    // The platform's mobile activity control opens the same native drawer that
    // desktop users see beside the Builder. Keep the actual Summary,
    // Transactions, and Journal views inside Deriv Bot so their existing stores
    // and controls remain authoritative.
    useEffect(() => {
        if (!is_embedded_builder) return;
        const on_panel_command = event => {
            if (event.origin !== window.location.origin) return;
            const { type, command } = event.data || {};
            if (type !== 'deriv-bot-panel-command') return;
            if (command === 'open') store.run_panel?.toggleDrawer(true);
            if (command === 'close') store.run_panel?.toggleDrawer(false);
        };
        window.addEventListener('message', on_panel_command);
        const dispose_panel_state = reaction(
            () => store.run_panel?.is_drawer_open,
            is_open => {
                window.parent?.postMessage(
                    { type: 'deriv-bot-panel-state', is_open: !!is_open },
                    window.location.origin
                );
            }
        );
        return () => {
            window.removeEventListener('message', on_panel_command);
            dispose_panel_state();
        };
    }, [is_embedded_builder, store]);

    // Send the builder's native activity to the host page so its Deriv-style
    // summary, transactions, and journal panels reflect the same bot session.
    useEffect(() => {
        if (!is_embedded_builder || window.parent === window) return;
        let bound_workspace = null;
        const publish_stake = () => {
            const workspace = window.Blockly?.derivWorkspace || window.Blockly?.getMainWorkspace?.();
            const trade_options = workspace
                ?.getAllBlocks?.(false)
                .find(
                    block => block.type === 'trade_definition_tradeoptions' && block.isDescendantOf('trade_definition')
                );
            const amount_block = trade_options?.getInput('AMOUNT')?.connection?.targetBlock();
            const amount = Number(amount_block?.getFieldValue('NUM'));
            if (Number.isFinite(amount) && amount > 0) {
                window.parent.postMessage(
                    { type: 'deriv-bot-stake-update', stake_amount: amount },
                    window.location.origin
                );
            }
        };
        const bind_workspace = () => {
            const workspace = window.Blockly?.derivWorkspace || window.Blockly?.getMainWorkspace?.();
            if (!workspace || workspace === bound_workspace) return;
            bound_workspace = workspace;
            workspace.addChangeListener(publish_stake);
            publish_stake();
        };
        bind_workspace();
        const workspace_timer = window.setInterval(bind_workspace, 250);
        return () => {
            window.clearInterval(workspace_timer);
            if (bound_workspace) bound_workspace.removeChangeListener(publish_stake);
        };
    }, [is_embedded_builder]);

    useEffect(() => {
        if (!is_embedded_builder || window.parent === window) return;

        const on_set_stake = event => {
            if (event.origin !== window.location.origin || event.data?.type !== 'deriv-bot-set-stake') return;
            const amount = Number(event.data.amount);
            if (!Number.isFinite(amount) || amount <= 0) return;
            const workspace = window.Blockly?.derivWorkspace || window.Blockly?.getMainWorkspace?.();
            const trade_options = workspace
                ?.getAllBlocks?.(false)
                .find(
                    block => block.type === 'trade_definition_tradeoptions' && block.isDescendantOf('trade_definition')
                );
            const amount_input = trade_options?.getInput('AMOUNT');
            let amount_block = amount_input?.connection?.targetBlock();
            if (!trade_options || !amount_input?.connection) return;
            if (!amount_block) {
                amount_block = workspace.newBlock('math_number_positive');
                amount_block.setShadow(true);
                amount_block.outputConnection.connect(amount_input.connection);
                amount_block.initSvg();
                amount_block.renderEfficiently();
            }
            amount_block.setFieldValue(String(amount), 'NUM');
        };
        window.addEventListener('message', on_set_stake);
        return () => window.removeEventListener('message', on_set_stake);
    }, [is_embedded_builder]);

    useEffect(() => {
        if (!is_embedded_builder || window.parent === window) return;

        const getTimestamp = value => {
            if (typeof value === 'number' && Number.isFinite(value)) {
                return value > 1e12 ? Math.floor(value / 1000) : Math.floor(value);
            }
            const parsed = Date.parse(String(value || ''));
            return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : Math.floor(Date.now() / 1000);
        };

        const dispose = reaction(
            () => {
                const stats = transactions.statistics;
                const rows = transactions.transactions
                    .filter(item => item.type === 'contract' && item.data && typeof item.data === 'object')
                    .map(({ data }) => {
                        const contract = data;
                        const transaction_ids = contract.transaction_ids || {};
                        const completed =
                            !!contract.is_completed || ['won', 'lost', 'sold'].includes(String(contract.status));

                        return {
                            id: String(contract.contract_id || transaction_ids.buy || transaction_ids.sell || ''),
                            contract_id: contract.contract_id,
                            reference: String(transaction_ids.buy || contract.contract_id || ''),
                            trade_type: contract.contract_type || '',
                            contract_type: contract.contract_type || '',
                            symbol: contract.underlying || contract.underlying_symbol || contract.symbol || '',
                            barrier: contract.barrier,
                            entry_spot: contract.entry_tick_display_value ?? contract.entry_tick,
                            exit_spot: contract.exit_tick_display_value ?? contract.exit_tick,
                            buy_reference: transaction_ids.buy,
                            sell_reference: transaction_ids.sell,
                            buy_price: Number(contract.buy_price) || 0,
                            payout: Number(contract.payout ?? contract.bid_price) || 0,
                            profit: Number(contract.profit) || 0,
                            status:
                                contract.status ||
                                (completed ? (Number(contract.profit) >= 0 ? 'won' : 'lost') : 'open'),
                            time: getTimestamp(contract.purchase_time || contract.date_start),
                            currency: contract.currency || client.currency || 'USD',
                            duration: contract.duration,
                            duration_unit: contract.duration_unit,
                            ticks_elapsed: contract.tick_count,
                            started_at: getTimestamp(contract.purchase_time || contract.date_start),
                            expires_at: getTimestamp(contract.date_expiry),
                            current_value: Number(contract.bid_price ?? contract.payout) || 0,
                            can_sell: !completed && contract.is_valid_to_sell !== 0,
                        };
                    });
                const journal = store.journal.unfiltered_messages.slice(0, 100).map(entry => ({
                    id: String(entry.unique_id),
                    time: getTimestamp(`${entry.date || ''} ${entry.time || ''} GMT`),
                    type: String(entry.message_type).toLowerCase().includes('error') ? 'error' : 'notify',
                    message: String(entry.message || ''),
                }));

                return {
                    account_id: client.loginid || 'guest',
                    is_running: !!store.run_panel.is_running,
                    run_status: !store.run_panel.is_running
                        ? 'Ready'
                        : store.run_panel.contract_stage === contract_stages.PURCHASE_SENT
                          ? 'Buying contract'
                          : store.run_panel.has_open_contract
                            ? 'Contract active'
                            : 'Your bot is running and waiting for a signal to buy a contract.',
                    run_error: '',
                    currency: client.currency || 'USD',
                    stake_amount: (() => {
                        const workspace = window.Blockly?.derivWorkspace || window.Blockly?.getMainWorkspace?.();
                        const trade_options = workspace
                            ?.getAllBlocks?.(false)
                            .find(
                                block =>
                                    block.type === 'trade_definition_tradeoptions' &&
                                    block.isDescendantOf('trade_definition')
                            );
                        const amount_block = trade_options?.getInput('AMOUNT')?.connection?.targetBlock();
                        const amount = Number(amount_block?.getFieldValue('NUM'));
                        return Number.isFinite(amount) && amount > 0 ? amount : 1;
                    })(),
                    stats: {
                        total_stake: stats.total_stake,
                        total_payout: stats.total_payout,
                        number_of_runs: stats.number_of_runs,
                        contracts_lost: stats.lost_contracts,
                        contracts_won: stats.won_contracts,
                        profit: stats.total_profit,
                    },
                    transactions: rows,
                    journal,
                };
            },
            activity => {
                try {
                    const prefix = `deriv_bot_v1_${encodeURIComponent(activity.account_id)}_`;
                    localStorage.setItem(`${prefix}stats`, JSON.stringify(activity.stats));
                    localStorage.setItem(`${prefix}transactions`, JSON.stringify(activity.transactions));
                    localStorage.setItem(`${prefix}journal`, JSON.stringify(activity.journal));
                    localStorage.setItem(
                        `${prefix}activity`,
                        JSON.stringify({ run_status: activity.run_status, run_error: activity.run_error })
                    );
                } catch {
                    // Keep the live panel in sync even if browser storage is unavailable.
                }
                window.parent.postMessage({ type: 'deriv-bot-activity-update', activity }, window.location.origin);
            },
            { fireImmediately: true }
        );

        return dispose;
    }, [client.currency, client.loginid, is_embedded_builder, store, transactions]);

    const changeActiveSymbolLoadingState = () => {
        init();

        const retrieveActiveSymbols = () => {
            const { active_symbols } = ApiHelpers.instance;

            // Handle offline scenario
            if (!isOnline) {
                // eslint-disable-next-line no-console
                console.log('[Offline] Skipping active symbols retrieval, showing dashboard');
                setIsLoading(false);
                return;
            }

            active_symbols
                .retrieveActiveSymbols(true)
                .then(() => {
                    setIsLoading(false);
                })
                .catch(error => {
                    // eslint-disable-next-line no-console
                    console.error('[API] Failed to retrieve active symbols:', error);
                    // Don't stay in loading state if API fails
                    setIsLoading(false);
                });
        };

        if (ApiHelpers?.instance?.active_symbols) {
            retrieveActiveSymbols();
        } else {
            // This is a workaround to fix the issue where the active symbols are not loaded immediately
            // when the API is initialized. Should be replaced with RxJS pubsub
            const intervalId = setInterval(() => {
                if (ApiHelpers?.instance?.active_symbols) {
                    clearInterval(intervalId);
                    retrieveActiveSymbols();
                } else if (!isOnline) {
                    // If offline, don't wait indefinitely
                    clearInterval(intervalId);
                    // eslint-disable-next-line no-console
                    console.log('[Offline] Stopping active symbols wait, showing dashboard');
                    setIsLoading(false);
                }
            }, 1000);

            // Set a maximum timeout to prevent infinite loading
            setTimeout(() => {
                clearInterval(intervalId);
                if (is_loading) {
                    // eslint-disable-next-line no-console
                    console.log('[Timeout] Active symbols loading timeout, showing dashboard');
                    setIsLoading(false);
                }
            }, 10000); // 10 second timeout
        }
    };

    React.useEffect(() => {
        if (is_api_initialized) {
            init();
            setIsLoading(true);
            if (!is_embedded && !client.is_logged_in) {
                changeActiveSymbolLoadingState();
            } else if (is_embedded_panel) {
                setIsLoading(false);
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [is_api_initialized, is_embedded, is_embedded_panel]);

    // use is_landing_company_loaded to know got details of accounts to identify should show an error or not
    React.useEffect(() => {
        if (is_embedded_panel) return;
        if (
            is_api_initialized &&
            (is_embedded_builder
                ? connectionStatus === CONNECTION_STATUS.OPENED
                : client.is_logged_in && client.is_landing_company_loaded)
        ) {
            changeActiveSymbolLoadingState();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        client.is_landing_company_loaded,
        is_api_initialized,
        client.loginid,
        is_embedded_builder,
        is_embedded_panel,
        connectionStatus,
    ]);

    useEffect(() => {
        initDatadog(true);
        if (client) {
            initHotjar(client);
        }
    }, []);

    if (common?.error) return null;

    if (is_embedded_panel) {
        return (
            <ThemeProvider theme={is_dark_mode_on ? 'dark' : 'light'}>
                <div className='bot-dashboard bot bot--embedded-panel' data-testid='dt_bot_embedded_panel'>
                    <Main />
                    <TransactionDetailsModal />
                    <ToastContainer limit={3} draggable={false} />
                </div>
            </ThemeProvider>
        );
    }

    // Show loading message based on online/offline state
    const getLoadingMessage = () => {
        if (is_eu_error_loading) return '';
        if (!isOnline) return localize('Loading offline dashboard...');
        return localize('Initializing Deriv Bot account...');
    };

    // Skip loading entirely when offline - show dashboard directly
    if (!isOnline) {
        // eslint-disable-next-line no-console
        console.log('[Offline] Bypassing loader, showing dashboard directly');
        return (
            <AuthLoadingWrapper>
                <ThemeProvider theme={is_dark_mode_on ? 'dark' : 'light'}>
                    <BlocklyLoading />
                    <div className='bot-dashboard bot' data-testid='dt_bot_dashboard'>
                        {/* <PWAInstallModalTest /> */}
                        <Audio />
                        <Main />
                        <BotBuilder />
                        <BotStopped />
                        <TransactionDetailsModal />
                        <PWAInstallModal />
                        <ToastContainer limit={3} draggable={false} />
                        <TncStatusUpdateModal />
                        <MigrationModal />
                    </div>
                </ThemeProvider>
            </AuthLoadingWrapper>
        );
    }

    return is_loading && !(is_embedded_builder && app.dbot_store) ? (
        <ChunkLoader message={getLoadingMessage()} compact />
    ) : (
        <AuthLoadingWrapper>
            <ThemeProvider theme={is_dark_mode_on ? 'dark' : 'light'}>
                <BlocklyLoading />
                <div className='bot-dashboard bot' data-testid='dt_bot_dashboard'>
                    {/* <PWAInstallModalTest /> */}
                    <Audio />
                    <Main />
                    <BotBuilder />
                    <BotStopped />
                    <TransactionDetailsModal />
                    <PWAInstallModal />
                    <ToastContainer limit={3} draggable={false} />
                    <TncStatusUpdateModal />
                    <MigrationModal />
                </div>
            </ThemeProvider>
        </AuthLoadingWrapper>
    );
});

export default AppContent;
