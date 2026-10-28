/** A ready-to-edit example workspace. Loading it never starts the bot. */
export const DEFAULT_WORKSPACE_XML = `
<xml xmlns="https://developers.google.com/blockly/xml">
  <variables>
    <variable id="var_take_profit">Take Profit</variable>
    <variable id="var_stop_loss">Stop Loss</variable>
  </variables>
  <block type="trade_definition" id="trade_root" x="40" y="40" deletable="false">
    <statement name="TRADE_OPTIONS">
      <block type="trade_definition_market" id="trade_market">
        <field name="MARKET_LIST">synthetic_index</field>
        <field name="SUBMARKET_LIST">random_index</field>
        <field name="SYMBOL_LIST">1HZ25V</field>
        <next>
          <block type="trade_definition_tradetype" id="trade_type">
            <field name="TRADETYPECAT_LIST">digits</field>
            <field name="TRADETYPE_LIST">matchesdiffers</field>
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
    <statement name="INITIALIZATION">
    <block type="variables_set" id="set_take_profit">
      <field name="VAR" id="var_take_profit">Take Profit</field>
      <value name="VALUE"><block type="math_number_positive"><field name="NUM">5</field></block></value>
      <next>
        <block type="variables_set" id="set_stop_loss">
          <field name="VAR" id="var_stop_loss">Stop Loss</field>
          <value name="VALUE"><block type="math_number_positive"><field name="NUM">5</field></block></value>
          <next>
            <block type="set_strategy_parameter" id="set_expected_profit">
              <field name="PARAMETER">expected_profit</field>
              <value name="VALUE"><block type="variables_get"><field name="VAR" id="var_take_profit">Take Profit</field></block></value>
              <next>
                <block type="set_strategy_parameter" id="set_max_loss">
                  <field name="PARAMETER">max_acceptable_loss</field>
                  <value name="VALUE"><block type="variables_get"><field name="VAR" id="var_stop_loss">Stop Loss</field></block></value>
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
        <value name="DURATION"><shadow type="math_number_positive"><field name="NUM">1</field></shadow></value>
        <value name="AMOUNT"><shadow type="math_number_positive"><field name="NUM">1</field></shadow></value>
        <value name="PREDICTION"><shadow type="math_number_positive"><field name="NUM">5</field></shadow></value>
        <value name="BARRIER"><shadow type="math_number_positive"><field name="NUM">5</field></shadow></value>
        <value name="SECOND_BARRIER"><shadow type="math_number_positive"><field name="NUM">0</field></shadow></value>
      </block>
    </statement>
  </block>
  <block type="before_purchase" id="purchase_root" x="40" y="900" deletable="false">
    <statement name="BEFOREPURCHASE_STACK">
      <block type="purchase" id="purchase_differs">
        <field name="PURCHASE_LIST">DIGITDIFF</field>
      </block>
    </statement>
  </block>
  <block type="during_purchase" id="sell_root" x="40" y="1120" deletable="false"></block>
  <block type="after_purchase" id="restart_root" x="900" y="40" deletable="false">
    <statement name="AFTERPURCHASE_STACK">
      <block type="pause_after_loss" id="pause_after_loss_1">
        <field name="COUNT">10</field>
        <next>
          <block type="controls_if" id="take_profit_notice">
            <value name="IF0">
              <block type="logic_compare">
                <field name="OP">GTE</field>
                <value name="A"><block type="trade_metric"><field name="METRIC">profit</field></block></value>
                <value name="B"><block type="variables_get"><field name="VAR" id="var_take_profit">Take Profit</field></block></value>
              </block>
            </value>
            <statement name="DO0">
              <block type="custom_notification" id="take_profit_notification">
                <field name="COLOR">green</field>
                <field name="SOUND">silent</field>
                <field name="MESSAGE">Take profit reached</field>
              </block>
            </statement>
            <next>
              <block type="controls_if" id="stop_loss_notice">
                <value name="IF0">
                  <block type="logic_compare">
                    <field name="OP">LTE</field>
                    <value name="A"><block type="trade_metric"><field name="METRIC">profit</field></block></value>
                    <value name="B">
                      <block type="math_arithmetic">
                        <field name="OP">MINUS</field>
                        <value name="A"><shadow type="math_number"><field name="NUM">0</field></shadow></value>
                        <value name="B"><block type="variables_get"><field name="VAR" id="var_stop_loss">Stop Loss</field></block></value>
                      </block>
                    </value>
                  </block>
                </value>
                <statement name="DO0">
                  <block type="custom_notification" id="stop_loss_notification">
                    <field name="COLOR">red</field>
                    <field name="SOUND">silent</field>
                    <field name="MESSAGE">Maximum loss reached</field>
                  </block>
                </statement>
                <next>
                  <block type="controls_if" id="win_notification_gate">
                    <value name="IF0">
                      <block type="contract_check_result"><field name="CHECK_RESULT">win</field></block>
                    </value>
                    <statement name="DO0">
                      <block type="custom_notification" id="win_notification">
                        <field name="COLOR">green</field>
                        <field name="SOUND">silent</field>
                        <field name="MESSAGE">Contract won - stake stays unchanged</field>
                      </block>
                    </statement>
                    <next><block type="trade_again" id="trade_again_1"></block></next>
                  </block>
                </next>
              </block>
            </next>
          </block>
        </next>
      </block>
    </statement>
  </block>
</xml>
`.trim();
