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
    '<title>خطة الصرف 2026</title>',
    '<link rel="stylesheet" href="fonts.css"><title>خطة الصرف</title>')
rep('<script>\nconst CATS=', '<script src="native.js"></script>\n<script src="events.js"></script>\n<script src="fixed.js"></script>\n<script src="sms.js"></script>\n<script src="tools.js"></script>\n<script>\nconst CATS=')

# ---- nav: Events tab ----
rep('<button data-v="o">الأهداف</button>', '<button data-v="o">الأهداف</button><button data-v="e">المناسبات</button>')
rep('<button data-v="m">الشهر</button>', '<button data-v="m">الشهر</button><button data-v="f">الثوابت</button>')
rep('<button data-v="g">الإعدادات</button>', '')
rep('<div style="display:flex;gap:8px;align-items:center"><button id="eye"', '<div style="display:flex;gap:8px;align-items:center;flex:none"><button id="gear" aria-label="الإعدادات" style="border:0;border-radius:99px;min-height:36px;min-width:36px;background:rgba(255,255,255,.22);font-size:16px">⚙️</button><button id="eye"')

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
rep('ادخار سابق قبل 2026 (يدخل في حساب الأهداف)', 'ادخار سابق قبل ما تبدين في التطبيق (يدخل في حساب الأهداف)')
rep('القفل في نسخة الويب حاجز بسيط وما يغني عن حماية جوالك؛ القفل بالبصمة الحقيقي في تطبيق الجوال. إخفاء الأرقام لا يشمل خانات الإدخال.',
    'القفل هنا حاجز بسيط داخل التطبيق وما يغني عن قفل الجوال نفسه. إخفاء الأرقام لا يشمل خانات الإدخال.')
rep('<h3 style="margin-top:14px">النسخ الاحتياطي والحفظ السحابي</h3><div class="mut" id="cst">${CS||(CL?\'متصل بالسحابة ✓\':\'السحابة غير متاحة، البيانات على هذا الجهاز فقط\')}</div>'
    '<div class="rw"><button class="bt g" id="cp">احفظي الحين</button><button class="bt g" id="cr">استرجعي</button><button class="bt g" id="ce">تصدير</button></div>'
    '<label>استيراد نسخة (الصقي النص)</label><textarea id="ci" rows="3" style="width:100%;padding:10px;border-radius:12px;border:1px solid var(--ln);background:var(--bg);color:var(--ink)"></textarea>'
    '<div class="rw"><button class="bt g" id="cim">استيراد</button></div><div class="rw"><button class="bt d" id="rs">إرجاع بيانات الشييت الأصلية</button></div>',
    '${evSettingsHtml()}${smsSettingsHtml()}<h3 style="margin-top:14px">النسخ الاحتياطي 💾</h3>'
    '<p class="mut">بياناتك محفوظة في قاعدة بيانات على هذا الجوال فقط، بدون حساب وبدون إنترنت. لو انحذف التطبيق أو ضاع الجوال ما فيه نسخة غير اللي تحفظينها بنفسك.</p>'
    '<div class="mut" id="cst">${CS||\'\'}</div><div class="rw"><button class="bt g" id="ce">احفظي نسخة</button><button class="bt g" id="cim">استوردي نسخة</button></div><div id="cokw" class="rw"></div>'
    '<div class="rw"><button class="bt g" id="rh">إرجاع بيانات الشييت (يستبدل كل شي)</button></div><div class="rw"><button class="bt d" id="rs">مسح كل البيانات والبدء من جديد</button></div>')
