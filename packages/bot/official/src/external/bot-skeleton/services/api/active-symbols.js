/* eslint-disable no-confusing-arrow */
import { localize } from '@deriv-com/translations';
import { config } from '../../constants/config';
import PendingPromise from '../../utils/pending-promise';
import { api_base } from './api-base';

const formatLabel = value => {
    if (!value || typeof value !== 'string') return '';
    return value
        .split('_')
        .filter(Boolean)
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
};

const MARKET_DISPLAY_NAMES = {
    synthetic_index: 'Derived',
    forex: 'Forex',
    indices: 'Stock Indices',
    commodities: 'Commodities',
    cryptocurrency: 'Cryptocurrencies',
};

const SUBMARKET_DISPLAY_NAMES = {
    random_index: 'Continuous Indices',
    random_daily: 'Daily Reset Indices',
    jump_index: 'Jump Indices',
    crash_index: 'Crash/Boom Indices',
    step_index: 'Step Indices',
    range_break: 'Range Break Indices',
    major_pairs: 'Major Pairs',
    minor_pairs: 'Minor Pairs',
    smart_fx: 'Basket Indices',
    metals: 'Metals',
    energy: 'Energy',
    non_stable_coin: 'Cryptocurrencies',
};

const SYMBOL_DISPLAY_NAMES = {
    R_10: 'Volatility 10 Index',
    R_25: 'Volatility 25 Index',
    R_50: 'Volatility 50 Index',
    R_75: 'Volatility 75 Index',
    R_100: 'Volatility 100 Index',
    '1HZ10V': 'Volatility 10 (1s) Index',
    '1HZ15V': 'Volatility 15 (1s) Index',
    '1HZ25V': 'Volatility 25 (1s) Index',
    '1HZ30V': 'Volatility 30 (1s) Index',
    '1HZ50V': 'Volatility 50 (1s) Index',
    '1HZ75V': 'Volatility 75 (1s) Index',
    '1HZ90V': 'Volatility 90 (1s) Index',
    '1HZ100V': 'Volatility 100 (1s) Index',
    '1HZ150V': 'Volatility 150 (1s) Index',
    '1HZ200V': 'Volatility 200 (1s) Index',
    '1HZ250V': 'Volatility 250 (1s) Index',
    '1HZ300V': 'Volatility 300 (1s) Index',
    RDBEAR: 'Bear Market Index',
    RDBULL: 'Bull Market Index',
    STPRNG: 'Step 100 Index',
    STPRNG2: 'Step 200 Index',
    STPRNG3: 'Step 300 Index',
    STPRNG4: 'Step 400 Index',
    STPRNG5: 'Step 500 Index',
    RB100: 'Range Break 100 Index',
    RB200: 'Range Break 200 Index',
    JD10: 'Jump 10 Index',
    JD25: 'Jump 25 Index',
    JD50: 'Jump 50 Index',
    JD75: 'Jump 75 Index',
    JD100: 'Jump 100 Index',
    JD150: 'Jump 150 Index',
    JD200: 'Jump 200 Index',
    BOOM300N: 'Boom 300 Index',
    BOOM500: 'Boom 500 Index',
    BOOM600: 'Boom 600 Index',
    BOOM900: 'Boom 900 Index',
    BOOM1000: 'Boom 1000 Index',
    CRASH300N: 'Crash 300 Index',
    CRASH500: 'Crash 500 Index',
    CRASH600: 'Crash 600 Index',
    CRASH900: 'Crash 900 Index',
    CRASH1000: 'Crash 1000 Index',
    WLDAUD: 'AUD Basket',
    WLDEUR: 'EUR Basket',
    WLDGBP: 'GBP Basket',
    WLDUSD: 'USD Basket',
    WLDXAU: 'Gold Basket',
    OTC_AEX: 'Netherlands 25',
    OTC_AS51: 'Australia 200',
    OTC_DJI: 'Wall Street 30',
    OTC_FCHI: 'France 40',
    OTC_FTSE: 'UK 100',
    OTC_GDAXI: 'Germany 40',
    OTC_HSI: 'Hong Kong 50',
    OTC_IBEX35: 'Spanish Index',
    OTC_N225: 'Japan 225',
    OTC_NDX: 'US Tech 100',
    OTC_SPC: 'US 500',
    OTC_SSMI: 'Swiss 20',
    OTC_SX5E: 'Euro 50',
    FRXXAGUSD: 'Silver/USD',
    FRXXAUUSD: 'Gold/USD',
    FRXXPDUSD: 'Palladium/USD',
    FRXXPTUSD: 'Platinum/USD',
    FRXBROUSD: 'Oil/USD',
};

