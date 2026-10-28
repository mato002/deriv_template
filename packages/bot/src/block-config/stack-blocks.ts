import * as Blockly from 'blockly';

/** Keep trade settings and restart logic in separate columns; stack entry/sell logic below settings. */
export const stackStrategyBlocks = (workspace: Blockly.WorkspaceSvg) => {
    const tops = workspace.getTopBlocks(true);
    const first = (...types: string[]) => types.flatMap(type => tops.filter(block => block.type === type));
    const settings = first('trade_definition');
    const restart = first('after_purchase', 'restart_conditions');
    const purchase = first('before_purchase', 'purchase_conditions');
    const sell = first('during_purchase', 'sell_conditions');
    const place = (blocks: Blockly.Block[], x: number, y: number) => {
        let next_y = y;
        blocks.forEach(block => {
            const current = block.getRelativeToSurfaceXY();
            block.moveBy(x - current.x, next_y - current.y);
            next_y += block.getHeightWidth().height + 48;
        });
        return next_y;
    };

    const settings_bottom = place(settings, 32, 24);
    const column_gap = 80;
    const settings_width = settings.reduce((width, block) => Math.max(width, block.getHeightWidth().width), 0);
    place(restart, 32 + settings_width + column_gap, 24);
    const purchase_bottom = place(purchase, 32, settings_bottom + 12);
    place(sell, 32, purchase_bottom);

    const positioned = new Set([...settings, ...restart, ...purchase, ...sell]);
    place(tops.filter(block => !positioned.has(block)), 32, Math.max(settings_bottom, purchase_bottom) + 48);
};
