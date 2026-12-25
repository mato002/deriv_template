/* eslint-disable no-confusing-arrow */
import { Map } from 'immutable';
import { clearAuthData } from '@/utils/auth-utils';
import { getLast, historyToTicks } from '../../utils/binary-utils';
import { observer as globalObserver } from '../../utils/observer';
import { doUntilDone, getUUID } from '../tradeEngine/utils/helpers';
import { api_base } from './api-base';

const parseTick = tick => ({
    epoch: +tick.epoch,
    quote: +tick.quote,
});

const parseOhlc = ohlc => ({
    open: +ohlc.open,
    high: +ohlc.high,
    low: +ohlc.low,
    close: +ohlc.close,
    epoch: +(ohlc.open_time || ohlc.epoch),
});

const parseCandles = candles => candles.map(t => parseOhlc(t));

const updateTicks = (ticks, newTick) => {
    if (!Array.isArray(ticks) || ticks.length === 0) return [newTick];
    return getLast(ticks).epoch >= newTick.epoch ? ticks : [...ticks.slice(1), newTick];
};

const updateCandles = (candles, ohlc) => {
    const lastCandle = getLast(candles);
    if (
        (lastCandle.open === ohlc.open &&
            lastCandle.high === ohlc.high &&
            lastCandle.low === ohlc.low &&
            lastCandle.close === ohlc.close &&
            lastCandle.epoch === ohlc.epoch) ||
        lastCandle.epoch > ohlc.epoch
    ) {
        return candles;
    }
    const prevCandles = lastCandle.epoch === ohlc.epoch ? candles.slice(0, -1) : candles.slice(1);
    return [...prevCandles, ohlc];
};

const getType = isCandle => (isCandle ? 'candles' : 'ticks');

export default class TicksService {
    constructor() {
        this.ticks = new Map();
        this.candles = new Map();
        this.tickListeners = new Map();
        this.ohlcListeners = new Map();
        this.subscriptions = new Map();
        this.source_subscriptions = new Map();
        this.observed_api = null;
        this.message_subscription = null;
        this.ticks_history_promise = null;
        this.active_symbols_promise = null;
        this.candles_promise = null;

        this.observe();
    }

    requestPipSizes() {
        if (this.pipSizes) {
            return Promise.resolve(this.pipSizes);
        }

        if (!this.active_symbols_promise) {
            this.active_symbols_promise = new Promise(resolve => {
                this.pipSizes = api_base.pip_sizes;
                resolve(this.pipSizes);
            });
        }
        return this.active_symbols_promise;
    }

    async request(options) {
        this.observe();
        return new Promise((resolve, reject) => {
            const { symbol, granularity } = options;

            const style = getType(granularity);

            if (style === 'ticks' && this.ticks.has(symbol)) {
                resolve(this.ticks.get(symbol));
            }

            if (style === 'candles' && this.candles.hasIn([symbol, Number(granularity)])) {
                resolve(this.candles.getIn([symbol, Number(granularity)]));
            }
            this.requestStream({ ...options, style })
                .then(res => {
                    resolve(res);
                })
                .catch(e => {
                    reject(e);
                });
        });
    }

    monitor(options) {
        this.observe();
        return new Promise((resolve, reject) => {
            const { symbol, granularity, callback } = options;

            const type = getType(granularity);

            const key = getUUID();
            this.request(options)
                .then(() => {
                    if (type === 'ticks') {
                        this.tickListeners = this.tickListeners.setIn([symbol, key], callback);
                        globalObserver.emit('bot.bot_ready');
                        api_base.toggleRunButton(false);
                    } else {
                        this.ohlcListeners = this.ohlcListeners.setIn([symbol, Number(granularity), key], callback);
                    }
                    resolve(key);
                })
                .catch(e => {
                    globalObserver.emit('Error', e);
                    this.ticks_history_promise = null;
                    api_base.toggleRunButton(false);
                    reject(e);
                });
        });
    }

