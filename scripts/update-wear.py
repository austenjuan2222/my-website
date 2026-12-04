"""Refresh a small public WEAR catalogue; keep image bytes at their original host."""
import json
import re
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
IMAGE_HOSTS = {'images.wear2.jp', 'cdn.wimg.jp', 'c.imgz.jp'}


def category(title):
    for name, words in [('shoes', 'スニーカー シューズ ブーツ サンダル'),
                        ('bottoms', 'パンツ スカート スラックス'),
                        ('outerwear', 'ジャケット コート ブルゾン カーディガン'),
                        ('tops', 'シャツ ニット セーター パーカー スウェット ベスト')]:
        if any(word in title for word in words.split()):
            return name
    return 'accessories'


class CatalogueParser(HTMLParser):
    def __init__(self, kind):
        super().__init__()
        self.kind, self.anchors, self.items = kind, [], []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'a':
            self.anchors.append(attrs.get('href', ''))
        if tag != 'img' or not self.anchors:
            return
        src = attrs.get('src', '')
        href = urljoin('https://wear.jp/', self.anchors[-1])
        path = urlparse(href)
        is_item = re.fullmatch(r'/item/\d+/', path.path)
        is_look = re.fullmatch(r'/[\w-]+/\d+/', path.path)
        image = urlparse(src)
        if path.hostname != 'wear.jp' or not (is_item if self.kind == 'item' else is_look):
            return
        if image.scheme != 'https' or image.hostname not in IMAGE_HOSTS:
            return
        if self.kind == 'look' and '/coordinate/' not in image.path:
            return
        title = attrs.get('alt', '').strip()[:220]
        if not title:
            return
        self.items.append({'id': self.kind + '-' + path.path.rstrip('/').split('/')[-1],
                           'kind': self.kind, 'title': title, 'image': src, 'source': href,
                           'category': category(title) if self.kind == 'item' else 'looks'})

    def handle_endtag(self, tag):
        if tag == 'a' and self.anchors:
            self.anchors.pop()


def refresh():
    items, failures = {}, []
    for kind, url in [('item', 'https://wear.jp/item/'), ('look', 'https://wear.jp/')]:
        try:
            request = Request(url, headers={'User-Agent': 'MJ-Wardrobe-Preview/1.0 (public catalogue; daily refresh)'})
            with urlopen(request, timeout=25) as response:
                if urlparse(response.url).hostname != 'wear.jp':
                    raise ValueError('WEAR redirected outside the source site')
                html = response.read(6_000_000).decode('utf-8')
            parser = CatalogueParser(kind)
            parser.feed(html)
            unique = {item['id']: item for item in parser.items}
            if len(unique) < 3:
                raise ValueError('Too few images; keep the previous catalogue')
            for item in list(unique.values())[:36 if kind == 'item' else 18]:
                items[item['id']] = item
        except Exception as error:
            failures.append(f'{kind}: {error}')
    if failures:
        raise RuntimeError('; '.join(failures))
    payload = {'updatedAt': datetime.now(timezone.utc).isoformat(),
               'source': 'https://wear.jp/', 'items': list(items.values())}
    target = ROOT / 'lab/wear-catalogue.json'
    target.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Updated {len(items)} source-linked previews; no image files copied.')


if __name__ == '__main__':
    refresh()
