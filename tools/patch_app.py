#!/usr/bin/env python3
"""Builds assets/www/index.html for the Android app from the web app source.
- first run loads her own sheet data (herState); "start over" in settings gives an empty database
- stores data through the phone's SQLite database (STO) instead of localStorage
- bundles fonts (no Google Fonts request), adds the Events tab and the bank-messages review (sms.js)
Every replacement asserts that it matched exactly the expected number of times."""
import re, sys

import os
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'save-plan-app.html')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'www', 'index.html')
s = open(SRC, encoding='utf-8').read()


def rep(old, new, n=1):
    global s
    c = s.count(old)
    assert c == n, 'expected %d match(es), got %d for: %s' % (n, c, old[:90])
    s = s.replace(old, new)


def rx(pattern, new, flags=re.S, n=1):
    global s
    s, c = re.subn(pattern, lambda m: new, s, flags=flags)
    assert c == n, 'regex expected %d, got %d for: %s' % (n, c, pattern[:90])


# ---- head: bundled fonts, title ----
rep('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
    '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&family=Readex+Pro:wght@500;600;700&display=swap" rel="stylesheet">'
    '<title>فيّاض 2026</title>',
    '<link rel="stylesheet" href="fonts.css"><title>فيّاض</title>')
rep('<script>\nconst CATS=', '<script src="native.js"></script>\n<script src="icons.js"></script>\n<script src="events.js"></script>\n<script src="fixed.js"></script>\n<script src="sms.js"></script>\n<script src="tools.js"></script>\n<script src="markets.js"></script>\n<script src="motion.js"></script>\n<script>\nconst CATS=')

# ---- nav: Events tab ----
rep('<button data-v="o">الأهداف</button>', '<button data-v="o">الأهداف</button><button data-v="e">المناسبات</button>')
rep('<button data-v="m">الشهر</button>', '<button data-v="m">الشهر</button><button data-v="f">الثوابت</button>')
rep('<button data-v="g">الإعدادات</button>', '')
rep('<div style="display:flex;gap:8px;align-items:center"><button id="eye"', '<div style="display:flex;gap:8px;align-items:center;flex:none"><button id="mk" aria-label="الذهب والفضة" style="border:0;border-radius:99px;min-height:36px;min-width:36px;background:rgba(255,255,255,.22);font-size:16px;color:#fff"></button><button id="gear" aria-label="الإعدادات" style="border:0;border-radius:99px;min-height:36px;min-width:36px;background:rgba(255,255,255,.22);font-size:16px;color:#fff"></button><button id="eye"')

# ---- database: her sheet data on the first run, empty only after "start over" ----
rep("let D;try{D=JSON.parse(localStorage.getItem('sp26v2'))}catch(e){}\n"
    "if(!D||!D.yrs){let o;try{o=JSON.parse(localStorage.getItem(KEY))}catch(e){}D={cur:2026,yrs:{2026:(o&&o.m)?o:seed()},goals:[],base:0,plans:[],pay:26,ver:5}}",
    "function emptyYear(){const m={};for(let i=1;i<=12;i++)m[i]={v:{},x:[],note:''};return{s:0,car:0,goal:0,items:[],m}}\n"
    "function freshState(){const y=evStartYear();return{cur:y,yrs:{[y]:emptyYear()},goals:[],base:0,plans:[],pay:26,ver:5}}\n"
    "function herState(){const y=seed();y.y=2026;return{cur:2026,yrs:{2026:y},goals:[],base:0,plans:[],pay:26,ver:5,fxs:[{f:2026*12,a:7650}],fxt:{}}}\n"
    "let D;try{D=JSON.parse(STO.get('sp26v2'))}catch(e){}\nif(!D||!D.yrs){D=herState()}")
rep("try{localStorage.setItem('sp26v2',JSON.stringify(D))}catch(e){}",
    "if(!STO.set('sp26v2',JSON.stringify(D)))NAT.toast('تعذر حفظ البيانات على الجوال');", n=4)

# ---- her archived 2024/2025 sheets stay as they are; only guard the max against zero ----
rep("mx=Math.max(...all.map(sa));", "mx=Math.max(...all.map(sa),1);")
rep("${Math.round(v/s.sal*100)}% من الراتب", "${s.sal?Math.round(v/s.sal*100):0}% من الراتب")

# ---- zero-safe maths for a blank start ----
rep("g=Math.max(0,Math.min(100,fut/S.goal*100));", "g=S.goal?Math.max(0,Math.min(100,fut/S.goal*100)):0;")
rep("pc=Math.max(0,Math.min(100,t.paid/msal(M)*100))", "pc=msal(M)?Math.max(0,Math.min(100,t.paid/msal(M)*100)):0")

# ---- savings count every saving item (not only the old sheet's id); the Dad card stays while it has data ----
rep("if(!o.x&&o.k=='7')fut+=o.a;if(!o.x&&o.k=='0')dad+=o.a;if(!o.x&&o.k=='23'){dad+=o.a;car+=o.a}",
    "if(o.c==2&&o.a>0&&!String(o.k).startsWith('ev_'))fut+=o.a;if(!o.x&&o.k=='0')dad+=o.a;if(!o.x&&o.k=='23'){dad+=o.a;car+=o.a}")
