import { admin_store } from '../Stores/admin-store';

interface Strategy {
    id: string;
    name: string;
    market: string;
    entryRules: {
        consecutiveTicks: number;
        digitCondition: 'over' | 'under' | 'matches' | 'differs';
        digitValue: number;
        digitPercentage: number;
    };
    exitRules: {
        stake: number;
        takeProfit: number;
        stopLoss: number;
        martingaleFactor: number;
    };
    isActive: boolean;
}

interface TickData {
    quote: number;
    epoch: number;
    tick: number;
    pip_size: number;
}

class StrategyExecutionEngine {
    private tickHistory: number[] = [];
    private consecutiveCount = 0;
    private isProcessing = false;
    private ws: any = null;
    private subscription: any = null;

    constructor() {
        // Initialize with empty state
    }

    attachWebSocket(ws: any) {
        this.ws = ws;
    }

    async startTickStream(market: string) {
        if (!this.ws) {
            console.error('[StrategyEngine] WebSocket not attached');
            return;
        }

        admin_store.setWsConnectionStatus('connecting');

        try {
            // Subscribe to ticks for the market
            const response = await this.ws.send({
                ticks: market,
                subscribe: 1,
            });

            if (response.error) {
                console.error('[StrategyEngine] Tick subscription error:', response.error);
                admin_store.setWsConnectionStatus('error');
                return;
            }

            admin_store.setWsConnectionStatus('connected');
            admin_store.setTickStreamActive(true);

            // Set up tick handler
            this.ws.onMessage().subscribe((data: any) => {
                if (data.msg_type === 'tick') {
                    this.handleTick(data.tick);
                }
            });

            this.subscription = response;
        } catch (error) {
            console.error('[StrategyEngine] Tick stream error:', error);
            admin_store.setWsConnectionStatus('error');
        }
    }

    stopTickStream() {
        if (this.subscription) {
            // Unsubscribe from ticks
            if (this.ws) {
                this.ws.send({
                    forget: this.subscription.subscription?.id,
                });
            }
            this.subscription = null;
        }
        admin_store.setTickStreamActive(false);
        admin_store.setWsConnectionStatus('idle');
        this.tickHistory = [];
        this.consecutiveCount = 0;
    }

    private handleTick(tick: TickData) {
        const digit = tick.tick % 10;
        admin_store.setCurrentTick(digit.toString());

        // Add to history
        this.tickHistory.push(digit);
        if (this.tickHistory.length > 10) {
            this.tickHistory.shift();
        }

        // Evaluate active strategies
        if (admin_store.isRunning && !this.isProcessing) {
            this.evaluateStrategies();
        }
    }

    private evaluateStrategies() {
        this.isProcessing = true;

        const activeStrategies = admin_store.strategies.filter(s => s.isActive);

        for (const strategy of activeStrategies) {
            if (this.checkEntryCondition(strategy)) {
                this.executeTrade(strategy);
            }
        }

        this.isProcessing = false;
    }

    private checkEntryCondition(strategy: Strategy): boolean {
        if (this.tickHistory.length < strategy.entryRules.consecutiveTicks) {
            return false;
        }

        const recentTicks = this.tickHistory.slice(-strategy.entryRules.consecutiveTicks);
        const condition = strategy.entryRules.digitCondition;
        const targetValue = strategy.entryRules.digitValue;

        let matches = 0;
        for (const tick of recentTicks) {
            let conditionMet = false;

            switch (condition) {
                case 'over':
                    conditionMet = tick > targetValue;
                    break;
                case 'under':
                    conditionMet = tick < targetValue;
                    break;
                case 'matches':
                    conditionMet = tick === targetValue;
                    break;
                case 'differs':
                    conditionMet = tick !== targetValue;
                    break;
            }

            if (conditionMet) {
                matches++;
            }
        }

        const percentage = (matches / recentTicks.length) * 100;
        return percentage >= strategy.entryRules.digitPercentage;
    }

    private async executeTrade(strategy: Strategy) {
        if (!this.ws) {
            console.error('[StrategyEngine] WebSocket not available for trade execution');
            return;
        }

        try {
            // Generate proposal
            const proposal = await this.ws.send({
                buy: 1,
                price: strategy.exitRules.stake,
                parameters: {
                    amount: strategy.exitRules.stake,
                    basis: 'stake',
                    contract_type: 'DIGITDIFF',
                    currency: 'USD',
                    duration: 1,
                    duration_unit: 't',
                    symbol: strategy.market,
                    barrier: strategy.entryRules.digitValue.toString(),
                },
            });

            if (proposal.error) {
                console.error('[StrategyEngine] Trade execution error:', proposal.error);
                this.addLog(strategy, 'error', proposal.error.message);
                return;
            }

            // Add trade log
            admin_store.addTradeLog({
                id: proposal.buy?.contract_id || Date.now().toString(),
                timestamp: Date.now(),
                strategy: strategy.name,
                market: strategy.market,
                entry: `${strategy.entryRules.digitCondition} ${strategy.entryRules.digitValue}`,
                stake: strategy.exitRules.stake,
                profit: 0, // Will be updated when contract closes
                status: 'pending',
            });

            this.addLog(strategy, 'success', `Trade executed: ${proposal.buy?.contract_id}`);

            // Monitor contract for result
            this.monitorContract(proposal.buy?.contract_id, strategy);
        } catch (error) {
            console.error('[StrategyEngine] Trade execution failed:', error);
            this.addLog(strategy, 'error', 'Trade execution failed');
        }
    }

    private async monitorContract(contractId: string | undefined, strategy: Strategy) {
        if (!contractId || !this.ws) return;

        try {
            // Subscribe to contract updates
            const response = await this.ws.send({
                proposal_open_contract: 1,
                contract_id: contractId,
                subscribe: 1,
            });

            this.ws.onMessage().subscribe((data: any) => {
                if (data.msg_type === 'proposal_open_contract' && data.proposal_open_contract.contract_id === contractId) {
                    const contract = data.proposal_open_contract;

                    if (contract.is_sold) {
                        // Contract closed, update trade log
                        const profit = contract.profit || 0;
                        const status = profit > 0 ? 'won' : 'lost';

                        const updatedLogs = admin_store.tradeLogs.map(log =>
                            log.id === contractId ? { ...log, profit, status } : log
                        );
                        admin_store.tradeLogs = updatedLogs;
                        localStorage.setItem('admin_trade_logs', JSON.stringify(updatedLogs));
                        admin_store.updateStats();

                        this.addLog(strategy, profit > 0 ? 'success' : 'error', `Contract closed: ${status} ($${profit.toFixed(2)})`);

                        // Unsubscribe from contract updates
                        this.ws.send({
                            forget: response.subscription?.id,
                        });
                    }
                }
            });
        } catch (error) {
            console.error('[StrategyEngine] Contract monitoring error:', error);
        }
    }

    private addLog(strategy: Strategy, level: 'info' | 'warning' | 'error' | 'success', message: string) {
        const logs = JSON.parse(localStorage.getItem('admin_execution_logs') || '[]');
        logs.unshift({
            id: Date.now().toString(),
            timestamp: Date.now(),
            level,
            category: 'Strategy',
            message: `[${strategy.name}] ${message}`,
        });
        localStorage.setItem('admin_execution_logs', JSON.stringify(logs.slice(0, 100)));
    }
}

export const strategyExecutionEngine = new StrategyExecutionEngine();
