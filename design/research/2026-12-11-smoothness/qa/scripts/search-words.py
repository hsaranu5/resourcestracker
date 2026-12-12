"""Round 39: "open" alone, dates such as 12/24, toothache, electricity, light/power/gas bills, winter coats, "nowhere to go", "emergency room" and the overdose words; a service's own time in a bracket can be searched; no lookbehind in any pattern, because iPhones below iOS 16.4 can't read one (S35).
Round 38: any way of saying when is left out of the search ("food on sunday", "shelter after 5pm", "pantry next week"), "food now" asks for what is open now, and a bracket that gives a service its own time ("(lunch at 12pm)") is read as that service's hours (S34).
Round 37: time words left out, open_now and other_time (S33).
Round 36: a typed service that isn't a health one must be said to be free too ("free clinic housing"), at every kind of place (S32).
Round 35: a half-typed word finds the places and reads the hours and prices of each word it can become, half-typed phrases are swapped, half-typed fillers are dropped, "soup" is a meal, every typed service must be said to be free, and "Ask what it costs" only shows with "free" typed (S31).
Round 34: a bracket can name a service ("(lunch only)", "(with pantry)"), meal words read breakfast, lunch and dinner hours, "food pantry" and "HIV testing" are one service, "medical" is a clinic, "lunches" loses its -es, and a price hides a place from "free" only when nothing typed is said to be free there (S30).
Round 33: ID words skip what a place asks you to bring, clinics include primary care, distress words, "section 8", typed phone numbers, and a searched service no longer borrows another service's hours (S29).
Round 32: plurals also find their same-meaning words, more fillers, the word being typed stands in for the same-meaning word it starts, and a place's general hours count for its own kind of service (S28).
Round 31: abuse, drug, tooth and feed words, closest matches when no place has every word, "Ask what it costs" for any place once a health word is typed, and which hours segments a searched service picks (S27).
Round 30: -ies meets -y, "pants" and other clothes words, and the two Kansas Cities as one word each (S26).
Round 29: no pet clinic without a pet word, women -> domestic violence shelters, whole words after the plural is cut, and everyday phrases (S25).
Round 28: "free" leaves out a place that names a price, and marks health places that don't say free (S24).
Round 27: fillers homeless/free/tonight/can/get/somewhere/there, bathroom -> shower (S23).
Search hits on the live list: today's whole-phrase rule against every-word matching.
Round 26 added the phrases and the words from "hungry" on (S22).
Usage: python3 -I search-words.py <resources.json saved from /api/resources>"""
import functools,json,re,sys
d=json.load(open(sys.argv[1])); d=d if isinstance(d,list) else d.get('data') or d.get('resources')
OLD=['name','organization','services','description','zip_code','address']; NEW=OLD+['type','city','eligibility']
hay=lambda r,f:' '.join(str(r[k]) for k in f if r.get(k)).lower()
STOP=set('a an and at by find for help i in me my near need of or the to where with can free get homeless somewhere something tonight open now today place am im m we us our are is look looking want have how do who see please nearest closest walk what whats right rn currently still hour hours tomorrow weekend weekends this on that thats which when opens opened opening time times schedule does do did'.split())|{x+s for x in 'monday tuesday wednesday thursday friday saturday sunday'.split() for s in ('','s')}
SIX={'homeless','free','tonight','can','get','somewhere','place'}
SAME={'dentist':['dental'],'doctor':['medical','clinic','primarycare'],'hygiene':['shower'],'bathroom':['shower'],'restroom':['shower'],'toilet':['shower'],'toilets':['shower'],'clinic':['medical','primarycare'],'medical':['clinic','primarycare'],'detox':['substance','recovery','addiction'],'rehab':['substance','recovery','addiction'],'vet':['veteran'],'vets':['veteran'],'bed':['shelter'],'beds':['shelter'],'pantry':['pantries','grocer'],'pantries':['pantry','grocer'],'grocery':['pantry'],'groceries':['pantry'],'stamps':['snap'],'foodstamps':['snap'],'clothes':['clothing'],'clothing':['clothes'],'lawyer':['legal'],'attorney':['legal'],
 'hungry':['food'],'medicine':['medication','prescription','pharmacy'],'bill':['utility','utilities'],'bills':['utility','utilities'],'electric':['utility','utilities'],'sleep':['shelter'],'stay':['shelter'],
 'women':['domestic'],'woman':['women','domestic'],'womens':['women','domestic'],'eat':['meal'],'soup':['meal'],'kid':['child','youth'],'kids':['child','youth'],'teen':['youth'],'teens':['youth'],'eviction':['rent'],'coat':['clothing'],'coats':['clothing'],**{w:['clothing'] for w in ('pants','shoes','socks','shirt','shirts','jacket','jackets')},'abuse':['domestic'],'abused':['abuse','domestic'],'abusive':['abuse','domestic'],'drug':['substance','recovery','addiction'],'drugs':['substance','recovery','addiction'],'tooth':['dental'],'toothache':['dental'],'nowhere':['shelter'],'power':['utility','utilities'],'electricity':['utility','utilities'],**{w:['substance','recovery','addiction','suicide'] for w in ('overdosing','overdoses','narcan','naloxone')},'teeth':['dental'],'feed':['food','meal'],'dog':['pet'],'dogs':['pet'],'cat':['pet'],'cats':['pet'],'animal':['pet'],'animals':['pet'],
 'suicidal':['suicide'],'raped':['rape'],'assaulted':['assault'],'abuser':['abuse','domestic'],'beaten':['domestic'],'overdose':['substance','recovery','addiction','suicide'],'overdosed':['substance','recovery','addiction','suicide'],'panic':['mental'],'anxiety':['mental'],'depressed':['mental'],'depression':['mental'],'ssn':['vital'],'birth':['vital'],'certificate':['vital'],'kill':['suicide'],'killing':['suicide'],'license':['id'],'identification':['id']}
