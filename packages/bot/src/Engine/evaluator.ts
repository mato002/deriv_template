import { TBlockLike, TDurationUnit, TTick, TTradeOptions } from '../Types';

export type TRestartPolicy = {
    trade_again: boolean;
    max_loss?: number;
    max_trades?: number;
};

export type TRuntimeContext = {
    ticks: TTick[];
    variables: Record<string, unknown>;
    virtual_mode: boolean;
    getLastTick: () => number;
    getLastDigit: () => number;
    getTickDirection: () => 'rise' | 'fall' | 'none';
    purchase: (contract_type: string) => Promise<void>;
    sellAtMarket: () => Promise<void>;
    waitTicks: (count: number) => Promise<void>;
    notify: (message: string, color?: 'blue' | 'green' | 'red' | 'yellow', sound?: 'silent' | 'chime' | 'alert') => void;
    getTradeMetric?: (metric: string) => number;
    getStrategyParameter?: (parameter: string) => number;
    setStrategyParameter?: (parameter: string, value: number) => void;
    isRunning: () => boolean;
    isSellAvailable?: () => boolean;
    isLastResult?: (result: string) => boolean;
    getLastContractDetail?: (detail_index: string) => unknown;
    tradeAgain?: () => void;
};

const fieldString = (block: TBlockLike, name: string, fallback = '') => String(block.getFieldValue(name) ?? fallback);

const fieldNumber = (block: TBlockLike, name: string, fallback = 0) => {
    const value = Number(block.getFieldValue(name));
    return Number.isFinite(value) ? value : fallback;
};

const fieldChecked = (block: TBlockLike, name: string) => {
    const value = block.getFieldValue(name);
    return value === 'TRUE' || value === true;
};

const numberInput = (block: TBlockLike, name: string, fallback: number): number => {
    const connected = block.getInputTargetBlock(name);
    if (!connected) return fieldNumber(block, name, fallback);
    if (connected.type !== 'math_number' && connected.type !== 'math_number_positive') return fallback;
    const value = Number(connected.getFieldValue('NUM') ?? connected.getFieldValue('TEXT'));
    return Number.isFinite(value) ? value : fallback;
};

const findBlockInStack = (block: TBlockLike | null, type: string): TBlockLike | null => {
    let current = block;
    while (current) {
        if (current.type === type) return current;
        current = current.getNextBlock();
    }
    return null;
};

