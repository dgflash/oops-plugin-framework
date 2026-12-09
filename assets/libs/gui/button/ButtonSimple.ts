import type { EventTouch } from 'cc';
import { Component, Node, _decorator } from 'cc';

const { ccclass, property, menu } = _decorator;

/**
 * 节点按钮：不依赖 cc.Button，触摸结束（TOUCH_END）即视为一次点击
 *
 * 每次有效点击会在节点上派发 {@link ButtonSimple.EventType.CLICK}（参数为本组件）；
 * 界面里用 `this.button.on(路径, 回调)` 绑定即可，和 cc.Button 写法一样。
 * @example
 * this.button.on('layout/btn_simple', this.onSimple);
 */
@ccclass('ButtonSimple')
@menu('OopsFramework/Button/ButtonSimple （节点按钮）')
export default class ButtonSimple extends Component {
    /** 节点按钮派发的事件 */
    static readonly EventType = {
        /** 有效点击（TOUCH_END 且未被 once 拦下、组件启用时），参数为 ButtonSimple 组件 */
        CLICK: 'button-simple-click',
    } as const;

    @property({ tooltip: '是否只触发一次' })
    private once = false;

    private touched = false;

    onLoad() {
        this.node.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.node.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    }

    protected onTouchEnd(event: EventTouch) {
        if (this.once) {
            if (this.touched) {
                event.propagationStopped = true;
                return;
            }
            this.touched = true;
        }
        // 只有触摸结束算点击（TOUCH_CANCEL 只参与 once 计数，沿用原行为）；组件被禁用时不派发
        if (event.type === Node.EventType.TOUCH_END && this.enabledInHierarchy) {
            this.node.emit(ButtonSimple.EventType.CLICK, this);
        }
    }

    onDestroy() {
        this.node.targetOff(this);
    }
}
