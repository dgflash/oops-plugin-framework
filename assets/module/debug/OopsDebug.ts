/**
 * 运行时调试查询：给调试桥、MCP、无头测试脚本读取游戏运行状态用。
 * 只读查询，不修改游戏状态；所有返回值都是可 JSON 序列化的纯数据（findNode 除外）。
 *
 * 节点路径约定（{@link OopsDebug.findNode} / {@link OopsDebug.nodeTree}）：
 * - `<界面key>/子路径`：相对某个已打开界面的根节点，界面 key 可写注册名（如 'DemoGui'）、
 *   界面组件类名（如 'DemoMain'）、预制路径（'gui/demo/demo_main'）或预制文件名（'demo_main'）；只写 `<界面key>` 表示界面根节点
 * - `LayerUI/xxx`：以界面层根节点（Root 的 gui 节点）为起点
 * - `/Canvas/xxx` 或 `Canvas/xxx`：以场景根为起点
 * 解析顺序：以 `/` 开头按场景根 → 首段是已打开界面 → 界面层根 → 场景根。
 */
import type { Component } from 'cc';
import { assetManager, Button, director, js, Label, Node, RichText, sys, Toggle, UIOpacity, UITransform, view as ccView } from 'cc';
import { DEBUG, DEV } from 'cc/env';
import { oops, version } from '../../core/Oops';
import { gui } from '../../core/gui/Gui';
import type { LayerUISnapshot } from '../../core/gui/layer/LayerUI';
import type { UIConfig } from '../../core/gui/layer/UIConfig';
import type { LogEntry } from '../../core/common/log/Logger';
import { ecsMonitor } from '../../libs/ecs/ECSMonitorLogger';
import type { ECSMonitorData } from '../../libs/ecs/ECSMonitorLogger';
import { registry } from '../../libs/ecs/registry/ECSTypeRegistry';
import { ecsWorldManager } from '../../libs/ecs/world/ECSWorldManager';
import { view } from '../decorator/ViewDecorator';

/** 节点树（{@link OopsDebug.nodeTree} 返回值） */
export interface DebugNodeInfo {
    /** 节点名 */
    name: string;
    /** 节点路径（同 findNode 的「界面层根起点」写法；不在界面层下时为场景根起点） */
    path: string;
    /** 自身 active */
    active: boolean;
    /** 层级中是否激活（自身与所有父节点都 active） */
    activeInHierarchy: boolean;
    /** 本地坐标 [x, y, z] */
    pos: [number, number, number];
    /** UITransform 尺寸 [宽, 高]；没有 UITransform 时为 null */
    size: [number, number] | null;
    /** 挂载的组件类名 */
    components: string[];
    /** Label / RichText 的文本（有时才给） */
    text?: string;
    /** Button 是否可交互（有 Button 时才给） */
    interactable?: boolean;
    /** Toggle 是否选中（有 Toggle 时才给） */
    checked?: boolean;
    /** UIOpacity 透明度（有时才给） */
    opacity?: number;
    /** 子节点（超出深度时不给，改给 childCount） */
    children?: DebugNodeInfo[];
    /** 子节点数（超出深度、没有展开 children 时给） */
    childCount?: number;
}

/** 已注册界面的摘要 */
export interface DebugViewInfo {
    /** 界面关键字 */
    key: string;
    /** 界面组件类名（配置表注册的界面没有） */
    ctor: string | null;
    /** 界面层 */
    layer: string;
    /** 预制路径 */
    prefab: string;
    /** 资源包 */
    bundle: string | null;
    /** view：界面层界面；part：view.part 注册的非界面层预制 */
    kind: 'view' | 'part';
}

/** 按界面 key 解析出的界面状态（{@link OopsDebug.resolveUi} 返回值） */
export interface DebugUiState {
    /** 界面关键字（open / remove 用的 key） */
    key: string;
    /** 界面组件类名（配置表注册的界面没有） */
    ctor: string | null;
    /** 界面配置 */
    config: UIConfig;
    /** open：已打开；loading：加载中；cached：已关闭但缓存着；closed：没打开 */
    state: 'open' | 'loading' | 'cached' | 'closed';
    /** 已打开时的界面根节点 */
    node: Node | null;
    /** 已打开时的界面根节点路径 */
    nodePath: string;
}

