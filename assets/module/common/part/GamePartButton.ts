import type { EventTouch } from 'cc';
import { Button, EventHandler, Node, Toggle } from 'cc';
import { DEBUG, DEV } from 'cc/env';
import ButtonSimple from '../../../libs/gui/button/ButtonSimple';
import type { GameComponent } from '../GameComponent';
import { GamePartBase } from '../GamePartBase';

/** 按钮点击回调（this 绑定为宿主组件，参数为被点的 cc.Button，节点按钮时为 ButtonSimple） */
export type ButtonClickHandler = (button: Button | ButtonSimple) => void;

/** {@link GamePartButton.on} 的选项 */
export interface ButtonOnOptions {
    /** 防连点间隔（毫秒）；true 表示默认 500 毫秒；不填不防连点 */
    debounce?: number | boolean;
    /** 只响应一次，响应后自动解绑 */
    once?: boolean;
    /** 点击音效路径（用宿主组件的 audio.playEffect 播放） */
    sound?: string;
}

/** debounce: true 时的默认间隔（毫秒），与 @debounce.click 默认值一致 */
const DEFAULT_DEBOUNCE = 500;

/** 旧 bind() 的废弃警告只报一次 */
let bindDeprecatedWarned = false;

/** 取节点在场景树中的路径（日志用） */
function pathOf(node: Node): string {
    const names: string[] = [];
    let cur: Node | null = node;
    while (cur && cur.parent) {
        names.unshift(cur.name);
        cur = cur.parent;
    }
    return names.length > 0 ? names.join('/') : node.name;
}

/** 界面按钮绑定 */
export class GamePartButton extends GamePartBase {
    /** 宿主组件 */
    protected declare comp: GameComponent;

    /** 通过 on 绑定的监听（part 销毁时统一解绑） */
    private bindings: Set<() => void> | null = null;

    /**
     * 绑定按钮点击（推荐写法），支持 cc.Button 和框架节点按钮 ButtonSimple（及其子类）
     * @param target  按钮节点，或相对宿主根节点的路径（如 'top/btn_close'；'' 表示宿主根节点）
     * @param handler 点击回调，this 绑定为宿主组件
     * @param opts    防连点 / 只响应一次 / 点击音效
     * @returns 解绑函数；宿主组件销毁时也会自动解绑
     * @throws 开发版（DEBUG / DEV）找不到节点、或节点上既没有 Button 也没有 ButtonSimple 时抛错并报完整路径；发布版只警告
     * @example
     * this.button.on('btn_close', this.onClose);
     * this.button.on('panel/btn_buy', this.onBuy, { debounce: true, sound: 'audio/click' });
     * this.button.on('layout/btn_simple', this.onSimple);   // ButtonSimple 节点按钮写法相同
     */
    on(target: string | Node, handler: ButtonClickHandler, opts?: ButtonOnOptions): () => void {
        const root = this.comp.node;
        let node: Node | null;
        if (typeof target === 'string') {
            node = target === '' ? root : root.getChildByPath(target);
            if (!node) {
                return this.fail(`找不到按钮节点：${pathOf(root)}/${target}`);
            }
        }
        else {
            node = target;
        }

        // cc.Button 优先；没有时认节点按钮 ButtonSimple（getComponent 按类查找，子类也能命中）
        let eventType: string;
        if (node.getComponent(Button)) {
            eventType = Button.EventType.CLICK;
        }
        else if (node.getComponent(ButtonSimple)) {
            eventType = ButtonSimple.EventType.CLICK;
        }
        else {
            return this.fail(`节点上没有 Button / ButtonSimple 组件：${pathOf(node)}`);
        }

        const interval = opts?.debounce === true ? DEFAULT_DEBOUNCE : (typeof opts?.debounce === 'number' ? opts.debounce : 0);
        const once = !!opts?.once;
        const sound = opts?.sound;
        const comp = this.comp;
        let last = -Infinity;

        const listener = (btn: Button | ButtonSimple) => {
            if (interval > 0) {
                const now = Date.now();
                if (now - last < interval) return;
                last = now;
            }
            if (once) off();
            if (sound) comp.audio.playEffect(sound);
            handler.call(comp, btn);
        };

        const bindNode = node;
        const off = () => {
            if (!this.bindings || !this.bindings.has(off)) return;
            this.bindings.delete(off);
            if (bindNode.isValid) bindNode.off(eventType, listener);
        };

        bindNode.on(eventType, listener);
        (this.bindings ??= new Set()).add(off);
        return off;
    }

