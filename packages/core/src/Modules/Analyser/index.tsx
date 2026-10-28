import Analyser from './analyser';
import AnalysisViews from './analysis-views';

import '../Dashboard/dashboard.scss';
import './analyser.scss';

const AnalysisToolPage = () => <AnalysisViews analysisTool={<Analyser />} />;

export default AnalysisToolPage;