/** {@link OopsDebug.snapshot} 的选项 */
export interface DebugSnapshotOptions {
    /** 返回最近几条 warn / error 日志，默认 20 */
    logs?: number;
}

/** 运行状态快照（{@link OopsDebug.snapshot} 返回值） */
export interface DebugSnapshot {
    /** 框架版本 */
    version: string;
    /** 框架是否就绪（oops.isReady） */
    ready: boolean;
    /** 开发版标记 */
    env: { DEBUG: boolean; DEV: boolean; platform: string };
    /** 当前场景名 */
    scene: string | null;
    /** 设计分辨率 */
    designSize: { width: number; height: number } | null;
    /** 各界面层里的界面（打开中 / 加载中 / 缓存中） */
    gui: LayerUISnapshot[];
    /** 已注册界面摘要 */
    views: DebugViewInfo[];
    /** ECS 概况 */
    ecs: { entities: number; byType: Record<string, number>; systems: string[] };
    /** 音频开关与音量（audio 未创建时为 null） */
    audio: { music: { switch: boolean; volume: number } | null; effect: { switch: boolean; volume: number } | null } | null;
    /** 资源概况（取不到为 null） */
    res: { bundles: string[]; assets: number; defaultBundle: string } | null;
    /** 最近的 warn / error 日志 */
    logs: LogEntry[];
    /** 性能：fps 为最近一帧换算值，drawCall 为上一帧绘制调用数（取不到为 null） */
    perf: { fps: number | null; drawCall: number | null };
}

/** 安全执行，出错给默认值（调试查询不能因为某个子系统没初始化就整体失败） */
function safe<T>(fn: () => T, fallback: T): T {
    try {
        return fn();
    }
    catch {
        return fallback;
    }
}

/** 组件类名 */
function compName(c: Component): string {
    return js.getClassName(c) || c.constructor.name || 'Component';
}

/** 预制路径最后一段 */
function baseName(path: string): string {
    const i = path.lastIndexOf('/');
    return i >= 0 ? path.slice(i + 1) : path;
}

/** 运行时调试查询 */
export class OopsDebug {
    /**
     * 运行状态快照
     * @param opt.logs 返回最近几条 warn / error 日志，默认 20
     */
    static snapshot(opt?: DebugSnapshotOptions): DebugSnapshot {
        const scene = director.getScene();
        return {
            version,
            ready: oops.isReady,
            env: { DEBUG: !!DEBUG, DEV: !!DEV, platform: safe(() => String(sys.platform), '') },
            scene: scene ? scene.name : null,
            designSize: safe(() => {
                const s = ccView.getDesignResolutionSize();
                return { width: s.width, height: s.height };
            }, null),
            gui: safe(() => oops.gui ? oops.gui.list() : [], []),
            views: OopsDebug.views(),
            ecs: OopsDebug.ecsSummary(),
            audio: OopsDebug.audio(),
            res: safe(() => {
                const bundles: string[] = [];
                assetManager.bundles.forEach((b) => { bundles.push(b.name); });
                return { bundles, assets: assetManager.assets.count, defaultBundle: oops.res ? oops.res.defaultBundleName : '' };
            }, null),
            logs: safe(() => oops.log.history(opt?.logs ?? 20, { level: 'warn' }), []),
            perf: OopsDebug.perf(),
        };
    }

    /** 已注册界面摘要（gui.register / @view / 配置表 + view.part） */
    static views(): DebugViewInfo[] {
        const result: DebugViewInfo[] = [];
        safe(() => {
            for (const info of gui.internal.list()) {
                result.push({
                    key: info.key,
                    ctor: info.ctor ? (js.getClassName(info.ctor) || info.ctor.name) : null,
                    layer: info.config.layer,
                    prefab: info.config.prefab,
                    bundle: info.config.bundle ?? null,
                    kind: 'view',
                });
            }
            for (const meta of view.list()) {
                if (meta.kind !== 'part') continue;
                result.push({ key: meta.name, ctor: meta.name, layer: '', prefab: meta.prefab, bundle: meta.bundle ?? null, kind: 'part' });
            }
        }, undefined);
        return result;
    }

