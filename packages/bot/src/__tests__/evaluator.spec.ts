import { extractRestartPolicy, extractTradeOptions, lastDigitFromQuote, tickDirection } from '../Engine/evaluator';
import { TBlockLike } from '../Types';

const createBlock = (
    type: string,
    fields: Record<string, string | number | boolean> = {},
    inputs: Record<string, TBlockLike | null> = {},
    next: TBlockLike | null = null
): TBlockLike => ({
    type,
    getFieldValue: name => fields[name] ?? null,
    getInputTargetBlock: name => inputs[name] ?? null,
    getNextBlock: () => next,
});

describe('evaluator', () => {
    it('extracts trade options for 1HZ100V', () => {
        const options_block = createBlock('trade_options', {
            DURATION: 1,
            DURATION_UNIT: 't',
            AMOUNT: 1,
            CURRENCY: 'USD',
            BARRIER: '',
        });
        const trade_block = createBlock(
            'trade_definition',
            {
                MARKET: 'synthetic_index',
                SUBMARKET: 'random_index',
                SYMBOL: '1HZ100V',
                TRADE_CATEGORY: 'callput',
                TRADE_TYPE: 'risefall',
                CONTRACT_TYPE: 'BOTH',
                CANDLE_INTERVAL: 60,
                RESTART_ON_ERROR: 'FALSE',
                RESTART_LAST_TRADE: 'FALSE',
            },
            { TRADE_OPTIONS: options_block }
        );

        const options = extractTradeOptions(trade_block);

        expect(options.symbol).toBe('1HZ100V');
        expect(options.market).toBe('synthetic_index');
        expect(options.submarket).toBe('random_index');
        expect(options.trade_category).toBe('callput');
        expect(options.trade_type).toBe('risefall');
        expect(options.contract_type).toBe('BOTH');
        expect(options.duration).toBe(1);
        expect(options.duration_unit).toBe('t');
        expect(options.amount).toBe(1);
        expect(options.currency).toBe('USD');
    });

    it('defaults trade options to 1HZ100V Rise/Fall when no block is provided', () => {
        const options = extractTradeOptions(null);

        expect(options.symbol).toBe('1HZ100V');
        expect(options.trade_type).toBe('risefall');
        expect(options.duration).toBe(1);
        expect(options.amount).toBe(1);
    });

    it('extracts restart policy from trade again, max loss and max trades', () => {
        const max_trades = createBlock('max_trades', { COUNT: 10 });
        const max_loss = createBlock('max_loss', { AMOUNT: 50 }, {}, max_trades);
        const trade_again = createBlock('trade_again', {}, {}, max_loss);
        const restart_block = createBlock('restart_conditions', {}, { RESTART_LOGIC: trade_again });

        expect(extractRestartPolicy(restart_block)).toEqual({
            trade_again: true,
            max_loss: 50,
            max_trades: 10,
        });
    });

    it('returns last digit from a quote', () => {
        expect(lastDigitFromQuote(1024.57)).toBe(7);
        expect(lastDigitFromQuote(100)).toBe(0);
        expect(lastDigitFromQuote(1.234)).toBe(4);
    });

    it('returns tick direction from consecutive quotes', () => {
        expect(
            tickDirection([
                { epoch: 1, quote: 1 },
                { epoch: 2, quote: 2 },
            ])
        ).toBe('rise');
        expect(
            tickDirection([
                { epoch: 1, quote: 2 },
                { epoch: 2, quote: 1 },
            ])
        ).toBe('fall');
        expect(
            tickDirection([
                { epoch: 1, quote: 1 },
                { epoch: 2, quote: 1 },
            ])
        ).toBe('none');
        expect(tickDirection([{ epoch: 1, quote: 1 }])).toBe('none');
    });
});
