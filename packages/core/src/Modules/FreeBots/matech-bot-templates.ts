type TTemplateConfig = {
    symbol: string;
    category: string;
    tradeType: string;
    contractType: string;
    purchaseType: string;
    duration: number;
    durationUnit: 't' | 'm';
    candleInterval: number;
    barrier?: number;
    entryPoint?: number;
    alternateDirection?: boolean;
};

const variable = (id: string, name: string) => `<variable id="${id}">${name}</variable>`;
const getVariable = (id: string, name: string) =>
    `<block type="variables_get"><field name="VAR" id="${id}">${name}</field></block>`;
const number = (value: number) => `<block type="math_number"><field name="NUM">${value}</field></block>`;

const setVariable = (id: string, name: string, value: string) =>
    `<block type="variables_set"><field name="VAR" id="${id}">${name}</field><value name="VALUE">${value}</value></block>`;

const appendNext = (block: string, next: string) => {
    const outer_close = block.lastIndexOf('</block>');
    return `${block.slice(0, outer_close)}<next>${next}</next>${block.slice(outer_close)}`;
};

const createInitialization = (config: TTemplateConfig) => {
    const initializations = [
        setVariable('matech_initial_stake', 'Initial Stake', number(0.5)),
        setVariable('matech_stake', 'Stake', getVariable('matech_initial_stake', 'Initial Stake')),
        setVariable('matech_take_profit', 'Take Profit', number(5)),
        setVariable('matech_stop_loss', 'Stop Loss', number(5)),
        setVariable('matech_martingale', 'Martingale', number(1.67)),
        setVariable('matech_loss_counter', 'Loss Counter', number(0)),
        ...(config.entryPoint === undefined
            ? []
            : [setVariable('matech_entry_point', 'Entry Point', number(config.entryPoint))]),
        ...(config.alternateDirection
            ? [
                  setVariable(
                      'matech_next_direction',
                      'Next Direction',
                      '<block type="logic_boolean"><field name="BOOL">FALSE</field></block>'
                  ),
              ]
            : []),
        ...(config.barrier === undefined
            ? []
            : [setVariable('matech_prediction', 'Prediction', number(config.barrier))]),
        `<block type="set_strategy_parameter"><field name="PARAMETER">expected_profit</field><value name="VALUE">${getVariable('matech_take_profit', 'Take Profit')}</value></block>`,
        `<block type="set_strategy_parameter"><field name="PARAMETER">max_acceptable_loss</field><value name="VALUE">${getVariable('matech_stop_loss', 'Stop Loss')}</value></block>`,
    ];

    return initializations.reduceRight((next, current) => (next ? appendNext(current, next) : current), '');
};

const createPurchase = (config: TTemplateConfig) => {
    const purchase = `<block type="purchase"><field name="PURCHASE_TYPE">${config.purchaseType}</field></block>`;
    if (config.alternateDirection) {
        return `<block type="controls_if"><mutation else="1"></mutation>
          <value name="IF0">${getVariable('matech_next_direction', 'Next Direction')}</value>
          <statement name="DO0"><block type="purchase"><field name="PURCHASE_TYPE">RUNLOW</field></block></statement>
          <statement name="ELSE"><block type="purchase"><field name="PURCHASE_TYPE">RUNHIGH</field></block></statement>
        </block>`;
    }
    if (config.entryPoint === undefined) return purchase;
    return `<block type="controls_if">
      <value name="IF0"><block type="logic_compare"><field name="OP">EQ</field><value name="A"><block type="analysis_last_digit"></block></value><value name="B">${getVariable('matech_entry_point', 'Entry Point')}</value></block></value>
      <statement name="DO0">${purchase}</statement>
      <next><block type="wait_ticks"><field name="COUNT">1</field></block></next>
    </block>`;
};

const createRestart = (config: TTemplateConfig) => {
    const next_action = config.alternateDirection
        ? appendNext(
              setVariable(
                  'matech_next_direction',
                  'Next Direction',
                  `<block type="logic_negate"><value name="BOOL">${getVariable('matech_next_direction', 'Next Direction')}</value></block>`
              ),
              '<block type="trade_again"></block>'
          )
        : '<block type="trade_again"></block>';
    const win_stack = appendNext(
        setVariable('matech_stake', 'Stake', getVariable('matech_initial_stake', 'Initial Stake')),
        setVariable('matech_loss_counter', 'Loss Counter', number(0))
    );
    const loss_stack = appendNext(
        setVariable(
            'matech_stake',
            'Stake',
            `<block type="math_arithmetic"><field name="OP">MULTIPLY</field><value name="A">${getVariable('matech_stake', 'Stake')}</value><value name="B">${getVariable('matech_martingale', 'Martingale')}</value></block>`
        ),
        setVariable(
            'matech_loss_counter',
            'Loss Counter',
            `<block type="math_arithmetic"><field name="OP">ADD</field><value name="A">${getVariable('matech_loss_counter', 'Loss Counter')}</value><value name="B">${number(1)}</value></block>`
        )
    );
    return `
  <block type="max_loss"><field name="AMOUNT">5</field>
    <next><block type="pause_after_loss"><field name="COUNT">2</field>
      <next><block type="controls_if"><mutation else="1"></mutation>
        <value name="IF0"><block type="contract_check_result"><field name="CHECK_RESULT">win</field></block></value>
        <statement name="DO0">${win_stack}</statement>
        <statement name="ELSE">${loss_stack}</statement>
        <next>${next_action}</next>
      </block>
    </next></block>
  </next></block>`;
};

