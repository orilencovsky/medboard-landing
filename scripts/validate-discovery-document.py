#!/usr/bin/env python3
"""Parse externally fetched public documents; never makes network requests."""
import json, sys
from html.parser import HTMLParser
from urllib.parse import urlparse
import xml.etree.ElementTree as ET

ORIGIN = 'https://meduxa.ai'
class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title_text = []; self.h1_text = []; self.in_title = False; self.in_h1 = False
        self.lang = None; self.canonicals = []; self.robots = []; self.body = False; self.h1 = False; self.title = False; self.head = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'html': self.lang = a.get('lang')
        if tag == 'head': self.head = True
        if tag == 'body': self.body = True
        if tag == 'h1' and self.body: self.h1 = True; self.in_h1 = True
        if tag == 'title' and self.head: self.title = True; self.in_title = True
        if tag == 'link' and self.head and 'canonical' in (a.get('rel') or '').lower().split(): self.canonicals.append(a.get('href'))
        if tag == 'meta' and self.head and (a.get('name') or '').lower() in ('robots','googlebot','bingbot'): self.robots.append(a.get('content') or '')
    def handle_data(self, data):
        if self.in_title: self.title_text.append(data)
        if self.in_h1: self.h1_text.append(data)
    def handle_endtag(self,tag):
        if tag == 'title': self.in_title = False
        if tag == 'h1': self.in_h1 = False
        if tag == 'head': self.head = False

def validate(data):
    path, body = data['path'], data['body']
    if path == '/sitemap.xml':
        doc = ET.fromstring(body)
        ns = {'s':'http://www.sitemaps.org/schemas/sitemap/0.9','x':'http://www.w3.org/1999/xhtml'}
        if doc.tag != '{http://www.sitemaps.org/schemas/sitemap/0.9}urlset': raise ValueError('not an XML sitemap urlset')
        urls = [e.text for e in doc.findall('s:url/s:loc',ns)]
        expected = set(data['expected'])
        if not expected.issubset(set(urls)): raise ValueError('sitemap missing expected URLs')
        for url in urls + [e.get('href') for e in doc.findall('.//x:link',ns)]:
            p = urlparse(url or '')
            if p.scheme != 'https' or p.netloc != 'meduxa.ai': raise ValueError('non-public sitemap URL')
    else:
        page = Page(); page.feed(body); page.close()
        if not page.body or not page.h1 or not page.title: raise ValueError('missing HTML body, title or H1')
        if 'meduxa' not in ''.join(page.title_text).lower() or not ''.join(page.h1_text).strip(): raise ValueError('missing MeduXa title or H1 text')
        if page.lang != ('en' if path == '/en' else 'he'): raise ValueError('wrong language')
        if page.canonicals != [ORIGIN+path]: raise ValueError('wrong canonical')
        for content in page.robots:
            if any(token in ('none','noindex') for token in content.lower().replace(',', ' ').split()): raise ValueError('noindex meta')
try:
    validate(json.load(sys.stdin))
except Exception as exc:
    print(str(exc), file=sys.stderr); sys.exit(1)
