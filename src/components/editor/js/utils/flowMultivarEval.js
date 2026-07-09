/* eslint-disable */
/**
 * 流动条多变量逻辑公式求值（纯函数，可在 node 中单测）。
 *
 * 与 App.prototype.evaluateMultiVarLogicConditions 的关键差异：
 *   1. 不跳过 val==0（"静止"是合法输出）；
 *   2. 仅跳过 val==null/undefined（未配置输出）；
 *   3. 全部变量均未上报 → 直接返回默认档位（避免开机无数据被误判为"全零→停止"）；
 *   4. 无任何公式命中 → 返回 defaultSpeed。
 *
 * @param {Object} rcDpropValue { variables:[{name,virvarId}], cons:[{formula,val}], defaultSpeed }
 * @param {Object} virvarValueMap  virvarId -> 当前值
 * @param {Object} fnCache         公式编译缓存对象（持久化，例如 this._flowFormulaFnCache）
 * @returns {number} pipSpeed 0..3
 */
export function evaluateFlowConditions(rcDpropValue, virvarValueMap, fnCache) {
    var defaultSpeed = 0;
    if (rcDpropValue && rcDpropValue.defaultSpeed !== null && rcDpropValue.defaultSpeed !== undefined) {
        var ds = Number(rcDpropValue.defaultSpeed);
        if (!isNaN(ds)) defaultSpeed = ds;
    }

    var variables = rcDpropValue && Array.isArray(rcDpropValue.variables) ? rcDpropValue.variables : [];
    var cons = rcDpropValue && Array.isArray(rcDpropValue.cons) ? rcDpropValue.cons : [];
    if (variables.length === 0 || cons.length === 0) return defaultSpeed;

    // 收集变量名/值
    var varNames = [];
    var varValues = [];
    var anyReported = false;
    for (var i = 0; i < variables.length; i++) {
        var v = variables[i];
        if (!v || !v.name || !v.virvarId) continue;
        varNames.push(v.name);
        var raw = virvarValueMap ? virvarValueMap[v.virvarId] : undefined;
        if (raw === undefined || raw === null) {
            varValues.push(0); // 缺失按 0 参与公式
        } else {
            anyReported = true;
            varValues.push(normalize(raw));
        }
    }
    // 没有可用变量，或全部变量均未上报 → 默认档位
    if (varNames.length === 0 || !anyReported) return defaultSpeed;

    fnCache = fnCache || {};
    // 反向遍历：后匹配优先（last-match-wins）
    for (var j = cons.length - 1; j >= 0; j--) {
        var con = cons[j];
        if (!con) continue;
        // 未配置输出值 → 跳过；但 val==0（静止）不跳过
        if (con.val === null || con.val === undefined) continue;
        if (!con.formula || typeof con.formula !== 'string' || con.formula.trim() === '') continue;

        var key = varNames.join(',') + ' ' + con.formula;
        var fn = fnCache[key];
        if (!fn) {
            try {
                fn = new Function(varNames, '"use strict"; return (' + con.formula + ');');
            } catch (e) {
                continue; // 编译错误：跳过该行
            }
            fnCache[key] = fn;
        }
        var result;
        try {
            result = fn.apply(null, varValues);
        } catch (e) {
            continue; // 运行时错误：跳过该行
        }
        if (result) {
            var speed = Number(con.val);
            return isNaN(speed) ? defaultSpeed : speed;
        }
    }
    return defaultSpeed;
}

function normalize(val) {
    if (val === true || val === 'true') return 1;
    if (val === false || val === 'false') return 0;
    var n = Number(val);
    return isNaN(n) ? 0 : n;
}

export default { evaluateFlowConditions };
