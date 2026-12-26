#!/usr/bin/env python3
"""Refresh public headlines and public deals. No library or user information leaves the browser."""
import json, urllib.request, xml.etree.ElementTree as ET, email.utils, datetime, re, html
from pathlib import Path
from urllib.parse import urlparse
UTC=datetime.timezone.utc
now=datetime.datetime.now(UTC)
out=Path('hub-data.json')
try:
    previous=json.loads(out.read_text())
except (OSError,ValueError):
    previous={}
def get(url):
    req=urllib.request.Request(url,headers={'User-Agent':'GamingHubFeedReader/1.0','Accept':'application/json, application/rss+xml, application/xml, text/xml;q=0.9,*/*;q=0.1'})
    with urllib.request.urlopen(req,timeout=22) as r:
        return r.read(5_000_000)
def safe(url):
    return url if isinstance(url,str) and urlparse(url).scheme=='https' and urlparse(url).netloc else ''
def clean(v):
    return html.unescape(re.sub(r'<[^>]+>','',str(v or ''))).strip()
def date(v):
    try:
        d=email.utils.parsedate_to_datetime(v)
        return d.astimezone(UTC).isoformat()
    except Exception: return ''
feeds={'GameStar':'https://www.gamestar.de/rss/gaming.rss','GamePro':'https://www.gamepro.de/rss/gpnews.rss','Eurogamer.de':'https://www.eurogamer.de/feed'}
heads=[]; errors=[]; successes=[]
for source,url in feeds.items():
    try:
        root=ET.fromstring(get(url))
        for item in root.findall('.//item')[:70]:
            link=safe((item.findtext('link') or '').strip())
            title=clean(item.findtext('title'))[:240]
            if link and title:
                heads.append({'title':title,'url':link,'source':source,'date':date(item.findtext('pubDate') or '')})
        successes.append(source)
    except Exception as e:
        errors.append(source); print(f'{source}: {type(e).__name__}')
try:
    raw=json.loads(get('https://www.gamerpower.com/api/giveaways'))
    if not isinstance(raw,list): raise ValueError('unexpected response')
    giveaways=[]
    for x in raw[:150]:
        if not isinstance(x,dict) or not safe(x.get('gamerpower_url')): continue
        if str(x.get('status','Active')).lower()!='active': continue
        giveaways.append({'id':str(x.get('id')),'title':clean(x.get('title'))[:160],'platforms':clean(x.get('platforms'))[:160],'type':clean(x.get('type'))[:50],'url':x['gamerpower_url'],'end':clean(x.get('end_date'))[:60]})
    successes.append('GamerPower')
except Exception as e:
    giveaways=previous.get('giveaways',[]); errors.append('GamerPower'); print(f'GamerPower: {type(e).__name__}')
try:
    url='https://www.cheapshark.com/api/1.0/deals?onSale=1&pageSize=60&sortBy=Savings'
    raw=json.loads(get(url))
    if not isinstance(raw,list): raise ValueError('unexpected response')
    deals=[]
    for x in raw:
        try:
            sale=float(x['salePrice']);normal=float(x['normalPrice'])
            if sale>=normal or sale<0 or normal<=0: continue
            deals.append({'id':str(x['dealID']),'title':clean(x['title'])[:160],'sale':sale,'regular':normal,'steamAppID':str(x.get('steamAppID') or ''),'thumb':safe(x.get('thumb')),'storeID':str(x.get('storeID') or '')})
        except (ValueError,TypeError,KeyError): continue
    successes.append('CheapShark')
except Exception as e:
    deals=previous.get('deals',[]);errors.append('CheapShark');print(f'CheapShark: {type(e).__name__}')
# Retain a short recent archive for personal-title matching. No full article text.
cutoff=(now-datetime.timedelta(days=30)).isoformat()
unique={}
for x in previous.get('news',[])+heads:
    if x.get('date','')>=cutoff and safe(x.get('url')): unique[x['url']]=x
news=sorted(unique.values(),key=lambda x:x.get('date',''),reverse=True)[:350]
timestamps=dict(previous.get('sourceUpdated',{}))
for source in successes:timestamps[source]=now.isoformat()
data={'updated':now.isoformat(),'sourceUpdated':timestamps,'errors':errors,'news':news,'giveaways':giveaways,'deals':deals}
out.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
print(f'{len(news)} headlines, {len(giveaways)} giveaways, {len(deals)} PC deals; failed: {errors}')