export const createMatechBotXml = (config: TTemplateConfig) => {
    const variables = [
        variable('matech_initial_stake', 'Initial Stake'),
        variable('matech_stake', 'Stake'),
        variable('matech_take_profit', 'Take Profit'),
        variable('matech_stop_loss', 'Stop Loss'),
        variable('matech_martingale', 'Martingale'),
        variable('matech_loss_counter', 'Loss Counter'),
        ...(config.entryPoint === undefined ? [] : [variable('matech_entry_point', 'Entry Point')]),
        ...(config.alternateDirection ? [variable('matech_next_direction', 'Next Direction')] : []),
        ...(config.barrier === undefined ? [] : [variable('matech_prediction', 'Prediction')]),
    ].join('');
    const amount = `<value name="AMOUNT">${getVariable('matech_stake', 'Stake')}</value>`;
    const prediction =
        config.barrier === undefined
            ? `<field name="BARRIER"></field>`
            : `<value name="PREDICTION">${getVariable('matech_prediction', 'Prediction')}</value><value name="BARRIER">${getVariable('matech_prediction', 'Prediction')}</value>`;

    return `
<xml xmlns="https://developers.google.com/blockly/xml">
  <variables>${variables}</variables>
  <block type="trade_definition" id="matech_trade_root" x="32" y="24" deletable="false">
    <field name="MARKET">synthetic_index</field><field name="SUBMARKET">random_index</field><field name="SYMBOL">${config.symbol}</field>
    <field name="TRADE_CATEGORY">${config.category}</field><field name="TRADE_TYPE">${config.tradeType}</field><field name="CONTRACT_TYPE">${config.contractType}</field>
    <field name="CANDLE_INTERVAL">${config.candleInterval}</field><field name="RESTART_ON_ERROR">FALSE</field><field name="RESTART_LAST_TRADE">TRUE</field>
    <statement name="INITIALIZATION">${createInitialization(config)}</statement>
    <statement name="TRADE_OPTIONS"><block type="trade_options"><field name="DURATION">${config.duration}</field><field name="DURATION_UNIT">${config.durationUnit}</field>${amount}<field name="CURRENCY">USD</field>${prediction}</block></statement>
  </block>
  <block type="purchase_conditions" id="matech_purchase_root" x="32" y="880" deletable="false"><statement name="PURCHASE_LOGIC">${createPurchase(config)}</statement></block>
  <block type="sell_conditions" id="matech_sell_root" x="32" y="1080" deletable="false"></block>
  <block type="restart_conditions" id="matech_restart_root" x="900" y="24" deletable="false"><statement name="RESTART_LOGIC">${createRestart(config)}</statement></block>
</xml>`.trim();
};

export const MATECH_BOT_TEMPLATES = [
    {
        id: 'matech-c4-volt-guard',
        name: 'Arrow Trader C4 Volt Guard',
        description: 'Digit Under 5 on Volatility 10 (1s), with editable take-profit, loss limit and restart blocks.',
        tag: 'OVER / UNDER',
        marketLabel: 'Volatility 10 (1s)',
        xml: createMatechBotXml({
            symbol: '1HZ10V',
            category: 'digits',
            tradeType: 'overunder',
            contractType: 'DIGITUNDER',
            purchaseType: 'DIGITUNDER',
            duration: 1,
            durationUnit: 't',
            candleInterval: 120,
            barrier: 5,
        }),
    },
    {
        id: 'matech-rise-equals-predictor',
        name: 'Arrow Trader Rise Equals Predictor',
        description: 'Rise Equals on Volatility 10 with a configurable stake, stop and take-profit plan.',
        tag: 'RISE / FALL EQUALS',
        marketLabel: 'Volatility 10',
        xml: createMatechBotXml({
            symbol: 'R_10',
            category: 'callput',
            tradeType: 'risefallequals',
            contractType: 'CALLE',
            purchaseType: 'CALLE',
            duration: 1,
            durationUnit: 't',
            candleInterval: 60,
        }),
    },
    {
        id: 'matech-sniper-entry-point',
        name: 'Arrow Trader Sniper Entry Point',
        description: 'Waits for the configured entry digit, then buys a one-tick Digit Match contract.',
        tag: 'MATCH / DIFFER',
        marketLabel: 'Volatility 10',
        xml: createMatechBotXml({
            symbol: 'R_10',
            category: 'digits',
            tradeType: 'matchesdiffers',
            contractType: 'DIGITMATCH',
            purchaseType: 'DIGITMATCH',
            duration: 1,
            durationUnit: 't',
            candleInterval: 60,
            barrier: 5,
            entryPoint: 5,
        }),
    },
    {
        id: 'matech-only-up-down-recovery',
        name: 'Arrow Trader Only Up/Down Recovery',
        description:
            'Alternates Only Ups and Only Downs on Volatility 25, with editable stake recovery and loss limits.',
        tag: 'ONLY UPS / DOWNS',
        marketLabel: 'Volatility 25',
        xml: createMatechBotXml({
            symbol: 'R_25',
            category: 'runhighlow',
            tradeType: 'runhighlow',
            contractType: 'BOTH',
            purchaseType: 'RUNHIGH',
            duration: 2,
            durationUnit: 't',
            candleInterval: 60,
            alternateDirection: true,
        }),
    },
];
