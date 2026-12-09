import { instantiate, Node, Prefab, SafeArea } from 'cc';
import { Collection } from 'db://oops-framework/libs/collection/Collection';
import { resAutoTracker } from '../../common/loader/ResAutoTracker';
import { resLoader } from '../../common/loader/ResLoader';
import { oops } from '../../Oops';
import type { Uiid } from './LayerEnum';
import { LayerHelper } from './LayerHelper';
import type { UIParam } from './LayerUIElement';
import { LayerUIElement, UIState } from './LayerUIElement';
import type { UIConfig } from './UIConfig';

/** 界面状态快照（{@link LayerUI.snapshot} / LayerManager.list 返回值） */
export interface LayerUISnapshot {
    /** 界面唯一关键字（打开时用的 uiid） */
    key: string;
    /** 所在界面层名 */
    layer: string;
    /** 预制路径 */
    prefab: string;
    /** 资源包名 */
    bundle: string;
    /** loading：下载 / 初始化中（含模式窗口排队）；open：已打开；cached：已关闭但缓存着（destroy: false） */
    state: 'loading' | 'open' | 'cached';
    /** 界面节点在场景中的路径（没有节点时为空串） */
    nodePath: string;
}

/** 取节点在场景树中的路径（不含场景根） */
export function getNodePath(node: Node | null | undefined): string {
    if (!node) return '';
    const names: string[] = [];
    let cur: Node | null = node;
    while (cur && cur.parent) {
        names.unshift(cur.name);
        cur = cur.parent;
    }
    // 没挂到场景上（预载未显示、缓存中）的节点，路径从它自己的根开始
    if (cur && cur === node) return node.name;
    return names.join('/');
}

/** 界面层对象 */
export class LayerUI extends Node {
    /** 全局窗口打开失败事件 */
    onOpenFailure: Function = null!;
    /** 全局窗口打开成功事件 */
    onOpenSuccess: Function = null!;
    /** 显示界面节点集合 */
    protected ui_nodes = new Collection<string, UIState>();
    /** 被移除的界面缓存数据 */
    protected ui_cache = new Map<string, UIState>();
    /** 正在加载中的界面 Promise（用于并发去重，避免狂点按钮触发重复加载） */
    protected ui_loading = new Map<string, Promise<Node | null>>();
    /** 缓存界面的最大数量限制 */
    protected readonly MAX_CACHE_SIZE = 10;

    /**
     * UI基础层，允许添加多个预制件节点
     * @param name 该层名
     */
    constructor(name: string) {
        super(name);
        LayerHelper.setFullScreen(this);

        this.on(Node.EventType.CHILD_ADDED, this.onChildAdded, this);
        this.on(Node.EventType.CHILD_REMOVED, this.onChildRemoved, this);
    }

    protected onChildAdded(child: Node) {
        LayerHelper.realign(child);
    }

    protected onChildRemoved(child: Node) {
        const comp = child.getComponent(LayerUIElement);
        if (comp) {
            this.closeUi(comp.state);
        }
    }

    /**
     * 添加一个预制件节点到层容器中，该方法将返回一个唯一`uuid`来标识该操作节点
     * @param uiid       窗口唯一标识
     * @param config     界面配置数据
     * @param params     自定义参数
     * @returns 界面节点；加载途中被 remove 掉（或排队时被移除）时兑现为 null
     */
    add(uiid: Uiid, config: UIConfig, params?: UIParam): Promise<Node | null> {
        // 并发去重：同一预制正在加载中时复用同一个 Promise，避免重复加载
        const pending = this.ui_loading.get(config.prefab);
        if (pending) return pending;

        const shown = this.ui_nodes.get(config.prefab);
        if (shown) {
            // 已显示且有效：不重复加载，直接返回现有节点（新传的参数不会生效）
            if (shown.valid) {
                console.warn(`路径为【${config.prefab}】的界面已显示，返回现有节点，本次参数不生效`);
                return Promise.resolve(shown.node);
            }
            // 正在关闭（已 remove，节点要到帧末或关闭动画结束才真正移出）：
            // 会销毁的界面撤掉旧登记、按新开处理（旧节点迟到的移除通知只撤它自己的登记，见 closeUi）
            if (shown.config.destroy !== false) {
                this.ui_nodes.delete(config.prefab);
            }
            else {
                // 缓存界面复用同一个状态对象，关闭途中不能重开，等关闭完成再开
                const error = `路径为【${config.prefab}】的缓存界面正在关闭，请在关闭完成后再打开`;
                console.warn(error);
                return Promise.reject(new Error(error));
            }
        }

        const promise = this.doAdd(uiid, config, params);
        this.ui_loading.set(config.prefab, promise);
        const cleanup = () => this.ui_loading.delete(config.prefab);
        promise.then(cleanup, cleanup);
        return promise;
    }

