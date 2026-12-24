import PendingPromise from '../../utils/pending-promise';

export default class TradingTimes {
    constructor({ ws, server_time }) {
        this.init_promise = new PendingPromise();
        this.is_initialised = false;
        this.trading_times = {};
        this.ws = ws;
        this.server_time = server_time.clone();
    }

    async initialise() {
        if (this.is_initialised) {
            return this.init_promise;
        }

        this.is_initialised = true;
        this.last_update_moment = this.server_time.local();

        if (!Object.keys(this.trading_times).length) {
            try {
                await this.updateTradingTimes();
            } finally {
                this.init_promise.resolve();
            }

            if (!Object.keys(this.trading_times).length) {
                return this.init_promise;
            }

            const periodicUpdate = async () => {
                const changes = this.updateMarketOpenClosed();

                if (Object.keys(changes).length > 0 && this.onMarketOpenCloseChanged) {
                    this.onMarketOpenCloseChanged(changes);
                }

                let next_update_date = this.nextUpdateDate();

                if (!next_update_date) {
                    const now_moment = this.server_time.local();
                    const next_update_moment = this.last_update_moment.clone().add(1, 'days');

                    if (now_moment.isAfter(next_update_moment)) {
                        this.last_update_moment = now_moment.clone();
                    } else {
                        this.last_update_moment = next_update_moment.clone();
                    }

                    // Retain the current market open close status, because the trade times
                    // will now be the following day:
                    const is_open_map = {};

                    Object.keys(this.trading_times).forEach(symbol_name => {
                        const symbol = this.trading_times[symbol_name];
                        if (symbol) is_open_map[symbol_name] = symbol.is_opened;
                    });

                    await this.updateTradingTimes();

                    Object.keys(this.trading_times).forEach(symbol_name => {
                        const symbol = this.trading_times[symbol_name];
                        if (symbol) symbol.is_opened = is_open_map[symbol_name];
                    });

                    // next update date will be 00:00 hours (UTC) of the following day:
                    next_update_moment.set({ hour: 0, minute: 0, second: 0 });
                    next_update_date = next_update_moment.toDate();
                }

                const wait_period = next_update_date - this.server_time.local().toDate();
                if (Number.isFinite(wait_period) && wait_period > 0) {
                    this.update_timer = setTimeout(periodicUpdate, wait_period);
                }
            };

            await periodicUpdate();
        }

        return this.init_promise;
    }

    async updateTradingTimes() {
        if (!this.ws?.send) {
            return;
        }
        const last_update_date = this.last_update_moment.format('YYYY-MM-DD');
        const response = await this.ws.send({ trading_times: last_update_date });

        if (!response || response.error) {
            return;
        }

        const markets = response?.trading_times?.markets;
        if (!Array.isArray(markets)) {
            return;
        }

        this.trading_times = {};

        const now = this.server_time.local().toDate();
        const date_str = now.toISOString().substring(0, 11);
        const getUTCDate = hour => new Date(`${date_str}${hour}Z`);

        markets.forEach(market => {
            const { submarkets } = market;

            submarkets?.forEach(submarket => {
                const { symbols } = submarket;

                symbols?.forEach(symbol_obj => {
                    const symbol = symbol_obj.symbol || symbol_obj.underlying_symbol;
                    const { times } = symbol_obj;
                    if (!symbol || !times) return;
                    const { open = [], close = [] } = times;
                    if (!Array.isArray(open) || !Array.isArray(close) || !open.length) return;
                    const is_open_all_day = open.length === 1 && open[0] === '00:00:00' && close[0] === '23:59:59';
                    const is_closed_all_day = open.length === 1 && open[0] === '--' && close[0] === '--';

                    let processed_times;

                    if (!is_open_all_day && !is_closed_all_day) {
                        processed_times = open.map((open_time, index) => ({
                            open: getUTCDate(open_time),
                            close: getUTCDate(close[index]),
                        }));
                    }

                    this.trading_times[symbol] = {
                        is_open_all_day,
                        is_closed_all_day,
                        times: processed_times,
                    };
                });
            });
        });
    }

    updateMarketOpenClosed() {
        const changes = {};

        Object.keys(this.trading_times).forEach(symbol_name => {
            const is_opened = this.calcIsMarketOpened(symbol_name);
            const symbol_obj = this.trading_times[symbol_name];

            if (symbol_obj.is_opened !== is_opened) {
                symbol_obj.is_opened = is_opened;
                changes[symbol_name] = is_opened;
            }
        });

        return changes;
    }

    calcIsMarketOpened(symbol_name) {
        const now = this.server_time.local().unix();
        const symbol = this.trading_times[symbol_name];
        if (!symbol) return false;
        const { times = [], is_open_all_day, is_closed_all_day } = symbol;

        if (is_closed_all_day) {
            return false;
        }

        if (is_open_all_day) {
            return true;
        }

        return times.some(session => {
            const { open, close } = session;
            return now >= open && now < close;
        });
    }

    nextUpdateDate() {
        const now = this.server_time.local().toDate();

        let nextDate;

        Object.keys(this.trading_times).forEach(symbol_name => {
            const symbol = this.trading_times[symbol_name];
            if (!symbol) return;
            const { times = [], is_open_all_day, is_closed_all_day } = symbol;

            if (is_open_all_day || is_closed_all_day) {
                return;
            }

            times.forEach(session => {
                const { open, close } = session;

                if (open > now && (!nextDate || open < nextDate)) {
                    nextDate = open;
                }
                if (close > now && (!nextDate || close < nextDate)) {
                    nextDate = close;
                }
            });
        });

        return nextDate;
    }

    isMarketOpened(symbol_name) {
        const symbol_names = Object.keys(this.trading_times);

        if (!symbol_names.length || !symbol_names.includes(symbol_name)) {
            return false;
        }

        return this.trading_times[symbol_name].is_opened;
    }
}
