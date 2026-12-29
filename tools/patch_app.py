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
# 1.18.0: five places in the bar. الالتزامات (ثوابت + أقساط) and الخطة (أهداف + مناسبات) each hold two screens, switched at the top of the screen (more.js)
rep('<button data-v="m">الشهر</button><button data-v="p">الأقساط</button><button data-v="o">الأهداف</button><button data-v="s">التحليل</button><button data-v="g">الإعدادات</button>',
    '<button data-v="m">الشهر</button><button data-v="f">الالتزامات</button><button data-v="o">الخطة</button><button data-v="s">التحليل</button><button data-v="g">الإعدادات</button>')
rep('<div style="display:flex;gap:8px;align-items:center"><button id="eye"', '<div style="display:flex;gap:8px;align-items:center;flex:none"><button id="mk" aria-label="الذهب والفضة" style="border:0;border-radius:99px;min-height:36px;min-width:36px;background:rgba(255,255,255,.22);font-size:16px;color:#fff"></button><button id="eye"')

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
rep('<div class="rw"><button class="bt g" id="ny">بدء سنة ${ny}</button></div>', '')
rep(" $('ny').onclick=()=>{newYear(ny);setYear(ny);save();go('m',1)};\n", '')
rep('value="${S.goal}"', 'value="${S.goal||\'\'}"')
rep('value="${D.base||0}"', 'value="${D.base||\'\'}"')
rep('ادخار سابق قبل 2026 (يدخل في حساب الأهداف)', 'ادخار سابق قبل ما تبدين في التطبيق (يدخل في إجمالي ادخارك)')
rep('القفل في نسخة الويب حاجز بسيط وما يغني عن حماية جوالك؛ القفل بالبصمة الحقيقي في تطبيق الجوال. إخفاء الأرقام لا يشمل خانات الإدخال.',
    'القفل هنا حاجز بسيط داخل التطبيق وما يغني عن قفل الجوال نفسه. إخفاء الأرقام لا يشمل خانات الإدخال.')
rep('<h3 style="margin-top:14px">النسخ الاحتياطي والحفظ السحابي</h3><div class="mut" id="cst">${CS||(CL?\'متصل بالسحابة ✓\':\'السحابة غير متاحة، البيانات على هذا الجهاز فقط\')}</div>'
    '<div class="rw"><button class="bt g" id="cp">حفظ الحين</button><button class="bt g" id="cr">استرجاع</button><button class="bt g" id="ce">تصدير</button></div>'
    '<label>استيراد نسخة (لصق النص)</label><textarea id="ci" rows="3" style="width:100%;padding:10px;border-radius:12px;border:1px solid var(--ln);background:var(--bg);color:var(--ink)"></textarea>'
    '<div class="rw"><button class="bt g" id="cim">استيراد</button></div><div class="rw"><button class="bt d" id="rs">إرجاع بيانات الشييت الأصلية</button></div>',
    '${evSettingsHtml()}${smsSettingsHtml()}<h3 style="margin-top:14px">${ic(\'backup\')} النسخ الاحتياطي</h3>'
    '<p class="mut">بياناتك محفوظة في قاعدة بيانات على هذا الجوال فقط، بدون حساب وبدون إنترنت. لو انحذف التطبيق أو ضاع الجوال ما فيه نسخة غير اللي تحفظينها بنفسك.</p>'
    '<div class="mut" id="cst">${CS||\'\'}</div><div class="rw"><button class="bt g" id="ce">حفظ نسخة</button><button class="bt g" id="cim">استيراد نسخة</button></div><div id="cokw" class="rw"></div>'
    '<div class="rw"><button class="bt g" id="rh">إرجاع بيانات الشييت (يستبدل كل شي)</button></div><div class="rw"><button class="bt d" id="rs">مسح كل البيانات والبدء من جديد</button></div>')