BRING={'id','identification','photo','license','birth','certificate','social','security','ssn','card','proof'}  # what a place asks you to bring: never looked for in eligibility
PETS={'pet','pets','dog','dogs','cat','cats','animal','animals','vet','vets','veterinary','veterinarian','spay','neuter'}
PHRASES={**{w+' bill':'electric bill' for w in ('light','power','gas','heating')},**{'winter '+w:'coat' for w in ('coat','clothes','clothing','jacket')},**{'nowhere to '+w:'shelter' for w in ('go','sleep','stay','live')},'emergency room':'clinic','lunch time':'lunch','dinner time':'dinner','breakfast time':'breakfast','right now':'now','open late':'open','open early':'open','this morning':'today','this afternoon':'today','this evening':'today','in the morning':'today','in the evening':'today','at night':'tonight','tomorrow morning':'tomorrow','tomorrow night':'tomorrow','kill myself':'suicide','hurt myself':'suicide','end my life':'suicide','want to die':'suicide','section 8':'housing authority','photo id':'id','state id':'id','id card':'id','lost my id':'id','lost id':'id','replace my id':'id','replace id':'id','social security card':'id','social security':'id','panic attack':'panic','kansas city kansas':'kck','kansas city ks':'kck','kcks':'kck','kansas city missouri':'kcmo','kansas city mo':'kcmo','kc mo':'kcmo','food pantry':'pantry','food pantries':'pantry','food bank':'pantry','primary care':'clinic','soup kitchen':'meal','place to sleep':'shelter','place to stay':'shelter','urgent care':'clinic','medical equipment':'equipment'}
WHOLE={'toilet','toilets','bathroom','restroom','pants','kck','kcmo'}
words=lambda s:re.findall(r"[a-z0-9]+",s.lower().replace("'s",'s').replace("’s",'s'))
fold=lambda x:x[:-3]+'y' if x.endswith('ies') and len(x)>4 else x
DAY=re.compile(r"\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b|\b(daily|weekdays|noon|am|pm|from|to|and|or|st|nd|rd|th)\b|\d+(st|nd|rd|th)?(:\d+)?(am|pm)?",re.I)
label=lambda seg:words(DAY.sub(' ',re.sub(r'\([^)]*\)','',seg)))
ONLY=re.compile(r'\(([^)]*) only\)',re.I); WITH=re.compile(r'\(with ([^)]*)\)',re.I)
only=lambda seg:[x for x in words(' '.join(ONLY.findall(seg))) if one(x) in SERVICES and one(x) not in ('phone','referral')]  # "(lunch only)": the segment is for that service alone
also=lambda seg:[x for x in words(' '.join(WITH.findall(seg))) if one(x) in SERVICES and one(x) not in ('phone','referral')]  # "(with pantry)": that service runs then too, and the segment stays a general one
AT=re.compile(r'\s*\(([a-z]+) at ((?:\d{1,2}(?::\d\d)?\s?(?:am|pm))|noon)\)',re.I)
def segments(h):  # the hours, cut at ";"; "Mon-Fri 8:30am-2:30pm (lunch at 12pm)" is two: the place's own hours, and "Mon-Fri lunch 12pm"
    out=[]
    for x in [x.strip() for x in (h or '').split(';') if x.strip()]:
        m=AT.search(x)
        if m and one(m[1].lower()) in SERVICES: out+=[AT.sub('',x),f"{re.split(r'[0-9]',x)[0].strip()} {m[1]} {m[2]}"]
        else: out.append(x)
    return out
