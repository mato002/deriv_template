import {
    extractRestartPolicy,
    extractTradeOptions,
    evaluateStatements,
    evaluateValue,
    lastDigitFromQuote,
    tickDirection,
} from './evaluator';
import {
    TBlockLike,
    TBotRiskLimits,
    TBotStats,
    TBotTransaction,
    TDurationUnit,
    TJournalEntry,
    TMatchesExecutionConfig,
    TRunMode,
    TRunSpeed,
    TTick,
    TTradeOptions,
} from '../Types';
import { getContracts, getSymbols, SPEED_DELAY_MS } from '../Constants';

type TWorkspaceLike = {
    getTopBlocks: (ordered: boolean) => TBlockLike[];
};

type TEngineCallbacks = {
    onStats: (stats: TBotStats) => void;
    onJournal: (entry: TJournalEntry) => void;
    onTransaction: (tx: TBotTransaction) => void;
    onTransactionUpdate: (id: string, patch: Partial<TBotTransaction>) => void;
};

const BARRIER_CONTRACTS = ['DIGITMATCH', 'DIGITDIFF', 'DIGITOVER', 'DIGITUNDER'];
const DURATION_SECONDS: Record<TDurationUnit, number> = { t: 1, s: 1, m: 60, h: 3600, d: 86400 };
const MARKET_RISK_TTL_MS = 5000;
const TRADE_REQUEST_TIMEOUT_MS = 20000;

const withRequestTimeout = <T,>(request: Promise<T>, label: string) => {
    let timeout_id: number | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timeout_id = window.setTimeout(
            () => reject(new Error(`${label} timed out after 20 seconds. Check your Deriv connection and try again.`)),
            TRADE_REQUEST_TIMEOUT_MS
        );
    });
    return Promise.race([request, timeout]).finally(() => {
        if (timeout_id !== undefined) window.clearTimeout(timeout_id);
    });
};

type TMarketRiskAlert = {
    symbol?: string;
    barrierType?: string;
    barrierValue?: number | string;
    riskLevel?: string;
    riskPct?: number;
};

/** The trading API rejects `symbol` on proposal. The market belongs in `underlying_symbol`. */
export const buildProposalPayload = (options: TTradeOptions, contract_type: string, fallback_currency = 'USD') => {
    const payload: Record<string, unknown> = {
        proposal: 1,
        amount: options.amount,
        basis: 'stake',
        contract_type,
        currency: options.currency || fallback_currency,
        underlying_symbol: options.symbol,
    };

    if (contract_type === 'ACCU') {
        payload.growth_rate = options.growth_rate ?? 0.01;
        if (options.take_profit && options.take_profit > 0) {
            payload.limit_order = { take_profit: options.take_profit };
        }
    } else if (contract_type === 'MULTUP' || contract_type === 'MULTDOWN') {
        payload.multiplier = options.multiplier ?? 1;
        const limit_order: Record<string, number> = {};
        if (options.take_profit && options.take_profit > 0) limit_order.take_profit = options.take_profit;
        if (options.stop_loss && options.stop_loss > 0) limit_order.stop_loss = options.stop_loss;
        if (Object.keys(limit_order).length) payload.limit_order = limit_order;
    } else {
        payload.duration = options.duration;
        payload.duration_unit = options.duration_unit;
    }

    if (options.barrier && BARRIER_CONTRACTS.includes(contract_type)) {
        payload.barrier = options.barrier;
    }

    return payload;
};

type TProposalResponse = {
    error?: { code?: string; message?: string };
    proposal?: {
        id: string;
        ask_price: number;
        payout?: number;
        spot?: number;
        date_start?: number;
    };
};

type TBuyResponse = {
    error?: { code?: string; message?: string };
    buy?: {
        contract_id: number;
        buy_price: number;
        payout?: number;
        transaction_id?: number;
        shortcode?: string;
        start_time?: number;
    };
};

type TPocResponse = {
    error?: { code?: string; message?: string };
    proposal_open_contract?: {
        contract_id?: number;
        is_sold?: number;
        is_expired?: number;
        is_valid_to_sell?: number;
        status?: string;
        profit?: number;
        bid_price?: number;
        buy_price?: number;
        payout?: number;
        entry_spot?: number | string;
        entry_spot_display_value?: string;
        exit_tick?: number | string;
        exit_tick_display_value?: string;
        contract_type?: string;
        transaction_ids?: { buy?: number };
        date_start?: number;
        date_expiry?: number;
        tick_count?: number;
        exit_tick_time?: number;
        barrier?: string | number;
    };
};