const getSymbolDisplayName = symbol_id => {
    if (!symbol_id) return '';
    const upper = String(symbol_id).toUpperCase();
    if (SYMBOL_DISPLAY_NAMES[upper]) return SYMBOL_DISPLAY_NAMES[upper];
    if (upper.startsWith('FRX') && upper.length === 9) {
        return `${upper.slice(3, 6)}/${upper.slice(6, 9)}`;
    }
    if (upper.startsWith('CRY') && upper.length === 9) {
        return `${upper.slice(3, 6)}/${upper.slice(6, 9)}`;
    }
    return symbol_id;
};

const getSymbolId = symbol => symbol?.symbol || symbol?.underlying_symbol || '';

const getPipSize = symbol => {
    if (symbol?.pip !== undefined && symbol?.pip !== null) {
        const pip_num = Number(symbol.pip);
        if (Number.isFinite(pip_num) && pip_num > 0) {
            return +pip_num.toExponential().substring(3);
        }
    }
    if (symbol?.pip_size !== undefined && symbol?.pip_size !== null) {
        const pip_size_num = Number(symbol.pip_size);
        if (Number.isFinite(pip_size_num) && pip_size_num >= 0) {
            return pip_size_num > 0 && pip_size_num < 1 ? +pip_size_num.toExponential().substring(3) : pip_size_num;
        }
    }
    return 0;
};

export default class ActiveSymbols {
    constructor(trading_times) {
        this.active_symbols = [];
        this.disabled_symbols = config().DISABLED_SYMBOLS;
        this.disabled_submarkets = config().DISABLED_SUBMARKETS;
        this.init_promise = new PendingPromise();
        this.is_initialised = false;
        this.processed_symbols = {};
        this.trading_times = trading_times;
    }

    async retrieveActiveSymbols(is_forced_update = false) {
        try {
            await this.trading_times.initialise();
        } catch (error) {
            // eslint-disable-next-line no-console
            console.warn('[Bot catalog] trading_times initialization failed; continuing with active_symbols:', error);
        }

        if (!is_forced_update && this.is_initialised) {
            await this.init_promise;
            return this.active_symbols;
        }

        this.is_initialised = true;

        if (api_base.has_active_symbols) {
            this.active_symbols = api_base?.active_symbols ?? [];
        } else {
            if (api_base.active_symbols_promise) {
                await api_base.active_symbols_promise;
            }
            this.active_symbols = api_base?.active_symbols ?? [];
        }

        this.processed_symbols = this.processActiveSymbols();

        // TODO: fix need to look into it as the method is not present
        this.trading_times.onMarketOpenCloseChanged = changes => {
            Object.keys(changes).forEach(symbol_name => {
                const symbol_obj = this.active_symbols.find(item => getSymbolId(item) === symbol_name);

                if (symbol_obj) {
                    symbol_obj.exchange_is_open = changes[symbol_name];
                }
            });

            this.changes = changes;
            this.processActiveSymbols();
        };

        this.init_promise.resolve();

        return this.active_symbols;
    }

