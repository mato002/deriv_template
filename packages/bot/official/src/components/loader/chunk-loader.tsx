import { Loader } from '@deriv-com/ui';

export default function ChunkLoader({ message, compact = false }: { message: string; compact?: boolean }) {
    const is_embedded_panel =
        typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('embed') === 'panel';

    if (is_embedded_panel) {
        return (
            <div
                className='app-root'
                role='status'
                aria-live='polite'
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: '100vh',
                    width: '100%',
                    background: 'var(--general-main-1, #fff)',
                }}
            >
                <Loader />
            </div>
        );
    }

    if (compact) {
        return (
            <div className='app-root app-root--compact-loader' role='status' aria-live='polite'>
                <Loader />
                <span>{message}</span>
            </div>
        );
    }

    return (
        <div className='app-root app-root--branded' role='status' aria-live='polite'>
            <section className='app-root__card'>
                <div className='app-root__brand'>
                    <img src='/assets/brand-logo.svg' alt='' />
                    <h1>MATECH TRADERS</h1>
                    <span>TRADING HUB</span>
                </div>
                <div className='app-root__spinner' aria-hidden='true'>
                    <div className='app-root__spinner-inner'>
                        <Loader />
                    </div>
                </div>
                <div className='load-message'>{message}</div>
                <div className='app-root__features' aria-hidden='true'>
                    <span>Advanced Charts</span>
                    <span>Trading Bots</span>
                    <span>Copy Trading</span>
                </div>
            </section>
        </div>
    );
}
