import * as Blockly from 'blockly';

export const createBotToolbox = (): Blockly.utils.toolbox.ToolboxDefinition => ({
    kind: 'categoryToolbox',
    contents: [
        {
            kind: 'category',
            name: 'Trade parameters',
            colour: '#0e5678',
            contents: [
                { kind: 'block', type: 'trade_definition_tradeoptions' },
                { kind: 'block', type: 'trade_definition_accumulator' },
                { kind: 'block', type: 'trade_definition_multiplier' },
            ],
        },
        {
            kind: 'category',
            name: 'Purchase conditions',
            colour: '#7f8600',
            contents: [{ kind: 'block', type: 'purchase' }],
        },
        {
            kind: 'category',
            name: 'Sell conditions (optional)',
            colour: '#2e7873',
            contents: [
                { kind: 'block', type: 'check_sell' },
                { kind: 'block', type: 'sell_at_market' },
            ],
        },
        {
            kind: 'category',
            name: 'Restart trading conditions',
            colour: '#6d2e7d',
            contents: [
                { kind: 'block', type: 'trade_again' },
                { kind: 'block', type: 'max_loss' },
                { kind: 'block', type: 'max_trades' },
                { kind: 'block', type: 'pause_after_loss' },
            ],
        },
        {
            kind: 'category',
            name: 'Analysis',
            colour: '#2a9d8f',
            contents: [
                {
                    kind: 'category',
                    name: 'Tick and candle analysis',
                    colour: '#2a9d8f',
                    contents: [
                        { kind: 'block', type: 'analysis_tick' },
                        { kind: 'block', type: 'analysis_last_digit' },
                        { kind: 'block', type: 'analysis_digit_frequency' },
                        { kind: 'block', type: 'analysis_tick_direction' },
                        { kind: 'block', type: 'trade_metric' },
                        { kind: 'block', type: 'next_trade_condition' },
                        { kind: 'block', type: 'tick' },
                        { kind: 'block', type: 'tick_string' },
                        { kind: 'block', type: 'last_digit' },
                        { kind: 'block', type: 'check_direction' },
                        { kind: 'block', type: 'ticks' },
                        { kind: 'block', type: 'ticks_string' },
                    ],
                },
            ],
        },
        {
            kind: 'category',
            name: 'Contract',
            colour: '#8a5a24',
            contents: [
                { kind: 'block', type: 'contract_check_result' },
                { kind: 'block', type: 'read_details' },
            ],
        },
        {
            kind: 'category',
            name: 'Notifications',
            colour: '#4a7c59',
            contents: [{ kind: 'block', type: 'custom_notification' }],
        },
        {
            kind: 'category',
            name: 'Stats',
            colour: '#526b8f',
            contents: [
                { kind: 'block', type: 'trade_metric' },
                { kind: 'block', type: 'next_trade_condition' },
            ],
        },
        {
            kind: 'category',
            name: 'Time',
            colour: '#4f8491',
            contents: [{ kind: 'block', type: 'wait_ticks' }],
        },
        {
            kind: 'category',
            name: 'Logic',
            colour: '#5c81a6',
            contents: [
                { kind: 'block', type: 'controls_if' },
                { kind: 'block', type: 'logic_compare' },
                { kind: 'block', type: 'logic_operation' },
                { kind: 'block', type: 'logic_negate' },
                { kind: 'block', type: 'logic_boolean' },
                { kind: 'block', type: 'logic_ternary' },
            ],
        },
        {
            kind: 'category',
            name: 'Loops',
            colour: '#5ca65c',
            contents: [
                { kind: 'block', type: 'controls_repeat_ext' },
                { kind: 'block', type: 'controls_whileUntil' },
            ],
        },
        {
            kind: 'category',
            name: 'Math',
            colour: '#5c68a6',
            contents: [
                { kind: 'block', type: 'math_number' },
                { kind: 'block', type: 'math_constant' },
                { kind: 'block', type: 'math_arithmetic' },
                { kind: 'block', type: 'math_constrain' },
                { kind: 'block', type: 'math_single' },
                { kind: 'block', type: 'math_round' },
                { kind: 'block', type: 'math_trig' },
                { kind: 'block', type: 'math_number_property' },
                { kind: 'block', type: 'math_modulo' },
                { kind: 'block', type: 'math_random_float' },
                { kind: 'block', type: 'math_random_int' },
                { kind: 'block', type: 'math_on_list' },
            ],
        },
        {
            kind: 'category',
            name: 'Text',
            colour: '#5ca68d',
            contents: [
                { kind: 'block', type: 'text' },
                { kind: 'block', type: 'text_join' },
            ],
        },
        {
            kind: 'category',
            name: 'Lists',
            colour: '#745ba5',
            contents: [
                { kind: 'block', type: 'lists_create_with' },
                { kind: 'block', type: 'lists_length' },
                { kind: 'block', type: 'lists_isEmpty' },
            ],
        },
        {
            kind: 'category',
            name: 'Variables',
            colour: '#a65c81',
            custom: 'VARIABLE',
        },
        {
            kind: 'category',
            name: 'Miscellaneous',
            colour: '#176a84',
            contents: [
                { kind: 'block', type: 'virtual_hook' },
                { kind: 'block', type: 'set_strategy_parameter' },
                { kind: 'block', type: 'strategy_parameter' },
            ],
        },
    ],
});