rep("$('mo').onclick=()=>{const was=D.mo!==0;D.mo=was?0:1;save();render();swPlay('mo',was)};", "$('mo').onclick=()=>{const was=D.mo!==0;D.mo=was?0:1;save();render();swPlay('mo',was)};evWireSettings();smsWireSettings();if(window.mkWireSettings)mkWireSettings();")
rx(r"\n \$\('cp'\)\.onclick=.*?go\('m',M\)\}\}(?=\nfunction sheet\()",
   "\n $('ce').onclick=async()=>{$('cst').textContent=await exportData()};\n"
   " $('cim').onclick=evImportPick;\n"
   " let c2=0;$('rh').onclick=function(){if(!c2){c2=1;this.textContent='ضغطة ثانية للتأكيد (يستبدل كل بياناتك الحالية)';return}D=herState();fxBoot();M=curBlock().m;save();evSync();go('m',M)};\n let c=0;$('rs').onclick=function(){if(!c){c=1;this.textContent='ضغطة ثانية للتأكيد (يمسح كل شي)';return}D=freshState();fxBoot();M=curBlock().m;save();evSync();go('m',M)}}")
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
rep("else if(h&&'psgo'.includes(h))V=h;", "else if(h.length==1&&'psgoefk'.includes(h))V=h;else if(window.MORE&&/^g-[a-z]+$/.test(h)){V='g';SG=MORE.valid(h.slice(2))?h.slice(2):''}")
rep("function ph(){const h=location.hash.slice(1),x=/^m-(\\d+)$/.exec(h);", "function ph(){const h=location.hash.slice(1),x=/^m-(\\d+)$/.exec(h);SG='';")
rep("let V='m',M=curBlock().m;", "let V='m',M=curBlock().m,SG='';")
rep("const NK=()=>V+'|'+(V=='m'?M:'')+'|'+D.cur;", "const NK=()=>V+'|'+(V=='m'?M:V=='g'?SG:'')+'|'+D.cur;")
rep("function slide(same){const k=ORD[V]*20+(V=='m'?M:0),", "function slide(same){const k=ORD[V]*20+(V=='m'?M:V=='g'&&SG?1:0),")
# the bar lights the place a screen belongs to; two-way switch on top of the screens that share a place; settings start at the top
rep("document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.v==V));", "document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.v==(window.MORE&&MORE.NAVG[V]||V)));")
rep("})[V]();memC();slide(same);", "})[V]();if(window.MORE){const sg=MORE.seg(V);if(sg)$('app').insertAdjacentHTML('afterbegin',sg);if(V!='m')MORE.leave()}if(V=='g'&&!same)scrollTo(0,0);memC();slide(same);")
rep("k:'الذهب والفضة',g:'الإعدادات'},SB={", "k:'الذهب والفضة',g:'الإعدادات'},SB={")
rep("k:'أسعار مباشرة بالريال والأخبار',g:'الإعدادات'};", "k:'أسعار مباشرة بالريال والأخبار',g:'المظهر والتنبيهات والنسخ الاحتياطي'};")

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
# 1.18.0: the leaf under the bar keeps its place in the individual `translate` property. motion.js turns it with the individual `rotate` property, and the order of the
# individual properties is translate, rotate, scale, transform: with the place in `transform` the turn came first and carried the slide along with it, so for a moment the
# leaf swelled to three times its width and swung out of the screen. An engine without `translate` has no `rotate` either (nothing turns there), so it keeps `transform`.
rep("transition:transform .5s cubic-bezier(.3,1.4,.5,1),width .5s;z-index:0}",
    "transition:translate .5s cubic-bezier(.3,1.4,.5,1),transform .5s cubic-bezier(.3,1.4,.5,1),width .5s;z-index:0}")
rep("i.style.width=b.offsetWidth+'px';i.style.transform='translateX('+b.offsetLeft+'px)'}}",
    "i.style.width=b.offsetWidth+'px';if(window.CSS&&CSS.supports&&CSS.supports('translate','1px')){i.style.translate=b.offsetLeft+'px';i.style.transform=''}else i.style.transform='translateX('+b.offsetLeft+'px)'}}")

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
# 1.19.0: the ninth look, the cartoon (pet-loop.js, the design of the Loop sketches); it wraps PET.paint and PET.canLook of the other looks, so it loads right after them
rep('<script src="pet-looks2.js"></script>\n<script src="pet-core.js"></script>', '<script src="pet-looks2.js"></script>\n<script src="pet-loop.js"></script>\n<script src="pet-core.js"></script>')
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
# come from debts.js, so the page's own three functions go, and so does rem_, the one-line helper that only they used.
rep("function tot(m){const r=rows(m);const paid=r.reduce((t,o)=>t+(o.p&&!isW(o)?o.a:0),0),plan=r.reduce((t,o)=>t+(isW(o)?0:o.a),0);return{paid,plan,rem:msal(m)-paid,all:msal(m)-plan,r}}",
    "function tot(m){const r=rows(m);const paid=r.reduce((t,o)=>t+(o.p&&!isW(o)?o.a:0),0),plan=r.reduce((t,o)=>t+(isW(o)?0:o.a),0),fl=window.DB?DB.flow(D,fxSY(),m):0;return{paid,plan,fl,rem:msal(m)-paid+fl,all:msal(m)-plan+fl,r}}")
cut("function debtsHtml(){", "d.what,'','','','debt',0])}save();closeSh();render();burst(innerWidth/2,innerHeight/2,18)}}")
rep('const rem_=d=>d.amt-d.pays.reduce((t,p)=>t+p.a,0);\n', '')
rep('<script src="goals.js"></script>\n<script src="motion.js"></script>', '<script src="goals.js"></script>\n<script src="debts.js"></script>\n<script src="motion.js"></script>')
# the Month card says how much of this period's remaining comes from loans (a tap opens the installments page where the loans are)
rep("<b class=\"${t.all+cr<0?'neg':''}\">${fm(t.all+cr)}</b></div></div>${d.note?",
    "<b class=\"${t.all+cr<0?'neg':''}\">${fm(t.all+cr)}</b></div></div>${t.fl?`<button class=\"gb\" data-dbgo=\"1\" style=\"text-align:start;margin-top:10px\"><div class=\"mut\">${ic('swap','s')} سلف وديون هذي الفترة</div><b class=\"${t.fl<0?'neg':''}\">${t.fl>0?'+':''}${fm(t.fl)}</b></button>`:''}${d.note?")


# 1.15.0: weekly expenses (tools.js). Every entry of a weekly rule carries wr (the rule), wd (its date) and lp (1 = the week lapsed: unpaid and its date
# is behind us). A lapsed week is not counted in the plan of the month, does not set money aside, is not "due" and never moves to the next month; a tick
# brings it back. The weeks of one rule in one group are drawn as ONE strip (wkStripsHtml) instead of one card per week.
rep("ro:100+i,pa:e[10]||'',via:e[11]||0,x:1})),...(window.GB",
    "ro:100+i,pa:e[10]||'',via:e[11]||0,x:1,wr:e[12]||'',wd:e[13]||'',lp:window.wkLapsed?wkLapsed(e):0})),...(window.GB")