    processActiveSymbols() {
        return this.active_symbols.reduce((processed_symbols, symbol) => {
            const symbol_id = getSymbolId(symbol);
            if (
                !symbol_id ||
                config().DISABLED_SYMBOLS.includes(symbol_id) ||
                config().DISABLED_SUBMARKETS.includes(symbol.submarket)
            ) {
                return processed_symbols;
            }

            const isExistingValue = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

            if (!isExistingValue(processed_symbols, symbol.market)) {
                processed_symbols[symbol.market] = {
                    display_name:
                        symbol.market_display_name || MARKET_DISPLAY_NAMES[symbol.market] || formatLabel(symbol.market),
                    submarkets: {},
                };
            }

            const { submarkets } = processed_symbols[symbol.market];

            if (!isExistingValue(submarkets, symbol.submarket)) {
                submarkets[symbol.submarket] = {
                    display_name:
                        symbol.submarket_display_name ||
                        SUBMARKET_DISPLAY_NAMES[symbol.submarket] ||
                        formatLabel(symbol.submarket),
                    symbols: {},
                };
            }

            const { symbols } = submarkets[symbol.submarket];

            if (!isExistingValue(symbols, symbol_id)) {
                symbols[symbol_id] = {
                    display_name: symbol.display_name || getSymbolDisplayName(symbol_id),
                    pip_size: getPipSize(symbol),
                    is_active: !symbol.is_trading_suspended && symbol.exchange_is_open,
                };
            }

            return processed_symbols;
        }, {});
    }

    /**
     * Retrieves all symbols and returns an array of symbol objects consisting of symbol and their linked market + submarket.
     * @returns {Array} Symbols and their submarkets + markets.
     */
    getAllSymbols(should_be_open = false) {
        const all_symbols = [];

        Object.keys(this.processed_symbols).forEach(market_name => {
            if (should_be_open && this.isMarketClosed(market_name)) {
                return;
            }

            const market = this.processed_symbols[market_name];
            const { submarkets } = market;

            Object.keys(submarkets).forEach(submarket_name => {
                const submarket = submarkets[submarket_name];
                const { symbols } = submarket;

                Object.keys(symbols).forEach(symbol_name => {
                    const symbol = symbols[symbol_name];

                    all_symbols.push({
                        market: market_name,
                        market_display: market.display_name,
                        submarket: submarket_name,
                        submarket_display: submarket.display_name,
                        symbol: symbol_name,
                        symbol_display: symbol.display_name,
                    });
                });
            });
        });
        this.getSymbolsForBot();
        return all_symbols;
    }

    /**
     *
     * @returns {Array} Symbols and their submarkets + markets for deriv-bot
     */
    getSymbolsForBot() {
        const { DISABLED } = config().QUICK_STRATEGY;
        const symbols_for_bot = [];
        Object.keys(this.processed_symbols).forEach(market_name => {
            if (this.isMarketClosed(market_name)) return;

            const market = this.processed_symbols[market_name];
            const { submarkets } = market;

            Object.keys(submarkets).forEach(submarket_name => {
                if (DISABLED.SUBMARKETS.includes(submarket_name)) return;
                const submarket = submarkets[submarket_name];
                const { symbols } = submarket;

                Object.keys(symbols).forEach(symbol_name => {
                    if (DISABLED.SYMBOLS.includes(symbol_name)) return;
                    const symbol = symbols[symbol_name];
                    symbols_for_bot.push({
                        group: submarket.display_name,
                        text: symbol.display_name,
                        value: symbol_name,
                        submarket: submarket_name,
                    });
                });
            });
        });

        return symbols_for_bot;
    }

