"""Round 39 (S35): an appointment note in the hours that names another service no longer hides this one's; no lookbehind in any pattern.
Round 38 (S34): a request to register, sign up or order first counts like an appointment ("Sign up first"), in the hours or outside them; a sentence that gives a service its own clock time, when the hours don't name that service, makes it "check hours".
Round 36 (S32): records that ask for an appointment, or for a call before going, outside their hours field.
Usage: python3 -I notes-outside-hours.py <resources.json saved from /api/resources>   (about 40 s: it runs search-words.py for its word lists)"""
import contextlib,io,os,re,sys
with contextlib.redirect_stdout(io.StringIO()): exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'search-words.py')).read())
NEEDS=re.compile(r"\bby appointment|\bappointments?[ -](only|(is |are )?(required|needed))|\b(call|ahead) (for|to set up|to make) an appointment|\bschedule an appointment|\bbook (by phone|online)",re.I)  # asks for one; "appointments encouraged", "walk-ins and appointments available" and "without an appointment" don't
ASK=re.compile(r'\bcall or check before going',re.I)
WEEKDAY=re.compile(r'\b(mon|tues|wednes|thurs|fri|satur|sun)days?\b',re.I)
sentences=lambda r:[x.strip() for f in ('description','eligibility') for x in re.split(r'\n|;',re.sub(r'([.!?])\s+',r'\1\n',r[f] or '')) if x.strip()]
services=lambda s:sorted({one(w) for w in words(s) if one(w) in SERVICES and one(w) not in ('appointment','call','phone','referral','website')})
SIGN=re.compile(r"\b(?:sign-?up|pre-?registration|registration|pre-?order)s? (?:is |are )?(?:required|needed)|\brequires? (?:signing up|sign-?up|(?:pre-?)?registration)|\b(?:must|call(?: that day)? to|please) (?:pre-?)?(?:register|order|sign up)",re.I)  # "no sign-up or registration needed" (110), "Register for a card" (207) and "Apply online" (163) don't ask for it
ON_THE_SPOT=re.compile(r'\b(?:sign-?up|register|registration) (?:at )?\d{1,2}(?::\d\d)? ?(?:am|pm)',re.I)  # with its own clock time it happens at the door
NONE=re.compile(r'\bno (?:sign-?up|(?:pre-?)?registration|pre-?order)s?\b',re.I)
CLOCKED=re.compile(r'\b\d{1,2}(?::\d\d)? ?(?:am|pm)\b',re.I)
asks_sign=lambda r,s:bool(SIGN.search(s)) and not NONE.search(s) and not ON_THE_SPOT.search(r['hours'] or '')
def sign_hours(r): return asks_sign(r,r['hours'] or '')  # the hours themselves ask for it
def note(r):  # what the text outside the hours says of the whole place: 'appointment', 'sign-up', 'check' or nothing
    if any(NEEDS.search(s) and not services(s) and not WEEKDAY.search(s) for s in sentences(r)): return 'appointment'
    if any(asks_sign(r,s) and not services(s) for s in sentences(r)): return 'sign-up'
    return 'check' if any(ASK.search(s) for s in sentences(r)) else None
def service_note(r,w):  # a typed service the hours don't name, in a sentence that asks for an appointment; hours with an appointment note of their own are A1c's
    if any('appoint' in x.lower() and not label(re.sub(r'appoint\w*|\b(?:by|only|call|for|an|required)\b',' ',x,flags=re.I)) for x in segments(r['hours'])): return False  # a note that names no service is the whole place's
    return one(w) in SERVICES and not named(r,w) and any(NEEDS.search(s) and names(s,w) for s in sentences(r))
def named(r,w): return any(l.startswith(a) for x in segments(r['hours']) for l in label(x)+only(x)+also(x) for a in kin(w))  # the hours name this service
def names(s,w): return any(y.startswith(a) for y0 in words(s) for y in (y0,fold(y0)) for a in kin(w))  # the sentence names it
def service_sign(r,w): return one(w) in SERVICES and not named(r,w) and any(asks_sign(r,s) and names(s,w) for s in sentences(r))  # "Mail pick-up requires signing up first" (20)
def service_time(r,w): return one(w) in SERVICES and not named(r,w) and any(CLOCKED.search(s) and names(s,w) for s in sentences(r))  # '4:30pm "Taste & See" meal' (47): the hours say nothing about it, so check
def reading(r,w): return 'appointment' if service_note(r,w) else 'sign-up' if service_sign(r,w) else 'check' if service_time(r,w) else None
if __name__=='__main__':
    for r in d:
        for s in sentences(r):
            if re.search(r'appointment|\bbook\b|before going',s,re.I): print(r['id'],'|',s,'| asks:',bool(NEEDS.search(s) or ASK.search(s)),'| services:',services(s),'| day:',bool(WEEKDAY.search(s)),'| hours:',r['hours'])
    print('\nwhole place:',{r['id']:note(r) for r in d if note(r)})
    timed=lambda r:bool(re.search(r'\d',r['hours'] or '')) and 'appoint' not in (r['hours'] or '').lower()
    print('of these, with times in the hours and no appointment note there (A1h changes what they read):',[r['id'] for r in d if note(r) and timed(r)])
    typed=["rent","eviction","electric","utility","clothes","clothing","coat","water","pantry","groceries","food","meal","clinic","dentist","housing","job","id","shower","laundry","furniture","diapers","hygiene"]
    print('a typed service by appointment:',{w:[r['id'] for r in d if new(r,w) and service_note(r,w)] for w in typed if any(new(r,w) and service_note(r,w) for r in d)})
    both=[]
    for p in sorted({w[:n] for w in WORDS for n in range(3,len(w))}):  # a half-typed word that could be a service by appointment or another one
        for r in d:
            e=[e for e in ends(p) if new(r,e)] if new(r,p) else []; k={next((v for w in words(swap(x)) for v in [reading(r,w)] if v),None) for x in e}
            if len(k)>1: both.append((p,r['id'],e))
    print('half-typed, a note for one word it can become and not for another, so check:',both)
    print('\nsign-up first, in the hours:',{r['id']:r['hours'] for r in d if sign_hours(r)})
    print('mentions of signing up, registering, ordering or applying:')
    for r in d:
        for s in [r['hours'] or '']+sentences(r):
            if re.search(r'\bregist|\bpre-regist|\bsign(ing)?[- ]?up|pre-?order|\bapply (online|via)',s,re.I): print('  ',r['id'],'|',s,'| asks:',asks_sign(r,s),'| services:',services(s))
    print('sentences outside the hours with a clock time:')
    for r in d:
        for s in sentences(r):
            if CLOCKED.search(s): print('  ',r['id'],'|',s,'| services the hours don\'t name:',[w for w in services(s) if not named(r,w)],'| hours:',r['hours'])
    typed=sorted({w for r in d for w in words((r['services'] or '').replace(';',' '))}|set(typed)|{'mail','medical','doctor','eat','lunch','dinner'})
    for k in ('sign-up','check'): print('a typed service that reads',k+':',{w:ids for w in typed for ids in [[r['id'] for r in d if new(r,w) and reading(r,w)==k]] if ids})