    async stopMonitor(options) {
        const { symbol, granularity, key } = options;
        const type = getType(granularity);

        if (type === 'ticks' && this.tickListeners.hasIn([symbol, key])) {
            this.tickListeners = this.tickListeners.deleteIn([symbol, key]);
        }

        if (type === 'candles' && this.ohlcListeners.hasIn([symbol, Number(granularity), key])) {
            this.ohlcListeners = this.ohlcListeners.deleteIn([symbol, Number(granularity), key]);
        }

        await this.unsubscribeIfEmptyListeners(options);
    }

    async unsubscribeIfEmptyListeners(options) {
        const { symbol, granularity } = options;

        const subscription_ids = [];

        const tickListener = this.tickListeners.get(symbol);

        if (tickListener && !tickListener.size) {
            this.tickListeners = this.tickListeners.delete(symbol);
            this.ticks = this.ticks.delete(symbol);
            const source_sub = this.source_subscriptions.getIn(['tick', symbol]);
            if (source_sub) {
                source_sub.unsubscribe?.();
                this.source_subscriptions = this.source_subscriptions.deleteIn(['tick', symbol]);
            }
            const subscription_id = this.subscriptions.getIn(['tick', symbol]);
            if (subscription_id) subscription_ids.push(subscription_id);
            this.subscriptions = this.subscriptions.deleteIn(['tick', symbol]);
        }

        const ohlcListener = this.ohlcListeners.getIn([symbol, Number(granularity)]);

        if (ohlcListener && !ohlcListener.size) {
            this.ohlcListeners = this.ohlcListeners.deleteIn([symbol, Number(granularity)]);
            this.candles = this.candles.deleteIn([symbol, Number(granularity)]);
            const source_sub = this.source_subscriptions.getIn(['ohlc', symbol, Number(granularity)]);
            if (source_sub) {
                source_sub.unsubscribe?.();
                this.source_subscriptions = this.source_subscriptions.deleteIn(['ohlc', symbol, Number(granularity)]);
            }
            const subscription_id = this.subscriptions.getIn(['ohlc', symbol, Number(granularity)]);
            if (subscription_id) subscription_ids.push(subscription_id);
            this.subscriptions = this.subscriptions.deleteIn(['ohlc', symbol, Number(granularity)]);
        }

        await Promise.all(
            subscription_ids.map(id =>
                doUntilDone(() => api_base.api?.forget(id)).catch(error => {
                    // A closed socket will clear its subscriptions during reconnect.
                    if (api_base.api?.connection?.readyState === 1) throw error;
                })
            )
        );
    }

    updateTicksAndCallListeners(symbol, ticks) {
        if (this.ticks.get(symbol) === ticks) {
            return;
        }
        this.ticks = this.ticks.set(symbol, ticks);

        const listeners = this.tickListeners.get(symbol);

        if (listeners) {
            listeners.forEach(callback => callback(this.ticks.get(symbol)));
        }
    }

    updateCandlesAndCallListeners(address, candles) {
        if (this.candles.getIn(address) === candles) {
            return;
        }
        this.candles = this.candles.setIn(address, candles);

        const listeners = this.ohlcListeners.getIn(address);

        if (listeners) {
            listeners.forEach(callback => callback(this.candles.getIn(address)));
        }
    }

    findSymbolBySubscriptionId(type, subscription_id) {
        if (!subscription_id) return undefined;
        const type_subs = this.subscriptions.get(type);
        if (!type_subs) return undefined;
        return type_subs.findKey(id => id === subscription_id);
    }

