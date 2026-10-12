import * as Blockly from 'blockly';

import {
    CANDLE_INTERVALS,
    DURATION_UNITS,
    MARKETS,
    PURCHASE_CHOICES,
    dropdownPairs,
    getContracts,
    getSubmarkets,
    getSymbols,
    getTradeTypes,
} from '../Constants';

const COLOURS = {
    trade: '#2a3052',
    purchase: '#7f8600',
    sell: '#2e7873',
    restart: '#6d2e7d',
    analysis: '#2a9d8f',
    utility: '#5c6bc0',
    notify: '#e67e22',
};

const field = (name: string, options: [string, string][], default_value?: string) => {
    const dropdown = new Blockly.FieldDropdown(() => options);
    if (default_value) dropdown.setValue(default_value);
    return dropdown;
};

const registerTradeDefinition = () => {
    Blockly.Blocks.trade_definition = {
        init() {
            this.appendDummyInput().appendField('Trade parameters');
            this.appendDummyInput()
                .appendField('Market:')
                .appendField(field('MARKET', dropdownPairs(MARKETS), 'synthetic_index'), 'MARKET')
                .appendField('>')
                .appendField(
                    new Blockly.FieldDropdown(() =>
                        dropdownPairs(getSubmarkets(String(this.getFieldValue('MARKET') || 'synthetic_index')))
                    ),
                    'SUBMARKET'
                )
                .appendField('>')
                .appendField(
                    new Blockly.FieldDropdown(() =>
                        dropdownPairs(
                            getSymbols(
                                String(this.getFieldValue('MARKET') || 'synthetic_index'),
                                String(this.getFieldValue('SUBMARKET') || 'random_index')
                            )
                        )
                    ),
                    'SYMBOL'
                );
            this.appendDummyInput()
                .appendField('Trade Type:')
                .appendField(
                    field(
                        'TRADE_CATEGORY',
                        [
                            ['Up/Down', 'callput'],
                            ['Digits', 'digits'],
                            ['Touch/No Touch', 'touchnotouch'],
                        ],
                        'callput'
                    ),
                    'TRADE_CATEGORY'
                )
                .appendField('>')
                .appendField(
                    new Blockly.FieldDropdown(() =>
                        dropdownPairs(
                            getTradeTypes(String(this.getFieldValue('TRADE_CATEGORY') || 'callput')).map(t => ({
                                text: t.text,
                                value: t.value,
                            }))
                        )
                    ),
                    'TRADE_TYPE'
                );
            this.appendDummyInput()
                .appendField('Contract Type:')
                .appendField(
                    new Blockly.FieldDropdown(() =>
                        dropdownPairs(
                            getContracts(
                                String(this.getFieldValue('TRADE_CATEGORY') || 'callput'),
                                String(this.getFieldValue('TRADE_TYPE') || 'risefall')
                            )
                        )
                    ),
                    'CONTRACT_TYPE'
                );
            this.appendDummyInput()
                .appendField('Default candle interval:')
                .appendField(field('CANDLE_INTERVAL', dropdownPairs(CANDLE_INTERVALS), '60'), 'CANDLE_INTERVAL');
            this.appendDummyInput()
                .appendField(new Blockly.FieldCheckbox('FALSE'), 'RESTART_ON_ERROR')
                .appendField('Restart buy/sell on error');
            this.appendDummyInput()
                .appendField(new Blockly.FieldCheckbox('FALSE'), 'RESTART_LAST_TRADE')
                .appendField('Restart last trade on error');
            this.appendStatementInput('TRADE_OPTIONS').setCheck('TradeOptions').appendField('Trade options');
            this.setColour(COLOURS.trade);
            this.setTooltip('Defines market, trade type, and contract settings.');
            this.setDeletable(false);
            this.setMovable(false);
        },
    };

    Blockly.Blocks.trade_options = {
        init() {
            this.appendDummyInput()
                .appendField('Duration:')
                .appendField(new Blockly.FieldNumber(1, 1, 1000), 'DURATION')
                .appendField(field('DURATION_UNIT', dropdownPairs(DURATION_UNITS), 't'), 'DURATION_UNIT')
                .appendField('  Stake:')
                .appendField(new Blockly.FieldNumber(1, 0.35, 50000, 0.01), 'AMOUNT')
                .appendField(new Blockly.FieldDropdown([['USD', 'USD']]), 'CURRENCY');
            this.appendDummyInput()
                .appendField('Barrier / prediction:')
                .appendField(new Blockly.FieldTextInput(''), 'BARRIER');
            this.setPreviousStatement(true, 'TradeOptions');
            this.setNextStatement(true, 'TradeOptions');
            this.setColour(COLOURS.trade);
            this.setTooltip('Duration, stake and optional barrier or digit prediction.');
        },
    };
};

