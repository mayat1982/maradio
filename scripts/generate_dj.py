"""
DJ 旁白生成管线 — 使用 mmx speech synthesize 批量生成电台语音

用法：
    uv run python scripts/generate_dj.py              # 生成所有缺失的 DJ 音频
    uv run python scripts/generate_dj.py --voice male-qn-jingying  # 指定音色

输出：
    assets/dj/{name}.mp3
"""
import subprocess
import json
import os
import sys
import argparse

DJ_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'assets', 'dj')
os.makedirs(DJ_DIR, exist_ok=True)

# DJ 语音模版：{name: text}
DJ_SCRIPTS = {
    # === 开场白 ===
    "welcome": "欢迎收听马爸爸的电台。在这里，每一首歌都是一段故事。",
    "welcome_night": "夜深了，欢迎收听马爸爸的电台。让我用音乐陪你度过这个夜晚。",
    "welcome_morning": "早安。这里是马爸爸的电台，用一首好歌开启新的一天。",

    # === 歌曲转场 ===
    "transition_01": "接下来这首歌，送给你。希望你喜欢。",
    "transition_02": "听完这一首，我们再来一首不一样的。",
    "transition_03": "每次听到这首歌，都会有不一样的感受。你觉得呢？",
    "transition_mood_happy": "心情好的时候，听什么歌都好听。这首送给你。",
    "transition_mood_sad": "有时候，一首懂你的歌比什么安慰都管用。",
    "transition_mood_nostalgic": "有些歌，一响起就让人想起从前。",

    # === 天气相关 ===
    "weather_rainy": "下雨天，最适合窝在沙发里听一首老歌了。",
    "weather_sunny": "今天天气真好，适合听一首轻快的歌。",
    "weather_snowy": "下雪了，整个世界都安静了下来。",

    # === 时段 ===
    "mood_morning": "早安。今天的阳光很好，适合听一首轻松的曲子。",
    "mood_afternoon": "午后的时光，慢一点也没关系。",
    "mood_evening": "傍晚了，华灯初上，让音乐陪你回家。",
    "mood_night": "夜深了，让音乐陪你一会儿。我是马爸爸的电台，感谢你的收听。",
    "outro_night": "今晚的节目就到这里。早点休息，晚安。",
}


def generate_dj(name: str, text: str, voice: str, force: bool = False) -> str:
    """生成一段 DJ 语音并保存"""
    out_path = os.path.join(DJ_DIR, f"{name}.mp3")

    if os.path.exists(out_path) and not force:
        return out_path  # 已存在，跳过

    # 临时文件
    tmp_path = out_path + ".tmp"

    try:
        cmd = [
            "mmx", "speech", "synthesize",
            "--voice", voice,
            "--text", text,
            "--output", "json",
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)

        if result.returncode != 0:
            print(f"  ✗ {name}: mmx 调用失败")
            return None

        # 解析输出，找到保存路径
        for line in result.stdout.splitlines():
            if '"saved"' in line:
                import re
                match = re.search(r'"saved":\s*"([^"]+)"', result.stdout)
                if match:
                    saved_path = match.group(1)
                    # 移动到 DJ 目录
                    if os.path.exists(saved_path):
                        os.rename(saved_path, out_path)
                        size = os.path.getsize(out_path)
                        print(f"  ✓ {name}: {size/1024:.1f} KB")
                        return out_path

        print(f"  ? {name}: 未找到输出文件")
        return None

    except subprocess.TimeoutExpired:
        print(f"  ✗ {name}: 超时")
        return None
    except Exception as e:
        print(f"  ✗ {name}: {e}")
        return None


def main():
    parser = argparse.ArgumentParser(description="生成 DJ 旁白音频")
    parser.add_argument("--voice", default="male-qn-jingying", help="mmx TTS 音色")
    parser.add_argument("--force", action="store_true", help="强制重新生成")
    parser.add_argument("--name", help="只生成指定名称（可选）")
    args = parser.parse_args()

    scripts = DJ_SCRIPTS
    if args.name:
        if args.name in scripts:
            scripts = {args.name: scripts[args.name]}
        else:
            print(f"未找到脚本: {args.name}")
            sys.exit(1)

    print(f"🎙️  DJ 旁白生成 (voice: {args.voice})")
    print(f"   目标: {DJ_DIR}")
    print()

    success = 0
    for name, text in scripts.items():
        if generate_dj(name, text, args.voice, args.force):
            success += 1

    print(f"\n完成: {success}/{len(scripts)}")


if __name__ == "__main__":
    main()
