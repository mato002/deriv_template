import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import { observer } from 'mobx-react-lite';

import {
    LabelPairedChartLineCaptionRegularIcon,
    LabelPairedObjectsColumnCaptionRegularIcon,
    LabelPairedPuzzlePieceTwoCaptionBoldIcon,
} from '@deriv/quill-icons/LabelPaired';
import { LegacyGuide1pxIcon } from '@deriv/quill-icons/Legacy';
import { requestOidcAuthentication } from '@deriv-com/auth-client';
import { Localize, localize } from '@deriv-com/translations';
import { useDevice } from '@deriv-com/ui';

import ChunkLoader from '@/components/loader/chunk-loader';
import { generateOAuthURL } from '@/components/shared';
import Dialog from '@/components/shared_ui/dialog';
import Tabs from '@/components/shared_ui/tabs/tabs';
import TradingViewModal from '@/components/trading-view-chart/trading-view-modal';
import { DBOT_TABS, TAB_IDS } from '@/constants/bot-contents';
import { api_base, load, save_types, updateWorkspaceName } from '@/external/bot-skeleton';
import { CONNECTION_STATUS } from '@/external/bot-skeleton/services/api/observables/connection-status-stream';
import { isDbotRTL } from '@/external/bot-skeleton/utils/workspace';
import { useApiBase } from '@/hooks/useApiBase';
import { useStore } from '@/hooks/useStore';
import useTMB from '@/hooks/useTMB';
import { handleOidcAuthFailure } from '@/utils/auth-utils';

import RunPanel from '../../components/run-panel';
import ChartModal from '../chart/chart-modal';
import Dashboard from '../dashboard';
import RunStrategy from '../dashboard/run-strategy';

import './main.scss';

const ChartWrapper = lazy(() => import('../chart/chart-wrapper'));
const Tutorial = lazy(() => import('../tutorials'));