    /** 实际执行界面加载流程 */
    private async doAdd(uiid: Uiid, config: UIConfig, params?: UIParam): Promise<Node | null> {
        try {
            // 检查缓存中是否存界面
            const state = this.initUIConfig(uiid, config, params);
            await this.load(state);
            // 加载或初始化途中被 remove 了，不算失败，也不能把已取消的节点交给调用方再显示
            if (!state.valid) return null;
            if (state.node) {
                return state.node;
            }
            throw new Error(`路径为【${config.prefab}】的预制加载失败，节点为空`);
        }
        catch (error) {
            console.error(`添加界面【${config.prefab}】时发生错误:`, error);
            throw error;
        }
    }

    /** 初始化界面配置初始值 */
    protected initUIConfig(uiid: Uiid, config: UIConfig, params?: UIParam) {
        let state = this.ui_cache.get(config.prefab);
        if (state == null) {
            if (config.bundle == null) config.bundle = resLoader.defaultBundleName;
            if (config.destroy == null) config.destroy = true;
            if (config.vacancy == null) config.vacancy = false;
            if (config.mask == null) config.mask = false;
            if (config.safeArea == null) config.safeArea = false;

            state = new UIState();
            state.uiid = uiid.toString();
            state.config = config;
        }
        state.params = params ?? {};
        state.valid = true;
        this.ui_nodes.set(config.prefab, state);
        return state;
    }

    /**
     * 加载界面资源
     * @param state        显示参数
     * @param bundle     远程资源包名，如果为空就是默认本地资源包
     */
    protected async load(state: UIState): Promise<Node | null> {
        // 首次加载：拉取预制并实例化节点
        if (state.node == null) {
            let timerId: any = null;
            // 等待提示全局只有一个开关：只收自己开的那次，别处（断线重连、慢请求）开着的不能替它关
            let waiting = false;
            try {
                timerId = setTimeout(() => {
                    waiting = true;
                    oops.gui.waitOpen();
                }, oops.config.game.loadingTimeoutGui);

                const res = await resLoader.load(state.config.bundle!, state.config.prefab, Prefab);

                // 加载期间已被移除，取消实例化
                if (!state.valid) {
                    console.log(`界面【${state.config.prefab}】在加载过程中已被移除，取消实例化`);
                    if (res) res.decRef();
                    // 没有节点就等不到 onChildRemoved，登记得在这里撤掉，否则 has() 永远为真（Dialog 层还会一直堵着）
                    if (this.ui_nodes.get(state.config.prefab) === state) this.closeUi(state);
                    return null;
                }

                if (res) {
                    state.node = instantiate(res);

                    if (state.config.safeArea) state.node.addComponent(SafeArea);

                    const comp = state.node.addComponent(LayerUIElement);
                    comp.state = state;
                    // 记在 LayerUIElement 名下、由它关窗时放掉。别记到根节点的 GameComponent 上：
                    // 它销毁时只在建过 `this.res` 子模块的情况下才放，没用过 res 的界面每开一次就多留一份
                    resAutoTracker.acquire(comp, res);
                }
                else {
                    console.warn(`路径为【${state.config.prefab}】的预制加载失败`);
                    this.failure(state);
                }
            }
            catch (error) {
                this.dropFailed(state);
                throw error;
            }
            finally {
                if (timerId !== null) clearTimeout(timerId);
                if (waiting) oops.gui.waitClose();
            }
        }

        try {
            await this.uiInit(state);
        }
        catch (error) {
            this.dropFailed(state);
            throw error;
        }
        return state.node;
    }

    /**
     * 下载或初始化抛错：节点没挂上层就等不到 onChildRemoved，登记得在这里撤掉，
     * 否则 has() 永远为真，Dialog 层一直堵着，带遮罩的登记还会让遮罩撤不掉。
     */
    private dropFailed(state: UIState) {
        if (this.ui_nodes.get(state.config.prefab) === state) this.failure(state);
    }

    /**
     * 创建界面节点
     * @param state  视图参数
     */
    protected async uiInit(state: UIState): Promise<boolean> {
        if (!state.node || !state.valid) {
            return false;
        }

        const comp = state.node.getComponent(LayerUIElement)!;
        const r = await comp.add();
        // onAdded 等待期间被关掉：不能再挂上层，也不能重新标成有效
        if (!state.valid) return false;
        if (r) {
            if (!state.params.preload) {
                state.params.preload = false;
                state.node.parent = this;
            }
            // 打开成功回调（全局），把当前预制体路径与界面节点作为参数传入，
            // 便于回调中识别「打开的是哪个界面」（如 enter_ui 任务上报）并操作节点
            this.onOpenSuccess && this.onOpenSuccess(state.config.prefab, state.node);
        }
        else {
            console.warn(`路径为【${state.config.prefab}】的自定义预处理逻辑异常.检查预制上绑定的组件中 onAdded 方法,返回true才能正确完成窗口显示流程`);
            this.failure(state);
        }
        return r;
    }

    /** 窗口关闭事件（只撤自己的登记：旧窗迟到的移除通知不能抹掉同一预制新开的窗） */
    protected closeUi(state: UIState) {
        if (this.ui_nodes.get(state.config.prefab) === state) this.ui_nodes.delete(state.config.prefab);
    }