const registerPurchase = () => {
    Blockly.Blocks.purchase_conditions = {
        init() {
            this.appendDummyInput().appendField('Purchase conditions');
            this.appendStatementInput('PURCHASE_LOGIC').setCheck(null);
            this.setColour(COLOURS.purchase);
            this.setTooltip('Logic that decides when and what to buy.');
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.purchase = {
        init() {
            this.appendDummyInput()
                .appendField('Purchase')
                .appendField(field('PURCHASE_TYPE', dropdownPairs(PURCHASE_CHOICES), 'CALL'), 'PURCHASE_TYPE');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.purchase);
            this.setTooltip('Buy the selected contract type.');
        },
    };
};

const registerSell = () => {
    Blockly.Blocks.sell_conditions = {
        init() {
            this.appendDummyInput().appendField('Sell conditions');
            this.appendStatementInput('SELL_LOGIC').setCheck(null).appendField('if Sell is available then');
            this.setColour(COLOURS.sell);
            this.setTooltip('Optional early-exit logic while a contract is open.');
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.sell_at_market = {
        init() {
            this.appendDummyInput().appendField('Sell at market');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.sell);
        },
    };
};

const registerRestart = () => {
    Blockly.Blocks.restart_conditions = {
        init() {
            this.appendDummyInput().appendField('Restart trading conditions');
            this.appendStatementInput('RESTART_LOGIC').setCheck(null);
            this.setColour(COLOURS.restart);
            this.setTooltip('What happens after a trade finishes.');
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.trade_again = {
        init() {
            this.appendDummyInput().appendField('Trade again');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.restart);
        },
    };

    Blockly.Blocks.max_loss = {
        init() {
            this.appendDummyInput()
                .appendField('Stop if loss exceeds')
                .appendField(new Blockly.FieldNumber(10, 0), 'AMOUNT');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.restart);
        },
    };

    Blockly.Blocks.max_trades = {
        init() {
            this.appendDummyInput()
                .appendField('Stop after')
                .appendField(new Blockly.FieldNumber(50, 1), 'COUNT')
                .appendField('trades');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.restart);
        },
    };
};

const registerAnalysis = () => {
    Blockly.Blocks.analysis_tick = {
        init() {
            this.appendDummyInput().appendField('Last tick value');
            this.setOutput(true, 'Number');
            this.setColour(COLOURS.analysis);
        },
    };

    Blockly.Blocks.analysis_last_digit = {
        init() {
            this.appendDummyInput().appendField('Last digit');
            this.setOutput(true, 'Number');
            this.setColour(COLOURS.analysis);
        },
    };

    Blockly.Blocks.analysis_tick_direction = {
        init() {
            this.appendDummyInput()
                .appendField('Last tick is')
                .appendField(
                    new Blockly.FieldDropdown([
                        ['Rise', 'rise'],
                        ['Fall', 'fall'],
                    ]),
                    'DIRECTION'
                );
            this.setOutput(true, 'Boolean');
            this.setColour(COLOURS.analysis);
        },
    };

    Blockly.Blocks.wait_ticks = {
        init() {
            this.appendDummyInput()
                .appendField('Wait')
                .appendField(new Blockly.FieldNumber(1, 1, 100), 'COUNT')
                .appendField('tick(s)');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.analysis);
        },
    };

    Blockly.Blocks.virtual_hook = {
        init() {
            this.appendDummyInput()
                .appendField('Virtual Hook Switcher')
                .appendField(new Blockly.FieldCheckbox('FALSE'), 'ENABLED');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.utility);
            this.setTooltip('When enabled, the bot evaluates logic without placing real trades.');
        },
    };

    Blockly.Blocks.custom_notification = {
        init() {
            this.appendDummyInput()
                .appendField('Notify')
                .appendField(new Blockly.FieldTextInput('Custom notification'), 'MESSAGE');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.notify);
        },
    };
};

let registered = false;

export const registerBotBlocks = () => {
    if (registered) return;
    registerTradeDefinition();
    registerPurchase();
    registerSell();
    registerRestart();
    registerAnalysis();
    registered = true;
};