rep('<div class="card"><h3>تحويل بابا</h3><div class="ln"><span>الإجمالي</span><b>${fm(dad)}</b></div><div class="ln"><span>منه قسط السيارة</span><b>${fm(car)}</b></div><div class="ln"><span>الباقي بدون القسط</span><b>${fm(dad-car)}</b></div></div>',
    "${dad>0?'<div class=\"card\"><h3>تحويل بابا</h3><div class=\"ln\"><span>الإجمالي</span><b>'+fm(dad)+'</b></div><div class=\"ln\"><span>منه قسط السيارة</span><b>'+fm(car)+'</b></div><div class=\"ln\"><span>الباقي بدون القسط</span><b>'+fm(dad-car)+'</b></div></div>':''}")
rep("rows(m).forEach(o=>{if(o.p&&((!o.x&&o.k=='7')||(o.x&&isW(o))))t+=o.a})",
    "rows(m).forEach(o=>{if(o.p&&o.c==2&&!String(o.k).startsWith('ev_'))t+=o.a})")
rep("حساب المستقبل في كل السنوات المسجّلة + الادخار السابق من الإعدادات، بعد السحوبات",
    "كل ما ادخرتيه (بند من نوع ادخار ومعلّم مدفوع) في كل السنوات + الادخار السابق من الإعدادات، بعد السحوبات. ادخار المناسبات ما يدخل هنا.")

# ---- settings: blank-friendly fields, local backup ----
rep('<label>قسط السيارة (ضمن تحويل بابا)</label><input id="s2" type="number" inputmode="decimal" value="${S.car}">', '')
rep("S.car=+$('s2').value||0;", '')
rep('<label>الراتب الشهري (${D.cur})</label><input id="s1" type="number" inputmode="decimal" value="${S.s}">', '<div class="rw" style="margin-top:0"><button class="bt g" data-go="f">الراتب والثوابت الشهرية ←</button></div>')
rep("S.s=+$('s1').value||0;", '')
rep('<div class="rw"><button class="bt g" id="ny">ابدئي سنة ${ny}</button></div>', '')
rep(" $('ny').onclick=()=>{newYear(ny);setYear(ny);save();go('m',1)};\n", '')
rep('value="${S.goal}"', 'value="${S.goal||\'\'}"')
rep('value="${D.base||0}"', 'value="${D.base||\'\'}"')
rep('ادخار سابق قبل 2026 (يدخل في حساب الأهداف)', 'ادخار سابق قبل ما تبدين في التطبيق (يدخل في إجمالي ادخارك)')
rep('القفل في نسخة الويب حاجز بسيط وما يغني عن حماية جوالك؛ القفل بالبصمة الحقيقي في تطبيق الجوال. إخفاء الأرقام لا يشمل خانات الإدخال.',
    'القفل هنا حاجز بسيط داخل التطبيق وما يغني عن قفل الجوال نفسه. إخفاء الأرقام لا يشمل خانات الإدخال.')
rep('<h3 style="margin-top:14px">النسخ الاحتياطي والحفظ السحابي</h3><div class="mut" id="cst">${CS||(CL?\'متصل بالسحابة ✓\':\'السحابة غير متاحة، البيانات على هذا الجهاز فقط\')}</div>'
    '<div class="rw"><button class="bt g" id="cp">احفظي الحين</button><button class="bt g" id="cr">استرجعي</button><button class="bt g" id="ce">تصدير</button></div>'
    '<label>استيراد نسخة (الصقي النص)</label><textarea id="ci" rows="3" style="width:100%;padding:10px;border-radius:12px;border:1px solid var(--ln);background:var(--bg);color:var(--ink)"></textarea>'
    '<div class="rw"><button class="bt g" id="cim">استيراد</button></div><div class="rw"><button class="bt d" id="rs">إرجاع بيانات الشييت الأصلية</button></div>',
    '${evSettingsHtml()}${smsSettingsHtml()}<h3 style="margin-top:14px">${ic(\'backup\')} النسخ الاحتياطي</h3>'
    '<p class="mut">بياناتك محفوظة في قاعدة بيانات على هذا الجوال فقط، بدون حساب وبدون إنترنت. لو انحذف التطبيق أو ضاع الجوال ما فيه نسخة غير اللي تحفظينها بنفسك.</p>'
    '<div class="mut" id="cst">${CS||\'\'}</div><div class="rw"><button class="bt g" id="ce">احفظي نسخة</button><button class="bt g" id="cim">استوردي نسخة</button></div><div id="cokw" class="rw"></div>'
    '<div class="rw"><button class="bt g" id="rh">إرجاع بيانات الشييت (يستبدل كل شي)</button></div><div class="rw"><button class="bt d" id="rs">مسح كل البيانات والبدء من جديد</button></div>')
rep("$('mo').onclick=()=>{const was=D.mo!==0;D.mo=was?0:1;save();render();swPlay('mo',was)};", "$('mo').onclick=()=>{const was=D.mo!==0;D.mo=was?0:1;save();render();swPlay('mo',was)};evWireSettings();smsWireSettings();if(window.mkWireSettings)mkWireSettings();")
rx(r"\n \$\('cp'\)\.onclick=.*?go\('m',M\)\}\}(?=\nfunction sheet\()",
   "\n $('ce').onclick=async()=>{$('cst').textContent=await exportData()};\n"
   " $('cim').onclick=evImportPick;\n"
   " let c2=0;$('rh').onclick=function(){if(!c2){c2=1;this.textContent='اضغطي مرة ثانية للتأكيد (يستبدل كل بياناتك الحالية)';return}D=herState();fxBoot();M=curBlock().m;save();evSync();go('m',M)};\n let c=0;$('rs').onclick=function(){if(!c){c=1;this.textContent='اضغطي مرة ثانية للتأكيد (يمسح كل شي)';return}D=freshState();fxBoot();M=curBlock().m;save();evSync();go('m',M)}}")
