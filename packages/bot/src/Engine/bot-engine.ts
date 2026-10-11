import {
    extractRestartPolicy,
    extractTradeOptions,
    evaluateStatements,
    lastDigitFromQuote,
    tickDirection,
} from './evaluator';
import { TBlockLike, TBotStats, TBotTransaction, TJournalEntry, TRunSpeed, TTick, TTradeOptions } from '../Types';
import { SPEED_DELAY_MS } from '../Constants';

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

/** The trading API rejects `symbol` on proposal. The market belongs in `underlying_symbol`. */
export const buildProposalPayload = (options: TTradeOptions, contract_type: string, fallback_currency = 'USD') => {
    const payload: Record<string, unknown> = {
        proposal: 1,
        amount: options.amount,
        basis: 'stake',
        contract_type,
        currency: options.currency || fallback_currency,
        duration: options.duration,
        duration_unit: options.duration_unit,
        underlying_symbol: options.symbol,
    };

    if (options.barrier && BARRIER_CONTRACTS.includes(contract_type)) {
        payload.barrier = Number(options.barrier);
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
    private current_symbol = '';
    private open_contract_id: number | null = null;
    private open_tx_id: string | null = null;
    private virtual_mode = false;
    private stats = emptyStats();
    private speed: TRunSpeed = 'slow';
    private currency = 'USD';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(WS: Record<string, any>, callbacks: TEngineCallbacks, currency = 'USD') {
        this.WS = WS;
        this.callbacks = callbacks;
        this.currency = currency;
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
        this.callbacks.onStats({ ...this.stats });
    }

    stop() {
        this.running = false;
        this.log('info', 'Bot stopped');
        this.cleanupSubscriptions();
    }

    async run(workspace: TWorkspaceLike) {
        if (this.running) return;
        this.running = true;
        this.virtual_mode = false;

        const tops = workspace.getTopBlocks(false);
        const trade_block = tops.find(block => block.type === 'trade_definition') ?? null;
        const purchase_block = tops.find(block => block.type === 'purchase_conditions') ?? null;
        const sell_block = tops.find(block => block.type === 'sell_conditions') ?? null;
        const restart_block = tops.find(block => block.type === 'restart_conditions') ?? null;

        const options = extractTradeOptions(trade_block, this.currency);
        const restart = extractRestartPolicy(restart_block);

        this.log(
            'info',
            `Starting bot on ${options.symbol} (${options.duration}${options.duration_unit}, stake ${options.amount})`
        );

        try {
            await this.subscribeTicks(options.symbol);
            if (!this.ticks.length) await this.waitForTick();

            while (this.running) {
                if (restart.max_trades && this.stats.number_of_runs >= restart.max_trades) {
                    this.log('info', 'Max trades reached');
                    break;
                }
                if (restart.max_loss && this.stats.profit <= -Math.abs(restart.max_loss)) {
                    this.log('info', 'Max loss reached');
                    break;
                }

                try {
                    await this.executeRound(options, purchase_block, sell_block);
                } catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    this.log('error', message);
                    if (!options.restart_buy_on_error && !options.restart_last_trade_on_error) {
                        break;
                    }
                }

                if (!restart.trade_again) break;
                await sleep(SPEED_DELAY_MS[this.speed] ?? 600);
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.log('error', message);
            throw error;
        } finally {
            this.running = false;
            this.cleanupSubscriptions();
            this.log('info', 'Bot finished');
        }
    }

    private async executeRound(
        options: TTradeOptions,
        purchase_block: TBlockLike | null,
        sell_block: TBlockLike | null
    ) {
        await this.waitForTick();
        const ctx = this.createContext(options);
        const logic = purchase_block?.getInputTargetBlock('PURCHASE_LOGIC') ?? null;
        if (!logic) {
            throw new Error('Add a Purchase block inside Purchase conditions');
        }
        await evaluateStatements(logic, ctx);
        if (this.open_contract_id) {
            await this.waitUntilSold(options, sell_block);
        }
    }

    private createContext(options: TTradeOptions) {
        const engine = this;
        return {
            ticks: this.ticks,
            variables: {} as Record<string, unknown>,
            get virtual_mode() {
                return engine.virtual_mode;
            },
            set virtual_mode(value: boolean) {
                engine.virtual_mode = value;
            },
            getLastTick: () => this.ticks[this.ticks.length - 1]?.quote ?? 0,
            getLastDigit: () => lastDigitFromQuote(this.ticks[this.ticks.length - 1]?.quote ?? 0),
            getTickDirection: () => tickDirection(this.ticks),
            purchase: async (contract_type: string) => {
                if (this.open_contract_id) return;
                await this.buyContract(options, contract_type);
            },
            sellAtMarket: async () => {
                await this.sellOpenContract();
            },
            waitTicks: async (count: number) => {
                for (let i = 0; i < count && this.running; i++) {
                    await this.waitForTick();
                }
            },
            notify: (message: string) => this.log('notify', message),
            isRunning: () => this.running,
        };
    }

    private async buyContract(options: TTradeOptions, contract_type: string) {
        if (this.virtual_mode) {
            this.log('notify', `Virtual purchase ${contract_type} skipped`);
            this.stats.number_of_runs += 1;
            this.callbacks.onStats({ ...this.stats });
            return;
        }

        const proposal = await this.requestProposal(options, contract_type);
        if (proposal.error || !proposal.proposal) {
            throw new Error(proposal.error?.message || 'Proposal failed');
        }

        const buySocket = typeof this.WS.authorized?.buy === 'function' ? this.WS.authorized : this.WS;
        const sendBuy = buySocket.buy;
        if (typeof sendBuy !== 'function') throw new Error('The trading connection cannot buy contracts.');
        const buy: TBuyResponse = await sendBuy.call(buySocket, {
            proposal_id: proposal.proposal.id,
            price: proposal.proposal.ask_price,
        });

        if (buy.error || !buy.buy) {
            throw new Error(buy.error?.message || 'Buy failed');
        }

        const tx_id = String(buy.buy.contract_id);
        this.open_contract_id = buy.buy.contract_id;
        this.open_tx_id = tx_id;
        this.stats.number_of_runs += 1;
        this.stats.total_stake += Number(buy.buy.buy_price || options.amount);
        this.callbacks.onStats({ ...this.stats });
        this.callbacks.onTransaction({
            id: tx_id,
            contract_id: buy.buy.contract_id,
            reference: String(buy.buy.transaction_id || buy.buy.contract_id),
            trade_type: contract_type,
            entry_spot: proposal.proposal.spot,
            buy_price: Number(buy.buy.buy_price),
            payout: Number(buy.buy.payout || 0),
            status: 'open',
            time: Date.now(),
        });
        this.log('success', `Purchased ${contract_type} · contract ${buy.buy.contract_id}`);
        this.subscribeOpenContract(buy.buy.contract_id);
    }

    private async requestProposal(options: TTradeOptions, contract_type: string): Promise<TProposalResponse> {
        const payload = buildProposalPayload(options, contract_type, this.currency);

        const requestSocket = typeof this.WS.authorized?.send === 'function' ? this.WS.authorized : this.WS;
        const send = requestSocket.send;
        if (!send) {
            throw new Error('WebSocket is not ready');
        }
        return send.call(requestSocket, payload);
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
    }

    private handlePoc(response: TPocResponse) {
        const poc = response.proposal_open_contract;
        if (!poc || !this.open_tx_id) return;

        if (poc.is_valid_to_sell) {
            // Sell conditions are evaluated in waitUntilSold via a polling loop
        }

        if (poc.is_sold || poc.status === 'sold' || poc.status === 'won' || poc.status === 'lost') {
            const profit = Number(poc.profit || 0);
            const won = profit >= 0;
            this.stats.profit += profit;
            this.stats.total_payout += Number(poc.payout || 0);
            if (won) this.stats.contracts_won += 1;
            else this.stats.contracts_lost += 1;
            this.callbacks.onStats({ ...this.stats });
            this.callbacks.onTransactionUpdate(this.open_tx_id, {
                status: won ? 'won' : 'lost',
                profit,
                entry_spot: poc.entry_spot_display_value || poc.entry_spot,
                exit_spot: poc.exit_tick_display_value || poc.exit_tick,
                payout: Number(poc.payout || 0),
            });
            this.log(won ? 'success' : 'error', `Contract ${won ? 'won' : 'lost'} · P/L ${profit.toFixed(2)}`);
            this.open_contract_id = null;
            this.open_tx_id = null;
            this.unsubscribeContract?.();
            this.unsubscribeContract = null;
        }
    }

    private async waitUntilSold(options: TTradeOptions, sell_block: TBlockLike | null) {
        const sell_logic = sell_block?.getInputTargetBlock('SELL_LOGIC') ?? null;
        while (this.running && this.open_contract_id) {
            if (sell_logic) {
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
        if (!this.open_contract_id) return;
        const sellSocket = typeof this.WS.authorized?.sell === 'function' ? this.WS.authorized : this.WS;
        const sell = sellSocket.sell;
        if (!sell) return;
        const response = await sell.call(sellSocket, this.open_contract_id, 0);
        if (response?.error) {
            throw new Error(response.error.message || 'Sell failed');
        }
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
            count: 10,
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

    private cleanupTickSubscription() {
        this.unsubscribeTicks?.();
        this.unsubscribeTicks = null;
        this.flushTickWaiters();
    }

    private cleanupSubscriptions() {
        this.cleanupTickSubscription();
        this.unsubscribeContract?.();
        this.unsubscribeContract = null;
        this.open_contract_id = null;
        this.open_tx_id = null;
    }

    private log(type: TJournalEntry['type'], message: string) {
        this.callbacks.onJournal({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            time: Date.now(),
            type,
            message,
        });
    }
}
