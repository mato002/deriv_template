import React from 'react';
import * as Blockly from 'blockly';

import { Button } from '@deriv/components';
import { saveStrategy } from '@deriv/shared';
import { localize } from '@deriv-com/translations';

import { DEFAULT_WORKSPACE_XML } from '../block-config/default-workspace';
import { stackStrategyBlocks } from '../block-config/stack-blocks';
import { WORKSPACE_STORAGE_KEY } from '../Constants';

type TBotToolbarProps = {
    workspace: Blockly.WorkspaceSvg | null;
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

const BotToolbar = ({ workspace }: TBotToolbarProps) => {
    const file_input_ref = React.useRef<HTMLInputElement>(null);

    const saveWorkspace = () => {
        if (!workspace) return;
        const xml = Blockly.Xml.workspaceToDom(workspace);
        const text = Blockly.Xml.domToText(xml);
        localStorage.setItem(WORKSPACE_STORAGE_KEY, text);
        saveStrategy('Exported strategy', text);
        downloadText('bot-strategy.xml', text);
    };

    const loadWorkspace = (xml_text: string) => {
        if (!workspace) return;
        workspace.clear();
        const xml = Blockly.utils.xml.textToDom(xml_text);
        Blockly.Xml.domToWorkspace(xml, workspace);
        stackStrategyBlocks(workspace);
        localStorage.setItem(WORKSPACE_STORAGE_KEY, Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(workspace)));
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
                loadWorkspace(reader.result);
                saveStrategy(file.name.replace(/\.xml$/i, '') || 'Imported strategy', reader.result);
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
            <Button primary small type='button' onClick={resetWorkspace}>
                {localize('Quick strategy')}
            </Button>
            <Button tertiary small type='button' onClick={() => file_input_ref.current?.click()}>
                {localize('Import')}
            </Button>
            <Button tertiary small type='button' onClick={saveWorkspace}>
                {localize('Export')}
            </Button>
            <Button tertiary small type='button' onClick={() => workspace?.undo(false)}>
                {localize('Undo')}
            </Button>
            <Button tertiary small type='button' onClick={() => workspace?.undo(true)}>
                {localize('Redo')}
            </Button>
            <Button tertiary small type='button' onClick={resetWorkspace}>
                {localize('Reset')}
            </Button>
            <Button tertiary small type='button' onClick={() => workspace?.zoomCenter(1)}>
                {localize('Zoom +')}
            </Button>
            <Button tertiary small type='button' onClick={() => workspace?.zoomCenter(-1)}>
                {localize('Zoom -')}
            </Button>
        </div>
    );
};

export default BotToolbar;
