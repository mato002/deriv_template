import { buildProposalPayload } from '../Engine/bot-engine';
import { TTradeOptions } from '../Types';

const options = (barrier = '4'): TTradeOptions => ({
    market: 'synthetic_index',
    submarket: 'random_index',
    symbol: '1HZ100V',
    trade_category: 'digits',
    trade_type: 'overunder',
    contract_type: 'DIGITOVER',
    candle_interval: 60,
    restart_buy_on_error: false,
    restart_last_trade_on_error: false,
    duration: 1,
    duration_unit: 't',
    amount: 1,
    currency: 'USD',
    barrier,
});

describe('buildProposalPayload', () => {
    it('sends the market as underlying_symbol', () => {
        const payload = buildProposalPayload(options(), 'DIGITOVER', 'USD');

        expect(payload.underlying_symbol).toBe('1HZ100V');
        expect(payload).not.toHaveProperty('symbol');
        expect(payload.barrier).toBe(4);
        expect(payload.contract_type).toBe('DIGITOVER');
    });

    it('omits the barrier for even and odd', () => {
        const payload = buildProposalPayload(options('4'), 'DIGITODD', 'USD');

        expect(payload).not.toHaveProperty('barrier');
        expect(payload).not.toHaveProperty('symbol');
    });
});
