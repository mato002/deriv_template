import { useModulesStore } from 'Stores/useModulesStores';

const useTimeFilter = () => {
    const { positions } = useModulesStore();
    const timeFilter = positions?.timeFilter ?? '';
    const customTimeRangeFilter = positions?.customTimeRangeFilter ?? '';
    const setTimeFilter = positions?.setTimeFilter ?? (() => undefined);
    const setCustomTimeRangeFilter = positions?.setCustomTimeRangeFilter ?? (() => undefined);

    return { timeFilter, setTimeFilter, customTimeRangeFilter, setCustomTimeRangeFilter };
};

export default useTimeFilter;
