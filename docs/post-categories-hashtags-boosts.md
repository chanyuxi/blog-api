# 文章分类、话题与 Boost 设计方案

> 状态为待实施。本文描述目标行为，现有接口见 [README](../README.md)。文中的路由均省略 `/api` 前缀。
>
> 当前没有需要保留的用户数据，也没有过渡期：直接按最终结构实施，不保留旧 `tags` 输入字段、API 别名或历史数据回填流程。

作者发布文章时选择一个系统分类，可另加多个自定义话题。读者可以点赞、用 Boost 留下一句短评，或进入评论区讨论。每篇文章、每条一级评论分别拥有 **300 条 Boost** 的独立额度。楼中楼回复不开放 Boost。

## 1. 产品规则

| 产品概念 | 代码名称 | 谁来设置 | 示例 | 用途 |
| --- | --- | --- | --- | --- |
| 系统分类 | `Category` | 系统预设，作者单选 | 闲聊、技术、资讯 | 频道导航和文章筛选 |
| 自定义话题 | `Hashtag` | 作者自由输入或选择已有话题 | #React、#Java、#人工智能 | 搜索、聚合同一话题的文章 |
| 短回复 | `Boost` | 登录用户 | 码住、学到了、🔥 | 在目标下展示头像和短句 |

例如，作者为文章选择「技术」分类并添加 `#React` 和 `#Java`。读者给文章加上「码住」，又给一条一级评论加上「同意」，两个目标各占一个名额。这两条 Boost 不进入话题库，不增加评论数或楼中楼回复数。

| 目标 | 点赞 | Boost | 普通评论或回复 |
| --- | --- | --- | --- |
| 已发布且可见的文章 | 支持 | 每篇最多 300 条 | 支持一级评论 |
| 可见的一级评论 | 支持 | 每条最多 300 条 | 支持回复 |
| 楼中楼的任意回复 | 支持 | 禁止 | 沿用现有回复机制 |
| Boost | 禁止 | 禁止 | 禁止 |

以下规则为**首版建议默认值**。分类名称是示例，完整分类清单和排序由运营确定。

- 草稿可暂不分类，发布时必须选择一个启用的分类。作者可在编辑时更换分类。
- 话题沿用现有数量和长度上限，每篇 0～8 个，每个最多 24 个字符。用独立输入框添加，保留作者指定的顺序，不自动解析 Markdown 正文。
- 同一用户对同一目标最多一条 Boost。允许不同用户使用相同文案。本人可修改或撤回，`admin` 和 `owner` 可删除他人的 Boost。
- Boost 为 1～16 个 Unicode 码点的单行纯文本。允许 Emoji，不渲染 Markdown、附件或链接预览。快捷短语与自定义文本走同一写入路径。
- 按创建时间倒序展示。修改不改变位置。目标满额后仍可修改、撤回或管理删除，释放的名额可再次使用。

## 2. 数据库设计

在 PostgreSQL 的 `app` 下新增 `categories`、`entry_boosts`、`comment_boosts`，将现有空的 `tags`、`entry_tags` 替换为 `hashtags`、`entry_hashtags`，给 `entries` 增加 `category_id`。代码、契约和数据库统一使用 `category` 与 `hashtags` 命名。

```mermaid
erDiagram
    categories o|--o{ entries : classifies
    entries ||--o{ entry_hashtags : has
    hashtags ||--o{ entry_hashtags : identifies
    entries ||--o{ entry_boosts : receives
    entries ||--o{ entry_comments : contains
    entry_comments ||--o{ comment_boosts : receives_on_roots
    auth_user ||--o{ entry_boosts : writes
    auth_user ||--o{ comment_boosts : writes
```

图中 `auth_user` 指 `auth."user"`。文章端的分类可空仅用于草稿，发布时必须填写。评论端的目标资格由写入事务验证。

### 2.1 系统分类