def rwords(r,f=NEW):  # a record's words: its own, each -ies word also as -y, and kck / kcmo for the two cities that share a name
    h=words(hay(r,f).replace('medical equipment','equipment').replace('primary care','primary care primarycare')); h+=[x for s in (r['hours'] or '').split(';') if re.search(r'\d',s) for x in label(s)+[m[0].lower() for m in AT.findall(s)]]; h+=[fold(x) for x in h if fold(x)!=x]
    if r['city']=='Kansas City': h+=[{'KS':'kck','MO':'kcmo'}.get(r['state'],'')]
    return h
ALL={x for r in d for x in rwords(r)}
one=lambda w:fold(w) if fold(w)!=w else w[:-2] if re.search('(ch|sh|x|ss)es$',w) else w[:-1] if w.endswith('s') and len(w)>3 else w  # a typed word without its plural ending
same=lambda w:SAME.get(w) or SAME.get(one(w),[])
def old(r,q): return q in hay(r,OLD)
PRICE=re.compile(r'\$\s?\d|co-?pay',re.I)
class FREE:  # "toll-free" and "judgement-free" are taken out first
    search=staticmethod(lambda s:re.search(r'\bfree\b',re.sub(r'\b(?:toll|judge?ment)-free\b',' ',s,flags=re.I),re.I))
def says_free(r,q=''):  # free for what was searched: the place's name, eligibility or a bare "Free" speaks for all of it, a service or sentence only for what it names
    if 'sliding' in hay(r,NEW): return False
    parts=(r['services'] or '').split(';'); ws={w for w in words(q) if w not in STOP and ({w,one(w)}&HEALTH or one(w) in SERVICES)}
    if FREE.search(f"{r['name']} {r['eligibility'] or ''}") or 'free' in [x.strip().lower() for x in parts]: return True
    said=[words(x) for x in parts+re.split(r'[.!?]',r['description'] or '') if FREE.search(x)]
    return bool(said) and all(any(y.startswith(v) for x in said for y in x for v in [one(w)]+same(w) if v!='health') for w in ws)  # every typed service, not just one of them
def names_free(r,q):  # a service or sentence that says "free", names no price and names every typed word that is a service; with only "free" typed, any such service
    said=[x for x in (r['services'] or '').split(';')+re.split(r'[.!?;]',r['description'] or '') if FREE.search(x) and not PRICE.search(x)]
    ws=[w for w in words(q) if w not in STOP and one(w) in SERVICES]
    return bool(said) and all(any(y.startswith(a) for x in said for y in words(x) for a in kin(w)) for w in ws)