export const extractTradeOptions = (trade_block: TBlockLike | null, fallback_currency = 'USD'): TTradeOptions => {
    const trade_chain = trade_block?.getInputTargetBlock('TRADE_OPTIONS');
    const official_trade_options = trade_block?.getInputTargetBlock('SUBMARKET');
    const is_deriv_layout = trade_chain?.type === 'trade_definition_market';
    const is_accumulator = official_trade_options?.type === 'trade_definition_accumulator';
    const is_multiplier = official_trade_options?.type === 'trade_definition_multiplier';
    const trade_type_block = is_deriv_layout ? trade_chain?.getNextBlock() : null;
    const contract_type_block = trade_type_block?.getNextBlock() ?? null;
    const candle_block = contract_type_block?.getNextBlock() ?? null;
    const restart_buy_block = candle_block?.getNextBlock() ?? null;
    const restart_error_block = restart_buy_block?.getNextBlock() ?? null;
    const options_block = is_deriv_layout ? official_trade_options : trade_chain;
    const category = is_deriv_layout
        ? trade_type_block
            ? fieldString(trade_type_block, 'TRADETYPECAT_LIST', 'callput')
            : 'callput'
        : trade_block
          ? fieldString(trade_block, 'TRADE_CATEGORY', 'callput')
          : 'callput';
    const contract_type = is_deriv_layout
        ? contract_type_block
            ? fieldString(contract_type_block, 'TYPE_LIST', 'CALL')
            : 'CALL'
        : trade_block
          ? fieldString(trade_block, 'CONTRACT_TYPE', 'BOTH')
          : 'BOTH';
    const prediction = options_block ? numberInput(options_block, 'PREDICTION', 0) : 0;
    const barrier = options_block ? numberInput(options_block, 'BARRIER', 0) : 0;
    const limit_stack = is_accumulator
        ? (official_trade_options?.getInputTargetBlock('ACCUMULATOR_PARAMS') ?? null)
        : is_multiplier
          ? (official_trade_options?.getInputTargetBlock('MULTIPLIER_PARAMS') ?? null)
          : null;
    const accumulator_take_profit = findBlockInStack(limit_stack, 'accumulator_take_profit');
    const multiplier_take_profit = findBlockInStack(limit_stack, 'multiplier_take_profit');
    const multiplier_stop_loss = findBlockInStack(limit_stack, 'multiplier_stop_loss');
    return {
        market: is_deriv_layout
            ? fieldString(trade_chain!, 'MARKET_LIST', 'synthetic_index')
            : trade_block
              ? fieldString(trade_block, 'MARKET', 'synthetic_index')
              : 'synthetic_index',
        submarket: is_deriv_layout
            ? fieldString(trade_chain!, 'SUBMARKET_LIST', 'random_index')
            : trade_block
              ? fieldString(trade_block, 'SUBMARKET', 'random_index')
              : 'random_index',
        symbol: is_deriv_layout
            ? fieldString(trade_chain!, 'SYMBOL_LIST', '1HZ100V')
            : trade_block
              ? fieldString(trade_block, 'SYMBOL', '1HZ100V')
              : '1HZ100V',
        trade_category: category,
        trade_type: is_deriv_layout
            ? trade_type_block
                ? fieldString(trade_type_block, 'TRADETYPE_LIST', 'risefall')
                : 'risefall'
            : trade_block
              ? fieldString(trade_block, 'TRADE_TYPE', 'risefall')
              : 'risefall',
        contract_type,
        candle_interval: is_deriv_layout
            ? candle_block
                ? fieldNumber(candle_block, 'CANDLEINTERVAL_LIST', 60)
                : 60
            : trade_block
              ? fieldNumber(trade_block, 'CANDLE_INTERVAL', 60)
              : 60,
        restart_buy_on_error: is_deriv_layout
            ? restart_buy_block
                ? fieldChecked(restart_buy_block, 'TIME_MACHINE_ENABLED')
                : false
            : trade_block
              ? fieldChecked(trade_block, 'RESTART_ON_ERROR')
              : false,
        restart_last_trade_on_error: is_deriv_layout
            ? restart_error_block
                ? fieldChecked(restart_error_block, 'RESTARTONERROR')
                : false
            : trade_block
              ? fieldChecked(trade_block, 'RESTART_LAST_TRADE')
              : false,
        duration: options_block && !is_accumulator && !is_multiplier ? numberInput(options_block, 'DURATION', 1) : 1,
        duration_unit: (options_block
            ? fieldString(options_block, is_deriv_layout ? 'DURATIONTYPE_LIST' : 'DURATION_UNIT', 't')
            : 't') as TDurationUnit,
        amount: options_block ? numberInput(options_block, 'AMOUNT', 1) : 1,
        currency: options_block
            ? fieldString(options_block, is_deriv_layout ? 'CURRENCY_LIST' : 'CURRENCY', fallback_currency)
            : fallback_currency,
        // Zero is a valid barrier for DIGITOVER / DIGITMATCH / DIGITDIFF.
        // Do not use truthiness here: it turns a configured zero into “missing”.
        barrier:
            options_block && category === 'digits'
                ? String(barrier)
                : barrier
                  ? String(barrier)
                  : prediction
                    ? String(prediction)
                    : '',
        prediction: prediction ? String(prediction) : undefined,
        growth_rate: is_accumulator ? fieldNumber(official_trade_options!, 'GROWTHRATE_LIST', 0.01) : undefined,
        multiplier: is_multiplier ? fieldNumber(official_trade_options!, 'MULTIPLIERTYPE_LIST', 1) : undefined,
        take_profit: accumulator_take_profit
            ? numberInput(accumulator_take_profit, 'AMOUNT', 0)
            : multiplier_take_profit
              ? numberInput(multiplier_take_profit, 'AMOUNT', 0)
              : undefined,
        stop_loss: multiplier_stop_loss ? numberInput(multiplier_stop_loss, 'AMOUNT', 0) : undefined,
    };
};

