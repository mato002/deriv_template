type TTemplateConfig = {
    symbol: string;
    category: 'digits' | 'callput';
    tradeType: 'overunder' | 'matchesdiffers' | 'evenodd' | 'callputequal' | 'callput';
    purchaseType: 'DIGITOVER' | 'DIGITUNDER' | 'DIGITMATCH' | 'DIGITEVEN' | 'DIGITODD' | 'CALLE' | 'CALL';
    duration: number;
    barrier?: number;
    entryPoint?: number;
    alternateDirection?: boolean;
};

const RISK = {
    initialStake: 0.35,
    takeProfit: 2,
    stopLoss: 3,
    multiplier: 2,
    maximumStake: 2.8,
};

const IDS = {
    initialStake: 'matech_initial_stake',
    stake: 'matech_stake',
    martingale: 'matech_martingale_enabled',
    multiplier: 'matech_martingale_multiplier',
    maximumStake: 'matech_maximum_stake',
    takeProfit: 'matech_take_profit',
    stopLoss: 'matech_stop_loss',
    nextDirection: 'matech_next_direction',
};

const NAMES = {
    initialStake: 'Initial Stake',
    stake: 'Current Stake',
    martingale: 'Use Martingale Recovery',
    multiplier: 'Martingale Multiplier',
    maximumStake: 'Maximum Stake',
    takeProfit: 'Session Take Profit',
    stopLoss: 'Session Stop Loss',
    nextDirection: 'Next Direction',
};

const variable = (key: keyof typeof IDS) => `<variable id="${IDS[key]}">${NAMES[key]}</variable>`;

const getVariable = (key: keyof typeof IDS) =>
    `<block type="variables_get"><field name="VAR" id="${IDS[key]}">${NAMES[key]}</field></block>`;

const number = (value: number) => `<shadow type="math_number_positive"><field name="NUM">${value}</field></shadow>`;

const setVariable = (key: keyof typeof IDS, value: string) =>
    `<block type="variables_set"><field name="VAR" id="${IDS[key]}">${NAMES[key]}</field><value name="VALUE">${value}</value></block>`;

const appendNext = (block: string, next: string) => {
    const closing_tag = block.lastIndexOf('</block>');
    return `${block.slice(0, closing_tag)}<next>${next}</next>${block.slice(closing_tag)}`;
};

const chainBlocks = (blocks: string[]) =>
    blocks.reduceRight((next, block) => (next ? appendNext(block, next) : block), '');

const arithmetic = (operator: 'ADD' | 'MINUS' | 'MULTIPLY', first: string, second: string) =>
    `<block type="math_arithmetic"><field name="OP">${operator}</field><value name="A">${first}</value><value name="B">${second}</value></block>`;

const comparison = (operator: 'GT' | 'GTE' | 'LTE', first: string, second: string) =>
    `<block type="logic_compare"><field name="OP">${operator}</field><value name="A">${first}</value><value name="B">${second}</value></block>`;

const getRiskInitialization = () => [
    setVariable('initialStake', number(RISK.initialStake)),
    setVariable('stake', getVariable('initialStake')),
    setVariable('martingale', '<block type="logic_boolean"><field name="BOOL">TRUE</field></block>'),
    setVariable('multiplier', number(RISK.multiplier)),
    setVariable('maximumStake', number(RISK.maximumStake)),
    setVariable('takeProfit', number(RISK.takeProfit)),
    setVariable('stopLoss', number(RISK.stopLoss)),
];

const getStakeRecovery = () => {
    const increase_stake = setVariable(
        'stake',
        arithmetic('MULTIPLY', getVariable('stake'), getVariable('multiplier'))
    );
    const martingale_choice = `<block type="controls_if"><mutation else="1"></mutation>
        <value name="IF0">${getVariable('martingale')}</value>
        <statement name="DO0">${increase_stake}</statement>
        <statement name="ELSE">${setVariable('stake', getVariable('initialStake'))}</statement>
    </block>`;
    const loss_or_win = `<block type="controls_if"><mutation else="1"></mutation>
        <value name="IF0"><block type="contract_check_result"><field name="CHECK_RESULT">loss</field></block></value>
        <statement name="DO0">${martingale_choice}</statement>
        <statement name="ELSE">${setVariable('stake', getVariable('initialStake'))}</statement>
    </block>`;
    const maximum_guard = `<block type="controls_if">
        <value name="IF0">${comparison('GT', getVariable('stake'), getVariable('maximumStake'))}</value>
        <statement name="DO0">${setVariable('stake', getVariable('maximumStake'))}</statement>
    </block>`;

    return [loss_or_win, maximum_guard];
};

const printStopMessage = (message: string) =>
    `<block type="text_print"><value name="TEXT"><shadow type="text"><field name="TEXT">${message}</field></shadow></value></block>`;

const getStopCondition = () => {
    const take_profit_reached = comparison('GTE', '<block type="total_profit"></block>', getVariable('takeProfit'));
    const potential_loss = arithmetic('MINUS', '<block type="total_profit"></block>', getVariable('stake'));
    const stop_loss_reached = comparison(
        'LTE',
        potential_loss,
        `<block type="math_single"><field name="OP">NEG</field><value name="NUM">${getVariable('stopLoss')}</value></block>`
    );

    return `<block type="logic_operation"><field name="OP">OR</field><value name="A">${take_profit_reached}</value><value name="B">${stop_loss_reached}</value></block>`;
};