HEALTH={'dentist','dental','tooth','teeth','toothache','doctor','clinic','medical','medicine','medication','prescription','pharmacy','glasses'}
DAYS=r'(?:mon|tue|wed|thu|fri|sat|sun)(?:day|sday|nesday|rsday|urday|s|rs|r)?s?'
PART=r'(?:morning|afternoon|evening|night|nite|noon)s?'
CLOCK=r"\d{1,2}(?::\d\d)? ?(?:am|pm|a\.m\.?|p\.m\.?|o'?clock)"
WHEN=r'(?:today|tonight|tonite|tomorrow|tomorow|tommorow|tommorrow|tmrw|tmr|2morrow|weekends?|weekdays?|every ?day|daily|overnight|later|soon|holidays?|christmas(?: (?:day|eve))?|xmas|thanksgiving|easter|new years?(?: (?:day|eve))?|24 ?/ ?7|24 7|24 ?(?:hours?|hrs?))'
MONTH=r'(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]* \d{1,2}(?:st|nd|rd|th)?|on \d{1,2}/\d{1,2}'
LEAD=r'(?:(?:open|on|at|by|before|after|until|till?|past|from|around|in|for|during|the|this|next|every|each|all|late|early|1st|2nd|3rd|4th|first|second|third|fourth|last) )*'
NOW=r"(?:(?:right )?now|rn|right away|asap|immediately|at (?:the|this) moment|this (?:minute|second))"
TIMES=re.compile(rf"\b{LEAD}(?:(?:{DAYS}|{WHEN})(?: (?:{PART}|at {CLOCK}))?|{MONTH}|{CLOCK}(?: ?(?:to|-|until|till) ?{CLOCK})?|(?:late |early |mid ?)?(?:afternoon|evening|night|nite|noon|midnight)s?)\b|\b(?:open |on |in |during |the |this |every |each |early |late )+mornings?\b|\b(?:this|next|every|all|each|the|in|of|during) (?:the )?(?:day|week|month)\b|\b(?:the )?(?:start|beginning|middle|end) of (?:the|this|next) (?:week|month)\b|\b(?:at|by|before|after|until|till?|past|around) (?:\d{{1,2}}(?::\d\d)?|late)\b|\bopen (?:late|early)\b|\b(?:after|before) (?:work|school)\b",re.I)
DATE=re.compile(r'\b(?:1[0-2]|0?[1-9])/(?:3[01]|[12]\d|0?[1-9])(?:/\d{2,4})?\b')  # a bare 12/24 is a date, unless a place's name holds it (Project 10/20)
MORNING=re.compile(r'\bmornings?\b(?: ([a-z]+))?',re.I)
@functools.lru_cache(None)
def untimed(q,by=' '):  # the typed text without the words that say when; "morning" stays where it begins a place's name ("morning star")
    q=re.sub(rf'\b{NOW}\b',by,TIMES.sub(by,q),flags=re.I); q=DATE.sub(lambda m:m[0] if any(m[0] in r['name'] for r in d) else by,q)
    keep=lambda m:m[0] if (m[1] and any('morning '+m[1].lower() in ' '.join(words(r['name'])) for r in d)) or not re.search('[a-z0-9]',(q[:m.start()]+(m[1] or '')+q[m.end():]).lower()) else by+(m[1] or '')
    return MORNING.sub(keep,q)
@functools.lru_cache(None)
def swap(q):  # whole phrases first, the same step for matching, prices and hours; then a phrase whose last word is half typed ("urgent ca"), from its second letter on, or the first when the word has two
    q=untimed(q.lower().replace('’',"'"))
    for a,b in PHRASES.items(): q=re.sub(r'\b'+a+r's?\b',b,q)
    for a,b in PHRASES.items():
        head,_,last=a.rpartition(' ')
        for n in range(len(last)-1,min(2,len(last)-1)-1,-1) if head else ():
            if n and re.search(r'\b'+head+' '+last[:n]+'$',q): return re.sub(r'\b'+head+' '+last[:n]+'$',b,q)
    return q
def half(q):  # the last word while nothing follows it
    m=re.search(r'[a-z0-9]+$',q.lower()); return m and m[0]
def ends(q):  # what is typed, or, while its last word is still being typed, the text with each whole word it can become
    q=swap(q); w=half(q)
    if not w or len(w)<3 or w in STOP or w in WORDS or one(w) in WORDS or len(w)==3 and {w,w+'s'}&ALL: return [q]
    return [q[:-len(w)]+k for k in sorted(WORDS) if k.startswith(w)] or [q]
OPEN_NOW=re.compile(rf"\b{NOW}\b|\b(currently|still) open\b|\bopen currently\b|(?:^|.* )open( (n|no|r|ri|rig|righ|right|right n|right no))?\s*$")
ASKS_WHEN=re.compile(r"\b(when|what time|hours?)\b")  # "when does hope faith open" asks for its hours, not for what is open
def open_now(q): q=re.sub(r"[^a-z0-9 ]"," ",q.lower()); return not re.search(r'^\s*the open\s*(n|no|r|ri|rig|righ|right|right n|right no)?\s*$',q) and bool(OPEN_NOW.search(q)) and not ASKS_WHEN.search(q)  # the typed text asks for what is open at this minute (B3c); "the open" is on its way to The Open Table
def other_time(q): q=re.sub(rf"\b{NOW}\b"," ",q.lower().replace("’","'")); return "|" in untimed(q,"|") # it names another time, which the search can't answer, so a line says so (A7)
def ask_cost(r,q):  # only with "free" typed; a half-typed word counts as each word it can become
    if 'free' not in words(q): return False
    return any((r['type']=='health' or bool(HEALTH&{x for w in words(e) for x in (w,one(w))})) and not says_free(r,e) for e in [e for e in ends(q) if new(r,e)] or ends(q))
