import type { Node, Vec3 } from 'cc';
import { LayerCustomType, LayerType } from './LayerEnum';

/**
 * 界面配置结构体
 * @help    https://gitee.com/dgflash/oops-framework/wikis/pages?sort_id=12037986&doc_id=2873565
 * 推荐用 `@view(name, { layer, prefab, bundle })` 直接把配置写在界面组件上（module/decorator/ViewDecorator.ts），
 * 再用 `oops.gui.openView(组件类, data)` 打开、`oops.gui.closeView(组件类)` 关闭。
 * 补充：也可以直接把配置对象传给 `oops.gui.open(config)`（没写 bundle 时用默认资源包），
 * 或用编号表 `oops.gui.init({ [UIID.Loading]: config })` 登记后按编号打开（老写法，仍可用）。
 * @example
 * ```ts
 * // 推荐：配置写在界面组件上
 * @view('VC_Shop_Main', { layer: LayerType.UI, prefab: 'gui/shop/VC_Shop_Main' })
 * export class VC_Shop_Main extends GameComponent { }
 *
 * await oops.gui.openView(VC_Shop_Main);
 * oops.gui.closeView(VC_Shop_Main);
 *
 * // 补充：配置对象直接打开
 * oops.gui.open({ layer: LayerType.Dialog, prefab: 'common/prefab/alert', mask: true });
 * ```
 */
export interface UIConfig {
    /** -----公共属性----- */
    /** 远程包名 */
    bundle?: string;
    /** 窗口层级 */
    layer: LayerType | LayerCustomType;
    /** 预制资源相对路径 */
    prefab: string;
    /** 是否自动施放（默认自动释放） */
    destroy?: boolean;

    /** -----弹窗属性----- */
    /** 是否触摸非窗口区域关闭（默认关闭） */
    vacancy?: boolean,
    /** 是否打开窗口后显示背景遮罩（默认关闭） */
    mask?: boolean;
    /** 是否启动真机安全区域显示（默认关闭） */
    safeArea?: boolean;
    /** 界面弹出时的节点排序索引 */
    siblingIndex?: number;
}

/** 游戏元素配置 */
export interface GameElementConfig {
    /** 预制资源相对路径 */
    prefab?: string;
    /** 游戏元素副节点 */
    parent?: Node;
    /** 游戏元素位置 */
    position?: Vec3;
    /** 游戏元素旋转 */
    eulerAngles?: Vec3;
    /** 游戏元素缩放 */
    scale?: Vec3;
    /** 远程包名 */
    bundle?: string;
    /** 节点排序索引 */
    siblingIndex?: number;
}
