(function () {
  "use strict";
  const { tools, questions, matrix } = window.DALIL_DATA;
  const root = document.getElementById("app");
  const weights = { L1: 20, L2: 25, L3: 25, L4: 20, L5: 10 };
  const emptyAnswers = () => ({ L1: [], L2: [], L3: [], L4: [], L5: [] });
  let quizStep = 0;
  let answers = emptyAnswers();
  let compareIds = [];
  let currentPath = "";

  function esc(value) { return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"})[c]); }
  function toolLogo(tool, large=false) {
    const initials = tool.name.split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
    const officialUrl = tool.sourceUrl || tool.accessUrl || "";
    const logoUrl = `https://www.google.com/s2/favicons?sz=128&domain_url=${encodeURIComponent(officialUrl)}`;
    return `<span class="tool-logo ${large?"large":""}"><img src="${logoUrl}" alt="شعار ${esc(tool.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><span class="logo-fallback">${esc(initials)}</span></span>`;
  }
  function splitRoute() { const raw = location.hash.slice(1) || "/"; const [path, query=""] = raw.split("?"); return { path, params: new URLSearchParams(query) }; }
  function go(path) { location.hash = path; }
  function clearSavedAnswers() { try { localStorage.removeItem("dalil-ai-answers"); } catch {} }
  function startNewQuiz() { answers = emptyAnswers(); quizStep = 0; clearSavedAnswers(); }
  function labelMap() { return new Map(questions.flatMap(q => q.answers.map(a => [a.id, a.label]))); }
  function brand() { return `<a class="brand" href="#/" aria-label="دليل الذكاء الاصطناعي — الرئيسية"><img class="platform-logo" src="assets/logo.png" alt=""><span>دليل الذكاء الاصطناعي</span></a>`; }
  function header() { return `<header class="site-header">${brand()}<a class="button button-small" href="#/quiz">ابدأ الاختبار <span aria-hidden>←</span></a></header>`; }

  function rankTools(userAnswers) {
    const labels = labelMap();
    if (Object.values(userAnswers).flat().length < 5) return [];
    return tools.flatMap(tool => {
      const entry = matrix[tool.id]; if (!entry) return [];
      const output = userAnswers.L3[0], budget = userAnswers.L5[0];
      if (output && !entry.scores[output]) return [];
      if (budget === "L5_01" && !entry.scores[budget]) return [];
      if (budget && !["L5_01","L5_08"].includes(budget) && !entry.scores[budget] && !["enterprise","one_time"].includes(entry.pricingProfile)) return [];
      let rawScore = 0; const matched = [], weak = [], levelScores = {};
      for (const level of ["L1","L2","L3","L4","L5"]) {
        const ids = userAnswers[level] || [], scores = ids.map(id => entry.scores[id] || 0);
        const average = scores.length ? scores.reduce((a,b)=>a+b,0) / scores.length : 0;
        levelScores[level] = average / 3 * weights[level]; rawScore += levelScores[level];
        ids.forEach((id,i) => (scores[i] >= 2 ? matched : weak).push(labels.get(id) || id));
      }
      const reasons = matched.slice(0,4).map(x => `توافق قوي مع اختيارك: ${x}`);
      if (budget && (entry.scores[budget] || 0) >= 2) reasons.push("يتوافق مع شريحة الميزانية التي حددتها");
      if (!reasons.length) reasons.push("حقق أفضل توازن متاح بين اختياراتك الحالية");
      return [{ tool, rawScore, percentage: Math.max(0,Math.min(100,Math.round(rawScore))), matchedCriteria: matched, weakCriteria: weak, recommendationReasons: [...new Set(reasons)], levelScores }];
    }).sort((a,b) => b.rawScore-a.rawScore || b.levelScores.L3-a.levelScores.L3 || b.levelScores.L2-a.levelScores.L2 || (matrix[b.tool.id].scores.L4_02||0)-(matrix[a.tool.id].scores.L4_02||0) || b.tool.classificationConfidence-a.tool.classificationConfidence || a.tool.id.localeCompare(b.tool.id));
  }
  function matchLabel(n) { return n>=90?"توافق ممتاز":n>=80?"توافق قوي جدًا":n>=70?"توافق جيد":n>=60?"توافق مقبول":"مناسب لبعض احتياجاتك"; }
  function toolCard(tool, result, rank, allowCompare=false) {
    const reasons = result ? `<details class="why-box"><summary>لماذا رشحناها لك؟</summary><ul>${result.recommendationReasons.slice(0,5).map(r=>`<li>✓ ${esc(r)}</li>`).join("")}</ul></details>` : "";
    return `<article class="tool-card ${rank===1?"winner":""}">${rank===1?'<div class="winner-label">#1 أفضل اختيار</div>':""}<div class="tool-card-head">${toolLogo(tool)}<div class="tool-heading"><span class="eyebrow">${esc(tool.category)}</span><h3>${esc(tool.name)}</h3></div>${result?`<div class="match-badge"><strong>${result.percentage}%</strong><span>${matchLabel(result.percentage)}</span></div>`:""}</div><p>${esc(tool.description || "لا يتوفر وصف لهذه الأداة.")}</p><div class="tag-row"><span>${esc(tool.pricingModel)}</span>${tool.levelIds.L5.includes("L5_01")?"<span>تتوفر مجانًا</span>":""}</div>${reasons}<div class="card-actions"><a class="button button-ghost" href="#/tool/${encodeURIComponent(tool.slug)}">عرض التفاصيل</a><a class="text-link" href="${esc(tool.accessUrl)}" target="_blank" rel="noreferrer">زيارة الأداة ↗</a>${allowCompare?`<button class="compare-toggle ${compareIds.includes(tool.id)?"active":""}" data-compare="${tool.id}">${compareIds.includes(tool.id)?"تمت الإضافة":"+ للمقارنة"}</button>`:""}</div></article>`;
  }

  function renderHome() {
    root.innerHTML = `<main><div class="hero-wrap">${header()}<section class="hero"><div class="hero-copy"><div class="pill"><span class="pulse"></span> دليل عربي مبني على بيانات حقيقية</div><h1>أداة الذكاء الاصطناعي <em>المناسبة لك،</em> لا الأكثر ضجيجًا.</h1><p>أجب عن 5 أسئلة قصيرة، وسنحلّل ${tools.length} أداة لنرتّب الأنسب لعملك وميزانيتك — مع تفسير واضح لكل ترشيح.</p><div class="hero-actions"><a class="button button-large" href="#/quiz">ابدأ الاختبار الذكي <span>←</span></a><a class="text-link" href="#/tools">أو تصفّح الدليل</a></div></div><div class="hero-visual"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="score-card"><div class="score-top"><span>نتيجتك الأقوى</span><span class="live-dot">مباشر</span></div><div class="score-ring"><strong>94%</strong><span>توافق ممتاز</span></div><div class="mini-match"><b>✓</b><span>يناسب مجال عملك</span></div><div class="mini-match"><b>✓</b><span>ينتج المخرج المطلوب</span></div><div class="mini-match"><b>✓</b><span>ضمن ميزانيتك</span></div></div><div class="floating-chip chip-one">${tools.length} أداة</div><div class="floating-chip chip-two">42 معيار مطابقة</div></div></section></div></main>`;
  }

  function renderQuiz() {
    const q = questions[quizStep], selected = answers[q.id] || [];
    root.innerHTML = `<div class="minimal-header">${brand()}<span>اختبار اختيار الأداة</span></div><main class="quiz-shell"><div class="quiz-topline"><span>السؤال ${quizStep+1} من ${questions.length}</span><button class="text-button" id="resetQuiz">ابدأ من جديد</button></div><div class="progress"><span style="width:${(quizStep+1)/questions.length*100}%"></span></div><section class="quiz-panel"><div class="quiz-kicker">${q.id==="L4"?"اختر حتى 3 خيارات":"اختر الإجابة الأقرب لاحتياجك"}</div><h1>${esc(q.question)}</h1><div class="answer-grid">${q.answers.map(a=>`<button class="answer-card ${selected.includes(a.id)?"active":""}" data-answer="${a.id}" aria-pressed="${selected.includes(a.id)}"><span class="answer-check">${selected.includes(a.id)?"✓":a.order}</span><span><strong>${esc(a.label)}</strong><small>${esc(a.definition)}</small></span></button>`).join("")}</div><div class="quiz-actions"><button class="button button-ghost" id="prevQuiz" ${quizStep===0?"disabled":""}>السابق</button><button class="button" id="nextQuiz" ${selected.length?"":"disabled"}>${quizStep===questions.length-1?"اعرض نتائجي":"التالي"} <span>←</span></button></div></section></main>`;
    root.querySelectorAll("[data-answer]").forEach(btn => btn.onclick = () => { const id=btn.dataset.answer, multi=q.selectionType==="multi_select"||q.maxSelections>1; const current=answers[q.id]||[]; answers[q.id]=multi?(current.includes(id)?current.filter(x=>x!==id):(current.length<q.maxSelections?[...current,id]:current)):[id]; renderQuiz(); });
    root.querySelector("#prevQuiz").onclick=()=>{ quizStep=Math.max(0,quizStep-1); renderQuiz(); };
    root.querySelector("#nextQuiz").onclick=()=>{ if(quizStep<questions.length-1){quizStep++;renderQuiz();}else{const encoded=btoa(unescape(encodeURIComponent(JSON.stringify(answers))));go(`/results?a=${encodeURIComponent(encoded)}`);} };
    root.querySelector("#resetQuiz").onclick=()=>{startNewQuiz();renderQuiz();};
  }

  function decodeAnswers(value) { try { return {...emptyAnswers(),...JSON.parse(decodeURIComponent(escape(atob(value||""))))}; } catch { return emptyAnswers(); } }
  function renderResults(params) {
    answers = decodeAnswers(params.get("a")); const results=rankTools(answers); compareIds=[];
    root.innerHTML=`<main><div class="inner-hero">${header()}<div class="result-heading"><span class="eyebrow">نتيجة مبنية على إجاباتك</span><h1>${results.length?"وجدنا الأدوات الأنسب لك":"نحتاج إجاباتك أولًا"}</h1><p>${results.length?"رتّبنا الأدوات التي اجتازت شروطك، وحسبنا نسبة التوافق وسبب الترشيح لكل واحدة.":"ابدأ الاختبار القصير لنحسب النتائج من مصفوفة البيانات الفعلية."}</p>${results.length?"":'<a class="button" href="#/quiz">ابدأ الاختبار</a>'}</div></div>${results.length?`<section class="section results-section"><div class="result-toolbar"><span>${results.length} أداة اجتازت الشروط الحاسمة</span><button class="button button-ghost button-small" id="copyResults">نسخ رابط النتائج</button></div><div class="results-stack" id="resultsStack">${results.slice(0,5).map((r,i)=>toolCard(r.tool,r,i+1,true)).join("")}</div>${results.length>5?'<button class="button load-more" id="moreResults">عرض المزيد من الترشيحات</button>':""}<div id="compareDock"></div></section>`:""}</main>`;
    const bind=()=>{root.querySelectorAll("[data-compare]").forEach(b=>b.onclick=()=>{const id=b.dataset.compare;compareIds=compareIds.includes(id)?compareIds.filter(x=>x!==id):(compareIds.length<3?[...compareIds,id]:compareIds); b.classList.toggle("active",compareIds.includes(id));b.textContent=compareIds.includes(id)?"تمت الإضافة":"+ للمقارنة";renderDock();});};
    const renderDock=()=>{const dock=root.querySelector("#compareDock");if(dock)dock.innerHTML=compareIds.length>=2?`<div class="compare-dock"><span>اخترت ${compareIds.length} أدوات</span><a class="button" href="#/compare?ids=${compareIds.join(",")}">قارن الأدوات</a></div>`:"";}; bind();
    const more=root.querySelector("#moreResults");if(more)more.onclick=()=>{root.querySelector("#resultsStack").innerHTML=results.slice(0,15).map((r,i)=>toolCard(r.tool,r,i+1,true)).join("");more.remove();bind();};
    const copy=root.querySelector("#copyResults");if(copy)copy.onclick=async()=>{await navigator.clipboard.writeText(location.href);copy.textContent="تم نسخ الرابط";};
  }

  function renderTools(params) {
    const categories=[...new Set(tools.map(t=>t.category))].sort(), initial=params.get("category")||"الكل";
    root.innerHTML=`<main><div class="directory-hero">${header()}<div><span class="eyebrow">قاعدة بيانات عربية منظّمة</span><h1>دليل أدوات الذكاء الاصطناعي</h1><p>ابحث بين ${tools.length} أداة مصنّفة حسب المجال والاستخدام والمخرجات والميزانية.</p></div></div><section class="section directory-section"><div class="directory-controls"><label class="search-box"><span>⌕</span><input id="search" placeholder="ابحث باسم الأداة أو الاستخدام..."></label><select id="category"><option>الكل</option>${categories.map(c=>`<option ${c===initial?"selected":""}>${esc(c)}</option>`).join("")}</select><select id="pricing"><option>الكل</option><option>مجاني</option><option>مدفوع</option></select><select id="output"><option value="الكل">كل المخرجات</option><option value="L3_01">نصوص</option><option value="L3_02">صور</option><option value="L3_03">فيديو</option><option value="L3_04">صوت وموسيقى</option><option value="L3_05">برمجة وكود</option></select><select id="feature"><option value="الكل">كل الميزات</option><option value="L4_01">سهولة الاستخدام</option><option value="L4_02">جودة النتائج</option><option value="L4_05">دعم العربية</option><option value="L4_07">API</option><option value="L4_08">الأتمتة</option></select></div><div class="directory-count" id="count"></div><div class="tool-grid" id="grid"></div></section></main>`;
    const update=()=>{const query=root.querySelector("#search").value.toLowerCase(),category=root.querySelector("#category").value,pricing=root.querySelector("#pricing").value,output=root.querySelector("#output").value,feature=root.querySelector("#feature").value;const filtered=tools.filter(t=>`${t.name} ${t.description} ${t.category}`.toLowerCase().includes(query)&&(category==="الكل"||t.category===category)&&(pricing==="الكل"||(pricing==="مجاني"&&t.levelIds.L5.includes("L5_01"))||(pricing==="مدفوع"&&!t.levelIds.L5.includes("L5_01")))&&(output==="الكل"||t.levelIds.L3.includes(output))&&(feature==="الكل"||t.levelIds.L4.includes(feature)));root.querySelector("#count").innerHTML=`عرض <strong>${filtered.length}</strong> أداة`;root.querySelector("#grid").innerHTML=filtered.length?filtered.map(t=>toolCard(t)).join(""):'<div class="empty-state"><h2>لا توجد نتائج مطابقة</h2><p>جرّب كلمة بحث أو تصنيفًا مختلفًا.</p></div>';};
    root.querySelectorAll("input,select").forEach(el=>el.addEventListener(el.tagName==="INPUT"?"input":"change",update));update();
  }

  function renderTool(slug) {
    const tool=tools.find(t=>t.slug===decodeURIComponent(slug)); if(!tool){renderNotFound();return;} const labels=labelMap();const similar=tools.filter(t=>t.category===tool.category&&t.id!==tool.id).slice(0,3);
    root.innerHTML=`<main><div class="detail-hero">${header()}<div class="detail-title">${toolLogo(tool,true)}<div><span class="eyebrow">${esc(tool.category)}</span><h1>${esc(tool.name)}</h1><p>${esc(tool.description)}</p></div><a class="button" href="${esc(tool.accessUrl)}" target="_blank" rel="noreferrer">زيارة الموقع الرسمي ↗</a></div></div><section class="section detail-layout"><div class="detail-main"><article><h2>متى تكون مناسبة؟</h2><p>${esc(tool.bestFor||"لا تتوفر معلومات إضافية.")}</p></article><article><h2>متى لا تكون الخيار الأنسب؟</h2><p>${esc(tool.notIdealFor||"لا تتوفر معلومات إضافية.")}</p></article><article><h2>الاستخدامات والمخرجات</h2><div class="tag-row large-tags">${[...tool.levelIds.L1,...tool.levelIds.L2,...tool.levelIds.L3].map(id=>`<span>${esc(labels.get(id)||id)}</span>`).join("")}</div></article><article><h2>نقاط الاختيار</h2><div class="tag-row large-tags">${tool.levelIds.L4.map(id=>`<span>${esc(labels.get(id)||id)}</span>`).join("")}</div></article></div><aside class="detail-aside"><h3>معلومات الأداة</h3><dl><div><dt>نموذج التسعير</dt><dd>${esc(tool.pricingModel)}</dd></div><div><dt>الخطة المجانية</dt><dd>${tool.levelIds.L5.includes("L5_01")?"متاحة وفق التصنيف":"غير مؤكدة"}</dd></div><div><dt>ثقة التسعير</dt><dd>${Math.round(tool.pricingConfidence*100)}%</dd></div><div><dt>آخر تصنيف</dt><dd>${esc(tool.classifiedAt)}</dd></div></dl><p class="notice">${esc(tool.pricingVerification||"تحقق من السعر الحالي في الموقع الرسمي")}</p></aside></section><section class="section similar"><h2>أدوات مشابهة</h2><div class="similar-grid">${similar.map(t=>`<a href="#/tool/${encodeURIComponent(t.slug)}"><strong>${esc(t.name)}</strong><span>${esc(t.description)}</span></a>`).join("")}</div></section></main>`;
  }

  function renderCompare(params) {
    const selected=(params.get("ids")||"").split(",").map(id=>tools.find(t=>t.id===id)).filter(Boolean).slice(0,3),labels=labelMap();if(selected.length<2){root.innerHTML=`<main><div class="inner-hero">${header()}<div class="result-heading"><h1>اختر أداتين للمقارنة</h1><a class="button" href="#/tools">تصفح الأدوات</a></div></div></main>`;return;}
    const rows=[{label:"الفئة",get:t=>t.category},{label:"الاستخدامات",get:t=>t.levelIds.L1.map(id=>labels.get(id)).join("، ")},{label:"المخرجات",get:t=>t.levelIds.L3.map(id=>labels.get(id)).join("، ")},{label:"الأولويات",get:t=>t.levelIds.L4.map(id=>labels.get(id)).join("، ")},{label:"السعر",get:t=>t.pricingModel},{label:"خطة مجانية",get:t=>t.levelIds.L5.includes("L5_01")?"نعم، وفق التصنيف":"غير مؤكدة"},{label:"نقاط القوة",get:t=>t.bestFor}];
    root.innerHTML=`<main><div class="directory-hero">${header()}<div><span class="eyebrow">مقارنة جنبًا إلى جنب</span><h1>قارن الأدوات</h1><p>راجع الفروق الأساسية قبل اتخاذ قرارك.</p></div></div><section class="section compare-section"><div class="compare-table" style="--cols:${selected.length}"><div class="compare-cell compare-label">المعيار</div>${selected.map(t=>`<div class="compare-cell compare-tool">${toolLogo(t)}<strong>${esc(t.name)}</strong><a href="${esc(t.accessUrl)}" target="_blank">زيارة ↗</a></div>`).join("")}${rows.map(row=>`<div class="compare-cell compare-label">${row.label}</div>${selected.map(t=>`<div class="compare-cell">${esc(row.get(t))}</div>`).join("")}`).join("")}</div></section></main>`;
  }
  function renderNotFound(){root.innerHTML=`<main><div class="inner-hero">${header()}<div class="result-heading"><h1>الصفحة غير موجودة</h1><a class="button" href="#/">العودة للرئيسية</a></div></div></main>`;}
  function render(){window.scrollTo(0,0);const {path,params}=splitRoute();const enteringQuiz=path==="/quiz"&&currentPath!=="/quiz";currentPath=path;if(path==="/")renderHome();else if(path==="/quiz"){if(enteringQuiz)startNewQuiz();renderQuiz();}else if(path==="/results")renderResults(params);else if(path==="/tools")renderTools(params);else if(path.startsWith("/tool/"))renderTool(path.slice(6));else if(path==="/compare")renderCompare(params);else renderNotFound();}
  window.addEventListener("hashchange",render);render();
})();