rx(r"async function exportData\(\)\{.*?\}\n(?=const PRE=)",
   "async function exportData(){const j=JSON.stringify(D,null,1);return NAT.exportBackup('budget-backup-'+isoToday()+'.json',j)}\n")

# ---- first-run guidance ----
rep("h+=gl||'<div class=\"card mut\">لا توجد بنود، اضغطي + لإضافة أول بند.</div>';", "h+=gl||evEmptyHtml();")
rep(" else if(b.id=='fab'){V=='o'?gsheet():V=='p'?psheet():sheet()}});",
    " else if(b.dataset.go)go(b.dataset.go,M)\n else if(b.dataset.add)sheet()\n else if(b.id=='gear')go('g',M)\n else if(b.id=='mk')go('k',M)\n else if(b.id=='fab'){V=='f'?fxItemSheet():V=='e'?evNewSheet():V=='o'?gsheet():V=='p'?psheet():sheet()}});")

# ---- Events tab wiring ----
rep("const TT={s:'التحليل',p:'الأقساط والديون',o:'الأهداف',g:'الإعدادات'},SB={s:'ملخص سنتك وتطور السنوات',p:'أقساطك وديونك',o:'أشياء تبين تشترينها',g:'الإعدادات'};",
    "const TT={s:'التحليل',p:'الأقساط والديون',o:'الأهداف',e:'المناسبات',f:'الثوابت',k:'الذهب والفضة',g:'الإعدادات'},SB={s:'ملخص سنتك وتطور السنوات',p:'أقساطك وديونك',o:'أشياء تبين تشترينها',e:'تنبيه قبل المناسبات المهمة',f:'الراتب والالتزامات اللي تتكرر كل شهر',k:'أسعار مباشرة بالريال والأخبار',g:'الإعدادات'};")
rep("$('fab').style.display=V=='m'||V=='o'||V=='p'?'block':'none';",
    "$('fab').style.display=V=='m'||V=='o'||V=='p'||V=='e'||V=='f'?'block':'none';$('fab').setAttribute('aria-label',V=='f'?'إضافة ثابت':V=='e'?'إضافة مناسبة':V=='o'?'إضافة هدف':V=='p'?'إضافة قسط':'إضافة بند');")
rep("({m:month,s:analysis,p:instPg,o:goalsPg,g:sets})[V]();", "$('app').classList.remove('noan');({m:month,s:analysis,p:instPg,o:goalsPg,e:evPage,f:fxPage,k:window.mkPage||month,g:sets})[V]();")
rep("const ORD={m:0,p:1,o:2,s:3,y:3,g:4};", "const ORD={m:0,f:1,p:2,o:3,e:4,s:5,y:5,g:6,k:7};")
rep("else if(h&&'psgo'.includes(h))V=h;", "else if(h&&'psgoefk'.includes(h))V=h;")
rep("{const gb=$('gear');if(gb)gb.innerHTML=ic('gear')}", "{const gb=$('gear');if(gb)gb.innerHTML=ic('gear')}if(window.mkHdr)mkHdr();")
rep("ph();initCloud();showLock();", "if(window.IDN)IDN.apply();ph();initCloud();showLock();evInit();fxInit();smsInit();")
rep("function render(){\n const nk=NK()", "function render(){\n if(window.IDN)IDN.apply();\n const nk=NK()")

# ---- the camel (pet-art.js + pet-core.js + pet.js): a card on the Month page and a section in settings ----
rep('<script src="markets.js"></script>\n<script src="motion.js"></script>', '<script src="markets.js"></script>\n<script src="identity.js"></script>\n<script src="pet-art.js"></script>\n<script src="pet-ch.js"></script>\n<script src="pet-px.js"></script>\n<script src="pet-dual.js"></script>\n<script src="pet-looks.js"></script>\n<script src="pet-core.js"></script>\n<script src="pet-voice.js"></script>\n<script src="pet.js"></script>\n<script src="motion.js"></script>')
rep("h+=tilesHtml(t)+sgHtml(t,rem)+liveCards(t,rem)+splitMini(t);", "h+=petCard(t,rem)+tilesHtml(t)+sgHtml(t,rem)+liveCards(t,rem)+splitMini(t);")
rep("${evSettingsHtml()}${smsSettingsHtml()}", "${window.IDN?IDN.settingsHtml():''}${petSettingsHtml()}${evSettingsHtml()}${smsSettingsHtml()}")
rep("evWireSettings();smsWireSettings();if(window.mkWireSettings)mkWireSettings();", "evWireSettings();smsWireSettings();if(window.IDN)IDN.wire();petWireSettings();if(window.mkWireSettings)mkWireSettings();")

# ---- "طريقة الكلام" (gender.js): the page speaks in the feminine or the masculine, chosen first in Settings ----
rep('<script src="native.js"></script>\n<script src="icons.js"></script>', '<script src="native.js"></script>\n<script src="gender.js"></script>\n<script src="icons.js"></script>')
rep("""$('app').innerHTML=`<div class="card"><div class="rw" style="margin-top:0"><button class="bt g" data-go="f">""", """$('app').innerHTML=`${window.GEN?GEN.settingsHtml():''}<div class="card"><div class="rw" style="margin-top:0"><button class="bt g" data-go="f">""")
rep("if(window.IDN)IDN.wire();petWireSettings();", "if(window.IDN)IDN.wire();if(window.GEN)GEN.wire();petWireSettings();")

