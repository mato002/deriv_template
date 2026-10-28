import React from 'react';
import * as Blockly from 'blockly';
import 'blockly/blocks';

import { observer, useStore } from '@deriv/stores';
import { consumePendingBotParameters, consumePendingWorkspace, redirectToLogin } from '@deriv/shared';

import { DEFAULT_WORKSPACE_XML } from '../block-config/default-workspace';
import { stackStrategyBlocks } from '../block-config/stack-blocks';
import { registerBotBlocks } from '../block-config/register-blocks';
import { normalizeWorkspaceXml, validateWorkspaceBlockTypes } from '../block-config/workspace-xml';
import { createBotTheme } from '../block-config/theme';
import { createBotToolbox } from '../block-config/toolbox';
import { WORKSPACE_STORAGE_KEY } from '../Constants';
import { useBotStore } from '../Stores/bot-store-context';

type TBotWorkspaceProps = {
    onReady: (workspace: Blockly.WorkspaceSvg) => void;
};

const BotWorkspace = observer(({ onReady }: TBotWorkspaceProps) => {
    const container_ref = React.useRef<HTMLDivElement>(null);
    const workspace_ref = React.useRef<Blockly.WorkspaceSvg | null>(null);
    const { ui, client, common } = useStore();
    const { is_dark_mode_on } = ui;
    const bot = useBotStore();

    const applyPendingParameters = (
        workspace: Blockly.WorkspaceSvg,
        parameters: ReturnType<typeof consumePendingBotParameters>
    ) => {
        if (!parameters) return;
        bot.setMatchesConfig(parameters.matches ?? null);

        const setNumberInput = (block: Blockly.Block | null, input_name: string, value: number) => {
            const number_block = block?.getInputTargetBlock(input_name);
            if (number_block?.getField('NUM')) number_block.setFieldValue(String(value), 'NUM');
        };
        const market = workspace.getBlocksByType('trade_definition_market', false)[0];
        const trade_type = workspace.getBlocksByType('trade_definition_tradetype', false)[0];
        const contract_type = workspace.getBlocksByType('trade_definition_contracttype', false)[0];
        const trade_options = workspace.getBlocksByType('trade_definition_tradeoptions', false)[0];
        const purchase = workspace.getBlocksByType('purchase', false)[0];

        if (market) {
            market.setFieldValue('synthetic_index', 'MARKET_LIST');
            market.setFieldValue('random_index', 'SUBMARKET_LIST');
            market.setFieldValue(parameters.symbol, 'SYMBOL_LIST');
        }
        if (trade_type) {
            trade_type.setFieldValue('digits', 'TRADETYPECAT_LIST');
            const selected_type =
                parameters.mode === 'even_odd'
                    ? 'evenodd'
                    : parameters.mode === 'over_under'
                      ? 'overunder'
                      : 'matchesdiffers';
            trade_type.setFieldValue(selected_type, 'TRADETYPE_LIST');
        }
        if (contract_type) contract_type.setFieldValue('BOTH', 'TYPE_LIST');

        const purchase_type =
            parameters.mode === 'even_odd'
                ? parameters.digit % 2 === 0
                    ? 'DIGITEVEN'
                    : 'DIGITODD'
                : parameters.mode === 'over_under'
                  ? parameters.over_under_direction === 'under'
                      ? 'DIGITUNDER'
                      : 'DIGITOVER'
                  : 'DIGITMATCH';
        purchase?.setFieldValue(purchase_type, 'PURCHASE_LIST');

        if (trade_options) {
            const value = parameters.mode === 'over_under' ? parameters.barrier : parameters.digit;
            setNumberInput(trade_options, 'PREDICTION', value);
            setNumberInput(trade_options, 'BARRIER', value);
            if (parameters.amount) setNumberInput(trade_options, 'AMOUNT', parameters.amount);
        }
    };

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

        const pending = consumePendingWorkspace();
        const pending_parameters = consumePendingBotParameters();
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
            applyPendingParameters(workspace, pending_parameters);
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
        onReady(workspace);
        bot.setWorkspace(workspace);

        const auto_run_timeout = pending_parameters?.run_after_apply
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
