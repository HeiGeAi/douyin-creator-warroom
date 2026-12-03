# v1.5 P0 数据模型说明

本版把原来的「一条视频一行」升级为「一个作品挂多条平台发布记录」，同时保留 `DY_DATA.videos` 作为发布记录层，减少对现有三视图、榜单与 CSV 补录的破坏。演示数据为 120 个作品、300 条发布记录、897 条快照，覆盖五个平台。

## 顶层结构

```json
{
  "meta": { "schemaVersion": "1.5.0-p0", "platforms": ["douyin", "xhs", "channels", "bilibili", "kuaishou"], "fetchedAt": 1797040800000 },
  "works": [],
  "videos": [],
  "snapshots": [],
  "metricDict": {}
}
```

关系为 `work` 1 对多 `video` 1 对多 `snapshot`，`metricDict` 独立。`videos` 继续保留原有字段，浏览器端把最新快照镜像回顶层，旧视图不需要改读取路径。

## work

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| work_id | string | 作品编号，例如 W0001 |
| title | string | 统一标题，取首发标题 |
| first_at | number | 最早发布时间，秒级时间戳 |
| content_type | string | 口播、教程、实测、图文、其他 |
| topic_tags | array | 题材标签 |
| dur | number | 成片时长，毫秒 |
| cover_hash | string | 64 位封面感知哈希，允许为空 |
| status | string | active、archived、merged |
| merged_into | string | 被并入哪个作品 |

## video

在原 `id`、`t`、`title`、`desc`、`dur`、`view`、`c2`、`c5`、`comp`、`avg`、`prop`、`like`、`cmt`、`fav`、`shr`、`sub`、`unsub`、`home`、`fan` 基础上增加：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| post_id | string | 发布记录编号，例如 P0001 |
| work_id | string | 所属作品 |
| platform | string | douyin、xhs、channels、bilibili、kuaishou、other |
| sync_group | string | 同步发布组编号，可空 |
| status | string | published、private、deleted |
| is_original | boolean | 是否原创或首发 |

平台没有的指标一律写 `null`，不写 `0`。

## snapshot

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| snapshot_id | string | 快照编号 |
| post_id | string | 所属发布记录 |
| checkpoint | string | T24h、T72h、T7d |
| captured_at | number | 采集时间，秒级时间戳 |
| view / c2 / c5 / comp / avg / like / cmt / fav / shr / sub / home | number 或 null | 指标值 |

默认展示最新快照。体检卡允许切 T24h、T72h、T7d。现有三视图默认读最新快照。兼容层保留旧字段语义：`c2` 为 2 秒跳出率，体检卡的「2 秒留住」按 `1 - c2` 计算；`c5` 为 5 秒完播率，`comp` 为完播率。

## metricDict

键为平台键，值为指标口径对象：

```json
{
  "douyin": {
    "c5": {
      "metric_key": "c5",
      "display_name": "5 秒完播率",
      "definition": "5 秒完播人数 / 播放人数",
      "unit": "rate",
      "comparable": 0,
      "note": "各平台完播定义不同，不跨平台直接比"
    }
  }
}
```

`comparable` 为 `0` 或 `1`。比率类指标跨平台全部为 `0`，界面标灰；播放量只按平台并列，不做求和；涨粉只观察方向，不跨平台相加。

## 兼容策略

- 读取到旧版扁平 `videos` 时，前端按 `work_id` 缺失自动补一个作品，`platform` 默认 `douyin`，`post_id` 递增。
- CSV 导入没有 `work_id` 时，同样自动建作品，不因缺字段报错。
- 新增 `works`、`snapshots`、`metricDict` 后，旧三视图、KPI、榜单、爆款基因、CSV 补录、复盘简报、纯净模式仍读取原有字段。
