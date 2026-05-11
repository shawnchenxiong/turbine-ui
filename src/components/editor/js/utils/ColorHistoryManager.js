/* eslint-disable */

/**
 * 颜色历史记录管理器
 * 用于管理最近使用的颜色和固定的常用颜色
 */
export default class ColorHistoryManager {
    constructor(storageKey = 'rc_scada_color_history') {
        this.storageKey = storageKey;
        this.maxRecentColors = 3; // 最近使用的颜色数量
        this.maxFavoriteColors = 10; // 最多固定常用颜色数量
        this.load();
    }

    /**
     * 从localStorage加载颜色历史
     */
    load() {
        try {
            const data = localStorage.getItem(this.storageKey);
            if (data) {
                const parsed = JSON.parse(data);
                this.recentColors = parsed.recentColors || [];
                this.favoriteColors = parsed.favoriteColors || [];
            } else {
                this.recentColors = [];
                this.favoriteColors = [];
            }
        } catch (e) {
            console.error('Failed to load color history:', e);
            this.recentColors = [];
            this.favoriteColors = [];
        }
    }

    /**
     * 保存颜色历史到localStorage
     */
    save() {
        try {
            const data = {
                recentColors: this.recentColors,
                favoriteColors: this.favoriteColors
            };
            localStorage.setItem(this.storageKey, JSON.stringify(data));
        } catch (e) {
            console.error('Failed to save color history:', e);
        }
    }

    /**
     * 添加最近使用的颜色
     * @param {string} color - 颜色值
     */
    addRecentColor(color) {
        if (!color) return;

        // 移除已存在的相同颜色
        this.recentColors = this.recentColors.filter(c => c !== color);

        // 添加到开头
        this.recentColors.unshift(color);

        // 保持最大数量限制
        if (this.recentColors.length > this.maxRecentColors) {
            this.recentColors = this.recentColors.slice(0, this.maxRecentColors);
        }

        this.save();
    }

    /**
     * 获取最近使用的颜色列表
     * @returns {Array<string>}
     */
    getRecentColors() {
        return [...this.recentColors];
    }

    /**
     * 添加固定常用颜色
     * @param {string} color - 颜色值
     * @returns {boolean} - 是否添加成功
     */
    addFavoriteColor(color) {
        if (!color) return false;

        // 检查是否已存在
        if (this.favoriteColors.includes(color)) {
            return false;
        }

        // 检查是否超过最大数量
        if (this.favoriteColors.length >= this.maxFavoriteColors) {
            return false;
        }

        this.favoriteColors.push(color);
        this.save();
        return true;
    }

    /**
     * 移除固定常用颜色
     * @param {string} color - 颜色值
     * @returns {boolean} - 是否移除成功
     */
    removeFavoriteColor(color) {
        const index = this.favoriteColors.indexOf(color);
        if (index > -1) {
            this.favoriteColors.splice(index, 1);
            this.save();
            return true;
        }
        return false;
    }

    /**
     * 获取固定常用颜色列表
     * @returns {Array<string>}
     */
    getFavoriteColors() {
        return [...this.favoriteColors];
    }

    /**
     * 检查颜色是否在固定常用颜色中
     * @param {string} color - 颜色值
     * @returns {boolean}
     */
    isFavoriteColor(color) {
        return this.favoriteColors.includes(color);
    }

    /**
     * 清空最近使用的颜色
     */
    clearRecentColors() {
        this.recentColors = [];
        this.save();
    }

    /**
     * 清空固定常用颜色
     */
    clearFavoriteColors() {
        this.favoriteColors = [];
        this.save();
    }

    /**
     * 清空所有颜色历史
     */
    clearAll() {
        this.recentColors = [];
        this.favoriteColors = [];
        this.save();
    }
}