rep("$('mo').onclick=()=>{D.mo=D.mo===0?1:0;save();render()};", "$('mo').onclick=()=>{D.mo=D.mo===0?1:0;save();render()};evWireSettings();smsWireSettings();")
rx(r"\n \$\('cp'\)\.onclick=.*?go\('m',M\)\}\}(?=\nfunction sheet\()",
   "\n $('ce').onclick=async()=>{$('cst').textContent=await exportData()};\n"
   " $('cim').onclick=evImportPick;\n"
   " let c2=0;$('rh').onclick=function(){if(!c2){c2=1;this.textContent='اضغطي مرة ثانية للتأكيد (يستبدل كل بياناتك الحالية)';return}D=herState();fxBoot();M=curBlock().m;save();evSync();go('m',M)};\n let c=0;$('rs').onclick=function(){if(!c){c=1;this.textContent='اضغطي مرة ثانية للتأكيد (يمسح كل شي)';return}D=freshState();fxBoot();M=curBlock().m;save();evSync();go('m',M)}}")
rx(r"async function exportData\(\)\{.*?\}\n(?=const PRE=)",
   "async function exportData(){const j=JSON.stringify(D,null,1);return NAT.exportBackup('budget-backup-'+isoToday()+'.json',j)}\n")

# ---- first-run guidance ----
rep("h+=gl||'<div class=\"card mut\">لا توجد بنود، اضغطي + لإضافة أول بند.</div>';", "h+=gl||evEmptyHtml();")
rep(" else if(b.id=='fab'){V=='o'?gsheet():V=='p'?psheet():sheet()}});",
    " else if(b.dataset.go)go(b.dataset.go,M)\n else if(b.dataset.add)sheet()\n else if(b.id=='gear')go('g',M)\n else if(b.id=='fab'){V=='f'?fxItemSheet():V=='e'?evNewSheet():V=='o'?gsheet():V=='p'?psheet():sheet()}});")

# ---- Events tab wiring ----
rep("const TT={s:'التحليل',p:'الأقساط والديون',o:'الأهداف',g:'الإعدادات'},SB={s:'ملخص سنتك وتطور السنوات',p:'أقساطك وديونك',o:'أشياء تبين تشترينها',g:'الإعدادات'};",
    "const TT={s:'التحليل',p:'الأقساط والديون',o:'الأهداف',e:'المناسبات',f:'الثوابت',g:'الإعدادات'},SB={s:'ملخص سنتك وتطور السنوات',p:'أقساطك وديونك',o:'أشياء تبين تشترينها',e:'تنبيه قبل المناسبات المهمة',f:'الراتب والالتزامات اللي تتكرر كل شهر',g:'الإعدادات'};")
rep("$('fab').style.display=V=='m'||V=='o'||V=='p'?'block':'none';",
    "$('fab').style.display=V=='m'||V=='o'||V=='p'||V=='e'||V=='f'?'block':'none';$('fab').setAttribute('aria-label',V=='f'?'إضافة ثابت':V=='e'?'إضافة مناسبة':V=='o'?'إضافة هدف':V=='p'?'إضافة قسط':'إضافة بند');")
rep("({m:month,s:analysis,p:instPg,o:goalsPg,g:sets})[V]();", "$('app').classList.remove('noan');({m:month,s:analysis,p:instPg,o:goalsPg,e:evPage,f:fxPage,g:sets})[V]();")
rep("const ORD={m:0,p:1,o:2,s:3,y:3,g:4};", "const ORD={m:0,f:1,p:2,o:3,e:4,s:5,y:5,g:6};")
rep("else if(h&&'psgo'.includes(h))V=h;", "else if(h&&'psgoef'.includes(h))V=h;")
rep("ph();initCloud();showLock();", "ph();initCloud();showLock();evInit();fxInit();smsInit();")

# ---- years start by themselves; salary and item histories; Fixed page ----
rx(r"^function newYear\(y\)\{.*$",
   "function newYear(y){if(D.yrs[y])return;const ks=Object.keys(D.yrs).map(Number).filter(k=>k<y).sort((a,b)=>b-a),P=D.yrs[ks[0]]||S,b=(P.m[12]||{v:{}}).v,tl=D.fxt||{},its=P.items.filter(t=>!String(t.id).startsWith('ev_')&&t.rt==null),m={};for(let i=1;i<=12;i++)m[i]={v:Object.fromEntries(its.filter(t=>!tl[t.id]).map(t=>[t.id,[(b[t.id]||[0])[0],0]])),x:[],note:''};D.yrs[y]={y,s:P.s,car:P.car,goal:P.goal,items:its.map(t=>({...t})),m};fxApply()}", flags=re.M)