| `app.categories` 字段 | 类型与约束 | 用途 |
| --- | --- | --- |
| `id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` | 稳定的关联键 |
| `slug` | `text NOT NULL UNIQUE` | 频道地址用的小写标识，如 `tech`，改显示名时保持不变 |
| `name` | `text NOT NULL UNIQUE` | 去掉首尾空白的非空展示名 |
| `description` | `text NULL` | 频道说明 |
| `position` | `smallint NOT NULL DEFAULT 0 CHECK (position >= 0)` | 按 `position, slug` 升序排列 |
| `is_active` | `boolean NOT NULL DEFAULT true` | 控制新选择与发布 |
| `created_at`、`updated_at` | `timestamptz NOT NULL DEFAULT now()` | 修改时显式更新 `updated_at` |

[文章表](../src/db/schema/app/entries.ts) 使用单个 `category_id uuid REFERENCES app.categories(id) ON DELETE RESTRICT`。单列保证最多选一个。由于当前没有需要回填的数据，首次迁移即可直接建立发布必填约束和下列索引。以下 SQL 仅说明约束和索引，正式迁移由 Drizzle 生成。

```sql
ALTER TABLE app.entries ADD CONSTRAINT entries_published_category_check
  CHECK (kind <> 'post' OR status <> 'published' OR category_id IS NOT NULL);

CREATE INDEX entries_category_published_idx ON app.entries
  (category_id, published_at DESC, created_at DESC, id DESC)
  WHERE kind = 'post' AND status = 'published' AND deleted_at IS NULL;
```

上线前必须通过幂等 seed 脚本或迁移初始化至少一个启用的分类，供作者选择和发布。新增或更换分类、首次发布时，在写事务内对目标分类执行 `SELECT ... FOR SHARE` 并验证 `is_active`。停用后从可选列表移除，历史文章保留原分类和筛选能力；编辑其他字段时不要求重新归类，提交的 `categoryId` 与当前值相同时视为未更换并跳过 `is_active` 校验。已发布文章不能清空分类。已发布的重复发布请求沿用当前幂等行为。

### 2.2 作者自定义话题

| 物理表 | 字段和索引 |
| --- | --- |
| `app.hashtags` | `id uuid PK`、`name text`、`normalized_name text UNIQUE`、创建和更新时间。保留名称的 GIN trigram 索引 |
| `app.entry_hashtags` | `entry_id uuid`、`hashtag_id uuid`、`position smallint >= 0`。两个外键物理删除时级联，联合主键 `(entry_id, hashtag_id)` |

1. 输入先执行 Unicode NFC 规范化和首尾去空白，允许去掉一个展示前缀 `#`。拒绝空名称、连续前缀、换行、控制字符及超过 24 个 Unicode 码点的值。保留名称内部或末尾的符号，例如 `#C#` 存为 `C#`，`#C++` 存为 `C++`。
2. 按小写名称生成 `normalized_name`，写入、精确搜索与联想共用规则。`#React` 与 `react` 复用一条记录，展示全局首次保存的拼写。提交数组最多 8 项，在限额内按首次出现顺序去重。前后端共用码点计数规则，数据库长度检查与之一致。
3. 文章保存事务调用 `syncHashtags`：批量插入缺失话题并按唯一键处理并发冲突，查回标准名称及 ID 后按位置同步关联。写响应使用实际持久化的名称，避免与下次读取的大小写不同。
4. 话题筛选按 `normalized_name` 查 ID，再用 `EXISTS` 匹配关联，避免文章重复。先复用 `entry_hashtags_hashtag_id_idx`。查询计划确有收益时再用 `(hashtag_id, entry_id)` 替换单列索引。

### 2.3 文章与评论 Boost

两张表对应现有的文章点赞、评论点赞模型，分别维护真实外键。评论所属文章通过 [entry_comments](../src/db/schema/app/entry-comments.ts) 取得。

