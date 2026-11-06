import React from 'react';

import { PopoverPosition, UsePopoverPositionProps } from '../types';

const usePopoverPosition = ({
    triggerRef,
    isOpen,
    popoverWidth = 280,
    spacing = 16,
    placement = 'left',
}: UsePopoverPositionProps): PopoverPosition => {
    const [position, setPosition] = React.useState<PopoverPosition>({ top: 0, left: 0 });

    React.useEffect(() => {
        if (!isOpen || !triggerRef.current) return;

        const calculatePosition = () => {
            if (!triggerRef.current) return;

            const rect = triggerRef.current.getBoundingClientRect();
            const viewportWidth = window.innerWidth;

            if (placement === 'bottom') {
                let left = rect.left;

                if (left + popoverWidth > viewportWidth - spacing) {
                    left = Math.max(spacing, viewportWidth - popoverWidth - spacing);
                }

                const top = rect.bottom + spacing;
                const maxHeight = Math.max(160, window.innerHeight - top - spacing);

                setPosition({
                    top,
                    left,
                    maxHeight,
                });
            } else {
                // Default 'left' placement - position to the left of the trigger
                const maxHeight = Math.max(160, window.innerHeight - spacing * 2);
                const top = Math.min(Math.max(spacing, rect.top), window.innerHeight - maxHeight - spacing);
                const availableWidth = Math.min(popoverWidth, viewportWidth - spacing * 2);
                setPosition({
                    top,
                    left: Math.max(spacing, rect.left - availableWidth - spacing),
                    maxHeight,
                });
            }
        };

        calculatePosition();

        window.addEventListener('resize', calculatePosition);
        return () => window.removeEventListener('resize', calculatePosition);
    }, [isOpen, triggerRef, popoverWidth, spacing, placement]);

    return position;
};

export default usePopoverPosition;
