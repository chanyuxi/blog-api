# Blog API

个人博客后端，使用 NestJS、TypeScript、PostgreSQL、Drizzle ORM 和 Redis。

待实施的功能见[文章分类、话题与 Boost 设计方案](docs/post-categories-hashtags-boosts.md)。

## 从请求找到代码

先按路由找到业务模块，再从 `controllers/` 找到 `services/` 下的同名文件。涉及数据库时，继续看 `repository/` 和其中的 `sql/`。所有路由都以 `/api` 开头，下表省略此前缀。

| 路由 | 入口 | 相关逻辑 |
| --- | --- | --- |
| `/posts`、`/posts/:id` | [公开文章](src/modules/posts/controllers/public.ts) | [搜索和分页](src/modules/posts/repository/sql/queries.ts) · [渲染缓存](src/modules/posts/rendering/render.ts) |
| `/me/posts`、`/me/posts/:id`、`/me/posts/:id/publish` | [作者管理](src/modules/posts/controllers/author.ts) | [编辑权限和版本](src/modules/posts/services/author.ts) · [保存事务](src/modules/posts/repository/repository.ts) |
| `/posts/:id/comments`、`/posts/:id/comments/:commentId` | [评论](src/modules/interactions/controllers/comments.ts) | [回复与删除权限](src/modules/interactions/services/comments.ts) |
| `/posts/:id/comments/:commentId/replies`、`/posts/:id/comments/:commentId/like` | [回复分页与评论点赞](src/modules/interactions/controllers/comments.ts) | [回复预览与点赞状态](src/modules/interactions/repository/sql/comments/queries.ts) |
| `/posts/:id/like` | [文章点赞](src/modules/interactions/controllers/post-likes.ts) | [点赞和取消](src/modules/interactions/repository/sql/post-likes/mutations.ts) |
| `/site/likes`、`/site/views`、`/site/stats` | [全站统计](src/modules/site-stats/controllers/stats.ts) | [Redis 缓冲](src/modules/site-stats/metrics/store.ts) · [按日累加](src/modules/site-stats/repository/sql/mutations.ts) |
| `/me`、`/me/profile` | [个人资料](src/modules/user-profiles/controllers/profile.ts) | [头像上传和清理](src/modules/user-profiles/avatar/storage.ts) |
| `/auth/*` | [Better Auth 挂载点](src/core/bootstrap/auth-handler.ts) | [认证配置](src/modules/auth/factory.ts) · [会话校验](src/modules/auth/session/guard.ts) |
| `/chat` | [聊天](src/modules/chat/controllers/chat.ts) | [上下文裁剪](src/modules/chat/completion/context.ts) · [NDJSON 输出](src/modules/chat/completion/stream.ts) |
| `/health/live`、`/health/ready` | [健康检查](src/modules/health/controllers/health.ts) | [PostgreSQL 和 Redis 探测](src/modules/health/services/health.ts) |

## 文章地址与个人资料

文章详情、评论、点赞和作者管理都使用文章的 UUID。客户端从文章列表或创建响应中读取 `id`，用 [postIdSchema](packages/contracts/src/posts.ts) 校验。标题可以重复，修改标题不会改变地址。公开读取和互动仅限已发布且未删除的文章。ID 格式无效时返回 400，文章不存在或不可见时返回 404。

PostgreSQL 在插入 `auth.user` 时通过 [触发器](drizzle/0002_post_ids_and_user_profiles.sql) 在同一事务中创建 `app.profiles`。初始昵称取自去除首尾空白的用户名，角色默认为 `user`。此时 `profile_completed_at` 为空，`GET /me` 返回的 `profile.isProfileInitialized` 为 `false`。成功调用 `PUT /me/profile` 后才完成资料设置。发文、评论不写入个人资料，删除账号会级联删除资料。

### 评论、回复和点赞

