"""运行 python3 市场调研.py 打开本机集市。Windows 可用 py 市场调研.py。

保留程序目录中的 HTML、CSS 和两个 ZIP 资源包，不要解压内部资源包。
搜索商品 → 回到启动窗口按回车采集 → 自动打开结果文件夹。终端按 Ctrl+C 退出。
所有数据均由程序构造。用 --seed 设定随机种子，用 --fast 略过讲解停顿。
"""

import argparse
import base64
import csv
import io
import json
import mimetypes
import os
import random
import subprocess
import sys
import threading
import time
import webbrowser
from collections import Counter
from datetime import datetime
from html import escape
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import median
from urllib.parse import parse_qs, urlsplit
from zipfile import ZipFile, ZIP_DEFLATED


TARGET = '织锦碎片 DIY 盲盒'
CATEGORIES = ('普通手作材料包', '其他非遗手作包', '西兰卡普成品', '织锦碎片自选包', TARGET)
PRICES = (19, 29, 39, 49, 59, 69)
TEST_PRICE = 39
SCENARIOS = (
    ('基础情景', '假设 60 款织锦碎片产品中有 12 款盲盒，消费者喜欢随机纹样。', 12, 10),
    ('同类变多', '把其中 36 款自选包改成盲盒，购买意愿保持不变。', 48, 10),
    ('偏好自选', '保留 12 款盲盒，仅降低消费者对盲盒的支付意愿。', 12, -10),
)
PAGE_COUNT = 12
PAGE_SIZE = 30
RESPONSES = 240
RED = '#bc354b'
TEAL = '#087570'
INK = '#172948'
ROOT = Path(__file__).resolve().parent
ITEMS = ('拼贴画', '香囊', '卡包', '杯垫', '小羊挂件', '单肩包', '小土豆玩偶', '项链',
         '发簪', '小羊挂饰', '流苏香囊', '土豆挂件')
CHANNELS = ('手作集市', '非遗工坊', '文创商城')
SHOPS = ('山里织造社', '梭花手作铺', '锦遇文创店', '山谷布艺馆', '一梭小铺', '花溪织物店')
KEYWORD = '西兰卡普织锦碎片DIY盲盒'
FIELDS = ('id', 'title', 'category', 'price', 'sales', 'channel', 'image')


def matches(product, query):
    def normalize(text):
        return ''.join(text.lower().split()).replace('土家织锦', '西兰卡普').replace('·', '')

    terms = normalize(query)
    title = normalize(product[2] + product[6] + product[1] + product[8])
    for token in ('西兰卡普', '织锦', '碎片', 'diy', '盲盒', '自选', '非遗', '材料包'):
        if token in terms:
            if token not in title:
                return False
            terms = terms.replace(token, '')
    return terms in title


def search_products(products, query):
    return sorted((row for row in products if matches(row, query)), key=lambda row: row[3] != TARGET)


def shop_name(code):
    return SHOPS[(int(code[1:]) - 1) % len(SHOPS)]


def card(code, title, category, price, sales, channel, image):
    values = (code, title, category, price, sales, channel, image)
    attrs = ' '.join(f'data-{key}="{escape(str(value))}"' for key, value in zip(FIELDS, values))
    return (f'<article {attrs}><img src="/image/{image}.jpg" alt="{ITEMS[image]}成品参考">'
            f'<h3><em>{channel}</em>{title}</h3><div class="price"><b>{price}</b><span>月售 {sales} 件</span></div>'
            f'<small>{shop_name(code)} <span>编号 {code}</span></small></article>')


def mock_pages(seed, target_count):
    rng = random.Random(seed)
    quotas = (132, 96, 72, 60 - target_count, target_count)
    catalog = [category for category, size in zip(CATEGORIES, quotas) for _ in range(size)]
    rng.shuffle(catalog)
    counter = Counter()
    for page in range(1, PAGE_COUNT + 1):
        cards = []
        for position in range(PAGE_SIZE):
            number = (page - 1) * PAGE_SIZE + position + 1
            category = catalog[number - 1]
            image = counter[category] % len(ITEMS)
            counter[category] += 1
            label = '西兰卡普' + category if category in CATEGORIES[-2:] else category
            title = f'{label} · {ITEMS[image]}'
            price = rng.choice(PRICES) + (30 if category == '西兰卡普成品' else 0)
            cards.append(card(f'P{number:04}', title, category, f'￥{price:.2f}', rng.randint(1, 500),
                              CHANNELS[(number - 1) % len(CHANNELS)], image))
        cards.append(cards[0])
        cards.append(card(f'X{page:02}', '定制挂件', '西兰卡普成品', '面议', 0, CHANNELS[1], 4))
        yield page, '<html><body>' + ''.join(cards) + '</body></html>'


class ListingParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.cards = []

    def handle_starttag(self, tag, attrs):
        if tag == 'article':
            fields = dict(attrs)
            self.cards.append(tuple(fields['data-' + key] for key in FIELDS))


def collect(seed, target_count, fast, log):
    raw, products = [], {}
    for page, markup in mock_pages(seed, target_count):
        parser = ListingParser()
        parser.feed(markup)
        parser.close()
        for code, title, category, text, sales, channel, image in parser.cards:
            if code in products:
                status = '重复编号'
            elif not text.startswith('￥'):
                status = '缺少标价'
            else:
                products[code] = (page, code, title, category, float(text[1:]), int(sales), channel, int(image), shop_name(code))
                status = '保留'
            raw.append((page, code, title, category, text, int(sales), channel, int(image), shop_name(code), status))
        log(f'[解析] 第 {page:02}/{PAGE_COUNT} 页 · 提取 {len(parser.cards)} 条商品记录，累计有效 {len(products)} 款')
        sample = parser.cards[(page - 1) % len(CHANNELS)]
        log(f'[抽查] {sample[0]} · {sample[5]} / {sample[1]} / {sample[3]} / 月售 {sample[4]} 件')
        if not fast:
            time.sleep(0.12)
    stats = Counter(row[-1] for row in raw)
    log(f'[清洗] 原始 {len(raw)}，重复 {stats["重复编号"]}，缺价 {stats["缺少标价"]}，保留 {len(products)}。')
    channels = Counter(row[6] for row in products.values())
    log('[渠道] ' + ' / '.join(f'{name} {count} 款' for name, count in channels.items()))
    return raw, list(products.values()), stats


def simulate_answers(seed, premium):
    rng = random.Random(seed + 1)
    answers = []
    for number in range(1, RESPONSES + 1):
        interested = rng.random() < 0.8
        budget = rng.choice(PRICES[:5])
        offset = rng.choice((-10, 0, 10))
        custom = budget if interested else 0
        blind = max(0, budget + premium + offset) if interested else 0
        answers.append((f'Q{number:03}', blind, custom))
    return answers


def summarize(products, answers):
    supply = []
    for category in CATEGORIES:
        prices = [row[4] for row in products if row[3] == category]
        supply.append((category, len(prices), f'{len(prices) / len(products):.1%}',
                       median(prices) if prices else '无标价'))
    demand = []
    for price in PRICES:
        blind = sum(row[1] >= price for row in answers)
        custom = sum(row[2] >= price for row in answers)
        demand.append((price, blind, custom, f'{blind / len(answers):.1%}', f'{custom / len(answers):.1%}'))
    return supply, demand


def table(headers, rows):
    top = ''.join(f'<th>{escape(label)}</th>' for label in headers)
    body = ''.join('<tr>' + ''.join(f'<td>{escape(str(cell))}</td>' for cell in row) + '</tr>' for row in rows)
    return f'<div class="scroll"><table><thead><tr>{top}</tr></thead><tbody>{body}</tbody></table></div>'


def csv_link(scenario, name, headers, rows):
    stream = io.StringIO(newline='')
    writer = csv.writer(stream)
    writer.writerow(['情景（程序生成）', *headers])
    for row in rows:
        writer.writerow([scenario, *row])
    payload = base64.b64encode(stream.getvalue().encode('utf-8-sig')).decode('ascii')
    return (f'<a download="西兰卡普_{scenario}_{name}.csv" href="data:text/csv;base64,{payload}">'
            f'{name} ↓</a>')


