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
    notify: (message: string) => void;
    isRunning: () => boolean;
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

export const extractTradeOptions = (trade_block: TBlockLike | null, fallback_currency = 'USD'): TTradeOptions => {
    const options_block = trade_block?.getInputTargetBlock('TRADE_OPTIONS');
    return {
        market: trade_block ? fieldString(trade_block, 'MARKET', 'synthetic_index') : 'synthetic_index',
        submarket: trade_block ? fieldString(trade_block, 'SUBMARKET', 'random_index') : 'random_index',
        symbol: trade_block ? fieldString(trade_block, 'SYMBOL', '1HZ100V') : '1HZ100V',
        trade_category: trade_block ? fieldString(trade_block, 'TRADE_CATEGORY', 'callput') : 'callput',
        trade_type: trade_block ? fieldString(trade_block, 'TRADE_TYPE', 'risefall') : 'risefall',
        contract_type: trade_block ? fieldString(trade_block, 'CONTRACT_TYPE', 'BOTH') : 'BOTH',
        candle_interval: trade_block ? fieldNumber(trade_block, 'CANDLE_INTERVAL', 60) : 60,
        restart_buy_on_error: trade_block ? fieldChecked(trade_block, 'RESTART_ON_ERROR') : false,
        restart_last_trade_on_error: trade_block ? fieldChecked(trade_block, 'RESTART_LAST_TRADE') : false,
        duration: options_block ? fieldNumber(options_block, 'DURATION', 1) : 1,
        duration_unit: (options_block ? fieldString(options_block, 'DURATION_UNIT', 't') : 't') as TDurationUnit,
        amount: options_block ? fieldNumber(options_block, 'AMOUNT', 1) : 1,
        currency: options_block ? fieldString(options_block, 'CURRENCY', fallback_currency) : fallback_currency,
        barrier: options_block ? fieldString(options_block, 'BARRIER') : '',
    };
};

export const extractRestartPolicy = (restart_block: TBlockLike | null): TRestartPolicy => {
    const policy: TRestartPolicy = { trade_again: false };
    let current = restart_block?.getInputTargetBlock('RESTART_LOGIC') ?? null;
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
            return fieldNumber(block, 'NUM');
        case 'text':
            return fieldString(block, 'TEXT');
        case 'logic_boolean':
            return fieldString(block, 'BOOL') === 'TRUE';
        case 'analysis_tick':
            return ctx.getLastTick();
        case 'analysis_last_digit':
            return ctx.getLastDigit();
        case 'analysis_tick_direction':
            return ctx.getTickDirection() === fieldString(block, 'DIRECTION', 'rise');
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
        case 'text_join': {
            const children = block.getChildren?.(false) ?? [];
            const parts = await Promise.all(children.map(child => evaluateValue(child, ctx)));
            return parts.map(part => String(part ?? '')).join('');
        }
        default:
            return null;
    }
};

export const evaluateStatements = async (block: TBlockLike | null, ctx: TRuntimeContext): Promise<void> => {
    let current = block;
    while (current && ctx.isRunning()) {
        switch (current.type) {
            case 'purchase':
                await ctx.purchase(fieldString(current, 'PURCHASE_TYPE', 'CALL'));
                break;
            case 'sell_at_market':
                await ctx.sellAtMarket();
                break;
            case 'wait_ticks':
                await ctx.waitTicks(fieldNumber(current, 'COUNT', 1));
                break;
            case 'custom_notification':
                ctx.notify(fieldString(current, 'MESSAGE', 'Notification'));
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
            case 'max_loss':
            case 'max_trades':
                break;
            default:
                break;
        }
        current = current.getNextBlock();
    }
};

export const lastDigitFromQuote = (quote: number): number => {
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