rep("plan=r.reduce((t,o)=>t+(isW(o)?0:o.a),0),fl=", "plan=r.reduce((t,o)=>t+(isW(o)||o.lp?0:o.a),0),fl=")
rep("pl=rs.reduce((q,o)=>q+(isW(o)?0:o.a),0)", "pl=rs.reduce((q,o)=>q+(isW(o)||o.lp?0:o.a),0)")
# money set aside: the unpaid commitments and savings as before, plus every upcoming week of a weekly rule whatever its kind
rep("const unpaid=t.r.filter(o=>!o.p&&!isW(o)&&o.a>0&&(o.c==0||o.c==2)),res=unpaid.reduce((q,o)=>q+o.a,0),free=rem-res,",
    "const unpaid=t.r.filter(isReserved),resW=unpaid.reduce((q,o)=>q+(o.wr?o.a:0),0),res=unpaid.reduce((q,o)=>q+o.a,0),free=rem-res,")
rep("محجوز للالتزامات والادخار ${fm(res)}</div>", "محجوز للالتزامات والادخار ${fm(res-resW)}${resW?` • للمصروف الأسبوعي ${fm(resW)}`:''}</div>")
rep("const dues=t.r.filter(o=>!o.p&&o.dd&&o.a>0)", "const dues=t.r.filter(o=>!o.p&&!o.lp&&o.dd&&o.a>0)")
rep("t.r.forEach(o=>{if(isW(o)||o.a<=0)return;const i=o.c==0?0:o.c==2?2:1;b[i].plan+=o.a;", "t.r.forEach(o=>{if(isW(o)||o.a<=0||o.lp)return;const i=o.c==0?0:o.c==2?2:1;b[i].plan+=o.a;")
rep("t.r.forEach(o=>{if(isW(o)||o.a<=0)return;v[o.c==0?0:o.c==2?2:1]+=o.a});", "t.r.forEach(o=>{if(isW(o)||o.a<=0||o.lp)return;v[o.c==0?0:o.c==2?2:1]+=o.a});")
rep("const un=t.r.filter(o=>!o.p&&!isW(o)&&o.a>0).sort(", "const un=t.r.filter(o=>!o.p&&!isW(o)&&o.a>0&&!o.lp).sort(")
rep("+arrange(rs,t.r).map(o=>row(o,i++,t.r)).join('')}).join('');",
    "+(window.wkStripsHtml?wkStripsHtml(rs.filter(o=>o.wr),t.r,()=>i++):'')+arrange(window.wkStripsHtml?rs.filter(o=>!o.wr):rs,t.r).map(o=>row(o,i++,t.r)).join('')}).join('');")


# 1.15.0 look layer: look.css loads after the page's own stylesheet and only overrides it; look.js adds the + button's hide-while-scrolling.
rep('</style></head><body>', '</style><link rel="stylesheet" href="look.css"></head><body>')
rep('<script src="debts.js"></script>\n<script src="motion.js"></script>', '<script src="debts.js"></script>\n<script src="motion.js"></script>\n<script src="look.js"></script>')
# the first card of the month is the jewel of the page (gradient edge, bigger number)
rep('let h=`<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><div class="mut">المتبقي الآن</div>',
    'let h=`<div class="card hero"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><div class="mut">المتبقي الآن</div>')
# a group: header (name, paid of planned, progress), its rows, and a closing cap, drawn by look.css as ONE surface. The markup stays flat on purpose:
# motion.js reads the children of #app. The cap bar moved into the header (it shows paid of the cap when there is one, paid of planned otherwise).
rep("<span class=\"mut\">${fm(pd)} / ${cap?fm(cap)+' سقف':fm(pl)}</span></button>${cap?`<div class=\"bar\" style=\"margin:0 4px 6px\"><i data-w=\"${Math.min(100,rt*100)}\" style=\"background:${rt>=1?'var(--bad)':rt>=.8?'#f5a623':'var(--ac)'}\"></i></div>`:''}`+",
    "<span class=\"gn\"><b>${fm(pd)}</b> <span class=\"mut\">${cap?'من سقف '+fm(cap):'من '+fm(pl)}</span></span><i class=\"gp\"><i data-w=\"${Math.min(100,cap?rt*100:pl>0?pd/pl*100:0)}\"${cap?` style=\"background:${rt>=1?'var(--bad)':rt>=.8?'#f5a623':'var(--ac)'}\"`:''}></i></i></button>`+")
rep(".map(o=>row(o,i++,t.r)).join('')}).join('');", ".map(o=>row(o,i++,t.r)).join('')+'<div class=\"ge\" aria-hidden=\"true\"></div>'}).join('');")

# 1.15.0 security: what comes in from outside (a backup file, a saved link) goes through safety.js; the wait-list link is drawn by SAFE.anchor,
# which keeps only http(s) addresses (a saved value can never become a javascript: link).
rep('<script src="native.js"></script>\n', '<script src="native.js"></script>\n<script src="safety.js"></script>\n<script src="pin-lock.js"></script>\n')
rep("${w.url?` \u2022 <a href=\"${esc(w.url)}\" target=\"_blank\" rel=\"noopener noreferrer\">\u0627\u0644\u0631\u0627\u0628\u0637</a>`:''}", "${SAFE.link(w.url)?' \u2022 '+SAFE.anchor(w.url,'\u0627\u0644\u0631\u0627\u0628\u0637'):''}")

