import { _decorator } from 'cc';
import { gui } from '../../core/gui/Gui';
import type { UIConfig } from '../../core/gui/layer/UIConfig';
import { ecs } from '../../libs/ecs/ECS';
import { classname } from './ClassNameDecorator';
import { prefab } from './GamePrefabDecorator';

const { ccclass } = _decorator;

/** @view 的配置：界面配置 + 是否注册为 ECS 组件 */
export interface ViewConfig extends UIConfig {
    /**
     * 是否同时注册为 ECS 组件（等同 @ecs.register(name, false)）。
     * 不填时自动判断：继承自 CCView 的类注册，普通 GameComponent 不注册。
     */
    ecs?: boolean;
}

/** view.part 的可选项 */
export interface ViewPartOptions {
    /** 是否同时注册为 ECS 组件；不填时自动判断（继承自 CCView 的类注册） */
    ecs?: boolean;
}

/** 已注册视图的元数据（{@link view.list} 返回值） */
export interface ViewMeta {
    /** 注册名（同时是 ccclass 名、界面关键字、ECS 组件名、类注册名） */
    name: string;
    /** view：界面层界面（@view）；part：非界面层的预制（view.part） */
    kind: 'view' | 'part';
    /** 组件构造函数 */
    ctor: Function;
    /** 是否注册为 ECS 组件 */
    ecs: boolean;
    /** 界面配置（kind 为 view 时有） */
    config?: UIConfig;
    /** 预制路径 */
    prefab: string;
    /** 资源包名（不填时加载时取默认包） */
    bundle?: string;
}

/** 已注册的视图（按注册顺序） */
const views: ViewMeta[] = [];
/** 已注册的业务类：注册名 → 构造函数 */
const businesses = new Map<string, Function>();

/**
 * 是否 ECS 视图组件（CCView 子类）。
 * 不能 import CCView（CCView → GameComponent → … 会形成循环依赖），这里认 CCView 上的静态标记：
 * 未注册的 ECS 组件类 `tid === -1`；普通 GameComponent 没有 tid。
 */
function isEcsView(ctor: Function): boolean {
    return (ctor as any).tid === -1;
}

/** 依次应用 ccclass(name)，返回 ccclass 给回的类（与直接写 @ccclass 一致） */
function applyCCClass<T extends Function>(name: string, ctor: T): T {
    const result = (ccclass(name) as unknown as (target: T) => T | void)(ctor);
    return (result ?? ctor) as T;
}

/**
 * 界面视图装饰器：一行替代 `@ccclass + @gui.register + @ecs.register + @classname`
 *
 * 运行时等价于（从下往上依次应用）：
 * ```ts
 * @ccclass(name)
 * @classname(name)
 * @ecs.register(name, false)   // 仅 ecs 为真时（默认：CCView 子类为真）
 * @gui.register(name, config)
 * ```
 * 旧写法继续可用，两种写法不要在同一个类上混用（会重复注册）。
 *
 * @param name   注册名（必须与类名一致，打包压缩后靠它找类）
 * @param config 界面配置（layer / prefab / bundle / mask …），额外的 ecs 字段控制是否注册 ECS 组件
 * @example
 * ```ts
 * @view('VC_Backpack_Main', { layer: LayerType.UI, prefab: 'gui/backpack/prefab/VC_Backpack_Main' })
 * export class VC_Backpack_Main extends CCView<Backpack> { ... }
 *
 * // 打开
 * const v = await oops.gui.openView(VC_Backpack_Main);
 * ```
 */
export function view(name: string, config: ViewConfig) {
    return function <T extends Function>(ctor: T): T {
        const { ecs: ecsFlag, ...uiConfig } = config;
        const useEcs = ecsFlag ?? isEcsView(ctor);

        gui.register(name, uiConfig)(ctor as unknown as OopsFramework.GameComponentCtor);
        if (useEcs) ecs.register(name, false)(ctor as any);
        classname(name)(ctor);
        const result = applyCCClass(name, ctor);

        views.push({
            name,
            kind: 'view',
            ctor: result,
            ecs: useEcs,
            config: uiConfig,
            prefab: uiConfig.prefab,
            bundle: uiConfig.bundle
        });
        return result;
    };
}

export namespace view {
    /**
     * 非界面层预制视图装饰器（配合 ent.addPrefab 使用）：一行替代 `@ccclass + @prefab.register + @ecs.register + @classname`
     *
     * 运行时等价于（从下往上依次应用）：
     * ```ts
     * @ccclass(name)
     * @classname(name)
     * @ecs.register(name, false)   // 仅 ecs 为真时（默认：CCView 子类为真）
     * @prefab.register(prefabPath, bundle)
     * ```
     * @param name       注册名（必须与类名一致）
     * @param prefabPath 预制路径
     * @param bundle     资源包名（不填时加载时取默认包）
     * @param opt        可选项
     * @example
     * ```ts
     * @view.part('VC_Prop_Main', 'gui/backpack/prefab/VC_Prop_Main', 'bundle')
     * export class VC_Prop_Main extends CCView<Prop> { ... }
     *
     * await prop.addPrefab(VC_Prop_Main, parentNode);
     * ```
     */
    export function part(name: string, prefabPath: string, bundle?: string, opt?: ViewPartOptions) {
        return function <T extends Function>(ctor: T): T {
            const useEcs = opt?.ecs ?? isEcsView(ctor);

            prefab.register(prefabPath, bundle)(ctor as unknown as OopsFramework.GameComponentCtor);
            if (useEcs) ecs.register(name, false)(ctor as any);
            classname(name)(ctor);
            const result = applyCCClass(name, ctor);

            views.push({ name, kind: 'part', ctor: result, ecs: useEcs, prefab: prefabPath, bundle });
            return result;
        };
    }

    /** 列出用 @view / view.part 注册的所有视图（返回副本） */
    export function list(): ViewMeta[] {
        return views.map(v => ({ ...v }));
    }
}

/**
 * 业务类装饰器：等同 @classname(name)，并登记到业务注册表
 *
 * 业务类（CCBusiness 子类）挂到实体上时用注册名做属性名（ent.B_Xxx），
 * 不注册的话发布版类名被压缩，ent.B_Xxx 会取不到。
 * @param name 注册名（必须与类名一致）
 * @example
 * ```ts
 * @business('B_Account_Login')
 * export class B_Account_Login extends CCBusiness<Account> { ... }
 * ```
 */
export function business(name: string) {
    return function <T extends Function>(ctor: T): T {
        const exist = businesses.get(name);
        if (exist && exist !== ctor) {
            console.error('[OopsFramework]', `业务类注册名【${name}】重复`);
        }
        businesses.set(name, ctor);
        classname(name)(ctor);
        return ctor;
    };
}

export namespace business {
    /** 列出用 @business 注册的业务类 */
    export function list(): { name: string; ctor: Function }[] {
        const result: { name: string; ctor: Function }[] = [];
        businesses.forEach((ctor, name) => result.push({ name, ctor }));
        return result;
    }

    /** 按注册名取业务类，没有返回 null */
    export function get(name: string): Function | null {
        return businesses.get(name) ?? null;
    }
}
