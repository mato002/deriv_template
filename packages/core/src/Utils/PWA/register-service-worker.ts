import { getUrlBase } from '@deriv/shared';

const UPDATE_CHECK_INTERVAL = 5 * 60 * 1000;

export default function register() {
    if (!('serviceWorker' in navigator)) return;

    // A new worker takes over existing tabs because the build uses skipWaiting
    // and clientsClaim. Reload so the HTML and lazy-loaded chunks come from the
    // same deployment.
    let had_controller = Boolean(navigator.serviceWorker.controller);
    let is_reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        // Do not reload on a first-time installation; only on a later update.
        if (!had_controller) {
            had_controller = true;
            return;
        }
        if (is_reloading) return;
        is_reloading = true;
        window.location.reload();
    });

    window.addEventListener(
        'load',
        () => {
            const sw_url = `${window.location.origin}${getUrlBase('/service-worker.js')}`;
            navigator.serviceWorker
                .register(sw_url)
                .then(registration => {
                    let last_check = 0;
                    const check_for_update = () => {
                        if (document.visibilityState !== 'visible' || Date.now() - last_check < 30_000) return;
                        last_check = Date.now();
                        registration.update().catch(error => {
                            console.error('Error during service worker update:', error); // eslint-disable-line no-console
                        });
                    };

                    // Check immediately and again when the user returns to the
                    // tab, since a deployment may happen while it is backgrounded.
                    last_check = Date.now();
                    registration.update().catch(error => {
                        console.error('Error during service worker update:', error); // eslint-disable-line no-console
                    });
                    const interval_id = window.setInterval(check_for_update, UPDATE_CHECK_INTERVAL);
                    document.addEventListener('visibilitychange', check_for_update);
                    window.addEventListener('focus', check_for_update);
                    window.addEventListener(
                        'beforeunload',
                        () => {
                            window.clearInterval(interval_id);
                            document.removeEventListener('visibilitychange', check_for_update);
                            window.removeEventListener('focus', check_for_update);
                        },
                        { once: true }
                    );
                })
                .catch(error => {
                    console.error('Error during service worker registration:', error, sw_url); // eslint-disable-line no-console
                });
        },
        { once: true }
    );
}

export function unregister() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready.then(registration => {
            registration.unregister();
        });
    }
}
