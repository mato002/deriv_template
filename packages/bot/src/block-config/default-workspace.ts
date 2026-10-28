export const DEFAULT_WORKSPACE_XML = `
<xml xmlns="https://developers.google.com/blockly/xml">
  <variables>
    <variable id="var_search_number">Search Number</variable>
    <variable id="var_stake">Stake</variable>
    <variable id="var_initial_stake">Initial Stake</variable>
    <variable id="var_prediction_before_loss">prediction before loss</variable>
    <variable id="var_prediction_after_loss">prediction after loss</variable>
    <variable id="var_prediction">prediction</variable>
    <variable id="var_martangle">Martangle</variable>
    <variable id="var_take_profit">Take Profit</variable>
    <variable id="var_stop_loss">Stop Loss</variable>
    <variable id="var_martangle_level">Martangle Level</variable>
    <variable id="var_loss_counter">Loss Counter</variable>
  </variables>
  <block type="trade_definition" id="trade_root" x="40" y="40" deletable="false">
    <statement name="TRADE_OPTIONS">
      <block type="trade_definition_market" id="trade_market">
        <field name="MARKET_LIST">synthetic_index</field>
        <field name="SUBMARKET_LIST">random_index</field>
        <field name="SYMBOL_LIST">1HZ100V</field>
        <next>
          <block type="trade_definition_tradetype" id="trade_type">
            <field name="TRADETYPECAT_LIST">callput</field>
            <field name="TRADETYPE_LIST">risefall</field>
            <next>
              <block type="trade_definition_contracttype" id="contract_type">
                <field name="TYPE_LIST">BOTH</field>
                <next>
                  <block type="trade_definition_candleinterval" id="candle_interval">
                    <field name="CANDLEINTERVAL_LIST">60</field>
                    <next>
                      <block type="trade_definition_restartbuysell" id="restart_buy_sell">
                        <field name="TIME_MACHINE_ENABLED">FALSE</field>
                        <next>
                          <block type="trade_definition_restartonerror" id="restart_on_error">
                            <field name="RESTARTONERROR">TRUE</field>
                          </block>
                        </next>
                      </block>
                    </next>
                  </block>
                </next>
              </block>
            </next>
          </block>
        </next>
      </block>
    </statement>
    <statement name="SUBMARKET">
      <block type="trade_definition_tradeoptions" id="trade_options">
        <field name="DURATIONTYPE_LIST">t</field>
        <field name="CURRENCY_LIST">USD</field>
        <value name="DURATION">
          <shadow type="math_number_positive"><field name="NUM">1</field></shadow>
        </value>
        <value name="AMOUNT">
          <shadow type="math_number_positive"><field name="NUM">1</field></shadow>
        </value>
        <value name="PREDICTION">
          <shadow type="math_number_positive"><field name="NUM">1</field></shadow>
        </value>
        <value name="BARRIER">
          <shadow type="math_number_positive"><field name="NUM">0</field></shadow>
        </value>
        <value name="SECOND_BARRIER">
          <shadow type="math_number_positive"><field name="NUM">0</field></shadow>
        </value>
      </block>
    </statement>
  </block>
  <block type="before_purchase" id="purchase_root" x="40" y="640" deletable="false">
    <statement name="BEFOREPURCHASE_STACK">
      <block type="purchase" id="purchase_rise">
        <field name="PURCHASE_LIST">CALL</field>
      </block>
    </statement>
  </block>
  <block type="during_purchase" id="sell_root" x="40" y="860" deletable="false"></block>
  <block type="after_purchase" id="restart_root" x="40" y="1040" deletable="false">
    <statement name="AFTERPURCHASE_STACK">
      <block type="pause_after_loss" id="pause_after_loss_1">
        <field name="COUNT">10</field>
        <next>
          <block type="trade_again" id="trade_again_1"></block>
        </next>
      </block>
    </statement>
  </block>
</xml>
`.trim();
