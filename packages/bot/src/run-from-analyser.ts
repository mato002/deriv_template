import * as Blockly from 'blockly';
import 'blockly/blocks';

import { DEFAULT_WORKSPACE_XML } from './block-config/default-workspace';
import { registerBotBlocks } from './block-config/register-blocks';
import { bot_store } from './Stores/bot-store';
import { TPendingBotParameters } from '../../shared/src/utils/bot-strategies/bot-strategies';

const setNumberInput = (block: Blockly.Block | undefined, input_name: string, value: number) => {
    const number_block = block?.getInputTargetBlock(input_name);
    if (number_block?.getField('NUM')) number_block.setFieldValue(String(value), 'NUM');
};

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
        const market = workspace.getBlocksByType('trade_definition_market', false)[0];
        const trade_type = workspace.getBlocksByType('trade_definition_tradetype', false)[0];
        const contract_type = workspace.getBlocksByType('trade_definition_contracttype', false)[0];
        const trade_options = workspace.getBlocksByType('trade_definition_tradeoptions', false)[0];
        const purchase = workspace.getBlocksByType('purchase', false)[0];

        market?.setFieldValue('synthetic_index', 'MARKET_LIST');
        market?.setFieldValue('random_index', 'SUBMARKET_LIST');
        market?.setFieldValue(parameters.symbol, 'SYMBOL_LIST');
        trade_type?.setFieldValue('digits', 'TRADETYPECAT_LIST');
        trade_type?.setFieldValue(
            parameters.mode === 'even_odd'
                ? 'evenodd'
                : parameters.mode === 'over_under'
                  ? 'overunder'
                  : 'matchesdiffers',
            'TRADETYPE_LIST'
        );
        contract_type?.setFieldValue('BOTH', 'TYPE_LIST');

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
        const prediction = parameters.mode === 'over_under' ? parameters.barrier : parameters.digit;
        setNumberInput(trade_options, 'PREDICTION', prediction);
        setNumberInput(trade_options, 'BARRIER', prediction);

        bot_store.attachSocket(websocket, currency, account_id);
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
