import React, { useState, useEffect } from 'react';

import { observer } from '@deriv/stores';

import './execution-logs.scss';

interface LogEntry {
    id: string;
    timestamp: number;
    level: 'info' | 'warning' | 'error' | 'success';
    category: string;
    message: string;
    details?: string;
}

const ExecutionLogs = observer(() => {
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [filter, setFilter] = useState<'all' | 'info' | 'warning' | 'error' | 'success'>('all');
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        // Load logs from localStorage
        const savedLogs = localStorage.getItem('admin_execution_logs');
        if (savedLogs) {
            setLogs(JSON.parse(savedLogs));
        } else {
            // Add some sample logs
            const sampleLogs: LogEntry[] = [
                {
                    id: '1',
                    timestamp: Date.now() - 3600000,
                    level: 'info',
                    category: 'System',
                    message: 'Admin Panel initialized',
                },
                {
                    id: '2',
                    timestamp: Date.now() - 3000000,
                    level: 'success',
                    category: 'Strategy',
                    message: 'Strategy "Sample Strategy" loaded successfully',
                },
                {
                    id: '3',
                    timestamp: Date.now() - 2400000,
                    level: 'warning',
                    category: 'WebSocket',
                    message: 'WebSocket connection unstable, retrying...',
                },
            ];
            setLogs(sampleLogs);
            localStorage.setItem('admin_execution_logs', JSON.stringify(sampleLogs));
        }
    }, []);

    const filteredLogs = logs.filter(log => {
        const matchesFilter = filter === 'all' || log.level === filter;
        const matchesSearch =
            searchTerm === '' ||
            log.message.toLowerCase().includes(searchTerm.toLowerCase()) ||
            log.category.toLowerCase().includes(searchTerm.toLowerCase());
        return matchesFilter && matchesSearch;
    });

    const handleClearLogs = () => {
        if (window.confirm('Are you sure you want to clear all logs?')) {
            setLogs([]);
            localStorage.setItem('admin_execution_logs', JSON.stringify([]));
        }
    };

    const handleExportLogs = () => {
        const dataStr = JSON.stringify(logs, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
        const exportFileDefaultName = `execution-logs-${new Date().toISOString().split('T')[0]}.json`;

        const linkElement = document.createElement('a');
        linkElement.setAttribute('href', dataUri);
        linkElement.setAttribute('download', exportFileDefaultName);
        linkElement.click();
    };

    const formatTimestamp = (timestamp: number) => {
        return new Date(timestamp).toLocaleString();
    };

    const getLevelIcon = (level: string) => {
        switch (level) {
            case 'info':
                return 'ℹ️';
            case 'warning':
                return '⚠️';
            case 'error':
                return '❌';
            case 'success':
                return '✅';
            default:
                return '📝';
        }
    };

    const getLevelColor = (level: string) => {
        switch (level) {
            case 'info':
                return '#2196f3';
            case 'warning':
                return '#ff9800';
            case 'error':
                return '#ff444f';
            case 'success':
                return '#00a792';
            default:
                return '#999999';
        }
    };

    return (
        <div className='execution-logs'>
            <div className='execution-logs__header'>
                <h2 className='execution-logs__title'>Execution Logs</h2>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                        onClick={handleExportLogs}
                        style={{
                            padding: '0.5rem 1rem',
                            background: 'var(--general-section-2, #ffffff)',
                            color: 'var(--text-general, #333333)',
                            border: '1px solid var(--border-normal, #e6e6e6)',
                            borderRadius: '4px',
                            cursor: 'pointer',
                            fontSize: '0.875rem',
                        }}
                    >
                        Export
                    </button>
                    <button
                        onClick={handleClearLogs}
                        style={{
                            padding: '0.5rem 1rem',
                            background: '#ffe6e6',
                            color: '#ff444f',
                            border: '1px solid #ff444f',
                            borderRadius: '4px',
                            cursor: 'pointer',
                            fontSize: '0.875rem',
                        }}
                    >
                        Clear Logs
                    </button>
                </div>
            </div>

            <div className='admin-card'>
                <div className='execution-logs__filters'>
                    <div style={{ flex: 1 }}>
                        <input
                            type='text'
                            placeholder='Search logs...'
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            style={{
                                width: '100%',
                                padding: '0.5rem 0.75rem',
                                border: '1px solid var(--border-normal, #e6e6e6)',
                                borderRadius: '4px',
                                fontSize: '0.875rem',
                            }}
                        />
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                        {(['all', 'info', 'warning', 'error', 'success'] as const).map(level => (
                            <button
                                key={level}
                                onClick={() => setFilter(level)}
                                className={`execution-logs__filter-btn ${filter === level ? 'active' : ''}`}
                                style={{
                                    padding: '0.5rem 0.75rem',
                                    background: filter === level ? getLevelColor(level) : 'var(--general-section-2, #ffffff)',
                                    color: filter === level ? '#ffffff' : 'var(--text-general, #333333)',
                                    border: `1px solid ${filter === level ? getLevelColor(level) : 'var(--border-normal, #e6e6e6)'}`,
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    fontSize: '0.75rem',
                                    textTransform: 'capitalize',
                                }}
                            >
                                {level}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <div className='admin-card'>
                <h3 className='admin-card__title'>
                    Log Entries ({filteredLogs.length})
                </h3>
                {filteredLogs.length === 0 ? (
                    <p style={{ color: 'var(--text-disabled, #999999)', fontSize: '0.875rem' }}>
                        No logs to display.
                    </p>
                ) : (
                    <div className='execution-logs__list'>
                        {filteredLogs.map(log => (
                            <div key={log.id} className='execution-logs__entry'>
                                <div className='execution-logs__entry-header'>
                                    <div className='execution-logs__entry-meta'>
                                        <span className='execution-logs__entry-icon'>
                                            {getLevelIcon(log.level)}
                                        </span>
                                        <span
                                            className='execution-logs__entry-level'
                                            style={{ color: getLevelColor(log.level) }}
                                        >
                                            {log.level.toUpperCase()}
                                        </span>
                                        <span className='execution-logs__entry-category'>{log.category}</span>
                                    </div>
                                    <span className='execution-logs__entry-timestamp'>
                                        {formatTimestamp(log.timestamp)}
                                    </span>
                                </div>
                                <div className='execution-logs__entry-message'>{log.message}</div>
                                {log.details && (
                                    <div className='execution-logs__entry-details'>{log.details}</div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
});

export default ExecutionLogs;
