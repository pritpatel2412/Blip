import json
import os
from collections import deque
from PIL import Image

SHEETS = [
    {
        "file": "Kawaii Pixel Cat Expression Sprite Sheet.png",
        "id": "cat",
        "name": "Mochi the Cat",
        "description": "Cozy white kitty with headphones and sparkles"
    },
    {
        "file": "Eight Kawaii Capybara Pixel Poses.png",
        "id": "capybara",
        "name": "Yuzu the Capybara",
        "description": "Chill capybara balancing a yuzu orange"
    },
    {
        "file": "Kawaii Axolotl Sprite Sheet.png",
        "id": "axolotl",
        "name": "Pip the Axolotl",
        "description": "Cheerful pink axolotl with a focus headband"
    },
    {
        "file": "Kawaii Pixel Boba Tea Sprite Sheet.png",
        "id": "boba",
        "name": "Boba",
        "description": "Sweet milk tea buddy cheering your sprints"
    },
    {
        "file": "Mint Dragon Pixel Emote Sprite Sheet.png",
        "id": "dragon",
        "name": "Minty the Dragon",
        "description": "Studious mint dragon with round reading glasses"
    }
]

STATES = [
    "idle", "focused", "distracted", "sleepy",
    "celebrate", "alert", "sleeping", "thinking"
]

def remove_outer_white_bg(cell_img: Image.Image) -> Image.Image:
    img = cell_img.convert("RGBA")
    w, h = img.size
    pixels = img.load()

    def is_bg(r, g, b, a):
        if a < 20:
            return True
        # Near-white neutral background
        return r >= 238 and g >= 238 and b >= 238 and max(r, g, b) - min(r, g, b) <= 18

    visited = [[False] * w for _ in range(h)]
    q = deque()

    # Seed flood fill from all 4 borders of the cell
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = pixels[x, y]
            if is_bg(r, g, b, a):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, a = pixels[x, y]
                if is_bg(r, g, b, a):
                    visited[y][x] = True
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        pixels[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, a = pixels[nx, ny]
                if is_bg(r, g, b, a):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Also clear isolated white islands inside closed icons? Wait: check if small top-right disconnected white zones exist
    # Soften 1px fringe adjacent to transparent pixels for clean edges
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = pixels[x, y]
            if a > 0 and r >= 225 and g >= 225 and b >= 225 and max(r, g, b) - min(r, g, b) <= 20:
                if any(pixels[nx, ny][3] == 0 for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))):
                    pixels[x, y] = (r, g, b, 90)

    return img

def fit_to_square(img: Image.Image, target_size: int = 256, pad_x: int = 10, bottom_pad: int = 0) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    max_w = target_size - pad_x * 2
    max_h = target_size - 8
    scale = min(max_w / cw, max_h / ch)
    nw = max(1, round(cw * scale))
    nh = max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    ox = (target_size - nw) // 2
    # Anchor feet flush to the bottom edge so the pet sits right on the Windows taskbar line
    oy = max(0, target_size - nh - bottom_pad)
    canvas.paste(resized, (ox, oy), resized)
    return canvas

root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
pets_dir = os.path.join(root, "assets", "pets")
# Remove old placeholder dog folder if unused or replace cleanly
old_dog = os.path.join(pets_dir, "dog")
if os.path.exists(old_dog):
    import shutil
    shutil.rmtree(old_dog)

for sheet in SHEETS:
    src_path = os.path.join(root, sheet["file"])
    im = Image.open(src_path)
    w, h = im.size
    cell_w = w // 4
    cell_h = h // 2

    out_dir = os.path.join(pets_dir, sheet["id"])
    os.makedirs(out_dir, exist_ok=True)

    canvas_size = 256
    manifest = {
        "id": sheet["id"],
        "name": sheet["name"],
        "description": sheet["description"],
        "canvasSize": canvas_size,
        "states": {s: f"{s}.png" for s in STATES}
    }
    with open(os.path.join(out_dir, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    for idx, state in enumerate(STATES):
        row = idx // 4
        col = idx % 4
        box = (col * cell_w, row * cell_h, (col + 1) * cell_w, (row + 1) * cell_h)
        cell = im.crop(box)
        transparent = remove_outer_white_bg(cell)
        final_sprite = fit_to_square(transparent, canvas_size, pad_x=10, bottom_pad=0)
        final_sprite.save(os.path.join(out_dir, f"{state}.png"), "PNG")

    print(f"Sliced 8 states for {sheet['id']} -> {out_dir}")
