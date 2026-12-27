import React from 'react';
import PropTypes from 'prop-types';
import ErrorComponent from './index';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }

    componentDidMount = () => {
        // Allow a later one-shot retry if this tab remains open across deploys.
        window.setTimeout(() => window.sessionStorage.removeItem('deriv_bot_chunk_reload_attempted'), 15000);
    };

    componentDidCatch = (error, info) => {
        if (window.TrackJS) window.TrackJS.console.log(this.props.root_store);

        // An already-open tab can keep running an entry bundle after a deploy
        // has replaced its hashed chunks. Reload once to fetch a matching set.
        const isChunkLoadError = /Loading (?:CSS )?chunk|ChunkLoadError/i.test(error?.message || '');
        const reloadKey = 'deriv_bot_chunk_reload_attempted';
        if (isChunkLoadError && !window.sessionStorage.getItem(reloadKey)) {
            window.sessionStorage.setItem(reloadKey, '1');
            window.setTimeout(() => window.location.reload(), 1200);
        }

        this.setState({
            hasError: true,
            error,
            info,
        });
    };
    render = () => (this.state.hasError ? <ErrorComponent should_show_refresh={true} /> : this.props.children);
}

ErrorBoundary.propTypes = {
    root_store: PropTypes.object,
    children: PropTypes.oneOfType([PropTypes.string, PropTypes.arrayOf(PropTypes.node), PropTypes.node]),
};

export default ErrorBoundary;