def new(r,q,part=False): q=unfilled(q); return plain(r,q,part) if part else any(plain(r,e) for e in {q,*ends(q)})  # a half-typed word finds what each word it can become finds
KEPT={}
LATER=set('morning mornings afternoon evening night overnight noon midnight later soon daily weekday weekdays everyday holiday holidays christmas thanksgiving asap immediately after before until'.split())  # words that say when, for one still being typed
def unfilled(q):  # "clinic nea", "food tonig": when no place has every word and the half-typed last one begins a filler, it is left out
    if q not in KEPT:
        w=half(q); rest=q[:len(q)-len(w or '')]
        KEPT[q]=rest if w and len(w)>1 and w not in STOP and words(rest) and any(s.startswith(w) for s in STOP|LATER) and not any(plain(r,e) for r in d for e in {q,*ends(q)}) else q
    return KEPT[q]
def plain(r,q,part=False):
    if re.fullmatch(r'[\d\s().+-]+',q) and len(re.sub(r'\D','',q))>=7: return re.sub(r'\D','',q)[-10:] in re.sub(r'\D','',r['phone'] or '')  # a typed phone number
    if 'free' in words(q) and PRICE.search(hay(r,NEW)) and not any(names_free(r,e) for e in ends(q)): return False  # it names a price, and nothing typed is said to be free
    q=swap(q)
    rw=rwords(r); nb=rwords(r,[f for f in NEW if f!='eligibility']); ws=[w for w in words(q) if not re.fullmatch(r'\d{1,2}',w)]; ws=[w for w in ws if w not in STOP] or [w for w in ws if w in SIX and any(x.startswith(w) for x in ALL)]
    if ws and 'Pet Care' in (r['services'] or '') and not PETS&set(ws): return False
    def hit(w):
        st=one(w); h=nb if BRING&{w,st} else rw
        if one(w) in WHOLE or w in WHOLE: return any(x in (w,one(w),one(w)+'s') for x in h)
        if 2<=len(st)<=3 and (st in ALL or st+'s' in ALL): return any(x in (st,st+'s') for x in h)
        return any(x.startswith(st) for x in h)
    n=sum(any(hit(v) for v in [w]+same(w)) for w in ws)
    return n if part else n==len(ws)
def closest(q):  # when no place matches every word: the places that match the most words
    n=[(new(r,q,True),r) for r in d]; m=max(int(x) for x,_ in n); return m,[r for x,r in n if x==m and m]
# A7b: the words a segment of the hours string names outside brackets, days and times; a searched service reads only the segments that name it
MEAL=['meal','breakfast','lunch','dinner']; PANTRY=['pantry','food','grocer']; FOOD=['food','pantry','grocer']+MEAL
kin=lambda w:FOOD if one(w) in('food','hungry','feed') else MEAL if one(w) in ('meal','eat','soup') else PANTRY if one(w) in ('pantry','grocery') else [one(w)]+[x for x in same(w) if x!='health']  # every name a typed word goes by in the hours
NOT_A_SERVICE=set('women woman womens domestic violence kid kids child youth teen teens vet vets veteran veterans senior family student public free low cost sliding scale help center care services support assistance basic needs use case management day drop in run items supplies group groups access emergency mobile search rapid hotline shelter health hep c hot'.split())
SERVICES={one(w) for r in d for w in words((r['services'] or '').replace(';',' '))}|{one(w) for k,v in SAME.items() for w in [k]+v}|{one(w) for w in FOOD}
WORDS={w for r in d for w in words((r['services'] or '').replace(';',' ')) if one(w) in SERVICES}|set(SAME)|set(MEAL)|{'food','pantry'}  # whole words a half-typed one can become
SERVICES-={one(w) for w in NOT_A_SERVICE}|NOT_A_SERVICE
print(len(d),sorted({r['type'] for r in d}))
for q in ["women shelter","men shelter","homeless shelter","shelter for women","food 64127","free food","free clinic","independence","olathe","dentist","bathroom","restroom","detox","food stamps","snap","shower","showers","laundry","food","shelter","hope house","vet","bus pass","id","birth certificate","mental health","doctor","clothes","lawyer","diapers","warming center","phone","foo","sho","she","food pantry near me","women s shelter","food bank","food banks","food bank 64127","soup kitchen","place to sleep","hungry","medicine","electric bill","help with bills","i need food","homeless","free","shelter tonight","where can i sleep","somewhere to sleep","toilet","toiletries","public restroom","women's shelter","mens","men's shelter","urgent care","kids","teen shelter","eviction","coat","open now","food today","food open now","somewhere to eat","where can i eat","place to eat","dog food","women","bus","place","for the","zzzz","men","grocery","groceries","pants","shoes","socks","jacket","kansas city kansas","kck","kansas city ks","kansas city mo","kcmo","kansas city","utility","utilities","pantries","food pantries","charities","shelter kck","food kck"]:
    n=[r for r in d if new(r,q)]
    print(f"{q:20} {sum(old(r,q) for r in d):4} {len(n):4}  ", '; '.join(r['name'][:28] for r in n[:4]))
