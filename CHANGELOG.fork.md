# 本地分支改动记录

相对上游基线 `6e0cfca` 的改动，新的写在最上面。

## 未发布

### 线 A：框架 P0 改造（AI 友好模板）

- **补 `GameStorageKey` 全局类型**（新增 `assets/types/Storage.d.ts`）。项目没在 `OopsFramework.TypedGameStorageKey` 里注册任何 key 时退化为 `string`；注册后只接受已注册的 key（接口属性名，支持字符串枚举做计算属性名）和框架内部 key（`OopsFrameworkAudio`、`OopsFrameworkPromptSkip`）。原因：`StorageManager.ts` / `StorageDecorator.ts` 引用了这个类型却没有声明，共 20 个类型错误。兼容：未注册 key 的旧项目行为不变。
- **删除 `core/utils/EncryptUtil.ts`、`core/common/storage/StorageSecurityCrypto.ts`**（连同 .meta，并从 `typedoc.ts` 去掉导出）。原因：两个文件整文件被注释掉、无任何引用。兼容：无影响；要强加密请自己实现 `IStorageSecurity`。
- **`ImageUtil.getPixelColor` 删掉原生分支**：原先调用的 `Texture2D.getPixel` 引擎里不存在。现在原生平台警告一次并返回透明色，JSDoc 写明只支持 Web、原生请用 `RenderTexture.readPixels`。顺带修 `base64ToBlob` 的 `BlobPart` 类型错误。兼容：Web 不变；原生原本就会运行时报错。
- **LayerManager 健壮性**：`getInfo` 找不到配置返回 `null`；`show / remove / removeCache / hasCache` 遇未注册的 uiid 警告后返回，`has` 返回 `false`，`get` 返回 `null`，不再 TypeError。`open / replace` 返回类型改为 `Promise<Node | null>`（加载途中被移除、模式窗口排队时被移除本来就兑现为 null，只是类型如实写出；未注册仍然 reject）；`LayerUI.add` / `LayerDialog.add` 同步改签名。`removeByNode` 改为按 `state.uiid` 移除，不再把配置对象当 uiid 传（那样会多登记一条 `bundle_prefab` 配置）。兼容：运行时行为只在「未注册 uiid」时变化（原来抛 TypeError，现在警告）；业务若把 `open` 的结果当非空 `Node` 用，类型检查会提示判空。
- **LayerManager 新增按组件类操作的 API**：`openView(ctor, data?, opts?)`（data 类型从组件 `onAdded` 第一个参数推断，复用 `open(ctor)` 的按构造函数打开分支，打开后 `getComponent(ctor)`）、`closeView(ctor)`、`getView(ctor)`、`isViewOpen(ctor)`、`list()`（各界面层状态快照：key / layer / prefab / bundle / state / nodePath）。`LayerUI` 新增 `snapshot()`（读 ui_nodes / ui_loading / ui_cache），`LayerDialog` 额外列出排队中的窗口（state 记为 loading）。兼容：纯新增。
- **`CCEntity.addUi` 改走 `oops.gui.open(ctor)`**，与 `openView` 同一路径。兼容：对外签名、行为不变。
- **新增 `module/decorator/ViewDecorator.ts`**：`@view(name, config)` = ccclass + gui.register + 按需 ecs.register(name, false) + classname（`config.ecs` 不填时按 CCView 静态标记 `tid === -1` 自动判断，不 import CCView 以免循环依赖）；`@view.part(name, prefabPath, bundle?, opt?)` = ccclass + prefab.register + 按需 ecs.register + classname；`view.list()` 列出已注册视图；`@business(name)` = classname 并登记业务注册表（`business.list()` / `business.get(name)`）。`gui.register` 记下构造函数，新增 `gui.internal.ctorOf(key)`、`gui.internal.list()`。兼容：旧写法 `@ccclass + @gui.register + @ecs.register` 照常可用；同一个类不要两种写法混用（会重复注册）。导入路径 `db://oops-framework/module/decorator/ViewDecorator`。
- **`GamePartButton` 新增 `on(target, handler, opts?)` / `onAll(map, opts?)`**：target 为相对宿主根节点的路径或节点，必须挂 Button；找不到节点或没有 Button 时开发版（DEBUG / DEV）抛错并报完整路径，发布版警告。用 `node.on(Button.EventType.CLICK)`，回调 this 绑定宿主组件，支持 debounce / once / sound，返回解绑函数，宿主销毁时自动解绑。旧 `bind()` 保留并标 `@deprecated`，开发版首次调用警告一次；往 `clickEvents` 推之前按 target / component / handler 去重（重复调用 bind 不再重复触发）。根节点 TOUCH_END 行为未改。兼容：旧写法照常可用。
- **ECS**：`ECSComblockSystem` 检测 entityEnter / entityRemove / firstUpdate / update 钩子时沿原型链向上找到 `ECSComblockSystem.prototype` 为止（原先只看直接原型，钩子写在中间基类上会漏）。`@ecs.register` 注册组件时把 `canNew` 记到构造函数上（`CompCtor.canNew`）；`ECSEntity.add(类)` 遇 `canNew === false` 抛错「xxx 是 cc 组件，请用 addUi/addPrefab 或 ent.add(实例)」（已挂着直接返回、软移除缓存里有实例原样恢复这两种情况放行）。兼容：addUi / addPrefab / add(实例) 路径不变；原来 `add(cc 组件类)` 会 new 出一个游离的 cc 组件，现在直接报错。
- **`CCEntity.addBusiness`**：业务类自身没有注册名（`@classname` / `@business`）时，开发版 `console.error` 报类名（每个类只报一次）。新增 `hasClassName(ctor)`。兼容：只多一条错误日志，不影响运行。
- **`oops.ready` / `oops.isReady` / `oops.markReady()`**：Root 读完 config、创建好 storage / audio / gui 层后、`init()` 与 `run()` 之前调用 `markReady()`；`oops.storage` / `oops.audio` 改为 getter，开发版（DEBUG）在创建前访问抛出明确错误，发布版行为不变（返回 undefined）。`StorageDecorator` 读写、`GamePartAudio` 开关判断、`ButtonInterceptor` 音效判断改为先看 `oops.isReady`（原先的 `oops.storage?.` / `oops.audio?.` 在新 getter 下会抛错）。兼容：Root.run() 及之后访问不受影响；demo 里 storage / audio 的访问都在 run() 之后。

- 删除 25 个孤儿 .meta（对应脚本或目录早已不存在，uuid 无任何引用）。
- 以 subtree 方式收进 oops-tutorial 仓库。