    /** 打开窗口失败逻辑 */
    protected failure(state: UIState) {
        this.closeUi(state);
        this.onOpenFailure && this.onOpenFailure();
    }

    /**
     * 根据预制件路径删除，预制件如在队列中也会被删除，如果该预制件存在多个也会一起删除
     * @param prefabPath   预制路径
     */
    remove(prefabPath: string): void {
        const state = this.ui_nodes.get(prefabPath);
        if (state) {
            const release: boolean = state.config.destroy!;
            // 没挂在本层（还在下载、预载还没挂上）：关掉时本层收不到 CHILD_REMOVED，登记要在这里撤
            const unmounted = state.node?.parent !== this;

            // 不释放界面，缓存起来待下次使用
            if (release === false) {
                this.addToCache(state.config.prefab, state);
            }

            // 界面移出舞台（增加 node 判空保护，避免异步加载未完成时崩溃）
            if (state.node) {
                const comp = state.node.getComponent(LayerUIElement);
                comp && comp.remove(release);
            }

            // 标记为无效，防止异步加载完成后创建僵尸节点
            state.valid = false;
            if (unmounted) this.closeUi(state);
        }
    }

    /** 添加界面到缓存，实现 LRU 策略 */
    private addToCache(prefabPath: string, state: UIState) {
        // 如果缓存已满，移除最早的缓存项
        if (this.ui_cache.size >= this.MAX_CACHE_SIZE) {
            const firstKey = this.ui_cache.keys().next().value;
            if (firstKey) {
                const oldState = this.ui_cache.get(firstKey);
                if (oldState) {
                    this.ui_cache.delete(firstKey);
                    const comp = oldState.node.getComponent(LayerUIElement);
                    comp && comp.remove(true);
                }
            }
        }
        this.ui_cache.set(prefabPath, state);
    }

    /** 删除缓存的界面，当调用 remove 移除舞台时，可通过此方法删除缓存界面 */
    removeCache(prefabPath: string) {
        const state = this.ui_cache.get(prefabPath);
        if (state) {
            this.ui_cache.delete(prefabPath);
            const comp = state.node.getComponent(LayerUIElement);
            comp && comp.remove(true);
        }
    }

    /** 显示界面 */
    show(prefabPath: string) {
        const state = this.ui_nodes.get(prefabPath);
        if (state?.valid && state.node) state.node.parent = this;
    }

    /**
     * 根据预制路径获取已打开界面的节点对象
     * 预制还在下载时 {@link has} 已为真、这里给 null，只问开没开用 has，要节点就判空
     * @param prefabPath  预制路径
     */
    get(prefabPath: string): Node | null {
        return this.ui_nodes.get(prefabPath)?.node ?? null;
    }

    /**
     * 判断当前层是否包含 uuid或预制件路径对应的Node节点
     * @param prefabPath 预制件路径或者UUID
     */
    has(prefabPath: string): boolean {
        return this.ui_nodes.has(prefabPath);
    }

    /**
     * 判断当前层缓存中是否包含指定预制件路径的界面
     * @param prefabPath 预制件路径
     */
    hasCache(prefabPath: string): boolean {
        return this.ui_cache.has(prefabPath);
    }

    /**
     * 当前层所有界面的状态快照（只读，供调试 / 工具查询）
     * 读 ui_nodes（打开 / 加载中）、ui_loading（加载中）、ui_cache（缓存中）
     */
    snapshot(): LayerUISnapshot[] {
        const result: LayerUISnapshot[] = [];
        const seen = new Set<string>();
        this.ui_nodes.forEach((state, prefab) => {
            seen.add(prefab);
            const loading = this.ui_loading.has(prefab) || !state.node || !state.valid;
            result.push(this.toSnapshot(state, loading ? 'loading' : 'open'));
        });
        this.ui_cache.forEach((state, prefab) => {
            if (seen.has(prefab)) return;
            result.push(this.toSnapshot(state, 'cached'));
        });
        return result;
    }

    /** 由界面状态生成快照项 */
    protected toSnapshot(state: UIState, kind: LayerUISnapshot['state']): LayerUISnapshot {
        return {
            key: state.uiid,
            layer: this.name,
            prefab: state.config.prefab,
            bundle: state.config.bundle ?? resLoader.defaultBundleName,
            state: kind,
            nodePath: getNodePath(state.node)
        };
    }

    /**
     * 清除所有节点，队列当中的也删除
     * @param isDestroy  移除后是否释放
     */
    clear(isDestroy: boolean): void {
        // 清除所有显示的界面
        const length = this.ui_nodes.array.length - 1;
        for (let i = length; i >= 0; i--) {
            const uip = this.ui_nodes.array[i];
            this.remove(uip.config.prefab);
        }
        this.ui_nodes.clear();

        // 清除缓存中的界面
        if (isDestroy) {
            this.ui_cache.forEach((value: UIState, prefabPath: string) => {
                this.removeCache(prefabPath);
            });
        }
    }
}