# 1.15.0 clean-up: the default pay day and its limits have ONE definition (next to KEY, before its first use), and "the pay day, or the default" has ONE
# accessor, payD(). The scripts read it through payD() or DEFAULT_PAY_DAY, so a different default is a change in one place (debts.js keeps its own named
# fallback because it also loads alone for its node test). The counts are exact: a change elsewhere in the page makes this stop instead of drifting.
rep("const KEY='sp26v1',P=1966.67;", "const KEY='sp26v1',P=1966.67;\nconst DEFAULT_PAY_DAY=26,MIN_PAY_DAY=1,MAX_PAY_DAY=31;")
rep("pay:26,ver:5", "pay:DEFAULT_PAY_DAY,ver:5", n=2)
rep("D.pay=D.pay||26;for(const y in D.yrs)", "D.pay=D.pay||DEFAULT_PAY_DAY;for(const y in D.yrs)")
rep("payD=()=>D.pay||26,", "payD=()=>D.pay||DEFAULT_PAY_DAY,")
rep('min="1" max="31" value="${D.pay||26}"', 'min="${MIN_PAY_DAY}" max="${MAX_PAY_DAY}" value="${payD()}"')
rep("const op=D.pay||26;D.pay=Math.min(31,Math.max(1,+$('s6').value||26))", "const op=payD();D.pay=Math.min(MAX_PAY_DAY,Math.max(MIN_PAY_DAY,+$('s6').value||DEFAULT_PAY_DAY))")
rep("D.pay||26", "payD()", n=5)    # curBlock, the month subtitle, pend, dueDate and the countdown to the next salary
assert 'D.pay||26' not in s and 'pay:26' not in s, 'a bare default pay day is left in the page'

# 1.15.0 security: the PIN lock. The code is kept as a salted PBKDF2 record (pin-lock.js) instead of a 32-bit sum, wrong codes make the lock wait (the count is saved),
# and the lock stays on the phone: a backup file carries no lock and a restored backup never replaces the phone's own.
rep("$('pset').onclick=()=>{const v=$('pn').value;if(/^\\d{4}$/.test(v)){D.pin=hsh(v);save();$('pn').value='';render()}};",
    "$('pset').onclick=()=>{const v=PINLOCK.normalize($('pn').value);if(!PINLOCK.valid(v)){NAT.toast('الرمز لازم يكون 4 أرقام');return}$('pset').disabled=true;"
    "PINLOCK.create(v).then(r=>{D.pin=r;delete D.pinf;save();$('pn').value='';render()},()=>{$('pset').disabled=false;NAT.toast('تعذر تعيين الرمز')})};")
rep("if($('prm'))$('prm').onclick=()=>{delete D.pin;save();render()};", "if($('prm'))$('prm').onclick=()=>{delete D.pin;delete D.pinf;save();render()};")
rep("const hsh=v=>{let h=5381;for(const c of 'bp1:'+v)h=((h<<5)+h+c.charCodeAt(0))|0;return String(h)};\nlet HID=0;\nfunction showLock(){if(!D.pin)return;const L=$('lk');L.style.display='flex';let v='';\n"
    " const draw=()=>{L.innerHTML=`<div class=\"lkb\"><h2>${ic('lock')} \u0641\u064a\u0651\u0627\u0636</h2><div class=\"dots\">${[0,1,2,3].map(i=>`<i class=\"${i<v.length?'on':''}\"></i>`).join('')}</div><div class=\"kp\">${[1,2,3,4,5,6,7,8,9,'',0,'\u232b'].map(k=>k===''?'<span></span>':`<button data-k=\"${k}\"${k=='\u232b'?' aria-label=\"\u062d\u0630\u0641\"':''}>${k=='\u232b'?ic('backspace'):k}</button>`).join('')}</div><div id=\"lke\" style=\"margin-top:12px;min-height:20px\"></div></div>`;\n"
    "  L.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const k=b.dataset.k;if(k=='\u232b')v=v.slice(0,-1);else if(v.length<4)v+=k;draw();if(v.length==4){if(hsh(v)==D.pin)L.style.display='none';else{v='';draw();$('lke').textContent='\u0627\u0644\u0631\u0645\u0632 \u063a\u0644\u0637'}}})};draw()}\n"
    "document.addEventListener('visibilitychange'",
    "const LOCK_AFTER_HIDDEN_MS=30000;let hiddenAt=0,lockTimer=0,lockRun=0;\n"
    "const lockMsg=w=>`\u0645\u062d\u0627\u0648\u0644\u0627\u062a \u063a\u0644\u0637 \u0643\u062b\u064a\u0631\u0629\u060c \u064a\u0641\u062a\u062d \u0627\u0644\u0642\u0641\u0644 \u0628\u0639\u062f ${w} \u062b\u0627\u0646\u064a\u0629`;\n"
    "function showLock(){if(!D.pin)return;const L=$('lk'),run=++lockRun;clearInterval(lockTimer);L.style.display='flex';let v='',busy=false;\n"
    " const left=()=>PINLOCK.remaining(D.pinf,Date.now());\n"
    " const draw=()=>{const w=left();L.innerHTML=`<div class=\"lkb\"><h2>${ic('lock')} \u0641\u064a\u0651\u0627\u0636</h2><div class=\"dots\">${[0,1,2,3].map(i=>`<i class=\"${i<v.length?'on':''}\"></i>`).join('')}</div><div class=\"kp\">${[1,2,3,4,5,6,7,8,9,'',0,'\u232b'].map(k=>k===''?'<span></span>':`<button data-k=\"${k}\"${k=='\u232b'?' aria-label=\"\u062d\u0630\u0641\"':''}${w||busy?' disabled':''}>${k=='\u232b'?ic('backspace'):k}</button>`).join('')}</div><div id=\"lke\" role=\"alert\" style=\"margin-top:12px;min-height:20px\">${w?lockMsg(w):''}</div></div>`;\n"
    "  L.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{if(busy||left())return;const k=b.dataset.k;if(k=='\u232b')v=v.slice(0,-1);else if(v.length<4)v+=k;draw();if(v.length==4)verify()});\n"
    "  clearInterval(lockTimer);if(w)lockTimer=setInterval(()=>{if(run!=lockRun)return clearInterval(lockTimer);const r=left();if(r)$('lke').textContent=lockMsg(r);else{clearInterval(lockTimer);v='';draw()}},1000)};\n"
    " const verify=()=>{busy=true;draw();PINLOCK.check(v,D.pin).then(r=>{if(run!=lockRun)return;busy=false;\n"
    "   if(r.ok){clearInterval(lockTimer);if(r.upgrade)D.pin=r.upgrade;if(r.upgrade||D.pinf){delete D.pinf;save()}L.style.display='none'}\n"
    "   else{D.pinf=PINLOCK.failed(D.pinf,Date.now());save();v='';draw();if(!left())$('lke').textContent='\u0627\u0644\u0631\u0645\u0632 \u063a\u0644\u0637'}},\n"
    "  ()=>{if(run!=lockRun)return;busy=false;v='';draw();$('lke').textContent='\u062a\u0639\u0630\u0631 \u0627\u0644\u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u0644\u0631\u0645\u0632'})};\n"
    " draw()}\n"
    "document.addEventListener('visibilitychange'")
