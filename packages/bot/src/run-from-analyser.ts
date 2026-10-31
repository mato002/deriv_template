import { TPendingBotParameters } from '../../shared/src/utils/bot-strategies/bot-strategies';

/**
 * Open the locally bundled official Deriv Bot app. The former local Blockly
 * runner is intentionally no longer used for trading.
 */
export const runBotFromAnalyser = (
    _parameters: TPendingBotParameters,
    _websocket: unknown,
    _currency: string,
    _account_id: string,
    _onComplete?: (error_message?: string) => void
) => {
    window.location.assign('/bot');
    return null;
};
