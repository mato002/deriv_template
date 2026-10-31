import React from 'react';
import * as Blockly from 'blockly';
import 'blockly/blocks';

import { observer, useStore } from '@deriv/stores';
import { consumePendingBotParameters, consumePendingWorkspace, redirectToLogin } from '@deriv/shared';

import { DEFAULT_WORKSPACE_XML } from '../block-config/default-workspace';
import { stackStrategyBlocks } from '../block-config/stack-blocks';
import { registerBotBlocks } from '../block-config/register-blocks';
import { applyBotParametersToWorkspace, normalizeWorkspaceXml, validateWorkspaceBlockTypes } from '../block-config/workspace-xml';
import { createBotTheme } from '../block-config/theme';
import { createBotToolbox } from '../block-config/toolbox';
import { WORKSPACE_STORAGE_KEY } from '../Constants';
import { useBotStore } from '../Stores/bot-store-context';

type TBotWorkspaceProps = {
    isMobile: boolean;
    onReady: (workspace: Blockly.WorkspaceSvg, open_quick_strategy?: boolean) => void;
};

const BotWorkspace = observer(({ isMobile, onReady }: TBotWorkspaceProps) => {
    const container_ref = React.useRef<HTMLDivElement>(null);
    const workspace_ref = React.useRef<Blockly.WorkspaceSvg | null>(null);
    const { ui, client, common } = useStore();
    const { is_dark_mode_on } = ui;
    const bot = useBotStore();

    React.useEffect(() => {
        if (!container_ref.current) return undefined;
        registerBotBlocks();

        const workspace = Blockly.inject(container_ref.current, {
            toolbox: createBotToolbox(),
            theme: createBotTheme(is_dark_mode_on),
            media: 'bot/media/',
            renderer: 'zelos',
            grid: {
                spacing: 20,
                length: 3,
                colour: is_dark_mode_on ? '#24303a' : '#e4e9ee',
                snap: true,
            },
            zoom: {
                controls: true,
                wheel: true,
                startScale: 0.85,
                maxScale: 2,
                minScale: 0.4,
                scaleSpeed: 1.1,
            },
            trashcan: true,
            move: {
                scrollbars: true,
                drag: true,
                wheel: true,
            },
            sounds: false,
        });
        if (isMobile) workspace.getToolbox()?.setVisible(false);

        const pending = consumePendingWorkspace();
        const queued_parameters = consumePendingBotParameters();
        const query = new URLSearchParams(window.location.search);
        const scan_market = query.get('scan_market');
        const scan_digit = Number(query.get('scan_digit'));
        const scan_stake = Number(query.get('scan_stake'));
        const valid_scan_market = /^(R_(10|25|50|75|100)|1HZ(10|25|50|75|100)V)$/.test(scan_market || '');
        const scan_parameters = valid_scan_market && Number.isInteger(scan_digit) && scan_digit >= 0 && scan_digit <= 9 && Number.isFinite(scan_stake) && scan_stake >= 0.35
            ? { symbol: scan_market!, mode: 'match_diff' as const, digit: scan_digit, barrier: scan_digit, amount: scan_stake }
            : null;
        if (query.has('scan_market') || query.has('scan_digit') || query.has('scan_stake')) {
            query.delete('scan_market');
            query.delete('scan_digit');
            query.delete('scan_stake');
            const remaining_query = query.toString();
            window.history.replaceState(window.history.state, '', `${window.location.pathname}${remaining_query ? `?${remaining_query}` : ''}${window.location.hash}`);
        }
        const pending_parameters = scan_parameters ?? queued_parameters;
        bot.setMatchesConfig(pending_parameters?.matches ?? null);
        const saved =
            pending.action === 'quick'
                ? DEFAULT_WORKSPACE_XML
                : pending.xml || localStorage.getItem(WORKSPACE_STORAGE_KEY) || DEFAULT_WORKSPACE_XML;
        const loadXml = (xml_text: string) => {
            const compatible_xml = normalizeWorkspaceXml(xml_text);
            validateWorkspaceBlockTypes(compatible_xml);
            const xml = Blockly.utils.xml.textToDom(compatible_xml);
            Blockly.Xml.domToWorkspace(xml, workspace);
            if (!workspace.getTopBlocks(false).some(block => block.type === 'trade_definition')) {
                throw new Error('Workspace XML has no trade definition');
            }
            stackStrategyBlocks(workspace);
            localStorage.setItem(WORKSPACE_STORAGE_KEY, Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(workspace)));
        };
        try {
            loadXml(saved);
            if (pending_parameters) {
                applyBotParametersToWorkspace(workspace, pending_parameters);
                localStorage.setItem(WORKSPACE_STORAGE_KEY, Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(workspace)));
            }
            bot.setRunError('');
        } catch (error) {
            bot.setRunError(error instanceof Error ? error.message : 'Could not load the saved strategy.');
            workspace.clear();
            const xml = Blockly.utils.xml.textToDom(DEFAULT_WORKSPACE_XML);
            Blockly.Xml.domToWorkspace(xml, workspace);
            stackStrategyBlocks(workspace);
        }

        workspace.addChangeListener(() => {
            try {
                if (bot.run_error) bot.setRunError('');
                const xml = Blockly.Xml.workspaceToDom(workspace);
                localStorage.setItem(WORKSPACE_STORAGE_KEY, Blockly.Xml.domToText(xml));
            } catch (error) {
                // ignore serialize errors while dragging
            }
        });

        workspace_ref.current = workspace;
        onReady(workspace, pending.action === 'quick_modal');
        bot.setWorkspace(workspace);

        let run_after_navigation = false;
        try {
            run_after_navigation = sessionStorage.getItem('deriv_bot_pending_run') === 'true';
            if (run_after_navigation) sessionStorage.removeItem('deriv_bot_pending_run');
        } catch {
            // A run request can still be made from the shared panel after the workspace loads.
        }
        const auto_run_timeout = (pending_parameters?.run_after_apply || run_after_navigation)
            ? window.setTimeout(() => {
                  if (!client.is_logged_in) {
                      bot.setMatchesConfig(null);
                      redirectToLogin(common.current_language);
                      return;
                  }
                  if (
                      bot.run_mode === 'live' &&
                      !window.confirm('Start LIVE trading? This can place real trades and lose money.')
                  ) {
                      bot.setMatchesConfig(null);
                      return;
                  }
                  void bot.start();
              }, 0)
            : undefined;

        const resize = () => Blockly.svgResize(workspace);
        const resize_observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
        if (container_ref.current) resize_observer?.observe(container_ref.current);
        window.addEventListener('resize', resize);
        const resize_timeout = window.setTimeout(resize, 50);

        return () => {
            if (auto_run_timeout) window.clearTimeout(auto_run_timeout);
            window.clearTimeout(resize_timeout);
            resize_observer?.disconnect();
            window.removeEventListener('resize', resize);
            workspace.dispose();
            workspace_ref.current = null;
            bot.setWorkspace(null);
        };
        // Recreate only on mount; theme is updated below.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    React.useEffect(() => {
        if (!workspace_ref.current) return;
        workspace_ref.current.setTheme(createBotTheme(is_dark_mode_on));
    }, [is_dark_mode_on]);

    return <div className='bot-workspace' ref={container_ref} data-testid='dt_bot_workspace' />;
});

export default BotWorkspace;
