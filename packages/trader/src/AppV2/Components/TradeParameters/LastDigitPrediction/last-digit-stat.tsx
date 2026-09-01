import clsx from 'clsx';

type TLastDigitStat = {
    is_max?: boolean;
    is_min?: boolean;
    is_selected?: boolean;
    percentage: number | null;
};

const LastDigitStat = ({ is_max, is_min, is_selected, percentage }: TLastDigitStat) => {
    let opacity = ((percentage ?? 0) - 10) / 4;
    opacity = Math.min(Math.max(opacity, -1), +1);
    opacity = ((opacity + 1) / 2) * 0.85 + 0.15;

    const w = 339.292;
    let p = (20 * (percentage ?? 0) - 102) / 3 / 100;
    p = Math.max(Math.min(p, 0.66), 0.06);

    return (
        <div
            className={clsx('last-digit-prediction__pie-container', {
                'last-digit-prediction__pie-container--selected': is_selected,
                'last-digit-prediction__pie-container--max': is_max,
                'last-digit-prediction__pie-container--min': is_min,
            })}
        >
            <svg
                className='last-digit-prediction__pie-progress'
                width='120'
                height='120'
                viewBox='0 0 120 120'
                aria-hidden
            >
                <circle
                    className='last-digit-prediction__pie-bg'
                    cx='60'
                    cy='60'
                    r='54'
                    fill='none'
                    strokeWidth='12'
                    data-testid='dt_progress_bg'
                />
                {percentage !== null && (
                    <circle
                        className={clsx('last-digit-prediction__pie-value', {
                            'last-digit-prediction__pie-value--max': is_max,
                            'last-digit-prediction__pie-value--min': is_min,
                        })}
                        cx='60'
                        cy='60'
                        r='54'
                        fill='none'
                        strokeOpacity={is_max || is_min ? 1 : opacity}
                        strokeWidth='12'
                        strokeDasharray={[w * p, w * (1 - p)].join(' ')}
                        strokeDashoffset={w * ((p + 1) / 2)}
                        data-testid='dt_progress_value'
                    />
                )}
            </svg>
        </div>
    );
};

export default LastDigitStat;
