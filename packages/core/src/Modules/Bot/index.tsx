import React from 'react';
import { consumePendingBotParameters, consumePendingWorkspace, useWS } from '@deriv/shared';
import type { TPendingBotParameters } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { getStoredToken } from 'Services/oauth';

type TBotBridge = {
    api: unknown;
    token: string | null;
    client: {
        is_logged_in: boolean;
        loginid: string;
        currency: string;
        balance: string | number;
        account_list: Array<{
            loginid: string;
            is_virtual?: number;
            currency?: string;
            account_type?: string;
            [key: string]: unknown;
        }>;
    };
    language: string;
};

declare global {
    interface Window {
        matechBotBridge?: TBotBridge;
    }
}

type TPendingStrategy =
    | { kind: 'xml'; xml: string; name?: string }
    | { kind: 'parameters'; parameters: TPendingBotParameters };

/** Keep the Deriv Blockly runtime mounted while the user moves between platform pages. */
export const BotRuntime = ({ is_visible }: { is_visible: boolean }) => {
    const { client, common } = useStore();
    const api = useWS();
    // Expose the actual DerivAPIBasic instance to the embedded Builder. The
    // platform BinarySocket facade delegates API calls, but does not itself
    // expose the connection object the Builder needs for readiness tracking.
    const api_instance = api?.get?.() || api;
    const auth_token = getStoredToken();
    const iframe_ref = React.useRef<HTMLIFrameElement>(null);
    const pending_strategy = React.useRef<TPendingStrategy | null>(null);
    const builder_ready = React.useRef(false);
    const is_bot_route = /^\/bot(?:\/|$)/.test(window.location.pathname);
    const should_show_builder = is_visible || is_bot_route;

    const sendPendingStrategy = React.useCallback(() => {
        if (!pending_strategy.current || !builder_ready.current || !iframe_ref.current?.contentWindow) return;
        iframe_ref.current.contentWindow.postMessage(
            { type: 'deriv-bot-load-strategy', strategy: pending_strategy.current },
            window.location.origin
        );
        pending_strategy.current = null;
    }, []);

    React.useEffect(() => {
        const take_queued_strategy = () => {
            const pending_workspace = consumePendingWorkspace();
            const parameters = consumePendingBotParameters();
            if (pending_workspace.action === 'load' && pending_workspace.xml) {
                pending_strategy.current = { kind: 'xml', xml: pending_workspace.xml, name: 'Free Bot' };
            } else if (parameters) {
                pending_strategy.current = { kind: 'parameters', parameters };
            }
            sendPendingStrategy();
        };
        const on_queued = (event: Event) => {
            const detail = (event as CustomEvent<{ kind?: string; xml?: string; parameters?: unknown }>).detail;
            if (detail?.kind === 'xml' && detail.xml) {
                pending_strategy.current = { kind: 'xml', xml: detail.xml, name: 'Free Bot' };
            } else if (detail?.kind === 'parameters' && detail.parameters) {
                pending_strategy.current = {
                    kind: 'parameters',
                    parameters: detail.parameters as TPendingBotParameters,
                };
            }
            sendPendingStrategy();
        };
        const on_builder_ready = (event: MessageEvent) => {
            if (
                event.origin !== window.location.origin ||
                event.source !== iframe_ref.current?.contentWindow ||
                event.data?.type !== 'deriv-bot-builder-ready'
            )
                return;
            builder_ready.current = true;
            sendPendingStrategy();
            if (is_bot_route) {
                (
                    window as Window & {
                        ArrowTraderLaunchScreen?: { complete?: () => void };
                    }
                ).ArrowTraderLaunchScreen?.complete?.();
            }
        };
        take_queued_strategy();
        window.addEventListener('deriv-bot-workspace-queued', on_queued);
        window.addEventListener('message', on_builder_ready);
        return () => {
            window.removeEventListener('deriv-bot-workspace-queued', on_queued);
            window.removeEventListener('message', on_builder_ready);
        };
    }, [is_bot_route, sendPendingStrategy]);

    React.useEffect(() => {
        if (!is_visible) return;
        const query = new URLSearchParams(window.location.search);
        const symbol = query.get('scan_market') || '';
        const digit = Number(query.get('scan_digit'));
        const amount = Number(query.get('scan_stake'));
        if (
            !/^(R_(10|25|50|75|100)|1HZ(10|25|50|75|100)V)$/.test(symbol) ||
            !Number.isInteger(digit) ||
            digit < 0 ||
            digit > 9
        )
            return;
        pending_strategy.current = {
            kind: 'parameters',
            parameters: {
                symbol,
                mode: 'match_diff',
                digit,
                barrier: digit,
                ...(Number.isFinite(amount) && amount >= 0.35 ? { amount } : {}),
            },
        };
        query.delete('scan_market');
        query.delete('scan_digit');
        query.delete('scan_stake');
        const remaining_query = query.toString();
        window.history.replaceState(
            window.history.state,
            '',
            `${window.location.pathname}${remaining_query ? `?${remaining_query}` : ''}${window.location.hash}`
        );
        sendPendingStrategy();
    }, [is_visible, sendPendingStrategy]);

    React.useEffect(() => {
        if (!api) return;

        window.matechBotBridge = {
            api: api_instance,
            token: auth_token,
            client: {
                is_logged_in: client.is_logged_in,
                loginid: client.loginid || '',
                currency: client.currency || 'USD',
                balance: client.balance || '0',
                account_list: client.account_list || [],
            },
            language: common.current_language,
        };
        window.dispatchEvent(new Event('matech-bot-bridge-updated'));
    }, [
        api,
        api_instance,
        auth_token,
        client.account_list,
        client.balance,
        client.currency,
        client.is_logged_in,
        client.loginid,
        common.current_language,
    ]);

    React.useEffect(() => {
        const on_bot_command = (event: Event) => {
            const command = (event as CustomEvent<{ command?: string }>).detail?.command;
            if (command !== 'run' && command !== 'stop' && command !== 'reset') return;
            iframe_ref.current?.contentWindow?.postMessage(
                { type: 'deriv-bot-command', command },
                window.location.origin
            );
        };
        window.addEventListener('deriv-bot-command', on_bot_command);
        return () => window.removeEventListener('deriv-bot-command', on_bot_command);
    }, []);

    React.useEffect(() => {
        const on_panel_command = (event: Event) => {
            const command = (event as CustomEvent<{ command?: string }>).detail?.command;
            if (command !== 'open' && command !== 'close') return;
            iframe_ref.current?.contentWindow?.postMessage(
                { type: 'deriv-bot-panel-command', command },
                window.location.origin
            );
        };
        window.addEventListener('deriv-bot-panel-command', on_panel_command);
        return () => window.removeEventListener('deriv-bot-panel-command', on_panel_command);
    }, []);

    return (
        <div
            className={`deriv-bot-runtime${should_show_builder ? ' deriv-bot-runtime--visible' : ''}`}
            aria-hidden={!should_show_builder}
            style={
                should_show_builder
                    ? {
                          position: 'fixed',
                          zIndex: 50,
                          top: 'var(--platform-nav-header-height, 10rem)',
                          right: 0,
                          bottom: window.innerWidth <= 768 ? '5.6rem' : 'var(--platform-statusbar-height, 4.4rem)',
                          left: 0,
                          display: 'block',
                          width: '100vw',
                          height: 'auto',
                          overflow: 'visible',
                          opacity: 1,
                          pointerEvents: 'auto',
                      }
                    : undefined
            }
        >
            <iframe
                ref={iframe_ref}
                id='deriv-official-bot-frame'
                title='Deriv Bot Builder'
                src='/bot/official/?embed=builder#bot_builder'
                allow='clipboard-read; clipboard-write; fullscreen'
                style={{ display: 'block', width: '100%', height: '100%', minHeight: 0, border: 0 }}
            />
        </div>
    );
};

// The route itself is rendered by the persistent BotRuntime in AppContents.
const Bot = () => null;

export default Bot;