    /** ECS 概况：实体总数、按实体名计数、系统类名 */
    static ecsSummary(): { entities: number; byType: Record<string, number>; systems: string[] } {
        return safe(() => {
            let entities = 0;
            const byType: Record<string, number> = {};
            ecsWorldManager.worlds.forEach((world) => {
                world.entities.forEach((e) => {
                    entities++;
                    byType[e.name] = (byType[e.name] ?? 0) + 1;
                });
            });
            const systems: string[] = [];
            registry.systems.forEach((ctors) => ctors.forEach((c) => systems.push(c.name)));
            ecsWorldManager.worlds.forEach((world) => {
                world.systems.forEach((ctors) => ctors.forEach((c) => systems.push(`${world.name}:${c.name}`)));
            });
            return { entities, byType, systems };
        }, { entities: 0, byType: {}, systems: [] });
    }

    /** ECS 监控完整数据（同 ecsMonitor.collect()） */
    static ecsMonitor(): ECSMonitorData {
        return ecsMonitor.collect();
    }

    /**
     * 列出 ECS 实体
     * @param type 实体名（注册名）；不传列出全部
     * @param limit 最多返回几个，默认 100
     */
    static entities(type?: string, limit = 100): { eid: number; name: string; world: string; comps: string[] }[] {
        const result: { eid: number; name: string; world: string; comps: string[] }[] = [];
        ecsWorldManager.worlds.forEach((world) => {
            world.entities.forEach((e) => {
                if (type && e.name !== type) return;
                if (result.length >= limit) return;
                const comps: string[] = [];
                registry.compCtors.forEach((ctor) => {
                    if (ctor && e.has(ctor.tid)) comps.push(ctor.compName);
                });
                result.push({ eid: e.eid, name: e.name, world: world.name, comps });
            });
        });
        return result;
    }

    /** 音频开关与音量 */
    static audio(): DebugSnapshot['audio'] {
        if (!oops.isReady) return null;
        return safe(() => {
            const a: any = oops.audio;
            if (!a) return null;
            const read = (part: any) => {
                if (!part || typeof part.getSwitch !== 'function' || typeof part.getVolume !== 'function') return null;
                return { switch: !!part.getSwitch(), volume: Number(part.getVolume()) };
            };
            return { music: safe(() => read(a.music), null), effect: safe(() => read(a.effect), null) };
        }, null);
    }

    /** 性能数据 */
    static perf(): DebugSnapshot['perf'] {
        const root: any = director.root;
        const dt = safe(() => director.getDeltaTime(), 0);
        return {
            fps: safe(() => (typeof root?.fps === 'number' && root.fps > 0 ? Math.round(root.fps) : (dt > 0 ? Math.round(1 / dt) : null)), null),
            drawCall: safe(() => (root?.device ? Number(root.device.numDrawCalls) : null), null),
        };
    }

    /**
     * 按 key 解析界面：可写注册 key、界面组件类名、预制路径或预制文件名
     * @returns 找不到对应注册信息时为 null
     */
    static resolveUi(key: string): DebugUiState | null {
        if (!oops.gui || key == null) return null;
        const k = String(key);
        const regs = gui.internal.list();
        const snaps = oops.gui.list();
        const toState = (reg: { key: string; config: UIConfig; ctor: Function | null }): DebugUiState => {
            const snap = snaps.find(s => s.prefab === reg.config.prefab && s.layer === reg.config.layer);
            const node = snap && snap.state === 'open' ? oops.gui.get(reg.key) : null;
            return {
                key: reg.key,
                ctor: reg.ctor ? (js.getClassName(reg.ctor) || reg.ctor.name) : null,
                config: reg.config,
                state: snap ? snap.state : 'closed',
                node,
                nodePath: node ? OopsDebug.pathOf(node) : '',
            };
        };
        // 1. 注册 key / 组件类名 / 预制路径 / 预制文件名
        const byKey = regs.find(r => r.key === k)
            ?? regs.find(r => r.ctor && (js.getClassName(r.ctor) === k || r.ctor.name === k))
            ?? regs.find(r => r.config.prefab === k)
            ?? regs.find(r => baseName(r.config.prefab) === k);
        if (byKey) return toState(byKey);
        // 2. 已打开界面根节点上挂的组件类名（配置表注册、没有组件类的界面，如 DemoMain）
        for (const reg of regs) {
            const node = safe(() => oops.gui.get(reg.key), null);
            if (node && node.components.some(c => compName(c) === k)) {
                const st = toState(reg);
                st.ctor = k;
                return st;
            }
        }
        // 配置表注册、没有组件类的界面，只有打开后才能按组件类名认出来
        return null;
    }