| 字段 | `app.entry_boosts` | `app.comment_boosts` |
| --- | --- | --- |
| `id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` | 同左 |
| 目标 | `entry_id uuid NOT NULL REFERENCES app.entries(id)` | `comment_id uuid NOT NULL REFERENCES app.entry_comments(id)` |
| `author_id` | `uuid NOT NULL REFERENCES auth."user"(id)` | 同左 |
| `body` | `text NOT NULL` | 同左 |
| `created_at`、`updated_at` | `timestamptz NOT NULL DEFAULT now()` | 同左 |

目标和作者外键均使用 `ON DELETE CASCADE`。两表都校验 `char_length(body) BETWEEN 1 AND 16`、至少包含一个非空白字符、无 CR/LF 及 Unicode 行分隔符，并在数据库层保留对应检查约束。服务端先拒绝换行符、控制字符，再去首尾空白并按 Unicode 码点计长。前后端共用码点计数工具，复合 Emoji 可能占多个码点。

两张表均使用物理删除。除主键外，每张表建立以下三个索引。表中的 `target_id` 分别代表 `entry_id` 和 `comment_id`，无需额外增加目标列或单列目标索引。

| 索引键 | 作用 |
| --- | --- |
| `UNIQUE (target_id, author_id)` | 限制每个用户对同一目标最多一条，按目标查询本人记录 |
| `(target_id, created_at DESC, id DESC)` | 按目标读取预览、游标翻页和统计数量 |
| `(author_id)` | 按作者查询和账号物理删除时的级联清理 |

## 3. Boost 的写入与可见性

### 3.1 同一目标的并发写入

首版用 PostgreSQL 短事务协调多实例写入。所有新增、编辑、撤回和管理删除使用相同的加锁顺序。采用 `READ COMMITTED`，**取得目标锁后，再用独立语句查询已有记录和数量**，让等待者能读到上一个事务的提交结果。

1. 校验请求和会话，从会话取得作者 ID。管理删除先校验角色。事务内始终先锁文章，再按需锁评论，最后操作 Boost。
2. 文章 Boost 对目标文章加 `FOR NO KEY UPDATE`。评论 Boost 对所属文章加 `FOR SHARE`，再对指定的一级评论加 `FOR NO KEY UPDATE`。同一目标的写请求依次取得锁，外键检查仍可取得 `FOR KEY SHARE`。两条路径都要求文章满足 `kind = 'post' AND status = 'published' AND deleted_at IS NULL`。
3. 评论目标必须同时满足 `id = :commentId AND entry_id = :postId AND root_id IS NULL AND deleted_at IS NULL`。直接传入楼中楼 ID 时返回 404，禁止自动改挂到根评论。[已有评论加锁函数](../src/modules/interactions/repository/sql/comments/queries.ts) 也允许回复且使用共享锁，需单独实现一级评论的排他锁查询。
4. `PUT` 按目标和当前用户查询已有 Boost。内容相同直接返回原记录。内容变化时只更新 `body` 和 `updated_at`，保留 ID 和 `created_at`，满额时也可编辑。
5. 仅在 `PUT` 需要新增时，按目标执行 `COUNT(*)`。少于 300 条则插入，否则返回 `409 BOOST_LIMIT_REACHED`。撤回和管理删除走下节的 `DELETE` 路径，无需计数。
6. 提交事务后返回结果。事务内不做网络调用。互动不修改文章的 `version`、`updated_at`、评论更新时间或已有点赞、评论、回复计数。

联合唯一约束保证每人每个目标最多一条。**300 条上限由写入事务保证**，管理工具和导入脚本也要遵守相同的加锁与计数顺序。文章 Boost 写入可能与评论创建的共享锁竞争，上线后跟踪锁等待时间。

### 3.2 撤回、管理删除与父级可见性