# ---- the assistant (ai-core.js + ai.js): a card on the Month page, a section in settings, the analysis button, a full-screen chat ----
rep('<script src="pet.js"></script>\n<script src="motion.js"></script>', '<script src="pet.js"></script>\n<script src="ai-core.js"></script>\n<script src="ai.js"></script>\n<script src="motion.js"></script>')
rep("+liveCards(t,rem)+splitMini(t);", "+liveCards(t,rem)+(window.AI?AI.card():'')+splitMini(t);")
rep("${petSettingsHtml()}${evSettingsHtml()}", "${petSettingsHtml()}${window.AI?AI.settingsHtml():''}${evSettingsHtml()}")
rep("if(SMP&&$('aib'))$('aib').hidden=false;else initAI()}", "if(window.AI)AI.rendered();else if(SMP&&$('aib'))$('aib').hidden=false;else initAI()}")
rep("else if(b.dataset.ai)runAI()", "else if(b.dataset.ai){if(!(window.AI&&AI.analyze(b)))runAI()}")
# dark theme: the delete buttons were white on light red (about 2.3:1); dark text on the same red reads at 8:1
rep('.bt.d{background:var(--bad)}', '.bt.d{background:var(--bad)}:root[data-theme="dark"] .bt.d{color:#2A0F12}@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .bt.d{color:#2A0F12}}')

# ---- years start by themselves; salary and item histories; Fixed page ----
rx(r"^function newYear\(y\)\{.*$",
   "function newYear(y){if(D.yrs[y])return;const ks=Object.keys(D.yrs).map(Number).filter(k=>k<y).sort((a,b)=>b-a),P=D.yrs[ks[0]]||S,b=(P.m[12]||{v:{}}).v,tl=D.fxt||{},its=P.items.filter(t=>!String(t.id).startsWith('ev_')&&t.rt==null),m={};for(let i=1;i<=12;i++)m[i]={v:Object.fromEntries(its.filter(t=>!tl[t.id]).map(t=>[t.id,[(b[t.id]||[0])[0],0]])),x:[],note:''};D.yrs[y]={y,s:P.s,car:P.car,goal:P.goal,items:its.map(t=>({...t})),m};fxApply()}", flags=re.M)
rep("{const cb=curBlock();if(cb.y>=Math.min(...Object.keys(D.yrs).map(Number))){newYear(cb.y);D.cur=cb.y;S=D.yrs[cb.y]}}", "fxBoot();")
rep("const cb=curBlock();if(cb.y>=Math.min(...Object.keys(D.yrs).map(Number))){newYear(cb.y);D.cur=cb.y;S=D.yrs[cb.y]}M=cb.m;", "const cb=fxBoot();M=cb.m;")
rep("via:e[2]||0,a:e[0],p:e[1],x:0}", "via:e[2]||0,a:e[0],p:e[1],x:0,fx:it.fx?1:0}")
rep("<b>${kid?'↳ ':''}${esc(o.n)}</b>", "<b>${kid?'↳ ':''}${o.fx?ic('pin','s')+' ':''}${esc(o.n)}</b>")
rep("const msal=m=>(S.m[m].sal!=null?S.m[m].sal:S.s)+", "const msal=m=>(S.m[m].sal!=null?S.m[m].sal:salDef(m))+")
rep("base=d.sal!=null?d.sal:S.s,ex=d.inc||[]", "base=d.sal!=null?d.sal:salDef(M),ex=d.inc||[]")
rep("(الافتراضي ${fm(S.s)})", "(الافتراضي ${fm(salDef(M))})")
rep("if(v==S.s)delete d.sal", "if(v==salDef(M))delete d.sal")
rep("غيّري الأساسي لو نزل مختلف (خصم، علاوة…) وأضيفي أي دخل إضافي.", "غيّري الأساسي لهذا الشهر فقط لو نزل مختلف (خصم، علاوة…) وأضيفي أي دخل إضافي. لتغيير الراتب من شهر معيّن وما بعده استخدمي صفحة الثوابت.")
rep("sa=y=>SAL[y]||(D.yrs[y]&&D.yrs[y].s)||0", "sa=y=>SAL[y]||fxYS(y)")
rep("""${add?'<label>يظهر في</label><select id="f4"><option value="1">كل الأشهر</option><option value="0">هذا الشهر فقط</option></select>':''}""",
    """${add?fxModeHtml():fxScopeHtml(x,k)}""")
rep("openSh();function tg(){", "openSh();fxSheetWire(add,x,k,o);function tg(){")
rep("if(add){if($('f4').value=='1'){const id='n'+Date.now();S.items.push({id,n,c,g:gp,dd,pa});d.v[id]=[a,0]}else d.x.push([n,a,0,c,'','','','',gp,dd,pa,0])}",
    "if(add){fxAddItem($('f4').value,{n,c,g:gp,dd,pa},a,d)}")
rep("else{const it=S.items.find(i=>i.id==k);it.n=n;it.c=c;it.g=gp;it.dd=dd;it.pa=pa;d.v[k]=[a,(d.v[k]||[0,0])[1]]}",
    "else{fxEditItem(k,{n,c,g:gp,dd,pa},a,d,$('f9')?$('f9').value:'0')}")
rep("else{S.items=S.items.filter(i=>i.id!=k);S.items.forEach(i=>{if(i.pa==k)i.pa=''});for(const m in S.m){delete S.m[m].v[k];S.m[m].x.forEach(q=>{if(q[10]==k)q[10]=''})}}",
    "else fxDelItem(k)")
