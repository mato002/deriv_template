import * as Blockly from 'blockly';
import 'blockly/blocks';

import { DEFAULT_WORKSPACE_XML } from './block-config/default-workspace';
import { registerBotBlocks } from './block-config/register-blocks';
import { applyBotParametersToWorkspace } from './block-config/workspace-xml';
import { bot_store } from './Stores/bot-store';
import { TPendingBotParameters } from '../../shared/src/utils/bot-strategies/bot-strategies';

export const runBotFromAnalyser = (
    parameters: TPendingBotParameters,
    websocket: Record<string, any>,
    currency: string,
    account_id: string,
    onComplete?: (error_message?: string) => void
) => {
    if (bot_store.is_running) throw new Error('A bot is already running. Stop it before starting another.');
    if (
        bot_store.run_mode === 'live' &&
        !window.confirm('Start LIVE trading? This can place real trades and lose money.')
    ) {
        return null;
    }
    registerBotBlocks();

    const workspace = new Blockly.Workspace();
    try {
        const xml = Blockly.utils.xml.textToDom(DEFAULT_WORKSPACE_XML);
        Blockly.Xml.domToWorkspace(xml, workspace);
        applyBotParametersToWorkspace(workspace, parameters);

        bot_store.attachSocket(websocket, currency, account_id);
        bot_store.setMatchesConfig(parameters.matches ?? null);
        bot_store.setWorkspace(workspace as Blockly.WorkspaceSvg);
        void bot_store.start().finally(() => {
            if (bot_store.workspace === (workspace as Blockly.WorkspaceSvg)) bot_store.setWorkspace(null);
            workspace.dispose();
            onComplete?.(bot_store.run_error || undefined);
        });
        return () => bot_store.stop();
    } catch (error) {
        if (bot_store.workspace === (workspace as Blockly.WorkspaceSvg)) bot_store.setWorkspace(null);
        workspace.dispose();
        throw error;
    }
};
