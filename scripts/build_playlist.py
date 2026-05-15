"""
歌单构建工具 — 扫描 assets/songs/ 并生成 data/playlist.json

用法：
    uv run python scripts/build_playlist.py              # 构建完整歌单
    uv run python scripts/build_playlist.py --scan-only   # 只列出未收录的歌曲
"""
import json
import os
import sys
import subprocess
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SONGS_DIR = BASE_DIR / "assets" / "songs"
PLAYLIST_FILE = BASE_DIR / "data" / "playlist.json"

MOOD_OPTIONS = ["happy", "calm", "sad", "energetic", "nostalgic"]
WEATHER_OPTIONS = ["sunny", "clear", "cloudy", "rainy", "snowy", "night"]
TIME_OPTIONS = ["morning", "day", "evening", "night", "midnight"]


def get_audio_duration(filepath: str) -> float:
    """用 ffprobe 获取音频时长（秒）"""
    try:
        result = subprocess.run(
            ["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", filepath],
            capture_output=True, text=True, timeout=10
        )
        data = json.loads(result.stdout)
        return float(data.get("format", {}).get("duration", 0))
    except Exception:
        return 0


def scan_songs() -> list[dict]:
    """扫描 assets/songs/ 下的所有音频文件"""
    songs = []
    for f in sorted(SONGS_DIR.iterdir()):
        if f.suffix.lower() in (".mp3", ".wav", ".m4a", ".ogg", ".flac"):
            file_rel = f"assets/songs/{f.name}"
            duration = get_audio_duration(str(f))
            songs.append({
                "id": f.stem.replace(" ", "_").lower(),
                "title": f.stem,
                "artist": "马爸爸",
                "file": file_rel,
                "cover": "assets/images/placeholder.svg",
                "duration": round(duration),
                "tags": {
                    "moods": [],
                    "weather": [],
                    "time": [],
                    "energy": 0.5,
                    "tempo": "medium",
                },
            })
    return songs


def main():
    print(f"🎵 扫描歌曲: {SONGS_DIR}")
    print()

    # 扫描现有歌曲
    files = sorted([f for f in SONGS_DIR.iterdir() if f.suffix.lower() in (".mp3", ".wav")])
    print(f"  找到 {len(files)} 个音频文件:")
    for f in files:
        size = f.stat().st_size / 1024 / 1024
        print(f"    {f.name} ({size:.1f} MB)")

    print()

    # 加载现有歌单
    existing = {}
    if PLAYLIST_FILE.exists():
        with open(PLAYLIST_FILE, encoding="utf-8") as fh:
            for song in json.load(fh):
                existing[song["file"]] = song

    # 检查哪些已有、哪些新增
    new_files = []
    for f in files:
        rel = f"assets/songs/{f.name}"
        if rel not in existing:
            new_files.append(rel)
            print(f"  🆕 新歌曲: {f.name}")

    if not new_files:
        print("  没有新歌曲。")
    else:
        print(f"\n  提示: {len(new_files)} 首新歌需要添加到歌单中。")
        if "--scan-only" not in sys.argv:
            print("  运行不带 --scan-only 会重新生成模板歌单。")

    if "--scan-only" in sys.argv:
        return

    # 重建模板歌单
    print("\n📝 生成模板歌单 (请手动补全 tags)...")
    songs = scan_songs()

    # 保留已有歌单的 tags
    for song in songs:
        if song["file"] in existing:
            song["tags"] = existing[song["file"]]["tags"]
            song["artist"] = existing[song["file"]].get("artist", "马爸爸")

    with open(PLAYLIST_FILE, "w", encoding="utf-8") as fh:
        json.dump(songs, fh, ensure_ascii=False, indent=2)

    print(f"  已写入: {PLAYLIST_FILE}")
    print(f"  共 {len(songs)} 首 | 已标记 {sum(1 for s in songs if s['tags']['moods'])} 首")


if __name__ == "__main__":
    main()
