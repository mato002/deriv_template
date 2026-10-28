import * as Blockly from 'blockly';

import {
    CANDLE_INTERVALS,
    DURATION_UNITS,
    MARKETS,
    PURCHASE_CHOICES,
    TRADE_CATEGORIES,
    dropdownPairs,
    getContracts,
    getSubmarkets,
    getSymbols,
    getTradeTypes,
} from '../Constants';

const COLOURS = {
    trade: '#0e5678',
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
            this.appendDummyInput().appendField('1. Trade parameters');
            this.appendStatementInput('TRADE_OPTIONS');
            this.appendDummyInput().appendField('Run once at start:');
            this.appendStatementInput('INITIALIZATION');
            this.appendDummyInput().appendField('Trade options:');
            this.appendStatementInput('SUBMARKET');
            this.setColour(COLOURS.trade);
            this.setTooltip('Defines market, trade type, and contract settings.');
            // This is the fixed settings container. Leaving it movable means an
            // imperfect field click can drag the entire connected parameter stack.
            this.setMovable(false);
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.trade_definition_market = {
        init() {
            this.appendDummyInput()
                .appendField('Market:')
                .appendField(field('MARKET_LIST', dropdownPairs(MARKETS), 'synthetic_index'), 'MARKET_LIST')
                .appendField('>')
                .appendField(
                    new Blockly.FieldDropdown(() =>
                        dropdownPairs(getSubmarkets(String(this.getFieldValue('MARKET_LIST') || 'synthetic_index')))
                    ),
                    'SUBMARKET_LIST'
                )
                .appendField('>')
                .appendField(
                    new Blockly.FieldDropdown(() =>
                        dropdownPairs(
                            getSymbols(
                                String(this.getFieldValue('MARKET_LIST') || 'synthetic_index'),
                                String(this.getFieldValue('SUBMARKET_LIST') || 'random_index')
                            )
                        )
                    ),
                    'SYMBOL_LIST'
                );
            this.appendDummyInput()
                .appendField('Alternate continuous indices')
                .appendField(new Blockly.FieldCheckbox('FALSE'), 'ROTATE_SYMBOLS')
                .appendField('every')
                .appendField(new Blockly.FieldNumber(1, 1, 100, 1), 'ROTATE_EVERY')
                .appendField('run(s)');
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(COLOURS.trade);
            this.setMovable(false);
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.trade_definition_tradetype = {
        init() {
            this.appendDummyInput()
                .appendField('Trade Type:')
                .appendField(
                    field('TRADETYPECAT_LIST', dropdownPairs(TRADE_CATEGORIES), 'callput'),
                    'TRADETYPECAT_LIST'
                )
                .appendField('>')
                .appendField(
                    new Blockly.FieldDropdown(() =>
                        dropdownPairs(
                            getTradeTypes(String(this.getFieldValue('TRADETYPECAT_LIST') || 'callput')).map(item => ({
                                text: item.text,
                                value: item.value,
                            }))
                        )
                    ),
                    'TRADETYPE_LIST'
                );
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(COLOURS.trade);
            this.setMovable(false);
            this.setDeletable(false);
        },
        onchange() {
            if (this.getFieldValue('TRADETYPECAT_LIST') !== 'runhighlow') return;
            if (this.getFieldValue('TRADETYPE_LIST') !== 'runhighlow') {
                this.setFieldValue('runhighlow', 'TRADETYPE_LIST');
            }
            const contract_type = this.getNextBlock();
            if (
                contract_type?.type === 'trade_definition_contracttype' &&
                contract_type.getFieldValue('TYPE_LIST') !== 'BOTH'
            ) {
                contract_type.setFieldValue('BOTH', 'TYPE_LIST');
            }
            const options = this.getRootBlock()?.getInputTargetBlock('SUBMARKET');
            if (
                options?.type === 'trade_definition_tradeoptions' &&
                options.getFieldValue('DURATIONTYPE_LIST') !== 't'
            ) {
                options.setFieldValue('t', 'DURATIONTYPE_LIST');
            }
        },
    };

    Blockly.Blocks.trade_definition_contracttype = {
        init() {
            this.appendDummyInput()
                .appendField('Contract Type:')
                .appendField(
                    new Blockly.FieldDropdown(() =>
                        dropdownPairs(
                            getContracts(
                                String(this.getPreviousBlock()?.getFieldValue('TRADETYPECAT_LIST') || 'callput'),
                                String(this.getPreviousBlock()?.getFieldValue('TRADETYPE_LIST') || 'risefall')
                            )
                        )
                    ),
                    'TYPE_LIST'
                );
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(COLOURS.trade);
            this.setMovable(false);
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.trade_definition_candleinterval = {
        init() {
            this.appendDummyInput()
                .appendField('Default candle interval:')
                .appendField(
                    field('CANDLEINTERVAL_LIST', dropdownPairs(CANDLE_INTERVALS), '60'),
                    'CANDLEINTERVAL_LIST'
                );
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(COLOURS.trade);
            this.setMovable(false);
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.trade_definition_restartbuysell = {
        init() {
            this.appendDummyInput()
                .appendField('Restart buy/sell on error (disable for better performance):')
                .appendField(new Blockly.FieldCheckbox('FALSE'), 'TIME_MACHINE_ENABLED');
            this.setPreviousStatement(true);
            this.setNextStatement(true);
            this.setColour(COLOURS.trade);
            this.setMovable(false);
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.trade_definition_restartonerror = {
        init() {
            this.appendDummyInput()
                .appendField('Restart last trade on error (bot ignores the unsuccessful trade):')
                .appendField(new Blockly.FieldCheckbox('TRUE'), 'RESTARTONERROR');
            this.setPreviousStatement(true);
            this.setColour(COLOURS.trade);
            this.setMovable(false);
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.trade_definition_tradeoptions = {
        init() {
            this.appendDummyInput()
                .appendField('Duration:')
                .appendField(
                    new Blockly.FieldDropdown(() => {
                        // This callback is an arrow function, so `this` is the
                        // custom block from `init`, not the dropdown field.
                        const market = this.getRootBlock()?.getInputTargetBlock('TRADE_OPTIONS');
                        const trade_type = market?.getNextBlock();
                        const units =
                            trade_type?.getFieldValue('TRADETYPECAT_LIST') === 'runhighlow'
                                ? DURATION_UNITS.filter(unit => unit.value === 't')
                                : DURATION_UNITS;
                        return dropdownPairs(units);
                    }),
                    'DURATIONTYPE_LIST'
                );
            this.appendValueInput('DURATION').setCheck('Number');
            this.appendDummyInput()
                .appendField('Stake:')
                .appendField(new Blockly.FieldDropdown([['USD', 'USD']]), 'CURRENCY_LIST');
            this.appendValueInput('AMOUNT').setCheck('Number');
            this.appendDummyInput().appendField('Prediction / barrier:');
            this.appendValueInput('PREDICTION').setCheck('Number');
            this.appendValueInput('BARRIER').setCheck('Number');
            this.appendValueInput('SECOND_BARRIER').setCheck('Number');
            this.setInputsInline(true);
            this.setPreviousStatement(true);
            this.setColour(COLOURS.trade);
            this.setTooltip('Deriv-compatible trade duration, stake, prediction, and barrier options.');
        },
    };

    Blockly.Blocks.trade_definition_accumulator = {
        init() {
            this.appendDummyInput()
                .appendField('Growth rate:')
                .appendField(
                    new Blockly.FieldDropdown([
                        ['1%', '0.01'],
                        ['2%', '0.02'],
                        ['3%', '0.03'],
                        ['4%', '0.04'],
                        ['5%', '0.05'],
                    ]),
                    'GROWTHRATE_LIST'
                );
            this.appendDummyInput()
                .appendField('Stake:')
                .appendField(new Blockly.FieldDropdown([['USD', 'USD']]), 'CURRENCY_LIST');
            this.appendValueInput('AMOUNT').setCheck('Number');
            this.appendDummyInput().appendField('Optional accumulator limits:');
            this.appendStatementInput('ACCUMULATOR_PARAMS');
            this.setPreviousStatement(true);
            this.setColour(COLOURS.trade);
            this.setTooltip(
                'Accumulator stake, growth rate, and optional take-profit limit. Availability depends on the selected market.'
            );
        },
    };

    Blockly.Blocks.accumulator_take_profit = {
        init() {
            this.appendDummyInput().appendField('Take profit at');
            this.appendValueInput('AMOUNT').setCheck('Number');
            this.setPreviousStatement(true);
            this.setColour(COLOURS.trade);
            this.setTooltip('Sell an accumulator when its profit reaches this amount.');
        },
    };

    Blockly.Blocks.trade_definition_multiplier = {
        init() {
            this.appendDummyInput()
                .appendField('Multiplier:')
                .appendField(
                    new Blockly.FieldDropdown(
                        ['1', '2', '3', '5', '10', '20', '50', '100', '200', '500', '1000'].map(value => [value, value])
                    ),
                    'MULTIPLIERTYPE_LIST'
                );
            this.appendDummyInput()
                .appendField('Stake:')
                .appendField(new Blockly.FieldDropdown([['USD', 'USD']]), 'CURRENCY_LIST');
            this.appendValueInput('AMOUNT').setCheck('Number');
            this.appendDummyInput().appendField('Optional limits:');
            this.appendStatementInput('MULTIPLIER_PARAMS');
            this.setPreviousStatement(true);
            this.setColour(COLOURS.trade);
            this.setTooltip('Multiplier size, stake, and optional stop-loss or take-profit limits.');
        },
    };

    const registerMultiplierLimit = (type: 'multiplier_stop_loss' | 'multiplier_take_profit', label: string) => {
        Blockly.Blocks[type] = {
            init() {
                this.appendDummyInput().appendField(label);
                this.appendValueInput('AMOUNT').setCheck('Number');
                this.setPreviousStatement(true);
                this.setColour(COLOURS.trade);
            },
        };
    };

    registerMultiplierLimit('multiplier_stop_loss', 'Stop loss');
    registerMultiplierLimit('multiplier_take_profit', 'Take profit');

    Blockly.Blocks.math_number_positive = {
        init() {
            this.appendDummyInput().appendField(new Blockly.FieldNumber(1, 0), 'NUM');
            this.setOutput(true, 'Number');
            this.setColour('#5c68a6');
        },
    };

    Blockly.Blocks.trade_options = {
        init() {
            this.appendDummyInput()
                .appendField('Duration:')
                .appendField(field('DURATION_UNIT', dropdownPairs(DURATION_UNITS), 't'), 'DURATION_UNIT')
                .appendField(new Blockly.FieldNumber(1, 1, 1000), 'DURATION')
                .appendField('Stake:')
                .appendField(new Blockly.FieldDropdown([['USD', 'USD']]), 'CURRENCY')
                .appendField(new Blockly.FieldNumber(1, 0.35, 50000, 0.01), 'AMOUNT')
                .appendField('Prediction:')
                .appendField(new Blockly.FieldTextInput(''), 'BARRIER');
            this.setPreviousStatement(true, 'TradeOptions');
            this.setNextStatement(true, 'TradeOptions');
            this.setColour(COLOURS.trade);
            this.setTooltip('Duration, stake and optional barrier or digit prediction.');
        },
    };
};

const registerDerivStrategyRoots = () => {
    Blockly.Blocks.before_purchase = {
        init() {
            this.appendDummyInput().appendField('2. Purchase conditions');
            this.appendStatementInput('BEFOREPURCHASE_STACK');
            this.setColour(COLOURS.purchase);
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.during_purchase = {
        init() {
            this.appendDummyInput().appendField('3. Sell conditions');
            this.appendStatementInput('DURING_PURCHASE_STACK').appendField('if Sell is available then');
            this.setColour(COLOURS.sell);
            this.setDeletable(false);
        },
    };

    Blockly.Blocks.check_sell = {
        init() {
            this.appendDummyInput().appendField('Sell is available');
            this.setOutput(true, 'Boolean');
            this.setColour(COLOURS.sell);
            this.setTooltip('True only when Deriv says the open contract can be sold.');
        },
    };

    Blockly.Blocks.after_purchase = {
        init() {
            this.appendDummyInput().appendField('4. Restart trading conditions');
            this.appendStatementInput('AFTERPURCHASE_STACK');
            this.setColour(COLOURS.restart);
            this.setDeletable(false);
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
                .appendField(field('PURCHASE_LIST', dropdownPairs(PURCHASE_CHOICES), 'CALL'), 'PURCHASE_LIST');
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

    Blockly.Blocks.pause_after_loss = {
        init() {
            this.appendDummyInput()
                .appendField('After a loss, wait')
                .appendField(new Blockly.FieldNumber(10, 1, 1000, 1), 'COUNT')
                .appendField('ticks');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.restart);
            this.setTooltip('Wait for the selected number of new market ticks only after the previous contract loses.');
        },
    };

    Blockly.Blocks.contract_check_result = {
        init() {
            this.appendDummyInput()
                .appendField('Last trade result is')
                .appendField(
                    new Blockly.FieldDropdown([
                        ['Win', 'win'],
                        ['Loss', 'loss'],
                    ]),
                    'CHECK_RESULT'
                );
            this.setOutput(true, 'Boolean');
            this.setColour(COLOURS.restart);
        },
    };

    Blockly.Blocks.read_details = {
        init() {
            this.appendDummyInput()
                .appendField('Last contract detail')
                .appendField(
                    new Blockly.FieldDropdown([
                        ['Deal reference', '1'],
                        ['Purchase price', '2'],
                        ['Payout', '3'],
                        ['Profit', '4'],
                        ['Contract type', '5'],
                        ['Entry time', '6'],
                        ['Entry spot', '7'],
                        ['Exit time', '8'],
                        ['Exit spot', '9'],
                        ['Barrier', '10'],
                        ['Result', '11'],
                    ]),
                    'DETAIL_INDEX'
                );
            this.setOutput(true, null);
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

    Blockly.Blocks.analysis_digit_frequency = {
        init() {
            this.appendDummyInput()
                .appendField('Digit')
                .appendField(new Blockly.FieldNumber(6, 0, 9, 1), 'DIGIT')
                .appendField('frequency over last')
                .appendField(new Blockly.FieldNumber(100, 1, 200, 1), 'WINDOW')
                .appendField('ticks (%)');
            this.setOutput(true, 'Number');
            this.setColour(COLOURS.analysis);
            this.setTooltip(
                'Percentage of the most recent ticks whose last digit matches the selected digit. Uses available ticks up to the window size.'
            );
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

    Blockly.Blocks.tick = {
        init() {
            this.appendDummyInput().appendField('Last tick');
            this.setOutput(true, 'Number');
            this.setColour(COLOURS.analysis);
        },
    };

    Blockly.Blocks.tick_string = {
        init() {
            this.appendDummyInput().appendField('Last tick as text');
            this.setOutput(true, 'String');
            this.setColour(COLOURS.analysis);
        },
    };

    Blockly.Blocks.last_digit = {
        init() {
            this.appendDummyInput().appendField('Last digit');
            this.setOutput(true, 'Number');
            this.setColour(COLOURS.analysis);
        },
    };

    Blockly.Blocks.check_direction = {
        init() {
            this.appendDummyInput()
                .appendField('Direction is')
                .appendField(
                    new Blockly.FieldDropdown([
                        ['Rise', 'rise'],
                        ['Fall', 'fall'],
                        ['No change', ''],
                    ]),
                    'CHECK_DIRECTION'
                );
            this.setOutput(true, 'Boolean');
            this.setColour(COLOURS.analysis);
        },
    };

    Blockly.Blocks.ticks = {
        init() {
            this.appendDummyInput().appendField('Recent tick values');
            this.setOutput(true, 'Array');
            this.setColour(COLOURS.analysis);
        },
    };

    Blockly.Blocks.ticks_string = {
        init() {
            this.appendDummyInput().appendField('Recent ticks as text');
            this.setOutput(true, 'String');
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
                .appendField(new Blockly.FieldDropdown([['blue', 'blue'], ['green', 'green'], ['red', 'red'], ['yellow', 'yellow']]), 'COLOR')
                .appendField('with sound')
                .appendField(new Blockly.FieldDropdown([['Silent', 'silent'], ['Chime', 'chime'], ['Alert', 'alert']]), 'SOUND')
                .appendField(new Blockly.FieldTextInput('Custom notification'), 'MESSAGE');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.notify);
        },
    };

    Blockly.Blocks.trade_metric = {
        init() {
            this.appendDummyInput()
                .appendField('Trading result')
                .appendField(new Blockly.FieldDropdown([
                    ['Total profit/loss', 'profit'],
                    ['Total stake', 'total_stake'],
                    ['Total payout', 'total_payout'],
                    ['Number of runs', 'runs'],
                    ['Contracts won', 'won'],
                    ['Contracts lost', 'lost'],
                    ['Last contract profit', 'last_profit'],
                ]), 'METRIC');
            this.setOutput(true, 'Number');
            this.setColour(COLOURS.analysis);
            this.setTooltip('Read a live session metric for use in purchase and restart conditions.');
        },
    };

    Blockly.Blocks.strategy_parameter = {
        init() {
            this.appendDummyInput()
                .appendField('Strategy value')
                .appendField(new Blockly.FieldDropdown([
                    ['Initial amount', 'initial_amount'],
                    ['Win amount', 'win_amount'],
                    ['Expected profit', 'expected_profit'],
                    ['Max acceptable loss', 'max_acceptable_loss'],
                ]), 'PARAMETER');
            this.setOutput(true, 'Number');
            this.setColour(COLOURS.utility);
        },
    };

    Blockly.Blocks.set_strategy_parameter = {
        init() {
            this.appendDummyInput()
                .appendField('Set strategy value')
                .appendField(new Blockly.FieldDropdown([
                    ['Initial amount', 'initial_amount'],
                    ['Win amount', 'win_amount'],
                    ['Expected profit', 'expected_profit'],
                    ['Max acceptable loss', 'max_acceptable_loss'],
                ]), 'PARAMETER');
            this.appendValueInput('VALUE').setCheck('Number');
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COLOURS.utility);
            this.setTooltip('Set a reusable strategy amount. Expected profit and max acceptable loss also stop the bot when reached.');
        },
    };

    Blockly.Blocks.next_trade_condition = {
        init() {
            this.appendDummyInput()
                .appendField('Next trade condition')
                .appendField(new Blockly.FieldDropdown([
                    ['Even', 'even'], ['Odd', 'odd'], ['Win', 'win'], ['Loss', 'loss'],
                ]), 'CONDITION');
            this.setOutput(true, 'String');
            this.setColour(COLOURS.purchase);
            this.setTooltip('A condition value that can be stored in a variable and compared in your strategy.');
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
    registerDerivStrategyRoots();
    registered = true;
};