rep("function moveInd(){const b=document.querySelector('nav button.on'),i=document.querySelector('nav .ind');if(b&&i){",
    "function moveInd(){const b=document.querySelector('nav button.on'),i=document.querySelector('nav .ind');if(i)i.style.opacity=b?1:0;if(b&&i){")

# ---- closed months: every month before the current pay period can't be edited or deleted; adding stays possible ----
rep("const b=e.target.closest('button');if(!b)return;\n if(b.dataset.m)go('m',+b.dataset.m)",
    "const b=e.target.closest('button');if(!b)return;\n if(fxGuard(b))return;\n if(b.dataset.m)go('m',+b.dataset.m)")
rep("function rows(m){const d=S.m[m];return[...S.items.map(it=>{",
    "function rows(m){const d=S.m[m];return[...S.items.filter(it=>it.rt==null||fxK(fxSY(),m)<it.rt).map(it=>{")
rep("<small>راتب ${payName(b)}</small></button>", "<small>راتب ${payName(b)}${fxLocked(D.cur,b)?' '+ic('lock','s'):''}</small></button>")
rep(" h+=gl||evEmptyHtml();\n $('app').innerHTML=h}", " h+=gl||evEmptyHtml();\n h=fxLockWrap(h);$('app').innerHTML=h}")
rep("$('app').classList.remove('noan');", "$('app').classList.remove('noan','lkm');")
rep("h=fxLockWrap(h);$('app').innerHTML=h}", "h=smsBanner(fxLockWrap(h));$('app').innerHTML=h}")
rep("S.items.filter(i=>i.id!=o.k&&!i.pa).map(", "S.items.filter(i=>i.id!=o.k&&!i.pa&&i.rt==null).map(")
rep("S.m[M].note=$('s4').value;save();go('m',M)}", "if(!fxLocked(fxSY(),M))S.m[M].note=$('s4').value;save();go('m',M)}")
# the pay day decides which period is running now: when it changes in Settings, open that period (labels follow the pay day: covName / covYear)
rep("D.pay=Math.min(31,Math.max(1,+$('s6').value||26));if(!fxLocked(fxSY(),M))S.m[M].note=$('s4').value;save();go('m',M)}",
    "const op=D.pay||26;D.pay=Math.min(31,Math.max(1,+$('s6').value||26));if(!fxLocked(fxSY(),M))S.m[M].note=$('s4').value;save();go('m',D.pay!==op&&typeof fxBoot==='function'?(M=fxBoot().m):M)}")
rep("Array.from({length:12},(_,k)=>`<option value=\"${k+1}\" ${k+1==M?'selected':''}>${covName(k+1)}</option>`).join('')",
    "(()=>{const cb=curBlock(),dm=fxLocked(D.cur,M)&&cb.y==D.cur?cb.m:M;return Array.from({length:12},(_,k)=>k+1).map(b=>`<option value=\"${b}\" ${b==dm?'selected':''}>${covName(b)}${fxLocked(D.cur,b)?' (فات)':''}</option>`).join('')})()")
rep("b.textContent=`الإجمالي ${fm(a*n)}", "b.textContent=(fxLocked(D.cur,m)?'تبدين من شهر فات: الأقساط اللي تقع في شهور فاتت تنضاف كمدفوعة وما تتعدل بعدين. ':'')+`الإجمالي ${fm(a*n)}")
# an installment that falls in a closed month is saved as paid (a closed month can't be ticked afterwards)
rep("[p.prov+': '+p.what,p.amt,0,0,p.note||'','',p.id,(i+1)+'/'+p.n,'inst',p.dd||0]", "[p.prov+': '+p.what,p.amt,fxLocked(y,m)?1:0,0,p.note||'','',p.id,(i+1)+'/'+p.n,'inst',p.dd||0]")
rep("for(const y in D.yrs)for(let m=1;m<=12;m++)D.yrs[y].m[m].x.forEach(q=>{if(q[6]==p.id){q[0]=prov",
    "for(const y in D.yrs)for(let m=1;m<=12;m++)if(!fxLocked(+y,m))D.yrs[y].m[m].x.forEach(q=>{if(q[6]==p.id){q[0]=prov")
rep("for(const y in D.yrs)for(let m=1;m<=12;m++)D.yrs[y].m[m].x=D.yrs[y].m[m].x.filter(q=>{if(q[6]!=p.id)return true;",
    "for(const y in D.yrs)for(let m=1;m<=12;m++)if(!fxLocked(+y,m))D.yrs[y].m[m].x=D.yrs[y].m[m].x.filter(q=>{if(q[6]!=p.id)return true;")

# ---- installments: link a plan to a bank sender / keyword (sms.js reads plan.sn and plan.kw) ----
rep("value=\"${p.dd||''}\">${e?'<p class=\"mut\">", "value=\"${p.dd||''}\">${smsPlanFields(p)}${e?'<p class=\"mut\">")
rep("dd=Math.min(31,Math.max(0,Math.round(+$('p8').value||0)));if(a<=0)return;", "dd=Math.min(31,Math.max(0,Math.round(+$('p8').value||0))),sn=$('p9').value.trim(),kw=$('p10').value.trim();if(a<=0)return;")
rep("Object.assign(p,{prov,what,amt:a,note,dd});", "Object.assign(p,{prov,what,amt:a,note,dd,sn,kw});")
rep("sm:+$('p6').value,note,dd});", "sm:+$('p6').value,note,dd,sn,kw});")
rep(":''}</div><b>${paid}/${p.n}</b></div><div class=\"bar\">", ":''}${smsPlanTag(p)}</div><b>${paid}/${p.n}</b></div><div class=\"bar\">")