rep("document.addEventListener('visibilitychange',()=>{if(document.hidden)HID=Date.now();else if(D.pin&&HID&&Date.now()-HID>30000)showLock()});",
    "document.addEventListener('visibilitychange',()=>{if(document.hidden)hiddenAt=Date.now();else if(D.pin&&hiddenAt&&Date.now()-hiddenAt>LOCK_AFTER_HIDDEN_MS)showLock()});")
# the lock belongs to the phone: not in a backup file, and a restored backup does not replace it
rep("async function exportData(){const j=JSON.stringify(D,null,1);return NAT.exportBackup(",
    "async function exportData(){const o=Object.assign({},D);delete o.pin;delete o.pinf;const j=JSON.stringify(o,null,1);return NAT.exportBackup(")
# a restored backup never switches the automatic adding of bank messages back on: an old backup would otherwise replay every message that came after it (sms.js, "the switch")
rep("function applyState(o){D=o;migrate();", "function applyState(o){const lock={pin:D.pin,pinf:D.pinf};D=o;delete D.pin;delete D.pinf;if(lock.pin)D.pin=lock.pin;if(lock.pinf)D.pinf=lock.pinf;if(D.sms&&typeof D.sms==='object'){D.sms.auto=0;delete D.sms.autoFrom}migrate();")

# 1.18.0 looks (skins): skin.css («مرسوم») and skin-glass.css («زجاج») load after look.css and act only under <html data-skin>, which skin.js sets from D.skin.
# 1.21.0 adds skin-console.css («كونسول») and skin-arcade.css («أركيد») right after them (generated by tools/skin_art.py, like the other two).
# Classic (no D.skin) keeps its own colours and shapes. more.js (same release) arranges the screens: a five-place bar, a two-way switch inside
# الالتزامات and الخطة, and Settings as a short list whose rows open one page each. Every control keeps its id and its wiring.
rep('</style><link rel="stylesheet" href="look.css"></head><body>', '</style><link rel="stylesheet" href="look.css"><link rel="stylesheet" href="skin.css"><link rel="stylesheet" href="skin-glass.css"><link rel="stylesheet" href="skin-console.css"><link rel="stylesheet" href="skin-arcade.css"></head><body>')
rep('<script src="identity.js"></script>', '<script src="identity.js"></script>\n<script src="skin.js"></script>\n<script src="more.js"></script>')
# 1.19.0 the opening film. splash-gate.js runs in the head and marks the page (data-spl) before the first picture is drawn when the film is wanted; splash.css then keeps the app out of sight
# behind the film's first picture. The film's frame (#spl) is the first child of the body. splash.js (the film and the control in Settings) loads right after pet-loop.js, whose drawing kit it uses.
rep('<link rel="stylesheet" href="skin-arcade.css"></head><body>', '<link rel="stylesheet" href="skin-arcade.css"><link rel="stylesheet" href="splash.css"><script src="splash-gate.js"></script></head><body><div id="spl" role="presentation"></div>')
rep('<script src="pet-loop.js"></script>', '<script src="pet-loop.js"></script>\n<script src="splash.js"></script>')
rep("if(window.IDN)IDN.apply();", "if(window.IDN)IDN.apply();if(window.SKIN)SKIN.apply();", n=2)
rep("if(window.IDN)IDN.wire();if(window.GEN)GEN.wire();", "if(window.IDN)IDN.wire();if(window.SKIN)SKIN.wire();if(window.GEN)GEN.wire();")
rep("if(window.SKIN)SKIN.wire();", "if(window.SKIN)SKIN.wire();if(window.SPL&&SPL.wire)SPL.wire();")
# the gold and silver switch adds its own card right after the first child of the page; it moves to sit after the messages group
rep("if(window.mkWireSettings)mkWireSettings();", "if(window.mkWireSettings)mkWireSettings();{const mk=$('mka'),c=mk&&mk.closest('.card'),t=$('sg-mk');if(c&&t){const sw=c.querySelector('.swr');if(sw)t.appendChild(sw);c.remove()}}")