- 本人撤回和管理员删除都执行 `DELETE ... RETURNING id`，事务提交后释放名额。Boost 表不保留删除历史，无需定期清理。
- 本人撤回按目标和当前用户 ID 删除。目标可见但本人没有记录时，返回 `{ removed: false }`。实际删除一条时返回 `{ removed: true }`。
- 管理员删除按目标和 Boost ID 同时限定。记录不存在、已删除或属于其他目标时返回 404。撤回后重发会生成新的 ID 和创建时间，旧 ID 无法删除新记录。
- 文章和评论沿用软删除。文章隐藏后，其自身和评论下的 Boost 都不可访问。一级评论隐藏后，仅隐藏该评论下的 Boost。读写、计数和预览均检查父级可见性，目标不可见时直接访问返回 404。
- 恢复父级后，仍在表中的 Boost 重新可见，已撤回或被管理员删除的 Boost 无法恢复。物理删除父级或作者时，外键级联删除关联记录。

## 4. HTTP 契约

以下是拟新增或扩展的接口。成功响应沿用 `{ data, meta }`，分页数据采用 `{ items, nextCursor }`。示例仅展示请求体或 `data` 内部字段。

### 4.1 分类、话题与搜索

| 请求 | 行为 |
| --- | --- |
| `GET /categories` | 公开，返回启用的分类，按 `position, slug` 升序排列，字段为 `id`、`slug`、`name`、`description` |
| `GET /hashtags?search=rea&limit=10` | 公开，返回话题联想数组，每项仅含 `name`。`limit` 默认 10，范围 1～20，不提供游标 |
| `GET /posts?category=tech` | 按分类 slug 精确筛选；slug 格式非法返回 400，格式合法但不存在时返回空列表 |
| `GET /posts?hashtag=java` | 按归一化话题精确匹配，排除仅标有 JavaScript 的文章；不存在的话题返回空列表 |
| `GET /posts?category=tech&hashtag=react` | 同时满足两个条件，仍按原发布时间游标分页 |
| `GET /posts?search=java` | 沿用标题、描述、作者名和话题的模糊搜索，可匹配 JavaScript |

`category`、`hashtag`、`search` 之间取交集。过滤条件变化时重置游标，续页时保留原条件。话题参数传裸名称，名称中的 `#` 和 `+` 要做 URL 编码。

话题联想仅展示至少被一篇已发布且未删除的文章使用的话题。`search` 缺省或去除前缀与空白后为空时返回 `[]`。其余输入按话题规则归一化，按字面值做不区分大小写的包含匹配，前缀命中优先，同组按 `normalized_name` 升序。用 `EXISTS` 检查可见性，首版省去文章数聚合和热门排序。编辑器从文章编辑响应读取当前文章已保存的话题。

`POST /me/posts` 创建草稿时可提交以下内容。

```json
{
  "title": "React 组件的状态管理",
  "categoryId": "cf034615-5ef7-4f71-b58e-f5383cb6a02f",
  "hashtags": ["React", "#Java", "人工智能"],
  "contentMd": "这篇文章讨论组件间如何共享状态。"
}
```

创建和编辑请求使用 `z.strictObject()`。旧字段 `tags` 或其他未知字段一律返回 400，即使同时传入了 `hashtags`。

`PATCH /me/posts/:id` 沿用 `version` 乐观锁。省略字段表示保留，`hashtags: []` 清空话题，`categoryId: null` 仅允许草稿清空分类。提交与当前值相同的 `categoryId` 视为未更换，不校验该分类是否仍启用。`POST /me/posts/:id/publish` 使用已保存的分类，缺失或停用时返回 400 并定位到 `categoryId`，该接口必须在写事务中完成发布和分类校验。

### 4.2 Boost 接口

下表的 `{target}` 可替换为 `/posts/:id` 或 `/posts/:id/comments/:commentId`。后者仅接受一级评论。

