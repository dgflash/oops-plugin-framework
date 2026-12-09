
import { sys } from 'cc';

/** 日志类型 */
export enum LogType {
    /** 网络层日志 */
    Net = 1,
    /** 数据结构层日志 */
    Model = 2,
    /** 业务逻辑层日志 */
    Business = 4,
    /** 视图层日志 */
    View = 8,
    /** 配置日志 */
    Config = 16,
    /** 标准日志 */
    Trace = 32,
}

let names = {
    '1': '网络日志',
    '2': '数据日志',
    '4': '业务日志',
    '8': '视图日志',
    '16': '配置日志',
    '32': '标准日志'
};

/** 文字标签（写入环形缓冲时用）：LogType → tag */
const tagNames: { [type: number]: string } = {
    1: 'net',
    2: 'model',
    4: 'business',
    8: 'view',
    16: 'config',
    32: 'trace'
};

/** 日志级别（由低到高） */
export type LogLevel = 'info' | 'warn' | 'error';

const levelRank: Record<LogLevel, number> = { info: 0, warn: 1, error: 2 };

/** 结构化日志条目（{@link Logger.history} 返回值、{@link Logger.addSink} 回调参数） */
export interface LogEntry {
    /** 时间戳（毫秒） */
    t: number;
    /** 级别 */
    level: LogLevel;
    /** 标签：logNet / logModel / logBusiness / logView / logConfig / trace 对应 net / model / business / view / config / trace；info / warn / error 由调用方指定 */
    tag: string;
    /** 文本消息 */
    msg: string;
    /** 附带数据（原样引用，不做拷贝） */
    data?: any;
}

/** 日志接收器：每写入一条日志调用一次 */
export type LogSink = (entry: LogEntry) => void;

/** {@link Logger.history} 的过滤条件 */
export interface LogHistoryFilter {
    /** 最低级别：'warn' 返回 warn 与 error */
    level?: LogLevel;
    /** 只要这个标签 */
    tag?: string;
}

/** {@link Logger.disable} 的选项 */
export interface LoggerDisableOptions {
    /** 是否连同替换全局 console.log / warn / info / time / timeEnd / table 为空函数（旧版 disable() 的行为），默认 false */
    hijackConsole?: boolean;
}

/** 环形缓冲容量 */
const HISTORY_CAPACITY = 500;

export interface ILoggerConsole {
    trace(content: string, color: string): void;
}

/**
 * 日志管理
 * @help    https://gitee.com/dgflash/oops-framework/wikis/pages?sort_id=12037904&doc_id=2873565
 * @example
oops.log.trace("默认标准日志");
oops.log.logConfig("灰色配置日志");
oops.log.logNet("橙色网络日志");
oops.log.logModel("紫色数据日志");
oops.log.logBusiness("蓝色业务日志");
oops.log.logView("绿色视图日志");

// 结构化日志：写入环形缓冲（oops.log.history()），并按级别输出到控制台
oops.log.info('login', '登录成功', { uid: 1 });
oops.log.warn('net', '重连中');
oops.log.error('battle', '技能配置缺失', { skillId: 1001 });
 */
export class Logger {
    private static _instance: Logger;
    static get instance(): Logger {
        if (this._instance == null) {
            this._instance = new Logger();
            this._instance.init();
        }
        return this._instance;
    }

    private tags: number = 0;
    private lc: ILoggerConsole = null!;
    /** 已调用 disable()：不再输出 info / warn 级别到控制台（error 照常输出），缓冲与接收器不受影响 */
    private muted = false;
    /** 环形缓冲 */
    private buffer: LogEntry[] = [];
    /** 环形缓冲写入位置（buffer 满后循环覆盖） */
    private cursor = 0;
    /** 日志接收器 */
    private sinks: LogSink[] = [];
    /** 正在通过 console 输出（供外部 console 钩子判断，避免同一条日志重复记录） */
    private _printing = false;

    /** 是否正在由 Logger 自己调用 console 输出（挂 console 钩子的工具据此跳过，避免重复记录） */
    get printing(): boolean {
        return this._printing;
    }

    /** 是否原生平台（原生平台 console 不支持 %c 颜色样式，需纯文本输出） */
    private _isNative: boolean | null = null;
    private get isNative(): boolean {
        if (this._isNative === null) {
            try {
                this._isNative = !!(sys && (sys as any).isNative);
            }
            catch {
                this._isNative = false;
            }
        }
        return this._isNative;
    }

