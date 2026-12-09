import type { UIConfigMap } from './layer/LayerEnum';
import type { UIConfig } from './layer/UIConfig';

const configs: UIConfigMap = {};
/** 界面关键字 → 注册它的组件构造函数（只有用 gui.register / @view 注册的界面才有） */
const ctors = new Map<string, OopsFramework.GameComponentCtor>();

/** 已注册界面的元数据（{@link gui.internal.list} 返回值） */
export interface GuiRegisteredInfo {
    /** 界面唯一关键字 */
    key: string;
    /** 界面配置 */
    config: UIConfig;
    /** 注册该界面的组件构造函数（用 oops.gui.init 配置表注册的界面没有） */
    ctor: OopsFramework.GameComponentCtor | null;
}

export namespace gui {
    /** 注册界面组件 */
    export function register(key: string, config: UIConfig): (ctor: OopsFramework.GameComponentCtor) => void {
        return function (ctor: OopsFramework.GameComponentCtor): void {
            (ctor as any)[gui.internal.GUI_KEY] = key;
            internal.setConfig(key, config);
            if (!ctors.has(key)) ctors.set(key, ctor);
        };
    }

    /** 框架内部使用方法 */
    export namespace internal {
        /** 界面唯一标记变量名 */
        export const GUI_KEY = 'OOPS_GUI_KEY';

        /** 获取界面唯一关键字 */
        export function getKey(ctor: OopsFramework.UICtor): string {
            return (ctor as any)[GUI_KEY];
        }

        /**
         * 按界面关键字取注册它的组件构造函数
         * @param key 界面唯一关键字
         * @returns 构造函数；用配置表（oops.gui.init）注册、没有组件类的界面返回 null
         */
        export function ctorOf(key: string): OopsFramework.GameComponentCtor | null {
            return ctors.get(key) ?? null;
        }

        /** 列出所有已注册界面（配置表注册 + gui.register / @view 注册） */
        export function list(): GuiRegisteredInfo[] {
            const result: GuiRegisteredInfo[] = [];
            for (const key in configs) {
                result.push({ key, config: configs[key], ctor: ctors.get(key) ?? null });
            }
            return result;
        }

        /** 获取界面组件配置 */
        export function getConfig(key: string): UIConfig {
            return configs[key];
        }

        /** 设置界面组件配置 */
        export function setConfig(key: string, config: UIConfig): void {
            if (configs[key] != null) {
                console.error(`界面${key}重复注册`);
                return;
            }
            configs[key] = config;
        }

        /** 初始化界面组件配置 */
        export function initConfigs(uicm: UIConfigMap): void {
            for (const key in uicm) {
                configs[key] = uicm[key];
            }
        }
    }
}
