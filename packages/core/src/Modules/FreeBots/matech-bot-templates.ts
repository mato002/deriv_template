type TTemplateConfig = {
    symbol: string;
    category: 'digits' | 'callput';
    tradeType: 'overunder' | 'matchesdiffers' | 'callputequal' | 'callput';
    purchaseType: 'DIGITUNDER' | 'DIGITMATCH' | 'CALLE' | 'CALL';
    duration: number;
    barrier?: number;
    entryPoint?: number;
    alternateDirection?: boolean;
};

const variable = (id: string, name: string) => `<variable id="${id}">${name}</variable>`;

const getVariable = (id: string, name: string) =>
    `<block type="variables_get"><field name="VAR" id="${id}">${name}</field></block>`;

const number = (value: number) => `<shadow type="math_number_positive"><field name="NUM">${value}</field></shadow>`;

const setVariable = (id: string, name: string, value: string) =>
    `<block type="variables_set"><field name="VAR" id="${id}">${name}</field><value name="VALUE">${value}</value></block>`;

const appendNext = (block: string, next: string) => {
    const closing_tag = block.lastIndexOf('</block>');
    return `${block.slice(0, closing_tag)}<next>${next}</next>${block.slice(closing_tag)}`;
};

const createPurchase = (config: TTemplateConfig) => {
    if (config.alternateDirection) {
        return `<block type="controls_if"><mutation else="1"></mutation>
            <value name="IF0">${getVariable('matech_next_direction', 'Next Direction')}</value>
            <statement name="DO0"><block type="purchase"><field name="PURCHASE_LIST">PUT</field></block></statement>
            <statement name="ELSE"><block type="purchase"><field name="PURCHASE_LIST">CALL</field></block></statement>
        </block>`;
    }
    const purchase = `<block type="purchase"><field name="PURCHASE_LIST">${config.purchaseType}</field></block>`;
    if (config.entryPoint === undefined) return purchase;

    return `<block type="controls_if">
        <value name="IF0"><block type="logic_compare"><field name="OP">EQ</field>
            <value name="A"><block type="last_digit"></block></value>
            <value name="B">${number(config.entryPoint)}</value>
        </block></value>
        <statement name="DO0">${purchase}</statement>
    </block>`;
};

const createAfterPurchase = (config: TTemplateConfig) => {
    if (!config.alternateDirection) return '<block type="trade_again"></block>';

    const increase_stake = setVariable(
        'matech_stake',
        'Stake',
        `<block type="math_arithmetic"><field name="OP">MULTIPLY</field>
            <value name="A">${getVariable('matech_stake', 'Stake')}</value>
            <value name="B">${number(1.67)}</value>
        </block>`
    );
    const reset_stake = setVariable('matech_stake', 'Stake', getVariable('matech_initial_stake', 'Initial Stake'));
    const update_stake = `<block type="controls_if"><mutation else="1"></mutation>
        <value name="IF0"><block type="contract_check_result"><field name="CHECK_RESULT">loss</field></block></value>
        <statement name="DO0">${increase_stake}</statement>
        <statement name="ELSE">${reset_stake}</statement>
    </block>`;
    const toggle_direction = setVariable(
        'matech_next_direction',
        'Next Direction',
        `<block type="logic_negate"><value name="BOOL">${getVariable('matech_next_direction', 'Next Direction')}</value></block>`
    );

    return appendNext(appendNext(update_stake, toggle_direction), '<block type="trade_again"></block>');
};

