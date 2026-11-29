// =====================================================================
// 오답노트 (wrongnote.js) — 관리 페이지에 붙이는 별도 파일. admin.js 는 고치지 않음.
// - index.html 에서 admin.js · crop.js 다음 줄에 <script src="wrongnote.js"></script>
// - ① 머리글 [📝 오답노트]: 시험 → 학생(담임 반) → 틀린 문항(그림 + 내 답 · 정답 · 배점 · 정답률 · ①~⑤ · 출제 영역) → A4 인쇄
// - ② 정오표 상세 분석: 문항 그림이 저장된 번호에 🖼 → 누르면 그림 보기
// - 새 SQL 없음: 이미 있는 함수(mock_answer_list · key · mine · dist · vals)와
//   표 mock_question_crop · mock_question_info · mock_scores · student, 저장소 exam-images 를 읽기만 함
// =====================================================================
(function () {
    const BUCKET = 'exam-images', TABLE = 'mock_question_crop';
    const MARK = ['', '①', '②', '③', '④', '⑤'];
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const $ = (id) => document.getElementById(id);
    const sk = (s) => window.__subjKey(s);
    const myName = () => { try { return typeof loggedInManager !== 'undefined' && loggedInManager ? loggedInManager : localStorage.getItem('managerName'); } catch (e) { return null; } };

    // ── 문항 그림 (자르기 표 + 비공개 저장소) ──
    const cropCache = {};
    function getCrops(exam) {
        if (!cropCache[exam]) {
            cropCache[exam] = _supabase.from(TABLE).select('subject,question_num,image_path,img_w,img_h').eq('exam_label', exam)
                .then(r => { if (r.error) { delete cropCache[exam]; return []; } return r.data || []; })
                .catch(() => { delete cropCache[exam]; return []; });
        }
        return cropCache[exam];
    }
    // 답안 과목 + 번호 → 자르기에서 쓴 과목 이름 (국어 1~34 = 국어, 35~ = 언어와매체 · 화법과작문 / 수학 1~22 = 수학, 23~ = 미적분 등)
    function cropSubj(sub, q) {
        const s = String(sub || '').replace(/\s/g, '');
        if (s === '국어공통' || (s.startsWith('국어') && q <= 34)) return '국어';
        if (s === '수학공통' || (s.startsWith('수학') && q <= 22)) return '수학';
        return window.__ansSubjKey(s);
    }
    const findCrop = (rows, sub, q) => { const cs = cropSubj(sub, q); return rows.find(r => Number(r.question_num) === q && sk(r.subject) === cs && r.image_path); };
    const urlCache = {};
    async function signUrls(paths) {
        const now = Date.now();
        const need = [...new Set(paths)].filter(p => p && !(urlCache[p] && urlCache[p].t > now - 45 * 60e3));
        for (let i = 0; i < need.length; i += 100) {
            try {
                const { data } = await _supabase.storage.from(BUCKET).createSignedUrls(need.slice(i, i + 100), 3600);
                (data || []).forEach(d => { if (d.signedUrl) urlCache[d.path] = { url: d.signedUrl, t: now }; });
            } catch (e) { console.warn('문항 그림 주소 실패(무시):', e); }
        }
        const out = {}; paths.forEach(p => { out[p] = urlCache[p] && urlCache[p].url; }); return out;
    }

    // ── 스타일 · 화면 ──
    const css = `
.wn-pic{border:1px solid #2b5cd6;background:#eef3ff;color:#2b5cd6;border-radius:6px;padding:1px 5px;font-weight:bold;font-size:12px;cursor:pointer;white-space:nowrap}
#wn-pop{position:fixed;inset:0;z-index:10001;background:rgba(20,25,30,.6);display:none;align-items:center;justify-content:center;padding:20px}
#wn-pop.on{display:flex}
#wn-pop .box{background:#fff;border-radius:12px;padding:14px;max-width:min(920px,96vw);max-height:92vh;overflow:auto;box-shadow:0 10px 40px rgba(0,0,0,.3)}
#wn-pop .box img{max-width:100%;display:block;margin-top:8px;border:1px solid #e3e7ec}
#wn-modal{position:fixed;inset:0;z-index:9998;background:#eef1f5;display:none;flex-direction:column;font-family:Pretendard,system-ui,sans-serif;color:#1b2430}
#wn-modal.on{display:flex}
.wn-top{display:flex;align-items:center;gap:10px;padding:10px 16px;background:#1e272e;color:#fff}
.wn-top b{font-size:17px}.wn-top .x{margin-left:auto;background:none;border:none;color:#fff;font-size:26px;cursor:pointer;min-width:44px;min-height:40px}
.wn-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 16px;background:#fff;border-bottom:1px solid #d8dee6;font-size:14px}
.wn-bar select,.wn-bar input[type=search]{font:15px inherit;padding:7px 9px;border:1px solid #cfd6df;border-radius:8px;min-height:38px;background:#fff;color:#1b2430}
.wn-bar label{white-space:nowrap}
.wn-btn{border:1px solid #cfd6df;background:#fff;color:#1b2430;border-radius:8px;padding:8px 12px;font:600 14px inherit;cursor:pointer;min-height:38px}
.wn-btn.pri{background:#2b5cd6;border-color:#2b5cd6;color:#fff}.wn-btn:disabled{opacity:.45}
.wn-main{flex:1;display:grid;grid-template-columns:250px minmax(0,1fr);gap:12px;padding:12px 16px;min-height:0}
.wn-list{overflow:auto;background:#fff;border:1px solid #d8dee6;border-radius:10px;padding:6px}
.wn-st{display:flex;align-items:center;gap:8px;padding:7px 6px;border-radius:8px;cursor:pointer;font-size:14px;border:2px solid transparent}
.wn-st:hover{background:#f3f6fa}.wn-st.on{border-color:#2b5cd6}
.wn-st small{color:#7f8c8d;margin-left:auto;font-size:12px}
.wn-view{overflow:auto;padding-bottom:30px}
#wn-msg{padding:4px 16px 8px;font-size:13px;color:#5d6b7a;min-height:20px}
.wn-sheet{background:#fff;color:#1b2430;width:min(794px,100%);margin:0 auto 18px;padding:30px 34px;border-radius:4px;box-shadow:0 4px 20px rgba(0,0,0,.12)}
.wn-head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:3px solid #1b2430;padding-bottom:8px}
.wn-head h2{margin:0;font-size:24px;line-height:1.15}
.wn-head .meta{font-size:13px;color:#5d6b7a;text-align:right}
.wn-sum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0 4px}
.wn-sum div{border:1px solid #d8dee6;border-radius:8px;padding:7px 10px;font-size:12px;color:#5d6b7a}
.wn-sum b{display:block;font-size:20px;color:#1b2430;line-height:1.25}
.wn-sum .bad b{color:#d63a2b}
.wn-sec{margin:16px 0 4px;font-size:16px;font-weight:800;border-left:5px solid #2b5cd6;padding-left:8px;break-after:avoid;page-break-after:avoid}
.wn-sec small{font-weight:500;color:#7f8c8d;font-size:12px;margin-left:6px}
.wn-q{border:1px solid #cfd6df;border-radius:10px;padding:10px 12px;margin-top:8px;break-inside:avoid;page-break-inside:avoid}
.wn-qt{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline;margin-bottom:6px;font-size:13px}
.wn-qt .no{font-size:19px;font-weight:900}
.wn-tag{background:#eef3ff;color:#2b4aa0;border-radius:6px;padding:1px 7px;font-size:12px;font-weight:600}
.wn-qb{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:12px}
.wn-qb.noimg{grid-template-columns:minmax(0,.7fr) minmax(0,1.3fr);align-items:center}
.wn-qb.noimg .wn-ans b{font-size:18px}
.wn-qb img{width:100%;border:1px solid #e3e7ec;border-radius:4px}
.wn-ans{display:flex;gap:6px;margin-bottom:6px}
.wn-ans div{flex:1;border:1px solid #e3e7ec;border-radius:8px;padding:4px;text-align:center;font-size:11px;color:#5d6b7a}
.wn-ans b{display:block;font-size:22px;font-weight:500;line-height:1.2}
.wn-ans .m b{color:#d63a2b}.wn-ans .k b{color:#14965a}
.wn-rate{font-size:12px;color:#5d6b7a;margin:4px 0}
.wn-dist{display:grid;gap:2px;font-size:12px}
.wn-dr{display:grid;grid-template-columns:20px minmax(0,1fr) 40px;gap:6px;align-items:center}
.wn-dr i{display:block;height:11px;border-radius:3px;background:#c5ccd6;min-width:1px}
.wn-dr.k i{background:#14965a}.wn-dr.k{color:#14965a;font-weight:700}.wn-dr.m{color:#d63a2b;font-weight:700}.wn-dr.m i{background:#d63a2b}
.wn-dr span:last-child{text-align:right}
.wn-hd{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;font-size:12px;text-align:center}
.wn-hd div{border:1px solid #e3e7ec;border-radius:6px;padding:3px 2px}
.wn-hd div i{display:block;height:5px;border-radius:3px;background:#c5ccd6;margin-top:2px}
.wn-hd .k{border-color:#14965a;color:#14965a;font-weight:700}.wn-hd .k i{background:#14965a}
.wn-hd .m{border-color:#d63a2b;color:#d63a2b;font-weight:700}.wn-hd .m i{background:#d63a2b}
.wn-sheet,.wn-sheet *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.wn-memo{margin-top:6px;height:40px;background:repeating-linear-gradient(#fff 0 26px,#d8dee6 26px 27px)}
.wn-foot{margin-top:12px;font-size:10px;color:#8a96a3;text-align:center}
@media screen and (max-width:820px){.wn-main{grid-template-columns:minmax(0,1fr)}.wn-list{max-height:30vh}.wn-qb{grid-template-columns:minmax(0,1fr)}}
@media print{
  body.wn-printing > *:not(#wn-modal){display:none!important}
  body.wn-printing #wn-modal{position:static;display:block;background:#fff}
  body.wn-printing .wn-top,body.wn-printing .wn-bar,body.wn-printing .wn-list,body.wn-printing #wn-msg{display:none!important}
  body.wn-printing .wn-main{display:block;padding:0}
  body.wn-printing .wn-view{overflow:visible}
  body.wn-printing .wn-sheet{box-shadow:none;width:auto;margin:0;padding:0;border-radius:0;break-after:page;page-break-after:always}
  body.wn-printing .wn-sheet:last-child{break-after:auto;page-break-after:auto}
  @page{size:A4;margin:10mm}
}`;
    const html = `
<div id="wn-pop" onclick="if(event.target===this)this.classList.remove('on')"><div class="box"><div style="display:flex;align-items:center;gap:8px"><b id="wn-pop-t"></b><button class="wn-btn" style="margin-left:auto" onclick="document.getElementById('wn-pop').classList.remove('on')">닫기</button></div><div id="wn-pop-b"></div></div></div>
<div id="wn-modal" role="dialog" aria-label="오답노트">
  <div class="wn-top"><b>📝 오답노트</b><span style="font-size:12px;opacity:.75">학생 이름 · 성적 · 시험지가 들어가요. 인쇄물은 배부 후 남은 것 파쇄</span><button class="x" onclick="__wnClose()" title="닫기">×</button></div>
  <div class="wn-bar">
    시험 <select id="wn-exam" onchange="__wnExam()"></select>
    담임 <select id="wn-teacher" onchange="__wnList()"></select>
    <input type="search" id="wn-q" placeholder="이름 찾기" oninput="__wnList()" style="width:120px">
    <span style="width:1px;height:28px;background:#d8dee6"></span>
    분포 <select id="wn-dist" onchange="__wnRender()" title="①~⑤ 비율을 누구 기준으로 셀지"><option value="all">전체 응시자</option><option value="mine">이 담임 반</option></select>
    과목 <select id="wn-subj" onchange="__wnRender()"><option value="">전체</option><option>국어</option><option>수학</option><option>영어</option><option>한국사</option><option>탐구</option></select>
    <label><input type="checkbox" id="wn-memo" checked onchange="__wnRender()"> 다시 풀기 칸</label>
    <label><input type="checkbox" id="wn-noimg" onchange="__wnRender()"> 그림 있는 문항만</label>
    <span style="width:1px;height:28px;background:#d8dee6"></span>
    <button class="wn-btn" onclick="__wnPrint(false)">🖨 이 학생 인쇄</button>
    <button class="wn-btn pri" onclick="__wnPrint(true)">🖨 체크한 학생 한꺼번에</button>
  </div>
  <div class="wn-main">
    <div class="wn-list" id="wn-list"></div>
    <div class="wn-view" id="wn-view"><div style="padding:60px 20px;text-align:center;color:#5d6b7a">왼쪽에서 학생을 고르면 오답노트가 나와요.</div></div>
  </div>
  <div id="wn-msg"></div>
</div>`;

    function mount() {
        if ($('wn-modal')) return;
        const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
        document.body.insertAdjacentHTML('beforeend', html);
        const top = document.querySelector('#admin-content .header-top');
        if (top && !$('wn-open')) {
            const b = document.createElement('button');
            b.id = 'wn-open'; b.textContent = '📝 오답노트'; b.onclick = () => window.__wnOpen();
            b.style.cssText = 'margin-left:auto;margin-right:8px;background:#fff;color:#14965a;border:1px solid #14965a;padding:7px 12px;border-radius:8px;font-weight:bold;cursor:pointer';
            const crop = $('qc-open');
            if (crop) { crop.style.marginLeft = '0'; top.insertBefore(b, crop); } else top.insertBefore(b, top.querySelector('.btn-logout'));
        }
        document.addEventListener('keydown', e => { if (e.key === 'Escape') $('wn-pop').classList.remove('on'); });
        window.addEventListener('afterprint', () => document.body.classList.remove('wn-printing'));
    }
    const msg = (t) => { const m = $('wn-msg'); if (m) m.textContent = t || ''; };

    // ── ② 정오표: 그림 있는 문항 번호에 🖼 ──
    function hookErrata() {
        const orig = window.__fillAnsCells;
        if (typeof orig !== 'function' || orig.__wn) return;
        const wrapped = function (container, info) {
            const p = orig.apply(this, arguments);
            markPics(container, info && info.exam).catch(e => console.warn('문항 그림 표시 실패(무시):', e));
            return p;
        };
        wrapped.__wn = true;
        window.__fillAnsCells = wrapped;
    }
    async function markPics(container, exam) {
        if (!exam) return;
        const rows = await getCrops(exam);
        if (!rows.length || !container.isConnected) return;
        container.querySelectorAll('td.ans-my').forEach(td => {
            const tr = td.parentElement, cell = tr && tr.cells[1];
            const q = Number(td.dataset.q), sec = td.dataset.sec;
            const c = findCrop(rows, sec, q);
            if (!cell || !c || cell.querySelector('.wn-pic')) return;
            cell.innerHTML = `<button class="wn-pic" title="${q}번 문항 그림 보기">${q} 🖼</button>`;
            cell.querySelector('button').onclick = (e) => { e.stopPropagation(); showPic(c.image_path, `${exam} · ${cropSubj(sec, q)} ${q}번`); };
        });
    }
    async function showPic(path, title) {
        mount();
        $('wn-pop-t').textContent = title;
        $('wn-pop-b').innerHTML = '<div style="padding:30px;color:#7f8c8d">불러오는 중…</div>';
        $('wn-pop').classList.add('on');
        const u = (await signUrls([path]))[path];
        $('wn-pop-b').innerHTML = u ? `<img src="${esc(u)}" alt="${esc(title)}">` : '<div style="padding:30px;color:#e74c3c">그림을 불러오지 못했어요 (새로고침 후 다시)</div>';
    }
    window.__wnShowPic = showPic;

    // ── ① 오답노트 ──
    const W = { exam: '', roster: [], cur: null, notes: {}, seq: 0 };

    window.__wnOpen = async function () {
        mount(); hookErrata();
        $('wn-modal').classList.add('on');
        msg('시험 목록 불러오는 중…');
        try {
            const list = await window.__loadAnsList();
            const exams = Object.keys(list.exams || {});
            if (!exams.length) { $('wn-exam').innerHTML = '<option value="">답안 자료가 있는 시험이 없어요</option>'; msg('답안 · 정답이 올라온 시험만 오답노트를 만들 수 있어요.'); return; }
            const prev = W.exam || $('wn-exam').value;
            $('wn-exam').innerHTML = exams.map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('');
            $('wn-exam').value = exams.includes(prev) ? prev : exams[exams.length - 1];
            await window.__wnExam();
        } catch (e) { msg('시험 목록을 불러오지 못했어요: ' + (e.message || e)); }
    };
    window.__wnClose = () => $('wn-modal').classList.remove('on');

    // 이 시험을 본 학생 중 명렬에 보이는 학생(= 담임 반, super · admin_4F 는 전체)
    window.__wnExam = async function () {
        const exam = $('wn-exam').value; W.exam = exam; W.notes = {}; W.cur = null;
        if (!exam) return;
        msg('학생 목록 불러오는 중…');
        try {
            const [sc, names] = await Promise.all([
                window.__fetchAllPages(opts => _supabase.from('mock_scores').select('student_id,class_group,kor_choice,math_choice,tam1_name,tam2_name', opts).eq('exam_label', exam).order('student_id', { ascending: true }), 'mock_scores(오답노트)'),
                window.__loadStudentNames(),
            ]);
            if (sc.error) throw sc.error;
            const seen = new Set();
            W.roster = (sc.data || []).map(r => ({ ...r, sid: String(r.student_id || '').trim() }))
                .filter(r => r.sid && names[r.sid] && !seen.has(r.sid) && seen.add(r.sid))
                .map(r => ({ ...r, name: names[r.sid].name, teacher: names[r.sid].teacher_name || '', seat: names[r.sid].seat_no || '', cls: names[r.sid].class_name || r.class_group || '' }))
                .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
            const teachers = [...new Set(W.roster.map(r => r.teacher).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
            const me = myName(), prevT = $('wn-teacher').value;
            $('wn-teacher').innerHTML = (teachers.length > 1 ? '<option value="">전체</option>' : '') + teachers.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
            $('wn-teacher').value = teachers.includes(prevT) ? prevT : teachers.includes(me) ? me : (teachers.length > 1 ? '' : teachers[0] || '');
            window.__wnList();
            msg(`${exam}: 학생 ${W.roster.length}명 (명렬에서 볼 수 있는 학생만)`);
        } catch (e) { msg('학생 목록을 불러오지 못했어요: ' + (e.message || e)); }
    };

    const shown = () => {
        const t = $('wn-teacher').value, q = $('wn-q').value.trim();
        return W.roster.filter(r => (!t || r.teacher === t) && (!q || String(r.name).includes(q)));
    };
    window.__wnList = function () {
        const list = shown();
        $('wn-list').innerHTML = `<div style="display:flex;gap:6px;align-items:center;padding:4px 6px 8px;font-size:13px"><label><input type="checkbox" id="wn-all" onchange="document.querySelectorAll('.wn-chk').forEach(c=>c.checked=this.checked)"> 모두</label><span style="margin-left:auto;color:#7f8c8d">${list.length}명</span></div>` +
            (list.length ? list.map(r => `<div class="wn-st ${W.cur === r.sid ? 'on' : ''}" onclick="__wnPick('${esc(r.sid)}')"><input type="checkbox" class="wn-chk" value="${esc(r.sid)}" onclick="event.stopPropagation()"><span>${esc(r.name)}</span><small>${esc(r.cls)}</small></div>`).join('')
                : '<div style="padding:20px;color:#7f8c8d;font-size:13px;text-align:center">학생이 없어요</div>');
    };
    window.__wnPick = async function (sid) {
        W.cur = sid; window.__wnList();
        await window.__wnRender();
    };

    // 분포 (전체 = 정오표와 같은 캐시, 이 담임 반 = p_teacher)
    const distT = {};
    function getDist(exam, sub, teacher) {
        if (!teacher) return window.__ansGetDist(exam, sub).catch(() => null);
        const ck = exam + '|' + sub + '|' + teacher;
        if (!distT[ck]) distT[ck] = _supabase.rpc('mock_answer_dist', { p_exam: exam, p_subject: sub, p_teacher: teacher })
            .then(r => { if (r.error) throw r.error; return r.data || []; }).catch(e => { delete distT[ck]; console.warn(e); return null; });
        return distT[ck];
    }
    const secOf = (S, q) => {
        const s = String(S).replace(/\s/g, '');
        if (s.startsWith('국어') && q <= 34) return '국어공통';
        if (s.startsWith('수학') && q <= 22) return '수학공통';
        return window.__ansSubjKey(s);
    };
    const SEC_ORDER = (sec) => sec === '국어공통' ? 0 : ['화법과작문', '언어와매체'].includes(sec) ? 1 : sec === '수학공통' ? 2 : ['미적분', '확률과통계', '기하'].includes(sec) ? 3 : sec === '영어' ? 4 : sec === '한국사' ? 5 : 6;
    const SEC_NAME = (sec) => sec === '국어공통' ? '국어 공통' : sec === '수학공통' ? '수학 공통' : sec;

    // 한 학생의 틀린 문항 모으기
    async function buildNote(exam, st, teacherForDist) {
        const list = await window.__loadAnsList();
        const subjects = Object.keys(list.exams[exam] || {});
        const keyId = window.__ansMatchKey(exam, Object.keys(list.keys || {}));
        const [keyRows, mineRows, crops, qi] = await Promise.all([
            window.__ansGetKey(keyId), window.__ansGetMine(exam, st.sid), getCrops(exam),
            window.__getQInfo ? window.__getQInfo(exam).catch(() => null) : null,
        ]);
        // 출제 영역 (과목 키 → 번호 → 정보)
        const info = {};
        ((qi && qi.data) || []).forEach(r => {
            const k = sk(r.subject), n = parseInt(String(r.question_num).replace(/[^0-9]/g, ''), 10);
            if (!k || isNaN(n)) return;
            (info[k] = info[k] || {})[n] = r;
        });
        const infoFor = (sec, q) => {
            const keys = sec === '수학공통' ? ['수학1', '수학2', '수학', '수학공통', '공통'] : sec === '국어공통' ? ['국어', '국어공통', '공통'] : [sec];
            for (const k of keys) if (info[k] && info[k][q]) return info[k][q];
            return null;
        };
        const mineBy = {};
        (mineRows || []).forEach(r => { (mineBy[r.subject] = mineBy[r.subject] || {})[Number(r.q)] = window.__ansRaw(r.ans); });
        const wrong = [];
        let total = 0, lost = 0, answered = 0;
        Object.keys(mineBy).forEach(S => {
            const key = window.__ansKeyFor(S, keyRows || []);
            Object.keys(key).map(Number).sort((a, b) => a - b).forEach(q => {
                const k = key[q].ans, pt = Number(key[q].pt) || 0, sec = secOf(S, q);
                if (!k) return;
                const subj = window.__ansIsSubj(sec, q, k);
                const raw = mineBy[S][q] || '';
                const my = subj ? raw : (/^[1-5]$/.test(raw) ? raw : (raw ? window.__ansNorm(raw) : ''));
                total += pt; answered++;
                if (my === String(k)) return;
                lost += pt;
                wrong.push({ S, q, sec, k: String(k), my, pt, subj, info: infoFor(sec, q), crop: findCrop(crops, S, q) });
            });
        });
        // 분포 · 정답률
        const secs = [...new Set(wrong.map(w => w.sec))];
        const sums = {};
        await Promise.all(secs.map(async sec => {
            const subs = window.__ansSubsFor(subjects, sec);
            const rows = await Promise.all(subs.map(s => getDist(exam, s, teacherForDist)));
            const sum = {}; let hidden = false;
            rows.forEach(rs => {
                if (!rs) return;
                if (rs.length <= 1) { hidden = true; return; }
                rs.filter(x => Number(x.q) > 0).forEach(x => {
                    const a = sum[Number(x.q)] = sum[Number(x.q)] || { n: 0, c: [0, 0, 0, 0, 0] };
                    a.n += Number(x.n) || 0;
                    for (let i = 1; i <= 5; i++) a.c[i - 1] += Number(x['c' + i]) || 0;
                });
            });
            const sq = wrong.filter(w => w.sec === sec && w.subj).map(w => w.q);
            const vals = {};
            if (sq.length && !teacherForDist) {
                const got = await Promise.all(subs.map(s => window.__ansGetVals(exam, s, [...new Set(sq)].sort((a, b) => a - b))));
                got.forEach((rs, gi) => (rs || []).forEach(x => {
                    const q = Number(x.q), o = vals[q] = vals[q] || { n: 0, c: {}, seen: {} };
                    if (!o.seen[gi]) { o.n += Number(x.n) || 0; o.seen[gi] = 1; }
                    const v = window.__ansRaw(x.v); o.c[v] = (o.c[v] || 0) + (Number(x.cnt) || 0);
                }));
            }
            sums[sec] = { sum, hidden, vals };
        }));
        wrong.forEach(w => { const s = sums[w.sec] || {}; w.dist = s.sum && s.sum[w.q]; w.vals = s.vals && s.vals[w.q]; w.hidden = s.hidden; });
        wrong.sort((a, b) => SEC_ORDER(a.sec) - SEC_ORDER(b.sec) || a.q - b.q);
        const urls = await signUrls(wrong.filter(w => w.crop).map(w => w.crop.image_path));
        wrong.forEach(w => { w.img = w.crop ? urls[w.crop.image_path] : null; });
        return { st, exam, wrong, total, lost, answered, hasAns: Object.keys(mineBy).length > 0, distLabel: teacherForDist ? `${teacherForDist} 반` : '전체 응시자' };
    }

    function infoTags(w) {
        const r = w.info; if (!r) return '';
        const unit = String(r.unit_name || '').replace(/^\d+\.?\s*/, '').trim(), sub = String(r.sub_unit || r.subunit || '').replace(/^\d+\.?\s*/, '').trim();
        const beh = String(r.behavior_domain || r.eval_name || '').replace(/^\d+\.?\s*/, '').trim(), diff = String(r.difficulty || '').trim();
        const area = [unit, sub && sub !== '-' && sub !== 'null' ? sub : ''].filter(Boolean).join(' - ');
        return (area ? `<span class="wn-tag">${esc(area)}</span>` : '') + (beh && beh !== '-' ? `<span class="wn-tag">${esc(beh)}</span>` : '') + (diff && diff !== '-' ? `<span>난이도 ${esc(diff)}</span>` : '');
    }
    function card(w, memo) {
        let right = '';
        if (w.subj) {
            const o = w.vals, pc = c => Math.round(c / o.n * 1000) / 10;
            const wr = o && o.n ? Object.entries(o.c).filter(([v]) => v !== '' && v !== w.k).sort((a, b) => b[1] - a[1]).slice(0, 3) : [];
            right = `<div class="wn-rate">주관식 · 정답률 <b style="color:#1b2430">${o && o.n ? pc(o.c[w.k] || 0) + '%' : '-'}</b></div>
                ${wr.length ? `<div style="font-size:12px">많이 쓴 오답: ${wr.map(([v, c]) => `<b style="color:${v === w.my ? '#d63a2b' : '#1b2430'}">${esc(v)}</b> ${pc(c)}%`).join(' · ')}</div>` : ''}`;
        } else if (w.dist && w.dist.n) {
            const a = w.dist, mx = Math.max(...a.c, 1), k = Number(w.k), my = Number(w.my);
            const rate = `<div class="wn-rate">정답률 <b style="color:#1b2430">${Math.round(a.c[k - 1] / a.n * 1000) / 10}%</b> · 답 고른 비율 (${a.n}명)</div>`;
            right = !w.img ? rate + `<div class="wn-hd">${a.c.map((v, i) => `<div class="${i + 1 === k ? 'k' : ''} ${i + 1 === my ? 'm' : ''}">${MARK[i + 1]} ${Math.round(v / a.n * 100)}%<i style="width:${Math.max(4, v / mx * 100)}%"></i></div>`).join('')}</div>` : rate + `
                <div class="wn-dist">${a.c.map((v, i) => `<div class="wn-dr ${i + 1 === k ? 'k' : ''} ${i + 1 === my ? 'm' : ''}"><span>${MARK[i + 1]}</span><i style="width:${v / mx * 100}%"></i><span>${Math.round(v / a.n * 1000) / 10}%</span></div>`).join('')}</div>`;
        } else right = `<div class="wn-rate">${w.hidden ? '응시 3명 미만이라 분포 숨김' : '분포 자료 없음'}</div>`;
        const show = (v) => w.subj ? esc(v || '빈칸') : (MARK[Number(v)] || '빈칸');
        const ansBox = `<div class="wn-ans"><div class="m">내 답<b>${show(w.my)}</b></div><div class="k">정답<b>${show(w.k)}</b></div><div>배점<b style="color:#1b2430">${w.pt || '-'}</b></div></div>`;
        return `<div class="wn-q">
            <div class="wn-qt"><span class="no">${w.q}번</span>${w.pt ? `<span>${w.pt}점</span>` : ''}${infoTags(w)}</div>
            <div class="wn-qb ${w.img ? '' : 'noimg'}">${w.img ? `<img src="${esc(w.img)}" alt="${w.q}번 문항"><div>${ansBox}${right}</div>` : `<div>${ansBox}</div><div>${right}</div>`}</div>
            ${memo ? `<div class="wn-memo" style="${w.img ? '' : 'height:27px'}"></div>` : ''}</div>`;
    }
    function sheet(n) {
        const memo = $('wn-memo').checked, onlyImg = $('wn-noimg').checked;
        const st = n.st;
        if (!n.hasAns) return `<div class="wn-sheet"><div class="wn-head"><h2>오답노트</h2><div class="meta"><b>${esc(st.name)}</b></div></div><p style="padding:30px;text-align:center;color:#7f8c8d">${esc(n.exam)} 답안 자료가 없는 학생이에요.</p></div>`;
        const g = $('wn-subj').value;
        const grp = (sec) => SEC_ORDER(sec) <= 1 ? '국어' : SEC_ORDER(sec) <= 3 ? '수학' : SEC_ORDER(sec) === 4 ? '영어' : SEC_ORDER(sec) === 5 ? '한국사' : '탐구';
        const list = n.wrong.filter(w => (!onlyImg || w.img) && (!g || grp(w.sec) === g));
        const bySec = {}; n.wrong.forEach(w => { bySec[w.sec] = (bySec[w.sec] || 0) + 1; });
        let body = '', last = null;
        list.forEach(w => {
            if (w.sec !== last) { last = w.sec; const ws = n.wrong.filter(x => x.sec === w.sec); body += `<div class="wn-sec">${esc(SEC_NAME(w.sec))}<small>틀린 ${ws.length}문항 · −${ws.reduce((a, x) => a + x.pt, 0)}점</small></div>`; }
            body += card(w, memo);
        });
        return `<div class="wn-sheet">
            <div class="wn-head"><div><h2>오답노트</h2><div style="font-size:14px;margin-top:3px">${esc(n.exam)}</div></div>
              <div class="meta"><b style="font-size:17px;color:#1b2430">${esc(st.name)}</b> · ${esc(st.cls)}${st.seat ? ' · ' + esc(st.seat) : ''}<br>담임 ${esc(st.teacher || '-')} · 확인 __________</div></div>
            <div class="wn-sum">
              <div class="bad">틀린 문항<b>${n.wrong.length}개</b></div>
              <div class="bad">놓친 배점<b>−${n.lost}점</b></div>
              <div>과목별<b style="font-size:13px;line-height:1.5">${Object.keys(bySec).sort((a, b) => SEC_ORDER(a) - SEC_ORDER(b)).map(s => `${esc(SEC_NAME(s))} ${bySec[s]}`).join(' · ') || '없음'}</b></div>
            </div>
            <div style="font-size:11px;color:#8a96a3">①~⑤ 비율 기준: ${esc(n.distLabel)} · 그림이 없는 문항은 그림 자리를 비워 둬요</div>
            ${body || '<p style="padding:30px;text-align:center">틀린 문항이 없어요 👏</p>'}
            <div class="wn-foot">학원 내부용 · 외부 공유 금지</div></div>`;
    }

    const distTeacher = (st) => $('wn-dist').value === 'mine' ? (st.teacher || null) : null;
    async function noteFor(sid) {
        const st = W.roster.find(r => r.sid === sid); if (!st) return null;
        const t = distTeacher(st), ck = sid + '|' + (t || '');
        if (!W.notes[ck]) W.notes[ck] = buildNote(W.exam, st, t).catch(e => { delete W.notes[ck]; throw e; });
        return W.notes[ck];
    }
    window.__wnRender = async function () {
        if (!W.cur) return;
        const my = ++W.seq;
        $('wn-view').innerHTML = '<div style="padding:60px;text-align:center;color:#7f8c8d">오답노트 만드는 중…</div>';
        try {
            const n = await noteFor(W.cur);
            if (my !== W.seq) return;
            $('wn-view').innerHTML = n ? sheet(n) : '';
            msg(n ? `${n.st.name}: 틀린 ${n.wrong.length}문항 · 그림 있는 문항 ${n.wrong.filter(w => w.img).length}개` : '');
        } catch (e) { if (my === W.seq) $('wn-view').innerHTML = `<div style="padding:40px;color:#e74c3c;text-align:center">만들지 못했어요: ${esc(e.message || e)}</div>`; }
    };

    window.__wnPrint = async function (many) {
        const ids = many ? [...document.querySelectorAll('.wn-chk:checked')].map(c => c.value) : (W.cur ? [W.cur] : []);
        if (!ids.length) { msg(many ? '인쇄할 학생을 체크해 주세요.' : '먼저 학생을 골라 주세요.'); return; }
        const my = ++W.seq;
        const parts = [];
        for (let i = 0; i < ids.length; i++) {
            msg(`인쇄 준비 중… ${i + 1}/${ids.length}`);
            try { const n = await noteFor(ids[i]); if (n) parts.push(sheet(n)); } catch (e) { console.warn('오답노트 실패', ids[i], e); }
            if (my !== W.seq) return;
        }
        $('wn-view').innerHTML = parts.join('');
        await Promise.all([...$('wn-view').querySelectorAll('img')].map(im => im.complete ? null : new Promise(r => { im.onload = im.onerror = r; })));
        msg(`${parts.length}명 준비 완료`);
        document.body.classList.add('wn-printing');
        setTimeout(() => { try { window.print(); } finally { setTimeout(() => document.body.classList.remove('wn-printing'), 500); } }, 100);
    };

    const start = () => { mount(); hookErrata(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
