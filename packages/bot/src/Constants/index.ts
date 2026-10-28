export type TSymbolOption = { text: string; value: string };

export type TSubmarket = { name: string; value: string; symbols: TSymbolOption[] };

export type TMarket = { name: string; value: string; submarkets: TSubmarket[] };
export type TDerivSymbol = {
    symbol: string;
    display_name?: string;
    market?: string;
    submarket?: string;
};

let deriv_symbol_catalog: TDerivSymbol[] | null = null;

export const setDerivSymbolCatalog = (symbols: TDerivSymbol[]) => {
    deriv_symbol_catalog = symbols;
};

export const MARKETS: TMarket[] = [
    {
        name: 'Derived',
        value: 'synthetic_index',
        submarkets: [
            {
                name: 'Continuous Indices',
                value: 'random_index',
                symbols: [
                    { text: 'Volatility 10 Index', value: 'R_10' },
                    { text: 'Volatility 25 Index', value: 'R_25' },
                    { text: 'Volatility 50 Index', value: 'R_50' },
                    { text: 'Volatility 75 Index', value: 'R_75' },
                    { text: 'Volatility 100 Index', value: 'R_100' },
                    { text: 'Volatility 10 (1s) Index', value: '1HZ10V' },
                    { text: 'Volatility 15 (1s) Index', value: '1HZ15V' },
                    { text: 'Volatility 25 (1s) Index', value: '1HZ25V' },
                    { text: 'Volatility 30 (1s) Index', value: '1HZ30V' },
                    { text: 'Volatility 50 (1s) Index', value: '1HZ50V' },
                    { text: 'Volatility 75 (1s) Index', value: '1HZ75V' },
                    { text: 'Volatility 90 (1s) Index', value: '1HZ90V' },
                    { text: 'Volatility 100 (1s) Index', value: '1HZ100V' },
                    { text: 'Volatility 150 (1s) Index', value: '1HZ150V' },
                    { text: 'Volatility 200 (1s) Index', value: '1HZ200V' },
                    { text: 'Volatility 250 (1s) Index', value: '1HZ250V' },
                    { text: 'Volatility 300 (1s) Index', value: '1HZ300V' },
                ],
            },
            {
                name: 'Crash/Boom',
                value: 'crash_index',
                symbols: [
                    { text: 'Crash 300 Index', value: 'CRASH300N' },
                    { text: 'Crash 500 Index', value: 'CRASH500' },
                    { text: 'Crash 1000 Index', value: 'CRASH1000' },
                    { text: 'Boom 300 Index', value: 'BOOM300N' },
                    { text: 'Boom 500 Index', value: 'BOOM500' },
                    { text: 'Boom 1000 Index', value: 'BOOM1000' },
                ],
            },
            {
                name: 'Jump Indices',
                value: 'jump_index',
                symbols: [
                    { text: 'Jump 10 Index', value: 'JD10' },
                    { text: 'Jump 25 Index', value: 'JD25' },
                    { text: 'Jump 50 Index', value: 'JD50' },
                    { text: 'Jump 75 Index', value: 'JD75' },
                    { text: 'Jump 100 Index', value: 'JD100' },
                ],
            },
        ],
    },
    {
        name: 'Forex',
        value: 'forex',
        submarkets: [
            {
                name: 'Major Pairs',
                value: 'major_pairs',
                symbols: [
                    { text: 'AUD/USD', value: 'frxAUDUSD' },
                    { text: 'EUR/USD', value: 'frxEURUSD' },
                    { text: 'GBP/USD', value: 'frxGBPUSD' },
                    { text: 'USD/CAD', value: 'frxUSDCAD' },
                    { text: 'USD/CHF', value: 'frxUSDCHF' },
                    { text: 'USD/JPY', value: 'frxUSDJPY' },
                ],
            },
        ],
    },
];

export const TRADE_CATEGORIES = [
    { text: 'Up/Down', value: 'callput' },
    { text: 'Only Ups/Only Downs', value: 'runhighlow' },
    { text: 'Digits', value: 'digits' },
    { text: 'Touch/No Touch', value: 'touchnotouch' },
    { text: 'Accumulators', value: 'accumulator' },
    { text: 'Multipliers', value: 'multiplier' },
];

export const TRADE_TYPES: Record<
    string,
    { text: string; value: string; contracts: { text: string; value: string }[] }[]
