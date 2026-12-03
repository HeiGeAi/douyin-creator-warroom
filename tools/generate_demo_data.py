#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 v1.5 P0 多平台合成演示数据（可重复运行，零依赖）。

输出：
  data/douyin.json   完整数据（meta / works / videos / snapshots / metricDict）
  data/app-data.js   浏览器入口，window.DY_DATA = ...
所有账号、标题、ID、链接均为合成演示，不含真实信息。
"""
import json
import os
import random
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CST = timezone(timedelta(hours=8))
NOW = datetime(2026, 12, 12, 10, 0, tzinfo=CST)
RNG = random.Random(20261212)

PLATFORMS = {
    "douyin": {"name": "抖音", "color": "#111827", "base": 1.00},
    "xhs": {"name": "小红书", "color": "#E11D48", "base": 0.52},
    "channels": {"name": "视频号", "color": "#07C160", "base": 0.72},
    "bilibili": {"name": "B站", "color": "#2563EB", "base": 0.58},
    "kuaishou": {"name": "快手", "color": "#D97706", "base": 0.66},
}
PLATFORM_ORDER = ["douyin", "xhs", "channels", "bilibili", "kuaishou"]

CONTENT_TYPES = ["口播", "教程", "实测", "图文", "其他"]
TOPIC_POOL = [
    "多平台发布口径", "一条作品发五个平台", "播放量重复计算", "平台排名失真",
    "作品层与发布记录", "同步发布冲突", "发布日历复盘", "单条体检分位",
    "把播放拆到平台看", "平台贡献环", "封面感知哈希", "二小时与七天快照",
    "内容复用与错峰发布", "主平台首发策略", "跨平台比率不可比", "数据口径字典",
    "同一作品的平台差异", "账号复盘工作流", "爆款基因对照", "发布节奏与断更",
    "演示数据生成器", "互动率平台差异", "涨粉效率对比", "图文与视频双轨",
    "标题相似度归并", "作品合并审计", "快照补录", "日历撞车提示",
    "抖音小红书视频号", "B站与快手分发", "真实数字与规则诊断", "本地离线演示",
]
TITLE_TEMPLATES = [
    "{topic}：我拿 120 个作品跑了一遍（演示）",
    "{topic}，三个数字就能看明白（演示）",
    "别急着发：{topic}的五个坑（演示）",
    "{topic}实测，数据不会说谎（演示）",
    "用一条片子讲透{topic}（演示）",
    "{topic}到底怎么算，现场拆给你看（演示）",
    "我把{topic}做成了一张表（演示）",
    "{topic}之后，排名为什么变了（演示）",
    "同一作品多平台发布，{topic}怎么记（演示）",
    "{topic}：先看口径，再谈好坏（演示）",
]

METRIC_DICT = {
    "douyin": {
        "view": ("播放量", "播放人数，创作者后台 view_count", "count", 1, "仅作平台内比较"),
        "c2": ("2 秒跳出率", "2 秒内划走人数 / 播放人数", "rate", 0, "各平台留存口径不同，不跨平台直接比"),
        "c5": ("5 秒完播率", "5 秒完播人数 / 播放人数", "rate", 0, "各平台完播口径不同，不跨平台直接比"),
        "comp": ("完播率", "完整看完人数 / 播放人数", "rate", 0, "各平台完播口径不同，不跨平台直接比"),
        "avg": ("平均观看秒数", "总观看时长 / 播放人数", "second", 0, "观看时长定义不同，不跨平台直接比"),
        "like": ("点赞", "点赞次数", "count", 1, "互动权重各平台不同"),
        "cmt": ("评论", "评论次数", "count", 1, "互动权重各平台不同"),
        "fav": ("收藏", "收藏次数", "count", 1, "互动权重各平台不同"),
        "shr": ("分享", "分享次数", "count", 1, "互动权重各平台不同"),
        "sub": ("新增粉丝", "关注转化人数", "count", 0, "只观察方向，不跨平台相加"),
        "home": ("主页访问", "主页访问次数", "count", 1, "仅作平台内参考"),
    },
    "xhs": {
        "view": ("阅读量", "笔记阅读次数，曝光不等于阅读", "count", 1, "仅作平台内比较"),
        "c2": ("2 秒跳出率", "该平台无统一 2 秒留存口径", "rate", 0, "平台无此指标，不比较"),
        "c5": ("5 秒完播率", "该平台无统一完播口径，只有阅读时长", "rate", 0, "平台无此指标，不比较"),
        "comp": ("完播率", "该平台无统一完播口径，只有阅读时长", "rate", 0, "平台无此指标，不比较"),
        "avg": ("平均阅读秒数", "总阅读时长 / 阅读次数", "second", 0, "阅读时长定义不同，不跨平台直接比"),
        "like": ("点赞", "点赞次数", "count", 1, "收藏权重更高"),
        "cmt": ("评论", "评论次数", "count", 1, "收藏权重更高"),
        "fav": ("收藏", "收藏次数", "count", 1, "收藏权重更高"),
        "shr": ("分享", "分享次数", "count", 1, "收藏权重更高"),
        "sub": ("新增粉丝", "关注转化人数", "count", 0, "只观察方向，不跨平台相加"),
        "home": ("主页访问", "主页访问次数", "count", 1, "仅作平台内参考"),
    },
    "channels": {
        "view": ("播放量", "播放次数", "count", 1, "仅作平台内比较"),
        "c2": ("2 秒跳出率", "2 秒内划走人数 / 播放人数", "rate", 0, "社交推荐占比高，不跨平台直接比"),
        "c5": ("5 秒完播率", "5 秒完播人数 / 播放人数", "rate", 0, "社交推荐占比高，不跨平台直接比"),
        "comp": ("完播率", "完整看完人数 / 播放人数", "rate", 0, "社交推荐占比高，不跨平台直接比"),
        "avg": ("平均观看秒数", "总观看时长 / 播放人数", "second", 0, "观看时长定义不同，不跨平台直接比"),
        "like": ("点赞", "点赞次数", "count", 1, "互动权重各平台不同"),
        "cmt": ("评论", "评论次数", "count", 1, "互动权重各平台不同"),
        "fav": ("收藏", "收藏次数", "count", 1, "互动权重各平台不同"),
        "shr": ("转发", "转发次数", "count", 1, "互动权重各平台不同"),
        "sub": ("新增粉丝", "关注转化人数", "count", 0, "只观察方向，不跨平台相加"),
        "home": ("主页访问", "主页访问次数", "count", 1, "仅作平台内参考"),
    },
    "bilibili": {
        "view": ("播放量", "播放次数", "count", 1, "仅作平台内比较"),
        "c2": ("2 秒跳出率", "该平台无统一 2 秒留存口径", "rate", 0, "平台无此指标，不比较"),
        "c5": ("5 秒完播率", "5 秒完播人数 / 播放人数", "rate", 0, "投币是独有指标，不跨平台直接比"),
        "comp": ("完播率", "完整看完人数 / 播放人数", "rate", 0, "投币是独有指标，不跨平台直接比"),
        "avg": ("平均观看秒数", "总观看时长 / 播放人数", "second", 0, "观看时长定义不同，不跨平台直接比"),
        "like": ("点赞", "点赞次数", "count", 1, "投币是独有指标"),
        "cmt": ("评论", "评论次数", "count", 1, "投币是独有指标"),
        "fav": ("收藏", "收藏次数", "count", 1, "投币是独有指标"),
        "shr": ("分享", "分享次数", "count", 1, "投币是独有指标"),
        "sub": ("新增粉丝", "关注转化人数", "count", 0, "只观察方向，不跨平台相加"),
        "home": ("主页访问", "主页访问次数", "count", 1, "仅作平台内参考"),
    },
    "kuaishou": {
        "view": ("播放量", "播放次数", "count", 1, "仅作平台内比较"),
        "c2": ("2 秒跳出率", "2 秒内划走人数 / 播放人数", "rate", 0, "互动权重高，不跨平台直接比"),
        "c5": ("5 秒完播率", "5 秒完播人数 / 播放人数", "rate", 0, "互动权重高，不跨平台直接比"),
        "comp": ("完播率", "完整看完人数 / 播放人数", "rate", 0, "互动权重高，不跨平台直接比"),
        "avg": ("平均观看秒数", "总观看时长 / 播放人数", "second", 0, "观看时长定义不同，不跨平台直接比"),
        "like": ("点赞", "点赞次数", "count", 1, "互动权重高"),
        "cmt": ("评论", "评论次数", "count", 1, "互动权重高"),
        "fav": ("收藏", "收藏次数", "count", 1, "互动权重高"),
        "shr": ("分享", "分享次数", "count", 1, "互动权重高"),
        "sub": ("新增粉丝", "关注转化人数", "count", 0, "只观察方向，不跨平台相加"),
        "home": ("主页访问", "主页访问次数", "count", 1, "仅作平台内参考"),
    },
}


def iso(dt):
    return int(dt.timestamp())


def clamp(x, a, b):
    return max(a, min(b, x))


def fmt_hash(n):
    return format(n & ((1 << 64) - 1), "016x")


def make_hashes():
    base = RNG.getrandbits(64)
    near = []
    for k in range(6):
        bits = 2 + k % 3
        h = base
        for b in range(bits):
            h ^= 1 << ((k * 7 + b * 5) % 64)
        near.append(fmt_hash(h))
    return fmt_hash(base), near


def choose_dates():
    days = []
    d = datetime(2026, 8, 1, tzinfo=CST)
    while d.date() <= NOW.date():
        if d.date() not in (datetime(2026, 12, 5).date(), datetime(2026, 12, 6).date()):
            days.append(d)
        d += timedelta(days=1)
    rng = random.Random(8801)
    rng.shuffle(days)
    reserved = [
        datetime(2026, 12, 1, tzinfo=CST), datetime(2026, 12, 4, tzinfo=CST),
        datetime(2026, 12, 7, tzinfo=CST), datetime(2026, 12, 9, tzinfo=CST),
        datetime(2026, 12, 10, tzinfo=CST), datetime(2026, 12, 11, tzinfo=CST),
        datetime(2026, 12, 12, tzinfo=CST),
    ]
    picked = reserved[:]
    for d in days:
        if len(picked) >= 120:
            break
        if d.date() in [x.date() for x in reserved]:
            continue
        picked.append(d)
    picked = sorted(picked, key=lambda x: x.date())[:120]
    rng2 = random.Random(9901)
    rng2.shuffle(picked)
    return sorted(picked)


def make_title(topic, idx):
    tpl = TITLE_TEMPLATES[idx % len(TITLE_TEMPLATES)]
    return tpl.format(topic=topic)


def make_dur(content_type, idx):
    if content_type == "图文":
        return 0
    base = 38 + (idx * 17) % 130
    return base * 1000 + (idx % 4) * 180


def base_rates(platform, quality, content_type):
    # quality 0.15 到 1.0，平台有各自的留存与互动基线
    if content_type == "图文":
        c2 = None
        c5 = None
        comp = None
        avg = round(6 + quality * 34 + RNG.random() * 6, 1)
    else:
        if platform == "xhs":
            c2 = None
            c5 = None
            comp = None
            avg = round(7 + quality * 32 + RNG.random() * 5, 1)
        else:
            base2 = {"douyin": 0.34, "channels": 0.38, "bilibili": 0.33, "kuaishou": 0.36}[platform]
            c2 = round(clamp(base2 - quality * 0.22 + (RNG.random() - 0.5) * 0.05, 0.12, 0.62), 4)
            c5 = round(clamp(0.30 + quality * 0.34 + (RNG.random() - 0.5) * 0.05, 0.08, 0.78), 4)
            comp = round(clamp(0.10 + quality * 0.26 + (RNG.random() - 0.5) * 0.04, 0.02, 0.48), 4)
            avg = round(12 + quality * 48 + RNG.random() * 8, 1)
    return c2, c5, comp, avg


def make_metrics(platform, quality, view, content_type, original):
    c2, c5, comp, avg = base_rates(platform, quality, content_type)
    er = {"douyin": 0.030, "xhs": 0.055, "channels": 0.038, "bilibili": 0.048, "kuaishou": 0.062}[platform]
    er = er * (0.7 + quality * 0.9)
    like = int(view * er * (0.55 + RNG.random() * 0.35))
    cmt = int(like * (0.06 + RNG.random() * 0.15))
    fav = int(like * (0.12 + RNG.random() * (0.45 if platform == "xhs" else 0.25)))
    shr = int(like * (0.04 + RNG.random() * 0.12))
    sub = int(view * (0.0015 + quality * 0.006 + RNG.random() * 0.004))
    home = int(sub * (2.2 + RNG.random() * 4.0) + RNG.random() * 120)
    return {
        "view": int(view), "c2": c2, "c5": c5, "comp": comp, "avg": avg,
        "like": like, "cmt": cmt, "fav": fav, "shr": shr, "sub": sub,
        "home": home, "unsub": int(sub * RNG.random() * 0.15), "fan": 0.0,
        "prop": round(like / max(1, view), 4),
    }


def snapshot_values(post, checkpoint, platform, quality, content_type):
    factor = {"T24h": 0.16, "T72h": 0.52, "T7d": 1.0}[checkpoint]
    base_view = post["view"]
    v = max(3, int(base_view * factor * (0.92 + RNG.random() * 0.16)))
    if checkpoint == "T7d":
        v = base_view
    c2, c5, comp, avg = base_rates(platform, quality * (0.93 if checkpoint != "T7d" else 1.0), content_type)
    er = {"douyin": 0.030, "xhs": 0.055, "channels": 0.038, "bilibili": 0.048, "kuaishou": 0.062}[platform]
    er = er * (0.7 + quality * 0.9) * (0.8 + 0.2 * factor)
    return {
        "view": v, "c2": c2, "c5": c5, "comp": comp, "avg": avg,
        "like": int(v * er * (0.55 + RNG.random() * 0.35)),
        "cmt": int(v * er * (0.03 + RNG.random() * 0.10)),
        "fav": int(v * er * (0.08 + RNG.random() * 0.26)),
        "shr": int(v * er * (0.02 + RNG.random() * 0.08)),
        "sub": int(v * (0.0015 + quality * 0.006 + RNG.random() * 0.004)),
        "home": int(v * (0.002 + RNG.random() * 0.012)),
    }


def build():
    dates = choose_dates()
    covers, near_covers = make_hashes()
    works = []
    videos = []
    snapshots = []
    post_seq = 0
    snap_seq = 0
    platform_counts = {p: 0 for p in PLATFORM_ORDER}

    # 选择 6 条归并测试作品：11 月中旬，单平台
    merge_indices = list(range(30, 36))
    merge_titles = [
        "多平台发布播放量重复计算了三次（演示）",
        "多平台分发播放数为什么会重复三次（演示）",
        "同一作品发五个平台后的排名失真（演示）",
        "同一作品发多平台之后排名为什么失真（演示）",
        "把平台发布记录拆开再看真实数据（演示）",
        "平台发布记录拆开之后数据怎么看（演示）",
    ]

    for i, day in enumerate(dates):
        # 把前三个冲突作品固定到 12 月 1 / 4 / 9 日，保证当前月日历能看到 3 个冲突日
        if i == 0:
            day = datetime(2026, 12, 1, tzinfo=CST)
        elif i == 1:
            day = datetime(2026, 12, 4, tzinfo=CST)
        elif i == 2:
            day = datetime(2026, 12, 9, tzinfo=CST)
        # 六条归并测试记录固定成三对：同类型、时长差小于 2 秒、相隔 2 天
        if i in merge_indices:
            pair = merge_indices.index(i) // 2
            day = datetime(2026, 11, 10 + pair * 5 + (i % 2) * 2, tzinfo=CST)
        wid = "W%04d" % (i + 1)
        ctype = CONTENT_TYPES[i % len(CONTENT_TYPES)]
        if i in merge_indices:
            ctype = "教程"
        topic = TOPIC_POOL[i % len(TOPIC_POOL)]
        if i in merge_indices:
            title = merge_titles[merge_indices.index(i)]
        else:
            title = make_title(topic, i)
        dur = make_dur(ctype, i)
        if i in merge_indices:
            pair = merge_indices.index(i) // 2
            dur = 62000 + pair * 700 + (i % 2) * 400
        first = day.replace(hour=10 + (i % 9), minute=(i * 7) % 60)
        if i < 3:
            # 三个冲突作品：2 / 3 / 4 平台，24 小时内
            conflict_platforms = [
                ["douyin", "xhs"],
                ["douyin", "xhs", "channels"],
                ["douyin", "xhs", "channels", "bilibili"],
            ][i]
        else:
            conflict_platforms = ["douyin"]

        if i in merge_indices:
            cover = near_covers[merge_indices.index(i) % len(near_covers)]
        elif i == 118:
            cover = ""  # 缺封面
        else:
            h = int(covers, 16) ^ ((i * 0x9E3779B97F4A7C15) & ((1 << 64) - 1))
            cover = fmt_hash(h)

        work = {
            "work_id": wid,
            "title": title,
            "first_at": iso(first),
            "content_type": ctype,
            "topic_tags": ["演示", "多平台", topic],
            "dur": dur,
            "cover_hash": cover,
            "status": "active",
            "merged_into": "",
            "demo": True,
            "merge_test": i in merge_indices,
        }
        works.append(work)

        # 同一个作品的跨平台质量相关
        quality = 0.18 + ((i * 37) % 100) / 100.0 * 0.82
        if i % 17 == 0:
            quality = min(1.0, quality + 0.18)

        for j, platform in enumerate(conflict_platforms):
            post_seq += 1
            pid = "P%04d" % post_seq
            if i < 3:
                t = first + timedelta(hours=[0, 3, 8, 15][j])
                sync_group = "G%02d" % (i + 1)
            else:
                t = first
                sync_group = ""
            view = int((8000 + RNG.random() * 260000) * PLATFORMS[platform]["base"] * (0.45 + quality * 0.95))
            if platform == "xhs":
                view = int(view * 0.72)
            metrics = make_metrics(platform, quality, view, ctype, j == 0)
            title_post = title if j == 0 else title.replace("（演示）", "（%s版·演示）" % PLATFORMS[platform]["name"])
            status = "published"
            if i == 119:
                status = "deleted"  # 已删除
            if i == 117:
                status = "private"  # 私密
            post = dict(metrics)
            post.update({
                "id": "D%04d%02d" % (i + 1, j + 1),
                "post_id": pid,
                "work_id": wid,
                "platform": platform,
                "t": iso(t),
                "title": title_post,
                "desc": title_post + " 演示数据，不对应任何真实作品。",
                "dur": dur,
                "type": 1 if dur == 0 else 3,
                "st": 0,
                "status": status,
                "is_original": j == 0,
                "sync_group": sync_group,
                "cover": "",
                "stats": True,
                "demo": True,
                "source_url": "demo://%s/%s" % (platform, pid),
            })
            videos.append(post)
            platform_counts[platform] += 1

            checkpoints = ["T24h", "T72h", "T7d"]
            if i == 116:
                checkpoints = ["T24h", "T72h"]  # 缺 T7d
            if status == "deleted":
                checkpoints = ["T24h"]
            for cp in checkpoints:
                snap_seq += 1
                vals = snapshot_values(post, cp, platform, quality, ctype)
                snap = {"snapshot_id": "S%05d" % snap_seq, "post_id": pid, "checkpoint": cp,
                        "captured_at": iso(t + {"T24h": timedelta(hours=24), "T72h": timedelta(hours=72), "T7d": timedelta(days=7)}[cp])}
                snap.update(vals)
                snapshots.append(snap)

    # 其余平台发布记录：只挂在 11 月 30 日及以前的作品上，避免跨进 12 月 5-6 日断更段
    normal = [w for w in works if w["work_id"] > "W0003" and w["first_at"] <= iso(datetime(2026, 11, 30, 23, 0, tzinfo=CST))]
    normal = [w for w in normal if not w["merge_test"]]
    normal.sort(key=lambda w: w["first_at"])
    extra_need = {"xhs": 80 - platform_counts["xhs"], "channels": 50 - platform_counts["channels"],
                  "bilibili": 30 - platform_counts["bilibili"], "kuaishou": 20 - platform_counts["kuaishou"]}
    # 已由冲突作品占用的平台数量已扣除
    for platform in ["xhs", "channels", "bilibili", "kuaishou"]:
        need = extra_need[platform]
        if need <= 0:
            continue
        candidates = normal[:]
        # 每个作品最多 5 个平台；优先选平台少的
        for k in range(need):
            cand = min(candidates, key=lambda w: (len([p for p in videos if p["work_id"] == w["work_id"]]), w["first_at"]))
            if len([p for p in videos if p["work_id"] == cand["work_id"]]) >= 5:
                candidates.remove(cand)
                continue
            idx = works.index(cand)
            quality = 0.18 + ((idx * 37) % 100) / 100.0 * 0.82
            post_seq += 1
            pid = "P%04d" % post_seq
            # 错峰 2 到 7 天，避开 12 月 5-6 日
            off = 2 + (k + idx) % 6
            t = datetime.fromtimestamp(cand["first_at"], CST) + timedelta(days=off, hours=1 + (k % 8))
            # 12 月 5-6 日为演示断更段，跨平台发布记录不得落进去
            while t.date() in (datetime(2026, 12, 5).date(), datetime(2026, 12, 6).date()):
                t += timedelta(days=1)
            # 同一作品的跨平台记录必须错开 24 小时以上，避免误判为同步发布
            same_work = [p for p in videos if p["work_id"] == cand["work_id"]]
            latest = max([p["t"] for p in same_work] + [cand["first_at"]])
            while (t.timestamp() - latest) <= 26 * 3600:
                t += timedelta(days=2)
            view = int((8000 + RNG.random() * 240000) * PLATFORMS[platform]["base"] * (0.45 + quality * 0.95))
            if platform == "xhs":
                view = int(view * 0.72)
            metrics = make_metrics(platform, quality, view, cand["content_type"], False)
            title_post = cand["title"].replace("（演示）", "（%s版·演示）" % PLATFORMS[platform]["name"])
            post = dict(metrics)
            post.update({
                "id": "D%04d%02d" % (idx + 1, len([p for p in videos if p["work_id"] == cand["work_id"]]) + 1),
                "post_id": pid, "work_id": cand["work_id"], "platform": platform,
                "t": iso(t), "title": title_post,
                "desc": title_post + " 演示数据，不对应任何真实作品。",
                "dur": cand["dur"], "type": 1 if cand["dur"] == 0 else 3,
                "st": 0, "status": "published", "is_original": False,
                "sync_group": "", "cover": "", "stats": True, "demo": True,
                "source_url": "demo://%s/%s" % (platform, pid),
            })
            videos.append(post)
            platform_counts[platform] += 1
            for cp in ["T24h", "T72h", "T7d"]:
                snap_seq += 1
                vals = snapshot_values(post, cp, platform, quality, cand["content_type"])
                snap = {"snapshot_id": "S%05d" % snap_seq, "post_id": pid, "checkpoint": cp,
                        "captured_at": iso(t + {"T24h": timedelta(hours=24), "T72h": timedelta(hours=72), "T7d": timedelta(days=7)}[cp])}
                snap.update(vals)
                snapshots.append(snap)

    # 按作品、发布时间排序，便于人读
    works.sort(key=lambda w: w["work_id"])
    videos.sort(key=lambda p: (p["work_id"], p["t"], p["post_id"]))
    snapshots.sort(key=lambda s: (s["post_id"], {"T24h": 0, "T72h": 1, "T7d": 2}[s["checkpoint"]]))

    meta = {
        "nickname": "示例账号 · 多平台演示",
        "uniqueId": "DEMO_MULTI_PLATFORM",
        "uid": "0000000000",
        "signature": "本页为脱敏多平台演示，账号、作品、链接全部为合成数据，不对应任何真实账号。",
        "follower": 18640,
        "totalFavorited": 238460,
        "awemeCount": len(videos),
        "following": 132,
        "avatar": "",
        "fetchedAt": iso(NOW) * 1000,
        "source": "多平台合成演示数据集（非真实账号）",
        "schemaVersion": "1.5.0-p0",
        "platforms": PLATFORM_ORDER,
        "itemCount": len(videos),
        "statsCount": len([v for v in videos if v["view"] > 0]),
        "note": "多平台演示数据按各平台口径合成；平台没有的指标为 null，不伪造 0。",
        "demo": True,
    }

    metric_dict = {}
    for platform, metrics in METRIC_DICT.items():
        metric_dict[platform] = {}
        for key, (display, definition, unit, comparable, note) in metrics.items():
            metric_dict[platform][key] = {
                "metric_key": key, "display_name": display, "definition": definition,
                "unit": unit, "comparable": comparable, "note": note,
            }

    data = {"meta": meta, "works": works, "videos": videos, "snapshots": snapshots, "metricDict": metric_dict}
    return data


def main():
    data = build()
    out_json = os.path.join(ROOT, "data", "douyin.json")
    out_js = os.path.join(ROOT, "data", "app-data.js")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    with open(out_js, "w", encoding="utf-8") as f:
        f.write("/* 脱敏多平台合成演示数据 · 由 tools/generate_demo_data.py 生成，勿手改 */\n")
        f.write("window.DY_DATA=")
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print("works", len(data["works"]), "videos", len(data["videos"]), "snapshots", len(data["snapshots"]))
    print("bytes", os.path.getsize(out_json), os.path.getsize(out_js))


if __name__ == "__main__":
    main()
