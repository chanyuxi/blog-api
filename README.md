# Blog API

个人博客后端，使用 NestJS、TypeScript、PostgreSQL、Drizzle ORM 和 Redis。

## 从请求找到代码

先按路由找到业务目录，再沿着 `controller.ts → service.ts → repository.ts → sql/` 跟进。所有路由都以 `/api` 开头，下表省略此前缀。

| 路由 | 入口 | 相关逻辑 |
| --- | --- | --- |
| `/posts`、`/posts/:id` | [公开文章](src/modules/posts/public/controller.ts) | [搜索和分页](src/modules/posts/sql/queries.ts) · [渲染缓存](src/modules/posts/render.ts) |
| `/me/posts`、`/me/posts/:id`、`/me/posts/:id/publish` | [作者管理](src/modules/posts/author/controller.ts) | [编辑权限和版本](src/modules/posts/author/service.ts) · [保存事务](src/modules/posts/repository.ts) |
| `/posts/:id/comments`、`/posts/:id/comments/:commentId` | [评论](src/modules/interactions/comments/controller.ts) | [回复与删除权限](src/modules/interactions/comments/service.ts) |
| `/posts/:id/like` | [文章点赞](src/modules/interactions/likes/controller.ts) | [点赞和取消](src/modules/interactions/likes/sql/mutations.ts) |
| `/site/likes`、`/site/views`、`/site/stats` | [全站统计](src/modules/site-stats/controller.ts) | [Redis 缓冲](src/modules/site-stats/metrics/store.ts) · [按日累加](src/modules/site-stats/sql/mutations.ts) |
| `/me`、`/me/profile` | [个人资料](src/modules/user-profiles/controller.ts) | [头像上传和清理](src/modules/user-profiles/avatar/storage.ts) |
| `/auth/*` | [Better Auth 挂载点](src/core/bootstrap/auth-handler.ts) | [认证配置](src/modules/auth/factory.ts) · [会话校验](src/modules/auth/session/guard.ts) |
| `/chat` | [聊天](src/modules/chat/controller.ts) | [上下文裁剪](src/modules/chat/context.ts) · [NDJSON 输出](src/modules/chat/stream.ts) |
| `/health/live`、`/health/ready` | [健康检查](src/modules/health/controller.ts) | [PostgreSQL 和 Redis 探测](src/modules/health/service.ts) |

## 文章地址与个人资料

文章详情、评论、点赞和作者管理都使用文章的 UUID。客户端从文章列表或创建响应中读取 `id`，用 [postIdSchema](packages/contracts/src/posts.ts) 校验。标题可以重复，修改标题不会改变地址。公开读取和互动仅限已发布且未删除的文章。ID 格式无效时返回 400，文章不存在或不可见时返回 404。

PostgreSQL 在插入 `auth.user` 时通过 [触发器](drizzle/0002_post_ids_and_user_profiles.sql) 在同一事务中创建 `app.profiles`。初始昵称取自去除首尾空白的用户名，角色默认为 `user`。此时 `profile_completed_at` 为空，`GET /me` 返回的 `profile.isProfileInitialized` 为 `false`。成功调用 `PUT /me/profile` 后才完成资料设置。发文、评论不写入个人资料，删除账号会级联删除资料。

### 从旧版本升级

[迁移 0002](drizzle/0002_post_ids_and_user_profiles.sql) 会删除文章的 `slug` 列及相关约束和索引，为缺少资料的用户补建记录，保留已有资料、角色和完成时间。文章 ID 和互动关联不变。旧地址不会自动跳转。

升级前备份数据库。如需保留外部链接，请在迁移前导出未删除文章的旧地址与 ID 映射。停止旧版 API，执行 `pnpm db:migrate`，再启用新版 API 和使用新版契约的客户端。创建、编辑和读取文章均只需使用[新版契约](packages/contracts/src/posts.ts)中的字段。

## 模块内怎么分工

目录标明业务，文件名标明职责。文章的 `author/` 和 `public/` 分别放各自的控制器和服务，共用上层的接口和仓储。评论与点赞各有仓储，共用[已发布文章查询](src/modules/interactions/sql/queries.ts)。

| 要找什么 | 看哪个文件 |
| --- | --- |
| 注册控制器、提供者和跨模块依赖 | `module.ts` |
| 路由、参数校验、HTTP 状态码 | `controller.ts`，请求与响应的 Zod 定义见 [packages/contracts/src](packages/contracts/src) |
| 权限、业务规则、调用顺序 | `service.ts` |
| 模块内部数据结构、依赖方法及其返回约定 | `interface.ts`，方法注释说明空结果、冲突、幂等性等调用方需要知道的行为 |
| 事务边界、数据库操作顺序、结果组装 | `repository.ts` |
| 读查询、筛选条件和排序 | `sql/queries.ts` |
| 写操作及其需要的锁 | `sql/mutations.ts` |
| 查询行转业务记录、业务记录转 HTTP 响应 | 分别看 `sql/projection.ts` 和 `mapper.ts` |

