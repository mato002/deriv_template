import * as Blockly from 'blockly';

export const createBotToolbox = (): Blockly.utils.toolbox.ToolboxDefinition => ({
    kind: 'categoryToolbox',
    contents: [
        {
            kind: 'category',
            name: 'Trade parameters',
            colour: '#2a3052',
            contents: [
                { kind: 'block', type: 'trade_definition' },
                { kind: 'block', type: 'trade_options' },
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
            contents: [{ kind: 'block', type: 'sell_at_market' }],
        },
        {
            kind: 'category',
            name: 'Restart trading conditions',
            colour: '#6d2e7d',
            contents: [
                { kind: 'block', type: 'trade_again' },
                { kind: 'block', type: 'max_loss' },
                { kind: 'block', type: 'max_trades' },
            ],
        },
        {
            kind: 'category',
            name: 'Analysis Logics',
            colour: '#2a9d8f',
            contents: [
                { kind: 'block', type: 'analysis_tick' },
                { kind: 'block', type: 'analysis_last_digit' },
                { kind: 'block', type: 'analysis_tick_direction' },
                { kind: 'block', type: 'wait_ticks' },
            ],
        },
        {
            kind: 'category',
            name: 'Analysis',
            colour: '#2a9d8f',
            contents: [
                {
                    kind: 'category',
                    name: 'Tick analysis',
                    colour: '#2a9d8f',
                    contents: [
                        { kind: 'block', type: 'analysis_tick' },
                        { kind: 'block', type: 'analysis_last_digit' },
                        { kind: 'block', type: 'analysis_tick_direction' },
                        { kind: 'block', type: 'wait_ticks' },
                    ],
                },
            ],
        },
        {
            kind: 'category',
            name: 'Utility',
            colour: '#5c81a6',
            contents: [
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
                        { kind: 'block', type: 'math_arithmetic' },
                        { kind: 'block', type: 'math_single' },
                        { kind: 'block', type: 'math_round' },
                        { kind: 'block', type: 'math_modulo' },
                        { kind: 'block', type: 'math_random_int' },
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
                    name: 'Variables',
                    colour: '#a65c81',
                    custom: 'VARIABLE',
                },
            ],
        },
        {
            kind: 'category',
            name: 'Virtual Hook Switcher',
            colour: '#5c6bc0',
            contents: [{ kind: 'block', type: 'virtual_hook' }],
        },
        {
            kind: 'category',
            name: 'Custom Notification',
            colour: '#e67e22',
            contents: [{ kind: 'block', type: 'custom_notification' }],
        },
    ],
});