export const extractRestartPolicy = (restart_block: TBlockLike | null): TRestartPolicy => {
    const policy: TRestartPolicy = { trade_again: false };
    let current =
        restart_block?.getInputTargetBlock('AFTERPURCHASE_STACK') ??
        restart_block?.getInputTargetBlock('RESTART_LOGIC') ??
        null;
    while (current) {
        if (current.type === 'trade_again') policy.trade_again = true;
        if (current.type === 'max_loss') policy.max_loss = fieldNumber(current, 'AMOUNT');
        if (current.type === 'max_trades') policy.max_trades = fieldNumber(current, 'COUNT');
        current = current.getNextBlock();
    }
    return policy;
};

const compare = (left: unknown, op: string, right: unknown): boolean => {
    const a = Number(left);
    const b = Number(right);
    const numeric = Number.isFinite(a) && Number.isFinite(b);
    switch (op) {
        case 'EQ':
            return numeric ? a === b : String(left) === String(right);
        case 'NEQ':
            return numeric ? a !== b : String(left) !== String(right);
        case 'LT':
            return a < b;
        case 'LTE':
            return a <= b;
        case 'GT':
            return a > b;
        case 'GTE':
            return a >= b;
        default:
            return false;
    }
};

export const evaluateValue = async (block: TBlockLike | null, ctx: TRuntimeContext): Promise<unknown> => {
    if (!block) return null;
    switch (block.type) {
        case 'math_number':
        case 'math_number_positive':
            return fieldNumber(block, 'NUM');
        case 'text':
            return fieldString(block, 'TEXT');
        case 'logic_boolean':
            return fieldString(block, 'BOOL') === 'TRUE';
        case 'analysis_tick':
        case 'tick':
            return ctx.getLastTick();
        case 'analysis_last_digit':
        case 'last_digit':
            return ctx.getLastDigit();
        case 'analysis_digit_frequency': {
            const digit = Math.max(0, Math.min(9, Math.trunc(fieldNumber(block, 'DIGIT', 6))));
            const window_size = Math.max(1, Math.trunc(fieldNumber(block, 'WINDOW', 100)));
            const sample = ctx.ticks.slice(-window_size);
            if (!sample.length) return 0;
            const matches = sample.filter(tick => lastDigitFromQuote(tick.quote_text ?? tick.quote) === digit).length;
            return (matches / sample.length) * 100;
        }
        case 'analysis_tick_direction':
        case 'check_direction': {
            const direction = fieldString(block, 'CHECK_DIRECTION', fieldString(block, 'DIRECTION', 'rise'));
            return direction === '' ? ctx.getTickDirection() === 'none' : ctx.getTickDirection() === direction;
        }
        case 'tick_string':
            return String(ctx.getLastTick());
        case 'ticks':
            return ctx.ticks.map(tick => tick.quote);
        case 'ticks_string':
            return ctx.ticks.map(tick => String(tick.quote)).join(',');
        case 'math_constant': {
            const values: Record<string, number> = {
                PI: Math.PI,
                E: Math.E,
                GOLDEN_RATIO: (1 + Math.sqrt(5)) / 2,
                SQRT2: Math.SQRT2,
                SQRT1_2: Math.SQRT1_2,
                INFINITY: Number.POSITIVE_INFINITY,
            };
            return values[fieldString(block, 'CONSTANT', 'PI')] ?? Math.PI;
        }
        case 'math_random_float':
            return Math.random();
        case 'math_constrain': {
            const value = Number(await evaluateValue(block.getInputTargetBlock('VALUE'), ctx)) || 0;
            const low = Number(await evaluateValue(block.getInputTargetBlock('LOW'), ctx)) || 0;
            const high = Number(await evaluateValue(block.getInputTargetBlock('HIGH'), ctx)) || 0;
            return Math.min(Math.max(value, Math.min(low, high)), Math.max(low, high));
        }
        case 'math_trig': {
            const value = Number(await evaluateValue(block.getInputTargetBlock('NUM'), ctx)) || 0;
            const radians = (value * Math.PI) / 180;
            switch (fieldString(block, 'OP', 'SIN')) {
                case 'COS':
                    return Math.cos(radians);
                case 'TAN':
                    return Math.tan(radians);
                case 'ASIN':
                    return (Math.asin(value) * 180) / Math.PI;
                case 'ACOS':
                    return (Math.acos(value) * 180) / Math.PI;
                case 'ATAN':
                    return (Math.atan(value) * 180) / Math.PI;
                default:
                    return Math.sin(radians);
            }
        }
        case 'math_number_property': {
            const value = Number(await evaluateValue(block.getInputTargetBlock('NUMBER_TO_CHECK'), ctx)) || 0;
            switch (fieldString(block, 'PROPERTY', 'EVEN')) {
                case 'ODD':
                    return Number.isInteger(value) && Math.abs(value % 2) === 1;
                case 'PRIME': {
                    if (!Number.isInteger(value) || value < 2) return false;
                    for (let divisor = 2; divisor <= Math.sqrt(value); divisor++) {
                        if (value % divisor === 0) return false;
                    }
                    return true;
                }
                case 'WHOLE':
                    return Number.isInteger(value);
                case 'POSITIVE':
                    return value > 0;
                case 'NEGATIVE':
                    return value < 0;
                case 'DIVISIBLE_BY': {
                    const divisor = Number(await evaluateValue(block.getInputTargetBlock('DIVISOR'), ctx));
                    return divisor !== 0 && value % divisor === 0;
                }
                default:
                    return Number.isInteger(value) && value % 2 === 0;
            }
        }
        case 'check_sell':
            return ctx.isSellAvailable?.() ?? false;
        case 'contract_check_result':
            return ctx.isLastResult?.(fieldString(block, 'CHECK_RESULT', 'win')) ?? false;
        case 'read_details':
            return ctx.getLastContractDetail?.(fieldString(block, 'DETAIL_INDEX')) ?? null;
        case 'logic_compare': {
            const left = await evaluateValue(block.getInputTargetBlock('A'), ctx);
            const right = await evaluateValue(block.getInputTargetBlock('B'), ctx);
            return compare(left, fieldString(block, 'OP', 'EQ'), right);
        }
        case 'logic_operation': {
            const op = fieldString(block, 'OP', 'AND');
            const a = Boolean(await evaluateValue(block.getInputTargetBlock('A'), ctx));
            if (op === 'AND' && !a) return false;
            if (op === 'OR' && a) return true;
            const b = Boolean(await evaluateValue(block.getInputTargetBlock('B'), ctx));
            return op === 'OR' ? a || b : a && b;
        }
        case 'logic_negate':
            return !(await evaluateValue(block.getInputTargetBlock('BOOL'), ctx));
        case 'logic_ternary': {
            const cond = Boolean(await evaluateValue(block.getInputTargetBlock('IF'), ctx));
            return evaluateValue(block.getInputTargetBlock(cond ? 'THEN' : 'ELSE'), ctx);
        }
        case 'math_arithmetic': {
            const a = Number(await evaluateValue(block.getInputTargetBlock('A'), ctx)) || 0;
            const b = Number(await evaluateValue(block.getInputTargetBlock('B'), ctx)) || 0;
            switch (fieldString(block, 'OP', 'ADD')) {
                case 'MINUS':
                    return a - b;
                case 'MULTIPLY':
                    return a * b;
                case 'DIVIDE':
                    return b === 0 ? 0 : a / b;
                case 'POWER':
                    return a ** b;
                default:
                    return a + b;
            }
        }
        case 'math_single': {
            const n = Number(await evaluateValue(block.getInputTargetBlock('NUM'), ctx)) || 0;
            switch (fieldString(block, 'OP', 'ROOT')) {
                case 'ABS':
                    return Math.abs(n);
                case 'NEG':
                    return -n;
                case 'LN':
                    return Math.log(n);
                case 'LOG10':
                    return Math.log10(n);
                case 'EXP':
                    return Math.exp(n);
                case 'POW10':
                    return 10 ** n;
                default:
                    return Math.sqrt(n);
            }
        }
        case 'math_round': {
            const n = Number(await evaluateValue(block.getInputTargetBlock('NUM'), ctx)) || 0;
            const op = fieldString(block, 'OP', 'ROUND');
            if (op === 'ROUNDUP') return Math.ceil(n);
            if (op === 'ROUNDDOWN') return Math.floor(n);
            return Math.round(n);
        }
        case 'math_modulo': {
            const d = Number(await evaluateValue(block.getInputTargetBlock('DIVISOR'), ctx)) || 1;
            const n = Number(await evaluateValue(block.getInputTargetBlock('DIVIDEND'), ctx)) || 0;
            return n % d;
        }
        case 'math_random_int': {
            const from = Number(await evaluateValue(block.getInputTargetBlock('FROM'), ctx)) || 0;
            const to = Number(await evaluateValue(block.getInputTargetBlock('TO'), ctx)) || 0;
            const min = Math.ceil(Math.min(from, to));
            const max = Math.floor(Math.max(from, to));
            return Math.floor(Math.random() * (max - min + 1)) + min;
        }
        case 'variables_get':
            return ctx.variables[fieldString(block, 'VAR')] ?? 0;
        case 'trade_metric':
            return ctx.getTradeMetric?.(fieldString(block, 'METRIC', 'profit')) ?? 0;
        case 'strategy_parameter':
            return ctx.getStrategyParameter?.(fieldString(block, 'PARAMETER', 'initial_amount')) ?? 0;
        case 'next_trade_condition':
            return fieldString(block, 'CONDITION', 'even');
        case 'text_join': {
            const children = block.getChildren?.(false) ?? [];
            const parts = await Promise.all(children.map(child => evaluateValue(child, ctx)));
            return parts.map(part => String(part ?? '')).join('');
        }
        case 'lists_create_with':
            return Promise.all((block.getChildren?.(false) ?? []).map(child => evaluateValue(child, ctx)));
        case 'lists_length': {
            const list = await evaluateValue(block.getInputTargetBlock('VALUE'), ctx);
            return Array.isArray(list) || typeof list === 'string' ? list.length : 0;
        }
        case 'lists_isEmpty': {
            const list = await evaluateValue(block.getInputTargetBlock('VALUE'), ctx);
            return !Array.isArray(list) || list.length === 0;
        }
        case 'math_on_list': {
            const evaluated = await evaluateValue(block.getInputTargetBlock('LIST'), ctx);
            const values = (Array.isArray(evaluated) ? evaluated : [])
                .map(Number)
                .filter(Number.isFinite)
                .sort((a, b) => a - b);
            if (values.length === 0) return 0;
            const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
            switch (fieldString(block, 'OP', 'SUM')) {
                case 'MIN':
                    return values[0];
                case 'MAX':
                    return values[values.length - 1];
                case 'AVERAGE':
                    return mean;
                case 'MEDIAN':
                    return values[Math.floor(values.length / 2)];
                case 'STD_DEV':
                    return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
                case 'RANDOM':
                    return values[Math.floor(Math.random() * values.length)];
                case 'MODE': {
                    const counts = new Map<number, number>();
                    values.forEach(value => counts.set(value, (counts.get(value) ?? 0) + 1));
                    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
                }
                default:
                    return values.reduce((sum, value) => sum + value, 0);
            }
        }
        default:
            throw new Error(`This bot builder does not yet support the “${block.type}” value block.`);
    }
};

