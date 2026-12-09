import type { Component } from 'cc';
import { Camera, Node, warn } from 'cc';
import { resLoader } from '../../common/loader/ResLoader';
import { gui } from '../Gui';
import { LayerDialog } from './LayerDialog';
import type { UIConfigMap, Uiid } from './LayerEnum';
import { LayerCustomType, LayerTypeCls } from './LayerEnum';
import { LayerGame } from './LayerGame';
import { LayerHelper } from './LayerHelper';
import { LayerNotify } from './LayerNotify';
import { LayerPopUp } from './LayerPopup';
import type { LayerUISnapshot } from './LayerUI';
import { LayerUI } from './LayerUI';
import type { UIParam } from './LayerUIElement';
import { LayerUIElement } from './LayerUIElement';
import type { UIConfig } from './UIConfig';
import { ScreenAdapter } from './ScreenAdapter';

/**
 * 界面组件类（openView / getView 等用）：界面根组件可以是 GameComponent / CCView，也可以是普通 cc.Component，
 * 只要用 gui.register / @view 注册过（打开流程按鸭子类型调用组件上的 onAdded 等方法，不要求继承 GameComponent）
 */
export type ViewComponentCtor<T extends Component = Component> = new (...args: any[]) => T;

/** 界面组件 onAdded(data) 第一个参数的类型；没有 onAdded 时为 any */
export type ViewData<T> = T extends { onAdded(data: infer D, ...args: any[]): any } ? D : any;

/** 界面层级管理器 */
export class LayerManager {
    /** 界面根节点 */
    root!: Node;
    /** 界面摄像机 */
    camera!: Camera;
    /** 游戏界面特效层 */
    game!: LayerGame;
    /** 新手引导层 */
    guide!: Node;
    /** 屏幕适配器 */
    adapter: ScreenAdapter = new ScreenAdapter();

    /** 消息提示控制器，请使用show方法来显示 */
    private notify!: LayerNotify;
    /** 界面层集合 - 无自定义类型 */
    private uiLayers: Map<string, LayerUI> = new Map();
    /** 界面层组件集合 */
    private clsLayers: Map<string, any> = new Map();

    constructor() {
        this.clsLayers.set(LayerTypeCls.UI, LayerUI);
        this.clsLayers.set(LayerTypeCls.PopUp, LayerPopUp);
        this.clsLayers.set(LayerTypeCls.Dialog, LayerDialog);
        this.clsLayers.set(LayerTypeCls.Notify, LayerNotify);
        this.clsLayers.set(LayerTypeCls.Game, LayerGame);
        this.clsLayers.set(LayerTypeCls.Node, null);
    }

    /**
     * 注册自定义界面层对象
     * @param type  自定义界面层类型
     * @param cls   自定义界面层对象
     */
    registerLayerCls(type: string, cls: any) {
        if (this.clsLayers.has(type)) {
            console.error('已存在自定义界面层类型', type);
            return;
        }
        this.clsLayers.set(type, cls);
    }

    /**
     * 初始化界面层
     * @param root  界面根节点
     */
    private initLayer(root: Node, config: any) {
        if (config == null) {
            console.error('请升级到最新版本框架,界面层级管理修改为数据驱动。参考模板项目中的config.json配置文件');
            return;
        }
        this.root = root;
        this.adapter.init(this.root);
        this.camera = this.root.getComponentInChildren(Camera)!;

        // 创建界面层
        for (let i = 0; i < config.length; i++) {
            const data = config[i];
            let layer: Node = null!;
            if (data.type == LayerTypeCls.Node) {
                switch (data.name) {
                    case LayerCustomType.Guide:
                        this.guide = this.create_node(data.name);
                        layer = this.guide;
                        break;
                }
            }
            else {
                const cls = this.clsLayers.get(data.type);
                if (cls) {
                    layer = new cls(data.name);
                }
                else {
                    console.error('未识别的界面层类型', data.type);
                }
            }
            root.addChild(layer);

            if (layer instanceof LayerUI)
                this.uiLayers.set(data.name, layer);
            else if (layer instanceof LayerNotify)
                this.notify = layer;
            else if (layer instanceof LayerGame)
                this.game = layer;
        }
    }