const createAfterPurchase = (config: TTemplateConfig) => {
    const continue_trading = config.alternateDirection
        ? appendNext(
              `<block type="variables_set"><field name="VAR" id="${IDS.nextDirection}">${NAMES.nextDirection}</field><value name="VALUE"><block type="logic_negate"><value name="BOOL">${getVariable('nextDirection')}</value></block></value></block>`,
              '<block type="trade_again"></block>'
          )
        : '<block type="trade_again"></block>';
    const stop_gate = `<block type="controls_if"><mutation else="1"></mutation>
        <value name="IF0">${getStopCondition()}</value>
        <statement name="DO0">${printStopMessage('Session limit reached. The bot stopped before placing another trade.')}</statement>
        <statement name="ELSE">${continue_trading}</statement>
    </block>`;

    return chainBlocks([...getStakeRecovery(), stop_gate]);
};

const createPurchase = (config: TTemplateConfig) => {
    if (config.alternateDirection) {
        return `<block type="controls_if"><mutation else="1"></mutation>
            <value name="IF0">${getVariable('nextDirection')}</value>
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

export const createFreeBotXml = (config: TTemplateConfig) => {
    const has_prediction = config.barrier !== undefined;
    const variables = [
        variable('initialStake'),
        variable('stake'),
        variable('martingale'),
        variable('multiplier'),
        variable('maximumStake'),
        variable('takeProfit'),
        variable('stopLoss'),
        ...(config.alternateDirection ? [variable('nextDirection')] : []),
    ].join('');
    const initial_values = chainBlocks([
        ...getRiskInitialization(),
        ...(config.alternateDirection
            ? [setVariable('nextDirection', '<block type="logic_boolean"><field name="BOOL">FALSE</field></block>')]
            : []),
    ]);
    const prediction = has_prediction
        ? `<mutation has_first_barrier="false" has_second_barrier="false" has_prediction="true"></mutation>
           <value name="PREDICTION">${number(config.barrier!)}</value>`
        : '<mutation has_first_barrier="false" has_second_barrier="false" has_prediction="false"></mutation>';
    const amount = getVariable('stake');

    return `<xml xmlns="http://www.w3.org/1999/xhtml" collection="false" is_dbot="true">
        <variables>${variables}</variables>
        <block type="trade_definition" x="32" y="24" deletable="false">
            <statement name="INITIALIZATION">${initial_values}</statement>
            <statement name="TRADE_OPTIONS">
                <block type="trade_definition_market" deletable="false" movable="false">
                    <field name="MARKET_LIST">synthetic_index</field>
                    <field name="SUBMARKET_LIST">random_index</field>
                    <field name="SYMBOL_LIST">${config.symbol}</field>
                    <next><block type="trade_definition_tradetype" deletable="false" movable="false">
                        <field name="TRADETYPECAT_LIST">${config.category}</field>
                        <field name="TRADETYPE_LIST">${config.tradeType}</field>
                        <next><block type="trade_definition_contracttype" deletable="false" movable="false">
                            <field name="TYPE_LIST">both</field>
                            <next><block type="trade_definition_candleinterval" deletable="false" movable="false">
                                <field name="CANDLEINTERVAL_LIST">60</field>
                                <next><block type="trade_definition_restartbuysell" deletable="false" movable="false">
                                    <field name="TIME_MACHINE_ENABLED">FALSE</field>
                                    <next><block type="trade_definition_restartonerror" deletable="false" movable="false">
                                        <field name="RESTARTONERROR">TRUE</field>
                                    </block></next>
                                </block></next>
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
        <block type="after_purchase" x="760" y="248"><statement name="AFTERPURCHASE_STACK">${createAfterPurchase(config)}</statement></block>
        <block type="before_purchase" x="32" y="576"><statement name="BEFOREPURCHASE_STACK">${createPurchase(config)}</statement></block>
    </xml>`;
};

const createBot = (config: TTemplateConfig) => ({
    description:
        'Loads with a $0.35 stake, $2 take-profit, $3 stop-loss, and capped x2 Martingale recovery (maximum stake $2.80). Edit the risk variables in the Bot Builder before running.',
    xml: createFreeBotXml(config),
});

export const MATECH_BOT_TEMPLATES = [
    {
        id: 'matech-c4-volt-guard',
        name: 'C4 Volt Guard',
        tag: 'OVER / UNDER',
        marketLabel: 'Volatility 10 (1s)',
        ...createBot({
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
        tag: 'RISE / FALL EQUALS',
        marketLabel: 'Volatility 10',
        ...createBot({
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
        tag: 'MATCH / DIFFER',
        marketLabel: 'Volatility 10',
        ...createBot({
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
        tag: 'ONLY UPS / DOWNS',
        marketLabel: 'Volatility 25',
        description:
            'Alternates Rise and Fall after every settled trade, with a $0.35 starting stake, $2 take-profit, $3 stop-loss, and capped x2 Martingale recovery (maximum stake $2.80).',
        xml: createFreeBotXml({
            symbol: 'R_25',
            category: 'callput',
            tradeType: 'callput',
            purchaseType: 'CALL',
            duration: 2,
            alternateDirection: true,
        }),
    },
];
