import * as Blockly from 'blockly';
import type { TPendingBotParameters } from '../../../shared/src/utils/bot-strategies/bot-strategies';

type TXmlElement = Element;

const directChild = (parent: TXmlElement, tag: string, name?: string): TXmlElement | null =>
    Array.from(parent.children).find(child => child.tagName === tag && (!name || child.getAttribute('name') === name)) ?? null;

const readField = (block: TXmlElement, name: string, fallback: string): string =>
    directChild(block, 'field', name)?.textContent ?? fallback;

const appendField = (doc: Document, block: TXmlElement, name: string, value: string) => {
    const field = doc.createElement('field');
    field.setAttribute('name', name);
    field.textContent = value;
    block.appendChild(field);
};

const createBlock = (doc: Document, type: string, fields: Record<string, string>) => {
    const block = doc.createElement('block');
    block.setAttribute('type', type);
    Object.entries(fields).forEach(([name, value]) => appendField(doc, block, name, value));
    return block;
};

const appendStatement = (doc: Document, parent: TXmlElement, name: string, block: TXmlElement) => {
    const statement = doc.createElement('statement');
    statement.setAttribute('name', name);
    statement.appendChild(block);
    parent.appendChild(statement);
};

const appendNext = (doc: Document, parent: TXmlElement, block: TXmlElement) => {
    const next = doc.createElement('next');
    next.appendChild(block);
    parent.appendChild(next);
};

const appendNumberInput = (doc: Document, parent: TXmlElement, name: string, value: string) => {
    const input = doc.createElement('value');
    input.setAttribute('name', name);
    const shadow = doc.createElement('shadow');
    shadow.setAttribute('type', 'math_number_positive');
    appendField(doc, shadow, 'NUM', value);
    input.appendChild(shadow);
    parent.appendChild(input);
};

export const applyBotParametersToWorkspace = (
    workspace: Blockly.Workspace,
    parameters: TPendingBotParameters
) => {
    const setNumberInput = (block: Blockly.Block | undefined, input_name: string, value: number) => {
        const number_block = block?.getInputTargetBlock(input_name);
        if (number_block?.getField('NUM')) number_block.setFieldValue(String(value), 'NUM');
    };
    const market = workspace.getBlocksByType('trade_definition_market', false)[0];
    const trade_type = workspace.getBlocksByType('trade_definition_tradetype', false)[0];
    const contract_type = workspace.getBlocksByType('trade_definition_contracttype', false)[0];
    const trade_options = workspace.getBlocksByType('trade_definition_tradeoptions', false)[0];
    const purchase = workspace.getBlocksByType('purchase', false)[0];
    const selected_type =
        parameters.mode === 'even_odd'
            ? 'evenodd'
            : parameters.mode === 'over_under'
              ? 'overunder'
              : 'matchesdiffers';
    const purchase_type =
        parameters.mode === 'even_odd'
            ? parameters.digit % 2 === 0
                ? 'DIGITEVEN'
                : 'DIGITODD'
            : parameters.mode === 'over_under'
              ? parameters.over_under_direction === 'under'
                  ? 'DIGITUNDER'
                  : 'DIGITOVER'
              : 'DIGITMATCH';

    // Let Blockly process the category change before setting its dependent
    // trade-type dropdown. Suppressing Blockly events here leaves the default
    // Rise/Fall option selected in some loaded workspaces.
    if (market) {
        market.setFieldValue('synthetic_index', 'MARKET_LIST');
        market.setFieldValue('random_index', 'SUBMARKET_LIST');
        market.setFieldValue(parameters.symbol, 'SYMBOL_LIST');
    }
    trade_type?.setFieldValue('digits', 'TRADETYPECAT_LIST');
    trade_type?.setFieldValue(selected_type, 'TRADETYPE_LIST');
    contract_type?.setFieldValue('BOTH', 'TYPE_LIST');
    purchase?.setFieldValue(purchase_type, 'PURCHASE_LIST');
    if (trade_options) {
        const value = parameters.mode === 'over_under' ? parameters.barrier : parameters.digit;
        if (parameters.duration) setNumberInput(trade_options, 'DURATION', parameters.duration);
        if (parameters.duration_unit) trade_options.setFieldValue(parameters.duration_unit, 'DURATIONTYPE_LIST');
        setNumberInput(trade_options, 'PREDICTION', value);
        setNumberInput(trade_options, 'BARRIER', value);
        if (parameters.amount) setNumberInput(trade_options, 'AMOUNT', parameters.amount);
    }

    if (
        !trade_type ||
        trade_type.getFieldValue('TRADETYPECAT_LIST') !== 'digits' ||
        trade_type.getFieldValue('TRADETYPE_LIST') !== selected_type
    ) {
        throw new Error('Could not apply the free bot trade type. Reload the bot and check the Trade Type block.');
    }
    if (!purchase || purchase.getFieldValue('PURCHASE_LIST') !== purchase_type) {
        throw new Error('Could not apply the free bot purchase condition. Reload the bot and check Purchase conditions.');
    }
};