# 1.18.0 arrangement of the Month screen: the percent strip and the type donut leave it (the strip repeats the salary-split card of Analysis, the donut moves there),
# and the groups fold: the header is the toggle, a small pencil next to the amounts opens the monthly cap, paid-up groups start folded (more.js).
rep("+liveCards(t,rem)+(window.AI?AI.card():'')+splitMini(t);", "+liveCards(t,rem)+(window.AI?AI.card():'');")
rep(" if(t.paid>0){const ca=[0,0,0,0,0];t.r.forEach(o=>{if(o.p&&!isW(o))ca[o.c]+=o.a});h+=`<div class=\"card\"><h3>توزيع المصروف حسب النوع</h3>${donut(ca)}</div>`}\n", "")
rep("function analysis(){summ();const a=$('app').innerHTML;yrs();$('app').innerHTML=splitHtml()+",
    "function monthDonutHtml(){const t=tot(M);if(!(t.paid>0))return'';const ca=[0,0,0,0,0];t.r.forEach(o=>{if(o.p&&!isW(o))ca[o.c]+=o.a});return `<div class=\"card\"><h3>${ic('chart')} توزيع المصروف حسب النوع (${covName(M)})</h3>${donut(ca)}</div>`}\n"
    "function analysis(){summ();const a=$('app').innerHTML;yrs();$('app').innerHTML=monthDonutHtml()+splitHtml()+")
rep("return `<button class=\"gh gb\" data-cap=\"${g[0]}\"><span><i class=\"ico\">${ic(g[2])}</i>${g[1]}</span><span class=\"gn\"><b>${fm(pd)}</b> <span class=\"mut\">${cap?'من سقف '+fm(cap):'من '+fm(pl)}</span></span><i class=\"gp\">",
    "return `<div class=\"gh gb\" data-cap=\"${g[0]}\" data-done=\"${rs.some(o=>o.a>0)&&rs.every(o=>o.p||!o.a||o.lp)?1:0}\"><span><i class=\"ico\">${ic(g[2])}</i>${g[1]}<i class=\"gcv\" aria-hidden=\"true\"></i></span><span class=\"gn\"><b>${fm(pd)}</b> <span class=\"mut\">${cap?'من سقف '+fm(cap):'من '+fm(pl)}</span><button type=\"button\" class=\"gc\" data-cap=\"${g[0]}\" aria-label=\"سقف ${g[1]}\">${ic('pen','s')}</button></span><i class=\"gp\">")
rep("${cap?` style=\"background:${rt>=1?'var(--bad)':rt>=.8?'#f5a623':'var(--ac)'}\"`:''}></i></i></button>`+(window.wkStripsHtml",
    "${cap?` style=\"background:${rt>=1?'var(--bad)':rt>=.8?'#f5a623':'var(--ac)'}\"`:''}></i></i><button type=\"button\" class=\"gt\" data-gt=\"${g[0]}\" aria-expanded=\"true\" aria-label=\"${g[1]}\"></button></div>`+(window.wkStripsHtml")
rep("h=smsBanner(fxLockWrap(h));$('app').innerHTML=h}", "h=smsBanner(fxLockWrap(h));$('app').innerHTML=h;if(window.MORE)MORE.fold()}")
rep("\n if(b.dataset.m)go('m',+b.dataset.m)\n else if(b.dataset.v)", "\n if(b.dataset.gt&&window.MORE)MORE.toggle(b.dataset.gt)\n else if(b.dataset.gta&&window.MORE)MORE.toggleAll()\n else if(b.dataset.m)go('m',+b.dataset.m)\n else if(b.dataset.v)")

