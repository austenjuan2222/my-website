import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location('wear_updater', Path(__file__).with_name('update-wear.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
assert not module.is_placeholder(b'actual garment photo')
photo='https://c.imgz.jp/217/74995217/74995217b_142_d_215.jpg'
preferred='https://c.imgz.jp/217/74995217/74995217b_b_39_500.jpg'
assert module.product_photos('<img src="'+preferred+'">',photo)==[preferred]
assert module.product_photos('<img src="https://c.imgz.jp/999/123/123_b_1_500.jpg">',photo)==[]
assert module.product_photos('<img src="https://c.imgz.jp.evil.test/217/74995217/a_b_1_500.jpg">',photo)==[]

parser = module.CatalogueParser('item')
parser.feed('''<a href="/item/42/"><div><img src="https://c.imgz.jp/42/shirt.jpg" alt="ニット セーター"></div></a>
<a href="https://evil.test/item/42/"><img src="https://c.imgz.jp/42/shirt.jpg" alt="bad source"></a>
<a href="/item/43/"><img src="http://c.imgz.jp/42/shirt.jpg" alt="insecure"></a>
<a href="/item/44/"><img src="https://c.imgz.jp.evil.test/42/shirt.jpg" alt="bad image"></a>
<img src="https://c.imgz.jp/42/shirt.jpg" alt="not in anchor">''')
assert len(parser.items) == 1
assert parser.items[0]['source'] == 'https://wear.jp/item/42/'
assert parser.items[0]['category'] == 'tops'
looks = module.CatalogueParser('look')
looks.feed('<a href="/author/123/"><img src="https://images.wear2.jp/coordinate/a/image.jpg" alt="author outfit"></a>')
assert len(looks.items) == 1
assert looks.items[0]['category'] == 'looks'
assert module.category('adidas スニーカー') == 'shoes'
assert module.category('ニット カーディガン') == 'outerwear'
print('WEAR parser: source/image allowlist, item/look shape, and classification checks passed')