# ---- styles ----
css = """
.noan .card{animation:none;position:relative}
.hd{overflow:clip}
.fxt{position:fixed;inset-inline:16px;bottom:152px;z-index:90;pointer-events:none;height:0}
.fxm{position:absolute;inset-inline:0;bottom:0;background:var(--ink);color:var(--bg);padding:12px 16px;border-radius:14px;font-size:14px;line-height:1.7;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.28);transform-origin:50% 100%;transform:translateY(calc(var(--n,0)*-11px)) scale(calc(1 - var(--n,0)*.05));transition:transform .38s cubic-bezier(.3,1.3,.5,1),opacity .25s,color .25s;animation:fxin .4s cubic-bezier(.3,1.3,.5,1)}
.fxm::after{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--bg);opacity:calc(var(--n,0)*.22);pointer-events:none;transition:opacity .25s}.fxm:not(:last-child){color:transparent}
.fxm.out{opacity:0!important;transform:translateY(10px) scale(.96)}
.fxm.nd{animation:fxnd .35s cubic-bezier(.3,1.5,.5,1)}
@keyframes fxin{from{opacity:0;transform:translateY(28px) scale(.94)}}@keyframes fxnd{40%{transform:scale(1.04)}}
.lkm .nm{cursor:default}.lkm .ck{opacity:.6}
.fxt.tp{bottom:auto;top:16px}.fxt.tp .fxm{bottom:auto;top:0;transform-origin:50% 0;transform:translateY(calc(var(--n,0)*11px)) scale(calc(1 - var(--n,0)*.05))}
.hd h1{white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis;text-wrap:nowrap}
@media (max-width:359px){.hd h1{font-size:16px}.hd{padding-inline:12px}.hd>div:first-child,.hd>div>div{gap:4px!important}#ys{padding:4px 6px}}
.evh{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.evh b{font-family:'Readex Pro','IBM Plex Sans Arabic',Tahoma,sans-serif;font-size:17px}
.evh small{display:block;font-weight:400;color:var(--mut);font-size:12px;margin-top:2px}
.evn{flex:none;width:44px;height:44px;border-radius:50%;border:0;background:var(--okb);color:var(--ink);display:grid;place-items:center}
.evw,.evg{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}
.evw span{text-align:center;font-size:11px;color:var(--mut);padding:2px 0 4px;font-weight:700}
.evd{position:relative;min-height:56px;border:1px solid transparent;border-radius:10px;background:var(--bg);color:var(--ink);font:inherit;padding:5px 0 4px;display:flex;flex-direction:column;align-items:center;line-height:1.15;min-width:0}
.evd b{font-size:14px}.evd i{font-style:normal;font-size:10px;color:var(--mut)}
.evd.ot{opacity:.38}
.evd.td{border-color:var(--ac2);box-shadow:inset 0 0 0 1px var(--ac2)}
.evd.sl{background:var(--ac)!important;color:#fff}.evd.sl i{color:#E6DDF6}
.ds{display:flex;gap:3px;margin-top:4px;min-height:7px}
.ds u,.lg{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--c,var(--mut));text-decoration:none}
.ds u.f,.lg.f{box-shadow:0 0 0 1.5px var(--card),0 0 0 3px var(--ac2)}
.lg.f{margin-inline:3px}
.evr{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid var(--ln);margin-bottom:6px;background:var(--card)}
.evb{flex:1;min-width:0;display:flex;gap:10px;align-items:center;background:none;border:0;color:inherit;font:inherit;text-align:start;padding:0;min-height:44px}
.evb b{display:block;font-size:14px}.evb .mut{line-height:1.6}
.evi{flex:none;width:38px;height:38px;border-radius:10px;display:grid;place-items:center;font-size:19px;font-style:normal;background:var(--okb);border-inline-start:4px solid var(--c,var(--ln))}
.evk{flex:none;width:44px;height:44px;border-radius:50%;border:2px solid var(--ln);background:none;font-size:18px;color:var(--ink)}
.evk.on{background:var(--okb);border-color:var(--ac2)}
.evc{flex:none!important;padding:8px 14px!important;min-height:40px;border-radius:99px!important}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .evd.sl{color:#1E1536}:root:not([data-theme="light"]) .evd.sl i{color:#4A3F6B}}
:root[data-theme="dark"] .evd.sl{color:#1E1536}:root[data-theme="dark"] .evd.sl i{color:#4A3F6B}
"""
# ---- Saudi identity: sprigs that sway, the band under the header, the lattice, the footer divider, the lock screen.
# The art and the CSS for the three looks (Najdi / Jazani / mix, chosen by <html data-id>) live in identity_art.py.
import runpy
_ART = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'identity_art.py'))
theme = _ART['THEME']
KZS = '<div class="kzs" aria-hidden="true"><b class="lat"></b><b class="nj"></b><i class="kz" style="--x:5%;--h:38px;--o:0.5;--d:-1.0s;--t:6.8s"></i><i class="kz" style="--x:14%;--h:52px;--o:0.92;--d:-3.1s;--t:5.6s"></i><i class="kz" style="--x:24%;--h:42px;--o:0.55;--d:-0.4s;--t:7.2s"></i><i class="kz" style="--x:35%;--h:56px;--o:0.95;--d:-4.0s;--t:6.2s"></i><i class="kz" style="--x:47%;--h:40px;--o:0.5;--d:-2.2s;--t:7.6s"></i><i class="kz" style="--x:58%;--h:54px;--o:0.92;--d:-1.6s;--t:5.9s"></i><i class="kz" style="--x:69%;--h:44px;--o:0.55;--d:-3.6s;--t:6.9s"></i><i class="kz" style="--x:80%;--h:56px;--o:0.95;--d:-0.8s;--t:6.0s"></i><i class="kz" style="--x:90%;--h:46px;--o:0.6;--d:-2.7s;--t:7.1s"></i><i class="kz" style="--x:96%;--h:36px;--o:0.45;--d:-4.4s;--t:7.7s"></i></div>'
rep('<div class="hd">', '<div class="hd">' + KZS)
# ---- responsive layout: phones are the default; from 640px the page is one centred column; from 840px (and on a phone held sideways)
# the bottom bar becomes a rail on the start side; in landscape the header shrinks so the list gets the room. All numbers live in :root.
resp = """
:root{--cw:680px;--rail:88px;padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)}
nav{padding-left:calc(6px + env(safe-area-inset-left,0px));padding-right:calc(6px + env(safe-area-inset-right,0px))}
html nav button{min-width:0}html nav button span{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tl b,.tl small{min-width:0;overflow-wrap:anywhere}
@media (max-width:339px){html nav button{font-size:10px}.chip{padding:6px 11px}.tiles{gap:6px}.tl{padding:8px 6px}.card{padding:12px}}
@media (min-width:640px){
 .hd{padding-inline:max(16px,calc((100% - var(--cw)) / 2 + 4px))}
 .wrap{width:min(var(--cw),calc(100% - 24px));margin-inline:auto}
 nav{width:min(var(--cw),100%);margin-inline:auto;border-inline:1px solid var(--ln);border-radius:18px 18px 0 0}
 .fab{inset-inline-start:max(16px,calc(50vw - var(--cw) / 2 + 8px))}
 .fxt{inset-inline:max(16px,calc(50vw - var(--cw) / 2 + 8px))}
 .sh{align-items:center;justify-content:center}
 .sh>div{width:min(560px,94vw);border-radius:16px;max-height:88vh;padding-bottom:18px}
}
@media (min-width:840px),(orientation:landscape) and (max-height:520px) and (min-width:560px){
 :root{--cw:720px}
 body{padding-inline-start:calc(var(--rail) + env(safe-area-inset-left,0px));padding-bottom:96px}
 html nav{top:0;bottom:0;inset-inline:auto;inset-inline-start:0;width:calc(var(--rail) + env(safe-area-inset-left,0px) + env(safe-area-inset-right,0px));margin:0;flex-direction:column;justify-content:center;gap:6px;border-radius:0;border-inline:0;border-inline-end:1px solid var(--ln);border-top:0;padding-top:max(10px,env(safe-area-inset-top,0px));padding-bottom:max(10px,env(safe-area-inset-bottom,0px))}
 html nav .ind{display:none}
 html nav button{flex:none;width:100%;min-height:58px}
 html nav button.on{background:linear-gradient(135deg,#5B3CA3,#3A2370);color:#fff}
 :root[data-theme="dark"] nav button.on{background:linear-gradient(135deg,#B9A2F0,#8D70D4);color:#1E1536}
 @media (prefers-color-scheme:dark){:root:not([data-theme="light"]) nav button.on{background:linear-gradient(135deg,#B9A2F0,#8D70D4);color:#1E1536}}
 .hd{padding-inline:max(16px,calc((100% - var(--cw)) / 2 + 4px))}
 .fab{bottom:calc(20px + env(safe-area-inset-bottom,0px));inset-inline-start:auto;inset-inline-end:max(16px,calc((100vw - var(--rail) - var(--cw)) / 2 + 8px))}
 .fxt{bottom:84px;inset-inline-start:calc(var(--rail) + max(16px,(100vw - var(--rail) - var(--cw)) / 2 + 8px));inset-inline-end:max(16px,calc((100vw - var(--rail) - var(--cw)) / 2 + 8px))}
}
@media (orientation:landscape) and (max-height:520px){
 html nav{gap:2px;padding-top:max(6px,env(safe-area-inset-top,0px));padding-bottom:max(6px,env(safe-area-inset-bottom,0px));overflow-y:auto}
 html nav button{min-height:46px}html nav button .ic{width:20px;height:20px}
 .hd{padding-top:8px;padding-bottom:64px}
 .kz{display:none}.kzs .nj{bottom:44px}
 .chips{padding-top:6px}.chip{min-height:40px;padding:4px 12px}.chip.on{transform:scale(1.06)}
 .wrap{margin-top:-46px}
 .fab{width:48px;height:48px;font-size:26px}
 .big{font-size:30px}
}
"""
rep("</style></head><body>", css + theme + resp + "</style></head><body>")