# 1.22.0 two small games (Settings → ألعاب): games-core.js holds the rules (plain logic, tested in Node), games.js the page of the games, the full-screen game and its controls,
# games.css the styles. They load right after debts.js (games.js wraps window.spBack, so the phone's back key stops an open game), the section is drawn by sets()
# like the others, and GAMES.wire() joins the other wires. Nothing of the budget is read; the only value kept is D.gm (best scores and the tones switch).
# 1.23.0: more games on the same screen. games-duel-core.js and games-pairs-core.js hold the rules of «مضربان» and «أزواج» (plain logic, tested in Node), games.js got a registry
# (GAMES.define) and the switch «شكل اللعب», games-host.js is the plain-look screen the newer games share, games-duel.js and games-pairs.js are the two games themselves and
# games-plain.css is the plain look (fixed colours under every look of the app). The order matters: the cores and games.js first, then the host, then the games that join through it.
# The rest of the 1.23.0 games join the same way, each as a pair (its rules in games-<id>-core.js, tested in Node; the game itself in games-<id>.js): the seeds, the tower, the waves, the cross, the rocks,
# the tanks, the bounce, the channel and the soccer match. games-cv.js is the small set of helpers the canvas games share (the pixel canvas, the stick, the hold, the tap, the sliding strip).
rep('<link rel="stylesheet" href="splash.css">', '<link rel="stylesheet" href="splash.css"><link rel="stylesheet" href="games.css"><link rel="stylesheet" href="games-plain.css">')
# the lists below are the order the scripts load in: the rules (cores) first, then games.js and the host, then the shared canvas helpers (games-cv.js), then each game
GAME_CORES = ['games-duel-core', 'games-pairs-core', 'games-seeds-core', 'games-tower-core', 'games-waves-core', 'games-cross-core', 'games-rocks-core', 'games-tanks-core', 'games-bounce-core', 'games-channel-core', 'games-soccer-core', 'games-lanes-core', 'games-gaps-core', 'games-five-core', 'games-code-core', 'games-order-core']
GAME_MODS = ['games-duel', 'games-pairs', 'games-seeds', 'games-tower', 'games-waves', 'games-cross', 'games-rocks', 'games-tanks', 'games-bounce', 'games-channel', 'games-soccer', 'games-lanes', 'games-gaps', 'games-five', 'games-code', 'games-order']   # 1.26.0: five more games (lanes, gaps, five, code, order) join at the end of both lists
rep('<script src="debts.js"></script>', '<script src="debts.js"></script>\n<script src="games-core.js"></script>\n' + ''.join('<script src="%s.js"></script>\n' % n for n in GAME_CORES) + '<script src="games.js"></script>\n<script src="games-host.js"></script>\n<script src="games-cv.js"></script>\n' + '\n'.join('<script src="%s.js"></script>' % n for n in GAME_MODS))
rep("if(window.GEN)GEN.wire();petWireSettings();", "if(window.GEN)GEN.wire();if(window.GAMES)GAMES.wire();petWireSettings();")

# 1.24.0: «لوحتي», the personal dashboard, a third screen of the plan group (#l, next to the goals and the occasions). life-core.js holds the rules (plain logic, tested in Node, no page in it),
# life.js draws the screen and listens, life.css is the look (one set of tokens that every look of the app changes). The data is one block, D.lf, written by the first change she makes and
# never before; nothing else in D is touched. The order matters: the rules file first, then the screen. No new inline script: the page's CSP hash stays what csp.seal computes at the end.
rep('<link rel="stylesheet" href="games-plain.css">', '<link rel="stylesheet" href="games-plain.css"><link rel="stylesheet" href="life.css">')
rep('<script src="%s.js"></script>' % GAME_MODS[-1], '<script src="%s.js"></script>' % GAME_MODS[-1] + '\n<script src="life-core.js"></script>\n<script src="life-pic.js"></script>\n<script src="life.js"></script>')   # 1.25.0: life-pic.js (the picture chooser of the dream board) comes before life.js
rep("k:'الذهب والفضة',g:'الإعدادات'},SB={", "k:'الذهب والفضة',l:'لوحتي',g:'الإعدادات'},SB={")
rep("k:'أسعار مباشرة بالريال والأخبار',g:'المظهر والتنبيهات والنسخ الاحتياطي'};", "k:'أسعار مباشرة بالريال والأخبار',l:'عاداتك ومزاجك وأهداف سنتك',g:'المظهر والتنبيهات والنسخ الاحتياطي'};")
rep("k:window.mkPage||month,g:sets})[V]();", "k:window.mkPage||month,l:window.lfPage||month,g:sets})[V]();")
rep("const ORD={m:0,f:1,p:2,o:3,e:4,s:5,y:5,g:6,k:7};", "const ORD={m:0,f:1,p:2,o:3,e:4,l:4.5,s:5,y:5,g:6,k:7};")
rep("else if(h.length==1&&'psgoefk'.includes(h))V=h;", "else if(h.length==1&&'psgoefkl'.includes(h))V=h;")
# (the screen listens from the first time it is drawn: life.js calls its own wire() inside lfPage; the settings wires above run only when Settings is open, which is too late for a screen)