for q,f in [("dentists","dentist"),("doctors","doctor"),("lawyers","lawyer"),("bathrooms","bathroom"),("restrooms","bathroom"),("evictions","eviction"),("i am hungry","hungry"),("im hungry","hungry"),("i'm hungry","hungry"),("we need food","food"),("i am homeless","homeless"),("where is the nearest shelter","shelter"),("looking for food","food")]:
    a,b=([r['id'] for r in d if new(r,x)] for x in (q,f)); print(f"{q:28} {len(a):4} same as {f!r}: {a==b}")
KEYS=[k for k in SAME]+["food","shelter","groceries","dentists"]
print("typed letter by letter, empty at:",[k[:n] for k in KEYS for n in range(1,len(k)+1) if not any(new(r,k[:n]) for r in d)])
for q in ["id","photo id","lost id","id card","social security card","ssn","birth certificate","license","clinic","doctor","urgent care","free clinic","suicidal","kill myself","want to die","overdose","raped","abuser","panic attack","anxiety","depressed","section 8","(816) 474-4599","816-474-4599","8","24/7","food 2","hygiene","social security"]:
    n=[r for r in d if new(r,q)]; m,c=closest(q); print(f"{q:22} {len(n):3} closest {len(c) if not n else '-'}",[r['id'] for r in (n or c)][:40])
for q in ["free clinic","free clinics","free urgent care","free dentist","free dentists","free doctor","free doctors"]:
    n=[r for r in d if new(r,q)]; a=[r['id'] for r in n if ask_cost(r,q)]
    print(q,len(n),'| first:',[r['id'] for r in n if not ask_cost(r,q)],'| then "Ask what it costs":',len(a))

for q in ["domestic abuse","domestic violence","abused women","abuse","abusive husband","substance abuse","drug abuse","drug rehab","feed my kids","feed my family","meals for seniors","help paying rent","pay rent","tooth pain","walk in clinic","food blorple","zzzz","teeth","feed","asdf qwer","shelter with my dog","family shelter", "womens clinic","job training","help with rent 64127"]:
    n=[r for r in d if new(r,q)]; m,c=closest(q)
    print(f"{q:24} {len(n):3} closest {m} word(s): {len(c) if not n else '-'}",[r['id'] for r in (n or c)][:12],[r['name'][:18] for r in (n or c)][:3])

def scoped(r,q):  # one entry per typed service: the word -> the segments to read; [] = only other services' hours are listed, so the status is check
    q=swap(q)
    out={}; ws=[w for w in words(q) if w not in STOP and w not in ('health','drop','campus','office','hot')]; segs=segments(r['hours'])
    names=lambda w,x:any(l.startswith(a) for l0 in label(x)+only(x)+also(x) for l in (l0,fold(l0)) for a in kin(w))  # the segment x names the typed word w
    entry=lambda e:not re.search(r'&|,|\band\b',e) and all(any(y.startswith(a) for y0 in words(e) for y in (y0,fold(y0)) for a in kin(w)) for w in ws)
    groups=[ws] if len(ws)>1 and any(entry(e) for e in (r['services'] or '').split(';')) else [[w] for w in ws]  # words that stand together in one of the place's services ("HIV Testing") are one service
    for g in groups:
        n=[sum(names(w,x) for w in g) for x in segs]; pick=[x for x,k in zip(segs,n) if k and k==max(n)]
        if pick and r['type']=='food' and all(kin(w) in (FOOD,PANTRY) for w in g): pick=[x for x in segs if x in pick or label(x)[:2]==['walk','in']]  # on a food place "walk-in" is how you get the food
        if not pick and any(one(w) in SERVICES for w in g): pick=[x for x in segs if not {one(l) for l in label(x)+only(x)}&SERVICES]  # nothing names it: leave out the segments that name another service
        elif not pick: continue
        out[' '.join(g)]=pick
    return out if any(len(x)<len(segs) for x in out.values()) else {}