    /**
     * 初始化所有UI的配置对象
     * @param configs 配置对象
     */
    init(configs: UIConfigMap): void {
        gui.internal.initConfigs(configs);
    }

    /**
     * 设置窗口打开失败回调
     * @param callback  回调方法
     */
    setOpenFailure(callback: Function) {
        this.uiLayers.forEach((layer: LayerUI) => {
            layer.onOpenFailure = callback;
        });
    }

    /**
     * 设置窗口打开成功回调
     * @param callback  回调方法
     */
    setOpenSuccess(callback: Function) {
        this.uiLayers.forEach((layer: LayerUI) => {
            layer.onOpenSuccess = callback;
        });
    }

    /**
     * 渐隐飘过提示
     * @param content 文本表示
     * @param useI18n 是否使用多语言
     * @example
     * oops.gui.toast("提示内容");
     */
    toast(content: string, useI18n = false) {
        this.notify.toast(content, useI18n);
    }

    /** 打开等待提示 */
    waitOpen() {
        this.notify.waitOpen();
    }

    /** 关闭等待提示 */
    waitClose() {
        this.notify.waitClose();
    }

    /**
     * 获取界面信息
     * @returns 界面关键字与配置；未注册（配置不存在）时返回 null
     */
    private getInfo(uiid: Uiid): { key: string; config: UIConfig } | null {
        let key: string | undefined;
        let config: UIConfig | undefined;

        // 界面配置：key 为「包名_预制路径」，没写 bundle 时按默认资源包算；
        // 首次登记的是副本，不回写调用方传入的对象（否则对象被补上 bundle 后，同一窗口前后会算出两个 key）
        if (typeof uiid === 'object') {
            if (uiid == null) return null;
            const bundle = uiid.bundle ?? resLoader.defaultBundleName;
            key = bundle + '_' + uiid.prefab;
            config = gui.internal.getConfig(key);
            if (config == null) {
                config = { ...uiid, bundle };
                gui.internal.setConfig(key, config);
            }
        }
        // 界面对象 - 配合gui.register使用
        else if (uiid instanceof Function) {
            key = (uiid as any)[gui.internal.GUI_KEY];
            if (key == null) return null;
            config = gui.internal.getConfig(key);
        }
        // 界面唯一标记
        else {
            if (uiid == null) return null;
            key = uiid.toString();
            config = gui.internal.getConfig(key);
        }
        if (config == null) return null;
        return { key, config };
    }

    /** 界面编号的可读描述（日志用） */
    private describe(uiid: Uiid): string {
        if (uiid instanceof Function) return uiid.name || '匿名界面组件';
        if (uiid != null && typeof uiid === 'object') return uiid.prefab;
        return String(uiid);
    }

    /**
     * 取界面信息与所在界面层；找不到时按 action 打警告并返回 null
     * @param uiid   界面编号
     * @param action 操作名（日志用）；不传则静默
     */
    private resolve(uiid: Uiid, action?: string): { key: string; config: UIConfig; layer: LayerUI } | null {
        const info = this.getInfo(uiid);
        if (info == null) {
            if (action) warn(`[OopsFramework] ${action}界面【${this.describe(uiid)}】失败：界面未注册（检查 gui.register / @view 或 oops.gui.init 配置）`);
            return null;
        }
        const layer = this.uiLayers.get(info.config.layer);
        if (!layer) {
            if (action) warn(`[OopsFramework] ${action}界面【${this.describe(uiid)}】失败：界面层【${info.config.layer}】不存在`);
            return null;
        }
        return { key: info.key, config: info.config, layer };
    }