const createMatechBotXml = (config: TTemplateConfig) => {
    const has_prediction = config.barrier !== undefined;
    const variables = config.alternateDirection
        ? `${variable('matech_initial_stake', 'Initial Stake')}${variable('matech_stake', 'Stake')}${variable('matech_next_direction', 'Next Direction')}`
        : '';
    const initial_values = config.alternateDirection
        ? appendNext(
              setVariable('matech_initial_stake', 'Initial Stake', number(0.5)),
              appendNext(
                  setVariable('matech_stake', 'Stake', getVariable('matech_initial_stake', 'Initial Stake')),
                  setVariable(
                      'matech_next_direction',
                      'Next Direction',
                      '<block type="logic_boolean"><field name="BOOL">FALSE</field></block>'
                  )
              )
          )
        : '';
    const amount = config.alternateDirection ? getVariable('matech_stake', 'Stake') : number(0.5);
    const prediction = has_prediction
        ? `<mutation has_first_barrier="false" has_second_barrier="false" has_prediction="true"></mutation>
           <value name="PREDICTION">${number(config.barrier!)}</value>`
        : '<mutation has_first_barrier="false" has_second_barrier="false" has_prediction="false"></mutation>';
    const after_purchase = createAfterPurchase(config);

    return `<xml xmlns="http://www.w3.org/1999/xhtml" collection="false" is_dbot="true">
        <variables>${variables}</variables>
        <block type="trade_definition" x="32" y="24" deletable="false">
            ${initial_values ? `<statement name="INITIALIZATION">${initial_values}</statement>` : ''}
            <statement name="TRADE_OPTIONS">
                <block type="trade_definition_market" deletable="false" movable="false">
                    <field name="MARKET_LIST">synthetic_index</field>
                    <field name="SUBMARKET_LIST">random_index</field>
                    <field name="SYMBOL_LIST">${config.symbol}</field>
                    <next><block type="trade_definition_tradetype" deletable="false" movable="false">
                        <field name="TRADETYPECAT_LIST">${config.category}</field>
                        <field name="TRADETYPE_LIST">${config.tradeType}</field>
                        <next><block type="trade_definition_contracttype" deletable="false" movable="false">
                            <field name="TYPE_LIST">BOTH</field>
                            <next><block type="trade_definition_candleinterval" deletable="false" movable="false">
                                <field name="CANDLEINTERVAL_LIST">60</field>
                            </block></next>
                        </block></next>
                    </block></next>
                </block>
            </statement>
            <statement name="SUBMARKET"><block type="trade_definition_tradeoptions">
                ${prediction}
                <field name="DURATIONTYPE_LIST">t</field>
                <field name="CURRENCY_LIST">USD</field>
                <value name="DURATION">${number(config.duration)}</value>
                <value name="AMOUNT">${amount}</value>
                <field name="AMOUNT_LIMITS"></field>
            </block></statement>
        </block>
        <block type="during_purchase" x="760" y="24"><statement name="DURING_PURCHASE_STACK">
            <block type="controls_if"><value name="IF0"><block type="check_sell"></block></value></block>
        </statement></block>
        <block type="after_purchase" x="760" y="248"><statement name="AFTERPURCHASE_STACK">${after_purchase}</statement></block>
        <block type="before_purchase" x="32" y="576"><statement name="BEFOREPURCHASE_STACK">${createPurchase(config)}</statement></block>
    </xml>`;
};

export const MATECH_BOT_TEMPLATES = [
    {
        id: 'matech-c4-volt-guard',
        name: 'C4 Volt Guard',
        description: 'A one-tick Digit Under 5 starter bot on Volatility 10 (1s).',
        tag: 'OVER / UNDER',
        marketLabel: 'Volatility 10 (1s)',
        xml: createMatechBotXml({
            symbol: '1HZ10V',
            category: 'digits',
            tradeType: 'overunder',
            purchaseType: 'DIGITUNDER',
            duration: 1,
            barrier: 5,
        }),
    },
    {
        id: 'matech-rise-equals-predictor',
        name: 'Rise Equals Predictor',
        description: 'A one-tick Rise Equals starter bot on Volatility 10.',
        tag: 'RISE / FALL EQUALS',
        marketLabel: 'Volatility 10',
        xml: createMatechBotXml({
            symbol: 'R_10',
            category: 'callput',
            tradeType: 'callputequal',
            purchaseType: 'CALLE',
            duration: 1,
        }),
    },
    {
        id: 'matech-sniper-entry-point',
        name: 'Sniper Entry Point',
        description: 'Waits for the last digit 5, then buys a one-tick Digit Match contract.',
        tag: 'MATCH / DIFFER',
        marketLabel: 'Volatility 10',
        xml: createMatechBotXml({
            symbol: 'R_10',
            category: 'digits',
            tradeType: 'matchesdiffers',
            purchaseType: 'DIGITMATCH',
            duration: 1,
            barrier: 5,
            entryPoint: 5,
        }),
    },
    {
        id: 'matech-only-up-down-recovery',
        name: 'Only Up/Down Recovery',
        description:
            'Alternates Rise and Fall on Volatility 25, increasing stake after losses and resetting after wins.',
        tag: 'ONLY UPS / DOWNS',
        marketLabel: 'Volatility 25',
        xml: createMatechBotXml({
            symbol: 'R_25',
            category: 'callput',
            tradeType: 'callput',
            purchaseType: 'CALL',
            duration: 2,
            alternateDirection: true,
        }),
    },
];