# ---- the goals are savings boxes (goals.js): its goalsPg and gsheet replace the page's own two functions ----
def cut(start, end_marker):
    """removes the text from `start` through the line that holds `end_marker` (each must occur exactly once)"""
    global s
    assert s.count(start) == 1 and s.count(end_marker) == 1, 'cut markers: %d / %d' % (s.count(start), s.count(end_marker))
    a = s.index(start)
    e = s.index('\n', s.index(end_marker, a)) + 1
    s = s[:a] + s[e:]
cut("function goalsPg(){", "D.goals.splice(i,1);save();closeSh();render()}}")
rep('<script src="ai.js"></script>\n<script src="motion.js"></script>', '<script src="ai.js"></script>\n<script src="goals.js"></script>\n<script src="motion.js"></script>')

# 1.12.0: four more looks (stitch, weave, mosaic, glow), drawn from the pixel and soft drawings, so they load right after pet-looks.js
rep('<script src="pet-looks.js"></script>\n<script src="pet-core.js"></script>', '<script src="pet-looks.js"></script>\n<script src="pet-looks2.js"></script>\n<script src="pet-core.js"></script>')
# the salary-split tool talks about the first goal that is not bought yet: what is left in its box, at its own monthly amount
rep("mo=S.goal/12,gl=D.goals.find(x=>!x.done),need=gl?Math.max(0,gl.p-savings()):0,",
    "gl=D.goals.find(x=>!x.done),mo=(gl&&GB.mo(gl))||S.goal/12,need=gl?Math.max(0,gl.p-GB.bal(gl)):0,")