- 登录后向 `POST /posts/:id/comments` 提交 `{ body }` 发表一级评论，提交 `{ body, replyToId }` 回复同一篇文章下的任意可见评论。服务端确定所属一级评论 `rootId`。直接回复一级评论时 `replyTo.id === rootId`，回复其他人时可用 `replyTo.author` 显示被回复者。
- `GET /posts/:id/comments` 按时间倒序返回一级评论。每条包含可见回复总数 `replyCount`、最早的 3 条回复 `replies` 和后续游标 `repliesNextCursor`，无后续回复时游标为 `null`。
- 用 `GET /posts/:id/comments/:rootId/replies?cursor=…&limit=20` 继续加载该串。首次续页传 `repliesNextCursor`，之后传上页的 `nextCursor`。省略游标会从最早的回复开始。每串独立分页，`limit` 范围为 1 至 50。
- 对任意可见评论调用 `PUT /posts/:id/comments/:commentId/like` 点赞，`DELETE` 同一路径取消点赞。重复操作不会重复计数。两种操作均需登录，返回 `{ likeCount, liked }`。评论和回复列表公开可读，游客的 `liked` 始终为 `false`。
- 删除一级评论隐藏整个评论串，删除回复只隐藏该条。保留下来的回复若 `rootId` 有值且 `replyTo` 为 `null`，可显示「原评论已删除」。

### 从旧版本升级

[迁移 0005](drizzle/0005_comment_replies_and_likes.sql) 将 `parent_id` 改名为 `root_id`，为历史回复补齐 `reply_to_id` 并创建评论点赞表。客户端升级[互动契约](packages/contracts/src/interactions.ts)后，创建回复时把 `parentId` 改为 `replyToId`，读取时使用 `rootId` 和 `replyTo`，按上面的方式加载剩余回复。旧参数会返回 400。

[迁移 0004](drizzle/0004_post_only_entry_kind.sql) 将 `app.entries.kind` 限定为 `post`。升级前用
`SELECT kind, count(*) FROM app.entries WHERE kind <> 'post' GROUP BY kind;`
检查旧数据。若有诗词、更新日志或生活记录（含软删除记录），迁移会停止。请先备份并迁出这些记录及关联数据，再重试。文章正文内的 `:::poetry` 排版语法仍可使用。

[迁移 0002](drizzle/0002_post_ids_and_user_profiles.sql) 会删除文章的 `slug` 列及相关约束和索引，为缺少资料的用户补建记录，保留已有资料、角色和完成时间。文章 ID 和互动关联不变。旧地址不会自动跳转。

升级前备份数据库。如需保留外部链接，请在迁移前导出未删除文章的旧地址与 ID 映射。停止旧版 API，执行 `pnpm db:migrate`，再启用新版 API 和使用新版契约的客户端。创建、编辑和读取文章均只需使用[新版契约](packages/contracts/src/posts.ts)中的字段。

## 模块内怎么分工

每个业务模块放在 `src/modules/<模块名>/`。所有 NestJS 路由入口都在模块的 `controllers/` 下，即使只有一个控制器也遵循这个约定。比如作者管理从 [controllers/author.ts](src/modules/posts/controllers/author.ts) 进入 [services/author.ts](src/modules/posts/services/author.ts)。Better Auth 直接挂载原生处理器，会话装饰器和守卫放在 [auth/session/](src/modules/auth/session)。

| 要找什么 | 看哪个文件 |
| --- | --- |
| 注册控制器、提供者和跨模块依赖 | `module.ts` |
| 路由、参数校验、HTTP 状态码 | `controllers/<功能>.ts`，请求与响应的 Zod 定义见 [packages/contracts/src](packages/contracts/src) |
| 权限、业务规则、调用顺序 | `services/<功能>.ts` |
| 模块内部数据结构、依赖方法及其返回约定 | `interface.ts`，方法注释说明空结果、冲突、幂等性等调用方需要知道的行为 |
| 事务边界、数据库操作顺序、结果组装 | 单个仓储用 `repository/repository.ts`，多个仓储用 `repository/<功能>.ts` |
| 读查询、筛选条件、排序和 Drizzle 字段选择 | `repository/sql/queries.ts` |
| 写操作及其需要的锁 | `repository/sql/mutations.ts` |
| 业务记录转 HTTP 响应 | `mapper.ts`，按目标类型命名，如 `toPostSummary` |
| 写入后组装内部记录 | 对应功能目录下的 `records.ts`，如 [posts/author/records.ts](src/modules/posts/author/records.ts) |

公开文章和作者管理共用文章仓储。互动模块的评论和文章点赞各有仓储，分别使用 `repository/sql/comments/` 和 `repository/sql/post-likes/` 下的查询和写入逻辑。两者共用的[已发布文章查询](src/modules/interactions/repository/sql/queries.ts)放在上一层。评论点赞归评论功能。

辅助逻辑留在所属模块。单个文件可直接放在模块根目录，如 `posts/tags.ts`。多个文件共同实现一项功能时，按功能归组，如 [文章渲染](src/modules/posts/rendering)、[聊天生成](src/modules/chat/completion)和[头像处理](src/modules/user-profiles/avatar)。跨模块共用的分页逻辑放在 `src/shared/pagination`。