    /**
     * 按路径找节点（路径约定见文件头注释）
     * @param path 节点路径
     */
    static findNode(path: string): Node | null {
        if (path == null) return null;
        const p = String(path).trim();
        const scene = director.getScene();
        if (!scene) return null;
        if (p.startsWith('/')) {
            const rest = p.replace(/^\/+/, '');
            return rest ? scene.getChildByPath(rest) : scene;
        }
        if (p === '') return oops.gui?.root ?? scene;
        const slash = p.indexOf('/');
        const head = slash >= 0 ? p.slice(0, slash) : p;
        const rest = slash >= 0 ? p.slice(slash + 1) : '';
        // 1. 首段是已打开界面
        const ui = safe(() => OopsDebug.resolveUi(head), null);
        if (ui && ui.node) {
            const found = rest ? ui.node.getChildByPath(rest) : ui.node;
            if (found) return found;
        }
        // 2. 界面层根
        const guiRoot = oops.gui?.root;
        if (guiRoot && guiRoot.isValid) {
            const found = guiRoot.getChildByPath(p);
            if (found) return found;
        }
        // 3. 场景根
        return scene.getChildByPath(p);
    }

    /**
     * 节点路径：在界面层根下时从界面层根算起（如 'LayerUI/demo_gui/Layout/btnPop1'），否则从场景根算起并以 '/' 开头
     */
    static pathOf(node: Node): string {
        const guiRoot = oops.gui?.root;
        const names: string[] = [];
        let cur: Node | null = node;
        while (cur && cur.parent) {
            if (cur === guiRoot) return names.join('/');
            names.unshift(cur.name);
            cur = cur.parent;
        }
        return '/' + names.join('/');
    }

    /** 单个节点的信息（不含子节点） */
    static nodeInfo(node: Node): DebugNodeInfo {
        const ut = node.getComponent(UITransform);
        const info: DebugNodeInfo = {
            name: node.name,
            path: OopsDebug.pathOf(node),
            active: node.active,
            activeInHierarchy: node.activeInHierarchy,
            pos: [round(node.position.x), round(node.position.y), round(node.position.z)],
            size: ut ? [round(ut.width), round(ut.height)] : null,
            components: node.components.map(compName),
        };
        const label = node.getComponent(Label) ?? node.getComponent(RichText);
        if (label) info.text = label.string;
        const toggle = node.getComponent(Toggle);
        const button = toggle ?? node.getComponent(Button);
        if (button) info.interactable = button.interactable;
        if (toggle) info.checked = toggle.isChecked;
        const opacity = node.getComponent(UIOpacity);
        if (opacity) info.opacity = opacity.opacity;
        return info;
    }

    /**
     * 节点树
     * @param pathOrUiKey 节点路径或界面 key（见文件头注释）
     * @param depth       展开几层子节点，默认 3；0 只给节点自身
     * @returns 找不到节点时为 null
     */
    static nodeTree(pathOrUiKey: string, depth = 3): DebugNodeInfo | null {
        const node = OopsDebug.findNode(pathOrUiKey);
        if (!node) return null;
        return OopsDebug.buildTree(node, Math.max(0, depth));
    }

    private static buildTree(node: Node, depth: number): DebugNodeInfo {
        const info = OopsDebug.nodeInfo(node);
        if (depth > 0) info.children = node.children.map(c => OopsDebug.buildTree(c, depth - 1));
        else if (node.children.length > 0) info.childCount = node.children.length;
        return info;
    }
}

function round(v: number): number {
    return Math.round(v * 100) / 100;
}
