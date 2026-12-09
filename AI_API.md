# Oops Framework 公开 API 速查（AI 用）

> 本文件由 `npm run gen:api`（tools/gen-ai-api.mjs）从框架源码生成，**不要手改**；改了框架公开 API 后重新生成，`npm run check` 会拦不一致。

## 用途与规则

- **写代码前先查这里**：只用本文件列出的类、方法、属性和参数；这里查不到的 API 不要臆造，去读源码确认（路径见各节导入行），确实没有就自己实现或提出来。
- **导入路径一律用 `db://oops-framework/...`**（每节给出了准确的导入语句），不要用相对路径引框架文件。
- 运行时单例从 `oops` 取（`oops.gui`、`oops.res`、`oops.storage`、`oops.timer`、`oops.message`、`oops.log`、`oops.audio`、`oops.language`），不要自己 new 管理器。
- 签名直接摘自源码：参数默认值、可选参数照写；说明只取 JSDoc 第一行，示例最多保留 8 行（`// …` 表示截断）；标 **已废弃** 的不要在新代码里用。
- 只列公开成员（不含 private、`_` 开头和 `@internal`）；`protected` 成员是给子类覆写 / 调用的。

## 目录

- [框架入口 oops](#s1)
- [界面管理 oops.gui（LayerManager）](#s2)
- [界面注册 gui](#s3)
- [视图 / 业务装饰器 @view、@view.part、@business](#s4)
- [显示组件基类 GameComponent 及其模块](#s5)
- [ECS 模块实体 CCEntity](#s6)
- [ECS 视图组件 CCView](#s7)
- [业务逻辑基类 CCBusiness](#s8)
- [ECS 门面 ecs](#s9)
- [日志 oops.log（Logger）](#s10)
- [调试 OopsDebug](#s11)
- [本地存储 oops.storage（StorageManager）](#s12)
- [存储装饰器 StorageDecorator](#s13)
- [音频 oops.audio（AudioManager）](#s14)
- [多语言 oops.language（LanguageManager）](#s15)
- [定时器 oops.timer（TimerManager）](#s16)
- [资源加载 oops.res（ResLoader）](#s17)
- [全局消息 oops.message（MessageManager）](#s18)
- [预制注册 prefab](#s19)
- [类注册名 classname](#s20)

<a id="s1"></a>

## 框架入口 oops

> 所有核心模块都从 `oops` 静态成员访问；`oops.storage` / `oops.audio` 在 Root 读完 config 后才可用（早期代码先 `await oops.ready`）。

导入：

```ts
import { version, oops } from 'db://oops-framework/core/Oops';
```

#### `var version = '3.2.0.20261209'`

框架版本号

#### `class oops`

框架核心模块访问入口

- `static log = Logger.instance` — 日志管理
- `static config = new Config()` — 游戏配置
- `static get storage(): StorageManager` — 本地存储（Root 读完 config 后创建）
- `static res: ResLoader` — 资源管理
- `static message: MessageManager` — 全局消息
- `static random = RandomManager.instance` — 随机工具
- `static timer: TimerManager` — 游戏时间管理
- `static get audio(): AudioManager` — 游戏音乐管理（Root 读完 config 后创建）
- `static gui: LayerManager` — 二维界面管理
- `static game: GameManager` — 三维游戏世界管理
- `static ecs = new ECSDriver()` — ECS 驱动（由 Root.update 通过 execute 驱动）
- `static language: LanguageManager` — 多语言模块
- `static mvvm = VM` — MVVM
- `static readonly ready: Promise<void>` — 框架就绪：Root 读完 config、创建好 storage / audio / gui 层之后兑现。
- `static get isReady(): boolean` — 框架是否已就绪（同步判断，见 ready）
- `static exposeGlobal(name: string = 'oops'): void` — 把 oops 挂到全局对象上，方便在浏览器控制台、调试桥、无头测试脚本里访问（开发调试用，发布版请勿调用）

```ts
await oops.ready;
const lang = oops.storage.get('Language');

oops.exposeGlobal();          // globalThis.oops
oops.exposeGlobal('$oops');   // globalThis.$oops
```

<a id="s2"></a>

## 界面管理 oops.gui（LayerManager）

> 运行时通过 `oops.gui` 访问，不要自己 new。按组件类打开界面优先用 `oops.gui.openView(组件类, data)`。

导入：

```ts
import { LayerManager } from 'db://oops-framework/core/gui/layer/LayerManager';
import { LayerUISnapshot } from 'db://oops-framework/core/gui/layer/LayerUI';
import { LayerType } from 'db://oops-framework/core/gui/layer/LayerEnum';
import { UIConfig } from 'db://oops-framework/core/gui/layer/UIConfig';
import { UIParam } from 'db://oops-framework/core/gui/layer/LayerUIElement';
```

#### `class LayerManager`

界面层级管理器

- `root: Node` — 界面根节点
- `camera: Camera` — 界面摄像机
- `game: LayerGame` — 游戏界面特效层
- `guide: Node` — 新手引导层
- `adapter: ScreenAdapter` — 屏幕适配器
- `registerLayerCls(type: string, cls: any)` — 注册自定义界面层对象
- `init(configs: UIConfigMap): void` — 初始化所有UI的配置对象
- `setOpenFailure(callback: Function)` — 设置窗口打开失败回调
- `setOpenSuccess(callback: Function)` — 设置窗口打开成功回调
- `toast(content: string, useI18n = false)` — 渐隐飘过提示
- `waitOpen()` — 打开等待提示
- `waitClose()` — 关闭等待提示
- `open(uiid: Uiid, param?: UIParam): Promise<Node | null>` — 打开一个窗口
- `async openView<T extends Component>(ctor: ViewComponentCtor<T>, data?: ViewData<T>, opts?: Omit<UIParam, 'data'>): Promise<T | null>` — 按组件类打开界面，返回界面上的该组件（类型安全版 open，推荐写法）
- `closeView(ctor: ViewComponentCtor): void` — 按组件类关闭界面（等同 remove(ctor)）
- `getView<T extends Component>(ctor: ViewComponentCtor<T>): T | null` — 按组件类取已打开界面上的该组件
- `isViewOpen(ctor: ViewComponentCtor): boolean` — 按组件类判断界面是否已打开（节点已创建；还在加载中为 false，用 has 判断「打开或加载中」）
- `list(): LayerUISnapshot[]` — 列出所有界面层里的界面状态（打开中 / 加载中 / 缓存中），供调试与工具查询
- `show(uiid: Uiid)` — 显示指定界面（未注册时警告后返回）
- `remove(uiid: Uiid)` — 移除指定标识的窗口（未注册时警告后返回）
- `removeCache(uiid: Uiid)` — 清理指定界面的缓存（未注册时警告后返回）
- `removeByNode(node: Node)` — 通过界面节点移除
- `async replace(removeUiId: Uiid, openUiid: Uiid, param?: UIParam): Promise<Node | null>` — 场景替换
- `has(uiid: Uiid): boolean` — 是否存在指定标识的窗口（打开中或加载中；未注册返回 false）
- `hasCache(uiid: Uiid): boolean` — 界面缓存中是否存在指定标识的窗口（用于 destroy: false 的界面；未注册时警告并返回 false）
- `get(uiid: Uiid): Node | null` — 已打开窗口的节点；没开、预制还在下载、未注册都给 null（下载中 has 已为真）
- `clear(isDestroy = true)` — 清除所有窗口

```ts
oops.gui.toast("提示内容");

// 要拿组件实例时优先用 oops.gui.openView(VC_Shop_Main, data)；只要节点、或要 onRemoved 等回调时用 open
const node = await oops.gui.open(VC_Shop_Main, {
    data: { from: 'home' },
    onRemoved: (node: Node, data: any) => { },
});
// 配置对象（没写 bundle 用默认资源包）；oops.gui.init 登记过的编号也可以：oops.gui.open(UIID.Loading)
oops.gui.open({ layer: LayerType.Dialog, prefab: 'common/prefab/alert', mask: true });

// @view('VC_Shop_Main', { layer: LayerType.UI, prefab: 'gui/shop/VC_Shop_Main' })
const view = await oops.gui.openView(VC_Shop_Main, { tab: 1 });
view?.refresh();

oops.gui.closeView(VC_Shop_Main);

oops.gui.getView(VC_Shop_Main)?.refresh();

console.table(oops.gui.list());

oops.gui.remove(VC_Shop_Main);   // 按组件类关闭也可以写 oops.gui.closeView(VC_Shop_Main)

oops.gui.removeCache(VC_Shop_Main);

oops.gui.removeByNode(cc.Node);

if (!oops.gui.has(VC_Shop_Main)) await oops.gui.openView(VC_Shop_Main);

oops.gui.hasCache(VC_Shop_Main);

oops.gui.get(VC_Shop_Main)?.getChildByName('bg');

oops.gui.clear();
```

#### `interface LayerUISnapshot`

界面状态快照（LayerUI.snapshot / LayerManager.list 返回值）

- `key: string` — 界面唯一关键字（打开时用的 uiid）
- `layer: string` — 所在界面层名
- `prefab: string` — 预制路径
- `bundle: string` — 资源包名
- `state: 'loading' | 'open' | 'cached'` — loading：下载 / 初始化中（含模式窗口排队）；open：已打开；cached：已关闭但缓存着（destroy: false）
- `nodePath: string` — 界面节点在场景中的路径（没有节点时为空串）

#### `enum LayerType`

界面层类型

- `UI = 'LayerUI'` — 主界面层
- `PopUp = 'LayerPopUp'` — 弹窗层
- `Dialog = 'LayerDialog'` — 模式窗口层
- `System = 'LayerSystem'` — 系统触发模式窗口层

#### `interface UIConfig`

界面配置结构体

- `bundle?: string` — 远程包名
- `layer: LayerType | LayerCustomType` — 窗口层级
- `prefab: string` — 预制资源相对路径
- `destroy?: boolean` — 是否自动施放（默认自动释放）
- `vacancy?: boolean` — 是否触摸非窗口区域关闭（默认关闭）
- `mask?: boolean` — 是否打开窗口后显示背景遮罩（默认关闭）
- `safeArea?: boolean` — 是否启动真机安全区域显示（默认关闭）
- `siblingIndex?: number` — 界面弹出时的节点排序索引

```ts
// 推荐：配置写在界面组件上
@view('VC_Shop_Main', { layer: LayerType.UI, prefab: 'gui/shop/VC_Shop_Main' })
export class VC_Shop_Main extends GameComponent { }

await oops.gui.openView(VC_Shop_Main);
oops.gui.closeView(VC_Shop_Main);

// 补充：配置对象直接打开
// …
```

#### `interface UIParam`

界面打开参数

- `data?: any` — 自定义传递参数
- `preload?: boolean` — 是否开启预加载（默认不开启 - 开启后加载完不显示界面）
- `onAdded?: (node: Node, params: any) => void` — 节点添加到层级以后的回调
- `onBeforeRemove?: (node: Node, next: Function) => void` — 如果指定onBeforeRemoved，则next必须调用，否则节点不会被正常删除。
- `onRemoved?: (node: Node, params: any) => void` — 窗口节点 destroy 之后回调

<a id="s3"></a>

## 界面注册 gui

> 新代码优先用 `@view`（见「视图 / 业务装饰器」），它内部调用 `gui.register`。

导入：

```ts
import { GuiRegisteredInfo, gui } from 'db://oops-framework/core/gui/Gui';
```

#### `interface GuiRegisteredInfo`

已注册界面的元数据（gui.internal.list 返回值）

- `key: string` — 界面唯一关键字
- `config: UIConfig` — 界面配置
- `ctor: OopsFramework.GameComponentCtor | null` — 注册该界面的组件构造函数（用 oops.gui.init 配置表注册的界面没有）

#### `function gui.register(key: string, config: UIConfig): (ctor: OopsFramework.GameComponentCtor) => void`

注册界面组件

#### `namespace gui.internal`

框架内部使用方法

#### `const gui.internal.GUI_KEY = 'OOPS_GUI_KEY'`

界面唯一标记变量名

#### `function gui.internal.getKey(ctor: OopsFramework.UICtor): string`

获取界面唯一关键字

#### `function gui.internal.ctorOf(key: string): OopsFramework.GameComponentCtor | null`

按界面关键字取注册它的组件构造函数

#### `function gui.internal.list(): GuiRegisteredInfo[]`

列出所有已注册界面（配置表注册 + gui.register / @view 注册）

#### `function gui.internal.getConfig(key: string): UIConfig`

获取界面组件配置

#### `function gui.internal.setConfig(key: string, config: UIConfig): void`

设置界面组件配置

#### `function gui.internal.initConfigs(uicm: UIConfigMap): void`

初始化界面组件配置

<a id="s4"></a>

## 视图 / 业务装饰器 @view、@view.part、@business

> `@view` = ccclass + gui.register + 按需 ecs.register + classname；`@view.part` = ccclass + prefab.register + 按需 ecs.register + classname；`@business` = classname + 业务注册表。同一个类不要和旧写法混用。

导入：

```ts
import { ViewConfig, ViewPartOptions, ViewMeta, view, business } from 'db://oops-framework/module/decorator/ViewDecorator';
```

#### `interface ViewConfig extends UIConfig`

- `ecs?: boolean` — 是否同时注册为 ECS 组件（等同 @ecs.register(name, false)）。

#### `interface ViewPartOptions`

view.part 的可选项

- `ecs?: boolean` — 是否同时注册为 ECS 组件；不填时自动判断（继承自 CCView 的类注册）

#### `interface ViewMeta`

已注册视图的元数据（view.list 返回值）

- `name: string` — 注册名（同时是 ccclass 名、界面关键字、ECS 组件名、类注册名）
- `kind: 'view' | 'part'` — view：界面层界面（@view）；part：非界面层的预制（view.part）
- `ctor: Function` — 组件构造函数
- `ecs: boolean` — 是否注册为 ECS 组件
- `config?: UIConfig` — 界面配置（kind 为 view 时有）
- `prefab: string` — 预制路径
- `bundle?: string` — 资源包名（不填时加载时取默认包）

#### `function view(name: string, config: ViewConfig)`

界面视图装饰器：一行替代 `@ccclass + @gui.register + @ecs.register + @classname`

```ts
@view('VC_Backpack_Main', { layer: LayerType.UI, prefab: 'gui/backpack/prefab/VC_Backpack_Main' })
export class VC_Backpack_Main extends CCView<Backpack> { ... }

// 打开
const v = await oops.gui.openView(VC_Backpack_Main);
```

#### `function view.part(name: string, prefabPath: string, bundle?: string, opt?: ViewPartOptions)`

非界面层预制视图装饰器（配合 ent.addPrefab 使用）：一行替代 `@ccclass + @prefab.register + @ecs.register + @classname`

```ts
@view.part('VC_Prop_Main', 'gui/backpack/prefab/VC_Prop_Main', 'bundle')
export class VC_Prop_Main extends CCView<Prop> { ... }

await prop.addPrefab(VC_Prop_Main, parentNode);
```

#### `function view.list(): ViewMeta[]`

列出用 @view / view.part 注册的所有视图（返回副本）

#### `function business(name: string)`

业务类装饰器：等同 @classname(name)，并登记到业务注册表

```ts
@business('B_Account_Login')
export class B_Account_Login extends CCBusiness<Account> { ... }
```

#### `function business.list(): { name: string; ctor: Function }[]`

列出用 @business 注册的业务类

#### `function business.get(name: string): Function | null`

按注册名取业务类，没有返回 null

<a id="s5"></a>

## 显示组件基类 GameComponent 及其模块

> 模块通过组件实例访问：`this.button`、`this.event`、`this.res`、`this.audio`、`this.nodes`、`this.keyboard`、`this.pool`，不要自己 new。资源经 `this.res` 加载会在组件销毁时自动释放。

导入：

```ts
import { GameComponent } from 'db://oops-framework/module/common/GameComponent';
import { ButtonClickHandler, ButtonOnOptions, GamePartButton } from 'db://oops-framework/module/common/part/GamePartButton';
import { GamePartEvent } from 'db://oops-framework/module/common/part/GamePartEvent';
import { GamePartRes } from 'db://oops-framework/module/common/part/GamePartRes';
import { IAudioPlayOptions, GamePartAudio } from 'db://oops-framework/module/common/part/GamePartAudio';
import { GamePartNode } from 'db://oops-framework/module/common/part/GamePartNode';
import { KeyboardCallbacks, GamePartKeyboard } from 'db://oops-framework/module/common/part/GamePartKeyboard';
import { IAutoRelease, IEffectParams, GamePartNodePool } from 'db://oops-framework/module/common/part/GamePartNodePool';
```

#### `class GameComponent extends Component`

游戏显示对象组件模板

- `get event(): GamePartEvent` — 获取事件模块
- `get nodes(): GamePartNode` — 获取节点模块
- `get res(): GamePartRes` — 获取资源模块
- `get audio(): GamePartAudio` — 获取音频模块
- `get button(): GamePartButton` — 获取按钮模块
- `get keyboard(): GamePartKeyboard` — 获取键盘模块
- `get pool(): GamePartNodePool` — 游戏节点池模块
- `stopEvents(): void` — 当场退订本组件经 `event` 登记的全局事件。界面关掉时由界面层调（GameComponent.stopEventsIn）：
- `static stopEventsIn(node: Node): void` — `node` 和子孙上的 GameComponent 都 stopEvents：界面层 destroy 一个界面节点之前调
- `remove()` — 移除当前节点
- `protected onDestroy()` — 组件销毁时调用

#### `type ButtonClickHandler = (button: Button | ButtonSimple) => void`

按钮点击回调（this 绑定为宿主组件，参数为被点的 cc.Button，节点按钮时为 ButtonSimple）

#### `interface ButtonOnOptions`

GamePartButton.on 的选项

- `debounce?: number | boolean` — 防连点间隔（毫秒）；true 表示默认 500 毫秒；不填不防连点
- `once?: boolean` — 只响应一次，响应后自动解绑
- `sound?: string` — 点击音效路径（用宿主组件的 audio.playEffect 播放）

#### `class GamePartButton extends GamePartBase`

界面按钮绑定

- `on(target: string | Node, handler: ButtonClickHandler, opts?: ButtonOnOptions): () => void` — 绑定按钮点击（推荐写法），支持 cc.Button 和框架节点按钮 ButtonSimple（及其子类）
- `onAll(map: Record<string, ButtonClickHandler>, opts?: ButtonOnOptions): () => void` — 批量绑定按钮点击
- `bind(bindRootEvent = true): void` — **已废弃**：请改用 on / onAll：显式路径绑定，找不到节点时开发版直接报错 设置按钮事件绑定（旧写法：按节点名匹配宿主组件上的同名方法）
- `destroy(): void` — 宿主销毁：解绑所有通过 on 绑定的监听

```ts
this.button.on('btn_close', this.onClose);
this.button.on('panel/btn_buy', this.onBuy, { debounce: true, sound: 'audio/click' });
this.button.on('layout/btn_simple', this.onSimple);   // ButtonSimple 节点按钮写法相同

this.button.onAll({
    btn_close: this.onClose,
    'panel/btn_buy': this.onBuy,
});
```

#### `class GamePartEvent extends GamePartBase`

全局事件管理（含游戏前后台、画布、全屏、旋转等生命周期）

- `watch<K extends keyof OopsFramework.TypedEventMap>(event: K, listener: ListenerFuncTyped<K, OopsFramework.TypedEventMap[K]>, object: object): void` — 监听事件
- `watchOnce<K extends keyof OopsFramework.TypedEventMap>(event: K, listener: ListenerFuncTyped<K, OopsFramework.TypedEventMap[K]>, object: object): void` — 监听事件（只触发一次）
- `unwatch<K extends keyof OopsFramework.TypedEventMap>(event: K, listener?: ListenerFuncTyped<K, OopsFramework.TypedEventMap[K]>, object?: object): void` — 取消监听事件
- `emit<K extends keyof OopsFramework.TypedEventMap>(event: K, data?: OopsFramework.TypedEventMap[K]): void` — 触发事件
- `emitAsync<K extends keyof OopsFramework.TypedEventMap>(event: K, data?: OopsFramework.TypedEventMap[K]): Promise<void>` — 异步触发事件
- `on(event: string, listener: ListenerFunc, object: object): void` — 监听事件
- `once(event: string, listener: ListenerFunc, object: object): void` — 监听事件（只触发一次）
- `off(event: string, listener?: ListenerFunc, object?: object): void` — 取消监听事件
- `dispatchEvent(event: string, ...args: any[]): void` — 分发事件
- `dispatchEventAsync(event: string, ...args: any[]): Promise<void>` — 异步分发事件
- `setEvent(...args: string[]): void` — 批量设置全局事件（按组件上的方法名绑定）
- `setGameShow(callback: () => void): void` — 设置游戏显示回调
- `setGameHide(callback: () => void): void` — 设置游戏隐藏回调
- `setGameResize(callback: () => void): void` — 设置游戏尺寸变化回调
- `setGameFullScreen(callback: () => void): void` — 设置游戏全屏回调
- `setGameOrientation(callback: () => void): void` — 设置游戏方向变化回调
- `clear(): void` — 退订本模块登记过的全部监听，模块留着、之后还能再用（销毁见 destroy）
- `destroy(): void` — 销毁事件模块

```ts
this.event.setEvent('onGlobal');
onGlobal(event: string, args: any) { console.log(args); }
```

#### `class GamePartRes extends GamePartBase`

资源加载与引用计数管理

- `get<T extends Asset>(path: string, type?: __private.__types_globals__Constructor<T> | null, bundleName?: string): T | null` — 获取资源
- `async load<T extends Asset>(bundleName: string, paths: Paths | AssetType<T>, type?: AssetType<T>): Promise<T>` — 加载资源
- `loadAny(bundleName: string | string[], paths: string[] | ProgressCallback, onProgress?: ProgressCallback | CompleteCallback, onComplete?: CompleteCallback): void` — 加载任意资源
- `loadDir<T extends Asset>(bundleName: string, dir?: string | AssetType<T> | ProgressCallback | CompleteCallback, type?: AssetType<T> | ProgressCallback | CompleteCallback, onProgress?: ProgressCallback | CompleteCallback, onComplete?: CompleteCallback): void` — 加载目录资源
- `releaseRes(path: string, bundleName: string = resLoader.defaultBundleName): void` — 释放资源
- `destroy(): void` — 销毁资源模块
- `async loadRemote<T extends Asset>(url: string, options?: IRemoteOptions): Promise<T>` — 加载远程资源
- `releaseRemote(url: string): void` — 释放远程资源
- `async setSprite(target: Sprite, path: string, bundle: string = resLoader.defaultBundleName): Promise<boolean>` — 设置精灵图片

#### `interface IAudioPlayOptions extends IAudioParams`

音频播放选项

- `bundle?: string` — 资源包名
- `isRemote?: boolean` — 是否为远程资源

#### `class GamePartAudio extends GamePartBase`

音频播放

- `async playMusic(url: string, options?: IAudioPlayOptions): Promise<void>` — 播放背景音乐
- `async playEffect(url: string, options?: IAudioPlayOptions): Promise<AudioEffect | null>` — 播放音效
- `destroy(): void` — 组件销毁时停止音乐并清理

#### `class GamePartNode extends GamePartBase`

预制节点与节点树管理

- `get nodes(): Map<string, Node>` — 获取节点集合
- `get(name: string): Node | undefined` — 获取节点
- `nodeTreeInfoLite(options?: { filterNodes?: string[]; filterSubtreeNodes?: string[] }): void` — 获取节点树信息
- `async createPrefabNode(path: string, bundleName: string = resLoader.defaultBundleName): Promise<Node | null>` — 创建预制体节点
- `moveTo(node: Node, target: Vec3 | Node, speed: number, options?: { hasYAxis?: boolean; offset?: number; offsetVector?: Vec3; onStart?: () => void; onComplete?: () => void; onChange?: () => void; }): MoveTo | null` — 移动节点到指定目标位置
- `destroy(): void` — 销毁节点模块

```ts
this.nodes.nodeTreeInfoLite({ filterNodes: ['LoadingTxt', 'Border'], filterSubtreeNodes: ['ProgressBar'] });
```

#### `interface KeyboardCallbacks`

键盘事件回调

- `onKeyDown?: (event: EventKeyboard) => void`
- `onKeyUp?: (event: EventKeyboard) => void`
- `onKeyPressing?: (event: EventKeyboard) => void`

#### `class GamePartKeyboard extends GamePartBase`

键盘输入

- `setKeyboard(on: boolean, callbacks?: KeyboardCallbacks): void` — 键盘事件开关
- `destroy(): void` — 销毁键盘模块

#### `interface IAutoRelease`

自动释放接口

- `onPlayComplete(callback: () => void): void` — 设置自动释放回调
- `play(): void` — 播放动画
- `setSpeed(speed: number): void` — 设置动画播放速度

#### `interface IEffectParams`

特效参数

- `pos?: Vec3` — 初始空间坐标
- `worldPos?: Vec3` — 初始世界坐标
- `isPlayFinishedRelease?: boolean` — 是否播放完成后删除
- `bundle?: string` — 资源包名

#### `class GamePartNodePool extends GamePartBase`

游戏节点池模块

- `get speed(): number` — 获取全局动画播放速度
- `getCount(path: string, bundle?: string): number` — 获取指定资源池中对象数量
- `async preload(count: number, path: string, params?: IEffectParams): Promise<void>` — 池中预加载显示对象
- `show(path: string, parent?: Node, params?: IEffectParams): Node` — 显示预制对象（需确保资源已加载）
- `put(node: Node)` — 回收对象
- `clear(path?: string, bundle?: string)` — 清除对象池数据（只清除本模块管理的）
- `release(path?: string, bundle?: string)` — 释放对象池中显示对象的资源内存（只释放本模块管理的）
- `destroy(): void` — 销毁特效模块

<a id="s6"></a>

## ECS 模块实体 CCEntity

导入：

```ts
import { CCEntity } from 'db://oops-framework/module/common/CCEntity';
```

#### `abstract class CCEntity extends ecs.Entity`

ECS 游戏模块实体

- `addChildSingletons<T extends CCEntity>(...clss: OopsFramework.EntityCtor<T>[]): void` — 批量添加单例子实体
- `addChildSingleton<T extends CCEntity>(cls: OopsFramework.EntityCtor<T>): T` — 添加单例子实体
- `getChildSingleton<T extends CCEntity>(cls: OopsFramework.EntityCtor<T>): T` — 获取单例子实体
- `removeChildSingleton<T extends CCEntity>(cls: OopsFramework.EntityCtor<T>): void` — 移除单例子实体
- `async addPrefab<T extends GameComponent>(ctor: OopsFramework.ViewCtor<T>, parent: OopsFramework.View, path?: string, bundleName?: string): Promise<Node | null>` — 通过资源内存中获取预制上的组件添加到ECS实体中
- `removePrefab(node: OopsFramework.View): void` — 移除预制体组件及其节点
- `async addUi<T extends GameComponent>(ctor: OopsFramework.UICtor<T>, params?: UIParam): Promise<Node | null>` — 添加视图层组件
- `removeUi(ctor: OopsFramework.UICtor)` — 移除视图层组件
- `addBusinesss(...clss: OopsFramework.BusinessCtor[])` — 批量添加业务逻辑组件
- `addBusiness<T extends CCBusiness<CCEntity>>(cls: OopsFramework.BusinessCtor<T>): T` — 添加业务逻辑组件
- `getBusiness<T extends CCBusiness<CCEntity>>(cls: OopsFramework.BusinessCtor<T>): T` — 获取业务逻辑组件
- `removeBusiness<T extends CCBusiness<CCEntity>>(cls: OopsFramework.BusinessCtor<T>): void` — 移除业务逻辑组件
- `destroy(): void`

<a id="s7"></a>

## ECS 视图组件 CCView

> 继承 GameComponent，同时是 ecs 组件；用 `@view` / `@view.part` 注册。

导入：

```ts
import { CCView } from 'db://oops-framework/module/common/CCView';
```

#### `abstract class CCView<T extends CCEntity> extends GameComponent implements ecs.IComp`

ECS 游戏显示对象组件

- `static tid = -1`
- `static compName: string`
- `canRecycle: boolean`
- `ent: T`
- `tid = -1`
- `protected mvvm = false` — 是否启用 MVVM 功能（子类可覆盖为 true）
- `protected tag?: string` — MVVM 绑定的标签，延迟初始化以节省内存
- `protected data?: object` — 需要绑定的私有数据
- `protected onLoad()` — 组件加载时调用
- `protected onBind()` — 在 onLoad 完成和 start() 之前调用，你可以在这里进行初始化数据等操作
- `protected onUnBind()` — 在 onDestroy() 后调用，此时仍然可以获取绑定的 data 数据
- `remove()` — 从父节点移除自己
- `protected onDestroy()` — 组件销毁时调用
- `abstract reset(): void`

```ts
// 界面：由所属模块的业务 this.ent.addUi(VC_Role_Info) 打开、removeUi 关闭
@view('VC_Role_Info', { layer: LayerType.UI, prefab: 'gui/role/VC_Role_Info' })
export class VC_Role_Info extends CCView<Role> {
    protected mvvm = true;   // 需要 MVVM 时启用，data 里的字段可被 VM 组件绑定
    protected data = { name: '', level: 0 };

    protected onLoad() {
        super.onLoad();
// …
```

<a id="s8"></a>

## 业务逻辑基类 CCBusiness

> 业务类必须有注册名：`@business('类名')`（或 `@classname`），由 `CCEntity.addBusiness` 创建。

导入：

```ts
import { CCBusiness } from 'db://oops-framework/module/common/CCBusiness';
```

#### `class CCBusiness<T extends CCEntity>`

业务逻辑

- `get ent(): T` — 所属实体引用
- `get event(): GamePartEvent` — 获取事件模块
- `protected init()` — 业务逻辑初始化（由 CCEntity.addBusiness 自动调用）
- `destroy()`

<a id="s9"></a>

## ECS 门面 ecs

> 业务代码统一写 `ecs.Entity` / `ecs.Comp` / `ecs.ComblockSystem` / `@ecs.register`，不要直接 import ECSEntity 等内部类（下面列出它们只为说明成员）。

导入：

```ts
import { ecs } from 'db://oops-framework/libs/ecs/ECS';
import { ECSEntity } from 'db://oops-framework/libs/ecs/entity/ECSEntity';
import { ECSComp } from 'db://oops-framework/libs/ecs/component/ECSComp';
import { ECSComblockSystem } from 'db://oops-framework/libs/ecs/system/ECSComblockSystem';
```

#### `namespace ecs`

Entity-Component-System（实体-组件-系统）框架

#### `type ecs.Entity = ECSEntity`

实体 - 一个概念上的定义，指的是游戏世界中的一个独特物体，是一系列组件的集合

#### `type ecs.Comp = ECSComp`

组件 - 一堆数据的集合，即不存在任何的行为，只用来存储状态

#### `type ecs.RootSystem = ECSRootSystem`

根系统 - 驱动游戏中所有系统工作

#### `type ecs.ComblockSystem = ECSComblockSystem`

处理游戏逻辑系统对象 - 继承此对象实现自定义业务逻辑

#### `const ecs.Entity = ECSEntity`

实体 - 一个概念上的定义，指的是游戏世界中的一个独特物体，是一系列组件的集合

#### `const ecs.Comp = ECSComp`

组件 - 一堆数据的集合，即不存在任何的行为，只用来存储状态

#### `const ecs.RootSystem = ECSRootSystem`

根系统 - 驱动游戏中所有系统工作

#### `const ecs.ComblockSystem = ECSComblockSystem`

处理游戏逻辑系统对象 - 继承此对象实现自定义业务逻辑

#### `type ecs.IComp = _IComp`

组件接口 - 一堆数据的集合，挂载在实体上

```ts
export class RoleUpgradeSystem extends ecs.ComblockSystem implements ecs.IEntityEnterSystem {
    filter(): ecs.IMatcher {
        return ecs.allOf(RoleUpgradeComp, RoleModelLevelComp);
    }

    entityEnter(e: Role): void {
        e.remove(RoleUpgradeComp);
    }
// …
```

#### `type ecs.IMatcher = _IMatcher`

实体匹配器接口

#### `type ecs.IEntityEnterSystem<E extends Entity = Entity> = _IEntityEnterSystem<E>`

监听组件首次添加到实体上时，在 ComblockSystem 上实现这个接口

#### `type ecs.IEntityRemoveSystem<E extends Entity = Entity> = _IEntityRemoveSystem<E>`

监听组件从实体上移除时，在 ComblockSystem 上实现这个接口

#### `type ecs.ISystemFirstUpdate<E extends Entity = Entity> = _ISystemFirstUpdate<E>`

监听系统第一次执行 update 处理实体时，在 ComblockSystem 上实现这个接口

#### `type ecs.ISystemUpdate<E extends Entity = Entity> = _ISystemUpdate<E>`

监听系统执行 update 处理实体时，在 ComblockSystem 上实现这个接口

#### `const ecs.entityRef = entityRefDecorator(): PropertyDecorator`

属性装饰器：标记组件属性为实体引用（目标实体销毁时自动置 null）。

```ts
`@ecs.entityRef() target: ecs.Entity | null`
```

#### `const ecs.register = register<T extends ECSEntity | IComp | ECSComblockSystem>(name: string, canNewOrWorld?: boolean | ECSWorld | string, world?: ECSWorld | string)`

类装饰器工厂：注册组件 / 实体 / 系统（`@ecs.register('Name')`）

#### `function ecs.getEntity<T extends Entity>(ctor: EntityCtor<T>, world?: ECSWorld | string): T`

创建一个新的实体对象或从缓存中获取一个实体对象（使用动态池）

#### `function ecs.query<E extends Entity = Entity>(matcher: IMatcher, world?: ECSWorld | string): E[]`

动态查询实体

#### `function ecs.allOf(...args: CompType<IComp>[]): IMatcher`

必须同时拥有指定组件（相同组合全局复用同一 Matcher）

#### `function ecs.anyOf(...args: CompType<IComp>[]): IMatcher`

拥有任意一个指定组件（相同组合全局复用同一 Matcher）

#### `function ecs.onlyOf(...args: CompType<IComp>[]): IMatcher`

只拥有指定组件（相同组合全局复用同一 Matcher）

#### `function ecs.excludeOf(...args: CompType<IComp>[]): IMatcher`

不包含指定组件（相同组合全局复用同一 Matcher）

#### `function ecs.getSingleton<T extends IComp>(ctor: CompCtor<T>, world?: ECSWorld | string): T`

获取单例组件（取不到则自动创建其宿主实体并挂载）

#### `function ecs.addSingleton(obj: IComp, world?: ECSWorld | string): void`

注册外部已构造的单例组件

#### `const ecs.world = ecsWorldManager`

多世界管理集合（多世界隔离 / 动态房间 / 多场景）：

- `ecs.world.get(name?)`                 获取或创建世界（不传名返回默认世界）
- `ecs.world.default()`                  获取默认世界
- `ecs.world.current`                  获取当前世界
- `ecs.world.use(w)`                     切换当前世界，返回切换前的世界
- `ecs.world.inWorld(w, fn)`             在指定世界中执行 fn，结束后自动还原当前世界
- `ecs.world.all()`                      列出所有世界实例（含默认世界）
- `ecs.world.remove(name)`               销毁根系统并移除具名世界（不可移除默认世界）
- `ecs.world.createSystems(w, ...ctors)` 为指定世界创建唯一 RootSystem 并装配系统
- `ecs.world.defer(fn)`                    延迟结构变更，帧末由 RootSystem.execute 统一应用
- `ecs.world.flushCommands()`              立即 flush 当前世界命令缓冲

#### `const ecs.pool = ecsPoolCoordinator`

对象池管理（实体 / 组件动态池 + Mask 位掩码池）：

- `ecs.pool.getPool(name, factory)`   获取或创建指定类型池（框架内部常用）
- `ecs.pool.clearAll()`               清空所有实体 / 组件动态池
- `ecs.pool.clearPools()`             清空 Mask 池 + 所有动态池（不触碰存活数据）
- `ecs.pool.getAllMetrics()`          获取各池统计信息

#### `const ecs.system = ecsSystemScheduler`

系统调度装饰器集合（声明式执行顺序，拓扑排序 + 环检测）：

- `@ecs.system.executeBefore(类|类名)` 声明本系统须在指定系统之前执行
- `@ecs.system.executeAfter(类|类名)`  声明本系统须在指定系统之后执行（可用 'set:名' 依赖集合）
- `@ecs.system.inSet(名)`              把本系统加入集合（虚拟分组），供其他系统用 'set:名' 批量依赖

#### `const ecs.storage = ecsStorage`

存储策略集合（默认 AoS 对象池，可选 SoA 列存储）：

- `@ecs.storage.enableSoA` 类装饰器：为组件启用 SoA 列存储（opt-in）
- `@ecs.storage.float64/float32/int32/uint32/int16/uint16/int8/uint8` 字段装饰器：指定列的 TypedArray 类型
- `ecs.storage.getSoAStorage(ctor)` 获取某 SoA 组件的列存储（用于热点系统批处理）

#### `const ecs.network = ecsNetwork`

网络同步集合（@sync 字段标记 / 编解码 / 世界级增量同步）：

- `@ecs.network.sync(类型)`              字段装饰器：标记组件字段参与网络同步
- `ecs.network.SyncType` / `ecs.network.SyncOp`  同步字段类型与操作类型枚举
- `ecs.network.net`                      网络同步门面（encodeWorld / applyToWorld / track / clearDirty）
- `ecs.network.SyncCodec`                底层同步编解码器
- `ecs.network.ByteWriter` / `ByteReader`  二进制读写缓冲
- `ecs.network.ensureSyncTracker(inst)`  为组件实例初始化变更追踪器
- `ecs.network.getSyncTracker(inst)`     获取组件实例的变更追踪器

#### `const ecs.serialize = ecsSerialize`

序列化集合（全量 JSON + 增量快照/差分）：

- `@ecs.serialize.serialize()`         字段装饰器：标记组件需要持久化的字段
- `ecs.serialize.serializeWorld(pretty?)`  序列化当前世界为 JSON
- `ecs.serialize.deserializeWorld(json)`   从 JSON 反序列化到当前世界
- `ecs.serialize.snapshot()`               对当前世界拍快照（增量基线）
- `ecs.serialize.computeDelta(base)`       计算相对 base 快照的增量
- `ecs.serialize.applyDelta(delta)`        将增量应用到当前世界

#### `class ECSEntity`

ECS 实体 —— 组件的容器，运行期数据挂在 ECSWorld 上。

- `add(组件类)`：框架从对象池 new（AoS）或分配 SoA Proxy；适用于数据组件。
- `add(组件实例)`：外部已创建实例（如 cc.Component），设 canRecycle=false，不走池。

- `eid = -1` — 实体唯一编号（世代式数字句柄，由 ECSWorld.getEntity 分配）。
- `name = ''` — 实体注册名（@ecs.register 时指定的 name，与对象池 key 一致）
- `isValid = true` — 是否仍存活；destroy() 时置 false
- `world: ECSWorld` — 实体所属世界（ECSWorld.getEntity 取出/创建时赋值）。
- `getMask(): ECSMask` — 获取组件位掩码（查询匹配器、分组内部使用）
- `get parent(): ECSEntity | null`
- `getChild<T extends ECSEntity>(eid: number): T | undefined` — 按 eid 获取直接子实体
- `addChild(entity: ECSEntity): number` — 添加子实体（带循环引用检测）
- `removeChild(entity: ECSEntity, isDestroy = true): void` — 移除子实体
- `add<T extends ecs.IComp>(obj: T): ECSEntity` — 挂载组件（双重重载）。
- `add<T extends ecs.IComp>(ctor: CompType<T>, isReAdd?: boolean): T`
- `addComponents<T extends ecs.IComp>(...ctors: CompType<T>[]): this` — 批量 add(组件类)
- `get<T extends ecs.IComp>(ctor: CompCtor<T>): T | undefined` — 按组件类获取当前挂载的实例（O(1) 数组下标访问）
- `has(ctor: CompType<ecs.IComp>): boolean` — 实体是否挂载了指定组件（支持组件类或 tid 数值）
- `remove(ctor: CompType<ecs.IComp>, isRecycle = true): void` — 从实体移除指定组件。
- `clearComponentCache(ctor: CompType<ecs.IComp>): void` — 清理指定 tid 的软移除缓存：reset、SoA 释放或回池，与 remove(isRecycle=true) 回收路径一致。
- `clearAllComponentCache(): void` — 清理本实体全部软移除缓存（destroy 前调用，此时 eid 仍有效以便 SoA release）
- `forEachComponent(cb: (comp: ecs.IComp, tid: number) => void): void` — 遍历实体当前挂载的所有组件实例（不含软移除缓存）
- `getCachedComponentCount(): number` — 软移除缓存中的组件数量
- `getCachedComponents(): Map<number, ecs.IComp>` — 软移除缓存快照（tid -> 组件），供 ECSMonitorLogger 等监控使用
- `destroy(): void` — 销毁实体：断开父子关系 → 移除全部挂载组件 → 清理软移除缓存 → 回收到对象池并释放 eid。

#### `abstract class ECSComp implements ecs.IComp`

组件抽象类

- `static tid = -1` — 组件的类型编号，-1表示未给该组件分配编号
- `static compName: string` — 组件名
- `canRecycle = true` — 是否可回收组件对象，默认情况下都是可回收的
- `ent: ECSEntity` — 拥有该组件的实体
- `tid = -1` — 组件的类型编号
- `markDirty(epoch?: number): void` — 标记该组件在某一帧发生了变化（变更检测用）。
- `get lastWriteEpoch(): number` — 最近一次写入的帧 epoch
- `isChangedSince(sinceEpoch: number): boolean` — 自上一次某 epoch 起是否发生过变化。
- `abstract reset(): void` — 组件被回收时会调用这个接口。可以在这里重置数据，或者解除引用

#### `abstract class ECSComblockSystem<E extends ECSEntity = ECSEntity>`

继承此类实现具体业务逻辑的系统

- `static s = true` — 注册标记：@ecs.register 据此识别为系统类而非实体/组件
- `protected group: ECSGroup<E>` — 当前系统关注的实体分组
- `protected dt = 0` — 本帧增量时间（秒），在 execute 流程中赋值
- `protected interval = 0` — 执行间隔（秒）。0 表示每帧执行；>0 时按固定间隔执行（构造后赋值，如 `this.interval = 0.5`）。
- `bindWorld(world: ECSWorld): void` — 将系统绑定到指定世界并创建分组（由 RootSystem.init 调用，幂等）。
- `protected isPassiveSystem(): boolean` — 是否为被动系统：返回 true 时不参与每帧 update / firstUpdate，
- `protected cleanup(): void` — 清理系统资源
- `init(): void` — 系统实始化
- `onDestroy(): void` — 系统释放事件
- `hasEntity(): boolean` — 是否存在实体
- `tick(dt: number): void` — 根系统每帧调用入口：先做间隔门控，再分发到当前 execute 变体。
- `abstract filter(): ecs.IMatcher` — 实体过滤规则

<a id="s10"></a>

## 日志 oops.log（Logger）

> 运行时通过 `oops.log` 访问。

导入：

```ts
import { LogType, LogLevel, LogEntry, LogSink, LogHistoryFilter, LoggerDisableOptions, ILoggerConsole, Logger } from 'db://oops-framework/core/common/log/Logger';
```

#### `enum LogType`

日志类型

- `Net = 1` — 网络层日志
- `Model = 2` — 数据结构层日志
- `Business = 4` — 业务逻辑层日志
- `View = 8` — 视图层日志
- `Config = 16` — 配置日志
- `Trace = 32` — 标准日志

#### `type LogLevel = 'info' | 'warn' | 'error'`

日志级别（由低到高）

#### `interface LogEntry`

结构化日志条目（Logger.history 返回值、Logger.addSink 回调参数）

- `t: number` — 时间戳（毫秒）
- `level: LogLevel` — 级别
- `tag: string` — 标签：logNet / logModel / logBusiness / logView / logConfig / trace 对应 net / model / business / view / config / trace；info / warn / error 由调用方指定
- `msg: string` — 文本消息
- `data?: any` — 附带数据（原样引用，不做拷贝）

#### `type LogSink = (entry: LogEntry) => void`

日志接收器：每写入一条日志调用一次

#### `interface LogHistoryFilter`

Logger.history 的过滤条件

- `level?: LogLevel` — 最低级别：'warn' 返回 warn 与 error
- `tag?: string` — 只要这个标签

#### `interface LoggerDisableOptions`

Logger.disable 的选项

- `hijackConsole?: boolean` — 是否连同替换全局 console.log / warn / info / time / timeEnd / table 为空函数（旧版 disable() 的行为），默认 false

#### `interface ILoggerConsole`

- `trace(content: string, color: string): void`

#### `class Logger`

日志管理

- `static get instance(): Logger`
- `get printing(): boolean` — 是否正在由 Logger 自己调用 console 输出（挂 console 钩子的工具据此跳过，避免重复记录）
- `disable(opts?: LoggerDisableOptions): void` — 禁用日志输出：Logger 不再把 info / warn 级别（含 logNet 等分类日志）打到控制台，error 照常输出；
- `enable(): void` — 恢复 Logger 自身的控制台输出（不会还原被 hijackConsole 替换掉的全局 console）
- `info(tag: string, msg: string, data?: any): void` — 结构化信息日志：写入环形缓冲并输出到控制台（disable() 后不输出）
- `warn(tag: string, msg: string, data?: any): void` — 结构化警告日志：写入环形缓冲并用 console.warn 输出（disable() 后不输出）
- `error(tag: string, msg: string, data?: any): void` — 结构化错误日志：写入环形缓冲并用 console.error 输出（disable() 后仍输出）
- `record(level: LogLevel, tag: string, msg: string, data?: any): LogEntry` — 只写入环形缓冲与接收器，不输出到控制台（给控制台捕获、全局异常捕获等外部来源用）
- `history(n?: number, filter?: LogHistoryFilter): LogEntry[]` — 读取最近的日志（环形缓冲，容量 500，按时间从旧到新）
- `clearHistory(): void` — 清空环形缓冲
- `addSink(fn: LogSink): () => void` — 添加日志接收器（每写入一条日志回调一次，可用于上报、界面日志面板等）
- `setLoggerConsole(lc: ILoggerConsole)` — 设置界面日志控制台
- `setTags(tag: LogType = null!)` — 设置显示的日志类型，默认值为不显示任何类型日志
- `start(describe: string): void` — 记录开始计时
- `end(describe: string): void` — 打印范围内时间消耗
- `table(msg: any, describe?: string)` — 打印表格
- `trace(msg: any, color: string = '#ffffffff')` — 打印标准日志
- `logNet(msg: any, describe?: string)` — 打印网络层日志
- `logModel(msg: any, describe?: string)` — 打印数据层日志
- `logBusiness(msg: any, describe?: string)` — 打印业务层日志
- `logView(msg: any, describe?: string)` — 打印视图日志
- `logConfig(msg: any, describe?: string)` — 打印配置日志

```ts
oops.log.trace("默认标准日志");
oops.log.logConfig("灰色配置日志");
oops.log.logNet("橙色网络日志");
oops.log.logModel("紫色数据日志");
oops.log.logBusiness("蓝色业务日志");
oops.log.logView("绿色视图日志");

// 结构化日志：写入环形缓冲（oops.log.history()），并按级别输出到控制台
// …

oops.log.history(20, { level: 'warn' });   // 最近 20 条 warn / error

oops.log.setTags(LogType.View|LogType.Business)

var object:any = {uid:1000, name:"oops"};
oops.log.table(object);
```

<a id="s11"></a>

## 调试 OopsDebug

导入：

```ts
import { DebugNodeInfo, DebugViewInfo, DebugUiState, DebugSnapshotOptions, DebugSnapshot, OopsDebug } from 'db://oops-framework/module/debug/OopsDebug';
```

#### `interface DebugNodeInfo`

节点树（OopsDebug.nodeTree 返回值）

- `name: string` — 节点名
- `path: string` — 节点路径（同 findNode 的「界面层根起点」写法；不在界面层下时为场景根起点）
- `active: boolean` — 自身 active
- `activeInHierarchy: boolean` — 层级中是否激活（自身与所有父节点都 active）
- `pos: [number, number, number]` — 本地坐标 [x, y, z]
- `size: [number, number] | null` — UITransform 尺寸 [宽, 高]；没有 UITransform 时为 null
- `components: string[]` — 挂载的组件类名
- `text?: string` — Label / RichText 的文本（有时才给）
- `interactable?: boolean` — Button 是否可交互（有 Button 时才给）
- `checked?: boolean` — Toggle 是否选中（有 Toggle 时才给）
- `opacity?: number` — UIOpacity 透明度（有时才给）
- `children?: DebugNodeInfo[]` — 子节点（超出深度时不给，改给 childCount）
- `childCount?: number` — 子节点数（超出深度、没有展开 children 时给）

#### `interface DebugViewInfo`

已注册界面的摘要

- `key: string` — 界面关键字
- `ctor: string | null` — 界面组件类名（配置表注册的界面没有）
- `layer: string` — 界面层
- `prefab: string` — 预制路径
- `bundle: string | null` — 资源包
- `kind: 'view' | 'part'` — view：界面层界面；part：view.part 注册的非界面层预制

#### `interface DebugUiState`

按界面 key 解析出的界面状态（OopsDebug.resolveUi 返回值）

- `key: string` — 界面关键字（open / remove 用的 key）
- `ctor: string | null` — 界面组件类名（配置表注册的界面没有）
- `config: UIConfig` — 界面配置
- `state: 'open' | 'loading' | 'cached' | 'closed'` — open：已打开；loading：加载中；cached：已关闭但缓存着；closed：没打开
- `node: Node | null` — 已打开时的界面根节点
- `nodePath: string` — 已打开时的界面根节点路径

#### `interface DebugSnapshotOptions`

OopsDebug.snapshot 的选项

- `logs?: number` — 返回最近几条 warn / error 日志，默认 20

#### `interface DebugSnapshot`

运行状态快照（OopsDebug.snapshot 返回值）

- `version: string` — 框架版本
- `ready: boolean` — 框架是否就绪（oops.isReady）
- `env: { DEBUG: boolean; DEV: boolean; platform: string }` — 开发版标记
- `scene: string | null` — 当前场景名
- `designSize: { width: number; height: number } | null` — 设计分辨率
- `gui: LayerUISnapshot[]` — 各界面层里的界面（打开中 / 加载中 / 缓存中）
- `views: DebugViewInfo[]` — 已注册界面摘要
- `ecs: { entities: number; byType: Record<string, number>; systems: string[] }` — ECS 概况
- `audio: { music: { switch: boolean; volume: number } | null; effect: { switch: boolean; volume: number } | null } | null` — 音频开关与音量（audio 未创建时为 null）
- `res: { bundles: string[]; assets: number; defaultBundle: string } | null` — 资源概况（取不到为 null）
- `logs: LogEntry[]` — 最近的 warn / error 日志
- `perf: { fps: number | null; drawCall: number | null }` — 性能：fps 为最近一帧换算值，drawCall 为上一帧绘制调用数（取不到为 null）

#### `class OopsDebug`

运行时调试查询

- `static snapshot(opt?: DebugSnapshotOptions): DebugSnapshot` — 运行状态快照
- `static views(): DebugViewInfo[]` — 已注册界面摘要（gui.register / @view / 配置表 + view.part）
- `static ecsSummary(): { entities: number; byType: Record<string, number>; systems: string[] }` — ECS 概况：实体总数、按实体名计数、系统类名
- `static ecsMonitor(): ECSMonitorData` — ECS 监控完整数据（同 ecsMonitor.collect()）
- `static entities(type?: string, limit = 100): { eid: number; name: string; world: string; comps: string[] }[]` — 列出 ECS 实体
- `static audio(): DebugSnapshot['audio']` — 音频开关与音量
- `static perf(): DebugSnapshot['perf']` — 性能数据
- `static resolveUi(key: string): DebugUiState | null` — 按 key 解析界面：可写注册 key、界面组件类名、预制路径或预制文件名
- `static findNode(path: string): Node | null` — 按路径找节点（路径约定见文件头注释）
- `static pathOf(node: Node): string` — 节点路径：在界面层根下时从界面层根算起（如 'LayerUI/demo_gui/Layout/btnPop1'），否则从场景根算起并以 '/' 开头
- `static nodeInfo(node: Node): DebugNodeInfo` — 单个节点的信息（不含子节点）
- `static nodeTree(pathOrUiKey: string, depth = 3): DebugNodeInfo | null` — 节点树

<a id="s12"></a>

## 本地存储 oops.storage（StorageManager）

> 运行时通过 `oops.storage` 访问。存储键在 `OopsFramework.TypedGameStorageKey` 里注册后有类型检查。

导入：

```ts
import { IStorageSecurity, StorageManager } from 'db://oops-framework/core/common/storage/StorageManager';
```

#### `interface IStorageSecurity`

- `key: string`
- `iv: string`
- `init(): void`
- `decrypt(str: string): string`
- `encrypt(str: string): string`
- `encryptKey(str: string): string`
- `dispose?(): void`

#### `class StorageManager`

- `init(iis: IStorageSecurity)`
- `setUser(id: string)`
- `setGlobalKeys(keys: GameStorageKey | GameStorageKey[]): void` — 注册不需要携带用户编号的全局存储 key（例外项）。
- `set(key: GameStorageKey, value: any): boolean`
- `setBatch(data: Record<string, any>): number`
- `get(key: GameStorageKey, defaultValue: any = ''): string`
- `getBatch(keys: string[], defaultValues?: Record<string, any>): Record<string, string>`
- `getNumber(key: GameStorageKey, defaultValue = 0): number`
- `getBoolean(key: GameStorageKey, defaultValue = false): boolean`
- `getJson<T = any>(key: GameStorageKey, defaultValue?: T): T`
- `remove(key: GameStorageKey): boolean`
- `removeBatch(keys: string[]): number`
- `clear()`
- `clearUser()`
- `has(key: GameStorageKey): boolean`
- `getAllKeys(): string[]`
- `getStorageInfo(): { keyCount: number; estimatedSize: number }`
- `dispose()`

<a id="s13"></a>

## 存储装饰器 StorageDecorator

导入：

```ts
import { storage } from 'db://oops-framework/module/decorator/StorageDecorator';
```

#### `namespace storage`

存储装饰器命名空间

```ts
// types/game-storage.d.ts
declare global {
    namespace OopsFramework {
        interface TypedGameStorageKey {
            PlayerName: 'PlayerName';
            PlayerLevel: 'PlayerLevel';
        }
    }
// …
```

#### `function storage.string(key: GameStorageKey, defaultValue: string = ''): PropertyDecorator`

字符串存储装饰器

#### `function storage.number(key: GameStorageKey, defaultValue: number = 0): PropertyDecorator`

数值存储装饰器

#### `function storage.boolean(key: GameStorageKey, defaultValue: boolean = false): PropertyDecorator`

布尔存储装饰器

#### `function storage.json<T = any>(key: GameStorageKey, defaultValue?: T): PropertyDecorator`

JSON 存储装饰器

#### `function storage.init(instance: any): void`

初始化实例的存储属性

<a id="s14"></a>

## 音频 oops.audio（AudioManager）

> 运行时通过 `oops.audio` 访问（Root 读完 config 后创建，早期代码先 `await oops.ready`）。开关和音量：背景音乐 `oops.audio.music.getSwitch() / setSwitch(on) / getVolume() / setVolume(v)`，音效 `oops.audio.effect.getSwitch() / setSwitch(on) / getVolume() / setVolume(v)`（type 默认 `'effect'`）。set 只改内存并立即生效，要持久化再调 `oops.audio.save()`：写入本地存储 key `OopsFrameworkAudio`，下次启动框架自动 `load()` 读回，**不要另建 key 存开关 / 音量**。按资源路径播放在组件里用 `this.audio.playMusic / playEffect`（见「显示组件基类」）；`oops.audio.playMusic / playEffect` 只收已加载的 AudioClip。

导入：

```ts
import { AudioManager } from 'db://oops-framework/core/common/audio/AudioManager';
import { AudioMusic } from 'db://oops-framework/core/common/audio/AudioMusic';
import { AudioEffectPool } from 'db://oops-framework/core/common/audio/AudioEffectPool';
import { AudioEffectType } from 'db://oops-framework/core/common/audio/AudioEnum';
import { IAudioParams, IAudioData } from 'db://oops-framework/core/common/audio/IAudio';
```

#### `class AudioManager extends Component`

音频管理

- `music: AudioMusic` — 背景音乐管理对象
- `effect: AudioEffectPool` — 音效管理对象
- `playMusic(clip: AudioClip, params?: IAudioParams)` — 播放背景音乐
- `playEffect(clip: AudioClip, params?: IAudioParams): AudioEffect | null` — 播放音效
- `putEffect(ae: AudioEffect)` — 回收音效播放器
- `resumeAll()` — 恢复当前暂停的音乐与音效播放
- `pauseAll()` — 暂停当前音乐与音效的播放
- `stopAll()` — 停止当前音乐与音效的播放
- `save()` — 保存音乐音效的音量、开关配置数据到本地
- `load()` — 本地加载音乐音效的音量、开关配置数据并设置到游戏中
- `onDestroy()` — 组件销毁时停止所有音频

```ts
// 按资源路径播放：在 GameComponent 里用 this.audio（自动加载、组件销毁时释放）
await this.audio.playMusic('audios/nocturne');
await this.audio.playEffect('audios/click', { volume: 0.8 });

// oops.audio 只接收已加载的 AudioClip
const clip = await resLoader.load('audios/nocturne', AudioClip);
oops.audio.playMusic(clip, { loop: true });
oops.audio.pauseAll();
```

#### `class AudioMusic extends Node`

背景音乐

- `getSwitch()` — 音效开关
- `setSwitch(value: boolean)` — 背景音乐开关设置（改完调用 oops.audio.save() 保存到本地）
- `getVolume(): number` — 音效音量获取
- `setVolume(value: number)` — 音效音量设置
- `get progress(): number` — 获取音乐播放进度
- `play(clip: AudioClip, params?: IAudioParams)` — 播放音乐
- `resume()` — 恢复当前暂停的音乐与音效播放
- `pause()` — 暂停当前音乐与音效的播放
- `stop(): void` — 停止当前音乐与音效的播放
- `detach(clip: AudioClip): void` — 挂着的正是这段音乐就停播并摘下，没挂着什么也不做。外部释放音乐资源之前调：
- `onDestroy()` — 节点销毁时清理

#### `class AudioEffectPool`

音效池

- `register(type: string)` — 注册音效类型
- `getSwitch(type: string = AudioEffectType.Effect)` — 音效开关
- `setSwitch(value: boolean, type: string = AudioEffectType.Effect)` — 音效开关设置（改完调用 oops.audio.save() 保存到本地）
- `getVolume(type: string = AudioEffectType.Effect)` — 音效音量获取
- `setVolume(value: number, type: string = AudioEffectType.Effect)` — 音效音量设置
- `play(clip: AudioClip, params?: IAudioParams): AudioEffect | null` — 播放音效
- `put(ae: AudioEffect)` — 回收音效播放器
- `stop()` — 停止播放所有音效
- `resume()` — 恢复所有未播完的音效（仅恢复暂停状态，已播完的不恢复）
- `pause()` — 暂停所有音效
- `release()` — 释放所有音效播放器
- `releasePoolBySize(maxSize: number): number` — 按容量释放对象池中的空闲节点

#### `enum AudioEffectType`

音乐音效默认类型

- `Music = 'music'` — 背景音乐
- `Effect = 'effect'` — 音乐音效

#### `interface IAudioParams`

- `type?: string` — 音效类型
- `loop?: boolean` — 是否循环播放
- `volume?: number` — 音效音量
- `path?: string` — 音效资源路径（用于调试提示）
- `onPlayComplete?: Function` — 播放完成事件

#### `interface IAudioData`

- `switch: boolean` — 音乐开关
- `volume: number` — 音量

<a id="s15"></a>

## 多语言 oops.language（LanguageManager）

> 运行时通过 `oops.language` 访问。`oops.language.current` 是当前语言（如 `'zh'`、`'en'`），`languages` 是支持的语言列表，`setLanguage(lang, callback)` 异步加载语言包并刷新界面上的多语言组件（回调里才算切换完成），`getLangByID(key)` 取当前语言的文字。框架不负责保存语言：项目把语言存在本地存储 key `Language`（`CommonStorageConfig.Language`），启动时由 initialize 模块 `B_Initialize_Boot.loadLanguage()` 读回；切换语言后自己 `oops.storage.set(CommonStorageConfig.Language, lang)`，参考 `assets/script/game/setting/`。

导入：

```ts
import { LanguageManager } from 'db://oops-framework/libs/gui/language/Language';
```

#### `class LanguageManager`

多语言管理器

- `get languages(): string[]` — 支持的多种语言列表
- `set default(lang: string)` — 设置的当前语言列表中没有配置时，使用默认语言
- `get current(): string` — 获取当前语种
- `get pack(): LanguagePack` — 语言包
- `isExist(lang: string): boolean` — 是否存在指定语言
- `getNextLang(): string` — 获取下一个语种
- `setLanguage(language: string, callback?: Function)` — 改变语种，会自动下载对应的语种
- `getLangByID(labId: string): string` — 根据data获取对应语种的字符
- `loadLanguageAssets(lang: string, callback: Function)` — 下载语言包素材资源
- `releaseLanguageAssets(lang: string)` — 释放不需要的语言包资源
- `clear()` — 清理所有语言数据，释放内存

<a id="s16"></a>

## 定时器 oops.timer（TimerManager）

> 运行时通过 `oops.timer` 访问。

导入：

```ts
import { TimerManager } from 'db://oops-framework/core/common/timer/TimerManager';
```

#### `class TimerManager extends Component`

时间管理

- `protected update(dt: number): void` — 后台管理倒计时完成事件
- `register<T extends Record<string, number>>(object: object, field: keyof T, target: object, onSecond?: Function | null, onComplete?: Function | null): string` — 在指定对象上注册一个倒计时的回调管理器
- `addCallback(id: string, onSecond?: Function | null, onComplete?: Function | null): void` — 为指定倒计时添加回调事件
- `removeCallback(id: string, onSecond?: Function, onComplete?: Function): void` — 移除指定倒计时的回调事件
- `unRegister(id: string): void` — 在指定对象上注销一个倒计时的回调管理器
- `has(id: string): boolean` — 检查指定 id 的定时器是否存在
- `getTimerCount(): number` — 获取当前活跃的定时器数量
- `setServerTime(value: number): void` — 服务器时间与本地时间同步
- `getServerTime(): number` — 获取写服务器同步的时间刻度
- `getServerDate(): Date` — 获取服务器时间对象
- `getClientTime(): number` — 获取本地时间刻度
- `getClientDate(): Date` — 获取本地时间对象
- `getTime(): number` — 获取游戏开始到现在逝去的时间
- `save(): void` — 游戏最小化时记录时间数据
- `load(): void` — 游戏最大化时恢复时间数据
- `clear(): void` — 清理所有定时器，释放内存
- `protected onDestroy(): void` — 组件销毁时清理所有资源

```ts
export class Test extends Component {
    private timeId!: string;
    private data = { countDown: 10 };

    start() {
        // 在指定对象上注册一个倒计时的回调管理器
        this.timeId = oops.timer.register(this.data, "countDown", this, this.onSecond, this.onComplete);
    }
// …

export class Test extends Component {
    private timeId!: string;

    private data = { countDown: 10 };

    start() {
        this.timeId = oops.timer.register(this.data, "countDown", this, this.onSecond, this.onComplete);
    }
// …
```

<a id="s17"></a>

## 资源加载 oops.res（ResLoader）

> 运行时通过 `oops.res`（即 `resLoader`）访问；在 GameComponent 里优先用 `this.res`（自动释放）。

导入：

```ts
import { ResLoader, resLoader } from 'db://oops-framework/core/common/loader/ResLoader';
```

#### `class ResLoader`

资源加载器核心类

- `defaultBundleName = 'resources'` — 全局默认加载的资源包名
- `get maxConcurrency(): number` — 获取最大并发下载数
- `get maxRequestsPerFrame(): number` — 获取每帧最大请求数
- `get maxRetryCount(): number` — 获取最大重试次数
- `get retryInterval(): number` — 获取重试间隔（毫秒）
- `loadRemote<T extends Asset>(url: string, options: IRemoteOptions | null = null): Promise<T>` — 加载远程资源
- `releaseRemote(url: string)` — 释放指定远程资源
- `releaseRemoteAll()` — 释放所有远程资源
- `getRemoteAssetCount(): number` — 获取远程资源数量
- `getBundle(name: string)` — 获取已加载的Bundle
- `loadBundle(name: string, options: { [k: string]: any; version?: string; } | null = null): Promise<any>` — 加载Bundle
- `removeBundle(bundleName: string)` — 移除并释放Bundle
- `load<T extends Asset>(bundleName: string, paths: Paths | AssetType<T>, type?: AssetType<T>): Promise<T>` — 加载资源
- `loadAny<T extends Asset>(bundleName: string | string[], paths: string[] | ProgressCallback, onProgress?: ProgressCallback | CompleteCallback, onComplete?: CompleteCallback): void` — 加载任意资源（支持多种参数组合）
- `loadDir<T extends Asset>(bundleName: string, dir?: string | AssetType<T> | ProgressCallback | CompleteCallback, type?: AssetType<T> | ProgressCallback | CompleteCallback, onProgress?: ProgressCallback | CompleteCallback, onComplete?: CompleteCallback): void` — 加载目录资源
- `preload<T extends Asset>(bundleName: string, paths?: Paths | AssetType<T> | ProgressCallback, type?: AssetType<T> | ProgressCallback, onProgress?: ProgressCallback): Promise<any>` — 预加载资源
- `preloadDir<T extends Asset>(bundleName: string, dir?: string | AssetType<T> | ProgressCallback | CompleteCallback, type?: AssetType<T> | ProgressCallback | CompleteCallback, onProgress?: ProgressCallback | CompleteCallback, onComplete?: CompleteCallback): void` — 预加载目录资源
- `release(path: string, bundleName?: string)` — 释放指定资源
- `releaseDir(path: string, bundleName?: string)` — 释放目录资源
- `get<T extends Asset>(path: string, type?: AssetType<T>, bundleName: string = this.defaultBundleName): T | null` — 获取已加载的资源
- `getAssetPath(bundleName: string, uuid: string): string` — 获取资源路径

#### `const resLoader = new ResLoader()`

资源加载器单例实例

<a id="s18"></a>

## 全局消息 oops.message（MessageManager）

> 运行时通过 `oops.message` 访问；在组件里优先用 `this.event`（组件销毁时自动退订）。

导入：

```ts
import { MessageManager, message } from 'db://oops-framework/core/common/event/MessageManager';
```

#### `class MessageManager`

全局消息管理

- `watch<K extends keyof OopsFramework.TypedEventMap>(event: K, listener: ListenerFuncTyped<K, OopsFramework.TypedEventMap[K]>, object: object): void` — 注册全局事件（强类型）
- `watchOnce<K extends keyof OopsFramework.TypedEventMap>(event: K, listener: ListenerFuncTyped<K, OopsFramework.TypedEventMap[K]>, object: object): void` — 监听一次事件，事件响应后，该监听自动移除（强类型）
- `unwatch<K extends keyof OopsFramework.TypedEventMap>(event: K, listener?: ListenerFuncTyped<K, OopsFramework.TypedEventMap[K]>, object?: object): void` — 移除全局事件（强类型）
- `emit<K extends keyof OopsFramework.TypedEventMap>(event: K, data?: OopsFramework.TypedEventMap[K]): void` — 触发强类型事件（严格类型检查）
- `emitAsync<K extends keyof OopsFramework.TypedEventMap>(event: K, data?: OopsFramework.TypedEventMap[K]): Promise<void>` — 触发强类型异步事件（严格类型检查）
- `on(event: string, listener: ListenerFunc, object: object): void` — 注册全局事件
- `once(event: string, listener: ListenerFunc, object: object): void` — 监听一次事件，事件响应后，该监听自动移除；没触发前可按同一个 listener 用 off 移除
- `off(event: string, listener?: Function, object?: object): void` — 移除全局事件
- `dispatchEvent(event: string, ...args: any[]): void` — 触发全局事件
- `dispatchEventAsync(event: string, ...args: any[]): Promise<void>` — 触发全局事件,支持同步与异步处理

#### `const message = new MessageManager()`

<a id="s19"></a>

## 预制注册 prefab

> 新代码优先用 `@view.part`。

导入：

```ts
import { prefab } from 'db://oops-framework/module/decorator/GamePrefabDecorator';
```

#### `namespace prefab`

游戏装饰器命名空间

#### `function prefab.register(path: string, bundleName?: string): (ctor: OopsFramework.GameComponentCtor) => void`

Prefab 装饰器 - 用于标记组件的预制体路径

```ts
@ccclass('V_Backpack_Prop')
@ecs.register('V_Backpack_Prop', false)
@prefab.register('gui/backpack/prefab/V_Backpack_Prop')
export class V_Backpack_Prop extends CCView<Backpack> {
    // ...
}

// 使用时
// …
```

<a id="s20"></a>

## 类注册名 classname

导入：

```ts
import { classname, getClassName, hasClassName } from 'db://oops-framework/module/decorator/ClassNameDecorator';
```

#### `function classname(name: string): ClassDecorator`

类装饰器工厂：注册类名，防止打包压缩后 `ctor.name` 被混淆。

#### `function getClassName(ctor: Function): string`

获取类的注册名，未注册时回退到 `ctor.name`。

#### `function hasClassName(ctor: Function): boolean`

类自身是否用 @classname / @business 注册过名字（不看父类继承来的注册名）
