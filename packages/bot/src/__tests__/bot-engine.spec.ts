import { BotEngine } from '../Engine/bot-engine';
import { TBlockLike } from '../Types';

const makeBlock = (
    type: string,
    fields: Record<string, string | number | boolean> = {},
    inputs: Record<string, TBlockLike | null> = {}
): TBlockLike => ({
    type,
    getFieldValue: name => fields[name] ?? null,
    getInputTargetBlock: name => inputs[name] ?? null,
    getNextBlock: () => null,
});

const makeWorkspace = () => {
    const options = makeBlock('trade_options', {
        DURATION: 1,
        DURATION_UNIT: 't',
        AMOUNT: 1,
        CURRENCY: 'USD',
        BARRIER: '',
    });
    const trade = makeBlock(
        'trade_definition',
        {
            SYMBOL: 'R_10',
            MARKET: 'synthetic_index',
            SUBMARKET: 'random_index',
            TRADE_CATEGORY: 'callput',
            TRADE_TYPE: 'risefall',
            CONTRACT_TYPE: 'CALL',
            CANDLE_INTERVAL: 60,
            RESTART_ON_ERROR: 'FALSE',
            RESTART_LAST_TRADE: 'FALSE',
        },
        { TRADE_OPTIONS: options }
    );
    const purchase = makeBlock('purchase', { PURCHASE_TYPE: 'CALL' });
    const purchaseConditions = makeBlock('purchase_conditions', {}, { PURCHASE_LOGIC: purchase });
    const sellConditions = makeBlock('sell_conditions');
    const restartConditions = makeBlock('restart_conditions');

    return {
        getTopBlocks: () => [trade, purchaseConditions, sellConditions, restartConditions],
    };
};

const callbacks = () => ({
    onStats: jest.fn(),
    onJournal: jest.fn(),
    onTransaction: jest.fn(),
    onTransactionUpdate: jest.fn(),
});

describe('BotEngine live tick lifecycle', () => {
    it('subscribes using the Deriv ticks-history API and can complete one trade', async () => {
        const onTick = jest.fn();
        const onContract = jest.fn();
        const WS = {
            getTicksHistory: jest.fn().mockResolvedValue({ history: { prices: ['100.1'], times: [1] } }),
            subscribeTicksHistory: jest.fn((_request, callback) => {
                setTimeout(() => {
                    onTick();
                    callback({ tick: { quote: '100.2', epoch: 2 } });
                }, 0);
                return { unsubscribe: jest.fn() };
            }),
            send: jest.fn().mockResolvedValue({ proposal: { id: 'proposal-1', ask_price: 1, spot: 100.1 } }),
            buy: jest.fn().mockResolvedValue({ buy: { contract_id: 42, buy_price: 1, payout: 2 } }),
            subscribeProposalOpenContract: jest.fn((_id, callback) => {
                setTimeout(() => {
                    onContract();
                    callback({
                        proposal_open_contract: {
                            contract_id: 42,
                            is_sold: 1,
                            status: 'won',
                            profit: 1,
                            payout: 2,
                        },
                    });
                }, 0);
                return { unsubscribe: jest.fn() };
            }),
        };
        const engineCallbacks = callbacks();
        const engine = new BotEngine(WS, engineCallbacks);

        await engine.run(makeWorkspace());

        expect(WS.subscribeTicksHistory).toHaveBeenCalledWith(
            expect.objectContaining({ ticks_history: 'R_10', subscribe: 1 }),
            expect.any(Function)
        );
        expect(WS.send).toHaveBeenCalledWith(expect.objectContaining({ proposal: 1, underlying_symbol: 'R_10' }));
        expect(WS.buy).toHaveBeenCalledWith({ proposal_id: 'proposal-1', price: 1 });
        expect(engineCallbacks.onTransaction).toHaveBeenCalledWith(expect.objectContaining({ contract_id: 42 }));
        expect(engineCallbacks.onTransactionUpdate).toHaveBeenCalledWith(
            '42',
            expect.objectContaining({ status: 'won', profit: 1 })
        );
        expect(engine.isRunning()).toBe(false);
        expect(onTick).toHaveBeenCalled();
        expect(onContract).toHaveBeenCalled();
    });

    it('reports a clear error if live tick subscriptions are unavailable', async () => {
        const engineCallbacks = callbacks();
        const engine = new BotEngine(
            { getTicksHistory: jest.fn().mockResolvedValue({ history: { prices: ['100.1'], times: [1] } }) },
            engineCallbacks
        );

        await expect(engine.run(makeWorkspace())).rejects.toThrow('cannot subscribe to ticks');

        expect(engineCallbacks.onJournal).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'error',
                message: expect.stringContaining('cannot subscribe to ticks'),
            })
        );
        expect(engine.isRunning()).toBe(false);
    });
});
