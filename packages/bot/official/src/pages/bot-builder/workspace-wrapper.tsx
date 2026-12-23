import React from 'react';
import { observer } from 'mobx-react-lite';
import Flyout from '@/components/flyout';
import { onWorkspaceResize } from '@/external/bot-skeleton';
import { useStore } from '@/hooks/useStore';
import StopBotModal from '../dashboard/stop-bot-modal';
import Toolbar from './toolbar';
import Toolbox from './toolbox';
import './workspace.scss';

const WorkspaceWrapper = observer(() => {
    const { blockly_store } = useStore();
    const { onMount, onUnmount, is_loading } = blockly_store;

    React.useEffect(() => {
        onMount();
        return () => {
            onUnmount();
        };
    }, [onMount, onUnmount]);

    React.useEffect(() => {
        if (is_loading || !window.Blockly?.derivWorkspace) return;

        const resize_workspace = () => {
            onWorkspaceResize();
            window.dispatchEvent(new Event('resize'));
        };

        const raf_id = window.requestAnimationFrame(() => {
            onWorkspaceResize();
        });
        const timer_id = window.setTimeout(resize_workspace, 250);

        const el_scratch_div = document.getElementById('scratch_div');
        let resize_observer: ResizeObserver | null = null;
        if (el_scratch_div && typeof ResizeObserver !== 'undefined') {
            resize_observer = new ResizeObserver(() => {
                onWorkspaceResize();
            });
            resize_observer.observe(el_scratch_div);
        }

        return () => {
            window.cancelAnimationFrame(raf_id);
            window.clearTimeout(timer_id);
            resize_observer?.disconnect();
        };
    }, [is_loading]);

    if (is_loading) return null;

    if (window.Blockly?.derivWorkspace)
        return (
            <React.Fragment>
                <Toolbox />
                <Toolbar />
                <Flyout />
                <StopBotModal />
            </React.Fragment>
        );

    return null;
});

export default WorkspaceWrapper;