    /**
     * 禁用日志输出：Logger 不再把 info / warn 级别（含 logNet 等分类日志）打到控制台，error 照常输出；
     * 环形缓冲（{@link history}）和接收器（{@link addSink}）照常工作。
     * @param opts.hijackConsole 为 true 时连同把全局 console.log / warn / info / time / timeEnd / table 替换为空函数（旧版行为，会影响所有代码的 console 输出）
     */
    disable(opts?: LoggerDisableOptions): void {
        this.muted = true;
        if (opts?.hijackConsole) {
            const nullFunc = () => { };
            console.log = nullFunc;
            console.warn = nullFunc;
            console.info = nullFunc;
            console.time = nullFunc;
            console.timeEnd = nullFunc;
            console.table = nullFunc;
        }
    }

    /** 恢复 Logger 自身的控制台输出（不会还原被 hijackConsole 替换掉的全局 console） */
    enable(): void {
        this.muted = false;
    }

    /**
     * 结构化信息日志：写入环形缓冲并输出到控制台（disable() 后不输出）
     * @param tag  标签（模块名等，history 可按它过滤）
     * @param msg  文本消息
     * @param data 附带数据
     */
    info(tag: string, msg: string, data?: any): void {
        this.emit('info', tag, msg, data);
    }

    /**
     * 结构化警告日志：写入环形缓冲并用 console.warn 输出（disable() 后不输出）
     * @param tag  标签
     * @param msg  文本消息
     * @param data 附带数据
     */
    warn(tag: string, msg: string, data?: any): void {
        this.emit('warn', tag, msg, data);
    }

    /**
     * 结构化错误日志：写入环形缓冲并用 console.error 输出（disable() 后仍输出）
     * @param tag  标签
     * @param msg  文本消息
     * @param data 附带数据
     */
    error(tag: string, msg: string, data?: any): void {
        this.emit('error', tag, msg, data);
    }

    /**
     * 只写入环形缓冲与接收器，不输出到控制台（给控制台捕获、全局异常捕获等外部来源用）
     * @param level 级别
     * @param tag   标签
     * @param msg   文本消息
     * @param data  附带数据
     */
    record(level: LogLevel, tag: string, msg: string, data?: any): LogEntry {
        const entry: LogEntry = { t: Date.now(), level, tag, msg };
        if (data !== undefined) entry.data = data;
        if (this.buffer.length < HISTORY_CAPACITY) {
            this.buffer.push(entry);
        }
        else {
            this.buffer[this.cursor] = entry;
            this.cursor = (this.cursor + 1) % HISTORY_CAPACITY;
        }
        for (let i = 0; i < this.sinks.length; i++) {
            try {
                this.sinks[i](entry);
            }
            catch {
                // 接收器自身出错不能影响日志调用方
            }
        }
        return entry;
    }

    /**
     * 读取最近的日志（环形缓冲，容量 500，按时间从旧到新）
     * @param n      最多返回几条（取最新的 n 条），不传返回全部
     * @param filter 过滤：level 为最低级别，tag 为精确匹配
     * @example
     * oops.log.history(20, { level: 'warn' });   // 最近 20 条 warn / error
     */
    history(n?: number, filter?: LogHistoryFilter): LogEntry[] {
        const ordered = this.buffer.length < HISTORY_CAPACITY
            ? this.buffer.slice()
            : this.buffer.slice(this.cursor).concat(this.buffer.slice(0, this.cursor));
        let list = ordered;
        if (filter?.level || filter?.tag) {
            const min = filter.level ? levelRank[filter.level] ?? 0 : 0;
            list = ordered.filter(e => levelRank[e.level] >= min && (!filter.tag || e.tag === filter.tag));
        }
        if (n != null && n >= 0 && list.length > n) list = list.slice(list.length - n);
        return list;
    }

    /** 清空环形缓冲 */
    clearHistory(): void {
        this.buffer = [];
        this.cursor = 0;
    }