    /**
     * 批量绑定按钮点击
     * @param map  键为相对宿主根节点的路径，值为点击回调（this 绑定为宿主组件）
     * @param opts 所有按钮共用的选项
     * @returns 解绑这一批的函数
     * @example
     * this.button.onAll({
     *     btn_close: this.onClose,
     *     'panel/btn_buy': this.onBuy,
     * });
     */
    onAll(map: Record<string, ButtonClickHandler>, opts?: ButtonOnOptions): () => void {
        const offs: (() => void)[] = [];
        for (const path in map) {
            offs.push(this.on(path, map[path], opts));
        }
        return () => {
            for (const off of offs) off();
        };
    }

    /** 开发版抛错，发布版警告；返回空的解绑函数 */
    private fail(message: string): () => void {
        const msg = `[OopsFramework] button.on 绑定失败，${message}`;
        if (DEBUG || DEV) throw new Error(msg);
        console.warn(msg);
        return () => { };
    }

    /**
     * 设置按钮事件绑定（旧写法：按节点名匹配宿主组件上的同名方法）
     * @deprecated 请改用 {@link on} / {@link onAll}：显式路径绑定，找不到节点时开发版直接报错
     * @param bindRootEvent 是否绑定根节点事件，默认为 true
     */
    bind(bindRootEvent = true): void {
        if ((DEBUG || DEV) && !bindDeprecatedWarned) {
            bindDeprecatedWarned = true;
            console.warn('[OopsFramework]', `button.bind() 已废弃（${this.comp.name}），请改用 this.button.on(路径, 回调) / onAll({...})`);
        }

        if (bindRootEvent) {
            this.comp.node.on(Node.EventType.TOUCH_END, (event: EventTouch) => {
                const self: any = this.comp;
                const func = self[event.target.name];
                if (func) {
                    func.call(this.comp, event);
                }
            }, this.comp);
        }

        const regex = /<([^>]+)>/;
        const match = this.comp.name.match(regex);
        if (!match || !match[1]) {
            console.warn('[OopsFramework]', `组件名 "${this.comp.name}" 不符合 "<组件名>" 格式，跳过按钮事件绑定`);
            return;
        }
        const componentName = match[1];
        const buttons = this.comp.node.getComponentsInChildren<Button>(Button);
        buttons.forEach((b: Button) => {
            // 跳过 Toggle 节点，避免与 Toggle 编辑器中配置的 checkEvents 冲突
            if (b.node.getComponent(Toggle)) return;

            const node = b.node;
            const self: any = this.comp;
            const func = self[node.name];
            if (func) {
                // 去重：同一 target / component / handler 已经绑过（重复调用 bind 或编辑器里已配置）就跳过
                const exists = b.clickEvents.some(e =>
                    e.target === this.comp.node && e.component === componentName && e.handler === node.name);
                if (exists) return;

                const event = new EventHandler();
                event.target = this.comp.node;
                event.handler = b.node.name;
                event.component = componentName;
                b.clickEvents.push(event);
            }
        });
    }

    /** 宿主销毁：解绑所有通过 on 绑定的监听 */
    destroy(): void {
        if (this.bindings) {
            for (const off of Array.from(this.bindings)) off();
            this.bindings = null;
        }
    }
}
