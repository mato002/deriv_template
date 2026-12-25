import React from 'react';
import { consumePendingBotParameters, consumePendingWorkspace, useWS } from '@deriv/shared';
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

/** Embed Deriv's compiled Blockly Builder and share Matech's existing API socket. */
const Bot = () => {
    const { client, common } = useStore();
    const api = useWS();
    // Expose the actual DerivAPIBasic instance to the embedded Builder. The
    // platform BinarySocket facade delegates API calls, but does not itself
    // expose the connection object the Builder needs for readiness tracking.
    const api_instance = api?.get?.() || api;
    const auth_token = getStoredToken();
    const iframe_ref = React.useRef<HTMLIFrameElement>(null);
    const pending_strategy_sent = React.useRef(false);
    const pending_strategy = React.useMemo(() => {
        const pending_workspace = consumePendingWorkspace();
        const parameters = consumePendingBotParameters();
        if (pending_workspace.action === 'load' && pending_workspace.xml) {
            return { kind: 'xml' as const, xml: pending_workspace.xml, name: 'Free Bot' };
        }
        if (parameters) return { kind: 'parameters' as const, parameters };
        return null;
    }, []);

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

    React.useEffect(() => {
        if (!pending_strategy) return undefined;
        const on_builder_ready = (event: MessageEvent) => {
            if (
                pending_strategy_sent.current ||
                event.origin !== window.location.origin ||
                event.source !== iframe_ref.current?.contentWindow ||
                event.data?.type !== 'deriv-bot-builder-ready'
            ) {
                return;
            }
            pending_strategy_sent.current = true;
            iframe_ref.current?.contentWindow?.postMessage(
                { type: 'deriv-bot-load-strategy', strategy: pending_strategy },
                window.location.origin
            );
        };
        window.addEventListener('message', on_builder_ready);
        return () => window.removeEventListener('message', on_builder_ready);
    }, [pending_strategy]);

    return (
        <iframe
            ref={iframe_ref}
            id='deriv-official-bot-frame'
            title='Deriv Bot Builder'
            src='/bot/official/?embed=builder#bot_builder'
            allow='clipboard-read; clipboard-write; fullscreen'
            style={{ display: 'block', width: '100%', height: '100%', minHeight: 0, border: 0 }}
        />
    );
};

export default Bot;