只创建需要的文件。类名保留业务含义，注入字段用对应类名的首字母小写形式，如 `SiteStatsService → siteStatsService`。自定义注入标识用 `_TOKEN` 后缀。数据库和事务类型从 [@/db](src/db/index.ts) 导入，表定义见 [src/db/schema](src/db/schema)。

### 新增游标分页列表

文章和顶层评论都返回 `{ items, nextCursor }`。客户端保留原筛选条件，把 `nextCursor` 原样传给下一次请求的 `cursor`，收到 `null` 时停止。评论回复不占用顶层分页名额。

1. 从 [`@chanyuxi/blog-contracts/pagination`](packages/contracts/src/pagination.ts) 导入 `cursorPageQuerySchema` 和 `cursorPageSchema`，按需扩展筛选字段。
2. 参照[文章游标](src/modules/posts/pagination.ts)，用 `createDateCursor` 按降序优先级列出时间字段。它会追加唯一的 `id`，用于区分时间相同的记录。
3. 在服务中调用 [`paginate`](src/shared/pagination/paginate.ts)，将 `fetch(take, after)` 的参数传给仓储。SQL 用 [`descendingPage`](src/shared/pagination/condition.ts) 同时生成翻页条件和排序，直接使用 `.limit(take)`。公共函数已计入判断下一页所需的额外一条记录。

## 请求怎么走

[main.ts](src/main.ts) 创建应用，[根模块](src/module.ts) 注册业务模块和全局处理器。[configureApp](src/core/bootstrap/configure-app.ts) 设置前缀、安全策略、请求标识与来源检查。Better Auth 在 JSON 解析前接管 `/api/auth/*`。

普通请求先经过限流和会话检查，再由[校验管道](src/core/http/pipe.ts)校验声明了规则的参数。成功响应由[拦截器](src/core/http/interceptor.ts)包装成 `{ data, meta }`，异常由[过滤器](src/core/http/filter.ts)转换成 `{ error, meta }`。聊天成功时直接返回 NDJSON 流。

控制器使用 Nest 原生路由装饰器和默认成功状态码。`@Post()` 返回 `201 Created`，包括发布文章、更新计数和聊天。GET、PUT、PATCH、DELETE 返回 `200 OK`。

### 跟一次文章保存

1. [PATCH /api/me/posts/:id](src/modules/posts/author/controller.ts) 取得当前用户、文章 ID 和请求体。
2. [AuthorPostsService.update](src/modules/posts/author/service.ts) 校验编辑权限和版本，用 [buildPatch](src/modules/posts/author/patch.ts) 提取变化。没有变化时直接返回。
3. [PostsRepository.update](src/modules/posts/repository.ts) 在事务中调用 [updateEntry](src/modules/posts/sql/mutations.ts)。写入时再次匹配版本，避免覆盖并发修改。匹配成功后按需更新渲染缓存和标签，冲突时服务返回 409。

### 跟一次全站点赞

[POST /api/site/likes](src/modules/site-stats/controller.ts) → [incrementSiteLikes](src/modules/site-stats/service.ts) → [SiteMetricsStore.increment](src/modules/site-stats/metrics/store.ts)。

- Redis 可用时，先更新实时总数和待写入的每日增量。定时任务通过 [applyPending](src/modules/site-stats/repository.ts) 在同一事务内按日写入。失败时尝试把增量放回 Redis。
- Redis 未启用或写入失败时，直接调用 `addDaily` 并读取 PostgreSQL 总数。两条路径共用 [upsertDaily](src/modules/site-stats/sql/mutations.ts)。

单元测试按源码路径放在 [test/unit](test/unit)，HTTP 场景放在 [test/e2e](test/e2e)。使用 Node.js 24 和 pnpm 12，运行 `pnpm check` 做完整检查。

运行 [PostgreSQL 迁移测试](test/e2e/postgres.e2e-spec.ts) 时，将 `TEST_DATABASE_URL` 环境变量指向独立空测试库，再执行 `pnpm test:e2e` 或 `pnpm check`。测试在事务中执行迁移和数据校验，结束时回滚。未设置该变量时，本地跳过数据库测试，仍运行 HTTP 测试。