const emptyStats = (): TBotStats => ({
    total_stake: 0,
    total_payout: 0,
    number_of_runs: 0,
    contracts_lost: 0,
    contracts_won: 0,
    profit: 0,
});

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export class BotEngine {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private WS: Record<string, any>;
    private callbacks: TEngineCallbacks;
    private running = false;
    private ticks: TTick[] = [];
    private tickWaiters: Array<() => void> = [];
    private unsubscribeTicks: (() => void) | null = null;
    private unsubscribeContract: (() => void) | null = null;
    private reconnectHandler: (() => void) | null = null;
    private current_symbol = '';
    private open_contract_id: number | null = null;
    private open_tx_id: string | null = null;
    private can_sell = false;
    private sell_requested = false;
    private last_contract_result: 'win' | 'loss' | null = null;
    private last_contract_details: Record<string, unknown> = {};
    private trade_again_requested = false;
    private paper_contract_open = false;
    private virtual_mode = false;
    private variables: Record<string, unknown> = {};
    private stats = emptyStats();
    private speed: TRunSpeed = 'slow';
    private currency = 'USD';
    private mode: TRunMode;
    private risk_limits: TBotRiskLimits;
    private matches_config: TMatchesExecutionConfig | null;
    private matches_round = 0;
    private consecutive_losses = 0;
    private resume_trade: TBotTransaction | null;
    private available_contract_types: Set<string> | null = null;
    private activeRiskLedger = new Map<string, number>();
    private riskAlertListener: ((event: Event) => void) | null = null;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(
        WS: Record<string, any> | null | undefined,
        callbacks: TEngineCallbacks,
        currency = 'USD',
        mode: TRunMode = 'paper',
        risk_limits: TBotRiskLimits = { max_stake: 1, max_session_loss: 10, max_trades: 20, max_consecutive_losses: 5 },
        resume_trade: TBotTransaction | null = null,
        matches_config: TMatchesExecutionConfig | null = null
    ) {
        this.WS = WS ?? {};
        this.callbacks = callbacks;
        this.currency = currency;
        this.mode = mode;
        this.risk_limits = risk_limits;
        this.resume_trade = resume_trade;
        this.matches_config = matches_config;
    }

    setSpeed(speed: TRunSpeed) {
        this.speed = speed;
    }

    isRunning() {
        return this.running;
    }

    getStats() {
        return this.stats;
    }

    resetStats() {
        this.stats = emptyStats();
        this.matches_round = 0;
        this.callbacks.onStats({ ...this.stats });
    }

    stop() {
        this.running = false;
        this.log('info', 'Bot stopped; any open contract will continue to be monitored');
        this.cleanupTickSubscription();
    }

    async run(workspace: TWorkspaceLike) {
        if (this.running) return;
        this.running = true;
        this.virtual_mode = this.mode === 'paper';
        this.stats = emptyStats();
        this.consecutive_losses = 0;
        this.available_contract_types = null;
        this.variables = {};
        this.last_contract_result = null;
        this.last_contract_details = {};
        this.can_sell = false;
        this.sell_requested = false;
        this.callbacks.onStats({ ...this.stats });

        const tops = workspace.getTopBlocks(false);
        const trade_block = tops.find(block => block.type === 'trade_definition') ?? null;
        const purchase_block =
            tops.find(block => block.type === 'before_purchase') ??
            tops.find(block => block.type === 'purchase_conditions') ??
            null;
        const sell_block =
            tops.find(block => block.type === 'during_purchase') ??
            tops.find(block => block.type === 'sell_conditions') ??
            null;
        const restart_block =
            tops.find(block => block.type === 'after_purchase') ??
            tops.find(block => block.type === 'restart_conditions') ??
            null;

        const options = extractTradeOptions(trade_block, this.currency);
        options.currency = this.currency || options.currency;
        const restart = extractRestartPolicy(restart_block);

        if (!Number.isFinite(options.amount) || options.amount <= 0) {
            this.running = false;
            throw new Error('Stake must be greater than zero.');
        }
        if (!Number.isFinite(options.duration) || options.duration <= 0) {
            this.running = false;
            throw new Error('Contract duration must be greater than zero.');
        }

        this.log(
            'info',
            `Starting ${this.mode === 'paper' ? 'paper' : 'LIVE'} bot on ${options.symbol} (${options.duration}${options.duration_unit}, stake ${options.amount})`
        );

        if (this.risk_limits.max_stake > 0 && options.amount > this.risk_limits.max_stake) {
            this.running = false;
            throw new Error(
                `Configured stake ${options.amount} exceeds the stake limit ${this.risk_limits.max_stake}.`
            );
        }
        if (this.matches_config) {
            const planned_digits = this.matches_config.alternating || this.matches_config.trade_mode === 'opposite_entry'
                ? [...new Set([...this.matches_config.most_digits, ...this.matches_config.least_digits])].filter(digit => this.matches_config?.digits.includes(digit))
                : (this.matches_config.trade_mode === 'least' ? this.matches_config.least_digits : this.matches_config.most_digits)
                      .filter(digit => this.matches_config?.digits.includes(digit));
            if (!planned_digits.length) {
                this.running = false;
                throw new Error('Select at least one Matches digit before starting the bot.');
            }
            const over_limit = planned_digits.find(digit => {
                const stake = this.matches_config?.digit_stakes[digit] || options.amount;
                return this.risk_limits.max_stake > 0 && stake > this.risk_limits.max_stake;
            });
            if (over_limit !== undefined) {
                this.running = false;
                throw new Error(`Stake for digit ${over_limit} exceeds the current max-stake risk limit.`);
            }
        }

        this.startRiskAlertTracking();
        try {
            await this.validateMarketSelection(options.symbol);
            await this.subscribeTicks(options.symbol);
            this.log('info', `Market feed connected for ${options.symbol}; waiting for the next tick`);
            if (!this.ticks.length) await this.waitForTick();

            const initialization = trade_block?.getInputTargetBlock('INITIALIZATION') ?? null;
            if (initialization) await evaluateStatements(initialization, this.createContext(options));

            const market_block = trade_block?.getInputTargetBlock('TRADE_OPTIONS') ?? null;
            const rotation_field = market_block?.getFieldValue('ROTATE_SYMBOLS');
            const rotation_enabled =
                market_block?.type === 'trade_definition_market' &&
                (rotation_field === 'TRUE' || rotation_field === true) &&
                market_block.getFieldValue('MARKET_LIST') === 'synthetic_index' &&
                market_block.getFieldValue('SUBMARKET_LIST') === 'random_index';
            const rotate_every = Math.max(1, Number(market_block?.getFieldValue('ROTATE_EVERY')) || 1);
            const symbol_options = rotation_enabled
                ? getSymbols('synthetic_index', 'random_index')
                      .map(item => item.value)
                      .filter(symbol => /^R_\d+$/.test(symbol) || /^1HZ\d+V$/.test(symbol))
                : [];
            const symbols = [options.symbol, ...symbol_options.filter(symbol => symbol !== options.symbol)];
            let rotated_after_run = 0;

            if (this.mode === 'live' && this.resume_trade?.contract_id) {
                await this.confirmContractIsOpen(this.resume_trade.contract_id);
                this.open_contract_id = this.resume_trade.contract_id;
                this.open_tx_id = this.resume_trade.id;
                this.stats.number_of_runs = 1;
                this.stats.total_stake = this.resume_trade.buy_price;
                this.callbacks.onStats({ ...this.stats });
                this.log('info', `Resuming monitoring contract ${this.resume_trade.contract_id}`);
                this.subscribeOpenContract(this.resume_trade.contract_id);
                await this.waitUntilSold(options, sell_block);
                this.resume_trade = null;
            }

            while (this.running) {
                if (
                    symbols.length > 1 &&
                    this.stats.number_of_runs > 0 &&
                    this.stats.number_of_runs % rotate_every === 0 &&
                    this.stats.number_of_runs !== rotated_after_run
                ) {
                    const symbol_index = symbols.indexOf(options.symbol);
                    options.symbol = symbols[(symbol_index + 1) % symbols.length];
                    rotated_after_run = this.stats.number_of_runs;
                    this.available_contract_types = null;
                    await this.validateMarketSelection(options.symbol);
                    await this.subscribeTicks(options.symbol);
                    this.log('info', `Rotating to ${options.symbol} after ${rotated_after_run} run(s)`);
                }
                const expected_profit = Number(this.variables.__strategy_expected_profit) || 0;
                const max_acceptable_loss = Number(this.variables.__strategy_max_acceptable_loss) || 0;
                if (expected_profit > 0 && this.stats.profit >= expected_profit) {
                    this.log('info', 'Expected profit reached');
                    break;
                }
                if (max_acceptable_loss > 0 && this.stats.profit <= -max_acceptable_loss) {
                    this.log('info', 'Max acceptable loss reached');
                    break;
                }
                if (restart.max_trades && this.stats.number_of_runs >= restart.max_trades) {
                    this.log('info', 'Max trades reached');
                    break;
                }
                if (restart.max_loss && this.stats.profit <= -Math.abs(restart.max_loss)) {
                    this.log('info', 'Max loss reached');
                    break;
                }
                if (this.risk_limits.max_trades > 0 && this.stats.number_of_runs >= this.risk_limits.max_trades) {
                    this.log('info', 'Run trade limit reached');
                    break;
                }
                if (this.risk_limits.max_session_loss > 0 && this.stats.profit <= -this.risk_limits.max_session_loss) {
                    this.log('info', 'Run loss limit reached');
                    break;
                }
                if (this.matches_config && this.matches_config.take_profit > 0 && this.stats.profit >= this.matches_config.take_profit) {
                    this.log('info', 'Matches take-profit target reached');
                    break;
                }
                if (this.matches_config && this.matches_config.stop_loss > 0 && this.stats.profit <= -this.matches_config.stop_loss) {
                    this.log('info', 'Matches stop-loss limit reached');
                    break;
                }
                if (
                    this.risk_limits.max_consecutive_losses > 0 &&
                    this.consecutive_losses >= this.risk_limits.max_consecutive_losses
                ) {
                    this.log('info', 'Consecutive loss limit reached');
                    break;
                }

                try {
                    if (this.matches_config && !(await this.prepareMatchesRound(options))) break;
                    const runs_before = this.stats.number_of_runs;
                    this.trade_again_requested = false;
                    await this.executeRound(options, trade_block, purchase_block, sell_block, restart_block);
                    if (this.matches_config && this.stats.number_of_runs > runs_before) {
                        this.matches_round += 1;
                        if (this.matches_config.single_trade) {
                            this.log('info', 'Single Matches trade completed');
                            break;
                        }
                    }
                } catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    this.log('error', message);
                    if (!options.restart_buy_on_error && !options.restart_last_trade_on_error) {
                        break;
                    }
                }

                if (!restart.trade_again && !this.trade_again_requested && !this.hasTradeAgain(restart_block)) break;
                await sleep(SPEED_DELAY_MS[this.speed] ?? 600);
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.log('error', message);
            throw error;
        } finally {
            this.running = false;
            this.stopRiskAlertTracking();
            this.cleanupTickSubscription();
            if (!this.open_contract_id) this.cleanupContractSubscription();
            this.log('info', 'Bot finished');
        }
    }

    private async executeRound(
        options: TTradeOptions,
        trade_block: TBlockLike | null,
        purchase_block: TBlockLike | null,
        sell_block: TBlockLike | null,
        restart_block: TBlockLike | null
    ) {
        this.log('info', `Waiting for the next market tick on ${options.symbol}`);
        await this.waitForTick();
        this.log('info', `Market tick received for ${options.symbol}; checking purchase conditions`);
        const runs_before_purchase = this.stats.number_of_runs;
        const ctx = this.createContext(options);
        await this.resolveTradeOptions(trade_block, options, ctx);
        const logic =
            purchase_block?.getInputTargetBlock('BEFOREPURCHASE_STACK') ??
            purchase_block?.getInputTargetBlock('PURCHASE_LOGIC') ??
            null;
        if (!logic) {
            throw new Error('Add a Purchase block inside Purchase conditions');
        }
        await evaluateStatements(logic, ctx);
        if (this.open_contract_id) {
            await this.waitUntilSold(options, sell_block);
        }
        if (!this.open_contract_id && this.stats.number_of_runs > runs_before_purchase) {
            const after_purchase =
                restart_block?.getInputTargetBlock('AFTERPURCHASE_STACK') ??
                restart_block?.getInputTargetBlock('RESTART_LOGIC') ??
                null;
            await evaluateStatements(after_purchase, this.createContext(options));
        }
    }

    private async prepareMatchesRound(options: TTradeOptions) {
        const config = this.matches_config;
        if (!config) return true;
        const required_ticks = Math.max(1, config.entry_length);
        let entry_side: 'most' | 'least' = 'most';
        let waiting_logged = false;
        if (config.entry_enabled) {
            while (this.running) {
                const last_digits = this.ticks.slice(-required_ticks).map(tick =>
                    lastDigitFromQuote(tick.quote_text ?? tick.quote)
                );
                const all_most = last_digits.length === required_ticks && last_digits.every(digit => config.most_digits.includes(digit));
                const all_least = last_digits.length === required_ticks && last_digits.every(digit => config.least_digits.includes(digit));
                const ready = config.entry_condition === 'all_most'
                    ? all_most
                    : config.entry_condition === 'all_least'
                      ? all_least
                      : all_most || all_least;
                if (ready) {
                    entry_side = all_least ? 'least' : 'most';
                    break;
                }
                if (!waiting_logged) {
                    const most_matches = last_digits.filter(digit => config.most_digits.includes(digit)).length;
                    const least_matches = last_digits.filter(digit => config.least_digits.includes(digit)).length;
                    this.log('info', `Waiting for Matches entry condition (${most_matches}/${required_ticks} most, ${least_matches}/${required_ticks} least)`);
                    waiting_logged = true;
                }
                await this.waitForTick();
            }
            if (!this.running) return false;
        }

        const trade_side = config.alternating
            ? (this.matches_round % 2 === 0 ? 'most' : 'least')
            : config.trade_mode === 'opposite_entry'
              ? (entry_side === 'most' ? 'least' : 'most')
              : config.trade_mode;
        const group = trade_side === 'most' ? config.most_digits : config.least_digits;
        const pool = group.filter(digit => config.digits.includes(digit));
        if (!pool.length) {
            this.log('error', `No selected digits are available in the ${trade_side} appearing group.`);
            return false;
        }
        const digit = pool[Math.floor(this.matches_round / (config.alternating ? 2 : 1)) % pool.length];
        options.barrier = String(digit);
        options.prediction = String(digit);
        options.amount = config.digit_stakes[digit] || options.amount;
        return true;
    }

    private async resolveTradeOptions(
        trade_block: TBlockLike | null,
        options: TTradeOptions,
        ctx: Parameters<typeof evaluateStatements>[1]
    ) {
        const option_block =
            trade_block?.getInputTargetBlock('SUBMARKET') ?? trade_block?.getInputTargetBlock('TRADE_OPTIONS') ?? null;
        if (!option_block || option_block.type === 'trade_options') return;

        const resolveNumber = async (input: string, fallback: number) => {
            const expression = option_block.getInputTargetBlock(input);
            if (!expression) return fallback;
            const value = Number(await evaluateValue(expression, ctx));
            return Number.isFinite(value) ? value : fallback;
        };

        const amount = await resolveNumber('AMOUNT', options.amount);
        if (amount > 0) options.amount = amount;

        if (
            option_block.type === 'trade_definition_accumulator' ||
            option_block.type === 'trade_definition_multiplier'
        ) {
            const is_accumulator = option_block.type === 'trade_definition_accumulator';
            options.growth_rate = is_accumulator
                ? Number(option_block.getFieldValue('GROWTHRATE_LIST')) || options.growth_rate || 0.01
                : undefined;
            options.multiplier = !is_accumulator
                ? Number(option_block.getFieldValue('MULTIPLIERTYPE_LIST')) || options.multiplier || 1
                : undefined;
            options.take_profit = undefined;
            options.stop_loss = undefined;
            const limit_input = is_accumulator ? 'ACCUMULATOR_PARAMS' : 'MULTIPLIER_PARAMS';
            let limit = option_block.getInputTargetBlock(limit_input);
            while (limit) {
                if (limit.type === 'accumulator_take_profit' || limit.type === 'multiplier_take_profit') {
                    const expression = limit.getInputTargetBlock('AMOUNT');
                    const evaluated = expression ? Number(await evaluateValue(expression, ctx)) : 0;
                    if (Number.isFinite(evaluated) && evaluated > 0) options.take_profit = evaluated;
                }
                if (limit.type === 'multiplier_stop_loss') {
                    const expression = limit.getInputTargetBlock('AMOUNT');
                    const evaluated = expression ? Number(await evaluateValue(expression, ctx)) : 0;
                    if (Number.isFinite(evaluated) && evaluated > 0) options.stop_loss = evaluated;
                }
                limit = limit.getNextBlock();
            }
            return;
        }

        const duration = await resolveNumber('DURATION', options.duration);
        if (duration > 0) options.duration = duration;
        const prediction = await resolveNumber('PREDICTION', 0);
        const barrier = await resolveNumber('BARRIER', 0);
        options.prediction = prediction > 0 ? String(prediction) : undefined;
        // A zero barrier is valid for DIGITOVER, DIGITMATCH and DIGITDIFF.
        // Preserve it so proposal validation and the Deriv API receive the selected value.
        options.barrier =
            options.trade_category === 'digits' && Number.isFinite(barrier)
                ? String(barrier)
                : prediction > 0
                  ? String(prediction)
                  : '';
    }

    private hasTradeAgain(block: TBlockLike | null): boolean {
        if (!block) return false;
        let current = block.getInputTargetBlock('AFTERPURCHASE_STACK') ?? null;
        while (current) {
            if (current.type === 'trade_again') return true;
            current = current.getNextBlock();
        }
        return false;
    }

    private createContext(options: TTradeOptions) {
        const engine = this;
        return {
            ticks: this.ticks,
            variables: this.variables,
            get virtual_mode() {
                return engine.virtual_mode;
            },
            set virtual_mode(value: boolean) {
                engine.virtual_mode = engine.mode === 'paper' || value;
            },
            getLastTick: () => this.ticks[this.ticks.length - 1]?.quote ?? 0,
            getLastDigit: () =>
                lastDigitFromQuote(
                    this.ticks[this.ticks.length - 1]?.quote_text ?? this.ticks[this.ticks.length - 1]?.quote ?? 0
                ),
            getTickDirection: () => tickDirection(this.ticks),
            purchase: async (contract_type: string) => {
                if (this.open_contract_id || this.paper_contract_open) return;
                if (!Number.isFinite(options.amount) || options.amount <= 0) {
                    throw new Error('The calculated stake must be greater than zero.');
                }
                if (
                    !['ACCU', 'MULTUP', 'MULTDOWN'].includes(contract_type) &&
                    (!Number.isFinite(options.duration) || options.duration <= 0)
                ) {
                    throw new Error('The calculated contract duration must be greater than zero.');
                }
                if (this.risk_limits.max_stake > 0 && options.amount > this.risk_limits.max_stake) {
                    throw new Error(
                        `Calculated stake ${options.amount} exceeds the stake limit ${this.risk_limits.max_stake}.`
                    );
                }
                const selected_contracts = getContracts(options.trade_category, options.trade_type)
                    .map(contract => contract.value)
                    .filter(value => value !== 'BOTH');
                const allowed_contracts =
                    options.contract_type === 'BOTH' ? selected_contracts : [options.contract_type];
                if (!allowed_contracts.includes(contract_type)) {
                    throw new Error(
                        `${contract_type} does not match the selected ${options.trade_type} trade parameters.`
                    );
                }
                if (!this.verifySafetyBeforePurchase(options, contract_type)) return;
                await this.buyContract(options, contract_type);
            },
            sellAtMarket: async () => {
                await this.sellOpenContract();
            },
            isSellAvailable: () => this.can_sell,
            isLastResult: (result: string) => this.last_contract_result === result,
            getLastContractDetail: (detail_index: string) => this.last_contract_details[detail_index] ?? null,
            tradeAgain: () => {
                this.trade_again_requested = true;
            },
            waitTicks: async (count: number) => {
                for (let i = 0; i < count && this.running; i++) {
                    await this.waitForTick();
                }
            },
            getTradeMetric: (metric: string) => {
                const metrics: Record<string, number> = {
                    profit: this.stats.profit,
                    total_stake: this.stats.total_stake,
                    total_payout: this.stats.total_payout,
                    runs: this.stats.number_of_runs,
                    won: this.stats.contracts_won,
                    lost: this.stats.contracts_lost,
                    last_profit: Number(this.last_contract_details['4']) || 0,
                };
                return metrics[metric] ?? 0;
            },
            getStrategyParameter: (parameter: string) => Number(this.variables[`__strategy_${parameter}`]) || 0,
            setStrategyParameter: (parameter: string, value: number) => {
                this.variables[`__strategy_${parameter}`] = value;
            },
            notify: (message: string, color?: 'blue' | 'green' | 'red' | 'yellow', sound?: 'silent' | 'chime' | 'alert') => {
                this.log('notify', message, color);
                if (sound && sound !== 'silent' && typeof window !== 'undefined' && window.AudioContext) {
                    try {
                        const audio = new window.AudioContext();
                        const oscillator = audio.createOscillator();
                        const gain = audio.createGain();
                        oscillator.type = 'sine';
                        oscillator.frequency.value = sound === 'alert' ? 880 : 660;
                        gain.gain.setValueAtTime(0.0001, audio.currentTime);
                        gain.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.02);
                        gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + (sound === 'alert' ? 0.32 : 0.18));
                        oscillator.connect(gain);
                        gain.connect(audio.destination);
                        oscillator.start();
                        oscillator.stop(audio.currentTime + (sound === 'alert' ? 0.34 : 0.2));
                        oscillator.onended = () => void audio.close();
                    } catch {
                        // Browser audio can be unavailable or blocked; the journal notification still appears.
                    }
                }
            },
            isRunning: () => this.running,
        };
    }

    private async buyContract(options: TTradeOptions, contract_type: string) {
        if (!this.verifySafetyBeforePurchase(options, contract_type)) return;
        if (this.available_contract_types && !this.available_contract_types.has(contract_type)) {
            throw new Error(`${contract_type} is not currently available for ${options.symbol} on this Deriv account.`);
        }
        if (this.virtual_mode) {
            this.paper_contract_open = true;
            try {
                this.log('info', `Paper quote requested for ${contract_type}; no Deriv contract will be bought`);
                await this.simulateContract(options, contract_type);
            } finally {
                this.paper_contract_open = false;
            }
            return;
        }

        const proposal = await this.requestProposal(options, contract_type);
        if (proposal.error || !proposal.proposal) {
            throw new Error(proposal.error?.message || 'Proposal failed');
        }
        if (!this.running) {
            this.log('info', 'Stop requested before purchase; proposal was not bought');
            return;
        }
        if (!this.verifySafetyBeforePurchase(options, contract_type)) return;
        this.log('info', `Live quote received for ${contract_type}; sending buy request`);

        const buySocket = typeof this.WS.authorized?.buy === 'function' ? this.WS.authorized : this.WS;
        const sendBuy = buySocket.buy;
        if (typeof sendBuy !== 'function') throw new Error('The trading connection cannot buy contracts.');
        const buy: TBuyResponse = await withRequestTimeout(
            sendBuy.call(buySocket, {
                proposal_id: proposal.proposal.id,
                price: proposal.proposal.ask_price,
            }),
            'Deriv purchase request'
        );

        if (buy.error || !buy.buy) {
            throw new Error(buy.error?.message || 'Buy failed');
        }

        const tx_id = String(buy.buy.contract_id);
        this.open_contract_id = buy.buy.contract_id;
        this.can_sell = false;
        this.sell_requested = false;
        this.open_tx_id = tx_id;
        this.stats.number_of_runs += 1;
        this.stats.total_stake += Number(buy.buy.buy_price || options.amount);
        this.callbacks.onStats({ ...this.stats });
        this.callbacks.onTransaction({
            id: tx_id,
            contract_id: buy.buy.contract_id,
            reference: String(buy.buy.transaction_id || buy.buy.contract_id),
            trade_type: contract_type,
            contract_type,
            barrier: options.barrier || options.prediction,
            symbol: options.symbol,
            currency: options.currency || this.currency,
            duration: options.duration,
            duration_unit: options.duration_unit,
            started_at: Date.now(),
            entry_spot: proposal.proposal.spot,
            buy_price: Number(buy.buy.buy_price),
            payout: Number(buy.buy.payout || 0),
            status: 'open',
            time: Date.now(),
        });
        this.log('success', `Purchased ${contract_type} · contract ${buy.buy.contract_id}`);
        this.subscribeOpenContract(buy.buy.contract_id);
    }

    private async simulateContract(options: TTradeOptions, contract_type: string) {
        if (['ACCU', 'MULTUP', 'MULTDOWN'].includes(contract_type)) {
            throw new Error(
                `${contract_type} contracts are available in live trading only; paper mode does not simulate their lifecycle.`
            );
        }
        if (this.risk_limits.max_stake > 0 && options.amount > this.risk_limits.max_stake) {
            throw new Error(
                `Configured stake ${options.amount} exceeds the stake limit ${this.risk_limits.max_stake}.`
            );
        }
        if (['RUNHIGH', 'RUNLOW'].includes(contract_type) && options.duration_unit !== 't') {
            throw new Error(`${contract_type} contracts require a duration measured in ticks.`);
        }
        const proposal = await this.requestProposal(options, contract_type);
        if (proposal.error || !proposal.proposal)
            throw new Error(proposal.error?.message || 'Could not price paper trade');
        const payout = Number(proposal.proposal.payout);
        if (!Number.isFinite(payout) || payout <= 0) {
            throw new Error('Paper trade quote did not include a valid payout.');
        }
        const start = this.ticks[this.ticks.length - 1]?.quote ?? Number(proposal.proposal.spot ?? 0);
        const required_ticks = options.duration_unit === 't' ? Math.max(1, Math.floor(options.duration)) : 1;
        const id = `paper-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        this.stats.number_of_runs += 1;
        this.stats.total_stake += options.amount;
        this.callbacks.onStats({ ...this.stats });
        this.callbacks.onTransaction({
            id,
            reference: 'PAPER',
            trade_type: contract_type,
            contract_type,
            barrier: options.barrier || options.prediction,
            symbol: options.symbol,
            currency: this.currency,
            duration: options.duration,
            duration_unit: options.duration_unit,
            started_at: Date.now(),
            entry_spot: start,
            buy_price: options.amount,
            payout,
            status: 'open',
            time: Date.now(),
        });
        this.log('info', `Paper contract is open; waiting for ${required_ticks} tick(s) to settle`);
        const start_epoch = this.ticks[this.ticks.length - 1]?.epoch ?? Date.now() / 1000;
        let end = start;
        let end_epoch = start_epoch;
        let elapsed_ticks = 0;
        const contract_path = [start];
        while (this.running) {
            await this.waitForTick();
            const tick = this.ticks[this.ticks.length - 1];
            if (tick) {
                end = tick.quote;
                end_epoch = tick.epoch;
                elapsed_ticks += 1;
                contract_path.push(tick.quote);
                const progress_update: Partial<TBotTransaction> = { ticks_elapsed: elapsed_ticks };
                if (contract_type === 'DIGITEVEN' || contract_type === 'DIGITODD') {
                    const tick_is_even = lastDigitFromQuote(tick.quote_text ?? tick.quote) % 2 === 0;
                    const is_winning_tick = contract_type === 'DIGITEVEN' ? tick_is_even : !tick_is_even;
                    progress_update.current_value = is_winning_tick ? payout : 0;
                    progress_update.profit = is_winning_tick ? payout - options.amount : -options.amount;
                }
                this.callbacks.onTransactionUpdate(id, progress_update);
                const timeduration = options.duration * DURATION_SECONDS[options.duration_unit];
                if (
                    options.duration_unit === 't'
                        ? elapsed_ticks >= required_ticks
                        : end_epoch - start_epoch >= timeduration
                )
                    break;
            }
        }
        if (!this.running) {
            this.callbacks.onTransactionUpdate(id, { status: 'error' });
            return;
        }

        const end_digit = lastDigitFromQuote(end);
        let won: boolean;
        switch (contract_type) {
            case 'CALL': won = end > start; break;
            case 'CALLE': won = end >= start; break;
            case 'PUT': won = end < start; break;
            case 'PUTE': won = end <= start; break;
            case 'DIGITEVEN': won = end_digit % 2 === 0; break;
            case 'DIGITODD': won = end_digit % 2 !== 0; break;
            case 'DIGITMATCH': won = end_digit === Number(options.barrier); break;
            case 'DIGITDIFF': won = end_digit !== Number(options.barrier); break;
            case 'DIGITOVER': won = end_digit > Number(options.barrier); break;
            case 'DIGITUNDER': won = end_digit < Number(options.barrier); break;
            case 'RUNHIGH':
                won = contract_path.length === required_ticks + 1 && contract_path.slice(1).every((quote, index) => quote > contract_path[index]);
                break;
            case 'RUNLOW':
                won = contract_path.length === required_ticks + 1 && contract_path.slice(1).every((quote, index) => quote < contract_path[index]);
                break;
            default:
                this.callbacks.onTransactionUpdate(id, { status: 'error', current_value: 0, profit: -options.amount });
                throw new Error(`Paper mode does not yet support ${contract_type}.`);
        }

        const profit = won ? payout - options.amount : -options.amount;
        this.last_contract_result = won ? 'win' : 'loss';
        this.stats.total_payout += won ? payout : 0;
        this.stats.profit += profit;
        if (won) {
            this.stats.contracts_won += 1;
            this.consecutive_losses = 0;
        } else {
            this.stats.contracts_lost += 1;
            this.consecutive_losses += 1;
        }
        this.callbacks.onStats({ ...this.stats });
        this.callbacks.onTransactionUpdate(id, {
            entry_spot: start,
            exit_spot: end,
            current_value: won ? payout : 0,
            payout: won ? payout : 0,
            profit,
            ticks_elapsed: elapsed_ticks,
            status: won ? 'won' : 'lost',
        });
        this.log(
            won ? 'success' : 'error',
            `Paper ${contract_type} ${won ? 'won' : 'lost'} · P/L ${profit.toFixed(2)}`
        );
    }

    private async requestProposal(options: TTradeOptions, contract_type: string): Promise<TProposalResponse> {
        if (BARRIER_CONTRACTS.includes(contract_type) && options.barrier === '') {
            throw new Error(`Set a barrier value before using ${contract_type}.`);
        }
        if (contract_type === 'DIGITUNDER' && (Number(options.barrier) < 1 || Number(options.barrier) > 9)) {
            throw new Error('DIGITUNDER requires a barrier from 1 to 9.');
        }
        if (contract_type === 'DIGITOVER' && (Number(options.barrier) < 0 || Number(options.barrier) > 8)) {
            throw new Error('DIGITOVER requires a barrier from 0 to 8.');
        }
        const payload = buildProposalPayload(options, contract_type, this.currency);

        const requestSocket = typeof this.WS.authorized?.send === 'function' ? this.WS.authorized : this.WS;
        const send = requestSocket.send;
        if (!send) {
            throw new Error('WebSocket is not ready');
        }
        this.log('info', `Requesting ${this.mode === 'paper' ? 'paper' : 'live'} quote for ${contract_type}`);
        return withRequestTimeout(send.call(requestSocket, payload), 'Deriv quote request');
    }

    private async validateMarketSelection(symbol: string) {
        const activeSymbolsSocket = typeof this.WS?.activeSymbols === 'function' ? this.WS : this.WS?.authorized;
        const contractsSocket = this.WS?.storage?.contractsFor ? this.WS : this.WS?.authorized;
        const activeSymbolsApi = activeSymbolsSocket?.activeSymbols;
        const contractsForApi = contractsSocket?.storage?.contractsFor;
        if (typeof activeSymbolsApi !== 'function' || typeof contractsForApi !== 'function') {
            this.log(
                'notify',
                'This connection cannot check the live Deriv market catalogue; proposal validation will decide availability.'
            );
            return;
        }

        const [activeResponse, contractResponse] = await Promise.all([
            activeSymbolsApi.call(activeSymbolsSocket, 'brief'),
            contractsForApi.call(contractsSocket.storage, symbol),
        ]);
        if (activeResponse?.error)
            throw new Error(activeResponse.error.message || 'Could not load active Deriv markets.');
        if (contractResponse?.error) {
            throw new Error(contractResponse.error.message || `Could not load available contracts for ${symbol}.`);
        }

        const contracts = contractResponse?.contracts_for?.available;
        if (Array.isArray(contracts)) {
            this.available_contract_types = new Set(
                contracts.map((contract: { contract_type: string }) => contract.contract_type)
            );
            this.log('info', `Loaded ${this.available_contract_types.size} available contract types for ${symbol}`);
        }
    }

    private async confirmContractIsOpen(contract_id: number) {
        const socket = typeof this.WS.authorized?.send === 'function' ? this.WS.authorized : this.WS;
        if (typeof socket.send !== 'function') {
            throw new Error('Cannot verify the saved open trade. Check your Deriv portfolio before starting this bot.');
        }
        const response = await socket.send({ portfolio: 1 });
        if (response?.error) {
            throw new Error(response.error.message || 'Could not verify the saved open trade against your portfolio.');
        }
        const openContracts = response?.portfolio?.contracts;
        if (
            !Array.isArray(openContracts) ||
            !openContracts.some((contract: { contract_id: number }) => Number(contract.contract_id) === contract_id)
        ) {
            throw new Error(
                `Saved contract ${contract_id} is not in the current open portfolio. Check Deriv contract history before starting new trades.`
            );
        }
    }

    private subscribeOpenContract(contract_id: number) {
        this.unsubscribeContract?.();
        const contractSocket =
            typeof this.WS.subscribeProposalOpenContract === 'function' ? this.WS : this.WS.authorized;
        const subscribe = contractSocket?.subscribeProposalOpenContract?.bind(contractSocket);
        if (!subscribe) return;
        const subscriber = subscribe(contract_id, (response: TPocResponse) => {
            this.handlePoc(response);
        });
        this.unsubscribeContract = () => {
            subscriber?.unsubscribe?.();
        };
        if (!this.reconnectHandler && typeof this.WS.setOnReconnect === 'function') {
            this.reconnectHandler = () => {
                if (this.open_contract_id) this.subscribeOpenContract(this.open_contract_id);
            };
            this.WS.setOnReconnect(this.reconnectHandler);
        }
    }

    private handlePoc(response: TPocResponse) {
        const poc = response.proposal_open_contract;
        if (!poc || !this.open_tx_id) return;

        this.can_sell = Boolean(poc.is_valid_to_sell);

        if (!poc.is_sold && !['sold', 'won', 'lost'].includes(poc.status || '')) {
            this.callbacks.onTransactionUpdate(this.open_tx_id, {
                current_value: Number(poc.bid_price ?? poc.buy_price ?? 0),
                profit: Number(poc.profit || 0),
                can_sell: this.can_sell,
                entry_spot: poc.entry_spot_display_value || poc.entry_spot,
                ticks_elapsed: Number(poc.tick_count || 0),
            });
        }

        // Some digit contracts (including Even/Odd) report expiry before the
        // final status/is_sold fields are populated. Treat is_expired as the
        // lifecycle completion signal so the bot can release the next trade.
        if (poc.is_sold || poc.is_expired || poc.status === 'sold' || poc.status === 'won' || poc.status === 'lost') {
            const profit = Number(poc.profit || 0);
            const won = profit >= 0;
            this.last_contract_result = won ? 'win' : 'loss';
            this.last_contract_details = {
                '1': this.open_contract_id,
                '2': Number(poc.buy_price || 0),
                '3': Number(poc.payout || 0),
                '4': profit,
                '5': poc.contract_type || '',
                '6': Number(poc.date_start || 0),
                '7': poc.entry_spot_display_value || poc.entry_spot || 0,
                '8': Number(poc.exit_tick_time || poc.date_expiry || 0),
                '9': poc.exit_tick_display_value || poc.exit_tick || 0,
                '10': poc.barrier || '',
                '11': this.last_contract_result,
            };
            this.stats.profit += profit;
            this.stats.total_payout += Number(poc.payout || 0);
            if (won) this.stats.contracts_won += 1;
            if (won) this.consecutive_losses = 0;
            else {
                this.stats.contracts_lost += 1;
                this.consecutive_losses += 1;
            }
            this.callbacks.onStats({ ...this.stats });
            this.callbacks.onTransactionUpdate(this.open_tx_id, {
                status: won ? 'won' : 'lost',
                profit,
                entry_spot: poc.entry_spot_display_value || poc.entry_spot,
                exit_spot: poc.exit_tick_display_value || poc.exit_tick,
                payout: Number(poc.payout || 0),
                current_value: Number(poc.bid_price || 0),
                can_sell: Boolean(poc.is_valid_to_sell),
            });
            this.log(won ? 'success' : 'error', `Contract ${won ? 'won' : 'lost'} · P/L ${profit.toFixed(2)}`);
            this.open_contract_id = null;
            this.open_tx_id = null;
            this.can_sell = false;
            this.sell_requested = false;
            this.cleanupContractSubscription();
        }
    }

    private async waitUntilSold(options: TTradeOptions, sell_block: TBlockLike | null) {
        const sell_logic =
            sell_block?.getInputTargetBlock('DURING_PURCHASE_STACK') ??
            sell_block?.getInputTargetBlock('SELL_LOGIC') ??
            null;
        while (this.open_contract_id) {
            if (this.running && sell_logic) {
                try {
                    await evaluateStatements(sell_logic, this.createContext(options));
                } catch (error) {
                    this.log('error', error instanceof Error ? error.message : String(error));
                }
            }
            await sleep(400);
        }
    }

    private async sellOpenContract() {
        if (!this.open_contract_id || this.sell_requested) return;
        const sellSocket = typeof this.WS.authorized?.sell === 'function' ? this.WS.authorized : this.WS;
        const sell = sellSocket.sell;
        if (!sell) return;
        const response = await sell.call(sellSocket, this.open_contract_id, 0);
        if (response?.error) {
            throw new Error(response.error.message || 'Sell failed');
        }
        this.sell_requested = true;
        this.log('info', 'Sell requested');
    }

    private async subscribeTicks(symbol: string) {
        if (this.current_symbol === symbol && this.unsubscribeTicks) return;
        this.cleanupTickSubscription();
        this.ticks = [];
        this.current_symbol = symbol;

        const historyRequest = {
            ticks_history: symbol,
            adjust_start_time: 1,
            count: 200,
            end: 'latest',
            style: 'ticks',
        };
        const getHistory = this.WS.getTicksHistory || this.WS.send;
        if (typeof getHistory !== 'function') {
            throw new Error('Market data is unavailable: the trading connection cannot load tick history.');
        }
        const history = await getHistory.call(this.WS, historyRequest);
        if (history?.error) {
            throw new Error(history.error.message || 'Could not load market tick history');
        }
        if (history?.history?.prices) {
            const times: number[] = history.history.times || [];
            this.ticks = history.history.prices.map((quote: number, index: number) => ({
                epoch: times[index] || Date.now() / 1000,
                quote: Number(quote),
                quote_text: String(quote),
            }));
        }

        const tickSocket = typeof this.WS.subscribeTicksHistory === 'function' ? this.WS : this.WS.authorized;
        const subscribeTicks = tickSocket?.subscribeTicksHistory;
        if (typeof subscribeTicks !== 'function') {
            throw new Error('Live market data is unavailable: the trading connection cannot subscribe to ticks.');
        }
        const subscriber = subscribeTicks.call(
            tickSocket,
            { ...historyRequest, subscribe: 1 },
            (response: { tick?: { epoch?: number; quote?: number | string } }) => {
                if (response?.tick?.quote == null) return;
                this.ticks.push({
                    epoch: Number(response.tick.epoch || Date.now() / 1000),
                    quote: Number(response.tick.quote),
                    quote_text: String(response.tick.quote),
                });
                if (this.ticks.length > 200) this.ticks.shift();
                this.flushTickWaiters();
            }
        );
        this.unsubscribeTicks = () => subscriber?.unsubscribe?.();
    }

    private waitForTick() {
        if (!this.running) return Promise.resolve();
        return new Promise<void>((resolve, reject) => {
            const timer = window.setTimeout(() => {
                if (this.ticks.length) resolve();
                else reject(new Error('Timed out waiting for market ticks'));
            }, 15000);
            this.tickWaiters.push(() => {
                window.clearTimeout(timer);
                resolve();
            });
        });
    }

    private flushTickWaiters() {
        const waiters = this.tickWaiters.splice(0);
        waiters.forEach(resolve => resolve());
    }

    private startRiskAlertTracking() {
        if (typeof window === 'undefined' || this.riskAlertListener) return;
        this.activeRiskLedger.clear();
        this.riskAlertListener = event => {
            const alert = (event as CustomEvent<TMarketRiskAlert>).detail;
            if (!alert || alert.riskLevel !== 'HIGH' || !alert.barrierType || alert.barrierValue === undefined) return;
            const type = alert.barrierType.toUpperCase().replace(/^DIGIT/, '');
            if (type !== 'OVER' && type !== 'UNDER') return;
            const barrier = String(alert.barrierValue);
            const symbol = alert.symbol || '*';
            this.activeRiskLedger.set(`${symbol}:${type}:${barrier}`, Date.now() + MARKET_RISK_TTL_MS);
        };
        window.addEventListener('marketRiskAlert', this.riskAlertListener);
    }

    private stopRiskAlertTracking() {
        if (typeof window !== 'undefined' && this.riskAlertListener) {
            window.removeEventListener('marketRiskAlert', this.riskAlertListener);
        }
        this.riskAlertListener = null;
        this.activeRiskLedger.clear();
    }

    private verifySafetyBeforePurchase(options: TTradeOptions, contract_type: string) {
        const normalized_type = contract_type.toUpperCase().replace(/^DIGIT/, '');
        if (normalized_type !== 'OVER' && normalized_type !== 'UNDER') return true;
        const barrier = String(Number(options.barrier || options.prediction || 0));
        const now = Date.now();
        // Keep the purchase gate effective even when the analyser page is not mounted.
        // The bot has its own rolling tick feed and applies the same structural threshold.
        const recent_ticks = this.ticks.slice(-100);
        if (recent_ticks.length === 100) {
            const barrier_value = Number(barrier);
            const losing_count = recent_ticks.filter(tick => {
                const digit = lastDigitFromQuote(tick.quote_text ?? tick.quote);
                return normalized_type === 'OVER' ? digit <= barrier_value : digit >= barrier_value;
            }).length;
            const risk_pct = (losing_count / recent_ticks.length) * 100;
            const expected = (normalized_type === 'OVER' ? barrier_value + 1 : 10 - barrier_value) * 10;
            if (risk_pct > expected + 3) {
                this.activeRiskLedger.set(`${options.symbol}:${normalized_type}:${barrier}`, now + MARKET_RISK_TTL_MS);
            }
        }
        const is_blocked = [`${options.symbol}:${normalized_type}:${barrier}`, `*:${normalized_type}:${barrier}`].some(
            key => {
                const expires_at = this.activeRiskLedger.get(key);
                if (!expires_at) return false;
                if (expires_at <= now) {
                    this.activeRiskLedger.delete(key);
                    return false;
                }
                this.log(
                    'notify',
                    `Bot skipped ${contract_type} ${barrier} on ${options.symbol}: the analyser marked this market barrier high risk. Try again after the 5-second safety window.`
                );
                return true;
            }
        );
        return !is_blocked;
    }

    private cleanupTickSubscription() {
        this.unsubscribeTicks?.();
        this.unsubscribeTicks = null;
        this.flushTickWaiters();
    }

    private cleanupContractSubscription() {
        this.unsubscribeContract?.();
        this.unsubscribeContract = null;
        if (this.reconnectHandler && typeof this.WS.removeOnReconnect === 'function') {
            this.WS.removeOnReconnect(this.reconnectHandler);
        }
        this.reconnectHandler = null;
    }

    private log(type: TJournalEntry['type'], message: string, color?: TJournalEntry['color']) {
        this.callbacks.onJournal({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            time: Date.now(),
            type,
            message,
            color,
        });
    }
}
