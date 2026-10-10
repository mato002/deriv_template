import { action, makeObservable, observable } from 'mobx';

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

interface TradeLog {
    id: string;
    timestamp: number;
    strategy: string;
    market: string;
    entry: string;
    stake: number;
    profit: number;
    status: 'won' | 'lost' | 'pending';
}

interface AdminStats {
    activeStrategies: number;
    totalTrades: number;
    winRate: number;
    totalProfit: number;
}

export class AdminStore {
    strategies: Strategy[] = [];
    tradeLogs: TradeLog[] = [];
    stats: AdminStats = {
        activeStrategies: 0,
        totalTrades: 0,
        winRate: 0,
        totalProfit: 0,
    };
    isRunning = false;
    currentTick: string = '---';
    wsConnectionStatus: 'idle' | 'connecting' | 'connected' | 'error' = 'idle';
    tickStreamActive = false;

    // WebSocket subscription reference
    tickSubscription: any = null;

    constructor() {
        makeObservable(this, {
            strategies: observable,
            tradeLogs: observable,
            stats: observable,
            isRunning: observable,
            currentTick: observable,
            wsConnectionStatus: observable,
            tickStreamActive: observable,
            loadStrategies: action.bound,
            saveStrategy: action.bound,
            deleteStrategy: action.bound,
            toggleStrategy: action.bound,
            addTradeLog: action.bound,
            updateStats: action.bound,
            setRunning: action.bound,
            setCurrentTick: action.bound,
            setWsConnectionStatus: action.bound,
            setTickStreamActive: action.bound,
            startTickStream: action.bound,
            stopTickStream: action.bound,
        });

        this.loadStrategies();
        this.loadTradeLogs();
        this.loadStats();
        this.updateActiveStrategiesCount();
        this.updateStats();
    }

    loadStrategies() {
        const savedStrategies = localStorage.getItem('admin_strategies');
        if (savedStrategies) {
            this.strategies = JSON.parse(savedStrategies);
            this.updateActiveStrategiesCount();
        }
    }

    saveStrategy(strategy: Strategy) {
        const existingIndex = this.strategies.findIndex(s => s.id === strategy.id);
        if (existingIndex >= 0) {
            this.strategies[existingIndex] = strategy;
        } else {
            this.strategies.push(strategy);
        }
        localStorage.setItem('admin_strategies', JSON.stringify(this.strategies));
        this.updateActiveStrategiesCount();
    }

    deleteStrategy(id: string) {
        this.strategies = this.strategies.filter(s => s.id !== id);
        localStorage.setItem('admin_strategies', JSON.stringify(this.strategies));
        this.updateActiveStrategiesCount();
    }

    toggleStrategy(id: string) {
        const strategy = this.strategies.find(s => s.id === id);
        if (strategy) {
            strategy.isActive = !strategy.isActive;
            localStorage.setItem('admin_strategies', JSON.stringify(this.strategies));
            this.updateActiveStrategiesCount();
        }
    }

    updateActiveStrategiesCount() {
        this.stats.activeStrategies = this.strategies.filter(s => s.isActive).length;
    }

    loadTradeLogs() {
        const savedLogs = localStorage.getItem('admin_trade_logs');
        if (savedLogs) {
            this.tradeLogs = JSON.parse(savedLogs);
        }
    }

    addTradeLog(log: TradeLog) {
        this.tradeLogs = [log, ...this.tradeLogs].slice(0, 50);
        localStorage.setItem('admin_trade_logs', JSON.stringify(this.tradeLogs));
        this.updateStats();
    }

    loadStats() {
        const savedStats = localStorage.getItem('admin_stats');
        if (savedStats) {
            this.stats = JSON.parse(savedStats);
        }
    }

    updateStats() {
        this.stats.totalTrades = this.tradeLogs.length;
        if (this.stats.totalTrades > 0) {
            const wonCount = this.tradeLogs.filter(l => l.status === 'won').length;
            this.stats.winRate = (wonCount / this.stats.totalTrades) * 100;
            this.stats.totalProfit = this.tradeLogs.reduce((sum, log) => sum + log.profit, 0);
        }
    }

    setRunning(value: boolean) {
        this.isRunning = value;
    }

    setCurrentTick(tick: string) {
        this.currentTick = tick;
    }

    setWsConnectionStatus(status: AdminStore['wsConnectionStatus']) {
        this.wsConnectionStatus = status;
    }

    setTickStreamActive(value: boolean) {
        this.tickStreamActive = value;
    }

    startTickStream() {
        // This will be implemented with api-v2 hooks
        this.setTickStreamActive(true);
        this.setWsConnectionStatus('connecting');
    }

    stopTickStream() {
        if (this.tickSubscription) {
            this.tickSubscription.unsubscribe();
            this.tickSubscription = null;
        }
        this.setTickStreamActive(false);
        this.setWsConnectionStatus('idle');
    }
}

export const admin_store = new AdminStore();
