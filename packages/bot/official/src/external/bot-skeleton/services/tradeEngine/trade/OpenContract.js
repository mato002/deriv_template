import { getRoundedNumber } from '@/components/shared';
import { api_base } from '../../api/api-base';
import { contract as broadcastContract, contractStatus } from '../utils/broadcast';
import { openContractReceived, sell } from './state/actions';

// The current Deriv API returns spot fields while older Bot UI components still
// read the tick/display-value fields. Keep one normalized contract shape for
// the engine, transaction store, and the embedded host activity panel.
const normalizeOpenContract = contract => {
    const entrySpot = contract.entry_spot ?? contract.entry_tick;
    const exitSpot = contract.exit_spot ?? contract.exit_tick;
    const status = contract.status || (contract.is_sold ? 'sold' : 'open');

    return {
        ...contract,
        underlying: contract.underlying ?? contract.underlying_symbol ?? contract.symbol,
        underlying_symbol: contract.underlying_symbol ?? contract.underlying ?? contract.symbol,
        entry_tick: contract.entry_tick ?? entrySpot,
        entry_tick_display_value: contract.entry_tick_display_value ?? entrySpot,
        entry_tick_time: contract.entry_tick_time ?? contract.entry_spot_time,
        exit_tick: contract.exit_tick ?? exitSpot,
        exit_tick_display_value: contract.exit_tick_display_value ?? exitSpot,
        exit_tick_time: contract.exit_tick_time ?? contract.exit_spot_time,
        status,
        is_sold: contract.is_sold ?? ['sold', 'won', 'lost'].includes(status),
        is_expired: contract.is_expired ?? status === 'expired',
        is_completed: contract.is_completed ?? ['sold', 'won', 'lost', 'expired'].includes(status),
        buy_price: contract.buy_price == null ? contract.buy_price : Number(contract.buy_price),
        bid_price: contract.bid_price == null ? contract.bid_price : Number(contract.bid_price),
        payout: contract.payout == null ? contract.payout : Number(contract.payout),
        profit: contract.profit == null ? contract.profit : Number(contract.profit),
    };
};

export default Engine =>
    class OpenContract extends Engine {
        observeOpenContract() {
            if (!api_base.api) return;
            const subscription = api_base.api.onMessage().subscribe(({ data }) => {
                if (data.msg_type === 'proposal_open_contract') {
                    const contract = data.proposal_open_contract && normalizeOpenContract(data.proposal_open_contract);

                    if (!contract || !this.expectedContractId(contract?.contract_id)) {
                        return;
                    }

                    this.setContractFlags(contract);

                    this.data.contract = contract;

                    broadcastContract({ accountID: api_base.account_info.loginid, ...contract });

                    if (this.isSold) {
                        this.contractId = '';
                        clearTimeout(this.transaction_recovery_timeout);
                        this.updateTotals(contract);
                        contractStatus({
                            id: 'contract.sold',
                            data: contract.transaction_ids.sell,
                            contract,
                        });

                        if (this.afterPromise) {
                            this.afterPromise();
                        }

                        this.store.dispatch(sell());
                    } else {
                        this.store.dispatch(openContractReceived());
                    }
                }
            });
            api_base.pushSubscription(subscription);
        }

        waitForAfter() {
            return new Promise(resolve => {
                this.afterPromise = resolve;
            });
        }

        setContractFlags(contract) {
            const { is_expired, is_valid_to_sell, is_sold, entry_tick } = contract;

            this.isSold = Boolean(is_sold);
            this.isSellAvailable = !this.isSold && Boolean(is_valid_to_sell);
            this.isExpired = Boolean(is_expired);
            this.hasEntryTick = Boolean(entry_tick);
        }

        expectedContractId(contractId) {
            return this.contractId && contractId === this.contractId;
        }

        getSellPrice() {
            const { bid_price: bidPrice, buy_price: buyPrice, currency } = this.data.contract;
            return getRoundedNumber(Number(bidPrice) - Number(buyPrice), currency);
        }
    };