def readings(r,q):  # the different ways a search reads the hours of r: one when the last word is whole; while it is half typed, one per word it can become that finds r. They must agree, or the status is check
    out=[]
    for e in ends(q):
        x=sorted(map(tuple,scoped(r,e).values())) if new(r,e) else None
        if x is not None and x not in out: out.append(x)
    return out or [[]]
print()
for q in ["dentist","food","pantry","grocery","food pantry","hiv testing","toiletries","lunches","medical","meal","eat","hot meals","lunch","clothes","laundry","clinic","doctor","hygiene","shower","women shower","food clothes","pantry lunch","rent","eviction","electric bill","id","shelter","food bank","medicine","job","diapers","detox","mental health","hope house","olathe","women shelter"]:
    n=[(r,scoped(r,q)) for r in d if new(r,q)]; n=[(r['id'],x) for r,x in n if x]; print(f"{q:14} reads its own hours on {len(n)} places, only other services' hours on",[i for i,x in n if [] in x.values()],'|',n if q in("dentist","doctor","clinic","laundry","rent","electric bill","women shower","food clothes","hygiene","id","pantry") else [i for i,_ in n])
print("same status for words that mean the same:")
for a,b in [("urgent care","clinic"),("walk in clinic","clinic"),("clinics","clinic"),("doctors","clinic"),("dentists","dentist"),("teeth","dentist"),("food bank","pantry"),("groceries","pantry"),("soup kitchen","meal"),("eat","meal"),("hot meals","meal"),("lunches","lunch"),("medical","clinic"),("primary care","clinic"),("food pantry","pantry"),("food pantries","pantry"),("evictions","rent"),("help with rent","rent")]:
    pick=lambda q:{r['id']:sorted(map(tuple,scoped(r,q).values())) for r in d if scoped(r,q)}
    print(f"{a!r:18} as {b!r}: {pick(a)==pick(b)}")
print("\nid 14:",{q:scoped(next(r for r in d if r['id']==14),q) for q in ["pantry","lunch","laundry","food","soup kitchen","shower"]})
mixed=lambda s,t,**k:{**{f:'' for f in d[0]},'id':0,'type':'community','services':s,'description':t,'hours':'','city':'',**k}
A=mixed('Free Food Pantry;Medical','Medical visits have a $35 copay.'); B=mixed('Food Pantry;Free Medical','Grocery boxes cost $5.')
print("a free service beside a paid one:",{q:(new(A,q),new(B,q)) for q in ["free","free food","food for free","free groceries","free clinic","food","clinic"]})

print("\nhalf typed, as the finished word:")
for a,b in [("denti","dentist"),("clini","clinic"),("laund","laundry"),("clothi","clothing"),("food pant","pantry"),("food ba","pantry"),("urgent ca","clinic"),("soup kit","meal"),("free denti","free dentist"),("free urgent ca","free clinic")]:
    f=lambda q:[(r['id'],readings(r,q),ask_cost(r,q)) for r in d if new(r,q)]
    x,y={i:(h,c) for i,h,c in f(a)},{i:(h,c) for i,h,c in f(b)}; print(f"{a!r:17} {len(x):3} places, {b!r} {len(y):3}; same hours and price label on all it shows: {all(x[i]==y.get(i) for i in x)}")