    handleStreamMessage(data, fallback_symbol, fallback_granularity) {
        if (!data) return;

        if (data.msg_type === 'tick' && data.tick) {
            const { tick } = data;
            const subscription_id = data.subscription?.id;
            // New API tick payloads may omit `symbol` or expose the
            // market as `underlying_symbol`. Also fall back to the known
            // subscription ID or the stream that emitted the tick.
            const symbol =
                tick.symbol ||
                tick.underlying_symbol ||
                data.echo_req?.ticks_history ||
                data.echo_req?.ticks?.[0] ||
                this.findSymbolBySubscriptionId('tick', subscription_id) ||
                fallback_symbol;
            if (symbol && this.ticks.has(symbol)) {
                if (subscription_id) this.subscriptions = this.subscriptions.setIn(['tick', symbol], subscription_id);
                this.updateTicksAndCallListeners(symbol, updateTicks(this.ticks.get(symbol), parseTick(tick)));
            }
        }

        if (data.msg_type === 'ohlc' && data.ohlc) {
            const { ohlc, subscription } = data;
            const symbol = ohlc.symbol || ohlc.underlying_symbol || data.echo_req?.ticks_history || fallback_symbol;
            const granularity = Number(ohlc.granularity || data.echo_req?.granularity || fallback_granularity);
            if (symbol && Number.isFinite(granularity) && this.candles.hasIn([symbol, granularity])) {
                if (subscription?.id) {
                    this.subscriptions = this.subscriptions.setIn(['ohlc', symbol, granularity], subscription.id);
                }
                const address = [symbol, granularity];
                this.updateCandlesAndCallListeners(
                    address,
                    updateCandles(this.candles.getIn(address), parseOhlc(ohlc))
                );
            }
        }
    }

    observe() {
        if (!api_base.api || typeof api_base.api.onMessage !== 'function') return;
        if (this.observed_api === api_base.api && this.message_subscription && !this.message_subscription.closed) {
            return;
        }
        if (this.message_subscription) {
            this.message_subscription.unsubscribe?.();
            this.message_subscription = null;
        }
        this.observed_api = api_base.api;
        const subscription = api_base.api.onMessage().subscribe(({ data }) => {
            this.handleStreamMessage(data);
        });
        this.message_subscription = subscription;
        api_base.pushSubscription(subscription);
    }

    requestStream(options) {
        const { style } = options;
        const stringified_options = JSON.stringify(options);

        if (style === 'ticks') {
            if (this.ticks_history_promise?.stringified_options !== stringified_options) {
                this.ticks_history_promise = {
                    promise: this.requestPipSizes().then(() => this.requestTicks(options)),
                    stringified_options,
                };
            }

            return this.ticks_history_promise.promise;
        }

        if (style === 'candles') {
            if (!this.candles_promise || this.candles_promise.stringified_options !== stringified_options) {
                this.candles_promise = {
                    promise: this.requestPipSizes().then(() => this.requestTicks(options)),
                    stringified_options,
                };
            }

            return this.candles_promise.promise;
        }

        return [];
    }