    /**
     * 打开一个窗口
     * @param uiid          窗口唯一编号：@view / gui.register 注册的组件类（推荐）、配置对象，或 oops.gui.init 登记的编号
     * @param param         窗口参数
     * @returns 界面节点；加载途中被移除、或模式窗口排队时被移除，兑现为 null；界面未注册或界面层不存在时 reject
     * @example
     * // 要拿组件实例时优先用 oops.gui.openView(VC_Shop_Main, data)；只要节点、或要 onRemoved 等回调时用 open
     * const node = await oops.gui.open(VC_Shop_Main, {
     *     data: { from: 'home' },
     *     onRemoved: (node: Node, data: any) => { },
     * });
     * // 配置对象（没写 bundle 用默认资源包）；oops.gui.init 登记过的编号也可以：oops.gui.open(UIID.Loading)
     * oops.gui.open({ layer: LayerType.Dialog, prefab: 'common/prefab/alert', mask: true });
     */
    open(uiid: Uiid, param?: UIParam): Promise<Node | null> {
        const info = this.getInfo(uiid);

        // 配置不存在时直接拒绝，避免 Promise 永久挂起
        if (info == null) {
            const error = `打开界面【${this.describe(uiid)}】失败，配置信息不存在（检查 gui.register / @view 或 oops.gui.init 配置）`;
            console.error(error);
            return Promise.reject(new Error(error));
        }

        const layer = this.uiLayers.get(info.config.layer);
        if (!layer) {
            const error = `打开界面【${this.describe(uiid)}】失败，界面层【${info.config.layer}】不存在`;
            console.error(error);
            return Promise.reject(new Error(error));
        }

        return layer.add(info.key, info.config, param);
    }

    /**
     * 按组件类打开界面，返回界面上的该组件（类型安全版 open，推荐写法）
     * @param ctor  用 @view / gui.register 注册的界面组件类（GameComponent、CCView 或普通 cc.Component 均可）
     * @param data  传给界面 onAdded(data) 的参数，类型从组件的 onAdded 第一个参数推断
     * @param opts  其余打开参数（preload、onAdded、onBeforeRemove、onRemoved）
     * @returns 界面组件；加载途中被移除或预制上没有该组件时为 null；界面未注册时 reject
     * @example
     * // @view('VC_Shop_Main', { layer: LayerType.UI, prefab: 'gui/shop/VC_Shop_Main' })
     * const view = await oops.gui.openView(VC_Shop_Main, { tab: 1 });
     * view?.refresh();
     */
    async openView<T extends Component>(
        ctor: ViewComponentCtor<T>,
        data?: ViewData<T>,
        opts?: Omit<UIParam, 'data'>
    ): Promise<T | null> {
        const node = await this.open(ctor, { ...opts, data });
        if (!node) return null;
        const comp = node.getComponent(ctor);
        if (!comp) warn(`[OopsFramework] 界面【${this.describe(ctor)}】的预制根节点上没有挂 ${ctor.name} 组件`);
        return comp ?? null;
    }

    /**
     * 按组件类关闭界面（等同 remove(ctor)）
     * @param ctor 用 @view / gui.register 注册的界面组件类
     * @example
     * oops.gui.closeView(VC_Shop_Main);
     */
    closeView(ctor: ViewComponentCtor): void {
        this.remove(ctor);
    }

    /**
     * 按组件类取已打开界面上的该组件
     * @param ctor 用 @view / gui.register 注册的界面组件类
     * @returns 界面组件；没打开、还在加载或未注册时为 null
     * @example
     * oops.gui.getView(VC_Shop_Main)?.refresh();
     */
    getView<T extends Component>(ctor: ViewComponentCtor<T>): T | null {
        const node = this.get(ctor);
        return node?.getComponent(ctor) ?? null;
    }

    /**
     * 按组件类判断界面是否已打开（节点已创建；还在加载中为 false，用 has 判断「打开或加载中」）
     * @param ctor 用 @view / gui.register 注册的界面组件类
     */
    isViewOpen(ctor: ViewComponentCtor): boolean {
        return this.get(ctor) != null;
    }

    /**
     * 列出所有界面层里的界面状态（打开中 / 加载中 / 缓存中），供调试与工具查询
     * @example
     * console.table(oops.gui.list());
     */
    list(): LayerUISnapshot[] {
        const result: LayerUISnapshot[] = [];
        this.uiLayers.forEach((layer: LayerUI) => {
            result.push(...layer.snapshot());
        });
        return result;
    }

