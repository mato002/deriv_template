import { Loader } from '@deriv-com/ui';

export default function ChunkLoader({ message, compact = false }: { message: string; compact?: boolean }) {
    const embed_mode = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('embed') : null;
    const is_embedded_panel = embed_mode === 'panel';
    const is_embedded_builder = embed_mode === 'builder';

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

    // Keep the main embedded app's loading state visible, but avoid covering
    // an initialized workspace with full-screen fallbacks for nested chunks.
    if (is_embedded_builder) return null;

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