    /**
     * 添加日志接收器（每写入一条日志回调一次，可用于上报、界面日志面板等）
     * @returns 取消函数
     */
    addSink(fn: LogSink): () => void {
        this.sinks.push(fn);
        return () => {
            const i = this.sinks.indexOf(fn);
            if (i >= 0) this.sinks.splice(i, 1);
        };
    }

    /** 写缓冲 + 输出到控制台 */
    private emit(level: LogLevel, tag: string, msg: string, data?: any): void {
        this.record(level, tag, msg, data);
        if (this.muted && level !== 'error') return;
        const text = `${this.getDateString()}[${tag}] ${msg}`;
        const out = level === 'error' ? console.error : (level === 'warn' ? console.warn : console.log);
        this._printing = true;
        try {
            if (data === undefined) out.call(console, text);
            else out.call(console, text, this.isNative ? this.toNativeString(data) : data);
        }
        finally {
            this._printing = false;
        }
    }

    /** 分类日志（logNet 等）的文本摘要 */
    private summarize(msg: any, describe?: string): { text: string; data?: any } {
        const isText = typeof msg === 'string' || typeof msg === 'number' || typeof msg === 'boolean' || msg == null;
        const body = isText ? String(msg) : '';
        const text = describe ? (body ? `${describe} ${body}` : describe) : body;
        return isText ? { text } : { text, data: msg };
    }

    /** 设置界面日志控制台 */
    setLoggerConsole(lc: ILoggerConsole) {
        this.lc = lc;
    }

    private init(): void {
        this.tags =
            LogType.Net |
            LogType.Model |
            LogType.Business |
            LogType.View |
            LogType.Config |
            LogType.Trace;
    }

    /**
     * 设置显示的日志类型，默认值为不显示任何类型日志
     * @example
oops.log.setTags(LogType.View|LogType.Business)
     */
    setTags(tag: LogType = null!) {
        if (tag) {
            this.tags = tag;
        }
    }

    // 用于存储计时开始时间
    private timeMap: Map<string, number> = new Map<string, number>();

    /**
     * 记录开始计时
     * @param describe  标题描述
     */
    start(describe: string): void {
        this.timeMap.set(describe, Date.now());
    }

    /**
     * 打印范围内时间消耗
     * @param describe  标题描述
     * @param color     日志文本颜色
     */
    end(describe: string): void {
        const startTime = this.timeMap.get(describe);
        if (startTime) {
            const duration = Date.now() - startTime;
            this.timeMap.delete(describe);
            // 原生平台 console 不支持 %c 颜色样式，去掉颜色前缀
            if (this.isNative) {
                console.log(`[性能][${describe}]消耗[${duration}ms]`);
            }
            else {
                const colorStyle = 'color:#fff;background:#ec1b3c;padding:2px 6px;border-radius:4px;';
                console.log(`%c[性能][${describe}]消耗[${duration}ms]`, colorStyle);
            }
        }
        else {
            console.error(`未找到名为"${describe}"的计时记录`);
        }
    }

    /**
     * 打印表格
     * @param msg       日志消息
     * @param describe  标题描述
     * @example
var object:any = {uid:1000, name:"oops"};
oops.log.table(object);
     */
    table(msg: any, describe?: string) {
        if (!this.isOpen(LogType.Trace)) {
            return;
        }
        console.table(msg);
    }

    /**
     * 打印标准日志
     * @param msg       日志消息
     */
    trace(msg: any, color: string = '#ffffffff') {
        this.print(LogType.Trace, msg, color);
    }

    /**
     * 打印网络层日志
     * @param msg       日志消息
     * @param describe  标题描述
     */
    logNet(msg: any, describe?: string) {
        this.orange(LogType.Net, msg, describe);
    }

    /**
     * 打印数据层日志
     * @param msg       日志消息
     * @param describe  标题描述
     */
    logModel(msg: any, describe?: string) {
        this.violet(LogType.Model, msg, describe);
    }

    /**
     * 打印业务层日志
     * @param msg       日志消息
     * @param describe  标题描述
     */
    logBusiness(msg: any, describe?: string) {
        this.blue(LogType.Business, msg, describe);
    }

    /**
     * 打印视图日志
     * @param msg       日志消息
     * @param describe  标题描述
     */
    logView(msg: any, describe?: string) {
        this.green(LogType.View, msg, describe);
    }

    /** 打印配置日志 */
    logConfig(msg: any, describe?: string) {
        this.gray(LogType.Config, msg, describe);
    }

