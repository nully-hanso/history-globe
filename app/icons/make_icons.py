"""앱 아이콘 만들기. 실행: python3 -I app/icons/make_icons.py

원본: design/app-icon-flow.png (Google Flow로 만든 1024×1024 시안, 부모가 왼쪽 시안을 고름).
iOS가 모서리를 둥글게 깎으므로 정사각형 그대로 줄인다. 투명 부분 없이 RGB로 저장한다.
"""
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
SRC = HERE.parent.parent / "design" / "app-icon-flow.png"
OUT = {
    "apple-touch-icon.png": 180,
    "icon-192.png": 192,
    "icon-512.png": 512,
}


def main():
    src = Image.open(SRC).convert("RGB")
    w, h = src.size
    side = min(w, h)  # 혹시 정사각형이 아니면 가운데를 자른다
    src = src.crop(((w - side) // 2, (h - side) // 2, (w + side) // 2, (h + side) // 2))
    for name, size in OUT.items():
        src.resize((size, size), Image.LANCZOS).save(HERE / name, optimize=True)
        print(name, size)


if __name__ == "__main__":
    main()
