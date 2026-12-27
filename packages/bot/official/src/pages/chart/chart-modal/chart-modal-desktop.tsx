import React from 'react';
import { observer } from 'mobx-react-lite';
import DraggableResizeWrapper from '@/components/draggable/draggable-resize-wrapper';
import { useStore } from '@/hooks/useStore';
import { localize } from '@deriv-com/translations';
import ChartWrapper from '../chart-wrapper';

const DigitDistribution = React.lazy(() => import('../digit-distribution'));

const ChartModalDesktop = observer(() => {
    const { dashboard } = useStore();
    const {
        is_chart_modal_visible,
        is_digit_distribution_modal_visible,
        setChartModalVisibility,
        setDigitDistributionModalVisibility,
    } = dashboard;

    return (
        <React.Fragment>
            {is_chart_modal_visible && (
                <DraggableResizeWrapper
                    boundary='.main'
                    header={localize('Chart')}
                    onClose={setChartModalVisibility}
                    modalWidth={526}
                    modalHeight={595}
                    minWidth={526}
                    minHeight={524}
                    enableResizing
                >
                    <div className='chart-modal-dialog' data-testid='chart-modal-dialog'>
                        <ChartWrapper show_digits_stats={false} />
                    </div>
                </DraggableResizeWrapper>
            )}
            {is_digit_distribution_modal_visible && (
                <DraggableResizeWrapper
                    boundary='.main'
                    header={localize('Digit Distribution')}
                    onClose={setDigitDistributionModalVisibility}
                    modalWidth={700}
                    modalHeight={560}
                    minWidth={560}
                    minHeight={500}
                    enableResizing
                >
                    <div className='chart-modal-dialog' data-testid='digit-distribution-modal-dialog'>
                        <React.Suspense
                            fallback={<div className='digit-distribution__message'>{localize('Loading…')}</div>}
                        >
                            <DigitDistribution />
                        </React.Suspense>
                    </div>
                </DraggableResizeWrapper>
            )}
        </React.Fragment>
    );
});

export default ChartModalDesktop;