    getMarketDropdownOptions() {
        const market_options = [];

        Object.keys(this.processed_symbols).forEach(market_name => {
            const { display_name } = this.processed_symbols[market_name];
            const market_display_name =
                display_name + (this.isMarketClosed(market_name) ? ` ${localize('(Closed)')}` : '');
            market_options.push([market_display_name, market_name]);
        });

        if (market_options.length === 0) {
            return config().NOT_AVAILABLE_DROPDOWN_OPTIONS;
        }
        market_options.sort(a => (a[1] === 'synthetic_index' ? -1 : 1));

        const has_closed_markets = market_options.some(market_option => this.isMarketClosed(market_option[1]));

        if (has_closed_markets) {
            const sorted_options = this.sortDropdownOptions(market_options, this.isMarketClosed);

            if (this.isMarketClosed('forex')) {
                return sorted_options.sort(a => (a[1] === 'synthetic_index' ? -1 : 1));
            }

            return sorted_options;
        }

        return market_options;
    }

    getSubmarketDropdownOptions(market) {
        const submarket_options = [];
        const market_obj = this.processed_symbols[market];

        if (market_obj) {
            const { submarkets } = market_obj;

            Object.keys(submarkets).forEach(submarket_name => {
                const { display_name } = submarkets[submarket_name];
                const submarket_display_name =
                    display_name + (this.isSubmarketClosed(submarket_name) ? ` ${localize('(Closed)')}` : '');
                submarket_options.push([submarket_display_name, submarket_name]);
            });
        }

        if (submarket_options.length === 0) {
            return config().NOT_AVAILABLE_DROPDOWN_OPTIONS;
        }
        if (market === 'synthetic_index') {
            submarket_options.sort(a => (a[1] === 'random_index' ? -1 : 1));
        }

        return this.sortDropdownOptions(submarket_options, this.isSubmarketClosed);
    }

    getSymbolDropdownOptions(submarket) {
        const symbol_options = Object.keys(this.processed_symbols).reduce((accumulator, market_name) => {
            const { submarkets } = this.processed_symbols[market_name];

            Object.keys(submarkets).forEach(submarket_name => {
                if (submarket_name === submarket) {
                    const { symbols } = submarkets[submarket_name];
                    Object.keys(symbols).forEach(symbol_name => {
                        const { display_name } = symbols[symbol_name];
                        const symbol_display_name =
                            display_name + (this.isSymbolClosed(symbol_name) ? ` ${localize('(Closed)')}` : '');
                        accumulator.push([symbol_display_name, symbol_name]);
                    });
                }
            });

            return accumulator;
        }, []);

        if (symbol_options.length === 0) {
            return config().NOT_AVAILABLE_DROPDOWN_OPTIONS;
        }

        return this.sortDropdownOptions(symbol_options, this.isSymbolClosed);
    }

    isMarketClosed(market_name) {
        const market = this.processed_symbols[market_name];

        if (!market) {
            return true;
        }

        return Object.keys(market.submarkets).every(submarket_name => this.isSubmarketClosed(submarket_name));
    }

    isSubmarketClosed(submarket_name) {
        const market_name = Object.keys(this.processed_symbols).find(name => {
            const market = this.processed_symbols[name];
            return Object.keys(market.submarkets).includes(submarket_name);
        });

        if (!market_name) {
            return true;
        }

        const market = this.processed_symbols[market_name];
        const submarket = market.submarkets[submarket_name];

        if (!submarket) {
            return true;
        }

        const { symbols } = submarket;
        return Object.keys(symbols).every(symbol_name => this.isSymbolClosed(symbol_name));
    }

    isSymbolClosed(symbol_name) {
        return this.active_symbols.some(
            active_symbol =>
                getSymbolId(active_symbol) === symbol_name &&
                (!active_symbol.exchange_is_open || active_symbol.is_trading_suspended)
        );
    }

    sortDropdownOptions = (dropdown_options, closedFunc) => {
        const options = [...dropdown_options];

        options.sort((a, b) => {
            const is_a_closed = closedFunc.call(this, a[1]);
            const is_b_closed = closedFunc.call(this, b[1]);

            if (is_a_closed && !is_b_closed) {
                return 1;
            } else if (is_a_closed === is_b_closed) {
                return 0;
            }
            return -1;
        });

        return options;
    };
}