SETS_NEW = r"""function sets(){const ny=Math.max(...Object.keys(D.yrs).map(Number))+1;const aiH=window.AI?AI.settingsHtml():'';const H=id=>' data-sgs="'+id+'"'+(SG===id?'':' hidden');const strip=h=>String(h||'').replace(/^<h3[^>]*>[\s\S]*?<\/h3>/,'');const evH=strip(evSettingsHtml()),smH=strip(smsSettingsHtml());$('app').innerHTML=`${window.MORE?(SG?MORE.bar():MORE.hub()):''}
<section class="card sg2" id="sg-pay"${H('pay')}><h2 class="sgh">${ic('banknote')} الراتب والتوفير</h2><div class="rw" style="margin-top:0"><button class="bt g" data-go="f">الراتب والثوابت الشهرية ←</button></div><label>هدف حساب المستقبل السنوي</label><input id="s3" type="number" inputmode="decimal" value="${S.goal||''}"><label>ادخار سابق قبل بدء التطبيق (يدخل في إجمالي الادخار)</label><input id="s5" type="number" inputmode="decimal" value="${D.base||''}"><label>يوم نزول الراتب (من كل شهر)</label><input id="s6" type="number" inputmode="numeric" min="${MIN_PAY_DAY}" max="${MAX_PAY_DAY}" value="${payD()}"><p class="mut">من 1 إلى 15 يتسمّى الشهر باسمه، ومن 16 وطالع يتسمّى باسم الشهر اللي بعده. مثال: راتب ${payD()} ${AM[11]} يغطي ${covName(12)}.</p><label>ملاحظة ${covName(M)}</label><input id="s4" value="${esc(S.m[M].note||'')}"><div class="rw"><button class="bt" id="ss">حفظ</button></div></section>
<section class="card sg2" id="sg-look"${H('look')}><h2 class="sgh">${ic('sparkle')} المظهر والحركة</h2>${window.SKIN?SKIN.settingsHtml():''}${window.IDN?IDN.settingsHtml():''}<h3 style="margin-top:14px">${ic('refresh')} الحركة</h3><div class="swr"><span><b id="mol">الحركات</b><small class="mut">حركة الدفع والأرقام والإشعارات</small></span><button class="bloom" id="mo" type="button" role="switch" aria-checked="${D.mo!==0}" aria-labelledby="mol">${[0,1,2,3,4,5].map(i=>`<i style="--r:${i*60}deg;--i:${i}"></i>`).join('')}</button></div>${D.mo!==0&&matchMedia('(prefers-reduced-motion:reduce)').matches?'<p class="mut">الجوال مفعّل عليه خيار تقليل الحركة: الموج والورد واقفين، وحركات الضغط تشتغل إلا إذا أُوقف خيار «الحركات» أعلاه.</p>':''}${window.SPL&&SPL.settingsHtml?SPL.settingsHtml():''}${petSettingsHtml()}</section>
${window.GEN?'<section class="sg2" id="sg-voice"'+H('voice')+'>'+GEN.settingsHtml().replace('<h3>','<h2 class="sgh">').replace('</h3>','</h2>')+'</section>':''}
<section class="card sg2" id="sg-priv"${H('priv')}><h2 class="sgh">${ic('lock')} الخصوصية والقفل</h2><div class="swr"><span><b id="hdl">إخفاء الأرقام</b><small class="mut">تظهر نقاط بدل المبالغ</small></span><button class="ink" id="hd" type="button" role="switch" aria-checked="${!!D.hide}" aria-labelledby="hdl"><span class="ink-fill"></span><span class="ink-knob"></span></button></div><label>رمز قفل (4 أرقام)</label><input id="pn" type="password" inputmode="numeric" maxlength="4"><div class="rw"><button class="bt g" id="pset">تعيين الرمز</button>${D.pin?'<button class="bt g" id="prm">إلغاء القفل</button>':''}</div><p class="mut">القفل هنا حاجز بسيط داخل التطبيق وما يغني عن قفل الجوال نفسه. إخفاء الأرقام لا يشمل خانات الإدخال.</p></section>
${evH?`<section class="card sg2" id="sg-ev"${H('ev')}><h2 class="sgh">${ic('bell')} تنبيهات المناسبات</h2>${evH}</section>`:''}
${smH?`<section class="card sg2" id="sg-sms"${H('sms')}><h2 class="sgh">${ic('receipt')} رسائل البنك</h2>${smH}</section>`:''}
${aiH?`<section class="card sg2" id="sg-ai"${H('ai')}><h2 class="sgh">${ic('sparkle')} المساعد الذكي</h2>${strip(aiH)}</section>`:''}
${window.NAT&&NAT.ok&&window.mkWireSettings?`<section class="card sg2" id="sg-mk"${H('mk')}><h2 class="sgh">${ic('gold')} الذهب والفضة</h2></section>`:''}
${window.GAMES?`<section class="card sg2" id="sg-games"${H('games')}><h2 class="sgh">${ic('game')} ألعاب</h2>${GAMES.settingsHtml()}</section>`:''}
<section class="card sg2" id="sg-data"${H('data')}><h2 class="sgh">${ic('backup')} النسخ الاحتياطي والبيانات</h2><p class="mut">بياناتك محفوظة في قاعدة بيانات على هذا الجوال فقط، بدون حساب وبدون إنترنت. لو انحذف التطبيق أو ضاع الجوال ما تبقى إلا النسخة المحفوظة يدويًا.</p><div class="mut" id="cst">${CS||''}</div><div class="rw"><button class="bt g" id="ce">حفظ نسخة</button><button class="bt g" id="cim">استيراد نسخة</button></div><div id="cokw" class="rw"></div><div class="rw"><button class="bt g" id="rh">إرجاع بيانات الشييت (يستبدل كل شي)</button></div></section>
<section class="card sg2 sgdz" id="sg-danger"${H('danger')}><h2 class="sgh">${ic('warn')} مسح البيانات</h2><p class="mut">يحذف كل البيانات من هذا الجوال ويبدأ من جديد. الأفضل حفظ نسخة قبله.</p><div class="rw"><button class="bt d" id="rs">مسح كل البيانات والبدء من جديد</button></div></section>`;"""
A = "function sets(){const ny=Math.max(...Object.keys(D.yrs).map(Number))+1;$('app').innerHTML=`${window.GEN?GEN.settingsHtml():''}<div class=\"card\">"
B = "</div></div>`;\n $('ss').onclick="
assert s.count(A)==1, 'sets() start not found exactly once'
i = s.index(A)
j = s.index(B, i)
assert s.count(B)==1 or j-i < 9000, 'sets() end not where expected'
s = s[:i] + SETS_NEW + "\n $('ss').onclick=" + s[j+len(B):]

open(OUT, 'w', encoding='utf-8').write(s)
# the content security policy goes in last: it carries the hash of the page's one inline script, so nothing may change the page after this
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import csp
csp.seal(OUT, 'app')
print('index.html written:', os.path.getsize(OUT), 'bytes (content security policy sealed)')