| 请求 | 权限与返回值 |
| --- | --- |
| `GET {target}/boosts` | 公开，返回该目标的 Boost 游标页 |
| `GET {target}/boost` | 登录，返回当前用户的 Boost 或 `null`，供编辑和判断满额时是否仍能修改 |
| `PUT {target}/boost` | 登录，提交 `{ "body": "码住" }`，创建或修改并返回 Boost |
| `DELETE {target}/boost` | 登录，撤回本人的 Boost，返回 `{ removed: boolean }`。重复撤回返回 `{ removed: false }` |
| `DELETE {target}/boosts/:boostId` | `admin` 或 `owner` 删除指定 Boost，返回 `{ id }`。记录不存在或不属于该目标时返回 404 |

建议的共享类型如下。实际契约以 Zod schema 和推导类型定义。日期在 mapper 中转换为 ISO 字符串，头像和昵称关联 `app.profiles`，复用 `postAuthorSchema`。

```ts
type Category = {
  id: string
  slug: string
  name: string
  description: string | null
}

type HashtagSuggestion = {
  name: string
}

type Boost = {
  id: string
  author: PostAuthor
  body: string
  createdAt: string
  updatedAt: string
}

type BoostPreview = {
  boostCount: number
  boostPreview: Boost[]
  boostsNextCursor: string | null
}
```

| 响应 | 新增或调整字段 |
| --- | --- |
| 文章列表 / 作者编辑 | `category`、`hashtags: string[]`、`boostCount`。草稿的 `category` 可为 `null` |
| 公开文章详情 | 含上述字段和 Boost 预览、续页游标；不含当前用户私人状态 |
| 一级评论 `CommentThread` | 增加 `BoostPreview` 的三个字段及 `viewerBoost: Boost \| null`。未登录或当前用户未 Boost 时为 `null`。原有 `repliesNextCursor` 独立保留 |
| 楼中楼 `Comment` | 保持原结构，无 Boost 字段 |

无 Boost 时返回 `0`、`[]` 和 `null`。文章的 `boostCount` 仅统计直接挂在文章上的记录。文章列表和详情沿用 [公开缓存](../src/modules/posts/controllers/public.ts)，禁止把本人状态混入公共响应。本人查询与写入响应使用 `Cache-Control: private, no-store`。评论列表沿用可选登录会话并返回 `viewerBoost`，不设置公共缓存；若以后启用公共缓存，必须保持访客响应与登录用户响应分离。客户端以写入结果更新本地状态，公共缓存过期前数量可能短暂滞后，最终容量由写事务判定。

### 4.3 失败行为

| HTTP | 场景 |
| --- | --- |
| 400 | UUID、游标、字段格式错误，创建或编辑时携带旧字段 `tags`，分类不可选，话题或 Boost 文本不合法 |
| 401 / 403 | 缺少有效登录态 / 无管理删除权限 |
| 404 | 文章不可见，评论已删除、跨文章或为楼中楼，管理删除目标不存在 |
| 409 | 新增 Boost 时名额已满，使用 `BOOST_LIMIT_REACHED`。原有文章编辑冲突继续用 `VERSION_CONFLICT` |
| 429 | 请求触发限流 |

在 [错误码契约](../packages/contracts/src/api.ts) 和 [HttpError](../src/core/http/error/http-error.ts) 增加明确的 409 映射。客户端遇到满额时保留已有用户的编辑、撤回入口。

## 5. 读取成本和运营策略

| 场景 | 首版建议 |
| --- | --- |
| 文章列表 | 只返回 Boost 总数 |
| 文章详情 | 最新 8 条和总数 |
| 一级评论 | 每条最新 3 条和总数 |
| 展开更多 | 默认每页 30 条，允许 1～50 条 |