hive=next(r for r in d if r['id']==21); print("id 21, denti / dentist:",readings(hive,"denti"),readings(hive,"dentist"))
wide=[(p,r['id']) for p in sorted({w[:n] for w in WORDS for n in range(3,len(w))}) for r in d if new(r,p) and len(readings(r,p))>1]; print("half-typed words that could read two different hours, so check:",wide)
print("phrases, every letter of the last word from the second on, empty at:",[p[:n] for p in PHRASES if ' ' in p for n in range(p.rindex(' ')+3,len(p)+1) if not any(new(r,p[:n]) for r in d)])
print("a filler after food, clinic, shelter, half typed, empty at:",[f"{b} {f[:n]}" for b in ("food","clinic","shelter","women's shelter") for f in ("tonight","near me","nearest","please","somewhere","open now","closest") for n in range(1,len(f)+1) if not any(new(r,f"{b} {f[:n]}") for r in d)])
print("homeless tonight, free tonight, tonight:",[sum(new(r,q) for r in d) for q in ("homeless tonight","free tonight","tonight")])
print('"Ask what it costs":',{q:[sum(new(r,q) for r in d),sum(ask_cost(r,q) for r in d if new(r,q))] for q in ("clinic","free clinic","dentist","free dentist","free clinic dentist","free clinic housing","free clinic food","free food")}, "| id 21:",{q:ask_cost(hive,q) for q in ("free clinic","free dentist","free clinic dentist","free dentist clinic","free clinic housing","free housing","dentist")})
# Round 37: time words. They find nothing on their own, so they are left out; "open now" is B3c's filter, any other time gets A7's line
count=lambda q:sum(new(r,q) for r in d)
TIMED=["food open now","food open right now","food open","open now food","what's open","is hope faith open","still open food","shelter currently open","open now","open","the open","the open table","food open today","food open tonight","food tomorrow","food sunday","food open sunday","food weekend","food open late","food 24/7","open 24 hours","food this morning","food hours","morning star","morning glory","late rent"]
print("time words: query, places found, open now, other time:",[(q,count(q),open_now(q),other_time(q)) for q in TIMED])
print("a time word half typed, finds nothing at:",[b+" "+f[:n] for b in ("food","shelter","clinic") for f in ("open now","open right now","open late","sunday","this weekend","tomorrow","right now","still open","currently open","this morning","at night") for n in range(1,len(f)+1) if not count(b+" "+f[:n])])
print("records whose own name asks for open now or another time:",[(r['id'],r['name']) for r in d if open_now(r['name']) or other_time(r['name'])])

# Round 38: every way of saying when, after six searches; each must find what the search finds without it, and ask for now or another time
BASES=["food","shelter","clinic","food pantry","free food","shower"]
SAID="""now|right now|open now|opens now|rn|asap|right away|immediately|at the moment|this minute|open|that is open|thats open|that's open|which is open|still open|currently open
on sunday|on sundays|sunday|sunday morning|sunday night|on sunday morning|this sunday|next sunday|every sunday|sat|on sat|sun|mon|tues|weds|thurs|fri|1st saturday|every 2nd tuesday|monday at 5pm|next week|this week|all week|every day|everyday|daily|weekdays|on weekdays|on weekends|on the weekend|this weekend|today|for today|later today|open today|tonight|tonite|for tonight|tomorrow|tomorrow morning|tmrw|tomorow|later|soon|at night|night|nights|overnight|late night|late at night|all night|all day|in the morning|early morning|morning|mornings|this morning|in the afternoon|afternoon|this evening|evenings|after 5|after 5pm|after work|before noon|at noon|at 5 pm|at 5pm|by 6|until 8|till 8|past 5|5pm to 9pm|24 hours|24 hrs|24/7|24 7|open late|open early|open on sunday|open sundays|open tomorrow|until late|christmas|on christmas|christmas day|thanksgiving|new years|holidays|on holidays|open on holidays|december 24|on dec 24|on 12/24|end of the month|next month"""
NOWS,OTHERS=[x.split('|') for x in SAID.split('\n')]
print("ways of saying when:",len(NOWS),"for now,",len(OTHERS),"for another time; places differ from the search without them at:",[(b+' '+w,count(b+' '+w),count(b)) for b in BASES for w in NOWS+OTHERS if count(b+' '+w)!=count(b)])
print("not read as now:",[w for w in NOWS if not open_now('food '+w) or other_time('food '+w)],"| not read as another time:",[w for w in OTHERS if open_now('food '+w) or not other_time('food '+w)])
print("in front:",[(q,count(q),open_now(q),other_time(q)) for q in ("sunday food","night shelter","project 10/20","1016 grand","shelter by 31st street","overnight shelter","morning food","tonight shelter","what time does hope faith open","when is food open","food hours","morning","morning star","morning glory","tiny pantry times","the open table","day center","section 8","food 2","8","second harvest","first baptist","market","marlborough","may","satellite","monarch","sunset","friends","thurman")])
print("names that lose a word:",[(r['id'],r['name'],untimed(r['name'])) for r in d if words(untimed(r['name'].lower()))!=words(r['name'].lower()) or not new(r,r['name'].lower())])
words_lost=lambda: sorted({w for r in d for f in ('services','address','city','type') for w in words(str(r[f] or '')) if untimed(w).strip()!=w})
print("words of services, addresses and cities read as a time:",words_lost())
print("hours with a service's own time in a bracket:",[(r['id'],segments(r['hours'])) for r in d if len(segments(r['hours']))!=len([x for x in (r['hours'] or '').split(';') if x.strip()])])
three=next(r for r in d if r['id']==3); print("id 3:",{q:scoped(three,q) for q in ("meal","lunch","eat","food","shower","laundry","day shelter")})
