/**
 * 本地存储 key 类型
 *
 * 业务层通过 declare global 扩展 OopsFramework.TypedGameStorageKey 注册存储 key：
 * - 项目一个 key 都没注册时，GameStorageKey 退化为 string，任意字符串都能用（兼容旧项目）；
 * - 注册过任意 key 后，GameStorageKey 只接受已注册的 key（接口的属性名）与框架内部 key，写错 key 会报类型错误。
 *
 * @example
 * // types/game-storage.d.ts
 * declare global {
 *     namespace OopsFramework {
 *         interface TypedGameStorageKey {
 *             PlayerName: 'PlayerName';
 *             PlayerLevel: 'PlayerLevel';
 *             // 也可以用字符串枚举做 key：[CommonStorageConfig.Language]: true;
 *         }
 *     }
 * }
 * export { };
 */

declare global {
    namespace OopsFramework {
        /** 业务层存储 key 注册表（只看属性名，属性值随意） */
        interface TypedGameStorageKey {
            // 业务层通过 declare global 扩展此接口
        }

        /** 框架内部使用的存储 key，始终允许 */
        type FrameworkStorageKey = 'OopsFrameworkAudio' | 'OopsFrameworkPromptSkip';
    }

    /** 本地存储 key：未注册任何 key 时为 string，注册后为「已注册 key | 框架内部 key」 */
    type GameStorageKey = [keyof OopsFramework.TypedGameStorageKey] extends [never]
        ? string
        : (keyof OopsFramework.TypedGameStorageKey & string) | OopsFramework.FrameworkStorageKey;
}

export { };
