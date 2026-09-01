import React from 'react';
import classNames from 'classnames';

import { Button, Text } from '@deriv/components';
import { deleteStrategy, getSavedStrategies, queueWorkspaceXml, saveStrategy, TSavedStrategy } from '@deriv/shared';
import { Localize, localize } from '@deriv-com/translations';

type TLoadStrategyModalProps = {
    is_open: boolean;
    onClose: () => void;
    onLoaded: () => void;
};

const LoadStrategyModal = ({ is_open, onClose, onLoaded }: TLoadStrategyModalProps) => {
    const file_input_ref = React.useRef<HTMLInputElement>(null);
    const [tab, setTab] = React.useState<'recent' | 'local'>('local');
    const [strategies, setStrategies] = React.useState<TSavedStrategy[]>([]);
    const [error, setError] = React.useState('');
    const [is_dragging, setIsDragging] = React.useState(false);

    React.useEffect(() => {
        if (is_open) {
            setStrategies(getSavedStrategies());
            setError('');
            setTab(getSavedStrategies().length ? 'recent' : 'local');
        }
    }, [is_open]);

    if (!is_open) return null;

    const applyXml = (xml: string, name?: string) => {
        try {
            if (!xml.includes('<xml') && !xml.includes('<block')) {
                throw new Error('invalid');
            }
            if (name) saveStrategy(name, xml);
            queueWorkspaceXml(xml);
            onLoaded();
        } catch {
            setError(localize('This file is not a valid bot strategy. Use an XML strategy export.'));
        }
    };

    const readFile = (file: File) => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                applyXml(reader.result, file.name.replace(/\.xml$/i, ''));
            }
        };
        reader.readAsText(file);
    };

    return (
        <div className='load-strategy-modal' onClick={onClose} role='presentation'>
            <div
                className='load-strategy-modal__dialog'
                onClick={event => event.stopPropagation()}
                role='dialog'
                aria-modal='true'
                aria-labelledby='load-strategy-title'
            >
                <div className='load-strategy-modal__header'>
                    <Text size='s' weight='bold' id='load-strategy-title'>
                        <Localize i18n_default_text='Load strategy' />
                    </Text>
                    <button type='button' className='load-strategy-modal__close' onClick={onClose} aria-label='Close'>
                        ×
                    </button>
                </div>
                <div className='load-strategy-modal__tabs'>
                    <button
                        type='button'
                        className={classNames('load-strategy-modal__tab', {
                            'load-strategy-modal__tab--active': tab === 'recent',
                        })}
                        onClick={() => setTab('recent')}
                    >
                        <Localize i18n_default_text='Recent' />
                    </button>
                    <button
                        type='button'
                        className={classNames('load-strategy-modal__tab', {
                            'load-strategy-modal__tab--active': tab === 'local',
                        })}
                        onClick={() => setTab('local')}
                    >
                        <Localize i18n_default_text='Local' />
                    </button>
                </div>
                {tab === 'recent' ? (
                    <div className='load-strategy-modal__body'>
                        {strategies.length === 0 ? (
                            <Text size='xs' className='load-strategy-modal__empty'>
                                <Localize i18n_default_text='No saved strategies yet. Import one from your device.' />
                            </Text>
                        ) : (
                            <ul className='load-strategy-modal__list'>
                                {strategies.map(strategy => (
                                    <li key={strategy.id} className='load-strategy-modal__item'>
                                        <button
                                            type='button'
                                            className='load-strategy-modal__item-main'
                                            onClick={() => applyXml(strategy.xml)}
                                        >
                                            <span>{strategy.name}</span>
                                            <span>
                                                {new Date(strategy.updated_at).toLocaleString(undefined, {
                                                    dateStyle: 'medium',
                                                    timeStyle: 'short',
                                                })}
                                            </span>
                                        </button>
                                        <button
                                            type='button'
                                            className='load-strategy-modal__delete'
                                            onClick={() => {
                                                deleteStrategy(strategy.id);
                                                setStrategies(getSavedStrategies());
                                            }}
                                        >
                                            <Localize i18n_default_text='Delete' />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                ) : (
                    <div className='load-strategy-modal__body'>
                        <input
                            ref={file_input_ref}
                            type='file'
                            accept='.xml,text/xml'
                            className='load-strategy-modal__file'
                            onChange={event => {
                                const file = event.target.files?.[0];
                                if (file) readFile(file);
                                event.target.value = '';
                            }}
                        />
                        <div
                            className={classNames('load-strategy-modal__drop', {
                                'load-strategy-modal__drop--active': is_dragging,
                            })}
                            onDragOver={event => {
                                event.preventDefault();
                                setIsDragging(true);
                            }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={event => {
                                event.preventDefault();
                                setIsDragging(false);
                                const file = event.dataTransfer.files?.[0];
                                if (file) readFile(file);
                            }}
                        >
                            <Text size='xs' weight='bold'>
                                <Localize i18n_default_text='Drag your strategy file here' />
                            </Text>
                            <Text size='xxs'>
                                <Localize i18n_default_text='or select an XML file from your device' />
                            </Text>
                            <Button primary small type='button' onClick={() => file_input_ref.current?.click()}>
                                <Localize i18n_default_text='Select a strategy file' />
                            </Button>
                        </div>
                    </div>
                )}
                {error && (
                    <Text size='xxs' className='load-strategy-modal__error'>
                        {error}
                    </Text>
                )}
            </div>
        </div>
    );
};

export default LoadStrategyModal;
