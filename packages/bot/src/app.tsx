import React from 'react';

const App = () => {
    return (
        <iframe
            title='Deriv Bot'
            src='/bot/official/'
            allow='clipboard-read; clipboard-write; fullscreen'
            style={{ display: 'block', width: '100%', height: '100vh', border: 0 }}
        />
    );
};

export default App;
