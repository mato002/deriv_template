import { bot_store } from '../Stores/bot-store';

describe('BotStore', () => {
    beforeEach(() => {
        bot_store.setRunning(false);
        bot_store.resetSession();
        bot_store.setWorkspace(null);
        bot_store.WS = null;
        bot_store.setSpeed('slow');
        bot_store.setTab('summary');
    });

    it('records journal entries newest first', () => {
        bot_store.addJournal({ id: '1', time: 1, type: 'info', message: 'first' });
        bot_store.addJournal({ id: '2', time: 2, type: 'success', message: 'second' });

        expect(bot_store.journal).toHaveLength(2);
        expect(bot_store.journal[0].message).toBe('second');
        expect(bot_store.journal[1].message).toBe('first');
    });

    it('records and updates transactions', () => {
        bot_store.addTransaction({
            id: 'tx-1',
            trade_type: 'CALL',
            buy_price: 1,
            status: 'open',
            time: Date.now(),
        });
        bot_store.updateTransaction('tx-1', { status: 'won', profit: 0.95 });

        expect(bot_store.transactions).toHaveLength(1);
        expect(bot_store.transactions[0].status).toBe('won');
        expect(bot_store.transactions[0].profit).toBe(0.95);
    });

    it('does not reset while running', () => {
        bot_store.addJournal({ id: '1', time: Date.now(), type: 'info', message: 'keep' });
        bot_store.setRunning(true);
        bot_store.resetSession();
        expect(bot_store.journal).toHaveLength(1);
        bot_store.setRunning(false);
        bot_store.resetSession();
        expect(bot_store.journal).toHaveLength(0);
    });

    it('explains why the bot cannot start without a workspace or socket', async () => {
        bot_store.setWorkspace(null);
        bot_store.WS = null;
        await bot_store.start();
        expect(bot_store.run_error).toMatch(/workspace is not ready/i);
        expect(bot_store.is_running).toBe(false);
    });
});