    /** 显示指定界面（未注册时警告后返回） */
    show(uiid: Uiid) {
        const r = this.resolve(uiid, '显示');
        if (r) r.layer.show(r.config.prefab);
    }

    /**
     * 移除指定标识的窗口（未注册时警告后返回）
     * @param uiid         窗口唯一标识（组件类 / 配置对象 / 编号，同 open）
     * @example
     * oops.gui.remove(VC_Shop_Main);   // 按组件类关闭也可以写 oops.gui.closeView(VC_Shop_Main)
     */
    remove(uiid: Uiid) {
        const r = this.resolve(uiid, '移除');
        if (r) r.layer.remove(r.config.prefab);
    }

    /**
     * 清理指定界面的缓存（未注册时警告后返回）
     * @param uiid         窗口唯一标识
     * @example
     * oops.gui.removeCache(VC_Shop_Main);
     */
    removeCache(uiid: Uiid) {
        const r = this.resolve(uiid, '清理缓存');
        if (r) r.layer.removeCache(r.config.prefab);
    }

    /**
     * 通过界面节点移除
     * @param node          窗口节点
     * @example
     * oops.gui.removeByNode(cc.Node);
     */
    removeByNode(node: Node) {
        if (node instanceof Node) {
            const comp = node.getComponent(LayerUIElement);
            if (comp && comp.state) {
                // 释放显示的界面
                if (node.parent) {
                    this.remove(comp.state.uiid);
                }
                // 释放缓存中的界面
                else {
                    const layer = this.uiLayers.get(comp.state.config.layer);
                    if (layer) {
                        layer.removeCache(comp.state.config.prefab);
                    }
                }
            }
            else {
                warn('当前删除的 Node 不是通过界面管理器添加的');
                node.destroy();
            }
        }
    }

    /**
     * 场景替换
     * @param removeUiId  移除场景编号
     * @param openUiid    新打开场景编号
     * @param param       新打开场景参数
     * @returns 新界面节点；打开途中被移除时为 null（见 {@link open}）
     */
    async replace(removeUiId: Uiid, openUiid: Uiid, param?: UIParam): Promise<Node | null> {
        const node = await this.open(openUiid, param);
        this.remove(removeUiId);
        return node;
    }

    /**
     * 是否存在指定标识的窗口（打开中或加载中；未注册返回 false）
     * @param uiid 窗口唯一标识
     * @example
     * if (!oops.gui.has(VC_Shop_Main)) await oops.gui.openView(VC_Shop_Main);
     */
    has(uiid: Uiid): boolean {
        const r = this.resolve(uiid);
        return r ? r.layer.has(r.config.prefab) : false;
    }

    /**
     * 界面缓存中是否存在指定标识的窗口（用于 destroy: false 的界面；未注册时警告并返回 false）
     * @param uiid 窗口唯一标识
     * @example
     * oops.gui.hasCache(VC_Shop_Main);
     */
    hasCache(uiid: Uiid): boolean {
        const r = this.resolve(uiid, '查询缓存');
        return r ? r.layer.hasCache(r.config.prefab) : false;
    }

    /**
     * 已打开窗口的节点；没开、预制还在下载、未注册都给 null（下载中 {@link has} 已为真）
     * @param uiid 窗口唯一标识
     * @example
     * oops.gui.get(VC_Shop_Main)?.getChildByName('bg');
     */
    get(uiid: Uiid): Node | null {
        const r = this.resolve(uiid);
        return r ? r.layer.get(r.config.prefab) : null;
    }

    /**
     * 清除所有窗口
     * @param isDestroy 移除后是否释放
     * @example
     * oops.gui.clear();
     */
    clear(isDestroy = true) {
        this.uiLayers.forEach((layer: LayerUI) => {
            layer.clear(isDestroy);
        });
    }

    private create_node(name: string) {
        const node = new Node(name);
        LayerHelper.setFullScreen(node);
        return node;
    }
}