- 以 `created_at DESC, id DESC` 排序。游标绑定目标类型和 ID，预览按上限多取一条判断是否有下一页。续页游标从最后一条已展示的记录生成。无更多记录时返回 `null`。
- 先分页选出本页一级评论，再参照 [回复预览](../src/modules/interactions/repository/sql/comments/queries.ts) 用 `LATERAL JOIN` 批量取得每条评论的有限预览，之后关联资料。避免每条评论分别发起查询，避免多表直接连接导致计数相乘。
- 首版按目标统计 Boost 条数，Drizzle 用 `.mapWith(Number)` 转换计数。暂不增加 Redis 热度或总数计数器、分布式锁或文章冗余计数字段。
- 输入框显示剩余字数，提供「码住」「学到了」「+1」等可编辑短语。达到上限时向新用户显示已满。已有 Boost 的用户仍可编辑，客户端通过文章的本人 Boost 接口和评论的 `viewerBoost` 判断。快捷短语与自定义文本走同一写入路径。若上线通知，按目标合并。
- 保留现有全局 IP 限流和 Guard 顺序。Boost 在会话验证通过后、进入数据库事务前按用户 ID 检查额度。文章与评论共用两组额度，创建和修改共计每分钟 10 次，本人撤回每分钟 20 次。计数键只包含操作组和用户 ID，跨路由、跨目标累计。读取和管理删除沿用全局限流。
- 上线后观察评论与 Boost 占比、每次阅读的查询数、响应体积、P95 延迟、锁等待和满额率。若出现频繁撤回再发以刷新排序的行为，再评估是否增加冷却时间。

## 6. 代码落点

| 位置 | 职责 |
| --- | --- |
| [数据库 Schema](../src/db/schema/app/index.ts) | 新增 `categories.ts`、`entry-boosts.ts`、`comment-boosts.ts`，更新 `entries.ts`、导出及 `appSchema`；将 `tags.ts` 重命名为 `hashtags.ts`，使用 `hashtags`、`entry_hashtags` 表名 |
| [文章契约](../packages/contracts/src/posts.ts) | 分类、话题、写入参数和精确筛选。公开查询参数与作者列表按实际支持的字段区分 |
| [互动契约](../packages/contracts/src/interactions.ts) | Boost 文本、写入、分页、预览和一级评论扩展（含 `viewerBoost`）。将共用的作者和预览 schema 放入无循环依赖的契约文件后按原入口导出 |
| [文章模块](../src/modules/posts/repository/repository.ts) | 分类选择、话题归一化、事务保存、发布事务校验、精确筛选和公开预览 |
| [互动模块](../src/modules/interactions/module.ts) | 新增 `controllers/boosts.ts` 和 `services/boosts.ts`，两类目标共享服务和响应映射，仓储按目标使用固定表和锁查询 |
| [评论服务](../src/modules/interactions/services/comments.ts) | 批量装配一级评论 Boost 预览和当前用户的 `viewerBoost`，保留现有回复分页逻辑 |
| [互动模块](../src/modules/interactions/module.ts) 下的 `boosts/` 限流逻辑 | 在认证后检查用户额度，复用现有[限流存储](../src/infra/rate-limit/options.ts)，保留[全局 Guard 顺序](../src/module.ts) |
| [错误码契约](../packages/contracts/src/api.ts) 与 [HTTP 错误](../src/core/http/error/http-error.ts) | 增加 `BOOST_LIMIT_REACHED` 及对应 409 工厂和映射 |

控制器用 `@SerializeOptions({ schema })`。服务处理权限和业务错误，仓储控制事务。读写 SQL 分别放入 `repository/sql/` 下的 `queries.ts` 和 `mutations.ts`，Boost 专用 SQL 放在互动模块的 `repository/sql/boosts/`。纯转换放在对应模块的 `mapper.ts`。共享类型通过 `@chanyuxi/blog-contracts` 的包导出使用。

## 7. 迁移与发布

当前没有需要保留的用户数据，也没有旧客户端兼容期，采用一次性结构和接口切换：

