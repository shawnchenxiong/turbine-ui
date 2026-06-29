/* eslint-disable */
/**
 * @file regexStrictMatch.js
 * @description 正则绑定/修复用的「严格」字段匹配工具。
 *
 * 背景：历史上 testRegexMatch 末尾有一段未锚定的 `new RegExp(pStr, 'i')` 兜底，
 *   会做子串/部分匹配——例如 `testRegexMatch("开", "全开")` 因 "全开" 含 "开" 而命中，
 *   导致控制面板字段「全开」错配到点位「1号电动阀开」（应为「1号电动阀全开」）。
 *   配合 Array.find() 取首个命中，错配被固化进绑定与 virvar。
 *
 * 严格语义（已与产品确认）：
 *   1. 任一为空 → false。
 *   2. trim + 大小写不敏感的精确相等 → true。
 *   3. 仅当 pattern 自身含正则元字符时，才按「全匹配」^(?:pattern)$（i 标志）判定 → true。
 *   4. 其余一律 false，绝不做子串/部分匹配。
 *
 * 这样：纯文本字段必须完全相等；真正的正则字段（如「开|关」）仍按全匹配生效；
 * 彻底消除短词命中长词的问题。
 *
 * 本工具为纯函数，供 4 处调用点（绑定预览/绑定/正则修复/RegexBind 对话框）复用，
 * 避免 4 份副本再次漂移（参见 docs/superpowers/specs/2026-06-17-virvar-id-heal-design.md §4）。
 */

// 判定 pattern 是否携带正则元字符（需当作正则全匹配处理）。
// 注意：`#`、中文、数字、下划线等均非元字符，仍走精确相等。
var REGEX_META_RE = /[.+*?^$()|[\]\\{}]/;

/**
 * 严格匹配：pattern 与 val 是否严格一致（或 pattern 作为正则的全匹配）。
 * @param {string} pattern 通常是点位上的 regexSn / regexFunction 字段
 * @param {string} val      通常是控制面板组件的 regexSn / field
 * @returns {boolean}
 */
export function strictRegexMatch(pattern, val) {
    if (pattern == null || val == null) return false;
    var pStr = String(pattern).trim();
    var vStr = String(val).trim();
    if (pStr === '' || vStr === '') return false;

    // 1) 精确相等（大小写不敏感）
    if (pStr.toLowerCase() === vStr.toLowerCase()) return true;

    // 2) 仅当 pattern 含正则元字符时，按全匹配 ^(?:pattern)$ 判定，禁止子串匹配
    if (REGEX_META_RE.test(pStr)) {
        try {
            var r = new RegExp('^(?:' + pStr + ')$', 'i');
            if (r.test(vStr)) return true;
        } catch (e) {
            // pattern 不是合法正则，按不匹配处理（绝不退化为子串匹配）
        }
    }

    return false;
}

/**
 * 部分命中：pattern 与 val 不严格相等，但互为子串（双向包含）。
 * 用于在严格匹配之外，把「相关但不完全一致」的点位作为可切换候选暴露给用户。
 * trim + 大小写不敏感；严格相等返回 false（那是 strictRegexMatch 的职责）。
 * @param {string} pattern 通常是点位上的 regexFunction 字段
 * @param {string} val      通常是控制面板组件的 field
 * @returns {boolean}
 */
export function partialRegexMatch(pattern, val) {
    if (pattern == null || val == null) return false;
    var pStr = String(pattern).trim().toLowerCase();
    var vStr = String(val).trim().toLowerCase();
    if (pStr === '' || vStr === '') return false;
    if (pStr === vStr) return false; // 严格相等不算部分命中
    return pStr.indexOf(vStr) > -1 || vStr.indexOf(pStr) > -1;
}

export default strictRegexMatch;
