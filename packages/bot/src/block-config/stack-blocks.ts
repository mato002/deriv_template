import * as Blockly from 'blockly';

const ROOT_ORDER = [
    'trade_definition',
    'before_purchase',
    'during_purchase',
    'after_purchase',
    'purchase_conditions',
    'sell_conditions',
    'restart_conditions',
];

const MIN_HEIGHT: Record<string, number> = {
    trade_definition: 560,
    purchase_conditions: 160,
    sell_conditions: 140,
    restart_conditions: 160,
    before_purchase: 160,
    during_purchase: 140,
    after_purchase: 160,
};

/** Place each root block below the previous one so tall trade settings are not covered. */
export const stackStrategyBlocks = (workspace: Blockly.WorkspaceSvg) => {
    const tops = workspace.getTopBlocks(true);
    const ordered = [
        ...ROOT_ORDER.flatMap(type => tops.filter(block => block.type === type)),
        ...tops.filter(block => !ROOT_ORDER.includes(block.type)),
    ];

    let y = 24;
    ordered.forEach(block => {
        const current = block.getRelativeToSurfaceXY();
        block.moveBy(32 - current.x, y - current.y);
        const measured = block.getHeightWidth().height;
        y += Math.max(measured, MIN_HEIGHT[block.type] ?? 96) + 40;
    });
};