> = {
    callput: [
        {
            text: 'Rise/Fall',
            value: 'risefall',
            contracts: [
                { text: 'Both', value: 'BOTH' },
                { text: 'Rise', value: 'CALL' },
                { text: 'Fall', value: 'PUT' },
            ],
        },
        {
            text: 'Rise Equals/Fall Equals',
            value: 'risefallequals',
            contracts: [
                { text: 'Both', value: 'BOTH' },
                { text: 'Rise Equals', value: 'CALLE' },
                { text: 'Fall Equals', value: 'PUTE' },
            ],
        },
        {
            text: 'Higher/Lower',
            value: 'higherlower',
            contracts: [
                { text: 'Both', value: 'BOTH' },
                { text: 'Higher', value: 'CALL' },
                { text: 'Lower', value: 'PUT' },
            ],
        },
    ],
    runhighlow: [
        {
            text: 'Only Ups/Only Downs',
            value: 'runhighlow',
            contracts: [
                { text: 'Both', value: 'BOTH' },
                { text: 'Only Ups', value: 'RUNHIGH' },
                { text: 'Only Downs', value: 'RUNLOW' },
            ],
        },
    ],
    digits: [
        {
            text: 'Matches/Differs',
            value: 'matchesdiffers',
            contracts: [
                { text: 'Both', value: 'BOTH' },
                { text: 'Matches', value: 'DIGITMATCH' },
                { text: 'Differs', value: 'DIGITDIFF' },
            ],
        },
        {
            text: 'Even/Odd',
            value: 'evenodd',
            contracts: [
                { text: 'Both', value: 'BOTH' },
                { text: 'Even', value: 'DIGITEVEN' },
                { text: 'Odd', value: 'DIGITODD' },
            ],
        },
        {
            text: 'Over/Under',
            value: 'overunder',
            contracts: [
                { text: 'Both', value: 'BOTH' },
                { text: 'Over', value: 'DIGITOVER' },
                { text: 'Under', value: 'DIGITUNDER' },
            ],
        },
    ],
    touchnotouch: [
        {
            text: 'Touch/No Touch',
            value: 'touchnotouch',
            contracts: [
                { text: 'Both', value: 'BOTH' },
                { text: 'Touch', value: 'ONETOUCH' },
                { text: 'No Touch', value: 'NOTOUCH' },
            ],
        },
    ],
    accumulator: [
        {
            text: 'Accumulator',
            value: 'accumulator',
            contracts: [{ text: 'Buy', value: 'ACCU' }],
        },
    ],
    multiplier: [
        {
            text: 'Multiplier',
            value: 'multiplier',
            contracts: [
                { text: 'Up', value: 'MULTUP' },
                { text: 'Down', value: 'MULTDOWN' },
            ],
        },
    ],
};

export const DURATION_UNITS = [
    { text: 'Ticks', value: 't' },
    { text: 'Seconds', value: 's' },
    { text: 'Minutes', value: 'm' },
    { text: 'Hours', value: 'h' },
];

export const CANDLE_INTERVALS = [
    { text: '1 minute', value: '60' },
    { text: '2 minutes', value: '120' },
    { text: '3 minutes', value: '180' },
    { text: '5 minutes', value: '300' },
    { text: '10 minutes', value: '600' },
    { text: '15 minutes', value: '900' },
    { text: '30 minutes', value: '1800' },
    { text: '1 hour', value: '3600' },
    { text: '2 hours', value: '7200' },
    { text: '4 hours', value: '14400' },
    { text: '8 hours', value: '28800' },
    { text: '1 day', value: '86400' },
];

export const PURCHASE_CHOICES = [
    { text: 'Rise', value: 'CALL' },
    { text: 'Fall', value: 'PUT' },
    { text: 'Rise Equals', value: 'CALLE' },
    { text: 'Fall Equals', value: 'PUTE' },
    { text: 'Only Ups', value: 'RUNHIGH' },
    { text: 'Only Downs', value: 'RUNLOW' },
    { text: 'Higher', value: 'CALL' },
    { text: 'Lower', value: 'PUT' },
    { text: 'Matches', value: 'DIGITMATCH' },
    { text: 'Differs', value: 'DIGITDIFF' },
    { text: 'Even', value: 'DIGITEVEN' },
    { text: 'Odd', value: 'DIGITODD' },
    { text: 'Over', value: 'DIGITOVER' },
    { text: 'Under', value: 'DIGITUNDER' },
    { text: 'Touch', value: 'ONETOUCH' },
    { text: 'No Touch', value: 'NOTOUCH' },
    { text: 'Accumulator', value: 'ACCU' },
    { text: 'Multiplier Up', value: 'MULTUP' },
    { text: 'Multiplier Down', value: 'MULTDOWN' },
];

export const SPEED_DELAY_MS: Record<string, number> = {
    slow: 2000,
    normal: 600,
    fast: 50,
};

export const WORKSPACE_STORAGE_KEY = 'bot_workspace_xml';

export const getSubmarkets = (market: string) =>
    MARKETS.find(m => m.value === market)?.submarkets ?? MARKETS[0].submarkets;

export const getSymbols = (market: string, submarket: string) => {
    const group = MARKETS.find(m => m.value === market) ?? MARKETS[0];
    const configured_symbols =
        group.submarkets.find(s => s.value === submarket)?.symbols ?? group.submarkets[0].symbols;
    const live_symbols = (deriv_symbol_catalog ?? [])
        .filter(symbol => symbol.market === market && symbol.submarket === submarket)
        .map(symbol => ({ text: symbol.display_name || symbol.symbol, value: symbol.symbol }));

    // Deriv's active-symbol response can be partial during startup or account
    // changes. Keep configured symbols visible and merge in any live symbols.
    const symbols_by_code = new Map(configured_symbols.map(symbol => [symbol.value, symbol]));
    live_symbols.forEach(symbol => {
        if (symbol.value && !symbols_by_code.has(symbol.value)) symbols_by_code.set(symbol.value, symbol);
    });

    return Array.from(symbols_by_code.values());
};

export const getTradeTypes = (category: string) => TRADE_TYPES[category] ?? TRADE_TYPES.callput;

export const getContracts = (category: string, trade_type: string) => {
    const types = getTradeTypes(category);
    return types.find(t => t.value === trade_type)?.contracts ?? types[0].contracts;
};

export const dropdownPairs = (items: { text?: string; name?: string; value: string }[]): [string, string][] => {
    const seen = new Set<string>();
    const options: [string, string][] = [];

    items.forEach(item => {
        const value = typeof item?.value === 'string' ? item.value.trim() : '';
        const text =
            typeof item?.text === 'string'
                ? item.text.trim()
                : typeof item?.name === 'string'
                  ? item.name.trim()
                  : value;
        if (!value || !text || seen.has(value)) return;

        seen.add(value);
        options.push([text, value]);
    });

    // Blockly requires every dropdown option to have non-empty, unique values.
    return options.length ? options : [['Unavailable', '__unavailable__']];
};