    requestTicks(options) {
        const { symbol, granularity, style } = options;
        const request_object = {
            ticks_history: symbol === 'na' ? 'R_100' : symbol,
            subscribe: 1,
            end: 'latest',
            count: 1000,
            granularity: granularity ? Number(granularity) : undefined,
            style,
        };
        return new Promise((resolve, reject) => {
            if (!api_base.api) {
                resolve([]);
                return;
            }
            this.observe();
            const handle_initial_response = r => {
                if (r?.error) {
                    throw new Error(r.error.message || r.error.code || 'The tick history request failed.');
                }
                if (style === 'ticks') {
                    if (!r?.history || !Array.isArray(r.history.times) || !Array.isArray(r.history.prices)) {
                        throw new Error('The tick history response did not include times and prices.');
                    }
                    const ticks = historyToTicks(r.history);

                    if (r.subscription?.id) {
                        this.subscriptions = this.subscriptions.setIn(['tick', symbol], r.subscription.id);
                    }

                    this.updateTicksAndCallListeners(symbol, ticks);
                    resolve(ticks);
                } else {
                    if (!Array.isArray(r?.candles)) {
                        throw new Error('The candle history response did not include candle data.');
                    }
                    const candles = parseCandles(r.candles);

                    if (r.subscription?.id) {
                        this.subscriptions = this.subscriptions.setIn(
                            ['ohlc', symbol, Number(granularity)],
                            r.subscription.id
                        );
                    }

                    this.updateCandlesAndCallListeners([symbol, Number(granularity)], candles);

                    resolve(candles);
                }
            };

            const request_history = () => {
                if (typeof api_base.api.subscribe !== 'function') {
                    return doUntilDone(() => api_base.api.send(request_object), [], api_base).then(
                        handle_initial_response
                    );
                }

                return new Promise((res, rej) => {
                    let is_settled = false;
                    const sub_key = style === 'ticks' ? ['tick', symbol] : ['ohlc', symbol, Number(granularity)];
                    const existing_sub = this.source_subscriptions.getIn(sub_key);
                    if (existing_sub) {
                        existing_sub.unsubscribe?.();
                        this.source_subscriptions = this.source_subscriptions.deleteIn(sub_key);
                    }
                    const source = api_base.api.subscribe(request_object);
                    const source_sub = source.subscribe(
                        response => {
                            if (is_settled) {
                                // Process live ticks/ohlc directly as a guarantee even if
                                // global onMessage missed an earlier subscription phase.
                                this.handleStreamMessage(response, symbol, granularity);
                                return;
                            }
                            if (response?.msg_type === 'tick' || response?.msg_type === 'ohlc') {
                                // Joined an already-active hot subscription stream that skipped
                                // the initial history payload; seed with cached data or fetch history.
                                is_settled = true;
                                if (style === 'ticks' && this.ticks.has(symbol)) {
                                    this.handleStreamMessage(response, symbol, granularity);
                                    const cached_ticks = this.ticks.get(symbol);
                                    resolve(cached_ticks);
                                    res(cached_ticks);
                                } else if (style === 'candles' && this.candles.hasIn([symbol, Number(granularity)])) {
                                    this.handleStreamMessage(response, symbol, granularity);
                                    const cached_candles = this.candles.getIn([symbol, Number(granularity)]);
                                    resolve(cached_candles);
                                    res(cached_candles);
                                } else {
                                    const snapshot_request = { ...request_object };
                                    delete snapshot_request.subscribe;
                                    doUntilDone(() => api_base.api.send(snapshot_request), [], api_base)
                                        .then(snapshot => {
                                            handle_initial_response(snapshot);
                                            this.handleStreamMessage(response, symbol, granularity);
                                            res();
                                        })
                                        .catch(rej);
                                }
                                return;
                            }
                            is_settled = true;
                            try {
                                handle_initial_response(response);
                                res();
                            } catch (err) {
                                rej(err);
                            }
                        },
                        error => {
                            if (!is_settled) {
                                is_settled = true;
                                rej(error);
                            }
                        }
                    );
                    this.source_subscriptions = this.source_subscriptions.setIn(sub_key, source_sub);
                });
            };

            request_history().catch(error => {
                if (error?.code === 'InvalidSymbol') {
                    clearAuthData();
                }
                reject(error);
            });
        });
    }

    forget = () => {
        return new Promise((resolve, reject) => {
            if (api_base?.api) {
                api_base.api
                    .forgetAll('ticks')
                    .then(() => {
                        resolve();
                    })
                    .catch(reject);
            } else {
                resolve();
            }
        });
    };

    forgetCandleSubscription = () => {
        return new Promise((resolve, reject) => {
            if (api_base?.api) {
                api_base.api
                    .forgetAll('candles')
                    .then(() => {
                        resolve();
                    })
                    .catch(reject);
            } else {
                resolve();
            }
        });
    };

    unsubscribeFromTicksService() {
        this.source_subscriptions.forEach(group => {
            if (group?.unsubscribe) {
                group.unsubscribe();
            } else if (group?.forEach) {
                group.forEach(item => {
                    if (item?.unsubscribe) {
                        item.unsubscribe();
                    } else if (item?.forEach) {
                        item.forEach(sub => sub?.unsubscribe?.());
                    }
                });
            }
        });
        this.source_subscriptions = new Map();
        this.ticks_history_promise = null;
        this.candles_promise = null;
        return new Promise((resolve, reject) => {
            this.forget()
                .then(() => {
                    this.forgetCandleSubscription()
                        .then(() => {
                            resolve();
                        })
                        .catch(reject);
                })
                .catch(reject);
        });
    }
}
