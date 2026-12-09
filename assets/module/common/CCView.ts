import type { ecs } from '../../libs/ecs/ECS';
import { registry } from '../../libs/ecs/registry/ECSTypeRegistry';
import { VM } from '../../libs/model-view/ViewModel';
import { VMBase } from '../../libs/model-view/VMBase';
import VMParent from '../../libs/model-view/VMParent';
import type { CCEntity } from './CCEntity';
import { GameComponent } from './GameComponent';

/**
 * ECS 游戏显示对象组件
 *
 * 功能介绍：
 * 1. 对象拥有 cc.Component 组件功能与 ecs.Comp 组件功能
 * 2. 对象自带全局事件监听、释放、发送全局消息功能
 * 3. 对象管理的所有节点摊平，直接通过节点名获取cc.Node对象
 * 4. 支持可选的 MVVM 功能（通过 mvvm 属性启用）
 *
 * 应用场景
 * 1. 网络游戏，优先有数据对象，然后创建视图对象，当释放视图组件时，部分场景不希望释放数据对象
 *
 * 推荐用 `@view(name, config)`（独立界面）或 `@view.part(name, prefabPath)`（挂在实体上的预制）一次完成
 * ccclass + gui.register / prefab.register + ecs.register，见 module/decorator/ViewDecorator.ts。
 * 补充：老写法 `@ccclass + @ecs.register(名, false)`（配合 gui.register 或 oops.gui.init 编号表）仍可用，同一个类不要和 @view 混用。
 *
 * @example
 * ```ts
 * // 界面：由所属模块的业务 this.ent.addUi(VC_Role_Info) 打开、removeUi 关闭
 * @view('VC_Role_Info', { layer: LayerType.UI, prefab: 'gui/role/VC_Role_Info' })
 * export class VC_Role_Info extends CCView<Role> {
 *     protected mvvm = true;   // 需要 MVVM 时启用，data 里的字段可被 VM 组件绑定
 *     protected data = { name: '', level: 0 };
 *
 *     protected onLoad() {
 *         super.onLoad();
 *         this.button.on('btn_upgrade', this.onUpgrade);   // 按钮显式绑定，逻辑交给本模块业务
 *     }
 *
 *     private onUpgrade() { this.ent.getBusiness(B_Role_Upgrade).upgrade(); }
 *
 *     reset(): void { }
 * }
 * ```
 */
export abstract class CCView<T extends CCEntity> extends GameComponent implements ecs.IComp {
    static tid = -1;
    static compName: string;

    canRecycle!: boolean;
    ent!: T;
    tid = -1;

    //#region MVVM 功能相关（仅在 mvvm = true 时使用）
    /** 是否启用 MVVM 功能（子类可覆盖为 true） */
    protected mvvm = false;

    /**
     * MVVM 绑定的标签，延迟初始化以节省内存
     * 仅在启用 MVVM 时创建
     */
    protected tag?: string;

    /**
     * 需要绑定的私有数据
     * 注意：子类应该显式初始化此属性
     */
    protected data?: object;

    /**
     * 组件加载时调用
     * 注意：如果子类需要覆盖此方法，必须调用 super.onLoad()
     */
    protected onLoad() {
        if (!this.mvvm) return;

        this.onBind();

        const data = this.data;
        if (data === undefined || data === null) {
            console.warn('[OopsFramework]', `${this.constructor.name}: mvvm = true 但 data 未定义，VM 绑定已跳过`);
            return;
        }

        this.initializeVM();
    }

    /**
     * 初始化 MVVM 功能
     * @private
     */
    private initializeVM() {
        const uuid = this.node.uuid.replace(/\./g, '');
        this.tag = `_temp<${uuid}>`;
        VM.add(this.data!, this.tag);

        const comps = this.getVMComponents();
        const len = comps.length;
        const tag = this.tag;
        for (let i = 0; i < len; i++) {
            this.replaceVMPath(comps[i], tag);
        }
    }

    /**
     * 在 onLoad 完成和 start() 之前调用，你可以在这里进行初始化数据等操作
     * 注意：仅在 mvvm = true 时调用
     * @protected
     */
    protected onBind() { }

    /**
     * 在 onDestroy() 后调用，此时仍然可以获取绑定的 data 数据
     * 注意：仅在 mvvm = true 时调用
     * @protected
     */
    protected onUnBind() { }

    /**
     * 替换 VM 组件的路径
     * @private
     */
    private replaceVMPath(comp: VMBase, tag: string) {
        if (comp.templateMode) {
            const pathArr = comp.watchPathArr;
            const len = pathArr.length;
            for (let i = 0; i < len; i++) {
                pathArr[i] = pathArr[i].replace('*', tag);
            }
        }
        else if (comp.watchPath[0] === '*') {
            comp.watchPath = comp.watchPath.replace('*', tag);
        }
    }

    /**
     * 获取当前节点下属于本 CCView 管辖的 VMBase 组件（排除嵌套启用 MVVM 的子 CCView、VMParent 管辖范围）
     * 使用深度优先遍历 + 剪枝优化性能
     * @private
     */
    private getVMComponents(): VMBase[] {
        const result: VMBase[] = [];
        const myUuid = this.uuid;

        const traverse = (node: any) => {
            // VMParent 连自己节点上的 VM 组件一起管；不剪掉的话，它没激活、onLoad 还没跑时路径就先被这里改走了
            if (node !== this.node && node.getComponent(VMParent)) return;

            const vmComps = node.getComponents(VMBase);
            const vmLen = vmComps.length;
            for (let i = 0; i < vmLen; i++) {
                result.push(vmComps[i]);
            }

            const ccViews = node.getComponents(CCView);
            const ccLen = ccViews.length;
            for (let i = 0; i < ccLen; i++) {
                const view = ccViews[i];
                if (view.uuid !== myUuid && view.mvvm) {
                    return;
                }
            }

            const children = node.children;
            const childLen = children.length;
            for (let i = 0; i < childLen; i++) {
                traverse(children[i]);
            }
        };

        traverse(this.node);
        return result;
    }
    //#endregion

    /** 从父节点移除自己 */
    remove() {
        const ent = this.ent;
        if (!ent) {
            console.error('[OopsFramework]', `组件 ${this.name} 移除失败，实体不存在`);
            return;
        }

        const tid = this.tid;
        if (tid < 0) {
            console.error('[OopsFramework]', `组件 ${this.name} 移除失败，组件未注册 (tid = ${tid})`);
            return;
        }

        const cct = registry.compCtors[tid];
        if (!cct) {
            console.error('[OopsFramework]', `组件 ${this.name} 移除失败，组件构造函数不存在 (tid = ${tid})`);
            return;
        }

        ent.removeUi(cct as unknown as OopsFramework.UICtor);
        this.ent = null!;
    }

    /**
     * 组件销毁时调用
     * 注意：如果子类需要覆盖此方法，必须调用 super.onDestroy()
     */
    protected onDestroy() {
        if (this.mvvm) {
            this.onUnBind();

            const tag = this.tag;
            if (tag) {
                VM.remove(tag);
                this.tag = undefined;
            }

            this.data = undefined;
        }

        super.onDestroy();
    }

    abstract reset(): void;
}