def chart(scenario, title, subtitle, body, reading, graphics):
    graphic = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 330" width="1040" height="660"
      role="img" aria-label="{title}，{scenario}，数据由程序生成" font-family="Arial, PingFang SC, Microsoft YaHei, sans-serif"
      font-size="16" fill="{INK}"><rect width="520" height="330" fill="white"/>
      <text x="20" y="34" font-weight="bold" font-size="21">{title}</text>
      <text x="20" y="62" fill="#52637b">{subtitle}</text>{body}
      <text x="20" y="314" font-size="14" fill="#58677c">西兰卡普织锦碎片 DIY 盲盒 · {scenario} · 数据由程序生成</text></svg>'''
    graphics[f'西兰卡普_{scenario}_{title}.svg'] = graphic
    payload = base64.b64encode(graphic.encode()).decode('ascii')
    return f'''<figure>{graphic}<figcaption>{reading}
        <a href="data:image/svg+xml;base64,{payload}" download="西兰卡普_{scenario}_{title}.svg">下载矢量图 ↓</a>
        </figcaption></figure>'''


def supply_chart(scenario, supply, total, graphics):
    peak = max(row[1] for row in supply)
    bars = []
    for index, (category, count, share, _) in enumerate(supply):
        top = 88 + index * 41
        color = RED if category == TARGET else TEAL
        bars.append(f'''<text x="20" y="{top + 15}">{category}</text>
          <rect x="178" y="{top}" width="218" height="18" fill="#edf1f5"/>
          <rect x="178" y="{top}" width="{218 * count / peak}" height="18" fill="{color}"/>
          <text x="502" y="{top + 15}" text-anchor="end" fill="{color}">{count} ({share})</text>''')
    return chart(scenario, '同类商品有多少？', f'去重后共 {total} 款，按商品编号计数', ''.join(bars),
                 '红色为直接同款，其余是替代品。占比只反映本次商品目录的构成，不能推算市场份额。', graphics)


def demand_chart(scenario, demand, total, graphics):
    body = []
    for percent in range(0, 101, 25):
        level = 255 - percent * 1.6
        body.append(f'<text x="63" y="{level + 5}" text-anchor="end">{percent}%</text>'
                    f'<path stroke="#dce3eb" d="M72 {level}H498"/>')
    for index, (price, *_) in enumerate(demand):
        left = 90 + index * 78
        if price == TEST_PRICE:
            body.append(f'<rect x="{left - 32}" y="86" width="64" height="171" fill="#f7be4630"/>')
        body.append(f'<text x="{left}" y="280" text-anchor="middle">¥{price}</text>')
    for column, color in ((1, RED), (2, TEAL)):
        points = [(90 + index * 78, 255 - 160 * row[column] / total) for index, row in enumerate(demand)]
        coordinates = ' '.join(f'{left},{top:.2f}' for left, top in points)
        dash = 'stroke-dasharray="7 5"' if column == 2 else ''
        body.append(f'<polyline fill="none" stroke="{color}" stroke-width="3" {dash} points="{coordinates}"/>')
        for left, top in points:
            body.append(f'<circle cx="{left}" cy="{top:.2f}" r="4" fill="{color}"/>')
    body.append(f'<text x="300" y="62" fill="{RED}">━ 盲盒</text><text x="400" y="62" fill="{TEAL}">┄ 自选包</text>')
    return chart(scenario, '不同标价下，多少人愿意买？', f'同一组 {total} 份问卷回答', ''.join(body),
                 '意愿率 = 最高愿付价不低于标价的人数 ÷ 全部回答数。它不等于成交率。', graphics)


def scenario_report(seed, settings, fast, query, sheets, graphics, log):
    name, assumption, target_count, premium = settings
    log(f'【{name}】{assumption}')
    raw, products, stats = collect(seed, target_count, fast, log)
    hits = search_products(products, query)
    log(f'搜索命中 {len(hits)} 款，对照商品 {len(products)-len(hits)} 款。')
    answers = simulate_answers(seed, premium)
    supply, demand = summarize(products, answers)
    count = supply[-1][1]
    _, blind, custom, blind_rate, custom_rate = demand[PRICES.index(TEST_PRICE)]
    difference = (blind - custom) * 100 / len(answers)
    scarce = count / len(products) < 0.05
    attractive = blind / len(answers) >= 0.4 and blind > custom
    if not scarce:
        verdict = '同款占比不低，不能按供给稀少来定位。'
    elif not attractive:
        verdict = '同款少，但盲盒的购买意愿未达筛选条件。'
    else:
        verdict = '同款少且盲盒意愿占优，值得做小批量试卖。'
    log(f'已生成 {len(answers)} 份问卷回答。标价 {TEST_PRICE} 元时，盲盒意愿率为 {blind_rate}，自选为 {custom_rate}。')
    log('情景判断：' + verdict)
    supply_headers = ['商品类别', '款数', '样本占比', '标价中位数（元）']
    demand_headers = ['标价（元）', '盲盒人数', '自选人数', '盲盒意愿率', '自选意愿率']
    columns = ['采集页', '编号', '标题', '类别', '标价（元）', '月销量（件）', '渠道', '图片编号', '店铺']
    exports = [
        ('搜索结果', columns, hits),
        ('原始商品', [*columns[:4], '原标价', *columns[5:], '清洗结果'], raw),
        ('有效商品', columns, products),
        ('问卷回答', ['编号', '盲盒最高愿付价（元）', '自选最高愿付价（元）'], answers),
        ('供给统计', supply_headers, supply), ('定价对照', demand_headers, demand),
    ]
    sheets['情景概览'][1].append((name, query or '全部商品', len(hits), len(products), count,
                                  len(answers), blind_rate, custom_rate, verdict))
    for label, headers, rows in exports:
        sheet = sheets.setdefault(label, (['情景（程序生成）', *headers], []))
        sheet[1].extend((name, *row) for row in rows)
    links = ''.join(csv_link(name, *entry) for entry in exports)
    if hits:
        detail = (f'匹配 {len(hits)} 款，标价中位数 {median(row[4] for row in hits):g} 元，'
                  f'月销量合计 {sum(row[5] for row in hits):,} 件。')
    else:
        detail = '没有匹配商品。'
    return f'''
      <div class="finding"><p>{name} · {assumption}</p><h2>{verdict}</h2>
        <p>全部商品中直接同款 <b>{count} / {len(products)} 款（{supply[-1][2]}）</b>。标价 {TEST_PRICE} 元时，
        盲盒有 <b>{blind} 人（{blind_rate}）</b> 愿买，自选包有 {custom} 人（{custom_rate}）愿买，
        相差 <b>{difference:+.1f} 个百分点</b>。</p></div>
      <div class="charts">{supply_chart(name, supply, len(products), graphics)}{demand_chart(name, demand, len(answers), graphics)}</div>
      <section><h2>搜索复核：{escape(query) or '全部商品'}</h2><p>{detail}供给图按完整目录计算，问卷独立生成；
        搜索只筛选本表，不改变判断标准。集市展示基础情景，另两种情景用于对照，不能相加。</p>
        <details><summary>核对匹配记录（前 12 款）</summary>{table(columns, hits[:12])}</details></section>
      <section><h2>如何判断是否值得试卖？</h2>
        <p>这里自定三项条件：同款少于 5%；{TEST_PRICE} 元时盲盒意愿率至少 40%；同价下盲盒意愿率高于自选包。
        这只是课堂筛选规则，不是行业标准。占比的分母是全部 {len(products)} 款商品；如果只看织锦碎片产品，盲盒占比为 {count / (count + supply[-2][1]):.1%}。比较范围会影响判断。</p>
        <p><strong>真实验证：</strong>先固定渠道、关键词和日期，分别记录“西兰卡普”“土家织锦 DIY”“织锦碎片盲盒”的同款和替代品，跨词去重。
        再将同材质、同配件、同价格的两种包装随机展示给不同访客，分别记录曝光、付款与退款，用实际净成交率比较盲盒和自选包。</p>
      </section>
      <section><h2>采集记录与数据表</h2>
        <p>解析 {PAGE_COUNT} 页本地商品卡 → 原始 {len(raw)} 条 → 去除 {stats['重复编号']} 条重复编号和 {stats['缺少标价']} 条缺价记录 → 有效 {len(products)} 条。
        另生成 {len(answers)} 份问卷回答。下表可用 Excel 打开（CSV）。</p>
        <div class="downloads">{links}</div>
        <details><summary>核对商品及各档标价的统计结果</summary>{table(supply_headers, supply)}{table(demand_headers, demand)}</details>
        <details><summary>查看生成假设与复现方法</summary>
          <p>随机种子 {seed}。各类别数量按供给统计表预先设定，随机打乱后分页；标价从 19、29、39、49、59、69 元等概率选取，成品另加 30 元。
          每页额外放入一条重复和一条无标价记录。商品编号不同即视为不同款，标题相同不合并。后两类织锦碎片均指西兰卡普。
          三个渠道和六家店铺均为虚构名称，按编号轮换。月销量在 1 至 500 件间随机取整数，不用于推断需求。</p>
          <p>假设每人有 80% 的概率考虑手作产品，否则两个愿付价均为 0。考虑者的自选包愿付价从 19、29、39、49、59 元中等概率抽取；
          盲盒在此基础上调整 {premium:+} 元，再等概率浮动 −10、0 或 +10 元，最低为 0 元。两组意愿的差异来自假设，不是调查发现。</p>
          <p>在程序目录运行 <code>python3 市场调研.py --seed {seed}</code>，搜索相同内容后，回到启动窗口按回车即可复现。Windows 可将 python3 换成 py。每次采集单独保存。</p>
        </details></section>'''


STYLE = '''
*{box-sizing:border-box}
body{margin:0;color:#172948;background:#f1f4f8;font:16px/1.75 Arial,"PingFang SC","Microsoft YaHei",sans-serif}
header{background:#172948;color:white}
main,.cover{width:min(1140px,92%);margin:auto}
.cover{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:204px}
.cover svg{width:29%;max-height:204px}
h1,h2,p,figure{margin:0}
h1{font:700 clamp(26px,3.1vw,44px)/1.35 "Songti SC",SimSun,serif;margin:10px 0}
header p{color:#d8e3f3;font-size:15px}
header strong{color:#ffd584;letter-spacing:.08em}
nav,.downloads{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
nav{padding:24px 0 12px}
button,a,summary{cursor:pointer;font:inherit;font-weight:600;color:#086863}
button,.downloads a{background:white;border:1px solid #bdcbd5;border-radius:6px;padding:6px 18px;text-decoration:none}
button[aria-pressed=true],button:hover,.downloads a:hover{background:#086863;border-color:#086863;color:white}
button:last-child{margin-left:auto}
:focus-visible{outline:3px solid #c35320;outline-offset:3px}
.finding{margin:12px 0 22px;border-left:5px solid #bc354b;padding-left:18px}
h2{font-size:clamp(20px,2vw,26px);line-height:1.5}
.finding p:first-child{font-size:15px;color:#56647a}
.finding h2{margin:3px 0}
b{color:#aa263c}
.charts{display:grid;grid-template-columns:1fr 1fr;gap:18px}
figure,section{background:white;border-radius:10px;border:1px solid #dfe6ee;min-width:0}
figure{overflow:hidden}
figure svg{display:block;width:100%;height:auto}
figcaption{border-top:1px solid #e2e6ec;padding:12px 20px;color:#435773;font-size:15px}
figcaption a{white-space:nowrap}
section{padding:20px 24px;margin-top:18px}
section p,.downloads,details{margin-top:10px}
summary{padding-top:8px}
.scroll{overflow:auto;margin:15px 0}
table{border-collapse:collapse;width:100%;white-space:nowrap;font-variant-numeric:tabular-nums}
th,td{padding:6px 12px;text-align:right;border-bottom:1px solid #dfe6ee}
th:first-child,td:first-child{text-align:left}
th{background:#edf3f7}
footer{padding:24px 0;color:#52637b;font-size:14px}
@media(max-width:840px){.charts{grid-template-columns:1fr}.cover{min-height:0;padding:24px 0}.cover svg{display:none}}
@media(max-width:540px){nav{gap:6px}button,.downloads a{padding:6px 9px;font-size:14px}section{padding:16px}button:last-child{margin-left:0}}
@media print{
 body{background:white;font-size:11pt}header{background:white;color:#172948}header strong,header p{color:#172948}
 .cover{min-height:0;padding:0}.cover svg,nav,a,.downloads{display:none}
 main,.cover{width:100%}.charts{grid-template-columns:1fr 1fr;gap:8px}
 figure,section,table{break-inside:avoid}figcaption,section{padding:9px;font-size:10pt}
}
'''


def woven_border():
    motif = ('000000010000000', '000000121000000', '000001232100000',
             '100012141210001', '210121444121012', '321214252412123',
             '212142555241212', '121442535244121')
    palette = ('', '#f6c366', '#d34654', '#f8e4c4', '#36a79e', '#ffb64b')
    stitches = []
    for vertical, row in enumerate(motif + motif[-2::-1]):
        for horizontal, shade in enumerate(row):
            if shade != '0':
                stitches.append(f'<rect x="{horizontal * 6}" y="{vertical * 6}" '
                                f'width="6" height="5.5" fill="{palette[int(shade)]}"/>')
    return (f'<svg viewBox="0 0 270 180" aria-hidden="true"><pattern id="weave" width="90" height="90" '
            f'patternUnits="userSpaceOnUse">{"".join(stitches)}</pattern>'
            '<rect width="270" height="180" fill="url(#weave)"/></svg>')


def report(seed, fast, query, sheets, graphics, log, excel):
    controls, panels = [], []
    for index, settings in enumerate(SCENARIOS):
        controls.append(f'<button data-index="{index}" aria-pressed="{str(index == 0).lower()}">{settings[0]}</button>')
        hidden = 'hidden' if index else ''
        panel = scenario_report(seed, settings, fast, query, sheets, graphics, log)
        panels.append(f'<article {hidden}>{panel}</article>')
    log('汇总搜索结果、原始记录与清洗结果，写入 Excel 工作簿…')
    write_excel(excel, sheets)
    workbook = base64.b64encode(excel.read_bytes()).decode('ascii')
    return f'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>西兰卡普织锦碎片 DIY 盲盒｜市场机会情景分析</title><style>{STYLE}</style></head>
      <body><header><div class="cover"><div><strong>市场机会情景分析</strong>
      <h1>西兰卡普织锦碎片 DIY 盲盒</h1>
      <p>商品和问卷均由 Python 生成，未访问电商平台或访谈消费者。不能据此证明真实市场空白。</p></div>
      {woven_border()}</div></header>
      <main><nav aria-label="选择情景">{''.join(controls)}
      <a download="{escape(excel.name)}" href="data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,{workbook}">下载 Excel ↓</a>
      <button onclick="window.print()">打印 / 存为 PDF</button></nav>
      {''.join(panels)}<footer>离线分析报告　·　随机种子 {seed}</footer></main>
      <script>
      const panels = document.querySelectorAll('article');
      const controls = document.querySelectorAll('[data-index]');
      controls.forEach(button => button.addEventListener('click', () => {{
        controls.forEach(control => control.setAttribute('aria-pressed', String(control === button)));
        panels.forEach((panel, index) => panel.hidden = index !== Number(button.dataset.index));
      }}));
      </script></body></html>'''


SHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
OFFICE_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PACKAGE_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'


def worksheet(headers, rows):
    widths = {'标题': 46, '类别': 26, '搜索词': 40, '情景判断': 58, '商品类别': 26}
    columns = ''.join(f'<col min="{index}" max="{index}" width="{widths.get(label, max(16, len(label)*2+5))}" customWidth="1"/>'
                      for index, label in enumerate(headers, 1))
    parts = [f'<worksheet xmlns="{SHEET_NS}"><sheetViews><sheetView workbookViewId="0">'
             '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
             f'</sheetView></sheetViews><cols>{columns}</cols><sheetData>']
    for number, values in enumerate([headers, *rows], 1):
        parts.append(f'<row r="{number}" ht="{26 if number == 1 else 20}" customHeight="1">')
        for index, value in enumerate(values):
            address = chr(65 + index) + str(number)
            if isinstance(value, (float, int)):
                parts.append(f'<c r="{address}"><v>{value}</v></c>')
            elif number > 1 and ('意愿率' in headers[index] or headers[index] == '样本占比'):
                parts.append(f'<c r="{address}" s="2"><v>{float(value[:-1])/100:.5f}</v></c>')
            else:
                parts.append(f'<c r="{address}" t="inlineStr" s="{int(number == 1)}"><is><t>{escape(value)}</t></is></c>')
        parts.append('</row>')
    end = chr(64 + len(headers)) + str(len(rows) + 1)
    parts.append(f'</sheetData><autoFilter ref="A1:{end}"/></worksheet>')
    return ''.join(parts)


def write_excel(path, sheets):
    styles = f'''<styleSheet xmlns="{SHEET_NS}">
      <numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts>
      <fonts count="2"><font><sz val="11"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/></font></fonts>
      <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FF172948"/></patternFill></fill></fills>
      <borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFill="1" applyFont="1"/>
      <xf xfId="0" numFmtId="164" applyNumberFormat="1"/></cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'''
    mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
    types = [f'<Override PartName="/xl/workbook.xml" ContentType="{mime}sheet.main+xml"/>',
             f'<Override PartName="/xl/styles.xml" ContentType="{mime}styles+xml"/>']
    relations = [f'<Relationship Id="styles" Type="{OFFICE_NS}/styles" Target="styles.xml"/>']
    tabs = []
    with ZipFile(path, 'w', ZIP_DEFLATED) as book:
        for index, (label, data) in enumerate(sheets.items(), 1):
            filename = f'worksheets/sheet{index}.xml'
            book.writestr('xl/' + filename, worksheet(*data))
            tabs.append(f'<sheet name="{label}" sheetId="{index}" r:id="rId{index}"/>')
            relations.append(f'<Relationship Id="rId{index}" Type="{OFFICE_NS}/worksheet" Target="{filename}"/>')
            types.append(f'<Override PartName="/xl/{filename}" ContentType="{mime}worksheet+xml"/>')
        book.writestr('xl/styles.xml', styles)
        book.writestr('xl/workbook.xml', f'<workbook xmlns="{SHEET_NS}" xmlns:r="{OFFICE_NS}"><sheets>{"".join(tabs)}</sheets></workbook>')
        book.writestr('xl/_rels/workbook.xml.rels', f'<Relationships xmlns="{PACKAGE_NS}">{"".join(relations)}</Relationships>')
        book.writestr('_rels/.rels', f'<Relationships xmlns="{PACKAGE_NS}"><Relationship Id="rId1" Type="{OFFICE_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        book.writestr('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                      f'<Default Extension="xml" ContentType="application/xml"/>{"".join(types)}</Types>')


def generate(path, seed, fast, query, log):
    sheets = {'情景概览': (['情景（程序生成）', '搜索词', '匹配款数', '目录款数', '同款数', '问卷回答数',
                           '39元盲盒意愿率', '39元自选意愿率', '情景判断'], [])}
    graphics = {}
    log(f'关键词：{query or "全部商品"} · 3 个本地渠道，随机种子 {seed}')
    excel = path.with_suffix('.xlsx')
    path.parent.mkdir(parents=True, exist_ok=True)
    content = report(seed, fast, query, sheets, graphics, log, excel)
    log('生成 6 张 SVG 矢量图与三情景报告…')
    for filename, graphic in graphics.items():
        (path.parent / filename).write_text(graphic, encoding='utf-8')
    path.write_text(content, encoding='utf-8')
    log(f'已保存至 {path.parent.resolve()}')


def clean_query(text):
    return ''.join(char for char in text if char.isprintable()).strip()[:60]


class MarketHandler(BaseHTTPRequestHandler):
    timeout = 15

    def log_message(self, *args):
        pass

    def reply(self, content, kind='text/html; charset=utf-8'):
        if isinstance(content, str):
            content = content.encode()
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self'; script-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
        self.end_headers()
        try:
            self.wfile.write(content)
        except (BrokenPipeError, ConnectionResetError):
            self.close_connection = True

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path in self.server.pages:
            self.reply(self.server.pages[url.path])
        elif url.path in self.server.assets:
            self.reply(self.server.assets[url.path], mimetypes.guess_type(url.path)[0] or 'application/octet-stream')
        elif url.path == '/api/search':
            params = parse_qs(url.query)
            query = clean_query(params.get('q', [''])[0])
            page = params.get('page', ['1'])[0]
            if not page.isascii() or not page.isdigit() or len(page) > 3:
                self.send_error(400)
                return
            results = search_products(self.server.catalog, query)
            order = params.get('sort', ['default'])[0]
            if order in ('low', 'high', 'sales'):
                column = 5 if order == 'sales' else 4
                results.sort(key=lambda row: row[column], reverse=order != 'low')
            pages = max(1, (len(results) + 11) // 12)
            page = min(pages, max(1, int(page)))
            cards = [card(code, title, category, f'￥{price:.2f}', sales, channel, image)
                     for _, code, title, category, price, sales, channel, image, _shop in results[(page-1)*12:page*12]]
            if self.headers.get('X-Market') == 'search':
                with self.server.search_lock:
                    self.server.pending = (query, len(results)) if results else None
                    if not self.server.collecting:
                        show_search(self.server.pending)
            self.reply(json.dumps(dict(query=query, page=page, pages=pages, total=len(results), cards=''.join(cards))),
                       'application/json')
        else:
            self.send_error(404)


def show_search(pending):
    if pending is None:
        print('没有匹配商品，请在网页换个关键词搜索。', flush=True)
        return
    query, total = pending
    print(f'当前搜索：“{query or "全部商品"}” · 匹配 {total} 款。确认后在此窗口按回车采集。', flush=True)


def open_results(folder):
    try:
        if sys.platform == 'win32':
            os.startfile(str(folder))
        else:
            command = 'open' if sys.platform == 'darwin' else 'xdg-open'
            subprocess.run([command, str(folder)], check=True, timeout=5)
    except (OSError, subprocess.SubprocessError) as error:
        print(f'文件已保存，但无法自动打开文件夹（{error}）。请手动打开：{folder}', flush=True)


def terminal_collect(server, args):
    def log(message):
        print(f'{datetime.now():%H:%M:%S}  {message}', flush=True)

    while True:
        if input().strip():
            print('无需输入文字，请直接按回车采集。', flush=True)
            continue
        with server.search_lock:
            if server.pending is None:
                print('请先在网页搜索，等这里显示匹配商品数量后再按回车。', flush=True)
                continue
            selected = server.pending
            server.pending = None
            server.collecting = True
        query, total = selected
        stamp = datetime.now().strftime('%Y%m%d_%H%M%S_%f')
        path = ROOT / '采集结果' / stamp / '西兰卡普市场分析.html'
        log(f'开始采集：“{query or "全部商品"}” · 基础情景匹配 {total} 款，另保留完整目录作对照。')
        try:
            generate(path, args.seed, args.fast, query, log)
        except OSError as error:
            log(f'写入失败：{error}。请检查程序目录是否可写，再重新搜索。')
        else:
            log(f'采集完成。Excel：{path.with_suffix(".xlsx")}')
            open_results(path.parent)
        with server.search_lock:
            server.collecting = False
            if server.pending is not None:
                show_search(server.pending)
            else:
                print('继续采集请在网页重新搜索，结束请按 Ctrl+C。', flush=True)


def serve(args):
    _, products, _ = collect(args.seed, SCENARIOS[0][2], True, lambda *args: None)
    with ThreadingHTTPServer(('127.0.0.1', 0), MarketHandler) as server:
        origin = f'http://127.0.0.1:{server.server_port}'
        with ZipFile(ROOT / '首页资源.zip') as archive:
            server.pages = {'/': archive.read('index.html'), '/search': (ROOT / '织锦集市.html').read_bytes()}
            server.assets = {'/index/' + name: archive.read(name) for name in archive.namelist()
                             if name.startswith(('css/', 'images/', 'fonts/'))}
        server.assets['/home.css'] = (ROOT / 'home.css').read_bytes()
        with ZipFile(ROOT / '商品缩略图.zip') as archive:
            server.assets.update({f'/image/{index}.jpg': archive.read(f'{index}.jpg') for index in range(len(ITEMS))})
        server.catalog = products
        server.search_lock = threading.Lock()
        server.pending = None
        server.collecting = False
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            print(f'西兰卡普 | 市场调研首页：{origin}/   结束后按 Ctrl+C 停止。', flush=True)
            print(f'在首页搜索“{KEYWORD}”，看到商品后切回此窗口，核对关键词并按回车采集。', flush=True)
            print('商品和问卷由 Python 在本机生成。采集完成后会打开 Excel 所在文件夹。', flush=True)
            if not args.no_browser:
                webbrowser.open(origin + '/')
            terminal_collect(server, args)
        except (KeyboardInterrupt, EOFError):
            print('\n本地集市已关闭。')
        finally:
            server.shutdown()
            worker.join()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--seed', type=int, default=2026, help='随机种子，默认 2026')
    parser.add_argument('--fast', action='store_true', help='略过每页 0.12 秒的讲解停顿')
    parser.add_argument('--no-browser', action='store_true', help='只启动集市，不自动打开浏览器')
    parser.add_argument('--output', type=Path, help='跳过集市，直接生成指定 HTML、同名 Excel 和 6 张图（覆盖同名文件）')
    parser.add_argument('--query', default=KEYWORD, help='配合 --output 指定搜索词')
    args = parser.parse_args()
    if not args.output:
        serve(args)
        return
    if args.output.suffix.lower() != '.html':
        parser.error('输出文件请使用 .html 后缀')
    print(f'西兰卡普织锦碎片 DIY 盲盒 | 离线采集 | 随机种子 {args.seed}')
    print('本地构造商品网页 → 分页解析 → 去重清洗 → 生成问卷回答 → 对照分析。全部数据由程序生成。')
    try:
        generate(args.output, args.seed, args.fast, clean_query(args.query), lambda message: print(message, flush=True))
    except OSError as error:
        parser.error(f'写入报告失败：{error}。请用 --output 指定可写目录下的 HTML 文件。')
    print(f'\n完成。请双击打开：{args.output.resolve()}\n可切换情景、下载 Excel、CSV 和 SVG 图表，或打印为 PDF。')


if __name__ == '__main__':
    main()
