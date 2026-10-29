import React from 'react';
import * as Blockly from 'blockly';

import { localize } from '@deriv-com/translations';

import { MARKETS, WORKSPACE_STORAGE_KEY } from '../Constants';
import { DEFAULT_WORKSPACE_XML } from '../block-config/default-workspace';
import { stackStrategyBlocks } from '../block-config/stack-blocks';

type TQuickTemplate = {
    id: string;
    name: string;
    category: string;
    trade_type: string;
    purchase: string;
};

const templates: TQuickTemplate[] = [
    { id: 'rise-fall', name: 'Rise / Fall', category: 'callput', trade_type: 'risefall', purchase: 'CALL' },
    { id: 'only-ups-downs', name: 'Only Ups / Only Downs', category: 'runhighlow', trade_type: 'runhighlow', purchase: 'RUNHIGH' },
    { id: 'even-odd', name: 'Even / Odd', category: 'digits', trade_type: 'evenodd', purchase: 'DIGITEVEN' },
    { id: 'over-under', name: 'Over / Under', category: 'digits', trade_type: 'overunder', purchase: 'DIGITUNDER' },
    { id: 'matches-differs', name: 'Matches / Differs', category: 'digits', trade_type: 'matchesdiffers', purchase: 'DIGITMATCH' },
];

const symbols = MARKETS.find(market => market.value === 'synthetic_index')?.submarkets.find(submarket => submarket.value === 'random_index')?.symbols || [];

type TQuickStrategyModalProps = {
    workspace: Blockly.WorkspaceSvg;
    onClose: () => void;
};

const setNumericInput = (block: Blockly.Block | null, input_name: string, value: number) => {
    const number_block = block?.getInputTargetBlock(input_name);
    if (number_block?.getField('NUM')) number_block.setFieldValue(String(value), 'NUM');
};

const QuickStrategyModal = ({ workspace, onClose }: TQuickStrategyModalProps) => {
    const [step, setStep] = React.useState<'template' | 'parameters'>('template');
    const [template_id, setTemplateId] = React.useState(templates[0].id);
    const [symbol, setSymbol] = React.useState('1HZ100V');
    const [stake, setStake] = React.useState('1');
    const [duration, setDuration] = React.useState('1');
    const [search, setSearch] = React.useState('');
    const selected_template = templates.find(template => template.id === template_id) || templates[0];
    const filtered_templates = templates.filter(item => item.name.toLowerCase().includes(search.toLowerCase()));

    const apply = () => {
        const amount_value = Number(stake);
        const duration_value = Number(duration);
        if (!Number.isFinite(amount_value) || amount_value <= 0 || !Number.isFinite(duration_value) || duration_value < 1) return;

        workspace.clear();
        Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(DEFAULT_WORKSPACE_XML), workspace);
        stackStrategyBlocks(workspace);
        const market = workspace.getBlocksByType('trade_definition_market', false)[0];
        const trade_type = workspace.getBlocksByType('trade_definition_tradetype', false)[0];
        const contract_type = workspace.getBlocksByType('trade_definition_contracttype', false)[0];
        const trade_options = workspace.getBlocksByType('trade_definition_tradeoptions', false)[0];
        const purchase = workspace.getBlocksByType('purchase', false)[0];
        if (!market || !trade_type || !contract_type || !trade_options || !purchase) return;

        Blockly.Events.disable();
        try {
            market.setFieldValue(symbol, 'SYMBOL_LIST');
            trade_type.setFieldValue(selected_template.category, 'TRADETYPECAT_LIST');
            trade_type.setFieldValue(selected_template.trade_type, 'TRADETYPE_LIST');
            contract_type.setFieldValue('BOTH', 'TYPE_LIST');
            trade_options.setFieldValue('t', 'DURATIONTYPE_LIST');
            setNumericInput(trade_options, 'DURATION', Math.floor(duration_value));
            setNumericInput(trade_options, 'AMOUNT', amount_value);
            purchase.setFieldValue(selected_template.purchase, 'PURCHASE_LIST');
            localStorage.setItem(WORKSPACE_STORAGE_KEY, Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(workspace)));
        } finally {
            Blockly.Events.enable();
        }
        workspace.render();
        onClose();
    };

    return (
        <div className='quick-strategy-modal' role='presentation' onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
            <section className='quick-strategy-modal__dialog' role='dialog' aria-modal='true' aria-labelledby='quick-strategy-title'>
                <aside className='quick-strategy-modal__steps'>
                    <h2 id='quick-strategy-title'>{localize('Quick Strategy')}</h2>
                    <p>{localize('Choose a strategy template, then set your trade parameters.')}</p>
                    <div className={step === 'template' ? 'is-active' : 'is-complete'}><b>1</b><span>{localize('Strategy template')}</span></div>
                    <div className={step === 'parameters' ? 'is-active' : ''}><b>2</b><span>{localize('Trade parameters')}</span></div>
                </aside>
                <div className='quick-strategy-modal__content'>
                    <button className='quick-strategy-modal__close' type='button' aria-label={localize('Close')} onClick={onClose}>×</button>
                    {step === 'template' ? (
                        <>
                            <label className='quick-strategy-modal__search'>⌕ <input value={search} onChange={event => setSearch(event.target.value)} placeholder={localize('Search')} /></label>
                            <div className='quick-strategy-modal__template-list'>
                                <h3>{localize('Strategy templates')}</h3>
                                {filtered_templates.map(template => (
                                    <button key={template.id} type='button' className={template_id === template.id ? 'is-selected' : ''} onClick={() => setTemplateId(template.id)}>
                                        {template.name}<span>›</span>
                                    </button>
                                ))}
                            </div>
                            <footer><button type='button' className='quick-strategy-modal__primary' onClick={() => setStep('parameters')}>{localize('Continue')}</button></footer>
                        </>
                    ) : (
                        <>
                            <div className='quick-strategy-modal__form'>
                                <label>{localize('Strategy')}<strong>{selected_template.name}</strong></label>
                                <label>{localize('Market')}<select value={symbol} onChange={event => setSymbol(event.target.value)}>{symbols.map(item => <option key={item.value} value={item.value}>{item.text}</option>)}</select></label>
                                <label>{localize('Duration (ticks)')}<input type='number' min='1' step='1' value={duration} onChange={event => setDuration(event.target.value)} /></label>
                                <label>{localize('Stake')}<input type='number' min='0.35' step='0.01' value={stake} onChange={event => setStake(event.target.value)} /></label>
                            </div>
                            <footer>
                                <button type='button' onClick={() => setStep('template')}>{localize('Back')}</button>
                                <button type='button' className='quick-strategy-modal__primary' disabled={Number(stake) <= 0 || Number(duration) < 1} onClick={apply}>{localize('Apply strategy')}</button>
                            </footer>
                        </>
                    )}
                </div>
            </section>
        </div>
    );
};

export default QuickStrategyModal;
