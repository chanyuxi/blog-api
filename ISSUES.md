以下问题须同步改项目同类问题：

- 像 `@Inject(SiteStatsService) private readonly stats: SiteStatsService,` stat 应该改为 siteStatsService，命名要规范
- interface 类建议统一移到 interface.ts 文件下定义， 并且方法要带上注释
- 应该有类文件专门存放 upsertDaily 这类操作 sql 的函数，如 src\modules\posts\repository\queries.ts (或许该换一种名字？)
- BlogDatabase 这类命名不如直接改为 Database，Blog 描述冗余了
- xxx.[controller/repository/...].ts 这类文件我也建议直接改为 [controller/repository/...].ts，虽然有违 Nestjs 传统，但我认为更简练，目录名称已经说明了模块