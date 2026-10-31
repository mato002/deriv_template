import React from 'react';

const BulkTrader = () => {
    React.useEffect(() => {
        window.location.replace('/bot');
    }, []);

    return (
        <main role='status' aria-live='polite' style={{ padding: '2.4rem', fontFamily: 'sans-serif' }}>
            Opening Deriv Bot…
        </main>
    );
};

export default BulkTrader;
