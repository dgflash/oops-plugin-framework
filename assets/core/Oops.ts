import { DEBUG } from 'cc/env';
import { ECSDriver } from '../libs/ecs/ECSDriver';
import { LanguageManager } from '../libs/gui/language/Language';
import { VM } from '../libs/model-view/ViewModel';
import { Config } from '../module/config/Config';
import type { AudioManager } from './common/audio/AudioManager';
import type { MessageManager } from './common/event/MessageManager';
import type { ResLoader } from './common/loader/ResLoader';
import { Logger } from './common/log/Logger';
import { RandomManager } from './common/random/RandomManager';
import type { StorageManager } from './common/storage/StorageManager';
import type { TimerManager } from './common/timer/TimerManager';
import type { GameManager } from './game/GameManager';
import type { LayerManager } from './gui/layer/LayerManager';

/** 框架版本号 */
export var version = '3.2.0.20261209';

/** 框架是否就绪（见 oops.ready） */
let isReady = false;
/** oops.ready 的兑现函数（须先于 oops 类求值声明，类静态字段初始化时会写入） */
let readyResolve: () => void = null!;

/** 框架核心模块访问入口 */
export class oops {
    /** ----------核心模块---------- */

    /** 日志管理 */
    static log = Logger.instance;
    /** 游戏配置 */
    static config = new Config();
    /**
     * 本地存储（Root 读完 config 后创建）
     *
     * 开发版（DEBUG）下，在它创建之前访问会抛出明确错误；需要在启动早期用存储时，先 `await oops.ready`。
     * 发布版行为不变（创建前访问得到 undefined）。
     */
    static get storage(): StorageManager {
        if (DEBUG && oops._storage == null) throw notReadyError('storage');
        return oops._storage;
    }
    static set storage(value: StorageManager) {
        oops._storage = value;
    }
    private static _storage: StorageManager;
    /** 资源管理 */
    static res: ResLoader;
    /** 全局消息 */
    static message: MessageManager;
    /** 随机工具 */
    static random = RandomManager.instance;
    /** 游戏时间管理 */
    static timer: TimerManager;
    /**
     * 游戏音乐管理（Root 读完 config 后创建）
     *
     * 开发版（DEBUG）下，在它创建之前访问会抛出明确错误；需要在启动早期用音频时，先 `await oops.ready`。
     * 发布版行为不变（创建前访问得到 undefined）。
     */
    static get audio(): AudioManager {
        if (DEBUG && oops._audio == null) throw notReadyError('audio');
        return oops._audio;
    }
    static set audio(value: AudioManager) {
        oops._audio = value;
    }
    private static _audio: AudioManager;
    /** 二维界面管理 */
    static gui: LayerManager;
    /** 三维游戏世界管理 */
    static game: GameManager;

    /** ----------可选模块---------- */

    /** ECS 驱动（由 Root.update 通过 execute 驱动） */
    static ecs = new ECSDriver();
    /** 多语言模块 */
    static language: LanguageManager = new LanguageManager();
    /** MVVM */
    static mvvm = VM;

    /** ----------启动状态---------- */

    /**
     * 框架就绪：Root 读完 config、创建好 storage / audio / gui 层之后兑现。
     * - {@link isReady} 在 Root.init()、Root.run() 之前同步置为 true，所以 initGui / initEcsSystem / run 里可以直接用 storage / audio；
     * - `await oops.ready` 之后的代码是微任务，会在本轮 init()、run() 同步部分执行完之后才运行。
     *
     * 在组件 onLoad、模块顶层等可能早于 Root 启动的地方要用 storage / audio 时，先 `await oops.ready`。
     * @example
     * await oops.ready;
     * const lang = oops.storage.get('Language');
     */
    static readonly ready: Promise<void> = new Promise<void>(resolve => {
        readyResolve = resolve;
    });

    /** 框架是否已就绪（同步判断，见 {@link ready}） */
    static get isReady(): boolean {
        return isReady;
    }

    /**
     * 标记框架就绪（框架内部使用，由 Root 调用；重复调用无副作用）
     * @internal
     */
    static markReady(): void {
        if (isReady) return;
        isReady = true;
        readyResolve();
    }

    /**
     * 把 oops 挂到全局对象上，方便在浏览器控制台、调试桥、无头测试脚本里访问（开发调试用，发布版请勿调用）
     * @param name 全局变量名，默认 'oops'
     * @example
     * oops.exposeGlobal();          // globalThis.oops
     * oops.exposeGlobal('$oops');   // globalThis.$oops
     */
    static exposeGlobal(name: string = 'oops'): void {
        (globalThis as any)[name] = oops;
    }
}

/** 就绪前访问 storage / audio 的错误 */
function notReadyError(name: string): Error {
    return new Error(
        `[OopsFramework] oops.${name} 还没初始化：它在 Root 读完 config 之后才创建。` +
        `请在 Root.run() 及之后使用，或先 await oops.ready；只想判断可用就用 oops.isReady。`
    );
}

// 引入oops全局变量以方便调试
if (DEBUG) {
    //@ts-ignore
    window.oops = oops;
}