export const evaluateStatements = async (block: TBlockLike | null, ctx: TRuntimeContext): Promise<void> => {
    let current = block;
    while (current && ctx.isRunning()) {
        switch (current.type) {
            case 'purchase':
                await ctx.purchase(
                    fieldString(current, 'PURCHASE_LIST', fieldString(current, 'PURCHASE_TYPE', 'CALL'))
                );
                break;
            case 'sell_at_market':
                await ctx.sellAtMarket();
                break;
            case 'wait_ticks':
                await ctx.waitTicks(fieldNumber(current, 'COUNT', 1));
                break;
            case 'pause_after_loss':
                if (ctx.isLastResult?.('loss')) await ctx.waitTicks(fieldNumber(current, 'COUNT', 10));
                break;
            case 'custom_notification':
                ctx.notify(
                    fieldString(current, 'MESSAGE', 'Notification'),
                    fieldString(current, 'COLOR', 'blue') as 'blue' | 'green' | 'red' | 'yellow',
                    fieldString(current, 'SOUND', 'silent') as 'silent' | 'chime' | 'alert'
                );
                break;
            case 'virtual_hook':
                ctx.virtual_mode = fieldChecked(current, 'ENABLED');
                ctx.notify(ctx.virtual_mode ? 'Virtual mode enabled' : 'Virtual mode disabled');
                break;
            case 'variables_set':
                ctx.variables[fieldString(current, 'VAR')] = await evaluateValue(
                    current.getInputTargetBlock('VALUE'),
                    ctx
                );
                break;
            case 'set_strategy_parameter': {
                const parameter = fieldString(current, 'PARAMETER', 'initial_amount');
                const value = Number(await evaluateValue(current.getInputTargetBlock('VALUE'), ctx));
                if (Number.isFinite(value) && value >= 0) ctx.setStrategyParameter?.(parameter, value);
                break;
            }
            case 'controls_if': {
                const cond = Boolean(await evaluateValue(current.getInputTargetBlock('IF0'), ctx));
                if (cond) {
                    await evaluateStatements(current.getInputTargetBlock('DO0'), ctx);
                } else if (current.getInputTargetBlock('ELSE')) {
                    await evaluateStatements(current.getInputTargetBlock('ELSE'), ctx);
                }
                break;
            }
            case 'controls_repeat_ext': {
                const times = Math.max(0, Number(await evaluateValue(current.getInputTargetBlock('TIMES'), ctx)) || 0);
                for (let i = 0; i < times && ctx.isRunning(); i++) {
                    await evaluateStatements(current.getInputTargetBlock('DO'), ctx);
                }
                break;
            }
            case 'controls_whileUntil': {
                const mode = fieldString(current, 'MODE', 'WHILE');
                const shouldContinue = async () => {
                    const value = Boolean(await evaluateValue(current?.getInputTargetBlock('BOOL'), ctx));
                    return mode === 'UNTIL' ? !value : value;
                };
                let guard = 0;
                while (ctx.isRunning() && (await shouldContinue()) && guard < 1000) {
                    await evaluateStatements(current.getInputTargetBlock('DO'), ctx);
                    guard += 1;
                }
                break;
            }
            case 'trade_again':
                ctx.tradeAgain?.();
                break;
            case 'max_loss':
            case 'max_trades':
                break;
            default:
                throw new Error(`This bot builder does not yet support the “${current.type}” action block.`);
        }
        current = current.getNextBlock();
    }
};

export const lastDigitFromQuote = (quote: number | string): number => {
    const text = String(quote);
    const digits = text.replace(/\D/g, '');
    return Number(digits[digits.length - 1] ?? 0);
};

export const tickDirection = (ticks: TTick[]): 'rise' | 'fall' | 'none' => {
    if (ticks.length < 2) return 'none';
    const prev = ticks[ticks.length - 2].quote;
    const last = ticks[ticks.length - 1].quote;
    if (last > prev) return 'rise';
    if (last < prev) return 'fall';
    return 'none';
};
