import { useModulesStore } from 'Stores/useModulesStores';

type TUseTradeTypeFilter = { isClosedTab?: boolean };

const useTradeTypeFilter = ({ isClosedTab }: TUseTradeTypeFilter) => {
    const { positions } = useModulesStore();
    const openContractTypeFilter = positions?.openContractTypeFilter ?? [];
    const closedContractTypeFilter = positions?.closedContractTypeFilter ?? [];
    const setOpenContractTypeFilter = positions?.setOpenContractTypeFilter ?? (() => undefined);
    const setClosedContractTypeFilter = positions?.setClosedContractTypeFilter ?? (() => undefined);

    const contractTypeFilter = isClosedTab ? closedContractTypeFilter : openContractTypeFilter;
    const setContractTypeFilter = isClosedTab ? setClosedContractTypeFilter : setOpenContractTypeFilter;

    return { contractTypeFilter, setContractTypeFilter };
};

export default useTradeTypeFilter;
