import React from 'react';

import { Loading } from '@deriv/components';
import { makeLazyLoader } from '@deriv/shared';

const App = makeLazyLoader(
    () => import(/* webpackChunkName: "bot-app", webpackPreload: true */ './app'),
    () => <Loading />
)();

export default App;
