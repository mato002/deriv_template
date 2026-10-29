import React from 'react';
import * as Blockly from 'blockly';

import { Button } from '@deriv/components';
import { saveStrategy } from '@deriv/shared';
import { localize } from '@deriv-com/translations';

import { DEFAULT_WORKSPACE_XML } from '../block-config/default-workspace';
import { stackStrategyBlocks } from '../block-config/stack-blocks';
import { normalizeWorkspaceXml, validateWorkspaceBlockTypes } from '../block-config/workspace-xml';
import { WORKSPACE_STORAGE_KEY } from '../Constants';
import { useBotStore } from '../Stores/bot-store-context';

type TBotToolbarProps = {
    workspace: Blockly.WorkspaceSvg | null;
    onQuickStrategy: () => void;
    isMobile: boolean;
};

const downloadText = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
};

const BotToolbar = ({ workspace, onQuickStrategy, isMobile }: TBotToolbarProps) => {
    const file_input_ref = React.useRef<HTMLInputElement>(null);
    const bot = useBotStore();
    const [is_toolbox_visible, setIsToolboxVisible] = React.useState(!isMobile);

    React.useEffect(() => {
        const toolbox = workspace?.getToolbox();
        if (!toolbox) return;
        toolbox.setVisible(!isMobile);
        setIsToolboxVisible(!isMobile);
        window.requestAnimationFrame(() => Blockly.svgResize(workspace));
    }, [workspace, isMobile]);

    const toggleToolbox = () => {
        const active_workspace = workspace;
        if (!active_workspace) return;
        const toolbox = active_workspace.getToolbox();
        if (!toolbox) return;
        const next_visibility = !is_toolbox_visible;
        toolbox.setVisible(next_visibility);
        setIsToolboxVisible(next_visibility);
        window.requestAnimationFrame(() => Blockly.svgResize(active_workspace));
    };

    const saveWorkspace = () => {
        if (!workspace) return;
        const xml = Blockly.Xml.workspaceToDom(workspace);
        const text = Blockly.Xml.domToText(xml);
        localStorage.setItem(WORKSPACE_STORAGE_KEY, text);
        saveStrategy('Exported strategy', text);
        downloadText('bot-strategy.xml', text);
    };

    const loadWorkspace = (xml_text: string) => {
        if (!workspace) return false;
        try {
            const compatible_xml = normalizeWorkspaceXml(xml_text);
            validateWorkspaceBlockTypes(compatible_xml);
            const xml = Blockly.utils.xml.textToDom(compatible_xml);
            workspace.clear();
            Blockly.Xml.domToWorkspace(xml, workspace);
            stackStrategyBlocks(workspace);
            localStorage.setItem(WORKSPACE_STORAGE_KEY, Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(workspace)));
            bot.setRunError('');
            return true;
        } catch (error) {
            bot.setRunError(error instanceof Error ? error.message : 'Could not import this strategy.');
            return false;
        }
    };

    const resetWorkspace = () => {
        loadWorkspace(DEFAULT_WORKSPACE_XML);
    };

    const onFile = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                if (loadWorkspace(reader.result)) {
                    saveStrategy(file.name.replace(/\.xml$/i, '') || 'Imported strategy', reader.result);
                }
            }
        };
        reader.readAsText(file);
        event.target.value = '';
    };

    return (
        <div className='bot-toolbar'>
            <input
                ref={file_input_ref}
                type='file'
                accept='.xml,text/xml'
                className='bot-toolbar__file'
                onChange={onFile}
            />
            <Button primary small type='button' onClick={onQuickStrategy} title={localize('Quick strategy')} aria-label={localize('Quick strategy')}>
                <span className='bot-toolbar__icon' aria-hidden='true'>✦</span><span className='bot-toolbar__label'>{localize('Quick strategy')}</span>
            </Button>
            <Button tertiary small type='button' onClick={() => file_input_ref.current?.click()} title={localize('Import')} aria-label={localize('Import')}>
                <span className='bot-toolbar__icon' aria-hidden='true'>↓</span><span className='bot-toolbar__label'>{localize('Import')}</span>
            </Button>
            <Button tertiary small type='button' onClick={saveWorkspace} title={localize('Export')} aria-label={localize('Export')}>
                <span className='bot-toolbar__icon' aria-hidden='true'>↑</span><span className='bot-toolbar__label'>{localize('Export')}</span>
            </Button>
            <Button tertiary small type='button' onClick={() => workspace?.undo(false)} title={localize('Undo')} aria-label={localize('Undo')}>
                <span className='bot-toolbar__icon' aria-hidden='true'>↶</span><span className='bot-toolbar__label'>{localize('Undo')}</span>
            </Button>
            <Button tertiary small type='button' onClick={() => workspace?.undo(true)} title={localize('Redo')} aria-label={localize('Redo')}>
                <span className='bot-toolbar__icon' aria-hidden='true'>↷</span><span className='bot-toolbar__label'>{localize('Redo')}</span>
            </Button>
            <Button tertiary small type='button' onClick={resetWorkspace} title={localize('Reset')} aria-label={localize('Reset')}>
                <span className='bot-toolbar__icon' aria-hidden='true'>⟲</span><span className='bot-toolbar__label'>{localize('Reset')}</span>
            </Button>
            <Button tertiary small type='button' onClick={() => workspace?.zoomCenter(1)} title={localize('Zoom +')} aria-label={localize('Zoom +')}>
                <span className='bot-toolbar__icon' aria-hidden='true'>＋</span><span className='bot-toolbar__label'>{localize('Zoom +')}</span>
            </Button>
            <Button tertiary small type='button' onClick={() => workspace?.zoomCenter(-1)} title={localize('Zoom -')} aria-label={localize('Zoom -')}>
                <span className='bot-toolbar__icon' aria-hidden='true'>−</span><span className='bot-toolbar__label'>{localize('Zoom -')}</span>
            </Button>
            <Button
                tertiary
                small
                type='button'
                onClick={toggleToolbox}
                disabled={!workspace}
                aria-pressed={is_toolbox_visible}
                title={localize(is_toolbox_visible ? 'Hide block menu' : 'Show block menu')}
                aria-label={localize(is_toolbox_visible ? 'Hide block menu' : 'Show block menu')}
                className='bot-toolbar__toolbox-toggle'
            >
                <span className='bot-toolbar__icon' aria-hidden='true'>{is_toolbox_visible ? '◧' : '▤'}</span>
                <span className='bot-toolbar__label'>{localize(is_toolbox_visible ? 'Hide blocks' : 'Show blocks')}</span>
            </Button>
        </div>
    );
};

export default BotToolbar;