# when the extra saving does not shorten the time (the same number of whole months either way) the sentence says so, instead of "from 2 to 2"
rep('يقرب من ${n0} إلى ${n1} شهر.`', '${n0===n1?`يبقى له ${n0} شهر حتى مع هذا التوفير`:`يقرب من ${n0} إلى ${n1} شهر`}.`')


# 1.13.0: the savings boxes (goals.js) are lines of the month. rows() asks goals.js for the paid saving line of every box that has a tick in this month;
# such a line has bx (the ref of its box) and is drawn like an entry, but a tap on it opens the box's amount sheet instead of ticking it paid.
rep("ro:100+i,pa:e[10]||'',via:e[11]||0,x:1}))]}",
    "ro:100+i,pa:e[10]||'',via:e[11]||0,x:1})),...(window.GB&&GB.lines?GB.lines(D,fxSY(),m):[])]}")
rep("(o.p?(isW(o)?'تم السحب':kid&&o.via?'مدفوع ضمن التحويل':'مدفوع'):'لم يُدفع')",
    "(o.p?(o.bx?'دخل الصندوق':isW(o)?'تم السحب':kid&&o.via?'مدفوع ضمن التحويل':'مدفوع'):'لم يُدفع')")
rep('aria-label="تعليم ${esc(o.n)} كمدفوع" data-t="${o.x}|${o.k}">',
    'aria-label="${o.bx?\'تعديل مبلغ \'+esc(o.n):\'تعليم \'+esc(o.n)+\' كمدفوع\'}" data-t="${o.bx?\'b|\'+o.bx:o.x+\'|\'+o.k}">')
rep('<button class="nm" data-e="${o.x}|${o.k}"><b>${kid?\'↳ \':\'\'}${o.fx?ic(\'pin\',\'s\')+\' \':\'\'}${esc(o.n)}</b>',
    '<button class="nm" data-e="${o.bx?\'b|\'+o.bx:o.x+\'|\'+o.k}"><b>${kid?\'↳ \':\'\'}${o.fx?ic(\'pin\',\'s\')+\' \':\'\'}${o.bx?ic(\'box\',\'s\')+\' \':\'\'}${esc(o.n)}</b>')
rep(" else if(b.dataset.t){const[x,k]=b.dataset.t.split('|'),R=b.getBoundingClientRect(),on=toggle(+x,k,S.m[M]);",
    " else if((b.dataset.t||b.dataset.e||'').slice(0,2)=='b|')gbOpen((b.dataset.t||b.dataset.e).slice(2),fxSY(),M)\n else if(b.dataset.t){const[x,k]=b.dataset.t.split('|'),R=b.getBoundingClientRect(),on=toggle(+x,k,S.m[M]);")


# 1.14.0: money you borrowed or lent (debts.js) moves the remaining of the pay period it is counted in. tot() adds that flow (fl) to the remaining and to
# the "if everything planned is paid" figure; the income (msal) is left alone so the ratios stay clean. The debts card, the loan sheet and the payment sheet
# come from debts.js, so the page's own three functions go (rem_ stays, it is a one-line helper).
rep("function tot(m){const r=rows(m);const paid=r.reduce((t,o)=>t+(o.p&&!isW(o)?o.a:0),0),plan=r.reduce((t,o)=>t+(isW(o)?0:o.a),0);return{paid,plan,rem:msal(m)-paid,all:msal(m)-plan,r}}",
    "function tot(m){const r=rows(m);const paid=r.reduce((t,o)=>t+(o.p&&!isW(o)?o.a:0),0),plan=r.reduce((t,o)=>t+(isW(o)?0:o.a),0),fl=window.DB?DB.flow(D,fxSY(),m):0;return{paid,plan,fl,rem:msal(m)-paid+fl,all:msal(m)-plan+fl,r}}")
cut("function debtsHtml(){", "d.what,'','','','debt',0])}save();closeSh();render();burst(innerWidth/2,innerHeight/2,18)}}")
rep('<script src="goals.js"></script>\n<script src="motion.js"></script>', '<script src="goals.js"></script>\n<script src="debts.js"></script>\n<script src="motion.js"></script>')
# the Month card says how much of this period's remaining comes from loans (a tap opens the installments page where the loans are)
rep("<b class=\"${t.all+cr<0?'neg':''}\">${fm(t.all+cr)}</b></div></div>${d.note?",
    "<b class=\"${t.all+cr<0?'neg':''}\">${fm(t.all+cr)}</b></div></div>${t.fl?`<button class=\"gb\" data-dbgo=\"1\" style=\"text-align:start;margin-top:10px\"><div class=\"mut\">${ic('swap','s')} سلف وديون هذي الفترة</div><b class=\"${t.fl<0?'neg':''}\">${t.fl>0?'+':''}${fm(t.fl)}</b></button>`:''}${d.note?")

open(OUT, 'w', encoding='utf-8').write(s)
print('index.html written:', len(s), 'bytes')