    // 橙色
    private orange(tag: LogType, msg: any, describe?: string) {
        this.print(tag, msg, '#ee7700', describe);
    }

    // 紫色
    private violet(tag: LogType, msg: any, describe?: string) {
        this.print(tag, msg, '#800080', describe);
    }

    // 蓝色
    private blue(tag: LogType, msg: any, describe?: string) {
        this.print(tag, msg, '#3a5fcd', describe);
    }

    // 绿色
    private green(tag: LogType, msg: any, describe?: string) {
        this.print(tag, msg, '#008000', describe);
    }

    // 灰色
    private gray(tag: LogType, msg: any, describe?: string) {
        this.print(tag, msg, '#808080', describe);
    }

    private isOpen(tag: LogType): boolean {
        return (this.tags & tag) != 0;
    }

    /**
     * 输出日志
     * @param tag       日志类型
     * @param msg       日志内容
     * @param color     日志文本颜色
     * @param describe  日志标题描述
     */
    private print(tag: LogType, msg: any, color: string, describe?: string) {
        // 无论是否打印，都写入环形缓冲（history / sink 可查）
        const sum = this.summarize(msg, describe);
        this.record('info', tagNames[tag] ?? String(tag), sum.text, sum.data);

        // 标记没有打开或已 disable()，不打印该日志
        if (!this.isOpen(tag) || this.muted) return;

        this._printing = true;
        try {
            this.printConsole(tag, msg, color, describe);
        }
        finally {
            this._printing = false;
        }
    }

    /** 分类日志的控制台输出（保持原有格式） */
    private printConsole(tag: LogType, msg: any, color: string, describe?: string) {
        const type = (names as any)[tag];
        if (this.lc == null) {
            // 使用原始console方法，避免循环调用
            const backLog = console.log;
            // 原生平台 console 不支持 %c 颜色样式，去掉颜色前缀与 color 参数，纯文本输出（保留完整日志内容）
            if (this.isNative) {
                // 原生平台只保留纯字符串格式：数组/对象统一转为字符串，不使用 %o 与数组展开
                const content = this.toNativeString(msg);
                if (describe) {
                    backLog('%s%s: %s %s', this.getDateString(), '[' + type + ']', describe, content);
                }
                else {
                    backLog('%s%s: %s', this.getDateString(), '[' + type + ']', content);
                }
            }
            else {
                color = 'color:' + color + ';';
                // 处理数组参数，展开打印
                if (Array.isArray(msg)) {
                    if (describe) {
                        backLog('%c%s%s: %s', color, this.getDateString(), '[' + type + ']', describe, ...msg);
                    }
                    else {
                        backLog('%c%s%s: ', color, this.getDateString(), '[' + type + ']', ...msg);
                    }
                }
                else {
                    if (describe) {
                        backLog('%c%s%s: %s%o', color, this.getDateString(), '[' + type + ']', describe, msg);
                    }
                    else {
                        backLog('%c%s%s: %o', color, this.getDateString(), '[' + type + ']', msg);
                    }
                }
            }
        }
        else {
            this.lc.trace(`${this.getDateString()}[${type}]${msg}`, color);
        }
    }

    /** 原生平台统一将日志内容转为纯字符串（避免 %o 与数组展开） */
    private toNativeString(msg: any): string {
        if (msg == null) return String(msg);
        if (typeof msg === 'string') return msg;
        if (Array.isArray(msg)) {
            return msg.map((m) => this.toNativeString(m)).join(' ');
        }
        try {
            return JSON.stringify(msg);
        }
        catch {
            return String(msg);
        }
    }

    private getDateString(): string {
        let d = new Date();
        let str = d.getHours().toString();
        let timeStr = '';
        timeStr += (str.length == 1 ? '0' + str : str) + ':';
        str = d.getMinutes().toString();
        timeStr += (str.length == 1 ? '0' + str : str) + ':';
        str = d.getSeconds().toString();
        timeStr += (str.length == 1 ? '0' + str : str) + ':';
        str = d.getMilliseconds().toString();
        if (str.length == 1) str = '00' + str;
        if (str.length == 2) str = '0' + str;
        timeStr += str;

        timeStr = '[' + timeStr + ']';
        return timeStr;
    }
}