const AppWrapper = observer(() => {
    const { connectionStatus } = useApiBase();
    const { dashboard, load_modal, run_panel, quick_strategy, summary_card, toolbar } = useStore();
    const {
        active_tab,
        active_tour,
        is_chart_modal_visible,
        is_digit_distribution_modal_visible,
        is_trading_view_modal_visible,
        setActiveTab,
        setWebSocketState,
        setActiveTour,
        setTourDialogVisibility,
    } = dashboard;
    const { dashboard_strategies } = load_modal;
    const {
        is_dialog_open,
        is_drawer_open,
        dialog_options,
        onCancelButtonClick,
        onCloseDialog,
        onOkButtonClick,
        stopBot,
    } = run_panel;
    const { is_open } = quick_strategy;
    const { cancel_button_text, ok_button_text, title, message, dismissable, is_closed_on_cancel } = dialog_options as {
        [key: string]: string;
    };
    const { clear } = summary_card;
    const { DASHBOARD, BOT_BUILDER } = DBOT_TABS;
    const init_render = React.useRef(true);
    const hash = ['dashboard', 'bot_builder', 'chart', 'tutorial'];
    const { isDesktop: is_device_desktop } = useDevice();
    const location = useLocation();
    const embed_mode = new URLSearchParams(location.search).get('embed');
    const is_embedded_builder = embed_mode === 'builder';
    const is_embedded_panel = embed_mode === 'panel';
    const panel_host = new URLSearchParams(location.search).get('host');
    const is_runbar_panel = is_embedded_panel && panel_host === 'runbar';
    const is_activity_panel = is_embedded_panel && panel_host === 'activity';
    const is_desktop_panel = is_embedded_panel && (panel_host === 'desktop' || is_activity_panel);
    const isDesktop = is_device_desktop || is_desktop_panel;
    const navigate = useNavigate();

    useEffect(() => {
        if (!is_desktop_panel || is_activity_panel) return undefined;

        document.body.classList.add('bot-panel-embed-active');
        return () => document.body.classList.remove('bot-panel-embed-active');
    }, [is_activity_panel, is_desktop_panel]);

    const [left_tab_shadow, setLeftTabShadow] = useState<boolean>(false);
    const [right_tab_shadow, setRightTabShadow] = useState<boolean>(false);

    let tab_value: number | string = active_tab;
    const GetHashedValue = (tab: number) => {
        tab_value = location.hash?.split('#')[1];
        if (!tab_value) return tab;
        return Number(hash.indexOf(String(tab_value)));
    };
    const active_hash_tab = GetHashedValue(active_tab);

    const { isOAuth2Enabled, onRenderTMBCheck, isTmbEnabled } = useTMB();
    const is_deriv_bot_domain = /^(www\.)?(staging-dbot|dbot)\.deriv\.(com|be|me)$/i.test(window.location.hostname);
    const use_oidc_login = isOAuth2Enabled && is_deriv_bot_domain;

    React.useEffect(() => {
        if (is_embedded_builder) return;
        const el_dashboard = document.getElementById('id-dbot-dashboard');
        const el_tutorial = document.getElementById('id-tutorials');
        if (!el_dashboard || !el_tutorial) return;

        const observer_dashboard = new window.IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setLeftTabShadow(false);
                    return;
                }
                setLeftTabShadow(true);
            },
            {
                root: null,
                threshold: 0.5, // set offset 0.1 means trigger if atleast 10% of element in viewport
            }
        );

        const observer_tutorial = new window.IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setRightTabShadow(false);
                    return;
                }
                setRightTabShadow(true);
            },
            {
                root: null,
                threshold: 0.5, // set offset 0.1 means trigger if atleast 10% of element in viewport
            }
        );
        observer_dashboard.observe(el_dashboard);
        observer_tutorial.observe(el_tutorial);
        return () => {
            observer_dashboard.disconnect();
            observer_tutorial.disconnect();
        };
    }, [is_embedded_builder]);

    React.useEffect(() => {
        if (!is_embedded_builder) return;
        setActiveTab(BOT_BUILDER);
    }, [BOT_BUILDER, is_embedded_builder, setActiveTab]);

    React.useEffect(() => {
        if (!is_embedded_builder) return;
        const on_command = (event: MessageEvent) => {
            if (event.origin !== window.location.origin) return;
            if (event.data?.type === 'deriv-bot-load-strategy') {
                const strategy = event.data.strategy as
                    | { kind: 'xml'; xml: string; name?: string }
                    | {
                          kind: 'parameters';
                          parameters: {
                              symbol: string;
                              mode: 'even_odd' | 'over_under' | 'match_diff';
                              digit: number;
                              barrier: number;
                              over_under_direction?: 'over' | 'under';
                              duration?: number;
                              duration_unit?: 't' | 's' | 'm' | 'h' | 'd';
                              amount?: number;
                          };
                      };
                const wait_for_blockly = () =>
                    new Promise<void>(resolve => {
                        window.setTimeout(() => {
                            resolve();
                        }, 0);
                    });
                const apply_strategy = async () => {
                    const workspace = window.Blockly?.derivWorkspace;
                    if (!workspace) return false;
                    if (strategy?.kind === 'xml') {
                        await load({
                            block_string: strategy.xml,
                            file_name: strategy.name || 'Free Bot',
                            workspace,
                            from: save_types.UNSAVED,
                            drop_event: null,
                            strategy_id: null,
                            showIncompatibleStrategyDialog: false,
                            show_snackbar: true,
                        });
                        return true;
                    }
                    if (strategy?.kind !== 'parameters') return true;

                    await toolbar.resetDefaultStrategy();
                    const market = workspace.getBlocksByType('trade_definition_market', false)[0];
                    const trade_type = workspace.getBlocksByType('trade_definition_tradetype', false)[0];
                    const contract_type = workspace.getBlocksByType('trade_definition_contracttype', false)[0];
                    const trade_options = workspace.getBlocksByType('trade_definition_tradeoptions', false)[0];
                    const purchase = workspace.getBlocksByType('purchase', false)[0];
                    if (!market || !trade_type || !contract_type || !trade_options || !purchase) return false;

                    const parameters = strategy.parameters;
                    market.setFieldValue('synthetic_index', 'MARKET_LIST');
                    await wait_for_blockly();
                    market.setFieldValue('random_index', 'SUBMARKET_LIST');
                    await wait_for_blockly();
                    market.setFieldValue(parameters.symbol, 'SYMBOL_LIST');

                    let selected_trade_type = 'matchesdiffers';
                    let purchase_type = 'DIGITMATCH';
                    if (parameters.mode === 'even_odd') {
                        selected_trade_type = 'evenodd';
                        purchase_type = parameters.digit % 2 === 0 ? 'DIGITEVEN' : 'DIGITODD';
                    } else if (parameters.mode === 'over_under') {
                        selected_trade_type = 'overunder';
                        purchase_type = parameters.over_under_direction === 'under' ? 'DIGITUNDER' : 'DIGITOVER';
                    }
                    trade_type.setFieldValue('digits', 'TRADETYPECAT_LIST');
                    await wait_for_blockly();
                    trade_type.setFieldValue(selected_trade_type, 'TRADETYPE_LIST');
                    contract_type.setFieldValue('both', 'TYPE_LIST');
                    purchase.setFieldValue(purchase_type, 'PURCHASE_LIST');

                    const set_number = (input_name: string, value: number | undefined) => {
                        if (!value || !Number.isFinite(value)) return;
                        const number_block = trade_options.getInputTargetBlock(input_name);
                        if (number_block?.getField('NUM')) number_block.setFieldValue(String(value), 'NUM');
                    };
                    trade_options.setFieldValue(parameters.duration_unit || 't', 'DURATIONTYPE_LIST');
                    set_number('DURATION', parameters.duration || 1);
                    set_number('AMOUNT', parameters.amount || 1);
                    const prediction = parameters.mode === 'over_under' ? parameters.barrier : parameters.digit;
                    set_number('PREDICTION', prediction);
                    set_number('BARRIER', prediction);
                    workspace.cleanUp();
                    workspace.clearUndo();
                    workspace.strategy_to_load = window.Blockly.Xml.domToText(
                        window.Blockly.Xml.workspaceToDom(workspace)
                    );
                    return true;
                };

                let attempts = 0;
                let is_applying = false;
                const wait_for_workspace = window.setInterval(() => {
                    if (is_applying) return;
                    attempts += 1;
                    is_applying = true;
                    apply_strategy()
                        .then(is_done => {
                            is_applying = false;
                            if (!is_done && attempts < 100) return;
                            window.clearInterval(wait_for_workspace);
                        })
                        .catch(error => {
                            is_applying = false;
                            window.clearInterval(wait_for_workspace);
                            window.parent.postMessage(
                                {
                                    type: 'deriv-bot-load-error',
                                    message: error instanceof Error ? error.message : String(error),
                                },
                                window.location.origin
                            );
                        });
                    if (attempts >= 100) window.clearInterval(wait_for_workspace);
                }, 100);
                return;
            }
            if (event.data?.type !== 'deriv-bot-command') return;
            if (event.data.command === 'run') run_panel.onRunButtonClick();
            if (event.data.command === 'stop') run_panel.onStopButtonClick();
            if (event.data.command === 'reset' && !run_panel.is_running) toolbar.onResetOkButtonClick();
        };
        window.addEventListener('message', on_command);
        window.parent.postMessage({ type: 'deriv-bot-builder-ready' }, window.location.origin);
        return () => window.removeEventListener('message', on_command);
    }, [is_embedded_builder, run_panel, toolbar]);

    React.useEffect(() => {
        if (connectionStatus !== CONNECTION_STATUS.OPENED) {
            const is_bot_running = document.getElementById('db-animation__stop-button') !== null;
            if (is_bot_running) {
                clear();
                stopBot();
                api_base.setIsRunning(false);
                setWebSocketState(false);
            }
        }
    }, [clear, connectionStatus, setWebSocketState, stopBot]);

    // Update tab shadows height to match bot builder height
    const updateTabShadowsHeight = () => {
        const botBuilderEl = document.getElementById('id-bot-builder');
        const leftShadow = document.querySelector('.tabs-shadow--left') as HTMLElement;
        const rightShadow = document.querySelector('.tabs-shadow--right') as HTMLElement;

        if (botBuilderEl && leftShadow && rightShadow) {
            const height = botBuilderEl.offsetHeight;
            leftShadow.style.height = `${height}px`;
            rightShadow.style.height = `${height}px`;
        }
    };

    React.useEffect(() => {
        // Run on mount and when active tab changes
        updateTabShadowsHeight();

        if (is_open) {
            setTourDialogVisibility(false);
        }

        if (init_render.current) {
            setActiveTab(Number(active_hash_tab));
            if (!isDesktop) handleTabChange(Number(active_hash_tab));
            init_render.current = false;
        } else {
            navigate({ search: window.location.search, hash: `#${hash[active_tab] || hash[0]}` });
        }
        if (active_tour !== '') {
            setActiveTour('');
        }

        // Prevent scrolling when tutorial tab is active (only on mobile)
        const mainElement = document.querySelector('.main__container');
        if (active_tab === DBOT_TABS.TUTORIAL && !isDesktop) {
            document.body.style.overflow = 'hidden';
            if (mainElement instanceof HTMLElement) {
                mainElement.classList.add('no-scroll');
            }
        } else {
            document.body.style.overflow = '';
            if (mainElement instanceof HTMLElement) {
                mainElement.classList.remove('no-scroll');
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active_tab]);

    React.useEffect(() => {
        const positionTrashcan = () => {
            if (active_tab !== BOT_BUILDER || !Blockly?.derivWorkspace?.trashcan) return;

            const el_scratch_div = document.getElementById('scratch_div');
            const is_embedded_builder = document.querySelector('.layout--embedded-builder') !== null;
            const rect = el_scratch_div?.getBoundingClientRect();

            if (is_embedded_builder && rect && rect.width > 0 && rect.height > 0) {
                Blockly.svgResize(Blockly.derivWorkspace);
                const trashcanX = isDbotRTL() ? 24 : Math.max(24, Math.round(rect.width - 88));
                const trashcanY = Math.max(24, Math.round(rect.height - 108));
                Blockly.derivWorkspace.trashcan.setTrashcanPosition(trashcanX, trashcanY);
                return;
            }

            const trashcanY =
                rect && rect.height > 0 ? Math.max(24, Math.round(rect.height - 108)) : window.innerHeight - 250;
            let trashcanX;
            if (is_drawer_open) {
                trashcanX = isDbotRTL() ? 380 : window.innerWidth - 460;
            } else {
                trashcanX = isDbotRTL() ? 20 : window.innerWidth - 100;
            }
            Blockly?.derivWorkspace?.trashcan?.setTrashcanPosition(trashcanX, trashcanY);
        };

        const trashcan_init_id = setTimeout(positionTrashcan, 100);
        const trashcan_settle_id = setTimeout(positionTrashcan, 400);
        window.addEventListener('resize', positionTrashcan);

        const el_scratch_div = document.getElementById('scratch_div');
        let resize_observer: ResizeObserver | null = null;
        if (el_scratch_div && typeof ResizeObserver !== 'undefined') {
            resize_observer = new ResizeObserver(positionTrashcan);
            resize_observer.observe(el_scratch_div);
        }

        return () => {
            clearTimeout(trashcan_init_id);
            clearTimeout(trashcan_settle_id);
            window.removeEventListener('resize', positionTrashcan);
            resize_observer?.disconnect();
        };
        //eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active_tab, is_drawer_open]);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        if (dashboard_strategies.length > 0) {
            // Needed to pass this to the Callback Queue as on tab changes
            // document title getting override by 'Bot | Deriv' only
            timer = setTimeout(() => {
                updateWorkspaceName();
            });
        }
        return () => {
            if (timer) clearTimeout(timer);
        };
    }, [dashboard_strategies, active_tab]);

    const handleTabChange = React.useCallback(
        (tab_index: number) => {
            setActiveTab(tab_index);
            const el_id = TAB_IDS[tab_index];
            if (el_id) {
                const el_tab = document.getElementById(el_id);
                setTimeout(() => {
                    el_tab?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
                }, 10);
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [active_tab]
    );

    const handleLoginGeneration = async () => {
        if (!use_oidc_login) {
            window.location.replace(generateOAuthURL());
        } else {
            const getQueryParams = new URLSearchParams(window.location.search);
            const currency = getQueryParams.get('account') ?? '';
            const query_param_currency = currency || sessionStorage.getItem('query_param_currency') || 'USD';

            try {
                // First, explicitly wait for TMB status to be determined
                const tmbEnabled = await isTmbEnabled();
                // Now use the result of the explicit check
                if (tmbEnabled) {
                    await onRenderTMBCheck();
                } else {
                    try {
                        await requestOidcAuthentication({
                            redirectCallbackUri: `${window.location.origin}/bot/official/callback`,
                            ...(query_param_currency
                                ? {
                                      state: {
                                          account: query_param_currency,
                                      },
                                  }
                                : {}),
                        });
                    } catch (err) {
                        handleOidcAuthFailure(err);
                    }
                }
            } catch (error) {
                // eslint-disable-next-line no-console
                console.error(error);
            }
        }
    };
    if (is_embedded_panel) {
        if (is_runbar_panel) {
            return (
                <div className='bot-panel-embed bot-panel-embed--runbar'>
                    <div className='bot-panel-embed__run-strategy'>
                        <RunStrategy />
                    </div>
                </div>
            );
        }
        if (is_activity_panel) {
            return (
                <div className='bot-panel-embed bot-panel-embed--activity'>
                    <RunPanel />
                </div>
            );
        }
        return isDesktop ? (
            <div className='bot-panel-embed'>
                <RunPanel />
                <div className='bot-panel-embed__run-strategy'>
                    <RunStrategy />
                </div>
            </div>
        ) : (
            <RunPanel />
        );
    }
    return (
        <React.Fragment>
            <div className='main'>
                <div
                    className={classNames('main__container', {
                        'main__container--active': active_tour && active_tab === DASHBOARD && !isDesktop,
                    })}
                >
                    <div>
                        {!isDesktop && left_tab_shadow && <span className='tabs-shadow tabs-shadow--left' />}{' '}
                        {!is_embedded_builder && (
                            <Tabs active_index={active_tab} className='main__tabs' onTabItemClick={handleTabChange} top>
                                <div
                                    label={
                                        <>
                                            <LabelPairedObjectsColumnCaptionRegularIcon
                                                height='24px'
                                                width='24px'
                                                fill='var(--text-general)'
                                            />
                                            <Localize i18n_default_text='Dashboard' />
                                        </>
                                    }
                                    id='id-dbot-dashboard'
                                >
                                    <Dashboard handleTabChange={handleTabChange} />
                                </div>
                                <div
                                    label={
                                        <>
                                            <LabelPairedPuzzlePieceTwoCaptionBoldIcon
                                                height='24px'
                                                width='24px'
                                                fill='var(--text-general)'
                                            />
                                            <Localize i18n_default_text='Bot Builder' />
                                        </>
                                    }
                                    id='id-bot-builder'
                                />
                                <div
                                    label={
                                        <>
                                            <LabelPairedChartLineCaptionRegularIcon
                                                height='24px'
                                                width='24px'
                                                fill='var(--text-general)'
                                            />
                                            <Localize i18n_default_text='Charts' />
                                        </>
                                    }
                                    id={
                                        is_chart_modal_visible ||
                                        is_digit_distribution_modal_visible ||
                                        is_trading_view_modal_visible
                                            ? 'id-charts--disabled'
                                            : 'id-charts'
                                    }
                                >
                                    <Suspense
                                        fallback={<ChunkLoader message={localize('Please wait, loading chart...')} />}
                                    >
                                        <ChartWrapper show_digits_stats={false} />
                                    </Suspense>
                                </div>
                                <div
                                    label={
                                        <>
                                            <LegacyGuide1pxIcon
                                                height='16px'
                                                width='16px'
                                                fill='var(--text-general)'
                                                className='icon-general-fill-g-path'
                                            />
                                            <Localize i18n_default_text='Tutorials' />
                                        </>
                                    }
                                    id='id-tutorials'
                                >
                                    <div className='tutorials-wrapper'>
                                        <Suspense
                                            fallback={
                                                <ChunkLoader message={localize('Please wait, loading tutorials...')} />
                                            }
                                        >
                                            <Tutorial handleTabChange={handleTabChange} />
                                        </Suspense>
                                    </div>
                                </div>
                            </Tabs>
                        )}
                        {!isDesktop && right_tab_shadow && <span className='tabs-shadow tabs-shadow--right' />}{' '}
                    </div>
                </div>
            </div>
            {isDesktop ? (
                <>
                    {!is_embedded_builder && (
                        <div className='main__run-strategy-wrapper'>
                            <RunStrategy />
                        </div>
                    )}
                    <RunPanel />
                    <ChartModal />
                    <TradingViewModal />
                </>
            ) : (
                !is_open && <RunPanel />
            )}
            <Dialog
                cancel_button_text={cancel_button_text || localize('Cancel')}
                className='dc-dialog__wrapper--fixed'
                confirm_button_text={ok_button_text || localize('Ok')}
                has_close_icon
                is_mobile_full_width={false}
                is_visible={is_dialog_open}
                onCancel={onCancelButtonClick}
                onClose={onCloseDialog}
                onConfirm={onOkButtonClick || onCloseDialog}
                portal_element_id='modal_root'
                title={title}
                login={handleLoginGeneration}
                dismissable={dismissable} // Prevents closing on outside clicks
                is_closed_on_cancel={is_closed_on_cancel}
            >
                {message}
            </Dialog>
        </React.Fragment>
    );
});

export default AppWrapper;