rep("{const cb=curBlock();if(cb.y>=Math.min(...Object.keys(D.yrs).map(Number))){newYear(cb.y);D.cur=cb.y;S=D.yrs[cb.y]}}", "fxBoot();")
rep("const cb=curBlock();if(cb.y>=Math.min(...Object.keys(D.yrs).map(Number))){newYear(cb.y);D.cur=cb.y;S=D.yrs[cb.y]}M=cb.m;", "const cb=fxBoot();M=cb.m;")
rep("via:e[2]||0,a:e[0],p:e[1],x:0}", "via:e[2]||0,a:e[0],p:e[1],x:0,fx:it.fx?1:0}")
rep("<b>${kid?'↳ ':''}${esc(o.n)}</b>", "<b>${kid?'↳ ':''}${o.fx?'📌 ':''}${esc(o.n)}</b>")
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
rep("<small>راتب ${payName(b)}</small></button>", "<small>راتب ${payName(b)}${fxLocked(D.cur,b)?' 🔒':''}</small></button>")
rep(" h+=gl||evEmptyHtml();\n $('app').innerHTML=h}", " h+=gl||evEmptyHtml();\n h=fxLockWrap(h);$('app').innerHTML=h}")
rep("$('app').classList.remove('noan');", "$('app').classList.remove('noan','lkm');")
rep("h=fxLockWrap(h);$('app').innerHTML=h}", "h=smsBanner(fxLockWrap(h));$('app').innerHTML=h}")
rep("S.items.filter(i=>i.id!=o.k&&!i.pa).map(", "S.items.filter(i=>i.id!=o.k&&!i.pa&&i.rt==null).map(")
rep("S.m[M].note=$('s4').value;save();go('m',M)}", "if(!fxLocked(fxSY(),M))S.m[M].note=$('s4').value;save();go('m',M)}")
rep("Array.from({length:12},(_,k)=>`<option value=\"${k+1}\" ${k+1==M?'selected':''}>${covName(k+1)}</option>`).join('')",
    "(()=>{const cb=curBlock(),dm=fxLocked(D.cur,M)&&cb.y==D.cur?cb.m:M;return Array.from({length:12},(_,k)=>k+1).map(b=>`<option value=\"${b}\" ${b==dm?'selected':''}>${covName(b)}${fxLocked(D.cur,b)?' 🔒 (فات)':''}</option>`).join('')})()")
rep("b.textContent=`الإجمالي ${fm(a*n)}", "b.textContent=(fxLocked(D.cur,m)?'🔒 تبدين من شهر فات: الأقساط اللي تقع في شهور فاتت تنضاف كمدفوعة وما تتعدل بعدين. ':'')+`الإجمالي ${fm(a*n)}")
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
.fxt{position:fixed;inset-inline:16px;bottom:152px;z-index:90;pointer-events:none;background:var(--ink);color:var(--bg);padding:12px 16px;border-radius:14px;font-size:14px;line-height:1.7;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.28)}
.lkm .nm{cursor:default}.lkm .ck{opacity:.6}
.fxt.tp{bottom:auto;top:16px}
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
.evd.sl{background:var(--ac)!important;color:#fff}.evd.sl i{color:#dbe6f7}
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
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .evd.sl{color:#0B1F3A}:root:not([data-theme="light"]) .evd.sl i{color:#33445f}}
:root[data-theme="dark"] .evd.sl{color:#0B1F3A}:root[data-theme="dark"] .evd.sl i{color:#33445f}
"""
rep("</style></head><body>", css + "</style></head><body>")

open(OUT, 'w', encoding='utf-8').write(s)
print('index.html written:', len(s), 'bytes')