/** Convert this app's original flat parameter fields to Deriv's nested trade block XML. */
export const normalizeWorkspaceXml = (xml_text: string): string => {
    const xml = Blockly.utils.xml.textToDom(xml_text);
    const trade_root = Array.from(xml.getElementsByTagName('block')).find(
        block => block.getAttribute('type') === 'trade_definition'
    );
    if (trade_root) {
        const old_market = directChild(trade_root, 'field', 'MARKET');
        const existing_market = Array.from(trade_root.getElementsByTagName('block')).some(
            block => block.getAttribute('type') === 'trade_definition_market'
        );
        if (old_market && !existing_market) {
            const doc = trade_root.ownerDocument;
            const legacy_options_input = directChild(trade_root, 'statement', 'TRADE_OPTIONS');
            const legacy_options = legacy_options_input?.getElementsByTagName('block')[0] ?? null;
            const market = createBlock(doc, 'trade_definition_market', {
                MARKET_LIST: readField(trade_root, 'MARKET', 'synthetic_index'),
                SUBMARKET_LIST: readField(trade_root, 'SUBMARKET', 'random_index'),
                SYMBOL_LIST: readField(trade_root, 'SYMBOL', '1HZ100V'),
            });
            const trade_type = createBlock(doc, 'trade_definition_tradetype', {
                TRADETYPECAT_LIST: readField(trade_root, 'TRADE_CATEGORY', 'callput'),
                TRADETYPE_LIST: readField(trade_root, 'TRADE_TYPE', 'risefall'),
            });
            const contract_type = createBlock(doc, 'trade_definition_contracttype', {
                TYPE_LIST: readField(trade_root, 'CONTRACT_TYPE', 'BOTH'),
            });
            const candle = createBlock(doc, 'trade_definition_candleinterval', {
                CANDLEINTERVAL_LIST: readField(trade_root, 'CANDLE_INTERVAL', '60'),
            });
            const restart_buy = createBlock(doc, 'trade_definition_restartbuysell', {
                TIME_MACHINE_ENABLED: readField(trade_root, 'RESTART_ON_ERROR', 'FALSE'),
            });
            const restart_error = createBlock(doc, 'trade_definition_restartonerror', {
                RESTARTONERROR: readField(trade_root, 'RESTART_LAST_TRADE', 'TRUE'),
            });
            appendNext(doc, market, trade_type);
            appendNext(doc, trade_type, contract_type);
            appendNext(doc, contract_type, candle);
            appendNext(doc, candle, restart_buy);
            appendNext(doc, restart_buy, restart_error);

            Array.from(trade_root.children)
                .filter(child => child.tagName === 'field')
                .forEach(child => trade_root.removeChild(child));
            if (legacy_options_input) trade_root.removeChild(legacy_options_input);

            const duration = legacy_options ? readField(legacy_options, 'DURATION', '1') : '1';
            const duration_unit = legacy_options ? readField(legacy_options, 'DURATION_UNIT', 't') : 't';
            const amount = legacy_options ? readField(legacy_options, 'AMOUNT', '1') : '1';
            const amount_expression = legacy_options ? directChild(legacy_options, 'value', 'AMOUNT') : null;
            const currency = legacy_options ? readField(legacy_options, 'CURRENCY', 'USD') : 'USD';
            const barrier = legacy_options ? readField(legacy_options, 'BARRIER', '') : '';
            const prediction_expression = legacy_options ? directChild(legacy_options, 'value', 'PREDICTION') : null;
            const barrier_expression = legacy_options ? directChild(legacy_options, 'value', 'BARRIER') : null;

            appendStatement(doc, trade_root, 'TRADE_OPTIONS', market);
            const contract_options = createBlock(doc, 'trade_definition_tradeoptions', {});
            appendField(doc, contract_options, 'DURATIONTYPE_LIST', duration_unit);
            appendField(doc, contract_options, 'CURRENCY_LIST', currency);
            appendNumberInput(doc, contract_options, 'DURATION', duration);
            if (amount_expression) {
                contract_options.appendChild(amount_expression.cloneNode(true));
            } else {
                appendNumberInput(doc, contract_options, 'AMOUNT', amount);
            }
            if (prediction_expression) {
                contract_options.appendChild(prediction_expression.cloneNode(true));
            } else {
                appendNumberInput(doc, contract_options, 'PREDICTION', barrier || '0');
            }
            if (barrier_expression) {
                contract_options.appendChild(barrier_expression.cloneNode(true));
            } else {
                appendNumberInput(doc, contract_options, 'BARRIER', barrier || '0');
            }
            appendNumberInput(doc, contract_options, 'SECOND_BARRIER', '0');
            appendStatement(doc, trade_root, 'SUBMARKET', contract_options);
        }
    }

    // Migrate this app's original strategy roots to the Deriv root names/inputs.
    const root_migrations = [
        ['purchase_conditions', 'before_purchase', 'PURCHASE_LOGIC', 'BEFOREPURCHASE_STACK'],
        ['sell_conditions', 'during_purchase', 'SELL_LOGIC', 'DURING_PURCHASE_STACK'],
        ['restart_conditions', 'after_purchase', 'RESTART_LOGIC', 'AFTERPURCHASE_STACK'],
    ];
    Array.from(xml.getElementsByTagName('block')).forEach(block => {
        const old_type = block.getAttribute('type');
        const migration = root_migrations.find(([from]) => from === old_type);
        if (migration) {
            block.setAttribute('type', migration[1]);
            const statement = directChild(block, 'statement', migration[2]);
            if (statement) statement.setAttribute('name', migration[3]);
        }
        if (block.getAttribute('type') === 'purchase') {
            const legacy_field = directChild(block, 'field', 'PURCHASE_TYPE');
            if (legacy_field) legacy_field.setAttribute('name', 'PURCHASE_LIST');
        }
    });

    return Blockly.Xml.domToText(xml);
};

/** Return block types that Blockly cannot instantiate, so imports are never silently truncated. */
export const getUnknownWorkspaceBlockTypes = (xml_text: string): string[] => {
    const xml = Blockly.utils.xml.textToDom(xml_text);
    const unknown = new Set<string>();
    Array.from(xml.querySelectorAll('block[type], shadow[type]')).forEach(block => {
        const type = block.getAttribute('type');
        if (type && !Blockly.Blocks[type]) unknown.add(type);
    });
    return [...unknown].sort();
};

export const validateWorkspaceBlockTypes = (xml_text: string): void => {
    const unknown = getUnknownWorkspaceBlockTypes(xml_text);
    if (unknown.length) {
        throw new Error(
            `This strategy uses block types not supported by this builder: ${unknown.join(', ')}. ` +
                'Your current workspace was kept unchanged.'
        );
    }
};
