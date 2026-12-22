import { Loader } from '@deriv-com/ui';

export default function ChunkLoader({ message }: { message: string }) {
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