1. **生成最终结构迁移。** 用 `pnpm db:generate` 生成新增 `categories`、`entry_boosts`、`comment_boosts`、`entries.category_id`、发布必填检查及分类索引的迁移；将空的 `tags`、`entry_tags` 替换为 `hashtags`、`entry_hashtags`（可重命名或删除空表后重建，不修改已发布的旧迁移 SQL）。审查后用 `pnpm db:migrate` 执行。
2. **初始化分类。** 用幂等 seed 脚本或迁移按确定的 `slug` 初始化系统分类，发布前确认至少存在一个启用分类。无需历史文章归类，也无“未分类”兜底数据。
3. **直接切换 API 与客户端。** 创建和编辑使用 `categoryId` 与 `hashtags`，发布时校验已保存的分类，列表筛选使用 `category` 与 `hashtag`。移除旧 `tags` 字段，API、共享契约和前端编辑器同步上线。
4. **发布检查。** 更新 README、通过 `pnpm changeset` 记录变更并执行 `pnpm check`。发布前备份数据库，发布后验证分类 seed、发布约束和空表替换结果。回滚时回退代码并执行反向迁移或恢复备份即可，不涉及历史数据映射。

## 8. 验收清单

在 `test/unit/` 下镜像功能目录编写 Vitest 单元测试，在 [HTTP 场景](../test/e2e/app.e2e-spec.ts) 验证授权与序列化，在 [PostgreSQL 场景](../test/e2e/postgres.e2e-spec.ts) 使用独立连接验证事务和约束。

- [ ] 草稿可无分类，发布缺少分类或选择停用分类失败并定位到 `categoryId`。停用分类的历史文章仍可读、可按 slug 筛选，已发布文章不能清空分类；编辑已停用分类文章时提交相同 `categoryId` 可成功。
- [ ] `#React` 和 `react` 去重，中文、`C#`、`C++`、`.NET` 保留。超过 8 个话题、单个超长或含换行、控制字符返回 400。创建或编辑时单传 `tags`、同时传 `tags` 和 `hashtags` 均返回 400。
- [ ] 精确搜索 `java` 排除仅带 `JavaScript` 的文章，组合筛选和翻页无重复，未知话题返回空列表。联想空输入返回 `[]`，有输入时前缀优先、遵守数量限制且每项仅含 `name`，不泄露草稿或已删除文章独有话题。
- [ ] 文章、一级评论可提交。楼中楼、跨文章引用、草稿、已删除目标在读写路径均返回 404；管理删除错误目标或不存在/已删除 Boost 返回 404，越权删除失败。
- [ ] 空白、换行、控制字符和 17 个码点被拒绝，16 个码点及合法 Emoji 可提交；数据库约束拒绝非法文本。相同用户并发重试后只保留一条记录。
- [ ] 分别对文章与一级评论测试 299 条存量下 10 个不同新用户并发提交。仅 1 个成功，其余 9 个返回 409，最终表内该目标恰有 300 条。其他目标不受影响。
- [ ] 满额时可编辑、撤回和管理删除。释放一个名额后仅可补入一条。编辑不刷新排序，互动不改变文章版本号和普通评论数。重复撤回返回 `{ removed: false }`。
- [ ] 本人撤回和管理员删除后，数据库中均查不到原记录。重发获得新 ID，旧 ID 不影响新记录。父级软删除隐藏现存 Boost，恢复父级不会找回已物理删除的 Boost。
- [ ] 预览分别限制为 8 条和 3 条，同时间记录可稳定续页。评论列表查询次数不随每页评论数线性增加，`viewerBoost` 对登录用户正确、游客为 `null`，文章公共缓存不含当前用户私人状态。
- [ ] 同一用户跨文章和评论累计 10 次 `PUT` 后，第 11 次返回 429。本人撤回独立计数，第 21 次返回 429。在全局 IP 限额内，同一 IP 的其他用户仍可写入。未登录写入返回 401。
- [ ] 在空库执行最终迁移与分类 seed，确认发布约束、话题表替换和物理删除级联均正常，并验证反向迁移或备份恢复流程。