只创建需要的文件。类名保留业务含义，注入字段用对应类名的首字母小写形式，如 `SiteStatsService → siteStatsService`。自定义注入标识用 `_TOKEN` 后缀。数据库和事务类型从 [@/db](src/db/index.ts) 导入，表定义见 [src/db/schema](src/db/schema)。

### 新增游标分页列表

文章、顶层评论和回复列表都返回 `{ items, nextCursor }`。客户端保留原筛选条件，把 `nextCursor` 原样传给下一次请求的 `cursor`，收到 `null` 时停止。评论回复不占用顶层分页名额。

1. 从 [`@chanyuxi/blog-contracts/pagination`](packages/contracts/src/pagination.ts) 导入 `cursorPageQuerySchema` 和 `cursorPageSchema`，按需扩展筛选字段。
2. 参照[文章游标](src/modules/posts/pagination.ts)，用 `createDateCursor` 按降序优先级列出时间字段。它会追加唯一的 `id`，用于区分时间相同的记录。
3. 在服务中调用 [`paginate`](src/shared/pagination/paginate.ts)，将 `fetch(take, after)` 的参数传给仓储。SQL 用 [`descendingPage` 或 `ascendingPage`](src/shared/pagination/condition.ts) 同时生成翻页条件和排序，直接使用 `.limit(take)`。公共函数已计入判断下一页所需的额外一条记录。

## 请求怎么走

[main.ts](src/main.ts) 创建应用，[根模块](src/module.ts) 注册业务模块和全局处理器。[configureApp](src/core/bootstrap/configure-app.ts) 设置前缀、安全策略、请求标识与来源检查。Better Auth 在 JSON 解析前接管 `/api/auth/*`。

普通请求先经过限流和会话检查，再由[校验管道](src/core/http/pipe/validate.ts)校验声明了规则的参数。NestJS 按 `@SerializeOptions` 指定的 Zod 契约校验 JSON 响应并过滤多余字段，再由[拦截器](src/core/http/interceptor/api-envelope.ts)包装成 `{ data, meta }`。异常由[过滤器](src/core/http/filter/api-exception.ts)转换成 `{ error, meta }`。聊天成功时直接返回 NDJSON 流。

控制器使用 Nest 原生路由装饰器和默认成功状态码。`@Post()` 返回 `201 Created`，包括发布文章、更新计数和聊天。GET、PUT、PATCH、DELETE 返回 `200 OK`。

### 跟一次文章保存

1. [PATCH /api/me/posts/:id](src/modules/posts/controllers/author.ts) 取得当前用户、文章 ID 和请求体。
2. [AuthorPostsService.update](src/modules/posts/services/author.ts) 校验编辑权限和版本，用 [buildPatch](src/modules/posts/author/patch.ts) 提取变化。没有变化时直接返回。
3. [PostsRepository.update](src/modules/posts/repository/repository.ts) 在事务中调用 [updateEntry](src/modules/posts/repository/sql/mutations.ts)。写入时再次匹配版本，避免覆盖并发修改。匹配成功后按需更新渲染缓存和标签，冲突时服务返回 409。

### 跟一次全站点赞

[POST /api/site/likes](src/modules/site-stats/controllers/stats.ts) → [incrementSiteLikes](src/modules/site-stats/services/stats.ts) → [SiteMetricsStore.increment](src/modules/site-stats/metrics/store.ts)。

- Redis 可用时，先更新实时总数和待写入的每日增量。定时任务通过 [applyPending](src/modules/site-stats/repository/repository.ts) 在同一事务内按日写入。失败时尝试把增量放回 Redis。
- Redis 未启用或写入失败时，直接调用 `addDaily` 并读取 PostgreSQL 总数。两条路径共用 [upsertDaily](src/modules/site-stats/repository/sql/mutations.ts)。

单元测试按源码路径放在 [test/unit](test/unit)，HTTP 场景放在 [test/e2e](test/e2e)。使用 Node.js 24 和 pnpm 12，运行 `pnpm check` 做完整检查。

运行 [PostgreSQL 迁移测试](test/e2e/postgres.e2e-spec.ts) 时，将 `TEST_DATABASE_URL` 环境变量指向独立空测试库，再执行 `pnpm test:e2e` 或 `pnpm check`。测试在事务中执行迁移和数据校验，结束时回滚。未设置该变量时，本地跳过数据库测试，仍运行 HTTP 测试。
